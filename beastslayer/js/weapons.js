'use strict';
// ===== Beast Slayer – våben: 10 måder at skyde på (vælges før runden, låses op ved at dræbe bosser) =====
// Alle våben regner skaden ud fra baseDmg() og fireRate(), så butikken og kortene hjælper dem alle lige meget.
// Balance: uden kort giver hvert våben ±20 % af riflens skade pr. sekund mod en boss der står stille
// (Leech Launcher og Void Staff ligger lavere – de giver liv / trækker småmonstre ind i stedet).
// Kun venstre museknap: "hold"-våben (stråle, bue) bruger knappen holdt nede.

const baseDmg = () => 10 * (1 + 0.1 * up('power')) * (1 + 0.2 * card('dmg')) * mightK();   // som bulletDmg() uden multi-faktoren
const rateK = () => 7 / fireRate();                                   // 1 ved normal skudhastighed – mindre når man skyder hurtigere
const multiK = () => card('multi') ? 0.75 : 1;
let pbeam = { on: false, len: 0, ramp: 0 }, bowDraw = 0, bowReload = 0;

const WEAPONS = [
  { id: 'rifle', name: 'HUNTER RIFLE', icon: '🔫', desc: 'Fast, reliable shots', unlock: null, tags: ['proj'], tick: rifleTick },
  { id: 'scatter', name: 'SCATTERGUN', icon: '💥', desc: '6 pellets per shot – short range, slow', unlock: 'butcher', tags: ['proj'], tick: scatterTick },
  { id: 'acid', name: 'ACID SPRAYER', icon: '🧪', desc: 'Short acid stream – acid keeps burning and stacks', unlock: 'brood', tags: ['proj'], tick: acidTick },
  { id: 'beam', name: 'EYE BEAM', icon: '👁️', desc: 'Hold for a beam to the wall – it burns hotter the longer it stays on', unlock: 'eye', tags: ['beam'], tick: beamTick },
  { id: 'bow', name: 'BONE BOW', icon: '🏹', desc: 'Hold to draw, let go to fire – a full draw pierces everything', unlock: 'hounds', tags: ['proj', 'charge'], tick: bowTick },
  { id: 'cannon', name: 'TITAN CANNON', icon: '💣', desc: 'Slow, heavy shells with a big explosion', unlock: 'titan', tags: ['lob'], tick: cannonTick },
  { id: 'leechgun', name: 'LEECH LAUNCHER', icon: '🩸', desc: 'Slow seeking blobs – every hit heals 1', unlock: 'leech', tags: ['proj', 'homing'], tick: leechgunTick },
  { id: 'hive', name: 'HIVE GUN', icon: '🐝', desc: 'Bees that find the nearest target by themselves', unlock: 'hive', tags: ['proj', 'homing'], tick: hiveTick },
  { id: 'axe', name: 'CHAIN AXE', icon: '🪓', desc: 'A spinning axe that flies out and back – hits both ways', unlock: 'exec', tags: ['proj'], tick: axeTick },
  { id: 'void', name: 'VOID STAFF', icon: '🌑', desc: 'A slow black orb that drags small monsters in and hurts everything near it', unlock: 'abyss', tags: ['proj'], tick: voidTick },
];
const WEAPON_BY_ID = Object.fromEntries(WEAPONS.map(w => [w.id, w]));
let weapon = WEAPONS[0];

const isUnlocked = id => { const w = WEAPON_BY_ID[id]; return !!w && (!w.unlock || slain.has(w.unlock)); };
function selectWeapon(id) {
  if (!isUnlocked(id)) return false;
  weapon = WEAPON_BY_ID[id]; resetWeaponState();
  try { localStorage.setItem('bs_weapon', id); } catch (e) {}
  return true;
}
function loadWeapon() {
  let id = null;
  try { id = localStorage.getItem('bs_weapon'); } catch (e) { id = null; }
  weapon = isUnlocked(id) ? WEAPON_BY_ID[id] : WEAPONS[0];           // ukendt eller låst → riflen
}
function resetWeaponState() { pbeam = { on: false, len: 0, ramp: 0 }; bowDraw = 0; bowReload = 0; player.fireT = 0; }

