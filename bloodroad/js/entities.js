'use strict';
// ===== Blood Road – zombier, forhindringer, ting på vejen og hvad der dukker op længere fremme =====

const ZT = {
  walker:  { hp: 30,  r: 13, speed: 26,  dmg: 1,  skins: ['#7d8a5c', '#8a9466', '#6f7d55'], shirts: ['#4a4f5a', '#5a3d36', '#3e4a3a', '#6b6352'] },
  runner:  { hp: 22,  r: 12, speed: 150, dmg: 1,  skins: ['#8a9466', '#9aa070'], shirts: ['#7a2e2e', '#2e4a6a', '#555'], latch: true },
  bloater: { hp: 40,  r: 19, speed: 16,  dmg: 0,  skins: ['#8f9a5a', '#9aa060'], shirts: ['#6b6352'], bloat: true },
  tank:    { hp: 260, r: 25, speed: 30,  dmg: 16, skins: ['#8a7a6c', '#7d7064'], shirts: ['#3a2a2a'], tank: true },
  kamikaze: { hp: 18, r: 12, speed: 135, dmg: 0, skins: ['#8a9466', '#7d8a5c'], shirts: ['#6a4a2a'], boom: true },   // 🧨 dynamit – sprænger
  riot:     { hp: 90, r: 16, speed: 28,  dmg: 7, skins: ['#7d8a5c', '#8a9466'], shirts: ['#2a3238'], riot: true },   // 🛡️ skjold – kræver fart
  spitter:  { hp: 35, r: 13, speed: 0,   dmg: 0, skins: ['#8a9a4a'], shirts: ['#4a5a3a'], spit: true },               // 🤮 står på fortovet og spytter
};
let zombies = [], obstacles = [], pickups = [], bullets = [];

function spawnZombie(type, x, y) {
  const T = ZT[type], tough = T.tank ? 1 + Math.min(2, meters / 4000) : 1;
  const e = { type, T, x, y, hp: T.hp * tough, max: T.hp * tough, ang: Math.PI / 2, walk: rand(0, 6.3), flash: 0, cd: 0,
    latched: false, lx: 0, ly: 0, skin: pick(T.skins), shirt: pick(T.shirts), speed: T.speed * rand(0.8, 1.2), dead: false,
    shield: T.riot ? T.hp * 1.5 : 0, fuse: 3, lit: false, st: 0 };
  if (T.spit) e.cd = rand(0.5, 1.5);
  zombies.push(e);
  return e;
}
// et punkt i bilens eget koordinatsystem: lx = til højre, ly = bagud (forkofanger ved ly = -CAR_HH)
function carLocal(x, y) {
  const dx = x - car.x, dy = y - car.y, c = Math.cos(car.ang), s = Math.sin(car.ang);
  return [dx * c + dy * s, -dx * s + dy * c];
}
function carWorld(lx, ly) {
  const c = Math.cos(car.ang), s = Math.sin(car.ang);
  return [car.x + lx * c - ly * s, car.y + lx * s + ly * c];
}

