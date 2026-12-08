'use strict';
// ===== Tune Island – HUD (2D-lærredet oven på 3D): fart, gear, omdrejninger, nitro, skade, mønter, stjerner, drift-combo,
// udfordring, beskeder, minikort – og kortskærmen (M). Øens kort tegnes ÉN gang på et skjult lærred (HUD.img) og genbruges.
// Kort-koordinater: x → højre, z → ned (set oppefra, samme retning som 3D-kameraet oppefra).

const HUD = { img: null, coinShow: -1, drawn: 0, mapDrawn: 0 };
const MAP_S = 1024, MAP_W = 1600, MAP_K = MAP_S / MAP_W;              // kort-billedet: 1024 px dækker 1600 m
const mapX = x => (x + MAP_W / 2) * MAP_K, mapY = z => (z + MAP_W / 2) * MAP_K;
const MAP_SURF = { asphalt: '#4a4b52', dirt: '#a8865a', sand: '#e3cc8e', grass: '#79a24f', concrete: '#8f9196' };
const MEDAL_COL = ['#ff8a1e', '#c9843f', '#d6dde6', '#ffd34a'], MEDAL_NAME = ['', 'Bronze', 'Silver', 'Gold'];
const CH_LETTER = { drift: 'D', jump: 'J', time: 'T', cones: 'C', speed: 'S' };
const ACC = '#ff8a1e';

// ---------- øens kort (én gang) ----------
function buildMapImage() {
  const N = 256, small = document.createElement('canvas'); small.width = small.height = N;
  const sc = small.getContext('2d'), img = sc.createImageData(N, N), d = img.data;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N * MAP_W - MAP_W / 2, z = (j + 0.5) / N * MAP_W - MAP_W / 2, h = heightAt(x, z);
    let r, g, b;
    if (h < -0.8) { const k = Math.max(0, Math.min(1, -h / 12)); r = 52 - 26 * k; g = 128 - 50 * k; b = 168 - 40 * k; }     // vand
    else if (h < 1.3) { r = 226; g = 204; b = 146; }                                                                       // strand
    else if (h > 30) { const k = Math.min(1, (h - 30) / 80); r = 128 + 60 * k; g = 128 + 40 * k; b = 92 + 50 * k; }      // bjerg
    else { const k = h / 30; r = 112 + 20 * k; g = 160 - 20 * k; b = 78; }                                                  // græs
    const o = (j * N + i) * 4; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
  }
  sc.putImageData(img, 0, 0);
  const cv2 = document.createElement('canvas'); cv2.width = cv2.height = MAP_S;
  const c = cv2.getContext('2d');
  c.imageSmoothingEnabled = true; c.drawImage(small, 0, 0, MAP_S, MAP_S);
  const box = (o, col) => {                                           // drejet firkant (pladser, huse) – samme drejning som i world.js
    c.save(); c.translate(mapX(o.x), mapY(o.z)); c.rotate(-(o.rot || 0));
    c.fillStyle = col; c.fillRect(-o.w / 2 * MAP_K, -o.d / 2 * MAP_K, o.w * MAP_K, o.d * MAP_K); c.restore();
  };
  for (const a of ISLAND.areas) box(a, MAP_SURF[a.surf] || MAP_SURF.concrete);
  c.lineCap = c.lineJoin = 'round';
  for (const pass of ['dirt', 'other']) for (const r of ISLAND.roads) {
    if ((r.surf === 'dirt') !== (pass === 'dirt')) continue;
    c.strokeStyle = MAP_SURF[r.surf] || MAP_SURF.asphalt; c.lineWidth = Math.max(2, r.w * MAP_K);
    c.beginPath();
    r.pts.forEach((p, i) => i ? c.lineTo(mapX(p[0]), mapY(p[1])) : c.moveTo(mapX(p[0]), mapY(p[1])));
    if (r.loop) c.closePath();
    c.stroke();
  }
  for (const bd of ISLAND.buildings) box(bd, bd.kind === 'garage' ? ACC : 'rgba(40,36,34,.85)');
  HUD.img = cv2;
  return cv2;
}