// ---------- affyring ----------
function weaponTick(dt) {
  if (player.fireT > 0) player.fireT -= dt;
  weapon.tick(dt);
}
let overNow = 1;                                                      // Overcharge: dette skud gør ×4
function countShot() { player.shots++; const every = card('over') >= 2 ? 6 : 8; overNow = card('over') && player.shots % every === 0 ? 4 : 1; }
function ready(interval) {                                             // klar til næste skud? (samme takt som den gamle rifle)
  if (!mouse.down || player.fireT > 0) return false;
  player.fireT += interval; if (player.fireT < 0) player.fireT = 0;
  countShot();
  return true;
}
function pushPB(o) {
  pbul.push(Object.assign({ kind: 'bullet', life: 1.2, pierce: 0, hit: [], dead: false }, o));
  if (pbul.length > 400) pbul.splice(0, pbul.length - 400);           // loft: de ældste forsvinder
}
const PROJ_KINDS = ['bullet', 'pellet', 'acid', 'arrow', 'blob', 'bee'];   // "rigtige kugler" – de kort med needs 'proj' virker på
function fireAt(kind, a, speed, o = {}, twin = true) {
  const proj = PROJ_KINDS.includes(kind), extra = {};
  if (proj) {
    speed *= 1 + 0.3 * card('velocity');
    if (card('homing')) extra.home = Math.max(o.home || 0, 2.5 * card('homing'));
    extra.bounce = card('ricochet'); extra.big = card('big');
  }
  if (overNow > 1 && kind !== 'orb') extra.mult = overNow;
  pushPB(Object.assign({ kind, x: player.x + Math.cos(a) * 18, y: player.y + Math.sin(a) * 18, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed }, o, extra));
  if (twin && card('twin') && proj) fireAt(kind, a + Math.PI, speed / (1 + 0.3 * card('velocity')), o, false);   // Twin Gun: også bagud
}
const fan = (i, n, step) => (i - (n - 1) / 2) * step;
const muzzle = (d = 20) => addFx('muzzle', player.x + Math.cos(player.aim) * d, player.y + Math.sin(player.aim) * d, 6, 0.05);

