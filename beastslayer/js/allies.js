'use strict';
// ===== Beast Slayer – hjælpere: kranier der kredser om dig, en åndeulv, en lille ånd (butikken), kædelyn,
// efterbilleder der eksploderer, Phoenix-bølgen og hjerter man kan samle op (Heart Drops i butikken) =====
let allies = [], zaps = [], afterimages = [], allyT = 0, hearts = [], heartAcc = 0;

function clearAllies() { allies = []; zaps = []; afterimages = []; hearts = []; heartAcc = 0; }

// Heart Drops: for hver 2× grundskade bossen tager, er der 2 % chance pr. trin for et hjerte (højst 4 på gulvet)
function heartRoll(t, n) {
  heartAcc += n;
  const step = 2 * baseDmg();
  while (heartAcc >= step) { heartAcc -= step; if (chance(0.02 * up('hearts'))) dropHeart(t.x, t.y); }
}
function dropHeart(x, y) {
  if (hearts.length >= 4) return;
  const a = rand(0, Math.PI * 2), v = rand(140, 240);
  hearts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 10 });
  sfx('heartdrop');
}
function updateHearts(dt) {
  for (const h of hearts) {
    h.x += h.vx * dt; h.y += h.vy * dt; h.vx *= Math.max(0, 1 - 4 * dt); h.vy *= Math.max(0, 1 - 4 * dt);
    h.x = clamp(h.x, AX0 + 20, AX1 - 20); h.y = clamp(h.y, AY0 + 20, AY1 - 20);
    h.t -= dt;
    if (!player.dead && Math.hypot(player.x - h.x, player.y - h.y) < player.r + 16) {
      h.t = 0; player.hp = Math.min(player.max, player.hp + 5);
      floatText(h.x, h.y - 16, '+5 ❤', '#ff7090', 18, 0.9); sfx('heart');
    }
  }
  hearts = hearts.filter(h => h.t > 0);
}
function drawHearts(c) {
  for (const h of hearts) {
    if (h.t < 2 && ((h.t * 8) | 0) % 2) continue;                     // blinker når det er ved at forsvinde
    const s = 1 + Math.sin(allyT * 6) * 0.1, x = h.x, y = h.y;
    c.fillStyle = 'rgba(255,60,100,0.25)'; c.beginPath(); c.arc(x, y, 16 * s, 0, 6.29); c.fill();
    c.fillStyle = '#ff3c64'; c.beginPath();
    c.arc(x - 4.5 * s, y - 3 * s, 5.5 * s, 0, 6.29); c.arc(x + 4.5 * s, y - 3 * s, 5.5 * s, 0, 6.29); c.fill();
    c.beginPath(); c.moveTo(x - 10 * s, y - 1 * s); c.lineTo(x + 10 * s, y - 1 * s); c.lineTo(x, y + 10 * s); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(x - 5 * s, y - 5 * s, 1.8 * s, 0, 6.29); c.fill();
  }
}
// sørg for at der er lige så mange hjælpere som kortene/butikken siger
function syncAllies() {
  const want = { skull: card('skulls'), wolf: card('wolf') ? 1 : 0, spirit: up('spirit') ? 1 : 0 };
  for (const k in want) {
    const have = allies.filter(a => a.kind === k);
    for (let i = have.length; i < want[k]; i++) allies.push({ kind: k, x: player.x, y: player.y, cd: 0, face: 0, bite: 0, next: new Map() });
    if (have.length > want[k]) { const drop = have.slice(want[k]); allies = allies.filter(a => !drop.includes(a)); }
  }
}
function nearestFoe(x, y, bossFirst = true) {
  let best = null, bd = 1e9;
  for (const t of bossFirst ? bosses : []) { if (t.dead || t.decoy || !bossTargetable(t)) continue; const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; best = t; } }
  if (best) return best;
  for (const m of mobs) { if (m.dead) continue; const d = Math.hypot(m.x - x, m.y - y); if (d < bd) { bd = d; best = m; } }
  return best;
}
function updateAllies(dt) {
  allyT += dt;
  syncAllies(); updateHearts(dt);
  if (!player.dead) {
    const skulls = allies.filter(a => a.kind === 'skull');
    skulls.forEach((a, i) => {                                         // kranier: kredser, bider og stopper fjendens skud
      const ang = allyT * 3 + i * Math.PI * 2 / skulls.length;
      a.x = player.x + Math.cos(ang) * 54; a.y = player.y + Math.sin(ang) * 54;
      for (const s of shots) if (!s.dead && !s.ret && Math.hypot(s.x - a.x, s.y - a.y) < 12 + s.r) { s.dead = true; addFx('spark', s.x, s.y, 5, 0.2); }
      for (const t of [...bosses, ...mobs]) {
        if (t.dead || (t.def && !bossTargetable(t)) || Math.hypot(t.x - a.x, t.y - a.y) > (t.r || 12) + 12) continue;
        if ((a.next.get(t) || 0) > allyT) continue;
        a.next.set(t, allyT + 0.5); hitBoss(t, 1.2 * baseDmg(), a.x, a.y, undefined, false); sfx('hit');
      }
    });
  }
  for (const a of allies) {
    if (a.kind === 'wolf') {                                           // åndeulven løber hen og bider bossen
      a.cd -= dt; if (a.bite > 0) a.bite -= dt;
      const t = nearestFoe(a.x, a.y);
      if (!t) { moveAlly(a, player.x - 40, player.y + 30, 260, dt); continue; }
      const d = Math.hypot(t.x - a.x, t.y - a.y);
      if (d > (t.r || 12) + 18) moveAlly(a, t.x, t.y, 330, dt);
      else if (a.cd <= 0) {
        a.cd = 0.8; a.bite = 0.15; hitBoss(t, 2 * baseDmg() * card('wolf'), a.x, a.y, undefined, false);
        spray(t.x, t.y, 6, t.x - a.x, t.y - a.y, 0.8, 200, 0.8, 80, t.def ? t.def.blood : null); sfx('snarl');
      }
    } else if (a.kind === 'spirit') {                                  // den lille ånd (butikken) svæver ved skulderen og skyder svagt
      moveAlly(a, player.x - 26, player.y - 30, 400, dt);
      a.cd -= dt;
      const t = nearestFoe(a.x, a.y);
      if (t && a.cd <= 0 && !player.dead && state === 'play') {
        a.cd = 1 / (0.9 + 0.3 * up('spirit'));
        const ang = Math.atan2(t.y - a.y, t.x - a.x);
        pushPB({ kind: 'blob', x: a.x, y: a.y, vx: Math.cos(ang) * 420, vy: Math.sin(ang) * 420, life: 2, dmg: 0.6 * baseDmg(), home: 4, spirit: true });
      }
    }
  }
  for (const z of zaps) z.t -= dt;
  zaps = zaps.filter(z => z.t > 0);
  for (const g of afterimages) if ((g.t -= dt) <= 0) {                 // efterbilledet eksploderer
    addFx('flash', g.x, g.y, 120, 0.25); addFx('ring', g.x, g.y, 180, 0.4); sfx('boom'); shake(4);
    for (const t of [...bosses, ...mobs]) if (!t.dead && Math.hypot(t.x - g.x, t.y - g.y) < 90 + (t.r || 12)) hitBoss(t, 4 * baseDmg() * card('after'), g.x, g.y, undefined, false);
  }
  afterimages = afterimages.filter(g => g.t > 0);
}
function moveAlly(a, x, y, sp, dt) {
  const dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy);
  if (d > 2) { const k = Math.min(d, sp * dt); a.x += dx / d * k; a.y += dy / d * k; a.face = Math.atan2(dy, dx); }
}
// kædelyn: springer fra målet til op til 3 andre (er der ingen andre, rammer det målet igen)
function chainZap(from, n) {
  const others = [...bosses, ...mobs].filter(t => t !== from && !t.dead && !(t.def && (!bossTargetable(t) || t.decoy)) && Math.hypot(t.x - from.x, t.y - from.y) < 350)
    .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y)).slice(0, 3);
  const list = others.length ? others : [from];
  for (const t of list) { zaps.push({ x1: from.x, y1: from.y, x2: t.x, y2: t.y, t: 0.2 }); hitBoss(t, n, t.x, t.y, undefined, false); }
  sfx('zap');
}
function spawnAfterimage(x, y) { afterimages.push({ x, y, t: 0.5, aim: player.aim }); }
function phoenixWave() {
  floatText(player.x, player.y - 50, 'PHOENIX!', '#ffb040', 34, 1.8); sfx('phoenix'); shake(16);
  addFx('flash', player.x, player.y, 300, 0.4); addFx('ring', player.x, player.y, 720, 0.7);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; addFx('flash', player.x + Math.cos(a) * 140, player.y + Math.sin(a) * 140, 40, 0.5, Math.cos(a) * 200, Math.sin(a) * 200); }
  for (const t of [...bosses, ...mobs]) if (!t.dead && Math.hypot(t.x - player.x, t.y - player.y) < 360 + (t.r || 12)) hitBoss(t, 150, player.x, player.y, undefined, false);
}
function drawAllies(c) {
  drawHearts(c);
  for (const g of afterimages) {                                       // efterbillede: et blåt, blinkende spejlbillede
    c.globalAlpha = 0.35 + Math.sin(g.t * 40) * 0.15; c.fillStyle = '#78c8ff'; c.beginPath(); c.arc(g.x, g.y, player.r + 2, 0, 6.29); c.fill();
    c.strokeStyle = '#c8ecff'; c.lineWidth = 2; c.beginPath(); c.arc(g.x, g.y, 90 * (1 - g.t / 0.5), 0, 6.29); c.stroke();
  }
  c.globalAlpha = 1;
  for (const a of allies) {
    if (a.kind === 'skull') {
      c.fillStyle = '#ece4d0'; c.beginPath(); c.arc(a.x, a.y - 1, 9, 0, 6.29); c.fill(); c.fillRect(a.x - 5, a.y + 4, 10, 5);
      c.fillStyle = '#1a0a0a'; c.beginPath(); c.arc(a.x - 3.5, a.y - 1, 2.6, 0, 6.29); c.arc(a.x + 3.5, a.y - 1, 2.6, 0, 6.29); c.fill();
      c.fillStyle = 'rgba(120,255,160,0.5)'; c.beginPath(); c.arc(a.x - 3.5, a.y - 1, 1.2, 0, 6.29); c.arc(a.x + 3.5, a.y - 1, 1.2, 0, 6.29); c.fill();
    } else if (a.kind === 'wolf') {
      c.save(); c.translate(a.x, a.y); c.rotate(a.face); c.globalAlpha = 0.75;
      c.fillStyle = '#9ad0ff'; c.beginPath(); c.ellipse(-4, 0, 16, 8, 0, 0, 6.29); c.fill();
      c.beginPath(); c.ellipse(13, 0, 8, 6, 0, 0, 6.29); c.fill();
      c.beginPath(); c.moveTo(12, -5); c.lineTo(16, -12); c.lineTo(18, -4); c.moveTo(12, 5); c.lineTo(16, 12); c.lineTo(18, 4); c.fill();   // ører
      c.strokeStyle = '#9ad0ff'; c.lineWidth = 3; c.beginPath(); c.moveTo(-18, 0); c.lineTo(-28, Math.sin(allyT * 12) * 5); c.stroke();
      if (a.bite > 0) { c.fillStyle = '#fff'; c.fillRect(19, -3, 4, 6); }
      c.globalAlpha = 1; c.restore();
    } else if (a.kind === 'spirit') {
      const bob = Math.sin(allyT * 4) * 3;
      c.fillStyle = 'rgba(160,255,200,0.3)'; c.beginPath(); c.arc(a.x, a.y + bob, 12, 0, 6.29); c.fill();
      c.fillStyle = '#c8ffe0'; c.beginPath(); c.arc(a.x, a.y + bob, 6, 0, 6.29); c.fill();
    }
  }
  if (zaps.length) {                                                   // kædelyn: takkede blå streger
    c.strokeStyle = '#a8e0ff'; c.lineWidth = 2.5; c.beginPath();
    for (const z of zaps) {
      c.moveTo(z.x1, z.y1);
      for (let k = 1; k < 6; k++) c.lineTo(lerp(z.x1, z.x2, k / 6) + rand(-10, 10), lerp(z.y1, z.y2, k / 6) + rand(-10, 10));
      c.lineTo(z.x2, z.y2);
    }
    c.stroke();
  }
}
