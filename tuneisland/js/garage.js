'use strict';
// ===== Tune Island – pung, garage og gemning =====
// Pungen gemmes i 'ti_shop' i samme format som de andre spils butik ({coins, lv:{}}), så forsiden kan vise mønterne.
// Alt andet (ejede biler, dele, skydere, opsætninger, udseende, skader, medaljer, stjerner, rekorder) gemmes i 'ti_garage'.
// Indlæsning tåler alt: ødelagt JSON, ukendte biler, trin over max, NaN → standard eller klampet, aldrig en fejl.

const wallet = (() => {
  let coins = 0;
  const save = () => { try { localStorage.setItem('ti_shop', JSON.stringify({ coins, lv: {} })); } catch (e) {} };
  return {
    get coins() { return coins; },
    earn(n) { n = Math.floor(+n); if (n > 0 && Number.isFinite(n)) { coins += n; save(); } },
    spend(n) { n = Math.floor(+n); if (!(n >= 0) || !Number.isFinite(n) || coins < n) return false; coins -= n; save(); return true; },
    load() { coins = Shop.read('ti_shop').coins; },
    reset() { coins = 0; save(); },
  };
})();

let G = null;
const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
const natG = v => (typeof v === 'number' && Number.isFinite(v) && v > 0) ? Math.floor(v) : 0;

function freshGarage() { return { v: 1, car: 'golf', owned: { golf: blankEntry('golf') }, medals: {}, stars: [], best: { drift: 0, dist: 0 } }; }

// én garage-post gjort gyldig (alt ukendt fjernes, tal klampes)
function cleanEntry(id, raw) {
  const c = carById(id), e = blankEntry(id), r = isObj(raw) ? raw : {};
  if (isObj(r.parts)) for (const p of PARTS) {
    const v = Math.round(+r.parts[p.id]);
    if (Number.isFinite(v) && v > 0) { const l = Math.min(v, maxLevel(c, p.id)); if (l > 0) e.parts[p.id] = l; }
  }
  if (Array.isArray(r.ownedTires)) for (const t of r.ownedTires) if (TIRES[t] && !e.ownedTires.includes(t)) e.ownedTires.push(t);
  if (TIRES[r.tires] && e.ownedTires.includes(r.tires)) e.tires = r.tires;
  e.drive = e.parts.rwd && r.drive === 'RWD' ? 'RWD' : null;
  e.sliders = cleanSliders(r.sliders);
  if (Array.isArray(r.presets)) for (let i = 0; i < 3; i++) {
    const p = r.presets[i];
    if (isObj(p)) e.presets[i] = { name: String(p.name || 'Setup ' + (i + 1)).slice(0, 16), sliders: cleanSliders(p.sliders),
      tires: TIRES[p.tires] ? p.tires : 'street', drive: p.drive === 'RWD' ? 'RWD' : null };
  }
  if (Array.isArray(r.ownedLooks)) for (const k of r.ownedLooks) {
    if (typeof k !== 'string') continue;
    const [kind, ...rest] = k.split(':');
    if (lookItem(kind, rest.join(':')) && !e.ownedLooks.includes(k)) e.ownedLooks.push(k);
  }
  if (isObj(r.looks)) for (const kind in LOOKS) { const v = r.looks[kind]; if (typeof v === 'string' && lookOwned(c, e, kind, v)) e.looks[kind] = v; }
  if (isObj(r.dmg)) for (const z of ['f', 'b', 'l', 'r']) { const v = +r.dmg[z]; e.dmg[z] = Number.isFinite(v) ? clampT(v, 0, 1) : 0; }
  return e;
}
function cleanSliders(raw) {
  const out = {};
  if (isObj(raw)) for (const S of SLIDERS) { const v = +raw[S.key]; if (raw[S.key] !== null && raw[S.key] !== '' && Number.isFinite(v)) out[S.key] = clampT(v, S.min, S.max); }
  return out;
}

function loadGarage() {
  wallet.load();
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem('ti_garage')); } catch (e) { raw = null; }
  const g = freshGarage();
  if (isObj(raw)) {
    if (isObj(raw.owned)) {
      const owned = {};
      for (const c of CARS) if (raw.owned[c.id] !== undefined) owned[c.id] = cleanEntry(c.id, raw.owned[c.id]);
      if (Object.keys(owned).length) g.owned = owned;
    }
    g.car = g.owned[raw.car] ? raw.car : CARS.find(c => g.owned[c.id]).id;
    if (isObj(raw.medals)) for (const k in raw.medals) { const n = natG(raw.medals[k]); if (n) g.medals[k] = Math.min(n, 3); }
    if (Array.isArray(raw.stars)) g.stars = [...new Set(raw.stars.filter(s => typeof s === 'string' || Number.isInteger(s)))];
    if (isObj(raw.best)) g.best = { drift: natG(raw.best.drift), dist: natG(raw.best.dist) };
  }
  G = g;
  return G;
}
function saveGarage() { try { localStorage.setItem('ti_garage', JSON.stringify(G)); } catch (e) {} }

const curCar = () => carById(G.car);
const curEntry = () => G.owned[G.car];
const firstOwned = () => CARS.find(c => G.owned[c.id]).id;
const done = () => { saveGarage(); return true; };

