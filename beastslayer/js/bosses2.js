'use strict';
// ===== Beast Slayer – verden 2 (THE DROWNED MIRE): heksen, iglekongen, rottekongen, tudsen og bidronningen =====
// Samme opskrift som verden 1: hvert angreb er en generator der først varsler (rødt felt / linje) og så rammer.
// Nyt her: teleport + illusioner, nedgravning, igler der sætter sig fast, træk, rotte-bølger med et hul,
// en boss der deler sig i tre, chokbølge-ringe og droner der stopper kugler.

const half = b => b.decoy ? 0.5 : 1;                                  // illusioner gør kun halv skade
const idleW2 = (b, lo, hi) => rand(lo, hi) * (b.phase >= 2 ? 0.72 : 1) * Math.max(0.6, 1 - loop * 0.1);
function wanderAway(b, dt, keep) {                                     // drifter rundt og holder afstand til spilleren
  if (Math.hypot(b.tx - b.x, b.ty - b.y) < 10 || chance(dt * 0.35)) { b.tx = rand(AX0 + 110, AX1 - 110); b.ty = rand(AY0 + 90, AY1 - 90); }
  if (distP(b) < keep) { const a = toPlayer(b); b.tx = b.x - Math.cos(a) * 140; b.ty = b.y - Math.sin(a) * 140; }
  moveTo(b, dt, b.tx, b.ty, b.speed * spd()); b.face = toPlayer(b);
}
function spotNearPlayer(min, max, margin = 70) {                      // et tilfældigt punkt i en ring omkring spilleren (inde i arenaen)
  for (let i = 0; i < 12; i++) {
    const a = rand(0, Math.PI * 2), d = rand(min, max), x = player.x + Math.cos(a) * d, y = player.y + Math.sin(a) * d;
    if (x > AX0 + margin && x < AX1 - margin && y > AY0 + margin && y < AY1 - margin) return [x, y];
  }
  return [clamp(player.x + rand(-min, min), AX0 + margin, AX1 - margin), clamp(player.y + rand(-min, min), AY0 + margin, AY1 - margin)];
}

// ================= 6. THE BOG WITCH =================
const WITCH = {
  id: 'witch', world: 2, name: 'THE BOG WITCH', title: 'She was here before the swamp', skin: '#7a8a5a', blood: '#3a6a2a',
  atks: ['witchRoots', 'witchOrbs', 'witchBlink', 'witchCoven'],
  spawn() { const b = makeUnit(this, ACX, AY0 + 120, 2000, 34); b.speed = 70; b.contact = 10; return [b]; },
  move(b, dt) { wanderAway(b, dt, 260); },
  idle: b => idleW2(b, 0.8, 1.4) * (b.decoy ? 1.5 : 1),
  attack: b => freshPick(b, [[witchRoots, 3], [witchOrbs, 3], [witchBlink, 2],
    [witchCoven, b.phase >= 2 && !b.decoy && !bosses.some(d => d.decoy === 'pop' && !d.dead) ? 3 : 0]]),
  draw: drawWitch,
};
function* witchRoots(b) {                                              // rødder bryder op af jorden i linjer mod spilleren
  const a = toPlayer(b), n = b.phase >= 2 ? 5 : 3, T = tele(b, 0.8); b.face = a; b.glow = T;
  sfx('hex');
  for (let i = 0; i < n; i++) {
    const ang = a + (i - (n - 1) / 2) * 0.32;
    warn('rect', { x: b.x, y: b.y, ang, len: rayToWall(b.x, b.y, ang), w: 16, dur: T, dmg: 16 * half(b), onFire: w => {
      for (let k = 30; k < w.len; k += 34) addFx('dust', w.x + Math.cos(w.ang) * k, w.y + Math.sin(w.ang) * k, rand(10, 16), 0.5, 0, -30);
      shake(5);
    } });
  }
  yield T + 0.35;
}
function* witchOrbs(b) {                                               // langsomme søgende kugler – ramt = langsom i 2 s
  b.glow = 0.5; sfx('hex');
  yield tele(b, 0.4);
  const a = toPlayer(b), n = b.phase >= 2 ? 5 : 3;
  for (let i = 0; i < n; i++) shot(b.x, b.y, a + (i - (n - 1) / 2) * 0.45, 165 * spd(), { dmg: 8 * half(b), slow: 2, home: 1.5, col: '#60e070', r: 9, life: 5.5 });
  yield 0.6;
}
function* witchBlink(b) {                                              // forsvinder og dukker op i varselscirklen
  const [tx, ty] = spotNearPlayer(250, 400, 80), T = tele(b, 0.7);
  warn('circle', { x: tx, y: ty, r: b.r + 16, dur: T });
  sfx('blink');
  let t = 0;
  while (t < T) { const dt = yield 0; t += dt; b.fade = Math.min(0.85, t / T); }
  for (let k = 0; k < 8; k++) addFx('dust', b.x + rand(-20, 20), b.y + rand(-20, 20), rand(10, 18), 0.4, rand(-50, 50), rand(-50, 50));
  b.x = tx; b.y = ty; b.fade = 0;
  addFx('ring', tx, ty, 90, 0.35); sfx('blink');
  ringShots(tx, ty, b.phase >= 2 ? 10 : 8, rand(0, 1), 190 * spd(), { dmg: 8 * half(b), col: '#90f080', r: 7 });
  yield 0.4;
}
function* witchCoven(b) {                                              // to illusioner der også kaster (dør af ét skud)
  const T = tele(b, 0.6), spots = [spotNearPlayer(260, 420, 90), spotNearPlayer(260, 420, 90)];
  for (const [x, y] of spots) warn('circle', { x, y, r: b.r + 12, dur: T });
  b.glow = T; sfx('hex');
  yield T;
  for (const [x, y] of spots) {
    const d = makeUnit(b.def, x, y, 1, b.r);
    d.decoy = 'pop'; d.decoyT = 12; d.phase = b.phase; d.speed = b.speed; d.contact = 5; d.idle = rand(0.6, 1.4);
    bosses.push(d); addFx('ring', x, y, 80, 0.35);
  }
  sfx('blink');
  yield 0.5;
}

