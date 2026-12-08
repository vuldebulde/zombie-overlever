'use strict';
// ===== Void Roller – tegning: solnedgangshimmel, banen i 3D-perspektiv, kuglen og effekter =====
// Perspektiv: et punkt (x, y, z) havner på skærmen ved VW/2 + (x - kamera.x) * F / afstand. Banen tegnes
// bagfra og frem (malerens algoritme), så det nære altid ligger oven på det fjerne.

const F = 620, HZ = VH * 0.4, VIEW_D = 190, THICK = 0.9;
const ZONES = [
  { name: 'SUNSET DRIVE', road: ['#3b1452', '#47195f'], edge: '#ff4fd8', side: '#1c0828', sky: ['#120024', '#4a0f5e', '#ff6a3d'] },
  { name: 'NEON TIDE',    road: ['#10264a', '#16305a'], edge: '#3fe6ff', side: '#081428', sky: ['#020a24', '#163a7a', '#ff4fa0'] },
  { name: 'EMBER RIDGE',  road: ['#461808', '#52200c'], edge: '#ff9a30', side: '#200a04', sky: ['#1a0206', '#6a1010', '#ffb040'] },
  { name: 'ICE NEBULA',   road: ['#14324a', '#1a3c56'], edge: '#a8f8ff', side: '#0a1a28', sky: ['#04081a', '#2a3a7a', '#e080ff'] },
  { name: 'GOLDEN HOUR',  road: ['#4a3010', '#563a14'], edge: '#ffd88a', side: '#241606', sky: ['#1a0a20', '#7a2a40', '#ffd060'] },
  { name: 'ULTRAVIOLET',  road: ['#26105a', '#301468'], edge: '#b98cff', side: '#120630', sky: ['#06001a', '#3a0a7a', '#ff50c0'] },
];
const zoneOf = z => ZONES[Math.floor(Math.max(0, z) / 500) % ZONES.length];
function zoneName(n) { return ZONES[n % ZONES.length].name; }

const SKINS = [
  { core: '#ffffff', mid: '#ff4fd8', edge: '#5a0650', glow: '255,79,216' },     // Neon (standard)
  { core: '#fffbe0', mid: '#ffc030', edge: '#6a3a00', glow: '255,190,40' },     // Gold
  { core: '#ffffff', mid: '#60e0ff', edge: '#06385a', glow: '90,220,255' },     // Ice
  { plasma: true },                                                             // Plasma: farven løber rundt
];

// ---------- kameraet ----------
const camR = { x: 0, y: 3, z: -6.5, hx: 0, fy: null, back: 0 };                                    // hx = banens retning (flytter sol og bjerge)
function snapCam() { camR.x = ball.x; camR.y = trackY(ball.z) + 2.6; camR.z = ball.z - 6.5; camR.hx = 0; camR.fy = null; camR.back = 0; }
function updateCam(dt) {
  const gy = trackY(ball.z), falling = ball.under || (ball.dead && ball.deathBy === 'fall');
  const tx = lerp(trackX(ball.z + 6), ball.x, 0.65);
  if (!falling) camR.fy = null; else if (camR.fy === null) camR.fy = camR.y;
  // falder man, bliver kameraet i sin højde og trækker sig tilbage, så man kan se kuglen forsvinde ned i tomrummet
  const ty = falling ? camR.fy : gy + 2.6 + Math.max(0, ball.y - gy) * 0.45;
  const back = falling ? clamp((camR.fy - 2.6 - ball.y) * 1.9, 0, 26) : 0;
  camR.back += (back - camR.back) * Math.min(1, dt * 8);
  camR.x += (tx - camR.x) * Math.min(1, dt * 7);
  camR.y += (ty - camR.y) * Math.min(1, dt * 6);
  camR.z = ball.z - 6.5 - camR.back;
  camR.hx += ((trackX(ball.z + 90) - trackX(ball.z)) / 90 - camR.hx) * Math.min(1, dt * 2);
}
function proj(x, y, z) {
  const k = F / Math.max(0.05, z - camR.z);
  return [VW / 2 + (x - camR.x) * k, HZ - (y - camR.y) * k, k];
}
function quad(c, a, b, d, e) {
  c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], d[1]); c.lineTo(e[0], e[1]); c.closePath(); c.fill();
}

