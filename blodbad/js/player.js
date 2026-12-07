'use strict';
// ===== Mutant Blodbad – spilleren, våben, skud og granater =====

// unlock = hvilken bølge våbnet bliver låst op i
const WEAPONS = [
  { name: 'Pistol',      dmg: 22,  rate: 0.19,  pellets: 1, spread: 0.03,  speed: 2100, kb: 110, unlock: 1, snd: 'pistol',  shake: 1.5, len: 14, recoil: 40 },
  { name: 'Shotgun',     dmg: 13,  rate: 0.68,  pellets: 9, spread: 0.2,   speed: 1800, kb: 260, unlock: 2, snd: 'shotgun', shake: 7,   len: 24, recoil: 280, life: 0.32 },
  { name: 'Machine gun', dmg: 15,  rate: 0.075, pellets: 1, spread: 0.075, speed: 2200, kb: 80,  unlock: 3, snd: 'mg',      shake: 2,   len: 26, recoil: 25 },
  { name: 'Meat cannon', dmg: 120, rate: 0.85,  pellets: 1, spread: 0,     speed: 2800, kb: 520, unlock: 4, snd: 'cannon',  shake: 10,  len: 30, recoil: 360, pierce: true, big: true },
];
const player = {};
let bullets = [], grenades = [], pickups = [];

function resetPlayer() {
  Object.assign(player, {
    x: WORLD_W / 2, y: GROUND, vx: 0, vy: 0, w: 26, h: 58, hp: 100 + 15 * up('hp'), maxHp: 100 + 15 * up('hp'), onGround: true, jumps: 0, dir: 1,
    inv: 0, wpn: 0, cd: 0, gren: 3 + up('gren'), lives: up('life'), dropT: 0, walkT: 0, aim: 0, dead: false, deadT: 0, kick: 0, splats: [], feet: 0, stride: 0,
  });
  bullets = []; grenades = []; pickups = [];
}

function gunTip() {
  const sx = player.x, sy = player.y - 40, L = 16 + WEAPONS[player.wpn].len;
  return { sx, sy, x: sx + Math.cos(player.aim) * L, y: sy + Math.sin(player.aim) * L };
}
function shoot() {
  const W = WEAPONS[player.wpn], g = gunTip(), thru = player.wpn === 0 || player.wpn === 2 ? up('pierce') : 0;
  for (let i = 0; i < W.pellets; i++) {
    const a = player.aim + rand(-W.spread, W.spread), sp = W.speed * rand(0.9, 1.05);
    bullets.push({ x: g.x, y: g.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: W.life || 0.9, dmg: W.dmg * dmgMul(), kb: W.kb,
      pierce: !!W.pierce, hit: W.pierce || thru ? new Set() : null, big: !!W.big, thru });
  }
  player.cd = W.rate / rateMul(); player.kick = 1;
  player.vx -= Math.cos(player.aim) * W.recoil;
  shake(W.shake); sfx(W.snd);
  addFx({ x: g.x, y: g.y, vx: 0, vy: 0, life: 0.06, max: 0.06, r: W.big ? 34 : 18, color: '#ffcf6a', kind: 'flash' });
  for (let i = 0; i < 3; i++) addFx({ x: g.x, y: g.y, vx: Math.cos(player.aim) * rand(40, 120), vy: -rand(10, 50), life: 0.5, max: 0.5, r: 5, color: 'rgba(130,130,130,0.3)', kind: 'smoke', drag: 2 });
  addFx({ x: player.x, y: player.y - 40, vx: -player.dir * rand(60, 140), vy: -rand(150, 260), g: 1400, life: 0.7, max: 0.7, r: 3, color: '#d8b04a', fade: false, kind: 'spark' });
}

