'use strict';
// ===== Tune Island – bil-fysik (ingen Three.js; testes i Node) =====
// Koordinater: x/z er jorden, y er op. Bilens fremad-retning er (sin yaw, cos yaw); positiv yaw = drej mod venstre.
// input.steer +1 = højre (D-tasten). "Cykel-model": én foraksel og én bagaksel, hver med greb i en friktionscirkel
// (gas/bremse bruger af det samme greb som sving). Håndbremse låser baghjulene, RWD-gas tager sidegreb fra baghjulene
// (→ drift), FWD-gas tager det fra forhjulene (→ understyring). Topfarten er præcis stats.topSpeed: luftmodstanden
// regnes ud fra motorkraften, så tuning kan styre accel og topfart hver for sig.

const GRAV = 9.81, SNAP = 0.3, SUSP = 12;                                  // SNAP: hvor langt jorden må falde væk før bilen letter; SUSP: hvor hurtigt lodret fart følger jorden (1/s)
const AX_A = 1.25, AX_B = 1.35, WHEELBASE = AX_A + AX_B, CG_H = 0.5;   // tyngdepunkt → for-/bagaksel, højde (m)
const CAR_R = 1.0, PROBES = [1.25, -1.25];                               // to cirkler (for/bag) mod verden
const MU_BASE = 1.15, ROLL0 = 0.012, YAW_DAMP = 0.35;
var DRIFT_DAMP = 5;                                                      // drift-hjælp: dæmper ændringer i driftvinklen
const GEAR_TOP = [0.22, 0.38, 0.53, 0.68, 0.84, 1.0];                    // andel af topfart hvor hvert gear slutter
const SURF = {                                                          // drag: ekstra luft-/terrænmodstand, roll: rullemodstand
  asphalt: { drag: 1, roll: ROLL0 }, dirt: { drag: 1.5, roll: 0.025 }, grass: { drag: 2.0, roll: 0.035 },
  sand: { drag: 3.2, roll: 0.05 }, water: { drag: 6, roll: 0.2 },
};
const HB_GRIP = { RWD: 0.25, AWD: 0.35, FWD: 0.5 };                      // baghjulenes sidegreb med håndbremse (andel)
const TEST_STATS = {
  mass: 1200, hp: 200, drive: 'RWD', grip: 1.0, brake: 1.0, topSpeed: 230 / 3.6, steerMax: 0.6, driftBias: 0.5,
  surfaceGrip: { asphalt: 1, dirt: 0.75, sand: 0.55, grass: 0.65 }, nitroCap: 1, limp: false, topMul: 1, pull: 0,
};
const FLAT_WORLD = { heightAt: () => 0, surfaceAt: () => 'asphalt', collide: () => null };

function makeBody(stats, x, z, yaw) {
  return {
    x, y: 0, z, yaw: yaw || 0, vx: 0, vy: 0, vz: 0, yawRate: 0, fwd: 0, slip: 0, speed: 0, air: false,
    gear: 1, rpm: 900, spool: 0, nitro: stats.nitroCap > 0 ? 1 : 0, nitroOn: false, surface: 'asphalt',
    ax: 0, skid: 0, land: 0, vh: yaw || 0, velRate: 0, hit: null, px: x, pz: z, snap: true, steerA: 0,           // snap: sæt på jorden i første skridt
  };
}

// Dækkets sidekraft (andel af det mulige greb) ud fra skridvinklen: lineær op til toppen, falder lidt bagefter
function tireCurve(a, peak) {
  const x = Math.abs(a) / peak;
  const f = x <= 1 ? x : 1 - 0.12 * Math.min(1, (Math.abs(a) - peak) / 0.6);
  return a < 0 ? -f : f;
}

// Ét spil-skridt; deles i små skridt (≤ 1/120 s og ≤ 0,5 m), så selv 150 m/s ikke springer igennem en tynd mur
function stepBody(b, st, inp, dt, world) {
  world = world || FLAT_WORLD;
  const spd = Math.hypot(b.vx, b.vz);
  const n = Math.max(1, Math.ceil(dt * 120 - 1e-9), Math.ceil(spd * dt / 0.5));
  for (let i = 0; i < n; i++) subStep(b, st, inp, dt / n, world);
}

