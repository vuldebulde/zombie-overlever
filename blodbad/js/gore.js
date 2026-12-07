'use strict';
// ===== Mutant Blodbad – BLOD OG GORE 🩸 =====
// Alt blod, der rammer gulv, vægge eller platforme, bliver malet ned i ét stort billede (goreCv),
// som dækker hele banen. Derfor bliver blodet liggende – jo længere du overlever, jo værre ser det ud.

const goreCv = document.createElement('canvas'); goreCv.width = WORLD_W; goreCv.height = VH;
const gctx = goreCv.getContext('2d');
const BLOOD = ['#6e0000', '#850606', '#9a0b0b', '#5c0303', '#ad1414'];
const MAX_DROPS = 4000, MAX_GIBS = 240, MAX_DRIPS = 500;
const DRY_SPEED = 0.035;   // hvor hurtigt blodet tørrer og bliver brunt (0 = aldrig)
let drops = [], drips = [], gibs = [], fx = [], screenSplats = [], platDrips = [], wetSpots = [];
let dryT = 0;
const WET_TIME = 30;       // sekunder en blodpøl er våd nok til at give blodige fodspor

function resetGore() {
  gctx.clearRect(0, 0, WORLD_W, VH);
  drops = []; drips = []; gibs = []; fx = []; screenSplats = []; platDrips = []; wetSpots = [];
}

// ---------- blodige fodspor ----------
// pøler huskes som "våde steder"; den der går igennem dem, får blod under fødderne et stykke tid
function surfaceAt(x, y) {
  if (y >= GROUND - 2) return GROUND;
  for (const p of platforms) if (x >= p.x && x <= p.x + p.w && y >= p.y - 2 && y <= p.y + 10) return p.y;
  return null;
}
function addWet(x, y, r) {
  const surf = surfaceAt(x, y);
  if (surf === null) return;
  if (wetSpots.length > 220) wetSpots.shift();
  wetSpots.push({ x, surf, r: r * 1.4, t: time });
}
// tjekker om man står i en våd pøl – sætter "blod under skoene" og stempler fodspor mens man går
function bloodyFeet(o, dt, scale = 1) {
  if (!o.onGround) return;
  if ((o.feet || 0) < 3) for (const s of wetSpots) if (Math.abs(o.x - s.x) < s.r && Math.abs(o.y - s.surf) < 3 && time - s.t < WET_TIME) { o.feet = 5; break; }
  if (!(o.feet > 0)) return;
  o.feet -= dt;
  o.stride = (o.stride || 0) + Math.abs(o.vx) * dt;
  if (o.stride > 15 * scale) {
    o.stride = 0; o.foot = -(o.foot || 1);
    const depth = o.y >= GROUND ? 9 + o.foot * 4 : 4 + o.foot * 1.5;
    stain(o.x + o.foot * 2, o.y + depth, 4.2 * scale, 1.5 * scale, '#5c0303', 0.2 + 0.13 * o.feet);
    stain(o.x + o.foot * 2 + Math.sign(o.vx) * 4.5 * scale, o.y + depth, 1.8 * scale, 1.2 * scale, '#5c0303', 0.2 + 0.13 * o.feet);
  }
}

// en enkelt plet malet ned i blod-billedet
function stain(x, y, rx, ry, color, alpha = 0.9, rot = 0) {
  gctx.globalAlpha = alpha; gctx.fillStyle = color;
  gctx.beginPath(); gctx.ellipse(x, y, rx, ry, rot, 0, 6.2832); gctx.fill();
  gctx.globalAlpha = 1;
}
// en pøl: én stor klat + små klatter rundt om (flad = ligger på gulvet)
function pool(x, y, r, flat = true) {
  const c = pick(BLOOD), fy = flat ? 0.26 : 1;
  stain(x, y, r, r * fy, c, 0.85);
  const n = 3 + (r / 4 | 0);
  for (let i = 0; i < n; i++) {
    const a = rand(0, 6.28), d = r * rand(0.5, 1.6), rr = r * rand(0.15, 0.45);
    stain(x + Math.cos(a) * d, y + Math.sin(a) * d * fy, rr, rr * fy, c, 0.85);
  }
  if (flat) addWet(x, y, r);
}

