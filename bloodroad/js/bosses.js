'use strict';
// ===== Blood Road – bosser på vejen + spytternes syre =====
// Bossen holder sig et fast stykke foran bilen (den "kører med"), og alle dens angreb varsles, før de rammer.
// Skraldebilen og kolossen skiftes; den første kommer ved 1.200 m og så hver 1.800 m.

const BOSS_TYPES = {
  garbage:  { name: 'THE GARBAGE KING', hint: 'Change lanes when its brake lights flash!', w: 118, h: 190, hp: 1800,
              atks: ['slam', 'toss', 'slam', 'dump'] },
  colossus: { name: 'THE COLOSSUS', hint: 'Get out of the red zone before it stomps!', w: 150, h: 130, hp: 2400,
              atks: ['stomp', 'throw', 'stomp', 'roar'] },
};
const BOSS_SY = 150, BOSS_FIRST = 1200, BOSS_EVERY = 1800;
let boss = null, bossN = 0, bossKills = 0, nextBoss = BOSS_FIRST, bossFx = [], puddles = [], spits = [];

function resetBosses() { boss = null; bossN = 0; bossKills = 0; nextBoss = BOSS_FIRST; bossFx = []; puddles = []; spits = []; }
const laneOf = x => clamp(Math.round((x - ROAD_L) / LANE_W - 0.5), 0, 3);
const riotKillV = () => 300 - 25 * up('plow');