function updateZombies(dt) {
  for (const e of zombies) {
    if (e.dead) continue;
    if (e.flash > 0) e.flash -= dt;
    if (e.cd > 0) e.cd -= dt;
    if (e.latched) { updateLatched(e, dt); continue; }
    if (e.T.spit) { updateSpitter(e, dt); hitCar(e); continue; }
    const dx = car.x - e.x, dy = car.y - e.y, d = Math.hypot(dx, dy);
    if (e.T.boom && (e.lit || (d < 520 && !car.dead))) {               // 🧨 lunten tændes når den ser bilen
      e.lit = true;
      if ((e.fuse -= dt) <= 0) { killZombie(e, 'boom'); continue; }
    }
    if (d < (e.T.latch ? 520 : 420) && !car.dead) {               // de går mod bilen, når den er tæt på
      e.ang = Math.atan2(dy, dx);
      e.x += Math.cos(e.ang) * e.speed * dt; e.y += Math.sin(e.ang) * e.speed * dt;
      e.walk += dt * (e.T.latch ? 14 : 6);
    } else e.walk += dt * 2;
    e.x = clamp(e.x, WALL_L + e.T.r, WALL_R - e.T.r);
    hitCar(e);
  }
  zombies = zombies.filter(e => !e.dead && e.y - camY < VH + 160);
}
function latchedCount() { let n = 0; for (const e of zombies) if (e.latched && !e.dead) n++; return n; }
function hitCar(e) {
  if (car.dead || e.dead) return;
  const [lx, ly] = carLocal(e.x, e.y), r = e.T.r;
  if (Math.abs(lx) > CAR_HW + r || Math.abs(ly) > CAR_HH + r) return;
  const front = ly < -CAR_HH + 12;
  if (e.T.boom) { killZombie(e, 'boom'); return; }                 // 🧨 kamikaze: sprænger ved berøring
  if (e.T.tank || e.T.riot) {
    if (car.v > (e.T.riot ? riotKillV() : tankKillV()) || car.boost) {                        // fart nok: tanken bliver mast
      killZombie(e, 'car'); damageCar(8 * plowMul()); car.v *= 0.7; shake(10); sfx('crunch');
      return;
    }
    // for langsom: tanken stopper bilen og slår igen
    const d = Math.hypot(car.x - e.x, car.y - e.y) || 1, push = CAR_HW + r + 8 - d;
    if (push > 0) { car.x += (car.x - e.x) / d * push; car.y += (car.y - e.y) / d * push; }
    if (e.cd <= 0) {
      e.cd = 0.8; damageCar(e.T.dmg * plowMul()); e.hp -= Math.max(0, car.v) * 0.5; e.flash = 0.1;
      car.v = -80; shake(9); sfx('crash');
      floatText(car.x, car.y - camY - 60, 'TOO SLOW!', '#ff6040', 22);
      if (e.hp <= 0) killZombie(e, 'car');
    }
    return;
  }
  if (e.T.latch && (!front || car.v < 150) && !car.boost && latchedCount() < 4) {   // løberen hager sig fast
    e.latched = true; e.cd = 0.6;
    e.lx = Math.sign(lx || 1) * (CAR_HW + 9); e.ly = clamp(ly, -CAR_HH + 12, CAR_HH - 12);
    sfx('latch'); floatText(car.x, car.y - camY - 70, 'GRABBED! Swerve to shake it off', '#ffb040', 18, 1.4);
    return;
  }
  if (front && car.v > 110 || car.v > 230 || car.boost) {         // kørt ned
    killZombie(e, 'car'); damageCar(e.T.dmg * plowMul()); car.v *= e.T.bloat ? 0.9 : 0.96;
    return;
  }
  // langsomt: zombien skubbes til side og klør i lakken
  const side = Math.sign(lx || 1), [wx, wy] = carWorld(side * (CAR_HW + r + 1), ly);
  e.x = wx; e.y = wy;
  if (e.cd <= 0) { e.cd = 0.6; damageCar(1 * plowMul()); sfx('claw'); }
}
function updateLatched(e, dt) {
  [e.x, e.y] = carWorld(e.lx, e.ly);
  e.ang = Math.atan2(car.y - e.y, car.x - e.x); e.walk += dt * 10;
  if (car.dead) { e.latched = false; return; }
  if (e.cd <= 0) { e.cd = 0.5; damageCar(1.6 * plowMul()); sfx('claw'); if (goreOn() && chance(0.4)) spray(e.x, e.y, 3, -e.lx, 0, 0.8, 80, 0.6, 40); }
  if (car.wiggle > 1.0 && chance(dt * 6)) { car.wiggle -= 0.35; fling(e); return; }   // sving hårdt for at ryste dem af
  const hw = CAR_HW * Math.cos(car.ang) + CAR_HH * Math.abs(Math.sin(car.ang));
  if ((e.lx < 0 && car.x - hw <= WALL_L + 2) || (e.lx > 0 && car.x + hw >= WALL_R - 2)) {           // mast mod muren
    floatText(e.x, e.y - camY - 30, 'CRUSHED!', '#ff3030', 22); killZombie(e, 'crush');
  }
}
function fling(e) {
  e.latched = false;
  floatText(e.x, e.y - camY - 30, 'SHAKEN OFF!', '#ffd860', 20);
  sfx('fling'); killZombie(e, 'fling');
}

