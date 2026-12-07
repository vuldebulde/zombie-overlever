'use strict';
// ===== Mutant Blodbad – kerne: skærm, input, lyd, bane og kamera =====

const VW = 1280, VH = 720;     // skærmens størrelse i spillet (skaleres til vinduet)
const WORLD_W = 3600;          // banens bredde
const GROUND = 640;            // gulvets overkant
const WALL = 24;               // væggene i banens ender
const GRAV = 1700;             // tyngdekraft (gælder også for hver blodråbe)
const PLAT_H = 14;

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
cv.width = VW; cv.height = VH;
function fit() {
  const s = Math.min(innerWidth / VW, innerHeight / VH);
  cv.style.width = VW * s + 'px'; cv.style.height = VH * s + 'px';
}
addEventListener('resize', fit); fit();

const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const pick = a => a[(Math.random() * a.length) | 0];
const chance = p => Math.random() < p;
function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }

// gør en farve lysere/mørkere (gemmes, så det ikke regnes ud hver frame)
const shadeCache = new Map();
function shade(hex, amt) {
  const key = hex + amt;
  if (!shadeCache.has(key)) {
    const n = parseInt(hex.slice(1), 16), f = v => clamp(v + amt, 0, 255);
    shadeCache.set(key, `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`);
  }
  return shadeCache.get(key);
}

// ---------- indstillinger ----------
let saved = {};
try { saved = JSON.parse(localStorage.getItem('mb_settings') || '{}'); } catch (e) { saved = {}; }
const settings = Object.assign({ gore: 2, sound: true, screenBlood: true, shake: true }, saved);
const saveSettings = () => localStorage.setItem('mb_settings', JSON.stringify(settings));
const GORE_MUL = [0.45, 1, 1.7];          // NORMAL, MEGET, EKSTREMT – ganges på mængden af blod og stumper
const goreMul = () => GORE_MUL[settings.gore] ?? 1;

// ---------- input ----------
const keys = {};
const mouse = { x: VW / 2, y: VH / 2, down: false, right: false };
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (!e.repeat) onKey(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
cv.addEventListener('mousemove', e => {
  const r = cv.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * VW / r.width; mouse.y = (e.clientY - r.top) * VH / r.height;
});
cv.addEventListener('mousedown', e => { audioInit(); if (e.button === 2 || (e.button === 0 && e.ctrlKey)) mouse.right = true; else if (e.button === 0) mouse.down = true; });   // ctrl+klik = højreklik (Mac)
addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { onWheel(Math.sign(e.deltaY)); e.preventDefault(); }, { passive: false });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = false; onBlur(); });

