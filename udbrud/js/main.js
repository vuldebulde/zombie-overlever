'use strict';
// ===== Udbrud – dag og nat, bølger, lys, HUD, menuer og spil-løkken =====

// ---------- spiltilstande ----------
// hver tilstand er bare et sæt kontakter og gangetal, som resten af koden spørger på
const MODES = {
  klassisk:  { id: 'klassisk',  name: 'Classic',       key: 'ud_best' },
  belejring: { id: 'belejring', name: 'Siege',         key: 'ud_best_belejring', siege: true, timeRec: true, killScrap: 1.6, startScrap: 60 },
  mareridt:  { id: 'mareridt',  name: 'Nightmare',     key: 'ud_best_mareridt', oneLife: true, hpMul: 1.4, dmgMul: 1.35, spMul: 1.08,
               killScrap: 0.6, lootMul: 0.6, waveMul: 1.4, nightMul: 1.3, dayMul: 0.85, dark: 0.95, startScrap: 25 },
  kodbjerg:  { id: 'kodbjerg',  name: 'Flesh Mountain Hunt', key: 'ud_best_kodbjerg', bossHunt: true, unlockShift: 1, waveMul: 0.45, startScrap: 80 },
  sandkasse: { id: 'sandkasse', name: 'Sandbox',       sandbox: true, killScrap: 0 },
};
let mode = MODES.klassisk;
const unlockDay = it => mode.sandbox ? 1 : Math.max(1, it.unlock - (mode.unlockShift ?? 0));
const unlocked = it => unlockDay(it) <= day;
const getBest = m => +(localStorage.getItem(m.key) || 0);
const fmtTime = s => { s = Math.max(0, Math.floor(s)); return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };
const recText = (m, v) => m.timeRec ? `${fmtTime(v)} held out` : `${v} ${v === 1 ? 'night' : 'nights'} survived`;

let state = 'menu', time = 0, day = 1, phase = 'day', phaseT = 0, dark = 0, duskFrom = 0, nightT = 0;
let stats = { kills: 0, heads: 0, limbs: 0, burst: 0, shredded: 0, blood: 0, built: 0, nights: 0, deaths: 0, bosses: 0 };
let best = getBest(mode);
let dirs = [], toSpawn = [], waveTotal = 0, spawnT = 0, nightLen = 40, dayMobT = 0, flowRefresh = 0, fallT = 0, overReason = '';
let siegeT = 0, waveT = 0, waveClear = false;                                   // Belejring
let sandNight = false, sandGod = true, sandOpen = true, sandN = 5, sandDir = '*', sandQ = [], sandBoom = [], sandT = 0;   // Sandkasse
let uiBtns = [], uiHold = false;                                                // knapper man kan klikke på i spillet
let banner = '', banner2 = '', bannerT = 0;
let hurtFlash = 0, heartT = 0, heartPulse = 0;
const NIGHT_DARK = 0.9;
const BIG = "Impact, 'Arial Black', sans-serif";
const DIR_NAME = { N: 'NORTH', S: 'SOUTH', E: 'EAST', W: 'WEST' };
const dayLen = () => (day === 1 ? 100 : 75) * (mode.dayMul ?? 1) * (1 + 0.1 * up('day'));
const PREP = 45;                                   // Belejring: forberedelsestid før første bølge
const nightDark = () => mode.dark ?? NIGHT_DARK;

function newGame() {
  resetGore(); resetMobs(); resetPlayer(); genWorld(); bakeMinimap();
  texts = [];
  scrap = (mode.startScrap ?? 30) + 15 * up('scrap'); day = 1; time = 0; phase = 'day'; phaseT = mode.siege ? PREP : dayLen(); dark = 0; fallT = 0; dayMobT = 30;
  stats = { kills: 0, heads: 0, limbs: 0, burst: 0, shredded: 0, blood: 0, built: 0, nights: 0, deaths: 0, bosses: 0 };
  siegeT = 0; waveT = 0; waveClear = false; overReason = ''; nightT = 0;
  sandNight = false; sandQ = []; sandBoom = []; sandT = 0;
  best = mode.key ? getBest(mode) : 0;
  buildMode = false; buildSel = 0; uiHold = false;
  paid = false;                                     // en ny runde: mønterne udbetales når den slutter
  spawnPiles(mode.sandbox ? 0 : 10); pickDirs();
  [banner, banner2] = mode.sandbox ? ['SANDBOX', 'Everything is free – send mutants with the panel on the left']
    : mode.siege ? ['SIEGE', `Build fast – the first mutants arrive in ${PREP} seconds`]
    : mode.oneLife ? ['NIGHTMARE', 'You only have one life. The mutants are stronger, and scrap is rare']
    : mode.bossHunt ? ['FLESH MOUNTAIN HUNT', 'A Flesh Mountain comes every night – build turrets and steel walls!']
    : ['DAY 1', 'Build a defense around the bunker before night falls'];
  bannerT = 4;
  cam.x = clamp(player.x - VW / 2, 0, WORLD - VW); cam.y = clamp(player.y - VH / 2, 0, WORLD - VH); cam.shake = 0;
}

