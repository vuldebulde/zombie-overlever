'use strict';
// ===== Tune Island – øen: kort som data + højde, underlag, kollision, nærmeste vej, vand-redning (ingen Three.js) =====
// Meter; x mod øst, z mod syd (kortet tegnes med x til højre og z nedad). Havet er grænsen.
// Øen bygges af en generator med fast frø, så den er ens hver gang. Veje flader terrænet ud omkring sig;
// et gitter (32 m) finder hurtigt de veje, pladser, ramper og faste ting der er tæt på et punkt.

const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function seeded(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ---------- terræn ----------
function coastR(a) { return 690 + 45 * Math.sin(3 * a + 0.5) + 30 * Math.sin(5 * a + 2) + 18 * Math.sin(7 * a + 1); }
const MOUNT = { x: 200, z: -240, h: 120, s: 140 };
function terrain(x, z) {
  const d = Math.hypot(x, z) / coastR(Math.atan2(z, x));
  let h = d < 1.02 ? 7 * sstep(1.02, 0.8, d) - 0.6 : -0.6 - 8 * sstep(1.02, 1.25, d);
  const f = sstep(0.95, 0.75, d);
  if (f > 0) h += f * (3.5 * Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.013) + 2 * Math.sin(x * 0.027 - z * 0.019) + 1.2 * Math.sin(z * 0.05 + x * 0.01));
  const mx = x - MOUNT.x, mz = z - MOUNT.z, m2 = mx * mx + mz * mz;
  if (m2 < 9 * MOUNT.s * MOUNT.s) h += MOUNT.h * Math.exp(-m2 / (2 * MOUNT.s * MOUNT.s));
  return h;
}
const RING_IN = 85;                                                   // ringvejen ligger 85 m inde fra kysten
function ringOff(deg, off) { const a = deg * Math.PI / 180, r = coastR(a) - RING_IN + (off || 0); return [Math.cos(a) * r, Math.sin(a) * r]; }

// ---------- gitter ----------
const CELL = 32, GN = 54, GOFF = GN * CELL / 2, ROAD_BLEND = 12, AREA_BLEND = 10, ROAD_END = 8;
const GRID = Array.from({ length: GN * GN }, () => ({ segs: [], areas: [], ramps: [], solids: [] }));
function cellAt(x, z) {
  const i = Math.floor((x + GOFF) / CELL), j = Math.floor((z + GOFF) / CELL);
  return i >= 0 && j >= 0 && i < GN && j < GN ? GRID[j * GN + i] : null;
}
function gridAdd(list, obj, x0, z0, x1, z1) {
  const i0 = Math.max(0, Math.floor((x0 + GOFF) / CELL)), i1 = Math.min(GN - 1, Math.floor((x1 + GOFF) / CELL));
  const j0 = Math.max(0, Math.floor((z0 + GOFF) / CELL)), j1 = Math.min(GN - 1, Math.floor((z1 + GOFF) / CELL));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) GRID[j * GN + i][list].push(obj);
}
const SEGS = [];

const ISLAND = { size: 1500, roads: [], areas: [], buildings: [], posts: [], rails: [], ramps: [], props: [], challenges: [], stars: [],
  garage: null, repairs: [], spawn: null };

// ---------- forespørgsler ----------
function areaLocal(a, x, z) { const dx = x - a.x, dz = z - a.z; return [dx * a.c - dz * a.s, dx * a.s + dz * a.c]; }
function areaOut(a, x, z) {                                       // hvor langt uden for pladsen (0 = indenfor)
  const [lx, lz] = areaLocal(a, x, z), ex = Math.abs(lx) - a.w / 2, ez = Math.abs(lz) - a.d / 2;
  return ex <= 0 && ez <= 0 ? 0 : Math.hypot(Math.max(ex, 0), Math.max(ez, 0));
}
function rampHeight(r, x, z) {
  const dx = x - r.x, dz = z - r.z, a = dx * r.fx + dz * r.fz, c = dx * r.fz - dz * r.fx;
  return a >= 0 && a <= r.len && Math.abs(c) <= r.w / 2 ? r.base + r.h * a / r.len : -1e9;
}
function onRamp(x, z) { const c = cellAt(x, z); return !!c && c.ramps.some(r => rampHeight(r, x, z) > -1e8); }

function heightAt(x, z) {
  let h = terrain(x, z);
  const c = cellAt(x, z);
  if (!c) return h;
  // veje og pladser i nærheden blandes VÆGTET (vægt w⁴) – aldrig "den nærmeste vinder", for det giver trin i jorden, hvor
  // to veje mødes. Et vej-stykke forlænges med sin egen hældning forbi sine ender (så nabo-stykker af samme vej ikke giver
  // en "trappe"), men tæller mindre jo længere forbi enden punktet ligger. Resultatet lægges oven på terrænet med den
  // største vægt (1 på selve vejen/pladsen).
  let wMax = 0, sk = 0, skh = 0;
  for (let i = 0; i < c.segs.length; i++) {
    const s = c.segs[i], half = s.half;
    const tr = (x - s.ax) * s.ux + (z - s.az) * s.uz, t = tr < 0 ? 0 : tr > s.len ? s.len : tr;
    const ex = x - s.ax - s.ux * t, ez = z - s.az - s.uz * t, d = Math.sqrt(ex * ex + ez * ez);
    if (d > half + ROAD_BLEND) continue;
    const over = tr - t, w = (d <= half + 1 ? 1 : 1 - sstep(half + 1, half + ROAD_BLEND, d)) * (over === 0 ? 1 : 1 - sstep(0, ROAD_END, Math.abs(over)));
    if (w <= 0) continue;
    const k = w * w * w * w;
    sk += k; skh += k * (s.ha + (s.hb - s.ha) * tr / s.len); if (w > wMax) wMax = w;
  }
  for (let i = 0; i < c.areas.length; i++) {
    const a = c.areas[i], o = areaOut(a, x, z);
    if (o > AREA_BLEND) continue;
    const w = o === 0 ? 1 : 1 - sstep(0, AREA_BLEND, o), k = w * w * w * w;
    if (k <= 0) continue;
    sk += k; skh += k * a.h; if (w > wMax) wMax = w;
  }
  if (wMax > 0) h += (skh / sk - h) * wMax;
  for (let i = 0; i < c.ramps.length; i++) { const rh = rampHeight(c.ramps[i], x, z); if (rh > h) h = rh; }
  return h;
}
// nærmeste vej-stykke i gitteret (null hvis ingen vej er tæt på): {d, road, h, x, z, ux, uz}
function roadInfo(x, z) {
  const c = cellAt(x, z);
  if (!c) return null;
  let best = null, bd = 1e9;
  for (const s of c.segs) {
    const t = Math.max(0, Math.min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz));
    const px = s.ax + s.ux * t, pz = s.az + s.uz * t, d = Math.hypot(x - px, z - pz);
    if (d < bd) { bd = d; best = { d, road: s.road, h: s.ha + (s.hb - s.ha) * t / s.len, x: px, z: pz, ux: s.ux, uz: s.uz }; }
  }
  return best;
}
function roadDistTo(road, x, z) {
  let bd = 1e9;
  for (let i = 1; i < road.pts.length; i++) {
    const [ax, az] = road.pts[i - 1], [bx, bz] = road.pts[i], L = Math.hypot(bx - ax, bz - az) || 1;
    const t = Math.max(0, Math.min(L, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L));
    bd = Math.min(bd, Math.hypot(x - ax - (bx - ax) * t / L, z - az - (bz - az) * t / L));
  }
  return bd;
}
function surfaceAt(x, z) {
  const c = cellAt(x, z);
  if (c) {
    let best = null, bd = 1e9;
    for (const s of c.segs) {
      const t = Math.max(0, Math.min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz));
      const d = Math.hypot(x - s.ax - s.ux * t, z - s.az - s.uz * t);
      if (d <= s.half && d < bd) { bd = d; best = s.road.surf; }
    }
    if (best) return best;
    for (const a of c.areas) if (areaOut(a, x, z) === 0) return a.surf;
    for (const r of c.ramps) if (rampHeight(r, x, z) > -1e8) return 'asphalt';
  }
  const h = heightAt(x, z);
  if (h < -0.4) return 'water';
  if (Math.hypot(x, z) / coastR(Math.atan2(z, x)) > 0.86 && h < 3.5) return 'sand';
  if (h > 80) return 'dirt';
  return 'grass';
}
function inWater(x, z) { return heightAt(x, z) < -0.8; }

