'use strict';
// ===== Tune Island – ting der flytter sig =====
// Lette ting (kegler, tønder, ...) flyver og vælter; lygtepæle bøjer og bliver stående skævt; små træer knækker og vælter;
// parkerede biler skubbes, glider og får buler. Ting "sover" indtil de rammes (kun vågne ting regnes hver frame) og
// kommer hjem igen, når de har været væltet i 30 s og bilen er mere end 150 m væk.
// Bilen er en kapsel (to cirkler, r 0,95, ±1,3 m) som fejes fra sidste frames position, så selv 130 m/s rammer en kegle.

const PROP_TYPES = {
  cone: { m: 5, r: 0.35, h: 0.75, kind: 'light', lie: true },
  barrel: { m: 30, r: 0.45, h: 1.0, kind: 'light', lie: true },
  bin: { m: 15, r: 0.35, h: 1.0, kind: 'light', lie: true },
  mailbox: { m: 20, r: 0.3, h: 1.3, kind: 'light', lie: true },
  bench: { m: 40, r: 0.45, h: 0.9, kind: 'light', half: 0.8 },
  fence: { m: 25, r: 0.25, h: 1.1, kind: 'light', half: 1.2, lie: true },
  crate: { m: 20, r: 0.5, h: 1.0, kind: 'light' },
  umbrella: { m: 8, r: 0.4, h: 2.4, kind: 'light', lie: true },
  sign: { m: 15, r: 0.3, h: 2.2, kind: 'light', lie: true },
  smalltree: { m: 60, r: 0.35, h: 4.5, kind: 'snap' },
  lamp: { m: 150, r: 0.22, h: 6.5, kind: 'bend' },
  parked: { m: 1200, r: 0.92, h: 1.4, kind: 'heavy', half: 1.3 },
};
const CAR_HALF = 1.3, CAR_RAD = 0.95;
let props = [];
const awakeProps = new Set(), knockedProps = new Set();
const propStats = { updated: 0 };
const knockLog = [];                                                  // {type, chal, x, z} – score.js læser og tømmer
const PCELL = 32, PGN = 54, POFF = PGN * PCELL / 2;
let PGRID = [];
const pcellIdx = (x, z) => {
  const i = Math.floor((x + POFF) / PCELL), j = Math.floor((z + POFF) / PCELL);
  return i >= 0 && j >= 0 && i < PGN && j < PGN ? j * PGN + i : -1;
};
function pcellSet(p) {
  const k = pcellIdx(p.x, p.z);
  if (k === p.cell) return;
  if (p.cell >= 0) { const a = PGRID[p.cell], i = a.indexOf(p); if (i >= 0) a.splice(i, 1); }
  p.cell = k;
  if (k >= 0) PGRID[k].push(p);
}

function makeProp(type, x, z, yaw, extra) {
  const T = PROP_TYPES[type], y = heightAt(x, z);
  const p = Object.assign({ type, T, x, y, z, yaw: yaw || 0, vx: 0, vy: 0, vz: 0, spin: 0, tilt: 0, tiltDir: 0, tiltV: 0, tiltTo: 0,
    awake: false, knocked: false, solid: true, dmg: 0, kt: 0, rest: 0, cell: -1, home: { x, y, z, yaw: yaw || 0 } }, extra || {});
  props.push(p);
  if (!PGRID.length) PGRID = Array.from({ length: PGN * PGN }, () => []);
  pcellSet(p);
  return p;
}
function spawnProps() {
  props = []; PGRID = Array.from({ length: PGN * PGN }, () => []);
  awakeProps.clear(); knockedProps.clear(); knockLog.length = 0;
  for (const d of ISLAND.props) makeProp(d.type, d.x, d.z, d.yaw, d.chal ? { chal: d.chal } : d.car != null ? { car: d.car } : null);
}
function resetProp(p) {
  Object.assign(p, { x: p.home.x, y: p.home.y, z: p.home.z, yaw: p.home.yaw, vx: 0, vy: 0, vz: 0, spin: 0, tilt: 0, tiltV: 0, tiltTo: 0,
    awake: false, knocked: false, solid: true, dmg: 0, kt: 0, rest: 0 });
  awakeProps.delete(p); knockedProps.delete(p); pcellSet(p);
}
function resetProps() { for (const p of [...knockedProps, ...awakeProps]) resetProp(p); }
function wake(p) { p.awake = true; p.rest = 0; awakeProps.add(p); }
function knock(p) {
  wake(p);
  if (p.knocked) return;
  p.knocked = true; p.kt = 0; knockedProps.add(p);
  knockLog.push({ type: p.type, chal: p.chal || null, x: p.x, z: p.z });
}