function startRoadBoss(kind = bossN % 2 ? 'colossus' : 'garbage') {
  const B = BOSS_TYPES[kind], lvl = Math.floor(bossN / 2), hp = B.hp * (1 + 0.5 * lvl);
  bossN++;
  boss = { kind, B, name: B.name, lvl, x: laneX(randi(1, 2)), tx: laneX(1), sy: -B.h - 40, y: camY - B.h, w: B.w, h: B.h,
    hp, max: hp, phase: 'enter', pt: 0, atk: 0, lane: 0, lanes: [], rcd: 0, flash: 0, t: 0, hitCar: false, act: null, zoneY: 0 };
  banner = B.name; banner2 = B.hint; bannerT = 3; sfx('roar'); shake(10);
}
// starter et angreb – varslet først, skaden kommer bagefter
function bossAttack(b, atk) {
  b.atkName = atk;
  if (atk === 'slam') {                                 // 🚛 bakker ned ad DIN bane
    b.phase = 'slamAim'; b.pt = 1.1; b.lane = laneOf(car.x); sfx('horn');
  } else if (atk === 'toss') {                          // 🗑️ kaster skrald ud foran dig
    b.phase = 'windup'; b.pt = 0.6;
    const n = Math.min(6, 3 + b.lvl);
    for (let i = 0; i < n; i++) bossFx.push({ kind: 'trash', x0: b.x, y0: b.y, x: laneX(randi(0, 3)) + rand(-20, 20), y: car.y - rand(300, 560),
      t: -i * 0.12, T: 1 });
  } else if (atk === 'dump') {                          // 🧟 tømmer en ladning zombier ud bagi
    b.phase = 'windup'; b.pt = 0.8;
    for (let i = 0; i < 8; i++) spawnZombie(i < 6 ? 'walker' : 'runner', b.x + rand(-50, 50), b.y + b.h / 2 + rand(20, 100));
    addFx('dust', b.x, b.y + b.h / 2 + 30, 40, 0.6); sfx('splat');
  } else if (atk === 'stomp') {                         // 🦶 tramper på to baner – én af dem er din
    const cl = laneOf(car.x), s = cl === 0 ? 0 : cl === 3 ? 2 : chance(0.5) ? cl - 1 : cl;
    b.phase = 'stompAim'; b.pt = 1.1; b.lanes = [s, s + 1]; b.zoneY = car.y - camY; sfx('roar');
  } else if (atk === 'throw') {                         // 🚗 løfter et bilvrag og kaster det ned i din bane
    b.phase = 'windup'; b.pt = 0.7;
    b.act = () => { for (let i = 0, n = b.lvl > 0 ? 2 : 1; i < n; i++)
      bossFx.push({ kind: 'wreck', x0: b.x, y0: b.y, x: laneX(i ? randi(0, 3) : laneOf(car.x)), y: car.y - rand(380, 460), t: -i * 0.2, T: 1 }); };
  } else if (atk === 'roar') {                          // 📢 kalder løbere ind fra siderne
    b.phase = 'windup'; b.pt = 0.5; sfx('roar'); shake(8);
    b.act = () => { for (let i = 0; i < 4; i++) spawnZombie('runner', i % 2 ? WALL_R - 16 : WALL_L + 16, car.y + rand(-160, 60)); };
  }
}
function bossRest(b) { b.phase = 'cruise'; b.pt = rand(1.6, 2.4); b.tx = laneX(randi(0, 3)); }
function overlapCar(b, pad = 6) {
  return Math.abs(car.x - b.x) < b.w / 2 + CAR_HW - pad && Math.abs(car.y - b.y) < b.h / 2 + CAR_HH - pad;
}
// bilen kører ind i bossen: med nitro gør det ondt på bossen – ellers mest på bilen
function bossCollide(b) {
  if (!overlapCar(b, 2) || b.rcd > 0 || car.dead) return;
  b.rcd = 0.8;
  if (car.boost) {
    damageBoss(b.max * 0.08); damageCar(4); car.v = 80; shake(16); sfx('crunch');
    floatText(car.x, car.y - camY - 70, 'RAMMED!', '#ffd860', 28);
  } else {
    damageCar(10 + 2 * b.lvl); car.v = Math.min(0, car.v) - 60; shake(10); sfx('crash');
    floatText(car.x, car.y - camY - 70, 'USE NITRO TO RAM IT!', '#ff8040', 18);
  }
  if (b.phase !== 'slam') car.y = Math.max(car.y, b.y + b.h / 2 + CAR_HH + 2);
}
function damageBoss(n) {
  const b = boss;
  if (!b || b.hp <= 0) return;
  b.hp -= n; b.flash = 0.08;
  if (!b.halfDrop && b.hp > 0 && b.hp < b.max / 2) {                // halvvejs: en skruenøgle falder af
    b.halfDrop = true; addPickup('wrench', b.x, b.y + b.h / 2 + 60);
    floatText(b.x, b.y - camY + b.h / 2 + 30, 'A WRENCH FELL OFF!', '#8fd0ff', 20);
  }
  if (b.hp <= 0) killRoadBoss(b);
}
function killRoadBoss(b) {
  boss = null; bossKills++; nextBoss = meters + BOSS_EVERY;
  banner = 'BOSS DOWN!'; banner2 = `${b.name} is finished · grab the loot`; bannerT = 2.6; sfx('bossdie'); shake(26);
  addFx('flash', b.x, b.y, 300, 0.4); addFx('ring', b.x, b.y, 220, 0.5);
  for (let i = 0; i < 14; i++) addFx('fire', b.x + rand(-60, 60), b.y + rand(-80, 80), rand(14, 30), rand(0.4, 0.9), rand(-80, 80), rand(-80, 80));
  if (goreOn()) {
    spray(b.x, b.y, 140, 0, -1, Math.PI, 520, 2, 300); splat(b.x, b.y, 60);
    for (let i = 0; i < 10; i++) gib(b.x, b.y, i % 3 ? 'chunk' : 'limb', rand(-420, 420), rand(-420, 420), 2.2, '#7d8a5c');
  }
  addPickup('wrench', b.x - 40, b.y); addPickup('fuel', b.x + 40, b.y); addPickup('nitro', b.x, b.y - 50);
  for (let i = 0; i < 10; i++) addPickup('scrap', b.x + rand(-90, 90), b.y + rand(-70, 70));
}

