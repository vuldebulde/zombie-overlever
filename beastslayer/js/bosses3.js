'use strict';
// ===== Beast Slayer – verden 3 (THE HELLFORGE): bøddelen, knogledragen, genfærdet, smedjegolemen og The Abyss Lord =====
// Nyt her: panser forfra (gå om bag ham), en økse der kommer tilbage, en drage man ikke kan ramme i luften,
// et genfærd der bliver usynligt / spejler kugler / splitter sig, en golem der overopheder, og en sidste boss i 3 faser
// med mørke og en arena der skrumper.

// ================= 11. THE IRON EXECUTIONER =================
const EXEC = {
  id: 'exec', world: 3, name: 'THE IRON EXECUTIONER', title: 'The last thing many ever saw', skin: '#b08070', blood: null,
  atks: ['execWhirl', 'execAxe', 'execSlam'],
  spawn() { const b = makeUnit(this, ACX, AY0 + 120, 2800, 40); b.speed = 80; b.contact = 14; b.armorFront = true; return [b]; },
  move(b, dt) { chase(b, dt, b.speed * spd(), 0); },
  idle: b => idleW2(b, 0.7, 1.2),
  attack: b => freshPick(b, [[execWhirl, 3], [execAxe, distP(b) > 200 ? 3 : 1], [execSlam, distP(b) < 300 ? 3 : 0.8]]),
  onPhase(b, ph) {                                                     // fase 2: panseret springer af
    if (ph !== 2) return;
    b.armorFront = false; b.speed *= 1.4;
    for (let i = 0; i < 8; i++) gib(b.x + rand(-20, 20), b.y + rand(-20, 20), 'chunk', rand(-280, 280), rand(-280, 280), 1.3, '#8a909a');
    floatText(b.x, b.y - b.r - 40, 'ARMOR SHATTERED!', '#c8d0d8', 24, 1.4); sfx('slam'); shake(12);
  },
  draw: drawExec,
};
function* execWhirl(b) {                                               // snurrer efter dig i 3 s – bliver så svimmel
  const T = tele(b, 0.55); b.glow = T;
  warn('circle', { x: b.x, y: b.y, r: b.r + 46, dur: T }); sfx('whirl');
  yield T;
  b.spin = 0; b.charging = true; let t = 0, cd = 0;
  while (t < 3) {
    const dt = yield 0; t += dt; cd -= dt; b.spin += dt * 18;
    moveTo(b, dt, player.x, player.y, 200 * spd() * (b.phase >= 2 ? 1.25 : 1)); b.face = toPlayer(b);
    if (cd <= 0 && distP(b) < b.r + 46 + player.r * 0.5 && hurtPlayer(16, b.x, b.y)) cd = 0.5;
    if (chance(dt * 14)) sfx('whirl');
    if (chance(dt * 20)) addFx('dust', b.x + rand(-b.r, b.r), b.y + rand(-b.r, b.r), 12, 0.4);
  }
  b.charging = false; b.spin = 0;
  b.stun = 1.3; floatText(b.x, b.y - b.r - 16, 'DIZZY!', '#ffd860', 22);
}
function* execAxe(b) {                                                 // kaster øksen – den flyver ud og kommer tilbage
  const a = toPlayer(b), T = tele(b, 0.6), sp = 560 * spd(), L = Math.max(120, Math.min(560, rayToWall(b.x, b.y, a) - 40));
  b.face = a;
  warn('line', { x: b.x, y: b.y, ang: a, len: L, w: 16, dur: T }); sfx('swing');
  yield T;
  const axe = shot(b.x, b.y, a, sp, { r: 16, dmg: 18, col: '#c8d0d8', life: 8, ret: { after: L / sp, owner: b } });
  b.axeOut = true; sfx('whirl');
  let t = 0;
  while (shots.includes(axe) && t < 4) { const dt = yield 0; t += dt; }
  b.axeOut = false;
  yield 0.3;
}
function* execSlam(b) {                                                // langt varsel, så en kæmpe kegle
  const a = toPlayer(b), T = tele(b, 1.4); b.face = a; b.glow = T;
  warn('cone', { x: b.x, y: b.y, ang: a, len: 340, arc: 1.9, dur: T, dmg: 34, onFire: w => {
    sfx('slam'); shake(20); b.swing = 0.3;
    for (let k = 0; k < 14; k++) { const aa = w.ang + rand(-0.9, 0.9), d = rand(60, 320); addFx('dust', w.x + Math.cos(aa) * d, w.y + Math.sin(aa) * d, rand(12, 22), 0.6); }
  } });
  sfx('growl');
  yield T + 0.5;
}

