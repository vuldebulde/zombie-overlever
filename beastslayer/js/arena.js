'use strict';
// ===== Beast Slayer – arenaen: gulv, blod der bliver liggende, partikler og effekter =====
const AX0 = 44, AY0 = 70, AX1 = VW - 44, AY1 = VH - 30;     // arenaens indre kant
const ACX = (AX0 + AX1) / 2, ACY = (AY0 + AY1) / 2;
const TORCHES = [[AX0 - 18, AY0 + 120], [AX0 - 18, AY1 - 120], [AX1 + 18, AY0 + 120], [AX1 + 18, AY1 - 120], [ACX - 300, AY0 - 20], [ACX + 300, AY0 - 20]];

// gulvet tegnes én gang
const LAYER_S = 2;                                                    // lagene har dobbelt opløsning, så de er skarpe på store skærme
const bgCv = document.createElement('canvas'); bgCv.width = VW * LAYER_S; bgCv.height = VH * LAYER_S;
// arenaen males i bgCv – hver verden har sit eget gulv og sine egne farver (paintArena kaldes ved hver ny verden)
let arenaWorld = 1;
const ARENA_PAL = {
  1: { wall: '#2a2420', spike: '#8a8478', torch: '#3a3028', glow: [255, 150, 60], flame: ['#ff8a20', '#ffe070'] },
  2: { wall: '#1f2a1c', spike: '#6a7a58', torch: '#2a3424', glow: [120, 255, 140], flame: ['#5adc6a', '#d8ffb0'] },
  3: { wall: '#1a1214', spike: '#6a4a40', torch: '#2a1a16', glow: [255, 80, 30], flame: ['#ff4a10', '#ffc040'] },
};
function paintArena(w = 1) {
  arenaWorld = ARENA_PAL[w] ? w : 1;
  const P = ARENA_PAL[arenaWorld];
  const g = bgCv.getContext('2d');
  g.setTransform(LAYER_S, 0, 0, LAYER_S, 0, 0); g.clearRect(0, 0, VW, VH);
  let s = 11 + arenaWorld * 101; const r = (a = 0, b = 1) => { s = (s * 16807) % 2147483647; return a + (s / 2147483647) * (b - a); };
  if (arenaWorld === 1) {
    g.fillStyle = '#120e0c'; g.fillRect(0, 0, VW, VH);
    for (let y = AY0; y < AY1; y += 56) for (let x = AX0; x < AX1; x += 56) {                         // stenfliser
      const v = r(-10, 10) | 0; g.fillStyle = `rgb(${46 + v},${40 + v},${36 + v})`; g.fillRect(x + 1, y + 1, 54, 54);
      if (r() < 0.25) { g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + r(5, 50), y + r(5, 50)); g.lineTo(x + r(5, 50), y + r(5, 50)); g.lineTo(x + r(5, 50), y + r(5, 50)); g.stroke(); }
    }
    for (let i = 0; i < 14; i++) {                                                                     // gamle mørke pletter
      g.fillStyle = `rgba(40,4,4,${r(0.25, 0.5)})`; const x = r(AX0 + 40, AX1 - 40), y = r(AY0 + 40, AY1 - 40);
      g.beginPath(); g.ellipse(x, y, r(20, 60), r(14, 40), r(0, 3), 0, 6.29); g.fill();
    }
    for (let i = 0; i < 22; i++) {                                                                     // knogler
      const x = r(AX0 + 20, AX1 - 20), y = r(AY0 + 20, AY1 - 20), a = r(0, 6.28);
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#b8ae98';
      if (r() < 0.3) { g.beginPath(); g.arc(0, 0, 7, 0, 6.29); g.fill(); g.fillStyle = '#2a2420'; g.fillRect(-4, -2, 3, 3); g.fillRect(1, -2, 3, 3); }
      else { g.fillRect(-10, -1.5, 20, 3); g.beginPath(); g.arc(-10, 0, 3, 0, 6.29); g.arc(10, 0, 3, 0, 6.29); g.fill(); }
      g.restore();
    }
  } else if (arenaWorld === 2) {                                                       // sump: mudder, vandpytter, siv og åkander
    g.fillStyle = '#141a10'; g.fillRect(0, 0, VW, VH);
    for (let y = AY0; y < AY1; y += 40) for (let x = AX0; x < AX1; x += 40) {
      const v = r(-8, 8) | 0; g.fillStyle = `rgb(${44 + v},${46 + v},${30 + v})`; g.fillRect(x, y, 40, 40);
    }
    for (let i = 0; i < 260; i++) {                                                    // mudder-klatter så fliserne forsvinder
      const v = r(-10, 10) | 0; g.fillStyle = `rgba(${40 + v},${42 + v},${26 + v},0.8)`;
      g.beginPath(); g.ellipse(r(AX0, AX1), r(AY0, AY1), r(14, 40), r(10, 26), r(0, 3), 0, 6.29); g.fill();
    }
    for (let i = 0; i < 9; i++) {                                                      // mørke vandpytter med lys kant
      const x = r(AX0 + 80, AX1 - 80), y = r(AY0 + 70, AY1 - 70), rx = r(40, 90), ry = r(24, 50);
      g.fillStyle = 'rgba(70,90,60,0.6)'; g.beginPath(); g.ellipse(x, y, rx + 5, ry + 4, 0, 0, 6.29); g.fill();
      g.fillStyle = '#16241c'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.29); g.fill();
      g.fillStyle = 'rgba(140,180,150,0.12)'; g.beginPath(); g.ellipse(x - rx * 0.3, y - ry * 0.3, rx * 0.4, ry * 0.18, -0.3, 0, 6.29); g.fill();
      for (let k = 0; k < 3; k++) {                                                    // åkander
        const a = r(0, 6.28), d = r(0.2, 0.7), lx = x + Math.cos(a) * rx * d, ly = y + Math.sin(a) * ry * d, lr = r(6, 11);
        g.fillStyle = '#3e6a34'; g.beginPath(); g.arc(lx, ly, lr, 0.5, 6.0); g.lineTo(lx, ly); g.fill();
      }
    }
    g.strokeStyle = '#4a5a2c'; g.lineWidth = 2; g.lineCap = 'round';
    for (let i = 0; i < 120; i++) {                                                    // siv langs kanten
      const side = i % 4, t = r(0, 1);
      const x = side === 0 ? lerp(AX0, AX1, t) : side === 1 ? lerp(AX0, AX1, t) : side === 2 ? AX0 + r(2, 26) : AX1 - r(2, 26);
      const y = side === 0 ? AY0 + r(2, 26) : side === 1 ? AY1 - r(2, 26) : lerp(AY0, AY1, t);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + r(-5, 5), y - r(10, 22)); g.stroke();
    }
    for (let i = 0; i < 14; i++) {                                                     // gamle knogler i mudderet
      const x = r(AX0 + 20, AX1 - 20), y = r(AY0 + 20, AY1 - 20);
      g.save(); g.translate(x, y); g.rotate(r(0, 6.28)); g.fillStyle = 'rgba(170,165,130,0.7)';
      g.fillRect(-9, -1.5, 18, 3); g.beginPath(); g.arc(-9, 0, 3, 0, 6.29); g.arc(9, 0, 3, 0, 6.29); g.fill(); g.restore();
    }
  } else {                                                                             // hellforge: obsidian med glødende revner
    g.fillStyle = '#0c0808'; g.fillRect(0, 0, VW, VH);
    for (let y = AY0, row = 0; y < AY1; y += 64, row++) for (let x = AX0 - (row % 2) * 32; x < AX1; x += 64) {
      const v = r(-6, 6) | 0; g.fillStyle = `rgb(${30 + v},${24 + v},${26 + v})`; g.fillRect(x + 1, y + 1, 62, 62);
      g.fillStyle = 'rgba(255,255,255,0.03)'; g.fillRect(x + 2, y + 2, 60, 3);
    }
    for (let i = 0; i < 26; i++) {                                                     // lava-revner: rød glød + gul kerne
      let x = r(AX0 + 30, AX1 - 30), y = r(AY0 + 30, AY1 - 30), a = r(0, 6.28);
      const pts = [[x, y]];
      for (let k = 0; k < 6; k++) { a += r(-0.8, 0.8); x += Math.cos(a) * r(14, 30); y += Math.sin(a) * r(14, 30); pts.push([x, y]); }
      for (const [col, wdt] of [['rgba(255,60,10,0.25)', 9], ['#c02a08', 3.5], ['#ffb030', 1.2]]) {
        g.strokeStyle = col; g.lineWidth = wdt; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath(); pts.forEach(([px, py], k) => k ? g.lineTo(px, py) : g.moveTo(px, py)); g.stroke();
      }
    }
    for (let i = 0; i < 10; i++) {                                                     // kæder på gulvet
      const x = r(AX0 + 40, AX1 - 40), y = r(AY0 + 40, AY1 - 40), a = r(0, 6.28);
      g.strokeStyle = '#4a4040'; g.lineWidth = 2.5;
      for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x + Math.cos(a) * k * 9, y + Math.sin(a) * k * 9, 5, 3, a + (k % 2) * 1.57, 0, 6.29); g.stroke(); }
    }
  }
  // muren rundt om
  g.fillStyle = P.wall; g.fillRect(0, 0, VW, AY0); g.fillRect(0, AY1, VW, VH - AY1); g.fillRect(0, 0, AX0, VH); g.fillRect(AX1, 0, VW - AX1, VH);
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2;
  for (let x = 0; x < VW; x += 48) { g.strokeRect(x, 4, 48, AY0 - 8); g.strokeRect(x, AY1 + 3, 48, VH - AY1 - 6); }
  for (let y = AY0; y < AY1; y += 48) { g.strokeRect(4, y, AX0 - 8, 48); g.strokeRect(AX1 + 4, y, VW - AX1 - 8, 48); }
  g.fillStyle = P.spike;                                                                // pigge langs kanten
  for (let x = AX0 + 10; x < AX1 - 6; x += 22) { g.beginPath(); g.moveTo(x - 5, AY0); g.lineTo(x, AY0 + 9); g.lineTo(x + 5, AY0); g.fill(); g.beginPath(); g.moveTo(x - 5, AY1); g.lineTo(x, AY1 - 9); g.lineTo(x + 5, AY1); g.fill(); }
  for (let y = AY0 + 10; y < AY1 - 6; y += 22) { g.beginPath(); g.moveTo(AX0, y - 5); g.lineTo(AX0 + 9, y); g.lineTo(AX0, y + 5); g.fill(); g.beginPath(); g.moveTo(AX1, y - 5); g.lineTo(AX1 - 9, y); g.lineTo(AX1, y + 5); g.fill(); }
  const sh = g.createLinearGradient(0, AY0, 0, AY0 + 40); sh.addColorStop(0, 'rgba(0,0,0,0.55)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh; g.fillRect(AX0, AY0, AX1 - AX0, 40);
  for (const [x, y] of TORCHES) { g.fillStyle = P.torch; g.fillRect(x - 6, y - 4, 12, 16); g.fillStyle = '#1a1410'; g.fillRect(x - 3, y - 10, 6, 8); }
}
paintArena(1);
// blod og lig bliver liggende i dette billede
const decCv = document.createElement('canvas'); decCv.width = VW * LAYER_S; decCv.height = VH * LAYER_S;
const dec = decCv.getContext('2d');
dec.setTransform(LAYER_S, 0, 0, LAYER_S, 0, 0);

