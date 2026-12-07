'use strict';
// ===== Udbrud – mutanterne =====
// De følger "flow field"-kortet hen mod bunkeren. Står der en mur i vejen på den billigste rute, hugger de sig igennem.
// Ser de spilleren tæt på (og ingen mur er i vejen), går de efter spilleren i stedet.

const MOB = {
  walker:  { hp: 60,   sp: 62,  r: 13, dmg: 12, bdps: 22,  aggro: 240, scrap: [0, 2],   skin: ['#7d8a5c', '#8b7a6a', '#6f7f6a', '#9a8070'], sc: 1 },
  hound:   { hp: 32,   sp: 150, r: 10, dmg: 8,  bdps: 12,  aggro: 430, scrap: [0, 1],   skin: ['#6b4a3a', '#5a4a40', '#7a5a48'], sc: 0.9 },
  spitter: { hp: 55,   sp: 52,  r: 14, dmg: 10, bdps: 14,  aggro: 330, scrap: [1, 3],   skin: ['#8a9a4a', '#7c8c3c'], sc: 1.05 },
  digger:  { hp: 85,   sp: 70,  r: 13, dmg: 14, bdps: 30,  aggro: 200, scrap: [1, 3],   skin: ['#6a5a48', '#5e5040'], sc: 1 },
  brute:   { hp: 420,  sp: 40,  r: 22, dmg: 28, bdps: 95,  aggro: 230, scrap: [4, 7],   skin: ['#9a7a6a', '#8a6a5c'], sc: 1.7 },
  boss:    { hp: 2600, sp: 31,  r: 40, dmg: 40, bdps: 300, aggro: 280, scrap: [50, 60], skin: ['#b07a70'], sc: 3 },
};
const SHIRTS = ['#3d4a5c', '#5c3d3d', '#4a4a3a', '#2f3b33', '#5a5048', '#6b6b70', '#43384f'];
let mobs = [], corpses = [], spits = [], acids = [];
let bossRef = null;

// ---------- spatialt net, så kugler og skub kun tjekker mutanter i nærheden ----------
const HC = 80, HN = Math.ceil(WORLD / HC);
const hcells = Array.from({ length: HN * HN }, () => []);
const hkey = (x, y) => clamp(Math.floor(y / HC), 0, HN - 1) * HN + clamp(Math.floor(x / HC), 0, HN - 1);
function rebuildHash() {
  for (const a of hcells) a.length = 0;
  for (const m of mobs) if (!m.dead && !m.under) hcells[hkey(m.x, m.y)].push(m);
}
function eachNear(x, y, fn) {
  const cx = clamp(Math.floor(x / HC), 0, HN - 1), cy = clamp(Math.floor(y / HC), 0, HN - 1);
  for (let gy = Math.max(0, cy - 1); gy <= Math.min(HN - 1, cy + 1); gy++)
    for (let gx = Math.max(0, cx - 1); gx <= Math.min(HN - 1, cx + 1); gx++)
      for (const m of hcells[gy * HN + gx]) if (fn(m) === true) return true;
  return false;
}
function mobAt(x, y, pad = 0) {
  let hit = null;
  eachNear(x, y, m => { if (!m.dead && hyp(m.x - x, m.y - y) < m.r + pad) { hit = m; return true; } });
  return hit;
}

function resetMobs() { mobs = []; corpses = []; spits = []; acids = []; bossRef = null; }
function spawnMob(kind, x, y, lvl = 1) {
  const d = MOB[kind], hm = (1 + (lvl - 1) * 0.13) * (mode.hpMul ?? 1);
  const m = {
    kind, d, lvl, x, y, vx: 0, vy: 0, hp: d.hp * hm, maxHp: d.hp * hm, r: d.r,
    sp: d.sp * Math.min(1.35, 1 + (lvl - 1) * 0.025) * rand(0.9, 1.12) * (mode.spMul ?? 1), pow: mode.dmgMul ?? 1, ang: Math.atan2(BY - y, BX - x),
    walk: rand(0, 6), atkT: rand(0, 0.5), swing: 0, slowT: 0, hitT: 0, seeT: 0, sees: false,
    armL: true, armR: true, head: true, dead: false, under: kind === 'digger', stumps: [],
    cell: -1, next: null, nextT: 0, feet: 0, stuckT: 0, lx: x, ly: y, nudge: 0, nang: 0, forceB: null,
    skin: pick(d.skin), shirt: pick(SHIRTS), pants: pick(['#2d2a26', '#3a3530', '#24303a']), hair: pick(['#2a1e14', '#3b3226', '#141210', '#5a4a3a']),
    tumors: Array.from({ length: randi(1, 4) }, () => ({ x: rand(-6, 4), y: rand(-11, 11), r: rand(2, 4.5), c: pick(['#c9897a', '#b5706a', '#d8a090', '#a8b060']) })),
    rips: Array.from({ length: randi(1, 3) }, () => ({ x: rand(-6, 4), y: rand(-9, 9), r: rand(2, 4), a: rand(0, 3) })),
    growlT: rand(2, 9), spitT: rand(1.5, 3), birthT: 7, digT: 0, day: false,
  };
  if (kind === 'boss') {
    if (!bossRef || bossRef.dead) bossRef = m;
    // Kødbjerg-jagt: de første Kødbjerge er mindre, og de vokser nat for nat
    if (mode.bossHunt) { const k = Math.min(1.2, 0.4 + 0.1 * (lvl - 1)); m.hp *= k; m.maxHp *= k; m.pow *= Math.min(1, 0.5 + 0.06 * (lvl - 1)); m.birthT = 10; }
    m.tumors = Array.from({ length: 14 }, () => ({ a: rand(0, 6.28), d: rand(0.2, 0.85), r: rand(4, 11), c: pick(['#c9897a', '#8a3a3a', '#d8a090', '#a05050']) }));
  }
  mobs.push(m);
  return m;
}

