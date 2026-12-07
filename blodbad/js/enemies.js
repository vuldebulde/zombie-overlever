'use strict';
// ===== Mutant Blodbad – mutanter, muterede dyr og Kødbjerget =====

const TYPES = {
  walker: { name: 'Mutant',      hp: 45,   sp: [48, 85],   w: 30,  h: 72,  dmg: 12, pts: 10,  mass: 1,   skins: ['#8d9c74', '#9e927c', '#7e8e68', '#a69a82', '#8f8577'] },
  hound:  { name: 'Mutant hound', hp: 30,   sp: [200, 250], w: 52,  h: 32,  dmg: 9,  pts: 12,  mass: 0.7, skins: ['#6f5b4b', '#7e6756', '#5e4a3c'] },
  crow:   { name: 'Flesh crow',   hp: 16,   sp: [170, 220], w: 34,  h: 24,  dmg: 7,  pts: 12,  mass: 0.4, skins: ['#2c2a30', '#3b3038'], fly: true },
  brute:  { name: 'Fat mutant',   hp: 280,  sp: [30, 44],   w: 60,  h: 112, dmg: 25, pts: 40,  mass: 4,   skins: ['#a08f7c', '#919e7e'] },
  boss:   { name: 'Flesh Mountain', hp: 2400, sp: [46, 46],   w: 120, h: 216, dmg: 35, pts: 500, mass: 40,  skins: ['#93736c'] },
};
let enemies = [], corpses = [];

function spawnEnemy(type, x, y = GROUND) {
  const T = TYPES[type], hpMul = 1 + (wave - 1) * 0.08;
  const e = {
    type, T, x, y, vx: 0, vy: 0, hp: T.hp * hpMul, maxHp: T.hp * hpMul, w: T.w, h: T.h,
    sc: type === 'brute' ? 1.55 : type === 'boss' ? 3 : 1, fat: type === 'brute' ? 1.9 : type === 'boss' ? 2.3 : 1,
    speed: rand(T.sp[0], T.sp[1]), dir: x < player.x ? 1 : -1, skin: pick(T.skins), onGround: false,
    shirt: pick(['#c9c4b8', '#5b5148', '#4a5560', '#6a5a4a', '#b8b2a4']), pants: pick(['#33302c', '#2d3340', '#3d2f2a', '#44403a']),
    eye: pick(['#ffe14a', '#ff3b2f', '#b6ff3b']), seed: Math.random(),
    head: true, armF: true, armB: true, legs: true, crawl: false, dying: false, headless: 0, dead: false,
    pd: { head: 0, body: 0, legs: 0 }, stumps: [], wounds: [],
    walkT: rand(0, 6), atk: 0, hitDone: false, cd: rand(0.5, 1.5), cd2: 0, hurt: 0, dropT: 0, state: 'walk', st: rand(1, 3),
  };
  enemies.push(e);
  return e;
}

// ramme (hitbox) – y er fødderne
function box(e) {
  if (e.crawl) return { l: e.x - 32, r: e.x + 32, t: e.y - 26, b: e.y };
  return { l: e.x - e.w / 2, r: e.x + e.w / 2, t: e.y - e.h, b: e.y };
}
function zoneOf(e, hx, hy) {
  const b = box(e), fy = (hy - b.t) / (b.b - b.t), fx = (hx - e.x) * e.dir / (e.w / 2);
  if (e.type === 'crow' || e.type === 'boss') return fy < 0.2 ? 'head' : 'body';
  if (e.type === 'hound') return fx > 0.4 && e.head ? 'head' : fy > 0.7 ? 'legs' : 'body';
  if (e.crawl) return fx > 0.5 && e.head ? 'head' : 'body';
  return fy < 0.22 && e.head ? 'head' : fy > 0.62 && e.legs ? 'legs' : 'body';
}
function inReach(e, r) {
  return Math.abs(player.x - e.x) < e.w / 2 + r && player.y > e.y - e.h - 10 && player.y - player.h < e.y + 5;
}
function touchesPlayer(e) {
  const b = box(e);
  return player.x + player.w / 2 > b.l && player.x - player.w / 2 < b.r && player.y > b.t && player.y - player.h < b.b;
}

