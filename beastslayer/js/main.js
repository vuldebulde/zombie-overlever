'use strict';
// ===== Beast Slayer – runden: boss efter boss, kort-valg, HUD, menuer og admin =====

const settings = loadSettings('bs_settings', { sound: true, gore: true, shake: true });
useSettings(settings);

let state = 'menu', bossesKilled = 0, dmgDealt = 0, mobKills = 0, runTime = 0, dieT = 0, slainT = 0, slowT = 0, hudT = 0;
let banner = '', banner2 = '', bannerT = 0, adminRapid = false, lastPay = 0, startPicks = 0, afterPick = null;
let best = +(localStorage.getItem('bs_best') || 0);

// ---------- lyde ----------
function sfx(name) {
  const gaps = { shoot: 45, hit: 40, splat: 40, spike: 60, squelch: 80, hurt: 100, pulse: 80 };
  if (!sfxOk(name, gaps[name] ?? 25)) return;
  switch (name) {
    case 'shoot': noise(0.07, 0.25, 3000, 900, 'bandpass', 1); tone(320, 120, 0.05, 0.08, 'square'); break;
    case 'hit': noise(0.06, 0.2, 1100, 400, 'bandpass', 3); break;
    case 'hurt': tone(300, 120, 0.2, 0.3, 'sawtooth'); noise(0.15, 0.3, 1200, 300); break;
    case 'block': tone(1400, 900, 0.15, 0.25, 'triangle'); break;
    case 'dash': noise(0.18, 0.3, 600, 2400, 'bandpass', 1); break;
    case 'revive': tone(400, 900, 0.4, 0.3, 'triangle'); tone(600, 1300, 0.4, 0.25, 'triangle', 0.15); break;
    case 'death': noise(0.8, 0.8, 900, 60); tone(200, 40, 0.8, 0.4, 'sawtooth'); break;
    case 'roar': tone(90, 45, 1.0, 0.4, 'sawtooth'); noise(0.9, 0.35, 700, 120, 'bandpass', 1); break;
    case 'growl': tone(80, 60, 0.5, 0.25, 'sawtooth'); break;
    case 'charge': noise(0.5, 0.4, 400, 1200, 'bandpass', 1); break;
    case 'slam': noise(0.6, 0.9, 500, 40); tone(70, 25, 0.5, 0.6); break;
    case 'leap': noise(0.4, 0.3, 300, 1500, 'bandpass', 1); break;
    case 'swing': noise(0.25, 0.5, 2500, 300, 'bandpass', 1); break;
    case 'squelch': noise(0.3, 0.4, 700, 150, 'lowpass', 3); break;
    case 'spit': noise(0.2, 0.35, 1800, 400, 'bandpass', 2); break;
    case 'sizzle': noise(0.5, 0.2, 5000, 2500, 'highpass'); break;
    case 'hatch': noise(0.2, 0.35, 1200, 300, 'bandpass', 3); tone(500, 900, 0.1, 0.1, 'square'); break;
    case 'charge2': tone(200, 900, 0.6, 0.18, 'sawtooth'); break;
    case 'pulse': tone(300, 120, 0.25, 0.2, 'square'); break;
    case 'laser': noise(1.6, 0.3, 3000, 2000, 'bandpass', 4); tone(180, 160, 1.6, 0.15, 'sawtooth'); break;
    case 'snarl': tone(140, 90, 0.35, 0.25, 'sawtooth'); break;
    case 'howl': tone(300, 600, 0.5, 0.2, 'triangle'); tone(600, 300, 0.6, 0.2, 'triangle', 0.5); break;
    case 'rumble': noise(1.2, 0.5, 200, 60); break;
    case 'spike': noise(0.15, 0.35, 2500, 600, 'bandpass', 2); break;
    case 'bossdie': noise(1.5, 1, 800, 30); tone(120, 30, 1.4, 0.6, 'sawtooth'); break;
    case 'victory': tone(400, 400, 0.15, 0.25, 'triangle'); tone(500, 500, 0.15, 0.25, 'triangle', 0.15); tone(700, 700, 0.4, 0.25, 'triangle', 0.3); break;
    case 'splat': noise(0.2, 0.45, 900, 120, 'lowpass', 2); break;
    case 'card': tone(600, 1200, 0.2, 0.25, 'triangle'); break;
  }
}

