'use strict';
// ===== Beast Slayer – spilleren: gå, dash, skyd mod musen, tag skade =====
const player = { x: ACX, y: AY1 - 110, r: 14, hp: 100, max: 100, inv: 0, dashT: 0, dashCd: 0, dvx: 0, dvy: 0, fireT: 0, aim: -Math.PI / 2,
  shield: false, dead: false, hurtT: 0, regenAcc: 0, leechAcc: 0, walk: 0, revived: false, mvx: 0, mvy: 0 };
let pbul = [];

// alle tal fra butikken (for altid) og kortene (kun denne runde) samlet ét sted
const maxHp = () => 100 + 15 * up('vitality') + 25 * card('hp');
const bulletDmg = () => 10 * (1 + 0.1 * up('power')) * (1 + 0.2 * card('dmg')) * (card('multi') ? 0.75 : 1);
const fireRate = () => 7 * (1 + 0.08 * up('trigger')) * (1 + 0.15 * card('rate')) * (adminRapid ? 3 : 1);
const dashCdMax = () => 0.9 * (1 - 0.1 * up('dashcd')) / (1 + 0.25 * card('dash'));
const moveSpeed = () => 250 * (1 + 0.06 * up('boots')) * (1 + 0.12 * card('speed'));
const critChance = () => 0.05 * up('crit') + 0.12 * card('crit');
const dmgTaken = () => (1 - 0.08 * up('armor')) * (1 + 0.35 * loop);  // monstrene slår hårdere for hver runde

