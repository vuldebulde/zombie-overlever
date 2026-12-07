'use strict';
// ===== Rooftop Sniper – zombier (og civile der løber mod barrikaden) =====
// Alle mål går mod venstre. Hoved og krop er målt i "enheder" ved skala 1 (fødderne i 0,0 og op er negativ y).

const TYPES = {
  walker:   { hp: 100, speed: 34,  dps: 3,  pts: 10, size: 1,   head: [-4, -92, 11],  body: [-13, -80, 13, 0], skins: ['#7d8a5c', '#8a9466', '#6f7d55'], shirts: ['#4a4f5a', '#5a3d36', '#3e4a3a', '#6b6352'] },
  runner:   { hp: 70,  speed: 82,  dps: 3,  pts: 14, size: 1,   head: [-27, -89, 10], body: [-24, -78, 12, 0], skins: ['#8a9466', '#7d8a5c'], shirts: ['#7a2e2e', '#2e4a6a', '#555'] },
  helmet:   { hp: 160, speed: 30,  dps: 4,  pts: 18, size: 1,   head: [-4, -92, 11],  body: [-13, -80, 13, 0], skins: ['#7d8a5c'], shirts: ['#3b4a2e', '#2e3a46'], helmet: true },
  crawler:  { hp: 60,  speed: 22,  dps: 2,  pts: 16, size: 1,   head: [-38, -14, 10], body: [-30, -24, 30, 0], skins: ['#6f7d55', '#7d8a5c'], shirts: ['#4a4f5a', '#5a3d36'], crawl: true },
  bloater:  { hp: 120, speed: 24,  dps: 0,  pts: 20, size: 1.1, head: [-4, -96, 11],  body: [-21, -84, 21, 0], skins: ['#8f9a5a', '#9aa060'], shirts: ['#6b6352'], bloat: true },
  brute:    { hp: 1500, speed: 20, dps: 14, pts: 150, size: 1.75, head: [-6, -98, 12], body: [-20, -88, 20, 0], skins: ['#8a7a6c', '#7d7064'], shirts: ['#3a2a2a'], brute: true },
  civilian: { hp: 50,  speed: 130, dps: 0,  pts: 0,  size: 1,   head: [-12, -91, 10], body: [-14, -80, 11, 0], skins: ['#e0b48c', '#c8946a', '#8d5a3c', '#f0c8a0'], shirts: ['#e8c33a', '#3a8ad0', '#e05a9a', '#f0f0f0'], civ: true },
};
let zombies = [];

function spawnZombie(type, z = rand(0.05, 0.95), x = VW + rand(30, 90)) {
  const T = TYPES[type], hpMul = type === 'civilian' ? 1 : 1 + (wave - 1) * 0.06;
  const e = {
    type, T, x, z, hp: T.hp * hpMul, maxHp: T.hp * hpMul, speed: T.speed * rand(0.85, 1.15) * (1 + Math.min(0.5, (wave - 1) * 0.02)),
    walk: rand(0, 6.3), skin: pick(T.skins), shirt: pick(T.shirts), helmet: !!T.helmet, flash: 0, atkT: rand(0, 1),
    dead: false, dieT: 0, dir: 1, headless: false, neck: 0, groanT: rand(2, 8),
  };
  zombies.push(e);
  return e;
}

// hovedets og kroppens placering på skærmen (bruges både til at tegne og til at ramme)
function sizeOf(e) { return scaleAt(e.z) * e.T.size; }
function headOf(e) {
  const s = sizeOf(e), [hx, hy, hr] = e.T.head, bob = e.T.crawl ? 0 : Math.sin(e.walk * 2) * 1.5;
  return { x: e.x + hx * s, y: footY(e.z) + (hy + bob) * s, r: hr * s };
}
function bodyOf(e) {
  const s = sizeOf(e), [x0, y0, x1, y1] = e.T.body, fy = footY(e.z);
  return { x0: e.x + x0 * s, y0: fy + y0 * s, x1: e.x + x1 * s, y1: fy + y1 * s };
}