// ---------- skade og lemlæstelse ----------
// et skud rammer: blod ud af såret – og måske ryger hovedet, en arm eller benene af
function hitEnemy(e, dmg, hx, hy, dx, dy, kb = 100, explosive = false, cut = false) {
  if (e.dead) return false;
  const zone = explosive ? 'body' : zoneOf(e, hx, hy);
  if (zone === 'head') dmg *= e.type === 'boss' ? 1.4 : 2.3; else if (zone === 'legs') dmg *= 0.75;
  e.hp -= dmg; e.hurt = 0.09;
  e.vx += dx * kb / e.T.mass;
  if (explosive) e.vy -= 260 / e.T.mass;
  const f = Math.min(dmg / 25, 3);
  spawnBlood(hx, hy, dx, dy, 5 + f * 7, 0.38, 160, 560 + f * 120, 60);   // udgangssår: sprøjter i skuddets retning
  spawnBlood(hx, hy, -dx, -dy, 2 + f * 2, 0.7, 60, 220, 80);             // lidt sprøjter tilbage mod dig
  addFx({ x: hx, y: hy, vx: dx * 40, vy: dy * 40 - 20, life: 0.35, max: 0.35, r: 8 + f * 5, color: 'rgba(120,0,0,0.5)', kind: 'smoke', drag: 3 });
  if (!e.T.fly && e.type !== 'hound' && !e.crawl && e.wounds.length < 12)
    e.wounds.push({ x: (hx - e.x) * e.dir / e.sc, y: (hy - e.y) / e.sc, r: rand(1.8, 3) + f * 0.8 });
  if (f > 0.9 && chance(0.3 * goreMul())) spawnGib('chunk', hx, hy, dx * rand(150, 350), -rand(100, 300), { s: rand(0.4, 0.8) });
  sfx('hit');
  if (e.dying) {                                    // hovedløs krop der stadig vakler rundt
    if (explosive || dmg > 35) { e.dead = true; gibExplode(e, dx, dy); }
    return true;
  }
  e.pd[zone] += dmg;
  if (e.type === 'walker' || e.type === 'brute' || e.type === 'hound') {
    if (zone === 'head' && e.head && (e.pd.head > e.maxHp * 0.55 || e.hp <= 0) && !(e.hp <= -e.maxHp * 0.6)) { decapitate(e, dx, dy); return true; }
    if (zone === 'body' && e.type !== 'hound' && (e.armF || e.armB) && chance(dmg / (e.maxHp * 0.9))) loseArm(e, dx);
    else if (zone === 'legs' && e.type === 'walker' && e.legs && e.pd.legs > e.maxHp * 0.5 && e.hp > 0) loseLegs(e, dx);
  }
  if (e.hp <= 0) killEnemy(e, dmg, dx, dy, explosive, cut, zone);
  return true;
}

function decapitate(e, dx, dy) {
  e.head = false;
  const hound = e.type === 'hound';
  const hx = hound ? e.x + e.dir * e.w * 0.45 : e.x + e.dir * 3 * e.sc, hy = hound ? e.y - 26 : e.y - 64 * e.sc;
  spawnGib('head', hx, hy, dx * rand(150, 380) + rand(-60, 60), -rand(280, 520), { s: e.sc, skin: e.skin, sp: hound ? 'hound' : 'walker', bleed: 2.5 });
  spawnBlood(hx, hy, 0, -1, 30, 0.6, 200, 600);
  if (chance(0.5 * goreMul())) spawnGib('eye', hx, hy, rand(-200, 200), -rand(200, 400));
  e.stumps.push({ part: 'neck', t: 2.4 });
  floatText(hx, hy - 24, 'HEADSHOT!', '#ff3030', 26);
  sfx('squish'); sfx('splat', 0.6);
  goreNear(hx, hy, 0.6);
  e.dying = true; e.headless = rand(0.6, 1.4);     // kroppen vakler videre et øjeblik uden hoved
  stats.heads++;
  registerKill(e);
}
function loseArm(e, dx) {
  const front = e.armF && (!e.armB || chance(0.6));
  if (front) e.armF = false; else e.armB = false;
  const sx = e.x + e.dir * (front ? 4 : -2) * e.sc, sy = e.y - 52 * e.sc;
  spawnGib('arm', sx, sy, dx * rand(120, 300), -rand(150, 380), { s: e.sc, skin: e.skin, bleed: 2 });
  e.stumps.push({ part: front ? 'armF' : 'armB', t: 3 });
  spawnBlood(sx, sy, dx, -0.5, 14, 0.6, 150, 450);
  stats.limbs++;
  sfx('squish');
}
function loseLegs(e, dx) {
  e.legs = false; e.crawl = true; e.speed *= 0.45;
  for (const k of [-1, 1]) spawnGib('leg', e.x + k * 6, e.y - 18, dx * rand(80, 220) + k * 60, -rand(200, 380), { s: e.sc, skin: e.skin, bleed: 2 });
  spawnBlood(e.x, e.y - 24, 0, -1, 30, 1.2, 100, 420);
  e.stumps.push({ part: 'legs', t: 3.5 });
  floatText(e.x, e.y - 80, 'LEGS OFF!', '#ff7070', 20);
  stats.limbs += 2;
  sfx('splat', 0.5);
}
function killEnemy(e, dmg, dx, dy, explosive, cut, zone) {
  registerKill(e);
  e.dead = true;
  // Kødkanonen (og af og til et meget hårdt slag) flækker mutanten over på midten
  const human = (e.type === 'walker' || e.type === 'brute') && !e.crawl;
  if (human && !explosive && zone !== 'head' && (cut || (dmg >= e.maxHp * 0.6 && chance(0.25)))) return splitInHalf(e, dx);
  const burst = explosive || e.type === 'crow' || e.type === 'boss' || dmg >= e.maxHp * 0.8 || (e.type === 'brute' && chance(0.5));
  if (burst) gibExplode(e, dx, dy); else makeCorpse(e, dx);
}

