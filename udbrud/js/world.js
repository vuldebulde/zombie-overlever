'use strict';
// ===== Udbrud – kortet, bygninger og vejfinding =====

const idx = (gx, gy) => gy * GW + gx;
const inMap = (gx, gy) => gx >= 0 && gy >= 0 && gx < GW && gy < GH;
const toCell = v => Math.floor(v / TILE);
const BC = { gx: 30, gy: 30, w: 4, h: 4 };                         // bunkeren fylder 4 x 4 felter midt på kortet
const BX = (BC.gx + BC.w / 2) * TILE, BY = (BC.gy + BC.h / 2) * TILE;
const BUILD_R = 12;                                                // man må bygge op til 12 felter fra bunkeren
const ZONE = { x0: BC.gx - BUILD_R, y0: BC.gy - BUILD_R, x1: BC.gx + BC.w - 1 + BUILD_R, y1: BC.gy + BC.h - 1 + BUILD_R };

// unlock = hvilken dag man kan bygge den fra. path = hvor "dyr" den er at gå igennem for mutanterne
const BUILDS = [
  { id: 'wood',   name: 'Wood wall', cost: 5,  hp: 140, solid: true,  path: 14, unlock: 1, desc: 'Cheap wall' },
  { id: 'gate',   name: 'Gate',      cost: 12, hp: 220, solid: true,  path: 16, unlock: 1, desc: 'You can walk through it', gate: true },
  { id: 'spikes', name: 'Spike trap', cost: 10, hp: 260, solid: false, path: 2,  unlock: 1, desc: 'Hurts and slows' },
  { id: 'mine',   name: 'Landmine',  cost: 8,  hp: 1,   solid: false, path: 1,  unlock: 1, desc: 'Explodes once' },
  { id: 'steel',  name: 'Steel wall', cost: 15, hp: 480, solid: true,  path: 34, unlock: 2, desc: 'Strong wall' },
  { id: 'turret', name: 'Turret',    cost: 40, hp: 240, solid: true,  path: 30, unlock: 2, desc: 'Shoots by itself', range: 290, rate: 0.17, dmg: 11 },
  { id: 'saw',    name: 'Saw blade', cost: 30, hp: 420, solid: false, path: 2,  unlock: 3, desc: 'Shreds everything', dps: 95 },
];
const BUNKER_DEF = { id: 'bunker', name: 'Bunker', solid: true, path: 0 };

let grid = new Array(GW * GH).fill(null);   // bygningen på hvert felt (eller null)
let rock = new Uint8Array(GW * GH);          // 1 = sten, 2 = bilvrag – kan ikke ødelægges
let buildings = [], piles = [], bunker = null;
// Float64 (ikke Float32): ellers bliver afstandene afrundet når de gemmes, og Dijkstra springer felter over
let flow = new Float64Array(GW * GH), flowDirty = true, flowT = 0, flowHurt = false;
const fCost = new Float64Array(GW * GH), fSolid = new Uint8Array(GW * GH);
const HEAP_MAX = GW * GH * 8, heapI = new Int32Array(HEAP_MAX), heapD = new Float64Array(HEAP_MAX);

const groundCv = document.createElement('canvas'); groundCv.width = WORLD / 2; groundCv.height = WORLD / 2;