// ---------- blodråber med tyngdekraft ----------
// sprøjter n dråber ud fra (x,y) i retningen (dx,dy). spread = hvor bredt (Math.PI = til alle sider)
function spawnBlood(x, y, dx, dy, n, spread = 0.5, s0 = 120, s1 = 520, up = 0) {
  n = Math.round(n * goreMul());
  stats.blood += n;
  const base = Math.atan2(dy, dx);
  for (let i = 0; i < n; i++) {
    const a = base + rand(-spread, spread), s = rand(s0, s1);
    const d = {
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - up, sz: rand(1.3, 3.8), c: (Math.random() * BLOOD.length) | 0, t: 0,
      wall: chance(0.22) ? rand(0.03, 0.4) : 9,   // nogle dråber rammer bagvæggen undervejs
      dz: rand(0, 22),                              // hvor langt "inde" på gulvet den lander
    };
    if (drops.length < MAX_DROPS) drops.push(d); else drops[(Math.random() * MAX_DROPS) | 0] = d;
  }
}

function updateBlood(dt) {
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i], y0 = d.y;
    d.t += dt; d.vy += GRAV * dt; d.vx *= 1 - 0.8 * dt;
    d.x += d.vx * dt; d.y += d.vy * dt;
    let gone = false;
    if (d.t > d.wall) {                                         // ramte bagvæggen: aflang stænk + måske en løbende stribe
      const r = d.sz * rand(0.7, 1.5), sp = Math.hypot(d.vx, d.vy);
      stain(d.x, d.y, r * (1 + sp / 900), r, BLOOD[d.c], 0.9, Math.atan2(d.vy, d.vx));
      if (chance(0.16)) addDrip(d.x, d.y, d.sz * 0.7);
      gone = true;
    } else if (d.x < WALL || d.x > WORLD_W - WALL) {               // ramte en endevæg
      d.x = clamp(d.x, WALL, WORLD_W - WALL);
      stain(d.x, d.y, d.sz, d.sz * 1.6, BLOOD[d.c]);
      if (chance(0.5)) addDrip(d.x, d.y, d.sz * 0.8);
      gone = true;
    } else if (d.vy > 0) {
      const s = landing(d.x, y0, d.y);
      if (s !== null) {                                           // landede på gulv/platform: flad plet
        const yy = s + (s === GROUND ? d.dz : rand(1, 8)), r = d.sz * rand(1.1, 2.4);
        stain(d.x, yy, r * (1 + Math.abs(d.vx) / 400), r * 0.32, BLOOD[d.c], 0.9);
        if (s !== GROUND && chance(0.05) && platDrips.length < 120) platDrips.push({ x: d.x, y: s + PLAT_H, t: rand(0.4, 2.5), n: randi(1, 4) });
        gone = true;
      } else if (d.y > VH + 20) gone = true;
    }
    if (gone) { drops[i] = drops[drops.length - 1]; drops.pop(); }
  }
  // blod der drypper ned fra undersiden af platformene
  for (let i = platDrips.length - 1; i >= 0; i--) {
    const p = platDrips[i]; p.t -= dt;
    if (p.t <= 0) {
      if (drops.length < MAX_DROPS) drops.push({ x: p.x, y: p.y, vx: 0, vy: 30, sz: rand(1.5, 2.6), c: 3, wall: 9, t: 0, dz: rand(0, 22) });
      p.n--; p.t = rand(0.5, 1.6);
      if (p.n <= 0) platDrips.splice(i, 1);
    }
  }
  // striber der løber ned ad væggen
  for (let i = drips.length - 1; i >= 0; i--) {
    const r = drips[i], step = r.v * dt;
    gctx.fillStyle = r.c; gctx.fillRect(r.x - r.w / 2, r.y, r.w, step + 1);
    r.y += step; r.v *= 1 - 0.45 * dt; r.life -= dt;
    if (r.y >= GROUND || r.life <= 0 || r.v < 3) {
      stain(r.x, Math.min(r.y, GROUND), r.w * 0.8, r.w * 1.1, r.c);
      drips[i] = drips[drips.length - 1]; drips.pop();
    }
  }
  // blodet tørrer: alt i blod-billedet bliver langsomt mørkere og brunere
  dryT += dt;
  if (dryT > 0.6) {
    dryT = 0;
    gctx.globalCompositeOperation = 'source-atop';
    gctx.fillStyle = `rgba(66,14,8,${DRY_SPEED})`; gctx.fillRect(0, 0, WORLD_W, VH);
    gctx.globalCompositeOperation = 'source-over';
  }
}
function addDrip(x, y, w) {
  if (drips.length < MAX_DRIPS && y < GROUND - 4) drips.push({ x, y, w: Math.max(1.1, w), v: rand(15, 55), life: rand(1.5, 5), c: pick(BLOOD) });
}