// ---------- runden ----------
function newGame() {
  resetArena(); clearHazards(); texts = [];
  cards = {}; rerollsLeft = up('reroll'); bossIdx = 0; loop = 0; bosses = [];
  bossesKilled = 0; dmgDealt = 0; mobKills = 0; runTime = 0; slainT = 0; slowT = 0; dieT = 0;
  resetPlayer(); paid = false;
  state = 'play'; show(null);
  startPicks = up('start');
  if (startPicks > 0) openPick('HEAD START', 'Pick a free card before the first boss', startPickDone);
  else startBoss();
}
function startPickDone() { if (--startPicks > 0) openPick('HEAD START', 'Pick another free card', startPickDone); else startBoss(); }
function startBoss() {
  clearHazards(); pbul = [];
  player.shield = card('shield') > 0;
  spawnBoss(bossIdx);
  if (loop > 0) banner2 = `Loop ${loop + 1} – stronger than before`;
}
function bossSlain() {
  bossesKilled++; slowT = 1.0; slainT = 2.2;
  banner = 'BOSS SLAIN!'; banner2 = `${bossName} is dead`; bannerT = 2.2; sfx('victory');
  for (const m of mobs) killMob(m);
  shots = []; warns = []; pools = []; eggs = []; lobs = [];
}
function afterBoss() {
  player.hp = Math.min(player.max, player.hp + player.max * healBetween());
  openPick('BOSS SLAIN!', `Choose an upgrade for this run · healed ${Math.round(healBetween() * 100)}%`, nextBoss);
}
function nextBoss() {
  bossIdx++;
  if (bossIdx >= BOSSES.length) { bossIdx = 0; loop++; }
  startBoss();
}
function openPick(title, reason, then) {
  choices = drawChoices();
  if (!choices.length) { then(); return; }                          // alle kort er maxet
  pickTitle = title; pickReason = reason; afterPick = then;
  state = 'pick'; renderPick(); show('pick');
}
function pickCard(i) {
  if (state !== 'pick' || !choices[i]) return;
  const c = choices[i];
  applyCard(c.id); sfx('card');
  floatText(player.x, player.y - 40, `${c.icon} ${c.name}`, '#d0b0ff', 24, 1.4);
  state = 'play'; show(null);
  const f = afterPick; afterPick = null; if (f) f();
}
function reroll() {
  if (state !== 'pick' || rerollsLeft <= 0) return;
  rerollsLeft--; choices = drawChoices(); renderPick(); sfx('card');
}

function update(dt) {
  updateTexts(dt); hudT += dt;
  cam.shake = Math.max(0, cam.shake - dt * 40);
  if (bannerT > 0) bannerT -= dt;
  if (state !== 'play') return;
  const wdt = dt * (slowT > 0 ? 0.3 : 1);
  if (slowT > 0) slowT -= dt;
  runTime += dt;
  updatePlayer(wdt);
  updateBosses(wdt); updateWarns(wdt); updateShots(wdt); updatePools(wdt); updateLobs(wdt); updateEggs(wdt); updateMobs(wdt);
  updatePBullets(wdt); updateGore(wdt);
  if (player.dead) { if ((dieT -= dt) <= 0) gameOver(); }
  else if (slainT > 0 && (slainT -= dt) <= 0) afterBoss();
}