// hvor på strækningen (x0,y0)->(x1,y1) rammer den kassen b? (0..1, eller -1 = ingen træf)
function segBox(x0, y0, x1, y1, b) {
  let t0 = 0, t1 = 1;
  const dx = x1 - x0, dy = y1 - y0;
  const P = [-dx, dx, -dy, dy], Q = [x0 - b.l, b.r - x0, y0 - b.t, b.b - y0];
  for (let i = 0; i < 4; i++) {
    if (P[i] === 0) { if (Q[i] < 0) return -1; continue; }
    const r = Q[i] / P[i];
    if (P[i] < 0) { if (r > t1) return -1; if (r > t0) t0 = r; }
    else { if (r < t0) return -1; if (r < t1) t1 = r; }
  }
  return t0;
}
function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i], x0 = b.x, y0 = b.y;
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    let dead = b.life <= 0;
    const sp = Math.hypot(b.vx, b.vy), ux = b.vx / sp, uy = b.vy / sp;
    if (b.pierce) {                                          // kødkanonen går tværs igennem alt
      for (const e of enemies) {
        if (e.dead || b.hit.has(e)) continue;
        const t = segBox(x0, y0, b.x, b.y, box(e));
        if (t >= 0) { b.hit.add(e); hitEnemy(e, b.dmg, x0 + (b.x - x0) * t, y0 + (b.y - y0) * t, ux, uy, b.kb, false, b.big); }
      }
    } else {
      let best = null, bt = 2;
      for (const e of enemies) {
        if (e.dead || (b.hit && b.hit.has(e))) continue;
        const t = segBox(x0, y0, b.x, b.y, box(e));
        if (t >= 0 && t < bt) { bt = t; best = e; }
      }
      if (best) {
        hitEnemy(best, b.dmg, x0 + (b.x - x0) * bt, y0 + (b.y - y0) * bt, ux, uy, b.kb);
        if (b.thru > 0) { b.thru--; b.hit.add(best); } else dead = true;      // gennemborende kugle flyver videre
      }
    }
    if (!dead && (b.y >= GROUND + 4 || b.x < WALL || b.x > WORLD_W - WALL || b.y < -60)) {
      dead = true;
      const hx = clamp(b.x, WALL, WORLD_W - WALL), hy = Math.min(b.y, GROUND + 4);
      for (let k = 0; k < 4; k++) addFx({ x: hx, y: hy, vx: rand(-160, 160), vy: -rand(60, 260), g: 900, life: 0.3, max: 0.3, r: 2.5, color: '#ffd27a', kind: 'spark' });
      addFx({ x: hx, y: hy, vx: 0, vy: -20, life: 0.5, max: 0.5, r: 6, color: 'rgba(110,100,90,0.35)', kind: 'smoke', drag: 2 });
    }
    if (dead) { bullets[i] = bullets[bullets.length - 1]; bullets.pop(); }
  }
}
function drawBullets(c) {
  c.lineCap = 'round';
  for (const b of bullets) {
    c.strokeStyle = b.big ? '#ff6a3a' : '#ffe08a'; c.lineWidth = b.big ? 5 : 2;
    c.beginPath(); c.moveTo(b.x - b.vx * 0.018, b.y - b.vy * 0.018); c.lineTo(b.x, b.y); c.stroke();
  }
}