// ---------- opdatering ----------
function updateMobs(dt) {
  rebuildHash();
  for (const m of mobs) {
    if (m.dead) continue;
    m.hitT -= dt; m.slowT -= dt; m.atkT -= dt; m.swing -= dt;
    bleedStumps(m, dt);
    if (m.under) { updateDigger(m, dt); continue; }
    if ((m.growlT -= dt) <= 0) { m.growlT = rand(4, 10); if (hyp(player.x - m.x, player.y - m.y) < 520) sfx('growl'); }

    // kan den se spilleren?
    const pdx = player.x - m.x, pdy = player.y - m.y, pd = hyp(pdx, pdy);
    if ((m.seeT -= dt) <= 0) { m.seeT = 0.2; m.sees = !player.dead && pd < m.d.aggro && (pd < 50 || losClear(m.x, m.y, player.x, player.y)); }

    let tx = BX, ty = BY, atkB = null, chase = false;
    if (m.forceB && (m.forceB.hp <= 0 || (m.forceT -= dt) <= 0)) m.forceB = null;
    if (m.forceB) { atkB = m.forceB; tx = atkB.x; ty = atkB.y; }
    else if (m.sees) { tx = player.x; ty = player.y; chase = true; }
    else {
      const cell = idx(toCell(m.x), toCell(m.y));
      if (cell !== m.cell || (m.nextT -= dt) <= 0) { m.cell = cell; m.next = nextCell(m.x, m.y); m.nextT = 0.4; }
      if (m.next !== null) {
        tx = (m.next % GW) * TILE + TILE / 2; ty = ((m.next / GW) | 0) * TILE + TILE / 2;
        const nb = grid[m.next];
        if (nb && nb.def.solid && hyp(tx - m.x, ty - m.y) < TILE / 2 + m.r + 12) atkB = nb;
      }
    }

    // spytteren står stille og spytter syre efter dig
    if (m.kind === 'spitter' && m.sees && pd < 300 && pd > 70) {
      chase = false; m.ang = Math.atan2(pdy, pdx);
      if ((m.spitT -= dt) <= 0) { m.spitT = rand(2, 2.8); spit(m, player.x + player.vx * 0.4, player.y + player.vy * 0.4); }
      tx = m.x; ty = m.y;
    }

    // bevægelse
    let wx = 0, wy = 0;
    if (atkB) {
      m.ang = Math.atan2(atkB.y - m.y, atkB.x - m.x);
      if (m.atkT <= 0) { m.atkT = m.kind === 'boss' ? 1.1 : 0.55; m.swing = 0.25; if (m.kind === 'brute' || m.kind === 'boss') shake(m.kind === 'boss' ? 4 : 1.5); }
      if (m.kind === 'boss') { for (const b of buildings.concat([bunker])) if (b.def.solid && hyp(b.x - m.x, b.y - m.y) < m.r + (b === bunker ? 110 : 34)) damageBuilding(b, m.d.bdps * dt * m.pow); }
      else damageBuilding(atkB, m.d.bdps * dt * (m.day ? 0.6 : 1) * m.pow);
      if (atkB === bunker && chance(dt * 2)) { bunker.blood = Math.min(1, bunker.blood + 0.02); smearBuilding(bunker, m.x + Math.cos(m.ang) * m.r, m.y + Math.sin(m.ang) * m.r); }
    } else {
      const dx = tx - m.x, dy = ty - m.y, d = hyp(dx, dy) || 1;
      let sp = m.sp * (m.slowT > 0 ? 0.45 : 1) * (m.day ? 0.75 : 1);
      if (m.nudge > 0) { m.nudge -= dt; wx = Math.cos(m.nang) * sp; wy = Math.sin(m.nang) * sp; }
      else if (d > 2) { wx = dx / d * sp; wy = dy / d * sp; m.ang = Math.atan2(dy, dx); }
      if (chase && pd < m.r + player.r + 8) {
        wx = wy = 0;
        if (m.atkT <= 0) { m.atkT = m.kind === 'hound' ? 0.6 : m.kind === 'boss' ? 1.3 : 0.9; m.swing = 0.25; hurtPlayer(m.d.dmg * (1 + (m.lvl - 1) * 0.05) * m.pow, m.x, m.y); }
      }
    }
    const k = Math.min(1, dt * 8);
    m.vx += (wx - m.vx) * k; m.vy += (wy - m.vy) * k;
    m.x += m.vx * dt; m.y += m.vy * dt;
    m.walk += hyp(m.vx, m.vy) * dt * 0.11;

    // skub væk fra andre mutanter og spilleren
    eachNear(m.x, m.y, o => {
      if (o === m || o.dead) return;
      const dx = m.x - o.x, dy = m.y - o.y, d = hyp(dx, dy), min = m.r + o.r - 2;
      if (d < min && d > 0.01) { const push = (min - d) * (o.kind === 'boss' ? 0.9 : 0.5); m.x += dx / d * push; m.y += dy / d * push; }
    });
    if (!player.dead) {
      const dx = m.x - player.x, dy = m.y - player.y, d = hyp(dx, dy), min = m.r + player.r;
      if (d < min && d > 0.01) { m.x += dx / d * (min - d); m.y += dy / d * (min - d); }
    }
    // vejfindingen regner med 1-felts huller, så store mutanter "klemmer" sig sammen til 17 px mod murene
    if (m.climbT > 0) m.climbT -= dt;
    collideGrid(m, Math.min(m.r, 17), false, m.climbT > 0);

    // sidder den fast? så slår den løs på den nærmeste mur, ellers prøver den en anden retning,
    // og sidder den stadig fast, kravler den over klipperne (så en nat aldrig hænger på én mutant)
    if ((m.stuckT += dt) > 1.2) {
      if (!atkB && hyp(m.x - m.lx, m.y - m.ly) < 10 && !(chase && pd < m.r + player.r + 10)) {
        let best = null, bd = m.r + 32;
        for (const b of buildings) if (b.def.solid) { const d = hyp(b.x - m.x, b.y - m.y); if (d < bd) { bd = d; best = b; } }
        if (!best && hyp(BX - m.x, BY - m.y) < m.r + 120) best = bunker;
        if (best) { m.forceB = best; m.forceT = 3; m.stuckN = 0; }
        else if ((m.stuckN = (m.stuckN || 0) + 1) >= 3) { m.climbT = 2; m.stuckN = 0; }
        else { m.nudge = 0.5; m.nang = rand(0, 6.28); }
      } else m.stuckN = 0;
      m.stuckT = 0; m.lx = m.x; m.ly = m.y;
    }

    // fælder på feltet den står på
    const ci = idx(toCell(m.x), toCell(m.y)), tb = grid[ci];
    if (tb && !tb.def.solid) trapEffect(m, tb, dt);
    if (!m.dead) bloodyFeet(m, dt, m.d.sc);

    // Kødbjerget føder nye mutanter
    if (m.kind === 'boss' && !m.dead && (m.birthT -= dt) <= 0) {
      m.birthT = mode.bossHunt ? 10 : 7;
      for (let i = 0; i < 2; i++) { const a = rand(0, 6.28); spawnMob(chance(0.3) ? 'hound' : 'walker', m.x + Math.cos(a) * 30, m.y + Math.sin(a) * 30, m.lvl); }
      spawnBlood(m.x, m.y, 40, 0, 0, 30, 1, 60, 260, 300); pool(m.x, m.y, 30); sfx('splat');
      floatText(m.x, m.y - 60, 'IT SPAWNS!', '#ff5050', 22);
    }
  }
  mobs = mobs.filter(m => !m.dead);
  updateSpits(dt);
}

