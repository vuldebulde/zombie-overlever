'use strict';
// ===== Blood Road – vejen, byen, blod på asfalten og partikler =====
// Verden: x står fast (vejen er midt på skærmen), y bliver mindre jo længere frem man kører.
// camY = verdens-y øverst på skærmen, så skærm-y = y - camY.

const PX_M = 12;                                          // pixels pr. meter
const ROAD_L = 380, ROAD_R = 900, CURB = 56;
const WALL_L = ROAD_L - CURB, WALL_R = ROAD_R + CURB;     // husmurene – bilen kan ikke komme forbi
const LANES = 4, LANE_W = (ROAD_R - ROAD_L) / LANES;
const laneX = i => ROAD_L + LANE_W * (i + 0.5);
const BLOCK = 380;                                        // én husblok langs vejen
let camY = 0;

// samme tal hver gang for samme blok – så byen ser ens ud, når man kører forbi
function hash(n) { n = Math.imul(n ^ 0x5bd1e995, 0x27d4eb2d); n ^= n >>> 15; n = Math.imul(n, 0x85ebca6b); n ^= n >>> 13; return (n >>> 0) / 4294967296; }
const crossAt = k => ((k % 7) + 7) % 7 === 3;             // hver 7. blok er et vejkryds
const ROOFS = ['#4a4440', '#3d3a36', '#56504a', '#463c34', '#3a3f44', '#4d4640', '#5a4a3c'];
const burningAt = (k, side) => k < -2 && hash(k * 7 + side * 131) < 0.13;