// ================= 12. THE BONE DRAKE =================
const DRAKE = {
  id: 'drake', world: 3, name: 'THE BONE DRAKE', title: 'Its wings are made of the dead', skin: '#d8d0b8', blood: '#5a4a40',
  atks: ['drakeFly', 'drakeBreath', 'drakeBones'],
  spawn() { const b = makeUnit(this, ACX, AY0 + 130, 3000, 46); b.speed = 70; b.contact = 14; return [b]; },
  move(b, dt) { wanderAway(b, dt, 260); },
  idle: b => idleW2(b, 0.8, 1.4),
  attack: b => freshPick(b, [[drakeFly, 3], [drakeBreath, distP(b) < 380 ? 3 : 1.2], [drakeBones, mobs.filter(m => m.type === 'skeleton').length < 4 ? 2.5 : 1]]),
  draw: drawDrake,
};
function* drakeFly(b) {                                                // letter, flyver tværs over arenaen med ild under sig
  const a = toPlayer(b), L = Math.max(200, rayToWall(b.x, b.y, a) - b.r), T = tele(b, 0.95), x0 = b.x, y0 = b.y, ph2 = b.phase >= 2, seg = 4;
  b.face = a; sfx('wind');
  for (let i = 0; i < seg; i++) {                                      // ilden følger dragen hen over ruten
    warn('rect', { x: x0 + Math.cos(a) * L * i / seg, y: y0 + Math.sin(a) * L * i / seg, ang: a, len: L / seg, w: 34, dur: T + i * 0.14, dmg: 18, onFire: w => {
      if (i === 0) sfx('fire');
      for (let k = 0; k < w.len; k += 36) {
        const fx = w.x + Math.cos(w.ang) * k, fy = w.y + Math.sin(w.ang) * k;
        addFx('flash', fx, fy, 30, 0.35);
        if (ph2 && k % 72 < 36) addPool(fx, fy, 28, 4, 14, { col: '#8a2a10', col2: '#ffa030' });   // fase 2: brændende jord
      }
    } });
  }
  let t = 0;
  while (t < T) { const dt = yield 0; t += dt; b.air = 100 * Math.min(1, t / 0.4); }
  b.air = 100; t = 0;
  while (t < seg * 0.14) { const dt = yield 0; t += dt; const k = Math.min(1, t / (seg * 0.14)); b.x = x0 + Math.cos(a) * L * k; b.y = y0 + Math.sin(a) * L * k; }
  t = 0;
  while (t < 0.3) { const dt = yield 0; t += dt; b.air = 100 * (1 - Math.min(1, t / 0.3)); }
  b.air = 0; keepIn(b); shake(8);
  yield 0.35;
}
function* drakeBreath(b) {                                             // fejer en flamme-kegle hen over gulvet
  const a0 = toPlayer(b), dir = chance(0.5) ? 1 : -1, T = tele(b, 0.6), n = 6;
  b.face = a0; b.glow = T; sfx('fire');
  for (let k = 0; k < n; k++) {
    const ang = a0 + dir * (k - (n - 1) / 2) * 0.32;
    warn('cone', { x: b.x, y: b.y, ang, len: 320, arc: 0.42, dur: T + k * 0.16, dmg: 16, onFire: w => {
      b.face = w.ang; if (k % 2 === 0) sfx('fire');
      for (let j = 0; j < 5; j++) addFx('flash', w.x + Math.cos(w.ang) * (60 + j * 55), w.y + Math.sin(w.ang) * (60 + j * 55), 24 + j * 5, 0.3);
    } });
  }
  yield T + n * 0.16 + 0.3;
}
function* drakeBones(b) {                                              // knogleregn – nogle af knoglerne rejser sig som skeletter
  const n = b.phase >= 2 ? 12 : 9, T = tele(b, 1.0); let raised = 0;
  b.glow = 0.4; sfx('wind');
  for (let i = 0; i < n; i++) {
    const [x, y] = i < n / 2 ? spotNearPlayer(0, 220, 50) : [rand(AX0 + 50, AX1 - 50), rand(AY0 + 50, AY1 - 50)];
    warn('circle', { x, y, r: 40, dur: T + i * 0.05, dmg: 14, onFire: w => {
      gib(w.x, w.y, 'bone', rand(-90, 90), rand(-90, 90), 1, '#e8e0c8');
      if (raised < 3 && mobs.filter(m => m.type === 'skeleton').length < 5 && chance(0.4)) { raised++; spawnMob('skeleton', w.x, w.y); addFx('dust', w.x, w.y, 20, 0.5); }
    } });
  }
  yield T + n * 0.05 + 0.4;
}