// markører i kort-pixel-rum; s = hvor mange kort-pixels én skærm-pixel er (så ikonerne har samme størrelse ved alle zoom)
function mapMarks(c, s, big) {
  const dot = (x, z, r, fill, stroke) => { c.beginPath(); c.arc(mapX(x), mapY(z), r * s, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); if (stroke) { c.lineWidth = 1.5 * s; c.strokeStyle = stroke; c.stroke(); } };
  for (const ch of ISLAND.challenges) {
    const m = (G && G.medals[ch.id]) || 0;
    dot(ch.x, ch.z, big ? 7 : 4.5, MEDAL_COL[m], '#1a1006');
    if (big) { c.fillStyle = '#1a1006'; c.font = `bold ${10 * s}px ${SYS}`; c.textAlign = 'center'; c.fillText(CH_LETTER[ch.type] || '?', mapX(ch.x), mapY(ch.z) + 3.5 * s); }
  }
  for (const w of ISLAND.repairs) { dot(w.x, w.z, big ? 7 : 5, '#2fbf5a', '#fff'); c.fillStyle = '#fff'; c.fillRect(mapX(w.x) - 3.5 * s, mapY(w.z) - 1 * s, 7 * s, 2 * s); c.fillRect(mapX(w.x) - 1 * s, mapY(w.z) - 3.5 * s, 2 * s, 7 * s); }
  const g = ISLAND.garage, gs = (big ? 9 : 6) * s;
  c.fillStyle = ACC; c.fillRect(mapX(g.x) - gs, mapY(g.z) - gs, gs * 2, gs * 2); c.lineWidth = 1.5 * s; c.strokeStyle = '#fff'; c.strokeRect(mapX(g.x) - gs, mapY(g.z) - gs, gs * 2, gs * 2);
  if (big) { c.fillStyle = '#000'; c.font = `bold ${11 * s}px ${SYS}`; c.textAlign = 'center'; c.fillText('G', mapX(g.x), mapY(g.z) + 4 * s); }
  if (big && G) for (const i of G.stars) { const p = ISLAND.stars[i]; if (p) dot(p[0], p[1], 3, '#ffd34a', '#5a4000'); }
  const act = typeof chal !== 'undefined' && chal;                     // aktiv udfordring: zone eller næste checkpoint blinker
  if (act) {
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 160);
    c.lineWidth = 3 * s; c.strokeStyle = `rgba(255,138,30,${0.5 + 0.5 * pulse})`; c.beginPath();
    if (act.ch.zone) c.arc(mapX(act.ch.zone[0]), mapY(act.ch.zone[1]), act.ch.zone[2] * MAP_K, 0, Math.PI * 2);
    else if (act.ch.cps && act.ch.cps[act.cp]) c.arc(mapX(act.ch.cps[act.cp][0]), mapY(act.ch.cps[act.cp][1]), (9 + 4 * pulse) * s, 0, Math.PI * 2);
    c.stroke();
  }
}
function arrow(c, x, y, ang, size) {                                    // spilleren: pil der peger op når ang = 0
  c.save(); c.translate(x, y); c.rotate(ang);
  c.beginPath(); c.moveTo(0, -size); c.lineTo(size * 0.7, size * 0.75); c.lineTo(0, size * 0.35); c.lineTo(-size * 0.7, size * 0.75); c.closePath();
  c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#000'; c.stroke(); c.restore();
}

// ---------- minikort nederst til venstre: drejer med bilen (fremad = op) ----------
function drawMinimap(c, b) {
  if (!HUD.img) buildMapImage();
  const R0 = 88, cx = 22 + R0, cy = VH - 22 - R0, zoom = 0.42, k = zoom / MAP_K, rot = b.yaw - Math.PI;
  c.save();
  c.beginPath(); c.arc(cx, cy, R0, 0, Math.PI * 2); c.fillStyle = '#2a6f94'; c.fill(); c.clip();
  c.translate(cx, cy); c.rotate(rot); c.scale(k, k); c.translate(-mapX(b.x), -mapY(b.z));
  c.drawImage(HUD.img, 0, 0);
  mapMarks(c, 1 / k, false);
  c.restore();
  c.beginPath(); c.arc(cx, cy, R0, 0, Math.PI * 2); c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.6)'; c.stroke();
  c.lineWidth = 1.5; c.strokeStyle = ACC; c.stroke();
  arrow(c, cx, cy, 0, 8);
  txt(c, 'N', cx + Math.sin(rot) * (R0 - 11), cy - Math.cos(rot) * (R0 - 11) + 6, 15, '#fff', 'center', SYS);
}