// graveren bevæger sig under jorden lige mod bunkeren og dukker op inde bag murene
function updateDigger(m, dt) {
  const dx = BX - m.x, dy = BY - m.y, d = hyp(dx, dy) || 1;
  m.ang = Math.atan2(dy, dx);
  m.vx = dx / d * m.sp * 1.15; m.vy = dy / d * m.sp * 1.15;
  m.x += m.vx * dt; m.y += m.vy * dt; m.walk += dt * 8;
  if ((m.digT -= dt) <= 0) {
    m.digT = 0.07;
    addFx({ x: m.x + rand(-8, 8), y: m.y + rand(-8, 8), vx: rand(-40, 40), vy: rand(-40, 40), life: 0.5, max: 0.5, r: rand(2, 4), color: pick(['#5a4a32', '#3a2f1e', '#6b5a40']), kind: 'dirt', drag: 4 });
    stain(m.x + rand(-4, 4), m.y + rand(-4, 4), rand(4, 7), rand(3, 5), '#3a2f1e', 0.18);
    if (hyp(player.x - m.x, player.y - m.y) < 400) sfx('dig');
  }
  if (d < 130 || (!player.dead && hyp(player.x - m.x, player.y - m.y) < 40)) emerge(m);
}
function emerge(m) {
  m.under = false; m.forceB = null;
  // ligger feltet inde i en mur, så kravl ud til det nærmeste frie felt væk fra bunkeren
  for (let k = 0; k < 6 && solidAt(idx(toCell(m.x), toCell(m.y))); k++) { m.x -= Math.cos(m.ang) * TILE * 0.6; m.y -= Math.sin(m.ang) * TILE * 0.6; }
  collideGrid(m, m.r, false);
  for (let i = 0; i < 24; i++) addFx({ x: m.x, y: m.y, vx: rand(-220, 220), vy: rand(-220, 220), life: rand(0.4, 0.8), max: 0.8, r: rand(3, 6), color: pick(['#5a4a32', '#3a2f1e', '#6b5a40']), kind: 'dirt', drag: 4 });
  stain(m.x, m.y, 18, 14, '#2e2416', 0.6);
  sfx('dig'); sfx('growl'); shake(3);
  floatText(m.x, m.y - 30, 'DIGGER!', '#e8a33a', 18);
}

function bleedStumps(m, dt) {
  for (const s of m.stumps) {
    if (s.t <= 0) continue;
    s.t -= dt;
    if ((s.p = (s.p || 0) - dt) <= 0) {
      s.p = 0.3;
      const a = m.ang + s.side * 1.57, sc = m.d.sc;
      spawnBlood(m.x + Math.cos(a) * 10 * sc, m.y + Math.sin(a) * 10 * sc, 4, Math.cos(a), Math.sin(a), 18, 0.25, 40, 160, 120);
    }
  }
}

// ---------- syrespyt ----------
function spit(m, tx, ty) {
  const d = hyp(tx - m.x, ty - m.y), t = clamp(d / 330, 0.35, 1.1);
  spits.push({ x: m.x, y: m.y, z: 18, vx: (tx - m.x) / t, vy: (ty - m.y) / t, vz: ZG * t / 2 - 18 / t, t });
  sfx('spit');
}
function updateSpits(dt) {
  let keep = 0;
  for (const s of spits) {
    s.vz -= ZG * dt; s.z += s.vz * dt; s.x += s.vx * dt; s.y += s.vy * dt;
    if (chance(0.5)) addFx({ x: s.x, y: s.y - s.z * 0.8, vx: 0, vy: 0, life: 0.3, max: 0.3, r: 3, color: '#a8d030', kind: 'dirt' });
    if (s.z > 0) { spits[keep++] = s; continue; }
    acids.push({ x: s.x, y: s.y, r: 30, t: 7, max: 7 });
    splat(s.x, s.y, 10, s.vx, s.vy, ACID);
    sfx('acid');
    if (!player.dead && hyp(player.x - s.x, player.y - s.y) < 34) hurtPlayer(14, s.x, s.y);
    const b = grid[idx(clamp(toCell(s.x), 0, GW - 1), clamp(toCell(s.y), 0, GH - 1))];
    if (b) damageBuilding(b, 25);
  }
  spits.length = keep;
  for (const a of acids) {
    a.t -= dt;
    const x0 = toCell(a.x - a.r), x1 = toCell(a.x + a.r), y0 = toCell(a.y - a.r), y1 = toCell(a.y + a.r);
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
      if (!inMap(gx, gy)) continue;
      const b = grid[idx(gx, gy)];
      if (b && b !== bunker) damageBuilding(b, 9 * dt); else if (b === bunker) damageBuilding(b, 4 * dt);
    }
    if (!player.dead && hyp(player.x - a.x, player.y - a.y) < a.r) { player.acidT = 0.2; hurtPlayer(11 * dt, a.x, a.y, true); }
  }
  acids = acids.filter(a => a.t > 0);
}