function updateZombies(dt) {
  for (const e of zombies) {
    if (e.dead) {
      e.dieT += dt;
      if (e.neck > 0 && goreOn()) {                              // blodet springer fra halsen efter et hovedskud
        e.neck -= dt;
        const s = sizeOf(e), fy = footY(e.z), k = Math.min(1, e.dieT / 0.5), a = k * Math.PI / 2 * e.dir;
        const nx = e.x + Math.sin(a) * 80 * s, ny = fy - Math.cos(a) * 80 * s;
        spray(nx, ny, fy, 3, Math.sin(a) * 1, -Math.cos(a), 0.4, 320 * s, s);
      }
      if (e.dieT > 0.6) { e.gone = true; bakeCorpse(e); }
      continue;
    }
    if (e.flash > 0) e.flash -= dt;
    const s = scaleAt(e.z), stopX = BARRIER_X + 16 * s * e.T.size;
    if (e.x > stopX) {
      e.x -= e.speed * s * dt;
      e.walk += dt * (e.T.crawl ? 4 : e.type === 'runner' || e.T.civ ? 13 : 6);
    } else if (e.T.civ) {                                          // en civil er nået i sikkerhed
      e.gone = true; saved++;
      barricade.hp = Math.min(barricade.max, barricade.hp + 5);
      floatText(e.x + 30, footY(e.z) - 90 * s, 'SAVED! +5', '#7fdc6a', 20);
      sfx('saved');
    } else if (e.T.bloat) {                                         // bloateren sprænger ved barrikaden
      killZombie(e, 'boom'); damageBarricade(18);              // eksplosionen kommer fra registerKill
    } else {
      e.walk += dt * 2;
      if ((e.atkT -= dt) <= 0) { e.atkT = 0.8; damageBarricade(e.T.dps * 0.8); sfx('thud'); shake(1 + e.T.size); }
    }
    if (!e.T.civ && (e.groanT -= dt) <= 0) { e.groanT = rand(4, 10); sfx('groan'); }
  }
  zombies = zombies.filter(e => !e.gone);
}

// liget tegnes ind i blod-billedet, så det bliver liggende uden at koste noget
function bakeCorpse(e) {
  if (e.burst) return;
  dec.save(); dec.globalAlpha = 0.85;
  drawZombie(dec, e, 1);
  dec.restore();
  if (goreOn()) splat(e.x + e.dir * 40 * sizeOf(e), footY(e.z), 14 * sizeOf(e), 0.8);
}

function damageZombie(e, dmg, head, hx, hy) {
  if (e.dead) return false;
  e.hp -= dmg; e.flash = 0.08;
  const s = sizeOf(e), fy = footY(e.z);
  spray(hx, hy, fy, head ? 14 : 9, 1, -0.3, 0.9, 260 * s, s);
  if (e.hp <= 0) { killZombie(e, head ? 'head' : 'body'); return true; }
  return false;
}
function killZombie(e, how) {
  if (e.dead) return;
  e.dead = true; e.dieT = 0; e.dir = how === 'head' ? 1 : chance(0.5) ? 1 : -1;
  const s = sizeOf(e), fy = footY(e.z), h = headOf(e);
  if (e.T.civ) { civShot++; }
  else { kills++; registerKill(e, how); }
  if (how === 'head') {                                          // hovedet sprænger
    e.headless = true; e.neck = 0.7;
    spray(h.x, h.y, fy, 50, 1, -0.6, 1.4, 420 * s, s * 1.2);
    for (let i = 0; i < 4; i++) gib(h.x, h.y, fy, s, i === 0 ? 'skull' : 'chunk', rand(40, 200), -100);
    splat(h.x + 60 * s, fy, 18 * s);
  } else if (how === 'boom') {                                   // sprængt i stumper
    e.burst = true; e.gone = true;
    spray(e.x, fy - 50 * s, fy, 90, 0, -1, 3.1, 520 * s, s * 1.3);
    for (let i = 0; i < 9; i++) gib(e.x, fy - 50 * s, fy, s, i < 2 ? 'limb' : i === 2 ? 'skull' : 'chunk', rand(-200, 200), -150);
    splat(e.x, fy, 30 * s);
  } else {
    spray(h.x, h.y + 30 * s, fy, 22, 1, -0.2, 1, 260 * s, s);
  }
}

