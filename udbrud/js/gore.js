'use strict';
// ===== Udbrud – blod, kropsdele, fodspor, effekter =====
// Alt blod der lander bliver malet ind i ét stort billede af hele kortet (goreCv), så det bliver liggende
// resten af spillet uden at koste noget at tegne. Dråber og kropsdele har en højde (z), så de flyver i en bue.

const BLOOD = ['#8a0000', '#a00000', '#6e0000', '#b3120f', '#7a0505'];
const ACID = ['#7fae1c', '#9cc32a', '#5e8a12', '#b5d13a'];
const LITER_PER_DROP = 0.004;

const goreCv = document.createElement('canvas'); goreCv.width = WORLD; goreCv.height = WORLD;
const gctx = goreCv.getContext('2d');

let drops = [], gibs = [], fx = [], pools = [], screenSplats = [];
const wet = new Float32Array(GW * GH);          // hvor længe hvert felt er vådt af blod endnu (sekunder)
const WET_TIME = 40;
let dryT = 0;

function resetGore() {
  gctx.clearRect(0, 0, WORLD, WORLD);
  drops = []; gibs = []; fx = []; pools = []; screenSplats = []; wet.fill(0);
}

// ---------- maling direkte på jorden ----------
function stain(x, y, rx, ry, color, alpha = 1, ang = 0) {
  gctx.globalAlpha = alpha; gctx.fillStyle = color;
  gctx.beginPath(); gctx.ellipse(x, y, rx, ry, ang, 0, 6.3); gctx.fill();
  gctx.globalAlpha = 1;
}
function markWet(x, y, r) {
  const x0 = toCell(x - r), x1 = toCell(x + r), y0 = toCell(y - r), y1 = toCell(y + r);
  for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) if (inMap(gx, gy)) wet[idx(gx, gy)] = WET_TIME;
}
// et stort sprøjt: en hovedklat + dråber der flyver videre i retningen + tynde striber
function splat(x, y, size, dx = 0, dy = 0, pal = BLOOD) {
  const a = Math.atan2(dy, dx), dir = dx || dy;
  gctx.fillStyle = pick(pal);
  gctx.beginPath(); gctx.ellipse(x, y, size * (dir ? 1.5 : 1), size * 0.8, a, 0, 6.3); gctx.fill();
  const n = Math.round(rand(6, 12) * Math.min(2, size / 8));
  for (let i = 0; i < n; i++) {
    const aa = dir ? a + rand(-0.5, 0.5) : rand(0, 6.28), d = size * rand(1, 4.2), r = size * rand(0.08, 0.35) / Math.sqrt(d / size);
    gctx.fillStyle = pick(pal);
    gctx.beginPath(); gctx.ellipse(x + Math.cos(aa) * d, y + Math.sin(aa) * d, r * 1.6, r, aa, 0, 6.3); gctx.fill();
  }
  if (dir) {
    gctx.strokeStyle = pick(pal); gctx.lineWidth = Math.max(1, size * 0.12); gctx.beginPath();
    for (let i = 0; i < 3; i++) { const aa = a + rand(-0.25, 0.25); gctx.moveTo(x, y); gctx.lineTo(x + Math.cos(aa) * size * rand(3, 6), y + Math.sin(aa) * size * rand(3, 6)); }
    gctx.stroke();
  }
  if (pal === BLOOD) markWet(x, y, size);
}
// en pøl der langsomt vokser (under lig og afrevne stumper)
function pool(x, y, max, pal = BLOOD) {
  if (pools.length > 60) pools.shift();
  pools.push({ x, y, r: 2, max: max * (0.7 + goreMul() * 0.3), c: pick(pal), blobs: Array.from({ length: 4 }, () => ({ x: rand(-0.6, 0.6), y: rand(-0.5, 0.5), s: rand(0.4, 0.8) })), pal });
}
function updatePools(dt) {
  for (const p of pools) {
    p.r = Math.min(p.max, p.r + dt * (5 + p.max * 0.12));
    gctx.fillStyle = p.c;
    gctx.beginPath(); gctx.ellipse(p.x, p.y, p.r, p.r * 0.75, 0, 0, 6.3); gctx.fill();
    for (const b of p.blobs) { gctx.beginPath(); gctx.arc(p.x + b.x * p.r, p.y + b.y * p.r, p.r * b.s, 0, 6.3); gctx.fill(); }
    if (p.pal === BLOOD) markWet(p.x, p.y, p.r);
  }
  pools = pools.filter(p => p.r < p.max);
}