// alle dødsfald går herigennem – blod, stumper, combo og mønter
function killZombie(e, how) {
  if (e.dead) return;
  e.dead = true; e.latched = false;
  kills++; if (how === 'car' || how === 'crush') roadkills++; else if (how === 'shot') shotKills++;
  addCombo();
  const fast = how === 'car' || how === 'crush';
  const vx = how === 'fling' ? Math.sign(e.lx || 1) * 380 : fast ? Math.sin(car.ang) * car.v : 0;
  const vy = how === 'fling' ? -car.v * 0.6 : fast ? -Math.cos(car.ang) * car.v : 0;
  const big = e.T.r / 13;
  if (goreOn()) {
    spray(e.x, e.y, Math.round(24 + big * 16 + (fast ? car.v / 14 : 0)), vx * 0.7 + rand(-30, 30), vy * 0.7 + rand(-30, 30), fast ? 0.9 : Math.PI, 240 + Math.abs(car.v) * 0.4, big);
    splat(e.x, e.y, 13 * big);
    if (fast && car.v > 60) splat(e.x + vx * 0.06, e.y + vy * 0.06, 11 * big, Math.atan2(vy, vx), 1.6 + car.v / 280, 0.8);     // smurt ud foran bilen
    gib(e.x, e.y, 'head', vx * 0.8 + rand(-120, 120), vy * 0.8 + rand(-120, 120), big, e.skin);
    const n = 2 + Math.round(big * 2);
    for (let i = 0; i < n; i++) gib(e.x, e.y, i % 2 ? 'limb' : 'chunk', vx * rand(0.4, 1) + rand(-160, 160), vy * rand(0.4, 1) + rand(-160, 160), big, i % 2 ? e.skin : null);
  } else addFx('dust', e.x, e.y, 16 * big, 0.5);
  if (fast) { car.bloodyT = 1.5; car.blood = Math.min(1, car.blood + 0.035); }
  if (e.T.bloat) explode(e.x, e.y, 120, 1);
  if (e.T.boom) explode(e.x, e.y, 130, 1.1);
  sfx(how === 'shot' ? 'pop' : 'splat');
}
function hitZombie(e, dmg, b) {
  const bl = Math.hypot(b.vx, b.vy) || 1;
  if (e.shield > 0 && (b.vx * Math.cos(e.ang) + b.vy * Math.sin(e.ang)) / bl < -0.5) {   // 🛡️ skud forfra rammer skjoldet
    e.shield -= dmg * 0.75; dmg *= 0.25;
    addFx('spark', e.x, e.y, 4, 0.2, rand(-80, 80), rand(-80, 80));
    if (e.shield <= 0) { addFx('ring', e.x, e.y, 30, 0.25); sfx('crunch'); }
  }
  e.hp -= dmg; e.flash = 0.08;
  spray(e.x, e.y, 5, b.vx, b.vy, 0.5, 200, 0.8, 60);
  sfx('hit');
  if (e.hp <= 0) killZombie(e, 'shot');
}
function explode(x, y, R, power) {
  addFx('flash', x, y, R * 1.4, 0.35); addFx('ring', x, y, R, 0.4); shake(12); sfx('boom');
  for (let i = 0; i < 10; i++) addFx('fire', x + rand(-R / 3, R / 3), y + rand(-R / 3, R / 3), rand(10, 24), rand(0.3, 0.7), rand(-60, 60), rand(-60, 60));
  for (let i = 0; i < 4; i++) addFx('smoke', x + rand(-20, 20), y + rand(-20, 20), rand(20, 34), rand(0.8, 1.4), rand(-20, 20), rand(-30, 10));
  spray(x, y, 50, 0, -1, Math.PI, 420, 1.3, 260);
  splat(x, y, 30);
  for (const z of zombies) {
    if (z.dead) continue;
    const d = Math.hypot(z.x - x, z.y - y);
    if (d > R) continue;
    const dmg = 140 * power * (1 - d / R * 0.5);
    if (dmg >= z.hp) killZombie(z, 'boom'); else { z.hp -= dmg; z.flash = 0.1; }
  }
  for (const o of obstacles) if (o.kind === 'crates' && !o.dead && Math.hypot(o.x - x, o.y - y) < R) smashCrates(o);
  const dc = Math.hypot(car.x - x, car.y - y);
  if (dc < R) damageCar(11 * power * (1 - dc / R * 0.6) * plowMul());
}

