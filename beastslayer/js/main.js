'use strict';
// ===== Beast Slayer – runden: boss efter boss, kort-valg, HUD, menuer og admin =====

const settings = loadSettings('bs_settings', { sound: true, gore: true, shake: true });
useSettings(settings);

let state = 'menu', bossesKilled = 0, dmgDealt = 0, mobKills = 0, runTime = 0, dieT = 0, slainT = 0, slowT = 0, hudT = 0;
let banner = '', banner2 = '', bannerT = 0, adminRapid = false, lastPay = 0, startPicks = 0, afterPick = null, runPicks = 0, worldPicks = 0;
let best = +(localStorage.getItem('bs_best') || 0);

// ---------- lyde ----------
function sfx(name) {
  const gaps = { shoot: 45, hit: 40, splat: 40, spike: 60, squelch: 80, hurt: 100, pulse: 80, spray: 70, beam: 110, bee: 60, boom: 60, zap: 70, snarl: 120 };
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
    case 'blink': tone(900, 200, 0.25, 0.2, 'sine'); noise(0.2, 0.2, 3000, 800, 'bandpass', 2); break;
    case 'hex': tone(220, 330, 0.3, 0.18, 'triangle'); tone(330, 220, 0.3, 0.15, 'triangle', 0.1); break;
    case 'burrow': noise(0.6, 0.45, 300, 80, 'lowpass', 2); break;
    case 'croak': tone(110, 70, 0.35, 0.35, 'square'); break;
    case 'tongue': noise(0.18, 0.35, 2200, 500, 'bandpass', 2); break;
    case 'buzz': tone(180, 200, 0.6, 0.12, 'sawtooth'); noise(0.6, 0.15, 900, 900, 'bandpass', 8); break;
    case 'whirl': noise(0.5, 0.3, 500, 1800, 'bandpass', 3); break;
    case 'steam': noise(0.9, 0.35, 4000, 1200, 'highpass', 1); break;
    case 'fire': noise(0.5, 0.4, 900, 200, 'lowpass', 1); break;
    case 'wind': noise(0.7, 0.3, 300, 900, 'bandpass', 2); break;
    case 'void': tone(70, 40, 0.8, 0.35, 'sine'); tone(140, 90, 0.6, 0.12, 'triangle', 0.05); break;
    case 'shotgun': noise(0.18, 0.45, 1800, 300, 'lowpass', 1); tone(160, 60, 0.12, 0.2, 'square'); break;
    case 'spray': noise(0.08, 0.12, 2400, 1400, 'bandpass', 2); break;
    case 'beam': noise(0.12, 0.08, 1500, 1500, 'bandpass', 6); break;
    case 'bow': tone(500, 180, 0.12, 0.2, 'triangle'); noise(0.1, 0.2, 3000, 1200, 'bandpass', 2); break;
    case 'cannon': noise(0.3, 0.5, 600, 90, 'lowpass', 1); tone(90, 40, 0.25, 0.3, 'sine'); break;
    case 'boom': noise(0.5, 0.55, 900, 60, 'lowpass', 1); break;
    case 'bee': tone(240, 260, 0.08, 0.05, 'sawtooth'); break;
    case 'zap': tone(1600, 400, 0.1, 0.1, 'square'); tone(900, 2200, 0.06, 0.06, 'sawtooth', 0.04); break;
    case 'phoenix': tone(260, 880, 0.7, 0.28, 'sawtooth'); tone(390, 1320, 0.7, 0.2, 'triangle', 0.12); noise(0.6, 0.35, 500, 2500, 'bandpass', 1); break;
    case 'heart': tone(660, 1320, 0.14, 0.16, 'triangle'); break;
    case 'heartdrop': tone(520, 780, 0.08, 0.08, 'sine'); break;
    case 'squeak': tone(1800, 2400, 0.12, 0.12, 'square'); tone(2000, 1600, 0.1, 0.1, 'square', 0.12); break;
  }
}