function subStep(b, st, inp, h, world) {
  const m = st.mass, I = m * AX_A * AX_B * 1.1;
  b.surface = world.surfaceAt(b.x, b.z) || 'asphalt';
  const sf = SURF[b.surface] || SURF.asphalt;
  const sGrip = (st.surfaceGrip && st.surfaceGrip[b.surface] != null) ? st.surfaceGrip[b.surface] : (b.surface === 'water' ? 0.3 : 1);
  const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), lx = fz, lz = -fx;
  let u = b.vx * fx + b.vz * fz, v = b.vx * lx + b.vz * lz;
  const r = b.yawRate, sgnU = u >= 0 ? 1 : -1;
  const thr = clampP(inp.throttle || 0, 0, 1), brk = clampP(inp.brake || 0, 0, 1), hb = !!inp.handbrake;

  // ---- motor, topfart og modstand ----
  let top = st.topSpeed * (st.topMul == null ? 1 : st.topMul);
  if (st.limp) top = Math.min(top, 40 / 3.6);
  top = Math.max(top, 5);
  const P0 = st.hp * 745.7 * 0.8 * (st.accel == null ? 1 : st.accel);
  b.nitroOn = !!(inp.nitro && b.nitro > 0 && st.nitroCap > 0 && !st.limp && thr > 0);
  if (b.nitroOn) b.nitro = Math.max(0, b.nitro - h / (1.5 * st.nitroCap));
  if (st.turbo) b.spool += clampP(thr - b.spool, -h / 0.6, h / st.turbo.lag);          // turboen skal lige spoole op
  const P = P0 * (b.nitroOn ? 1.6 : 1) * (st.turbo ? 1 - st.turbo.share * (1 - b.spool) : 1);
  const kDrag = Math.max(0.05, (P0 / top - ROLL0 * m * GRAV) / (top * top));
  const dragMul = 1 + (sf.drag - 1) * clampP(1.25 - sGrip, 0.15, 1);

  // ---- akseltryk (simpel vægtoverførsel) og greb ----
  const N = m * GRAV, dN = clampP(m * b.ax * CG_H / WHEELBASE, -0.4 * N, 0.4 * N);
  const Nf = Math.max(0.1 * N, N * AX_B / WHEELBASE - dN), Nr = Math.max(0.1 * N, N * AX_A / WHEELBASE + dN);
  const mu = MU_BASE * st.grip * sGrip;
  const bal = st.balance || 0;                                              // > 0: baghjulene griber mest (stabil)
  const capF = mu * Nf * (1 - 0.12 * bal), capR = mu * Nr * (1 + 0.12 * bal);
  const bias = st.driftBias == null ? 0.5 : st.driftBias;
  const shareR = st.drive === 'FWD' ? 0 : st.drive === 'AWD' ? 0.55 + 0.25 * bias : 1, shareF = 1 - shareR;

  // ---- træk, bremse, bak ----
  let drive = 0, brakeF = 0;
  if (brk > 0 && u < 0.8 && thr === 0) drive = u > -12 ? -brk * Math.min(P / 4, m * 4) : 0;          // bak
  else if (thr > 0 && u < -0.5) brakeF = thr * st.brake * m * 9.6;                                   // gas mens man bakker = brems
  else drive = thr * P / Math.max(Math.abs(u), 4);
  if (brk > 0 && u >= 0.8) brakeF = brk * st.brake * m * 9.6;
  const bF = 0.62 - 0.15 * (st.brakeBias || 0);                            // bremsebalance (bag = lettere at drifte)
  let Fxf = drive * shareF - sgnU * brakeF * bF;
  let Fxr = drive * shareR - sgnU * brakeF * (1 - bF);
  if (hb) Fxr = -clampP(u * m * 4, -0.7 * capR, 0.7 * capR);
  Fxf = clampP(Fxf, -0.98 * capF, 0.98 * capF);
  Fxr = clampP(Fxr, -0.98 * capR, 0.98 * capR);
  const latF = Math.sqrt(Math.max(0, capF * capF - Fxf * Fxf));
  const rearMul = 1.25 - 0.2 * bias;                                        // baghjulene griber lidt mere → stabil i sving
  let latR = hb ? capR * HB_GRIP[st.drive || 'RWD'] * (1.2 - 0.4 * bias) : Math.sqrt(Math.max(0, capR * capR - Fxr * Fxr)) * rearMul;
  // hjulspin: glider baghjulene allerede, holder gassen dem glidende (= drift); slip gassen → grebet kommer igen
  const arNow = Math.abs(Math.atan2(v - AX_B * r, Math.max(Math.abs(u), 3)));
  const slide = clampP((arNow - 0.12) / 0.15, 0, 1) * thr * shareR;
  if (!hb && slide > 0) latR = Math.min(latR, capR * rearMul * (1 - slide * (0.5 + 0.4 * bias)));
  if (!hb) latR = Math.max(latR, capR * (0.3 - 0.15 * bias));

  // ---- styring og sidekræfter ----
  const steer = clampP((inp.steer || 0) + (st.pull || 0) * 0.12, -1, 1);
  let delta = -steer * st.steerMax / (1 + Math.abs(u) / 14);
  const uu = Math.max(Math.abs(u), 3), slipNow = u > 3 ? Math.atan2(v, u) : 0;
  if (delta * slipNow > 0) delta += Math.sign(delta) * Math.min(Math.abs(slipNow), 0.75) * Math.abs(steer);   // modstyring: hjulene kan pege med skriddet
  b.steerA = delta;                                                         // forhjulenes vinkel (+ = venstre) – til 3D-tegningen
  const af = Math.atan2(v + AX_A * r, uu) - delta * sgnU;
  const ar = Math.atan2(v - AX_B * r, uu);
  const Fyf = -latF * tireCurve(af, 0.14), Fyr = -latR * tireCurve(ar, 0.12);
  const cd = Math.cos(delta), sd = Math.sin(delta);

  let Fx = 0, Fy = 0, Mz = -I * YAW_DAMP * r;
  if (!b.air) {
    Fx = Fxf * cd - Fyf * sd + Fxr - sf.roll * N * clampP(u / 0.5, -1, 1);
    Fy = Fxf * sd + Fyf * cd + Fyr;
    Mz += AX_A * (Fxf * sd + Fyf * cd) - AX_B * Fyr;
    if (!hb && Math.abs(b.slip) > 0.1 && b.speed > 5) Mz += I * DRIFT_DAMP * (b.velRate - r);   // drift-hjælp (tilgivende på tastatur)
    const grade = (world.heightAt(b.x + fx, b.z + fz) - world.heightAt(b.x - fx, b.z - fz)) / 2;   // bakke: tyngdekraft langs bilen
    Fx -= N * grade / Math.sqrt(1 + grade * grade);
  }
  const ax = Fx / m, ay = Fy / m;
  const sp = Math.hypot(b.vx, b.vz), dk = kDrag * dragMul * sp / m;
  b.vx += (ax * fx + ay * lx) * h - b.vx * dk * h;
  b.vz += (ax * fz + ay * lz) * h - b.vz * dk * h;
  b.yawRate += Mz / I * h;
  b.yaw += b.yawRate * h;
  b.ax += (ax - b.ax) * Math.min(1, h * 10);
  // bremser og håndbremse må stoppe bilen, men ikke sende den baglæns
  if ((brakeF > 0 || hb) && !b.air) {
    const nfx = Math.sin(b.yaw), nfz = Math.cos(b.yaw), un = b.vx * nfx + b.vz * nfz;
    if (un * u < 0) { b.vx -= un * nfx; b.vz -= un * nfz; }
  }

  // ---- flyt + verden ----
  b.px = b.x; b.pz = b.z;
  b.x += b.vx * h; b.z += b.vz * h;
  collideBody(b, st, world);
  vertical(b, world, h);

  // ---- aflæsninger til HUD, lyd og point ----
  const nfx = Math.sin(b.yaw), nfz = Math.cos(b.yaw);
  b.fwd = b.vx * nfx + b.vz * nfz;
  const lat = b.vx * nfz - b.vz * nfx;
  b.speed = Math.hypot(b.vx, b.vz);
  const vh = Math.atan2(b.vx, b.vz);                                       // fartens retning og hvor hurtigt den drejer
  if (b.speed > 2) { let d = vh - b.vh; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; b.velRate = d / h; } else b.velRate = b.yawRate;
  b.vh = vh;
  b.slip = b.speed > 2 ? Math.atan2(lat, Math.abs(b.fwd)) : 0;
  b.skid = b.air ? 0 : Math.max(clampP((Math.abs(b.slip) - 0.12) / 0.35, 0, 1), hb && b.speed > 3 ? 0.7 : 0);
  const ratio = Math.abs(b.fwd) / top;
  let g = 0; while (g < 5 && ratio > GEAR_TOP[g]) g++;
  const lo = g ? GEAR_TOP[g - 1] * 0.72 : 0, hi = GEAR_TOP[g];
  b.gear = b.fwd < -0.5 ? -1 : g + 1;
  let rpmT = 900 + 6100 * clampP((ratio - lo) / (hi - lo), 0, 1);
  if (thr > 0 && (b.air || b.skid > 0.5)) rpmT = Math.max(rpmT, 3500 + 3000 * thr);
  b.rpm += (rpmT - b.rpm) * Math.min(1, h * 12);
}

