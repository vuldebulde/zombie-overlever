'use strict';
// ===== Beast Slayer – farer: røde varsler, fjendtlige skud, syrepøler, æg og småmonstre =====
let warns = [], shots = [], pools = [], mobs = [], eggs = [], lobs = [];

// ---------- varsler: et rødt felt fyldes op – når det er fuldt, rammer angrebet ----------
// shape: circle {r} · rect {ang, len, w = halv bredde} · line (som rect, men tynd) · cone {ang, len, arc} · ring {r0, r1}
function warn(shape, o) { const w = Object.assign({ shape, t: 0, dmg: 0 }, o); warns.push(w); return w; }
function angDiff(a, b) { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return Math.abs(d); }
function inRect(px, py, x, y, ang, len, hw) {
  const dx = px - x, dy = py - y, c = Math.cos(ang), s = Math.sin(ang);
  const along = dx * c + dy * s, side = -dx * s + dy * c;
  return along >= -hw && along <= len && Math.abs(side) <= hw;
}
function inShape(w, px, py, pr = 0) {
  const d = Math.hypot(px - w.x, py - w.y);
  if (w.shape === 'circle') return d < w.r + pr * 0.5;
  if (w.shape === 'rect' || w.shape === 'line') return inRect(px, py, w.x, w.y, w.ang, w.len, w.w + pr * 0.5);
  if (w.shape === 'cone') return d < w.len + pr * 0.5 && (d < 20 || angDiff(Math.atan2(py - w.y, px - w.x), w.ang) < w.arc / 2);
  if (w.shape === 'ring') return d > w.r0 - pr * 0.5 && d < w.r1 + pr * 0.5;
  return false;
}
function updateWarns(dt) {
  for (const w of warns) {
    w.t += dt;
    if (w.t < w.dur) continue;
    w.done = true;
    if (w.dmg && inShape(w, player.x, player.y, player.r)) hurtPlayer(w.dmg, w.x, w.y);
    if (w.dmg) for (const m of mobs) if (!m.dead && inShape(w, m.x, m.y, m.r)) killMob(m);   // bossens angreb rammer også dens egne unger
    if (w.onFire) w.onFire(w);
  }
  warns = warns.filter(w => !w.done);
}
function warnPath(c, w, k = 1) {
  c.beginPath();
  if (w.shape === 'circle') c.arc(w.x, w.y, w.r * k, 0, 6.29);
  else if (w.shape === 'rect' || w.shape === 'line') {
    c.save(); c.translate(w.x, w.y); c.rotate(w.ang); c.rect(-w.w, -w.w * k, w.len * (w.shape === 'line' ? 1 : k) + w.w, w.w * 2 * k); c.restore();
  } else if (w.shape === 'cone') { c.moveTo(w.x, w.y); c.arc(w.x, w.y, w.len * k, w.ang - w.arc / 2, w.ang + w.arc / 2); c.closePath(); }
  else if (w.shape === 'ring') { c.arc(w.x, w.y, w.r1, 0, 6.29); c.arc(w.x, w.y, w.r0 + (w.r1 - w.r0) * (1 - k), 0, 6.29, true); }
}
function drawWarns(c) {
  for (const w of warns) {
    const k = clamp(w.t / w.dur, 0, 1), blink = k > 0.7 ? (((w.t * 16) | 0) % 2 ? 0.5 : 0.25) : 0.25;
    c.fillStyle = w.dmg || w.shape !== 'line' ? `rgba(255,40,20,${0.1 + k * 0.08})` : 'rgba(255,40,20,0.08)';
    warnPath(c, w); c.fill();
    c.fillStyle = `rgba(255,50,20,${0.18 + k * 0.22})`; warnPath(c, w, k); c.fill();
    c.strokeStyle = `rgba(255,90,60,${blink + 0.3})`; c.lineWidth = w.shape === 'line' ? 2 : 2.5; warnPath(c, w); c.stroke();
  }
}

// ---------- fjendtlige skud ----------
function shot(x, y, ang, speed, o = {}) {
  shots.push({ x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: o.r || 7, dmg: o.dmg || 10, col: o.col || '#c070ff', life: o.life || 6, dead: false });
}
function updateShots(dt) {
  for (const s of shots) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
    if (s.life <= 0 || !inArena(s.x, s.y, -20)) { s.dead = true; continue; }
    if (Math.hypot(s.x - player.x, s.y - player.y) < s.r + player.r * 0.7 && !player.dead) {
      if (hurtPlayer(s.dmg, s.x, s.y) || player.dashT <= 0) s.dead = true;     // under dash flyver skuddene igennem dig
    }
  }
  shots = shots.filter(s => !s.dead);
  if (shots.length > 700) shots.splice(0, shots.length - 700);
}
function drawShots(c) {
  for (const s of shots) {
    c.fillStyle = s.col; c.globalAlpha = 0.35; c.beginPath(); c.arc(s.x, s.y, s.r * 1.8, 0, 6.29); c.fill();
    c.globalAlpha = 1; c.beginPath(); c.arc(s.x, s.y, s.r, 0, 6.29); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(s.x - s.r * 0.3, s.y - s.r * 0.3, s.r * 0.35, 0, 6.29); c.fill();
  }
}