// ---------- byen ----------
function drawCity(c) {
  const k0 = Math.floor(camY / BLOCK) - 1, k1 = Math.floor((camY + VH) / BLOCK) + 1;
  c.fillStyle = '#2f2c2a'; c.fillRect(ROAD_L, 0, ROAD_R - ROAD_L, VH);                          // asfalt
  c.fillStyle = '#5c5853'; c.fillRect(WALL_L, 0, CURB, VH); c.fillRect(ROAD_R, 0, CURB, VH);       // fortov
  c.fillStyle = 'rgba(0,0,0,0.18)';
  for (let y = Math.floor(camY / 40) * 40; y < camY + VH; y += 40) { const s = y - camY; c.fillRect(WALL_L, s, CURB, 2); c.fillRect(ROAD_R, s, CURB, 2); }
  c.fillStyle = '#76716a'; c.fillRect(ROAD_L - 5, 0, 5, VH); c.fillRect(ROAD_R, 0, 5, VH);       // kantsten
  for (let k = k0; k <= k1; k++) {
    const y0 = k * BLOCK - camY;
    for (let i = 0; i < 3; i++) {                                                                 // lapper og revner
      const h = hash(k * 31 + i);
      c.fillStyle = h < 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.03)';
      c.fillRect(ROAD_L + hash(k * 17 + i) * (ROAD_R - ROAD_L - 100), y0 + hash(k * 13 + i) * BLOCK, 30 + h * 70, 18 + hash(k * 7 + i) * 30);
    }
    if (crossAt(k)) { drawCross(c, y0); continue; }
    drawBuilding(c, k, 0, y0); drawBuilding(c, k, 1, y0);
  }
  // husenes skygge ned over fortovet
  let g = c.createLinearGradient(WALL_L, 0, WALL_L + 22, 0); g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(WALL_L, 0, 22, VH);
  g = c.createLinearGradient(WALL_R, 0, WALL_R - 22, 0); g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(WALL_R - 22, 0, 22, VH);
  // vejstriber
  c.fillStyle = '#d8d4ca'; c.fillRect(ROAD_L + 6, 0, 3, VH); c.fillRect(ROAD_R - 9, 0, 3, VH);
  const off = -(((camY % 70) + 70) % 70);
  for (const i of [1, 3]) { const x = ROAD_L + LANE_W * i - 2; for (let y = off; y < VH; y += 70) c.fillRect(x, y, 4, 34); }
  c.fillStyle = '#c8a030'; const cx = ROAD_L + LANE_W * 2; c.fillRect(cx - 6, 0, 3, VH); c.fillRect(cx + 3, 0, 3, VH);
}
function drawCross(c, y0) {
  const a = y0 + 50, h = BLOCK - 100;
  c.fillStyle = '#2f2c2a'; c.fillRect(0, a, WALL_L, h); c.fillRect(WALL_R, a, VW - WALL_R, h);
  c.fillStyle = '#5c5853';
  c.fillRect(0, y0 + 4, WALL_L, 46); c.fillRect(0, a + h, WALL_L, 46); c.fillRect(WALL_R, y0 + 4, VW - WALL_R, 46); c.fillRect(WALL_R, a + h, VW - WALL_R, 46);
  c.fillStyle = 'rgba(225,222,214,0.6)';                                                          // fodgængerovergange
  for (let x = ROAD_L + 14; x < ROAD_R - 20; x += 26) { c.fillRect(x, a - 2, 14, 28); c.fillRect(x, a + h - 26, 14, 28); }
  c.fillStyle = 'rgba(225,222,214,0.55)';
  for (let x = 14; x < WALL_L - 30; x += 60) c.fillRect(x, a + h / 2 - 2, 30, 4);
  for (let x = WALL_R + 14; x < VW - 30; x += 60) c.fillRect(x, a + h / 2 - 2, 30, 4);
  for (const x of [WALL_L - 18, WALL_R + 4]) for (let y = a + 4; y < a + h - 8; y += 34) {        // spærringer: byen er lukket af
    c.fillStyle = '#8f8b85'; c.fillRect(x, y, 14, 30); c.fillStyle = '#b8301e'; c.fillRect(x, y + 6, 14, 5); c.fillRect(x, y + 19, 14, 5);
  }
  const g = c.createLinearGradient(0, 0, 160, 0); g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, a, 160, h);
  const g2 = c.createLinearGradient(VW, 0, VW - 160, 0); g2.addColorStop(0, 'rgba(0,0,0,0.85)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g2; c.fillRect(VW - 160, a, 160, h);
}
function drawBuilding(c, k, side, y0) {
  const x = side ? WALL_R + 6 : 0, w = side ? VW - WALL_R - 6 : WALL_L - 6;
  const split = hash(k * 2 + side * 977) < 0.45 ? 0 : 0.35 + hash(k * 5 + side) * 0.3;
  const parts = split ? [[y0 + 6, (BLOCK - 12) * split - 4], [y0 + 6 + (BLOCK - 12) * split + 4, (BLOCK - 12) * (1 - split) - 4]] : [[y0 + 6, BLOCK - 12]];
  parts.forEach(([y, h], i) => roof(c, x, y, w, h, k * 4 + side * 2 + i));
  if (burningAt(k, side)) {                                                                        // brændende hus: sod + glød
    const fx0 = side ? WALL_R + 90 + hash(k) * 140 : 60 + hash(k) * 140, fy0 = y0 + 80 + hash(k + 1) * 200;
    c.fillStyle = 'rgba(10,8,6,0.75)'; c.beginPath(); c.ellipse(fx0, fy0, 70, 50, 0, 0, 6.29); c.fill();
    const g = c.createRadialGradient(fx0, fy0, 4, fx0, fy0, 90); g.addColorStop(0, 'rgba(255,140,30,0.55)'); g.addColorStop(1, 'rgba(255,80,0,0)');
    c.fillStyle = g; c.beginPath(); c.arc(fx0, fy0, 90, 0, 6.29); c.fill();
  }
}
function roof(c, x, y, w, h, n) {
  let s = (hash(n) * 2147483646 | 0) + 1;
  const rr = () => (s = (s * 16807) % 2147483647) / 2147483647;
  c.fillStyle = ROOFS[(rr() * ROOFS.length) | 0]; c.fillRect(x, y, w, h);
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 6; c.strokeRect(x + 3, y + 3, w - 6, h - 6);
  c.strokeStyle = 'rgba(255,255,255,0.05)'; c.lineWidth = 2; c.strokeRect(x + 8, y + 8, w - 16, h - 16);
  const n2 = 1 + ((rr() * 3) | 0);
  for (let i = 0; i < n2; i++) {                                                                   // ventilation og AC-kasser
    const bx = x + 20 + rr() * (w - 70), by = y + 20 + rr() * Math.max(10, h - 70), bw = 18 + rr() * 26, bh = 14 + rr() * 22;
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(bx + 4, by + 4, bw, bh);
    c.fillStyle = '#77736c'; c.fillRect(bx, by, bw, bh);
    c.fillStyle = '#5d5a54'; c.fillRect(bx + 3, by + 3, bw - 6, 3);
  }
  if (rr() < 0.4 && h > 120) {                                                                     // vandtank
    const tx = x + 40 + rr() * (w - 80), ty = y + 40 + rr() * (h - 80);
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(tx + 4, ty + 5, 17, 0, 6.29); c.fill();
    c.fillStyle = '#6a4a34'; c.beginPath(); c.arc(tx, ty, 17, 0, 6.29); c.fill();
    c.strokeStyle = '#4a3222'; c.lineWidth = 2; c.beginPath(); c.arc(tx, ty, 11, 0, 6.29); c.stroke();
  }
}