// Lodret: følg jorden, lift af når jorden falder væk hurtigere end tyngdekraften, land igen (b.land = slagets fart)
function vertical(b, world, h) {
  const gy = world.heightAt(b.x, b.z);
  if (b.snap) { b.y = gy; b.vy = 0; b.air = false; b.snap = false; return; }
  if (b.air) {
    b.vy -= GRAV * h; b.y += b.vy * h;
    if (b.y <= gy) {
      const gPrev = world.heightAt(b.px, b.pz), groundVy = (gy - gPrev) / h;
      b.land = Math.max(b.land, groundVy - b.vy);
      b.y = gy; b.vy = clampP(groundVy, -40, 40); b.air = false;
    }
    return;
  }
  if (gy - b.y > 0.6) {                                                     // en kant/trin i jorden (fx siden af en rampe) = mur
    const dx = b.x - b.px, dz = b.z - b.pz, dl = Math.hypot(dx, dz) || 1, nx = -dx / dl, nz = -dz / dl, vn = b.vx * nx + b.vz * nz;
    b.x = b.px; b.z = b.pz;
    if (vn < 0) { b.vx -= 1.2 * vn * nx; b.vz -= 1.2 * vn * nz; recordHit(b, -vn, nx, nz, b.x - nx, b.z - nz, null); }
    return;
  }
  // affjedring: bilen letter kun, når jorden falder mere end SNAP væk under dens bane (rampe-kant, skrænt) – små fald
  // og knæk "suges op"; og den lodrette fart følger jorden blødt, så et lille trin ikke bliver til et skud opad
  const yFree = b.y + b.vy * h - GRAV * h * h;
  if (gy < yFree - SNAP) { b.air = true; b.y = yFree; b.vy -= GRAV * h; }
  else { const raw = clampP((gy - b.y) / h, -40, 40); b.vy += (raw - b.vy) * Math.min(1, h * SUSP); b.y = gy; }
}