// ---------- runden ----------
function newGame() {
  const sw = worldOpen(startWorld) ? startWorld : 1;                 // Shortcut: start i en senere verden
  resetArena(); paintArena(sw); clearHazards(); texts = [];
  cards = {}; rerollsLeft = up('reroll'); loop = 0; bosses = []; runOrder = buildOrder(); firstKills = 0;
  bossIdx = Math.max(0, runOrder.findIndex(d => d.world === sw)); runPicks = 0; worldPicks = SHORTCUT_PICKS[sw] || 0;
  bossesKilled = 0; dmgDealt = 0; mobKills = 0; runTime = 0; slainT = 0; slowT = 0; dieT = 0;
  resetPlayer(); paid = false; bonusCoins = 0; clearAllies();
  state = 'play'; show(null);
  startPicks = up('start');
  if (startPicks > 0) openPick('HEAD START', 'Pick a free card before the first boss', startPickDone);
  else shortcutPicks();
}
function startPickDone() { if (--startPicks > 0) openPick('HEAD START', 'Pick another free card', startPickDone); else shortcutPicks(); }
// gratis kort for at springe verdener over (4 for verden 2, 8 for verden 3) – derefter første boss
function shortcutPicks() {
  if (worldPicks <= 0) { startBoss(); return; }
  const total = SHORTCUT_PICKS[curWorld()] || worldPicks;
  openPick(`SHORTCUT – WORLD ${curWorld()}`, `Free card ${total - worldPicks + 1} of ${total} for skipping ahead`, () => { worldPicks--; shortcutPicks(); });
}
function startBoss() {
  clearHazards(); pbul = [];
  player.shield = card('shield') > 0;
  spawnBoss(bossIdx);
  if (loop > 0) banner2 = `Loop ${loop + 1} – stronger than before`;
}
function bossSlain() {
  bossesKilled++; slowT = 1.0; slainT = 2.2;
  banner = 'BOSS SLAIN!'; banner2 = `${bossName} is dead`; bannerT = 2.2; sfx('victory');
  const def = runOrder[bossIdx];
  if (def && markSlain(def.id)) { firstKills++; floatText(player.x, player.y - 60, `FIRST KILL! +${FIRST_KILL_COINS} 🪙`, '#ffd860', 26, 2); }
  for (const m of mobs) killMob(m);
  shots = []; warns = []; pools = []; eggs = []; lobs = []; clearWorldHazards();
}
function afterBoss() {
  const heal = healAfterBoss();                                       // Berserker heler ikke, Second Breath heler mere
  player.hp = Math.min(player.max, player.hp + player.max * heal);
  openPick('BOSS SLAIN!', `Choose an upgrade for this run · ${heal > 0 ? `healed ${Math.round(heal * 100)}%` : 'no healing (Berserker)'}`, nextBoss);
}
function nextBoss() {
  const w0 = curWorld();
  bossIdx++;
  if (bossIdx >= runOrder.length) { bossIdx = 0; loop++; runOrder = buildOrder(); }
  const w = curWorld();
  if (w !== w0) enterWorld(w, startBoss);                            // ny verden: ny arena, fuldt liv, 2 kort
  else startBoss();
}
function openPick(title, reason, then) {
  choices = drawChoices(runPicks < up('memory'));                    // Card Memory: de første valg har altid et sjældent+ kort
  if (!choices.length) { then(); return; }                          // alle kort er maxet
  pickTitle = title; pickReason = reason; afterPick = then;
  state = 'pick'; renderPick(); show('pick');
}
function pickCard(i) {
  if (state !== 'pick' || !choices[i]) return;
  const c = choices[i];
  applyCard(c.id); sfx('card'); runPicks++;
  floatText(player.x, player.y - 40, `${c.icon} ${c.name}`, '#d0b0ff', 24, 1.4);
  state = 'play'; show(null);
  const f = afterPick; afterPick = null; if (f) f();
}
function reroll() {
  if (state !== 'pick' || rerollsLeft <= 0) return;
  rerollsLeft--; choices = drawChoices(runPicks < up('memory')); renderPick(); sfx('card');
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
  updateRings(wdt); updateSweeps(wdt); updatePulls(wdt); updateVoid(wdt);
  updatePBullets(wdt); updateAcid(wdt); updateAllies(wdt); updateGore(wdt);
  if (player.dead) { if ((dieT -= dt) <= 0) gameOver(); }
  else if (slainT > 0 && (slainT -= dt) <= 0) afterBoss();
}