function resetPlayer() {
  Object.assign(player, { x: ACX, y: AY1 - 110, hp: maxHp(), max: maxHp(), inv: 0, dashT: 0, dashCd: 0, fireT: 0, shield: false, dead: false,
    hurtT: 0, regenAcc: 0, leechAcc: 0, revived: false, mvx: 0, mvy: 0 });
  pbul = [];
}
// skade på spilleren. Returnerer true hvis den gik igennem.
function hurtPlayer(n, fx0, fy0) {
  if (player.inv > 0 || player.dashT > 0 || player.dead || Admin.god || state !== 'play') return false;
  if (player.shield) {
    player.shield = false; player.inv = 0.6;
    floatText(player.x, player.y - 30, 'BLOCKED!', '#e8e0c8', 22); sfx('block');
    return false;
  }
  n *= dmgTaken();
  player.hp -= n; player.inv = 0.7; player.hurtT = 0.3; shake(8); sfx('hurt');
  const a = Math.atan2(player.y - fy0, player.x - fx0);
  spray(player.x, player.y, 14, Math.cos(a), Math.sin(a), 0.8, 220, 0.9);
  splat(player.x + rand(-8, 8), player.y + rand(-8, 8), 6);
  if (player.hp <= 0) killPlayer();
  return true;
}
// syre: små skader hele tiden (uden de korte "usårlig"-sekunder)
function poolDamage(n) {
  if (player.dashT > 0 || player.dead || Admin.god || state !== 'play') return;
  player.hp -= n * dmgTaken(); player.hurtT = Math.max(player.hurtT, 0.1);
  if (player.hp <= 0) killPlayer();
}
function killPlayer() {
  if (up('revive') && !player.revived) {                            // Second Wind fra butikken
    player.revived = true; player.hp = player.max * 0.5; player.inv = 2;
    floatText(player.x, player.y - 40, 'SECOND WIND!', '#7fdc6a', 28, 1.6); sfx('revive');
    addFx('ring', player.x, player.y, 160, 0.6);
    return;
  }
  player.hp = 0; player.dead = true; dieT = 1.6;
  spray(player.x, player.y, 60, 0, -1, Math.PI, 340, 1.3);
  for (let i = 0; i < 5; i++) gib(player.x, player.y, i ? 'chunk' : 'head', rand(-200, 200), rand(-200, 200), 1.1, '#e0b48c');
  splat(player.x, player.y, 26);
  sfx('death'); shake(20);
}
function tryDash() {
  if (player.dashCd > 0 || player.dead || state !== 'play') return;
  let dx = player.mvx, dy = player.mvy;
  if (!dx && !dy) { dx = Math.cos(player.aim); dy = Math.sin(player.aim); }
  const d = Math.hypot(dx, dy) || 1;
  player.dvx = dx / d * 900; player.dvy = dy / d * 900;
  player.dashT = 0.18; player.dashCd = dashCdMax(); player.dashHit = new Set();
  sfx('dash');
}
function updatePlayer(dt) {
  if (player.dead) return;
  if (player.inv > 0) player.inv -= dt;
  if (player.hurtT > 0) player.hurtT -= dt;
  if (player.dashCd > 0) player.dashCd -= dt;
  player.mvx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  player.mvy = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  if (player.dashT > 0) {
    player.dashT -= dt;
    player.x += player.dvx * dt; player.y += player.dvy * dt;
    if (chance(dt * 60)) addFx('dust', player.x, player.y, 8, 0.3);
    if (card('dashhit')) for (const t of [...bosses, ...mobs]) {                // Shock Dash
      if (t.dead || player.dashHit.has(t) || Math.hypot(t.x - player.x, t.y - player.y) > t.r + player.r) continue;
      player.dashHit.add(t); dealDamage(t, 60 * card('dashhit'), player.x, player.y); addFx('spark', t.x, t.y, 6, 0.3, rand(-200, 200), rand(-200, 200));
    }
    if (player.dashT <= 0) player.inv = Math.max(player.inv, 0.07);
  } else {
    const d = Math.hypot(player.mvx, player.mvy);
    if (d) { player.x += player.mvx / d * moveSpeed() * dt; player.y += player.mvy / d * moveSpeed() * dt; player.walk += dt * 12; }
  }
  player.x = clamp(player.x, AX0 + player.r, AX1 - player.r); player.y = clamp(player.y, AY0 + player.r, AY1 - player.r);
  for (const b of bosses) {                                           // man kan ikke gå gennem bossen
    if (b.dead || b.air > 0) continue;
    const dx = player.x - b.x, dy = player.y - b.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < b.r + player.r) { player.x = b.x + dx / d * (b.r + player.r); player.y = b.y + dy / d * (b.r + player.r); }
  }
  player.aim = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  if (card('regen')) { player.regenAcc += dt * 0.5 * card('regen'); if (player.regenAcc >= 1) { player.regenAcc -= 1; player.hp = Math.min(player.max, player.hp + 1); } }
  if (player.fireT > 0) player.fireT -= dt;
  if (mouse.down && player.fireT <= 0) {
    player.fireT += 1 / fireRate(); if (player.fireT < 0) player.fireT = 0;
    const n = 1 + card('multi');
    for (let i = 0; i < n; i++) {
      const a = player.aim + (i - (n - 1) / 2) * 0.12 + rand(-0.025, 0.025);
      pbul.push({ x: player.x + Math.cos(a) * 18, y: player.y + Math.sin(a) * 18, vx: Math.cos(a) * 950, vy: Math.sin(a) * 950, life: 1.2, pierce: card('pierce'), hit: [], dead: false });
    }
    addFx('muzzle', player.x + Math.cos(player.aim) * 20, player.y + Math.sin(player.aim) * 20, 6, 0.05);
    sfx('shoot');
  }
}
// skade på en boss, et småmonster eller et æg
function dealDamage(t, n, hx, hy) {
  if (t.dead) return;
  if (t.stun > 0) n *= 1.5;                                           // svimmel boss tager ekstra skade
  if (t.def) {                                                        // en boss
    t.hp -= n; t.flash = 0.06; dmgDealt += n;
    if (card('leech')) { player.leechAcc += n * card('leech'); while (player.leechAcc >= 60) { player.leechAcc -= 60; player.hp = Math.min(player.max, player.hp + 1); } }
    if (t.hp <= 0) killBossUnit(t);
  } else if (t.hatch !== undefined) { t.hp -= n; if (t.hp <= 0) { t.dead = true; spray(t.x, t.y, 16, 0, -1, Math.PI, 180, 0.8, 120, '#a8b850'); splat(t.x, t.y, 10, 0.6, '#7a8a30'); sfx('squelch'); } }
  else { t.hp -= n; t.flash = 0.06; dmgDealt += n * 0.5; if (t.hp <= 0) killMob(t); }
}
function updatePBullets(dt) {
  for (const b of pbul) {
    const x0 = b.x, y0 = b.y;
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.life <= 0 || !inArena(b.x, b.y)) { b.dead = true; addFx('spark', clamp(b.x, AX0, AX1), clamp(b.y, AY0, AY1), 4, 0.15, -b.vx * 0.1, -b.vy * 0.1); continue; }
    for (const t of [...bosses, ...mobs, ...eggs]) {
      if (t.dead || b.hit.includes(t) || (t.air > 20)) continue;
      const r = (t.r || 12) + 4;
      const dx = b.x - x0, dy = b.y - y0, L = dx * dx + dy * dy;
      const k = L ? clamp(((t.x - x0) * dx + (t.y - y0) * dy) / L, 0, 1) : 0;
      if (Math.hypot(x0 + dx * k - t.x, y0 + dy * k - t.y) > r) continue;
      b.hit.push(t);
      const crit = chance(critChance()), n = bulletDmg() * (crit ? 2 : 1);
      dealDamage(t, n, b.x, b.y);
      spray(b.x, b.y, crit ? 8 : 4, b.vx, b.vy, 0.6, 220, 0.8, 80, t.def ? t.def.blood : null);
      if (crit) floatText(b.x, b.y - 16, `${Math.round(n)}!`, '#ffd860', 16, 0.6);
      if (card('boom')) splash(b.x, b.y, n * 0.35 * card('boom'), t);
      sfx('hit');
      if (b.pierce-- <= 0) { b.dead = true; break; }
    }
  }
  pbul = pbul.filter(b => !b.dead);
}
function splash(x, y, n, skip) {
  addFx('flash', x, y, 40, 0.15);
  for (const t of [...bosses, ...mobs]) if (t !== skip && !t.dead && Math.hypot(t.x - x, t.y - y) < 60 + t.r) dealDamage(t, n, x, y);
}
function drawPlayer(c) {
  if (player.dead) return;
  const p = player, blink = p.inv > 0 && !p.dashT && ((p.inv * 20) | 0) % 2;
  if (blink) c.globalAlpha = 0.45;
  if (p.dashT > 0) { c.fillStyle = 'rgba(120,200,255,0.35)'; c.beginPath(); c.arc(p.x - p.dvx * 0.03, p.y - p.dvy * 0.03, p.r, 0, 6.29); c.fill(); }
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(p.x + 3, p.y + 5, 14, 11, 0, 0, 6.29); c.fill();
  c.save(); c.translate(p.x, p.y); c.rotate(p.aim);
  const sw = Math.sin(p.walk) * 3;
  c.fillStyle = '#2a2a2a'; c.fillRect(-4 + sw, -11, 8, 6); c.fillRect(-4 - sw, 5, 8, 6);       // fødder
  c.fillStyle = p.hurtT > 0 ? '#ff6050' : '#3e5a3a'; c.beginPath(); c.ellipse(0, 0, 10, 14, 0, 0, 6.29); c.fill();   // jakke
  c.fillStyle = '#1a1a1a'; c.fillRect(6, -3, 22, 6); c.fillStyle = '#333'; c.fillRect(6, -4, 8, 8);                  // gevær
  c.fillStyle = '#e0b48c'; c.beginPath(); c.arc(1, 0, 7, 0, 6.29); c.fill();
  c.fillStyle = '#5a3a20'; c.beginPath(); c.arc(-1, 0, 7, Math.PI * 0.5, Math.PI * 1.5); c.fill();                  // hår
  c.restore();
  if (p.shield) { c.strokeStyle = 'rgba(232,224,200,0.7)'; c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, p.r + 8, 0, 6.29); c.stroke(); }
  c.globalAlpha = 1;
}
function drawPBullets(c) {
  c.strokeStyle = '#ffe9a0'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath();
  for (const b of pbul) { c.moveTo(b.x, b.y); c.lineTo(b.x - b.vx * 0.014, b.y - b.vy * 0.014); }
  c.stroke();
}