// ---------- kollision (Task 1-formen): faste ting = kasser (bygninger, containere), pæle (træer, master), autoværn ----------
function collideWorld(p, r) {
  const c = cellAt(p.x, p.z);
  if (!c) return null;
  let best = null;
  for (let i = 0; i < c.solids.length; i++) {
    const o = c.solids[i];
    if (p.y > o.top + 0.3) continue;                               // flyver hen over
    let nx, nz, depth;
    if (o.t === 'box') {
      const dx = p.x - o.x, dz = p.z - o.z, lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c, hw = o.w / 2, hd = o.d / 2;
      if (Math.abs(lx) > hw + r || Math.abs(lz) > hd + r) continue;
      const qx = Math.max(-hw, Math.min(hw, lx)), qz = Math.max(-hd, Math.min(hd, lz)), ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez;
      let nlx, nlz;
      if (d2 > 1e-9) { if (d2 > r * r) continue; const d = Math.sqrt(d2); nlx = ex / d; nlz = ez / d; depth = r - d; }
      else {                                                       // midten er inde i kassen: skub ud ad den korteste vej
        const px = hw - Math.abs(lx), pz = hd - Math.abs(lz);
        if (px < pz) { nlx = Math.sign(lx) || 1; nlz = 0; depth = px + r; } else { nlx = 0; nlz = Math.sign(lz) || 1; depth = pz + r; }
      }
      nx = nlx * o.c + nlz * o.s; nz = -nlx * o.s + nlz * o.c;
    } else if (o.t === 'post') {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), R = r + o.r;
      if (d >= R) continue;
      nx = d > 1e-6 ? dx / d : 1; nz = d > 1e-6 ? dz / d : 0; depth = R - d;
    } else {
      const t = Math.max(0, Math.min(o.len, (p.x - o.ax) * o.ux + (p.z - o.az) * o.uz));
      const dx = p.x - o.ax - o.ux * t, dz = p.z - o.az - o.uz * t, d = Math.hypot(dx, dz), R = r + 0.25;
      if (d >= R) continue;
      if (d > 1e-6) { nx = dx / d; nz = dz / d; } else { const sd = (p.px - o.ax) * -o.uz + (p.pz - o.az) * o.ux >= 0 ? 1 : -1; nx = -o.uz * sd; nz = o.ux * sd; }
      depth = R - d;
    }
    if (!best || depth > best.depth) best = { nx, nz, depth, obj: o.ref };
  }
  return best;
}
const WORLD = { heightAt, surfaceAt, collide: collideWorld };

// ---------- nærmeste vej, nulstil bil, vand-redning ----------
function nearestRoad(x, z, yawHint) {
  let best = null, bd = 1e18;
  for (const s of SEGS) {
    if (s.road.noReset) continue;
    const t = Math.max(0, Math.min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz));
    const px = s.ax + s.ux * t, pz = s.az + s.uz * t, d2 = (x - px) ** 2 + (z - pz) ** 2;
    if (d2 < bd) { bd = d2; best = { s, px, pz }; }
  }
  let { s, px, pz } = best, yaw = Math.atan2(s.ux, s.uz);
  if (yawHint != null && Math.cos(yaw - yawHint) < 0) yaw += Math.PI;
  for (let k = 0; k < 8 && (onRamp(px, pz) || collideWorld({ x: px, z: pz, px, pz, y: heightAt(px, pz) }, 1.6)); k++) {
    px += s.ux * 6; pz += s.uz * 6;                               // ikke oven på en rampe eller inde i noget
  }
  return { x: px, z: pz, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) };
}
function resetCar(b) {
  const r = nearestRoad(b.x, b.z, b.yaw);
  Object.assign(b, { x: r.x, z: r.z, px: r.x, pz: r.z, y: heightAt(r.x, r.z), yaw: r.yaw, vh: r.yaw, vx: 0, vy: 0, vz: 0, yawRate: 0,
    velRate: 0, fwd: 0, slip: 0, speed: 0, air: false, snap: false, hit: null, land: 0, spool: 0, ax: 0 });
}
let waterT = 0;
// kørt ud i vandet (> 0,6 s) → trukket op på nærmeste vej; lille regning (betales så vidt mønterne rækker). Returnerer regningen.
function checkWater(b, dt) {
  if (!inWater(b.x, b.z)) { waterT = 0; return 0; }
  waterT += dt;
  if (waterT < 0.6) return 0;
  waterT = 0;
  resetCar(b);
  const car = typeof curCar === 'function' && G ? curCar() : null, fee = Math.round(20 + (car ? car.price : 0) * 0.005);
  wallet.spend(Math.min(fee, wallet.coins));
  return fee;
}