// ---------- himmel ----------
const STARS = Array.from({ length: 90 }, () => ({ x: rand(0, VW * 2), y: rand(0, HZ * 0.8), r: rand(1, 2.4), a: rand(0.3, 1), sp: rand(1, 4), ph: rand(0, 6) }));
const PEAKS = Array.from({ length: 48 }, (_, i) => 18 + Math.abs(Math.sin(i * 1.7) * 40 + Math.sin(i * 0.53) * 30));
function skyGrad(c, zn, alpha) {
  const g = c.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, zn.sky[0]); g.addColorStop(0.24, zn.sky[1]); g.addColorStop(HZ / VH, zn.sky[2]);
  g.addColorStop(HZ / VH + 0.14, zn.sky[1]); g.addColorStop(1, '#05000c');
  c.globalAlpha = alpha; c.fillStyle = g; c.fillRect(-30, -30, VW + 60, VH + 60); c.globalAlpha = 1;
}
function drawSky(c) {
  const z = Math.max(0, ball.z), zi = Math.floor(z / 500), fr = z - zi * 500, zn = ZONES[zi % ZONES.length];
  if (zi > 0 && fr < 80) { skyGrad(c, ZONES[(zi - 1) % ZONES.length], 1); skyGrad(c, zn, fr / 80); }   // blød overgang
  else skyGrad(c, zn, 1);
  // stjerner
  c.fillStyle = '#fff';
  const sh = camR.hx * 400;
  for (const s of STARS) {
    c.globalAlpha = s.a * (0.55 + 0.45 * Math.sin(hudT * s.sp + s.ph));
    const x = ((s.x - sh) % (VW * 2) + VW * 2) % (VW * 2) - VW / 2;
    c.fillRect(x, s.y, s.r, s.r);
  }
  c.globalAlpha = 1;
  // solen med striber
  // solen er halvt nede bag horisonten: kun delen over linjen y = cut tegnes, og striberne følger cirklen
  const sx = VW / 2 - camR.hx * 900, sy = HZ - 20, r = 125, cut = HZ + 30, a = Math.asin((cut - sy) / r);
  const g = c.createLinearGradient(0, sy - r, 0, cut);
  g.addColorStop(0, '#fff3a8'); g.addColorStop(0.55, '#ff9a50'); g.addColorStop(1, '#ff3a8a');
  c.fillStyle = g; c.beginPath(); c.arc(sx, sy, r, Math.PI - a, Math.PI * 2 + a); c.closePath(); c.fill();
  c.fillStyle = zn.sky[2];
  for (let k = 0; k < 5; k++) {
    const y = sy + 4 + k * 9, h = 1.5 + k * 1.2, hw = Math.sqrt(Math.max(0, r * r - (y - sy) * (y - sy)));
    if (y + h < cut) c.fillRect(sx - hw, y, hw * 2, h);
  }
  // bjerge i horisonten
  c.fillStyle = 'rgba(20,4,30,0.85)';
  c.beginPath(); c.moveTo(-10, HZ + 40);
  const off = ((camR.hx * 700) % 80 + 80) % 80, step = VW / 20;
  for (let i = 0; i <= 22; i++) {
    const h = PEAKS[(i + Math.floor(camR.hx * 700 / 80) % PEAKS.length + PEAKS.length * 4) % PEAKS.length];
    c.lineTo(i * step - off, HZ + 30 - h * 0.6);
  }
  c.lineTo(VW + 10, HZ + 40); c.closePath(); c.fill();
}

// ---------- banen ----------
function drawWorld(c) {
  drawSky(c);
  const i0 = Math.max(0, Math.floor((camR.z + 0.6) / SEG)), i1 = Math.min(segs.length - 2, Math.floor((camR.z + VIEW_D) / SEG));
  const bi = Math.floor(ball.z / SEG);
  let ballDone = false;
  for (let i = i1; i >= i0; i--) {
    drawSeg(c, segs[i]);
    if (ball.under && i <= bi && !ballDone) { drawBall(c); ballDone = true; }   // under banen: det nære dækker kuglen
  }
  if (!ballDone) drawBall(c);
  c.globalAlpha = 1;
  drawFx(c);
  if (state === 'play' && !ball.dead && (ball.boostT > 0 || ball.speed > 37)) drawSpeedLines(c);
}