// Kollision med verden: to cirkler (for og bag). Skub bilen ud og giv et stød (med drej, hvis man rammer skævt).
// b.hit = det hårdeste stød i dette skridt: {speedIn, nx, nz, x, z, zone 'f'|'b'|'l'|'r', obj} – læses af skader/ting.
const _probe = { x: 0, z: 0, px: 0, pz: 0, y: 0, air: false };
function collideBody(b, st, world) {
  if (!world.collide) return;
  const m = st.mass, I = m * AX_A * AX_B * 1.1;
  const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
  for (const off of PROBES) {
    _probe.x = b.x + fx * off; _probe.z = b.z + fz * off; _probe.px = b.px + fx * off; _probe.pz = b.pz + fz * off;
    _probe.y = b.y; _probe.air = b.air;
    const c = world.collide(_probe, CAR_R);
    if (!c) continue;
    b.x += c.nx * c.depth; b.z += c.nz * c.depth;
    const dx = fx * off - c.nx * CAR_R, dz = fz * off - c.nz * CAR_R;     // stødpunktet set fra tyngdepunktet
    const vpx = b.vx + b.yawRate * dz, vpz = b.vz - b.yawRate * dx;
    const vn = vpx * c.nx + vpz * c.nz;
    if (vn >= 0) continue;
    const cr = dz * c.nx - dx * c.nz;
    const j = -(1 + 0.15) * vn / (1 / m + cr * cr / I);
    b.vx += j * c.nx / m; b.vz += j * c.nz / m; b.yawRate += cr * j / I;
    const tx = -c.nz, tz = c.nx, vt = vpx * tx + vpz * tz, jt = clampP(-vt * m, -0.3 * j, 0.3 * j);
    b.vx += jt * tx / m; b.vz += jt * tz / m;
    recordHit(b, -vn, c.nx, c.nz, _probe.x - c.nx * CAR_R, _probe.z - c.nz * CAR_R, c.obj || null);
  }
}
// gem det hårdeste stød (zone ud fra hvor på bilen normalen peger: for/bag/venstre/højre)
function recordHit(b, speedIn, nx, nz, x, z, obj) {
  const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), nf = nx * fx + nz * fz, nl = nx * fz - nz * fx;
  const zone = nf < -0.5 ? 'f' : nf > 0.5 ? 'b' : nl < 0 ? 'l' : 'r';
  if (!b.hit || speedIn > b.hit.speedIn) b.hit = { speedIn, nx, nz, x, z, zone, obj };
}

function clampP(v, a, b) { return v < a ? a : v > b ? b : v; }