// ---------- flyvende blod ----------
// n dråber fra (x,y) i højden z, i retningen (dx,dy) med spredning og fart s0-s1, opad-fart vz
function spawnBlood(x, y, n, dx = 0, dy = 0, z = 14, spread = 0.6, s0 = 60, s1 = 320, vz = 160, pal = BLOOD) {
  n = Math.floor(n * goreMul() + Math.random());
  if (pal === BLOOD) stats.blood += n;
  const base = Math.atan2(dy, dx), dir = dx || dy;
  for (let i = 0; i < n; i++) {
    if (drops.length > 2600) drops.splice(0, 200);
    const a = dir ? base + rand(-spread, spread) * Math.PI : rand(0, 6.28), s = rand(s0, s1);
    drops.push({ x, y, z: z + rand(-3, 3), vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(vz * 0.3, vz), r: rand(1.2, 3.4), c: pick(pal), pal });
  }
}
function updateBlood(dt) {
  let keep = 0;
  for (const d of drops) {
    d.vz -= ZG * dt; d.z += d.vz * dt;
    const nx = d.x + d.vx * dt, ny = d.y + d.vy * dt;
    // rammer den en mur eller bunkeren i lav højde, bliver den hængende på den
    const gx = toCell(nx), gy = toCell(ny);
    if (d.z < 34 && inMap(gx, gy)) {
      const b = grid[idx(gx, gy)];
      if (b && b.def.solid) { if (chance(0.5)) smearBuilding(b, nx, ny); continue; }
    }
    d.x = nx; d.y = ny;
    if (d.z <= 0) {
      const sp = hyp(d.vx, d.vy), a = Math.atan2(d.vy, d.vx);
      gctx.fillStyle = d.c;
      gctx.beginPath(); gctx.ellipse(d.x, d.y, d.r * (1 + Math.min(2.2, sp / 160)), d.r, a, 0, 6.3); gctx.fill();
      if (sp > 260 && chance(0.4)) { gctx.beginPath(); gctx.arc(d.x + Math.cos(a) * d.r * 4, d.y + Math.sin(a) * d.r * 4, d.r * 0.5, 0, 6.3); gctx.fill(); }
      continue;
    }
    drops[keep++] = d;
  }
  drops.length = keep;
  for (let i = 0; i < wet.length; i++) if (wet[i] > 0) wet[i] -= dt;
  // gammelt blod tørrer og bliver mørkebrunt
  if ((dryT -= dt) <= 0) {
    dryT = 1.5;
    gctx.globalCompositeOperation = 'source-atop'; gctx.fillStyle = 'rgba(38,6,3,0.035)'; gctx.fillRect(0, 0, WORLD, WORLD);
    gctx.globalCompositeOperation = 'source-over';
  }
}
// om morgenen er noget af blodet sivet ned i jorden
function fadeGore(a) {
  gctx.globalCompositeOperation = 'destination-out'; gctx.fillStyle = `rgba(0,0,0,${a})`; gctx.fillRect(0, 0, WORLD, WORLD);
  gctx.globalCompositeOperation = 'source-over';
}
function drawDrops(c) {
  for (const d of drops) {
    if (d.x < cam.x - 20 || d.x > cam.x + VW + 20 || d.y < cam.y - 60 || d.y > cam.y + VH + 20) continue;
    c.fillStyle = d.c; c.fillRect(d.x - d.r / 2, d.y - d.z * 0.8 - d.r / 2, d.r, d.r);
  }
}

// ---------- blodige fødder ----------
// den der træder i et vådt felt får blod under skoene og sætter fodspor de næste skridt
function bloodyFeet(o, dt, scale = 1) {
  const gx = toCell(o.x), gy = toCell(o.y);
  if (inMap(gx, gy) && wet[idx(gx, gy)] > 0) o.feet = 10;
  if (!(o.feet > 0)) return;
  const sp = hyp(o.vx || 0, o.vy || 0);
  o.stride = (o.stride || 0) + sp * dt;
  if (o.stride < 17 * scale) return;
  o.stride = 0; o.feet--; o.foot = !o.foot;
  const a = Math.atan2(o.vy, o.vx), side = o.foot ? 1 : -1, px = -Math.sin(a) * 5 * scale * side, py = Math.cos(a) * 5 * scale * side;
  gctx.globalAlpha = 0.25 + Math.min(10, o.feet) * 0.06; gctx.fillStyle = '#5a0000';
  gctx.beginPath(); gctx.ellipse(o.x + px, o.y + py, 4.5 * scale, 2.4 * scale, a, 0, 6.3); gctx.fill();
  gctx.globalAlpha = 1;
}