const BLOOD = ['#6e0000', '#850606', '#9a0b0b', '#5c0303', '#ad1414'];
const goreOn = () => !SETTINGS || SETTINGS.gore;
let drops = [], gibs = [], fx = [];
function splat(x, y, r, a = 0.85, col = null) {
  if (!goreOn()) return;
  dec.globalAlpha = a; dec.fillStyle = col || pick(BLOOD);
  dec.beginPath(); dec.arc(x, y, r, 0, 6.29); dec.fill();
  for (let i = 0; i < 5; i++) { const an = rand(0, 6.28), d = r * rand(0.6, 1.7); dec.beginPath(); dec.arc(x + Math.cos(an) * d, y + Math.sin(an) * d, r * rand(0.12, 0.4), 0, 6.29); dec.fill(); }
  dec.globalAlpha = 1;
}
function spray(x, y, n, vx, vy, spread, speed, size = 1, upv = 160, col = null) {
  if (!goreOn()) return;
  const base = Math.atan2(vy, vx);
  for (let i = 0; i < n; i++) {
    const a = base + rand(-spread, spread), sp = speed * rand(0.2, 1);
    drops.push({ x, y, z: rand(4, 20), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(0.3, 1) * upv, s: rand(1.5, 4) * size, c: col || pick(BLOOD) });
  }
  if (drops.length > 1500) drops.splice(0, drops.length - 1500);
}
function gib(x, y, kind, vx, vy, s = 1, col = null) {
  if (!goreOn()) return;
  gibs.push({ x, y, z: 12, vx, vy, vz: rand(140, 320), rot: rand(0, 6.28), vr: rand(-12, 12), kind, s, col });
  if (gibs.length > 160) gibs.shift();
}
function addFx(kind, x, y, r, life, vx = 0, vy = 0) {
  fx.push({ kind, x, y, r, life, max: life, vx, vy });
  if (fx.length > 600) fx.shift();
}
function drawGibShape(c, g, k) {
  if (g.kind === 'head') {
    c.fillStyle = g.col || '#7d8a5c'; c.beginPath(); c.arc(0, 0, 6 * k, 0, 6.29); c.fill();
    c.fillStyle = '#8a0000'; c.beginPath(); c.arc(2.5 * k, 0, 3 * k, 0, 6.29); c.fill();
  } else if (g.kind === 'limb') {
    c.fillStyle = g.col || '#7d8a5c'; rrect(c, -8 * k, -2.5 * k, 16 * k, 5 * k, 2 * k); c.fill();
    c.fillStyle = '#9a0b0b'; c.fillRect(6 * k, -3 * k, 4 * k, 6 * k);
  } else if (g.kind === 'bone') {
    c.fillStyle = '#d8d0bc'; c.fillRect(-7 * k, -1.5 * k, 14 * k, 3 * k);
  } else {
    c.fillStyle = g.col || '#7a0606'; c.beginPath(); c.moveTo(-5 * k, -3 * k); c.lineTo(4 * k, -4 * k); c.lineTo(5 * k, 3 * k); c.lineTo(-3 * k, 4 * k); c.fill();
    c.fillStyle = '#c8a0a0'; c.fillRect(-1 * k, -1 * k, 2.5 * k, 2 * k);
  }
}
function updateGore(dt) {
  for (const d of drops) {
    d.x += d.vx * dt; d.y += d.vy * dt; d.vz -= 900 * dt; d.z += d.vz * dt;
    if (d.z <= 0) { d.dead = true; if (Math.random() < 0.3) splat(d.x, d.y, d.s * 0.9, 0.8, d.c); }
  }
  drops = drops.filter(d => !d.dead);
  for (const g of gibs) {
    g.x += g.vx * dt; g.y += g.vy * dt; g.rot += g.vr * dt; g.vz -= 900 * dt; g.z += g.vz * dt;
    if (g.x < AX0 || g.x > AX1) { g.vx *= -0.5; g.x = clamp(g.x, AX0, AX1); }
    if (g.y < AY0 || g.y > AY1) { g.vy *= -0.5; g.y = clamp(g.y, AY0, AY1); }
    if (g.z <= 0) {
      g.z = 0;
      if (Math.abs(g.vz) > 120) { g.vz *= -0.35; g.vx *= 0.6; g.vy *= 0.6; g.vr *= 0.5; splat(g.x, g.y, 4 * g.s, 0.8); }
      else { g.vz = 0; g.vx *= 0.88; g.vy *= 0.88; g.vr *= 0.8; if (Math.hypot(g.vx, g.vy) < 15) g.rest = true; }
    }
    if (g.rest) {                                                     // stumpen bliver liggende (tegnes ind i gulvet)
      splat(g.x, g.y, 5 * g.s, 0.7);
      dec.save(); dec.translate(g.x, g.y); dec.rotate(g.rot); drawGibShape(dec, g, g.s); dec.restore();
    }
  }
  gibs = gibs.filter(g => !g.rest);
  for (const f of fx) { f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; }
  fx = fx.filter(f => f.life > 0);
}
function drawFlying(c) {
  for (const g of gibs) {
    const k = g.s * (1 + g.z / 200);
    c.save(); c.translate(g.x, g.y - g.z * 0.6); c.rotate(g.rot); drawGibShape(c, g, k); c.restore();
  }
  for (const d of drops) { c.fillStyle = d.c; const z = d.s * (1 + d.z / 120); c.fillRect(d.x - z / 2, d.y - d.z * 0.5 - z / 2, z, z); }
}
function drawFx(c) {
  for (const f of fx) {
    const k = f.life / f.max;
    if (f.kind === 'smoke') { c.globalAlpha = k * 0.45; c.fillStyle = '#2a2826'; c.beginPath(); c.arc(f.x, f.y, f.r * (1.8 - k), 0, 6.29); c.fill(); }
    else if (f.kind === 'fire') { c.globalAlpha = Math.min(1, k * 1.4); c.fillStyle = k > 0.6 ? '#ffe070' : k > 0.3 ? '#ff8a20' : '#c03010'; c.beginPath(); c.arc(f.x, f.y, f.r * (0.4 + k * 0.6), 0, 6.29); c.fill(); }
    else if (f.kind === 'spark') { c.globalAlpha = k; c.strokeStyle = '#ffd860'; c.lineWidth = 2; c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x - f.vx * 0.03, f.y - f.vy * 0.03); c.stroke(); }
    else if (f.kind === 'flash') {
      c.globalAlpha = k * 0.85; const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      g.addColorStop(0, '#fff6c0'); g.addColorStop(0.4, 'rgba(255,160,40,0.8)'); g.addColorStop(1, 'rgba(255,60,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(f.x, f.y, f.r, 0, 6.29); c.fill();
    }
    else if (f.kind === 'ring') { c.globalAlpha = k; c.strokeStyle = '#ffd0a0'; c.lineWidth = 5 * k; c.beginPath(); c.arc(f.x, f.y, f.r * (1.15 - k), 0, 6.29); c.stroke(); }
    else if (f.kind === 'muzzle') { c.globalAlpha = k; c.fillStyle = '#ffe9a0'; c.beginPath(); c.arc(f.x, f.y, f.r * (0.6 + k * 0.6), 0, 6.29); c.fill(); }
    else if (f.kind === 'dust') { c.globalAlpha = k * 0.5; c.fillStyle = '#8a8070'; c.beginPath(); c.arc(f.x, f.y, f.r * (1.6 - k), 0, 6.29); c.fill(); }
    else if (f.kind === 'acid') { c.globalAlpha = k * 0.7; c.fillStyle = '#a0e040'; c.beginPath(); c.arc(f.x, f.y, f.r * (1.4 - k * 0.6), 0, 6.29); c.fill(); }
    else if (f.kind === 'spike') {
      c.globalAlpha = Math.min(1, k * 2); c.fillStyle = '#c8b8a0';
      for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28 + f.vx, x = f.x + Math.cos(a) * f.r * 0.5, y = f.y + Math.sin(a) * f.r * 0.5; c.beginPath(); c.moveTo(x - 5, y + 4); c.lineTo(x, y - f.r * 0.9 * Math.min(1, (1 - k) * 6)); c.lineTo(x + 5, y + 4); c.fill(); }
    }
  }
  c.globalAlpha = 1;
}
function drawTorches(c, t) {
  c.save(); c.globalCompositeOperation = 'lighter';
  for (const [x, y] of TORCHES) {
    const fl = 0.8 + Math.sin(t * 9 + x) * 0.1 + Math.sin(t * 23 + y) * 0.06;
    const g = c.createRadialGradient(x, y - 8, 4, x, y - 8, 200 * fl);
    const [R, G, B] = ARENA_PAL[arenaWorld].glow;
    g.addColorStop(0, `rgba(${R},${G},${B},0.32)`); g.addColorStop(1, `rgba(${R},${G},${B},0)`);
    c.fillStyle = g; c.beginPath(); c.arc(x, y - 8, 200 * fl, 0, 6.29); c.fill();
  }
  c.restore();
  for (const [x, y] of TORCHES) {
    const fl = Math.sin(t * 13 + x) * 2;
    const [f1, f2] = ARENA_PAL[arenaWorld].flame;
    c.fillStyle = f1; c.beginPath(); c.ellipse(x, y - 14, 5, 9 + fl, 0, 0, 6.29); c.fill();
    c.fillStyle = f2; c.beginPath(); c.ellipse(x, y - 12, 2.5, 5 + fl * 0.5, 0, 0, 6.29); c.fill();
  }
}
function resetArena() { dec.clearRect(0, 0, VW, VH); drops = []; gibs = []; fx = []; }
const inArena = (x, y, m = 0) => x > AX0 + m && x < AX1 - m && y > AY0 + m && y < AY1 - m;
