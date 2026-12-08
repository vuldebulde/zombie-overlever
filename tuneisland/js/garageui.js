'use strict';
// ===== Tune Island – garage-skærmen (DOM): bil-vælger, tre faner (PERFORMANCE / TUNING / LOOKS), bjælker med
// forhåndsvisning før køb, køb/sælg/reparér. Alle knapper er <button data-act="..."> (venstreklik via kit'ets klik-handler);
// skyderne sender 'slider:<key>:<v>' ved 'input'. Bilen der vises (GU.view) bliver din bil, hvis du ejer den.

const GU = { view: 'golf', tab: 'perf', from: 'menu', prevAct: null, sellArm: null, listKey: '', blank: null };
const gEl = id => document.getElementById(id);
const guEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));   // gemte navne kan være rettet i browseren
const BAR_DEFS = [['top', 'Top speed'], ['accel', 'Acceleration'], ['grip', 'Grip'], ['drift', 'Drift'], ['brakes', 'Brakes'], ['dur', 'Durability']];

function guOpen(from) { GU.from = from; GU.view = G.car; GU.prevAct = null; GU.sellArm = null; guRender(); }
function guEntry() {                                                  // den viste bils garage-post (lager-udgave hvis man ikke ejer den)
  if (G.owned[GU.view]) return G.owned[GU.view];
  if (!GU.blank || GU.blank.id !== GU.view) GU.blank = { id: GU.view, e: blankEntry(GU.view) };
  return GU.blank.e;
}
function guStep(d) { const i = CARS.findIndex(c => c.id === GU.view); doAct('car:' + CARS[(i + d + CARS.length) % CARS.length].id); }
const guClamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
function guBarVals(st) {                                              // 0..1 for hver bjælke
  const kmh = st.topSpeed * 3.6 * (st.topMul == null ? 1 : st.topMul), pw = st.hp / st.mass * 1000 * (st.accel == null ? 1 : st.accel);
  return {
    top: guClamp((kmh - 100) / 350), accel: guClamp(Math.log(Math.max(pw, 40) / 40) / Math.log(25)),
    grip: guClamp((st.grip - 0.7) / 0.7), drift: guClamp(st.driftBias / 1.2 * (st.drive === 'FWD' ? 0.35 : st.drive === 'AWD' ? 0.8 : 1)),
    brakes: guClamp((st.brake - 0.6) / 1.0), dur: guClamp(st.dur / 2.2),
  };
}
// hvad ville bilen blive med dette køb/valg? → garage-post (kopi) eller null
function guPreviewEntry(act) {
  const e = G.owned[GU.view]; if (!e || !act) return null;
  const c = carById(GU.view), x = JSON.parse(JSON.stringify(e)), [k, a] = act.split(':');
  if (k === 'part') { const l = partLevel(c, x, a); if (!PART_BY_ID[a] || l >= maxLevel(c, a)) return null; x.parts[a] = l + 1; if (a === 'rwd') x.drive = 'RWD'; }
  else if (k === 'tires' && TIRES[a]) x.tires = a;
  else if (k === 'drive') x.drive = a === 'RWD' && partLevel(c, x, 'rwd') ? 'RWD' : null;
  else return null;
  return x;
}
function guPreview(act) { const x = guPreviewEntry(act); return x ? { before: carStats(GU.view, G.owned[GU.view]), after: carStats(GU.view, x) } : null; }