// ================= 13. THE HOLLOW WRAITH =================
const WRAITH = {
  id: 'wraith', world: 3, name: 'THE HOLLOW WRAITH', title: 'You cannot kill what is already gone', skin: '#c8d0e0', blood: '#4a5a8a',
  atks: ['wraithBolts', 'wraithFade', 'wraithMirror', 'wraithSplit', 'wraithChains'],
  spawn() { const b = makeUnit(this, ACX, AY0 + 120, 2600, 34); b.speed = 95; b.contact = 10; return [b]; },
  move(b, dt) { wanderAway(b, dt, 220); },
  idle: b => idleW2(b, 0.8, 1.4) * (b.decoy ? 1.6 : 1),
  attack: b => b.decoy ? wraithBolts : freshPick(b, [[wraithBolts, 3], [wraithFade, 2.5], [wraithMirror, 2],
    [wraithSplit, bosses.some(d => d.decoy === 'ghost' && !d.dead) ? 0 : 2.5], [wraithChains, b.phase >= 2 ? 3 : 0]]),
  draw: drawWraith,
};
function* wraithBolts(b) {                                             // tre salver af spøgelses-kugler (kopierne kan også)
  b.glow = 0.4; sfx('void');
  yield tele(b, 0.4);
  for (let k = 0; k < 3; k++) {
    const a = toPlayer(b);
    for (let i = -2; i <= 2; i++) shot(b.x, b.y, a + i * 0.2, 250 * spd(), { dmg: 10 * half(b), col: '#b8c8ff', r: 7 });
    yield 0.25;
  }
  yield 0.3;
}
function* wraithFade(b) {                                              // næsten usynlig i 3 s – kun et flimmer og skyggen
  sfx('void'); let t = 0;
  while (t < 0.3) { const dt = yield 0; t += dt; b.fade = 0.88 * Math.min(1, t / 0.3); }
  b.fade = 0.88; t = 0; let fire = 1;
  while (t < 3) {
    const dt = yield 0; t += dt; fire -= dt;
    const a = toPlayer(b); b.face = a;
    if (distP(b) > 170) { b.x += Math.cos(a) * 110 * spd() * dt; b.y += Math.sin(a) * 110 * spd() * dt; }
    if (fire <= 0) { fire = 1; shot(b.x, b.y, a, 200 * spd(), { dmg: 9, col: '#8898d8', r: 6 }); }
  }
  b.fade = 0;
  const T = tele(b, 0.5), a = toPlayer(b);
  warn('cone', { x: b.x, y: b.y, ang: a, len: 200, arc: 1.4, dur: T, dmg: 18, onFire: () => sfx('swing') });
  yield T + 0.3;
}
function* wraithMirror(b) {                                            // lyser hvidt: kugler sendes tilbage – stop med at skyde
  b.glow = 0.3; sfx('hex');
  yield 0.3;
  b.mirror = true; floatText(b.x, b.y - b.r - 16, 'MIRROR!', '#e8f4ff', 20);
  let t = 0;
  while (t < 2) { const dt = yield 0; t += dt; b.face = toPlayer(b); }
  b.mirror = false;
  yield 0.3;
}
function* wraithSplit(b) {                                             // tre ens genfærd – kun den rigtige (med skygge) tager skade
  const T = tele(b, 0.6), spots = [spotNearPlayer(220, 360, 80), spotNearPlayer(220, 360, 80), spotNearPlayer(220, 360, 80)];
  for (const [x, y] of spots) warn('circle', { x, y, r: b.r + 10, dur: T });
  sfx('void'); let t = 0;
  while (t < T) { const dt = yield 0; t += dt; b.fade = Math.min(0.9, t / T); }
  const real = randi(0, 2);
  spots.forEach(([x, y], i) => {
    if (i === real) { b.x = x; b.y = y; return; }
    const g = makeUnit(b.def, x, y, 1, b.r);
    g.decoy = 'ghost'; g.decoyT = 8; g.phase = b.phase; g.speed = b.speed; g.contact = 6; g.idle = rand(0.5, 1.2);
    bosses.push(g);
  });
  b.fade = 0;
  for (const [x, y] of spots) addFx('ring', x, y, 80, 0.35);
  yield 0.4;
}
function* wraithChains(b) {                                            // fase 2: et bånd til spilleren – for tæt på gør ondt
  const T = tele(b, 0.5);
  warn('circle', { x: b.x, y: b.y, r: 140, dur: T }); sfx('hex');
  yield T;
  b.chain = true; let t = 0, fire = 0.6;
  while (t < 4) {
    const dt = yield 0; t += dt; fire -= dt;
    moveTo(b, dt, player.x, player.y, 80 * spd()); b.face = toPlayer(b);
    if (distP(b) < 140) poolDamage(22 * dt);
    if (fire <= 0) { fire = 1.1; ringShots(b.x, b.y, 8, rand(0, 1), 180 * spd(), { dmg: 8, col: '#8090ff', r: 6 }); }
  }
  b.chain = false;
  yield 0.3;
}

