'use strict';
// ===== Mutant Blodbad – bølger, spil-løkke, HUD og menuer =====

let state = 'menu', wave = 0, toSpawn = 0, spawnT = 0, waveT = 0, banner = '', banner2 = '', bannerT = 0;
let kills = 0, score = 0, combo = 0, comboT = 0, bestCombo = 0, hurtFlash = 0, stopT = 0, stopCd = 0, time = 0, bossRef = null;
let best = +(localStorage.getItem('mb_best') || 0);
let heartT = 0, heartPulse = 0;
// gore-statistik til game over-skærmen
const stats = { heads: 0, limbs: 0, burst: 0, halves: 0, blood: 0 };
const LITER_PER_DROP = 0.004;   // hvor meget blod én dråbe "tæller" som
const COMBO_WORDS = [[5, 'BLOODBATH!'], [10, 'MASSACRE!'], [15, 'BUTCHERY!'], [25, 'MEAT GRINDER!'], [40, 'TOTAL CHAOS!']];
const BOSS_EVERY = 5;   // Kødbjerget kommer hver 5. bølge

function newGame() {
  resetGore(); resetPlayer();
  enemies = []; corpses = []; texts = [];
  kills = 0; score = 0; combo = 0; comboT = 0; bestCombo = 0; bossRef = null; hurtFlash = 0; heartPulse = 0;
  for (const k in stats) stats[k] = 0;
  paid = false;                                         // en ny runde: mønterne udbetales når den slutter
  cam.x = clamp(player.x - VW / 2, 0, WORLD_W - VW); cam.shake = 0;
  startWave(1);
}
function startWave(n) {
  wave = n; toSpawn = 6 + n * 4; spawnT = 1.2; waveT = 0;
  const boss = n % BOSS_EVERY === 0;
  banner = boss ? `WAVE ${n} · FLESH MOUNTAIN INCOMING!` : `WAVE ${n}`; banner2 = ''; bannerT = 2.8;
  const W = WEAPONS.find(w => unlockWave(w) === n && n > 1);
  if (W) { banner2 = `NEW WEAPON: ${W.name.toUpperCase()}  (key ${WEAPONS.indexOf(W) + 1})`; player.wpn = WEAPONS.indexOf(W); }
  if (n > 1) player.gren = Math.min(9, player.gren + 1);
  if (boss) { bossRef = spawnEnemy('boss', player.x < WORLD_W / 2 ? WORLD_W - WALL - 90 : WALL + 90); toSpawn = Math.round(toSpawn * 0.5); }
  sfx('wave');
}
function pickType() {
  const w = wave, opts = [['walker', 10]];
  if (w >= 2) opts.push(['hound', 3 + w * 0.6]);
  if (w >= 3) opts.push(['crow', 2 + w * 0.5]);
  if (w >= 4) opts.push(['brute', 0.8 + w * 0.25]);
  let r = Math.random() * opts.reduce((s, o) => s + o[1], 0);
  for (const [t, wt] of opts) if ((r -= wt) <= 0) return t;
  return 'walker';
}
function spawnOne() {
  const t = pickType();
  if (t === 'crow') { spawnEnemy('crow', clamp(player.x + rand(-600, 600), 100, WORLD_W - 100), -30); return; }
  const left = chance(0.5);
  let x = left ? cam.x - 80 : cam.x + VW + 80;
  if (x < WALL + 40 || x > WORLD_W - WALL - 40) x = left ? cam.x + VW + 80 : cam.x - 80;   // ingen plads på den side
  spawnEnemy(t, clamp(x, WALL + 40, WORLD_W - WALL - 40), GROUND);
}
const aliveCount = () => enemies.reduce((n, e) => n + (!e.dead && !e.dying ? 1 : 0), 0);
function updateWaves(dt) {
  if (bannerT > 0) bannerT -= dt;
  const alive = aliveCount();
  if (toSpawn > 0) {
    spawnT -= dt;
    if (spawnT <= 0 && alive < Math.min(44, 26 + wave * 2)) {
      spawnOne(); toSpawn--;
      if (toSpawn > 0 && chance(Math.min(0.35, wave * 0.04))) { spawnOne(); toSpawn--; }   // nogle gange to ad gangen
      spawnT = Math.max(0.25, 1.4 - wave * 0.09) * rand(0.5, 1.3);
    }
  } else if (alive === 0 && !player.dead) {
    waveT += dt;
    if (waveT > 2.2) { player.hp = Math.min(player.maxHp, player.hp + 20 + 10 * up('patch')); startWave(wave + 1); }
  }
}

