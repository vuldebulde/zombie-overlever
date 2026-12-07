'use strict';
// ===== Udbrud – spilleren, våben, granater, skrot og byggeri =====

const WEAPONS = [
  { name: 'Pistol',      rate: 0.2,   dmg: 24, n: 1, spread: 0.03, speed: 1500, kb: 90,  snd: 'pistol',  shake: 1.5, unlock: 1, len: 14 },
  { name: 'Shotgun',     rate: 0.75,  dmg: 15, n: 8, spread: 0.2,  speed: 1300, kb: 120, snd: 'shotgun', shake: 5,   unlock: 2, len: 22, cause: 'shotgun' },
  { name: 'Machine gun', rate: 0.075, dmg: 13, n: 1, spread: 0.08, speed: 1600, kb: 50,  snd: 'mg',      shake: 1.2, unlock: 4, len: 24 },
];
let player = null;
let bullets = [], orbs = [], grenades = [];
let scrap = 0, scrapPulse = 0;
let buildMode = false, buildSel = 0, lastBuildCell = -1, lastRemoveCell = -1;
const RM = BUILDS.length;                     // sidste plads i byggebaren er "Fjern"-værktøjet (virker med almindeligt klik)
let lootTarget = null;

function resetPlayer() {
  player = { x: BX, y: BY + BC.h * TILE / 2 + 50, vx: 0, vy: 0, r: 13, hp: 100 + 15 * up('hp'), maxHp: 100 + 15 * up('hp'), ang: -Math.PI / 2, wpn: 0, cd: 0,
    dead: false, respawn: 0, inv: 0, hurtAt: -9, gren: 3 + up('gren'), feet: 0, stride: 0, walk: 0, spots: [], acidT: 0, flash: 0, recoil: 0, lootSfx: 0 };
  bullets = []; orbs = []; grenades = []; lootTarget = null;
}

function updatePlayer(dt) {
  const p = player;
  p.inv -= dt; p.flash -= dt; p.recoil = Math.max(0, p.recoil - dt * 10); p.acidT -= dt;
  if (p.dead) { if ((p.respawn -= dt) <= 0) respawnPlayer(); return; }
  const mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const my = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  const l = hyp(mx, my) || 1, sp = 215 * speedMul() * (p.acidT > 0 ? 0.75 : 1), k = Math.min(1, dt * 14);
  p.vx += (mx / l * sp - p.vx) * k; p.vy += (my / l * sp - p.vy) * k;
  p.x += p.vx * dt; p.y += p.vy * dt;
  collideGrid(p, p.r, true);
  p.walk += hyp(p.vx, p.vy) * dt * 0.1;
  bloodyFeet(p, dt, 1.1);
  p.ang = Math.atan2(mouse.y + cam.y - p.y, mouse.x + cam.x - p.x);
  updateLoot(dt);
  p.cd -= dt;
  // husk sidste byggede/fjernede felt kun mens knappen holdes (så træk ikke rammer samme felt to gange)
  if (!mouse.down) lastBuildCell = -1;
  if (!mouse.rdown && !(buildMode && buildSel === RM && mouse.down)) lastRemoveCell = -1;
  // uiHold: klikket startede på en knap på skærmen, så det hverken skyder eller bygger
  if (buildMode) { if (!uiHold) updateBuildInput(); }
  else {
    if (mouse.down && !uiHold && p.cd <= 0) shoot();
    if (mouse.rclick) throwGrenade();
  }
  // man kommer sig om dagen (i Belejring og Sandkasse når man ikke er blevet ramt i 5 sek)
  const rest = phase === 'day' || ((mode.siege || mode.sandbox) && time - p.hurtAt > 5);
  if (rest && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + (phase === 'day' ? 5 : 3) * dt);
}

