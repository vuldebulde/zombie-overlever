'use strict';
// ===== Blood Road – bilen: kørsel, skade, benzin, nitro og tagkanonen =====
const CAR_HW = 22, CAR_HH = 40;                            // halv bredde / halv længde
const car = { x: 640, y: 0, v: 0, ang: 0, steer: 0, hp: 100, max: 100, fuel: 100, fuelMax: 100, nitro: 100, nitroMax: 100,
  heat: 0, over: false, fireT: 0, turret: -Math.PI / 2, slip: 0, spin: 0, wiggle: 0, bloodyT: 0, blood: 0, trackD: 0,
  dead: false, boost: false, braking: false, hurtT: 0 };

function resetCar() {
  Object.assign(car, { x: 640, y: 0, v: 0, ang: 0, steer: 0, max: carMax(), hp: carMax(), fuelMax: fuelMax(), fuel: fuelMax(),
    nitroMax: nitroMax(), nitro: nitroMax(), heat: 0, over: false, fireT: 0, turret: -Math.PI / 2, slip: 0, spin: 0, wiggle: 0,
    bloodyT: 0, blood: 0, trackD: 0, dead: false, boost: false, braking: false, hurtT: 0 });
}
function damageCar(n) {
  if (Admin.god || car.dead || state !== 'play' || n <= 0) return;   // god mode: bilen tager ingen skade
  car.hp -= n; car.hurtT = 0.2;
  if (car.hp <= 0) { car.hp = 0; wreckCar(); }
}
const approach = (v, t, d) => v < t ? Math.min(t, v + d) : Math.max(t, v - d);