// ================= 14. THE FORGE GOLEM =================
const GOLEM = {
  id: 'golem', world: 3, name: 'THE FORGE GOLEM', title: 'Molten heart, iron fists', skin: '#5a4a40', blood: '#ff6a20',
  atks: ['golemWave', 'golemRocks', 'golemSlam', 'golemOverheat'],
  spawn() { const b = makeUnit(this, ACX, AY0 + 130, 3200, 54); b.speed = 50; b.contact = 16; return [b]; },
  move(b, dt) { chase(b, dt, b.speed * spd(), 150); },
  tick(b, dt) { if (b.stun > 0 && chance(dt * 14)) addFx('dust', b.x + rand(-30, 30), b.y - b.r * 0.5, rand(14, 22), 0.7, rand(-20, 20), -70); },   // damp når den er overophedet
  idle: b => idleW2(b, 0.9, 1.5),
  attack: b => freshPick(b, [[golemWave, sweeps.length ? 0 : 3], [golemRocks, 3], [golemSlam, distP(b) < 420 ? 3 : 1], [golemOverheat, b.phase >= 2 ? 2.5 : 0]]),
  draw: drawGolem,
};
function* golemWave(b) {                                               // en lavabølge tværs over gulvet med ét hul
  yield* wavePattern(b, { gap: 130, speed: 250, dmg: 18, w: 34, col: '#ff5a20', sound: 'fire' });
  yield 0.6;
}
function* golemRocks(b) {                                              // kaster smeltede sten – de efterlader brændende pøler
  const n = b.phase >= 2 ? 6 : 4, D = 1.0; b.glow = 0.4; b.swing = 0.25; sfx('slam');
  for (let i = 0; i < n; i++) {
    const [tx, ty] = i === 0 ? [clamp(player.x, AX0 + 50, AX1 - 50), clamp(player.y, AY0 + 50, AY1 - 50)] : spotNearPlayer(60, 260, 50);
    warn('circle', { x: tx, y: ty, r: 46, dur: D + i * 0.08, dmg: 16, onFire: w => {
      shake(6); addFx('flash', w.x, w.y, 50, 0.25); addPool(w.x, w.y, 44, 4.5, 12, { col: '#8a2a10', col2: '#ff8030' });
    } });
    lob(b.x, b.y, tx, ty, D + i * 0.08, null, '#ff7030');
  }
  yield D + n * 0.08 + 0.3;
}
function* golemSlam(b) {                                               // knytnæverne i jorden: chokbølge-linjer i 4 retninger
  const base = toPlayer(b), T = tele(b, 0.75), crosses = b.phase >= 2 ? 2 : 1; b.face = base;
  sfx('growl');
  for (let c2 = 0; c2 < crosses; c2++) for (let k = 0; k < 4; k++) {
    const ang = base + k * Math.PI / 2 + c2 * Math.PI / 4;
    warn('rect', { x: b.x, y: b.y, ang, len: rayToWall(b.x, b.y, ang), w: 22, dur: T + c2 * 0.45, dmg: 18, onFire: w => {
      if (k === 0) { shake(12); sfx('slam'); b.swing = 0.25; }
      for (let j = 40; j < w.len; j += 50) addFx('dust', w.x + Math.cos(w.ang) * j, w.y + Math.sin(w.ang) * j, 16, 0.4);
    } });
  }
  yield T + (crosses - 1) * 0.45 + 0.4;
}
function* golemOverheat(b) {                                           // fase 2: damper ud – svimmel 3 s og dobbelt skade, så en ild-ring
  b.glow = 0.5; sfx('steam');
  yield 0.4;
  b.stun = 3; b.vuln = 2;
  floatText(b.x, b.y - b.r - 20, 'OVERHEATED! x2 DAMAGE', '#ffb040', 24, 1.6);
  yield 0;                                                             // svimmelheden sætter angrebet på pause i 3 s
  b.vuln = 1;
  const T = tele(b, 0.6);
  warn('ring', { x: b.x, y: b.y, r0: b.r, r1: 230, dur: T, dmg: 20, onFire: w => {
    sfx('fire'); shake(12); ringWave(w.x, w.y, { r0: 230, speed: 260 * spd(), maxR: 640, dmg: 14, col: '#ff6a20' });
  } });
  yield T + 0.4;
}