// ================= byg øen =================
(function buildIsland() {
  const rnd = seeded(20261207), rr = (a, b) => a + rnd() * (b - a);
  const I = ISLAND;

  // ---- veje ----
  const R = deg => ringOff(deg, 0);
  const DEFS = [
    { name: 'ring', w: 14, surf: 'asphalt', loop: true, pts: Array.from({ length: 73 }, (_, i) => R(i * 5)) },
    { name: 'city-mid', w: 14, surf: 'asphalt', pts: [[-440, 10], [-200, 10]] },
    { name: 'city-n', w: 12, surf: 'asphalt', pts: [[-440, -70], [-200, -70]] },
    { name: 'city-s', w: 12, surf: 'asphalt', pts: [[-440, 90], [-200, 90]] },
    { name: 'city-x1', w: 12, surf: 'asphalt', pts: [[-440, -70], [-440, 90]] },
    { name: 'city-x2', w: 12, surf: 'asphalt', pts: [[-360, -70], [-360, 90]] },
    { name: 'city-x3', w: 12, surf: 'asphalt', pts: [[-280, -70], [-280, 90]] },
    { name: 'city-x4', w: 12, surf: 'asphalt', pts: [[-200, -70], [-200, 90]] },
    { name: 'west-ave', w: 12, surf: 'asphalt', pts: [[-440, 10], [-500, 8], R(180)] },
    { name: 'main-east', w: 14, surf: 'asphalt', pts: [[-200, 10], [-60, 16], [60, 30], [180, 60], [330, 110], [455, 130]] },
    { name: 'beach-rd', w: 12, surf: 'asphalt', pts: [[60, 30], [44, 160], [30, 300], [36, 420], R(88)] },
    { name: 'harbor-rd', w: 12, surf: 'asphalt', pts: [[-280, 90], [-300, 200], [-345, 320], R(135)] },
    { name: 'forest-1', w: 8, surf: 'dirt', pts: [[-360, -70], [-370, -160], [-420, -250], [-470, -330], R(222)] },
    { name: 'forest-2', w: 8, surf: 'dirt', pts: [[-370, -160], [-280, -230], [-180, -285], [-95, -380], R(262)] },
    { name: 'forest-3', w: 8, surf: 'dirt', pts: [[-280, -230], [-232, -150], [-200, -70]] },
    { name: 'mountain', w: 9, surf: 'asphalt', fillet: true, pts: [[100, 40], [110, 0], [300, -50], [120, -90], [290, -130], [150, -165], [225, -205]] },
    { name: 'runway', w: 40, surf: 'asphalt', pts: [[440, -60], [470, 330]] },
  ];
  for (const D of DEFS) {
    let pts = D.pts.map(p => p.slice());
    if (D.fillet) pts = filletPath(pts);
    pts = resample(pts, 6);
    // højdeprofil: terræn, udglattet, ender sat fast til vejen/pladsen de møder, hældning højst 0,16
    let hs = pts.map(([x, z]) => Math.max(1.2, terrain(x, z)));
    for (let k = 0; k < 3; k++) hs = hs.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - 4); j <= Math.min(hs.length - 1, i + 4); j++) { s += hs[j]; n++; } return s / n; });
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = cum[cum.length - 1];
    for (const end of [0, pts.length - 1]) {
      const [x, z] = pts[end], ri = roadInfo(x, z);
      if (ri && ri.d <= ri.road.w / 2 + 1) {
        const dlt = ri.h - hs[end];
        for (let i = 0; i < hs.length; i++) { const dist = Math.abs(cum[i] - cum[end]); if (dist < 90) hs[i] += dlt * (1 - sstep(0, 90, dist)); }
      }
    }
    const MAXS = 0.16;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i < hs.length; i++) { const ds = cum[i] - cum[i - 1]; hs[i] = Math.max(hs[i - 1] - MAXS * ds, Math.min(hs[i - 1] + MAXS * ds, hs[i])); }
      for (let i = hs.length - 2; i >= 0; i--) { const ds = cum[i + 1] - cum[i]; hs[i] = Math.max(hs[i + 1] - MAXS * ds, Math.min(hs[i + 1] + MAXS * ds, hs[i])); }
    }
    const road = { name: D.name, w: D.w, surf: D.surf, pts, prof: pts.map(([x, z], i) => [x, z, hs[i]]), len: total, loop: !!D.loop };
    I.roads.push(road);
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-6) continue;
      const s = { ax, az, bx, bz, ha: hs[i - 1], hb: hs[i], len, ux: (bx - ax) / len, uz: (bz - az) / len, half: D.w / 2, road, i: i - 1 };
      SEGS.push(s);
      const m = D.w / 2 + ROAD_BLEND + 6;
      gridAdd('segs', s, Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m);
    }
  }
  const road = name => I.roads.find(r => r.name === name);
  // punkt langs en vej: t = 0..1 af længden, side = meter til venstre (+) / højre (−) for kørselsretningen
  function along(name, t, side) {
    const r = road(name), target = t * r.len;
    let acc = 0;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], L = Math.hypot(bx - ax, bz - az);
      if (acc + L >= target || i === r.pts.length - 1) {
        const k = L ? Math.min(1, (target - acc) / L) : 0, ux = (bx - ax) / (L || 1), uz = (bz - az) / (L || 1);
        return { x: ax + (bx - ax) * k + uz * (side || 0), z: az + (bz - az) * k - ux * (side || 0), yaw: Math.atan2(ux, uz) };
      }
      acc += L;
    }
  }

  // ---- pladser (flade, uden at være veje) ----
  function addArea(name, x, z, w, d, rot, surf, minH) {
    const a = { name, x, z, w, d, rot: rot || 0, c: Math.cos(rot || 0), s: Math.sin(rot || 0), surf: surf || 'asphalt', h: 0, minH: minH == null ? 1.5 : minH };
    a.h = Math.max(a.minH, heightAt(x, z));
    I.areas.push(a);
    const m = Math.hypot(w, d) / 2 + AREA_BLEND + 2;
    gridAdd('areas', a, x - m, z - m, x + m, z + m);
    return a;
  }
  const tang = deg => Math.PI / 2 - deg * Math.PI / 180;          // rotation så pladsens lange side følger ringvejen
  const [hx, hz] = ringOff(135, 45);
  const harbor = addArea('harbor', hx, hz, 100, 56, tang(135), 'asphalt', 1.6);
  const plaza = addArea('plaza', -240, 50, 66, 66, 0);
  const cityLot = addArea('citylot', -400, 52, 52, 34, 0);
  const apron = addArea('apron', 392, 128, 70, 56, 0);
  const vp = road('mountain').pts[road('mountain').pts.length - 1];
  const view = addArea('viewpoint', vp[0] + 10, vp[1] - 8, 34, 30, 0.3, 'asphalt');
  const [bx2, bz2] = ringOff(100, 26);
  const beachLot = addArea('beachlot', bx2, bz2, 40, 22, tang(100), 'asphalt', 1.4);

  // ---- vej-højder afstemt: hvor veje mødes/krydser (og i bjergvejens hårnåle) skal de ligge i SAMME højde, og en plads
  // ligger i samme højde som vejene langs den – ellers bliver der trin i jorden (og vejene ses i to højder). Byen og lufthavnen
  // er flade plateauer (hårdt); resten er bløde bindinger (gennemsnit) med hårdt hældningsloft: 16 % på lige vej, 4 % i
  // skarpe sving, 3 % i og omkring et kryds.
  (function reconcileRoads() {
    const MAXS = 0.16, JUNC_S = 0.03, JUNC_R = 10, BEND_S = 0.04, roads = I.roads, areas = I.areas;
    let H = roads.map(r => r.prof.map(p => p[2]));
    const cum = roads.map(r => { const c = [0]; for (let i = 1; i < r.pts.length; i++) c.push(c[i - 1] + Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1])); return c; });
    const along = (ri, a, b) => { const d = Math.abs(a - b), L = roads[ri].len; return roads[ri].loop ? Math.min(d, L - d) : d; };
    const links = roads.map(r => r.pts.map(() => [])), onArea = roads.map(r => r.pts.map(() => []));
    // plateauer: byen og lufthavnen ligger på flad grund – alle veje og pladser derinde får én fælles højde (vejenes gennemsnit)
    const HUBS = [{ x0: -452, x1: -188, z0: -82, z1: 102 }, { x0: 352, x1: 500, z0: -75, z1: 345 }];
    const hubOf = (x, z) => HUBS.find(q => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1);
    for (const q of HUBS) { let sm = 0, n = 0; roads.forEach((r, ri) => r.pts.forEach(([x, z], i) => { if (hubOf(x, z) === q) { sm += H[ri][i]; n++; } })); q.h = n ? sm / n : 2; }
    const pins = roads.map(r => r.pts.map(([x, z]) => { const q = hubOf(x, z); return q ? q.h : null; }));
    const fixedA = areas.map(a => { const q = hubOf(a.x, a.z); return q ? Math.max(a.minH, q.h) : null; });
    const maxs = roads.map(r => r.pts.map(() => MAXS));
    roads.forEach((r, ri) => {                                         // skarpe sving (> 60° inden for 30 m): næsten flade, som rigtige hårnåle
      const P = r.pts, hd = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; return Math.atan2(b[0] - a[0], b[1] - a[1]); });
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length && cum[ri][j] - cum[ri][i] <= 30; j++) {
        if (Math.abs(Math.atan2(Math.sin(hd[j] - hd[i]), Math.cos(hd[j] - hd[i]))) > Math.PI / 3) { for (let k = i; k <= j; k++) maxs[ri][k] = Math.min(maxs[ri][k], BEND_S); }
      }
    });
    roads.forEach((r, ri) => r.pts.forEach(([x, z], i) => {
      areas.forEach((a, ai) => { const o = areaOut(a, x, z); if (o <= r.w / 2 + 2) onArea[ri][i].push(ai); if (o <= r.w / 2 + JUNC_R) maxs[ri][i] = JUNC_S; });
      const c = cellAt(x, z); if (!c) return;
      for (const sg of c.segs) {
        const t = Math.max(0, Math.min(sg.len, (x - sg.ax) * sg.ux + (z - sg.az) * sg.uz)), d = Math.hypot(x - sg.ax - sg.ux * t, z - sg.az - sg.uz * t);
        if (d > r.w / 2 + sg.half + JUNC_R) continue;
        const sj = roads.indexOf(sg.road);
        if (sj === ri && along(ri, cum[ri][sg.i] + t, cum[ri][i]) < 1.5 * d + 2 * r.w) continue;   // egne naboer (vejen er næsten lige imellem) – men en hårnåls to ben bindes
        maxs[ri][i] = JUNC_S;                                         // i og lige omkring et kryds: fladt
        if (d <= r.w / 2 + sg.half + 1) links[ri][i].push([sj, sg.i, t / sg.len]);
      }
    }));
    const limit = (hs, c, ms, pin) => {
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 1; i < hs.length; i++) { const ds = (c[i] - c[i - 1]) * Math.min(ms[i], ms[i - 1]); if (pin[i] == null) hs[i] = Math.max(hs[i - 1] - ds, Math.min(hs[i - 1] + ds, hs[i])); }
        for (let i = hs.length - 2; i >= 0; i--) { const ds = (c[i + 1] - c[i]) * Math.min(ms[i], ms[i + 1]); if (pin[i] == null) hs[i] = Math.max(hs[i + 1] - ds, Math.min(hs[i + 1] + ds, hs[i])); }
      }
    };
    let AH = areas.map(a => a.h);
    for (let it = 0; it < 150; it++) {
      const sum = areas.map(() => [0, 0]);                             // pladsens højde = gennemsnittet af vej-punkterne langs den
      onArea.forEach((v, ri) => v.forEach((L, i) => { for (const ai of L) { sum[ai][0] += H[ri][i]; sum[ai][1]++; } }));
      AH = areas.map((a, ai) => fixedA[ai] != null ? fixedA[ai] : Math.max(a.minH, sum[ai][1] ? sum[ai][0] / sum[ai][1] : AH[ai]));
      const N = H.map((hs, ri) => hs.map((h, i) => {
        if (pins[ri][i] != null) return pins[ri][i];
        const L = links[ri][i], A = onArea[ri][i];
        if (!L.length && !A.length) { const a = hs[i - 1] ?? h, b = hs[i + 1] ?? h; return (a + 6 * h + b) / 8; }   // let udglatning: ingen knæk hvor reglerne skifter
        let sm = h, n = 1;
        for (const [sj, k, f] of L) { const R2 = H[sj]; sm += R2[k] + ((R2[k + 1] ?? R2[k]) - R2[k]) * f; n++; }
        for (const ai of A) { sm += 2 * AH[ai]; n += 2; }
        return sm / n;
      }));
      N.forEach((hs, ri) => limit(hs, cum[ri], maxs[ri], pins[ri]));
      H = N;
    }
    areas.forEach((a, ai) => { a.h = AH[ai]; });
    roads.forEach((r, ri) => r.prof.forEach((p, i) => { p[2] = H[ri][i]; }));
    for (const sg of SEGS) { const hs = H[roads.indexOf(sg.road)]; sg.ha = hs[sg.i]; sg.hb = hs[sg.i + 1]; }
  })();

  // ---- ramper ----
  function addRamp(x, z, yaw, len, w, h) {
    const r = { x, z, yaw, len, w, h, fx: Math.sin(yaw), fz: Math.cos(yaw), base: heightAt(x, z) };
    I.ramps.push(r);
    const m = len + w + 2;
    gridAdd('ramps', r, x - m, z - m, x + m, z + m);
    return r;
  }
  const rw = along('runway', 0.62, -13);
  const rampRunway = addRamp(rw.x, rw.z, rw.yaw + Math.PI, 14, 8, 3.2);           // kør nordpå op ad den
  const rampApron = addRamp(apron.x - 20, apron.z + 14, Math.PI / 2, 12, 7, 2.4);
  const rampHarbor = addRamp(harbor.x - 30 * harbor.c, harbor.z + 30 * harbor.s, harbor.rot + Math.PI / 2, 12, 7, 2.6);   // kør langs midtergaden
  const rampBeach = addRamp(beachLot.x + 26 * beachLot.c, beachLot.z - 26 * beachLot.s, beachLot.rot + Math.PI / 2, 13, 8, 2.8);   // fra p-pladsen ud over stranden
  const fr = along('forest-2', 0.62, 0);
  const rampForest = addRamp(fr.x, fr.z, fr.yaw, 12, 8, 2.2);

  // ---- faste ting ----
  const near = (x, z, rad) => {                                 // optaget af vej, plads, rampe, bygning eller pæl?
    const ri = roadInfo(x, z);
    if (ri && ri.d < ri.road.w / 2 + rad) return true;
    const c = cellAt(x, z);
    if (!c) return true;
    for (const a of c.areas) if (areaOut(a, x, z) < rad) return true;
    for (const r of c.ramps) if (Math.hypot(x - r.x - r.fx * r.len / 2, z - r.z - r.fz * r.len / 2) < r.len / 2 + rad + 2) return true;
    for (const o of c.solids) {
      if (o.t === 'post' && Math.hypot(x - o.x, z - o.z) < o.r + rad) return true;
      if (o.t === 'box' && Math.hypot(x - o.x, z - o.z) < Math.hypot(o.w, o.d) / 2 + rad) return true;
    }
    return false;
  };
  function footprintFree(x, z, w, d, rot, gap, onAreas) {
    const c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
      const lx = (i / 6 - 0.5) * (w + gap * 2), lz = (j / 6 - 0.5) * (d + gap * 2), px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
      const ri = roadInfo(px, pz);
      if (ri && ri.d < ri.road.w / 2 + 0.5) return false;
      if (terrain(px, pz) < 0.4 && heightAt(px, pz) < 0.4) return false;
      const cl = cellAt(px, pz);
      if (!cl) return false;
      if (!onAreas && cl.areas.some(a => areaOut(a, px, pz) === 0)) return false;
      if (cl.ramps.some(r => rampHeight(r, px, pz) > -1e8)) return false;
    }
    return !I.buildings.some(b => Math.abs(b.x - x) < (b.w + b.d) / 2 + (w + d) / 2 && Math.abs(b.z - z) < (b.w + b.d) / 2 + (w + d) / 2
      && Math.hypot(b.x - x, b.z - z) < Math.hypot(b.w, b.d) / 2 + Math.hypot(w, d) / 2 + gap - 1);
  }
  const PAL = ['#e8d5b0', '#d9b48f', '#c98f6b', '#f0e2c4', '#b7a28a', '#9fb6c3', '#d7c7a1', '#e3a07a', '#c4b8a8', '#a9c4a0'];
  function addBuilding(kind, x, z, w, d, h, rot, color, opts) {
    rot = rot || 0;
    const b = Object.assign({ kind, x, z, w, d, h, rot, color: color || PAL[Math.floor(rnd() * PAL.length)], base: heightAt(x, z) }, opts || {});
    I.buildings.push(b);
    const o = { t: 'box', x, z, w, d, c: Math.cos(rot), s: Math.sin(rot), top: b.base + h, ref: b };
    const m = Math.hypot(w, d) / 2 + 3;
    gridAdd('solids', o, x - m, z - m, x + m, z + m);
    return b;
  }
  function tryBuilding(kind, x, z, w, d, h, rot, opts) {
    if (!footprintFree(x, z, w, d, rot || 0, 1, opts && opts.onAreas)) return null;
    return addBuilding(kind, x, z, w, d, h, rot, null, opts);
  }
  function addPost(kind, x, z, r, h, color) {
    const p = { kind, x, z, r, h, color, base: heightAt(x, z) };
    I.posts.push(p);
    gridAdd('solids', { t: 'post', x, z, r, top: p.base + h, ref: p }, x - r - 3, z - r - 3, x + r + 3, z + r + 3);
    return p;
  }
  function addRail(ax, az, bx, bz) {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.5) return;
    const R2 = { a: [ax, az], b: [bx, bz] };
    I.rails.push(R2);
    gridAdd('solids', { t: 'rail', ax, az, len, ux: (bx - ax) / len, uz: (bz - az) / len, top: Math.max(heightAt(ax, az), heightAt(bx, bz)) + 0.8, ref: R2 },
      Math.min(ax, bx) - 3, Math.min(az, bz) - 3, Math.max(ax, bx) + 3, Math.max(az, bz) + 3);
  }

  // by: garage, værksted, blokke
  const garageB = addBuilding('garage', -320, 37, 30, 24, 9, 0, '#3a3d44', { door: true });
  I.garage = { x: -320, z: 21, yaw: 0, r: 6 };
  const shopB = addBuilding('workshop', -400, -23, 26, 18, 8, Math.PI, '#5a4a3a', { door: true });
  I.repairs.push({ x: -400, z: -4, r: 7, name: 'City Workshop' });
  I.spawn = { x: -330, z: 10, yaw: Math.PI / 2 };
  const blocks = [[-440, -70, -360, 10], [-360, -70, -280, 10], [-280, -70, -200, 10], [-440, 10, -360, 90], [-360, 10, -280, 90]];
  for (const [x0, z0, x1, z1] of blocks) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const cx = lerpW(x0 + 12, x1 - 12, (i + 0.5) / 2) + rr(-3, 3), cz = lerpW(z0 + 12, z1 - 12, (j + 0.5) / 2) + rr(-3, 3);
    tryBuilding('house', cx, cz, rr(16, 24), rr(16, 24), rr(7, 22), 0);
  }
  for (let x = -430; x <= -210; x += 28) { tryBuilding('house', x + rr(-3, 3), -92 - rr(0, 6), rr(14, 20), rr(12, 16), rr(6, 12), 0); tryBuilding('house', x + rr(-3, 3), 112 + rr(0, 6), rr(14, 20), rr(12, 16), rr(6, 12), 0); }
  for (let x = -180; x <= -70; x += 26) for (const sd of [-1, 1]) { const p = along('main-east', (x + 200) / road('main-east').len, sd * 20); tryBuilding('house', p.x, p.z, rr(14, 18), rr(12, 16), rr(6, 14), p.yaw); }
  // havn: containere, pakhuse, kraner, pullerter
  const CC = ['#c0392b', '#2471a3', '#d68910', '#1e8449', '#7d3c98', '#a04000', '#17a589'];
  for (let i = -4; i <= 4; i++) for (const row of [-14, 12]) {
    if (i === 0 || i === 1) continue;                              // en bred gade midt igennem
    const lx = i * 9, lz = row, x = harbor.x + lx * harbor.c + lz * harbor.s, z = harbor.z - lx * harbor.s + lz * harbor.c;
    addBuilding('container', x, z, 2.5, 12, 2.6 * (1 + (rnd() < 0.35)), harbor.rot, CC[Math.floor(rnd() * CC.length)]);
  }
  for (const k of [-1, 1]) { const p = ringOff(135 + k * 9, -42); tryBuilding('warehouse', p[0], p[1], 40, 20, 12, tang(135 + k * 9)); }
  for (const lx of [-40, 40]) for (const dl of [-3, 3]) {                  // kraner (4 ben) ude ved kajen
    const lz = 24, x = harbor.x + (lx + dl) * harbor.c + lz * harbor.s, z = harbor.z - (lx + dl) * harbor.s + lz * harbor.c;
    addPost('crane', x, z, 0.6, 22, '#e0a020');
  }
  for (let i = -5; i <= 5; i++) { const lx = i * 9, lz = 27, x = harbor.x + lx * harbor.c + lz * harbor.s, z = harbor.z - lx * harbor.s + lz * harbor.c; addPost('bollard', x, z, 0.3, 0.9, '#333'); }
  I.repairs.push({ x: harbor.x - 36 * harbor.s, z: harbor.z - 36 * harbor.c, r: 7, name: 'Harbor Garage' });
  // lufthavn: hangarer + tårn
  tryBuilding('hangar', 370, 60, 34, 26, 12, 0);
  tryBuilding('hangar', 370, 30, 34, 26, 12, 0);
  tryBuilding('tower', 405, 175, 7, 7, 24, 0);
  I.repairs.push({ x: apron.x - 34, z: apron.z + 18, r: 7, name: 'Airfield Hangar' });
  // strand: hytter; udsigtspunkt: hytte
  for (const dg of [80, 94, 108]) { const p = ringOff(dg, 46); tryBuilding('hut', p[0], p[1], 6, 5, 3.5, tang(dg)); }
  tryBuilding('hut', view.x + 8, view.z - 8, 8, 6, 4, 0.3, { onAreas: true });
  // gårde i landet
  for (const [x, z] of [[-120, 200], [200, 250], [-560, 160], [120, -360], [-150, 420]]) tryBuilding('farm', x, z, rr(14, 22), rr(10, 14), rr(6, 9), rr(0, 3));

  // autoværn hvor vejen ligger højt over terrænet (bjergvejen, ringvejen ved klipperne)
  for (const r of I.roads) {
    if (r.name !== 'mountain' && r.name !== 'ring') continue;
    for (const sd of [-1, 1]) {
      let run = null;
      for (let i = 1; i < r.prof.length; i++) {
        const [ax, az, ah] = r.prof[i - 1], [bx, bz] = r.prof[i], L = Math.hypot(bx - ax, bz - az) || 1, nx = (bz - az) / L * sd, nz = -(bx - ax) / L * sd;
        const off = r.w / 2 + 0.9, px = ax + nx * off, pz = az + nz * off, qx = bx + nx * off, qz = bz + nz * off;
        const drop = ah - terrain(ax + nx * (r.w / 2 + 8), az + nz * (r.w / 2 + 8));
        const ri = roadInfo((px + qx) / 2, (pz + qz) / 2), clear = !ri || ri.road === r ? !(ri && ri.d < r.w / 2 + 0.4) : ri.d > ri.road.w / 2 + 2;
        const ok = drop > 3 && clear && !(cellAt(px, pz) || { areas: [] }).areas.some(a => areaOut(a, px, pz) < 2);
        if (ok) addRail(px, pz, qx, qz);
      }
    }
  }

  // træer (faste), sten på bjerget
  let n = 0;
  for (let k = 0; k < 4000 && n < 260; k++) {
    const x = rr(-640, -120), z = rr(-640, -110);
    if (terrain(x, z) < 1.5 || near(x, z, 5)) continue;
    addPost('tree', x, z, 0.45, rr(7, 13), null); n++;
  }
  for (let k = 0, m = 0; k < 3000 && m < 140; k++) {
    const a = rr(0, Math.PI * 2), d = rr(0.15, 0.82), x = Math.cos(a) * coastR(a) * d, z = Math.sin(a) * coastR(a) * d;
    if (x > -460 && x < -180 && z > -100 && z < 130) continue;         // ikke i byen
    if (terrain(x, z) < 1.5 || near(x, z, 6)) continue;
    addPost('tree', x, z, 0.45, rr(6, 11), null); m++;
  }
  for (let k = 0, m = 0; k < 2000 && m < 40; k++) {
    const x = MOUNT.x + rr(-180, 180), z = MOUNT.z + rr(-180, 180);
    if (terrain(x, z) < 30 || near(x, z, 6)) continue;
    addPost('rock', x, z, rr(1.2, 2.6), rr(1.5, 3.5), '#8a8178'); m++;
  }

  // ---- ting der flytter sig (Task 5 styrer dem; her kun hvor de står) ----
  const prop = (type, x, z, yaw, extra) => { I.props.push(Object.assign({ type, x, z, yaw: yaw || 0 }, extra || {})); };
  for (const r of I.roads) {
    if (!/^city|main-east/.test(r.name)) continue;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
      for (let s = 14; s < L - 6; s += 30) for (const sd of [-1, 1]) {
        const off = r.w / 2 + 1.6, x = ax + ux * s + uz * off * sd, z = az + uz * s - ux * off * sd;
        if (!near(x, z, 0.8) && (r.name !== 'main-east' || x < -60)) prop('lamp', x, z, 0);
      }
    }
  }
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; prop(i % 2 ? 'bench' : 'bin', plaza.x + Math.cos(a) * 30, plaza.z + Math.sin(a) * 30, -a); }
  for (const [dx, dz] of [[-24, -24], [24, -24], [-24, 24], [24, 24]]) prop('smalltree', plaza.x + dx, plaza.z + dz, 0);
  for (let i = 0; i < 6; i++) for (const row of [-9, 9]) prop('parked', cityLot.x - 20 + i * 8, cityLot.z + row, row < 0 ? 0 : Math.PI, { car: i * 2 + (row > 0) });
  for (let i = 0; i < 14; i++) { const p = along('city-mid', 0.08 + i * 0.065, 9.5); if (!near(p.x, p.z, 0.6)) prop('mailbox', p.x, p.z, p.yaw); }
  for (let i = 0; i < 18; i++) { const lx = rr(-44, 44), lz = rr(-4, 4); prop(rnd() < 0.5 ? 'barrel' : 'crate', harbor.x + lx * harbor.c + lz * harbor.s, harbor.z - lx * harbor.s + lz * harbor.c, rr(0, 3)); }
  for (let i = 0; i < 5; i++) { const lx = -40 + i * 7, lz = -24; prop('parked', harbor.x + lx * harbor.c + lz * harbor.s, harbor.z - lx * harbor.s + lz * harbor.c, harbor.rot, { car: 20 + i }); }
  for (let dg = 62; dg <= 118; dg += 4) { const p = ringOff(dg, rr(28, 60)); if (!near(p[0], p[1], 1.5)) prop(rnd() < 0.5 ? 'umbrella' : 'smalltree', p[0], p[1], rr(0, 3)); }
  for (let i = 0; i < 6; i++) { const lx = -16 + i * 6.5; prop('parked', beachLot.x + lx * beachLot.c, beachLot.z - lx * beachLot.s, beachLot.rot, { car: 30 + i }); }
  for (let k = 0, m = 0; k < 1500 && m < 70; k++) {                      // små træer i skoven (knækker)
    const x = rr(-600, -140), z = rr(-600, -120);
    if (terrain(x, z) < 1.5 || near(x, z, 3)) continue;
    const ri = roadInfo(x, z); if (!ri || ri.d > 22) continue;
    prop('smalltree', x, z, 0); m++;
  }
  for (let i = 0; i < 16; i++) { const p = along('forest-1', 0.15 + i * 0.012, 7.5); prop('fence', p.x, p.z, p.yaw); }
  for (const [nm, t] of [['ring', 0.1], ['ring', 0.35], ['ring', 0.6], ['ring', 0.85], ['main-east', 0.5], ['beach-rd', 0.5], ['harbor-rd', 0.5], ['mountain', 0.05]]) {
    const p = along(nm, t, -(road(nm).w / 2 + 2.5)); if (!near(p.x, p.z, 0.8)) prop('sign', p.x, p.z, p.yaw);
  }
  for (let i = 0; i < 10; i++) { const p = along('runway', 0.2 + i * 0.04, 6); prop('cone', p.x, p.z, 0); }

  // ---- udfordringer ----
  const CH = I.challenges;
  const ring = (ch) => { CH.push(ch); return ch; };
  const pt = (nm, t, side) => { const p = along(nm, t, side || 0); return [p.x, p.z]; };
  const atArea = (a, side) => { const p = roadInfo(a.x, a.z); return p ? [a.x + (p.x - a.x) * side, a.z + (p.z - a.z) * side] : [a.x, a.z]; };
  // drift-zoner: start-ringen er ved kanten tæt på vejen, zonen er pladsen
  const DR = [[8000, 20000, 45000], [400, 900, 1600]];
  ring({ id: 'drift-runway', type: 'drift', name: 'Runway Drift', at: pt('runway', 0.25, 0), zone: [...pt('runway', 0.32, 0), 70], time: 45, goals: DR[0], reward: [300, 700, 1400] });
  ring({ id: 'drift-plaza', type: 'drift', name: 'Plaza Drift', at: [plaza.x, plaza.z - 30], zone: [plaza.x, plaza.z, 40], time: 40, goals: [6000, 15000, 32000], reward: [250, 600, 1200] });
  ring({ id: 'drift-harbor', type: 'drift', name: 'Container Drift', at: atArea(harbor, 0.8), zone: [harbor.x, harbor.z, 48], time: 40, goals: [6000, 15000, 32000], reward: [250, 600, 1200] });
  ring({ id: 'drift-hairpins', type: 'drift', name: 'Hairpin Drift', at: pt('mountain', 0.12, 0), zone: [...pt('mountain', 0.5, 0), 140], time: 60, goals: [8000, 20000, 45000], reward: [400, 900, 1800] });
  ring({ id: 'drift-apron', type: 'drift', name: 'Apron Drift', at: atArea(apron, 0.75), zone: [apron.x, apron.z, 42], time: 40, goals: [6000, 15000, 32000], reward: [250, 600, 1200] });
  ring({ id: 'drift-beach', type: 'drift', name: 'Beach Lot Drift', at: atArea(beachLot, 0.6), zone: [beachLot.x, beachLot.z, 34], time: 35, goals: [4000, 10000, 22000], reward: [200, 500, 1000] });
  // hop: ringen 45 m før rampen på dens akse
  const reachable = (x, z) => { const ri = roadInfo(x, z), c = cellAt(x, z); return heightAt(x, z) > 0.5 && ((ri && ri.d <= 12) || (c && c.areas.some(a => areaOut(a, x, z) === 0))); };
  const jump = (id, name, r, goals) => {
    let d = 45; while (d > 14 && !reachable(r.x - r.fx * d, r.z - r.fz * d)) d -= 3;        // ringen så langt før rampen som muligt, men på vej/plads
    ring({ id, type: 'jump', name, at: [r.x - r.fx * d, r.z - r.fz * d], ramp: I.ramps.indexOf(r), goals, reward: [200, 500, 1000] });
  };
  jump('jump-runway', 'Runway Launch', rampRunway, [30, 50, 75]);
  jump('jump-apron', 'Apron Hop', rampApron, [20, 35, 50]);
  jump('jump-harbor', 'Harbor Leap', rampHarbor, [20, 35, 50]);
  jump('jump-beach', 'Beach Jump', rampBeach, [22, 38, 55]);
  jump('jump-forest', 'Forest Jump', rampForest, [18, 30, 45]);
  // tidskørsler: checkpoints langs vejene
  const cps = (list) => list.map(([nm, t]) => pt(nm, t, 0));
  const trial = (id, name, list, rew) => {
    const c = cps(list), at = c.shift();
    let L = 0, p = at; for (const q of c) { L += Math.hypot(q[0] - p[0], q[1] - p[1]) * 1.15; p = q; }
    ring({ id, type: 'time', name, at, cps: c, goals: [Math.round(L / 18), Math.round(L / 24), Math.round(L / 30)], reward: rew });
  };
  trial('time-city', 'City Sprint', [['city-mid', 0.15], ['city-mid', 0.95], ['city-x4', 0.9], ['city-s', 0.1], ['city-x1', 0.3], ['city-n', 0.6], ['city-x3', 0.6]], [250, 600, 1200]);
  trial('time-coast', 'Coast Run', [['ring', 0.52], ['ring', 0.58], ['ring', 0.64], ['ring', 0.70], ['ring', 0.76]], [300, 700, 1400]);
  trial('time-mountain', 'Mountain Climb', [['mountain', 0.02], ['mountain', 0.25], ['mountain', 0.5], ['mountain', 0.75], ['mountain', 0.98]], [400, 900, 1800]);
  trial('time-forest', 'Forest Rally', [['forest-1', 0.1], ['forest-1', 0.4], ['forest-2', 0.2], ['forest-3', 0.5], ['forest-3', 0.95]], [350, 800, 1600]);
  trial('time-airport', 'Airport Dash', [['main-east', 0.25], ['main-east', 0.5], ['main-east', 0.75], ['runway', 0.6], ['runway', 0.05]], [300, 700, 1400]);
  trial('time-harbor', 'Harbor Haul', [['harbor-rd', 0.95], ['harbor-rd', 0.6], ['harbor-rd', 0.2], ['city-s', 0.6], ['city-mid', 0.5]], [250, 600, 1200]);
  // keglebaner: kegler i et mønster på en plads; væltede kegler inden for tiden
  const coneRun = (id, name, a, n, time, goals) => {
    const at = atArea(a, 0.7), cones = [];
    for (let i = 0; i < n; i++) {
      const ang = i / n * Math.PI * 2, rad = (i % 2 ? 0.55 : 0.85) * Math.min(a.w, a.d) / 2.4;
      cones.push([a.x + Math.cos(ang) * rad, a.z + Math.sin(ang) * rad]);
    }
    for (const [x, z] of cones) prop('cone', x, z, 0, { chal: id });
    ring({ id, type: 'cones', name, at, zone: [a.x, a.z, Math.max(a.w, a.d) / 2 + 6], time, goals, cones: n, reward: [200, 500, 1000] });
  };
  coneRun('cones-plaza', 'Plaza Cone Smash', plaza, 24, 25, [8, 16, 22]);
  coneRun('cones-apron', 'Apron Cones', apron, 24, 25, [8, 16, 22]);
  coneRun('cones-harbor', 'Harbor Cones', harbor, 20, 25, [7, 13, 18]);
  coneRun('cones-beach', 'Beach Cones', beachLot, 16, 20, [5, 10, 14]);
  // fartkameraer: fart når man passerer
  const cam = (id, name, nm, t, goals) => ring({ id, type: 'speed', name, at: pt(nm, t, 0), goals, reward: [150, 400, 900] });
  cam('speed-runway', 'Runway Radar', 'runway', 0.85, [180, 250, 320]);
  cam('speed-east', 'East Highway Radar', 'ring', 0.02, [150, 210, 270]);
  cam('speed-south', 'South Highway Radar', 'ring', 0.24, [150, 210, 270]);
  cam('speed-main', 'Main Road Radar', 'main-east', 0.62, [140, 190, 240]);
  for (const c of CH) { c.x = c.at[0]; c.z = c.at[1]; }

  // ---- 30 stjerner tæt på vejene ----
  const SP = [['ring', 0.05], ['ring', 0.17], ['ring', 0.29], ['ring', 0.41], ['ring', 0.53], ['ring', 0.65], ['ring', 0.77], ['ring', 0.89],
    ['mountain', 0.2], ['mountain', 0.45], ['mountain', 0.7], ['mountain', 0.97], ['forest-1', 0.3], ['forest-1', 0.8], ['forest-2', 0.25],
    ['forest-2', 0.45], ['forest-2', 0.9], ['forest-3', 0.5], ['city-n', 0.3], ['city-s', 0.7], ['city-x2', 0.5], ['main-east', 0.45],
    ['main-east', 0.85], ['beach-rd', 0.3], ['beach-rd', 0.75], ['harbor-rd', 0.4], ['harbor-rd', 0.9], ['runway', 0.1], ['runway', 0.95], ['west-ave', 0.5]];
  SP.forEach(([nm, t], i) => {
    const r = road(nm);
    for (const side of [1, -1, 0.5, -0.5]) {
      const p = along(nm, t, side * Math.min(r.w / 2 + 6, 12));
      if (terrain(p.x, p.z) > 0.5 && heightAt(p.x, p.z) > 0.5 && !near(p.x, p.z, 1.2) || side === -0.5) { I.stars.push([p.x, p.z]); break; }
    }
  });
})();

function lerpW(a, b, t) { return a + (b - a) * t; }
// hårnålesving: hvert knæk bliver en blød kurve (kvadratisk Bézier mellem punkter et stykke inde på hvert ben)
function filletPath(pts) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const A = pts[i - 1], B = pts[i], C = pts[i + 1];
    const l1 = Math.hypot(B[0] - A[0], B[1] - A[1]), l2 = Math.hypot(C[0] - B[0], C[1] - B[1]), k = Math.min(0.4 * l1, 0.4 * l2, 46);
    const P1 = [B[0] - (B[0] - A[0]) / l1 * k, B[1] - (B[1] - A[1]) / l1 * k], P2 = [B[0] + (C[0] - B[0]) / l2 * k, B[1] + (C[1] - B[1]) / l2 * k];
    for (let j = 0; j <= 12; j++) {
      const t = j / 12, u = 1 - t;
      out.push([u * u * P1[0] + 2 * u * t * B[0] + t * t * P2[0], u * u * P1[1] + 2 * u * t * B[1] + t * t * P2[1]]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
function resample(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / step));
    for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  return out;
}
