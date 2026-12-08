'use strict';
// ===== Beast Slayer – boss-motoren + verden 1 (THE PIT): de første fem bosser =====
// Hvert angreb er en generator-funktion: "yield 0.8" = vent 0,8 sek, "const dt = yield 0" = vent til næste frame.
// Så kan et angreb skrives som en lige historie: varsl → vent → storm frem → ram muren → bliv svimmel.

let bosses = [], bossIdx = 0, loop = 0, bossName = '', bossTitle = '';
const spd = () => Math.min(1.6, 1 + loop * 0.1);                     // hurtigere for hver runde
const tele = (b, s) => s * Math.max(0.6, 1 - loop * 0.08) * (b.phase >= 2 ? 0.85 : 1);   // varslerne bliver kortere
const hpMul = () => 1 + loop * 0.7 + loop * loop * 0.12;

function makeUnit(def, x, y, hp, r) {
  return { def, x, y, r, hp: hp * hpMul(), max: hp * hpMul(), co: null, wait: 0, idle: 1.8, phase: 1, stun: 0, flash: 0, face: Math.PI / 2,
    anim: rand(0, 6), air: 0, dead: false, contact: 12, charging: false, speed: 80, tx: x, ty: y, mt: rand(0, 6), beam: null, glow: 0, atk: '' };
}
// som weightedFn, men angreb bossen ikke har brugt de sidste 4 gange får 3× vægt – så alle angreb kommer i spil
function freshPick(b, list) { const h = b.hist || []; return weightedFn(list.map(([f, w]) => [f, w > 0 && !h.includes(f) ? w * 3 : w])); }
function weightedFn(list) {
  let r = Math.random() * list.reduce((s, x) => s + x[1], 0);
  for (const [f, w] of list) if ((r -= w) <= 0) return f;
  return list[0][0];
}
const toPlayer = b => Math.atan2(player.y - b.y, player.x - b.x);
const distP = b => Math.hypot(player.x - b.x, player.y - b.y);
function rayToWall(x, y, a) {
  const c = Math.cos(a), s = Math.sin(a);
  const tx = c > 0 ? (AX1 - x) / c : c < 0 ? (AX0 - x) / c : 1e9, ty = s > 0 ? (AY1 - y) / s : s < 0 ? (AY0 - y) / s : 1e9;
  return Math.max(0, Math.min(tx, ty));
}
const hitWall = b => b.x - b.r <= AX0 + 1 || b.x + b.r >= AX1 - 1 || b.y - b.r <= AY0 + 1 || b.y + b.r >= AY1 - 1;
function keepIn(b) { b.x = clamp(b.x, AX0 + b.r, AX1 - b.r); b.y = clamp(b.y, AY0 + b.r, AY1 - b.r); }
function chase(b, dt, sp, keep = 0) {
  const d = distP(b), a = toPlayer(b);
  b.face = a;
  if (d > keep) { b.x += Math.cos(a) * sp * dt; b.y += Math.sin(a) * sp * dt; }
}
function moveTo(b, dt, x, y, sp) {
  const dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy);
  if (d > 4) { b.x += dx / d * Math.min(d, sp * dt); b.y += dy / d * Math.min(d, sp * dt); }
}
function ringShots(x, y, n, off, speed, o) { for (let i = 0; i < n; i++) shot(x, y, off + i / n * Math.PI * 2, speed, o); }