function rifleTick() {
  if (!ready(1 / fireRate())) return;
  const n = 1 + card('multi');
  for (let i = 0; i < n; i++) fireAt('bullet', player.aim + fan(i, n, 0.12) + rand(-0.025, 0.025), 950, { pierce: card('pierce') });
  muzzle(); sfx('shoot');
}
function scatterTick() {
  if (!ready(rateK() / 1.96)) return;
  const n = 6 + 2 * card('multi'), d = baseDmg() * 0.62 * multiK();
  for (let i = 0; i < n; i++) fireAt('pellet', player.aim + fan(i, n, 0.3 / (n - 1)) + rand(-0.03, 0.03), rand(860, 940), { life: 0.42, pierce: card('pierce'), dmg: d });
  muzzle(24); sfx('shotgun'); shake(2);
}
function acidTick() {
  if (!ready(rateK() / 11.2)) return;
  const n = 1 + card('multi'), m = multiK();
  for (let i = 0; i < n; i++) fireAt('acid', player.aim + fan(i, n, 0.15) + rand(-0.08, 0.08), 600, { life: 0.55, pierce: card('pierce'), dmg: baseDmg() * 0.25 * m, dot: baseDmg() * 0.225 * m * (1 + critChance()) });
  sfx('spray');
}
function beamTick(dt) {                                                // hold: en stråle helt ud til væggen
  pbeam.on = mouse.down && !player.dead;
  if (!pbeam.on) { pbeam.ramp = Math.max(0, pbeam.ramp - dt * 3); return; }
  const a = player.aim, c = Math.cos(a), s = Math.sin(a), x0 = player.x + c * 18, y0 = player.y + s * 18;
  let len = rayToWall(x0, y0, a), drone = null, owner = null;
  for (const t of bosses) if (!t.dead && t.drones) for (const d of t.drones) {          // droner stopper strålen
    if (d.hp <= 0) continue;
    const dx = t.x + Math.cos(d.a) * t.droneR - x0, dy = t.y + Math.sin(d.a) * t.droneR - y0, along = dx * c + dy * s;
    if (along > 0 && along < len && Math.abs(-dx * s + dy * c) < 14) { len = along; drone = d; owner = t; }
  }
  pbeam.len = len;
  const n = baseDmg() * fireRate() * 0.68 * (1 + critChance()) * (0.6 + Math.min(1, pbeam.ramp / 1.5)) * dt;
  let hit = false;
  if (drone) { hit = true; drone.hp -= n; if (drone.hp <= 0) { const dx = owner.x + Math.cos(drone.a) * owner.droneR, dy = owner.y + Math.sin(drone.a) * owner.droneR; spray(dx, dy, 10, 0, -1, Math.PI, 160, 0.6, 80, '#c8b040'); } }
  for (const t of [...bosses, ...mobs, ...eggs]) {
    if (t.dead || (t.def && !bossTargetable(t))) continue;
    const r = t.r || 12, dx = t.x - x0, dy = t.y - y0, along = dx * c + dy * s;
    if (along < -r || along > len + r || Math.abs(-dx * s + dy * c) > r + 6) continue;
    hit = true; tickDamage(t, n, t.x - c * r * 0.8, t.y - s * r * 0.8, a, true);
    if (chance(dt * 12)) spray(t.x - c * r, t.y - s * r, 2, -c, -s, 0.8, 160, 0.6, 60, t.def ? t.def.blood : null);
  }
  pbeam.ramp = hit ? pbeam.ramp + dt : Math.max(0, pbeam.ramp - dt * 3);
  sfx('beam');
}
function bowTick(dt) {                                                 // hold for at spænde; slip (eller fuld spænding) = pil
  const F = 0.8 * rateK();
  if (bowReload > 0) { bowReload -= dt; bowDraw = 0; return; }
  if (mouse.down && !player.dead) { bowDraw += dt; if (bowDraw >= F) fireArrow(1); }
  else if (bowDraw > 0) fireArrow(Math.min(1, bowDraw / F));
}
function fireArrow(q) {                                                // fuld spænding = 3× skaden af et hurtigt tryk
  countShot();
  const n = 1 + card('multi'), d = baseDmg() * 2.92 * (1 + 2 * q) * multiK();
  for (let i = 0; i < n; i++) fireAt('arrow', player.aim + fan(i, n, 0.1), 900 + 500 * q, { life: 1.4, pierce: q >= 1 ? 99 : card('pierce'), dmg: d });
  bowDraw = 0; bowReload = 0.45 * rateK(); sfx('bow');
}
function cannonTick() {
  if (!ready(rateK() * 1.0)) return;
  const n = 1 + card('multi'), dist = clamp(Math.hypot(mouse.x - player.x, mouse.y - player.y), 80, 620);
  for (let i = 0; i < n; i++) fireAt('shell', player.aim + fan(i, n, 0.14), 560, { life: dist / 560, dmg: baseDmg() * 6.2 * multiK(), boomR: 90 });
  muzzle(26); sfx('cannon'); shake(4);
}
function leechgunTick() {
  if (!ready(rateK() / 4)) return;
  const n = 1 + card('multi');
  for (let i = 0; i < n; i++) fireAt('blob', player.aim + fan(i, n, 0.2) + rand(-0.05, 0.05), 380, { life: 2.2, dmg: baseDmg() * 1.1 * multiK(), home: 3 });
  sfx('squelch');
}
function hiveTick() {
  if (!ready(rateK() / 5)) return;
  const n = 1 + card('multi');
  for (let i = 0; i < n; i++) fireAt('bee', player.aim + rand(-0.5, 0.5), 520, { life: 2.5, dmg: baseDmg() * 1.4 * multiK(), home: 6 });
  sfx('bee');
}
function axeTick() {
  if (pbul.filter(b => b.kind === 'axe').length >= 3 + card('multi')) return;
  if (!ready(rateK() * 0.55)) return;
  const n = 1 + card('multi');
  for (let i = 0; i < n; i++) fireAt('axe', player.aim + fan(i, n, 0.25), 700, { life: 4, dmg: baseDmg() * 1.92 * multiK(), range: 420, dist: 0, back: false, spin: 0 });
  sfx('swing');
}
function voidTick() {
  if (!ready(rateK() * 1.2)) return;
  fireAt('orb', player.aim, 220, { life: 2.6, dmg: baseDmg() * 4, auraR: 110 });   // dmg = skade pr. sekund i auraen
  sfx('void');
}

