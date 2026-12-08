'use strict';
// ===== Void Roller – turen, HUD, menuer og admin =====

const settings = loadSettings('vr_settings', { sound: true, shake: true });
useSettings(settings);

let state = 'menu', meters = 0, dieT = 0, hudT = 0, lastPay = 0, zoneShown = 0, topSpeed = 0;
let banner = '', banner2 = '', bannerT = 0;
let best = +(localStorage.getItem('vr_best') || 0);

// ---------- lyde ----------
function sfx(name) {
  const gaps = { gem: 35, smash: 60, land: 120 };
  if (!sfxOk(name, gaps[name] ?? 25)) return;
  switch (name) {
    case 'jump': tone(300, 900, 0.25, 0.25, 'triangle'); noise(0.2, 0.15, 800, 2500, 'bandpass', 1); break;
    case 'land': noise(0.15, 0.3, 400, 80); break;
    case 'boost': tone(200, 1200, 0.5, 0.18, 'sawtooth'); noise(0.5, 0.25, 1000, 4000, 'bandpass', 1); break;
    case 'gem': tone(1300 + Math.random() * 400, 2400, 0.12, 0.13, 'triangle'); break;
    case 'shield': tone(900, 300, 0.35, 0.3, 'square'); break;
    case 'smash': noise(0.35, 0.5, 2500, 300, 'bandpass', 1); break;
    case 'crash': noise(0.7, 0.8, 1200, 60); tone(160, 40, 0.6, 0.4, 'sawtooth'); break;
    case 'fall': tone(700, 80, 1.2, 0.3, 'sine'); break;
    case 'zone': tone(500, 500, 0.12, 0.2, 'triangle'); tone(750, 750, 0.12, 0.2, 'triangle', 0.12); tone(1000, 1000, 0.3, 0.2, 'triangle', 0.24); break;
  }
}

// ---------- turen ----------
function newRun() {
  resetTrack(); resetBall(); snapCam(); clearFx(); texts = [];
  meters = 0; dieT = 0; zoneShown = 0; bannerT = 0; topSpeed = 0; paid = false;
  state = 'play'; show(null);
}
// admin: hop frem – og ryd et stykke bane hvor man lander
function skipAhead(m) {
  ball.z += m; ensureTrack(ball.z);
  for (let z = ball.z - SEG * 2; z < ball.z + 60; z += SEG) { const s = segAt(z); if (s) { s.hole = false; s.pad = null; s.blocks = []; } }
  Object.assign(ball, { x: trackX(ball.z), y: trackY(ball.z), vx: 0, vy: 0, air: false, under: false });
  meters = ball.z;
}

function update(dt) {
  updateTexts(dt); hudT += dt;
  cam.shake = Math.max(0, cam.shake - dt * 40);
  if (bannerT > 0) bannerT -= dt;
  if (state === 'menu') {                                                // baggrund i menuen: banen ruller stille forbi
    ball.z += 9 * dt; ensureTrack(ball.z); ball.x = trackX(ball.z); ball.y = trackY(ball.z); ball.roll += 18 * dt; runT += dt; updateCam(dt);
    return;
  }
  if (state !== 'play') return;
  updateBall(dt); updateFx(dt); updateCam(dt);
  if (!ball.dead) { meters = ball.z; topSpeed = Math.max(topSpeed, ball.speed); }
  const zn = Math.floor(meters / 500);
  if (zn > zoneShown) { zoneShown = zn; banner = `${fmtNum(zn * 500)} M`; banner2 = zoneName(zn); bannerT = 2.4; sfx('zone'); }
  if (ball.dead && (dieT += dt) > 1.2) gameOver();
}

