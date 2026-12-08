'use strict';
// ===== Void Roller – banen: en uendelig række segmenter (4 m lange), der laves løbende foran kuglen =====
// Koordinater: z = frem (meter), x = til siden, y = op. Hvert segment har midtlinje (x, y), bredde w og indhold.
// Generatorens regler (tjekkes af bot-testen): hver række blokke har et hul på mindst 2,2 m (også når flyttende
// blokke er yderst), hvert hul i banen har et hop-felt lige før sig, og et hul er højst 2 segmenter langt.

const SEG = 4, ROAD_W = 7, AHEAD = 220;
let segs = [], gen = null;

function resetTrack() {
  segs = [];
  gen = { x: 0, dx: 0, tdx: 0, y: 0, dy: -0.04, tdy: -0.04, bend: 10, hill: 12, plan: [] };
  ensureTrack(0);
}
function ensureTrack(z) {
  const need = Math.ceil((z + AHEAD) / SEG) + 2;
  while (segs.length < need) addSeg();
}
function segAt(z) { const i = Math.floor(z / SEG); return i >= 0 ? segs[i] || null : null; }

// midtlinjen glider jævnt mellem segmenternes punkter
function trackLerp(z, key) {
  if (!segs.length) return 0;
  const f = Math.max(0, z / SEG), i = Math.floor(f), t = f - i;
  const a = segs[Math.min(i, segs.length - 1)], b = segs[Math.min(i + 1, segs.length - 1)];
  return a[key] + (b[key] - a[key]) * t;
}
const trackX = z => trackLerp(z, 'x');
const trackY = z => trackLerp(z, 'y');
function trackW(z) { const s = segAt(Math.max(0, z)); return s ? s.w : ROAD_W; }
function isHole(z) { const s = segAt(z); return !!(s && s.hole); }

// hvor langt en flyttende blok er fra sin midte lige nu (runT = turens tid, står stille i pause)
function blockX(b) { return b.x + (b.amp ? b.amp * Math.sin(runT * (b.f || 1.5) + b.ph) : 0); }

// ---------- generatoren ----------
function addSeg() {
  const i = segs.length, z = i * SEG, d = Math.min(1, z / 5000);
  // sving og bakker: et nyt mål med jævne mellemrum, og hældningen glider langsomt derhen
  if (--gen.bend <= 0) { gen.bend = randi(6, 18); gen.tdx = chance(0.25) ? 0 : rand(-1, 1) * (0.07 + 0.13 * d); }
  if (--gen.hill <= 0) { gen.hill = randi(8, 20); gen.tdy = rand(-0.2, 0.06); }
  gen.dx += clamp(gen.tdx - gen.dx, -0.012, 0.012);
  gen.dy += clamp(gen.tdy - gen.dy, -0.015, 0.015);
  if (i > 0) { gen.x += gen.dx * SEG; gen.y += gen.dy * SEG; }
  if (!gen.plan.length) planPiece(z, d);
  const p = gen.plan.shift();
  segs.push({ i, z, x: gen.x, y: gen.y, w: p.w || ROAD_W, hole: !!p.hole, pad: p.pad || null, tunnel: !!p.tunnel,
    blocks: p.blocks || [], gems: p.gems || [] });
}

const gem = (x, dz = SEG / 2) => ({ x, dz, got: false });
const blk = (a, b) => ({ x: (a + b) / 2, dz: SEG / 2, w: b - a, amp: 0, ph: 0 });

// én række blokke med et sikkert hul et tilfældigt sted (gx = hullets midte, valgfri)
function rowBlocks(w, d, gx) {
  const gw = lerp(3.4, 2.4, d) + rand(0, 0.4);
  if (gx === undefined) gx = rand(-w / 2 + gw / 2, w / 2 - gw / 2);
  gx = clamp(gx, -w / 2 + gw / 2, w / 2 - gw / 2);
  const out = [], a = gx - gw / 2, b = gx + gw / 2, emptySide = chance(0.25) ? randi(0, 1) : -1;
  const fill = (l, r) => {
    const L = r - l; if (L < 0.6) return;
    if (L > 2.8 && chance(0.5)) { const m = l + L * rand(0.4, 0.6); out.push(blk(l, m - 0.3), blk(m + 0.3, r)); }
    else out.push(blk(l, r));
  };
  if (emptySide !== 0) fill(-w / 2, a);
  if (emptySide !== 1) fill(b, w / 2);
  if (!out.length) fill(-w / 2, a), fill(b, w / 2);
  return { blocks: out, gems: chance(0.35) ? [gem(gx)] : [] };
}
// hvor mange segmenter der skal være mellem forhindringer, så man kan nå at styre ved den fart
const spacing = z => Math.max(2, Math.ceil(baseSpeed(z) * 0.45 / SEG));

