'use strict';
// ===== Tune Island – tilstande, input, spil-løkke, lyd og admin =====
// Tilstande: menu (showroom bag menuen) · play · pause · map (M – pauser også) · garage.
// Kit'et (shared/kit.js) kalder update(dt) + draw(ctx) hver frame og doAct / onKey / onBlur ved klik, taster og tabt fokus.

const settings = loadSettings('ti_settings', { sound: true, shake: true, hiQuality: true });
useSettings(settings);
let state = 'menu', settingsFrom = 'menu', mapFrom = 'play', menuT = 0;
// spillerens bil: krop (fysik), tal (carStats), glattet rat, lyd-gas, sidste dt, gem-ur, "sidder fast"-ur, hjælpetekst
const P = { b: null, st: null, carId: null, steer: 0, thr: 0, lastDt: 1 / 60, saveT: 0, dirty: false, stuckT: 0, helpT: 0, helped: false, adminGarage: false };

// ---------- 3D ----------
const view3d = document.getElementById('view3d');
function init3d() {
  let r = null;
  if (hasWebGL(document.createElement('canvas'))) {                   // prøv på et kladde-lærred, så view3d får de rigtige indstillinger
    try { r = new THREE.WebGLRenderer({ canvas: view3d, antialias: true, powerPreference: 'high-performance' }); } catch (e) { r = null; }
  }
  initRender(r);
  if (!r) document.getElementById('warn3d').textContent = 'Your browser cannot show 3D graphics (WebGL is off) – try Chrome, Safari or Firefox.';
  resizeRender(innerWidth, innerHeight);
}
addEventListener('resize', () => resizeRender(innerWidth, innerHeight));
function applyQuality() { const q = settings.hiQuality ? 'high' : 'low'; if (R.quality !== q) setQuality(q); }

// ---------- spillerens bil ----------
function makePlayer(x, z, yaw) {
  P.carId = G.car; P.st = carStats(G.car, curEntry());
  P.b = makeBody(P.st, x, z, yaw); P.steer = 0; P.stuckT = 0;
  resetDrift(); R.camPos = null; R.camYaw = null;
}
function refreshStats() { if (P.b) P.st = carStats(G.car, curEntry()); }
function garageExit() {                                               // lige uden for garage-porten, med fronten væk fra huset
  const g = ISLAND.garage, bd = ISLAND.buildings.find(o => o.kind === 'garage') || { x: g.x, z: g.z + 10 };
  let dx = g.x - bd.x, dz = g.z - bd.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  return { x: g.x + dx * (g.r + 5), z: g.z + dz * (g.r + 5), yaw: Math.atan2(dx, dz) };
}
function resetPlayer() {
  if (drift.on) resetDrift();
  resetCar(P.b); P.b._hp = null; P.steer = 0; P.stuckT = 0; R.camPos = null; R.camYaw = null;
}

// ---------- tilstande ----------
function startDriving(atGarage) {
  if (atGarage || !P.b) {
    const s = atGarage ? garageExit() : ISLAND.spawn;
    makePlayer(s.x, s.z, s.yaw);
    if (atGarage) trigIn = ISLAND.garage;                               // garagen åbner ikke igen, før man er kørt væk fra porten
  } else if (P.carId !== G.car) makePlayer(P.b.x, P.b.z, P.b.yaw);
  else refreshStats();
  state = 'play'; show(null);
  if (!P.helped) { P.helpT = 9; P.helped = true; }
}
function pauseGame() { if (state !== 'play' && state !== 'map') return; state = 'pause'; show('pause'); engineSilence(); saveGarage(); }
function openMap() { if (state !== 'play' && state !== 'pause') return; mapFrom = state; state = 'map'; show('map'); engineSilence(); }
function closeMap() { state = mapFrom === 'pause' ? 'pause' : 'play'; show(state === 'pause' ? 'pause' : null); }
function openGarage(from) {
  if (from === 'world' && P.b) { if (drift.on) bankDrift(); abortChallenge(); }
  state = 'garage'; show('garage'); guOpen(from); engineSilence(); saveGarage();
}
function leaveGarage(drive) {                                         // drive: kør ud af porten; ellers tilbage til menuen hvis man kom derfra
  saveGarage();
  if (!drive && GU.from === 'menu') { state = 'menu'; show('menu'); refreshMenu(); return; }
  startDriving(true);
}
function toMenu() { saveGarage(); state = 'menu'; show('menu'); refreshMenu(); engineSilence(); }
function refreshMenu() {
  const n = Object.keys(G.owned).length;
  document.getElementById('bestTxt').textContent = `🪙 ${fmtNum(wallet.coins)} coins · 🚗 ${n}/${CARS.length} cars · ★ ${G.stars.length}/${ISLAND.stars.length} stars`
    + (G.best.drift ? ` · best drift ${fmtNum(G.best.drift)}` : '');
}