function spawnBoss(i) {
  const def = runOrder[i] || BOSSES[i];
  bosses = def.spawn();
  bossName = def.name; bossTitle = def.title;
  banner = def.name; banner2 = def.title; bannerT = 2.6; sfx('roar');
}
function bossAlive() { return bosses.some(b => !b.dead && !b.decoy); }          // lokkebosser tæller ikke
function updateBosses(dt) {
  for (const b of bosses) {
    if (b.dead) continue;
    b.anim += dt;
    if (b.flash > 0) b.flash -= dt;
    if (b.glow > 0) b.glow -= dt;
    if (b.decoyT !== undefined && (b.decoyT -= dt) <= 0) { popDecoy(b); continue; }   // illusioner holder ikke evigt
    if (b.burn || b.venom || b.frost) {                                // kortenes statuseffekter: brand, gift og frost
      let d = 0;
      if (b.burn) { d += b.burn.dps * dt; if ((b.burn.t -= dt) <= 0) b.burn = null; }
      if (b.venom) { d += b.venom.n * b.venom.dps * dt; if ((b.venom.t -= dt) <= 0) b.venom = null; }
      if (b.frost) b.frost = Math.max(0, b.frost - dt * 0.06);
      if (d > 0) { tickDamage(b, d, b.x, b.y, undefined, false); if (b.dead) continue; }
    }
    const bdt = dt * (1 - (b.frost || 0));                             // frost gør bossen langsommere
    if (b.def.tick) b.def.tick(b, dt);                                 // ting der kører hele tiden (fx droner der kredser)
    if (b.stun > 0) { b.stun -= dt; if (chance(dt * 6)) addFx('spark', b.x + rand(-20, 20), b.y - b.r, 4, 0.4, rand(-60, 60), rand(-80, -20)); continue; }
    const ph = b.def.phases || [0.5];                                 // HP-andele hvor næste fase starter
    while (!b.decoy && b.phase - 1 < ph.length && b.hp <= b.max * ph[b.phase - 1]) {
      b.phase++; floatText(b.x, b.y - b.r - 20, b.phase > 2 ? 'FINAL FORM!' : 'ENRAGED!', '#ff3030', 30, 1.4); sfx('roar'); shake(10);
      if (b.def.onPhase) b.def.onPhase(b, b.phase);
    }
    if (b.hp < b.max * 0.5 && !b.under && !b.decoy && chance(dt * 3)) splat(b.x + rand(-b.r, b.r) * 0.6, b.y + rand(-b.r, b.r) * 0.6, rand(3, 6), 0.7, b.def.blood);
    if (b.co) {
      if ((b.wait -= bdt) <= 0) { const r = b.co.next(bdt); if (r.done) { b.co = null; b.charging = false; b.air = 0; b.beam = null; b.under = false; b.fade = 0; b.mirror = false; b.chain = false; b.idle = b.def.idle(b); } else b.wait = r.value; }
    } else {
      b.def.move(b, bdt);
      if ((b.idle -= bdt) <= 0) {
        let f = b.def.attack(b);
        if (f === b.lastAtk) f = b.def.attack(b);                       // samme angreb to gange i træk? træk én gang om (mere variation)
        b.lastAtk = f; b.hist = [...(b.hist || []).slice(-3), f]; b.atk = f.name; b.co = f(b); b.wait = 0;
      }
    }
    keepIn(b);
    if (b.air <= 0 && !b.under && b.contact > 0 && Math.hypot(player.x - b.x, player.y - b.y) < b.r + player.r + 2) hurtPlayer(b.contact * (b.charging ? 1.8 : 1), b.x, b.y);
  }
}
function killBossUnit(b) {
  if (b.dead) return;
  b.dead = true; b.co = null; b.beam = null;
  const s = b.r / 30;
  spray(b.x, b.y, 140, 0, -1, Math.PI, 520, 1.5 * s, 300, b.def.blood);
  for (let i = 0; i < 14; i++) gib(b.x + rand(-b.r, b.r) * 0.5, b.y + rand(-b.r, b.r) * 0.5, i < 3 ? 'limb' : i < 6 ? 'bone' : 'chunk', rand(-320, 320), rand(-320, 320), 1.4 * s, i < 3 ? b.def.skin : null);
  splat(b.x, b.y, 50 * s, 0.9, b.def.blood); splat(b.x + rand(-40, 40), b.y + rand(-40, 40), 30 * s, 0.8, b.def.blood);
  addFx('flash', b.x, b.y, b.r * 3, 0.5); addFx('ring', b.x, b.y, b.r * 4, 0.6);
  shake(22); sfx('bossdie');
  if (b.def.onDeath) b.def.onDeath(b);
  if (!bossAlive()) { for (const d of bosses) if (!d.dead && d.decoy) popDecoy(d); bossSlain(); }
}

// ================= 1. THE BUTCHER =================
const BUTCHER = {
  id: 'butcher', world: 1, atks: ['butcherCharge', 'butcherLeap', 'butcherCleave'],
  name: 'THE BUTCHER', title: 'He has been sharpening his cleaver', skin: '#c89a8a', blood: null,
  spawn() { const b = makeUnit(this, ACX, AY0 + 100, 1400, 40); b.speed = 85; b.contact = 12; return [b]; },
  move(b, dt) { chase(b, dt, b.speed * spd(), 0); },
  idle: b => rand(0.6, 1.2) * (b.phase === 2 ? 0.7 : 1) * Math.max(0.6, 1 - loop * 0.1),
  attack: b => weightedFn([[butcherCharge, 3], [butcherLeap, distP(b) > 220 ? 3 : 1.5], [butcherCleave, distP(b) < 210 ? 4 : 0.4]]),
  draw: drawButcher,
};
function* butcherCharge(b) {
  const n = b.phase === 2 ? randi(2, 3) : 1;
  for (let i = 0; i < n; i++) {
    const a = toPlayer(b); b.face = a;
    const T = tele(b, i ? 0.55 : 0.85);
    warn('rect', { x: b.x, y: b.y, ang: a, len: rayToWall(b.x, b.y, a), w: b.r, dur: T });
    sfx('growl');
    yield T;
    b.charging = true; sfx('charge');
    let t = 0;
    while (t < 1.6) {
      const dt = yield 0; t += dt;
      b.x += Math.cos(a) * 820 * spd() * dt; b.y += Math.sin(a) * 820 * spd() * dt;
      if (chance(dt * 40)) addFx('dust', b.x - Math.cos(a) * b.r, b.y - Math.sin(a) * b.r, 14, 0.4);
      if (hitWall(b)) break;
    }
    b.charging = false; keepIn(b); shake(14); sfx('slam');
    for (let k = 0; k < 8; k++) addFx('dust', b.x + Math.cos(a) * b.r, b.y + Math.sin(a) * b.r, rand(10, 20), 0.6, rand(-80, 80), rand(-80, 80));
    if (i === n - 1) { b.stun = 1.1; floatText(b.x, b.y - b.r - 16, 'STUNNED!', '#ffd860', 22); }
    else yield 0.2;
  }
}
function* butcherLeap(b) {
  const tx = clamp(player.x, AX0 + 70, AX1 - 70), ty = clamp(player.y, AY0 + 70, AY1 - 70), T = tele(b, 1.0);
  warn('circle', { x: tx, y: ty, r: 110, dur: T, dmg: 20, onFire: w => {
    shake(16); sfx('slam'); addFx('ring', w.x, w.y, 160, 0.5);
    for (let k = 0; k < 12; k++) addFx('dust', w.x + rand(-60, 60), w.y + rand(-60, 60), rand(12, 24), 0.7, rand(-60, 60), rand(-60, 60));
    if (b.phase === 2) ringShots(w.x, w.y, 10 + loop * 2, rand(0, 1), 230 * spd(), { col: '#e8dcc0', r: 6, dmg: 10 });
  } });
  const sx = b.x, sy = b.y; let t = 0; sfx('leap');
  while (t < T) { const dt = yield 0; t += dt; const k = Math.min(1, t / T); b.x = lerp(sx, tx, k); b.y = lerp(sy, ty, k); b.air = Math.sin(k * Math.PI) * 130; }
  b.air = 0;
  yield 0.45;
}
function* butcherCleave(b) {
  const a = toPlayer(b), T = tele(b, 0.6); b.face = a;
  warn('cone', { x: b.x, y: b.y, ang: a, len: 190, arc: 1.7, dur: T, dmg: 18, onFire: () => { sfx('swing'); b.swing = 0.25; } });
  yield T + 0.35;
}