// ================= 7. THE LEECH KING =================
const LEECH = {
  id: 'leech', world: 2, name: 'THE LEECH KING', title: 'It drinks until there is nothing left', skin: '#6a2a38', blood: '#8a0a1a',
  atks: ['leechBurrow', 'leechSpit', 'leechTide'],
  spawn() { const b = makeUnit(this, ACX, AY0 + 120, 2300, 44); b.speed = 60; b.contact = 12; return [b]; },
  move(b, dt) { chase(b, dt, b.speed * spd(), 160); },
  idle: b => idleW2(b, 0.8, 1.3),
  attack: b => freshPick(b, [[leechBurrow, 3], [leechSpit, mobs.filter(m => m.type === 'leech').length < 6 ? 3 : 0.4], [leechTide, distP(b) > 170 ? 2.5 : 1]]),
  draw: drawLeech,
};
function* leechBurrow(b) {                                             // graver sig ned, følger efter dig og bryder op med en chokbølge
  const n = b.phase >= 2 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    b.glow = 0.35; sfx('burrow');
    yield 0.35;
    b.under = true;
    for (let k = 0; k < 10; k++) addFx('dust', b.x + rand(-b.r, b.r), b.y + rand(-b.r, b.r) * 0.5, rand(12, 22), 0.6, rand(-40, 40), rand(-40, 40));
    let t = 0;
    while (t < 1.5) { const dt = yield 0; t += dt; moveTo(b, dt, player.x, player.y, 240 * spd()); b.face = toPlayer(b); }
    const T = tele(b, 0.7);
    warn('circle', { x: b.x, y: b.y, r: 110, dur: T, dmg: 20 });
    yield T;
    b.under = false; shake(14); sfx('slam');
    ringWave(b.x, b.y, { r0: b.r, speed: 300 * spd(), maxR: 560, dmg: 14, col: '#a02030' });
    spray(b.x, b.y, 30, 0, -1, Math.PI, 260, 1.1, 160, '#4a3020');
    if (b.phase >= 2) for (let k = 0; k < 3; k++) addPool(b.x + rand(-90, 90), b.y + rand(-90, 90), 46, 5, 12, { col: '#7a0a14', col2: '#c02030' });
    yield 0.45;
  }
}
function* leechSpit(b) {                                               // spytter små igler der sætter sig fast (dash dem af)
  const n = b.phase >= 2 ? 5 : 3, T = 0.8; b.face = toPlayer(b); b.glow = 0.4;
  sfx('squelch');
  for (let i = 0; i < n; i++) {
    const [tx, ty] = spotNearPlayer(70, 150, 40);
    warn('circle', { x: tx, y: ty, r: 20, dur: T });
    lob(b.x, b.y, tx, ty, T, () => { spawnMob('leech', tx, ty); splat(tx, ty, 6, 0.5, '#5a0a14'); }, '#5a2a38');
  }
  yield T + 0.3;
}
function* leechTide(b) {                                               // suger dig ind mod munden i 1,5 s – så bider den
  const a = toPlayer(b); b.face = a; b.glow = 0.4; sfx('burrow');
  yield 0.4;
  const mx = b.x + Math.cos(a) * (b.r + 46), my = b.y + Math.sin(a) * (b.r + 46);
  pullPlayer(mx, my, 150 * spd(), 1.5);
  yield 0.8;
  const T = tele(b, 0.7), ba = toPlayer(b); b.face = ba;
  warn('cone', { x: b.x, y: b.y, ang: ba, len: b.r + 150, arc: 1.5, dur: T, dmg: 22, onFire: () => { sfx('snarl'); shake(8); } });
  yield T + 0.3;
}