// ---------- skade og død ----------
const HUMAN = { walker: 1, spitter: 1, digger: 1, brute: 1 };
function hitMob(m, dmg, hx, hy, dx, dy, kb = 80, cause = 'bullet') {
  if (m.dead || m.under) return;
  m.hp -= dmg; m.hitT = 0.08;
  const l = hyp(dx, dy) || 1; dx /= l; dy /= l;
  if (m.kind !== 'boss') { const k = m.kind === 'brute' ? 0.3 : 1; m.vx += dx * kb * k; m.vy += dy * kb * k; }
  if (dmg >= 3) {
    spawnBlood(hx, hy, Math.min(16, 2 + dmg * 0.35), dx, dy, 16, 0.16, 90, 400, 130);     // ud på den anden side
    spawnBlood(hx, hy, 2, -dx, -dy, 16, 0.3, 40, 160, 90);
    if (dmg >= 5) sfx('hit');
  } else if (dmg > 0) spawnBlood(m.x, m.y, dmg * 0.5, 0, 0, 10, 1, 20, 120, 120);
  // et skud kan rive en arm af
  if (HUMAN[m.kind] && m.hp > 0 && dmg >= 12 && cause !== 'saw' && chance(0.12 * goreMul())) loseArm(m, dx, dy);
  if (m.hp <= 0) killMob(m, dmg, dx, dy, cause);
}
function loseArm(m, dx, dy) {
  const side = m.armL && m.armR ? (chance(0.5) ? -1 : 1) : m.armL ? -1 : m.armR ? 1 : 0;
  if (!side) return;
  if (side < 0) m.armL = false; else m.armR = false;
  const a = m.ang + side * 1.57, sc = m.d.sc, x = m.x + Math.cos(a) * 10 * sc, y = m.y + Math.sin(a) * 10 * sc;
  spawnGib('arm', x, y, 20, dx * rand(120, 260) + Math.cos(a) * 80, dy * rand(120, 260) + Math.sin(a) * 80, rand(150, 330), { s: sc, skin: m.skin });
  spawnBlood(x, y, 14, Math.cos(a), Math.sin(a), 18, 0.3, 80, 300, 200);
  m.stumps.push({ side, t: 4 });
  stats.limbs++; sfx('squish');
}
function killMob(m, dmg, dx, dy, cause) {
  if (m.dead) return;
  m.dead = true; stats.kills++;
  dropScrap(m.x, m.y, Math.round(randi(m.d.scrap[0], m.d.scrap[1]) * (mode.killScrap ?? 1)));
  if (m.kind === 'boss') { bossDeath(m); return; }
  if (m.kind === 'spitter') {                                      // sækken på ryggen springer: syre overalt
    spawnBlood(m.x, m.y, 26, 0, 0, 18, 1, 60, 260, 260, ACID);
    acids.push({ x: m.x, y: m.y, r: 36, t: 5, max: 5 }); splat(m.x, m.y, 16, 0, 0, ACID); sfx('acid');
  }
  const near = hyp(player.x - m.x, player.y - m.y) < 170;
  if (cause === 'saw') { shred(m); return; }
  if (cause === 'explosion' || (cause === 'shotgun' && dmg > m.maxHp * 0.45 && chance(0.55)) || (m.kind === 'hound' && cause === 'shotgun' && chance(0.6))) {
    burst(m, dx, dy); if (near) screenBlood(4); return;
  }
  const decap = HUMAN[m.kind] && (cause === 'bullet' || cause === 'shotgun') && chance(0.32 * Math.min(1.4, goreMul()));
  if (decap) {
    m.head = false; stats.heads++;
    const hx = m.x + Math.cos(m.ang) * 3, hy = m.y + Math.sin(m.ang) * 3;
    spawnGib('head', hx, hy, 26, dx * rand(160, 320), dy * rand(160, 320), rand(250, 420), { s: m.d.sc, skin: m.skin });
    spawnBlood(hx, hy, 30, dx, dy, 26, 0.25, 100, 420, 340);
    floatText(m.x, m.y - 26, 'HEAD OFF!', '#ff4040', 16);
    sfx('squish'); if (near) screenBlood(2);
  } else sfx('squish', 0.7);
  makeCorpse(m, dx, dy, rand(70, 170) + dmg * 2);
}
function burst(m, dx, dy) {
  const sc = m.d.sc, g = goreMul(), o = { s: sc, skin: m.skin };
  const fly = (kind, n, s0, s1, oo = o) => { for (let i = 0; i < n; i++) { const a = rand(0, 6.28), s = rand(s0, s1); spawnGib(kind, m.x, m.y, 16, Math.cos(a) * s + dx * 120, Math.sin(a) * s + dy * 120, rand(200, 520), oo); } };
  if (m.kind === 'hound') { fly('head', 1, 100, 260); fly('leg', 3, 100, 300, { s: 0.7, skin: m.skin }); }
  else {
    if (m.head) { fly('head', 1, 120, 300); stats.heads++; }
    fly('arm', (m.armL ? 1 : 0) + (m.armR ? 1 : 0), 120, 320); fly('leg', 2, 100, 300);
    if (chance(0.5)) fly('torso', 1, 40, 140); fly('jaw', chance(0.4) ? 1 : 0, 100, 260);
    stats.limbs += 2;
  }
  fly('gut', Math.round(2 * g * sc), 60, 220); fly('chunk', Math.round(7 * g * sc), 80, 380, { s: rand(0.7, 1.2) * sc });
  fly('bone', Math.round(1.5 * g), 100, 320, { s: 0.9 }); fly('eye', chance(0.6) ? 2 : 0, 80, 300, { s: 1 });
  spawnBlood(m.x, m.y, 45 * sc, 0, 0, 18, 1, 60, 420, 380);
  splat(m.x, m.y, 14 * sc, dx, dy); pool(m.x, m.y, 18 * sc);
  stats.burst++; sfx('splat'); shake(2);
}
function shred(m) {                                                // savklingen hakker den til fars
  const g = goreMul(), sc = m.d.sc;
  for (let i = 0; i < Math.round(14 * g * sc); i++) { const a = rand(0, 6.28), s = rand(80, 340); spawnGib('chunk', m.x, m.y, 8, Math.cos(a) * s, Math.sin(a) * s, rand(100, 300), { s: rand(0.5, 1) * sc }); }
  for (let i = 0; i < 2; i++) { const a = rand(0, 6.28); spawnGib(chance(0.5) ? 'gut' : 'bone', m.x, m.y, 8, Math.cos(a) * 160, Math.sin(a) * 160, rand(150, 300), { s: sc }); }
  if (m.head && chance(0.5)) spawnGib('head', m.x, m.y, 10, rand(-200, 200), rand(-200, 200), 300, { s: sc, skin: m.skin });
  spawnBlood(m.x, m.y, 55 * sc, 0, 0, 8, 1, 120, 520, 180);
  splat(m.x, m.y, 16 * sc); pool(m.x, m.y, 22 * sc);
  stats.shredded++; sfx('splat'); sfx('saw');
  floatText(m.x, m.y - 24, 'SHREDDED!', '#ff5050', 16);
}
function bossDeath(m) {
  const g = goreMul();
  for (let i = 0; i < Math.round(45 * g); i++) { const a = rand(0, 6.28), s = rand(80, 520); spawnGib(chance(0.15) ? 'gut' : chance(0.12) ? 'bone' : chance(0.06) ? 'eye' : 'chunk', m.x, m.y, 30, Math.cos(a) * s, Math.sin(a) * s, rand(200, 700), { s: rand(1, 2.2), skin: m.skin }); }
  for (let i = 0; i < 4; i++) { const a = rand(0, 6.28); spawnGib('arm', m.x, m.y, 30, Math.cos(a) * 300, Math.sin(a) * 300, 500, { s: 2, skin: m.skin }); }
  spawnBlood(m.x, m.y, 180, 0, 0, 40, 1, 80, 600, 600);
  for (let i = 0; i < 6; i++) { const a = rand(0, 6.28), d = rand(0, 60); splat(m.x + Math.cos(a) * d, m.y + Math.sin(a) * d, rand(18, 34), Math.cos(a), Math.sin(a)); }
  for (let i = 0; i < 4; i++) pool(m.x + rand(-40, 40), m.y + rand(-40, 40), rand(40, 70));
  addFx({ x: m.x, y: m.y, vx: 0, vy: 0, life: 0.6, max: 0.6, r: 220, color: '#a00000', kind: 'ring' });
  sfx('splat'); sfx('boom'); shake(22); screenBlood(14, 1.6);
  stats.burst++; stats.bosses++;
  bossRef = mobs.find(o => o.kind === 'boss' && !o.dead) || null;           // der kan være flere Kødbjerge
  floatText(m.x, m.y - 80, 'THE FLESH MOUNTAIN IS DEAD!', '#ff3030', 34, 2.4);
}