function drawSeg(c, s) {
  let za = s.z; const zb = s.z + SEG;
  if (zb < camR.z + 0.6) return;
  if (za < camR.z + 0.6) za = camR.z + 0.6;
  const fade = clamp((VIEW_D - (za - camR.z)) / 35, 0, 1);
  if (fade <= 0) return;
  c.globalAlpha = fade;
  const zn = zoneOf(s.z), hw = s.w / 2;
  const xa = trackX(za), ya = trackY(za), xb = trackX(zb), yb = trackY(zb);
  if (!s.hole) {
    const aL = proj(xa - hw, ya, za), aR = proj(xa + hw, ya, za), bL = proj(xb - hw, yb, zb), bR = proj(xb + hw, yb, zb);
    const aLd = proj(xa - hw, ya - THICK, za), aRd = proj(xa + hw, ya - THICK, za);
    const bLd = proj(xb - hw, yb - THICK, zb), bRd = proj(xb + hw, yb - THICK, zb);
    // tykkelse: siderne og forkanten (forkanten ses kun efter et hul eller hvor banen bliver bredere)
    c.fillStyle = zn.side;
    if (camR.x < xa - hw) quad(c, aL, bL, bLd, aLd);
    if (camR.x > xa + hw) quad(c, aR, bR, bRd, aRd);
    const prev = segs[s.i - 1];
    if (!prev || prev.hole || prev.w < s.w || za > s.z) quad(c, aL, aR, aRd, aLd);
    // overfladen
    c.fillStyle = zn.road[s.i & 1]; quad(c, aL, bL, bR, aR);
    if (s.pad) drawPad(c, s, za, zb, hw);
    // glødende kanter + stiplet midte
    c.strokeStyle = zn.edge; c.lineWidth = clamp(aL[2] * 0.07, 1, 5);
    c.beginPath(); c.moveTo(aL[0], aL[1]); c.lineTo(bL[0], bL[1]); c.moveTo(aR[0], aR[1]); c.lineTo(bR[0], bR[1]); c.stroke();
    if (!(s.i & 1)) {
      const m0 = proj(xa, ya, za), m1 = proj(lerp(xa, xb, 0.5), lerp(ya, yb, 0.5), (za + zb) / 2);
      c.globalAlpha = fade * 0.35; c.lineWidth = clamp(m0[2] * 0.05, 1, 4);
      c.beginPath(); c.moveTo(m0[0], m0[1]); c.lineTo(m1[0], m1[1]); c.stroke(); c.globalAlpha = fade;
    }
  }
  for (const b of s.blocks) if (!b.broken) drawBlock(c, s, b);
  for (const g of s.gems) if (!g.got) drawGem(c, s, g);
  if (s.tunnel) drawTunnel(c, s, zn, za, zb);
}

function drawPad(c, s, za, zb, hw) {
  const z0 = Math.max(za, s.z + 0.3), z1 = zb - 0.3, w = hw * 0.82;
  const x0 = trackX(z0), y0 = trackY(z0) + 0.02, x1 = trackX(z1), y1 = trackY(z1) + 0.02;
  const a = proj(x0 - w, y0, z0), b = proj(x0 + w, y0, z0), d = proj(x1 + w, y1, z1), e = proj(x1 - w, y1, z1);
  const jump = s.pad === 'jump', pulse = 0.75 + 0.25 * Math.sin(hudT * 8);
  const al = c.globalAlpha;
  c.globalAlpha = al * pulse; c.fillStyle = jump ? '#7fffd0' : '#ffd040'; quad(c, a, b, d, e);
  // pile der peger frem
  c.globalAlpha = al; c.strokeStyle = jump ? '#0a6a50' : '#8a5a00'; c.lineWidth = Math.max(1, a[2] * 0.12);
  c.beginPath();
  for (let k = 0; k < 3; k++) {
    const t = ((k / 3 + (jump ? 0 : hudT * 2)) % 1), z = lerp(z0, z1, t * 0.8 + 0.1), x = trackX(z), y = trackY(z) + 0.03;
    const p1 = proj(x - w * 0.6, y, z), p2 = proj(x, y, z + 0.9), p3 = proj(x + w * 0.6, y, z);
    c.moveTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.lineTo(p3[0], p3[1]);
  }
  c.stroke();
}