// ---------- kortskærmen (M) ----------
function drawMap(c, b) {
  if (!HUD.img) buildMapImage();
  HUD.mapDrawn++;
  c.fillStyle = 'rgba(8,8,10,.9)'; c.fillRect(0, 0, VW, VH);
  const S = 640, ox = 48, oy = 32, k = S / MAP_S;
  c.save(); c.translate(ox, oy); c.scale(k, k);
  c.drawImage(HUD.img, 0, 0);
  mapMarks(c, 1 / k, true);
  if (b) arrow(c, mapX(b.x), mapY(b.z), Math.PI - b.yaw, 11 / k);
  c.restore();
  c.lineWidth = 2; c.strokeStyle = ACC; c.strokeRect(ox, oy, S, S);
  // højre side: status, forklaring og alle udfordringer med medaljer
  const x = ox + S + 40;
  txt(c, 'ISLAND MAP', x, 74, 42, ACC);
  const med = [0, 0, 0, 0]; for (const ch of ISLAND.challenges) med[(G && G.medals[ch.id]) || 0]++;
  txt(c, `Gold ${med[3]} · Silver ${med[2]} · Bronze ${med[1]} · Open ${med[0]}`, x, 106, 17, '#eee', 'left', SYS);
  txt(c, `★ Stars found ${G ? G.stars.length : 0}/${ISLAND.stars.length} · Best drift ${fmtNum(G ? G.best.drift : 0)}`, x, 130, 17, '#ffd860', 'left', SYS);
  const leg = [['#ff8a1e', 'Challenge ring (D drift · J jump · T time · C cones · S speed)'], ['#2fbf5a', 'Workshop – drive in to repair'], [ACC, 'G  Garage – drive in to tune']];
  leg.forEach(([col, t], i) => { c.fillStyle = col; c.beginPath(); c.arc(x + 7, 158 + i * 22, 6, 0, Math.PI * 2); c.fill(); txt(c, t, x + 20, 163 + i * 22, 14, '#ccc', 'left', SYS); });
  const list = ISLAND.challenges, half = Math.ceil(list.length / 2);
  list.forEach((ch, i) => {
    const m = (G && G.medals[ch.id]) || 0, lx = x + (i < half ? 0 : 250), ly = 240 + (i % half) * 30;
    c.fillStyle = MEDAL_COL[m]; c.beginPath(); c.arc(lx + 7, ly - 5, 7, 0, Math.PI * 2); c.fill();
    txt(c, ch.name, lx + 20, ly, 14, m ? '#fff' : '#bbb', 'left', SYS);
    if (m) txt(c, MEDAL_NAME[m], lx + 230, ly, 12, MEDAL_COL[m], 'right', SYS);
  });
}