// ================= 8. THE RAT KING =================
const RATKING = {
  id: 'rat', world: 2, name: 'THE RAT KING', title: 'A crown of a thousand tails', skin: '#8a7468', blood: null,
  atks: ['ratTide', 'ratCharge', 'ratCloud'],
  spawn() { const b = makeUnit(this, ACX, AY0 + 120, 2400, 42); b.speed = 75; b.contact = 12; return [b]; },
  move(b, dt) {
    chase(b, dt, b.speed * spd(), 200);
    if (b.flash > 0 && chance(dt * 1.2) && mobs.filter(m => m.type === 'rat').length < 5) spawnMob('rat', b.x + rand(-b.r, b.r), b.y + rand(-b.r, b.r));   // rotter falder af
  },
  idle: b => idleW2(b, 0.8, 1.4) * (b.split ? 1.7 : 1),
  attack: b => freshPick(b, [[ratTide, sweeps.length ? 0 : 3], [ratCharge, 3], [ratCloud, pools.length < 6 ? 2 : 0]]),
  onPhase(b, ph) {                                                     // fase 2: deler sig i tre mindre konger (delt livsbjælke)
    if (ph !== 2 || b.split) return;
    const max = b.max / 3, hp = b.hp / 3;
    b.split = true; b.max = max; b.hp = hp; b.r = 30; b.speed = 100;
    for (const s of [-1, 1]) {
      const u = makeUnit(b.def, b.x + s * 70, b.y + 20, 1, 30);
      u.max = max; u.hp = hp; u.phase = 2; u.split = true; u.speed = 100; u.contact = 10; u.idle = rand(0.9, 2.2);
      bosses.push(u); keepIn(u);
    }
    spray(b.x, b.y, 40, 0, -1, Math.PI, 280, 1.2); sfx('squeak'); shake(12);
    floatText(b.x, b.y - 60, 'THE CROWN SPLITS!', '#ffd860', 26, 1.4);
  },
  draw: drawRatKing,
};
// en bølge tværs over arenaen fra den side, spilleren er længst fra – med ét hul (bruges af rotterne og lavaen)
function* wavePattern(b, o) {
  const axis = chance(0.5) ? 'x' : 'y', T = tele(b, o.tele || 0.85);
  const dir = axis === 'x' ? (player.x < ACX ? -1 : 1) : (player.y < ACY ? -1 : 1);
  const lo = axis === 'x' ? AY0 : AX0, hi = axis === 'x' ? AY1 : AX1, gw = o.gap || 120, g0 = rand(lo + 30, hi - 30 - gw);
  const edge = axis === 'x' ? (dir > 0 ? AX0 + 6 : AX1 - 6) : (dir > 0 ? AY0 + 6 : AY1 - 6);
  if (axis === 'x') warn('line', { x: edge, y: AY0, ang: Math.PI / 2, len: AY1 - AY0, w: 8, dur: T });
  else warn('line', { x: AX0, y: edge, ang: 0, len: AX1 - AX0, w: 8, dur: T });
  sfx(o.sound);
  yield T;
  sweepWave({ axis, dir, speed: o.speed * spd(), gap: [g0, g0 + gw], dmg: o.dmg, w: o.w, col: o.col, kind: o.kind || '' });
}
function* ratTide(b) {                                                 // en bølge af rotter tværs over arenaen – find hullet
  yield* wavePattern(b, { gap: 120, speed: 290, dmg: 16, w: 26, col: '#5a4a44', kind: 'rats', sound: 'squeak' });
  yield 0.6;
}
function* ratCharge(b) {                                               // gnaver sig frem i en lige linje
  const a = toPlayer(b), T = tele(b, 0.7); b.face = a;
  warn('rect', { x: b.x, y: b.y, ang: a, len: Math.min(520, rayToWall(b.x, b.y, a)), w: b.r, dur: T }); sfx('squeak');
  yield T;
  b.charging = true; let t = 0;
  while (t < 0.7) { const dt = yield 0; t += dt; b.x += Math.cos(a) * 680 * spd() * dt; b.y += Math.sin(a) * 680 * spd() * dt; if (chance(dt * 30)) addFx('dust', b.x, b.y, 12, 0.4); if (hitWall(b)) break; }
  b.charging = false;
  yield 0.4;
}
function* ratCloud(b) {                                                // grønne pest-skyer der driver langsomt hen over gulvet
  const n = b.phase >= 2 ? 4 : 3, T = tele(b, 0.6), spots = [];
  for (let i = 0; i < n; i++) spots.push(spotNearPlayer(60, 240, 60));
  for (const [x, y] of spots) warn('circle', { x, y, r: 60, dur: T });
  sfx('squelch');
  yield T;
  for (const [x, y] of spots) { const a = rand(0, Math.PI * 2); addPool(x, y, 60, 6, 9, { col: '#4a7a30', col2: '#90c060', vx: Math.cos(a) * 25, vy: Math.sin(a) * 25 }); }
  yield 0.4;
}