function updateCar(dt) {
  if (car.hurtT > 0) car.hurtT -= dt;
  if (car.dead) {
    car.v = approach(car.v, 0, 500 * dt);
    car.x += Math.sin(car.ang) * car.v * dt; car.y -= Math.cos(car.ang) * car.v * dt;
    if (chance(dt * 30)) addFx('fire', car.x + rand(-18, 18), car.y + rand(-30, 30), rand(10, 20), rand(0.3, 0.6), rand(-20, 20), rand(-60, -20));
    if (chance(dt * 14)) addFx('smoke', car.x + rand(-10, 10), car.y + rand(-20, 20), rand(18, 30), rand(1, 1.6), rand(-20, 20), rand(-50, -20));
    return;
  }
  const gas = keys.KeyW || keys.ArrowUp, brake = keys.KeyS || keys.ArrowDown;
  const steerIn = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const top = topSpeed(), hasFuel = car.fuel > 0;
  const wasBoost = car.boost;
  car.boost = !!keys.Space && (car.nitro > 0 || adminNitro) && hasFuel && !brake;
  if (car.boost) {
    if (!wasBoost) sfx('nitro');
    car.v = Math.min(top * 1.4, car.v + 520 * dt);
    if (!adminNitro) car.nitro = Math.max(0, car.nitro - 30 * dt);
    if (chance(dt * 40)) addFx('fire', car.x - Math.sin(car.ang) * (CAR_HH + 6) + rand(-8, 8), car.y + Math.cos(car.ang) * (CAR_HH + 6), rand(6, 11), 0.25, -Math.sin(car.ang) * 200, Math.cos(car.ang) * 200);
  } else {
    car.nitro = Math.min(car.nitroMax, car.nitro + nitroRegen() * dt);
    if (gas && hasFuel) car.v = car.v < top ? Math.min(top, car.v + accel() * dt) : Math.max(top, car.v - 220 * dt);
    else car.v = approach(car.v, 0, (hasFuel ? 80 : 110) * dt);
  }
  car.braking = !!brake;
  if (brake) car.v = car.v > 0 ? approach(car.v, 0, 600 * dt) : approach(car.v, hasFuel ? -150 : 0, 260 * dt);   // bremse – og bakke når den holder stille
  else if (car.v < 0) car.v = approach(car.v, 0, 160 * dt);        // tilbageslag efter et brag
  // styring: drejer kun når bilen kører; retter sig selv op når man slipper
  car.steer = approach(car.steer, steerIn, dt * 7);
  const grip = car.slip > 0 ? 0.3 : 1;
  const turn = car.steer * 2.0 * grip * Math.min(1, Math.abs(car.v) / 140) * tireGrip();
  const prev = car.ang;
  car.ang += turn * dt;
  if (!steerIn && car.slip <= 0) car.ang *= Math.max(0, 1 - dt * 3.2);
  if (car.slip > 0) { car.slip -= dt; car.ang += car.spin * dt * Math.min(1, car.v / 200); car.spin *= Math.max(0, 1 - dt * 1.5); }
  car.ang = clamp(car.ang, -0.7, 0.7);
  car.wiggle = car.wiggle * Math.max(0, 1 - dt * 1.2) + Math.abs(car.ang - prev);
  car.x += Math.sin(car.ang) * car.v * dt; car.y -= Math.cos(car.ang) * car.v * dt;
  // fortovet er bumpet og langsommere
  if (car.x < ROAD_L || car.x > ROAD_R) { if (car.v > top * 0.75) car.v -= 300 * dt; if (car.v > 100 && chance(dt * 8)) shake(1); }
  const hw = CAR_HW * Math.cos(car.ang) + CAR_HH * Math.abs(Math.sin(car.ang));
  if (car.x - hw < WALL_L) { car.x = WALL_L + hw; scrape(-1, dt); }
  else if (car.x + hw > WALL_R) { car.x = WALL_R - hw; scrape(1, dt); }
  // benzin og reparation
  if (!Admin.god) car.fuel = Math.max(0, car.fuel - (0.35 + (gas ? 0.85 : 0) + (car.boost ? 0.6 : 0)) * fuelRate() * dt);
  if (up('repair')) car.hp = Math.min(car.max, car.hp + 0.35 * up('repair') * dt);
  // røg og ild når bilen er ved at gå i stykker
  const k = car.hp / car.max;
  if (k < 0.45 && chance(dt * (k < 0.2 ? 18 : 8))) addFx('smoke', car.x + Math.sin(car.ang) * 26, car.y - Math.cos(car.ang) * 26, rand(8, 14), rand(0.6, 1), rand(-20, 20), car.v * 0.5);
  if (k < 0.2 && chance(dt * 12)) addFx('fire', car.x + Math.sin(car.ang) * 24 + rand(-6, 6), car.y - Math.cos(car.ang) * 24, rand(5, 9), 0.3, 0, car.v * 0.6);
  // blodige dæk efter man har kørt nogen ned eller kørt gennem blod
  if (car.bloodyT > 0) {
    car.bloodyT -= dt; car.trackD += Math.abs(car.v) * dt;
    if (car.trackD > 14 && goreOn()) {
      car.trackD = 0;
      for (const sx of [-CAR_HW + 5, CAR_HW - 5]) { const [tx, ty] = carWorld(sx, CAR_HH - 14); tracks.push({ x: tx, y: ty, ang: car.ang, a: Math.min(0.75, car.bloodyT / 1.5 + 0.1) }); }
      if (tracks.length > 500) tracks.splice(0, tracks.length - 500);
    }
  }
  updateGun(dt);
}
function scrape(side, dt) {
  car.ang = side < 0 ? Math.max(car.ang, 0.06) : Math.min(car.ang, -0.06);    // drej væk fra muren
  if (car.v > 80) {
    damageCar(dt * 6 * car.v / 300); car.v -= car.v * dt * 1.2; sfx('scrape');
    if (chance(dt * 30)) addFx('spark', car.x + side * CAR_HW, car.y + rand(-30, 30), 4, 0.3, -side * rand(50, 200), rand(100, 300));
  }
}
// blod på vejen gør dækkene blodige (tjekkes et par gange i sekundet)
function checkBloodyTires() {
  for (const d of decals) if (Math.abs(d.x - car.x) < d.r + 14 && Math.abs(d.y - car.y) < d.r + 20) { car.bloodyT = Math.max(car.bloodyT, 1.2); return; }
}