// ---------- forhindringer ----------
const WRECK_COLS = ['#5a6a7a', '#7a3a2e', '#3e5a3a', '#8a7a5a', '#4a4a52', '#6a5a2a'];
function addObstacle(kind, x, y, w, h) {
  const o = { kind, x, y, w, h, touchT: 0, hp: kind === 'crates' ? 40 : 0, col: pick(WRECK_COLS), burn: kind === 'wreck' && chance(0.3), dead: false, seed: Math.random() };
  obstacles.push(o);
  return o;
}
function smashCrates(o) {
  if (o.dead) return;
  o.dead = true; sfx('wood'); shake(3);
  for (let i = 0; i < 8; i++) gib(o.x + rand(-20, 20), o.y + rand(-20, 20), 'wood', rand(-200, 200) + Math.sin(car.ang) * car.v * 0.4, rand(-200, 200) - car.v * 0.4, 1.2);
  addFx('dust', o.x, o.y, 30, 0.6);
  for (let i = 0; i < randi(2, 4); i++) addPickup('scrap', o.x + rand(-24, 24), o.y + rand(-24, 24));
  floatText(o.x, o.y - camY - 30, 'SMASH!', '#e0b070', 18);
}
// bilen mod forhindringerne
function carObstacles(dt) {
  const ca = Math.abs(Math.cos(car.ang)), sa = Math.abs(Math.sin(car.ang));
  const hw = CAR_HW * ca + CAR_HH * sa, hh = CAR_HH * ca + CAR_HW * sa;
  for (const o of obstacles) {
    if (o.touchT > 0) o.touchT -= dt;
    if (o.dead || car.dead) continue;
    const ox = Math.abs(car.x - o.x) - (hw + o.w / 2), oy = Math.abs(car.y - o.y) - (hh + o.h / 2);
    if (ox >= 0 || oy >= 0) continue;
    if (o.kind === 'oil') {
      if (car.slip <= 0 && car.v > 120) {
        car.slip = 1.1 * (1 - 0.2 * up('tires')); car.spin = (chance(0.5) ? 1 : -1) * rand(2.5, 4);
        sfx('skid'); floatText(car.x, car.y - camY - 60, 'OIL!', '#9ab', 22);
      }
      continue;
    }
    if (o.kind === 'crates' && (car.v > 200 || car.boost)) { smashCrates(o); damageCar(3); car.v *= 0.85; continue; }
    if (oy > ox) {                                                  // forfra eller bagfra
      const dir = car.y > o.y ? 1 : -1;
      car.y -= oy * dir;
      const fresh = o.touchT <= 0; o.touchT = 0.8;
      if (dir > 0 && car.v > 0 && (!fresh || car.v <= 120)) car.v = Math.min(car.v, 170);   // trykker mod den: glider langs
      else if (dir > 0 && car.v > 120) {                            // nyt, hårdt brag
        const imp = car.v;
        damageCar((4 + imp * 0.035) * (o.kind === 'barrier' ? 0.8 : 1));
        car.v = -imp * 0.25; shake(6 + imp / 40); sfx('crash');
        for (let i = 0; i < 10; i++) addFx('spark', car.x + rand(-20, 20), o.y + o.h / 2, 4, rand(0.2, 0.4), rand(-300, 300), rand(50, 300));
        floatText(car.x, car.y - camY - 70, 'CRASH!', '#ff5030', 26);
      }
    } else {                                                        // skrabet langs siden
      const dir = car.x > o.x ? 1 : -1;
      car.x -= ox * dir; car.ang *= 0.5;
      if (car.v > 60) {
        damageCar(dt * 10 * car.v / 300); car.v -= car.v * dt * 2; sfx('scrape');
        if (chance(dt * 30)) addFx('spark', car.x - dir * hw, car.y + rand(-20, 20), 4, 0.3, dir * rand(50, 200), rand(100, 300));
      }
    }
  }
}