// ---------- tegn ----------
function guRender(part) {
  if (!G) return;
  if (part !== 'bars') { guHead(); guTop(); guList(); guFoot(); }
  guBars();
}
function guHead() {
  const i = CARS.findIndex(c => c.id === GU.view), car = CARS[i], own = !!G.owned[car.id], st = carStats(car.id, guEntry());
  const prev = CARS[(i + CARS.length - 1) % CARS.length].id, next = CARS[(i + 1) % CARS.length].id;
  const tag = own ? (G.car === car.id ? '✓ YOUR CAR' : 'OWNED') : 'FOR SALE · ' + fmtNum(car.price) + ' coins';
  gEl('gHead').innerHTML = `<button data-act="car:${prev}">◀</button><div><div class="g-name">${car.name}</div>
    <div class="g-meta">${i + 1} / ${CARS.length} · ${tag}</div></div><button data-act="car:${next}">▶</button>`;
  gEl('gInfo').innerHTML = `<div class="g-meta" style="margin-top:6px">${Math.round(st.hp)} hp · ${Math.round(st.mass)} kg · ${st.drive} · top ${Math.round(st.topSpeed * 3.6)} km/h</div>
    <div style="margin-top:4px"><span class="g-pro">+ ${car.pros}</span> &nbsp; <span class="g-con">− ${car.cons}</span></div>`;
  gEl('gCars').innerHTML = CARS.map(c => `<button data-act="car:${c.id}" class="${c.id === GU.view ? 'sel' : G.owned[c.id] ? 'own' : ''}">${c.short}</button>`).join('');
}
function guTop() {
  const own = !!G.owned[GU.view];
  const tabs = own ? [['perf', 'PERFORMANCE'], ['tune', 'TUNING'], ['looks', 'LOOKS']].map(([t, n]) => `<button data-act="tab:${t}" class="${GU.tab === t ? 'sel' : ''}">${n}</button>`).join('')
    : '<span class="g-h">CAR DEALER</span>';
  gEl('gTop').innerHTML = `<div>${tabs}</div><span class="g-coins">🪙 ${fmtNum(wallet.coins)}</span>`;
}
const guPrice = (p, own) => own ? '' : ' · ' + fmtNum(p) + ' 🪙';
const guPoor = p => wallet.coins < p ? ' poor' : '';
function guList() {
  const car = carById(GU.view), e = G.owned[GU.view], L = gEl('gList'), key = GU.view + '|' + (e ? GU.tab : 'dealer'), top = L.scrollTop || 0;
  let h = '';
  if (!e) {                                                           // bilforhandleren: bilen er ikke din endnu
    const need = car.price - wallet.coins;
    const row = (t, s) => `<div class="g-row"><div class="g-txt"><b>${t}</b><span class="g-sub">${s}</span></div></div>`;
    h = row('Price', fmtNum(car.price) + ' coins' + (need > 0 ? ' · you need ' + fmtNum(need) + ' more' : ' · you can afford it'))
      + row('Tuning ceiling', `${car.hp} hp from the factory → up to ${fmtNum(car.maxHp)} hp fully tuned`)
      + row('Drive', { RWD: 'Rear-wheel drive – made for drifting', FWD: 'Front-wheel drive – grippy, cannot drift', AWD: 'All-wheel drive – stable, good off-road' }[car.drive])
      + row('Durability', car.dur >= 1.8 ? 'Built like a tank' : car.dur >= 1.15 ? 'Tough' : car.dur >= 0.95 ? 'Normal' : 'Fragile')
      + row('Off-road', car.offroad >= 0.8 ? 'Excellent' : car.offroad >= 0.45 ? 'OK' : 'Poor – stay on the asphalt');
  } else if (GU.tab === 'perf') {
    h = '<div class="g-h">PARTS</div>';
    for (const p of PARTS) {
      const max = maxLevel(car, p.id); if (!max) continue;
      const lv = partLevel(car, e, p.id), pr = lv < max ? partPrice(car, p.id, lv + 1) : null;
      h += `<div class="g-row"><div class="g-txt"><b>${p.name}</b><span class="g-sub">${p.info}</span></div><span class="g-pips">${'■'.repeat(lv)}${'□'.repeat(max - lv)}</span>`
        + (pr === null ? '<button disabled>MAX</button>' : `<button data-act="part:${p.id}" class="${guPoor(pr)}">${fmtNum(pr)} 🪙</button>`) + '</div>';
    }
    h += '<div class="g-h">TIRES</div><div class="g-chips">' + Object.keys(TIRES).map(t => {
      const own = e.ownedTires.includes(t), on = e.tires === t, pr = tirePrice(car, t);
      return `<button data-act="tires:${t}" class="${on ? 'sel' : ''}${own ? '' : guPoor(pr)}">${TIRES[t].name}${on ? ' ✓' : guPrice(pr, own)}</button>`;
    }).join('') + '</div>';
    if (partLevel(car, e, 'rwd')) h += `<div class="g-h">DRIVETRAIN</div><div class="g-chips"><button data-act="drive:stock" class="${e.drive ? '' : 'sel'}">Stock ${car.drive}</button><button data-act="drive:RWD" class="${e.drive === 'RWD' ? 'sel' : ''}">RWD</button></div>`;
  } else if (GU.tab === 'tune') {
    h = '<div class="g-h">TUNING · free once you own the part</div>';
    for (const S of SLIDERS) {
      const un = sliderUnlocked(car, e, S.key), v = sliderValue(car, e, S.key);
      h += `<div class="g-row"><div class="g-txt"><b>${S.name}</b><span class="g-sub">${S.lo} ↔ ${S.hi}</span></div>`
        + (un ? `<input type="range" min="${S.min}" max="${S.max}" step="0.05" value="${v}" data-slider="${S.key}"><span class="g-val" id="gv-${S.key}">${guFmtSlider(S, v)}</span>`
          : `<span class="g-lock">🔒 ${S.req[0] === 'look' ? 'Needs a wing (LOOKS → Spoiler)' : 'Needs ' + PART_BY_ID[S.req[0]].name + ' ' + S.req[1]}</span>`) + '</div>';
    }
    h += '<div class="g-h">SAVED SETUPS</div>' + [0, 1, 2].map(i => {
      const p = e.presets[i];
      return `<div class="g-row"><div class="g-txt"><b>${p ? guEsc(p.name) : 'Slot ' + (i + 1)}</b><span class="g-sub">${p ? TIRES[p.tires].name + ' tires' + (p.drive ? ' · RWD' : '') : 'Empty'}</span></div>`
        + `<button data-act="preset:save:${i}">SAVE</button>${p ? `<button data-act="preset:load:${i}">LOAD</button>` : ''}</div>`;
    }).join('');
  } else {
    for (const kind in LOOKS) {
      h += `<div class="g-h">${LOOKS[kind].name.toUpperCase()}</div><div class="g-chips">` + LOOKS[kind].items.map(([v, name]) => {
        const own = lookOwned(car, e, kind, v), on = e.looks[kind] === v, pr = lookPrice(car, kind, v);
        const col = kind === 'color' ? (v === 'stock' ? car.body.color : v) : kind === 'neon' && v !== 'none' ? v : kind === 'rimColor' && typeof CM_RIMCOL !== 'undefined' ? CM_RIMCOL[v] : null;
        return `<button data-act="look:${kind}:${v}" class="${on ? 'sel' : ''}${own ? '' : guPoor(pr)}">${col ? `<span class="g-sw" style="background:${col}"></span>` : ''}${name}${on ? ' ✓' : guPrice(pr, own)}</button>`;
      }).join('') + '</div>';
    }
  }
  L.innerHTML = h;
  L.scrollTop = key === GU.listKey ? top : 0;                           // samme fane: bliv hvor du var i listen
  GU.listKey = key;
}
function guFmtSlider(S, v) { return S.min < 0 ? (v > 0 ? '+' : '') + Math.round(v * 100) + '%' : Math.round(v * 100) + '%'; }
function guBars() {
  const e = guEntry(), st = carStats(GU.view, e), pe = guPreviewEntry(GU.prevAct), ps = pe && carStats(GU.view, pe);
  const a = guBarVals(st), p = ps && guBarVals(ps), ci = classIndex(st), pc = ps && classIndex(ps);
  let h = `<div class="g-pi"><span class="g-cls">${ci.cls}</span> ${ci.pi}${pc && pc.pi !== ci.pi ? ` <span style="color:${pc.pi > ci.pi ? '#5fe36a' : '#ff4a3a'}">→</span> <span class="g-cls">${pc.cls}</span> ${pc.pi}` : ''}</div>`;
  for (const [k, n] of BAR_DEFS) {
    const v = a[k], w = p ? p[k] : v, lo = Math.min(v, w), hi = Math.max(v, w);
    h += `<div class="g-bar"><span>${n}</span><div class="g-track"><i style="width:${(lo * 100).toFixed(1)}%"></i>`
      + (hi > lo + 0.002 ? `<i class="${w > v ? 'up' : 'down'}" style="left:${(lo * 100).toFixed(1)}%;width:${((hi - lo) * 100).toFixed(1)}%"></i>` : '') + '</div></div>';
  }
  gEl('gBars').innerHTML = h;
  if (G.owned[GU.view]) for (const S of SLIDERS) { const el = gEl('gv-' + S.key); if (el) el.textContent = guFmtSlider(S, sliderValue(carById(GU.view), e, S.key)); }
}
function guFoot() {
  const car = carById(GU.view), e = G.owned[GU.view];
  let h = '';
  if (!e) h += `<button data-act="buyCar" class="go${guPoor(car.price)}">BUY · ${fmtNum(car.price)} 🪙</button>`;
  else {
    const rc = repairCost(car.id);
    if (rc) h += `<button data-act="repair" class="${guPoor(rc)}">🔧 REPAIR · ${fmtNum(rc)} 🪙</button>`;
    if (Object.keys(G.owned).length > 1) h += `<button data-act="sell">${GU.sellArm && GU.sellArm.id === car.id ? '⚠ CLICK AGAIN TO SELL' : 'SELL · +' + fmtNum(sellValue(car.id)) + ' 🪙'}</button>`;
  }
  if (GU.from === 'menu') h += '<button data-act="back">BACK</button>';
  h += '<button data-act="start" class="go">🏁 DRIVE</button>';
  gEl('gFoot').innerHTML = h;
}