// ================= 15. THE ABYSS LORD =================
const ABYSS = {
  id: 'abyss', world: 3, name: 'THE ABYSS LORD', title: 'At the bottom of everything', skin: '#3a2a5a', blood: '#5a2a8a',
  phases: [0.66, 0.33],
  atks: ['abyssBolts', 'abyssHole', 'abyssMeteors', 'butcherCharge', 'witchRoots', 'golemWave'],
  spawn() { const b = makeUnit(this, ACX, AY0 + 140, 4400, 56); b.speed = 60; b.contact = 16; return [b]; },
  move(b, dt) { wanderAway(b, dt, 260); },
  idle: b => idleW2(b, 0.8, 1.3) * (b.phase >= 3 ? 0.8 : 1),
  attack: b => {
    const p2 = b.phase >= 2 ? 1.6 : 0;                                 // fase 2+: låner ét angreb fra hver verden
    return freshPick(b, [[abyssBolts, 3], [abyssHole, pulls.length ? 0 : 2], [abyssMeteors, 3], [butcherCharge, p2], [witchRoots, p2], [golemWave, sweeps.length ? 0 : p2]]);
  },
  onPhase(b, ph) {
    if (ph === 2) { darkness = 0.85; floatText(b.x, b.y - 80, 'THE LIGHTS GO OUT', '#b080ff', 26, 1.6); sfx('void'); }
    if (ph === 3) { setVoidRing(0.7); b.speed *= 1.3; floatText(b.x, b.y - 80, 'THE ABYSS CLOSES IN', '#b080ff', 26, 1.6); sfx('void'); }
  },
  draw: drawAbyss,
};
function* abyssBolts(b) {                                              // en spiral af tomrums-kugler
  b.glow = 0.5; sfx('void');
  yield tele(b, 0.45);
  const arms = b.phase >= 3 ? 3 : 2, a0 = rand(0, Math.PI * 2), dir = chance(0.5) ? 1 : -1;
  let t = 0, acc = 0;
  while (t < 2.2) {
    const dt = yield 0; t += dt; acc += dt;
    while (acc >= 0.09) { acc -= 0.09; const a = a0 + dir * t * 2.4; for (let k = 0; k < arms; k++) shot(b.x, b.y, a + k * Math.PI * 2 / arms, 200 * spd(), { dmg: 10, col: '#9a60ff', r: 7 }); }
  }
  yield 0.4;
}
function* abyssHole(b) {                                               // et sort hul suger dig mod et punkt – dash væk
  const [x, y] = spotNearPlayer(110, 200, 90), T = tele(b, 0.7);
  warn('circle', { x, y, r: 60, dur: T }); sfx('void');
  yield T;
  pullPlayer(x, y, 135 * spd(), 2.6);
  addPool(x, y, 36, 2.6, 30, { col: '#0a0010', col2: '#6a30c0' });
  yield 0.8;
}
function* abyssMeteors(b) {                                            // meteorregn
  const n = b.phase >= 3 ? 12 : 8, T = tele(b, 1.0); b.glow = 0.5; sfx('void');
  for (let i = 0; i < n; i++) {
    const [x, y] = i < 3 ? spotNearPlayer(0, 140, 60) : [rand(AX0 + 60, AX1 - 60), rand(AY0 + 60, AY1 - 60)];
    warn('circle', { x, y, r: 58, dur: T + i * 0.09, dmg: 20, onFire: w => {
      shake(8); sfx('slam'); addFx('flash', w.x, w.y, 80, 0.3); addFx('ring', w.x, w.y, 120, 0.4); splat(w.x, w.y, 14, 0.5, '#2a1040');
    } });
  }
  yield T + n * 0.09 + 0.3;
}

