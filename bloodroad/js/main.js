'use strict';
// ===== Blood Road – turen: kamera, afstand, HUD, motorlyd, menuer og admin =====

const settings = loadSettings('br_settings', { sound: true, gore: true, shake: true });
useSettings(settings);

let state = 'menu', meters = 0, kills = 0, roadkills = 0, shotKills = 0, scrap = 0, combo = 0, comboT = 0, bestCombo = 0, topKmh = 0;
let dyingT = 0, endReason = '', banner = '', banner2 = '', bannerT = 0, adminNitro = false, lastPay = 0, nextMilestone = 1000;
let carScr = VH * 0.7, cleanT = 0, bloodT = 0, hudT = 0;
let best = +(localStorage.getItem('br_best') || 0);

// ---------- lyde ----------
function sfx(name) {
  const gaps = { scrap: 40, gun: 30, hit: 40, claw: 200, scrape: 90, groan: 900, splat: 30, pop: 30 };
  if (!sfxOk(name, gaps[name] ?? 25)) return;
  switch (name) {
    case 'splat': noise(0.25, 0.6, 900, 120, 'lowpass', 2); tone(120, 50, 0.15, 0.25); break;
    case 'crunch': noise(0.45, 0.85, 600, 60); tone(80, 30, 0.35, 0.45, 'square'); break;
    case 'pop': noise(0.18, 0.4, 1400, 300, 'bandpass', 2); break;
    case 'gun': noise(0.06, 0.28, 3600, 900, 'bandpass', 1); tone(240, 90, 0.05, 0.1, 'square'); break;
    case 'hit': noise(0.05, 0.18, 1200, 500, 'bandpass', 3); break;
    case 'boom': noise(1, 1, 1200, 40); tone(60, 20, 0.8, 0.7); break;
    case 'carboom': noise(1.6, 1, 900, 30); tone(50, 18, 1.2, 0.8); noise(0.8, 0.5, 3000, 300, 'bandpass', 1, 0.1); break;
    case 'crash': noise(0.5, 0.9, 2500, 200, 'bandpass', 1); tone(140, 40, 0.3, 0.4, 'square'); break;
    case 'scrape': noise(0.15, 0.22, 4000, 2500, 'bandpass', 4); break;
    case 'fuel': tone(400, 800, 0.12, 0.2, 'triangle'); tone(600, 1200, 0.12, 0.2, 'triangle', 0.08); break;
    case 'scrap': tone(1200, 1600, 0.05, 0.1, 'square'); break;
    case 'wrench': tone(500, 1000, 0.2, 0.2, 'triangle'); tone(800, 1400, 0.15, 0.15, 'triangle', 0.1); break;
    case 'nitroUp': tone(300, 1200, 0.25, 0.18, 'sawtooth'); break;
    case 'nitro': noise(0.7, 0.45, 700, 3200, 'bandpass', 1); break;
    case 'overheat': noise(0.6, 0.3, 6000, 2000, 'highpass'); break;
    case 'latch': tone(110, 70, 0.4, 0.25, 'sawtooth'); break;
    case 'claw': noise(0.1, 0.25, 3000, 1500, 'bandpass', 3); break;
    case 'fling': noise(0.3, 0.4, 1500, 200); break;
    case 'skid': noise(0.6, 0.35, 3000, 1800, 'bandpass', 6); break;
    case 'wood': noise(0.25, 0.5, 1800, 300, 'bandpass', 2); break;
    case 'horde': tone(110, 55, 1.2, 0.3, 'sawtooth'); tone(165, 80, 1.2, 0.22, 'sawtooth'); break;
    case 'milestone': tone(600, 900, 0.15, 0.2, 'triangle'); tone(900, 1350, 0.2, 0.2, 'triangle', 0.12); break;
    case 'sputter': tone(90, 40, 0.5, 0.25, 'sawtooth'); noise(0.3, 0.2, 400, 100, 'lowpass', 1, 0.3); break;
    case 'groan': tone(rand(70, 110), rand(40, 60), 0.6, 0.08, 'sawtooth'); break;
    case 'roar': tone(90, 45, 1.0, 0.4, 'sawtooth'); noise(0.9, 0.35, 700, 120, 'bandpass', 1); break;
    case 'horn': tone(220, 220, 0.5, 0.22, 'square'); tone(277, 277, 0.5, 0.16, 'square'); break;
    case 'stomp': noise(0.6, 0.9, 500, 40); tone(60, 25, 0.5, 0.6); break;
    case 'spit': noise(0.2, 0.35, 1800, 400, 'bandpass', 2); break;
    case 'sizzle': noise(0.5, 0.2, 5000, 2500, 'highpass'); break;
    case 'bossdie': noise(1.5, 1, 800, 30); tone(120, 30, 1.4, 0.6, 'sawtooth'); break;
  }
}
// motoren: én tone der hele tiden følger farten
let eng = null;
function engineSound() {
  if (!actx) return;
  const t = actx.currentTime;
  if (!eng) {
    const o = actx.createOscillator(), o2 = actx.createOscillator(), f = actx.createBiquadFilter(), g = actx.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(g); g.connect(master); o.start(); o2.start();
    eng = { o, o2, f, g };
  }
  const on = state === 'play' && !car.dead && kit.sound, sp = Math.min(1.6, Math.abs(car.v) / topSpeed());
  const hz = 38 + sp * 70 + (car.boost ? 25 : 0);
  eng.o.frequency.setTargetAtTime(hz, t, 0.08); eng.o2.frequency.setTargetAtTime(hz * 0.5, t, 0.08);
  eng.f.frequency.setTargetAtTime(280 + sp * 900, t, 0.1);
  eng.g.gain.setTargetAtTime(on ? 0.045 + sp * 0.045 : 0, t, 0.08);
}