// ---------- dag og nat ----------
function pickDirs() {
  const n = day === 1 ? 1 : day < 4 ? 2 : day < 7 ? randi(2, 3) : randi(3, 4);
  dirs = ['N', 'E', 'S', 'W'].sort(() => Math.random() - 0.5).slice(0, n);
}
function buildWave(n) {
  const list = [], total = Math.max(4, Math.round((8 + n * 5) * (mode.waveMul ?? 1)));
  const pH = n >= 2 ? 0.2 : 0, pS = n >= 3 ? 0.12 : 0, pD = n >= 4 ? 0.08 : 0, pB = n >= 4 ? Math.min(0.12, 0.03 + (n - 4) * 0.015) : 0;
  for (let i = 0; i < total; i++) {
    let r = Math.random(), k = 'walker';
    if ((r -= pH) < 0) k = 'hound'; else if ((r -= pS) < 0) k = 'spitter'; else if ((r -= pD) < 0) k = 'digger'; else if ((r -= pB) < 0) k = 'brute';
    list.push(k);
  }
  if (n === 3) list.splice(randi(6, list.length - 1), 0, 'brute');              // den første slagter
  if (mode.bossHunt) {                                                          // Kødbjerg-jagt: 1 hver nat, flere senere
    const nb = Math.min(5, 1 + Math.floor(n / 3));
    for (let b = 0; b < nb; b++) list.splice(Math.floor(list.length * (b + 1) / (nb + 1)), 0, 'boss');
  } else if (n % 5 === 0) list.splice(Math.floor(list.length * 0.6), 0, 'boss');  // Kødbjerget hver 5. nat
  return list;
}
const newUnlocks = d => [...BUILDS.filter(b => unlockDay(b) === d).map(b => b.name), ...WEAPONS.filter(w => unlockDay(w) === d).map(w => w.name)];
function saveBest() {
  if (!mode.key) return;
  const v = mode.timeRec ? Math.floor(siegeT) : stats.nights;
  if (v > best) { best = v; localStorage.setItem(mode.key, best); }
}
function edgePoint(dir) {
  for (let t = 0; t < 30; t++) {
    const u = rand(150, WORLD - 150), e = 26;
    const x = dir === 'N' || dir === 'S' ? u : dir === 'W' ? e : WORLD - e;
    const y = dir === 'E' || dir === 'W' ? u : dir === 'N' ? e : WORLD - e;
    if (!rock[idx(toCell(x), toCell(y))]) return [x, y];
  }
  return [WORLD / 2, 26];
}
function startDusk() {
  phase = 'dusk'; phaseT = 4; duskFrom = dark;
  toSpawn = buildWave(day); waveTotal = toSpawn.length; nightLen = (30 + day * 3) * (mode.nightMul ?? 1);
  if (mode.siege) { nightLen = 24 + day * 2; waveT = nightLen + 34; waveClear = false; }
  banner = mode.siege ? `WAVE ${day}` : `NIGHT ${day}`; banner2 = `They come from the ${dirs.map(d => DIR_NAME[d]).join(' and ')}`; bannerT = 4;
  sfx('night');
}
function startDawn() {
  phase = 'dawn'; phaseT = 4; stats.nights = day;
  const bonus = Math.round((15 + day * 5) * lootMul()); scrap += bonus;
  player.gren = Math.min(grenMax(), player.gren + 2);
  bunker.hp = Math.min(bunker.maxHp, bunker.hp + 60);
  saveBest();
  banner = `NIGHT ${day} SURVIVED`; banner2 = `+${bonus} bonus scrap · +2 grenades`; bannerT = 4;
  sfx('dawn'); fadeGore(0.15);
}
function startDay() {
  phase = 'day'; day++; phaseT = dayLen(); dayMobT = rand(15, 25);
  pickDirs(); spawnPiles(6);
  const nu = newUnlocks(day);
  banner = `DAY ${day}`; banner2 = nu.length ? `New: ${nu.join(', ')}` : 'Keep building – the nights get worse'; bannerT = 4;
}
function updatePhase(dt) {
  if (mode.sandbox) { updateSandbox(dt); return; }
  if (phase === 'day') {
    phaseT -= dt;
    dark = phaseT < 15 ? 0.3 * (1 - Math.max(0, phaseT) / 15) : 0;
    // enkelte strejfere om dagen, så der er noget at skyde på
    if (!mode.siege && (dayMobT -= dt) <= 0) {
      dayMobT = rand(10, 16);
      if (mobs.filter(m => m.day).length < 1 + Math.floor(day / 2)) {
        const [x, y] = edgePoint(pick(['N', 'E', 'S', 'W']));
        spawnMob(day >= 3 && chance(0.3) ? 'hound' : 'walker', x, y, day).day = true;
      }
    }
    if (phaseT <= 0) startDusk();
  } else if (phase === 'dusk') {
    phaseT -= dt; dark = duskFrom + (nightDark() - duskFrom) * (1 - Math.max(0, phaseT) / 4);
    if (phaseT <= 0) { phase = 'night'; nightT = 0; spawnT = 0; }
  } else if (phase === 'night') {
    nightT += dt; dark = nightDark();
    if (toSpawn.length && (spawnT -= dt) <= 0) {
      const g = Math.min(toSpawn.length, randi(1, 3) + Math.floor(day / 4));
      for (let i = 0; i < g; i++) {
        const k = toSpawn.shift(), [x, y] = edgePoint(pick(dirs));
        spawnMob(k, clamp(x + rand(-30, 30), 20, WORLD - 20), clamp(y + rand(-30, 30), 20, WORLD - 20), day);
        if (k === 'boss') { banner = 'FLESH MOUNTAIN INCOMING'; banner2 = toSpawn.includes('boss') ? 'And more are coming...' : 'It eats through everything'; bannerT = 3.5; sfx('night'); shake(8); }
      }
      spawnT = nightLen / Math.max(1, waveTotal) * g * rand(0.6, 1.4);
    }
    // svækkede mure gør nye ruter billigere – regn vejen om hvert sekund, hvis noget har taget skade
    if ((flowRefresh -= dt) <= 0) { flowRefresh = 1; if (flowHurt) { flowDirty = true; flowHurt = false; } }
    if (mode.siege) updateSiege(dt);
    else if (!toSpawn.length && !mobs.length) startDawn();
    else if (!toSpawn.length && nightT > nightLen + 80 && mobs.length <= 3 && !mobs.some(m => m.kind === 'boss')) {
      for (const m of mobs) floatText(m.x, m.y - 20, 'FLEEING', '#aaa', 14);
      mobs = []; bossRef = null; startDawn();
    }
  } else if (phase === 'dawn') {
    phaseT -= dt; dark = nightDark() * Math.max(0, phaseT) / 4;
    if (phaseT <= 0) startDay();
  }
}

// ---------- Belejring: ingen dage, bølgerne kommer uanset hvad ----------
function updateSiege(dt) {
  siegeT += dt;
  if (!toSpawn.length && !mobs.length && !waveClear) {             // bølgen er ryddet: kort pause og en lille bonus
    waveClear = true; waveT = Math.min(waveT, 12);
    const bonus = 10 + day * 3; scrap += bonus; scrapPulse = 1;
    player.gren = Math.min(grenMax(), player.gren + 1); bunker.hp = Math.min(bunker.maxHp, bunker.hp + 40);
    stats.nights = Math.max(stats.nights, day); saveBest();
    banner = `WAVE ${day} CLEARED`; banner2 = `+${bonus} scrap · +1 grenade · bunker +40`; bannerT = 3; sfx('dawn');
  }
  if ((waveT -= dt) <= 0) nextWave();
}
function nextWave() {
  stats.nights = Math.max(stats.nights, day); saveBest();
  day++; waveClear = false; nightT = 0;
  pickDirs();
  toSpawn.push(...buildWave(day)); waveTotal = toSpawn.length; spawnT = 0;
  nightLen = 24 + day * 2; waveT = nightLen + 34;
  spawnPiles(2); fadeGore(0.05);
  const nu = newUnlocks(day);
  banner = `WAVE ${day}`; banner2 = nu.length ? `New: ${nu.join(', ')}` : `They come from the ${dirs.map(d => DIR_NAME[d]).join(' and ')}`; bannerT = 3.5;
  sfx('night');
}