// ================= 2. THE BROODMOTHER =================
const BROOD = {
  id: 'brood', world: 1, atks: ['broodEggs', 'broodAcid', 'broodFan'],
  name: 'THE BROODMOTHER', title: 'Her children are hungry', skin: '#b88a98', blood: '#6a7a20',
  spawn() { const b = makeUnit(this, ACX, AY0 + 130, 1600, 50); b.speed = 45; b.contact = 10; return [b]; },
  move(b, dt) {
    if (Math.hypot(b.tx - b.x, b.ty - b.y) < 10 || chance(dt * 0.3)) { b.tx = rand(AX0 + 120, AX1 - 120); b.ty = rand(AY0 + 100, ACY + 60); }
    if (distP(b) < 170) { const a = toPlayer(b); b.tx = b.x - Math.cos(a) * 120; b.ty = b.y - Math.sin(a) * 120; }
    moveTo(b, dt, b.tx, b.ty, b.speed * spd()); b.face = toPlayer(b);
  },
  idle: b => rand(0.9, 1.5) * (b.phase === 2 ? 0.75 : 1) * Math.max(0.6, 1 - loop * 0.1),
  attack: b => weightedFn([[broodEggs, mobs.length + eggs.length * 3 < 10 ? 3 : 0.3], [broodAcid, 3], [broodFan, 2.2]]),
  draw: drawBrood,
};
function* broodEggs(b) {
  const n = (b.phase === 2 ? 5 : 3) + loop;
  sfx('squelch');
  for (let i = 0; i < n; i++) {
    const tx = rand(AX0 + 60, AX1 - 60), ty = rand(AY0 + 60, AY1 - 60), T = 0.85;
    warn('circle', { x: tx, y: ty, r: 26, dur: T, dmg: 10 });
    lob(b.x, b.y, tx, ty, T, () => spawnEgg(tx, ty), '#d8d0a8');
    yield 0.12;
  }
  yield 0.8;
}
function* broodAcid(b) {
  const n = 5 + (b.phase === 2 ? 3 : 0) + loop;
  sfx('spit');
  for (let i = 0; i < n; i++) {
    const tx = clamp(player.x + (i ? rand(-130, 130) : 0), AX0 + 40, AX1 - 40), ty = clamp(player.y + (i ? rand(-130, 130) : 0), AY0 + 40, AY1 - 40), T = tele(b, 0.9);
    warn('circle', { x: tx, y: ty, r: 46, dur: T, dmg: 12, onFire: w => { addPool(w.x, w.y, 50, 4, 14); sfx('sizzle'); splat(w.x, w.y, 22, 0.5, '#5a7a10'); } });
    lob(b.x, b.y, tx, ty, T, null, '#a0e040');
    yield 0.13;
  }
  yield 0.9;
}
function* broodFan(b) {
  for (let wv = 0; wv < 3; wv++) {
    const a = toPlayer(b), n = (b.phase === 2 ? 13 : 9) + loop * 2;
    for (let i = 0; i < n; i++) shot(b.x, b.y, a + (i - (n - 1) / 2) * 0.12, 220 * spd(), { r: 7, dmg: 10, col: '#c8e060' });
    sfx('spit');
    yield 0.45;
  }
  yield 0.5;
}