// ---------- granater ----------
function throwGrenade() {
  if (player.gren <= 0 || player.dead) return;
  player.gren--;
  const g = gunTip();
  grenades.push({ x: g.sx, y: g.sy, vx: Math.cos(player.aim) * 720 + player.vx * 0.5, vy: Math.sin(player.aim) * 720 - 150, t: 1.25, rot: 0 });
  sfx('throw');
}
function updateGrenades(dt) {
  for (let i = grenades.length - 1; i >= 0; i--) {
    const g = grenades[i], y0 = g.y;
    g.vy += GRAV * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.rot += g.vx * dt * 0.05; g.t -= dt;
    if (g.x < WALL + 5 || g.x > WORLD_W - WALL - 5) { g.vx *= -0.5; g.x = clamp(g.x, WALL + 5, WORLD_W - WALL - 5); }
    if (g.vy > 0) { const s = landing(g.x, y0, g.y); if (s !== null) { g.y = s - 4; g.vy = Math.abs(g.vy) < 150 ? 0 : -g.vy * 0.4; g.vx *= 0.6; } }
    if (enemies.some(e => !e.dead && touchesPoint(e, g.x, g.y))) g.t = Math.min(g.t, 0.04);   // sprænger ved direkte træf
    if (g.t <= 0) { explode(g.x, g.y - 6, 170 * nadeMul(), 260 * nadeMul()); grenades.splice(i, 1); }
  }
}
function touchesPoint(e, x, y) { const b = box(e); return x > b.l && x < b.r && y > b.t && y < b.b; }
function drawGrenades(c) {
  for (const g of grenades) {
    c.save(); c.translate(g.x, g.y); c.rotate(g.rot);
    c.fillStyle = '#3e4a2c'; c.beginPath(); c.ellipse(0, 0, 6, 7.5, 0, 0, 6.28); c.fill();
    c.fillStyle = '#888'; c.fillRect(-2, -10, 4, 4);
    if ((g.t * 10 | 0) % 2) { c.fillStyle = '#f33'; c.beginPath(); c.arc(0, -11, 2, 0, 6.28); c.fill(); }
    c.restore();
  }
}
function explode(x, y, R = 170, dmg = 260) {
  shake(20); sfx('boom'); hitstop(0.05);
  addFx({ x, y, vx: 0, vy: 0, life: 0.18, max: 0.18, r: R * 0.9, color: '#ffd27a', kind: 'flash' });
  addFx({ x, y, vx: 0, vy: 0, life: 0.4, max: 0.4, r: R, color: 'rgba(255,190,120,0.7)', kind: 'ring' });
  for (let i = 0; i < 26; i++) { const a = rand(0, 6.28), s = rand(80, 420); addFx({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, life: rand(0.3, 0.7), max: 0.7, r: rand(10, 24), color: pick(['#ff9a2a', '#ffcc44', '#ff5a1a']), kind: 'smoke', drag: 3 }); }
  for (let i = 0; i < 16; i++) { const a = rand(0, 6.28), s = rand(100, 300); addFx({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, life: rand(1, 2.2), max: 2.2, r: rand(14, 28), color: 'rgba(40,36,34,0.5)', kind: 'smoke', drag: 1.5 }); }
  for (let i = 0; i < 30; i++) { const a = rand(0, 6.28), s = rand(200, 700); addFx({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 1200, life: rand(0.3, 0.8), max: 0.8, r: 3, color: '#ffd27a', kind: 'spark' }); }
  stain(x, Math.min(GROUND + 8, y + 10), R * 0.5, R * 0.12, '#140f0c', 0.7);       // sodmærke på gulvet
  stain(x, y - 20, R * 0.4, R * 0.35, '#1a1410', 0.3);                             // og på væggen
  for (const e of enemies) {
    if (e.dead) continue;
    const b = box(e), cx = e.x, cy = (b.t + b.b) / 2, d = Math.hypot(cx - x, cy - y);
    if (d < R + e.w / 2) {
      const k = 1 - Math.min(1, d / (R + e.w / 2)) * 0.6, ux = (cx - x) / (d || 1), uy = (cy - y) / (d || 1);
      hitEnemy(e, dmg * k, cx, cy, ux, uy, 400 * k, true);
    }
  }
  for (const k of corpses) {                                                       // lig der ligger i nærheden sprænger også
    const e = k.e;
    if (!k.gone && Math.hypot(e.x - x, e.y - 10 - y) < R) { k.gone = true; gibExplode(e, Math.sign(e.x - x) || 1, -1); }
  }
  pushGibs(x, y, R * 1.3, 700);
  const pd = Math.hypot(player.x - x, player.y - 30 - y);
  if (pd < R && !player.dead) { player.vx += Math.sign(player.x - x || 1) * 420; player.vy -= 320; }
  if (pd < R * 1.6) screenBlood(3, 1.4);
}

