'use strict';
// ===== Udbrud – tegning af kortet/bygninger + tårne og fælder =====

const cellRnd = (i, k = 0) => (((i * 2654435761 + k * 97531) >>> 0) % 10000) / 10000;   // fast "tilfældigt" tal pr. felt
const isWood = b => b.def.id === 'wood' || b.def.id === 'gate';

function updateBuildings(dt) {
  bunker.hit -= dt;
  for (const b of buildings) {
    b.hit -= dt;
    if (b.def.id === 'turret') {
      b.cd -= dt;
      if (!b.tgt || b.tgt.dead || b.tgt.under || hyp(b.tgt.x - b.x, b.tgt.y - b.y) > b.def.range) b.tgt = turretTarget(b);
      if (b.tgt) {
        const want = Math.atan2(b.tgt.y - b.y, b.tgt.x - b.x);
        let d = want - b.ang; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283;
        b.ang += clamp(d, -dt * 9, dt * 9);
        if (b.cd <= 0 && Math.abs(d) < 0.25) {
          b.cd = b.def.rate;
          const a = b.ang + rand(-0.05, 0.05), tx = b.x + Math.cos(b.ang) * 22, ty = b.y + Math.sin(b.ang) * 22;
          bullets.push({ x: tx, y: ty, vx: Math.cos(a) * 1500, vy: Math.sin(a) * 1500, life: 0.3, dmg: b.def.dmg * turretMul(), kb: 50, turret: true });
          addFx({ x: tx, y: ty, vx: 0, vy: 0, life: 0.05, max: 0.05, r: 12, color: '#ffcf6a', kind: 'flash', light: 70 });
          sfx('turret', hyp(player.x - b.x, player.y - b.y) < 600 ? 1 : 0.4);
        }
      }
    } else if (b.def.id === 'saw') { b.spin += dt * (b.busy > 0 ? 34 : 14); b.busy -= dt; }
  }
  flowT -= dt;
  if (flowDirty && flowT <= 0) { computeFlow(); flowT = 0.25; }
}
function turretTarget(b) {
  let best = null, bd = b.def.range;
  for (const m of mobs) { if (m.dead || m.under) continue; const d = hyp(m.x - b.x, m.y - b.y); if (d < bd) { bd = d; best = m; } }
  return best;
}
// en mutant står på en fælde (kaldes fra mutant-koden)
function trapEffect(m, b, dt) {
  if (m.under) return;
  const id = b.def.id;
  if (id === 'mine') { destroyBuilding(b, true); explode(b.x, b.y, 130 * mineMul(), 220 * mineMul()); return; }
  if (id === 'spikes') {
    m.slowT = 0.3;
    hitMob(m, 30 * dt, m.x, m.y, 0, 0, 0, 'spikes');
    b.blood = Math.min(1, b.blood + dt * 0.4);
    damageBuilding(b, 10 * dt);
  } else if (id === 'saw') {
    m.slowT = 0.3; b.busy = 0.25;
    hitMob(m, b.def.dps * sawMul() * dt, m.x, m.y, rand(-1, 1), rand(-1, 1), 0, 'saw');
    b.blood = Math.min(1, b.blood + dt * 0.6);
    if (chance(dt * 30)) { const a = rand(0, 6.28); spawnBlood(b.x, b.y, 6, Math.cos(a), Math.sin(a), 3, 0.3, 200, 520, 150); }
    if (chance(dt * 3 * goreMul())) spawnGib('chunk', b.x, b.y, 8, rand(-220, 220), rand(-220, 220), rand(150, 320), { s: rand(0.4, 0.8) });
    sfx('saw');
    damageBuilding(b, 14 * dt);
  }
}