// ---------- knapper (data-act) ----------
const ACTS = {
  start: () => state === 'garage' ? leaveGarage(true) : startDriving(false),
  resume: () => startDriving(false),
  garage: () => openGarage(state === 'menu' ? 'menu' : 'world'),
  toGarage: () => openGarage('world'),
  pause: () => pauseGame(),
  map: () => state === 'map' ? closeMap() : openMap(),
  menu: () => toMenu(),
  settings: () => { settingsFrom = state === 'pause' ? 'pause' : 'menu'; refreshToggles(); show('settings'); },
  back: () => state === 'garage' ? leaveGarage(false) : show(settingsFrom),
  games: () => { saveGarage(); location.href = '../index.html'; },
  admin: () => openAdmin(),
  buyCar: () => guBuyCar(), sell: () => guSell(), repair: () => guRepair(),
};
function doAct(a) {
  a = String(a); const i = a.indexOf(':');
  const f = i > 0 ? GU_ACTS[a.slice(0, i)] : ACTS[a];
  if (!f) return false;
  f(...(i > 0 ? a.slice(i + 1).split(':') : []));
  return true;
}
function knownAct(a) { a = String(a); const i = a.indexOf(':'); return i > 0 ? !!GU_ACTS[a.slice(0, i)] : !!ACTS[a]; }

// ---------- taster ----------
const K = c => !!keys[c];
function readInput(dt) {                                              // tastatur → rat (glattet 6/s), gas, bremse, håndbremse, nitro
  const want = (K('KeyD') || K('ArrowRight') ? 1 : 0) - (K('KeyA') || K('ArrowLeft') ? 1 : 0);
  P.steer += Math.max(-6 * dt, Math.min(6 * dt, want - P.steer));
  const thr = K('KeyW') || K('ArrowUp') ? 1 : 0;
  P.thr = thr;
  return { throttle: thr, brake: K('KeyS') || K('ArrowDown') ? 1 : 0, steer: P.steer, handbrake: K('Space'), nitro: K('ShiftLeft') || K('ShiftRight') };
}
function onKey(code) {
  audioInit();                                                        // en tast tæller som "brugeren gjorde noget" → lyden må starte
  if (Admin.isOpen()) return;
  const esc = code === 'Escape' || code === 'KeyP';
  if (state === 'play') {
    if (esc) pauseGame();
    else if (code === 'KeyC') camMode = (camMode + 1) % 3;
    else if (code === 'KeyR') resetPlayer();
    else if (code === 'KeyM') openMap();
  } else if (state === 'pause') { if (esc) startDriving(false); else if (code === 'KeyM') openMap(); }
  else if (state === 'map') { if (code === 'KeyM' || esc) closeMap(); }
  else if (state === 'garage') {
    const typing = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (code === 'Escape') leaveGarage(false);
    else if (!typing && (code === 'ArrowLeft' || code === 'ArrowRight')) guStep(code === 'ArrowRight' ? 1 : -1);
  }
}
// fanen skjules / vinduet mister fokus → pause, motoren stille (taster nulstilles, så bilen ikke kører videre)
function onBlur() {
  for (const k in keys) keys[k] = false;
  if (state === 'play' || state === 'map') { state = 'pause'; show('pause'); }
  engineSilence(); saveGarage();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) onBlur(); });