// ---------- Sandkasse: du bestemmer selv ----------
const SAND_KINDS = [['walker', 'Mutant'], ['hound', 'Hound'], ['spitter', 'Spitter'], ['digger', 'Digger'], ['brute', 'Butcher'], ['boss', 'Flesh Mountain']];
function updateSandbox(dt) {
  phase = sandNight ? 'night' : 'day';
  dark += ((sandNight ? NIGHT_DARK : 0) - dark) * Math.min(1, dt * 2.5);
  nightT += dt; scrap = 9999; player.gren = 5;
  if (sandGod) { bunker.hp = bunker.maxHp; if (!player.dead) player.hp = player.maxHp; }
  if ((sandT -= dt) <= 0 && sandQ.length) {                       // de bestilte mutanter kommer et par ad gangen
    sandT = 0.06;
    for (let i = 0; i < 3 && sandQ.length; i++) {
      const q = sandQ.shift(), [x, y] = edgePoint(q.dir === '*' ? pick(['N', 'E', 'S', 'W']) : q.dir);
      spawnMob(q.k, clamp(x + rand(-40, 40), 20, WORLD - 20), clamp(y + rand(-40, 40), 20, WORLD - 20), 1);
    }
  }
  for (let i = 0; i < 4 && sandBoom.length; i++) {                // "SPRÆNG ALLE" – nogle stykker pr. frame
    const m = sandBoom.shift();
    if (m.dead) continue;
    if (m.under) m.under = false;
    addFx({ x: m.x, y: m.y, vx: 0, vy: 0, life: 0.12, max: 0.12, r: 30 * m.d.sc, color: '#ffb050', kind: 'flash', light: 160 });
    killMob(m, 9999, rand(-1, 1), rand(-1, 1), 'explosion');
  }
  if ((flowRefresh -= dt) <= 0) { flowRefresh = 1; if (flowHurt) { flowDirty = true; flowHurt = false; } }
}
function sandSend(k) {
  const n = k === 'boss' ? Math.min(sandN, 10) : sandN;
  if (mobs.length + sandQ.length + n > 400) { floatText(player.x, player.y - 40, 'Too many mutants!', '#e0a0a0', 16); sfx('deny'); return; }
  for (let i = 0; i < n; i++) sandQ.push({ k, dir: sandDir });
  sfx('growl');
}
function sandBlowUp() {
  sandBoom = mobs.filter(m => !m.dead);
  if (sandBoom.length) { sfx('boom'); shake(10); }
}
function bunkerFell() {
  if (fallT > 0 || state !== 'play') return;
  if (mode.sandbox && sandGod) { bunker.hp = 1; return; }          // udødelig i sandkassen – selv mod 50 Kødbjerge
  fallT = 3.2; bunker.hp = 0; overReason = 'bunker';
  for (let i = 0; i < 4; i++) explode(BX + rand(-60, 60), BY + rand(-60, 60), 120, 300);
  banner = 'THE BUNKER HAS FALLEN'; banner2 = ''; bannerT = 3.2; shake(24);
}

// ---------- spil-løkken ----------
function update(dt) {
  time += dt;
  updatePhase(dt);
  updateBuildings(dt);
  // klik på en knap (byggebar, våbenbar, sandkasse-panel) bruges kun af knappen
  if (!mouse.down) uiHold = false;
  if (mouse.click) { const b = uiHover(); if (b) { b.fn(); sfx('click'); uiHold = true; mouse.click = false; } }
  updatePlayer(dt);
  mouse.click = mouse.rclick = false;
  updateMobs(dt); updateCorpses(dt);
  updateBullets(dt); updateGrenades(dt); updateOrbs(dt);
  updateBlood(dt); updatePools(dt); updateGibs(dt); updateFx(dt); updateScreenBlood(dt); updateTexts(dt);
  hurtFlash = Math.max(0, hurtFlash - dt); scrapPulse = Math.max(0, scrapPulse - dt * 3); bannerT -= dt;
  // hjertet hamrer når livet er lavt
  heartPulse = Math.max(0, heartPulse - dt * 3);
  if (player.hp < 35 && !player.dead && (heartT -= dt) <= 0) { sfx('heart'); heartPulse = 1; heartT = 0.45 + player.hp / 35 * 0.55; }
  if (fallT > 0 && (fallT -= dt) <= 0) gameOver();
  // kameraet følger spilleren og kigger lidt i sigteretningen
  const p = player, tx = (p.dead ? BX : p.x + (mouse.x - VW / 2) * 0.22) - VW / 2, ty = (p.dead ? BY : p.y + (mouse.y - VH / 2) * 0.22) - VH / 2;
  const k = Math.min(1, dt * 6);
  cam.x += (clamp(tx, 0, WORLD - VW) - cam.x) * k; cam.y += (clamp(ty, 0, WORLD - VH) - cam.y) * k;
  cam.shake = Math.max(0, cam.shake - dt * 40);
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  if (state === 'play') update(dt);
  draw();
}

// ---------- tegning ----------
const lightCv = document.createElement('canvas'); lightCv.width = VW; lightCv.height = VH;
const lctx = lightCv.getContext('2d');
const redVigCv = document.createElement('canvas'); redVigCv.width = VW; redVigCv.height = VH;
{
  const c = redVigCv.getContext('2d'), g = c.createRadialGradient(VW / 2, VH / 2, VH * 0.35, VW / 2, VH / 2, VW * 0.62);
  g.addColorStop(0, 'rgba(120,0,0,0)'); g.addColorStop(1, 'rgba(150,0,0,0.85)'); c.fillStyle = g; c.fillRect(0, 0, VW, VH);
}
const MM = 170, minimapCv = document.createElement('canvas'); minimapCv.width = minimapCv.height = MM;
function bakeMinimap() {
  const c = minimapCv.getContext('2d'), S = MM / WORLD;
  c.fillStyle = '#2b2a1e'; c.fillRect(0, 0, MM, MM);
  c.fillStyle = '#3a3830'; c.fillRect(0, (BY - 70) * S, MM, 140 * S); c.fillRect((BX - 70) * S, 0, 140 * S, MM);
  c.fillStyle = '#77736b';
  for (let i = 0; i < GW * GH; i++) if (rock[i]) c.fillRect((i % GW) * TILE * S, ((i / GW) | 0) * TILE * S, TILE * S + 0.6, TILE * S + 0.6);
  c.strokeStyle = 'rgba(232,163,58,0.35)'; c.lineWidth = 1;
  c.strokeRect(ZONE.x0 * TILE * S, ZONE.y0 * TILE * S, (ZONE.x1 - ZONE.x0 + 1) * TILE * S, (ZONE.y1 - ZONE.y0 + 1) * TILE * S);
}