// ---------- tegning ----------
function draw(c) {
  const [ox, oy] = shakeOffset();
  c.save(); c.translate(ox, oy);
  c.drawImage(bgCv, 0, 0); c.drawImage(decCv, 0, 0);
  drawPools(c); drawWarns(c); drawEggs(c);
  for (const m of mobs) drawMob(c, m);
  drawPlayer(c); drawBosses(c);
  drawPBullets(c); drawShots(c); drawLobs(c); drawFlying(c);
  c.fillStyle = 'rgba(10,4,14,0.22)'; c.fillRect(-30, -30, VW + 60, VH + 60);
  drawTorches(c, hudT); drawFx(c); drawTexts(c);
  c.restore();
  if (state === 'menu') return;
  if (player.hurtT > 0) { c.fillStyle = `rgba(160,0,0,${player.hurtT * 0.8})`; c.fillRect(0, 0, VW, VH); }
  if (slowT > 0) { c.fillStyle = `rgba(255,255,255,${slowT * 0.12})`; c.fillRect(0, 0, VW, VH); }
  drawHud(c);
}
function bar(c, x, y, w, h, k, col, back = '#2a1018') {
  c.fillStyle = 'rgba(0,0,0,0.65)'; c.fillRect(x - 3, y - 3, w + 6, h + 6);
  c.fillStyle = back; c.fillRect(x, y, w, h);
  c.fillStyle = col; c.fillRect(x, y, w * clamp(k, 0, 1), h);
}
function drawHud(c) {
  // bossens liv øverst
  const alive = bosses.filter(b => !b.dead), hp = bosses.reduce((s, b) => s + Math.max(0, b.hp), 0), mx = bosses.reduce((s, b) => s + b.max, 0);
  if (bosses.length && (alive.length || slainT > 0)) {
    txt(c, bossName, VW / 2, 26, 22, '#e8d8ff', 'center');
    bar(c, VW / 2 - 320, 34, 640, 14, mx ? hp / mx : 0, alive.some(b => b.phase === 2) ? '#ff3030' : '#b02060');
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(VW / 2 - 1, 32, 2, 18);
    txt(c, `BOSS ${bossesKilled + (alive.length ? 1 : 0)} · LOOP ${loop + 1}`, VW / 2, 64, 12, '#bba', 'center', SYS);
  }
  txt(c, `${bossesKilled} SLAIN`, 24, 34, 26, '#fff');
  txt(c, `record ${best} · ${Math.floor(runTime / 60)}:${String(Math.floor(runTime % 60)).padStart(2, '0')}`, 24, 54, 13, '#bbb', 'left', SYS);
  txt(c, `🪙 +${runCoins()}`, VW - 24, 34, 16, '#ffd860', 'right', SYS);
  if (Admin.god) txt(c, '🛡 GOD MODE', VW - 24, 54, 14, '#4ad0ff', 'right', SYS);
  // spilleren nederst
  const pk = player.hp / player.max, blink = ((hudT * 4) | 0) % 2;
  bar(c, 24, VH - 22, 260, 12, pk, pk > 0.3 ? '#5ad05a' : blink ? '#ff4040' : '#900');
  txt(c, `HP ${Math.ceil(player.hp)} / ${Math.round(player.max)}${player.shield ? '  🛡' : ''}${up('revive') && !player.revived ? '  💚' : ''}`, 24, VH - 30, 13, '#fff', 'left', SYS);
  const dk = player.dashCd > 0 ? 1 - player.dashCd / dashCdMax() : 1;
  bar(c, 300, VH - 22, 90, 12, dk, dk >= 1 ? '#78c8ff' : '#3a6a8a');
  txt(c, 'DASH', 300, VH - 30, 13, dk >= 1 ? '#78c8ff' : '#889', 'left', SYS);
  if (adminRapid) txt(c, '🔥 RAPID FIRE', 410, VH - 18, 13, '#ff9040', 'left', SYS);
  // kortene man har
  let x = VW - 24;
  for (const cd of CARDS) {
    const n = card(cd.id); if (!n) continue;
    txt(c, n > 1 ? `${cd.icon}${n}` : cd.icon, x, VH - 16, 18, '#fff', 'right', SYS);
    x -= n > 1 ? 44 : 30;
  }
  if (bannerT > 0) {
    c.globalAlpha = Math.min(1, bannerT * 2);
    txt(c, banner, VW / 2, VH * 0.36, 58, '#c080ff', 'center');
    if (banner2) txt(c, banner2, VW / 2, VH * 0.36 + 36, 20, '#fff', 'center', SYS);
    c.globalAlpha = 1;
  }
}