// ---------- ting man kan samle op ----------
function maybeDrop(x, y) {
  const k = 1 + 0.4 * up('luck');
  if (chance(0.07 * k)) pickups.push({ x, y, vy: -250, kind: 'hp', t: 14 });
  else if (chance(0.05 * k)) pickups.push({ x, y, vy: -250, kind: 'gren', t: 14 });
}
function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i], y0 = p.y;
    p.t -= dt; p.vy += GRAV * dt; p.y += p.vy * dt;
    if (p.vy > 0) { const s = landing(p.x, y0, p.y); if (s !== null) { p.y = s; p.vy = 0; } }
    if (!player.dead && Math.abs(player.x - p.x) < 28 && p.y > player.y - player.h - 10 && p.y < player.y + 14) {
      if (p.kind === 'hp') { player.hp = Math.min(player.maxHp, player.hp + 25); floatText(p.x, p.y - 30, '+25 HP', '#7f7', 22); }
      else { player.gren = Math.min(9, player.gren + 1); floatText(p.x, p.y - 30, '+1 GRENADE', '#ff7', 22); }
      sfx('pickup'); pickups.splice(i, 1); continue;
    }
    if (p.t <= 0) pickups.splice(i, 1);
  }
}
function drawPickups(c) {
  for (const p of pickups) {
    if (p.t < 3 && (p.t * 8 | 0) % 2) continue;
    const y = p.y - 12 + Math.sin(time * 4 + p.x) * 3;
    if (p.kind === 'hp') {
      c.fillStyle = '#eee'; c.fillRect(p.x - 11, y - 9, 22, 18);
      c.fillStyle = '#d11'; c.fillRect(p.x - 3, y - 7, 6, 14); c.fillRect(p.x - 8, y - 2, 16, 5);
    } else {
      c.fillStyle = '#3e4a2c'; c.beginPath(); c.ellipse(p.x, y, 7, 9, 0, 0, 6.28); c.fill();
      c.fillStyle = '#888'; c.fillRect(p.x - 2, y - 13, 4, 5);
    }
  }
}

// ---------- spilleren ----------
function updatePlayer(dt) {
  const p = player;
  if (p.dead) { p.deadT += dt; return; }
  const mx = mouse.x + cam.x, my = mouse.y;
  p.aim = Math.atan2(my - (p.y - 40), mx - p.x);
  p.dir = mx >= p.x ? 1 : -1;
  const move = ((keys.KeyD || keys.ArrowRight) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 1 : 0);
  p.vx += (move * 290 - p.vx) * Math.min(1, dt * (p.onGround ? 14 : 6));
  if (p.onGround && Math.abs(p.vx) > 20) p.walkT += dt * Math.abs(p.vx) * 0.045;
  p.vy += GRAV * dt;
  const y0 = p.y, wasGround = p.onGround;
  p.x += p.vx * dt; p.y += p.vy * dt; p.dropT -= dt;
  p.onGround = false;
  if (p.vy >= 0) {
    const s = landing(p.x, y0, p.y, p.dropT > 0);
    if (s !== null) { if (p.vy > 700) sfx('land'); p.y = s; p.vy = 0; p.onGround = true; p.jumps = 0; }
  }
  if (wasGround && !p.onGround && p.jumps === 0) p.jumps = 1;       // gik ud over en kant: kun ét hop tilbage
  p.x = clamp(p.x, WALL + p.w / 2, WORLD_W - WALL - p.w / 2);
  bloodyFeet(p, dt, 1.1);
  p.inv -= dt; p.cd -= dt; p.kick = Math.max(0, p.kick - dt * 8);
  if (mouse.down && p.cd <= 0) shoot();
  if (mouse.right) { mouse.right = false; throwGrenade(); }
}
function jump() {
  const p = player;
  if (p.dead || p.jumps >= 2 + up('jump')) return;
  p.vy = p.jumps === 0 ? -720 : -650; p.jumps++;
  for (let i = 0; i < 5; i++) addFx({ x: p.x + rand(-8, 8), y: p.y, vx: rand(-60, 60), vy: -rand(10, 40), life: 0.4, max: 0.4, r: 5, color: 'rgba(120,110,100,0.35)', kind: 'smoke', drag: 3 });
}
function dropDown() { if (player.onGround && player.y < GROUND) player.dropT = 0.25; }