// ---------- tegning ----------
function drawZombie(c, e, dieK = null) {
  const s = sizeOf(e), fy = footY(e.z), T = e.T;
  const k = dieK ?? (e.dead ? Math.min(1, e.dieT / 0.5) : 0);
  c.save();
  c.translate(e.x, fy);
  if (k > 0) c.rotate((1 - Math.pow(1 - k, 2)) * Math.PI / 2 * e.dir);
  c.scale(s, s);
  if (k === 0) { c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(0, 0, T.crawl ? 40 : 20, 5, 0, 0, 6.3); c.fill(); }
  const skin = e.flash > 0 ? '#fff' : e.skin, shirt = e.flash > 0 ? '#fff' : e.shirt;
  const sw = Math.sin(e.walk) * (T.civ ? 0.8 : 0.5);
  if (T.crawl) {
    c.fillStyle = shirt; rrect(c, -30, -22, 56, 18, 8); c.fill();
    c.fillStyle = '#3a2a22'; c.fillRect(22, -16, 14, 8);                     // revet af ved hoften
    c.fillStyle = '#8a0000'; c.beginPath(); c.arc(30, -12, 6, 0, 6.3); c.fill();
    c.strokeStyle = skin; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-24, -14); c.lineTo(-46 + sw * 10, 0); c.moveTo(-14, -14); c.lineTo(-34 - sw * 10, 0); c.stroke();
    if (!e.headless) drawHead(c, e, -38, -14, 10, skin);
    c.restore(); return;
  }
  const lean = e.type === 'runner' ? -0.28 : T.civ ? -0.12 : 0;
  c.save(); c.rotate(lean);                       // kroppen læner – hovedet tegnes bagefter præcis hvor det kan rammes
  // ben
  c.strokeStyle = T.civ ? '#2c3a5a' : '#33302c'; c.lineWidth = T.brute ? 11 : 8; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-3, -36); c.lineTo(-3 + Math.sin(sw) * 22, 0); c.moveTo(4, -36); c.lineTo(4 - Math.sin(sw) * 22, 0); c.stroke();
  // krop
  const tw = T.bloat ? 21 : T.brute ? 20 : 12;
  c.fillStyle = shirt; rrect(c, -tw, -82, tw * 2, 48, 9); c.fill();
  if (T.bloat) { c.fillStyle = e.flash > 0 ? '#fff' : '#a0aa5a'; c.beginPath(); c.ellipse(-6, -50, 20, 18, 0, 0, 6.3); c.fill(); c.fillStyle = 'rgba(80,120,20,0.6)'; c.beginPath(); c.arc(-12, -54, 4, 0, 6.3); c.arc(-2, -44, 3, 0, 6.3); c.fill(); }
  if (!T.civ && !T.bloat) { c.fillStyle = '#7a0a0a'; c.fillRect(-tw + 4, -70, 6, 10); c.fillRect(2, -58, 8, 5); }     // blodpletter
  // arme: zombier rækker frem, civile vifter
  c.strokeStyle = skin; c.lineWidth = T.brute ? 11 : 7;
  c.beginPath();
  if (T.civ) { c.moveTo(-2, -76); c.lineTo(-18 + sw * 16, -98); c.moveTo(4, -76); c.lineTo(20 - sw * 16, -96); }
  else if (e.type === 'runner') { c.moveTo(-2, -74); c.lineTo(10 + sw * 14, -46); c.moveTo(4, -74); c.lineTo(16 - sw * 14, -50); }
  else { c.moveTo(-4, -74); c.lineTo(-36, -70 + sw * 4); c.moveTo(4, -72); c.lineTo(-30, -64 - sw * 4); }
  c.stroke();
  if (e.headless) { c.fillStyle = '#7a0000'; c.beginPath(); c.ellipse(-3, -84, 7, 4, 0, 0, 6.3); c.fill(); }
  c.restore();
  if (!e.headless) drawHead(c, e, T.head[0], T.head[1] + Math.sin(e.walk * 2) * 1.5, T.head[2], skin);   // samme vip som i headOf
  c.restore();
}
function drawHead(c, e, hx, hy, r, skin) {
  c.fillStyle = skin; c.beginPath(); c.arc(hx, hy, r, 0, 6.3); c.fill();
  if (e.T.civ) {
    c.fillStyle = '#2a1a10'; c.beginPath(); c.arc(hx + 2, hy - 3, r * 0.95, Math.PI * 1.05, Math.PI * 2.1); c.fill();
    c.fillStyle = '#111'; c.fillRect(hx - r * 0.6, hy - 1, 2.2, 2.2);
    return;
  }
  c.fillStyle = e.T.brute ? '#ff2a10' : '#ffe14a'; c.beginPath(); c.arc(hx - r * 0.55, hy - 2, e.T.brute ? 2.6 : 2, 0, 6.3); c.fill();
  c.fillStyle = '#3a1010'; c.fillRect(hx - r * 0.9, hy + r * 0.35, r * 0.7, 3);                       // mund
  if (e.helmet) { c.fillStyle = '#4b5440'; c.beginPath(); c.arc(hx, hy - 1, r + 2.5, Math.PI, Math.PI * 2); c.fill(); c.fillRect(hx - r - 3, hy - 2, r * 2 + 6, 3); }
}