// ================= 9. THE GLUTTON TOAD =================
const TOAD = {
  id: 'toad', world: 2, name: 'THE GLUTTON TOAD', title: 'Its belly is full of bones', skin: '#7a8a4a', blood: '#6a5a20',
  atks: ['toadTongue', 'toadFlop', 'toadVomit'],
  spawn() { const b = makeUnit(this, ACX, AY0 + 130, 2500, 52); b.speed = 42; b.contact = 14; return [b]; },
  move(b, dt) { chase(b, dt, b.speed * spd(), 180); },
  idle: b => idleW2(b, 0.8, 1.4),
  attack: b => freshPick(b, [[toadTongue, distP(b) < 560 ? 3 : 1], [toadFlop, 3], [toadVomit, 2.5]]),
  draw: drawToad,
};
function* toadTongue(b) {                                              // lynhurtig tunge – rammer den, bliver du trukket ind og bidt
  const a = toPlayer(b), T = tele(b, 0.7), L = 540; b.face = a;
  warn('line', { x: b.x, y: b.y, ang: a, len: L, w: 12, dur: T }); sfx('croak');
  yield T;
  sfx('tongue'); b.tongue = { a, len: 0 };
  let caught = false;
  while (b.tongue.len < L) {
    const dt = yield 0; b.tongue.len = Math.min(L, b.tongue.len + 2400 * dt);
    if (!player.dead && player.dashT <= 0 && inRect(player.x, player.y, b.x, b.y, a, b.tongue.len, 12 + player.r * 0.6)) { caught = true; break; }
  }
  if (caught) {                                                        // træk spilleren hen til munden
    hurtPlayer(8, b.x, b.y);
    const sx = player.x, sy = player.y, mx = b.x + Math.cos(a) * (b.r + 30), my = b.y + Math.sin(a) * (b.r + 30);
    let t = 0;
    while (t < 0.35) { const dt = yield 0; t += dt; const k = Math.min(1, t / 0.35); player.x = lerp(sx, mx, k); player.y = lerp(sy, my, k); b.tongue.len = Math.hypot(player.x - b.x, player.y - b.y); }
    b.tongue = null;
    const TB = tele(b, 0.4);
    warn('cone', { x: b.x, y: b.y, ang: a, len: b.r + 110, arc: 1.3, dur: TB, dmg: 18, onFire: () => { sfx('snarl'); shake(8); } });
    yield TB + 0.3;
  } else {
    let t = 0;
    while (t < 0.25) { const dt = yield 0; t += dt; b.tongue.len = L * (1 - t / 0.25); }
    b.tongue = null;
    yield 0.3;
  }
}
function* toadFlop(b) {                                                // hopper og lander med to chokbølge-ringe (dash igennem dem)
  const n = b.phase >= 2 ? 3 : 1;
  for (let i = 0; i < n; i++) {
    const tx = clamp(player.x, AX0 + 80, AX1 - 80), ty = clamp(player.y, AY0 + 80, AY1 - 80), T = tele(b, i ? 0.75 : 0.95);
    warn('circle', { x: tx, y: ty, r: b.r + 34, dur: T, dmg: 22, onFire: w => {
      shake(16); sfx('slam');
      ringWave(w.x, w.y, { r0: b.r, speed: 330 * spd(), maxR: 680, dmg: 14, w: 22, col: '#a8c050' });
      ringWave(w.x, w.y, { r0: b.r * 0.4, speed: 220 * spd(), maxR: 680, dmg: 14, w: 22, col: '#a8c050' });
      splat(w.x, w.y, 30, 0.5, '#4a5a20');
    } });
    const sx = b.x, sy = b.y; let t = 0; sfx('croak');
    while (t < T) { const dt = yield 0; t += dt; const k = Math.min(1, t / T); b.x = lerp(sx, tx, k); b.y = lerp(sy, ty, k); b.air = Math.sin(k * Math.PI) * 150; }
    b.air = 0;
    yield 0.45;
  }
}
function* toadVomit(b) {                                               // kaster en bue af knogler op
  const a = toPlayer(b), T = tele(b, 0.5); b.face = a; b.glow = T;
  warn('cone', { x: b.x, y: b.y, ang: a, len: 300, arc: 1.2, dur: T }); sfx('croak');
  yield T;
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 9; i++) shot(b.x + Math.cos(a) * b.r, b.y + Math.sin(a) * b.r, a + (i - 4) * 0.14 + rand(-0.04, 0.04), rand(290, 380) * spd(), { dmg: 10, col: '#e8e0c8', r: 6 });
    sfx('squelch');
    yield 0.18;
  }
  yield 0.4;
}

