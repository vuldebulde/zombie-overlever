'use strict';
// ===== Udbrud – kerne: skærm, input, lyd og kamera =====

const VW = 1280, VH = 720;                       // skærmens størrelse i spillet (skaleres til vinduet)
const TILE = 40, GW = 64, GH = 64;               // kortet er 64 x 64 felter á 40 pixels
const WORLD = GW * TILE;
const ZG = 1300;                                 // tyngdekraft for ting der flyver op i luften (blod, kropsdele)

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
const hyp = Math.hypot;
function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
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
try { saved = JSON.parse(localStorage.getItem('ud_settings') || '{}'); } catch (e) { saved = {}; }
const settings = Object.assign({ gore: 2, sound: true, screenBlood: true, shake: true }, saved);
const saveSettings = () => localStorage.setItem('ud_settings', JSON.stringify(settings));
const GORE_MUL = [0.45, 1, 1.7];                 // NORMAL, MEGET, EKSTREMT
const goreMul = () => GORE_MUL[settings.gore] ?? 1;

// ---------- input ----------
const keys = {};
const mouse = { x: VW / 2, y: VH / 2, down: false, rdown: false, click: false, rclick: false };
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (!e.repeat) onKey(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
cv.addEventListener('mousemove', e => {
  const r = cv.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * VW / r.width; mouse.y = (e.clientY - r.top) * VH / r.height;
});
// på Mac er ctrl+klik det samme som højreklik (og to-finger-klik på pladen giver button 2)
let ctrlClick = false;
function onMouseDown(e) {
  audioInit();
  if (e.button === 2 || (e.button === 0 && e.ctrlKey)) { mouse.rdown = true; mouse.rclick = true; ctrlClick = e.button === 0; }
  else if (e.button === 0) { mouse.down = true; mouse.click = true; }
}
function onMouseUp(e) {
  if (e.button === 0) { if (ctrlClick) { ctrlClick = false; mouse.rdown = false; } else mouse.down = false; }
  if (e.button === 2) mouse.rdown = false;
}
cv.addEventListener('mousedown', onMouseDown);
addEventListener('mouseup', onMouseUp);
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { onWheel(Math.sign(e.deltaY)); e.preventDefault(); }, { passive: false });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = mouse.rdown = false; onBlur(); });

// ---------- lyd (laves af lyd-motoren, ingen filer) ----------
let actx = null, master = null, noiseBuf = null;
function audioInit() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = actx.createDynamicsCompressor(); comp.connect(actx.destination);
    master = actx.createGain(); master.gain.value = 0.5; master.connect(comp);
    noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { actx = null; }
}
function noise(dur, vol, f0, f1, type = 'lowpass', q = 1, delay = 0) {
  const t = actx.currentTime + delay, src = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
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
const SFX_GAP = { mg: 50, turret: 60, hit: 35, squish: 45, splat: 70, growl: 500, saw: 110, wood: 70, metal: 70, spit: 120, acid: 90, loot: 140, dig: 300 };
function sfx(name, vol = 1) {
  if (!settings.sound || !actx) return;
  const now = performance.now();
  if (now - (sfxLast[name] || 0) < (SFX_GAP[name] ?? 25)) return;
  sfxLast[name] = now;
  switch (name) {
    case 'pistol': noise(0.14, 0.45, 3000, 300); tone(220, 70, 0.07, 0.18, 'square'); break;
    case 'shotgun': noise(0.38, 0.8, 2200, 110); tone(120, 40, 0.22, 0.38, 'sawtooth'); break;
    case 'mg': noise(0.09, 0.38, 3500, 500); tone(260, 90, 0.05, 0.11, 'square'); break;
    case 'turret': noise(0.07, 0.22 * vol, 4200, 900); tone(340, 160, 0.04, 0.06 * vol, 'square'); break;
    case 'hit': noise(0.08, 0.3, 900, 200, 'bandpass', 2); break;
    case 'squish': noise(0.2, 0.5 * vol, 700, 110, 'bandpass', 3); tone(140, 45, 0.15, 0.22 * vol); break;
    case 'splat': noise(0.5, 0.8 * vol, 1100, 60, 'lowpass', 4); tone(110, 28, 0.38, 0.4 * vol); break;
    case 'boom': noise(1.1, 1, 1400, 40); tone(70, 22, 0.9, 0.8); break;
    case 'hurt': tone(300, 110, 0.25, 0.3, 'sawtooth'); break;
    case 'heart': tone(75, 45, 0.12, 0.5); tone(66, 40, 0.1, 0.36, 'sine', 0.17); break;
    case 'build': noise(0.06, 0.35, 1800, 600, 'bandpass', 3); tone(420, 300, 0.05, 0.12, 'square'); noise(0.06, 0.3, 1600, 500, 'bandpass', 3, 0.09); break;
    case 'wood': noise(0.07, 0.35 * vol, 900, 300, 'bandpass', 3); tone(240, 130, 0.06, 0.1 * vol, 'triangle'); break;
    case 'metal': noise(0.06, 0.25 * vol, 5200, 2600, 'bandpass', 6); tone(1150 + Math.random() * 350, 850, 0.07, 0.05 * vol, 'square'); break;
    case 'break': noise(0.5, 0.7, 1600, 80); tone(120, 35, 0.35, 0.3, 'triangle'); break;
    case 'saw': noise(0.25, 0.4, 3200, 1400, 'bandpass', 2); tone(900, 700, 0.2, 0.06, 'sawtooth'); break;
    case 'pickup': tone(700, 1200, 0.08, 0.12, 'triangle'); break;
    case 'loot': noise(0.15, 0.25, 2500, 800, 'bandpass', 2); tone(500, 750, 0.1, 0.1, 'square'); break;
    case 'click': tone(900, 900, 0.03, 0.1, 'square'); break;
    case 'deny': tone(180, 120, 0.15, 0.15, 'square'); break;
    case 'night': tone(110, 55, 1.6, 0.3, 'sawtooth'); tone(165, 82, 1.6, 0.2, 'sawtooth', 0.1); noise(1.4, 0.2, 400, 80); break;
    case 'dawn': [392, 494, 587, 784].forEach((f, i) => tone(f, f, 0.5, 0.08, 'triangle', i * 0.12)); break;
    case 'growl': tone(rand(70, 110), rand(40, 60), 0.5, 0.14, 'sawtooth'); noise(0.5, 0.09, 500, 200, 'bandpass', 5); break;
    case 'spit': noise(0.25, 0.3, 1500, 400, 'bandpass', 3); tone(300, 120, 0.18, 0.08); break;
    case 'acid': noise(0.4, 0.3, 4000, 900, 'highpass'); break;
    case 'dig': noise(0.4, 0.25, 300, 120, 'lowpass', 2); break;
    case 'cut': noise(0.5, 0.8, 2600, 90, 'bandpass', 1.5); tone(180, 35, 0.4, 0.35, 'sawtooth'); break;
  }
}

// ---------- kamera ----------
const cam = { x: 0, y: 0, shake: 0 };
function shake(v) { if (settings.shake) cam.shake = Math.min(24, cam.shake + v); }

// ---------- flyvende tekst ----------
let texts = [];
function floatText(x, y, str, color = '#fff', size = 20, life = 1.1) { texts.push({ x, y, str, color, size, life, max: life }); }
function updateTexts(dt) {
  for (const t of texts) { t.life -= dt; t.y -= 34 * dt; }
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