// ---------- skydning ----------
function shoot() {
  const p = player, w = WEAPONS[p.wpn];
  p.cd = w.rate;
  const ca = Math.cos(p.ang), sa = Math.sin(p.ang), mx = p.x + ca * (8 + w.len), my = p.y + sa * (8 + w.len);
  for (let i = 0; i < w.n; i++) {
    const a = p.ang + rand(-w.spread, w.spread), s = w.speed * rand(0.9, 1.05);
    bullets.push({ x: p.x + ca * 10, y: p.y + sa * 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.45, dmg: w.dmg * dmgMul(), kb: w.kb, cause: w.cause || 'bullet' });
  }
  addFx({ x: mx, y: my, vx: 0, vy: 0, life: 0.06, max: 0.06, r: w.n > 1 ? 20 : 13, color: '#ffd27a', kind: 'flash', light: w.n > 1 ? 220 : 150 });
  addFx({ x: p.x + ca * 6, y: p.y + sa * 6, vx: -sa * rand(80, 140) + rand(-20, 20), vy: ca * rand(80, 140) + rand(-20, 20), life: 0.5, max: 0.5, r: 2.5, color: w.n > 1 ? '#b02a1a' : '#d8b040', kind: 'spark', drag: 5 });
  sfx(w.snd); shake(w.shake); p.flash = 0.05; p.recoil = 1;
}
function updateBullets(dt) {
  let keep = 0;
  for (const b of bullets) {
    b.life -= dt;
    let dead = b.life <= 0;
    const steps = Math.ceil(hyp(b.vx, b.vy) * dt / 10);
    for (let s = 0; s < steps && !dead; s++) {
      b.x += b.vx * dt / steps; b.y += b.vy * dt / steps;
      const m = mobAt(b.x, b.y, 2);
      if (m) { hitMob(m, b.dmg, b.x, b.y, b.vx, b.vy, b.kb, b.cause || 'bullet'); dead = true; break; }
      const gx = toCell(b.x), gy = toCell(b.y);
      if (!inMap(gx, gy)) { dead = true; break; }
      if (rock[idx(gx, gy)]) {                                         // kugler flyver over mure, men ikke gennem klipper
        dead = true;
        for (let i = 0; i < 3; i++) addFx({ x: b.x, y: b.y, vx: rand(-120, 120) - b.vx * 0.05, vy: rand(-120, 120) - b.vy * 0.05, life: 0.25, max: 0.25, r: 2, color: '#ffe08a', kind: 'spark' });
      }
    }
    if (!dead) bullets[keep++] = b;
  }
  bullets.length = keep;
}

// ---------- granater ----------
function throwGrenade() {
  const p = player;
  if (p.dead) return;
  if (p.gren <= 0) { sfx('deny'); return; }
  p.gren--;
  const d = Math.min(430, hyp(mouse.x + cam.x - p.x, mouse.y + cam.y - p.y)), t = clamp(d / 480, 0.3, 0.9);
  grenades.push({ x: p.x, y: p.y, z: 14, vx: Math.cos(p.ang) * d / t, vy: Math.sin(p.ang) * d / t, vz: ZG * t / 2 - 14 / t, fuse: t + 0.4, rot: 0 });
  sfx('click');
}
function updateGrenades(dt) {
  for (const g of grenades) {
    g.vz -= ZG * dt; g.z += g.vz * dt; g.rot += dt * 12;
    if (g.z <= 0) { g.z = 0; g.vz = g.vz < -150 ? -g.vz * 0.3 : 0; const f = Math.max(0, 1 - dt * 5); g.vx *= f; g.vy *= f; }
    g.x += g.vx * dt; g.y += g.vy * dt;
    if (g.z < 30) collideGrid(g, 4, false);
    if ((g.fuse -= dt) <= 0) { g.dead = true; explode(g.x, g.y, 150, 210); }
  }
  grenades = grenades.filter(g => !g.dead);
}