// ---------- tegning ----------
function view() { return { x0: Math.max(0, toCell(cam.x) - 1), y0: Math.max(0, toCell(cam.y) - 1), x1: Math.min(GW - 1, toCell(cam.x + VW) + 1), y1: Math.min(GH - 1, toCell(cam.y + VH) + 1) }; }
function drawGround(c) {
  const sx = clamp(Math.floor(cam.x), 0, WORLD - VW), sy = clamp(Math.floor(cam.y), 0, WORLD - VH);
  c.drawImage(groundCv, sx / 2, sy / 2, VW / 2 + 2, VH / 2 + 2, sx, sy, VW + 4, VH + 4);
}
function drawZone(c, strong) {
  c.save();
  c.strokeStyle = strong ? 'rgba(255,200,90,0.75)' : 'rgba(255,200,90,0.22)'; c.lineWidth = strong ? 3 : 2; c.setLineDash([14, 10]);
  c.strokeRect(ZONE.x0 * TILE, ZONE.y0 * TILE, (ZONE.x1 - ZONE.x0 + 1) * TILE, (ZONE.y1 - ZONE.y0 + 1) * TILE);
  c.setLineDash([]);
  if (strong) {
    const v = view();
    c.strokeStyle = 'rgba(255,220,150,0.08)'; c.lineWidth = 1; c.beginPath();
    for (let gx = Math.max(v.x0, ZONE.x0); gx <= Math.min(v.x1, ZONE.x1 + 1); gx++) { c.moveTo(gx * TILE, Math.max(v.y0, ZONE.y0) * TILE); c.lineTo(gx * TILE, (Math.min(v.y1, ZONE.y1) + 1) * TILE); }
    for (let gy = Math.max(v.y0, ZONE.y0); gy <= Math.min(v.y1, ZONE.y1 + 1); gy++) { c.moveTo(Math.max(v.x0, ZONE.x0) * TILE, gy * TILE); c.lineTo((Math.min(v.x1, ZONE.x1) + 1) * TILE, gy * TILE); }
    c.stroke();
  }
  c.restore();
}
function drawRocks(c) {
  const v = view();
  for (let gy = v.y0; gy <= v.y1; gy++) for (let gx = v.x0; gx <= v.x1; gx++) {
    const i = idx(gx, gy), k = rock[i];
    if (!k) continue;
    const x = gx * TILE, y = gy * TILE;
    if (k === 1) {
      c.fillStyle = '#2e2c28'; c.beginPath(); c.ellipse(x + 22, y + 26, 21, 15, 0, 0, 6.3); c.fill();
      c.fillStyle = cellRnd(i) < 0.5 ? '#77736b' : '#6a675f'; c.beginPath();
      for (let n = 0; n < 7; n++) { const a = n / 7 * 6.283, r = 15 + cellRnd(i, n) * 6; c[n ? 'lineTo' : 'moveTo'](x + 20 + Math.cos(a) * r, y + 19 + Math.sin(a) * r * 0.85); }
      c.fill(); c.fillStyle = 'rgba(255,255,255,0.12)'; c.beginPath(); c.ellipse(x + 15, y + 13, 7, 4, -0.4, 0, 6.3); c.fill();
    } else if (wreckRun(i) % 2 === 0) {
      // et bilvrag fylder 2 felter: tegn det fra hvert andet vrag-felt i en række (et enligt felt får en bil der stikker lidt ud)
      drawWreck(c, gx + 1 < GW && rock[i + 1] === 2 ? x : x - 20, y, i);
    }
  }
}
// hvor mange vrag-felter der ligger lige til venstre for dette felt
const wreckRun = i => { const gx = i % GW; let n = 0; while (gx - n - 1 >= 0 && rock[i - n - 1] === 2) n++; return n; };
function drawWreck(c, x, y, i) {
  const col = ['#6b3418', '#8a4520', '#4d4f52', '#5a2911'][(cellRnd(i) * 4) | 0];
  c.fillStyle = 'rgba(0,0,0,0.35)'; rrect(c, x + 4, y + 8, 76, 32, 8); c.fill();
  c.fillStyle = col; rrect(c, x + 2, y + 3, 76, 32, 8); c.fill();
  c.fillStyle = '#1b1d20'; rrect(c, x + 20, y + 7, 38, 24, 4); c.fill();
  c.fillStyle = 'rgba(160,190,200,0.25)'; c.fillRect(x + 22, y + 9, 10, 20); c.fillRect(x + 48, y + 9, 8, 20);
  c.fillStyle = 'rgba(30,20,10,0.5)'; c.beginPath(); c.arc(x + 12 + cellRnd(i, 3) * 50, y + 12 + cellRnd(i, 4) * 12, 6, 0, 6.3); c.fill();
}
function drawPiles(c) {
  for (const p of piles) {
    if (p.charges <= 0 || p.x < cam.x - 60 || p.x > cam.x + VW + 60 || p.y < cam.y - 60 || p.y > cam.y + VH + 60) continue;
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(p.x + 3, p.y + 6, 24, 14, 0, 0, 6.3); c.fill();
    for (const s of p.parts.slice(0, 3 + p.charges * 2)) {
      c.save(); c.translate(p.x + s.x, p.y + s.y); c.rotate(s.a); c.fillStyle = s.c; c.fillRect(-s.w / 2, -s.h / 2, s.w, s.h); c.restore();
    }
    if (p.prog > 0) {
      c.strokeStyle = '#ffd27a'; c.lineWidth = 4; c.beginPath(); c.arc(p.x, p.y, 28, -Math.PI / 2, -Math.PI / 2 + p.prog * 6.283); c.stroke();
    }
  }
}
function visible(b, pad = 60) { return b.x > cam.x - pad && b.x < cam.x + VW + pad && b.y > cam.y - pad && b.y < cam.y + VH + pad; }
function drawLowBuildings(c) {
  for (const b of buildings) {
    if (b.def.solid || !visible(b)) continue;
    const x = b.x, y = b.y, id = b.def.id;
    if (id === 'spikes') {
      c.fillStyle = '#2b2a28'; c.fillRect(x - 18, y - 18, 36, 36);
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) {
        const px = x - 12 + k * 12, py = y - 12 + r * 12;
        c.fillStyle = b.blood > 0.15 + (r * 3 + k) * 0.08 ? '#7a0a0a' : '#a7a9ab';
        c.beginPath(); c.moveTo(px, py - 6); c.lineTo(px + 5, py + 4); c.lineTo(px - 5, py + 4); c.fill();
      }
    } else if (id === 'saw') {
      c.fillStyle = '#2b2a28'; c.fillRect(x - 19, y - 19, 38, 38); c.fillStyle = '#111'; c.fillRect(x - 17, y - 3, 34, 6);
      c.save(); c.translate(x, y); c.rotate(b.spin);
      c.fillStyle = '#b9bcc0'; c.beginPath();
      for (let n = 0; n < 24; n++) { const a = n / 24 * 6.283, r = n % 2 ? 13 : 17; c[n ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      c.fill();
      if (b.blood > 0) { c.fillStyle = `rgba(120,0,0,${0.25 + b.blood * 0.7})`; c.beginPath(); c.arc(0, 0, 14, 0, 6.283 * b.blood); c.lineTo(0, 0); c.fill(); }
      c.fillStyle = '#555'; c.beginPath(); c.arc(0, 0, 4, 0, 6.3); c.fill();
      c.restore();
    } else if (id === 'mine') {
      c.fillStyle = '#3e4a2c'; c.beginPath(); c.arc(x, y, 9, 0, 6.3); c.fill();
      c.fillStyle = (time * 3 | 0) % 2 ? '#ff3030' : '#601010'; c.beginPath(); c.arc(x, y, 2.5, 0, 6.3); c.fill();
    }
    healthBar(c, b);
  }
}
function drawHighBuildings(c) {
  for (const b of buildings) if (b.def.solid && visible(b)) drawSolid(c, b);
  if (visible(bunker, 120)) drawBunker(c);
}
function drawSolid(c, b) {
  const x = b.x - TILE / 2, y = b.y - TILE / 2, id = b.def.id, k = b.hp / b.maxHp;
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x + 3, y + 6, TILE, TILE);                         // skygge
  if (id === 'turret') {
    c.fillStyle = '#3b3f44'; c.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
    c.fillStyle = '#2a2d31'; c.fillRect(x + 6, y + 6, TILE - 12, TILE - 12);
    c.save(); c.translate(b.x, b.y); c.rotate(b.ang);
    c.fillStyle = '#1d1f22'; c.fillRect(6, -3, 20, 6);
    c.fillStyle = '#5d636a'; c.beginPath(); c.arc(0, 0, 11, 0, 6.3); c.fill();
    c.fillStyle = '#ffcc55'; c.beginPath(); c.arc(-4, 0, 2.5, 0, 6.3); c.fill();
    c.restore();
  } else {
    const base = id === 'wood' ? '#7a5530' : id === 'gate' ? '#8f6a3a' : '#7d8389';
    c.fillStyle = shade(base, -35); c.fillRect(x, y + 5, TILE, TILE - 5);                     // forsiden
    c.fillStyle = base; c.fillRect(x, y, TILE, TILE - 6);                                       // toppen
    if (id === 'steel') {
      c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(x, y, TILE, 3);
      c.fillStyle = '#555b61'; for (const [px, py] of [[5, 5], [35, 5], [5, 29], [35, 29]]) { c.beginPath(); c.arc(x + px, y + py, 2, 0, 6.3); c.fill(); }
    } else {
      c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1; c.beginPath();
      for (let n = 1; n < 4; n++) { c.moveTo(x, y + n * 8.5); c.lineTo(x + TILE, y + n * 8.5); }
      c.stroke();
      if (id === 'gate') { c.fillStyle = '#4a4d52'; c.fillRect(x + 6, y, 4, TILE - 6); c.fillRect(x + TILE - 10, y, 4, TILE - 6); c.fillStyle = '#2a1c0e'; c.fillRect(x + TILE / 2 - 1, y, 2, TILE - 6); }
    }
    if (k < 0.6) { c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x + 8, y + 4); c.lineTo(x + 18, y + 16); c.lineTo(x + 14, y + 26); if (k < 0.3) { c.moveTo(x + 30, y + 3); c.lineTo(x + 24, y + 15); c.lineTo(x + 33, y + 28); } c.stroke(); }
  }
  for (const s of b.smears) { c.fillStyle = s.c; c.beginPath(); c.ellipse(b.x + s.x, b.y + s.y, s.r * 1.3, s.r, s.a, 0, 6.3); c.fill(); }
  if (b.hit > 0) { c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(x, y, TILE, TILE); }
  healthBar(c, b);
}
function drawBunker(c) {
  const b = bunker, x = BC.gx * TILE, y = BC.gy * TILE, w = BC.w * TILE, h = BC.h * TILE;
  c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(x + 5, y + 10, w, h);
  c.fillStyle = '#4b4d4a'; c.fillRect(x, y + 10, w, h - 10);
  c.fillStyle = '#6b6d68'; c.fillRect(x, y, w, h - 12);
  c.fillStyle = '#5a5c57'; c.fillRect(x + 14, y + 14, w - 28, h - 40);
  for (let n = 0; n < 16; n++) {                                                               // sandsække langs kanten
    const t = n / 16, px = t < 0.25 ? x + t * 4 * w : t < 0.5 ? x + w : t < 0.75 ? x + w - (t - 0.5) * 4 * w : x;
    const py = t < 0.25 ? y : t < 0.5 ? y + (t - 0.25) * 4 * (h - 12) : t < 0.75 ? y + h - 12 : y + h - 12 - (t - 0.75) * 4 * (h - 12);
    c.fillStyle = '#8c7a52'; c.beginPath(); c.ellipse(px, py, 11, 7, 0, 0, 6.3); c.fill();
  }
  c.fillStyle = '#2b2c2a'; c.beginPath(); c.arc(x + w / 2, y + h / 2 - 8, 16, 0, 6.3); c.fill();      // luge
  c.fillStyle = '#3c3e3b'; c.beginPath(); c.arc(x + w / 2, y + h / 2 - 8, 12, 0, 6.3); c.fill();
  c.fillStyle = '#ffe08a'; c.beginPath(); c.arc(x + w - 22, y + 20, 4, 0, 6.3); c.fill();
  const k = b.hp / b.maxHp;
  if (k < 0.66) { c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 30, y + 20); c.lineTo(x + 60, y + 60); c.lineTo(x + 50, y + 100); if (k < 0.33) { c.moveTo(x + 120, y + 30); c.lineTo(x + 100, y + 80); c.lineTo(x + 130, y + 120); } c.stroke(); }
  for (const s of b.smears) { c.fillStyle = s.c; c.beginPath(); c.ellipse(b.x + s.x, b.y + s.y, s.r * 1.3, s.r, s.a, 0, 6.3); c.fill(); }
  if (b.hit > 0) { c.fillStyle = 'rgba(255,80,80,0.25)'; c.fillRect(x, y, w, h); }
}
function healthBar(c, b) {
  if (b.hp >= b.maxHp || (time - b.seen > 3 && !buildMode)) return;
  const k = Math.max(0, b.hp / b.maxHp);
  c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(b.x - 16, b.y - 26, 32, 5);
  c.fillStyle = k > 0.5 ? '#7fd34e' : k > 0.25 ? '#e8c04a' : '#e04040'; c.fillRect(b.x - 16, b.y - 26, 32 * k, 5);
}
// blod der rammer en bygning bliver siddende som en plet på den
function smearBuilding(b, x, y) {
  if (b.smears.length >= (b === bunker ? 30 : 8)) b.smears.shift();
  const lim = b === bunker ? BC.w * TILE / 2 - 6 : TILE / 2 - 5;
  b.smears.push({ x: clamp(x - b.x, -lim, lim), y: clamp(y - b.y, -lim, lim), r: rand(2, 5), a: rand(0, 3), c: pick(BLOOD) });
}