// ---------- tegning ----------
function draw(c) {
  const [ox, oy] = shakeOffset();
  c.save(); c.translate(ox, oy);
  c.drawImage(bgCv, 0, 0, VW, VH); c.drawImage(decCv, 0, 0, VW, VH);
  drawPools(c); drawWarns(c); drawWorldHazards(c); drawEggs(c);
  for (const m of mobs) drawMob(c, m);
  drawPlayer(c); drawBosses(c); drawAllies(c);
  drawPBullets(c); drawWeaponFx(c); drawShots(c); drawLobs(c); drawFlying(c);
  c.fillStyle = 'rgba(10,4,14,0.22)'; c.fillRect(-30, -30, VW + 60, VH + 60);
  drawTorches(c, hudT); drawFx(c); drawDarkOverlay(c); drawTexts(c);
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
  const real = bosses.filter(b => !b.decoy), alive = real.filter(b => !b.dead), hp = real.reduce((s, b) => s + Math.max(0, b.hp), 0), mx = real.reduce((s, b) => s + b.max, 0);   // lokkebosser tæller ikke med
  if (bosses.length && (alive.length || slainT > 0)) {
    txt(c, bossName, VW / 2, 26, 22, '#e8d8ff', 'center');
    bar(c, VW / 2 - 320, 34, 640, 14, mx ? hp / mx : 0, alive.some(b => b.phase >= 2) ? '#ff3030' : '#b02060');
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(VW / 2 - 1, 32, 2, 18);
    txt(c, hudLine(), VW / 2, 64, 12, '#bba', 'center', SYS);
  }
  txt(c, `${bossesKilled} SLAIN`, 24, 34, 26, '#fff');
  txt(c, `record ${best} · ${Math.floor(runTime / 60)}:${String(Math.floor(runTime % 60)).padStart(2, '0')}`, 24, 54, 13, '#bbb', 'left', SYS);
  txt(c, `🪙 +${runCoins()}`, VW - 24, 34, 16, '#ffd860', 'right', SYS);
  if (Admin.god) txt(c, '🛡 GOD MODE', VW - 24, 54, 14, '#4ad0ff', 'right', SYS);
  // spilleren nederst
  const pk = player.hp / player.max, blink = ((hudT * 4) | 0) % 2;
  bar(c, 24, VH - 22, 260, 12, pk, pk > 0.3 ? '#5ad05a' : blink ? '#ff4040' : '#900');
  txt(c, `HP ${Math.ceil(player.hp)} / ${Math.round(player.max)}${player.shield ? '  🛡' : ''}${up('revive') && !player.revived ? `  💚${up('revive') - player.revives > 1 ? '×' + (up('revive') - player.revives) : ''}` : ''}`, 24, VH - 30, 13, '#fff', 'left', SYS);
  const dk = player.dashCd > 0 ? 1 - player.dashCd / dashCdMax() : 1;
  bar(c, 300, VH - 22, 90, 12, dk, dk >= 1 ? '#78c8ff' : '#3a6a8a');
  txt(c, 'DASH', 300, VH - 30, 13, dk >= 1 ? '#78c8ff' : '#889', 'left', SYS);
  for (let i = 0; i < maxExtraDash(); i++) {                          // ekstra dash-ladninger (Double Dash)
    c.fillStyle = i < player.extra ? '#78c8ff' : '#2a4050'; c.beginPath(); c.arc(352 + i * 14, VH - 34, 5, 0, 6.29); c.fill();
  }
  if (adminRapid) txt(c, '🔥 RAPID FIRE', 410, VH - 18, 13, '#ff9040', 'left', SYS);
  // kortene man har
  let x = VW - 24;
  const owned = CARDS.filter(cd => card(cd.id));
  owned.slice(0, 14).forEach(cd => {                                  // højst 14 ikoner – resten bliver til "+N"
    const n = card(cd.id);
    txt(c, n > 1 ? `${cd.icon}${n}` : cd.icon, x, VH - 16, 18, '#fff', 'right', SYS);
    x -= n > 1 ? 44 : 30;
  });
  if (owned.length > 14) txt(c, `+${owned.length - 14}`, x, VH - 16, 16, '#bbb', 'right', SYS);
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
  document.getElementById('weaponBtn').textContent = `${weapon.icon} WEAPON: ${weapon.name}${startWorld > 1 ? ` · START: WORLD ${startWorld}` : ''}`;
}
function updateOverCoins() {
  document.getElementById('overCoins').textContent = `🪙 +${lastPay} coins · you have ${fmtNum(shop.coins)} in total`;
}
let weaponsFrom = 'menu', shopFrom = 'menu', settingsFrom = 'menu';
function openAdmin() {
  const inRun = state === 'pause', back = state === 'pause' ? 'pause' : state === 'over' ? 'over' : 'menu';
  const go = () => Admin.open({
    title: 'Beast Slayer', shop, actions: inRun ? [
      { label: '💀 Kill the boss', fn: () => { for (const b of bosses) if (!b.dead) killBossUnit(b); } },
      { label: '⏩ Skip to the next boss', fn: () => { bosses = []; slainT = 0; slowT = 0; nextBoss(); } },
      { label: '🎁 Random upgrade card', fn: () => { const open = CARDS.filter(cd => card(cd.id) < cd.max); if (open.length) applyCard(pick(open).id); } },
      { label: '❤️ Full HP', fn: () => { player.hp = player.max; } },
      { label: '🔥 Rapid fire', toggle: () => adminRapid, fn: () => { adminRapid = !adminRapid; } },
      { label: '🔓 Unlock all weapons', fn: () => { for (const d of BOSSES) slain.add(d.id); try { localStorage.setItem('bs_slain', JSON.stringify([...slain])); } catch (e) {} } },
      { label: '🌍 Skip to next world', fn: adminSkipWorld },
    ] : [],
    // et spring kan have åbnet et kortvalg – så vises det i stedet for pausen (ellers ville runden gå i stå uden boss)
    onClose: () => { if (state === 'pick') { show('pick'); return; } if (back === 'over') updateOverCoins(); else updateBest(); show(back); },
  });
  if (Admin.on) go(); else Admin.ask(go);
}
// admin: spring til første boss i næste verden (efter verden 3: forfra i verden 1, næste loop)
function adminSkipWorld() {
  bosses = []; slainT = 0; slowT = 0; clearHazards(); pbul = [];
  const w = curWorld();
  let i = runOrder.findIndex((d, k) => k > bossIdx && d.world > w);
  if (i < 0) { loop++; runOrder = buildOrder(); i = 0; }
  bossIdx = i;
  enterWorld(curWorld(), startBoss);
}
function doAct(act) {
  if (act === 'start') { payout(); newGame(); }
  else if (act === 'resume') { state = 'play'; show(null); }
  else if (act === 'menu') { payout(); state = 'menu'; show('menu'); updateBest(); }
  else if (act === 'shop') { shopFrom = state === 'over' ? 'over' : 'menu'; showShopScreen(shop); }
  else if (act === 'weapons') { weaponsFrom = state === 'over' ? 'over' : 'menu'; showWeapons(); }
  else if (act === 'weaponsBack') { if (weaponsFrom === 'over') { updateOverCoins(); show('over'); } else { updateBest(); show('menu'); } }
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
     Weapon: <b>${weapon.icon} ${weapon.name}</b> · Cards: ${owned}<br>${firstKills ? `First kills: <b>${firstKills}</b> (+${firstKills * FIRST_KILL_COINS} 🪙)<br>` : ''}
     Record: <b>${best}</b> ${best === 1 ? 'boss' : 'bosses'}`;
  show('over');
}

loadWeapon(); loadStartWorld(); updateBest(); show('menu');
startLoop();