// ---------- lyd (alt laves af lyd-motoren, ingen filer) ----------
let actx = null, master = null, noiseBuf = null;
function audioInit() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = actx.createDynamicsCompressor(); comp.connect(actx.destination);
    master = actx.createGain(); master.gain.value = 0.55; master.connect(comp);
    noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { actx = null; }
}
function noise(dur, vol, f0, f1, type = 'lowpass', q = 1) {
  const t = actx.currentTime, src = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
  src.buffer = noiseBuf; src.loop = true; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
}
function tone(f0, f1, dur, vol, type = 'sine', delay = 0) {
  const t = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
const sfxLast = {};
const SFX_GAP = { mg: 50, hit: 35, squish: 45, splat: 70, growl: 400, land: 120 };   // ms mellem samme lyd (så det ikke larmer)
function sfx(name, vol = 1) {
  if (!settings.sound || !actx) return;
  const now = performance.now();
  if (now - (sfxLast[name] || 0) < (SFX_GAP[name] ?? 25)) return;
  sfxLast[name] = now;
  switch (name) {
    case 'pistol': noise(0.14, 0.5, 3000, 300); tone(220, 70, 0.07, 0.2, 'square'); break;
    case 'shotgun': noise(0.38, 0.85, 2200, 110); tone(120, 40, 0.22, 0.4, 'sawtooth'); break;
    case 'mg': noise(0.09, 0.4, 3500, 500); tone(260, 90, 0.05, 0.12, 'square'); break;
    case 'cannon': noise(0.6, 0.9, 1800, 60); tone(90, 25, 0.5, 0.6, 'sawtooth'); break;
    case 'hit': noise(0.08, 0.35, 900, 200, 'bandpass', 2); break;
    case 'squish': noise(0.2, 0.55 * vol, 700, 110, 'bandpass', 3); tone(140, 45, 0.15, 0.25 * vol); break;
    case 'splat': noise(0.5, 0.85 * vol, 1100, 60, 'lowpass', 4); tone(110, 28, 0.38, 0.45 * vol); break;
    case 'boom': noise(1.1, 1, 1400, 40); tone(70, 22, 0.9, 0.8); break;
    case 'hurt': tone(300, 110, 0.25, 0.3, 'sawtooth'); break;
    case 'heart': tone(75, 45, 0.12, 0.5); tone(66, 40, 0.1, 0.36, 'sine', 0.17); break;   // dunk-dunk
    case 'cut': noise(0.5, 0.9, 2600, 90, 'bandpass', 1.5); tone(180, 35, 0.4, 0.4, 'sawtooth'); break;
    case 'growl': tone(rand(70, 110), rand(40, 60), 0.5, 0.16, 'sawtooth'); noise(0.5, 0.1, 500, 200, 'bandpass', 5); break;
    case 'pickup': tone(500, 1100, 0.15, 0.25, 'triangle'); break;
    case 'throw': noise(0.12, 0.2, 800, 2500, 'bandpass', 2); break;
    case 'land': noise(0.1, 0.25, 400, 100); break;
    case 'slam': noise(0.7, 1, 600, 30); tone(55, 20, 0.6, 0.8); break;
    case 'click': tone(900, 900, 0.03, 0.1, 'square'); break;
    case 'wave': tone(110, 55, 1.2, 0.3, 'sawtooth'); tone(165, 80, 1.2, 0.22, 'sawtooth'); break;
  }
}

// ---------- banen: et forladt laboratorium med platforme ----------
const platforms = [
  { x: 260, y: 500, w: 240 }, { x: 640, y: 400, w: 200 }, { x: 980, y: 510, w: 260 },
  { x: 1380, y: 390, w: 240 }, { x: 1760, y: 500, w: 280 }, { x: 2160, y: 400, w: 220 },
  { x: 2520, y: 510, w: 260 }, { x: 2900, y: 400, w: 220 }, { x: 3220, y: 500, w: 200 },
  { x: 1080, y: 280, w: 160 }, { x: 1980, y: 280, w: 180 }, { x: 2700, y: 270, w: 150 },
];
// finder den flade man lander på, når man falder fra y0 ned til y1 (null = ingen)
function landing(x, y0, y1, skipPlat = false, floor = GROUND) {
  if (!skipPlat) for (const p of platforms) if (x >= p.x && x <= p.x + p.w && y0 <= p.y && y1 >= p.y) return p.y;
  if (y0 <= floor && y1 >= floor) return floor;
  return null;
}

// baggrunden tegnes én gang ind i et billede, som så bare kopieres hver frame
const bgCv = document.createElement('canvas'); bgCv.width = WORLD_W; bgCv.height = VH;
(function paintBg() {
  const c = bgCv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, GROUND);
  g.addColorStop(0, '#0d0b0b'); g.addColorStop(1, '#241c1a');
  c.fillStyle = g; c.fillRect(0, 0, WORLD_W, GROUND);
  c.strokeStyle = 'rgba(255,255,255,0.035)'; c.lineWidth = 1;
  for (let y = 40, r = 0; y < GROUND; y += 48, r++) {
    c.beginPath(); c.moveTo(0, y); c.lineTo(WORLD_W, y); c.stroke();
    for (let x = (r % 2) * 40; x < WORLD_W; x += 80) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 48); c.stroke(); }
  }
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(${randi(20, 50)},${randi(25, 40)},${randi(10, 25)},${rand(0.05, 0.18)})`;
    c.beginPath(); c.ellipse(rand(0, WORLD_W), rand(0, GROUND), rand(10, 90), rand(10, 60), 0, 0, 6.3); c.fill();
  }
  for (const y of [70, 96]) { c.fillStyle = '#2a2624'; c.fillRect(0, y, WORLD_W, 14); c.fillStyle = 'rgba(255,255,255,0.06)'; c.fillRect(0, y + 2, WORLD_W, 3); }
  for (let x = 120; x < WORLD_W; x += rand(300, 520)) {
    c.fillStyle = '#262220'; c.fillRect(x, 0, 18, GROUND);
    c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(x + 3, 0, 4, GROUND);
    for (let y = 140; y < GROUND; y += 160) { c.fillStyle = '#34302c'; c.fillRect(x - 3, y, 24, 8); }
  }
  for (let x = 420; x < WORLD_W - 250; x += rand(650, 900)) tank(c, x);
  // advarsels-striber nederst på væggen
  c.fillStyle = '#3a3010'; c.fillRect(0, GROUND - 24, WORLD_W, 18);
  c.fillStyle = '#0e0d0b';
  for (let x = 0; x < WORLD_W; x += 36) { c.beginPath(); c.moveTo(x, GROUND - 24); c.lineTo(x + 18, GROUND - 24); c.lineTo(x + 6, GROUND - 6); c.lineTo(x - 12, GROUND - 6); c.fill(); }
  // gulvet (med lidt dybde, så blodpøler kan ligge "på" det)
  const fg = c.createLinearGradient(0, GROUND, 0, VH);
  fg.addColorStop(0, '#3d3734'); fg.addColorStop(0.2, '#2a2624'); fg.addColorStop(1, '#0f0d0c');
  c.fillStyle = fg; c.fillRect(0, GROUND, WORLD_W, VH - GROUND);
  c.strokeStyle = 'rgba(0,0,0,0.35)';
  for (let x = 0; x < WORLD_W; x += 90) { c.beginPath(); c.moveTo(x, GROUND); c.lineTo(x - 24, VH); c.stroke(); }
  c.fillStyle = 'rgba(255,255,255,0.09)'; c.fillRect(0, GROUND, WORLD_W, 2);
  c.fillStyle = '#1a1716'; c.fillRect(0, 0, WALL, VH); c.fillRect(WORLD_W - WALL, 0, WALL, VH);
  // platforme (metal-gitre i kæder fra loftet)
  for (const p of platforms) {
    c.strokeStyle = '#2e2a27'; c.lineWidth = 2; c.setLineDash([5, 3]);
    for (const x of [p.x + 12, p.x + p.w - 12]) { c.beginPath(); c.moveTo(x, 110); c.lineTo(x, p.y); c.stroke(); }
    c.setLineDash([]);
    c.fillStyle = '#3d3835'; c.fillRect(p.x, p.y, p.w, PLAT_H);
    c.fillStyle = '#5a5450'; c.fillRect(p.x, p.y, p.w, 3);
    c.fillStyle = '#1d1a18'; for (let x = 4; x < p.w - 8; x += 12) c.fillRect(p.x + x, p.y + 5, 7, 6);
  }
})();
// knuste glas-tanke med "prøver" i – her kom mutanterne fra
function tank(c, x) {
  const w = 90, h = 220, y = GROUND - h - 34;
  c.fillStyle = '#1f1c1a'; c.fillRect(x - 10, GROUND - 34, w + 20, 34); c.fillRect(x - 10, y - 20, w + 20, 22);
  c.fillStyle = 'rgba(70,150,80,0.16)'; c.fillRect(x, y + 70, w, h - 70);
  c.fillStyle = 'rgba(20,45,25,0.55)';
  c.beginPath(); c.ellipse(x + w / 2, y + h - 60, 18, 42, 0, 0, 6.3); c.fill();
  c.beginPath(); c.arc(x + w / 2 + 3, y + h - 112, 14, 0, 6.3); c.fill();
  c.strokeStyle = 'rgba(170,220,200,0.22)'; c.lineWidth = 2; c.strokeRect(x, y, w, h);
  c.fillStyle = '#100d0c';
  c.beginPath(); c.moveTo(x + 8, y + 20); c.lineTo(x + 28, y + 75); c.lineTo(x + 44, y + 40); c.lineTo(x + 60, y + 95); c.lineTo(x + 82, y + 20); c.closePath(); c.fill();
}

// lys fra loftslamperne (ét færdigt billede, der genbruges)
const lampCv = document.createElement('canvas'); lampCv.width = lampCv.height = 520;
(function () {
  const c = lampCv.getContext('2d'), g = c.createRadialGradient(260, 260, 0, 260, 260, 260);
  g.addColorStop(0, 'rgba(255,225,170,0.22)'); g.addColorStop(1, 'rgba(255,225,170,0)');
  c.fillStyle = g; c.fillRect(0, 0, 520, 520);
})();
const lamps = Array.from({ length: 9 }, (_, i) => ({ x: 220 + i * 410, flick: i % 3 === 1 }));

// mørke kanter rundt om skærmen
const vigCv = document.createElement('canvas'); vigCv.width = VW; vigCv.height = VH;
(function () {
  const c = vigCv.getContext('2d'), g = c.createRadialGradient(VW / 2, VH / 2, VH * 0.35, VW / 2, VH / 2, VW * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.75)');
  c.fillStyle = g; c.fillRect(0, 0, VW, VH);
})();
// røde kanter når livet er lavt (pulserer med hjerteslaget)
const redVigCv = document.createElement('canvas'); redVigCv.width = VW; redVigCv.height = VH;
(function () {
  const c = redVigCv.getContext('2d'), g = c.createRadialGradient(VW / 2, VH / 2, VH * 0.3, VW / 2, VH / 2, VW * 0.68);
  g.addColorStop(0, 'rgba(150,0,0,0)'); g.addColorStop(1, 'rgba(150,0,0,0.8)');
  c.fillStyle = g; c.fillRect(0, 0, VW, VH);
})();

// ---------- kamera ----------
const cam = { x: 0, shake: 0 };
function shake(v) { if (settings.shake) cam.shake = Math.min(26, cam.shake + v); }

// ---------- flyvende tekst ("HOVEDSKUD!", "+25 LIV" ...) ----------
let texts = [];
function floatText(x, y, str, color = '#fff', size = 22, life = 1.1) { texts.push({ x, y, str, color, size, life, max: life }); }
function updateTexts(dt) {
  for (const t of texts) { t.life -= dt; t.y -= 40 * dt; }
  texts = texts.filter(t => t.life > 0);
}
function drawTexts(c) {
  c.textAlign = 'center';
  for (const t of texts) {
    const k = t.life / t.max, pop = 1 + Math.max(0, k - 0.8) * 2;
    c.globalAlpha = Math.min(1, k * 2.5);
    c.font = `900 ${Math.round(t.size * pop)}px Impact, 'Arial Black', sans-serif`;
    c.fillStyle = '#000'; c.fillText(t.str, t.x + 2, t.y + 2);
    c.fillStyle = t.color; c.fillText(t.str, t.x, t.y);
  }
  c.globalAlpha = 1;
}