// ---------- turen ----------
function newGame() {
  meters = 0; kills = roadkills = shotKills = scrap = combo = bestCombo = 0; comboT = 0; topKmh = 0; endReason = ''; dyingT = 0;
  zombies = []; obstacles = []; pickups = []; bullets = []; texts = []; resetWorld(); resetBosses();
  resetCar(); carScr = VH * 0.7; camY = car.y - carScr; resetSpawner(); genAhead();
  nextMilestone = 1000; paid = false;
  banner = 'DRIVE!'; banner2 = 'W to gas · hold click to shoot · grab the fuel cans'; bannerT = 2.6;
}
function wreckCar() {
  car.dead = true; endReason = 'wrecked'; dyingT = 1.8;
  banner = 'WRECKED!'; banner2 = ''; bannerT = 1.8;
  sfx('carboom'); shake(24);
  explode(car.x, car.y, 140, 1.2);
}
function addCombo() {
  combo = comboT > 0 ? combo + 1 : 1; comboT = 1.6;
  bestCombo = Math.max(bestCombo, combo);
  if (combo >= 5 && combo % 5 === 0) floatText(car.x, car.y - camY - 90, `ROADKILL x${combo}!`, '#ff3030', 30, 1.3);
}

function update(dt) {
  updateTexts(dt); hudT += dt;
  cam.shake = Math.max(0, cam.shake - dt * 40);
  if (bannerT > 0) bannerT -= dt;
  engineSound();
  if (state !== 'play') return;
  updateCar(dt);
  // kameraet: bilen ligger lavere på skærmen jo hurtigere den kører (så man kan se længere frem)
  const want = lerp(VH * 0.66, VH * 0.8, clamp(car.v / topSpeed(), 0, 1));
  carScr += (want - carScr) * Math.min(1, dt * 2);
  camY = car.y - carScr;
  meters = Math.max(meters, -car.y / PX_M);
  topKmh = Math.max(topKmh, car.v / PX_M * 3.6);
  if (meters >= nextMilestone) {
    banner = `${fmtNum(nextMilestone)} M`; banner2 = 'Keep driving!'; bannerT = 2; sfx('milestone');
    nextMilestone += 1000;
  }
  genAhead();
  updateZombies(dt); updateRoadBoss(dt); updateBullets(dt); carObstacles(dt); updatePickups(dt); updateGore(dt);
  if (comboT > 0 && (comboT -= dt) <= 0) combo = 0;
  if ((bloodT -= dt) <= 0) { bloodT = 0.2; checkBloodyTires(); }
  if ((cleanT -= dt) <= 0) {
    cleanT = 0.5; cleanupWorld();
    obstacles = obstacles.filter(o => !o.dead && o.y - o.h / 2 - camY < VH + 200);
  }
  for (const o of obstacles) if (o.burn && chance(dt * 6) && o.y - camY > -100 && o.y - camY < VH + 50) addFx('fire', o.x + rand(-14, 14), o.y + rand(-20, 20), rand(8, 16), rand(0.3, 0.6), rand(-15, 15), rand(-50, -20));
  for (let k = Math.floor(camY / BLOCK); k <= Math.floor((camY + VH) / BLOCK); k++) for (const side of [0, 1]) {
    if (burningAt(k, side) && !crossAt(k) && chance(dt * 7)) {
      const x = side ? WALL_R + 90 + hash(k) * 140 : 60 + hash(k) * 140, y = k * BLOCK + 80 + hash(k + 1) * 200;
      addFx(chance(0.6) ? 'fire' : 'smoke', x + rand(-40, 40), y + rand(-30, 30), rand(10, 22), rand(0.5, 1), rand(-10, 10), rand(-40, -10));
    }
  }
  if (zombies.length && chance(dt * 0.4)) sfx('groan');
  // slut: bilen er smadret – eller tom for benzin og holder stille
  if (car.dead) { if ((dyingT -= dt) <= 0) gameOver(); }
  else if (car.fuel <= 0 && Math.abs(car.v) < 6) {
    if (endReason !== 'fuel') { endReason = 'fuel'; dyingT = 1.4; banner = 'OUT OF FUEL'; banner2 = ''; bannerT = 2; sfx('sputter'); }
    else if ((dyingT -= dt) <= 0) gameOver();
  } else if (endReason === 'fuel') endReason = '';
}