// kaldes hver gang en mutant dør
function registerKill(e) {
  kills++; combo++; comboT = comboTime(); bestCombo = Math.max(bestCombo, combo);
  if (up('vamp') && !player.dead) player.hp = Math.min(player.maxHp, player.hp + up('vamp'));
  score += Math.round(e.T.pts * (1 + (combo - 1) * 0.15));
  for (const [n, w] of COMBO_WORDS) if (combo === n) { floatText(player.x, player.y - 110, w, '#ff2a2a', 36, 1.6); shake(5); }
  maybeDrop(e.x, e.y - e.h / 2);
  if (e === bossRef) { bossRef = null; banner = 'THE FLESH MOUNTAIN IS SLAIN!'; banner2 = ''; bannerT = 3; screenBlood(12, 1.6); }
}
// et kort "frys" ved de største eksplosioner, så de føles tunge (højst én gang pr. halve sekund)
function hitstop(t) { if (stopCd <= 0) { stopT = t; stopCd = 0.5; } }

// ---------- spil-løkken ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  if (state === 'play') {
    stopCd -= dt;
    if (stopT > 0) stopT -= dt; else update(dt);
  }
  draw();
}
function update(dt) {
  time += dt;
  updatePlayer(dt); updateEnemies(dt); updateCorpses(dt);
  updateBullets(dt); updateGrenades(dt); updatePickups(dt);
  updateBlood(dt); updateGibs(dt); updateFx(dt); updateScreenBlood(dt); updateTexts(dt);
  updateWaves(dt);
  if (comboT > 0 && (comboT -= dt) <= 0) combo = 0;
  hurtFlash = Math.max(0, hurtFlash - dt);
  // hjertet hamrer når livet er lavt – hurtigere jo tættere på døden
  heartPulse = Math.max(0, heartPulse - dt * 3);
  if (player.hp < 35 && !player.dead && (heartT -= dt) <= 0) { sfx('heart'); heartPulse = 1; heartT = 0.45 + player.hp / 35 * 0.55; }
  const tx = clamp(player.x - VW / 2 + (mouse.x - VW / 2) * 0.25, 0, WORLD_W - VW);
  cam.x += (tx - cam.x) * Math.min(1, dt * 6);
  cam.shake = Math.max(0, cam.shake - dt * 40);
  if (player.dead && player.deadT > 2.2) gameOver();
}

function draw() {
  const c = ctx, sx = (Math.random() - 0.5) * cam.shake, sy = (Math.random() - 0.5) * cam.shake;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.save(); c.translate(-Math.round(cam.x) + sx, sy);
  const x0 = Math.max(0, Math.floor(cam.x - 30)), w = Math.min(WORLD_W - x0, VW + 60);
  c.drawImage(bgCv, x0, 0, w, VH, x0, 0, w, VH);
  c.drawImage(goreCv, x0, 0, w, VH, x0, 0, w, VH);
  c.globalCompositeOperation = 'lighter';
  for (const L of lamps) {
    if (L.x < cam.x - 300 || L.x > cam.x + VW + 300) continue;
    c.globalAlpha = L.flick && Math.sin(time * 23) + Math.sin(time * 7.3) > 1.2 ? 0.25 : 1;
    c.drawImage(lampCv, L.x - 260, 120 - 260 + 120);
    c.fillStyle = '#ffe9b0'; c.fillRect(L.x - 20, 112, 40, 4);
  }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  for (const k of corpses) drawCorpse(c, k);
  drawPickups(c); drawEnemies(c); drawPlayer(c); drawGrenades(c);
  drawGibs(c); drawBlood(c); drawBullets(c); drawFx(c); drawTexts(c);
  c.restore();
  c.drawImage(vigCv, 0, 0);
  if (state !== 'menu') {
    if (player.hp < 35 && !player.dead) {                                   // rød kant der pulserer med hjerteslaget
      c.globalAlpha = 0.45 + heartPulse * 0.55; c.drawImage(redVigCv, 0, 0); c.globalAlpha = 1;
    }
    drawScreenBlood(c);
    if (hurtFlash > 0) { c.fillStyle = `rgba(170,0,0,${hurtFlash})`; c.fillRect(0, 0, VW, VH); }
    drawHUD(c);
  }
}