// ---------- kropsdele ----------
// kind: head, arm, leg, chunk, gut, eye, bone, torso, jaw  ·  o: { s (størrelse), skin, pal, body }
function spawnGib(kind, x, y, z, vx, vy, vz, o = {}) {
  if (gibs.length > 240) bakeGib(gibs.shift());
  gibs.push({ kind, x, y, z, vx, vy, vz, rot: rand(0, 6.28), vr: rand(-14, 14), s: o.s || 1, skin: o.skin || '#7d8a5c', pal: o.pal || BLOOD,
    rest: 0, bounce: 0, trail: kind === 'head' || kind === 'gut' || kind === 'torso' || kind === 'arm' || kind === 'leg' ? 1.6 : 0.6, body: o.body || null });
}
function updateGibs(dt) {
  let keep = 0;
  for (const g of gibs) {
    g.vz -= ZG * dt; g.z += g.vz * dt;
    let nx = g.x + g.vx * dt, ny = g.y + g.vy * dt;
    // studser af mure (og efterlader en blodplet på dem)
    const hc = idx(toCell(nx), toCell(ny));
    if (g.z < 30 && inMap(toCell(nx), toCell(ny)) && solidAt(hc)) {
      if (g.pal === BLOOD && grid[hc]) smearBuilding(grid[hc], nx, ny);
      if (toCell(nx) !== toCell(g.x)) g.vx *= -0.4; else g.vy *= -0.4;
      nx = g.x; ny = g.y;
    }
    g.x = nx; g.y = ny;
    if (g.z <= 0) {
      g.z = 0;
      if (g.vz < -120) {                                                  // lander med et klask
        g.vz *= -0.32; g.vx *= 0.55; g.vy *= 0.55; g.vr *= 0.5; g.bounce++;
        splat(g.x, g.y, 3 + g.s * 4, g.vx, g.vy, g.pal);
        if (g.bounce === 1 && (g.kind === 'head' || g.kind === 'torso')) sfx('squish', 0.5);
      } else {
        g.vz = 0;
        const f = Math.max(0, 1 - dt * 7); g.vx *= f; g.vy *= f; g.vr *= f;
        // slæber et blodspor efter sig mens den glider
        if (g.trail > 0 && hyp(g.vx, g.vy) > 15) { gctx.fillStyle = pick(g.pal); gctx.beginPath(); gctx.arc(g.x, g.y, 1.5 + g.s * 1.6, 0, 6.3); gctx.fill(); }
      }
    }
    g.rot += g.vr * dt; g.trail -= dt;
    if (g.z === 0 && hyp(g.vx, g.vy) < 6) {
      if ((g.rest += dt) > 0.6) {                                          // ligger stille: brænd den ind i jorden
        if (g.kind !== 'chunk' && g.kind !== 'eye') pool(g.x, g.y, 5 + g.s * 7, g.pal);
        bakeGib(g); continue;
      }
    }
    gibs[keep++] = g;
  }
  gibs.length = keep;
}
function bakeGib(g) { gctx.save(); gctx.translate(g.x, g.y); drawGibShape(gctx, g); gctx.restore(); }
function drawGibs(c) {
  for (const g of gibs) {
    if (g.x < cam.x - 40 || g.x > cam.x + VW + 40 || g.y < cam.y - 80 || g.y > cam.y + VH + 40) continue;
    if (g.z > 2) { c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(g.x, g.y, 5 * g.s + 2, 3 * g.s + 1, 0, 0, 6.3); c.fill(); }
    c.save(); c.translate(g.x, g.y - g.z * 0.8); drawGibShape(c, g); c.restore();
  }
}
function drawGibShape(c, g) {
  const s = g.s;
  c.rotate(g.rot);
  switch (g.kind) {
    case 'head':
      c.fillStyle = g.skin; c.beginPath(); c.arc(0, 0, 8 * s, 0, 6.3); c.fill();
      c.fillStyle = '#7a0000'; c.beginPath(); c.arc(-5 * s, 0, 5 * s, 0, 6.3); c.fill();              // revet hals
      c.fillStyle = '#e8e0d0'; c.beginPath(); c.arc(-5 * s, 0, 1.6 * s, 0, 6.3); c.fill();           // rygsøjle
      c.fillStyle = '#ffde3a'; c.fillRect(3 * s, -4 * s, 2.4 * s, 2.4 * s); c.fillRect(3 * s, 1.6 * s, 2.4 * s, 2.4 * s);
      c.fillStyle = '#2a1010'; c.fillRect(6 * s, -2 * s, 2 * s, 4 * s);
      break;
    case 'arm': case 'leg': {
      const L = (g.kind === 'leg' ? 20 : 16) * s, w = (g.kind === 'leg' ? 5.5 : 4.5) * s;
      c.fillStyle = g.skin; rrect(c, -L / 2, -w / 2, L, w, w / 2); c.fill();
      c.fillStyle = shade(g.skin, -30); c.beginPath(); c.arc(L / 2, 0, w * 0.7, 0, 6.3); c.fill();      // hånd / fod
      c.fillStyle = '#8a0000'; c.beginPath(); c.arc(-L / 2, 0, w * 0.6, 0, 6.3); c.fill();
      c.fillStyle = '#e8e0d0'; c.beginPath(); c.arc(-L / 2 - 1, 0, w * 0.25, 0, 6.3); c.fill();
      break;
    }
    case 'torso':
      c.fillStyle = g.skin; c.beginPath(); c.ellipse(0, 0, 12 * s, 8 * s, 0, 0, 6.3); c.fill();
      c.fillStyle = '#7a0000'; c.beginPath(); c.ellipse(-8 * s, 0, 5 * s, 7 * s, 0, 0, 6.3); c.fill();
      c.fillStyle = '#c96a6a'; for (let k = -1; k <= 1; k++) { c.beginPath(); c.arc(-8 * s, k * 3.5 * s, 2 * s, 0, 6.3); c.fill(); }
      break;
    case 'gut':
      c.strokeStyle = '#b8555a'; c.lineWidth = 3.5 * s; c.lineCap = 'round'; c.beginPath(); c.moveTo(-10 * s, 0);
      c.bezierCurveTo(-4 * s, -9 * s, 2 * s, 9 * s, 10 * s, -2 * s); c.stroke();
      c.strokeStyle = '#d27a7d'; c.lineWidth = 1.4 * s; c.stroke(); c.lineCap = 'butt';
      break;
    case 'eye':
      c.fillStyle = '#eee'; c.beginPath(); c.arc(0, 0, 2.6 * s, 0, 6.3); c.fill();
      c.fillStyle = '#2a0'; c.beginPath(); c.arc(1 * s, 0, 1.2 * s, 0, 6.3); c.fill();
      c.strokeStyle = '#900'; c.lineWidth = 1; c.beginPath(); c.moveTo(-2.6 * s, 0); c.lineTo(-7 * s, 1.5 * s); c.stroke();
      break;
    case 'bone':
      c.fillStyle = '#e6dcc4'; c.fillRect(-7 * s, -1.4 * s, 14 * s, 2.8 * s);
      c.beginPath(); c.arc(-7 * s, -1.5 * s, 2 * s, 0, 6.3); c.arc(-7 * s, 1.5 * s, 2 * s, 0, 6.3); c.fill();
      c.beginPath(); c.arc(7 * s, -1.5 * s, 2 * s, 0, 6.3); c.arc(7 * s, 1.5 * s, 2 * s, 0, 6.3); c.fill();
      break;
    case 'jaw':
      c.fillStyle = g.skin; c.beginPath(); c.arc(0, 0, 6 * s, 0.3, Math.PI - 0.3); c.fill();
      c.fillStyle = '#eee'; for (let k = -2; k <= 2; k++) c.fillRect(k * 2.2 * s - 0.6, 1.5 * s, 1.3, 2 * s);
      break;
    default: {                                                          // kødklump
      c.fillStyle = g.pal === BLOOD ? '#8c1a1a' : '#6f8f1a'; c.beginPath();
      for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28, r = (4 + ((k * 7) % 3)) * s; c[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      c.fill();
      c.fillStyle = g.pal === BLOOD ? '#c25555' : '#b5d13a'; c.beginPath(); c.arc(-1 * s, -1 * s, 1.8 * s, 0, 6.3); c.fill();
    }
  }
}

// ---------- effekter (glimt, røg, gnister, trykbølger) ----------
function addFx(f) { if (fx.length < 700) fx.push(f); }
function updateFx(dt) {
  let keep = 0;
  for (const f of fx) {
    f.life -= dt;
    if (f.life <= 0) continue;
    f.x += f.vx * dt; f.y += f.vy * dt;
    if (f.drag) { const k = Math.max(0, 1 - f.drag * dt); f.vx *= k; f.vy *= k; }
    fx[keep++] = f;
  }
  fx.length = keep;
}
function drawFx(c) {
  for (const f of fx) {
    if (f.x < cam.x - 200 || f.x > cam.x + VW + 200 || f.y < cam.y - 200 || f.y > cam.y + VH + 200) continue;
    const k = f.life / f.max;
    if (f.kind === 'flash') {
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = k; c.fillStyle = f.color;
      c.beginPath(); c.arc(f.x, f.y, f.r * (0.6 + k * 0.4), 0, 6.3); c.fill();
      c.globalCompositeOperation = 'source-over';
    } else if (f.kind === 'smoke') {
      c.globalAlpha = k * 0.8; c.fillStyle = f.color;
      c.beginPath(); c.arc(f.x, f.y, f.r * (2 - k), 0, 6.3); c.fill();
    } else if (f.kind === 'ring') {
      c.globalAlpha = k; c.strokeStyle = f.color; c.lineWidth = 3 + k * 6;
      c.beginPath(); c.arc(f.x, f.y, f.r * (1 - k * 0.85), 0, 6.3); c.stroke();
    } else if (f.kind === 'fire') {
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = k;
      c.fillStyle = k > 0.6 ? '#ffe07a' : k > 0.3 ? '#ff8a2a' : '#a8300f';
      c.beginPath(); c.arc(f.x, f.y, f.r * (0.4 + k * 0.6), 0, 6.3); c.fill();
      c.globalCompositeOperation = 'source-over';
    } else if (f.kind === 'dirt') {
      c.globalAlpha = Math.min(1, k * 2); c.fillStyle = f.color; c.fillRect(f.x - f.r / 2, f.y - f.r / 2, f.r, f.r);
    } else { c.globalAlpha = Math.min(1, k * 2); c.fillStyle = f.color; c.fillRect(f.x - f.r / 2, f.y - f.r / 2, f.r, f.r); }
  }
  c.globalAlpha = 1;
}

// ---------- blod på skærmen (når det sprøjter tæt på dig) ----------
function screenBlood(n, big = 1) {
  if (!settings.screenBlood) return;
  n = Math.round(n * (0.5 + goreMul() * 0.5));
  for (let i = 0; i < n && screenSplats.length < 40; i++) {
    const r = rand(10, 34) * big, life = rand(2.5, 4.5), dir = rand(0, 6.28);
    const x = chance(0.7) ? (chance(0.5) ? rand(0, VW * 0.25) : rand(VW * 0.75, VW)) : rand(0, VW);
    screenSplats.push({
      x, y: rand(0, VH * 0.85), r, life, max: life, c: pick(BLOOD), dir, stretch: rand(1.1, 1.7),
      sat: Array.from({ length: randi(6, 14) }, () => { const d = rand(1, 3.6); return { a: dir + rand(-0.45, 0.45), d, r: rand(0.06, 0.32) / Math.sqrt(d) }; }),
      drips: Array.from({ length: randi(1, 3) }, () => ({ x: rand(-0.6, 0.6), w: rand(0.12, 0.26), len: 0, max: rand(1.5, 6), v: rand(8, 30) })),
    });
  }
}
function updateScreenBlood(dt) {
  for (const s of screenSplats) {
    s.life -= dt;
    for (const d of s.drips) if (d.len < d.max * s.r) d.len += d.v * dt;
  }
  screenSplats = screenSplats.filter(s => s.life > 0);
}
function drawScreenBlood(c) {
  for (const s of screenSplats) {
    c.globalAlpha = Math.min(0.85, s.life / s.max * 1.6); c.fillStyle = s.c;
    c.beginPath(); c.ellipse(s.x, s.y, s.r * s.stretch, s.r, s.dir, 0, 6.28); c.fill();
    for (const p of s.sat) {
      const px = s.x + Math.cos(p.a) * s.r * p.d * s.stretch, py = s.y + Math.sin(p.a) * s.r * p.d;
      c.beginPath(); c.ellipse(px, py, s.r * p.r * 1.6, s.r * p.r, p.a, 0, 6.28); c.fill();
    }
    for (const d of s.drips) {
      const dx = s.x + d.x * s.r, w = s.r * d.w;
      c.fillRect(dx - w / 2, s.y, w, d.len);
      c.beginPath(); c.arc(dx, s.y + d.len, w * 0.8, 0, 6.28); c.fill();
    }
  }
  c.globalAlpha = 1;
}