// flækket på midten: overkroppen flyver, benene bliver stående et øjeblik og vælter så
function splitInHalf(e, dx) {
  const s = e.sc, wy = e.y - 30 * s;
  stats.halves++;
  spawnGib('upper', e.x, e.y - 42 * s, dx * rand(220, 420), -rand(260, 460), { s: 1, body: e, bleed: 3, rot: 0 });
  const g = gibs[gibs.length - 1]; g.flip = 1; g.vr = dx * rand(4, 9); g.dz = rand(4, 12);
  for (let i = 0, n = Math.round(3 * goreMul()); i < n; i++)
    spawnGib('gut', e.x, wy, dx * rand(50, 200) + rand(-80, 80), -rand(100, 300), { s: rand(0.9, 1.3) * Math.sqrt(s) });
  spawnBlood(e.x, wy, 0, -1, 45, 0.5, 250, 700);
  spawnBlood(e.x, wy, dx, -0.3, 25, 0.5, 200, 600);
  e.half = 'lower'; e.legStand = true;
  e.stumps = [{ part: 'waist', t: 2.6 }];
  makeCorpse(e, dx, rand(0.5, 0.9));
  floatText(e.x, e.y - 90 * s, 'CLEAVED!', '#ff3030', 28);
  sfx('cut'); sfx('splat', 0.8); shake(6); goreNear(e.x, wy, 1.4);
}

// hele kroppen sprænger i stumper
function gibExplode(e, dx, dy) {
  e.dead = true;
  if (e.T) stats.burst++;
  const b = box(e), cx = e.x, cy = (b.t + b.b) / 2, s = e.sc || 1, m = goreMul();
  const big = e.type === 'brute' ? 2.2 : e.type === 'boss' ? 6 : 1;
  const fling = (k, x, y, o = {}) => spawnGib(k, x, y, dx * rand(80, 380) + rand(-260, 260), -rand(200, 650) * (big > 2 ? 1.3 : 1), Object.assign({ s, skin: e.skin, sp: e.type }, o));
  if (e.head) fling('head', cx, b.t + 8 * s);
  if (e.type === 'crow') { fling('wing', cx, cy); fling('wing', cx, cy); }
  else if (e.type === 'hound') { if (e.legs) for (let i = 0; i < 4; i++) fling('leg', cx, b.b - 10, { s: 0.7 }); }
  else {
    if (e.armF) fling('arm', cx, cy); if (e.armB) fling('arm', cx, cy);
    if (e.legs) { fling('leg', cx, b.b - 15 * s); fling('leg', cx, b.b - 15 * s); }
  }
  const sq = Math.sqrt(s);
  for (let i = 0, n = Math.round((4 + big * 4) * m); i < n; i++) fling('chunk', cx + rand(-10, 10) * s, cy + rand(-15, 15) * s, { s: rand(0.5, 1.1) * sq });
  for (let i = 0, n = Math.round((1 + big) * m); i < n; i++) fling('gut', cx, cy, { s: rand(0.8, 1.2) * sq });
  for (let i = 0, n = Math.round((1 + big * 0.6) * m); i < n; i++) fling('bone', cx, cy, { s: rand(0.7, 1.1) * sq });
  if (chance(0.6)) fling('eye', cx, b.t + 6 * s, { s: 1 });
  spawnBlood(cx, cy, 0, -1, 45 * big, Math.PI, 150, 750 + big * 60, 150);
  spawnBlood(cx, cy, dx, dy, 25 * big, 0.5, 300, 900);
  if (e.y >= GROUND - 2) pool(cx, GROUND + rand(4, 14), 16 * Math.sqrt(big) * s);
  addFx({ x: cx, y: cy, vx: 0, vy: 0, life: 0.5, max: 0.5, r: 30 * Math.sqrt(big) * s, color: 'rgba(110,0,0,0.6)', kind: 'smoke', drag: 1 });
  shake(4 + big * 2.5);
  sfx('splat', Math.min(1, 0.6 + big * 0.2));
  goreNear(cx, cy, big);
  if (big >= 2) hitstop(0.06);
}