// ---------- menuer, taster og admin ----------
function updateBest() {
  document.getElementById('bestTxt').textContent = best ? `Record: ${best} ${best === 1 ? 'boss' : 'bosses'} slain` : '';
  document.getElementById('coinTxt').textContent = `🪙 ${fmtNum(shop.coins)} coins`;
}
function updateOverCoins() {
  document.getElementById('overCoins').textContent = `🪙 +${lastPay} coins · you have ${fmtNum(shop.coins)} in total`;
}
let shopFrom = 'menu', settingsFrom = 'menu';
function openAdmin() {
  const inRun = state === 'pause', back = state === 'pause' ? 'pause' : state === 'over' ? 'over' : 'menu';
  const go = () => Admin.open({
    title: 'Beast Slayer', shop, actions: inRun ? [
      { label: '💀 Kill the boss', fn: () => { for (const b of bosses) if (!b.dead) killBossUnit(b); } },
      { label: '⏩ Skip to the next boss', fn: () => { bosses = []; slainT = 0; slowT = 0; nextBoss(); } },
      { label: '🎁 Random upgrade card', fn: () => { const open = CARDS.filter(cd => card(cd.id) < cd.max); if (open.length) applyCard(pick(open).id); } },
      { label: '❤️ Full HP', fn: () => { player.hp = player.max; } },
      { label: '🔥 Rapid fire', toggle: () => adminRapid, fn: () => { adminRapid = !adminRapid; } },
    ] : [],
    onClose: () => { if (back === 'over') updateOverCoins(); else updateBest(); show(back); },
  });
  if (Admin.on) go(); else Admin.ask(go);
}
function doAct(act) {
  if (act === 'start') { payout(); newGame(); }
  else if (act === 'resume') { state = 'play'; show(null); }
  else if (act === 'menu') { payout(); state = 'menu'; show('menu'); updateBest(); }
  else if (act === 'shop') { shopFrom = state === 'over' ? 'over' : 'menu'; showShopScreen(shop); }
  else if (act === 'shopBack') { if (shopFrom === 'over') { updateOverCoins(); show('over'); } else { updateBest(); show('menu'); } }
  else if (act === 'settings') { settingsFrom = state === 'pause' ? 'pause' : 'menu'; refreshToggles(); show('settings'); }
  else if (act === 'back') show(settingsFrom);
  else if (act === 'games') { payout(); location.href = '../index.html'; }
  else if (act === 'admin') openAdmin();
  else if (act === 'reroll') reroll();
  else if (act.startsWith('pick')) pickCard(+act.slice(4));
}
function onKey(code) {
  if (Admin.isOpen()) return;
  if (state === 'play') {
    if (code === 'Escape' || code === 'KeyP') { state = 'pause'; show('pause'); }
    else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Space') tryDash();
  } else if (state === 'pause' && (code === 'Escape' || code === 'KeyP')) { state = 'play'; show(null); }
  else if (state === 'pick') {
    if (code.startsWith('Digit')) pickCard(+code.slice(5) - 1);
    else if (code === 'KeyR') reroll();
  }
}
function onBlur() { if (state === 'play') { state = 'pause'; show('pause'); } }
function gameOver() {
  if (state !== 'play') return;
  state = 'over';
  if (bossesKilled > best) { best = bossesKilled; localStorage.setItem('bs_best', best); }
  lastPay = payout(); updateOverCoins();
  const owned = CARDS.filter(cd => card(cd.id)).map(cd => card(cd.id) > 1 ? `${cd.icon}×${card(cd.id)}` : cd.icon).join(' ') || '–';
  document.getElementById('overStats').innerHTML =
    `You slew <b>${bossesKilled}</b> ${bossesKilled === 1 ? 'boss' : 'bosses'} · killed by <b>${bossName}</b> (loop ${loop + 1})<br>
     Damage dealt: <b>${fmtNum(dmgDealt)}</b> · Minions killed: <b>${mobKills}</b> · Time: <b>${Math.floor(runTime / 60)}:${String(Math.floor(runTime % 60)).padStart(2, '0')}</b><br>
     Cards: ${owned}<br>
     Record: <b>${best}</b> ${best === 1 ? 'boss' : 'bosses'}`;
  show('over');
}

updateBest(); show('menu');
startLoop();