const PIECES = [
  { id: 'row',    w: () => 3,   min: 0 },
  { id: 'slalom', w: () => 2,   min: 250 },
  { id: 'mover',  w: () => 1.5, min: 500 },
  { id: 'narrow', w: () => 1,   min: 350 },
  { id: 'gap',    w: () => 1.3, min: 300 },
  { id: 'boost',  w: () => 0.6, min: 200 },
  { id: 'gems',   w: () => 1.2, min: 0 },
  { id: 'tunnel', w: () => 0.6, min: 400 },
];
function planPiece(z, d) {
  const P = gen.plan, clear = (n, extra) => { for (let k = 0; k < n; k++) P.push(Object.assign({}, extra)); };
  if (z < 80) { clear(20); return; }                                    // rolig start
  const ok = PIECES.filter(p => z >= p.min), tot = ok.reduce((s, p) => s + p.w(), 0);
  let r = Math.random() * tot, pc = ok[0];
  for (const p of ok) { if ((r -= p.w()) <= 0) { pc = p; break; } }
  const sp = spacing(z);
  switch (pc.id) {
    case 'row': P.push(rowBlocks(ROAD_W, d)); break;
    case 'slalom': {
      const n = randi(3, 4 + Math.round(d * 2)), side = chance(0.5) ? 1 : -1;
      for (let k = 0; k < n; k++) {
        const gx = (k % 2 ? 1 : -1) * side * (ROAD_W / 2 - 1.5 - rand(0, 0.5));
        P.push(rowBlocks(ROAD_W, d, gx)); if (k < n - 1) clear(sp - 1);
      }
      break;
    }
    case 'mover': {
      const n = randi(1, 2 + Math.round(d));
      for (let k = 0; k < n; k++) {
        const bw = rand(1.6, 2.4);
        P.push({ blocks: [{ x: 0, dz: SEG / 2, w: bw, amp: ROAD_W / 2 - bw / 2 - 0.1, ph: rand(0, 6.28), f: rand(1.1, 1.5 + d * 0.8) }] });
        if (k < n - 1) clear(sp);
      }
      break;
    }
    case 'narrow': {
      const n = randi(5, 10), w = lerp(4.6, 3.2, d), mid = (ROAD_W + w) / 2;
      P.push({ w: mid });
      for (let k = 0; k < n; k++) P.push({ w, gems: k % 2 ? [gem(0)] : [] });
      P.push({ w: mid });
      break;
    }
    case 'gap': {
      P.push({ pad: 'jump' });
      clear(d > 0.35 && chance(0.5) ? 2 : 1, { hole: true });
      P.push({ gems: [gem(-1.5)] }, { gems: [gem(0)] }, { gems: [gem(1.5)] });   // landing: altid fri
      break;
    }
    case 'boost': {
      P.push({ pad: 'boost' });
      for (let k = 0; k < 4; k++) P.push({ gems: [gem(0)] });
      clear(3);
      break;
    }
    case 'gems': {
      const n = randi(5, 8), ph = rand(0, 6);
      for (let k = 0; k < n; k++) P.push({ gems: [gem(Math.sin(ph + k * 0.8) * 2.2)] });
      break;
    }
    case 'tunnel': {
      const n = randi(9, 14);
      for (let k = 0; k < n; k++) P.push(Object.assign({ tunnel: true }, k > 1 && k < n - 2 && k % sp === 0 ? rowBlocks(ROAD_W, d) : {}));
      break;
    }
  }
  clear(Math.round(lerp(5, 2, d)) + randi(0, 2));                         // pause før næste stykke
}