// ---------- handlinger (doAct i main.js sender 'prefix:...' hertil) ----------
function guDo(ok) {
  if (ok) tone(500, 1100, 0.15, 0.22, 'triangle'); else tone(220, 90, 0.2, 0.18, 'sawtooth');
  guRender();
  return ok;
}
const GU_ACTS = {
  car: id => { if (!carById(id)) return false; GU.view = id; GU.prevAct = null; GU.sellArm = null; if (G.owned[id]) selectCar(id); guRender(); return true; },
  tab: t => { if (!['perf', 'tune', 'looks'].includes(t)) return false; GU.tab = t; guRender(); return true; },
  part: p => guDo(buyPart(GU.view, p)),
  tires: t => guDo(buyTires(GU.view, t)),
  drive: d => guDo(setDrive(GU.view, d === 'RWD')),
  slider: (k, v) => { const ok = setSlider(GU.view, k, v); guRender('bars'); return ok; },   // kun bjælkerne: listen må ikke tegnes om, mens man trækker
  preset: (op, n) => guDo(op === 'save' ? savePreset(GU.view, +n, 'Setup ' + (+n + 1)) : loadPreset(GU.view, +n)),
  look: (kind, ...v) => guDo(buyLook(GU.view, kind, v.join(':'))),
};
function guBuyCar() { return guDo(buyCar(GU.view)); }
function guRepair() { return guDo(repair(G.owned[GU.view] ? GU.view : G.car)); }
function guSell() {                                                    // to klik inden for 3 s – et salg kan ikke fortrydes
  const id = GU.view, now = performance.now();
  if (!G.owned[id] || Object.keys(G.owned).length < 2) return guDo(false);
  if (!GU.sellArm || GU.sellArm.id !== id || now - GU.sellArm.t > 3000) { GU.sellArm = { id, t: now }; guRender(); return false; }
  GU.sellArm = null;
  return guDo(sellCar(id));
}

// skyderne (træk med venstre museknap) og forhåndsvisning når musen står over en del/dæk-knap
(function guWire() {
  const g = gEl('garage');
  g.addEventListener('input', ev => { const k = ev.target && ev.target.dataset && ev.target.dataset.slider; if (k) doAct('slider:' + k + ':' + ev.target.value); });
  g.addEventListener('mouseover', ev => {
    const b = ev.target && ev.target.closest ? ev.target.closest('button[data-act]') : null, a = b ? b.dataset.act : null;
    const pv = a && /^(part|tires|drive):/.test(a) ? a : null;
    if (pv !== GU.prevAct) { GU.prevAct = pv; guRender('bars'); }
  });
})();