// ---------- tagkanonen: hold venstre klik ----------
function turretPos() { return carWorld(0, 4); }
function updateGun(dt) {
  const [tx, ty] = turretPos();
  car.turret = Math.atan2(mouse.y + camY - ty, mouse.x - tx);
  if (car.fireT > 0) car.fireT -= dt;
  if (car.over) { car.heat -= coolRate() * 1.3 * dt; if (car.heat <= 30) car.over = false; return; }
  if (mouse.down && car.fireT <= 0) {
    car.fireT += 1 / fireRate(); if (car.fireT < 0) car.fireT = 0;
    car.heat += 100 / heatShots();
    const a = car.turret + rand(-0.03, 0.03), cvx = Math.sin(car.ang) * car.v, cvy = -Math.cos(car.ang) * car.v;
    bullets.push({ x: tx + Math.cos(a) * 26, y: ty + Math.sin(a) * 26, vx: Math.cos(a) * 1500 + cvx, vy: Math.sin(a) * 1500 + cvy, life: 0.55, dead: false });
    addFx('muzzle', tx + Math.cos(a) * 28, ty + Math.sin(a) * 28, 7, 0.06, cvx, cvy);
    sfx('gun');
    if (car.heat >= 100) { car.heat = 100; car.over = true; sfx('overheat'); floatText(car.x, car.y - camY - 70, 'GUN OVERHEATED!', '#ff8040', 20); }
  } else if (!mouse.down) car.heat = Math.max(0, car.heat - coolRate() * dt);
}
function segHit(x0, y0, x1, y1, cx, cy, r) {
  const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy;
  const t = L ? clamp(((cx - x0) * dx + (cy - y0) * dy) / L, 0, 1) : 0;
  const px = x0 + dx * t - cx, py = y0 + dy * t - cy;
  return px * px + py * py <= r * r;
}
function updateBullets(dt) {
  for (const b of bullets) {
    const x0 = b.x, y0 = b.y;
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    const s = b.y - camY;
    if (b.life <= 0 || s < -60 || s > VH + 60 || b.x < 0 || b.x > VW) { b.dead = true; continue; }
    if (boss && Math.abs(b.x - boss.x) < boss.w / 2 && Math.abs(b.y - boss.y) < boss.h / 2) {   // 👑 rammer bossen
      b.dead = true; damageBoss(gunDmg()); addFx('spark', b.x, b.y, 5, 0.2, rand(-90, 90), rand(60, 160)); sfx('hit'); continue;
    }
    for (const e of zombies) {
      if (e.dead || !segHit(x0, y0, b.x, b.y, e.x, e.y, e.T.r + 2)) continue;
      b.dead = true; hitZombie(e, gunDmg(), b); break;
    }
    if (b.dead) continue;
    for (const o of obstacles) {
      if (o.dead || o.kind === 'oil' || Math.abs(b.x - o.x) > o.w / 2 || Math.abs(b.y - o.y) > o.h / 2) continue;
      b.dead = true;
      if (o.kind === 'crates') { o.hp -= gunDmg(); if (o.hp <= 0) smashCrates(o); }
      addFx('spark', b.x, b.y, 4, 0.2, -b.vx * 0.15 + rand(-80, 80), -b.vy * 0.15 + rand(-80, 80));
      break;
    }
  }
  bullets = bullets.filter(b => !b.dead);
}