// ---------- blod, stumper og effekter ----------
const BLOOD = ['#6e0000', '#850606', '#9a0b0b', '#5c0303', '#ad1414'];
const goreOn = () => !SETTINGS || SETTINGS.gore;
const SPL = [];                                            // forhåndstegnede blodpletter (hurtige at tegne)
for (let i = 0; i < 8; i++) {
  const s = document.createElement('canvas'); s.width = s.height = 96;
  const g = s.getContext('2d');
  g.fillStyle = BLOOD[i % BLOOD.length];
  g.beginPath(); g.arc(48, 48, 20 + Math.random() * 6, 0, 6.29); g.fill();
  for (let j = 0; j < 16; j++) {
    const a = Math.random() * 6.28, d = 12 + Math.random() * 30, r = 1.5 + Math.random() * 8;
    g.beginPath(); g.arc(48 + Math.cos(a) * d, 48 + Math.sin(a) * d, r, 0, 6.29); g.fill();
  }
  g.fillStyle = 'rgba(30,0,0,0.35)'; g.beginPath(); g.arc(48, 48, 11, 0, 6.29); g.fill();
  SPL.push(s);
}
let decals = [], tracks = [], drops = [], gibs = [], fx = [];
function splat(x, y, r, rot = rand(0, 6.28), stretch = 1, a = 0.9) {
  if (!goreOn()) return;
  decals.push({ x, y, r, rot, st: stretch, a, img: (Math.random() * SPL.length) | 0 });
  if (decals.length > 650) decals.splice(0, decals.length - 650);
}
function spray(x, y, n, vx, vy, spread, speed, size = 1, upv = 160) {
  if (!goreOn()) return;
  const base = Math.atan2(vy, vx);
  for (let i = 0; i < n; i++) {
    const a = base + rand(-spread, spread), sp = speed * rand(0.2, 1);
    drops.push({ x, y, z: rand(4, 18), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.3, 1) * upv, s: rand(1.5, 4) * size, c: pick(BLOOD) });
  }
  if (drops.length > 1400) drops.splice(0, drops.length - 1400);
}
function gib(x, y, kind, vx, vy, s = 1, col = null) {
  if (!goreOn() && kind !== 'wood') return;
  gibs.push({ x, y, z: 10, vx, vy, vz: rand(120, 300), rot: rand(0, 6.28), vr: rand(-12, 12), kind, s, col, rest: false });
  if (gibs.length > 170) gibs.shift();
}
function addFx(kind, x, y, r, life, vx = 0, vy = 0) {
  fx.push({ kind, x, y, r, life, max: life, vx, vy });
  if (fx.length > 520) fx.shift();
}
function updateGore(dt) {
  for (const d of drops) {
    d.x += d.vx * dt; d.y += d.vy * dt; d.vz -= 900 * dt; d.z += d.vz * dt;
    if (d.z <= 0) { d.dead = true; if (Math.random() < 0.16) splat(d.x, d.y, d.s * 1.3, undefined, 1, 0.85); }
  }
  drops = drops.filter(d => !d.dead);
  for (const g of gibs) {
    if (g.rest) continue;
    g.x += g.vx * dt; g.y += g.vy * dt; g.rot += g.vr * dt; g.vz -= 900 * dt; g.z += g.vz * dt;
    if (g.z <= 0) {
      g.z = 0;
      if (Math.abs(g.vz) > 120) { g.vz *= -0.35; g.vx *= 0.6; g.vy *= 0.6; g.vr *= 0.5; if (g.kind !== 'wood') splat(g.x, g.y, 4 * g.s, undefined, 1, 0.8); }
      else {
        g.vz = 0; g.vx *= 0.9; g.vy *= 0.9; g.vr *= 0.8;
        if (Math.hypot(g.vx, g.vy) < 15) { g.rest = true; if (g.kind !== 'wood') splat(g.x, g.y, 5 * g.s, undefined, 1, 0.7); }
      }
    }
  }
  for (const f of fx) { f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; }
  fx = fx.filter(f => f.life > 0);
}
// alt der er kørt ud bag bilen, smides ud (kaldes et par gange i sekundet)
function cleanupWorld() {
  const below = camY + VH + 220;
  decals = decals.filter(d => d.y < below + 80);
  tracks = tracks.filter(t => t.y < below);
  gibs = gibs.filter(g => g.y < below);
}
function drawDecals(c) {
  for (const d of decals) {
    const s = d.y - camY;
    if (s < -d.r * 4 || s > VH + d.r * 4) continue;
    c.save(); c.globalAlpha = d.a; c.translate(d.x, s); c.rotate(d.rot); c.scale(d.st, 1);
    c.drawImage(SPL[d.img], -d.r * 2, -d.r * 2, d.r * 4, d.r * 4); c.restore();
  }
  c.fillStyle = '#5c0303';
  for (const t of tracks) {
    const s = t.y - camY;
    if (s < -10 || s > VH + 10) continue;
    c.globalAlpha = t.a; c.save(); c.translate(t.x, s); c.rotate(t.ang); c.fillRect(-4, -7, 8, 14); c.restore();
  }
  c.globalAlpha = 1;
}
function drawFlying(c) {
  for (const g of gibs) {
    const s = g.y - camY - g.z * 0.6;
    if (s < -40 || s > VH + 40) continue;
    const k = g.s * (1 + g.z / 220);
    c.save(); c.translate(g.x, s); c.rotate(g.rot);
    if (g.kind === 'head') {
      c.fillStyle = g.col || '#7d8a5c'; c.beginPath(); c.arc(0, 0, 6 * k, 0, 6.29); c.fill();
      c.fillStyle = '#8a0000'; c.beginPath(); c.arc(2.5 * k, 0, 3 * k, 0, 6.29); c.fill();
      c.fillStyle = '#ff2a10'; c.fillRect(-3.5 * k, -2.5 * k, 1.6 * k, 1.6 * k); c.fillRect(-3.5 * k, 1 * k, 1.6 * k, 1.6 * k);
    } else if (g.kind === 'limb') {
      c.fillStyle = g.col || '#7d8a5c'; rrect(c, -8 * k, -2.5 * k, 16 * k, 5 * k, 2 * k); c.fill();
      c.fillStyle = '#9a0b0b'; c.fillRect(6 * k, -3 * k, 4 * k, 6 * k);
    } else if (g.kind === 'wood') {
      c.fillStyle = '#8a6236'; c.fillRect(-7 * k, -2 * k, 14 * k, 4 * k);
    } else {
      c.fillStyle = '#7a0606'; c.beginPath(); c.moveTo(-5 * k, -3 * k); c.lineTo(4 * k, -4 * k); c.lineTo(5 * k, 3 * k); c.lineTo(-3 * k, 4 * k); c.fill();
      c.fillStyle = '#c8a0a0'; c.fillRect(-1 * k, -1 * k, 2.5 * k, 2 * k);
    }
    c.restore();
  }
  for (const d of drops) { c.fillStyle = d.c; const s = d.y - camY - d.z * 0.5, z = d.s * (1 + d.z / 120); c.fillRect(d.x - z / 2, s - z / 2, z, z); }
}
function drawFx(c) {
  for (const f of fx) {
    const k = f.life / f.max, s = f.y - camY;
    if (s < -220 || s > VH + 220) continue;
    if (f.kind === 'smoke') { c.globalAlpha = k * 0.45; c.fillStyle = '#2a2826'; c.beginPath(); c.arc(f.x, s, f.r * (1.8 - k), 0, 6.29); c.fill(); }
    else if (f.kind === 'fire') { c.globalAlpha = Math.min(1, k * 1.4); c.fillStyle = k > 0.6 ? '#ffe070' : k > 0.3 ? '#ff8a20' : '#c03010'; c.beginPath(); c.arc(f.x, s, f.r * (0.4 + k * 0.6), 0, 6.29); c.fill(); }
    else if (f.kind === 'spark') { c.globalAlpha = k; c.strokeStyle = '#ffd860'; c.lineWidth = 2; c.beginPath(); c.moveTo(f.x, s); c.lineTo(f.x - f.vx * 0.03, s - f.vy * 0.03); c.stroke(); }
    else if (f.kind === 'flash') {
      c.globalAlpha = k * 0.85; const g = c.createRadialGradient(f.x, s, 0, f.x, s, f.r);
      g.addColorStop(0, '#fff6c0'); g.addColorStop(0.4, 'rgba(255,160,40,0.8)'); g.addColorStop(1, 'rgba(255,60,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(f.x, s, f.r, 0, 6.29); c.fill();
    }
    else if (f.kind === 'ring') { c.globalAlpha = k; c.strokeStyle = '#ffd0a0'; c.lineWidth = 5 * k; c.beginPath(); c.arc(f.x, s, f.r * (1.15 - k), 0, 6.29); c.stroke(); }
    else if (f.kind === 'muzzle') { c.globalAlpha = k; c.fillStyle = '#ffe9a0'; c.beginPath(); c.arc(f.x, s, f.r * (0.6 + k * 0.6), 0, 6.29); c.fill(); }
    else if (f.kind === 'dust') { c.globalAlpha = k * 0.5; c.fillStyle = '#8a8070'; c.beginPath(); c.arc(f.x, s, f.r * (1.6 - k), 0, 6.29); c.fill(); }
  }
  c.globalAlpha = 1;
}
function resetWorld() { decals = []; tracks = []; drops = []; gibs = []; fx = []; }
