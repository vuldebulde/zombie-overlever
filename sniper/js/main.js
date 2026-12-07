'use strict';
// ===== Rooftop Sniper – runden: bølger, skud, kikkertsigte, HUD, menuer og admin =====

const settings = loadSettings('sn_settings', { sound: true, gore: true, shake: true });
useSettings(settings);

let state = 'menu', wave = 0, toSpawn = [], spawnT = 0, betweenT = 0;
let kills = 0, headshots = 0, shots = 0, hits = 0, combo = 0, bestCombo = 0, score = 0, saved = 0, civShot = 0;
let ammo = 5, boltT = 0, reloadT = 0, breath = 2.4, gasp = 0, holding = false, swayT = 0, slowT = 0;
let flashT = 0, hurtFlash = 0, banner = '', banner2 = '', bannerT = 0, adminAmmo = false, lastPay = 0;
let booms = [];
const barricade = { hp: 100, max: 100 };
let best = +(localStorage.getItem('sn_best') || 0), bestScore = +(localStorage.getItem('sn_best_score') || 0);

// ---------- lyde ----------
function sfx(name) {
  const gaps = { groan: 700, thud: 120, hit: 40, boom: 90, ping: 60 };
  if (!sfxOk(name, gaps[name] ?? 25)) return;
  switch (name) {
    case 'shot': noise(0.35, 0.95, 4200, 180); tone(150, 40, 0.3, 0.5, 'sawtooth'); noise(0.6, 0.18, 1200, 200, 'lowpass', 1, 0.22); break;
    case 'bolt': tone(1300, 800, 0.04, 0.14, 'square'); tone(900, 600, 0.05, 0.14, 'square', 0.12); break;
    case 'reload': noise(0.12, 0.25, 2000, 600, 'bandpass', 3); tone(700, 500, 0.05, 0.12, 'square', 0.2); break;
    case 'reloaded': tone(1100, 700, 0.05, 0.15, 'square'); tone(1500, 1500, 0.04, 0.12, 'square', 0.08); break;
    case 'dry': tone(2200, 2200, 0.02, 0.08, 'square'); break;
    case 'head': noise(0.4, 0.8, 1100, 70, 'lowpass', 4); tone(1500, 1500, 0.09, 0.12, 'triangle'); break;
    case 'hit': noise(0.14, 0.45, 900, 200, 'bandpass', 2); break;
    case 'boom': noise(1.1, 1, 1400, 40); tone(70, 22, 0.9, 0.8); break;
    case 'ping': tone(2400, 1800, 0.12, 0.15, 'triangle'); break;
    case 'groan': tone(rand(70, 110), rand(40, 60), 0.6, 0.1, 'sawtooth'); break;
    case 'thud': noise(0.15, 0.35, 500, 80); break;
    case 'slow': tone(420, 60, 0.7, 0.22); break;
    case 'gasp': noise(0.4, 0.2, 1800, 500, 'bandpass', 2); break;
    case 'saved': tone(600, 900, 0.12, 0.2, 'triangle'); tone(900, 1300, 0.15, 0.2, 'triangle', 0.1); break;
    case 'scream': tone(900, 500, 0.45, 0.14, 'triangle'); break;
    case 'wave': tone(110, 55, 1.2, 0.3, 'sawtooth'); tone(165, 80, 1.2, 0.22, 'sawtooth'); break;
  }
}

// ---------- runden ----------
function newGame() {
  resetWorld(); zombies = []; texts = []; booms = [];
  kills = headshots = shots = hits = combo = bestCombo = score = saved = civShot = 0;
  barricade.max = barricadeMax(); barricade.hp = barricade.max;
  ammo = magSize(); boltT = reloadT = 0; breath = breathMax(); gasp = 0; slowT = 0; hurtFlash = 0;
  paid = false;
  startWave(1);
}
const WEIGHTS = n => [['walker', 10], ['runner', n >= 2 ? 2 + n * 0.4 : 0], ['crawler', n >= 3 ? 2 : 0],
  ['helmet', n >= 3 ? 1.5 + n * 0.3 : 0], ['bloater', n >= 4 ? 1.6 : 0]];