// ================= 3. THE ROT EYE =================
const EYE = {
  id: 'eye', world: 1, atks: ['eyeSpiral', 'eyeRings', 'eyeLaser'],
  name: 'THE ROT EYE', title: 'It sees everything', skin: '#e8dcc0', blood: '#5a1a5a',
  spawn() { const b = makeUnit(this, ACX, AY0 + 140, 1500, 44); b.speed = 120; b.contact = 10; return [b]; },
  move(b, dt) { b.mt += dt; moveTo(b, dt, ACX + Math.cos(b.mt * 0.5) * 320, ACY - 50 + Math.sin(b.mt * 0.8) * 130, b.speed * spd()); b.face = toPlayer(b); },
  idle: b => rand(0.7, 1.3) * (b.phase === 2 ? 0.75 : 1) * Math.max(0.6, 1 - loop * 0.1),
  attack: b => weightedFn([[eyeSpiral, 3], [eyeRings, 3], [eyeLaser, 2.2]]),
  draw: drawEye,
};
function* eyeSpiral(b) {
  const T = tele(b, 0.6); b.glow = T;
  warn('ring', { x: b.x, y: b.y, r0: b.r, r1: b.r + 46, dur: T }); sfx('charge2');
  yield T;
  const arms = b.phase === 2 ? 3 : 2; let t = 0, a0 = rand(0, 6.28), acc = 0;
  while (t < 2.6) {
    const dt = yield 0; t += dt; acc += dt; a0 += dt * 1.9;
    while (acc >= 0.075) { acc -= 0.075; for (let k = 0; k < arms; k++) shot(b.x, b.y, a0 + k * Math.PI * 2 / arms, 200 * spd(), { r: 7, dmg: 10, col: '#c070ff' }); }
  }
  yield 0.4;
}
function* eyeRings(b) {
  const n = 3 + (b.phase === 2 ? 1 : 0) + loop;
  for (let i = 0; i < n; i++) {
    const cnt = 22, gap = toPlayer(b) + rand(-1.2, 1.2);
    for (let k = 0; k < cnt; k++) { const a = k / cnt * Math.PI * 2; if (angDiff(a, gap) < 0.4) continue; shot(b.x, b.y, a, 170 * spd(), { r: 8, dmg: 10, col: '#e070c0' }); }
    sfx('pulse'); b.glow = 0.2;
    yield 0.6;
  }
  yield 0.4;
}
function* eyeLaser(b) {
  const a0 = toPlayer(b), dir = chance(0.5) ? 1 : -1, T = tele(b, 0.95), beams = b.phase === 2 ? 2 : 1;
  for (let k = 0; k < beams; k++) warn('line', { x: b.x, y: b.y, ang: a0 + k * Math.PI, len: 1600, w: 5, dur: T });
  b.glow = T; sfx('charge2');
  yield T;
  b.beam = { ang: a0, n: beams }; sfx('laser'); let t = 0;
  while (t < 1.6) {
    const dt = yield 0; t += dt;
    b.beam.ang = a0 + dir * 0.95 * (t / 1.6);
    for (let k = 0; k < beams; k++) if (inRect(player.x, player.y, b.x, b.y, b.beam.ang + k * Math.PI, 1600, 14 + player.r * 0.5)) hurtPlayer(16, b.x, b.y);
  }
  b.beam = null;
  yield 0.5;
}

// ================= 4. THE TWIN HOUNDS =================
const HOUNDS = {
  id: 'hounds', world: 1, atks: ['houndLunge', 'houndHowl'],
  name: 'THE TWIN HOUNDS', title: 'Two heads, one hunger', skin: '#8a4a3a', blood: null,
  spawn() {
    const a = makeUnit(this, ACX - 220, AY0 + 100, 800, 28), b = makeUnit(this, ACX + 220, AY0 + 100, 800, 28);
    a.orbit = 1; b.orbit = -1; a.idle = 1.6; b.idle = 2.7;
    for (const u of [a, b]) { u.speed = 160; u.contact = 12; }
    return [a, b];
  },
  move(b, dt) {
    const th = Math.atan2(b.y - player.y, b.x - player.x) + b.orbit * 0.9 * dt * (b.enraged ? 1.5 : 1);
    moveTo(b, dt, player.x + Math.cos(th) * 260, player.y + Math.sin(th) * 260, b.speed * spd() * (b.enraged ? 1.35 : 1));
    b.face = toPlayer(b);
  },
  idle: b => rand(1.0, 1.8) * (b.enraged ? 0.6 : 1) * Math.max(0.6, 1 - loop * 0.1),
  attack: b => weightedFn([[houndLunge, 4], [houndHowl, mobs.length < 6 ? (bosses.filter(u => !u.dead).length === 1 ? 1.5 : 0.7) : 0]]),
  onDeath(b) {
    for (const o of bosses) if (!o.dead && o !== b) { o.enraged = true; floatText(o.x, o.y - 40, 'ENRAGED!', '#ff3030', 28, 1.4); sfx('howl'); }
  },
  draw: drawHound,
};
function* houndLunge(b) {
  const n = b.phase === 2 || b.enraged ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const a = toPlayer(b), T = tele(b, 0.65) * (b.enraged ? 0.8 : 1); b.face = a;
    warn('rect', { x: b.x, y: b.y, ang: a, len: 420, w: b.r, dur: T }); sfx('snarl');
    yield T;
    b.charging = true; let t = 0;
    while (t < 0.58) { const dt = yield 0; t += dt; b.x += Math.cos(a) * 720 * spd() * dt; b.y += Math.sin(a) * 720 * spd() * dt; if (hitWall(b)) break; }
    b.charging = false;
    yield 0.3;
  }
}
function* houndHowl(b) {
  const T = tele(b, 0.7);
  warn('ring', { x: b.x, y: b.y, r0: b.r + 4, r1: 150, dur: T, dmg: 14 }); sfx('howl');
  yield T;
  for (let i = 0; i < 4 + loop; i++) { const [x, y] = edgePoint(); spawnMob('rat', x, y); }
  yield 0.5;
}