// ---------- lig: falder om, bløder en pøl ud og bliver liggende ----------
// stand = sekunder liget bliver stående før det vælter (bruges til ben uden overkrop)
function makeCorpse(e, dx, stand = 0) {
  e.dead = true; e.hurt = 0;
  const side = dx >= 0 ? 1 : -1;
  e.fallSide = side;
  corpses.push({ e, ang: 0, target: (e.crawl || e.type === 'hound' || e.type === 'crow') ? 0 : side * Math.PI / 2, t: 0, stand,
    vx: stand ? 0 : e.vx * 0.4 + side * 60, vy: e.T.fly || stand ? 0 : -140, ground: false, gone: false, wet: false });
  if (corpses.length > 40) { const k = corpses.shift(); bakeCorpse(k); }
}
function bakeCorpse(k) { gctx.save(); drawCorpse(gctx, k, true); gctx.restore(); }
function updateCorpses(dt) {
  for (let i = corpses.length - 1; i >= 0; i--) {
    const k = corpses[i], e = k.e;
    if (k.gone) { corpses.splice(i, 1); continue; }
    k.t += dt;
    if (!k.ground) {
      k.vy += GRAV * dt; const y0 = e.y;
      e.x = clamp(e.x + k.vx * dt, WALL + 10, WORLD_W - WALL - 10); e.y += k.vy * dt;
      const s = landing(e.x, y0, e.y);
      if (s !== null) { e.y = s; k.ground = true; pool(e.x, s + 6, 9 * e.sc); sfx('land'); }
    }
    if (k.stand > 0) {                                                 // benene vakler lidt og vælter så
      k.stand -= dt; k.ang = Math.sin(k.t * 16) * 0.06;
      if (k.stand <= 0) e.legStand = false;
    } else k.ang += (k.target - k.ang) * Math.min(1, dt * 9);
    pumpStumps(e, dt, true);
    if (k.ground && !k.wet && k.t > 1.2) { k.wet = true; addWet(e.x, e.y + 6, (16 + 10 * Math.min(e.fat, 1.5)) * e.sc); }
    if (k.ground && k.t < 3 && chance(0.6)) {                          // pølen vokser ud under liget
      const R = (8 + k.t * 14) * e.sc * (e.type === 'boss' ? 1 : Math.min(e.fat, 1.5));
      stain(e.x + rand(-R, R), e.y + (e.y >= GROUND ? rand(3, 16) : rand(1, 6)), rand(4, 9) * e.sc, rand(1.5, 3) * e.sc, pick(BLOOD), 0.5);
    }
    if (k.t > 3.4 && k.ground) { bakeCorpse(k); corpses.splice(i, 1); }
  }
}
function drawCorpse(c, k, force) {
  const e = k.e;
  if (!force && (e.x < cam.x - 250 || e.x > cam.x + VW + 250)) return;
  c.save(); c.translate(e.x, e.y);
  if (e.type === 'hound') drawHound(c, e, true);
  else if (e.type === 'crow') drawCrow(c, e, true);
  else { c.translate(0, -7 * e.sc * Math.min(e.fat, 1.6) * Math.abs(Math.sin(k.ang))); c.rotate(k.ang); drawMutant(c, e, true); }
  c.restore();
}

// stumper sprøjter blod i takt med hjerteslag
function stumpPos(e, part) {
  if (part === 'waist') return e.legStand ? [e.x, e.y - 32 * e.sc, 0, -1] : [e.x + (e.fallSide || 1) * 28 * e.sc, e.y - 5, e.fallSide || 1, -0.3];
  if (e.dead || e.crawl) return [e.x + e.dir * 10 * e.sc, e.y - 12 * e.sc, e.dir, -0.4];
  if (e.type === 'hound') return [e.x + e.dir * e.w * 0.45, e.y - 24, e.dir, -0.6];
  if (part === 'neck') return [e.x + e.dir * 3 * e.sc, e.y - 58 * e.sc, e.dir * 0.2, -1];
  if (part === 'legs') return [e.x, e.y - 24, 0, -1];
  return [e.x + e.dir * (part === 'armF' ? 4 : -2) * e.sc, e.y - 52 * e.sc, part === 'armF' ? e.dir : -e.dir, -0.5];
}
function pumpStumps(e, dt, dead) {
  for (const s of e.stumps) {
    if (s.t <= 0) continue;
    s.t -= dt;
    const beat = Math.pow(Math.max(0, Math.sin(time * 9 + e.seed * 6)), 2);
    if (beat > 0.25 && chance(0.7)) {
      const [x, y, dx, dy] = stumpPos(e, s.part);
      spawnBlood(x, y, dx, dy, 1.5, 0.3, 150, (dead ? 260 : 480) * beat * Math.min(1, s.t + 0.3));
    }
  }
}