// ---------- lig ----------
function makeCorpse(m, dx, dy, sp) {
  if (corpses.length > 70) bakeCorpse(corpses.shift());
  corpses.push({ m, x: m.x, y: m.y, vx: dx * sp, vy: dy * sp, ang: Math.atan2(dy, dx) + rand(-0.6, 0.6), t: 0, pooled: false,
    pulse: m.head ? 0 : 3.5, pulseT: 0, a1: rand(-2.6, -0.5), a2: rand(0.5, 2.6), leg: rand(-5, 5) });
}
function updateCorpses(dt) {
  let keep = 0;
  for (const k of corpses) {
    k.t += dt;
    const f = Math.max(0, 1 - dt * 5); k.vx *= f; k.vy *= f;
    k.x += k.vx * dt; k.y += k.vy * dt; collideGrid(k, 9, false);
    if (hyp(k.vx, k.vy) > 25) { gctx.fillStyle = pick(BLOOD); gctx.beginPath(); gctx.arc(k.x, k.y, 3, 0, 6.3); gctx.fill(); }
    const sc = k.m.d.sc;
    if (!k.pooled && k.t > 0.5) { k.pooled = true; pool(k.x, k.y, 12 * sc + 8); }
    // halsen pumper blod i takt med et hjerte der langsomt går i stå
    if (k.pulse > 0) {
      k.pulse -= dt;
      if ((k.pulseT -= dt) <= 0) {
        k.pulseT = 0.3 + (3.5 - k.pulse) * 0.12;
        const ca = Math.cos(k.ang), sa = Math.sin(k.ang);
        spawnBlood(k.x + ca * 11 * sc, k.y + sa * 11 * sc, 3 + k.pulse * 2, ca, sa, 4, 0.12, 60, 120 + k.pulse * 50, 80);
      }
    }
    if (k.t > 3.5 && k.pulse <= 0) { bakeCorpse(k); continue; }
    corpses[keep++] = k;
  }
  corpses.length = keep;
}
function bakeCorpse(k) { drawCorpse(gctx, k); }
function drawCorpse(c, k) {
  const m = k.m, s = m.d.sc;
  c.save(); c.translate(k.x, k.y); c.rotate(k.ang);
  c.lineCap = 'round';
  if (m.kind === 'hound') {
    c.strokeStyle = shade(m.skin, -25); c.lineWidth = 3 * s;
    c.beginPath(); for (const lx of [-9, -5, 6, 10]) { c.moveTo(lx * s, 4 * s); c.lineTo((lx + 3) * s, 13 * s); } c.stroke();
    c.fillStyle = shade(m.skin, -15); c.beginPath(); c.ellipse(0, 0, 15 * s, 7 * s, 0, 0, 6.3); c.fill();
    c.fillStyle = '#7a0a0a'; c.beginPath(); c.ellipse(-2 * s, -1 * s, 6 * s, 4 * s, 0.3, 0, 6.3); c.fill();
    c.fillStyle = shade(m.skin, -25); c.beginPath(); c.ellipse(16 * s, 2 * s, 6 * s, 4.5 * s, 0.3, 0, 6.3); c.fill();
  } else {
    c.strokeStyle = m.pants; c.lineWidth = 5.5 * s;
    c.beginPath(); c.moveTo(-6 * s, -4 * s); c.lineTo(-22 * s, -7 * s + k.leg * s); c.moveTo(-6 * s, 4 * s); c.lineTo(-22 * s, 8 * s); c.stroke();
    c.strokeStyle = shade(m.skin, -20); c.lineWidth = (m.kind === 'brute' ? 7 : 4.5) * s; c.beginPath();
    if (m.armL) { c.moveTo(6 * s, -9 * s); c.lineTo(6 * s + Math.cos(k.a1) * 14 * s, -9 * s + Math.sin(k.a1) * 14 * s); }
    if (m.armR) { c.moveTo(6 * s, 9 * s); c.lineTo(6 * s + Math.cos(k.a2) * 14 * s, 9 * s + Math.sin(k.a2) * 14 * s); }
    c.stroke();
    c.fillStyle = shade(m.shirt, -15); c.beginPath(); c.ellipse(0, 0, 11 * s, 9.5 * s, 0, 0, 6.3); c.fill();
    c.fillStyle = '#7a0a0a'; for (const r of m.rips) { c.beginPath(); c.ellipse(r.x * s, r.y * 0.8 * s, r.r * s, r.r * 0.7 * s, r.a, 0, 6.3); c.fill(); }
    if (!m.armL || !m.armR) { c.fillStyle = '#8a0000'; if (!m.armL) { c.beginPath(); c.arc(6 * s, -9 * s, 3 * s, 0, 6.3); c.fill(); } if (!m.armR) { c.beginPath(); c.arc(6 * s, 9 * s, 3 * s, 0, 6.3); c.fill(); } }
    if (m.kind === 'spitter') { c.strokeStyle = '#7f9a20'; c.lineWidth = 2; c.beginPath(); c.ellipse(-2 * s, 0, 8 * s, 9 * s, 0, 0.4, 5.6); c.stroke(); }
    if (m.head) {
      c.fillStyle = shade(m.skin, -15); c.beginPath(); c.arc(15 * s, 0, 6.5 * s, 0, 6.3); c.fill();
      c.fillStyle = m.hair; c.beginPath(); c.arc(16 * s, 0, 5 * s, -1.2, 1.2); c.fill();
    } else {
      c.fillStyle = '#7a0000'; c.beginPath(); c.arc(11 * s, 0, 4.5 * s, 0, 6.3); c.fill();
      c.fillStyle = '#e8e0d0'; c.beginPath(); c.arc(11.5 * s, 0, 1.5 * s, 0, 6.3); c.fill();
    }
  }
  c.lineCap = 'butt';
  c.restore();
}