// ---------- skade over tid (stråle, syre, tomrum): som hitBoss, men uden et sår for hver frame ----------
function tickDamage(t, n, hx, hy, ang, fx = false) {
  n *= playerMul(t);
  if (fx && chance(Math.min(1, n / baseDmg()))) onHitEffects(t, n, hx, hy);   // ild/gift/kædelyn i forhold til skaden
  if (!t.def) { dealDamage(t, n, hx, hy); return; }
  if (!bossTargetable(t)) return;
  if (t.decoy === 'pop') { popDecoy(t); return; }
  if (t.mirror) {                                                      // spejlet sender lidt tilbage
    t.mirrorAcc = (t.mirrorAcc || 0) + n;
    if (t.mirrorAcc >= 8) { t.mirrorAcc = 0; shot(hx, hy, Math.atan2(player.y - hy, player.x - hx) + rand(-0.15, 0.15), 520, { dmg: 8, col: '#e8f4ff', r: 6 }); }
    return;
  }
  if (t.armorFront && ang !== undefined && angDiff(ang, t.face + Math.PI) < Math.PI / 3) n *= 0.5;
  n *= t.vuln || 1;
  if (chance(0.04)) addWound(t, hx, hy);
  dealDamage(t, n, hx, hy);
}
function addAcid(t, dps) {                                             // syre-stak: brænder i 2 s (højst 60 stakke)
  if (!t.acid) t.acid = [];
  if (t.acid.length >= 60) { t.acid.sort((a, b) => a.t - b.t); t.acid.shift(); }
  t.acid.push({ dps, t: 2 });
}
function updateAcid(dt) {
  for (const t of [...bosses, ...mobs]) {
    if (t.dead || !t.acid || !t.acid.length) continue;
    let n = 0;
    for (const s of t.acid) { n += s.dps * Math.min(dt, s.t); s.t -= dt; }
    t.acid = t.acid.filter(s => s.t > 0);
    if (n > 0) tickDamage(t, n, t.x + rand(-t.r, t.r) * 0.5, t.y + rand(-t.r, t.r) * 0.5);
    if (chance(dt * 6)) addFx('acid', t.x + rand(-t.r, t.r) * 0.6, t.y + rand(-t.r, t.r) * 0.6, rand(4, 7), 0.5);
  }
}

