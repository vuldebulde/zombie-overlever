'use strict';
// ===== Void Roller – kuglen: fart, styring, hop, fald og sammenstød =====
// Fysikken køres i del-skridt på højst 1/120 s, så kuglen ikke kan springe hen over en blok ved høj fart.

const R = 0.5, G = 30, BLOCK_H = 1.3, BLOCK_D = 1.2, JUMP_LEN = 17;
const ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, speed: 0, air: false, under: false, dead: false, deathBy: '',
  shield: 0, inv: 0, boostT: 0, gems: 0, roll: 0 };
let runT = 0;

// grundfarten stiger med afstanden: 16 m/s ved start, mod 40 m/s langt ude
function baseSpeed(m) { return Math.min(40, 16 + 24 * (1 - Math.exp(-m / 3000))); }
function targetSpeed() {
  const k = Math.min(1, ball.z / 500);                                   // "Easy Start" fader ud over de første 500 m
  return baseSpeed(ball.z) * lerp(startMul(), 1, k) * (ball.boostT > 0 ? 1.6 : 1);
}
function resetBall() {
  Object.assign(ball, { x: trackX(0), y: trackY(0), z: 0, vx: 0, vy: 0, air: false, under: false, dead: false, deathBy: '',
    shield: up('shield'), inv: 0, boostT: 0, gems: 0, roll: 0 });
  runT = 0;
  ball.speed = targetSpeed();
}
// hop-felt: så hurtigt op, at kuglen flyver ca. JUMP_LEN meter frem – uanset farten
const jumpV = () => Math.max(7, G * (JUMP_LEN / ball.speed) / 2);

function updateBall(dt) {
  if (ball.dead) {                                                       // efter døden: kuglen falder – eller preller af blokken
    ball.vy -= G * dt; ball.y += ball.vy * dt; ball.z += ball.speed * dt; ball.speed *= Math.pow(0.2, dt);
    if (ball.deathBy === 'block') { const gy = trackY(ball.z); if (ball.y < gy) { ball.y = gy; ball.vy = Math.abs(ball.vy) * 0.3; } }
    return;
  }
  const n = Math.max(1, Math.ceil(dt * 120 - 1e-9)), h = dt / n;
  for (let i = 0; i < n && !ball.dead; i++) stepBall(h);
  ensureTrack(ball.z);
}

function stepBall(h) {
  runT += h;
  if (ball.inv > 0) ball.inv -= h;
  if (ball.boostT > 0) ball.boostT -= h;
  // styring (A/D eller pilene) – lidt mindre greb i luften
  const L = keys.KeyA || keys.ArrowLeft, Rt = keys.KeyD || keys.ArrowRight, grip = ball.air ? 0.6 : 1;
  const maxV = 8 + ball.speed * 0.25, acc = 90 * grip;
  if (L && !Rt) ball.vx -= acc * h; else if (Rt && !L) ball.vx += acc * h; else ball.vx *= Math.max(0, 1 - 9 * h * grip);
  ball.vx = clamp(ball.vx, -maxV, maxV);
  // fart: hurtigt op ved boost, roligt ned igen
  const tgt = targetSpeed();
  ball.speed += (tgt - ball.speed) * Math.min(1, (tgt > ball.speed ? 10 : 2.5) * h);
  // frem – banens sving trækker kuglen med (85 %), så man skal styre lidt i svingene
  const z0 = ball.z;
  ball.z += ball.speed * h;
  ball.x += ball.vx * h + (trackX(ball.z) - trackX(z0)) * 0.85;
  ball.roll += ball.speed * h / R;

  const s = segAt(ball.z), gy = trackY(ball.z), cx = trackX(ball.z), hw = s ? s.w / 2 : ROAD_W / 2;
  let solid = !!s && !s.hole && Math.abs(ball.x - cx) <= hw + 0.05;
  if (Admin.god && !ball.under) {                                        // god mode: kan ikke falde ned
    ball.x = clamp(ball.x, cx - hw + R, cx + hw - R);
    solid = true;
  }
  if (!ball.air) {
    if (solid) {
      ball.y = gy; ball.vy = 0;
      const pad = s ? s.pad : null;
      if (pad === 'jump') { ball.air = true; ball.vy = jumpV(); sfx('jump'); }
      if (pad === 'boost') { if (ball.boostT < boostTime() - 0.25) { sfx('boost'); shake(4); } ball.boostT = boostTime(); }
    } else { ball.air = true; ball.vy = 0; }                             // rullede ud over kanten / ned i et hul
  } else {
    ball.vy -= G * h; ball.y += ball.vy * h;
    if (!ball.under && ball.y < gy - 0.35) ball.under = true;            // under banens kant: nu er der ingen vej tilbage
    if (ball.y <= gy && ball.vy <= 0 && solid && !ball.under) {
      if (ball.vy < -14) { shake(5); sfx('land'); }
      ball.y = gy; ball.vy = 0; ball.air = false;
    }
    if (ball.y < gy - 9) die('fall');
  }
  if (ball.dead || ball.under) return;
  // blokke og krystaller i segmenterne omkring kuglen
  const i0 = Math.floor(ball.z / SEG);
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    const sg = segs[i]; if (!sg) continue;
    for (const b of sg.blocks) {
      if (b.broken) continue;
      const bz = sg.z + b.dz;
      if (Math.abs(ball.z - bz) > BLOCK_D / 2 + R) continue;
      if (ball.y - trackY(bz) > BLOCK_H) continue;                         // højt nok oppe til at flyve over
      if (Math.abs(ball.x - (trackX(bz) + blockX(b))) > b.w / 2 + R * 0.7) continue;
      hitBlock(b, sg);
      if (ball.dead) return;
    }
    for (const g of sg.gems) {
      if (g.got) continue;
      const gz = sg.z + g.dz;
      if (ball.y - trackY(gz) > 2.5) continue;
      if (Math.hypot(ball.x - (trackX(gz) + g.x), (ball.z - gz) * 0.6) > magnetR()) continue;
      g.got = true; ball.gems++; sfx('gem'); gemFx(trackX(gz) + g.x, trackY(gz) + 0.6, gz);
    }
  }
}

function hitBlock(b, sg) {
  if (Admin.god || ball.inv > 0) { smash(b, sg); return; }               // knuses gratis lige efter et skjold-stød
  if (ball.shield > 0) { ball.shield--; ball.inv = 0.5; smash(b, sg); sfx('shield'); return; }
  die('block');
}
function smash(b, sg) {
  b.broken = true; shake(8); sfx('smash');
  burst(trackX(sg.z + b.dz) + blockX(b), trackY(sg.z + b.dz) + 0.6, sg.z + b.dz, '#ff4060', 22);
}
function die(by) {
  if (ball.dead) return;
  ball.dead = true; ball.deathBy = by;
  if (by === 'block') { ball.speed = -4; ball.vy = 6; shake(18); sfx('crash'); burst(ball.x, ball.y + R, ball.z, '#ff70e0', 40); }
  else sfx('fall');
}