function drawBlood(c) {
  c.lineCap = 'round';
  const l = cam.x - 20, r = cam.x + VW + 20;
  for (let ci = 0; ci < BLOOD.length; ci++) {
    c.strokeStyle = BLOOD[ci];
    for (let big = 0; big < 2; big++) {
      c.lineWidth = big ? 3.6 : 2.1; c.beginPath();
      for (const d of drops) {
        if (d.c !== ci || (d.sz > 2.5 ? 1 : 0) !== big || d.x < l || d.x > r) continue;
        c.moveTo(d.x - d.vx * 0.014, d.y - d.vy * 0.014); c.lineTo(d.x, d.y);   // hurtige dråber bliver til streger
      }
      c.stroke();
    }
  }
}

// ---------- kropsdele der flyver rundt ----------
// kind: head, arm, leg, chunk (kødstykke), gut (indvold), bone, eye, wing
function spawnGib(kind, x, y, vx, vy, o = {}) {
  const g = {
    kind, x, y, vx, vy, rot: o.rot ?? rand(0, 6.28), vr: rand(-15, 15), s: o.s || 1, skin: o.skin || '#8d9c74', sp: o.sp || 'walker',
    t: 0, rest: 0, trail: 0, bleed: o.bleed ?? rand(0.6, 2.2), dz: rand(0, 20), flip: chance(0.5) ? 1 : -1, ground: false, surf: 0, pts: null,
    body: o.body || null,                          // til 'upper': mutanten hvis overkrop det er
  };
  if (kind === 'chunk') g.pts = Array.from({ length: 7 }, () => rand(0.6, 1.25));
  gibs.push(g);
  if (gibs.length > MAX_GIBS) bakeGib(gibs.shift());
}
// når en stump ligger stille, males den ned i blod-billedet og bliver liggende for evigt
function bakeGib(g) {
  if (g.ground) pool(g.x, g.y + 2, 4 + 6 * g.s);
  gctx.save(); gctx.translate(g.x, g.y); gctx.rotate(g.rot); drawGibShape(gctx, g); gctx.restore();
}
function updateGibs(dt) {
  for (let i = gibs.length - 1; i >= 0; i--) {
    const g = gibs[i], y0 = g.y;
    g.t += dt;
    if (!g.ground) {
      g.vy += GRAV * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.rot += g.vr * dt;
      if (g.x < WALL + 4 || g.x > WORLD_W - WALL - 4) {
        g.x = clamp(g.x, WALL + 4, WORLD_W - WALL - 4); g.vx *= -0.4;
        stain(g.x, g.y, 5 * g.s, 8 * g.s, pick(BLOOD)); addDrip(g.x, g.y, 2.5);
      }
      if (g.vy > 0) {
        const s = landing(g.x, y0, g.y, false, GROUND + g.dz * 0.6);
        if (s !== null) {
          g.y = s;
          const imp = g.vy;
          if (imp > 260) {                                     // hopper og efterlader en blodklat
            g.vy = -imp * 0.32; g.vx *= 0.6; g.vr *= 0.5;
            pool(g.x, s + 2, 3 + imp / 120 * g.s);
            if (imp > 500) spawnBlood(g.x, s - 2, 0, -1, 3, 1.2, 60, 180);
            sfx('squish', 0.35);
          } else { g.vy = 0; g.ground = true; g.surf = s; }
        }
      }
    } else {
      const fr = Math.pow(0.02, dt);
      g.x += g.vx * dt; g.vx *= fr; g.vr *= fr; g.rot += g.vr * dt;
      if (g.surf < GROUND && !platforms.some(p => g.x >= p.x && g.x <= p.x + p.w && Math.abs(p.y - g.surf) < 1)) g.ground = false;   // gled ud over kanten
      if (Math.abs(g.vx) < 15) g.rest += dt;
      if (g.rest > 1.4) { bakeGib(g); gibs.splice(i, 1); continue; }
    }
    if (g.bleed > 0) {                                         // stumper bløder mens de flyver
      g.bleed -= dt; g.trail -= dt;
      if (g.trail <= 0) { g.trail = 0.035; spawnBlood(g.x, g.y, -g.vx, -g.vy - 1, 1, 0.6, 20, 90); }
    }
  }
}
// eksplosioner skubber til de stumper der allerede ligger
function pushGibs(x, y, R, force) {
  for (const g of gibs) {
    const d = Math.hypot(g.x - x, g.y - y);
    if (d < R) {
      const k = (1 - d / R) * force;
      g.ground = false; g.rest = 0;
      g.vx += (g.x - x) / (d || 1) * k; g.vy -= k * 0.8; g.vr += rand(-10, 10);
    }
  }
}
function drawGibs(c) {
  for (const g of gibs) {
    if (g.x < cam.x - 60 || g.x > cam.x + VW + 60) continue;
    c.save(); c.translate(g.x, g.y); c.rotate(g.rot); drawGibShape(c, g); c.restore();
  }
}
function drawGibShape(c, g) {
  c.scale(g.s * g.flip, g.s);
  switch (g.kind) {
    case 'head':
      if (g.sp === 'hound') { drawHoundHead(c, g.skin, true); break; }
      if (g.sp === 'crow') {
        c.fillStyle = g.skin; c.beginPath(); c.arc(0, 0, 6, 0, 6.28); c.fill();
        c.fillStyle = '#d8c47a'; c.beginPath(); c.moveTo(5, -2); c.lineTo(14, 2); c.lineTo(5, 3); c.fill();
        c.fillStyle = '#7a0000'; c.beginPath(); c.arc(-5, 1, 3, 0, 6.28); c.fill();
        break;
      }
      c.fillStyle = '#7a0000'; c.beginPath(); c.ellipse(0, 8, 6, 3.5, 0, 0, 6.28); c.fill();
      drawHumanHead(c, g.skin, 0, 0, true);
      break;
    case 'arm': limb(c, g.skin, 24, 6, false); break;
    case 'leg': limb(c, g.skin, 28, 7.5, true); break;
    case 'chunk':
      c.fillStyle = '#7d0d0d'; poly(c, g.pts, 9); c.fill();
      c.fillStyle = 'rgba(230,150,140,0.55)'; poly(c, g.pts, 4.5); c.fill();
      break;
    case 'gut':
      c.lineCap = 'round'; c.strokeStyle = '#b5565a'; c.lineWidth = 4.5; c.beginPath();
      for (let i = 0; i <= 10; i++) { const x = -18 + i * 3.6, y = Math.sin(i * 1.3) * 5; i ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.stroke(); c.strokeStyle = 'rgba(255,200,200,0.35)'; c.lineWidth = 1.5; c.stroke();
      break;
    case 'bone':
      c.fillStyle = '#e8dfc8'; c.fillRect(-10, -2, 20, 4);
      for (const x of [-10, 10]) { c.beginPath(); c.arc(x, -2.5, 3, 0, 6.28); c.arc(x, 2.5, 3, 0, 6.28); c.fill(); }
      break;
    case 'eye':
      c.strokeStyle = '#8a1010'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(3, 0); c.quadraticCurveTo(8, 4, 13, 1); c.stroke();
      c.fillStyle = '#f2efe0'; c.beginPath(); c.arc(0, 0, 4.2, 0, 6.28); c.fill();
      c.fillStyle = '#c8b400'; c.beginPath(); c.arc(-1.6, 0, 2, 0, 6.28); c.fill();
      c.fillStyle = '#000'; c.beginPath(); c.arc(-2.1, 0, 0.9, 0, 6.28); c.fill();
      break;
    case 'wing':
      c.fillStyle = g.skin; c.beginPath(); c.moveTo(0, 0); c.lineTo(-22, -8); c.lineTo(-17, 1); c.lineTo(-24, 6); c.closePath(); c.fill();
      c.fillStyle = '#7a0000'; c.beginPath(); c.arc(0, 0, 3, 0, 6.28); c.fill();
      break;
    case 'upper':                                   // overkroppen af en mutant der blev flækket på midten
      c.translate(0, 42 * g.body.sc);
      drawMutant(c, g.body, true, 'upper');
      break;
  }
}
function poly(c, pts, r) {
  c.beginPath();
  pts.forEach((k, i) => { const a = i / pts.length * 6.283, x = Math.cos(a) * r * k, y = Math.sin(a) * r * k * 0.8; i ? c.lineTo(x, y) : c.moveTo(x, y); });
  c.closePath();
}
// en afrevet arm/et ben: hud, blodig ende og en knoglestump der stikker ud
function limb(c, skin, len, w, foot) {
  c.fillStyle = skin; rrect(c, -len / 2, -w / 2, len, w, w / 2); c.fill();
  if (foot) { c.fillStyle = '#2a2420'; c.fillRect(len / 2 - 5, -w / 2, 7, w + 5); }
  c.fillStyle = '#8a0000'; c.beginPath(); c.ellipse(-len / 2, 0, 3, w / 2 + 1, 0, 0, 6.28); c.fill();
  c.fillStyle = '#eee3cc'; c.beginPath(); c.arc(-len / 2 - 1.5, 0, w * 0.24, 0, 6.28); c.fill();
}

// ---------- effekter: gnister, røg, ild, mundingsglimt ----------
function addFx(o) { if (fx.length < 700) fx.push(o); }
function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i];
    f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt;
    if (f.g) f.vy += f.g * dt;
    if (f.drag) { f.vx *= 1 - f.drag * dt; f.vy *= 1 - f.drag * dt; }
    if (f.life <= 0) { fx[i] = fx[fx.length - 1]; fx.pop(); }
  }
}
function drawFx(c) {
  for (const f of fx) {
    const k = Math.max(0, f.life / f.max);
    c.globalAlpha = f.fade === false ? 1 : k;
    if (f.kind === 'smoke') { c.fillStyle = f.color; c.beginPath(); c.arc(f.x, f.y, f.r * (2 - k), 0, 6.28); c.fill(); }
    else if (f.kind === 'ring') { c.strokeStyle = f.color; c.lineWidth = 8 * k; c.beginPath(); c.arc(f.x, f.y, f.r * (1 - k) + 10, 0, 6.28); c.stroke(); }
    else if (f.kind === 'flash') {
      c.globalCompositeOperation = 'lighter'; c.fillStyle = f.color;
      c.beginPath(); c.arc(f.x, f.y, f.r * (0.5 + k * 0.5), 0, 6.28); c.fill();
      c.globalCompositeOperation = 'source-over';
    } else { c.fillStyle = f.color; c.fillRect(f.x - f.r / 2, f.y - f.r / 2, f.r, f.r); }
  }
  c.globalAlpha = 1;
}

// ---------- blod på skærmen (når det sprøjter tæt på dig) ----------
function screenBlood(n, big = 1) {
  if (!settings.screenBlood) return;
  n = Math.round(n * (0.5 + goreMul() * 0.5));
  for (let i = 0; i < n && screenSplats.length < 40; i++) {
    const r = rand(10, 34) * big, life = rand(2.5, 4.5), dir = rand(0, 6.28);
    const x = chance(0.7) ? (chance(0.5) ? rand(0, VW * 0.25) : rand(VW * 0.75, VW)) : rand(0, VW);   // mest ude i kanterne
    screenSplats.push({
      x, y: rand(0, VH * 0.85), r, life, max: life, c: pick(BLOOD), dir, stretch: rand(1.1, 1.7),
      // sprøjt: dråber der bliver mindre, jo længere ud i sprøjte-retningen de er
      sat: Array.from({ length: randi(6, 14) }, () => { const d = rand(1, 3.6); return { a: dir + rand(-0.45, 0.45), d, r: rand(0.06, 0.32) / Math.sqrt(d) }; }),
      // 1-3 striber der løber ned ad skærmen og stopper med en dråbe for enden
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
