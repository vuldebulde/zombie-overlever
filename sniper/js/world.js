'use strict';
// ===== Rooftop Sniper – verden: dybde, baggrund, blod der bliver liggende, partikler og eksplosioner =====
// Gaden ses skråt oppefra: z = 0 er langt væk (højt oppe og lille), z = 1 er tæt på (nederst og stor).

const FAR_Y = 352, NEAR_Y = 690;                 // hvor fødderne står ved z = 0 og z = 1
const footY = z => FAR_Y + (NEAR_Y - FAR_Y) * z;
const scaleAt = z => 0.42 + 0.78 * z;
const BARRIER_X = 150;                           // barrikadens højre kant – her stopper zombierne
const GRAV = 900;

// ---------- baggrunden tegnes én gang ind i et billede ----------
const bgCv = document.createElement('canvas'); bgCv.width = VW; bgCv.height = VH;
const decCv = document.createElement('canvas'); decCv.width = VW; decCv.height = VH;     // blod og lig der bliver liggende
const dec = decCv.getContext('2d');
let bgSeed = 3;
const srnd = (a = 0, b = 1) => { bgSeed = (bgSeed * 16807) % 2147483647; return a + (bgSeed / 2147483647) * (b - a); };

(function paintBackground() {
  const c = bgCv.getContext('2d');
  bgSeed = 3;
  const sky = c.createLinearGradient(0, 0, 0, 300);
  sky.addColorStop(0, '#120d18'); sky.addColorStop(0.6, '#3a1f22'); sky.addColorStop(1, '#6a3420');
  c.fillStyle = sky; c.fillRect(0, 0, VW, 320);
  const sun = c.createRadialGradient(980, 250, 10, 980, 250, 260);
  sun.addColorStop(0, 'rgba(255,140,60,0.55)'); sun.addColorStop(1, 'rgba(255,140,60,0)');
  c.fillStyle = sun; c.fillRect(600, 0, 680, 330);
  // fjern skyline med brande
  for (let x = -20; x < VW; x += srnd(40, 90)) {
    const h = srnd(60, 170), w = srnd(36, 80);
    c.fillStyle = '#1c1418'; c.fillRect(x, 300 - h, w, h);
    if (srnd() < 0.25) {
      const g = c.createRadialGradient(x + w / 2, 300 - h, 2, x + w / 2, 300 - h, 50);
      g.addColorStop(0, 'rgba(255,110,30,0.5)'); g.addColorStop(1, 'rgba(255,110,30,0)');
      c.fillStyle = g; c.fillRect(x - 40, 300 - h - 50, w + 80, 100);
    }
  }
  // husfacaderne bag gaden
  let x = 0;
  while (x < VW) {
    const w = srnd(130, 220), top = srnd(120, 190), col = pick(['#3b3030', '#35302c', '#2f3236', '#3a332a']);
    c.fillStyle = col; c.fillRect(x, top, w, 340 - top);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x, top, w, 6);
    for (let wy = top + 18; wy < 300; wy += 34) for (let wx = x + 12; wx < x + w - 24; wx += 30) {
      const r = srnd();
      c.fillStyle = r < 0.08 ? '#d9a650' : r < 0.5 ? '#141114' : '#211c1e';
      c.fillRect(wx, wy, 16, 20);
      if (r > 0.92) { c.fillStyle = '#0a0809'; c.beginPath(); c.moveTo(wx, wy); c.lineTo(wx + 16, wy + 20); c.lineTo(wx + 4, wy + 20); c.fill(); }
    }
    x += w + srnd(0, 8);
  }
  // fortov, gade, kantsten
  c.fillStyle = '#4a4542'; c.fillRect(0, 326, VW, 26);
  c.fillStyle = '#5e5955'; c.fillRect(0, 348, VW, 5);
  const road = c.createLinearGradient(0, FAR_Y, 0, VH);
  road.addColorStop(0, '#302d2c'); road.addColorStop(1, '#45403c');
  c.fillStyle = road; c.fillRect(0, FAR_Y, VW, VH - FAR_Y);
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(0,0,0,${srnd(0.05, 0.2)})`; c.fillRect(srnd(0, VW), srnd(FAR_Y, VH), srnd(2, 6), srnd(1, 3)); }
  c.fillStyle = '#c9b458';
  const midY = footY(0.5);
  for (let lx = 200; lx < VW; lx += 90) c.fillRect(lx, midY - 2, 46, 5);
  for (let i = 0; i < 7; i++) {                                        // revner i asfalten
    let cx = srnd(200, VW), cy = srnd(FAR_Y + 20, VH - 20);
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx, cy);
    for (let k = 0; k < 6; k++) { cx += srnd(-30, 30); cy += srnd(-8, 8); c.lineTo(cx, cy); }
    c.stroke();
  }
  // barrikaden: biler, sandsække og plader stablet op i venstre side
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, 300, BARRIER_X + 14, VH - 300);
  for (let y = 300; y < VH; y += 36) {
    const s = scaleAt((y - FAR_Y) / (NEAR_Y - FAR_Y));
    for (let bx = 8; bx < BARRIER_X - 10; bx += 34 * Math.max(0.6, s)) {
      c.fillStyle = pick(['#6b5b3e', '#5d4f36', '#76663f']);
      rrect(c, bx, y, 32 * Math.max(0.6, s), 22, 8); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(bx, y + 16, 32 * Math.max(0.6, s), 6);
    }
  }
  c.fillStyle = '#4b5056'; c.fillRect(BARRIER_X - 18, 290, 18, VH - 290);           // stålplader foran
  c.fillStyle = '#5f656c'; for (let y = 296; y < VH; y += 60) c.fillRect(BARRIER_X - 18, y, 18, 4);
  c.strokeStyle = '#8a8f96'; c.lineWidth = 2;
  for (let y = 300; y < VH; y += 48) { c.beginPath(); c.moveTo(BARRIER_X - 4, y); for (let k = 0; k < 6; k++) c.lineTo(BARRIER_X - 4 + (k % 2 ? 8 : 0), y + k * 8); c.stroke(); }   // pigtråd
})();

// ---------- ting på gaden (man kan ikke skyde igennem dem) ----------
const PROPS = [
  { kind: 'car', x: 690, z: 0.3, w: 150, h: 58, col: '#5a3b33' },
  { kind: 'barrels', x: 1010, z: 0.78, w: 70, h: 64, col: '#7a4a1e' },
  { kind: 'car', x: 420, z: 0.86, w: 170, h: 66, col: '#2e4b66' },
];
function propBox(p) {
  const s = scaleAt(p.z), fy = footY(p.z);
  return { x0: p.x - p.w * s / 2, x1: p.x + p.w * s / 2, y0: fy - p.h * s, y1: fy, s, fy };
}
function drawProp(c, p) {
  const b = propBox(p), s = b.s;
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(p.x, b.fy, p.w * s * 0.55, 8 * s, 0, 0, 6.3); c.fill();
  if (p.kind === 'car') {
    c.fillStyle = p.col; rrect(c, b.x0, b.y0 + 22 * s, b.x1 - b.x0, (p.h - 30) * s, 8 * s); c.fill();
    c.fillStyle = shadeCol(p.col, -25); rrect(c, b.x0 + 28 * s, b.y0, (b.x1 - b.x0) * 0.55, 30 * s, 10 * s); c.fill();
    c.fillStyle = '#151a1f'; c.fillRect(b.x0 + 36 * s, b.y0 + 6 * s, (b.x1 - b.x0) * 0.2, 16 * s); c.fillRect(b.x0 + 36 * s + (b.x1 - b.x0) * 0.24, b.y0 + 6 * s, (b.x1 - b.x0) * 0.2, 16 * s);
    c.fillStyle = '#111'; for (const wx of [b.x0 + 30 * s, b.x1 - 30 * s]) { c.beginPath(); c.arc(wx, b.fy - 8 * s, 14 * s, 0, 6.3); c.fill(); }
    c.fillStyle = 'rgba(120,60,20,0.5)'; c.fillRect(b.x0 + 10 * s, b.y0 + 30 * s, 30 * s, 8 * s);        // rust
  } else {
    for (let i = 0; i < 2; i++) {
      const bx = b.x0 + i * 34 * s;
      c.fillStyle = i ? '#6a3f18' : p.col; rrect(c, bx, b.y0, 32 * s, p.h * s, 5 * s); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(bx, b.y0 + 18 * s, 32 * s, 4 * s); c.fillRect(bx, b.y0 + 42 * s, 32 * s, 4 * s);
      c.fillStyle = '#e8c33a'; c.font = `${Math.round(16 * s)}px ${BIG}`; c.textAlign = 'center'; c.fillText('☢', bx + 16 * s, b.y0 + 36 * s);
    }
  }
}
function shadeCol(hex, amt) {
  const n = parseInt(hex.slice(1), 16), f = v => clamp(v + amt, 0, 255);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// ---------- blod og stumper ----------
const BLOOD = ['#6e0000', '#850606', '#9a0b0b', '#5c0303', '#ad1414'];
let drops = [], gibs = [], fx = [];
const goreOn = () => !SETTINGS || SETTINGS.gore;
function spray(x, y, gy, n, vx, vy, spread, speed, size = 1) {
  if (!goreOn()) n = Math.ceil(n * 0.15);
  for (let i = 0; i < n && drops.length < 1600; i++) {
    const a = Math.atan2(vy, vx) + rand(-spread, spread), sp = speed * rand(0.3, 1.1);
    drops.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, gy: gy + rand(-6, 6), r: rand(1, 2.6) * size, col: pick(BLOOD) });
  }
}
function gib(x, y, gy, s, kind, vx, vy) {
  if (!goreOn() || gibs.length > 160) return;
  gibs.push({ x, y, gy: gy + rand(-5, 5), vx: vx + rand(-120, 120), vy: vy + rand(-260, -60), a: rand(0, 6.3), va: rand(-12, 12), s, kind });
}
function splat(x, y, r, alpha = 0.9) {
  dec.globalAlpha = alpha; dec.fillStyle = pick(BLOOD);
  dec.beginPath(); dec.ellipse(x, y, r, r * 0.38, 0, 0, 6.3); dec.fill();
  for (let i = 0; i < 4; i++) { dec.beginPath(); dec.ellipse(x + rand(-r, r) * 1.6, y + rand(-r, r) * 0.5, r * rand(0.15, 0.4), r * rand(0.06, 0.15), 0, 0, 6.3); dec.fill(); }
  dec.globalAlpha = 1;
}
function drawGibShape(c, g) {
  const s = g.s;
  c.save(); c.translate(g.x, g.y); c.rotate(g.a);
  if (g.kind === 'skull') { c.fillStyle = '#e3d8c2'; c.beginPath(); c.arc(0, 0, 5 * s, 0, 6.3); c.fill(); c.fillStyle = '#8a0000'; c.beginPath(); c.arc(1.5 * s, 1 * s, 2.4 * s, 0, 6.3); c.fill(); }
  else if (g.kind === 'limb') { c.fillStyle = '#7d8a5c'; rrect(c, -9 * s, -3 * s, 18 * s, 6 * s, 3 * s); c.fill(); c.fillStyle = '#8a0000'; c.beginPath(); c.arc(-9 * s, 0, 3.4 * s, 0, 6.3); c.fill(); }
  else { c.fillStyle = pick(['#7d0d0d', '#9a1a1a', '#5c0505']); rrect(c, -5 * s, -4 * s, 10 * s, 8 * s, 3 * s); c.fill(); }
  c.restore();
}
function updateGore(dt) {
  for (const d of drops) {
    d.vy += GRAV * dt; d.x += d.vx * dt; d.y += d.vy * dt;
    if (d.y >= d.gy) { d.dead = true; dec.fillStyle = d.col; dec.beginPath(); dec.ellipse(d.x, d.gy, d.r * 1.6, d.r * 0.6, 0, 0, 6.3); dec.fill(); }
  }
  drops = drops.filter(d => !d.dead);
  for (const g of gibs) {
    g.vy += GRAV * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.a += g.va * dt;
    if (g.y >= g.gy) { g.dead = true; g.y = g.gy; splat(g.x, g.gy, 6 * g.s, 0.8); drawGibShape(dec, g); }
  }
  gibs = gibs.filter(g => !g.dead);
  for (const f of fx) f.life -= dt;
  fx = fx.filter(f => f.life > 0);
}
function drawGore(c) {
  for (const d of drops) { c.fillStyle = d.col; c.fillRect(d.x - d.r / 2, d.y - d.r / 2, d.r, d.r); }
  for (const g of gibs) drawGibShape(c, g);
}
// effekter: 'flash' (eksplosion), 'dust' (forbier), 'spark' (ramte en bil), 'ring'
function addFx(kind, x, y, r, life) { fx.push({ kind, x, y, r, life, max: life }); }
function drawFx(c) {
  for (const f of fx) {
    const k = f.life / f.max;
    if (f.kind === 'flash') {
      const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      g.addColorStop(0, `rgba(255,230,160,${k})`); g.addColorStop(0.4, `rgba(255,120,30,${k * 0.8})`); g.addColorStop(1, 'rgba(120,20,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(f.x, f.y, f.r * (1.3 - k * 0.3), 0, 6.3); c.fill();
    } else if (f.kind === 'dust') {
      c.fillStyle = `rgba(150,140,120,${k * 0.6})`; c.beginPath(); c.arc(f.x, f.y - (1 - k) * 10, f.r * (1.6 - k), 0, 6.3); c.fill();
    } else if (f.kind === 'spark') {
      c.strokeStyle = `rgba(255,220,120,${k})`; c.lineWidth = 2; c.beginPath();
      for (let i = 0; i < 5; i++) { const a = i * 1.26; c.moveTo(f.x, f.y); c.lineTo(f.x + Math.cos(a) * f.r * (1.4 - k), f.y + Math.sin(a) * f.r * (1.4 - k)); }
      c.stroke();
    } else if (f.kind === 'ring') {
      c.strokeStyle = `rgba(255,255,255,${k * 0.6})`; c.lineWidth = 3; c.beginPath(); c.arc(f.x, f.y, f.r * (1.5 - k), 0, 6.3); c.stroke();
    }
  }
}
function resetWorld() {
  drops = []; gibs = []; fx = [];
  dec.clearRect(0, 0, VW, VH);
}