// ---------- skrot ----------
function dropScrap(x, y, n) {
  for (let i = 0; i < n; i++) { const a = rand(0, 6.28), s = rand(40, 170); orbs.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, rot: rand(0, 6), c: pick(['#9c5627', '#8a8f96', '#6b3418', '#b0a080']) }); }
}
function updateOrbs(dt) {
  const p = player;
  for (const o of orbs) {
    o.t += dt;
    const dx = p.x - o.x, dy = p.y - o.y, d = hyp(dx, dy) || 1;
    if (!p.dead && d < 160 && o.t > 0.35) { const pull = 1100 * (1 - d / 160) + 250; o.vx += dx / d * pull * dt; o.vy += dy / d * pull * dt; }
    const f = Math.max(0, 1 - dt * 4); o.vx *= f; o.vy *= f;
    o.x += o.vx * dt; o.y += o.vy * dt; o.rot += dt * 3;
    if (!p.dead && d < p.r + 8 && o.t > 0.35) { o.dead = true; scrap++; scrapPulse = 1; sfx('pickup'); }
  }
  orbs = orbs.filter(o => !o.dead && o.t < 45);
}
// hold E ved en skrotbunke for at rode den igennem
function updateLoot(dt) {
  const p = player;
  let near = null, nd = 54;
  for (const pl of piles) if (pl.charges > 0) { const d = hyp(pl.x - p.x, pl.y - p.y); if (d < nd) { nd = d; near = pl; } }
  for (const pl of piles) if (pl !== near) pl.prog = 0;
  lootTarget = near;
  if (!near) return;
  if (keys.KeyE) {
    near.prog += dt / 1.1;
    if ((p.lootSfx -= dt) <= 0) { p.lootSfx = 0.17; sfx('loot'); }
    if (near.prog >= 1) {
      near.prog = 0; near.charges--;
      const n = Math.max(1, Math.round((randi(6, 9) + Math.floor(day / 2)) * lootMul()));
      dropScrap(near.x, near.y, n);
      floatText(near.x, near.y - 30, `+${n} SCRAP`, '#e8c06a', 18);
      sfx('metal');
      for (let i = 0; i < 6; i++) addFx({ x: near.x + rand(-14, 14), y: near.y + rand(-10, 10), vx: rand(-60, 60), vy: rand(-60, 60), life: 0.6, max: 0.6, r: 8, color: 'rgba(140,120,90,0.4)', kind: 'smoke', drag: 3 });
    }
  } else near.prog = Math.max(0, near.prog - dt);
}

// ---------- byggeri ----------
function hoverCell() { const gx = toCell(mouse.x + cam.x), gy = toCell(mouse.y + cam.y); return inMap(gx, gy) ? { gx, gy, i: idx(gx, gy) } : null; }
function updateBuildInput() {
  const h = hoverCell();
  const rm = buildSel === RM;
  if (!h) return;
  const b = grid[h.i];
  // fjern: Fjern-værktøjet med venstre klik, eller højreklik / ctrl+klik med alt andet valgt. Hold og træk fjerner en hel række
  if ((mouse.rdown || (rm && mouse.down)) && b && b !== bunker && h.i !== lastRemoveCell) { lastRemoveCell = h.i; removeBuild(h.gx, h.gy); return; }
  if (rm) { if (mouse.click && b === bunker) { sfx('deny'); floatText(mouse.x + cam.x, mouse.y + cam.y - 20, 'The bunker cannot be removed', '#e0a0a0', 15); } return; }
  if (mouse.click && b) { repairBuild(b); lastBuildCell = h.i; }          // klik på en bygning = reparér
  if (mouse.down && !b && h.i !== lastBuildCell) {                        // hold og træk = byg en hel mur
    lastBuildCell = h.i;
    const def = BUILDS[buildSel];
    if (!unlocked(def)) { if (mouse.click) { sfx('deny'); floatText(mouse.x + cam.x, mouse.y + cam.y - 20, `Unlocks on day ${unlockDay(def)}`, '#e0a0a0', 15); } }
    else if (scrap < def.cost || !canBuild(h.gx, h.gy)) { if (mouse.click) { sfx('deny'); if (scrap < def.cost) floatText(mouse.x + cam.x, mouse.y + cam.y - 20, 'Not enough scrap', '#e0a0a0', 15); } }
    else placeBuild(h.gx, h.gy, buildSel);
  }
}
function selectBuild(i) {
  if (i === RM) { buildSel = RM; sfx('click'); return; }
  if (!BUILDS[i]) return;
  buildSel = i; sfx('click');
  if (!unlocked(BUILDS[i])) floatText(player.x, player.y - 30, `${BUILDS[i].name}: unlocks on day ${unlockDay(BUILDS[i])}`, '#e0a0a0', 15);
}
function selectWeapon(i) {
  const w = WEAPONS[i];
  if (!w || i === player.wpn) return;
  if (!unlocked(w)) { floatText(player.x, player.y - 30, `${w.name}: unlocks on day ${unlockDay(w)}`, '#e0a0a0', 15); sfx('deny'); return; }
  player.wpn = i; sfx('click');
}