// ================= 10. THE HIVE QUEEN =================
const HIVE = {
  id: 'hive', world: 2, name: 'THE HIVE QUEEN', title: 'The swarm protects its mother', skin: '#c8a040', blood: '#c8b040',
  atks: ['hiveDrones', 'hiveStingers', 'hiveSwarm', 'hiveHoney'],
  spawn() { const b = makeUnit(this, ACX, AY0 + 120, 2600, 40); b.speed = 90; b.contact = 10; b.idle = 1.2; return [b]; },
  move(b, dt) { wanderAway(b, dt, 240); },
  tick(b, dt) {                                                        // dronerne kredser hele tiden og kommer langsomt igen
    if (!b.drones) return;
    for (const d of b.drones) {
      d.a += 1.7 * dt;
      if (d.hp <= 0) { if ((d.back -= dt) <= 0) { d.hp = 30; addFx('spark', b.x + Math.cos(d.a) * b.droneR, b.y + Math.sin(d.a) * b.droneR, 6, 0.3); } continue; }
      if (!player.dead && Math.hypot(player.x - b.x - Math.cos(d.a) * b.droneR, player.y - b.y - Math.sin(d.a) * b.droneR) < 12 + player.r) hurtPlayer(8, b.x, b.y);
    }
  },
  idle: b => idleW2(b, 0.8, 1.4),
  attack: b => freshPick(b, [[hiveDrones, !b.drones || b.drones.filter(d => d.hp > 0).length < 3 ? 3.5 : 0.3], [hiveStingers, 3],
    [hiveSwarm, mobs.filter(m => m.type === 'fly').length < 4 ? 2.2 : 0], [hiveHoney, b.phase >= 2 ? 2 : 0]]),
  draw: drawHive,
};
function* hiveDrones(b) {                                              // 6 droner kredser om hende og stopper kugler
  b.glow = 0.5; sfx('buzz');
  yield 0.5;
  b.droneR = b.r + 44;
  b.drones = [];
  for (let i = 0; i < 6; i++) b.drones.push({ a: i / 6 * Math.PI * 2, hp: 30, back: 0 });
  for (const d of b.drones) d.back = 8;
  addFx('ring', b.x, b.y, b.droneR * 2, 0.4);
  yield 0.4;
}
function* hiveStingers(b) {                                            // en regn af stik – 12 cirkler
  const n = b.phase >= 2 ? 16 : 12, T = tele(b, 1.0); b.glow = 0.4; sfx('buzz');
  for (let i = 0; i < n; i++) {
    const [x, y] = i < n / 2 ? spotNearPlayer(0, 220, 50) : [rand(AX0 + 50, AX1 - 50), rand(AY0 + 50, AY1 - 50)];
    warn('circle', { x, y, r: 44, dur: T + i * 0.04, dmg: 14, onFire: w => { addFx('spark', w.x, w.y, 8, 0.25); splat(w.x, w.y, 4, 0.4, '#c8b040'); } });
  }
  yield T + n * 0.04 + 0.35;
}
function* hiveSwarm(b) {                                               // en flue-sværm jager dig i ~4 s (dash ryster den af)
  b.glow = 0.4; sfx('buzz');
  yield 0.4;
  const n = b.phase >= 2 ? 9 : 6;
  for (let i = 0; i < n; i++) spawnMob('fly', b.x + rand(-b.r, b.r), b.y + rand(-b.r, b.r));
  yield 0.5;
}
function* hiveHoney(b) {                                               // honning-pøler der gør dig langsom
  const T = tele(b, 0.6), spots = [spotNearPlayer(40, 200, 70), spotNearPlayer(40, 200, 70), spotNearPlayer(120, 300, 70)];
  for (const [x, y] of spots) warn('circle', { x, y, r: 70, dur: T });
  yield T;
  for (const [x, y] of spots) addPool(x, y, 70, 7, 0, { col: '#b88018', col2: '#f0c040', slow: 0.4 });
  sfx('squelch');
  yield 0.4;
}