function drawBlock(c, s, b) {
  const bz = s.z + b.dz, z0 = bz - BLOCK_D / 2, z1 = bz + BLOCK_D / 2;
  if (z0 < camR.z + 0.6) return;
  const al = c.globalAlpha; c.globalAlpha = al * clamp((z0 - camR.z - 0.6) / 4, 0, 1);   // passerede blokke fader ud foran kameraet
  const off = blockX(b), hw = b.w / 2, x0 = trackX(z0) + off, x1 = trackX(z1) + off, y0 = trackY(z0), y1 = trackY(z1), H = BLOCK_H;
  const fL = proj(x0 - hw, y0, z0), fR = proj(x0 + hw, y0, z0), fRt = proj(x0 + hw, y0 + H, z0), fLt = proj(x0 - hw, y0 + H, z0);
  const bLt = proj(x1 - hw, y1 + H, z1), bRt = proj(x1 + hw, y1 + H, z1);
  if (camR.x < x0 - hw) { c.fillStyle = '#90102c'; quad(c, fL, proj(x1 - hw, y1, z1), bLt, fLt); }
  if (camR.x > x0 + hw) { c.fillStyle = '#90102c'; quad(c, fR, proj(x1 + hw, y1, z1), bRt, fRt); }
  if (camR.y > y0 + H) { c.fillStyle = '#ff7a9a'; quad(c, fLt, fRt, bRt, bLt); }
  c.fillStyle = b.amp ? '#ff3a30' : '#ff2a5a'; quad(c, fL, fR, fRt, fLt);
  c.strokeStyle = '#ffd0da'; c.lineWidth = Math.max(1, fL[2] * 0.05);
  c.beginPath(); c.moveTo(fL[0], fL[1]); c.lineTo(fLt[0], fLt[1]); c.lineTo(fRt[0], fRt[1]); c.lineTo(fR[0], fR[1]); c.stroke();
  if (b.amp) {                                                           // flyttende blok: pile på siden
    c.fillStyle = '#ffe0a0'; const m = proj(x0, y0 + H * 0.5, z0 - 0.01), r = Math.max(1, m[2] * 0.18);
    c.beginPath(); c.moveTo(m[0] - r * 2.2, m[1]); c.lineTo(m[0] - r, m[1] - r); c.lineTo(m[0] - r, m[1] + r); c.fill();
    c.beginPath(); c.moveTo(m[0] + r * 2.2, m[1]); c.lineTo(m[0] + r, m[1] - r); c.lineTo(m[0] + r, m[1] + r); c.fill();
  }
  c.globalAlpha = al;
}

function drawGem(c, s, g) {
  const gz = s.z + g.dz; if (gz < camR.z + 0.8) return;
  const p = proj(trackX(gz) + g.x, trackY(gz) + 0.75 + Math.sin(hudT * 3 + gz) * 0.12, gz), r = 0.3 * p[2];
  if (r < 0.7) return;
  const al = c.globalAlpha;
  c.globalAlpha = al * 0.25; c.fillStyle = '#9ff6ff'; c.beginPath(); c.arc(p[0], p[1], r * 2, 0, Math.PI * 2); c.fill();
  c.globalAlpha = al;
  const w = r * (0.2 + 0.8 * Math.abs(Math.cos(hudT * 3 + gz)));
  c.fillStyle = '#9ff6ff'; c.beginPath();
  c.moveTo(p[0], p[1] - r * 1.4); c.lineTo(p[0] + w, p[1]); c.lineTo(p[0], p[1] + r * 1.4); c.lineTo(p[0] - w, p[1]); c.closePath(); c.fill();
  c.fillStyle = '#ffffff'; c.beginPath();
  c.moveTo(p[0], p[1] - r * 1.4); c.lineTo(p[0] + w * 0.4, p[1] - r * 0.2); c.lineTo(p[0], p[1]); c.closePath(); c.fill();
}

function drawTunnel(c, s, zn, za, zb) {
  const hw = s.w / 2 + 0.5, H = 3.8;
  const shape = (x, y) => [[x - hw, y - THICK], [x - hw, y + H * 0.7], [x - hw * 0.55, y + H], [x + hw * 0.55, y + H], [x + hw, y + H * 0.7], [x + hw, y - THICK]];
  const A = shape(trackX(za), trackY(za)).map(q => proj(q[0], q[1], za));
  const B = shape(trackX(zb), trackY(zb)).map(q => proj(q[0], q[1], zb));
  const al = c.globalAlpha;
  c.globalAlpha = al * 0.55; c.fillStyle = '#12021e';                    // vægge og loft mellem ringene
  for (let k = 0; k < 5; k++) quad(c, A[k], B[k], B[k + 1], A[k + 1]);
  c.globalAlpha = al;
  if (za === s.z) {                                                      // ringen ved segmentets start
    c.strokeStyle = zn.edge; c.lineWidth = Math.max(1.5, A[0][2] * 0.16);
    c.beginPath(); c.moveTo(A[0][0], A[0][1]); for (let k = 1; k < 6; k++) c.lineTo(A[k][0], A[k][1]); c.stroke();
  }
}