// ================= 5. THE FLESH TITAN =================
const TITAN = {
  id: 'titan', world: 1, atks: ['titanSpikes', 'titanSweep', 'titanBurst', 'titanSummon'],
  name: 'THE FLESH TITAN', title: 'The mountain walks', skin: '#c89080', blood: null,
  spawn() { const b = makeUnit(this, ACX, AY0 + 130, 2600, 62); b.speed = 48; b.contact = 16; return [b]; },
  move(b, dt) { chase(b, dt, b.speed * spd(), 120); },
  idle: b => rand(0.8, 1.4) * (b.phase === 2 ? 0.7 : 1) * Math.max(0.6, 1 - loop * 0.1),
  attack: b => weightedFn([[titanSpikes, 3], [titanSweep, distP(b) < 320 ? 3 : 0.4], [titanBurst, 2], [titanSummon, mobs.length < 6 ? 1.2 : 0]]),
  draw: drawTitan,
};
function* titanSpikes(b) {
  const lines = b.phase === 2 ? 3 : 1, base = toPlayer(b);
  sfx('rumble'); shake(5);
  for (let l = 0; l < lines; l++) {
    const a = base + (l - (lines - 1) / 2) * 0.5;
    for (let i = 1; i <= 10; i++) {
      const x = b.x + Math.cos(a) * (b.r + i * 60), y = b.y + Math.sin(a) * (b.r + i * 60);
      if (!inArena(x, y, 10)) break;
      warn('circle', { x, y, r: 36, dur: tele(b, 0.6 + i * 0.09), dmg: 18, onFire: w => { addFx('spike', w.x, w.y, 34, 0.6, rand(0, 6)); sfx('spike'); } });
    }
  }
  yield 1.4;
}
function* titanSweep(b) {
  const a = toPlayer(b), T = tele(b, 1.0); b.face = a;
  warn('cone', { x: b.x, y: b.y, ang: a, len: 300, arc: 2.4, dur: T, dmg: 24, onFire: () => { sfx('swing'); shake(10); b.swing = 0.3; } });
  yield T + 0.5;
}
function* titanBurst(b) {
  const n = 2 + (b.phase === 2 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    b.glow = 0.3; ringShots(b.x, b.y, 24 + loop * 4, i * 0.13, 190 * spd(), { r: 8, dmg: 12, col: '#ff7050' });
    sfx('pulse'); shake(4);
    yield 0.5;
  }
  yield 0.4;
}
function* titanSummon(b) {
  sfx('roar');
  for (let i = 0; i < 4 + loop; i++) spawnMob('walker', b.x + rand(-90, 90), b.y + rand(-90, 90));
  yield 0.8;
}
const BOSSES_W1 = [BUTCHER, BROOD, EYE, HOUNDS, TITAN];          // verden 1 – THE PIT (BOSSES samles i worlds.js)