// ---------- kuglerne flyver ----------
function homeTarget(b) {                                               // nærmeste mål der kan rammes
  let best = null, bd = 1e9;
  for (const t of [...bosses, ...mobs, ...eggs]) {
    if (t.dead || (t.def && !bossTargetable(t))) continue;
    const d = Math.hypot(t.x - b.x, t.y - b.y); if (d < bd) { bd = d; best = t; }
  }
  return best;
}
function steerHome(b, dt) {
  const t = homeTarget(b); if (!t) return;
  const sp = Math.hypot(b.vx, b.vy), a = Math.atan2(b.vy, b.vx);
  let d = Math.atan2(t.y - b.y, t.x - b.x) - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  const na = a + clamp(d, -b.home * dt, b.home * dt); b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
}
function explodeShell(b) {
  b.dead = true;
  const crit = chance(critChance()), n = b.dmg * (b.mult || 1) * (crit ? 2 : 1);
  addFx('flash', b.x, b.y, b.boomR * 1.6, 0.25); addFx('ring', b.x, b.y, b.boomR * 2, 0.4);
  for (let i = 0; i < 8; i++) addFx('dust', b.x + rand(-40, 40), b.y + rand(-40, 40), rand(14, 24), 0.6, rand(-90, 90), rand(-90, 90));
  shake(5); sfx('boom');
  for (const t of [...bosses, ...mobs, ...eggs]) if (!t.dead && Math.hypot(t.x - b.x, t.y - b.y) < b.boomR + (t.r || 12)) hitBoss(t, n, b.x, b.y);
  if (crit) floatText(b.x, b.y - 20, `${Math.round(n)}!`, '#ffd860', 18, 0.7);
}
function updateAxe(b, dt) {                                            // ud til rækkevidden (eller væggen), så hjem til spilleren
  b.spin += dt * 20; b.life -= dt;
  if (!b.back) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.dist += Math.hypot(b.vx, b.vy) * dt;
    if (b.dist >= b.range || !inArena(b.x, b.y, 10)) { b.back = true; b.hit = []; }
  } else {
    const dx = player.x - b.x, dy = player.y - b.y, d = Math.hypot(dx, dy);
    if (d < 24 || player.dead || b.life <= 0) { b.caught = !player.dead && d < 24; b.dead = true; return; }
    b.vx = dx / d * 760; b.vy = dy / d * 760; b.x += b.vx * dt; b.y += b.vy * dt;
  }
  dronesBlock(b, b.dmg);
  for (const t of [...bosses, ...mobs, ...eggs]) {
    if (t.dead || b.hit.includes(t) || (t.def && !bossTargetable(t))) continue;
    if (Math.hypot(t.x - b.x, t.y - b.y) > (t.r || 12) + 18) continue;
    b.hit.push(t);
    const crit = chance(critChance()), n = b.dmg * (b.mult || 1) * (crit ? 2 : 1);
    hitBoss(t, n, b.x, b.y, Math.atan2(b.vy, b.vx));
    spray(b.x, b.y, crit ? 10 : 6, b.vx, b.vy, 0.8, 240, 0.9, 90, t.def ? t.def.blood : null); sfx('hit');
    if (crit) floatText(b.x, b.y - 16, `${Math.round(n)}!`, '#ffd860', 16, 0.6);
  }
}
function updateOrb(b, dt) {                                            // trækker småmonstre ind og skader alt omkring sig
  b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
  if (b.life <= 0 || !inArena(b.x, b.y)) { orbBurst(b); return; }
  for (const m of mobs) {
    const d = Math.hypot(m.x - b.x, m.y - b.y);
    if (!m.dead && d < 220 && d > 4) { const k = Math.min(d, 160 * dt); m.x += (b.x - m.x) / d * k; m.y += (b.y - m.y) / d * k; }
  }
  const n = b.dmg * dt * (1 + critChance());
  for (const t of [...bosses, ...mobs, ...eggs]) if (!t.dead && Math.hypot(t.x - b.x, t.y - b.y) < b.auraR + (t.r || 12)) tickDamage(t, n, t.x, t.y, undefined, true);
}
function orbBurst(b) {
  b.dead = true; addFx('ring', b.x, b.y, b.auraR * 2, 0.35); addFx('flash', b.x, b.y, b.auraR, 0.2); sfx('void');
  for (const t of [...bosses, ...mobs, ...eggs]) if (!t.dead && Math.hypot(t.x - b.x, t.y - b.y) < b.auraR + (t.r || 12)) hitBoss(t, baseDmg() * 2, b.x, b.y);
}