// ---------- AI ----------
function physics(e, dt) {
  e.vy += GRAV * dt; const y0 = e.y;
  e.x += e.vx * dt; e.y += e.vy * dt; e.dropT -= dt;
  e.onGround = false;
  if (e.vy >= 0) { const s = landing(e.x, y0, e.y, e.dropT > 0); if (s !== null) { e.y = s; e.vy = 0; e.onGround = true; } }
  e.x = clamp(e.x, WALL + e.w / 2, WORLD_W - WALL - e.w / 2);
  bloodyFeet(e, dt, e.sc);
}
function steer(e, tx, ty, sp, dt, k) {
  const a = Math.atan2(ty - e.y, tx - e.x);
  e.vx += (Math.cos(a) * sp - e.vx) * Math.min(1, dt * k); e.vy += (Math.sin(a) * sp - e.vy) * Math.min(1, dt * k);
}
function updateEnemies(dt) {
  const px = player.x, pDead = player.dead;
  for (const e of enemies) {
    if (e.dead) continue;
    e.hurt -= dt; e.cd -= dt; e.cd2 -= dt;
    const moving = e.T.fly ? 1 : Math.min(1.5, Math.abs(e.vx) / 40 + 0.15);
    e.walkT += dt * (e.type === 'hound' ? 14 : e.type === 'crow' ? 6 : 5) * (e.crawl ? 0.6 : 1) * moving;
    pumpStumps(e, dt, false);
    if (e.dying) {                                     // hovedløs: vakler frem og falder så om
      e.headless -= dt;
      e.vx = e.dir * 30 + Math.sin(e.walkT * 2) * 35;
      if (e.T.fly) { e.vy += GRAV * dt; e.x += e.vx * dt; e.y = Math.min(GROUND, e.y + e.vy * dt); } else physics(e, dt);
      if (e.headless <= 0) makeCorpse(e, e.dir);
      continue;
    }
    if (e.type === 'crow') { crowAI(e, dt); continue; }
    const dx = (pDead ? e.x + e.dir * 100 : px) - e.x, adx = Math.abs(dx);
    if (e.atk <= 0 && e.state !== 'charge') e.dir = dx > 0 ? 1 : -1;
    if (e.type === 'walker' || e.type === 'brute') {
      const target = adx > 26 && e.atk <= 0 ? Math.sign(dx) * e.speed : 0;
      e.vx += (target - e.vx) * Math.min(1, dt * 6);
      if (!e.crawl && e.onGround && player.y < e.y - 60 && adx < 170 && e.cd <= 0 && chance(dt * 1.6)) { e.vy = e.type === 'brute' ? -700 : -820; e.vx = Math.sign(dx) * e.speed * 2; e.cd = 1.2; }
      if (e.onGround && e.y < GROUND && player.y > e.y + 30 && chance(dt * 2)) e.dropT = 0.3;
      meleeAI(e, dt, e.type === 'brute' ? 46 : 30);
    } else if (e.type === 'hound') {
      if (e.onGround) {
        if (adx < 260 && adx > 50 && e.cd <= 0) {         // springer mod dig
          e.vy = player.y < e.y - 40 ? -780 : -520; e.vx = Math.sign(dx) * 520; e.cd = rand(1.2, 2); sfx('growl');
        } else e.vx += (Math.sign(dx) * e.speed - e.vx) * Math.min(1, dt * 5);
      }
      if (e.cd2 <= 0 && touchesPlayer(e) && !pDead) { hurtPlayer(e.T.dmg, e.x); e.cd2 = 0.8; e.vx = -e.dir * 250; }
    } else if (e.type === 'boss') bossAI(e, dt, dx, adx);
    physics(e, dt);
  }
  // mutanterne skubber lidt til hinanden, så de ikke står i én klump
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i]; if (a.T.fly || a.dead) continue;
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j]; if (b.T.fly || b.dead || Math.abs(a.y - b.y) > 40) continue;
      const d = b.x - a.x, min = (a.w + b.w) * 0.35;
      if (Math.abs(d) < min) { const p = (min - Math.abs(d)) * 0.25 * (d >= 0 ? 1 : -1); a.x -= p; b.x += p; }
    }
  }
  enemies = enemies.filter(e => !e.dead);
}
function meleeAI(e, dt, reach) {
  if (e.atk > 0) {
    e.atk -= dt;
    if (e.atk <= 0.15 && !e.hitDone) {
      e.hitDone = true;
      if (e.type === 'brute') { shake(6); sfx('slam'); for (let i = 0; i < 8; i++) addFx({ x: e.x + e.dir * 40, y: e.y - 4, vx: rand(-120, 120), vy: -rand(20, 90), life: 0.6, max: 0.6, r: 8, color: 'rgba(90,80,70,0.5)', kind: 'smoke', drag: 2 }); }
      if (inReach(e, reach * e.sc) && !player.dead) hurtPlayer(e.T.dmg, e.x);
    }
  } else if (inReach(e, reach * 0.9 * e.sc) && e.cd <= 0 && !player.dead) {
    e.atk = e.type === 'brute' ? 0.75 : 0.45; e.hitDone = false; e.cd = e.type === 'brute' ? 1.6 : 1.0;
    if (chance(0.4)) sfx('growl');
  }
}
function crowAI(e, dt) {
  const px = player.x, py = player.y - player.h / 2;
  e.st -= dt;
  if (e.state === 'walk') {
    steer(e, px + Math.sin(e.walkT * 0.5 + e.seed * 6) * 180, py - 170 + Math.sin(e.walkT) * 30, e.speed, dt, 3);
    if (e.st <= 0 && !player.dead) { e.state = 'dive'; e.st = 1.1; }
  } else {
    steer(e, px, py + 10, e.speed * 2.2, dt, 4);
    if (e.st <= 0) { e.state = 'walk'; e.st = rand(1.5, 3.5); }
  }
  e.x = clamp(e.x + e.vx * dt, WALL + 20, WORLD_W - WALL - 20); e.y = Math.min(GROUND - 4, e.y + e.vy * dt);
  if (Math.abs(e.vx) > 10) e.dir = e.vx > 0 ? 1 : -1;
  if (e.cd2 <= 0 && touchesPlayer(e) && !player.dead) { hurtPlayer(e.T.dmg, e.x); e.cd2 = 1; e.state = 'walk'; e.st = rand(1.5, 3); e.vy = -320; e.vx *= -0.5; }
}
function bossAI(e, dt, dx, adx) {
  e.st -= dt;
  if (e.state === 'walk') {
    e.vx += (Math.sign(dx) * e.speed - e.vx) * Math.min(1, dt * 3);
    if (e.st <= 0 && e.onGround) {
      if (chance(0.5)) { e.state = 'wind'; e.st = 0.7; sfx('growl'); }
      else { e.state = 'jump'; e.vy = -950; e.vx = clamp(dx * 0.9, -600, 600); e.st = 3; }
    }
  } else if (e.state === 'wind') {                    // stamper klar til at storme frem
    e.vx *= 0.8;
    if (e.st <= 0) { e.state = 'charge'; e.st = 1.1; e.vx = e.dir * 720; shake(6); }
  } else if (e.state === 'charge') {
    e.vx = e.dir * 720;
    if (e.st <= 0) { e.state = 'walk'; e.st = rand(2.5, 4); }
  } else if (e.state === 'jump' && e.onGround && e.vy === 0 && e.st < 2.9) {   // landede: chokbølge
    shake(22); sfx('slam'); sfx('boom');
    for (let i = 0; i < 24; i++) addFx({ x: e.x + rand(-80, 80), y: e.y - 6, vx: rand(-300, 300), vy: -rand(40, 200), life: 0.8, max: 0.8, r: 12, color: 'rgba(90,80,70,0.5)', kind: 'smoke', drag: 2 });
    if (player.onGround && Math.abs(player.x - e.x) < 320) hurtPlayer(28, e.x);
    pool(e.x, GROUND + 8, 30);
    e.state = 'walk'; e.st = rand(2.5, 4);
  }
  if (e.cd2 <= 0 && touchesPlayer(e) && !player.dead) { hurtPlayer(e.state === 'charge' ? e.T.dmg : 20, e.x); e.cd2 = 0.9; }
}