// ================= tegning =================
function shadow(c, b, k = 1) { c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(b.x + 6, b.y + 10, b.r * 1.05 * k, b.r * 0.8 * k, 0, 0, 6.29); c.fill(); }
const fl = (b, col) => b.flash > 0 ? '#fff' : col;
function drawButcher(c, b) {
  const k = 1 + b.air / 260, y = b.y - b.air * 0.6;
  shadow(c, b, 1 - b.air / 300);
  c.save(); c.translate(b.x, y); c.scale(k, k); c.rotate(b.face);
  const sw = Math.sin(b.anim * 6) * 0.2, cut = (b.swing || 0) > 0;
  c.fillStyle = fl(b, '#c89a8a');                                     // arme
  c.beginPath(); c.ellipse(10, -34, 18, 10, -0.4 + sw, 0, 6.29); c.fill();
  c.beginPath(); c.ellipse(10, 34, 18, 10, 0.4 - sw, 0, 6.29); c.fill();
  c.save(); c.translate(26, 36); c.rotate(cut ? -1.6 : 0.3);           // kødøksen
  c.fillStyle = '#5a3a20'; c.fillRect(-4, -4, 8, 22); c.fillStyle = '#b8bcc0'; c.fillRect(-14, 14, 30, 22); c.fillStyle = '#8a0606'; c.fillRect(-14, 28, 30, 8);
  c.restore();
  c.fillStyle = fl(b, '#b8846f'); c.beginPath(); c.ellipse(0, 0, 34, 40, 0, 0, 6.29); c.fill();   // krop
  c.fillStyle = fl(b, '#d8d0c0'); c.beginPath(); c.ellipse(4, 0, 24, 30, 0, 0, 6.29); c.fill();   // forklæde
  c.fillStyle = '#8a0606'; for (const [x, yy, r] of [[8, -10, 7], [-2, 12, 9], [14, 8, 5]]) { c.beginPath(); c.arc(x, yy, r, 0, 6.29); c.fill(); }
  c.fillStyle = fl(b, '#c89a8a'); c.beginPath(); c.arc(18, 0, 15, 0, 6.29); c.fill();              // hoved
  c.fillStyle = '#ff2a10'; c.fillRect(26, -7, 4, 4); c.fillRect(26, 3, 4, 4);
  c.fillStyle = '#3a0a0a'; c.fillRect(28, -4, 4, 8);
  c.restore();
  if ((b.swing || 0) > 0) b.swing -= 1 / 60;
  if (b.stun > 0) drawStars(c, b.x, y - b.r - 10, b.anim);
}
function drawBrood(c, b) {
  shadow(c, b);
  c.save(); c.translate(b.x, b.y); c.rotate(b.face);
  c.strokeStyle = fl(b, '#5a3a44'); c.lineWidth = 6; c.lineCap = 'round';
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {               // 8 ben
    const a = s * (0.6 + i * 0.55) + Math.sin(b.anim * 5 + i) * 0.15, kx = Math.cos(a), ky = Math.sin(a);
    c.beginPath(); c.moveTo(kx * 30, ky * 30); c.lineTo(kx * 62, ky * 62 + s * 6); c.lineTo(kx * 78 + 6, ky * 78); c.stroke();
  }
  c.fillStyle = fl(b, '#7a4a5a'); c.beginPath(); c.ellipse(-22, 0, 46, 38, 0, 0, 6.29); c.fill();      // bagkrop
  c.fillStyle = 'rgba(216,208,168,0.85)'; for (const [x, y] of [[-40, -14], [-30, 16], [-52, 6], [-18, -22], [-12, 20]]) { c.beginPath(); c.ellipse(x, y, 8, 10, 0, 0, 6.29); c.fill(); }
  c.fillStyle = fl(b, '#9a6a7a'); c.beginPath(); c.ellipse(26, 0, 22, 20, 0, 0, 6.29); c.fill();
  c.fillStyle = '#ff2a10'; for (const [x, y] of [[38, -8], [40, 0], [38, 8], [32, -12], [32, 12]]) { c.beginPath(); c.arc(x, y, 2.6, 0, 6.29); c.fill(); }
  c.strokeStyle = '#2a1018'; c.lineWidth = 3; c.beginPath(); c.moveTo(44, -6); c.lineTo(54, -10); c.moveTo(44, 6); c.lineTo(54, 10); c.stroke();
  c.restore();
}
function drawEye(c, b) {
  const bob = Math.sin(b.anim * 2) * 6, y = b.y + bob;
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(b.x + 8, b.y + 48, b.r * 0.9, b.r * 0.4, 0, 0, 6.29); c.fill();
  c.strokeStyle = fl(b, '#6a3a5a'); c.lineWidth = 6; c.lineCap = 'round';
  for (let i = 0; i < 6; i++) {                                       // tentakler
    const a = Math.PI / 2 + (i - 2.5) * 0.35, w = Math.sin(b.anim * 3 + i) * 10;
    c.beginPath(); c.moveTo(b.x + Math.cos(a) * 30, y + Math.sin(a) * 30);
    c.quadraticCurveTo(b.x + Math.cos(a) * 60 + w, y + Math.sin(a) * 60, b.x + Math.cos(a) * 82 - w, y + Math.sin(a) * 82); c.stroke();
  }
  if (b.glow > 0) { c.fillStyle = 'rgba(200,80,255,0.35)'; c.beginPath(); c.arc(b.x, y, b.r + 18, 0, 6.29); c.fill(); }
  c.fillStyle = fl(b, '#e8dcc0'); c.beginPath(); c.arc(b.x, y, b.r, 0, 6.29); c.fill();
  c.strokeStyle = '#b02020'; c.lineWidth = 1.5;
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3; c.beginPath(); c.moveTo(b.x + Math.cos(a) * b.r, y + Math.sin(a) * b.r); c.lineTo(b.x + Math.cos(a + 0.2) * b.r * 0.6, y + Math.sin(a + 0.2) * b.r * 0.6); c.stroke(); }
  const pa = b.face, px = b.x + Math.cos(pa) * 16, py = y + Math.sin(pa) * 16;
  c.fillStyle = '#4a8a30'; c.beginPath(); c.arc(px, py, 18, 0, 6.29); c.fill();
  c.fillStyle = '#000'; c.beginPath(); c.arc(px, py, b.phase === 2 ? 11 : 8, 0, 6.29); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(px - 5, py - 5, 3, 0, 6.29); c.fill();
  if (b.beam) {
    for (let k = 0; k < b.beam.n; k++) {
      const a = b.beam.ang + k * Math.PI, L = rayToWall(b.x, y, a);
      c.save(); c.translate(b.x, y); c.rotate(a);
      c.fillStyle = 'rgba(200,60,255,0.35)'; c.fillRect(0, -22, L, 44);
      c.fillStyle = 'rgba(255,200,255,0.9)'; c.fillRect(0, -9, L, 18);
      c.restore();
      if (chance(0.5)) addFx('spark', b.x + Math.cos(a) * L, y + Math.sin(a) * L, 5, 0.3, rand(-150, 150), rand(-150, 150));
    }
  }
}
function drawHound(c, b) {
  shadow(c, b, 1.2);
  c.save(); c.translate(b.x, b.y); c.rotate(b.face);
  const run = Math.sin(b.anim * (b.charging ? 22 : 12)) * 8, col = b.enraged ? '#a03a2a' : '#7a4a3a';
  c.fillStyle = fl(b, '#4a2a22');
  for (const [x, s] of [[16, 1], [16, -1], [-20, 1], [-20, -1]]) c.fillRect(x + run * s * (x > 0 ? 1 : -1) - 4, s * 14 - 4, 10, 8);   // ben
  c.fillStyle = fl(b, col); c.beginPath(); c.ellipse(-4, 0, 34, 16, 0, 0, 6.29); c.fill();                        // krop
  c.strokeStyle = '#e8d8c0'; c.lineWidth = 2; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-14 + i * 7, -12); c.lineTo(-12 + i * 7, 12); c.stroke(); }   // ribben
  c.fillStyle = fl(b, col); c.beginPath(); c.ellipse(32, 0, 14, 11, 0, 0, 6.29); c.fill();                        // hoved
  c.fillStyle = '#e8e0d0'; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(40 + i * 2, -7 + i * 4.6); c.lineTo(48, -5 + i * 4.6); c.lineTo(40 + i * 2, -3 + i * 4.6); c.fill(); }   // tænder
  c.fillStyle = b.enraged ? '#ffe030' : '#ff2a10'; c.fillRect(34, -7, 3, 3); c.fillRect(34, 4, 3, 3);
  c.strokeStyle = fl(b, col); c.lineWidth = 4; c.beginPath(); c.moveTo(-36, 0); c.lineTo(-50, Math.sin(b.anim * 8) * 8); c.stroke();   // hale
  c.restore();
}
function drawTitan(c, b) {
  shadow(c, b);
  const pulse = 1 + Math.sin(b.anim * 3) * 0.03;
  c.save(); c.translate(b.x, b.y); c.rotate(b.face); c.scale(pulse, pulse);
  const sw = (b.swing || 0) > 0 ? -0.9 : Math.sin(b.anim * 2) * 0.15;
  c.fillStyle = fl(b, '#a8705f');
  c.save(); c.rotate(sw); c.beginPath(); c.ellipse(20, -60, 34, 18, -0.5, 0, 6.29); c.fill(); c.beginPath(); c.arc(46, -70, 16, 0, 6.29); c.fill(); c.restore();
  c.save(); c.rotate(-sw); c.beginPath(); c.ellipse(20, 60, 34, 18, 0.5, 0, 6.29); c.fill(); c.beginPath(); c.arc(46, 70, 16, 0, 6.29); c.fill(); c.restore();
  c.fillStyle = fl(b, '#b07a68'); c.beginPath(); c.arc(0, 0, 62, 0, 6.29); c.fill();
  c.fillStyle = fl(b, '#c89080'); for (const [x, y, r] of [[-20, -26, 20], [-26, 22, 18], [10, -8, 22], [-40, 0, 14]]) { c.beginPath(); c.arc(x, y, r, 0, 6.29); c.fill(); }
  c.fillStyle = '#5a0a0a'; for (const [x, y, w] of [[-18, -26, 10], [-24, 22, 8], [30, 0, 14]]) { c.beginPath(); c.ellipse(x, y, w * 0.5, w, 0, 0, 6.29); c.fill(); }   // munde
  c.fillStyle = '#ff2a10'; for (const [x, y] of [[40, -10], [40, 10], [-8, -40], [-14, 36], [16, -26]]) { c.beginPath(); c.arc(x, y, 3.2, 0, 6.29); c.fill(); }
  if (b.glow > 0) { c.fillStyle = 'rgba(255,120,80,0.3)'; c.beginPath(); c.arc(0, 0, 76, 0, 6.29); c.fill(); }
  c.restore();
  if ((b.swing || 0) > 0) b.swing -= 1 / 60;
}
function drawStars(c, x, y, t) {
  c.fillStyle = '#ffd860';
  for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.1; c.beginPath(); c.arc(x + Math.cos(a) * 18, y + Math.sin(a) * 6, 3.5, 0, 6.29); c.fill(); }
}
function drawBosses(c) {
  for (const b of bosses) {
    if (b.dead) continue;
    if (b.under) { drawBurrow(c, b); continue; }                       // nedgravet: kun en krusning i jorden
    if (b.fade) c.globalAlpha = 1 - b.fade;
    b.def.draw(c, b); drawWounds(c, b);
    c.globalAlpha = 1;
    if (b.mirror) { c.strokeStyle = `rgba(230,245,255,${0.6 + Math.sin(b.anim * 20) * 0.3})`; c.lineWidth = 4; c.beginPath(); c.arc(b.x, b.y, b.r + 10, 0, 6.29); c.stroke(); }
    if (b.drones) for (const d of b.drones) if (d.hp > 0) drawDrone(c, b.x + Math.cos(d.a) * b.droneR, b.y + Math.sin(d.a) * b.droneR, b.anim);
    drawStatus(c, b);
  }
}
// brand (flammer), gift (grønne bobler) og frost (blå rim) fra kortene
function drawStatus(c, b) {
  if (b.burn) for (let i = 0; i < 5; i++) {
    const a = b.anim * 2 + i * 1.26, x = b.x + Math.cos(a) * b.r * 0.7, y = b.y + Math.sin(a) * b.r * 0.5 - ((b.anim * 60 + i * 13) % 20);
    c.fillStyle = i % 2 ? 'rgba(255,140,30,0.75)' : 'rgba(255,220,80,0.75)'; c.beginPath(); c.arc(x, y, 5 - ((b.anim * 60 + i * 13) % 20) / 5, 0, 6.29); c.fill();
  }
  if (b.venom) { c.fillStyle = 'rgba(120,230,60,0.7)'; for (let i = 0; i < Math.min(6, b.venom.n); i++) { const a = i * 1.05 + b.anim; c.beginPath(); c.arc(b.x + Math.cos(a) * b.r * 0.9, b.y + Math.sin(a) * b.r * 0.9, 3, 0, 6.29); c.fill(); } }
  if (b.frost > 0.01) { c.strokeStyle = `rgba(170,225,255,${Math.min(0.8, b.frost * 4)})`; c.lineWidth = 4; c.beginPath(); c.arc(b.x, b.y, b.r + 4, 0, 6.29); c.stroke(); }
}
// huller og blod: hvert træf efterlader et lille sår (højst 14 – det ældste forsvinder)
function addWound(b, hx, hy) {
  if (!b.wounds) b.wounds = [];
  let dx = hx - b.x, dy = hy - b.y; const d = Math.hypot(dx, dy), lim = b.r * 0.8;
  if (d > lim) { dx *= lim / d; dy *= lim / d; }
  b.wounds.push({ dx, dy, r: rand(2, 3.6), drip: rand(4, 10) });
  if (b.wounds.length > 14) b.wounds.shift();
}
function drawWounds(c, b) {
  if (!b.wounds || !goreOn()) return;
  for (const w of b.wounds) {
    const x = b.x + w.dx, y = b.y + w.dy;
    c.fillStyle = '#5a0606'; c.beginPath(); c.arc(x, y, w.r * 1.5, 0, 6.29); c.fill();
    c.fillStyle = '#1a0202'; c.beginPath(); c.arc(x, y, w.r, 0, 6.29); c.fill();
    c.strokeStyle = 'rgba(140,10,10,0.8)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y + w.r); c.lineTo(x + 0.5, y + w.r + w.drip); c.stroke();
  }
}
function drawBurrow(c, b) {
  c.fillStyle = 'rgba(40,30,20,0.55)'; c.beginPath(); c.ellipse(b.x, b.y, b.r * 0.9, b.r * 0.5, 0, 0, 6.29); c.fill();
  c.strokeStyle = 'rgba(160,140,100,0.5)'; c.lineWidth = 2;
  for (let k = 0; k < 3; k++) { const rr = b.r * (0.5 + ((b.anim * 0.8 + k / 3) % 1) * 0.9); c.beginPath(); c.ellipse(b.x, b.y, rr, rr * 0.55, 0, 0, 6.29); c.stroke(); }
}
function drawDrone(c, x, y, t) {
  c.fillStyle = 'rgba(255,240,160,0.35)'; c.beginPath(); c.ellipse(x - 5, y - 4, 6, 3, Math.sin(t * 40) * 0.5, 0, 6.29); c.ellipse(x + 5, y - 4, 6, 3, -Math.sin(t * 40) * 0.5, 0, 6.29); c.fill();
  c.fillStyle = '#c8a020'; c.beginPath(); c.ellipse(x, y, 6, 8, 0, 0, 6.29); c.fill();
  c.fillStyle = '#2a2010'; c.fillRect(x - 6, y - 1, 12, 2.5); c.fillRect(x - 5, y + 3, 10, 2);
}