// ---------- tegning ----------
function drawWeaponFx(c) {
  if (pbeam.on && !player.dead) {                                      // strålen
    const a = player.aim, x0 = player.x + Math.cos(a) * 18, y0 = player.y + Math.sin(a) * 18, x1 = x0 + Math.cos(a) * pbeam.len, y1 = y0 + Math.sin(a) * pbeam.len;
    const k = Math.min(1, pbeam.ramp / 1.5), fl = Math.sin(hudT * 40) * 1.5;
    c.lineCap = 'round';
    c.strokeStyle = `rgba(255,${(80 + 120 * (1 - k)) | 0},60,0.35)`; c.lineWidth = 12 + 8 * k + fl; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    c.strokeStyle = '#fff4d0'; c.lineWidth = 3 + 2 * k; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    c.fillStyle = 'rgba(255,200,120,0.5)'; c.beginPath(); c.arc(x1, y1, 8 + 6 * k, 0, 6.29); c.fill();
  }
  if (weapon.id === 'bow' && bowDraw > 0 && !player.dead) {           // hvor meget buen er spændt
    const k = Math.min(1, bowDraw / (0.8 * rateK()));
    c.strokeStyle = k >= 1 ? '#ffd860' : '#e8e0c8'; c.lineWidth = 3; c.beginPath(); c.arc(player.x, player.y, player.r + 10, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); c.stroke();
  }
}
function drawPBullets(c) {
  c.strokeStyle = '#ffe9a0'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath();      // riflens kugler (som før)
  for (const b of pbul) if (!b.kind || b.kind === 'bullet') { c.moveTo(b.x, b.y); c.lineTo(b.x - b.vx * 0.014, b.y - b.vy * 0.014); }
  c.stroke();
  c.strokeStyle = '#ffb060'; c.lineWidth = 2.5; c.beginPath();
  for (const b of pbul) if (b.kind === 'pellet') { c.moveTo(b.x, b.y); c.lineTo(b.x - b.vx * 0.01, b.y - b.vy * 0.01); }
  c.stroke();
  for (const b of pbul) {
    const k = b.kind;
    if (!k || k === 'bullet' || k === 'pellet') continue;
    if (k === 'acid') { c.fillStyle = 'rgba(150,230,60,0.5)'; c.beginPath(); c.arc(b.x, b.y, 7, 0, 6.29); c.fill(); c.fillStyle = '#c8ff70'; c.beginPath(); c.arc(b.x, b.y, 3.5, 0, 6.29); c.fill(); }
    else if (k === 'arrow') {
      const a = Math.atan2(b.vy, b.vx); c.save(); c.translate(b.x, b.y); c.rotate(a);
      c.strokeStyle = '#e8e0c8'; c.lineWidth = 3; c.beginPath(); c.moveTo(-26, 0); c.lineTo(4, 0); c.stroke();
      c.fillStyle = '#f4ecd8'; c.beginPath(); c.moveTo(10, 0); c.lineTo(0, -5); c.lineTo(0, 5); c.fill();
      c.strokeStyle = '#c84030'; c.lineWidth = 2; c.beginPath(); c.moveTo(-26, -4); c.lineTo(-20, 0); c.lineTo(-26, 4); c.stroke(); c.restore();
    } else if (k === 'shell') { c.fillStyle = '#2a2420'; c.beginPath(); c.arc(b.x, b.y, 8, 0, 6.29); c.fill(); c.fillStyle = '#ffb040'; c.beginPath(); c.arc(b.x - b.vx * 0.012, b.y - b.vy * 0.012, 3, 0, 6.29); c.fill(); }
    else if (k === 'blob') { c.fillStyle = b.spirit ? 'rgba(120,255,170,0.4)' : 'rgba(200,30,60,0.45)'; c.beginPath(); c.arc(b.x, b.y, b.spirit ? 7 : 10, 0, 6.29); c.fill(); c.fillStyle = b.spirit ? '#c8ffe0' : '#e04060'; c.beginPath(); c.arc(b.x, b.y, 5.5, 0, 6.29); c.fill(); }
    else if (k === 'bee') {
      c.fillStyle = 'rgba(230,240,255,0.5)'; c.beginPath(); c.ellipse(b.x, b.y - 4, 4, 2.5, 0, 0, 6.29); c.fill();
      c.fillStyle = '#e8b820'; c.beginPath(); c.ellipse(b.x, b.y, 5, 3.5, Math.atan2(b.vy, b.vx), 0, 6.29); c.fill();
      c.fillStyle = '#2a2010'; c.beginPath(); c.arc(b.x, b.y, 1.6, 0, 6.29); c.fill();
    } else if (k === 'axe') {
      c.save(); c.translate(b.x, b.y); c.rotate(b.spin);
      c.strokeStyle = '#6a4a28'; c.lineWidth = 4; c.beginPath(); c.moveTo(-14, 0); c.lineTo(14, 0); c.stroke();
      c.fillStyle = '#d0d8e0'; c.beginPath(); c.moveTo(8, -3); c.quadraticCurveTo(24, -15, 21, 0); c.quadraticCurveTo(24, 15, 8, 3); c.fill(); c.restore();
    } else if (k === 'orb') {
      c.fillStyle = 'rgba(110,40,200,0.12)'; c.beginPath(); c.arc(b.x, b.y, b.auraR, 0, 6.29); c.fill();
      c.strokeStyle = 'rgba(160,90,255,0.35)'; c.lineWidth = 2; c.beginPath(); c.arc(b.x, b.y, b.auraR * (0.6 + ((hudT * 1.5) % 0.4)), 0, 6.29); c.stroke();
      c.fillStyle = '#05000a'; c.beginPath(); c.arc(b.x, b.y, 13, 0, 6.29); c.fill();
      c.strokeStyle = '#a060ff'; c.lineWidth = 2; c.beginPath(); c.arc(b.x, b.y, 13, 0, 6.29); c.stroke();
    }
  }
}