// ================= tegninger =================
function drawExec(c, b) {
  shadow(c, b);
  const armor = b.armorFront;
  c.save(); c.translate(b.x, b.y); c.rotate(b.face + (b.spin || 0));
  c.fillStyle = fl(b, armor ? '#5a5f68' : '#7a4a40'); c.beginPath(); c.ellipse(-4, 0, 26, 32, 0, 0, 6.29); c.fill();   // krop
  if (armor) {                                                         // panser: skulderplader og brystplade
    c.fillStyle = fl(b, '#9aa0aa'); for (const s of [-1, 1]) { c.beginPath(); c.ellipse(0, s * 27, 15, 11, 0, 0, 6.29); c.fill(); }
    c.strokeStyle = '#c8ccd4'; c.lineWidth = 2.5; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(-4, 0, 14 + i * 6, -0.9, 0.9); c.stroke(); }
  } else {                                                             // uden panser: ar og blod
    c.strokeStyle = '#4a1010'; c.lineWidth = 2; for (const [x, y] of [[-10, -14], [-14, 8], [2, 18]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 12, y - 6); c.stroke(); }
  }
  c.fillStyle = fl(b, armor ? '#8a909a' : '#5a5a60'); c.beginPath(); c.arc(10, 0, 15, 0, 6.29); c.fill();   // hjelm
  c.fillStyle = '#140808'; c.fillRect(18, -8, 4, 16);
  c.fillStyle = '#ff3a10'; c.fillRect(19, -5, 2, 3); c.fillRect(19, 2, 2, 3);
  if (!b.axeOut) {                                                     // den store økse
    c.save(); c.rotate((b.swing || 0) > 0 ? -1.0 : 0);
    c.strokeStyle = '#5a3a20'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-4, 26); c.lineTo(56, 30); c.stroke();
    c.fillStyle = fl(b, '#c8d0d8'); c.beginPath(); c.moveTo(46, 30); c.quadraticCurveTo(66, 4, 72, 30); c.quadraticCurveTo(66, 56, 46, 30); c.fill();
    c.restore();
  }
  c.restore();
  if ((b.swing || 0) > 0) b.swing -= 1 / 60;
}
function drawDrake(c, b) {
  const up = b.air || 0;
  shadow(c, b, 1 - Math.min(0.4, up / 300));
  c.save(); c.translate(b.x, b.y - up * 0.6); c.rotate(b.face);
  const flap = Math.sin(b.anim * (up > 0 ? 10 : 3)) * (up > 0 ? 0.45 : 0.12);
  for (const s of [-1, 1]) {                                           // knogle-vinger
    c.save(); c.rotate(s * (Math.PI / 2 + 0.35 + flap));
    const tips = [-0.45, -0.15, 0.15, 0.45].map(a => [Math.cos(a) * (70 + up * 0.15), Math.sin(a) * (70 + up * 0.15) * s]);
    c.fillStyle = 'rgba(90,60,60,0.35)'; c.beginPath(); c.moveTo(0, 0); for (const [x, y] of tips) c.lineTo(x, y); c.closePath(); c.fill();
    c.strokeStyle = fl(b, '#d8d0b8'); c.lineWidth = 3.5; c.lineCap = 'round';
    for (const [x, y] of tips) { c.beginPath(); c.moveTo(0, 0); c.lineTo(x, y); c.stroke(); }
    c.restore();
  }
  c.strokeStyle = fl(b, '#c8c0a8'); c.lineWidth = 4;                    // hale
  c.beginPath(); c.moveTo(-60, 0); c.quadraticCurveTo(-80, Math.sin(b.anim * 3) * 14, -100, Math.sin(b.anim * 3 + 1) * 20); c.stroke();
  for (let i = 5; i >= 0; i--) { c.fillStyle = fl(b, '#e0d8c0'); c.beginPath(); c.arc(-i * 11, 0, 8 - i * 0.6, 0, 6.29); c.fill(); }   // rygrad
  c.strokeStyle = fl(b, '#d8d0b8'); c.lineWidth = 2.5;                  // ribben
  for (let i = 1; i <= 3; i++) { c.beginPath(); c.arc(-i * 12, 0, 18, -2.2, -0.9); c.stroke(); c.beginPath(); c.arc(-i * 12, 0, 18, 0.9, 2.2); c.stroke(); }
  c.fillStyle = fl(b, '#ece4cc'); c.beginPath(); c.ellipse(24, 0, 20, 12, 0, 0, 6.29); c.fill();   // kranie
  c.strokeStyle = fl(b, '#c8c0a8'); c.lineWidth = 3; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(14, s * 9); c.lineTo(0, s * 20); c.stroke(); }   // horn
  c.fillStyle = '#100808'; for (const s of [-1, 1]) { c.beginPath(); c.arc(28, s * 5, 4, 0, 6.29); c.fill(); }
  c.fillStyle = b.glow > 0 ? '#ffd040' : '#ff7020'; for (const s of [-1, 1]) { c.beginPath(); c.arc(28, s * 5, 1.8, 0, 6.29); c.fill(); }
  c.restore();
}
function drawWraith(c, b) {
  if (!b.decoy) { c.save(); c.globalAlpha = 1; shadow(c, b); c.restore(); }   // kun den rigtige har en skygge (også når den er usynlig)
  if (b.chain) {                                                       // båndet til spilleren
    const n = 14, close = distP(b) < 140;
    c.fillStyle = close ? '#ff4050' : '#8090ff';
    for (let k = 1; k < n; k++) { const t = k / n; c.beginPath(); c.arc(lerp(b.x, player.x, t), lerp(b.y, player.y, t) + Math.sin(b.anim * 6 + k) * 3, 3, 0, 6.29); c.fill(); }
  }
  const bob = Math.sin(b.anim * 2.2) * 4;
  c.save(); c.translate(b.x, b.y + bob); c.rotate(b.face);
  if (b.mirror) { c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.arc(0, 0, b.r + 8, 0, 6.29); c.fill(); }
  c.fillStyle = fl(b, b.mirror ? '#f4f8ff' : '#b8c4dc');                // flosset kappe
  c.beginPath(); c.moveTo(20, 0); c.quadraticCurveTo(10, -30, -20, -26);
  const w = Math.sin(b.anim * 5) * 4;
  c.lineTo(-40, -14 + w); c.lineTo(-30, -6); c.lineTo(-48, 0 - w); c.lineTo(-30, 6); c.lineTo(-40, 14 + w); c.lineTo(-20, 26);
  c.quadraticCurveTo(10, 30, 20, 0); c.fill();
  c.fillStyle = 'rgba(120,130,170,0.5)'; c.beginPath(); c.ellipse(-12, 0, 14, 18, 0, 0, 6.29); c.fill();
  c.fillStyle = '#12121e'; c.beginPath(); c.arc(8, 0, 14, 0, 6.29); c.fill();   // hætten (tom indeni)
  c.fillStyle = '#80f0ff'; for (const s of [-1, 1]) { c.beginPath(); c.arc(13, s * 5, 2.6, 0, 6.29); c.fill(); }
  c.restore();
}
const GOLEM_SHAPE = Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2; return [Math.cos(a), Math.sin(a), 0.82 + ((i * 7) % 4) * 0.06]; });
function drawGolem(c, b) {
  shadow(c, b);
  const hot = b.stun > 0 ? 0.25 : 0.7 + Math.sin(b.anim * 4) * 0.2, sw = (b.swing || 0) > 0 ? -0.8 : Math.sin(b.anim * 2) * 0.1;
  c.save(); c.translate(b.x, b.y); c.rotate(b.face);
  for (const s of [-1, 1]) {                                           // knytnæver
    c.save(); c.rotate(s * sw * 0.6);
    c.fillStyle = fl(b, '#4a3a34'); c.beginPath(); c.arc(30, s * 54, 19, 0, 6.29); c.fill();
    c.strokeStyle = `rgba(255,120,40,${hot})`; c.lineWidth = 2; c.beginPath(); c.moveTo(22, s * 48); c.lineTo(38, s * 60); c.stroke();
    c.restore();
  }
  c.fillStyle = fl(b, '#3e3430'); c.beginPath();                        // klippe-krop
  GOLEM_SHAPE.forEach(([x, y, k], i) => { const px = x * b.r * k, py = y * b.r * k; if (i) c.lineTo(px, py); else c.moveTo(px, py); });
  c.closePath(); c.fill();
  c.fillStyle = fl(b, '#56483f'); for (const [x, y, r] of [[-18, -22, 16], [-22, 20, 14], [8, -30, 12], [10, 28, 13]]) { c.beginPath(); c.arc(x, y, r, 0, 6.29); c.fill(); }
  c.strokeStyle = `rgba(255,${110 + (hot * 80) | 0},40,${hot})`; c.lineWidth = 3;   // lava-revner
  for (const [x0, y0, x1, y1] of [[-30, -10, -8, -4], [-8, -4, 4, -24], [-8, -4, -2, 22], [-2, 22, -26, 34], [4, -24, 24, -36]]) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  c.fillStyle = `rgba(255,140,40,${hot})`; c.beginPath(); c.arc(-4, 0, 14, 0, 6.29); c.fill();   // det smeltede hjerte
  c.fillStyle = '#ffe080'; c.beginPath(); c.arc(-4, 0, 6 * hot + 1, 0, 6.29); c.fill();
  c.fillStyle = b.stun > 0 ? '#6a4a30' : '#ffb040'; c.fillRect(36, -12, 8, 4); c.fillRect(36, 8, 8, 4);   // øjne
  c.restore();
  if ((b.swing || 0) > 0) b.swing -= 1 / 60;
}
function drawAbyss(c, b) {
  shadow(c, b, 1.15);
  c.save(); c.translate(b.x, b.y);
  c.strokeStyle = fl(b, '#2a1a40'); c.lineWidth = 9; c.lineCap = 'round';   // tentakler
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + b.anim * 0.2, w = Math.sin(b.anim * 2 + i) * 0.4;
    c.beginPath(); c.moveTo(Math.cos(a) * 40, Math.sin(a) * 40); c.quadraticCurveTo(Math.cos(a + w) * 72, Math.sin(a + w) * 72, Math.cos(a - w) * 94, Math.sin(a - w) * 94); c.stroke();
  }
  if (b.glow > 0) { c.fillStyle = 'rgba(150,80,255,0.25)'; c.beginPath(); c.arc(0, 0, 74, 0, 6.29); c.fill(); }
  c.fillStyle = fl(b, '#1a0f2a'); c.beginPath(); c.arc(0, 0, 58, 0, 6.29); c.fill();
  c.fillStyle = fl(b, '#2a1a44'); c.beginPath(); c.arc(0, 0, 46, 0, 6.29); c.fill();
  c.fillStyle = '#120820'; c.beginPath(); c.arc(0, 0, 34, 0, 6.29); c.fill();
  c.fillStyle = '#ff3060'; for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 - b.anim * 0.3; c.beginPath(); c.arc(Math.cos(a) * 44, Math.sin(a) * 44, 3.5, 0, 6.29); c.fill(); }   // krone af små øjne
  c.fillStyle = '#d8c0ff'; c.beginPath(); c.ellipse(0, 0, 22, 14, 0, 0, 6.29); c.fill();   // det store øje
  const la = toPlayer(b);
  c.fillStyle = '#8030ff'; c.beginPath(); c.arc(Math.cos(la) * 6, Math.sin(la) * 3, 10, 0, 6.29); c.fill();
  c.fillStyle = '#000'; c.beginPath(); c.arc(Math.cos(la) * 7, Math.sin(la) * 4, 5, 0, 6.29); c.fill();
  c.restore();
}

const BOSSES_W3 = [EXEC, DRAKE, WRAITH, GOLEM, ABYSS];