// ---------- tegning ----------
function drawScene(c) {
  drawCity(c); drawDecals(c);
  for (const o of obstacles) if (o.kind === 'oil' && !o.dead) drawObstacle(c, o);
  drawPuddles(c); drawBossWarn(c);
  for (const p of pickups) drawPickup(c, p);
  for (const o of obstacles) if (o.kind !== 'oil' && !o.dead) drawObstacle(c, o);
  for (const e of zombies) if (!e.latched) drawZombie(c, e);
  drawRoadBoss(c);
  drawCar(c);
  for (const e of zombies) if (e.latched) drawZombie(c, e);
  drawBullets(c); drawThrown(c); drawFlying(c);
  c.fillStyle = 'rgba(10,12,34,0.26)'; c.fillRect(-30, -30, VW + 60, VH + 60);      // skumring
  drawHeadlights(c); drawFx(c); drawTexts(c);
}
function draw(c) {
  const [ox, oy] = shakeOffset();
  c.save(); c.translate(ox, oy); drawScene(c); c.restore();
  if (state === 'menu') return;
  drawHud(c);
}
function hudBar(c, x, y, label, k, col, extra) {
  txt(c, label, x, y - 5, 12, '#ddd', 'left', SYS);
  if (extra) txt(c, extra, x + 230, y - 5, 12, '#fff', 'right', SYS);
  c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 3, y - 2, 236, 16);
  c.fillStyle = '#2a1a10'; c.fillRect(x, y, 230, 12);
  c.fillStyle = col; c.fillRect(x, y, 230 * clamp(k, 0, 1), 12);
}
function speedometer(c, x, y) {
  const kmh = Math.max(0, car.v) / PX_M * 3.6, R = 86, MAX = 260;
  c.fillStyle = 'rgba(0,0,0,0.55)'; c.beginPath(); c.arc(x, y, R + 10, Math.PI, 0); c.fill();
  c.strokeStyle = '#444'; c.lineWidth = 8; c.beginPath(); c.arc(x, y, R - 6, Math.PI, 0); c.stroke();
  c.strokeStyle = car.boost ? '#4ab0ff' : '#f0c030'; c.beginPath(); c.arc(x, y, R - 6, Math.PI, Math.PI + Math.PI * clamp(kmh / MAX, 0, 1)); c.stroke();
  c.strokeStyle = '#bbb'; c.lineWidth = 2;
  for (let v = 0; v <= MAX; v += 20) { const a = Math.PI + Math.PI * v / MAX, r0 = v % 60 ? R - 18 : R - 24; c.beginPath(); c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); c.lineTo(x + Math.cos(a) * (R - 12), y + Math.sin(a) * (R - 12)); c.stroke(); }
  const a = Math.PI + Math.PI * clamp(kmh / MAX, 0, 1);
  c.strokeStyle = '#ff3a2a'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * (R - 16), y + Math.sin(a) * (R - 16)); c.stroke();
  txt(c, `${Math.round(kmh)}`, x, y - 18, 30, '#fff', 'center');
  txt(c, 'km/h', x, y - 2, 12, '#bbb', 'center', SYS);
}
function drawHud(c) {
  const blink = ((hudT * 4) | 0) % 2;
  drawBossBar(c);
  txt(c, `${fmtNum(meters)} m`, 24, 48, 42, '#fff');
  txt(c, `record ${fmtNum(best)} m`, 26, 70, 14, '#bbb', 'left', SYS);
  if (Admin.god) txt(c, '🛡 GOD MODE', 26, 92, 14, '#4ad0ff', 'left', SYS);
  txt(c, `${kills} KILLS`, VW - 24, 44, 28, '#fff', 'right');
  txt(c, `${roadkills} run over · ${shotKills} shot · ${scrap} scrap`, VW - 24, 66, 14, '#bbb', 'right', SYS);
  txt(c, `🪙 +${runCoins()}`, VW - 24, 88, 15, '#ffd860', 'right', SYS);
  if (combo >= 3) txt(c, `ROADKILL x${combo}`, VW - 24, 120, 26, '#ff4040', 'right');
  const hk = car.hp / car.max, fk = car.fuel / car.fuelMax;
  hudBar(c, 24, VH - 130, 'ARMOR', hk, hk > 0.3 ? '#6ad05a' : blink ? '#ff4040' : '#900', `${Math.ceil(car.hp)} / ${car.max}`);
  hudBar(c, 24, VH - 98, 'FUEL', fk, fk > 0.2 ? '#f0c030' : blink ? '#ff4040' : '#900', `${Math.round(fk * 100)}%`);
  hudBar(c, 24, VH - 66, 'NITRO  (Space)', car.nitro / car.nitroMax, '#3a9cff', adminNitro ? '∞' : '');
  hudBar(c, 24, VH - 34, car.over ? 'GUN OVERHEATED!' : 'GUN HEAT', car.heat / 100, car.over ? (blink ? '#ff4040' : '#a02010') : '#ff8a30', '');
  speedometer(c, VW - 120, VH - 22);
  // pil mod næste benzindunk, hvis den er længere fremme end skærmen
  let fuelP = null;
  for (const p of pickups) if (p.kind === 'fuel' && p.y < camY + 10 && (!fuelP || p.y > fuelP.y)) fuelP = p;
  if (fuelP && camY - fuelP.y < 1400) {
    const d = Math.max(0, Math.round((car.y - fuelP.y) / PX_M));
    c.fillStyle = 'rgba(240,192,48,0.9)'; c.beginPath(); c.moveTo(fuelP.x - 9, 12); c.lineTo(fuelP.x + 9, 12); c.lineTo(fuelP.x, 2); c.fill();
    txt(c, `⛽ ${d} m`, fuelP.x, 32, 14, '#f0c030', 'center', SYS);
  }
  if (!car.dead) {
    if (car.fuel <= 0) { if (blink) txt(c, 'OUT OF FUEL – roll to a can!', VW / 2, VH * 0.45, 30, '#ff4040', 'center'); }
    else if (fk < 0.2 && blink) txt(c, 'LOW FUEL', VW / 2, VH * 0.45, 30, '#ffb030', 'center');
  }
  if (bannerT > 0) {
    c.globalAlpha = Math.min(1, bannerT * 2);
    txt(c, banner, VW / 2, VH * 0.28, 60, '#f0c030', 'center');
    if (banner2) txt(c, banner2, VW / 2, VH * 0.28 + 36, 20, '#fff', 'center', SYS);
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
function killAllZombies() { for (const e of zombies) if (!e.dead) killZombie(e, 'boom'); }
function jumpAhead() {
  car.y -= 500 * PX_M; meters = Math.max(meters, -car.y / PX_M);
  zombies = []; obstacles = []; pickups = []; bullets = []; resetWorld();
  camY = car.y - carScr; genY = car.y - 260;
  nextHorde = Math.max(nextHorde, meters + 200); nextMilestone = Math.max(nextMilestone, Math.ceil(meters / 1000) * 1000);
  genAhead();
}
function sendHorde() {
  for (let i = 0; i < 18; i++) spawnZombie(chance(0.75) ? 'walker' : 'runner', rand(ROAD_L + 16, ROAD_R - 16), car.y - rand(480, 820));
  banner = 'HORDE AHEAD!'; banner2 = ''; bannerT = 2;
}
let shopFrom = 'menu', settingsFrom = 'menu';
function openAdmin() {
  const inRun = state === 'pause', back = state === 'pause' ? 'pause' : state === 'over' ? 'over' : 'menu';
  const go = () => Admin.open({
    title: 'Blood Road', shop, actions: inRun ? [
      { label: '💀 Kill all zombies', fn: killAllZombies },
      { label: '⏩ Jump 500 m ahead', fn: jumpAhead },
      { label: '🧟 Send a horde', fn: sendHorde },
      { label: '⛽ Full fuel + repair', fn: () => { car.fuel = car.fuelMax; car.hp = car.max; car.nitro = car.nitroMax; } },
      { label: '🚀 ∞ Nitro', toggle: () => adminNitro, fn: () => { adminNitro = !adminNitro; } },
      { label: '👑 Send a boss', fn: () => { if (!boss) startRoadBoss(); } },
    ] : [],
    onClose: () => { if (back === 'over') updateOverCoins(); else updateBest(); show(back); },
  });
  if (Admin.on) go(); else Admin.ask(go);
}
function doAct(act) {
  if (act === 'start') { payout(); newGame(); state = 'play'; show(null); }
  else if (act === 'resume') { state = 'play'; show(null); }
  else if (act === 'menu') { payout(); state = 'menu'; show('menu'); updateBest(); }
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
function onBlur() { if (state === 'play') { state = 'pause'; show('pause'); } engineSound(); }   // sluk motoren nu – en skjult fane får ingen flere frames
function gameOver() {
  if (state !== 'play') return;
  state = 'over';
  const m = Math.floor(meters);
  if (m > best) { best = m; localStorage.setItem('br_best', best); }
  lastPay = payout(); updateOverCoins();
  document.getElementById('overTitle').textContent = endReason === 'fuel' ? 'OUT OF FUEL' : 'YOUR CAR IS WRECKED';
  document.getElementById('overStats').innerHTML =
    `You drove <b>${fmtNum(m)} m</b><br>
     Zombies run over: <b>${roadkills}</b> · shot: <b>${shotKills}</b> · total: <b>${kills}</b><br>
     Best roadkill streak: <b>x${bestCombo}</b> · Top speed: <b>${Math.round(topKmh)} km/h</b> · Scrap: <b>${scrap}</b><br>
     Record: <b>${fmtNum(best)} m</b>`;
  show('over');
}

// vejen ses bag menuen – med bilen parkeret ved start
newGame(); paid = true; banner = ''; bannerT = 0;
updateBest(); show('menu');
startLoop();