function weighted(list) {
  let r = Math.random() * list.reduce((s, x) => s + x[1], 0);
  for (const [k, w] of list) if ((r -= w) <= 0) return k;
  return list[0][0];
}
function buildWave(n) {
  const list = [], W = WEIGHTS(n);
  for (let i = 0; i < 5 + n * 3; i++) list.push(weighted(W));
  if (n >= 2 && chance(0.6)) list.splice(randi(0, list.length), 0, 'civilian');
  if (n >= 6 && chance(0.4)) list.splice(randi(0, list.length), 0, 'civilian');
  if (n % 5 === 0) for (let i = 0; i < Math.floor(n / 15) + 1; i++) list.splice(Math.floor(list.length / 2), 0, 'brute');
  return list;
}
function startWave(n) {
  wave = n; toSpawn = buildWave(n); spawnT = 1.2; betweenT = 0;
  banner = `WAVE ${n}`; banner2 = toSpawn.includes('brute') ? 'A BRUTE IS COMING – it takes 3× damage from headshots' : n === 1 ? 'Protect the barricade!' : '';
  bannerT = 2.6; sfx('wave');
}
function waveCleared() {
  const fix = 5 + 10 * up('repair');
  barricade.hp = Math.min(barricade.max, barricade.hp + fix);
  ammo = magSize(); reloadT = 0;
  betweenT = 3.5; banner = `WAVE ${wave} CLEARED`; banner2 = `Barricade +${fix} HP`; bannerT = 3;
}
function spawnInterval() { return Math.max(0.45, 2.3 - wave * 0.12) * rand(0.6, 1.4); }
function damageBarricade(n) {
  if (Admin.god || state !== 'play') return;               // god mode: barrikaden kan ikke tage skade
  barricade.hp -= n; hurtFlash = 0.25;
  if (barricade.hp <= 0) { barricade.hp = 0; gameOver(); }
}
function registerKill(e, how) {
  if (how === 'head') { headshots++; combo++; bestCombo = Math.max(bestCombo, combo); }
  else if (how === 'body') combo = 0;
  const pts = Math.round(e.T.pts * (how === 'head' ? 2 : 1) * (1 + combo * 0.25));
  score += pts;
  if (how === 'head') {
    const h = headOf(e);
    floatText(h.x, h.y - 20, combo >= 2 ? `HEADSHOT x${combo}` : 'HEADSHOT!', '#ff3030', 24 + Math.min(combo, 8) * 2);
    if (slowT <= 0) sfx('slow');
    slowT = slowTime(); sfx('head');
  }
  if (e.T.bloat) queueBoom(e.x, footY(e.z) - 40 * sizeOf(e), e.z, 115, 220, 0.12);
}
function queueBoom(x, y, z, R, dmg, delay) { booms.push({ x, y, z, R, dmg, t: delay }); }
function updateBooms(dt) {
  for (const b of booms) if ((b.t -= dt) <= 0) { b.done = true; explodeAt(b.x, b.y, b.z, b.R, b.dmg); }
  booms = booms.filter(b => !b.done);
}
function explodeAt(x, y, z, R, dmg) {
  const s = scaleAt(z);
  addFx('flash', x, y, R * s * 1.3, 0.4); shake(10); sfx('boom');
  spray(x, y, footY(z), 30, 0, -1, 3.1, 380 * s, s);
  for (const e of zombies) {
    if (e.dead || e.T.civ) continue;                          // de civile skånes
    const d = Math.hypot((e.x - x) / s, (e.z - z) * 500);
    if (d > R) continue;
    const dd = dmg * (1 - d / R * 0.5);
    if (dd >= e.hp) killZombie(e, 'boom'); else { e.hp -= dd; e.flash = 0.1; }
  }
}