// ---------- ting at samle op ----------
function addPickup(kind, x, y) { pickups.push({ kind, x, y, t: rand(0, 6), got: false }); }
function updatePickups(dt) {
  const R = magnetR();
  for (const p of pickups) {
    p.t += dt;
    if (car.dead) continue;
    const d = Math.hypot(car.x - p.x, car.y - p.y);
    if (d < R) { const k = Math.min(1, dt * 9); p.x += (car.x - p.x) * k; p.y += (car.y - p.y) * k; }   // magneten trækker
    if (d < 40) { p.got = true; collect(p); }
  }
  pickups = pickups.filter(p => !p.got && p.y - camY < VH + 100);
}
function collect(p) {
  const sx = car.x, sy = car.y - camY - 50;
  if (p.kind === 'fuel') { car.fuel = Math.min(car.fuelMax, car.fuel + 30); floatText(sx, sy, '+FUEL', '#ffd040', 24); sfx('fuel'); }
  else if (p.kind === 'scrap') { scrap++; floatText(sx + rand(-20, 20), sy, '+1', '#c8ccd0', 16, 0.7); sfx('scrap'); }
  else if (p.kind === 'wrench') { car.hp = Math.min(car.max, car.hp + 25); floatText(sx, sy, '+25 HP', '#7fdc6a', 24); sfx('wrench'); }
  else if (p.kind === 'nitro') { car.nitro = Math.min(car.nitroMax, car.nitro + 50); floatText(sx, sy, '+NITRO', '#4ab0ff', 24); sfx('nitroUp'); }
}

// ---------- hvad der dukker op længere fremme ----------
const ROW = 110;
let genY = 0, rowN = 0, lastSolid = -9, nextFuel = 0, nextHorde = 0, nextWrench = 0, nextNitro = 0, hordeRows = 0;
function weighted(list) {
  let r = Math.random() * list.reduce((s, x) => s + x[1], 0);
  for (const [k, w] of list) if ((r -= w) <= 0) return k;
  return list[0][0];
}
const fuelGap = m => (380 + m * 0.045) * rand(0.85, 1.15);
const pickType = m => weighted([['walker', 10], ['runner', m > 150 ? 2 + m / 700 : 0], ['bloater', m > 350 ? 1.4 + m / 3000 : 0], ['tank', m > 700 ? 0.5 + m / 3000 : 0],
  ['kamikaze', m > 600 ? 0.6 + m / 4000 : 0], ['riot', m > 900 ? 0.5 + m / 5000 : 0], ['spitter', m > 1200 ? 0.5 + m / 5000 : 0]]);