// ---------- skade, død og genopstandelse ----------
function hurtPlayer(dmg, sx, sy, quiet = false) {
  const p = player;
  if (p.dead || (!quiet && p.inv > 0) || Admin.god) return;      // Admin.god = god mode fra admin-panelet
  p.hp -= dmg; if (!quiet) p.hurtAt = time;
  if (!quiet) {
    p.inv = 0.25; hurtFlash = 0.35; sfx('hurt'); shake(4);
    const dx = p.x - sx, dy = p.y - sy;
    spawnBlood(p.x, p.y, 7, dx, dy, 18, 0.35, 60, 240, 160);
    if (dmg >= 10) screenBlood(1 + (dmg / 15 | 0));
    if (p.spots.length < 14) p.spots.push({ x: rand(-6, 5), y: rand(-10, 10), r: rand(1.5, 3.5) });
  }
  if (p.hp <= 0) killPlayer();
}
function killPlayer() {
  const p = player;
  p.dead = true; p.hp = 0; p.respawn = 6; stats.deaths++;
  const lost = Math.floor(scrap * 0.2); scrap -= lost;
  spawnBlood(p.x, p.y, 50, 0, 0, 20, 1, 60, 320, 320);
  for (let i = 0; i < 4; i++) { const a = rand(0, 6.28); spawnGib(chance(0.5) ? 'chunk' : 'gut', p.x, p.y, 16, Math.cos(a) * 160, Math.sin(a) * 160, 260, { s: 1 }); }
  splat(p.x, p.y, 16); pool(p.x, p.y, 26);
  sfx('splat'); shake(10); screenBlood(10, 1.3);
  floatText(p.x, p.y - 40, lost ? `YOU ARE DOWN  −${lost} SCRAP` : 'YOU ARE DOWN', '#ff4040', 26, 2);
  buildMode = false; mouse.down = false;
  // Mareridt: kun ét liv
  if (mode.oneLife && fallT <= 0 && state === 'play') { overReason = 'dead'; fallT = 2.8; banner = 'YOU ARE DEAD'; banner2 = 'In Nightmare you only get one life'; bannerT = 2.8; }
}
function respawnPlayer() {
  const p = player;
  p.dead = false; p.hp = p.maxHp; p.inv = 2.5; p.spots = []; p.vx = p.vy = 0;
  p.x = BX; p.y = BY + BC.h * TILE / 2 + 30; collideGrid(p, p.r, true);
  floatText(p.x, p.y - 30, 'BACK IN THE FIGHT', '#9fdf6a', 20);
  sfx('dawn');
}