// ---------- skud ----------
function swayOffset() {
  const A = swayAmp() * (holding ? 0.12 : gasp > 0 ? 1.8 : 1), t = swayT;
  return [Math.sin(t * 0.9) * A + Math.sin(t * 2.3) * A * 0.4, Math.cos(t * 1.3) * A * 0.8 + Math.sin(t * 3.1) * A * 0.25];
}
function aimPoint() { const [sx, sy] = swayOffset(); return [mouse.x + sx, mouse.y + sy]; }
function startReload() {
  if (reloadT > 0 || ammo >= magSize()) return;
  reloadT = reloadTime(); sfx('reload');
}
// hvad ligger under sigtet? Nærmeste først (størst z). Biler og tønder stopper kuglen.
function traceShot(ax, ay) {
  const list = [];
  for (const e of zombies) if (!e.dead) list.push(e);
  for (const p of PROPS) list.push({ prop: p, z: p.z });
  list.sort((a, b) => b.z - a.z);
  const out = [];
  for (const t of list) {
    if (t.prop) { const b = propBox(t.prop); if (ax >= b.x0 && ax <= b.x1 && ay >= b.y0 && ay <= b.y1) { out.push({ prop: t.prop }); break; } continue; }
    const h = headOf(t), bd = bodyOf(t);
    if (dist(ax, ay, h.x, h.y) <= h.r * 1.15) out.push({ e: t, head: true });
    else if (ax >= bd.x0 && ax <= bd.x1 && ay >= bd.y0 && ay <= bd.y1) out.push({ e: t, head: false });
  }
  return out;
}
function fire() {
  if (reloadT > 0 || boltT > 0) { sfx('dry'); return; }
  if (ammo <= 0 && !adminAmmo) { startReload(); return; }
  if (!adminAmmo) ammo--;
  shots++; boltT = boltTime(); flashT = 0.08; shake(4); sfx('shot');
  const [ax, ay] = aimPoint();
  let pierce = up('pierce'), hitAny = false;
  for (const h of traceShot(ax, ay)) {
    hitAny = true;
    if (h.prop) { addFx('spark', ax, ay, 14, 0.25); sfx('ping'); break; }
    const e = h.e; hits++;
    if (e.T.civ) {
      damageZombie(e, 999, h.head, ax, ay); combo = 0;
      barricade.hp = Math.max(1, barricade.hp - 20);
      floatText(ax, ay - 30, "DON'T SHOOT CIVILIANS! −20", '#ffd060', 22, 1.6); sfx('scream');
    } else if (h.head && e.helmet) {
      e.helmet = false; e.hp -= 25; e.flash = 0.08; sfx('ping');
      gib(ax, ay, footY(e.z), sizeOf(e), 'chunk', 120, -200);
      floatText(ax, ay - 24, 'HELMET OFF!', '#cfd8dc', 18);
    } else if (h.head) {
      damageZombie(e, e.T.brute ? bodyDmg() * 3 : e.hp + 1, true, ax, ay);
    } else {
      sfx('hit');
      if (!damageZombie(e, bodyDmg(), false, ax, ay)) combo = 0;
    }
    if (up('boom') && chance(0.1 * up('boom'))) queueBoom(ax, ay, e.z, 85, 130, 0.05);
    if (pierce-- <= 0) break;
  }
  if (!hitAny) { combo = 0; if (ay > FAR_Y - 30) addFx('dust', ax, Math.max(ay, FAR_Y), 8, 0.45); }
}