// ================= tegninger =================
function drawWitch(c, b) {
  shadow(c, b);
  const decoyShimmer = b.decoy && Math.sin(b.anim * 9) > 0.92;
  c.save(); c.translate(b.x, b.y); c.rotate(b.face);
  if (decoyShimmer) c.globalAlpha *= 0.7;
  c.fillStyle = fl(b, '#4a3660');                                      // kappe (mørk lilla – skiller sig ud fra den grønne sump)
  c.beginPath(); c.moveTo(-34, -30); c.quadraticCurveTo(10, -40, 18, 0); c.quadraticCurveTo(10, 40, -34, 30); c.quadraticCurveTo(-44, 0, -34, -30); c.fill();
  c.strokeStyle = 'rgba(10,0,20,0.6)'; c.lineWidth = 2.5; c.stroke();
  c.fillStyle = fl(b, '#5a4474'); for (const s of [-1, 1]) { c.beginPath(); c.ellipse(-14, s * 22, 14, 7, s * 0.4, 0, 6.29); c.fill(); }
  c.strokeStyle = '#5a3a20'; c.lineWidth = 5; c.lineCap = 'round';   // stav
  c.beginPath(); c.moveTo(-10, 26); c.lineTo(40, 30); c.stroke();
  const g = 0.6 + Math.sin(b.anim * 5) * 0.2 + (b.glow > 0 ? 0.4 : 0);
  c.fillStyle = `rgba(110,240,120,${g * 0.45})`; c.beginPath(); c.arc(44, 30, 12, 0, 6.29); c.fill();
  c.fillStyle = '#a0ff90'; c.beginPath(); c.arc(44, 30, 5, 0, 6.29); c.fill();
  c.fillStyle = fl(b, '#3a2a4c'); c.beginPath(); c.arc(8, 0, 15, 0, 6.29); c.fill();   // hætte
  c.fillStyle = fl(b, '#9aa878'); c.beginPath(); c.ellipse(16, 0, 7, 9, 0, 0, 6.29); c.fill();   // ansigt
  c.fillStyle = '#7aff60'; c.fillRect(18, -5, 3, 3); c.fillRect(18, 2, 3, 3);   // grønne øjne
  c.fillStyle = fl(b, '#8a9a6a'); c.beginPath(); c.moveTo(22, -1); c.lineTo(30, 2); c.lineTo(22, 3); c.fill();   // næse
  c.restore();
}
function drawLeech(c, b) {
  shadow(c, b, 1.1);
  c.save(); c.translate(b.x, b.y); c.rotate(b.face);
  for (let i = 4; i >= 0; i--) {                                       // led-krop der bølger
    const x = -i * 18, y = Math.sin(b.anim * 4 - i * 0.9) * 5, r = 30 - i * 3;
    c.fillStyle = fl(b, i % 2 ? '#4a1a28' : '#5a2232'); c.beginPath(); c.ellipse(x, y, r * 0.8, r, 0, 0, 6.29); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r * 0.75, -1.2, 1.2); c.stroke();
  }
  c.fillStyle = fl(b, '#6a2a3a'); c.beginPath(); c.arc(18, 0, 30, 0, 6.29); c.fill();   // hoved
  const open = 13 + (b.glow > 0 ? 6 : Math.sin(b.anim * 3) * 2);
  c.fillStyle = '#1a0408'; c.beginPath(); c.arc(30, 0, open, 0, 6.29); c.fill();   // rund mund
  c.fillStyle = '#e8dcc8';
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; c.beginPath(); c.moveTo(30 + Math.cos(a) * open, Math.sin(a) * open); c.lineTo(30 + Math.cos(a + 0.13) * (open - 6), Math.sin(a + 0.13) * (open - 6)); c.lineTo(30 + Math.cos(a + 0.26) * open, Math.sin(a + 0.26) * open); c.fill(); }
  c.fillStyle = 'rgba(200,40,60,0.5)'; c.beginPath(); c.ellipse(0, -14, 10, 4, 0, 0, 6.29); c.fill();
  c.restore();
}
function drawRatKing(c, b) {
  shadow(c, b);
  const k = b.r / 42;
  c.save(); c.translate(b.x, b.y); c.scale(k, k);
  c.strokeStyle = '#8a6a5a'; c.lineWidth = 2;                          // filtrede haler i midten
  for (let i = 0; i < 8; i++) { const a = i * 0.8 + b.anim * 0.3; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(Math.cos(a) * 30, Math.sin(a + 1) * 30, Math.cos(a + 2) * 12, Math.sin(a + 2) * 12); c.stroke(); }
  for (let i = 0; i < 9; i++) {                                        // en klump rotter der vender udad
    const a = i / 9 * Math.PI * 2 + Math.sin(b.anim * 2 + i) * 0.08, wig = Math.sin(b.anim * 10 + i * 2) * 2;
    c.save(); c.translate(Math.cos(a) * (26 + wig), Math.sin(a) * (26 + wig)); c.rotate(a);
    c.fillStyle = fl(b, i % 3 ? '#5a4a44' : '#6a5850'); c.beginPath(); c.ellipse(0, 0, 16, 9, 0, 0, 6.29); c.fill();
    c.fillStyle = fl(b, '#8a7468'); c.beginPath(); c.arc(14, 0, 6, 0, 6.29); c.fill();
    c.fillStyle = '#e8a0a0'; c.beginPath(); c.arc(10, -6, 3, 0, 6.29); c.arc(10, 6, 3, 0, 6.29); c.fill();
    c.fillStyle = '#ff2a10'; c.fillRect(16, -3, 2, 2); c.fillRect(16, 1, 2, 2);
    c.restore();
  }
  c.fillStyle = '#d8b030'; c.beginPath();                              // kronen
  c.moveTo(-16, 6); c.lineTo(-16, -8); c.lineTo(-9, -2); c.lineTo(0, -14); c.lineTo(9, -2); c.lineTo(16, -8); c.lineTo(16, 6); c.closePath(); c.fill();
  c.fillStyle = '#c02030'; c.beginPath(); c.arc(0, 0, 3, 0, 6.29); c.fill();
  c.restore();
}
function drawToad(c, b) {
  shadow(c, b, 1 - Math.min(0.4, b.air / 400));
  c.save(); c.translate(b.x, b.y - b.air); c.rotate(b.face);
  const puff = 1 + Math.sin(b.anim * 2.5) * 0.04 + (b.glow > 0 ? 0.08 : 0);
  c.fillStyle = fl(b, '#5a6a32'); for (const s of [-1, 1]) { c.beginPath(); c.ellipse(-30, s * 42, 22, 12, s * 0.5, 0, 6.29); c.fill(); }   // bagben
  c.fillStyle = fl(b, '#6a7a3a'); c.beginPath(); c.ellipse(0, 0, 54 * puff, 50 * puff, 0, 0, 6.29); c.fill();   // krop
  c.fillStyle = fl(b, '#c8c890'); c.beginPath(); c.ellipse(8, 0, 34 * puff, 32 * puff, 0, 0, 6.29); c.fill();   // bug
  c.fillStyle = 'rgba(60,70,30,0.6)'; for (const [x, y, r] of [[-20, -30, 6], [-34, 10, 5], [-10, 34, 7], [-30, -8, 4], [-14, -40, 4]]) { c.beginPath(); c.arc(x, y, r, 0, 6.29); c.fill(); }   // vorter
  c.fillStyle = fl(b, '#7a8a4a'); for (const s of [-1, 1]) { c.beginPath(); c.arc(30, s * 26, 13, 0, 6.29); c.fill(); }   // øjne
  c.fillStyle = '#f0d040'; for (const s of [-1, 1]) { c.beginPath(); c.arc(33, s * 26, 8, 0, 6.29); c.fill(); }
  c.fillStyle = '#100800'; for (const s of [-1, 1]) c.fillRect(31, s * 26 - 2, 6, 4);
  c.strokeStyle = '#2a3010'; c.lineWidth = 3; c.beginPath(); c.arc(30, 0, 22, -0.9, 0.9); c.stroke();   // bred mund
  c.restore();
  if (b.tongue) {                                                      // tungen
    const ex = b.x + Math.cos(b.tongue.a) * b.tongue.len, ey = b.y + Math.sin(b.tongue.a) * b.tongue.len;
    c.strokeStyle = '#d86080'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(b.x + Math.cos(b.tongue.a) * 40, b.y + Math.sin(b.tongue.a) * 40); c.lineTo(ex, ey); c.stroke();
    c.fillStyle = '#f08098'; c.beginPath(); c.arc(ex, ey, 9, 0, 6.29); c.fill();
  }
}
function drawHive(c, b) {
  shadow(c, b);
  c.save(); c.translate(b.x, b.y); c.rotate(b.face);
  const fw = Math.sin(b.anim * 40) * 0.35;
  c.fillStyle = 'rgba(230,240,255,0.35)';                              // vinger
  for (const s of [-1, 1]) { c.beginPath(); c.ellipse(-6, s * 30, 34, 13, s * (0.5 + fw), 0, 6.29); c.fill(); c.beginPath(); c.ellipse(-20, s * 24, 26, 10, s * (0.9 + fw), 0, 6.29); c.fill(); }
  c.fillStyle = fl(b, '#c8a020'); c.beginPath(); c.ellipse(-30, 0, 30, 21, 0, 0, 6.29); c.fill();   // bagkrop med striber
  c.fillStyle = fl(b, '#2a2010'); for (const x of [-46, -32, -18]) { c.beginPath(); c.ellipse(x, 0, 4, 19, 0, 0, 6.29); c.fill(); }
  c.fillStyle = fl(b, '#3a2a10'); c.beginPath(); c.ellipse(4, 0, 16, 15, 0, 0, 6.29); c.fill();   // bryst
  c.strokeStyle = '#2a2010'; c.lineWidth = 3; c.beginPath();            // ben
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { c.moveTo(4 - i * 6, s * 10); c.lineTo(10 - i * 14, s * (26 + i * 2)); }
  c.stroke();
  c.fillStyle = fl(b, '#c8a020'); c.beginPath(); c.arc(22, 0, 12, 0, 6.29); c.fill();   // hoved
  c.fillStyle = '#601010'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(26, s * 7, 6, 5, 0, 0, 6.29); c.fill(); }   // facetøjne
  c.fillStyle = '#e8c040'; c.beginPath(); c.moveTo(14, -10); c.lineTo(18, -18); c.lineTo(22, -11); c.lineTo(26, -18); c.lineTo(28, -10); c.fill();   // lille krone
  if (b.glow > 0) { c.fillStyle = 'rgba(255,220,80,0.25)'; c.beginPath(); c.arc(0, 0, 56, 0, 6.29); c.fill(); }
  c.restore();
}

const BOSSES_W2 = [WITCH, LEECH, RATKING, TOAD, HIVE];