const sidewalkX = () => chance(0.5) ? WALL_L + 18 : WALL_R - 18;     // spyttere står på fortovet
const hordeType = m => weighted([['walker', 10], ['runner', m > 800 ? 2 : 0], ['bloater', m > 1500 ? 0.8 : 0]]);
function resetSpawner() {
  genY = car.y - 260; rowN = 0; lastSolid = -9; hordeRows = 0;
  nextFuel = 260; nextHorde = rand(450, 650); nextWrench = 500; nextNitro = 400;
}
function genAhead() { while (genY > camY - 300) { genY -= ROW; rowN++; genRow(genY); } }
function genRow(y) {
  const m = -y / PX_M, free = [0, 1, 2, 3];
  const take = () => free.splice(randi(0, free.length - 1), 1)[0];
  if (m >= nextFuel) { addPickup('fuel', laneX(take()) + rand(-16, 16), y); nextFuel = m + fuelGap(m); }
  if (m >= nextNitro && free.length) { addPickup('nitro', laneX(take()), y); nextNitro = m + rand(500, 750); }
  if (m >= nextWrench && free.length) { addPickup('wrench', laneX(take()), y); nextWrench = m + rand(500, 800); }
  // horde: nogle rækker fyldt med zombier på tværs af hele vejen
  if (m >= nextHorde && hordeRows === 0 && !boss) {
    hordeRows = 4 + Math.min(6, Math.floor(m / 1000)); nextHorde = m + rand(550, 850);
    banner = 'HORDE AHEAD!'; banner2 = 'Floor it – or shoot your way through'; bannerT = 2.4; sfx('horde');
  }
  if (hordeRows > 0) {
    hordeRows--;
    const n = Math.round(4 + Math.min(6, m / 800));
    for (let i = 0; i < n; i++) spawnZombie(hordeType(m), rand(ROAD_L + 16, ROAD_R - 16), y + rand(-ROW / 2, ROW / 2));
    return;
  }
  // én fast forhindring pr. række, mindst 2 rækker imellem og aldrig mere end 2 baner – der er altid vej igennem
  if (!boss && m > 120 && rowN - lastSolid >= 2 && chance(Math.min(0.32, 0.1 + m / 18000))) {
    const kind = weighted([['wreck', 5], ['barrier', m > 300 ? 3 : 0], ['crates', 3]]);
    if (kind === 'barrier') {
      const opts = [0, 1, 2].filter(i => free.includes(i) && free.includes(i + 1));
      if (opts.length) {
        const i = pick(opts); free.splice(free.indexOf(i), 1); free.splice(free.indexOf(i + 1), 1);
        addObstacle('barrier', ROAD_L + LANE_W * (i + 1), y, LANE_W * 2 - 24, 24); lastSolid = rowN;
      }
    } else if (free.length) {
      const x = laneX(take());
      if (kind === 'wreck') { if (chance(0.3)) addObstacle('wreck', x, y, 84, 46); else addObstacle('wreck', x + rand(-8, 8), y, 46, 84); }
      else addObstacle('crates', x, y, 64, 56);
      lastSolid = rowN;
    }
  }
  if (m > 200 && chance(0.05 + m / 60000)) addObstacle('oil', rand(ROAD_L + 50, ROAD_R - 50), y + rand(-30, 30), 74, 52);
  let n = Math.min(3.5, 0.45 + m / 1400); n = Math.floor(n) + (chance(n % 1) ? 1 : 0);
  if (boss) n = Math.min(n, 1);                                     // under bosskampen: kun få, almindelige zombier
  for (let i = 0; i < n; i++) { const t = boss ? (chance(0.7) ? 'walker' : 'runner') : pickType(m); spawnZombie(t, t === 'spitter' ? sidewalkX() : rand(ROAD_L + 14, ROAD_R - 14), y + rand(-ROW / 2, ROW / 2)); }
  if (free.length && chance(0.28)) { const x = laneX(take()), k = randi(3, 5); for (let i = 0; i < k; i++) addPickup('scrap', x, y - i * 26); }
  if (crossAt(Math.floor(y / BLOCK)) && chance(0.5))                // i vejkryds vælter de ind fra siden
    for (let i = 0; i < randi(2, 4); i++) spawnZombie(pickType(m), chance(0.5) ? WALL_L + 16 : WALL_R - 16, y + rand(-40, 40));
}