// ---------- syrepøler: skader så længe man står i dem ----------
function addPool(x, y, r, life, dps) { pools.push({ x, y, r, life, max: life, dps }); }
function updatePools(dt) {
  for (const p of pools) {
    p.life -= dt;
    if (Math.hypot(player.x - p.x, player.y - p.y) < p.r) poolDamage(p.dps * dt);
    if (chance(dt * 3)) addFx('acid', p.x + rand(-p.r, p.r) * 0.6, p.y + rand(-p.r, p.r) * 0.6, rand(4, 8), 0.6);
  }
  pools = pools.filter(p => p.life > 0);
}
function drawPools(c) {
  for (const p of pools) {
    const k = Math.min(1, p.life / 0.6, (p.max - p.life) / 0.25 + 0.2);
    c.globalAlpha = 0.55 * k; c.fillStyle = '#6a9a20'; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.29); c.fill();
    c.globalAlpha = 0.5 * k; c.fillStyle = '#b8f050'; c.beginPath(); c.arc(p.x - p.r * 0.2, p.y - p.r * 0.2, p.r * 0.45, 0, 6.29); c.fill();
  }
  c.globalAlpha = 1;
}

// ---------- kast i en bue (æg og syre) ----------
function lob(sx, sy, tx, ty, dur, onLand, col = '#c8e060') { lobs.push({ sx, sy, tx, ty, t: 0, dur, onLand, col }); }
function updateLobs(dt) {
  for (const l of lobs) { l.t += dt; if (l.t >= l.dur) { l.done = true; if (l.onLand) l.onLand(); } }
  lobs = lobs.filter(l => !l.done);
}
function drawLobs(c) {
  for (const l of lobs) {
    const k = l.t / l.dur, x = lerp(l.sx, l.tx, k), y = lerp(l.sy, l.ty, k), h = Math.sin(k * Math.PI) * 140;
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(x, y, 8, 4, 0, 0, 6.29); c.fill();
    c.fillStyle = l.col; c.beginPath(); c.arc(x, y - h, 9, 0, 6.29); c.fill();
  }
}