// ---------- eksplosioner (granater og landminer) ----------
function explode(x, y, R, dmg) {
  sfx('boom'); shake(10);
  addFx({ x, y, vx: 0, vy: 0, life: 0.25, max: 0.25, r: R * 0.9, color: '#ffd27a', kind: 'flash', light: 360 });
  addFx({ x, y, vx: 0, vy: 0, life: 0.4, max: 0.4, r: R * 1.2, color: 'rgba(255,220,160,0.8)', kind: 'ring' });
  for (let i = 0; i < 16; i++) { const a = rand(0, 6.28), s = rand(40, 200); addFx({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.6), max: 0.6, r: rand(12, 26), kind: 'fire', drag: 3 }); }
  for (let i = 0; i < 10; i++) { const a = rand(0, 6.28), s = rand(20, 90); addFx({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.8, 1.6), max: 1.6, r: rand(14, 26), color: 'rgba(40,38,36,0.5)', kind: 'smoke', drag: 2 }); }
  for (let i = 0; i < 18; i++) { const a = rand(0, 6.28), s = rand(200, 520); addFx({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.2, 0.5), max: 0.5, r: 3, color: '#ffcf6a', kind: 'spark', drag: 2 }); }
  stain(x, y, R * 0.32, R * 0.27, '#14100c', 0.55, rand(0, 3));
  let kills = 0;
  for (const m of mobs) {
    if (m.dead || m.under) continue;
    const d = hyp(m.x - x, m.y - y);
    if (d < R + m.r) { const k = 1 - d / (R + m.r) * 0.6; hitMob(m, dmg * k, m.x, m.y, m.x - x, m.y - y, 280 * k, 'explosion'); if (m.dead) kills++; }
  }
  const pd = hyp(player.x - x, player.y - y);
  if (!player.dead && pd < R * 0.6) hurtPlayer(dmg * 0.12, x, y);
  if (kills && pd < 320) screenBlood(2 + kills * 2);
}