function genWorld() {
  grid.fill(null); rock.fill(0); buildings = []; piles = [];
  bunker = { def: BUNKER_DEF, gx: BC.gx, gy: BC.gy, x: BX, y: BY, hp: bunkerHp(), maxHp: bunkerHp(), blood: 0, smears: [], hit: 0, seen: -9 };
  for (let y = 0; y < BC.h; y++) for (let x = 0; x < BC.w; x++) grid[idx(BC.gx + x, BC.gy + y)] = bunker;
  // klipper og bilvrag ude i landskabet (aldrig inde i byggeområdet)
  for (let i = 0; i < 26; i++) {
    let cx, cy;
    do { cx = randi(3, GW - 4); cy = randi(3, GH - 4); } while (cx >= ZONE.x0 - 2 && cx <= ZONE.x1 + 2 && cy >= ZONE.y0 - 2 && cy <= ZONE.y1 + 2);
    const kind = chance(0.35) ? 2 : 1, n = kind === 2 ? 2 : randi(1, 5);
    for (let k = 0; k < n; k++) { const gx = cx + (kind === 2 ? k : randi(-1, 1)), gy = cy + (kind === 2 ? 0 : randi(-1, 1)); if (inMap(gx, gy)) rock[idx(gx, gy)] = kind; }
  }
  paintGround();
  flowDirty = true; computeFlow();
}
function paintGround() {
  const c = groundCv.getContext('2d'), S = 0.5;
  c.fillStyle = '#4a4630'; c.fillRect(0, 0, groundCv.width, groundCv.height);
  for (let i = 0; i < 1400; i++) {
    c.fillStyle = `rgba(${randi(40, 90)},${randi(55, 85)},${randi(25, 45)},${rand(0.08, 0.3)})`;
    c.beginPath(); c.ellipse(rand(0, WORLD) * S, rand(0, WORLD) * S, rand(6, 60) * S, rand(6, 40) * S, rand(0, 3), 0, 6.3); c.fill();
  }
  for (let i = 0; i < 3000; i++) { c.fillStyle = `rgba(${randi(70, 110)},${randi(95, 130)},${randi(40, 60)},0.5)`; c.fillRect(rand(0, WORLD) * S, rand(0, WORLD) * S, 1.5, 2.5); }
  // en gammel vej på kryds og tværs
  c.fillStyle = 'rgba(55,52,48,0.85)';
  c.fillRect(0, (BY - 70) * S, WORLD * S, 140 * S); c.fillRect((BX - 70) * S, 0, 140 * S, WORLD * S);
  c.fillStyle = 'rgba(200,180,90,0.35)';
  for (let x = 0; x < WORLD; x += 90) c.fillRect(x * S, (BY - 3) * S, 45 * S, 6 * S);
  for (let y = 0; y < WORLD; y += 90) c.fillRect((BX - 3) * S, y * S, 6 * S, 45 * S);
  for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(20,18,15,${rand(0.1, 0.3)})`; c.fillRect(rand(0, WORLD) * S, rand(0, WORLD) * S, rand(2, 14) * S, rand(1, 3) * S); }
}

// ---------- vejfinding: "flow field" ud fra bunkeren (Dijkstra) ----------
function cellCost(i) {
  if (rock[i]) return Infinity;
  const b = grid[i];
  if (!b) return 1;
  if (b === bunker) return 0;
  return b.def.solid ? 1 + b.def.path * (0.35 + 0.65 * b.hp / b.maxHp) : b.def.path;   // svækkede mure er "billigere"
}
const solidAt = i => rock[i] || (grid[i] && grid[i].def.solid);
function computeFlow() {
  // pris og "fast" for hvert felt regnes én gang, så selve søgningen kun slår op i tal-arrays
  for (let i = 0; i < GW * GH; i++) { fCost[i] = cellCost(i); fSolid[i] = solidAt(i) ? 1 : 0; }
  flow.fill(Infinity);
  let n = 0;
  const push = (i, d) => {                                       // binær min-hob i to faste arrays
    let k = n++;
    while (k > 0) { const p = (k - 1) >> 1; if (heapD[p] <= d) break; heapI[k] = heapI[p]; heapD[k] = heapD[p]; k = p; }
    heapI[k] = i; heapD[k] = d;
  };
  for (let y = 0; y < BC.h; y++) for (let x = 0; x < BC.w; x++) { const i = idx(BC.gx + x, BC.gy + y); flow[i] = 0; push(i, 0); }
  while (n > 0) {
    const i = heapI[0], d = heapD[0];
    n--;
    if (n > 0) {                                                 // flyt det sidste element ned på plads
      const li = heapI[n], ld = heapD[n];
      let k = 0;
      for (;;) {
        const l = k * 2 + 1; if (l >= n) break;
        const r = l + 1, m = r < n && heapD[r] < heapD[l] ? r : l;
        if (heapD[m] >= ld) break;
        heapI[k] = heapI[m]; heapD[k] = heapD[m]; k = m;
      }
      heapI[k] = li; heapD[k] = ld;
    }
    if (d > flow[i]) continue;
    const gx = i % GW, gy = (i / GW) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      const ny = gy + dy; if (ny < 0 || ny >= GH) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = gx + dx; if (nx < 0 || nx >= GW) continue;
        if (dx && dy && (fSolid[i + dx] || fSolid[i + dy * GW])) continue;   // ingen hjørne-snyd
        const j = i + dy * GW + dx, c = fCost[j];
        if (c === Infinity) continue;
        const nd = d + (dx && dy ? c * 1.414 : c);
        if (nd < flow[j] && n < HEAP_MAX) { flow[j] = nd; push(j, nd); }
      }
    }
  }
  flowDirty = false;
}
// det næste felt en mutant skal gå hen til (eller null)
function nextCell(x, y) {
  const gx = toCell(x), gy = toCell(y);
  let best = null, bd = inMap(gx, gy) ? flow[idx(gx, gy)] : Infinity;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = gx + dx, ny = gy + dy;
    if (!inMap(nx, ny)) continue;
    if (dx && dy && (solidAt(idx(gx + dx, gy)) || solidAt(idx(gx, gy + dy)))) continue;
    const n = idx(nx, ny);
    if (flow[n] < bd) { bd = flow[n]; best = n; }
  }
  return best;
}

// skubber en cirkel ud af mure og klipper (spilleren kan gå gennem porte; noRock = kravler over klipper)
function collideGrid(o, r, isPlayer, noRock) {
  const x0 = toCell(o.x - r), x1 = toCell(o.x + r), y0 = toCell(o.y - r), y1 = toCell(o.y + r);
  for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
    if (!inMap(gx, gy)) continue;
    const i = idx(gx, gy), b = grid[i];
    if (!(rock[i] && !noRock) && !(b && b.def.solid && !(isPlayer && b.def.gate))) continue;
    const nx = clamp(o.x, gx * TILE, gx * TILE + TILE), ny = clamp(o.y, gy * TILE, gy * TILE + TILE);
    const dx = o.x - nx, dy = o.y - ny, d = hyp(dx, dy);
    if (d < r) {
      if (d > 0.01) { o.x += dx / d * (r - d); o.y += dy / d * (r - d); }
      else { o.x += r; }
    }
  }
  o.x = clamp(o.x, r, WORLD - r); o.y = clamp(o.y, r, WORLD - r);
}
// kan man se fra a til b uden mure i vejen?
function losClear(x0, y0, x1, y1) {
  const d = hyp(x1 - x0, y1 - y0), n = Math.ceil(d / 18);
  for (let k = 1; k < n; k++) {
    const gx = toCell(x0 + (x1 - x0) * k / n), gy = toCell(y0 + (y1 - y0) * k / n);
    if (inMap(gx, gy) && solidAt(idx(gx, gy)) && grid[idx(gx, gy)] !== bunker) return false;
  }
  return true;
}

// ---------- bygge, sælge, reparere ----------
const inZone = (gx, gy) => gx >= ZONE.x0 && gx <= ZONE.x1 && gy >= ZONE.y0 && gy <= ZONE.y1;
function canBuild(gx, gy) {
  if (!inMap(gx, gy) || !inZone(gx, gy)) return false;
  const i = idx(gx, gy);
  if (rock[i] || grid[i]) return false;
  if (piles.some(p => p.charges > 0 && toCell(p.x) === gx && toCell(p.y) === gy)) return false;   // ikke oven på en skrotbunke
  const cx = gx * TILE + TILE / 2, cy = gy * TILE + TILE / 2;
  return !(Math.abs(player.x - cx) < TILE / 2 + player.r && Math.abs(player.y - cy) < TILE / 2 + player.r);
}
function placeBuild(gx, gy, k) {
  const def = BUILDS[k];
  if (!def || !unlocked(def)) return false;
  if (!canBuild(gx, gy) || scrap < def.cost) { sfx('deny'); return false; }
  const b = { def, gx, gy, x: gx * TILE + TILE / 2, y: gy * TILE + TILE / 2, hp: buildHp(def), maxHp: buildHp(def), cd: 0, ang: -Math.PI / 2, spin: 0, blood: 0, smears: [], hit: 0, seen: -9 };
  grid[idx(gx, gy)] = b; buildings.push(b);
  scrap -= def.cost; stats.built++;
  flowDirty = true;
  sfx('build');
  for (let i = 0; i < 6; i++) addFx({ x: b.x + rand(-16, 16), y: b.y + rand(-16, 16), vx: rand(-40, 40), vy: rand(-40, 40), life: 0.5, max: 0.5, r: 7, color: 'rgba(150,140,120,0.4)', kind: 'smoke', drag: 3 });
  return true;
}
function removeBuild(gx, gy) {
  if (!inMap(gx, gy)) return;
  const b = grid[idx(gx, gy)];
  if (!b || b === bunker) return;
  const back = Math.floor(b.def.cost * 0.5 * b.hp / b.maxHp);
  scrap += back; if (back && !mode.sandbox) floatText(b.x, b.y - 20, `+${back} SCRAP`, '#e8c06a', 16);
  destroyBuilding(b, true);
}
function repairBuild(b) {
  const missing = 1 - b.hp / b.maxHp, cost = repairCost(b);
  if (missing <= 0.01) return;
  if (scrap < cost) { sfx('deny'); return; }
  scrap -= cost; b.hp = b.maxHp; flowDirty = true;
  floatText(b.x, b.y - 20, `REPAIRED -${cost}`, '#9fdf6a', 15); sfx('build');
}
function damageBuilding(b, dmg) {
  if (b === bunker && Admin.god) dmg = 0;                           // god mode: bunkeren tager heller ingen skade
  b.hp -= dmg; b.hit = 0.12; b.seen = time; flowHurt = true;
  if (b === bunker) { if (b.hp <= 0) bunkerFell(); return; }
  sfx(b.def.id === 'wood' || b.def.id === 'gate' ? 'wood' : 'metal', 0.6);
  if (chance(0.2)) addFx({ x: b.x + rand(-14, 14), y: b.y + rand(-14, 14), vx: rand(-80, 80), vy: rand(-80, 80), life: 0.4, max: 0.4, r: 3, color: b.def.id === 'wood' || b.def.id === 'gate' ? '#8a6436' : '#9aa0a6', kind: 'spark' });
  if (b.hp <= 0) destroyBuilding(b);
}
function destroyBuilding(b, quiet) {
  const i = idx(b.gx, b.gy);
  if (grid[i] === b) grid[i] = null;
  const k = buildings.indexOf(b); if (k >= 0) buildings.splice(k, 1);
  flowDirty = true;
  if (quiet) { sfx('click'); return; }
  sfx('break'); shake(2);
  const wood = b.def.id === 'wood' || b.def.id === 'gate';
  for (let n = 0; n < 14; n++) addFx({ x: b.x + rand(-12, 12), y: b.y + rand(-12, 12), vx: rand(-160, 160), vy: rand(-160, 160), life: rand(0.4, 0.9), max: 0.9, r: rand(3, 6), color: wood ? '#7a5530' : '#8c9196', kind: 'spark', drag: 3 });
  stain(b.x, b.y, 16, 12, wood ? '#3d2c18' : '#3a3c3e', 0.5, rand(0, 3));        // vragrester på jorden
}

// ---------- skrotbunker man kan plyndre ----------
function spawnPiles(n) {
  piles = piles.filter(p => p.charges > 0);
  for (let k = 0; k < n; k++) {
    let x, y, ok = false;
    for (let tries = 0; tries < 40 && !ok; tries++) {
      const a = rand(0, 6.28), d = rand(9, 29) * TILE;
      x = BX + Math.cos(a) * d; y = BY + Math.sin(a) * d;
      const gx = toCell(x), gy = toCell(y);
      ok = inMap(gx, gy) && !rock[idx(gx, gy)] && !grid[idx(gx, gy)] && x > 60 && y > 60 && x < WORLD - 60 && y < WORLD - 60;
    }
    if (ok) piles.push({ x, y, charges: 3, prog: 0, seed: Math.random(),
      parts: Array.from({ length: 9 }, () => ({ x: rand(-16, 16), y: rand(-11, 11), w: rand(6, 16), h: rand(4, 9), a: rand(0, 3), c: pick(['#6b3418', '#8a4520', '#5a5a5e', '#7a7068', '#9c5627']) })) });
  }
}
