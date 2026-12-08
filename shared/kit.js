'use strict';
// ===== Fælles motor til de nye spil (Rooftop Sniper, Blood Road, Beast Slayer) =====
// Skærm (1280×720 skaleret til vinduet), små hjælpere, input, lyd-primitiver, flyvende tekst, rystelse,
// skærme (menu/pause/...), indstillinger, butiks-skærm og spil-løkken.
// Spillet selv definerer:  update(dt), draw(c), doAct(act), onKey(code)   – og valgfrit onBlur(), onWheel(d)

const VW = 1280, VH = 720;
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
// Spillet regner altid i 1280×720, men lærredet har skærmens rigtige antal pixels (RS = pixels pr. spil-pixel),
// så det er skarpt på fx en Retina-skærm. RS_MAX falder til 1, hvis computeren ikke kan følge med (kitPerf).
let RS = 1, RS_MAX = 2;
cv.width = VW; cv.height = VH;
function fit() {
  const s = Math.min(innerWidth / VW, innerHeight / VH);
  cv.style.width = VW * s + 'px'; cv.style.height = VH * s + 'px';
  RS = Math.round(clampRS(s * (globalThis.devicePixelRatio || 1)) * 100) / 100;
  const w = Math.round(VW * RS), h = Math.round(VH * RS);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
}
function clampRS(v) { return Math.max(1, Math.min(RS_MAX, v || 1)); }
addEventListener('resize', fit); fit();
function applyRS(c) { c.setTransform(RS, 0, 0, RS, 0, 0); c.imageSmoothingQuality = 'high'; }
// glidende snit af billedtiden over 2 s – er det over 25 ms (under 40 fps) med ekstra pixels, går vi tilbage til 1×
const kitPerfWin = [];
let kitPerfSum = 0;
function kitPerf(ms) {
  if (!(ms > 0) || ms > 250) return;
  kitPerfWin.push(ms); kitPerfSum += ms;
  while (kitPerfWin.length > 1 && kitPerfSum - kitPerfWin[0] >= 2000) kitPerfSum -= kitPerfWin.shift();
  if (RS > 1 && kitPerfSum >= 1990 && kitPerfSum / kitPerfWin.length > 25) { RS_MAX = 1; fit(); }
}

// ---------- små hjælpere ----------
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const pick = a => a[(Math.random() * a.length) | 0];
const chance = p => Math.random() < p;
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
const fmtNum = n => Math.round(n).toLocaleString('en-US');
const BIG = "Impact, 'Arial Black', sans-serif", SYS = "system-ui, -apple-system, 'Segoe UI', sans-serif";
function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
const kit = { sound: true, shake: true };          // spillets indstillinger skrives herind (useSettings)

// ---------- indstillinger (gemmes i browseren) ----------
function loadSettings(key, defaults) {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { saved = {}; }
  const s = Object.assign({}, defaults, saved);
  Object.defineProperty(s, 'save', { value: () => { try { localStorage.setItem(key, JSON.stringify(s)); } catch (e) {} } });
  return s;
}
let SETTINGS = null;
function useSettings(s) { SETTINGS = s; kit.sound = !!s.sound; kit.shake = !!s.shake; refreshToggles(); }
function refreshToggles() {
  if (!SETTINGS) return;
  document.querySelectorAll('[data-toggle]').forEach(b => {
    const on = !!SETTINGS[b.dataset.toggle]; b.textContent = on ? 'ON' : 'OFF'; b.classList.toggle('sel', on);
  });
}

// ---------- input (kun venstreklik er nødvendigt – ctrl+klik og højreklik tæller som et almindeligt klik) ----------
const keys = {};
const mouse = { x: VW / 2, y: VH / 2, down: false, pressed: false };     // pressed = klikket i denne frame
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (!e.repeat && typeof onKey === 'function') onKey(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
cv.addEventListener('mousemove', e => {
  const r = cv.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * VW / r.width; mouse.y = (e.clientY - r.top) * VH / r.height;
});
cv.addEventListener('mousedown', e => { audioInit(); mouse.down = true; mouse.pressed = true; e.preventDefault(); });
addEventListener('mouseup', () => { mouse.down = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { if (typeof onWheel === 'function') onWheel(Math.sign(e.deltaY)); e.preventDefault(); }, { passive: false });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = false; if (typeof onBlur === 'function') onBlur(); });