// ---------- tegning ----------
function drawEnemies(c) {
  for (const e of enemies) {
    if (e.dead || e.x < cam.x - 200 || e.x > cam.x + VW + 200) continue;
    c.save(); c.translate(e.x, e.y);
    if (e.type === 'hound') drawHound(c, e, false);
    else if (e.type === 'crow') drawCrow(c, e, false);
    else drawMutant(c, e, false);
    c.restore();
  }
}
// menneske-mutant (også fedtmutant og Kødbjerget – bare større og federe)
// part: undefined = hele kroppen, 'upper' = kun overkroppen (flyvende halvdel), 'lower' = kun benene
function drawMutant(c, e, dead, part = e.half) {
  const f = e.fat, skin = e.hurt > 0 ? '#ffd6d6' : e.skin, dark = shade(e.skin, -30);
  const sw = dead ? 0.15 : Math.sin(e.walkT) * (e.crawl ? 0.25 : 0.55);
  const boss = e.type === 'boss';
  c.save(); c.scale(e.dir * e.sc, e.sc);
  if (part === 'lower') {                                                                             // ben uden overkrop
    leg(c, -3 * f, -28, -0.05, shade(e.pants, -15), f);
    leg(c, 3 * f, -28, 0.05, e.pants, f);
    c.fillStyle = e.pants; c.fillRect(-8 * f, -35, 16 * f, 9);
    c.fillStyle = '#e8dfc8'; c.fillRect(-1.5, -41, 3, 7);                                             // rygraden stikker op
    c.fillStyle = '#7a0000'; c.beginPath(); c.ellipse(0, -35, 8.5 * f, 3.5, 0, 0, 6.28); c.fill();
    c.restore(); return;
  }
  if (e.crawl) { c.translate(-22, -8); c.rotate(1.35); c.translate(0, 28); }
  // arm-vinkler: rækker frem som en zombie – og hugger ned når den angriber
  let armA = -1.3 + sw * 0.25;
  if (e.atk > 0) armA = e.atk > 0.2 ? -2.6 : -0.5;
  if (dead) armA = -0.2;
  const showLegs = e.legs && !e.crawl && part !== 'upper';
  if (showLegs) leg(c, -3 * f, -28, -sw, shade(e.pants, -15), f);
  if (e.armB) arm(c, -3 * f, -52, armA - 0.35, dark, f);
  // overkrop
  c.fillStyle = skin; rrect(c, -9 * f, -58, 18 * f, 32, 6 * f); c.fill();
  if (f > 1) { c.beginPath(); c.ellipse(5 * f, -38, 8 * f, 13, 0, 0, 6.28); c.fill(); }          // vom
  c.fillStyle = e.shirt; c.beginPath(); c.moveTo(-9 * f, -50); c.lineTo(9 * f, -50); c.lineTo(9 * f, -34);
  c.lineTo(4 * f, -30); c.lineTo(0, -35); c.lineTo(-5 * f, -29); c.lineTo(-9 * f, -33); c.closePath(); c.fill();
  c.fillStyle = 'rgba(120,0,0,0.55)'; c.beginPath(); c.ellipse(2 * f, -42, 4 * f, 5, 0.4, 0, 6.28); c.fill();     // gammelt blod på tøjet
  c.strokeStyle = 'rgba(80,20,20,0.6)'; c.lineWidth = 1.2;                                             // blottede ribben
  for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-7 * f, -56 + i * 3); c.lineTo(-2 * f, -55 + i * 3); c.stroke(); }
  c.fillStyle = '#c8c070';                                                                             // bylder
  c.beginPath(); c.arc(-4 * f, -30, 2.2, 0, 6.28); c.arc(7 * f, -55, 1.8, 0, 6.28); c.fill();
  if (boss) {                                                                                          // knoglepigge på ryggen
    c.fillStyle = '#e2d6bc';
    for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-9 * f, -56 + i * 7); c.lineTo(-15 * f, -60 + i * 7); c.lineTo(-9 * f, -52 + i * 7); c.fill(); }
  }
  for (const w of e.wounds) {                                                                         // skudhuller med blod der løber
    c.fillStyle = '#4a0000'; c.beginPath(); c.arc(w.x, w.y, w.r, 0, 6.28); c.fill();
    c.fillStyle = '#8a0606'; c.fillRect(w.x - w.r * 0.35, w.y, w.r * 0.7, w.r * 2.5);
  }
  if (showLegs) leg(c, 3 * f, -28, sw, e.pants, f);
  if (!showLegs) { c.fillStyle = '#7a0000'; c.beginPath(); c.ellipse(0, -27, 8 * f, 4, 0, 0, 6.28); c.fill(); }
  if (part === 'upper') {                                                                             // indvolde der hænger ud
    c.strokeStyle = '#b5565a'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath();
    c.moveTo(-3 * f, -27); c.quadraticCurveTo(-6 * f, -18, -1, -16); c.quadraticCurveTo(4 * f, -14, 3 * f, -24); c.stroke();
  }
  if (e.head) drawHumanHead(c, skin, 3 + f * 1.5, -64 - (f - 1) * 2, dead, e);
  else {
    c.fillStyle = '#7a0000'; c.beginPath(); c.ellipse(2 + f, -58, 6 * Math.min(f, 1.6), 3.5, 0, 0, 6.28); c.fill();
    c.fillStyle = '#e8dfc8'; c.beginPath(); c.arc(2 + f, -59, 1.8, 0, 6.28); c.fill();
  }
  if (boss && e.head) {                                                                                // ekstra øjne
    c.fillStyle = dead ? '#333' : e.eye;
    for (const [x, y] of [[-2, -72], [9, -60], [-6, -64]]) { c.beginPath(); c.arc(x, y, 1.6, 0, 6.28); c.fill(); }
  }
  if (e.armF) arm(c, 4 * f, -52, armA, skin, f);
  else { c.fillStyle = '#7a0000'; c.beginPath(); c.arc(4 * f, -51, 3.5, 0, 6.28); c.fill(); }
  c.restore();
}
function arm(c, x, y, a, color, f) {
  c.save(); c.translate(x, y); c.rotate(a);
  const t = 1 + (f - 1) * 0.6;
  c.fillStyle = color; rrect(c, -3 * t, -2, 6 * t, 27, 3 * t); c.fill();
  c.fillStyle = '#d9d0b0';                                                                             // kløer
  for (const k of [-2, 0, 2]) { c.beginPath(); c.moveTo(k * t, 24); c.lineTo(k * t + 1, 31); c.lineTo(k * t + 2, 24); c.fill(); }
  c.restore();
}
function leg(c, x, y, a, color, f) {
  c.save(); c.translate(x, y); c.rotate(a);
  const t = 1 + (f - 1) * 0.5;
  c.fillStyle = color; rrect(c, -3.5 * t, 0, 7 * t, 28, 3); c.fill();
  c.fillStyle = '#1e1a17'; c.fillRect(-3.5 * t, 24, 11 * t, 5);
  c.restore();
}
function drawHumanHead(c, skin, x, y, dead, e) {
  c.fillStyle = skin; c.beginPath(); c.arc(x, y, 9, 0, 6.28); c.fill();
  c.beginPath(); c.arc(x - 5, y - 6, 5.5, 0, 6.28); c.fill();                                          // muteret bule
  c.fillStyle = 'rgba(60,0,20,0.3)'; c.beginPath(); c.arc(x - 4, y - 6, 2.2, 0, 6.28); c.fill();
  c.fillStyle = '#2a0505'; c.beginPath(); c.ellipse(x + 6, y + 4, 4, 3, 0.3, 0, 6.28); c.fill();     // åben kæbe
  c.fillStyle = '#e6dcc0'; c.fillRect(x + 4, y + 1.5, 1.5, 2); c.fillRect(x + 6.5, y + 2, 1.5, 2);
  c.fillStyle = '#7a0000'; c.fillRect(x + 6, y + 6, 1.4, 4);                                         // blodigt savl
  c.fillStyle = dead ? '#ddd' : (e ? e.eye : '#ffe14a'); c.beginPath(); c.arc(x + 4.5, y - 2.5, 2.2, 0, 6.28); c.fill();
  if (dead) { c.fillStyle = '#300'; c.beginPath(); c.arc(x + 4.5, y - 2.5, 0.9, 0, 6.28); c.fill(); }
}
function drawHound(c, e, dead) {
  const skin = e.hurt > 0 ? '#ffd6d6' : e.skin, t = e.walkT;
  c.save(); c.scale(e.dir, 1);
  if (dead) { c.translate(0, -4); c.rotate(0.08); }
  const legs = [[-16, 0, 1], [-10, Math.PI, 0], [12, Math.PI * 0.5, 1], [18, Math.PI * 1.5, 0]];
  for (const [lx, ph, back] of legs) {
    const a = dead ? (lx < 0 ? 1.3 : -1.3) : Math.sin(t + ph) * 0.7;
    c.save(); c.translate(lx, dead ? -8 : -16); c.rotate(a);
    c.fillStyle = back ? shade(e.skin, -30) : skin; c.fillRect(-2.5, 0, 5, 17); c.restore();
  }
  c.fillStyle = skin; c.beginPath(); c.ellipse(0, dead ? -13 : -21, 24, 10, 0, 0, 6.28); c.fill();
  const by = dead ? 8 : 0;
  c.fillStyle = '#9a2a2a'; c.beginPath(); c.ellipse(-6, -24 + by, 7, 4, 0.2, 0, 6.28); c.fill();     // flået hud
  c.fillStyle = '#d9cfb5';                                                                             // rygrad der stikker ud
  for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-16 + i * 7, -29 + by); c.lineTo(-13 + i * 7, -36 + (i % 2) * 2 + by); c.lineTo(-10 + i * 7, -29 + by); c.fill(); }
  c.strokeStyle = skin; c.lineWidth = 3; c.beginPath(); c.moveTo(-22, -24 + by); c.quadraticCurveTo(-34, -30 + Math.sin(t * 2) * 5 + by, -38, -22 + by); c.stroke();
  if (e.head) { c.save(); c.translate(24, -26 + by); if (dead) c.rotate(0.4); drawHoundHead(c, skin, dead, e); c.restore(); }
  else { c.fillStyle = '#7a0000'; c.beginPath(); c.ellipse(23, -22 + by, 4, 7, 0, 0, 6.28); c.fill(); }
  c.restore();
}
function drawHoundHead(c, skin, dead, e) {
  c.fillStyle = skin; c.beginPath(); c.ellipse(4, 0, 11, 7, 0.15, 0, 6.28); c.fill();
  c.beginPath(); c.moveTo(8, 1); c.lineTo(20, 4); c.lineTo(18, 9); c.lineTo(6, 7); c.fill();
  c.fillStyle = '#3a0606'; c.beginPath(); c.moveTo(8, 2); c.lineTo(21, 3); c.lineTo(9, 7); c.fill();
  c.fillStyle = '#eee5cc';
  for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(10 + i * 3, 2); c.lineTo(11.5 + i * 3, 5); c.lineTo(13 + i * 3, 2); c.fill(); }
  c.fillStyle = shade(skin.startsWith('#') ? skin : '#6f5b4b', -30); c.beginPath(); c.moveTo(-3, -5); c.lineTo(-6, -14); c.lineTo(2, -6); c.fill();
  c.fillStyle = dead ? '#ccc' : (e ? e.eye : '#ff3b2f');                                              // tre øjne
  for (const [x, y] of [[6, -3], [10, -2], [3, -1]]) { c.beginPath(); c.arc(x, y, 1.5, 0, 6.28); c.fill(); }
}
function drawCrow(c, e, dead) {
  const skin = e.hurt > 0 ? '#ffd6d6' : e.skin, flap = dead ? 1.2 : Math.sin(e.walkT * 3);
  c.save(); c.scale(e.dir, 1); c.translate(0, dead ? -6 : -12);
  wing(c, -2, -2, -0.4 - flap * 0.9, shade(e.skin, -20));
  c.fillStyle = skin; c.beginPath(); c.ellipse(0, 0, 14, 8, 0, 0, 6.28); c.fill();
  c.fillStyle = '#c47a7a'; c.beginPath(); c.ellipse(-4, 3, 6, 3.5, 0, 0, 6.28); c.fill();             // nøgen hud
  c.fillStyle = skin; c.beginPath(); c.moveTo(-12, -2); c.lineTo(-22, -6); c.lineTo(-20, 3); c.fill();
  if (e.head) {
    c.beginPath(); c.arc(13, -4, 6, 0, 6.28); c.fill();
    c.fillStyle = '#d8c47a'; c.beginPath(); c.moveTo(18, -6); c.lineTo(27, -2); c.lineTo(18, -1); c.fill();
    c.fillStyle = dead ? '#ccc' : e.eye; c.beginPath(); c.arc(15, -6, 1.6, 0, 6.28); c.fill();
  } else { c.fillStyle = '#7a0000'; c.beginPath(); c.arc(12, -3, 3.5, 0, 6.28); c.fill(); }
  wing(c, 2, -3, -0.2 - flap, skin);
  c.restore();
}
function wing(c, x, y, a, col) {
  c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(-10, -24); c.lineTo(-4, -20); c.lineTo(-2, -26); c.lineTo(4, -18); c.lineTo(6, 0); c.closePath(); c.fill();
  c.restore();
}