// ---------- spil-løkken ----------
function update(dt) {
  dt = Math.min(dt, 0.05);                                            // aldrig et kæmpe skridt (fx efter en skjult fane)
  applyQuality();
  if (state === 'play') stepPlay(dt);
  else if (state === 'garage' || state === 'menu') menuT += dt;
  engineUpdate();
  coinSound();
  if (P.dirty && (P.saveT += dt) > 5) { P.saveT = 0; P.dirty = false; saveGarage(); }
}
function stepPlay(dt) {
  const b = P.b, e = curEntry(), inp = readInput(dt);
  stepBody(b, P.st, inp, dt, WORLD);
  let hurt = false;
  if (b.hit) {                                                        // stød mod huse, autoværn, klipper ...
    const h = b.hit, v = Math.max(0, h.speedIn - 3), en = 0.5 * v * v;
    if (!Admin.god && worldImpact(e.dmg, h, P.st.dur) > 0) hurt = true;
    driftHit(en);
    if (h.speedIn > 2.5) { sfxBump(en); sparks(h, b); if (kit.shake) cameraShake(Math.min(0.5, 0.05 + en * 0.004)); }
    b.hit = null;
  }
  if (b.land > 0) { if (!Admin.god && landImpact(e.dmg, b.land, P.st.dur) > 0) hurt = true; if (b.land > 5) sfxBump(b.land * b.land * 0.3); b.land = 0; }
  const fee = checkWater(b, dt);
  if (fee) {
    b._hp = null; if (drift.on) crashDrift(); abortChallenge(); R.camPos = null; R.camYaw = null;
    say('SPLASH!', 'Towed back to the road · −' + fmtNum(fee) + ' coins', '#5ab8ff'); sfxSplash();
  }
  for (const h of hitProps(b, P.st)) { if (!Admin.god && applyImpact(e.dmg, h.angle, h.energy, P.st.dur) > 0) hurt = true; driftHit(h.energy); sfxProp(h); }
  updateProps(dt, b.x, b.z);
  updateDrift(b, dt);
  const res = updateChallenges(b, dt);
  if (res) sfxMedal(res.medal);
  if (checkStars(b) >= 0) sfxStar();
  const trig = checkTriggers(b);
  if (trig === 'repair') hurt = true;                                 // værkstedet har (måske) repareret: tal og 3D opdateres
  if (hurt) { refreshStats(); P.dirty = true; }
  for (const m of msgs) m.t += dt;
  while (msgs.length && msgs[0].t > 4.5) msgs.shift();
  if (drift.last) drift.last.t += dt;
  P.helpT = Math.max(0, P.helpT - dt);
  P.stuckT = inp.throttle && b.speed < 1 ? P.stuckT + dt : 0;
  setPlayerCar(G.car, curEntry());
  if (R.player) updateCarVisual(R.player, b, damageFx(curEntry().dmg));
  P.lastDt = dt;
  if (trig === 'garage') openGarage('world');
}
function guShift() { const w = gEl('gPanel').getBoundingClientRect().width; return Math.max(0, Math.min(0.3, w / Math.max(1, innerWidth) / 2)); }
function draw(c) {
  c.clearRect(0, 0, VW, VH);
  if (state === 'play') { renderFrame(P.b, P.lastDt); drawHud(c, P.b, P.st, curEntry()); }
  else if (state === 'pause') { renderStill(); if (P.b) drawHud(c, P.b, P.st, curEntry()); }
  else if (state === 'map') { renderStill(); drawMap(c, P.b); }
  else if (state === 'garage') renderGarage(GU.view, guEntry(), menuT, guShift());
  else renderGarage(G.car, curEntry(), menuT, 0);
}