// ---------- tegning ----------
function drawZombie(c, e) {
  const s = e.y - camY;
  if (s < -60 || s > VH + 60) return;
  const k = e.T.r / 13, sw = Math.sin(e.walk) * 0.35, fl = e.flash > 0;
  c.save(); c.translate(e.x, s); c.rotate(e.ang);
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(2, 4, 11 * k, 13 * k, 0, 0, 6.29); c.fill();
  c.strokeStyle = fl ? '#fff' : e.skin; c.lineWidth = 4 * k; c.lineCap = 'round';
  const reach = e.latched ? 16 : 14;
  c.beginPath(); c.moveTo(2 * k, -8 * k); c.lineTo((reach + sw * 6) * k, -7 * k); c.moveTo(2 * k, 8 * k); c.lineTo((reach - sw * 6) * k, 7 * k); c.stroke();
  if (e.T.tank) { c.fillStyle = fl ? '#fff' : '#4a3a34'; c.beginPath(); c.ellipse(-3 * k, 0, 9 * k, 13 * k, 0, 0, 6.29); c.fill(); }
  c.fillStyle = fl ? '#fff' : e.shirt; c.beginPath(); c.ellipse(-1 * k, 0, 7 * k, 11 * k, 0, 0, 6.29); c.fill();
  if (e.T.riot && e.shield > 0) {                                  // 🛡️ skjoldet foran
    c.fillStyle = fl ? '#fff' : '#a9b6bd'; c.fillRect(13 * k, -13 * k, 5 * k, 26 * k);
    c.fillStyle = 'rgba(40,70,90,0.8)'; c.fillRect(14 * k, -4 * k, 3 * k, 6 * k);
  }
  if (e.T.boom) {                                                  // 🧨 dynamitbundt + gnist der blinker hurtigere og hurtigere
    c.fillStyle = '#c0302a'; for (const o of [-4, 0, 4]) c.fillRect(13 * k, (o - 1.5) * k, 9 * k, 3 * k);
    if (e.lit && Math.sin(hudT * (10 + (3 - e.fuse) * 14)) > 0) { c.fillStyle = '#ffe060'; c.beginPath(); c.arc(23 * k, 0, 3.5 * k, 0, 6.29); c.fill(); }
  }
  if (e.T.spit) {                                                  // 🤮 halssæk der svulmer før den spytter
    c.fillStyle = '#9be05a'; c.beginPath(); c.arc(8 * k, 0, (e.st > 0 ? 7 : 4.5) * k, 0, 6.29); c.fill();
  }
  if (e.T.bloat) {
    c.fillStyle = fl ? '#fff' : '#9aa060'; c.beginPath(); c.arc(0, 0, 10 * k, 0, 6.29); c.fill();
    c.fillStyle = '#c8c070'; for (const [px, py] of [[-3, -4], [3, 3], [-1, 5], [4, -3]]) { c.beginPath(); c.arc(px * k, py * k, 1.8 * k, 0, 6.29); c.fill(); }
  }
  c.fillStyle = fl ? '#fff' : e.skin; c.beginPath(); c.arc(3 * k, 0, 6 * k, 0, 6.29); c.fill();
  c.fillStyle = '#ff2a10'; c.fillRect(6 * k, -3 * k, 2 * k, 2 * k); c.fillRect(6 * k, 1 * k, 2 * k, 2 * k);
  c.restore();
  if (e.T.riot) { c.save(); c.translate(e.x, s); c.rotate(e.ang); c.fillStyle = '#26302c'; c.beginPath(); c.arc(1 * k, 0, 6.5 * k, Math.PI * 0.5, Math.PI * 1.5); c.fill(); c.restore(); }
  if (e.T.tank && e.hp < e.max) {                                   // liv over tanken
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(e.x - 22, s - 38, 44, 6);
    c.fillStyle = '#e04030'; c.fillRect(e.x - 21, s - 37, 42 * Math.max(0, e.hp / e.max), 4);
  }
}
function drawObstacle(c, o) {
  const s = o.y - camY;
  if (s < -120 || s > VH + 120) return;
  if (o.kind === 'oil') {
    c.fillStyle = 'rgba(8,8,12,0.85)'; c.beginPath(); c.ellipse(o.x, s, o.w / 2, o.h / 2, o.seed * 3, 0, 6.29); c.fill();
    c.fillStyle = 'rgba(120,140,200,0.18)'; c.beginPath(); c.ellipse(o.x - 8, s - 6, o.w / 5, o.h / 6, o.seed * 3, 0, 6.29); c.fill();
    return;
  }
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(o.x - o.w / 2 + 5, s - o.h / 2 + 6, o.w, o.h);
  if (o.kind === 'barrier') {
    c.fillStyle = '#9a968e'; c.fillRect(o.x - o.w / 2, s - o.h / 2, o.w, o.h);
    c.fillStyle = '#b8301e'; for (let x = o.x - o.w / 2 + 6; x < o.x + o.w / 2 - 10; x += 28) c.fillRect(x, s - o.h / 2 + 3, 12, o.h - 6);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(o.x - o.w / 2, s + o.h / 2 - 5, o.w, 5);
  } else if (o.kind === 'crates') {
    for (const [dx, dy] of [[-16, -14], [16, -14], [-16, 14], [16, 14]]) {
      c.fillStyle = '#8a6236'; c.fillRect(o.x + dx - 15, s + dy - 13, 30, 26);
      c.strokeStyle = '#5a3e1e'; c.lineWidth = 2; c.strokeRect(o.x + dx - 15, s + dy - 13, 30, 26);
      c.beginPath(); c.moveTo(o.x + dx - 15, s + dy - 13); c.lineTo(o.x + dx + 15, s + dy + 13); c.stroke();
    }
  } else {                                                          // bilvrag
    const side = o.w > o.h;
    c.save(); c.translate(o.x, s); if (side) c.rotate(Math.PI / 2);
    const w = Math.min(o.w, o.h), h = Math.max(o.w, o.h);
    c.fillStyle = '#111'; for (const [wx, wy] of [[-w / 2 - 2, -h / 2 + 14], [w / 2 - 6, -h / 2 + 14], [-w / 2 - 2, h / 2 - 26], [w / 2 - 6, h / 2 - 26]]) c.fillRect(wx, wy, 8, 14);
    c.fillStyle = o.burn ? '#2a2420' : o.col; rrect(c, -w / 2, -h / 2, w, h, 8); c.fill();
    c.fillStyle = 'rgba(120,60,20,0.45)'; c.beginPath(); c.arc(-w * 0.2, h * 0.1, w * 0.25, 0, 6.29); c.fill();   // rust
    c.fillStyle = '#141a20'; c.fillRect(-w / 2 + 5, -h / 2 + 18, w - 10, 12); c.fillRect(-w / 2 + 6, h / 2 - 20, w - 12, 9);
    c.strokeStyle = 'rgba(200,220,230,0.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-6, -h / 2 + 19); c.lineTo(2, -h / 2 + 29); c.lineTo(8, -h / 2 + 21); c.stroke();   // knust rude
    c.restore();
  }
}
function drawPickup(c, p) {
  const s = p.y - camY + Math.sin(p.t * 4) * 2;
  if (s < -30 || s > VH + 30) return;
  const glow = { fuel: 'rgba(255,200,40,0.25)', scrap: 'rgba(200,210,220,0.15)', wrench: 'rgba(120,230,100,0.25)', nitro: 'rgba(60,160,255,0.3)' }[p.kind];
  c.fillStyle = glow; c.beginPath(); c.arc(p.x, s, p.kind === 'scrap' ? 12 : 22, 0, 6.29); c.fill();
  if (p.kind === 'fuel') {
    c.fillStyle = '#c8281c'; rrect(c, p.x - 11, s - 14, 22, 28, 4); c.fill();
    c.fillStyle = '#e8d040'; c.fillRect(p.x - 6, s - 18, 7, 5);
    c.strokeStyle = '#7a140c'; c.lineWidth = 2; c.beginPath(); c.moveTo(p.x - 7, s - 8); c.lineTo(p.x + 7, s + 8); c.moveTo(p.x + 7, s - 8); c.lineTo(p.x - 7, s + 8); c.stroke();
  } else if (p.kind === 'scrap') {
    c.save(); c.translate(p.x, s); c.rotate(p.t * 2);
    c.fillStyle = '#a8adb2'; for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); c.fillRect(-2, -8, 4, 4); }
    c.beginPath(); c.arc(0, 0, 6, 0, 6.29); c.fill(); c.fillStyle = '#4a4e52'; c.beginPath(); c.arc(0, 0, 2.5, 0, 6.29); c.fill();
    c.restore();
  } else if (p.kind === 'wrench') {
    c.fillStyle = '#2e6a2a'; rrect(c, p.x - 13, s - 11, 26, 22, 4); c.fill();
    c.fillStyle = '#fff'; c.fillRect(p.x - 2, s - 7, 4, 14); c.fillRect(p.x - 7, s - 2, 14, 4);
  } else {
    c.fillStyle = '#2a6ad0'; rrect(c, p.x - 7, s - 15, 14, 30, 5); c.fill();
    c.fillStyle = '#d8e8ff'; c.fillRect(p.x - 4, s - 19, 8, 5);
    c.fillStyle = '#fff'; c.font = `bold 11px ${SYS}`; c.textAlign = 'center'; c.fillText('N', p.x, s + 4);
  }
}