// korteste afstand mellem to linjestykker (2D) → sætter _ss.d og nærmeste punkter (cx,cz) på det første, (px,pz) på det andet
const _ss = { d: 0, cx: 0, cz: 0, px: 0, pz: 0 };
function segSeg(ax, az, bx, bz, cx, cz, dx, dz) {
  const d1x = bx - ax, d1z = bz - az, d2x = dx - cx, d2z = dz - cz, rx = ax - cx, rz = az - cz;
  const a = d1x * d1x + d1z * d1z, e = d2x * d2x + d2z * d2z, f = d2x * rx + d2z * rz;
  let s, t;
  if (a < 1e-9 && e < 1e-9) { s = t = 0; }
  else if (a < 1e-9) { s = 0; t = Math.max(0, Math.min(1, f / e)); }
  else {
    const c = d1x * rx + d1z * rz;
    if (e < 1e-9) { t = 0; s = Math.max(0, Math.min(1, -c / a)); }
    else {
      const b = d1x * d2x + d1z * d2z, den = a * e - b * b;
      s = den > 1e-9 ? Math.max(0, Math.min(1, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.max(0, Math.min(1, -c / a)); } else if (t > 1) { t = 1; s = Math.max(0, Math.min(1, (b - c) / a)); }
    }
  }
  _ss.cx = ax + d1x * s; _ss.cz = az + d1z * s; _ss.px = cx + d2x * t; _ss.pz = cz + d2z * t;
  _ss.d = Math.hypot(_ss.px - _ss.cx, _ss.pz - _ss.cz);
  return _ss;
}

// bilen mod tingene: skubber, vælter, bøjer; returnerer stødene på bilen [{energy, angle}] (angle i bilens ramme, 0 = for)
function hitProps(b, st) {
  const hits = [], mc = st.mass, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
  const hp = b._hp || { x: b.x, z: b.z, yaw: b.yaw };
  const ax = hp.x - Math.sin(hp.yaw) * CAR_HALF, az = hp.z - Math.cos(hp.yaw) * CAR_HALF;   // bagende sidst
  const bx = b.x + fx * CAR_HALF, bz = b.z + fz * CAR_HALF;                                 // forende nu
  b._hp = { x: b.x, z: b.z, yaw: b.yaw };
  const test = p => {
    if (!p.solid) return;
    const T = p.T, hx = Math.sin(p.yaw) * (T.half || 0), hz = Math.cos(p.yaw) * (T.half || 0);
    const s = segSeg(ax, az, bx, bz, p.x - hx, p.z - hz, p.x + hx, p.z + hz), R = CAR_RAD + T.r;
    if (s.d >= R || (p.y > b.y + 1.6 && !b.air)) return;
    let nx, nz;
    if (s.d > 1e-6) { nx = (s.px - s.cx) / s.d; nz = (s.pz - s.cz) / s.d; } else { nx = fx; nz = fz; }
    const over = R - s.d, vn = (b.vx - p.vx) * nx + (b.vz - p.vz) * nz;
    let energy = 0;
    if (T.kind === 'light') {
      if (vn > 0) {
        const j = 1.3 * vn / (1 / mc + 1 / T.m);
        p.vx += j / T.m * nx; p.vz += j / T.m * nz; b.vx -= j / mc * nx; b.vz -= j / mc * nz;
        p.vy = Math.max(p.vy, Math.min(9, 1.5 + 0.22 * vn)); p.spin = (Math.random() - 0.5) * vn * 0.8;
        p.tiltDir = Math.atan2(nx, nz); p.tiltV = vn * 0.6; p.tiltTo = T.lie ? Math.PI / 2 : 0;
        energy = 0.3 * 0.5 * vn * vn * T.m / (mc + T.m);
      }
      p.x += nx * over; p.z += nz * over;
      if (vn > 0.5 || p.knocked) knock(p); else wake(p);
    } else if (T.kind === 'heavy') {
      if (vn > 0) {
        const j = 1.1 * vn / (1 / mc + 1 / T.m);
        p.vx += j / T.m * nx; p.vz += j / T.m * nz; b.vx -= j / mc * nx; b.vz -= j / mc * nz;
        const rx = s.px - p.x, rz = s.pz - p.z;
        p.spin += (rz * nx - rx * nz) * j / (T.m * 2.2);
        energy = 0.5 * vn * vn * T.m / (mc + T.m);
        p.dmg = Math.min(1, p.dmg + energy * DMG_K);
      }
      p.x += nx * over * mc / (mc + T.m); p.z += nz * over * mc / (mc + T.m);
      b.x -= nx * over * T.m / (mc + T.m); b.z -= nz * over * T.m / (mc + T.m);
      if (vn > 0.5 || p.knocked) knock(p); else wake(p);
    } else {                                                        // lygtepæl (bøjer) og lille træ (knækker)
      const bend = T.kind === 'bend', need = bend ? 1.5 : 2;
      if (vn > need) {
        const dv = Math.min(vn, bend ? 6 : 3.5);
        b.vx -= dv * nx; b.vz -= dv * nz;
        energy = 0.5 * dv * dv;
        p.tiltDir = Math.atan2(nx, nz); p.solid = false;
        if (bend) p.tiltTo = Math.min(1.2, 0.35 + vn * 0.04); else { p.tiltTo = Math.PI / 2; p.tiltV = 0.4; }
        knock(p);
      } else {                                                      // langsomt: står fast som en pæl
        if (vn > 0) { b.vx -= vn * nx; b.vz -= vn * nz; }
        b.x -= nx * over; b.z -= nz * over;
      }
    }
    if (energy > 0) {
      const nf = nx * fx + nz * fz, nl = nx * fz - nz * fx;
      hits.push({ energy, angle: Math.atan2(nl, nf), type: p.type });
    }
  };
  const m = 3, x0 = Math.min(ax, bx) - m, x1 = Math.max(ax, bx) + m, z0 = Math.min(az, bz) - m, z1 = Math.max(az, bz) + m;
  if (PGRID.length) {
    const i0 = Math.max(0, Math.floor((x0 + POFF) / PCELL)), i1 = Math.min(PGN - 1, Math.floor((x1 + POFF) / PCELL));
    const j0 = Math.max(0, Math.floor((z0 + POFF) / PCELL)), j1 = Math.min(PGN - 1, Math.floor((z1 + POFF) / PCELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const p of PGRID[j * PGN + i]) if (!p.awake) test(p);
  }
  for (const p of awakeProps) if (p.x > x0 - 3 && p.x < x1 + 3 && p.z > z0 - 3 && p.z < z1 + 3) test(p);
  return hits;
}

function updateProps(dt, carX, carZ) {
  propStats.updated = 0;
  for (const p of awakeProps) {
    propStats.updated++;
    const T = p.T;
    if (T.kind === 'light' || T.kind === 'heavy') {
      if (T.kind === 'light') {
        p.vy -= 9.81 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
        const g = heightAt(p.x, p.z);
        const onGround = p.y <= g + 0.01;
        if (p.y <= g) { p.y = g; p.vy = p.vy < -2 ? -p.vy * 0.3 : 0; }
        if (onGround) { const k = Math.exp(-dt * 2.5); p.vx *= k; p.vz *= k; p.spin *= k; }
        p.tilt += p.tiltV * dt;
        if (onGround) { p.tiltV *= Math.exp(-dt * 4); p.tilt += (p.tiltTo + Math.round((p.tilt - p.tiltTo) / Math.PI) * Math.PI - p.tilt) * Math.min(1, dt * 6); }
      } else {
        const sp = Math.hypot(p.vx, p.vz), ns = Math.max(0, sp - 5 * dt);
        if (sp > 0) { p.vx *= ns / sp; p.vz *= ns / sp; }
        const px = p.x, pz = p.z;
        p.x += p.vx * dt; p.z += p.vz * dt; p.y = heightAt(p.x, p.z);
        const c = collideWorld({ x: p.x, z: p.z, px, pz, y: p.y }, 1.2);   // parkerede biler kan ikke skubbes gennem huse
        if (c) { p.x += c.nx * c.depth; p.z += c.nz * c.depth; const vn = p.vx * c.nx + p.vz * c.nz; if (vn < 0) { p.vx -= vn * c.nx; p.vz -= vn * c.nz; } }
        p.spin *= Math.exp(-dt * 2);
      }
      p.yaw += p.spin * dt;
      if (Math.hypot(p.vx, p.vz) < 0.08 && Math.abs(p.vy) < 0.05 && Math.abs(p.spin) < 0.05 && Math.abs(p.tiltV) < 0.05) {
        p.rest += dt;
        if (p.rest > 0.5) { p.awake = false; p.vx = p.vz = p.vy = p.spin = p.tiltV = 0; awakeProps.delete(p); pcellSet(p); }
      } else p.rest = 0;
    } else {
      if (T.kind === 'snap') { p.tiltV += 5 * dt; p.tilt = Math.min(p.tiltTo, p.tilt + p.tiltV * dt); }
      else p.tilt += (p.tiltTo - p.tilt) * Math.min(1, dt * 8);
      if (Math.abs(p.tilt - p.tiltTo) < 0.01) { p.tilt = p.tiltTo; p.awake = false; awakeProps.delete(p); }
    }
  }
  for (const p of knockedProps) {                                   // hjem igen efter 30 s, når bilen er langt væk
    p.kt += dt;
    if (p.kt > 30 && Math.hypot(carX - p.home.x, carZ - p.home.z) > 150 && Math.hypot(carX - p.x, carZ - p.z) > 150) resetProp(p);
  }
}