// ---------- kuglen ----------
function drawBall(c) {
  if (ball.z - camR.z < 0.8) return;
  const gy = trackY(ball.z), s = segAt(ball.z);
  if (ball.air && !ball.under && s && !s.hole && ball.y > gy) {           // skygge på banen under et hop
    const p = proj(ball.x, gy, ball.z), sc = 1 / (1 + (ball.y - gy) * 0.25);
    c.globalAlpha = 0.35 * sc; c.fillStyle = '#000';
    c.beginPath(); c.ellipse(p[0], p[1], R * p[2] * sc, R * p[2] * 0.3 * sc, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
  }
  const p = proj(ball.x, ball.y + R, ball.z), r = R * p[2];
  let sk = SKINS[clamp(skinIdx(), 0, SKINS.length - 1)];
  if (sk.plasma) {
    const h = (hudT * 90) % 360;
    sk = { core: '#ffffff', mid: `hsl(${h},100%,62%)`, edge: `hsl(${(h + 60) % 360},90%,25%)`, glow: null, hue: h };
  }
  const glow = sk.glow ? `rgba(${sk.glow},0.25)` : `hsla(${sk.hue},100%,60%,0.25)`;
  c.fillStyle = glow; c.beginPath(); c.arc(p[0], p[1], r * 1.55, 0, Math.PI * 2); c.fill();
  const g = c.createRadialGradient(p[0] - r * 0.35, p[1] - r * 0.4, r * 0.1, p[0], p[1], r);
  g.addColorStop(0, sk.core); g.addColorStop(0.45, sk.mid); g.addColorStop(1, sk.edge);
  c.fillStyle = g; c.beginPath(); c.arc(p[0], p[1], r, 0, Math.PI * 2); c.fill();
  // striber der ruller med (så man kan se farten)
  c.save(); c.beginPath(); c.arc(p[0], p[1], r, 0, Math.PI * 2); c.clip();
  c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = Math.max(1, r * 0.12);
  for (let k = 0; k < 3; k++) {
    const ph = ball.roll + k * Math.PI * 2 / 3, cy = Math.cos(ph);
    if (Math.sin(ph) < 0) continue;
    const yy = p[1] - cy * r, hw = Math.sqrt(Math.max(0, 1 - cy * cy)) * r;
    c.beginPath(); c.moveTo(p[0] - hw, yy); c.lineTo(p[0] + hw, yy); c.stroke();
  }
  c.restore();
  if (ball.shield > 0 || ball.inv > 0) {                                  // skjold-boble
    c.strokeStyle = ball.inv > 0 ? `rgba(255,255,255,${0.5 + 0.5 * Math.sin(hudT * 40)})` : 'rgba(120,230,255,0.55)';
    c.lineWidth = Math.max(1.5, r * 0.08); c.beginPath(); c.arc(p[0], p[1], r * 1.35, 0, Math.PI * 2); c.stroke();
  }
}

// ---------- effekter ----------
let fx = [];
function burst(x, y, z, color, n) {
  for (let i = 0; i < n && fx.length < 400; i++)
    fx.push({ x, y, z, vx: rand(-6, 6), vy: rand(2, 11), vz: rand(-3, 6) + ball.speed * 0.6, life: rand(0.5, 1.1), color, s: rand(0.1, 0.28) });
}
function gemFx(x, y, z) { burst(x, y, z, '#9ff6ff', 8); }
function clearFx() { fx = []; }
function updateFx(dt) {
  for (const p of fx) { p.vy -= 22 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.life -= dt; }
  fx = fx.filter(p => p.life > 0);
}
function drawFx(c) {
  for (const p of fx) {
    if (p.z - camR.z < 0.6) continue;
    const q = proj(p.x, p.y, p.z), sz = Math.max(1.5, p.s * q[2]);
    c.globalAlpha = Math.min(1, p.life * 2); c.fillStyle = p.color; c.fillRect(q[0] - sz / 2, q[1] - sz / 2, sz, sz);
  }
  c.globalAlpha = 1;
}
function drawSpeedLines(c) {
  const cx = VW / 2, cy = HZ, n = ball.boostT > 0 ? 18 : 8;
  c.strokeStyle = ball.boostT > 0 ? 'rgba(255,220,120,0.35)' : 'rgba(255,255,255,0.18)'; c.lineWidth = 2;
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rand(-0.2, Math.PI + 0.2), r0 = rand(300, 460), r1 = r0 + rand(90, 220);              // nedad og ud til siderne
    c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.7); c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.7);
  }
  c.stroke();
}