// ---------- tegning ----------
function drawHeadlights(c) {
  if (car.dead) return;
  c.save(); c.globalCompositeOperation = 'lighter';
  c.translate(car.x, car.y - camY); c.rotate(car.ang);
  const g = c.createLinearGradient(0, -CAR_HH, 0, -CAR_HH - 280);
  g.addColorStop(0, 'rgba(255,230,160,0.22)'); g.addColorStop(1, 'rgba(255,230,160,0)');
  c.fillStyle = g; c.beginPath(); c.moveTo(-CAR_HW + 4, -CAR_HH); c.lineTo(-CAR_HW - 80, -CAR_HH - 280); c.lineTo(CAR_HW + 80, -CAR_HH - 280); c.lineTo(CAR_HW - 4, -CAR_HH); c.fill();
  c.restore();
}
function drawCar(c) {
  const s = car.y - camY;
  c.save(); c.translate(car.x, s); c.rotate(car.ang);
  c.fillStyle = 'rgba(0,0,0,0.4)'; rrect(c, -CAR_HW + 5, -CAR_HH + 7, CAR_HW * 2, CAR_HH * 2, 10); c.fill();
  c.fillStyle = '#111';
  for (const [wx, wy, f] of [[-CAR_HW - 3, -CAR_HH + 17, 1], [CAR_HW + 3, -CAR_HH + 17, 1], [-CAR_HW - 3, CAR_HH - 17, 0], [CAR_HW + 3, CAR_HH - 17, 0]]) {
    c.save(); c.translate(wx, wy); if (f) c.rotate(car.steer * 0.35); c.fillRect(-5, -10, 10, 20); c.restore();
  }
  const pl = up('plow');
  if (pl) {                                                         // pigplov foran (opgradering)
    c.fillStyle = '#6a6e72'; c.beginPath();
    c.moveTo(-CAR_HW - 8, -CAR_HH + 4); c.lineTo(0, -CAR_HH - 12 - pl * 2); c.lineTo(CAR_HW + 8, -CAR_HH + 4); c.lineTo(CAR_HW + 4, -CAR_HH + 9); c.lineTo(-CAR_HW - 4, -CAR_HH + 9); c.fill();
    c.fillStyle = '#c8ccd0'; for (let i = -2; i <= 2; i++) { const x = i * 9; c.beginPath(); c.moveTo(x - 3, -CAR_HH - 6 - (2 - Math.abs(i)) * 3); c.lineTo(x, -CAR_HH - 14 - (2 - Math.abs(i)) * 3 - pl * 2); c.lineTo(x + 3, -CAR_HH - 6 - (2 - Math.abs(i)) * 3); c.fill(); }
  }
  const dead = car.dead;
  c.fillStyle = dead ? '#2a1a14' : car.hurtT > 0 ? '#ff6a50' : '#8c2a1c'; rrect(c, -CAR_HW, -CAR_HH, CAR_HW * 2, CAR_HH * 2, 9); c.fill();
  c.fillStyle = dead ? '#3a2a20' : '#e8e0d0'; c.fillRect(-7, -CAR_HH, 4, 28); c.fillRect(3, -CAR_HH, 4, 28);
  c.fillStyle = '#1c2a36'; c.beginPath(); c.moveTo(-CAR_HW + 4, -12); c.lineTo(CAR_HW - 4, -12); c.lineTo(CAR_HW - 7, -2); c.lineTo(-CAR_HW + 7, -2); c.fill();
  c.fillRect(-CAR_HW + 6, 24, CAR_HW * 2 - 12, 8);
  c.fillStyle = dead ? '#22140e' : '#6e2015'; c.fillRect(-CAR_HW + 6, -2, CAR_HW * 2 - 12, 26);
  const ar = up('armor');
  if (ar) { c.fillStyle = '#5a5e62'; for (let i = 0; i < ar; i++) { c.fillRect(-CAR_HW - 3, -22 + i * 12, 4, 10); c.fillRect(CAR_HW - 1, -22 + i * 12, 4, 10); } }
  if (car.blood > 0 && goreOn()) {                                  // blod på kofangeren
    c.globalAlpha = Math.min(1, car.blood * 1.6); c.fillStyle = '#7a0606';
    c.beginPath(); c.ellipse(-8, -CAR_HH + 4, 9, 5, 0.3, 0, 6.29); c.ellipse(9, -CAR_HH + 6, 8, 6, -0.2, 0, 6.29); c.fill();
    if (car.blood > 0.4) { c.beginPath(); c.ellipse(0, -CAR_HH + 16, 12, 7, 0, 0, 6.29); c.ellipse(-14, -10, 4, 8, 0, 0, 6.29); c.fill(); }
    c.globalAlpha = 1;
  }
  c.fillStyle = dead ? '#333' : '#ffe9a0'; c.fillRect(-CAR_HW + 3, -CAR_HH, 8, 4); c.fillRect(CAR_HW - 11, -CAR_HH, 8, 4);
  c.fillStyle = car.braking && !dead ? '#ff3020' : '#6a1010'; c.fillRect(-CAR_HW + 3, CAR_HH - 4, 8, 4); c.fillRect(CAR_HW - 11, CAR_HH - 4, 8, 4);
  if (car.boost) { c.fillStyle = '#4ab0ff'; c.fillRect(-10, CAR_HH, 6, 6); c.fillRect(4, CAR_HH, 6, 6); }
  c.save(); c.translate(0, 4); c.rotate(car.turret - car.ang);       // tårnet peger mod musen
  c.fillStyle = '#222'; c.fillRect(2, -3.5, 26, 7);
  c.fillStyle = car.over ? '#c04020' : '#3a3a3a'; c.beginPath(); c.arc(0, 0, 9, 0, 6.29); c.fill();
  c.fillStyle = '#555'; c.fillRect(-4, -4, 8, 8);
  c.restore();
  c.restore();
}
function drawBullets(c) {
  c.strokeStyle = '#ffe080'; c.lineWidth = 2.5; c.lineCap = 'round';
  c.beginPath();
  for (const b of bullets) { const s = b.y - camY; c.moveTo(b.x, s); c.lineTo(b.x - b.vx * 0.012, s - b.vy * 0.012); }
  c.stroke();
}