// ---------- æg der klækkes, og småmonstre ----------
const MOBS = {
  crawler: { r: 9,  hp: 20, speed: 175, dmg: 8,  col: '#9a6a7a', skin: '#c89aa8' },
  rat:     { r: 10, hp: 24, speed: 200, dmg: 8,  col: '#5a4a44', skin: '#8a7468' },
  walker:  { r: 13, hp: 45, speed: 90,  dmg: 10, col: '#4a4f5a', skin: '#7d8a5c' },
};
function spawnEgg(x, y) { eggs.push({ x, y, hp: 30, t: 0, hatch: 2.6, dead: false }); sfx('squelch'); splat(x, y, 10, 0.5, '#8a9a40'); }
function updateEggs(dt) {
  for (const e of eggs) {
    if (e.dead) continue;
    if ((e.t += dt) >= e.hatch) {
      e.dead = true; sfx('hatch');
      spray(e.x, e.y, 14, 0, -1, Math.PI, 160, 0.8, 120, '#a8b850');
      for (let i = 0; i < 3; i++) spawnMob('crawler', e.x + rand(-10, 10), e.y + rand(-10, 10));
    }
  }
  eggs = eggs.filter(e => !e.dead);
}
function drawEggs(c) {
  for (const e of eggs) {
    const k = e.t / e.hatch, wob = Math.sin(e.t * (6 + k * 20)) * k * 2;
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(e.x + 2, e.y + 4, 13, 7, 0, 0, 6.29); c.fill();
    c.fillStyle = '#d8d0a8'; c.beginPath(); c.ellipse(e.x + wob, e.y, 11, 14, 0, 0, 6.29); c.fill();
    c.fillStyle = `rgba(140,60,80,${0.3 + k * 0.5})`; c.beginPath(); c.ellipse(e.x + wob, e.y + 2, 6, 8, 0, 0, 6.29); c.fill();
  }
}
function edgePoint() {
  const side = randi(0, 3);
  if (side === 0) return [rand(AX0 + 30, AX1 - 30), AY0 + 14];
  if (side === 1) return [rand(AX0 + 30, AX1 - 30), AY1 - 14];
  if (side === 2) return [AX0 + 14, rand(AY0 + 30, AY1 - 30)];
  return [AX1 - 14, rand(AY0 + 30, AY1 - 30)];
}
function spawnMob(type, x, y) {
  const T = MOBS[type], hpm = 1 + loop * 0.5;
  mobs.push({ type, T, x: clamp(x, AX0 + T.r, AX1 - T.r), y: clamp(y, AY0 + T.r, AY1 - T.r), hp: T.hp * hpm, r: T.r, ang: 0, walk: rand(0, 6), flash: 0, cd: 0, dead: false,
    speed: T.speed * rand(0.85, 1.15) * (1 + loop * 0.1) });
}
function updateMobs(dt) {
  for (const m of mobs) {
    if (m.dead) continue;
    if (m.flash > 0) m.flash -= dt;
    if (m.cd > 0) m.cd -= dt;
    const dx = player.x - m.x, dy = player.y - m.y, d = Math.hypot(dx, dy) || 1;
    m.ang = Math.atan2(dy, dx); m.walk += dt * 12;
    m.x += dx / d * m.speed * dt; m.y += dy / d * m.speed * dt;
    for (const o of mobs) {                                           // lidt afstand til hinanden
      if (o === m || o.dead) continue;
      const ox = m.x - o.x, oy = m.y - o.y, od = Math.hypot(ox, oy);
      if (od > 0 && od < m.r + o.r) { m.x += ox / od * (m.r + o.r - od) * 0.5; m.y += oy / od * (m.r + o.r - od) * 0.5; }
    }
    m.x = clamp(m.x, AX0 + m.r, AX1 - m.r); m.y = clamp(m.y, AY0 + m.r, AY1 - m.r);
    if (d < m.r + player.r && m.cd <= 0 && !player.dead) {
      m.cd = 0.8;
      if (hurtPlayer(m.T.dmg, m.x, m.y)) { m.x -= dx / d * 30; m.y -= dy / d * 30; }
    }
  }
  mobs = mobs.filter(m => !m.dead);
}
function killMob(m) {
  if (m.dead) return;
  m.dead = true; mobKills++;
  const s = m.r / 11;
  spray(m.x, m.y, 18, 0, -1, Math.PI, 200, s);
  splat(m.x, m.y, 9 * s);
  gib(m.x, m.y, 'chunk', rand(-150, 150), rand(-150, 150), s); gib(m.x, m.y, 'limb', rand(-150, 150), rand(-150, 150), s, m.T.skin);
  sfx('splat');
}
function drawMob(c, m) {
  const k = m.r / 11, sw = Math.sin(m.walk) * 0.4;
  c.save(); c.translate(m.x, m.y); c.rotate(m.ang);
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(2, 3, 10 * k, 9 * k, 0, 0, 6.29); c.fill();
  c.strokeStyle = m.flash > 0 ? '#fff' : m.T.skin; c.lineWidth = 2.5 * k; c.lineCap = 'round';
  if (m.type === 'crawler') {                                       // mange ben
    c.beginPath();
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const a = (i - 1) * 0.6 + sw * (i % 2 ? 1 : -1); c.moveTo(0, 0); c.lineTo(Math.cos(a + s * 1.4) * 13 * k, Math.sin(a + s * 1.4) * 13 * k); }
    c.stroke();
  } else { c.beginPath(); c.moveTo(2 * k, -7 * k); c.lineTo((12 + sw * 5) * k, -6 * k); c.moveTo(2 * k, 7 * k); c.lineTo((12 - sw * 5) * k, 6 * k); c.stroke(); }
  c.fillStyle = m.flash > 0 ? '#fff' : m.T.col; c.beginPath(); c.ellipse(-1 * k, 0, 7 * k, 9 * k, 0, 0, 6.29); c.fill();
  c.fillStyle = m.flash > 0 ? '#fff' : m.T.skin; c.beginPath(); c.arc(4 * k, 0, 5 * k, 0, 6.29); c.fill();
  c.fillStyle = '#ff2a10'; c.fillRect(6.5 * k, -2.5 * k, 1.8 * k, 1.8 * k); c.fillRect(6.5 * k, 0.8 * k, 1.8 * k, 1.8 * k);
  c.restore();
}
function clearHazards() { warns = []; shots = []; pools = []; mobs = []; eggs = []; lobs = []; }
