'use strict';
// ===== Beast Slayer – spilleren: gå, dash, skyd mod musen, tag skade =====
const player = { x: ACX, y: AY1 - 110, r: 14, hp: 100, max: 100, inv: 0, dashT: 0, dashCd: 0, dvx: 0, dvy: 0, fireT: 0, aim: -Math.PI / 2,
  shield: false, dead: false, hurtT: 0, regenAcc: 0, leechAcc: 0, walk: 0, revived: false, revives: 0, mvx: 0, mvy: 0, slowT: 0, leeches: 0 };
let pbul = [];

// alle tal fra butikken (for altid) og kortene (kun denne runde) samlet ét sted
const maxHp = () => (100 + 15 * up('vitality') + vigorHp() + 25 * card('hp')) * (card('glass') ? 0.75 : 1);
const bulletDmg = () => 10 * (1 + 0.1 * up('power')) * (1 + 0.2 * card('dmg')) * (card('multi') ? 0.75 : 1) * mightK();
const adrenOn = () => card('adren') && player.hp < player.max * 0.35;   // Adrenaline: under 35 % liv
const fireRate = () => 7 * (1 + 0.08 * up('trigger')) * (1 + 0.15 * card('rate')) * (1 + 0.3 * card('berserk')) * (adrenOn() ? 1 + 0.3 * card('adren') : 1) * hasteK() * (adminRapid ? 3 : 1);
const dashCdMax = () => 0.9 * (1 - 0.1 * up('dashcd')) / (1 + 0.25 * card('dash'));
const moveSpeed = () => 250 * (1 + 0.06 * up('boots')) * (1 + 0.12 * card('speed')) * (adrenOn() ? 1 + 0.3 * card('adren') : 1) * (player.slowT > 0 ? 0.55 : 1);
const critChance = () => 0.05 * up('crit') + 0.12 * card('crit');
const evadeChance = () => 0.08 * card('evade') + 0.03 * up('evadetr');
const maxExtraDash = () => card('ddash') + up('dashx');                            // ekstra dash-ladninger
const dmgTaken = () => (1 - 0.08 * up('armor')) * (1 - 0.07 * card('iron')) * (1 + 0.35 * loop);  // monstrene slår hårdere for hver runde