function draw() {
  const c = ctx;
  c.setTransform(1, 0, 0, 1, 0, 0);
  const ox = Math.round(cam.x + (cam.shake ? rand(-cam.shake, cam.shake) : 0)), oy = Math.round(cam.y + (cam.shake ? rand(-cam.shake, cam.shake) : 0));
  c.fillStyle = '#000'; c.fillRect(0, 0, VW, VH);
  c.save(); c.translate(-ox, -oy);
  drawGround(c);
  const gx = clamp(Math.floor(cam.x), 0, WORLD - VW), gy = clamp(Math.floor(cam.y), 0, WORLD - VH);
  c.drawImage(goreCv, gx, gy, VW, VH, gx, gy, VW, VH);
  drawZone(c, buildMode);
  drawAcids(c); drawRocks(c); drawPiles(c); drawLowBuildings(c); drawOrbs(c); drawCorpses(c);
  drawHighBuildings(c); drawMobs(c); drawPlayer(c);
  drawGrenades(c); drawSpits(c); drawGibs(c); drawDrops(c); drawFx(c);
  c.restore();
  drawDarkness(c, ox, oy);
  c.save(); c.translate(-ox, -oy);
  drawMobEyes(c, dark);
  drawBullets(c); drawBuildGhost(c); drawPrompts(c); drawTexts(c);
  c.restore();
  drawHUD(c);
}
// mørket er et lag ovenpå, hvor lysene (lommelygte, lamper, mundingsglimt, eksplosioner) bliver skåret ud
function drawDarkness(c, ox, oy) {
  if (dark <= 0.01) return;
  const l = lctx;
  l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, VW, VH);
  l.fillStyle = phase === 'day' ? `rgba(60,20,10,${dark})` : `rgba(4,6,18,${dark})`; l.fillRect(0, 0, VW, VH);
  l.globalCompositeOperation = 'destination-out';
  const glow = (x, y, r, a) => {
    const g = l.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    l.fillStyle = g; l.beginPath(); l.arc(x, y, r, 0, 6.3); l.fill();
  };
  if (!player.dead) {
    const px = player.x - ox, py = player.y - oy, a = player.ang;
    glow(px, py, 120, 0.85);
    const g = l.createRadialGradient(px, py, 10, px, py, 480);
    g.addColorStop(0, 'rgba(0,0,0,0.97)'); g.addColorStop(0.65, 'rgba(0,0,0,0.7)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    l.fillStyle = g; l.beginPath(); l.moveTo(px, py); l.arc(px, py, 480, a - 0.42, a + 0.42); l.closePath(); l.fill();
  }
  glow(BX - ox, BY - oy, 230, 0.8);
  for (const b of buildings) if (b.def.id === 'turret' && visible(b, 80)) glow(b.x - ox, b.y - oy, 80, 0.5);
  for (const f of fx) if (f.light && visible(f, f.light)) glow(f.x - ox, f.y - oy, f.light * (0.5 + 0.5 * f.life / f.max), Math.min(1, f.life / f.max + 0.3));
  for (const a of acids) if (visible(a, 60)) glow(a.x - ox, a.y - oy, 55, 0.35);
  for (const g of grenades) glow(g.x - ox, g.y - oy, 30, 0.4);
  l.globalCompositeOperation = 'source-over';
  c.drawImage(lightCv, 0, 0);
}
function drawPrompts(c) {
  if (lootTarget && !player.dead) {
    c.textAlign = 'center'; c.font = `16px ${BIG}`;
    const s = lootTarget.prog > 0 ? 'SEARCHING...' : `HOLD E  (${lootTarget.charges} left)`;
    c.fillStyle = '#000'; c.fillText(s, lootTarget.x + 1, lootTarget.y - 37);
    c.fillStyle = '#ffd27a'; c.fillText(s, lootTarget.x, lootTarget.y - 38);
  }
}

// ---------- HUD ----------
function txt(c, s, x, y, size, color, align = 'left', font = BIG) {
  c.font = `${size}px ${font}`; c.textAlign = align;
  c.fillStyle = 'rgba(0,0,0,0.85)'; c.fillText(s, x + 2, y + 2);
  c.fillStyle = color; c.fillText(s, x, y);
}
function panel(c, x, y, w, h, hl) {
  c.fillStyle = hl ? 'rgba(232,163,58,0.3)' : 'rgba(0,0,0,0.6)'; rrect(c, x, y, w, h, 8); c.fill();
  c.strokeStyle = hl ? '#e8a33a' : 'rgba(232,163,58,0.3)'; c.lineWidth = hl ? 2 : 1; c.stroke();
}
function bar(c, x, y, w, h, k, col, label, right) {
  txt(c, label, x, y - 5, 14, '#ddd');
  if (right) txt(c, right, x + w, y - 5, 13, '#bbb', 'right', 'system-ui, sans-serif');
  c.fillStyle = '#1b1b1b'; c.fillRect(x, y, w, h);
  c.fillStyle = col; c.fillRect(x, y, w * clamp(k, 0, 1), h);
  c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}