function updateRoadBoss(dt) {
  updateBossFx(dt); updateSpits(dt); updatePuddles(dt);
  if (!boss) { if (meters >= nextBoss && !car.dead) startRoadBoss(); return; }
  const b = boss;
  b.t += dt; b.pt -= dt;
  if (b.rcd > 0) b.rcd -= dt;
  if (b.flash > 0) b.flash -= dt;
  if (b.phase === 'enter') {                            // kører/går ind fra toppen
    b.sy += (BOSS_SY - b.sy) * Math.min(1, dt * 2.5);
    b.x += (b.tx - b.x) * Math.min(1, dt * 1.5);
    if (Math.abs(b.sy - BOSS_SY) < 5) bossRest(b);
  } else if (b.phase === 'cruise') {
    b.x += (b.tx - b.x) * Math.min(1, dt * 1.5);
    b.sy = BOSS_SY + Math.sin(b.t * 1.3) * 14;
    if (b.pt <= 0) bossAttack(b, b.B.atks[b.atk++ % b.B.atks.length]);
  } else if (b.phase === 'slamAim') {                   // bremselys blinker, den glider ind i din bane
    b.x += (laneX(b.lane) - b.x) * Math.min(1, dt * 6);
    if (b.pt <= 0) { b.phase = 'slam'; b.hitCar = false; sfx('horn'); }
  } else if (b.phase === 'slam') {                      // bakker ned gennem skærmen
    b.x = laneX(b.lane); b.sy += 950 * dt;
    if (!b.hitCar && !car.dead && overlapCar(b)) {
      b.hitCar = true; damageCar(22 + 4 * b.lvl); car.v *= 0.35; shake(20); sfx('crash');
      floatText(car.x, car.y - camY - 70, 'SMASHED!', '#ff3030', 30);
    }
    for (const e of zombies) if (!e.dead && Math.abs(e.x - b.x) < b.w / 2 && Math.abs(e.y - b.y) < b.h / 2) killZombie(e, 'boss');
    if (b.sy > VH + b.h) { b.sy = -b.h - 40; b.phase = 'enter'; b.tx = laneX(randi(0, 3)); }
  } else if (b.phase === 'stompAim') {
    if (b.pt <= 0) { stompLand(b); b.phase = 'windup'; b.pt = 0.6; }
  } else if (b.phase === 'windup') {
    if (b.pt <= 0) { const f = b.act; b.act = null; if (f) f(); bossRest(b); }
  }
  b.y = camY + b.sy;
  if (b.phase !== 'slam') bossCollide(b);
}
function stompZone(b) {
  const x0 = ROAD_L + LANE_W * b.lanes[0], x1 = x0 + LANE_W * 2, y = camY + b.zoneY;
  return { x0, x1, y0: y - 110, y1: y + 110 };
}
function stompLand(b) {
  const z = stompZone(b);
  if (!car.dead && car.x + CAR_HW > z.x0 && car.x - CAR_HW < z.x1 && car.y + CAR_HH > z.y0 && car.y - CAR_HH < z.y1) {
    damageCar(20 + 4 * b.lvl); car.v *= 0.5;
    floatText(car.x, car.y - camY - 70, 'STOMPED!', '#ff3030', 30);
  }
  for (const e of zombies) if (!e.dead && e.x > z.x0 && e.x < z.x1 && e.y > z.y0 && e.y < z.y1) killZombie(e, 'boss');
  for (let i = 0; i < 6; i++) addFx('dust', rand(z.x0, z.x1), rand(z.y0, z.y1), rand(20, 40), rand(0.5, 0.9));
  addFx('ring', (z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2, 160, 0.4); splat((z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2, 26);
  shake(22); sfx('stomp');
}
// ting bossen kaster: skraldesække bliver til bunker, bilvrag til forhindringer
function updateBossFx(dt) {
  for (const f of bossFx) {
    f.t += dt;
    if (f.t < f.T) continue;
    f.done = true;
    const hitCarNow = !car.dead && Math.abs(car.x - f.x) < 40 + CAR_HW && Math.abs(car.y - f.y) < 40 + CAR_HH;
    if (f.kind === 'trash') { addObstacle('crates', f.x, f.y, 56, 50); if (hitCarNow) damageCar(8); addFx('dust', f.x, f.y, 26, 0.5); sfx('wood'); }
    else { addObstacle('wreck', f.x, f.y, 46, 84); if (hitCarNow) damageCar(14); addFx('dust', f.x, f.y, 40, 0.6); addFx('ring', f.x, f.y, 70, 0.3); shake(10); sfx('crash'); }
  }
  bossFx = bossFx.filter(f => !f.done);
}

// ---------- spytteren: syreklat bues ud på vejen og bliver til en pøl ----------
function updateSpitter(e, dt) {
  e.walk += dt * 2;
  const dx = car.x - e.x, dy = car.y - e.y, d = Math.hypot(dx, dy);
  e.ang = Math.atan2(dy, dx);
  if (e.st > 0) {
    e.st -= dt;
    if (e.st <= 0) {
      const T = 0.9, tx = car.x + Math.sin(car.ang) * car.v * T * 0.8, ty = car.y - Math.cos(car.ang) * car.v * T * 0.8;   // sigter foran bilen
      spits.push({ x0: e.x, y0: e.y, x: clamp(tx, ROAD_L + 20, ROAD_R - 20), y: ty, t: 0, T });
      e.cd = rand(2.5, 3.5); sfx('spit');
    }
    return;
  }
  const s = e.y - camY;
  if (e.cd <= 0 && d < 700 && !car.dead && s > 0 && s < VH) e.st = 0.6;
}
function updateSpits(dt) {
  for (const p of spits) {
    p.t += dt;
    if (p.t < p.T) continue;
    p.done = true;
    puddles.push({ x: p.x, y: p.y, r: 46, t: 0, T: 6 });
    if (!car.dead && Math.hypot(car.x - p.x, car.y - p.y) < 44) damageCar(5);
    addFx('dust', p.x, p.y, 18, 0.3); sfx('sizzle');
  }
  spits = spits.filter(p => !p.done);
}
function updatePuddles(dt) {
  for (const p of puddles) {
    p.t += dt;
    if (!car.dead && Math.abs(car.x - p.x) < p.r + CAR_HW * 0.4 && Math.abs(car.y - p.y) < p.r * 0.7 + CAR_HH * 0.6) {
      damageCar(10 * dt); car.v *= 1 - dt * 0.8;                            // syren æder dækkene og bremser
      if (chance(dt * 12)) addFx('smoke', car.x + rand(-16, 16), car.y + rand(-20, 20), rand(8, 14), 0.5, 0, -30);
    }
  }
  puddles = puddles.filter(p => p.t < p.T && p.y - camY < VH + 120);
}

// ---------- tegning ----------
function drawPuddles(c) {
  for (const p of puddles) {
    const s = p.y - camY, fade = Math.min(1, (p.T - p.t) / 1.5);
    if (s < -80 || s > VH + 80) continue;
    c.globalAlpha = 0.75 * fade;
    c.fillStyle = '#5a8a1a'; c.beginPath(); c.ellipse(p.x, s, p.r, p.r * 0.7, 0, 0, 6.29); c.fill();
    c.fillStyle = '#9ad040';
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + p.x, k = (Math.sin(hudT * 3 + i) + 1) / 2; c.beginPath(); c.arc(p.x + Math.cos(a) * p.r * 0.5, s + Math.sin(a) * p.r * 0.35, 3 + k * 4, 0, 6.29); c.fill(); }
    c.globalAlpha = 1;
  }
}
function drawThrown(c) {
  for (const f of [...bossFx, ...spits]) {
    const k = clamp(f.t / f.T, 0, 1), ts = f.y - camY;
    const isSpit = !f.kind, R = isSpit ? 30 : f.kind === 'wreck' ? 48 : 34;
    c.fillStyle = `rgba(0,0,0,${0.15 + 0.35 * k})`; c.beginPath(); c.ellipse(f.x, ts, R * (0.4 + 0.6 * k), R * 0.7 * (0.4 + 0.6 * k), 0, 0, 6.29); c.fill();
    c.strokeStyle = isSpit ? 'rgba(150,230,60,0.7)' : 'rgba(255,60,40,0.7)'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(f.x, ts, R, R * 0.7, 0, 0, 6.29); c.stroke();
    if (f.t < 0) continue;
    const x = f.x0 + (f.x - f.x0) * k, y = f.y0 + (f.y - f.y0) * k - camY - Math.sin(k * Math.PI) * (isSpit ? 90 : 200);
    c.save(); c.translate(x, y); c.rotate(k * 7);
    if (isSpit) { c.fillStyle = '#8ad030'; c.beginPath(); c.arc(0, 0, 8, 0, 6.29); c.fill(); }
    else if (f.kind === 'trash') { c.fillStyle = '#2a2a2a'; c.beginPath(); c.arc(0, 0, 16, 0, 6.29); c.fill(); c.fillStyle = '#555'; c.fillRect(-3, -19, 6, 6); }
    else { c.fillStyle = '#6a3a2e'; c.fillRect(-23, -40, 46, 80); c.fillStyle = '#1c2a36'; c.fillRect(-18, -22, 36, 14); }
    c.restore();
  }
}
// varsler for bossens angreb (tegnes under bilen)
function drawBossWarn(c) {
  const b = boss;
  if (!b) return;
  const blink = 0.5 + 0.5 * Math.sin(hudT * 22);
  if (b.phase === 'slamAim') {                          // rød stribe ned ad banen den bakker i
    const x = laneX(b.lane), top = b.sy + b.h / 2;
    c.fillStyle = `rgba(255,30,30,${0.12 + 0.12 * blink})`; c.fillRect(x - LANE_W / 2 + 4, top, LANE_W - 8, VH - top);
    c.strokeStyle = `rgba(255,80,60,${0.5 + 0.4 * blink})`; c.lineWidth = 5; c.beginPath();
    for (let y = top + 60; y < VH; y += 90) { c.moveTo(x - 24, y - 14); c.lineTo(x, y + 6); c.lineTo(x + 24, y - 14); }
    c.stroke();
  }
  if (b.phase === 'stompAim') {                         // rød zone over to baner + skyggen af foden
    const z = stompZone(b), k = clamp(1 - b.pt / 1.1, 0, 1), s0 = z.y0 - camY;
    c.fillStyle = `rgba(255,30,30,${0.12 + 0.2 * k})`; c.fillRect(z.x0, s0, z.x1 - z.x0, z.y1 - z.y0);
    c.strokeStyle = `rgba(255,70,50,${0.6 + 0.4 * blink})`; c.lineWidth = 4; c.strokeRect(z.x0 + 2, s0 + 2, z.x1 - z.x0 - 4, z.y1 - z.y0 - 4);
    c.fillStyle = `rgba(0,0,0,${0.15 + 0.4 * k})`; c.beginPath(); c.ellipse((z.x0 + z.x1) / 2, s0 + 110, 60 + 50 * k, 70 + 30 * k, 0, 0, 6.29); c.fill();
  }
}
function drawRoadBoss(c) {
  const b = boss;
  if (!b) return;
  const s = b.y - camY, fl = b.flash > 0;
  c.save(); c.translate(b.x, s);
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(-b.w / 2 + 8, -b.h / 2 + 10, b.w, b.h);
  if (b.kind === 'garbage') {
    const W = b.w, H = b.h, braking = b.phase === 'slamAim' || b.phase === 'slam';
    c.fillStyle = '#111'; for (const [wx, wy] of [[-W / 2 - 6, -H / 2 + 30], [W / 2 - 4, -H / 2 + 30], [-W / 2 - 6, H / 2 - 70], [W / 2 - 4, H / 2 - 70], [-W / 2 - 6, H / 2 - 36], [W / 2 - 4, H / 2 - 36]]) c.fillRect(wx, wy, 10, 26);
    c.fillStyle = fl ? '#fff' : '#3e5a30'; c.fillRect(-W / 2, -H / 2 + 46, W, H - 46);              // containeren
    c.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = -H / 2 + 60; y < H / 2 - 20; y += 22) c.fillRect(-W / 2 + 6, y, W - 12, 5);
    c.fillStyle = fl ? '#fff' : '#6a7a58'; c.fillRect(-W / 2 + 6, -H / 2, W - 12, 50);              // førerhuset
    c.fillStyle = '#1c2a36'; c.fillRect(-W / 2 + 14, -H / 2 + 4, W - 28, 16);
    c.fillStyle = '#7d8a5c'; c.beginPath(); c.arc(-14, -H / 2 + 30, 10, 0, 6.29); c.fill();         // zombie-chaufføren
    c.fillStyle = '#ff2a10'; c.fillRect(-18, -H / 2 + 34, 3, 3); c.fillRect(-11, -H / 2 + 34, 3, 3);
    c.fillStyle = '#1a1a14'; c.fillRect(-W / 2 + 12, H / 2 - 26, W - 24, 22);                       // åbent bagparti
    if (b.phase === 'windup' && b.atkName === 'dump') { c.fillStyle = '#4a0a0a'; c.fillRect(-W / 2 + 14, H / 2 - 24, W - 28, 18); }
    const lit = braking && (b.phase === 'slam' || Math.sin(hudT * 24) > 0);
    c.fillStyle = lit ? '#ff2020' : '#5a1010'; c.fillRect(-W / 2 + 2, H / 2 - 10, 16, 8); c.fillRect(W / 2 - 18, H / 2 - 10, 16, 8);
    if (lit) { c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,40,40,0.35)'; c.beginPath(); c.arc(-W / 2 + 10, H / 2 - 6, 26, 0, 6.29); c.arc(W / 2 - 10, H / 2 - 6, 26, 0, 6.29); c.fill(); c.globalCompositeOperation = 'source-over'; }
    c.fillStyle = '#8a0a0a'; c.beginPath(); c.ellipse(-20, H / 2 - 40, 22, 10, 0.3, 0, 6.29); c.ellipse(26, 0, 14, 20, 0, 0, 6.29); c.fill();   // blod
    c.fillStyle = '#9a9a9a'; for (let x = -W / 2 + 8; x < W / 2 - 4; x += 14) { c.beginPath(); c.moveTo(x, H / 2); c.lineTo(x + 6, H / 2 + 12); c.lineTo(x + 12, H / 2); c.fill(); }   // pigge bagpå
  } else {
    const sw = Math.sin(b.t * 3) * 6, stomping = b.phase === 'stompAim', holding = b.phase === 'windup' && b.atkName === 'throw';
    c.strokeStyle = fl ? '#fff' : '#6f7d55'; c.lineCap = 'round'; c.lineWidth = 30;                  // arme
    c.beginPath(); c.moveTo(-58, -8); c.lineTo(-72, stomping ? -60 : 50 + sw); c.moveTo(58, -8); c.lineTo(72, holding ? -60 : 50 - sw); c.stroke();
    c.fillStyle = fl ? '#fff' : '#4a4038'; c.beginPath(); c.ellipse(0, -6, 72, 52, 0, 0, 6.29); c.fill();   // skuldre/ryg
    c.fillStyle = fl ? '#fff' : '#3a2a2a'; c.beginPath(); c.ellipse(0, 0, 56, 40, 0, 0, 6.29); c.fill();
    c.fillStyle = '#8a0a0a'; c.beginPath(); c.ellipse(-20, 6, 16, 10, 0.4, 0, 6.29); c.ellipse(24, -14, 10, 14, 0, 0, 6.29); c.fill();
    c.fillStyle = fl ? '#fff' : '#7d8a5c'; c.beginPath(); c.arc(0, 30, 28, 0, 6.29); c.fill();            // hovedet (vender mod dig)
    c.fillStyle = '#ff2a10'; c.fillRect(-12, 42, 6, 5); c.fillRect(6, 42, 6, 5);
    c.fillStyle = '#2a0808'; c.fillRect(-10, 50, 20, 5);
    if (holding) { c.fillStyle = '#6a3a2e'; c.fillRect(30, -110, 84, 46); c.fillStyle = '#1c2a36'; c.fillRect(48, -104, 18, 34); }
  }
  c.restore();
}
function drawBossBar(c) {
  const b = boss;
  if (!b) return;
  const w = 420, x = (VW - w) / 2, y = 108;
  c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(x - 3, y - 3, w + 6, 18);
  c.fillStyle = '#3a0a0a'; c.fillRect(x, y, w, 12);
  c.fillStyle = '#e04030'; c.fillRect(x, y, w * Math.max(0, b.hp / b.max), 12);
  txt(c, `👑 ${b.name}`, VW / 2, y - 8, 15, '#ffd0a0', 'center', SYS);
}