// ---------- tegning ----------
function drawPlayer(c) {
  const p = player;
  c.save(); c.translate(p.x, p.y);
  if (p.dead) {                                                    // ligger død indtil man genopstår
    c.rotate(0.6); c.fillStyle = '#3a4630'; c.beginPath(); c.ellipse(0, 0, 11, 9, 0, 0, 6.3); c.fill();
    c.strokeStyle = '#2a2a24'; c.lineWidth = 5; c.beginPath(); c.moveTo(-6, -4); c.lineTo(-22, -8); c.moveTo(-6, 4); c.lineTo(-21, 9); c.stroke();
    c.fillStyle = '#c8a07a'; c.beginPath(); c.arc(15, 0, 6.5, 0, 6.3); c.fill();
    c.restore(); return;
  }
  if (p.inv > 0.3 && (time * 16 | 0) % 2) c.globalAlpha = 0.5;
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(3, 5, 14, 11, 0, 0, 6.3); c.fill();
  c.rotate(p.ang);
  const w = Math.sin(p.walk), wp = WEAPONS[p.wpn], rc = p.recoil * 3;
  c.fillStyle = '#1e1c18';
  c.beginPath(); c.ellipse(w * 6, -5, 4.5, 2.8, 0, 0, 6.3); c.fill();
  c.beginPath(); c.ellipse(-w * 6, 5, 4.5, 2.8, 0, 0, 6.3); c.fill();
  c.fillStyle = '#4a3f2a'; rrect(c, -15, -7, 8, 14, 3); c.fill();                       // rygsæk
  c.fillStyle = '#1a1a1a'; c.fillRect(6 - rc, 0, wp.len + 4, wp.n > 1 ? 5 : 4);          // våben
  if (wp.n > 1) { c.fillStyle = '#5a3a20'; c.fillRect(2 - rc, -0.5, 8, 6); }
  if (wp.len > 20 && wp.n === 1) { c.fillStyle = '#333'; c.fillRect(12 - rc, 4, 4, 5); }
  c.strokeStyle = '#4a5a3a'; c.lineWidth = 4.5; c.lineCap = 'round';                   // arme
  c.beginPath(); c.moveTo(0, -9); c.lineTo(9 - rc, 1); c.moveTo(0, 9); c.lineTo(15 - rc, 4); c.stroke(); c.lineCap = 'butt';
  c.fillStyle = '#c8a07a'; c.beginPath(); c.arc(9 - rc, 1, 2.8, 0, 6.3); c.arc(15 - rc, 4, 2.8, 0, 6.3); c.fill();
  c.fillStyle = '#4a5a3a'; c.beginPath(); c.ellipse(-1, 0, 8, 12, 0, 0, 6.3); c.fill();   // jakke
  c.fillStyle = '#7a0a0a'; for (const s of p.spots) { c.beginPath(); c.arc(s.x, s.y, s.r, 0, 6.3); c.fill(); }
  c.fillStyle = '#c8a07a'; c.beginPath(); c.arc(2, 0, 6.2, 0, 6.3); c.fill();             // hoved
  c.fillStyle = '#3e4a32'; c.beginPath(); c.arc(0.5, 0, 6.6, Math.PI * 0.42, Math.PI * 1.58); c.fill();  // hjelm
  if (p.flash > 0) {
    c.fillStyle = '#ffe9a0'; c.beginPath(); c.moveTo(10 + wp.len, -1); c.lineTo(22 + wp.len, 2); c.lineTo(10 + wp.len, 6); c.fill();
  }
  c.restore();
  c.globalAlpha = 1;
}
function drawBullets(c) {
  c.lineCap = 'round';
  for (const b of bullets) {
    c.strokeStyle = b.cause === 'shotgun' ? 'rgba(255,220,150,0.8)' : 'rgba(255,236,170,0.95)'; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(b.x - b.vx * 0.014, b.y - b.vy * 0.014); c.lineTo(b.x, b.y); c.stroke();
  }
  c.lineCap = 'butt';
}
function drawGrenades(c) {
  for (const g of grenades) {
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(g.x, g.y, 5, 3, 0, 0, 6.3); c.fill();
    c.save(); c.translate(g.x, g.y - g.z * 0.8); c.rotate(g.rot);
    c.fillStyle = '#3e4a2c'; c.beginPath(); c.ellipse(0, 0, 5, 4, 0, 0, 6.3); c.fill();
    c.fillStyle = (g.fuse * 8 | 0) % 2 ? '#ff4030' : '#555'; c.fillRect(-1, -6, 2, 3);
    c.restore();
  }
}
function drawOrbs(c) {
  for (const o of orbs) {
    if (!visible(o, 20)) continue;
    c.save(); c.translate(o.x, o.y); c.rotate(o.rot);
    c.fillStyle = o.c; c.fillRect(-4, -3, 8, 6);
    c.fillStyle = 'rgba(255,230,160,0.5)'; c.fillRect(-4, -3, 8, 1.5);
    c.restore();
  }
}
function drawBuildGhost(c) {
  if (!buildMode || player.dead || uiHover()) return;
  const h = hoverCell();
  if (!h) return;
  const b = grid[h.i], x = h.gx * TILE, y = h.gy * TILE;
  c.font = 'bold 14px system-ui, sans-serif'; c.textAlign = 'center';
  if (buildSel === RM) {                                           // Fjern-værktøjet: rødt kryds over bygningen
    if (!b || b === bunker) { c.strokeStyle = 'rgba(255,120,100,0.5)'; c.lineWidth = 1.5; c.strokeRect(x + 4, y + 4, TILE - 8, TILE - 8); return; }
    c.fillStyle = 'rgba(220,40,30,0.35)'; c.fillRect(x, y, TILE, TILE);
    c.strokeStyle = '#ff6050'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 8, y + 8); c.lineTo(x + TILE - 8, y + TILE - 8); c.moveTo(x + TILE - 8, y + 8); c.lineTo(x + 8, y + TILE - 8); c.stroke();
    const back = Math.floor(b.def.cost * 0.5 * b.hp / b.maxHp), s = mode.sandbox ? `click: remove ${b.def.name}` : `click: remove ${b.def.name} (+${back} scrap)`;
    c.fillStyle = 'rgba(0,0,0,0.7)'; const tw = c.measureText(s).width + 16; c.fillRect(x + TILE / 2 - tw / 2, y - 28, tw, 20);
    c.fillStyle = '#ffc0b0'; c.fillText(s, x + TILE / 2, y - 13);
    return;
  }
  if (b) {
    const big = b === bunker, bx = big ? BC.gx * TILE : x, by = big ? BC.gy * TILE : y, bw = big ? BC.w * TILE : TILE;
    c.strokeStyle = '#ffd27a'; c.lineWidth = 2; c.strokeRect(bx, by, bw, bw);
    const missing = 1 - b.hp / b.maxHp, cost = repairCost(b);
    let s = `${b.def.name}  ${Math.ceil(b.hp)}/${b.maxHp}`;
    if (missing > 0.01) s += `  ·  click: repair (${cost})`;
    if (!big) s += '  ·  X / right-click: remove';
    c.fillStyle = 'rgba(0,0,0,0.7)'; const tw = c.measureText(s).width + 16; c.fillRect(bx + bw / 2 - tw / 2, by - 28, tw, 20);
    c.fillStyle = '#ffe6b0'; c.fillText(s, bx + bw / 2, by - 13);
  } else {
    const def = BUILDS[buildSel], ok = unlocked(def) && scrap >= def.cost && canBuild(h.gx, h.gy);
    c.globalAlpha = 0.45; c.fillStyle = ok ? '#7fd34e' : '#e04040'; c.fillRect(x, y, TILE, TILE);
    c.globalAlpha = 1; c.strokeStyle = ok ? '#b8ff8a' : '#ff8080'; c.lineWidth = 2; c.strokeRect(x, y, TILE, TILE);
    if (def.range) { c.strokeStyle = 'rgba(255,255,255,0.3)'; c.setLineDash([6, 6]); c.beginPath(); c.arc(x + TILE / 2, y + TILE / 2, def.range, 0, 6.3); c.stroke(); c.setLineDash([]); }
    if (!inZone(h.gx, h.gy)) { c.fillStyle = '#ffb0a0'; c.fillText('Outside the build area', x + TILE / 2, y - 8); }
  }
}