function buyCar(id) {
  const c = carById(id);
  if (!c || G.owned[id] || !wallet.spend(c.price)) return false;
  G.owned[id] = blankEntry(id); G.car = id;
  return done();
}
// salgsværdi: 50 % af bilen + de købte dele og dæk
function sellValue(id) {
  const c = carById(id), e = G.owned[id];
  if (!c || !e) return 0;
  let parts = 0;
  for (const p of PARTS) for (let l = 1; l <= partLevel(c, e, p.id); l++) parts += partPrice(c, p.id, l);
  for (const t of e.ownedTires) parts += tirePrice(c, t);
  return Math.round(0.5 * (c.price + parts));
}
function sellCar(id) {
  if (!G.owned[id] || Object.keys(G.owned).length < 2) return false;
  wallet.earn(sellValue(id));
  delete G.owned[id];
  if (G.car === id) G.car = firstOwned();
  return done();
}
function selectCar(id) { if (!G.owned[id]) return false; G.car = id; return done(); }

function buyPart(id, part) {
  const c = carById(id), e = G.owned[id];
  if (!c || !e || !PART_BY_ID[part]) return false;
  const next = partLevel(c, e, part) + 1;
  if (next > maxLevel(c, part) || !wallet.spend(partPrice(c, part, next))) return false;
  e.parts[part] = next;
  if (part === 'rwd') e.drive = 'RWD';
  return done();
}
// RWD-ombygningen kan slås til og fra gratis, når den er købt
function setDrive(id, rwd) {
  const c = carById(id), e = G.owned[id];
  if (!e || !partLevel(c, e, 'rwd')) return false;
  e.drive = rwd ? 'RWD' : null; return done();
}
function buyTires(id, type) {
  const c = carById(id), e = G.owned[id];
  if (!e || !TIRES[type]) return false;
  if (e.ownedTires.includes(type)) return setTires(id, type);
  if (!wallet.spend(tirePrice(c, type))) return false;
  e.ownedTires.push(type); e.tires = type;
  return done();
}
function setTires(id, type) {
  const e = G.owned[id];
  if (!e || !e.ownedTires.includes(type)) return false;
  e.tires = type; return done();
}
function setSlider(id, key, v) {
  const c = carById(id), e = G.owned[id], S = SLIDER_BY_KEY[key];
  v = +v;
  if (!e || !S || !Number.isFinite(v) || !sliderUnlocked(c, e, key)) return false;
  e.sliders[key] = clampT(v, S.min, S.max); return done();
}
function savePreset(id, slot, name) {
  const e = G.owned[id];
  if (!e || !(slot >= 0 && slot < 3) || slot % 1) return false;
  e.presets[slot] = { name: String(name || 'Setup ' + (slot + 1)).slice(0, 16), sliders: Object.assign({}, e.sliders), tires: e.tires, drive: e.drive };
  return done();
}
function loadPreset(id, slot) {
  const c = carById(id), e = G.owned[id], p = e && e.presets[slot];
  if (!p) return false;
  e.sliders = cleanSliders(p.sliders);
  if (e.ownedTires.includes(p.tires)) e.tires = p.tires;
  e.drive = p.drive === 'RWD' && partLevel(c, e, 'rwd') ? 'RWD' : null;
  return done();
}

function lookOwned(c, e, kind, value) { const it = lookItem(kind, value); return !!it && (it[2] === 0 || e.ownedLooks.includes(kind + ':' + value)); }
function buyLook(id, kind, value) {
  const c = carById(id), e = G.owned[id];
  if (!e || !lookItem(kind, value)) return false;
  if (lookOwned(c, e, kind, value)) return useLook(id, kind, value);
  if (!wallet.spend(lookPrice(c, kind, value))) return false;
  e.ownedLooks.push(kind + ':' + value); e.looks[kind] = value;
  return done();
}
function useLook(id, kind, value) {
  const c = carById(id), e = G.owned[id];
  if (!e || !lookOwned(c, e, kind, value)) return false;
  e.looks[kind] = value; return done();
}

// reparation: pris efter skade (summen af de 4 zoner, 0..4) og bilens pris
function repairCost(id) {
  const c = carById(id), e = G.owned[id];
  if (!e) return 0;
  const d = e.dmg, sum = d.f + d.b + d.l + d.r;
  return sum > 0.001 ? Math.max(5, Math.round(sum * (40 + c.price * 0.01))) : 0;
}
function repair(id) {
  const cost = repairCost(id), e = G.owned[id];
  if (!e || cost === 0 || !wallet.spend(cost)) return false;
  e.dmg = { f: 0, b: 0, l: 0, r: 0 };
  return done();
}

// til admin-panelet (shared/admin.js): mønter, "max alt" (alle biler, dele, dæk og udseende) og nulstil
const adminShop = {
  get coins() { return wallet.coins; },
  earn(n) { wallet.earn(n); },
  maxAll() {
    for (const c of CARS) {
      const e = G.owned[c.id] || (G.owned[c.id] = blankEntry(c.id));
      for (const p of PARTS) { const m = maxLevel(c, p.id); if (m) e.parts[p.id] = m; }
      for (const t in TIRES) if (!e.ownedTires.includes(t)) e.ownedTires.push(t);
      for (const kind in LOOKS) for (const it of LOOKS[kind].items) { const k = kind + ':' + it[0]; if (it[2] && !e.ownedLooks.includes(k)) e.ownedLooks.push(k); }
    }
    saveGarage();
  },
  reset() { wallet.reset(); G = freshGarage(); saveGarage(); },
};

loadGarage();