// ---------- update ----------
function update(dt) {
  updateTexts(dt);
  cam.shake = Math.max(0, cam.shake - dt * 40);
  if (bannerT > 0) bannerT -= dt;
  if (state !== 'play') return;
  swayT += dt;
  const want = keys.ShiftLeft || keys.ShiftRight || keys.Space;
  holding = want && breath > 0 && gasp <= 0;
  if (holding) { breath -= dt; if (breath <= 0) { breath = 0; gasp = 1.3; sfx('gasp'); } }
  else { breath = Math.min(breathMax(), breath + dt * 0.6); if (gasp > 0) gasp -= dt; }
  if (boltT > 0 && (boltT -= dt) <= 0) { sfx('bolt'); if (ammo <= 0 && !adminAmmo) startReload(); }
  if (reloadT > 0 && (reloadT -= dt) <= 0) { reloadT = 0; ammo = magSize(); sfx('reloaded'); }
  if (mouse.pressed) fire();
  if (state !== 'play') return;                                  // skuddet kan have afsluttet runden
  if (slowT > 0) slowT -= dt;
  const wdt = dt * (slowT > 0 ? 0.3 : 1);
  if (betweenT > 0) { if ((betweenT -= dt) <= 0) startWave(wave + 1); }
  else {
    if (toSpawn.length && (spawnT -= wdt) <= 0) {
      const t = toSpawn.shift();
      spawnZombie(t, t === 'brute' ? rand(0.25, 0.75) : rand(0.04, 0.96));
      if (t !== 'brute' && wave >= 4 && chance(0.15) && toSpawn.length) { const t2 = toSpawn.shift(); spawnZombie(t2); }   // nogle gange to ad gangen
      spawnT = spawnInterval();
    }
    if (!toSpawn.length && !zombies.some(e => !e.dead && !e.T.civ)) waveCleared();
  }
  updateZombies(wdt); updateBooms(wdt); updateGore(wdt);
  if (hurtFlash > 0) hurtFlash -= dt;
  if (flashT > 0) flashT -= dt;
}