function hurtPlayer(dmg, fromX) {
  const p = player;
  if (p.inv > 0 || p.dead || Admin.god) return;           // Admin.god = god mode fra admin-panelet
  p.hp -= dmg; p.inv = 0.6; hurtFlash = 0.35;
  const k = Math.sign(p.x - fromX) || 1;
  p.vx = k * 380; p.vy = -260;
  spawnBlood(p.x, p.y - 36, k, -0.3, 10 + dmg * 0.6, 0.8, 120, 420);
  shake(8); sfx('hurt'); screenBlood(2, 1.2);
  if (p.hp <= 0) playerDie();
}
function playerDie() {
  const p = player;
  if (p.lives > 0) {                                   // 🐦‍🔥 andet liv fra butikken: rejs dig op i en eksplosion
    p.lives--; p.hp = p.maxHp; p.inv = 2.5; hurtFlash = 0;
    explode(p.x, p.y - 30, 260, 500);
    banner = 'SECOND LIFE!'; banner2 = 'You rose from the pool of blood'; bannerT = 2.5;
    return;
  }
  p.dead = true; p.hp = 0;
  gibExplode({ x: p.x, y: p.y, w: p.w, h: p.h, sc: 1, fat: 1, skin: '#d9a77f', head: true, armF: true, armB: true, legs: true, type: 'walker', crawl: false }, 0, -1);
  screenBlood(10, 1.6); shake(20);
}
// gore tæt på spilleren: blod på skærmen og blodpletter på tøjet
function goreNear(x, y, amt = 1) {
  const d = Math.hypot(player.x - x, player.y - 30 - y);
  if (d < 240 && !player.dead) {
    screenBlood(Math.ceil(amt * (1 - d / 240) * 3), 0.8 + amt * 0.2);
    for (let i = 0; i < Math.ceil(amt * 2) && player.splats.length < 26; i++) player.splats.push({ x: rand(-10, 10), y: rand(-54, -4), r: rand(1.5, 3.5) });
  }
}

function drawPlayer(c) {
  const p = player;
  if (p.dead) return;
  if (p.inv > 0 && ((p.inv * 20) | 0) % 2) c.globalAlpha = 0.5;
  const sw = p.onGround ? Math.sin(p.walkT) * 0.6 : 0.35;
  c.save(); c.translate(p.x, p.y); c.scale(p.dir, 1);
  legP(c, -3, p.onGround ? -sw : 0.5, '#2f3a26');
  legP(c, 3, p.onGround ? sw : -0.3, '#3b4830');
  c.fillStyle = '#4a5a36'; rrect(c, -9, -50, 18, 26, 4); c.fill();
  c.fillStyle = '#2e3524'; c.fillRect(-9, -44, 18, 11);
  c.fillStyle = '#5c4a2a'; c.fillRect(-9, -27, 18, 3);
  c.fillStyle = '#d9a77f'; c.beginPath(); c.arc(1, -57, 8, 0, 6.28); c.fill();
  c.fillStyle = '#3d4a2e'; c.beginPath(); c.arc(0, -59, 9.5, Math.PI, 0); c.fill(); c.fillRect(-10, -60, 21, 3);
  c.fillStyle = '#111'; c.fillRect(4, -58, 3, 2);
  c.fillStyle = '#7a0000';
  for (const s of p.splats) { c.beginPath(); c.arc(s.x, s.y, s.r, 0, 6.28); c.fill(); }
  c.restore();
  // arm og våben drejer efter musen
  const W = WEAPONS[p.wpn], kick = p.kick * 5;
  c.save(); c.translate(p.x, p.y - 40); c.rotate(p.aim); if (p.dir < 0) c.scale(1, -1);
  c.fillStyle = '#4a5a36'; c.fillRect(-kick * 0.3, -3, 14, 6);
  c.fillStyle = '#d9a77f'; c.fillRect(12 - kick, -3, 5, 6);
  c.fillStyle = '#222'; c.fillRect(14 - kick, -4, W.len, 6); c.fillRect(16 - kick, 2, 5, 6);
  if (p.wpn === 1) { c.fillStyle = '#5a3a20'; c.fillRect(6 - kick, -3, 10, 5); }
  if (p.wpn === 2) { c.fillStyle = '#333'; c.fillRect(20 - kick, 2, 6, 9); }
  if (p.wpn === 3) { c.fillStyle = '#7a1010'; c.fillRect(17 - kick, -7, W.len - 6, 4); c.fillStyle = '#ff6a3a'; c.fillRect(14 + W.len - kick, -3, 3, 4); }
  c.restore();
  c.globalAlpha = 1;
}
function legP(c, x, a, col) {
  c.save(); c.translate(x, -26); c.rotate(a);
  c.fillStyle = col; c.fillRect(-3.5, 0, 7, 24);
  c.fillStyle = '#1a1612'; c.fillRect(-3.5, 22, 10, 5);
  c.restore();
}