// ---------- tegning ----------
function drawCorpses(c) { for (const k of corpses) if (visible(k, 50)) drawCorpse(c, k); }
function drawAcids(c) {
  for (const a of acids) {
    if (!visible(a, 50)) continue;
    const k = Math.min(1, a.t / a.max * 2);
    c.globalAlpha = k * 0.55; c.fillStyle = '#9cc32a';
    c.beginPath(); c.ellipse(a.x, a.y, a.r, a.r * 0.75, 0, 0, 6.3); c.fill();
    c.globalAlpha = k * 0.8; c.fillStyle = '#d8f070';
    for (let i = 0; i < 3; i++) { const t = (time * 1.3 + i * 0.33 + a.x * 0.01) % 1; c.beginPath(); c.arc(a.x + Math.cos(i * 2.1 + a.y) * a.r * 0.5, a.y + Math.sin(i * 2.1) * a.r * 0.35, 2 + t * 3, 0, 6.3); c.fill(); }
  }
  c.globalAlpha = 1;
}
function drawSpits(c) {
  for (const s of spits) {
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(s.x, s.y, 5, 3, 0, 0, 6.3); c.fill();
    c.fillStyle = '#b5e03a'; c.beginPath(); c.arc(s.x, s.y - s.z * 0.8, 5, 0, 6.3); c.fill();
  }
}
function drawMobs(c) {
  for (const m of mobs) {
    if (!visible(m, m.r * 2 + 20)) continue;
    c.save(); c.translate(m.x, m.y);
    if (m.under) {                                                 // en jordbunke der flytter sig
      c.fillStyle = '#4a3d28'; c.beginPath(); c.ellipse(0, 0, 15, 11, m.ang, 0, 6.3); c.fill();
      c.fillStyle = '#6b5a40'; for (let i = 0; i < 4; i++) { const a = i * 1.6 + m.walk; c.beginPath(); c.arc(Math.cos(a) * 7, Math.sin(a) * 5, 3.5, 0, 6.3); c.fill(); }
      c.restore(); continue;
    }
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(3, 5, m.r * 1.1, m.r * 0.8, 0, 0, 6.3); c.fill();
    c.rotate(m.ang);
    if (m.kind === 'hound') drawHound(c, m); else if (m.kind === 'boss') drawBoss(c, m); else drawHuman(c, m);
    if (m.hitT > 0) { c.globalAlpha = 0.45; c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, m.r, 0, 6.3); c.fill(); c.globalAlpha = 1; }
    c.restore();
    if (m.hp < m.maxHp && m.kind !== 'boss') {
      const k = Math.max(0, m.hp / m.maxHp), w = m.r * 2;
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(m.x - w / 2, m.y - m.r - 12, w, 3);
      c.fillStyle = '#d33'; c.fillRect(m.x - w / 2, m.y - m.r - 12, w * k, 3);
    }
  }
}
function drawHuman(c, m) {
  const s = m.d.sc, w = Math.sin(m.walk), sw = m.swing > 0 ? Math.sin((1 - m.swing / 0.25) * Math.PI) : 0;
  c.fillStyle = '#25211c';                                           // fødder
  c.beginPath(); c.ellipse(w * 7 * s, -5 * s, 4 * s, 2.6 * s, 0, 0, 6.3); c.fill();
  c.beginPath(); c.ellipse(-w * 7 * s, 5 * s, 4 * s, 2.6 * s, 0, 0, 6.3); c.fill();
  c.lineCap = 'round';
  for (const side of [-1, 1]) {                                      // arme strakt frem
    const has = side < 0 ? m.armL : m.armR, sy = side * 10 * s;
    if (!has) { c.fillStyle = '#8a0000'; c.beginPath(); c.arc(1 * s, sy, 3.4 * s, 0, 6.3); c.fill(); c.fillStyle = '#e8e0d0'; c.beginPath(); c.arc(1 * s, sy, 1.2 * s, 0, 6.3); c.fill(); continue; }
    const big = m.kind === 'brute' && side > 0, th = (big ? 8 : 4.5) * s;
    const reach = (big ? 19 : 15) * s + sw * 9 * s + (side < 0 ? w : -w) * 2 * s, ey = sy * (big ? 1 : 0.75);
    c.strokeStyle = m.skin; c.lineWidth = th; c.beginPath(); c.moveTo(1 * s, sy); c.lineTo(reach, ey); c.stroke();
    c.fillStyle = shade(m.skin, -25); c.beginPath(); c.arc(reach, ey, th * 0.62, 0, 6.3); c.fill();
    if (m.kind === 'digger') { c.strokeStyle = '#d8d0b8'; c.lineWidth = 1.5; c.beginPath(); for (let k = -1; k <= 1; k++) { c.moveTo(reach, ey + k * 2); c.lineTo(reach + 7, ey + k * 3.5); } c.stroke(); }
  }
  c.lineCap = 'butt';
  c.fillStyle = m.shirt; c.beginPath(); c.ellipse(-1 * s, 0, 8 * s, 12.5 * s, 0, 0, 6.3); c.fill();   // skuldre
  c.fillStyle = m.skin; for (const r of m.rips) { c.beginPath(); c.ellipse(r.x * s, r.y * s, r.r * s, r.r * 0.6 * s, r.a, 0, 6.3); c.fill(); }
  for (const t of m.tumors) { c.fillStyle = t.c; c.beginPath(); c.arc(t.x * s, t.y * s, t.r * s * 0.8, 0, 6.3); c.fill(); }
  if (m.kind === 'spitter') {
    const p = 1 + Math.sin(time * 5 + m.walk) * 0.08;
    c.fillStyle = '#a9bd30'; c.beginPath(); c.ellipse(-8 * s, 0, 9 * s * p, 10 * s * p, 0, 0, 6.3); c.fill();
    c.strokeStyle = '#6e7d18'; c.lineWidth = 1; c.beginPath(); c.moveTo(-14 * s, -4 * s); c.lineTo(-8 * s, 0); c.lineTo(-13 * s, 6 * s); c.stroke();
    c.fillStyle = 'rgba(255,255,190,0.4)'; c.beginPath(); c.arc(-10 * s, -4 * s, 2.6 * s, 0, 6.3); c.fill();
  }
  if (m.kind === 'brute') { c.fillStyle = '#e6dcc4'; for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(-6 * s, k * 4 * s - 1.5 * s); c.lineTo(-12 * s, k * 4 * s); c.lineTo(-6 * s, k * 4 * s + 1.5 * s); c.fill(); } }
  if (m.head) {
    c.fillStyle = m.skin; c.beginPath(); c.arc(2.5 * s, 0, 6.5 * s, 0, 6.3); c.fill();
    c.fillStyle = m.hair; c.beginPath(); c.arc(1 * s, 0, 5.2 * s, Math.PI * 0.5, Math.PI * 1.5); c.fill();
    if (m.kind === 'digger') { c.fillStyle = '#222'; c.fillRect(6 * s, -3 * s, 2 * s, 6 * s); }
  } else {
    c.fillStyle = '#7a0000'; c.beginPath(); c.arc(1.5 * s, 0, 4.6 * s, 0, 6.3); c.fill();
    c.fillStyle = '#e8e0d0'; c.beginPath(); c.arc(1.5 * s, 0, 1.5 * s, 0, 6.3); c.fill();
  }
}
function drawHound(c, m) {
  const s = m.d.sc, w = Math.sin(m.walk * 1.5);
  c.strokeStyle = shade(m.skin, -25); c.lineWidth = 3 * s; c.lineCap = 'round'; c.beginPath();
  for (const [lx, ph] of [[8, 1], [-9, -1]]) for (const side of [-1, 1]) { c.moveTo(lx * s, side * 4 * s); c.lineTo((lx + w * ph * side * 6) * s, side * 10 * s); }
  c.moveTo(-14 * s, 0); c.lineTo(-23 * s, w * 4 * s); c.stroke(); c.lineCap = 'butt';
  c.fillStyle = m.skin; c.beginPath(); c.ellipse(0, 0, 15 * s, 6.5 * s, 0, 0, 6.3); c.fill();
  c.fillStyle = '#8a2020'; c.beginPath(); c.ellipse(-2 * s, 0, 6 * s, 4 * s, 0, 0, 6.3); c.fill();          // flået side med ribben
  c.strokeStyle = '#d8c8b0'; c.lineWidth = 1; c.beginPath(); for (let k = -2; k <= 2; k++) { c.moveTo((-2 + k * 2.4) * s, -3.5 * s); c.lineTo((-2 + k * 2.4) * s, 3.5 * s); } c.stroke();
  c.fillStyle = shade(m.skin, -10); c.beginPath(); c.ellipse(15 * s, 0, 6 * s, 5 * s, 0, 0, 6.3); c.fill();
  c.fillStyle = shade(m.skin, -30); c.beginPath(); c.ellipse(21 * s, 0, 4 * s, 3 * s, 0, 0, 6.3); c.fill();
  if (m.swing > 0) { c.fillStyle = '#5a0000'; c.beginPath(); c.ellipse(23 * s, 0, 3 * s, 2.4 * s, 0, 0, 6.3); c.fill(); c.fillStyle = '#eee'; c.fillRect(21 * s, -2.4 * s, 1.2, 4.8 * s); }
}
function drawBoss(c, m) {
  const R = m.r, p = 1 + Math.sin(time * 3) * 0.04;
  c.strokeStyle = '#7a3a38'; c.lineWidth = 7; c.lineCap = 'round';
  for (let k = 0; k < 7; k++) {                                       // tentakler
    const a = k / 7 * 6.28 + 0.3;
    c.beginPath(); c.moveTo(Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8);
    c.quadraticCurveTo(Math.cos(a + Math.sin(time * 2 + k) * 0.4) * R * 1.4, Math.sin(a + Math.sin(time * 2 + k) * 0.4) * R * 1.4, Math.cos(a + Math.sin(time * 3 + k) * 0.6) * R * 1.7, Math.sin(a + Math.sin(time * 3 + k) * 0.6) * R * 1.7);
    c.stroke();
  }
  c.lineCap = 'butt';
  c.fillStyle = m.skin; c.beginPath();
  for (let k = 0; k < 18; k++) { const a = k / 18 * 6.28, r = R * (0.92 + 0.1 * Math.sin(k * 3 + time * 2)) * p; c[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  c.fill();
  for (const t of m.tumors) { c.fillStyle = t.c; c.beginPath(); c.arc(Math.cos(t.a) * t.d * R, Math.sin(t.a) * t.d * R, t.r * p, 0, 6.3); c.fill(); }
  for (let k = 0; k < 3; k++) {                                       // munde
    const a = -0.7 + k * 0.7, o = 3 + Math.max(0, Math.sin(time * 4 + k * 2)) * 6, mx = Math.cos(a) * R * 0.55, my = Math.sin(a) * R * 0.55;
    c.fillStyle = '#3a0000'; c.beginPath(); c.ellipse(mx, my, 4 + o, 9, a, 0, 6.3); c.fill();
    c.fillStyle = '#eee'; for (let t = -2; t <= 2; t++) c.fillRect(mx - 1 + Math.cos(a + 1.57) * t * 3, my - 1 + Math.sin(a + 1.57) * t * 3, 2, 2);
  }
  c.fillStyle = '#ffd23a'; for (const [ex, ey] of [[R * 0.75, -8], [R * 0.75, 8], [R * 0.5, -20], [R * 0.6, 22]]) { c.beginPath(); c.arc(ex, ey, 3.5, 0, 6.3); c.fill(); }
}
// lysende øjne i mørket
function drawMobEyes(c, a) {
  if (a < 0.1) return;
  c.globalCompositeOperation = 'lighter'; c.fillStyle = '#ff2a10';
  for (const m of mobs) {
    if (m.under || !m.head || !visible(m, 20)) continue;
    const s = m.d.sc, f = m.kind === 'hound' ? 17 * s : m.kind === 'boss' ? 30 : 6 * s, sp = m.kind === 'boss' ? 10 : 2.6 * s;
    const ca = Math.cos(m.ang), sa = Math.sin(m.ang);
    c.globalAlpha = a * (m.kind === 'boss' ? 1 : 0.85);
    for (const side of [-1, 1]) { c.beginPath(); c.arc(m.x + ca * f - sa * sp * side, m.y + sa * f + ca * sp * side, m.kind === 'boss' ? 3.5 : 1.8, 0, 6.3); c.fill(); }
  }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}