// ---------- våben-skærmen ----------
function weaponsHtml() {
  return `<div class="shop-grid">${WEAPONS.map(w => {
    const open = isUnlocked(w.id), on = w === weapon;
    return `<button class="shop-item${open ? '' : ' locked'}${on ? ' eq' : ''}" data-weapon="${w.id}">
      <span class="shop-ic">${w.icon}</span>
      <span class="shop-txt"><b>${w.name}</b><span class="shop-desc">${w.desc}</span></span>
      <span class="shop-pips">${on ? 'EQUIPPED' : ''}</span>
      <span class="shop-price">${open ? (on ? '✔' : 'SELECT') : `🔒 Slay ${BOSS_BY_ID[w.unlock].name}`}</span>
    </button>`;
  }).join('')}</div>`;
}
function showWeapons() {
  const el = document.getElementById('weaponList');
  el.innerHTML = weaponsHtml();
  el.onclick = e => {
    const b = e.target && e.target.closest ? e.target.closest('[data-weapon]') : null;
    if (!b) return;
    if (selectWeapon(b.dataset.weapon)) tone(500, 1100, 0.15, 0.25, 'triangle'); else tone(220, 90, 0.2, 0.2, 'sawtooth');
    el.innerHTML = weaponsHtml();
  };
  const wp = document.getElementById('worldPick');                     // Shortcut: vælg start-verden
  wp.innerHTML = worldsHtml();
  wp.onclick = e => {
    const b = e.target && e.target.closest ? e.target.closest('[data-world]') : null;
    if (!b) return;
    if (selectStartWorld(+b.dataset.world)) tone(500, 1100, 0.15, 0.25, 'triangle'); else tone(220, 90, 0.2, 0.2, 'sawtooth');
    wp.innerHTML = worldsHtml();
  };
  show('weapons');
}
