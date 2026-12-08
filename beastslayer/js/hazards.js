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
  const s = { x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: o.r || 7, dmg: o.dmg || 10, col: o.col || '#c070ff', life: o.life || 6, dead: false,
    home: o.home || 0, slow: o.slow || 0, ret: o.ret || null, t: 0 };
  shots.push(s); return s;
}
function updateShots(dt) {
  for (const s of shots) {
    s.t += dt;
    if (s.home && !player.dead && s.t < 3) {                         // søgende skud drejer langsomt mod spilleren (de første 3 s)
      const sp = Math.hypot(s.vx, s.vy), a = Math.atan2(s.vy, s.vx);
      let d = Math.atan2(player.y - s.y, player.x - s.x) - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      const na = a + clamp(d, -s.home * dt, s.home * dt); s.vx = Math.cos(na) * sp; s.vy = Math.sin(na) * sp;
    }
    if (s.ret) {                                                     // boomerang: flyver ud, vender og kommer hjem til ejeren
      if (!s.ret.back && s.t > s.ret.after) s.ret.back = true;
      if (s.ret.back) {
        const o = s.ret.owner, sp = Math.hypot(s.vx, s.vy), a = Math.atan2(o.y - s.y, o.x - s.x);
        s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp;
        if (o.dead || Math.hypot(o.x - s.x, o.y - s.y) < o.r) { s.dead = true; continue; }
      }
    }
    s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
    if (s.life <= 0 || !inArena(s.x, s.y, -20)) { s.dead = true; continue; }
    if (Math.hypot(s.x - player.x, s.y - player.y) < s.r + player.r * 0.7 && !player.dead) {
      const hit = hurtPlayer(s.dmg, s.x, s.y);
      if (hit && s.slow) slowPlayer(s.slow);
      if ((hit || player.dashT <= 0) && !s.ret) s.dead = true;     // under dash flyver skuddene igennem dig (en boomerang flyver altid videre)
    }
  }
  shots = shots.filter(s => !s.dead);
  if (shots.length > 700) shots.splice(0, shots.length - 700);
}
function drawShots(c) {
  for (const s of shots) {
    if (s.ret) {                                                     // en kastet økse der snurrer
      c.save(); c.translate(s.x, s.y); c.rotate(s.t * 14);
      c.strokeStyle = '#5a3a20'; c.lineWidth = 4; c.beginPath(); c.moveTo(-14, 0); c.lineTo(14, 0); c.stroke();
      c.fillStyle = s.col; c.beginPath(); c.moveTo(8, -3); c.quadraticCurveTo(26, -16, 22, 0); c.quadraticCurveTo(26, 16, 8, 3); c.fill();
      c.restore(); continue;
    }
    c.fillStyle = s.col; c.globalAlpha = 0.35; c.beginPath(); c.arc(s.x, s.y, s.r * 1.8, 0, 6.29); c.fill();
    c.globalAlpha = 1; c.beginPath(); c.arc(s.x, s.y, s.r, 0, 6.29); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(s.x - s.r * 0.3, s.y - s.r * 0.3, s.r * 0.35, 0, 6.29); c.fill();
  }
}