function resetPlayer() {
  Object.assign(player, { x: ACX, y: AY1 - 110, hp: maxHp(), max: maxHp(), inv: 0, dashT: 0, dashCd: 0, fireT: 0, shield: false, dead: false,
    hurtT: 0, regenAcc: 0, leechAcc: 0, revived: false, revives: 0, mvx: 0, mvy: 0, slowT: 0, leeches: 0, extra: maxExtraDash(), extraT: 0, phoenixUsed: false, shots: 0, hitN: 0 });
  heartAcc = 0;
  pbul = []; resetWeaponState();
}
// skade på spilleren. Returnerer true hvis den gik igennem.
function hurtPlayer(n, fx0, fy0) {
  if (player.inv > 0 || player.dashT > 0 || player.dead || Admin.god || state !== 'play') return false;
  if (evadeChance() && chance(evadeChance())) {                       // Evasion: undviger
    player.inv = 0.3; floatText(player.x, player.y - 30, 'DODGE!', '#a0e0ff', 18); sfx('dash'); return false;
  }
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
  if (card('thorns') || up('thornmail')) thornsHit(40 * card('thorns') + 30 * up('thornmail'));   // kortet Thorns + butikkens Thorn Mail
  if (player.hp <= 0) killPlayer();
  return true;
}
// Thorns: den nærmeste boss tager skade tilbage
function thornsHit(n) {
  let best = null, bd = 1e9;
  for (const b of bosses) { if (!bossTargetable(b) || b.decoy) continue; const d = Math.hypot(b.x - player.x, b.y - player.y); if (d < bd) { bd = d; best = b; } }
  if (best) { hitBoss(best, n, best.x, best.y, undefined, false); addFx('spark', best.x, best.y, 8, 0.3); }
}
// syre: små skader hele tiden (uden de korte "usårlig"-sekunder)
function poolDamage(n) {
  if (player.dashT > 0 || player.dead || Admin.god || state !== 'play') return;
  player.hp -= n * dmgTaken(); player.hurtT = Math.max(player.hurtT, 0.1);
  if (player.hp <= 0) killPlayer();
}
function killPlayer() {
  if (!player.revived && player.revives < up('revive')) {            // Second Wind fra butikken (én gang pr. trin)
    player.revives++; player.revived = player.revives >= up('revive'); player.hp = player.max * 0.5; player.inv = 2;
    floatText(player.x, player.y - 40, 'SECOND WIND!', '#7fdc6a', 28, 1.6); sfx('revive');
    addFx('ring', player.x, player.y, 160, 0.6);
    return;
  }
  if (card('phoenix') && !player.phoenixUsed) {                        // Phoenix: op igen med fuldt liv og en ild-bølge
    player.phoenixUsed = true; player.hp = player.max; player.inv = 2.2; phoenixWave();
    return;
  }
  player.hp = 0; player.dead = true; dieT = 1.6;
  spray(player.x, player.y, 60, 0, -1, Math.PI, 340, 1.3);
  for (let i = 0; i < 5; i++) gib(player.x, player.y, i ? 'chunk' : 'head', rand(-200, 200), rand(-200, 200), 1.1, '#e0b48c');
  splat(player.x, player.y, 26);
  sfx('death'); shake(20);
}
// status fra verden 2/3: langsom (forbandelse, honning) og igler der suger liv indtil man dasher
function slowPlayer(sec) { player.slowT = Math.max(player.slowT, sec); }
function latchLeech() { player.leeches = Math.min(5, player.leeches + 1); sfx('squelch'); }
function tryDash() {
  if (player.dead || state !== 'play' || player.dashT > 0) return;
  if (player.dashCd > 0) {                                           // ekstra ladning (Double Dash)?
    if (player.extra <= 0) return;
    player.extra--; if (player.extraT <= 0) player.extraT = dashCdMax();
  }
  if (player.leeches) {                                               // dash ryster iglerne af
    for (let i = 0; i < player.leeches; i++) gib(player.x, player.y, 'chunk', rand(-220, 220), rand(-220, 220), 0.8, '#3a2a30');
    floatText(player.x, player.y - 34, 'SHAKEN OFF!', '#c8e0ff', 18); player.leeches = 0;
  }
  for (const m of mobs) if (m.type === 'fly' && !m.dead && Math.hypot(m.x - player.x, m.y - player.y) < 150) { m.dead = true; addFx('dust', m.x, m.y, 8, 0.3); }   // flue-sværmen rystes af
  let dx = player.mvx, dy = player.mvy;
  if (!dx && !dy) { dx = Math.cos(player.aim); dy = Math.sin(player.aim); }
  const d = Math.hypot(dx, dy) || 1;
  player.dvx = dx / d * 900; player.dvy = dy / d * 900;
  if (card('after')) spawnAfterimage(player.x, player.y);
  player.dashT = 0.18; if (player.dashCd <= 0) player.dashCd = dashCdMax(); player.dashHit = new Set();
  sfx('dash');
}
function updatePlayer(dt) {
  if (player.dead) return;
  if (player.inv > 0) player.inv -= dt;
  if (player.hurtT > 0) player.hurtT -= dt;
  if (player.dashCd > 0) player.dashCd -= dt;
  if (player.extra < maxExtraDash() && (player.extraT -= dt) <= 0) { player.extra++; player.extraT = dashCdMax(); }
  if (player.slowT > 0) player.slowT = Math.max(0, player.slowT - dt);
  if (player.leeches) poolDamage(3 * player.leeches * dt);
  player.mvx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  player.mvy = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  if (player.dashT > 0) {
    player.dashT -= dt;
    player.x += player.dvx * dt; player.y += player.dvy * dt;
    if (chance(dt * 60)) addFx('dust', player.x, player.y, 8, 0.3);
    if (card('dashhit')) for (const t of [...bosses, ...mobs]) {                // Shock Dash
      if (t.dead || player.dashHit.has(t) || Math.hypot(t.x - player.x, t.y - player.y) > t.r + player.r) continue;
      player.dashHit.add(t); hitBoss(t, 60 * card('dashhit'), player.x, player.y); addFx('spark', t.x, t.y, 6, 0.3, rand(-200, 200), rand(-200, 200));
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
  weaponTick(dt);                                                    // våbnet skyder (weapons.js)
}
// kan bossen rammes lige nu? (nedgravet, højt i luften eller et genfærd man skyder igennem → nej)
const bossTargetable = b => !b.dead && !b.under && !(b.air > 20) && b.decoy !== 'ghost';
// et angreb rammer noget: bosser har panser, spejl og lokkebosser; alt andet går direkte til dealDamage. Returnerer skaden.
function hitBoss(t, n, hx, hy, ang, fx = true) {
  n *= playerMul(t);                                                  // kortenes skade-faktor (Big Bullets, Glass Cannon, ...)
  if (!t.def) { dealDamage(t, n, hx, hy); if (fx) onHitEffects(t, n, hx, hy); return n; }
  if (t.dead || t.under || t.air > 20 || t.decoy === 'ghost') return 0;
  if (t.decoy === 'pop') { popDecoy(t); return 0; }
  if (t.mirror) {                                                     // sendes tilbage mod spilleren
    shot(hx, hy, (ang ?? Math.atan2(player.y - hy, player.x - hx) + Math.PI) + Math.PI + rand(-0.15, 0.15), 520, { dmg: 8, col: '#e8f4ff', r: 6 });
    addFx('spark', hx, hy, 6, 0.2); return 0;
  }
  if (t.armorFront && ang !== undefined && angDiff(ang, t.face + Math.PI) < Math.PI / 3) { n *= 0.5; addFx('spark', hx, hy, 5, 0.15); }
  n *= t.vuln || 1;
  addWound(t, hx, hy);
  dealDamage(t, n, hx, hy);
  if (fx) onHitEffects(t, n, hx, hy);
  return n;
}
// en lokkeboss forsvinder i en sky (tæller ikke som et drab)
function popDecoy(t) {
  t.dead = true; addFx('flash', t.x, t.y, t.r * 2, 0.25);
  for (let i = 0; i < 10; i++) addFx('dust', t.x + rand(-t.r, t.r), t.y + rand(-t.r, t.r), rand(10, 20), 0.5, rand(-60, 60), rand(-60, 60));
  sfx('splat');
}
// skade på en boss, et småmonster eller et æg
function dealDamage(t, n, hx, hy) {
  if (t.dead) return;
  if (t.stun > 0) n *= 1.5;                                           // svimmel boss tager ekstra skade
  if (t.def) {                                                        // en boss
    t.hp -= n; t.flash = 0.06; dmgDealt += n;
    if (up('hearts') && !t.decoy) heartRoll(t, n);                  // Heart Drops (butikken)
    if (card('leech')) { player.leechAcc += n * card('leech'); while (player.leechAcc >= 60) { player.leechAcc -= 60; player.hp = Math.min(player.max, player.hp + 1); } }
    if (t.hp <= 0) killBossUnit(t);
  } else if (t.hatch !== undefined) { t.hp -= n; if (t.hp <= 0) { t.dead = true; spray(t.x, t.y, 16, 0, -1, Math.PI, 180, 0.8, 120, '#a8b850'); splat(t.x, t.y, 10, 0.6, '#7a8a30'); sfx('squelch'); } }
  else { t.hp -= n; t.flash = 0.06; dmgDealt += n * 0.5; if (t.hp <= 0) killMob(t); }
}
function updatePBullets(dt) {
  for (const b of pbul) {
    if (b.dead) continue;
    const kind = b.kind || 'bullet';
    if (kind === 'axe') { updateAxe(b, dt); continue; }
    if (kind === 'orb') { updateOrb(b, dt); continue; }
    if (b.home) steerHome(b, dt);
    const x0 = b.x, y0 = b.y;
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.bounce > 0 && b.life > 0 && !inArena(b.x, b.y)) {             // Ricochet: prel af væggen
      if (b.x < AX0 || b.x > AX1) b.vx = -b.vx;
      if (b.y < AY0 || b.y > AY1) b.vy = -b.vy;
      b.x = clamp(b.x, AX0 + 1, AX1 - 1); b.y = clamp(b.y, AY0 + 1, AY1 - 1); b.bounce--; b.hit = [];
      addFx('spark', b.x, b.y, 4, 0.15);
    }
    if (b.life <= 0 || !inArena(b.x, b.y)) {
      if (kind === 'shell') { explodeShell(b); continue; }
      b.dead = true; addFx('spark', clamp(b.x, AX0, AX1), clamp(b.y, AY0, AY1), 4, 0.15, -b.vx * 0.1, -b.vy * 0.1); continue;
    }
    if (dronesBlock(b, b.dmg ?? bulletDmg())) { if (kind === 'shell') explodeShell(b); else b.dead = true; continue; }
    for (const t of [...bosses, ...mobs, ...eggs]) {
      if (t.dead || b.hit.includes(t) || (t.air > 20) || (t.def && !bossTargetable(t))) continue;
      const r = (t.r || 12) + 4 + 3 * (b.big || 0);
      const dx = b.x - x0, dy = b.y - y0, L = dx * dx + dy * dy;
      const k = L ? clamp(((t.x - x0) * dx + (t.y - y0) * dy) / L, 0, 1) : 0;
      if (Math.hypot(x0 + dx * k - t.x, y0 + dy * k - t.y) > r) continue;
      b.hit.push(t);
      if (kind === 'shell') { explodeShell(b); break; }                 // granaten springer ved første træf
      const crit = chance(critChance()), n = (b.dmg ?? bulletDmg()) * (b.mult || 1) * (crit ? 2 : 1);
      if (t.mirror) { hitBoss(t, n, b.x, b.y, Math.atan2(b.vy, b.vx)); b.dead = true; break; }
      const dealt = hitBoss(t, n, b.x, b.y, Math.atan2(b.vy, b.vx));
      if (b.dot && dealt > 0 && !t.dead) addAcid(t, b.dot);           // syre brænder videre
      if (kind === 'blob' && dealt > 0 && !b.spirit) player.hp = Math.min(player.max, player.hp + 1);   // igle-klatten heler 1
      spray(b.x, b.y, crit ? 8 : 4, b.vx, b.vy, 0.6, 220, 0.8, 80, t.def ? t.def.blood : null);
      if (crit) floatText(b.x, b.y - 16, `${Math.round(n)}!`, '#ffd860', 16, 0.6);
      if (card('boom')) splash(b.x, b.y, n * 0.35 * card('boom'), t);
      sfx('hit');
      if (b.pierce-- <= 0) { b.dead = true; break; }
    }
  }
  pbul = pbul.filter(b => !b.dead);
}
// droner der kredser om en boss stopper kugler (og mister selv liv)
function dronesBlock(pb, dmg = bulletDmg()) {
  for (const t of bosses) {
    if (t.dead || !t.drones) continue;
    for (const d of t.drones) {
      if (d.hp <= 0) continue;
      const dx = t.x + Math.cos(d.a) * t.droneR, dy = t.y + Math.sin(d.a) * t.droneR;
      if (Math.hypot(pb.x - dx, pb.y - dy) < 14) {
        d.hp -= dmg; addFx('spark', dx, dy, 6, 0.2); sfx('hit');
        if (d.hp <= 0) { spray(dx, dy, 10, 0, -1, Math.PI, 160, 0.6, 80, '#c8b040'); gib(dx, dy, 'chunk', rand(-120, 120), rand(-120, 120), 0.6, '#3a3010'); }
        return true;
      }
    }
  }
  return false;
}
function splash(x, y, n, skip) {
  addFx('flash', x, y, 40, 0.15);
  for (const t of [...bosses, ...mobs]) if (t !== skip && !t.dead && Math.hypot(t.x - x, t.y - y) < 60 + t.r) hitBoss(t, n, x, y);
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
  if (p.slowT > 0) { c.strokeStyle = 'rgba(120,220,140,0.6)'; c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, p.r + 4 + Math.sin(hudT * 8) * 2, 0, 6.29); c.stroke(); }
  for (let i = 0; i < p.leeches; i++) {
    const a = i * 1.26 + hudT * 0.8, lx = p.x + Math.cos(a) * 11, ly = p.y + Math.sin(a) * 11;
    c.fillStyle = '#2a1a22'; c.beginPath(); c.ellipse(lx, ly, 6, 3.5, a, 0, 6.29); c.fill();
    c.fillStyle = '#7a2030'; c.beginPath(); c.arc(lx + Math.cos(a) * 4, ly + Math.sin(a) * 4, 1.6, 0, 6.29); c.fill();
  }
  if (p.shield) { c.strokeStyle = 'rgba(232,224,200,0.7)'; c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, p.r + 8, 0, 6.29); c.stroke(); }
  c.globalAlpha = 1;
}