// ---------- selve HUD'en ----------
function drawHud(c, b, st, e) {
  if (!b || !st) return;
  HUD.drawn++;
  drawMinimap(c, b);
  drawCoins(c);
  drawSpeedo(c, b, st, e);
  drawDrift(c);
  drawChallenge(c);
  drawMsgs(c);
  drawHints(c, b);
}
function panel(c, x, y, w, h) { rrect(c, x, y, w, h, 10); c.fillStyle = 'rgba(0,0,0,.42)'; c.fill(); }
function drawCoins(c) {
  const coins = wallet.coins;
  HUD.coinShow = HUD.coinShow < 0 || coins < HUD.coinShow ? coins : HUD.coinShow + Math.max(1, (coins - HUD.coinShow) * 0.15);
  if (HUD.coinShow > coins) HUD.coinShow = coins;
  const up = coins > HUD.coinShow + 0.5;
  panel(c, 16, 14, 236, 70);
  c.beginPath(); c.arc(42, 40, 13, 0, Math.PI * 2); c.fillStyle = '#ffd34a'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#a8761a'; c.stroke();
  txt(c, fmtNum(HUD.coinShow), 64, 51, up ? 32 : 30, up ? '#fff6c0' : '#ffd860');
  txt(c, `★ ${G ? G.stars.length : 0}/${ISLAND.stars.length} stars   ◎ ${G ? Object.keys(G.medals).length : 0}/${ISLAND.challenges.length} medals`, 30, 76, 15, '#f3d2b0', 'left', SYS);
}
function drawSpeedo(c, b, st, e) {
  const x0 = VW - 300, y0 = VH - 158, w = 280;
  panel(c, x0, y0, w, 140);
  const segs = 14, sw = (w - 28) / segs, lit = Math.round(Math.min(1, b.rpm / 7000) * segs);   // omdrejninger
  for (let i = 0; i < segs; i++) { c.fillStyle = i < lit ? (i >= segs - 2 ? '#ff3a2a' : i >= segs - 5 ? ACC : '#f4f4f4') : 'rgba(255,255,255,.12)'; c.fillRect(x0 + 14 + i * sw, y0 + 12, sw - 2, 10); }
  txt(c, String(Math.round(b.speed * 3.6)), x0 + 190, y0 + 88, 64, '#fff', 'right');
  txt(c, 'KM/H', x0 + 196, y0 + 88, 16, '#ffd7a8');
  const gear = b.gear < 0 ? 'R' : b.speed < 0.5 && Math.abs(b.fwd) < 0.5 ? 'N' : String(b.gear);
  txt(c, gear, x0 + w - 14, y0 + 88, 46, ACC, 'right');
  if (st.nitroCap > 0) {                                                // nitro
    txt(c, 'NITRO', x0 + 14, y0 + 126, 13, b.nitroOn ? '#9fe0ff' : '#8fb6cc', 'left', SYS);
    const bx = x0 + 70, bw = w - 84;
    c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(bx, y0 + 116, bw, 9);
    c.fillStyle = b.nitroOn ? '#9fe0ff' : '#3aa6ff'; c.fillRect(bx, y0 + 116, bw * Math.max(0, Math.min(1, b.nitro)), 9);
  } else txt(c, st.drive + ' · ' + (b.surface || 'asphalt'), x0 + 14, y0 + 126, 13, '#aaa', 'left', SYS);
  // skade: bilen set oppefra, fire zoner farvet efter skade
  const d = e ? e.dmg : { f: 0, b: 0, l: 0, r: 0 }, cx = x0 - 40, cy = y0 + 64, col = v => v < 0.35 ? '#5fe36a' : v < 0.7 ? '#ffd34a' : '#ff4a3a';
  panel(c, cx - 30, y0 + 10, 60, 120);
  rrect(c, cx - 13, cy - 26, 26, 52, 7); c.fillStyle = 'rgba(255,255,255,.15)'; c.fill();
  c.fillStyle = col(d.f); c.fillRect(cx - 11, cy - 30, 22, 6);
  c.fillStyle = col(d.b); c.fillRect(cx - 11, cy + 24, 22, 6);
  c.fillStyle = col(d.l); c.fillRect(cx - 18, cy - 20, 6, 40);
  c.fillStyle = col(d.r); c.fillRect(cx + 12, cy - 20, 6, 40);
  const tot = dmgTotal(d);
  txt(c, Math.round(tot * 100) + '%', cx, y0 + 124, 15, tot > 0.7 ? '#ff4a3a' : '#ddd', 'center', SYS);
}
function drawDrift(c) {
  const cx = VW / 2;
  if (drift.on) {
    txt(c, 'DRIFT', cx, 52, 24, ACC, 'center');
    txt(c, fmtNum(drift.pts), cx, 96, 46, '#fff', 'center');
    c.font = `46px ${BIG}`; const w = c.measureText(fmtNum(drift.pts)).width;
    txt(c, '×' + drift.mult, cx + w / 2 + 10, 92, 30, '#ffd34a');
    if (drift.mult < 10) { c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(cx - 80, 106, 160, 5); c.fillStyle = '#ffd34a'; c.fillRect(cx - 80, 106, 160 * ((drift.chainT % 2) / 2), 5); }
    return;
  }
  const L = drift.last;
  if (!L || L.t > 2.4) return;
  c.globalAlpha = Math.min(1, (2.4 - L.t) / 0.5);
  if (L.lost != null) txt(c, 'CRASH!  −' + fmtNum(L.lost), cx, 80, 34, '#ff5a4a', 'center');
  else { txt(c, '+' + fmtNum(L.pts) + ' pts', cx, 74, 34, '#fff', 'center'); if (L.coins) txt(c, '+' + fmtNum(L.coins) + ' coins', cx, 104, 24, '#ffd860', 'center'); }
  c.globalAlpha = 1;
}
function drawChallenge(c) {
  const C = typeof chal !== 'undefined' && chal;
  if (!C || C.ch.type === 'speed') return;
  const ch = C.ch, x0 = VW - 336, y0 = 14, w = 320, low = CH_TYPES[ch.type].better === 'low';
  panel(c, x0, y0, w, 112);
  txt(c, ch.name.toUpperCase(), x0 + 14, y0 + 30, 22, ACC);
  let main = '', sub = '', cur = 0;
  if (ch.type === 'drift') { cur = Math.round(C.score + C.combo); main = fmtNum(cur) + ' pts'; sub = 'Drift inside the zone'; }
  else if (ch.type === 'cones') { cur = C.score; main = C.score + ' / ' + ch.cones; sub = 'Knock down the cones'; }
  else if (ch.type === 'time') { cur = C.t; main = C.t.toFixed(1) + ' s'; sub = 'Checkpoint ' + Math.min(C.cp + 1, ch.cps.length) + ' / ' + ch.cps.length; }
  else if (ch.type === 'jump') { main = C.air ? 'FLYING!' : 'Hit the ramp'; sub = 'Jump as far as you can'; }
  const left = ch.type === 'time' ? null : ch.type === 'jump' ? 15 - C.t : ch.time - C.t;
  txt(c, main, x0 + 14, y0 + 66, 30, '#fff');
  txt(c, sub, x0 + 14, y0 + 86, 14, '#ccc', 'left', SYS);
  if (left != null) txt(c, Math.max(0, left).toFixed(0) + ' s', x0 + w - 14, y0 + 66, 30, left < 5 ? '#ff5a4a' : '#ffd7a8', 'right');
  const unit = ch.type === 'time' ? ' s' : ch.type === 'jump' ? ' m' : '';
  for (let i = 0; i < 3; i++) {                                         // medalje-mål; det man har nået, lyser
    const gx = x0 + 14 + i * 102, on = ch.type !== 'jump' && (low ? cur <= ch.goals[i] : cur >= ch.goals[i]);   // tid: lyser så længe målet kan nås
    c.beginPath(); c.arc(gx + 6, y0 + 100, 6, 0, Math.PI * 2); c.fillStyle = MEDAL_COL[i + 1]; c.globalAlpha = on ? 1 : 0.55; c.fill(); c.globalAlpha = 1;
    txt(c, fmtNum(ch.goals[i]) + unit, gx + 16, y0 + 105, 13, on ? '#fff' : '#bbb', 'left', SYS);
  }
}
function drawMsgs(c) {
  let y = 168;
  for (const m of msgs) {
    if (m.t > 4) continue;
    c.globalAlpha = Math.max(0, Math.min(1, (4 - m.t) / 0.6, m.t / 0.12 + 0.2));
    txt(c, m.text, VW / 2, y, 30, m.color, 'center');
    if (m.sub) txt(c, m.sub, VW / 2, y + 24, 17, '#f0f0f0', 'center', SYS);
    y += m.sub ? 60 : 40;
  }
  c.globalAlpha = 1;
}
function drawHints(c, b) {
  const C = typeof chal !== 'undefined' && chal;
  if (!C) {                                                             // tæt på en ring: hvad er det?
    let best = null, bd = 45;
    for (const ch of ISLAND.challenges) { const d = Math.hypot(b.x - ch.x, b.z - ch.z); if (d < bd) { bd = d; best = ch; } }
    if (best && (typeof ringIn === 'undefined' || ringIn !== best.id)) {
      const m = (G && G.medals[best.id]) || 0;
      txt(c, '◎ ' + best.name + (m ? ' · best: ' + MEDAL_NAME[m] : ''), VW / 2, VH - 118, 24, MEDAL_COL[m], 'center');
      txt(c, 'Drive into the ring to start · ' + CH_TYPES[best.type].verb, VW / 2, VH - 94, 15, '#eee', 'center', SYS);
    }
  }
  if (typeof P !== 'undefined' && P.helpT > 0) {
    c.globalAlpha = Math.min(1, P.helpT);
    txt(c, 'W/S  gas · brake    A/D  steer    SPACE  handbrake    SHIFT  nitro    C  camera    M  map    R  reset    ESC  pause', 552, VH - 30, 14, '#fff', 'center', SYS);
    c.globalAlpha = 1;
  }
  if (typeof P !== 'undefined' && P.stuckT > 3) txt(c, 'Stuck? Press R to reset the car', VW / 2, VH / 2 + 110, 24, '#fff', 'center');
}