const BIG = "Impact, 'Arial Black', sans-serif";
function drawHUD(c) {
  const p = player;
  c.textAlign = 'left';
  c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(20, 20, 264, 26);
  c.fillStyle = '#3a0000'; c.fillRect(24, 24, 256, 18);
  c.fillStyle = p.hp > 30 ? '#c01818' : ((time * 6) | 0) % 2 ? '#ff2a2a' : '#900';
  c.fillRect(24, 24, 256 * Math.max(0, p.hp) / p.maxHp, 18);
  c.font = 'bold 14px system-ui'; c.fillStyle = '#fff'; c.fillText(`HP ${Math.ceil(Math.max(0, p.hp))}`, 30, 38);
  c.font = `20px ${BIG}`; c.fillStyle = '#d8e0a0'; c.fillText(`GRENADES: ${p.gren}`, 24, 76);
  if (Admin.god) { c.font = 'bold 14px system-ui'; c.fillStyle = '#4ad0ff'; c.fillText('🛡 GOD MODE', 24, 120); }
  if (p.lives > 0) { c.font = 'bold 14px system-ui'; c.fillStyle = '#ffb060'; c.fillText('🐦‍🔥 SECOND LIFE READY', 24, 98); }
  c.textAlign = 'center';
  c.font = `28px ${BIG}`; c.fillStyle = '#e8d6d6'; c.fillText(`WAVE ${wave}`, VW / 2, 44);
  c.font = 'bold 14px system-ui'; c.fillStyle = '#b99'; c.fillText(`${toSpawn + aliveCount()} mutants left`, VW / 2, 64);
  c.textAlign = 'right';
  c.font = `30px ${BIG}`; c.fillStyle = '#fff'; c.fillText(score.toLocaleString('en-US'), VW - 24, 46);
  c.font = 'bold 14px system-ui'; c.fillStyle = '#b99'; c.fillText(`${kills} slain · record ${best.toLocaleString('en-US')}`, VW - 24, 66);
  c.font = 'bold 15px system-ui'; c.fillStyle = '#ffd860'; c.fillText(`🪙 +${runCoins()}`, VW - 24, 87);
  if (combo >= 2) {
    c.font = `${30 + Math.min(combo, 30)}px ${BIG}`; c.fillStyle = '#ff3030'; c.fillText(`x${combo}`, VW - 24, 120 + Math.min(combo, 30) * 0.6);
    c.fillStyle = 'rgba(255,48,48,0.6)'; c.fillRect(VW - 24 - 120 * comboT / comboTime(), 134 + Math.min(combo, 30) * 0.6, 120 * comboT / comboTime(), 4);
  }
  // våben nederst
  const bw = 150, bx = VW / 2 - bw * 2;
  WEAPONS.forEach((W, i) => {
    const x = bx + i * bw, locked = wave < unlockWave(W), sel = i === p.wpn;
    c.fillStyle = sel ? 'rgba(160,0,0,0.75)' : 'rgba(0,0,0,0.5)'; c.fillRect(x + 4, VH - 46, bw - 8, 32);
    if (sel) { c.strokeStyle = '#ff5050'; c.lineWidth = 2; c.strokeRect(x + 4, VH - 46, bw - 8, 32); }
    c.textAlign = 'center'; c.font = locked ? 'bold 13px system-ui' : `17px ${BIG}`; c.fillStyle = locked ? '#766' : '#fff';
    c.fillText(locked ? `${i + 1} · unlocks at wave ${unlockWave(W)}` : `${i + 1}  ${W.name.toUpperCase()}`, x + bw / 2, VH - 24);
  });
  if (bossRef && !bossRef.dead) {
    const k = Math.max(0, bossRef.hp / bossRef.maxHp);
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(VW / 2 - 304, 80, 608, 22);
    c.fillStyle = '#5a0000'; c.fillRect(VW / 2 - 300, 84, 600, 14);
    c.fillStyle = '#e02020'; c.fillRect(VW / 2 - 300, 84, 600 * k, 14);
    c.textAlign = 'center'; c.font = `16px ${BIG}`; c.fillStyle = '#fff'; c.fillText('THE FLESH MOUNTAIN', VW / 2, 120);
  }
  if (bannerT > 0) {
    c.globalAlpha = Math.min(1, bannerT * 2); c.textAlign = 'center';
    c.font = `64px ${BIG}`; c.fillStyle = '#000'; c.fillText(banner, VW / 2 + 3, VH * 0.36 + 3);
    c.fillStyle = '#d00'; c.fillText(banner, VW / 2, VH * 0.36);
    if (banner2) { c.font = `26px ${BIG}`; c.fillStyle = '#ffd860'; c.fillText(banner2, VW / 2, VH * 0.36 + 44); }
    c.globalAlpha = 1;
  }
}