// ---------- syrepøler: skader så længe man står i dem ----------
function addPool(x, y, r, life, dps, o = {}) { pools.push({ x, y, r, life, max: life, dps, col: o.col || null, col2: o.col2 || null, vx: o.vx || 0, vy: o.vy || 0, slow: o.slow || 0 }); }
function updatePools(dt) {
  for (const p of pools) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;               // gasskyer driver langsomt
    if (Math.hypot(player.x - p.x, player.y - p.y) < p.r) { if (p.dps) poolDamage(p.dps * dt); if (p.slow) slowPlayer(p.slow); }
    if (!p.col && chance(dt * 3)) addFx('acid', p.x + rand(-p.r, p.r) * 0.6, p.y + rand(-p.r, p.r) * 0.6, rand(4, 8), 0.6);
  }
  pools = pools.filter(p => p.life > 0);
}
function drawPools(c) {
  for (const p of pools) {
    const k = Math.min(1, p.life / 0.6, (p.max - p.life) / 0.25 + 0.2);
    c.globalAlpha = 0.55 * k; c.fillStyle = p.col || '#6a9a20'; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.29); c.fill();
    c.globalAlpha = 0.5 * k; c.fillStyle = p.col2 || '#b8f050'; c.beginPath(); c.arc(p.x - p.r * 0.2, p.y - p.r * 0.2, p.r * 0.45, 0, 6.29); c.fill();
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
  leech:   { r: 8,  hp: 16, speed: 150, dmg: 0,  col: '#7a2234', skin: '#c04a5a', latch: true },   // sætter sig fast i stedet for at bide
  fly:     { r: 6,  hp: 8,  speed: 230, dmg: 5,  col: '#2a2a20', skin: '#c8a020', life: 4.5 },     // flue-sværm: forsvinder efter lidt tid
  skeleton:{ r: 12, hp: 60, speed: 80,  dmg: 12, col: '#d8d0b8', skin: '#e8e0c8' },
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
    speed: T.speed * rand(0.85, 1.15) * (1 + loop * 0.1), life: T.life || 0 });
}
function updateMobs(dt) {
  for (const m of mobs) {
    if (m.dead) continue;
    if (m.flash > 0) m.flash -= dt;
    if (m.cd > 0) m.cd -= dt;
    if (m.life && (m.life -= dt) <= 0) { m.dead = true; addFx('dust', m.x, m.y, 8, 0.3); continue; }
    const dx = player.x - m.x, dy = player.y - m.y, d = Math.hypot(dx, dy) || 1;
    m.ang = Math.atan2(dy, dx); m.walk += dt * 12;
    m.x += dx / d * m.speed * dt; m.y += dy / d * m.speed * dt;
    for (const o of mobs) {                                           // lidt afstand til hinanden
      if (o === m || o.dead) continue;
      const ox = m.x - o.x, oy = m.y - o.y, od = Math.hypot(ox, oy);
      if (od > 0 && od < m.r + o.r) { m.x += ox / od * (m.r + o.r - od) * 0.5; m.y += oy / od * (m.r + o.r - od) * 0.5; }
    }
    m.x = clamp(m.x, AX0 + m.r, AX1 - m.r); m.y = clamp(m.y, AY0 + m.r, AY1 - m.r);
    if (m.T.latch && d < m.r + player.r && !player.dead && player.dashT <= 0) { m.dead = true; if (!Admin.god) latchLeech(); continue; }
    if (d < m.r + player.r && m.cd <= 0 && !player.dead && !m.T.latch) {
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
  if (m.type === 'skeleton') {                                       // skeletter bløder ikke – de falder fra hinanden
    for (let i = 0; i < 5; i++) gib(m.x, m.y, i ? 'bone' : 'chunk', rand(-170, 170), rand(-170, 170), s, '#e8e0c8');
    addFx('dust', m.x, m.y, 18, 0.5); sfx('splat'); return;
  }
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
  if (m.type === 'leech') {                                         // igle: lang og glat, ingen ben
    c.fillStyle = m.flash > 0 ? '#fff' : m.T.col; c.beginPath(); c.ellipse(0, 0, 11 * k, 5 * k, 0, 0, 6.29); c.fill();
    c.fillStyle = m.T.skin; c.beginPath(); c.arc(9 * k, 0, 3 * k, 0, 6.29); c.fill(); c.restore(); return;
  }
  if (m.type === 'fly') {                                           // flue: summende vinger
    c.fillStyle = 'rgba(220,220,255,0.45)'; const fw = Math.sin(m.walk * 6) * 0.6;
    c.beginPath(); c.ellipse(-2, -5, 6, 3, fw, 0, 6.29); c.ellipse(-2, 5, 6, 3, -fw, 0, 6.29); c.fill();
    c.fillStyle = m.flash > 0 ? '#fff' : m.T.skin; c.beginPath(); c.ellipse(0, 0, 6, 4, 0, 0, 6.29); c.fill();
    c.fillStyle = m.T.col; c.fillRect(-3, -4, 2, 8); c.restore(); return;
  }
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
function clearHazards() { warns = []; shots = []; pools = []; mobs = []; eggs = []; lobs = []; clearWorldHazards(); }

// ---------- farer fra verden 2 og 3: ringe, bølger, træk, mørke og den skrumpende ring ----------
let rings = [], sweeps = [], pulls = [], voidRing = null, darkness = 0;
function clearWorldHazards() { rings = []; sweeps = []; pulls = []; voidRing = null; darkness = 0; }
// en chokbølge-ring der vokser udad – den skader én gang, når den passerer dig (dash igennem den)
function ringWave(x, y, o = {}) {
  const g = { x, y, r: o.r0 ?? 10, speed: o.speed || 320, maxR: o.maxR || 700, dmg: o.dmg ?? 14, w: o.w || 26, col: o.col || '#ff7040', hit: false };
  rings.push(g); return g;
}
function updateRings(dt) {
  for (const g of rings) {
    g.r += g.speed * dt;
    if (!g.hit && !player.dead && Math.abs(Math.hypot(player.x - g.x, player.y - g.y) - g.r) < g.w / 2 + player.r * 0.6 && hurtPlayer(g.dmg, g.x, g.y)) g.hit = true;
    if (g.r > g.maxR) g.done = true;
  }
  rings = rings.filter(g => !g.done);
}
// en bølge tværs over arenaen (axis 'x' = en lodret mur der bevæger sig vandret) med et hul man kan stå i
function sweepWave(o = {}) {
  const ax = o.axis === 'y' ? 'y' : 'x', dir = o.dir || 1;
  const sw = { axis: ax, dir, pos: o.from ?? (ax === 'x' ? (dir > 0 ? AX0 - 20 : AX1 + 20) : (dir > 0 ? AY0 - 20 : AY1 + 20)),
    speed: o.speed || 260, gap: o.gap || null, dmg: o.dmg ?? 16, w: o.w || 30, col: o.col || '#ff5a20', kind: o.kind || '', hit: false };
  sweeps.push(sw); return sw;
}
function inSweepGap(sw, px, py) { if (!sw.gap) return false; const v = sw.axis === 'x' ? py : px; return v > sw.gap[0] + player.r * 0.5 && v < sw.gap[1] - player.r * 0.5; }
function updateSweeps(dt) {
  for (const sw of sweeps) {
    sw.pos += sw.speed * sw.dir * dt;
    const d = sw.axis === 'x' ? player.x - sw.pos : player.y - sw.pos;
    if (!sw.hit && !player.dead && Math.abs(d) < sw.w / 2 + player.r * 0.6 && !inSweepGap(sw, player.x, player.y) &&
        hurtPlayer(sw.dmg, sw.axis === 'x' ? sw.pos : player.x, sw.axis === 'x' ? player.y : sw.pos)) sw.hit = true;
    const lo = sw.axis === 'x' ? AX0 - 40 : AY0 - 40, hi = sw.axis === 'x' ? AX1 + 40 : AY1 + 40;
    if ((sw.dir > 0 && sw.pos > hi) || (sw.dir < 0 && sw.pos < lo)) sw.done = true;
  }
  sweeps = sweeps.filter(sw => !sw.done);
}
// træk spilleren mod et punkt (sort hul, sugende mund) – dash bryder fri
function pullPlayer(x, y, speed, dur) { pulls.push({ x, y, speed, t: dur }); }
function updatePulls(dt) {
  for (const p of pulls) {
    p.t -= dt;
    if (player.dead || player.dashT > 0) continue;
    const dx = p.x - player.x, dy = p.y - player.y, d = Math.hypot(dx, dy);
    if (d > 1) { const m = Math.min(d, p.speed * dt); player.x += dx / d * m; player.y += dy / d * m; }
  }
  pulls = pulls.filter(p => p.t > 0);
  player.x = clamp(player.x, AX0 + player.r, AX1 - player.r); player.y = clamp(player.y, AY0 + player.r, AY1 - player.r);
}
// mørket lukker sig ind: udenfor ringen gør det ondt, og man bliver skubbet ind igen
const HALF_DIAG = Math.hypot(AX1 - ACX, AY1 - ACY);
function setVoidRing(k) { voidRing = { r: HALF_DIAG + 40, target: HALF_DIAG * k, dps: 25 }; }
function updateVoid(dt) {
  if (!voidRing) return;
  voidRing.r = Math.max(voidRing.target, voidRing.r - 60 * dt);
  const dx = player.x - ACX, dy = player.y - ACY, d = Math.hypot(dx, dy);
  if (d > voidRing.r && !player.dead) {
    poolDamage(voidRing.dps * dt);
    const m = Math.min(d - voidRing.r + 1, 140 * dt); player.x -= dx / d * m; player.y -= dy / d * m;
  }
}
function drawWorldHazards(c) {
  for (const g of rings) {
    c.strokeStyle = g.col; c.globalAlpha = 0.25; c.lineWidth = g.w; c.beginPath(); c.arc(g.x, g.y, g.r, 0, 6.29); c.stroke();
    c.globalAlpha = 0.9; c.lineWidth = 3; c.beginPath(); c.arc(g.x, g.y, g.r, 0, 6.29); c.stroke();
  }
  c.globalAlpha = 1;
  for (const sw of sweeps) if (sw.kind === 'rats') {                         // en bølge af rotter (med et hul)
    const lo = sw.axis === 'x' ? AY0 : AX0, hi = sw.axis === 'x' ? AY1 : AX1;
    const a = sw.axis === 'x' ? (sw.dir > 0 ? 0 : Math.PI) : (sw.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    for (let v = lo + 8; v < hi; v += 16) {
      if (sw.gap && v > sw.gap[0] && v < sw.gap[1]) continue;
      const j = Math.sin(v * 12.9898) * 6, x = sw.axis === 'x' ? sw.pos + j : v, y = sw.axis === 'x' ? v : sw.pos + j;
      c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = '#5a4a44'; c.beginPath(); c.ellipse(0, 0, 9, 5, 0, 0, 6.29); c.fill();
      c.fillStyle = '#8a7468'; c.beginPath(); c.arc(7, 0, 3.5, 0, 6.29); c.fill();
      c.strokeStyle = '#8a7468'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-8, 0); c.lineTo(-16, Math.sin(v + sw.pos * 0.1) * 3); c.stroke(); c.restore();
    }
  }
  for (const sw of sweeps) {
    if (sw.kind === 'rats') continue;
    c.fillStyle = sw.col;
    const parts = sw.gap ? [[sw.axis === 'x' ? AY0 : AX0, sw.gap[0]], [sw.gap[1], sw.axis === 'x' ? AY1 : AX1]] : [[sw.axis === 'x' ? AY0 : AX0, sw.axis === 'x' ? AY1 : AX1]];
    for (const [a, b] of parts) {
      c.globalAlpha = 0.35; if (sw.axis === 'x') c.fillRect(sw.pos - sw.w / 2 - 6, a, sw.w + 12, b - a); else c.fillRect(a, sw.pos - sw.w / 2 - 6, b - a, sw.w + 12);
      c.globalAlpha = 0.95; if (sw.axis === 'x') c.fillRect(sw.pos - sw.w / 2, a, sw.w, b - a); else c.fillRect(a, sw.pos - sw.w / 2, b - a, sw.w);
    }
  }
  c.globalAlpha = 1;
  for (const p of pulls) {                                                    // spiral der viser hvor man trækkes hen
    c.strokeStyle = 'rgba(150,90,255,0.5)'; c.lineWidth = 2;
    for (let k = 0; k < 3; k++) { const rr = 30 + ((p.t * 90 + k * 30) % 90); c.beginPath(); c.arc(p.x, p.y, rr, 0, 6.29); c.stroke(); }
  }
}
// mørke og den skrumpende ring tegnes oven på alt (men under HUD'en)
function drawDarkOverlay(c) {
  if (voidRing) {
    c.save(); c.fillStyle = 'rgba(6,0,12,0.92)';
    c.beginPath(); c.rect(-40, -40, VW + 80, VH + 80); c.arc(ACX, ACY, voidRing.r, 0, 6.29, true); c.fill('evenodd');
    c.strokeStyle = 'rgba(160,80,255,0.8)'; c.lineWidth = 3; c.beginPath(); c.arc(ACX, ACY, voidRing.r, 0, 6.29); c.stroke(); c.restore();
  }
  if (darkness > 0) {
    const g = c.createRadialGradient(player.x, player.y, 60, player.x, player.y, 260);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,4,${darkness})`);
    c.fillStyle = g; c.fillRect(-40, -40, VW + 80, VH + 80);
    for (const b of bosses) {                                        // i mørket ser man kun bossens øjne
      if (b.dead || b.under || b.fade > 0.5) continue;
      for (const s of [-1, 1]) {
        const ex = b.x + Math.cos(b.face) * b.r * 0.5 - Math.sin(b.face) * s * 10, ey = b.y + Math.sin(b.face) * b.r * 0.5 + Math.cos(b.face) * s * 10 - (b.air || 0) * 0.6;
        c.fillStyle = 'rgba(255,40,80,0.25)'; c.beginPath(); c.arc(ex, ey, 10, 0, 6.29); c.fill();
        c.fillStyle = '#ff4070'; c.beginPath(); c.arc(ex, ey, 3.5, 0, 6.29); c.fill();
      }
    }
  }
}