// ---------- tegning ----------
function drawScene(c, lens) {
  c.drawImage(bgCv, 0, 0); c.drawImage(decCv, 0, 0);
  const list = [];
  for (const p of PROPS) list.push({ z: p.z, p });
  for (const e of zombies) list.push({ z: e.z, e });
  list.sort((a, b) => a.z - b.z);
  for (const it of list) if (it.p) drawProp(c, it.p); else drawZombie(c, it.e);
  drawGore(c); drawFx(c);
  if (!lens) drawTexts(c);
}
function draw(c) {
  const [ox, oy] = shakeOffset();
  c.save(); c.translate(ox, oy); drawScene(c, false); c.restore();
  if (state === 'menu') return;
  if (slowT > 0) {                                              // slowmotion: blålig kant
    const g = c.createRadialGradient(VW / 2, VH / 2, VH * 0.35, VW / 2, VH / 2, VH * 0.85);
    g.addColorStop(0, 'rgba(40,60,120,0)'); g.addColorStop(1, `rgba(40,60,120,${Math.min(0.55, slowT * 1.5)})`);
    c.fillStyle = g; c.fillRect(0, 0, VW, VH);
  }
  if (hurtFlash > 0) { c.fillStyle = `rgba(160,0,0,${hurtFlash})`; c.fillRect(0, 0, BARRIER_X + 40, VH); }
  drawScope(c);
  drawHud(c);
}
function drawScope(c) {
  const R = lensR(), mx = mouse.x, my = mouse.y, [ax, ay] = aimPoint(), Z = 2.6;
  const kick = boltT > 0 ? Math.max(0, (boltT - boltTime() + 0.18) / 0.18) : 0;      // rekyl lige efter skuddet
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.rect(0, 0, VW, VH); c.moveTo(mx + R, my); c.arc(mx, my, R, 0, Math.PI * 2, true); c.fill();
  c.save();
  c.beginPath(); c.arc(mx, my, R, 0, Math.PI * 2); c.clip();
  c.fillStyle = '#000'; c.fillRect(mx - R, my - R, R * 2, R * 2);
  c.translate(mx, my - kick * 40); c.scale(Z, Z); c.translate(-ax, -ay);
  drawScene(c, true);
  c.restore();
  const v = c.createRadialGradient(mx, my, R * 0.7, mx, my, R);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${0.65 + kick * 0.3})`);
  c.fillStyle = v; c.beginPath(); c.arc(mx, my, R, 0, Math.PI * 2); c.fill();
  // trådkors
  c.strokeStyle = 'rgba(0,0,0,0.9)'; c.lineWidth = 1.6; c.beginPath();
  c.moveTo(mx - R, my); c.lineTo(mx - 10, my); c.moveTo(mx + 10, my); c.lineTo(mx + R, my);
  c.moveTo(mx, my - R); c.lineTo(mx, my - 10); c.moveTo(mx, my + 10); c.lineTo(mx, my + R);
  c.stroke();
  c.lineWidth = 3.5; c.beginPath(); c.moveTo(mx - R, my); c.lineTo(mx - R * 0.45, my); c.moveTo(mx + R * 0.45, my); c.lineTo(mx + R, my); c.moveTo(mx, my + R * 0.45); c.lineTo(mx, my + R); c.stroke();
  c.fillStyle = 'rgba(0,0,0,0.9)'; for (let i = 1; i <= 4; i++) { c.fillRect(mx + i * R * 0.09 - 1.5, my - 1.5, 3, 3); c.fillRect(mx - i * R * 0.09 - 1.5, my - 1.5, 3, 3); c.fillRect(mx - 1.5, my + i * R * 0.09 - 1.5, 3, 3); }
  c.fillStyle = holding ? '#3cff6a' : '#ff2a2a'; c.beginPath(); c.arc(mx, my, 2, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#0b0b0b'; c.lineWidth = 12; c.beginPath(); c.arc(mx, my, R + 6, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = '#333'; c.lineWidth = 2; c.beginPath(); c.arc(mx, my, R + 12, 0, Math.PI * 2); c.stroke();
  if (flashT > 0) { c.strokeStyle = `rgba(255,230,160,${flashT * 10})`; c.lineWidth = 16; c.beginPath(); c.arc(mx, my, R + 4, 0, Math.PI * 2); c.stroke(); }
  if (reloadT > 0) txt(c, 'RELOADING', mx, my + R * 0.62, 18, '#ffd860', 'center');
  else if (ammo <= 0 && !adminAmmo) txt(c, 'R: RELOAD', mx, my + R * 0.62, 18, '#ff6060', 'center');
}
function bar(c, x, y, w, h, k, col) {
  c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 3, y - 3, w + 6, h + 6);
  c.fillStyle = '#2a1010'; c.fillRect(x, y, w, h);
  c.fillStyle = col; c.fillRect(x, y, w * clamp(k, 0, 1), h);
}
function drawHud(c) {
  const k = barricade.hp / barricade.max;
  txt(c, 'BARRICADE', 24, 32, 18, '#e8d6b0');
  bar(c, 24, 42, 280, 18, k, k > 0.3 ? '#c9a24a' : ((swayT * 6) | 0) % 2 ? '#ff4040' : '#900');
  txt(c, `${Math.ceil(barricade.hp)} / ${barricade.max}`, 30, 56, 13, '#fff', 'left', SYS);
  if (Admin.god) txt(c, '🛡 GOD MODE', 24, 84, 14, '#4ad0ff', 'left', SYS);
  txt(c, `WAVE ${wave}`, VW / 2, 44, 30, '#e8e0d0', 'center');
  const left = toSpawn.filter(t => t !== 'civilian').length + zombies.filter(e => !e.dead && !e.T.civ).length;
  txt(c, betweenT > 0 ? 'Get ready...' : `${left} zombies left`, VW / 2, 66, 14, '#bbb', 'center', SYS);
  txt(c, fmtNum(score), VW - 24, 44, 30, '#fff', 'right');
  txt(c, `${headshots} headshots · record wave ${Math.max(best, 0)}`, VW - 24, 66, 14, '#bbb', 'right', SYS);
  txt(c, `🪙 +${runCoins()}`, VW - 24, 88, 15, '#ffd860', 'right', SYS);
  if (combo >= 2) txt(c, `STREAK x${combo}`, VW - 24, 118, 24, '#ff4040', 'right');
  // ammo og vejrtrækning nederst til venstre
  const n = magSize();
  for (let i = 0; i < n; i++) {
    const x = 28 + i * 16, full = adminAmmo || i < ammo;
    c.fillStyle = full ? '#d9b04a' : 'rgba(255,255,255,0.15)'; rrect(c, x, VH - 62, 10, 30, 3); c.fill();
    if (full) { c.fillStyle = '#a07a2a'; c.fillRect(x, VH - 40, 10, 8); c.fillStyle = '#e8d8a0'; c.beginPath(); c.arc(x + 5, VH - 62, 5, Math.PI, 0); c.fill(); }
  }
  if (reloadT > 0) bar(c, 28, VH - 22, n * 16 - 6, 6, 1 - reloadT / reloadTime(), '#ffd860');
  else txt(c, adminAmmo ? '∞ AMMO' : 'R: reload', 28, VH - 14, 13, '#aaa', 'left', SYS);
  txt(c, gasp > 0 ? 'OUT OF BREATH!' : 'SHIFT / SPACE: hold breath', 28, VH - 78, 12, gasp > 0 ? '#ff7070' : '#9ab', 'left', SYS);
  bar(c, 28, VH - 94, 160, 6, breath / breathMax(), holding ? '#3cff6a' : '#6fa8c8');
  if (bannerT > 0) {
    c.globalAlpha = Math.min(1, bannerT * 2);
    txt(c, banner, VW / 2, VH * 0.3, 60, '#ff3a2a', 'center');
    if (banner2) txt(c, banner2, VW / 2, VH * 0.3 + 38, 20, '#ffd860', 'center', SYS);
    c.globalAlpha = 1;
  }
}

// ---------- menuer, taster og admin ----------
function updateBest() {
  document.getElementById('bestTxt').textContent = best ? `Record: wave ${best} · best score ${fmtNum(bestScore)}` : '';
  document.getElementById('coinTxt').textContent = `🪙 ${fmtNum(shop.coins)} coins`;
}
function updateOverCoins() {
  document.getElementById('overCoins').textContent = `🪙 +${lastPay} coins · you have ${fmtNum(shop.coins)} in total`;
}
let shopFrom = 'menu', settingsFrom = 'menu';
function killAllZombies() { for (const e of zombies) if (!e.dead && !e.T.civ) killZombie(e, 'boom'); }
function openAdmin() {
  const inRun = state === 'pause', back = state === 'pause' ? 'pause' : state === 'over' ? 'over' : 'menu';
  const go = () => Admin.open({
    title: 'Rooftop Sniper', shop, actions: inRun ? [
      { label: '💀 Kill all zombies', fn: killAllZombies },
      { label: '⏩ Next wave', fn: () => { killAllZombies(); toSpawn = []; startWave(wave + 1); } },
      { label: '🦍 Spawn a brute', fn: () => spawnZombie('brute', rand(0.3, 0.7)) },
      { label: '🧱 Repair barricade', fn: () => { barricade.hp = barricade.max; } },
      { label: '∞ Ammo', toggle: () => adminAmmo, fn: () => { adminAmmo = !adminAmmo; } },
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
  if (state === 'play') {
    if (code === 'Escape' || code === 'KeyP') { state = 'pause'; show('pause'); }
    else if (code === 'KeyR') startReload();
  } else if (state === 'pause' && (code === 'Escape' || code === 'KeyP')) { state = 'play'; show(null); }
}
function onBlur() { if (state === 'play') { state = 'pause'; show('pause'); } }
function gameOver() {
  state = 'over';
  if (wave > best) { best = wave; localStorage.setItem('sn_best', best); }
  if (score > bestScore) { bestScore = score; localStorage.setItem('sn_best_score', bestScore); }
  lastPay = payout(); updateOverCoins();
  const acc = shots ? Math.round(hits / shots * 100) : 0;
  document.getElementById('overStats').innerHTML =
    `You reached wave <b>${wave}</b> and killed <b>${kills}</b> zombies<br>
     Headshots: <b>${headshots}</b> · Accuracy: <b>${acc}%</b> · Best streak: <b>x${bestCombo}</b><br>
     Civilians saved: <b>${saved}</b> · Civilians shot: <b>${civShot}</b><br>
     Score: <b>${fmtNum(score)}</b> · Record: wave <b>${best}</b>`;
  sfx('boom'); shake(20);
  show('over');
}

updateBest(); show('menu');
startLoop();