// ---------- menuer og taster ----------
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id);
  document.getElementById('pauseAdmin').style.display = Admin.on ? '' : 'none';      // kun admins ser knappen på pauseskærmen
  document.getElementById('menuAdmin').textContent = Admin.on ? '🛠 ADMIN' : '🔑 ADMIN';
}
// ---------- ADMIN (koden og panelet ligger i ../shared/admin.js) ----------
function killAllMutants() { for (const e of enemies) if (!e.dead) killEnemy(e, 999, 0, -1, true, false); }
function openAdmin() {
  const inRun = state === 'pause', back = state === 'pause' ? 'pause' : state === 'over' ? 'over' : 'menu';
  const go = () => Admin.open({
    title: 'Mutant Bloodbath', shop, actions: inRun ? [
      { label: '💀 Kill all mutants', fn: killAllMutants },
      { label: '⏩ Next wave', fn: () => { killAllMutants(); toSpawn = 0; startWave(wave + 1); } },
      { label: '🥩 Spawn Flesh Mountain', fn: () => { if (!bossRef) bossRef = spawnEnemy('boss', player.x < WORLD_W / 2 ? WORLD_W - WALL - 90 : WALL + 90); } },
      { label: '❤️ Full HP + 9 grenades', fn: () => { player.hp = player.maxHp; player.gren = 9; } },
    ] : [],
    onClose: () => { if (back === 'over') updateOverCoins(); else updateBest(); show(back); },
  });
  if (Admin.on) go(); else Admin.ask(go);
}
function refreshSettings() {
  document.querySelectorAll('[data-gore]').forEach(b => b.classList.toggle('sel', +b.dataset.gore === settings.gore));
  document.querySelectorAll('[data-toggle]').forEach(b => { const on = settings[b.dataset.toggle]; b.textContent = on ? 'ON' : 'OFF'; b.classList.toggle('sel', on); });
}
function updateBest() {
  document.getElementById('bestTxt').textContent = best ? `Record: ${best.toLocaleString('en-US')} points` : '';
  document.getElementById('coinTxt').textContent = `🪙 ${shop.coins.toLocaleString('en-US')} coins`;
}
let settingsFrom = 'menu', shopFrom = 'menu';
function showShop() {
  const coins = document.getElementById('shopCoins');
  coins.textContent = `You have 🪙 ${shop.coins.toLocaleString('en-US')} coins`;
  Shop.bind(document.getElementById('shopList'), shop, (id, ok) => {
    sfx(ok ? 'pickup' : 'hurt');
    coins.textContent = `You have 🪙 ${shop.coins.toLocaleString('en-US')} coins`;
  });
  show('shop');
}
function doAct(act) {
  if (act === 'start') { payout(); newGame(); state = 'play'; show(null); }
  else if (act === 'resume') { state = 'play'; show(null); }
  else if (act === 'menu') { payout(); state = 'menu'; show('menu'); updateBest(); }
  else if (act === 'shop') { shopFrom = state === 'over' ? 'over' : 'menu'; showShop(); }
  else if (act === 'shopBack') { if (shopFrom === 'over') { updateOverCoins(); show('over'); } else { updateBest(); show('menu'); } }
  else if (act === 'settings') { settingsFrom = state === 'pause' ? 'pause' : 'menu'; refreshSettings(); show('settings'); }
  else if (act === 'back') show(settingsFrom);
  else if (act === 'games') { payout(); location.href = '../index.html'; }     // tilbage til forsiden hvor man vælger spil
  else if (act === 'admin') openAdmin();
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  audioInit(); sfx('click');
  if (b.dataset.act) doAct(b.dataset.act);
  if (b.dataset.gore) { settings.gore = +b.dataset.gore; saveSettings(); refreshSettings(); }
  if (b.dataset.toggle) { const k = b.dataset.toggle; settings[k] = !settings[k]; saveSettings(); refreshSettings(); }
});
function onKey(code) {
  if (state === 'play') {
    if (code === 'Escape' || code === 'KeyP') { state = 'pause'; mouse.down = false; show('pause'); return; }
    if (code === 'KeyW' || code === 'ArrowUp' || code === 'Space') jump();
    if (code === 'KeyS' || code === 'ArrowDown') dropDown();
    if (code === 'KeyG') throwGrenade();
    if (code.startsWith('Digit')) selectWeapon(+code.slice(5) - 1);
  } else if (state === 'pause' && (code === 'Escape' || code === 'KeyP')) { state = 'play'; show(null); }
}
function selectWeapon(i) { if (WEAPONS[i] && wave >= unlockWave(WEAPONS[i]) && i !== player.wpn) { player.wpn = i; sfx('click'); } }
function onWheel(d) {
  if (state !== 'play' || !d) return;
  let i = player.wpn;
  for (let k = 0; k < WEAPONS.length; k++) { i = (i + d + WEAPONS.length) % WEAPONS.length; if (wave >= unlockWave(WEAPONS[i])) break; }
  player.wpn = i;
}
function onBlur() { if (state === 'play') { state = 'pause'; show('pause'); } }
let lastPay = 0;
function updateOverCoins() {
  document.getElementById('overCoins').textContent = `🪙 +${lastPay} coins · you have ${shop.coins.toLocaleString('en-US')} in total`;
}
function gameOver() {
  state = 'over';
  if (score > best) { best = score; localStorage.setItem('mb_best', best); }
  lastPay = payout(); updateOverCoins();
  document.getElementById('overStats').innerHTML =
    `You reached wave <b>${wave}</b> and slaughtered <b>${kills}</b> mutants<br>Score: <b>${score.toLocaleString('en-US')}</b> · Best combo: <b>x${bestCombo}</b><br>Record: <b>${best.toLocaleString('en-US')}</b>
     <div class="gore">💀 ${stats.heads} heads shot off &nbsp;·&nbsp; 🦴 ${stats.limbs} limbs torn off &nbsp;·&nbsp; 💥 ${stats.burst} blown to bits<br>
     🔪 ${stats.halves} split in half &nbsp;·&nbsp; 🩸 ${(stats.blood * LITER_PER_DROP).toLocaleString('en-US', { maximumFractionDigits: 1 })} liters of blood spilled</div>`;
  show('over');
}

resetPlayer();
cam.x = clamp(player.x - VW / 2, 0, WORLD_W - VW);
updateBest(); refreshSettings(); show('menu');
requestAnimationFrame(frame);