// ---------- tegning ----------
function draw(c) {
  const [ox, oy] = shakeOffset();
  c.save(); c.translate(ox, oy);
  drawWorld(c);
  c.restore();
  if (state === 'menu') return;
  drawHud(c);
}
function drawHud(c) {
  txt(c, `${fmtNum(Math.floor(meters))} m`, VW / 2, 52, 44, '#fff', 'center');
  txt(c, best ? `record ${fmtNum(best)} m` : 'no record yet', VW / 2, 74, 14, '#f0c0e8', 'center', SYS);
  txt(c, `💎 ${ball.gems}`, 24, 40, 26, '#9ff6ff');
  txt(c, `🪙 +${runCoins()}`, VW - 24, 38, 18, '#ffd860', 'right', SYS);
  if (Admin.god) txt(c, "🪂 CAN'T FALL", VW - 24, 60, 14, '#4ad0ff', 'right', SYS);
  txt(c, `${Math.round(ball.speed * 3.6)} km/h`, 24, VH - 24, 22, ball.boostT > 0 ? '#ffd040' : '#fff', 'left');
  if (ball.boostT > 0) {
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(24, VH - 60, 160, 10);
    c.fillStyle = '#ffd040'; c.fillRect(24, VH - 60, 160 * clamp(ball.boostT / boostTime(), 0, 1), 10);
    txt(c, '⚡ BOOST', 24, VH - 66, 13, '#ffd040', 'left', SYS);
  }
  if (ball.shield > 0) txt(c, '🛡️'.repeat(Math.min(5, ball.shield)), VW - 24, VH - 24, 26, '#fff', 'right', SYS);
  if (bannerT > 0) {
    c.globalAlpha = Math.min(1, bannerT * 2);
    txt(c, banner, VW / 2, VH * 0.3, 62, '#ff7ae0', 'center');
    if (banner2) txt(c, banner2, VW / 2, VH * 0.3 + 34, 20, '#fff', 'center', SYS);
    c.globalAlpha = 1;
  }
}

// ---------- menuer, taster og admin ----------
function updateBest() {
  document.getElementById('bestTxt').textContent = best ? `Record: ${fmtNum(best)} m` : '';
  document.getElementById('coinTxt').textContent = `🪙 ${fmtNum(shop.coins)} coins`;
}
function updateOverCoins() {
  document.getElementById('overCoins').textContent = `🪙 +${lastPay} coins · you have ${fmtNum(shop.coins)} in total`;
}
function demoReset() { resetTrack(); resetBall(); snapCam(); clearFx(); }
let shopFrom = 'menu', settingsFrom = 'menu';
function openAdmin() {
  const inRun = state === 'pause', back = state === 'pause' ? 'pause' : state === 'over' ? 'over' : 'menu';
  const go = () => Admin.open({
    title: 'Void Roller', shop, actions: inRun ? [
      { label: "🪂 Can't fall", toggle: () => Admin.god, fn: () => Admin.setGod(!Admin.god) },
      { label: '⏩ Skip 500 m ahead', fn: () => skipAhead(500) },
      { label: '🛡️ +1 shield', fn: () => { ball.shield = Math.min(5, ball.shield + 1); } },
    ] : [],
    onClose: () => { if (back === 'over') updateOverCoins(); else updateBest(); show(back); },
  });
  if (Admin.on) go(); else Admin.ask(go);
}
function doAct(act) {
  if (act === 'start') { payout(); newRun(); }
  else if (act === 'resume') { state = 'play'; show(null); }
  else if (act === 'menu') { payout(); state = 'menu'; demoReset(); show('menu'); updateBest(); }
  else if (act === 'shop') { shopFrom = state === 'over' ? 'over' : 'menu'; showShopScreen(shop); }
  else if (act === 'shopBack') { if (shopFrom === 'over') { updateOverCoins(); show('over'); } else { updateBest(); show('menu'); } }
  else if (act === 'settings') { settingsFrom = state === 'pause' ? 'pause' : 'menu'; refreshToggles(); show('settings'); }
  else if (act === 'back') show(settingsFrom);
  else if (act === 'games') { payout(); location.href = '../index.html'; }
  else if (act === 'admin') openAdmin();
}
function onKey(code) {
  if (Admin.isOpen()) return;
  if (state === 'play' && (code === 'Escape' || code === 'KeyP')) { state = 'pause'; show('pause'); }
  else if (state === 'pause' && (code === 'Escape' || code === 'KeyP')) { state = 'play'; show(null); }
}
function onBlur() { if (state === 'play') { state = 'pause'; show('pause'); } }
function gameOver() {
  if (state !== 'play') return;
  state = 'over';
  const m = Math.floor(meters), rec = m > best;
  if (rec) { best = m; localStorage.setItem('vr_best', best); }
  lastPay = payout(); updateOverCoins();
  document.getElementById('overTitle').textContent = ball.deathBy === 'block' ? 'YOU CRASHED' : 'YOU FELL';
  document.getElementById('overStats').innerHTML =
    `Distance: <b>${fmtNum(m)} m</b>${rec ? ' · 🏆 <b style="color:#ffd860">NEW RECORD!</b>' : ''}<br>
     Crystals: <b>${ball.gems}</b> · Top speed: <b>${Math.round(topSpeed * 3.6)} km/h</b><br>
     Record: <b>${fmtNum(best)} m</b>`;
  show('over');
}

demoReset(); updateBest(); show('menu');
startLoop();