// ---------- lyd (laves af browserens lyd-motor – ingen lydfiler) ----------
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
function noise(dur, vol, f0, f1, type = 'lowpass', q = 1, delay = 0) {
  if (!actx || !kit.sound) return;
  const t = actx.currentTime + delay, src = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
  src.buffer = noiseBuf; src.loop = true; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
}
function tone(f0, f1, dur, vol, type = 'sine', delay = 0) {
  if (!actx || !kit.sound) return;
  const t = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
// samme lyd må ikke spilles igen inden for gap ms (ellers larmer det, når 20 zombier dør på én gang)
const sfxLast = {};
function sfxOk(name, gap = 25) {
  if (!actx || !kit.sound) return false;
  const now = performance.now();
  if (now - (sfxLast[name] || 0) < gap) return false;
  sfxLast[name] = now; return true;
}

// ---------- rystelse og flyvende tekst ----------
const cam = { x: 0, y: 0, shake: 0 };
function shake(v) { if (kit.shake) cam.shake = Math.min(26, cam.shake + v); }
function shakeOffset() { const s = cam.shake; return s > 0 ? [rand(-s, s), rand(-s, s)] : [0, 0]; }
let texts = [];
function floatText(x, y, str, color = '#fff', size = 22, life = 1.1) { texts.push({ x, y, str, color, size, life, max: life }); }
function updateTexts(dt) { for (const t of texts) { t.life -= dt; t.y -= 40 * dt; } texts = texts.filter(t => t.life > 0); }
function drawTexts(c) {
  c.textAlign = 'center';
  for (const t of texts) {
    const k = t.life / t.max, pop = 1 + Math.max(0, k - 0.8) * 2;
    c.globalAlpha = Math.min(1, k * 2.5);
    c.font = `${Math.round(t.size * pop)}px ${BIG}`;
    c.fillStyle = '#000'; c.fillText(t.str, t.x + 2, t.y + 2);
    c.fillStyle = t.color; c.fillText(t.str, t.x, t.y);
  }
  c.globalAlpha = 1;
}
// tekst med skygge (til HUD)
function txt(c, s, x, y, size, color, align = 'left', font = BIG) {
  c.font = `${size}px ${font}`; c.textAlign = align;
  c.fillStyle = 'rgba(0,0,0,0.8)'; c.fillText(s, x + 2, y + 2);
  c.fillStyle = color; c.fillText(s, x, y);
}

// ---------- skærme (menu, pause, ...) ----------
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id);
  const pa = document.getElementById('pauseAdmin'); if (pa) pa.style.display = Admin.on ? '' : 'none';
  const ma = document.getElementById('menuAdmin'); if (ma) ma.textContent = Admin.on ? '🛠 ADMIN' : '🔑 ADMIN';
}
document.addEventListener('click', ev => {
  const b = ev.target && ev.target.closest ? ev.target.closest('button') : null;
  if (!b || (b.closest && b.closest('#admin-box'))) return;          // admin-panelets knapper klarer sig selv
  audioInit(); tone(900, 900, 0.03, 0.1, 'square');
  if (b.dataset.toggle && SETTINGS) {
    const k = b.dataset.toggle; SETTINGS[k] = !SETTINGS[k]; SETTINGS.save();
    kit.sound = !!SETTINGS.sound; kit.shake = !!SETTINGS.shake; refreshToggles();
  } else if (b.dataset.act && typeof doAct === 'function') doAct(b.dataset.act);
});
// butikken (selve butikken ligger i shared/shop.js)
function showShopScreen(shop) {
  const coins = document.getElementById('shopCoins');
  const upd = () => { coins.textContent = `You have 🪙 ${fmtNum(shop.coins)} coins`; };
  upd();
  Shop.bind(document.getElementById('shopList'), shop, (id, ok) => {
    if (ok) tone(500, 1100, 0.15, 0.25, 'triangle'); else tone(220, 90, 0.2, 0.2, 'sawtooth');
    upd();
  });
  show('shop');
}

// ---------- løkken ----------
function kitDrawFrame(dt) { applyRS(ctx); update(dt); draw(ctx); }
function startLoop() {
  let last = 0;
  function frame(t) {
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
    if (last && typeof document !== 'undefined' && !document.hidden) kitPerf(t - last);
    last = t;
    kitDrawFrame(dt);
    mouse.pressed = false;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