// knapper registreres mens de tegnes og tjekkes i næste update – så klik og tegning altid passer sammen
const SYS = 'system-ui, sans-serif';
function uiBtn(x, y, w, h, fn, label = '') { uiBtns.push({ x, y, w, h, fn, label }); }
function uiHover() { for (let i = uiBtns.length - 1; i >= 0; i--) { const b = uiBtns[i]; if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) return b; } return null; }
const isHover = (x, y, w, h) => mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
function button(c, x, y, w, h, label, sel, fn, color = '#ddd', size = 14) {
  panel(c, x, y, w, h, sel);
  if (!sel && isHover(x, y, w, h)) { c.strokeStyle = '#ffd27a'; c.lineWidth = 1.5; rrect(c, x, y, w, h, 8); c.stroke(); }
  txt(c, label, x + w / 2, y + h / 2 + size * 0.36, size, sel ? '#fff' : color, 'center', SYS);
  uiBtn(x, y, w, h, fn, label);
}
function drawHUD(c) {
  uiBtns.length = 0;
  if (!player.dead && player.hp < 35) { c.globalAlpha = 0.45 + heartPulse * 0.55; c.drawImage(redVigCv, 0, 0); c.globalAlpha = 1; }
  if (hurtFlash > 0) { c.fillStyle = `rgba(160,0,0,${hurtFlash * 0.5})`; c.fillRect(0, 0, VW, VH); }
  drawScreenBlood(c);
  if (state === 'menu') return;

  // bunker, liv, skrot og granater
  panel(c, 14, 14, 300, 128);
  const bk = bunker.hp / bunker.maxHp, flash = time - bunker.seen < 0.6 && (time * 8 | 0) % 2;
  bar(c, 28, 40, 272, 16, bk, flash ? '#ff5030' : bk > 0.3 ? '#e8a33a' : '#e04040', 'BUNKER', `${Math.max(0, Math.ceil(bunker.hp))} / ${bunker.maxHp}`);
  bar(c, 28, 78, 272, 11, player.hp / player.maxHp, player.hp > 35 ? '#7fd34e' : '#e04040', 'YOU');
  txt(c, `SCRAP ${mode.sandbox ? '∞' : scrap}`, 28, 124, 22 + scrapPulse * 5, scrapPulse > 0 ? '#fff2c0' : '#ffd27a');
  txt(c, 'GRENADES', 180, 122, 13, '#bbb');
  const gs = player.gren > 5 ? 7.5 : 11;                                        // flere granater: tættere prikker
  for (let i = 0; i < player.gren; i++) { c.fillStyle = '#7a8a4a'; c.beginPath(); c.arc(258 + i * gs, 117, 4.5, 0, 6.3); c.fill(); }
  if (!mode.sandbox) txt(c, `🪙 +${runCoins()}`, 24, 164, 16, '#ffd860');
  if (Admin.god) txt(c, '🛡 GOD MODE', mode.sandbox ? 24 : 110, 164, 14, '#4ad0ff', 'left', SYS);

  // dag / nat
  let title, sub = '', col = '#ffd27a';
  if (mode.sandbox) { title = 'SANDBOX'; col = '#9fdf6a'; sub = `${mobs.length + sandQ.length} mutants   ·   N: make it ${sandNight ? 'day' : 'night'}`; }
  else if (phase === 'day') {
    const t = fmtTime(Math.ceil(phaseT));
    title = mode.siege ? 'PREPARATION' : `DAY ${day}`;
    sub = mode.siege ? `The first mutants arrive in ${t}   ·   N: start now` : `Night falls in ${t}   ·   N: start the night now`;
  } else if (phase === 'dusk') { title = mode.siege ? 'HERE THEY COME' : 'THE SUN IS SETTING'; col = '#ff8a4a'; }
  else if (phase === 'night' && mode.siege) {
    title = `WAVE ${day}`; col = '#ff4a3a';
    sub = `${toSpawn.length + mobs.length} mutants   ·   next wave in ${Math.max(0, Math.ceil(waveT))} sec   ·   time ${fmtTime(siegeT)}`;
  }
  else if (phase === 'night') { title = `NIGHT ${day}`; col = '#ff4a3a'; sub = `${toSpawn.length + mobs.length} mutants left`; }
  else { title = 'DAWN BREAKS'; col = '#ffe08a'; }
  txt(c, title, VW / 2, 44, 34, col, 'center');
  if (sub) txt(c, sub, VW / 2, 68, 15, '#ddd', 'center', SYS);
  if (phase === 'day' && !mode.sandbox) { c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(VW / 2 - 120, 76, 240, 4); c.fillStyle = '#ffd27a'; c.fillRect(VW / 2 - 120, 76, 240 * phaseT / (mode.siege ? PREP : dayLen()), 4); }
  if (time - bunker.seen < 1.2 && (time * 3 | 0) % 2 && bunker.hp > 0) txt(c, 'THE BUNKER IS UNDER ATTACK!', VW / 2, 100, 20, '#ff5040', 'center');

  const bosses = mobs.filter(m => m.kind === 'boss' && !m.dead);
  if (bosses.length) {
    txt(c, bosses.length > 1 ? `FLESH MOUNTAINS × ${bosses.length}` : 'FLESH MOUNTAIN', VW / 2, 124, 18, '#ff6060', 'center');
    const bh = bosses.length > 1 ? 7 : 12;
    bosses.slice(0, 4).forEach((m, i) => {
      const y = 130 + i * (bh + 3);
      c.fillStyle = '#1b0000'; c.fillRect(VW / 2 - 230, y, 460, bh);
      c.fillStyle = '#c01010'; c.fillRect(VW / 2 - 230, y, 460 * Math.max(0, m.hp / m.maxHp), bh);
    });
  }

  drawDirArrows(c); drawBunkerArrow(c);
  if (buildMode) drawBuildBar(c); else drawWeaponBar(c);
  drawMinimap(c);
  if (mode.sandbox) drawSandPanel(c);

  const h = hint();
  if (h) { c.font = '15px system-ui, sans-serif'; const w = c.measureText(h).width + 30; panel(c, VW / 2 - w / 2, VH - 150, w, 30); txt(c, h, VW / 2, VH - 130, 15, '#ffe6b0', 'center', SYS); }

  if (bannerT > 0) {
    c.globalAlpha = Math.min(1, bannerT * 1.5);
    txt(c, banner, VW / 2, VH * 0.32, 64, phase === 'night' || phase === 'dusk' || fallT > 0 ? '#ff3a2a' : '#ffd27a', 'center');
    if (banner2) txt(c, banner2, VW / 2, VH * 0.32 + 40, 22, '#eee', 'center', 'system-ui, sans-serif');
    c.globalAlpha = 1;
  }
  if (player.dead && fallT <= 0 && !mode.oneLife) {
    txt(c, 'YOU ARE DOWN', VW / 2, VH * 0.5, 54, '#ff3a2a', 'center');
    txt(c, `You respawn at the bunker in ${Math.ceil(player.respawn)}`, VW / 2, VH * 0.5 + 34, 18, '#ddd', 'center', 'system-ui, sans-serif');
  }
}
function hint() {
  if (mode.sandbox) return time < 15 ? 'Everything is free · click a mutant in the panel to send it · N: day/night · X: remove tool' : '';
  if (mode.siege && phase === 'day') return stats.built === 0 ? 'Press B (or click BUILD) and build a ring of walls – the mutants are coming soon!' : 'You get scrap from dead mutants and scrap piles  ·  N: start the waves now';
  if (day === 1 && phase === 'day') {
    if (stats.built === 0) return 'Press B (or click BUILD): choose with 1-7 and click to place walls and traps around the bunker';
    if (scrap < 10) return 'Need scrap? Walk to a scrap pile and HOLD E  (yellow dots on the map in the bottom right)';
    if (stats.built < 8) return 'The mutants go for the BUNKER – build a ring of walls. They hack through the weakest wall';
    return 'Ready? Press N to start the night now (or wait for the sun to set)';
  }
  if (day === 1 && phase === 'night' && nightT < 10) return 'Shoot with left click  ·  G: grenade  ·  B: build and repair  ·  X: remove';
  return '';
}
function drawDirArrows(c) {
  const show = (phase === 'day' && phaseT < 20) || phase === 'dusk' || (phase === 'night' && nightT < 15);
  if (!show || mode.sandbox) return;
  c.globalAlpha = 0.6 + Math.sin(time * 7) * 0.4;
  for (const d of dirs) {
    const [x, y, a] = d === 'N' ? [VW / 2, 120, -Math.PI / 2] : d === 'S' ? [VW / 2, VH - 160, Math.PI / 2] : d === 'E' ? [VW - 230, VH / 2, 0] : [60, VH / 2, Math.PI];
    c.save(); c.translate(x, y); c.rotate(a);
    c.fillStyle = '#ff3a2a'; c.beginPath(); c.moveTo(22, 0); c.lineTo(-8, -18); c.lineTo(-8, 18); c.fill();
    c.restore();
    txt(c, DIR_NAME[d], x + (d === 'E' ? -40 : d === 'W' ? 40 : 0), y + (d === 'N' ? 40 : d === 'S' ? -26 : 6), 18, '#ff6a5a', d === 'E' ? 'right' : d === 'W' ? 'left' : 'center');
  }
  c.globalAlpha = 1;
}
function drawBunkerArrow(c) {
  const sx = BX - cam.x, sy = BY - cam.y;
  if (sx > -60 && sx < VW + 60 && sy > -60 && sy < VH + 60) return;
  const a = Math.atan2(sy - VH / 2, sx - VW / 2);
  const k = Math.min((VW / 2 - 60) / Math.abs(Math.cos(a) || 1e-6), (VH / 2 - 60) / Math.abs(Math.sin(a) || 1e-6));
  const x = VW / 2 + Math.cos(a) * k, y = VH / 2 + Math.sin(a) * k;
  const hit = time - bunker.seen < 1;
  c.save(); c.translate(x, y); c.rotate(a);
  c.fillStyle = hit && (time * 6 | 0) % 2 ? '#ff4030' : '#e8a33a'; c.beginPath(); c.moveTo(16, 0); c.lineTo(-8, -12); c.lineTo(-8, 12); c.fill();
  c.restore();
  txt(c, 'BUNKER', x - Math.cos(a) * 30, y - Math.sin(a) * 24 + 5, 13, hit ? '#ff6050' : '#e8a33a', 'center');
}
function buildIcon(c, id, x, y) {
  c.save(); c.translate(x, y);
  if (id === 'wood' || id === 'gate') {
    c.fillStyle = id === 'wood' ? '#7a5530' : '#8f6a3a'; c.fillRect(-12, -12, 24, 24);
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1; c.beginPath(); for (let k = -6; k <= 6; k += 6) { c.moveTo(-12, k); c.lineTo(12, k); } c.stroke();
    if (id === 'gate') { c.fillStyle = '#4a4d52'; c.fillRect(-9, -12, 3, 24); c.fillRect(6, -12, 3, 24); }
  } else if (id === 'steel') {
    c.fillStyle = '#7d8389'; c.fillRect(-12, -12, 24, 24); c.fillStyle = '#555b61';
    for (const [px, py] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) { c.beginPath(); c.arc(px, py, 1.6, 0, 6.3); c.fill(); }
  } else if (id === 'spikes') {
    c.fillStyle = '#2b2a28'; c.fillRect(-12, -12, 24, 24); c.fillStyle = '#a7a9ab';
    for (let r = 0; r < 2; r++) for (let k = 0; k < 2; k++) { const px = -6 + k * 12, py = -5 + r * 11; c.beginPath(); c.moveTo(px, py - 5); c.lineTo(px + 4, py + 3); c.lineTo(px - 4, py + 3); c.fill(); }
  } else if (id === 'mine') {
    c.fillStyle = '#3e4a2c'; c.beginPath(); c.arc(0, 0, 9, 0, 6.3); c.fill(); c.fillStyle = '#ff3030'; c.beginPath(); c.arc(0, 0, 2.5, 0, 6.3); c.fill();
  } else if (id === 'turret') {
    c.fillStyle = '#3b3f44'; c.fillRect(-12, -12, 24, 24); c.fillStyle = '#1d1f22'; c.fillRect(0, -2.5, 15, 5);
    c.fillStyle = '#5d636a'; c.beginPath(); c.arc(0, 0, 7, 0, 6.3); c.fill();
  } else if (id === 'saw') {
    c.fillStyle = '#b9bcc0'; c.beginPath();
    for (let n = 0; n < 20; n++) { const a = n / 20 * 6.283 + time, r = n % 2 ? 8 : 12; c[n ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    c.fill(); c.fillStyle = '#555'; c.beginPath(); c.arc(0, 0, 3, 0, 6.3); c.fill();
  }
  c.restore();
}
function drawBuildBar(c) {
  const n = BUILDS.length + 1, sw = 106, gap = 6, W = n * sw + (n - 1) * gap, x0 = VW / 2 - W / 2 - 75, y0 = VH - 74;
  const info = buildSel === RM ? 'Remove: click or drag over buildings to tear them down (half the price back)'
    : (d => `${d.name}: ${d.desc}${d.range ? ` (range ${d.range})` : ''}   ·   click: build / repair   ·   X: remove`)(BUILDS[buildSel]);
  txt(c, info, x0, y0 - 10, 14, '#ffe6b0', 'left', SYS);
  for (let i = 0; i < n; i++) {
    const x = x0 + i * (sw + gap), sel = i === buildSel, hv = isHover(x, y0, sw, 60);
    panel(c, x, y0, sw, 60, sel);
    if (!sel && hv) { c.strokeStyle = '#ffd27a'; c.lineWidth = 1.5; rrect(c, x, y0, sw, 60, 8); c.stroke(); }
    uiBtn(x, y0, sw, 60, () => selectBuild(i), 'slot' + i);
    txt(c, String(i + 1), x + 6, y0 + 15, 12, '#999', 'left', SYS);
    if (i === RM) {                                                 // Fjern-værktøjet: et rødt kryds
      c.strokeStyle = '#ff5a4a'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x + 15, y0 + 22); c.lineTo(x + 33, y0 + 40); c.moveTo(x + 33, y0 + 22); c.lineTo(x + 15, y0 + 40); c.stroke(); c.lineCap = 'butt';
      txt(c, 'Remove', x + 44, y0 + 26, 14, '#ffb0a0', 'left', SYS);
      txt(c, 'X', x + 44, y0 + 46, 13, '#999', 'left', SYS);
      continue;
    }
    const b = BUILDS[i], locked = !unlocked(b);
    buildIcon(c, b.id, x + 24, y0 + 32);
    txt(c, b.name, x + 44, y0 + 26, b.name.length > 8 ? 12 : 14, '#eee', 'left', SYS);    // lange navne: lidt mindre skrift
    txt(c, mode.sandbox ? 'free' : `${b.cost} scrap`, x + 44, y0 + 46, 13, scrap >= b.cost ? '#ffd27a' : '#e06060', 'left', SYS);
    if (locked) { c.fillStyle = 'rgba(0,0,0,0.65)'; rrect(c, x, y0, sw, 60, 8); c.fill(); txt(c, `DAY ${unlockDay(b)}`, x + sw / 2, y0 + 37, 18, '#aaa', 'center'); }
  }
  button(c, x0 + n * (sw + gap), y0 + 8, 62, 44, 'CLOSE', false, () => { buildMode = false; }, '#e8a33a', 15);
}
function drawWeaponBar(c) {
  const sw = 150, gap = 8, x0 = VW / 2 - (WEAPONS.length * sw + (WEAPONS.length - 1) * gap) / 2 - 70, y0 = VH - 62;
  for (let i = 0; i < WEAPONS.length; i++) {
    const w = WEAPONS[i], x = x0 + i * (sw + gap), locked = !unlocked(w);
    panel(c, x, y0, sw, 44, i === player.wpn);
    if (i !== player.wpn && isHover(x, y0, sw, 44)) { c.strokeStyle = '#ffd27a'; c.lineWidth = 1.5; rrect(c, x, y0, sw, 44, 8); c.stroke(); }
    uiBtn(x, y0, sw, 44, () => selectWeapon(i), 'wpn' + i);
    txt(c, String(i + 1), x + 8, y0 + 18, 12, '#999', 'left', 'system-ui, sans-serif');
    txt(c, w.name.toUpperCase(), x + sw / 2 + 6, y0 + 29, 17, locked ? '#666' : '#eee', 'center');
    if (locked) txt(c, `DAY ${unlockDay(w)}`, x + sw - 8, y0 + 18, 11, '#888', 'right', SYS);
  }
  button(c, x0 + WEAPONS.length * (sw + gap), y0, 110, 44, 'BUILD (B)', false, () => { if (!player.dead) buildMode = true; }, '#e8a33a', 17);
}
// Sandkasse-panelet til venstre: vælg antal og retning, og klik på en mutant for at sende den
function drawSandPanel(c) {
  const X = 14, Y = 154, W = 300;
  if (!sandOpen) { button(c, X, Y, 190, 32, '▸ SEND MUTANTS (M)', false, () => { sandOpen = true; }, '#9fdf6a'); return; }
  panel(c, X, Y, W, 298);
  txt(c, 'SEND MUTANTS', X + 14, Y + 26, 18, '#9fdf6a');
  button(c, X + W - 40, Y + 8, 30, 24, '–', false, () => { sandOpen = false; });
  txt(c, 'Amount', X + 14, Y + 58, 13, '#bbb', 'left', SYS);
  [1, 5, 20, 50].forEach((n, i) => button(c, X + 64 + i * 57, Y + 42, 51, 24, String(n), sandN === n, () => { sandN = n; }));
  txt(c, 'From', X + 14, Y + 90, 13, '#bbb', 'left', SYS);
  [['*', 'All'], ['N', 'N'], ['E', 'E'], ['S', 'S'], ['W', 'W']].forEach(([d, l], i) => button(c, X + 64 + i * 45.5, Y + 74, i ? 40 : 40, 24, l, sandDir === d, () => { sandDir = d; }));
  SAND_KINDS.forEach(([k, name], i) => {
    const bx = X + 14 + (i % 3) * 92, by = Y + 108 + Math.floor(i / 3) * 46;
    button(c, bx, by, 86, 40, name, false, () => sandSend(k), k === 'boss' ? '#ff7a6a' : '#eee', name.length > 9 ? 12 : 15);
  });
  button(c, X + 14, Y + 206, 132, 34, sandNight ? '☀ MAKE IT DAY' : '☾ MAKE IT NIGHT', false, () => { sandNight = !sandNight; }, '#ffe6b0');
  button(c, X + 152, Y + 206, 134, 34, '💥 BLOW UP ALL', false, sandBlowUp, '#ff8a6a');
  button(c, X + 14, Y + 248, 272, 34, `Invincible (you and the bunker): ${sandGod ? 'ON' : 'OFF'}`, sandGod, () => { sandGod = !sandGod; });
}
function drawMinimap(c) {
  const X = VW - MM - 14, Y = VH - MM - 14, S = MM / WORLD;
  if (mode !== MODES.klassisk) txt(c, mode.name.toUpperCase(), X - 4, Y - 12, 15, mode.oneLife ? '#ff5a4a' : mode.sandbox ? '#9fdf6a' : mode.bossHunt ? '#ff8a7a' : '#e8a33a');
  c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(X - 4, Y - 4, MM + 8, MM + 8);
  c.drawImage(minimapCv, X, Y);
  for (const b of buildings) {
    c.fillStyle = b.def.id === 'turret' ? '#ffd27a' : b.def.id === 'steel' ? '#c0c6cc' : b.def.solid ? '#b08050' : '#777';
    c.fillRect(X + b.gx * TILE * S, Y + b.gy * TILE * S, TILE * S + 0.5, TILE * S + 0.5);
  }
  c.fillStyle = bunker.hp / bunker.maxHp > 0.3 ? '#e8a33a' : '#ff4030'; c.fillRect(X + BC.gx * TILE * S, Y + BC.gy * TILE * S, BC.w * TILE * S, BC.h * TILE * S);
  c.fillStyle = '#ffe066'; for (const p of piles) if (p.charges > 0) c.fillRect(X + p.x * S - 1.5, Y + p.y * S - 1.5, 3, 3);
  for (const m of mobs) { c.fillStyle = m.under ? '#8a6a40' : m.kind === 'boss' ? '#ff2020' : '#e03030'; const r = m.kind === 'boss' ? 6 : m.kind === 'brute' ? 3 : 2; c.fillRect(X + m.x * S - r / 2, Y + m.y * S - r / 2, r, r); }
  c.fillStyle = '#fff'; c.fillRect(X + player.x * S - 2, Y + player.y * S - 2, 4, 4);
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1; c.strokeRect(X + cam.x * S, Y + cam.y * S, VW * S, VH * S);
}

// ---------- menuer og taster ----------
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id);
  document.getElementById('pauseAdmin').style.display = Admin.on ? '' : 'none';      // kun admins ser knappen på pauseskærmen
  document.getElementById('menuAdmin').textContent = Admin.on ? '🛠 ADMIN' : '🔑 ADMIN';
}
// ---------- ADMIN (koden og panelet ligger i ../shared/admin.js) ----------
function killAllMutants() { for (const m of mobs) if (!m.dead) killMob(m, 999, 0, 0, 'explosion'); }
function adminSkip() {                               // dag → nat → næste dag (Belejring: næste bølge)
  if (mode.sandbox) sandNight = !sandNight;
  else if (mode.siege) { killAllMutants(); nextWave(); }
  else if (phase === 'day') startDusk();
  else if (phase === 'dawn') startDay();
  else { toSpawn = []; killAllMutants(); }           // natten slutter af sig selv, når alle er døde
}
function openAdmin() {
  const inRun = state === 'pause', back = state === 'pause' ? 'pause' : state === 'over' ? 'over' : 'menu';
  const go = () => Admin.open({
    title: 'Outbreak', shop, actions: inRun ? [
      { label: '💀 Kill all mutants', fn: killAllMutants },
      { label: '⏩ Skip ahead (day ↔ night)', fn: adminSkip },
      { label: '🥩 Send a Flesh Mountain', fn: () => { const [x, y] = edgePoint(pick(['N', 'E', 'S', 'W'])); spawnMob('boss', x, y, day); } },
      { label: '🔩 +500 scrap', fn: () => { scrap += 500; } },
      { label: '❤️ Full HP + repair bunker', fn: () => { player.hp = player.maxHp; bunker.hp = bunker.maxHp; } },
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
  const b = getBest(MODES.klassisk);
  document.getElementById('bestTxt').textContent = b ? `Record (classic): ${recText(MODES.klassisk, b)}` : '';
  document.getElementById('coinTxt').textContent = `🪙 ${shop.coins.toLocaleString('en-US')} coins`;
  for (const m of Object.values(MODES)) {
    const el = document.getElementById('rec-' + m.id), v = m.key ? getBest(m) : 0;
    if (el) el.textContent = m.key ? (v ? `🏆 ${recText(m, v)}` : 'No record yet') : 'No record – just chaos';
  }
}
function startMode(id) { payout(); mode = MODES[id] || MODES.klassisk; newGame(); state = 'play'; show(null); }
let settingsFrom = 'menu', shopFrom = 'menu';
function showShop() {
  const coins = document.getElementById('shopCoins');
  coins.textContent = `You have 🪙 ${shop.coins.toLocaleString('en-US')} coins`;
  Shop.bind(document.getElementById('shopList'), shop, (id, ok) => {
    sfx(ok ? 'build' : 'deny');
    coins.textContent = `You have 🪙 ${shop.coins.toLocaleString('en-US')} coins`;
  });
  show('shop');
}
// menuknapperne – samlet her, så testbotten også kan "trykke" på dem
function doAct(act) {
  if (act === 'start') startMode(mode.id);
  else if (act === 'modes') { updateBest(); show('modes'); }
  else if (act === 'resume') { state = 'play'; show(null); }
  else if (act === 'menu') { payout(); state = 'menu'; show('menu'); updateBest(); }
  else if (act === 'shop') { shopFrom = state === 'over' ? 'over' : 'menu'; showShop(); }
  else if (act === 'shopBack') { if (shopFrom === 'over') { updateOverCoins(); show('over'); } else { updateBest(); show('menu'); } }
  else if (act === 'settings') { settingsFrom = state === 'pause' ? 'pause' : 'menu'; refreshSettings(); show('settings'); }
  else if (act === 'back') show(settingsFrom);
  else if (act === 'games') { payout(); location.href = '../index.html'; }
  else if (act === 'admin') openAdmin();
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  audioInit(); sfx('click');
  if (b.dataset.mode) { startMode(b.dataset.mode); return; }
  if (b.dataset.act) doAct(b.dataset.act);
  if (b.dataset.gore) { settings.gore = +b.dataset.gore; saveSettings(); refreshSettings(); }
  if (b.dataset.toggle) { const k = b.dataset.toggle; settings[k] = !settings[k]; saveSettings(); refreshSettings(); }
});
function onKey(code) {
  audioInit();
  if (state === 'play') {
    if (code === 'Escape' && buildMode) { buildMode = false; sfx('click'); return; }
    if (code === 'Escape' || code === 'KeyP') { state = 'pause'; mouse.down = mouse.rdown = false; show('pause'); return; }
    if (mode.sandbox && code === 'KeyN') { sandNight = !sandNight; sfx('click'); return; }
    if (mode.sandbox && code === 'KeyM') { sandOpen = !sandOpen; sfx('click'); return; }
    if (player.dead) return;
    if (code === 'KeyB' || code === 'Tab') { buildMode = !buildMode; sfx('click'); }
    else if (code === 'KeyX') { buildMode = true; selectBuild(RM); }        // Fjern-værktøjet (til Mac uden højreklik)
    else if (code === 'KeyN' && phase === 'day') startDusk();
    else if (code === 'KeyG') throwGrenade();
    else if (code.startsWith('Digit')) { const i = +code.slice(5) - 1; if (buildMode) selectBuild(i); else selectWeapon(i); }
  } else if (state === 'pause' && (code === 'Escape' || code === 'KeyP')) { state = 'play'; show(null); }
}
function onWheel(d) {
  if (state !== 'play' || !d || player.dead) return;
  if (buildMode) { buildSel = (buildSel + d + RM + 1) % (RM + 1); sfx('click'); return; }
  let i = player.wpn;
  for (let k = 0; k < WEAPONS.length; k++) { i = (i + d + WEAPONS.length) % WEAPONS.length; if (unlocked(WEAPONS[i])) break; }
  player.wpn = i;
}
function onBlur() { if (state === 'play') { state = 'pause'; show('pause'); } }
let lastPay = 0;
function updateOverCoins() {
  document.getElementById('overCoins').textContent = mode.sandbox ? 'Sandbox gives no coins'
    : `🪙 +${lastPay} coins${mode.id === 'mareridt' ? ' (×1.5 for Nightmare)' : ''} · you have ${shop.coins.toLocaleString('en-US')} in total`;
}
function gameOver() {
  state = 'over';
  saveBest();
  lastPay = payout(); updateOverCoins();
  document.getElementById('overTitle').textContent = overReason === 'dead' ? 'YOU ARE DEAD' : 'THE BUNKER HAS FALLEN';
  const L = (stats.blood * LITER_PER_DROP).toLocaleString('en-US', { maximumFractionDigits: 1 });
  // kun tal og faste tekster her – intet som spilleren selv har skrevet
  const head = mode.siege ? `You held out for <b>${fmtTime(siegeT)}</b> and reached wave <b>${day}</b> · <b>${stats.kills}</b> mutants killed`
    : mode.sandbox ? `Sandbox · <b>${stats.kills}</b> mutants killed`
    : `You survived <b>${stats.nights}</b> ${stats.nights === 1 ? 'night' : 'nights'} and killed <b>${stats.kills}</b> mutants`;
  const boss = mode.bossHunt ? ` · Flesh Mountains killed: <b>${stats.bosses}</b>` : '';
  const rec = mode.key ? `<br>${mode.name} record: <b>${recText(mode, best)}</b>` : '';
  document.getElementById('overStats').innerHTML =
    `${head}<br>
     Buildings built: <b>${stats.built}</b> · Times you died: <b>${stats.deaths}</b>${boss}${rec}
     <div class="gore">💀 ${stats.heads} heads shot off &nbsp;·&nbsp; 🦴 ${stats.limbs} limbs torn off &nbsp;·&nbsp; 💥 ${stats.burst} blown to bits<br>
     🪚 ${stats.shredded} ground into mince &nbsp;·&nbsp; 🩸 ${L} liters of blood spilled</div>`;
  show('over');
}

newGame(); state = 'menu';
updateBest(); refreshSettings(); show('menu');
requestAnimationFrame(frame);