// ---------- lyd: motor (2 oscillatorer + filter, tone efter omdrejninger, klang pr. bil), dæk-hvin og nitro (støj) ----------
const ENG = { on: false, car: null, gain: null, f: null, o1: null, o2: null, sq: null, sqF: null, sqG: null, nz: null, nzG: null };
function engineKill() {
  for (const s of [ENG.o1, ENG.o2, ENG.sq, ENG.nz]) if (s) { try { s.stop(); } catch (e) {} }
  for (const g of [ENG.gain, ENG.sqG, ENG.nzG]) if (g) { try { g.disconnect(); } catch (e) {} }
  ENG.on = false;
}
function engineBuild(car) {
  engineKill();
  const s = car.sound, A = actx;
  const loopNoise = (type, freq, q) => {
    const src = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain();
    src.buffer = noiseBuf; src.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(master); src.start();
    return [src, f, g];
  };
  ENG.gain = A.createGain(); ENG.gain.gain.value = 0; ENG.gain.connect(master);
  ENG.f = A.createBiquadFilter(); ENG.f.type = 'lowpass'; ENG.f.frequency.value = 800; ENG.f.Q.value = 2; ENG.f.connect(ENG.gain);
  ENG.o1 = A.createOscillator(); ENG.o1.type = s.type; ENG.o1.frequency.value = s.base; ENG.o1.connect(ENG.f); ENG.o1.start();
  ENG.o2 = A.createOscillator(); ENG.o2.type = s.type === 'sine' ? 'triangle' : 'square'; ENG.o2.frequency.value = s.base * 0.5; ENG.o2.connect(ENG.f); ENG.o2.start();
  [ENG.sq, ENG.sqF, ENG.sqG] = loopNoise('bandpass', 1500, 6);
  [ENG.nz, , ENG.nzG] = loopNoise('highpass', 2500, 0.7);
  ENG.car = car.id; ENG.on = true;
}
function engineSilence() {
  if (!ENG.on || !actx) return;
  const t = actx.currentTime;
  for (const g of [ENG.gain, ENG.sqG, ENG.nzG]) g.gain.setTargetAtTime(0, t, 0.03);
}
function engineUpdate() {
  if (!(state === 'play' && actx && kit.sound && P.b)) { engineSilence(); return; }
  const car = curCar();
  if (!ENG.on || ENG.car !== car.id) engineBuild(car);
  const b = P.b, t = actx.currentTime, thr = P.thr, sub = car.sound.type === 'sine' ? 2 : 0.5;
  const f = car.sound.base * (0.55 + b.rpm / 1700);                   // 900 omdr. ≈ 1,1 × grundtone, 7000 ≈ 4,7 ×
  ENG.o1.frequency.setTargetAtTime(f, t, 0.04); ENG.o2.frequency.setTargetAtTime(f * sub, t, 0.04);
  ENG.f.frequency.setTargetAtTime(450 + b.rpm * 0.3 + thr * 900, t, 0.05);
  ENG.gain.gain.setTargetAtTime(0.045 + 0.06 * thr + (b.nitroOn ? 0.03 : 0), t, 0.05);
  const dusty = b.surface && b.surface !== 'asphalt', sq = !b.air && b.speed > 4 ? Math.min(1, b.skid) : 0;
  ENG.sqF.frequency.setTargetAtTime(dusty ? 420 : 1300 + 200 * Math.sin(menuT * 9 + b.x), t, 0.05);
  ENG.sqG.gain.setTargetAtTime(sq * (dusty ? 0.05 : 0.08), t, 0.05);
  ENG.nzG.gain.setTargetAtTime(b.nitroOn ? 0.06 : 0, t, 0.05);
}
// ---------- korte lyde ----------
let lastCoins = -1;
function coinSound() {
  const c = wallet.coins;
  if (lastCoins >= 0 && c > lastCoins && state === 'play' && sfxOk('coin', 90)) { tone(1046, 1568, 0.08, 0.11, 'square'); tone(1568, 2093, 0.1, 0.07, 'square', 0.06); }
  lastCoins = c;
}
function sfxBump(en) { if (!sfxOk('bump', 80)) return; const v = Math.min(0.45, 0.06 + en * 0.003); noise(0.22, v, 900, 90, 'lowpass', 1); tone(110, 45, 0.18, v * 0.8, 'sine'); }
function sfxProp(h) {
  if (!sfxOk('prop', 40)) return;
  const kind = (PROP_TYPES[h.type] || {}).kind;
  if (kind === 'heavy' || kind === 'bend') { tone(260, 140, 0.25, 0.12, 'square'); noise(0.2, 0.2, 1200, 200, 'lowpass'); }
  else noise(0.1, 0.14, 2400, 600, 'bandpass', 2);
}
function sfxSplash() { noise(0.7, 0.35, 1800, 160, 'lowpass', 1); }
function sfxStar() { [1318, 1568, 2093, 2637].forEach((f, i) => tone(f, f, 0.12, 0.09, 'triangle', i * 0.07)); }
function sfxMedal(m) {
  if (!m) { tone(330, 180, 0.35, 0.15, 'triangle'); return; }
  [523, 659, 784, 1046].slice(0, m + 1).forEach((f, i) => tone(f, f * 1.01, 0.18, 0.16, 'triangle', i * 0.1));
}
function sparks(h, b) { for (let i = 0; i < 3; i++) emitPuff(h.x, b.y + 0.4, h.z, i ? '#ffcf6a' : '#fff4c0', 0.12, 1.5 + i, 0.35); }

// ---------- admin (kode BRAINS) ----------
function adminActions() {
  return [
    { label: '🚗 Unlock all cars', fn: () => { for (const c of CARS) if (!G.owned[c.id]) G.owned[c.id] = blankEntry(c.id); saveGarage(); if (state === 'garage') guRender(); } },
    { label: '🔧 Repair car', fn: () => { clearDamage(curEntry().dmg); saveGarage(); refreshStats(); } },
    { label: '🏁 Go to garage', fn: () => { P.adminGarage = true; Admin.close(); } },
  ];
}
function openAdmin() {
  const go = () => Admin.open({ title: 'Tune Island', shop: adminShop, actions: adminActions(), onClose: () => {
    refreshMenu(); refreshStats();
    if (P.adminGarage) { P.adminGarage = false; openGarage(state === 'menu' ? 'menu' : 'world'); }
    else if (state === 'garage') { show('garage'); guRender(); }
    else show(state === 'pause' ? 'pause' : 'menu');
  } });
  if (Admin.on) go(); else Admin.ask(go);
}

// ---------- start ----------
init3d();
refreshMenu();
show('menu');
startLoop();
