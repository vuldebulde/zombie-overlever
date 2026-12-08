'use strict';
// ===== Tune Island – tuning: dele, dæk, skydere, udseende og bilens tal (carStats) =====
// Hk-delene deler bilens "luft til loftet" (maxHp − lager-hk) imellem sig: fuldt tunet = præcis maxHp (tuning-loftet).
// Derfor giver et trin meget på en Supra (980 hk luft) og lidt på en Tesla (80 hk luft).
const HP_SHARE = { engine: 0.30, turbo: 0.40, exhaust: 0.12, ecu: 0.18 };
const PARTS = [
  { id: 'engine', name: 'Engine', max: 5, base: 300, hp: true, info: 'More power' },
  { id: 'turbo', name: 'Turbo', max: 5, base: 350, hp: true, info: 'Lots more power – kicks in after a moment' },
  { id: 'exhaust', name: 'Exhaust', max: 3, base: 150, hp: true, info: 'A bit more power (and a louder car)' },
  { id: 'ecu', name: 'ECU', max: 3, base: 180, hp: true, info: 'Smarter engine computer' },
  { id: 'nitro', name: 'Nitro tank', max: 4, base: 220, info: 'Hold Shift for a boost – refills while you drift' },
  { id: 'weight', name: 'Weight reduction', max: 5, base: 220, info: '−4 % weight per level (a bit less durable)' },
  { id: 'brakes', name: 'Brakes', max: 4, base: 120, info: 'Stop shorter · unlocks brake balance' },
  { id: 'gearbox', name: 'Gearbox', max: 3, base: 180, info: 'Quicker acceleration · unlocks gearing' },
  { id: 'diff', name: 'Differential', max: 2, base: 300, info: 'Open → limited slip → locked: easier to drift' },
  { id: 'suspension', name: 'Suspension', max: 3, base: 150, info: 'More grip · unlocks tuning sliders' },
  { id: 'tirewidth', name: 'Tire width', max: 3, base: 120, info: 'Wider tires, more grip' },
  { id: 'rwd', name: 'RWD conversion', max: 1, base: 2500, only: ['skyline', 'impreza'], info: 'Rear-wheel drive – made for drifting' },
];
const PART_BY_ID = Object.fromEntries(PARTS.map(p => [p.id, p]));
// dæk: grip = greb på asfalt, drift = ekstra drift-lyst, sg = greb pr. underlag
const TIRES = {
  street: { name: 'Street', price: 0, grip: 1.0, drift: 0, sg: { asphalt: 1, dirt: 0.75, grass: 0.65, sand: 0.55 } },
  sport: { name: 'Sport', price: 900, grip: 1.08, drift: -0.1, sg: { asphalt: 1, dirt: 0.7, grass: 0.6, sand: 0.5 } },
  drift: { name: 'Drift', price: 700, grip: 0.94, drift: 0.25, sg: { asphalt: 1, dirt: 0.75, grass: 0.65, sand: 0.55 } },
  offroad: { name: 'Off-road', price: 1000, grip: 0.92, drift: 0.05, sg: { asphalt: 0.95, dirt: 1.0, grass: 0.95, sand: 0.95 } },
};
// skydere: gratis når delen (req) er købt; req ['look','wing'] = kræver en vinge
const SLIDERS = [
  { key: 'steer', name: 'Steering angle', min: -1, max: 1, def: 0, req: ['suspension', 1], lo: 'Calm', hi: 'Sharp' },
  { key: 'tirePressF', name: 'Tire pressure front', min: -1, max: 1, def: 0, req: null, lo: 'Soft', hi: 'Hard' },
  { key: 'tirePressR', name: 'Tire pressure rear', min: -1, max: 1, def: 0, req: null, lo: 'Soft', hi: 'Hard' },
  { key: 'camber', name: 'Camber', min: 0, max: 1, def: 0, req: ['suspension', 1], lo: 'None', hi: 'Max' },
  { key: 'rideHeight', name: 'Ride height', min: -1, max: 1, def: 0, req: ['suspension', 1], lo: 'Low', hi: 'High' },
  { key: 'springs', name: 'Springs', min: -1, max: 1, def: 0, req: ['suspension', 2], lo: 'Soft', hi: 'Stiff' },
  { key: 'arb', name: 'Anti-roll bars', min: -1, max: 1, def: 0, req: ['suspension', 2], lo: 'Planted rear', hi: 'Loose rear' },
  { key: 'brakeBias', name: 'Brake balance', min: -1, max: 1, def: 0, req: ['brakes', 1], lo: 'Front', hi: 'Rear' },
  { key: 'gearing', name: 'Gearing', min: -1, max: 1, def: 0, req: ['gearbox', 1], lo: 'Acceleration', hi: 'Top speed' },
  { key: 'downforce', name: 'Downforce', min: 0, max: 1, def: 0, req: ['look', 'wing'], lo: 'Low', hi: 'High' },
  { key: 'boost', name: 'Turbo boost', min: 0.5, max: 1, def: 1, req: ['turbo', 1], lo: 'Smooth', hi: 'Full' },
];
const SLIDER_BY_KEY = Object.fromEntries(SLIDERS.map(s => [s.key, s]));
// udseende: [id, navn, grundpris]; prisen skaleres lidt efter bilens pris (lookPrice)
const PAINT_COLORS = [['#c81e1e', 'Red'], ['#f07a12', 'Orange'], ['#f0c419', 'Yellow'], ['#8bd12a', 'Lime'], ['#1f9e4a', 'Green'],
  ['#2bd9ff', 'Cyan'], ['#2b4fd6', 'Blue'], ['#1c2f5e', 'Navy'], ['#8a5bff', 'Purple'], ['#ff2bd6', 'Pink'], ['#f4f4f0', 'White'],
  ['#9aa1a8', 'Silver'], ['#3a3d42', 'Gunmetal'], ['#111114', 'Black']];
const LOOKS = {
  paint: { name: 'Paint finish', items: [['gloss', 'Gloss', 0], ['matte', 'Matte', 600], ['metallic', 'Metallic', 900], ['pearl', 'Pearl', 1400], ['chameleon', 'Chameleon', 3000]] },
  color: { name: 'Color', items: [['stock', 'Factory color', 0], ...PAINT_COLORS.map(([c, n]) => [c, n, 300])] },
  rims: { name: 'Rims', items: [['stock', 'Stock', 0], ['5spoke', '5-spoke', 500], ['mesh', 'Mesh', 800], ['deep', 'Deep dish', 900], ['turbine', 'Turbine', 1100], ['split', 'Split 6', 1300]] },
  rimColor: { name: 'Rim color', items: [['silver', 'Silver', 0], ['black', 'Black', 200], ['white', 'White', 200], ['bronze', 'Bronze', 300], ['gold', 'Gold', 400], ['red', 'Red', 300]] },
  spoiler: { name: 'Spoiler', items: [['stock', 'Stock', 0], ['none', 'No spoiler', 0], ['lip', 'Lip', 400], ['duck', 'Ducktail', 600], ['wing', 'Wing', 900], ['gt', 'GT wing', 1600]] },
  kit: { name: 'Body kit', items: [['stock', 'Stock', 0], ['street', 'Street kit', 1200], ['wide', 'Wide body', 3000]] },
  neon: { name: 'Underglow', items: [['none', 'None', 0], ['#ff2bd6', 'Pink', 800], ['#2bd9ff', 'Cyan', 800], ['#3bff6a', 'Green', 800], ['#ff8a1e', 'Orange', 800], ['#8a5bff', 'Purple', 800]] },
  tint: { name: 'Window tint', items: [['none', 'None', 0], ['light', 'Light', 200], ['dark', 'Dark', 400]] },
  stripes: { name: 'Stripes', items: [['none', 'None', 0], ['racing', 'Racing stripes', 500], ['side', 'Side stripe', 400]] },
  number: { name: 'Race number', items: [['none', 'None', 0], ['7', '#7', 300], ['13', '#13', 300], ['21', '#21', 300], ['42', '#42', 300], ['86', '#86', 300], ['99', '#99', 300]] },
  sticker: { name: 'Stickers', items: [['none', 'None', 0], ['turbofox', 'TURBOFOX', 350], ['apexowl', 'APEX OWL', 350], ['sideways', 'SIDEWAYS CO.', 350],
    ['raven', 'REDLINE RAVEN', 450], ['island', 'ISLAND SPEED', 300], ['boost', 'BOOST BROS', 450]] },
  badge: { name: 'Model name on the back', items: [['on', 'On', 0], ['off', 'Off', 0]] },
};
const LOOK_DEFAULT = { paint: 'gloss', color: 'stock', rims: 'stock', rimColor: 'silver', spoiler: 'stock', kit: 'stock', neon: 'none',
  tint: 'none', stripes: 'none', number: 'none', sticker: 'none', badge: 'on' };

function clampT(v, a, b) { return v < a ? a : v > b ? b : v; }
const priceMul = car => 0.5 + car.price / 40000;
function maxLevel(car, partId) { const p = PART_BY_ID[partId]; return !p || (p.only && !p.only.includes(car.id)) ? 0 : p.max; }
function partPrice(car, partId, level) { return Math.round(PART_BY_ID[partId].base * 1.7 ** (level - 1) * priceMul(car)); }
function tirePrice(car, type) { return Math.round(TIRES[type].price * priceMul(car)); }
function lookItem(kind, value) { const k = LOOKS[kind]; return k ? k.items.find(i => i[0] === value) || null : null; }
function lookPrice(car, kind, value) { const it = lookItem(kind, value); return it ? Math.round(it[2] * (0.6 + car.price / 60000)) : null; }
function blankEntry(id) {
  return { parts: {}, tires: 'street', ownedTires: ['street'], drive: null, sliders: {}, presets: [null, null, null],
    looks: Object.assign({}, LOOK_DEFAULT), ownedLooks: [], dmg: { f: 0, b: 0, l: 0, r: 0 } };
}
function partLevel(car, e, id) { return clampT(Math.round(+((e && e.parts) || {})[id] || 0), 0, maxLevel(car, id)); }
function hasWing(car, e) { const s = ((e && e.looks) || {}).spoiler || 'stock'; return s === 'wing' || s === 'gt' || (s === 'stock' && ['wing', 'gt'].includes(car.body.wing)); }
function sliderUnlocked(car, e, key) {
  const S = SLIDER_BY_KEY[key]; if (!S) return false;
  if (!S.req) return true;
  if (S.req[0] === 'look') return hasWing(car, e);
  return partLevel(car, e, S.req[0]) >= S.req[1];
}
function sliderValue(car, e, key) {
  const S = SLIDER_BY_KEY[key], v = +((e && e.sliders) || {})[key];
  return sliderUnlocked(car, e, key) && Number.isFinite(v) ? clampT(v, S.min, S.max) : S.def;
}

// Bilens tal (Task 1-formen, som fysikken bruger) ud fra bil + garage-post
function carStats(carId, entry) {
  const c = carById(carId) || CARS[0], e = entry || blankEntry(c.id);
  const lv = id => partLevel(c, e, id), sl = key => sliderValue(c, e, key);
  const tire = TIRES[e.tires] || TIRES.street;
  // kraft
  const boost = sl('boost'), room = c.maxHp - c.hp;
  let prog = 0;
  for (const id in HP_SHARE) prog += HP_SHARE[id] * lv(id) / PART_BY_ID[id].max * (id === 'turbo' ? boost : 1);
  const hp = c.hp + room * prog, turboHp = room * HP_SHARE.turbo * lv('turbo') / 5 * boost;
  // greb og balance (balance > 0 = baghjul griber mest → stabil; < 0 = løs bagende → drift)
  const pF = sl('tirePressF'), pR = sl('tirePressR'), rh = sl('rideHeight'), sp = sl('springs'), arb = sl('arb'), df = sl('downforce');
  let grip = c.grip * tire.grip * (1 + 0.04 * lv('suspension')) * (1 + 0.05 * lv('tirewidth'));
  grip *= (1 - 0.02 * Math.abs(pF)) * (1 - 0.02 * Math.abs(pR)) * (1 + 0.03 * sl('camber')) * (1 - 0.03 * rh) * (1 + 0.02 * sp) * (1 + 0.08 * df);
  const balance = clampT(0.25 * pF - 0.25 * pR - 0.25 * arb, -0.8, 0.8);
  const driftBias = clampT(c.driftBias + tire.drift + 0.15 * lv('diff') + 0.08 * pR + 0.05 * arb, 0, 1.2);
  const surfaceGrip = {};
  for (const s in tire.sg) {
    let g = tire.sg[s];
    if (s !== 'asphalt') g = g + (1 - g) * c.offroad * 0.6 + 0.08 * rh - 0.06 * sp;
    surfaceGrip[s] = clampT(g, 0.3, 1.05);
  }
  // fart
  const gear = sl('gearing');
  const topSpeed = Math.min(125, c.topKmh / 3.6 * Math.cbrt(hp / c.hp) * (1 + 0.1 * gear) * (1 - 0.05 * df));
  const st = {
    mass: c.kg * (1 - 0.04 * lv('weight')), hp, drive: lv('rwd') && e.drive === 'RWD' ? 'RWD' : c.drive,
    grip, brake: c.brake * (1 + 0.12 * lv('brakes')) * (1 - 0.05 * sl('camber')), topSpeed,
    steerMax: c.steer * (1 + 0.25 * sl('steer')), driftBias, surfaceGrip, nitroCap: lv('nitro'),
    accel: (1 + 0.04 * lv('gearbox')) * (1 - 0.12 * gear), balance, brakeBias: sl('brakeBias'),
    turbo: lv('turbo') ? { share: turboHp / hp, lag: 0.25 + 0.06 * lv('turbo') * boost } : null,
    dur: c.dur * (1 - 0.05 * lv('weight')), limp: false, topMul: 1, pull: 0,
  };
  if (typeof damageStats === 'function') damageStats(st, e.dmg);       // skader (Task 5): topMul, pull, limp
  return st;
}

// Klasse-tal 100..999: kraft pr. vægt (45 %), topfart (25 %), greb (20 %), bremser (10 %)
function classOf(pi) { return pi < 400 ? 'D' : pi < 550 ? 'C' : pi < 700 ? 'B' : pi < 800 ? 'A' : pi < 900 ? 'S' : 'S+'; }
function classIndex(st) {
  const pw = st.hp / st.mass * 1000;
  const sA = Math.log(Math.max(pw, 50) / 50) / Math.log(20);
  const T = (st.topSpeed * 3.6 - 100) / 350;
  const H = clampT((st.grip - 0.8) / 0.5, 0, 1), B = clampT((st.brake - 0.7) / 0.7, 0, 1);
  const pi = clampT(Math.round(100 + 900 * (0.45 * sA + 0.25 * T + 0.2 * H + 0.1 * B)), 100, 999);
  return { pi, cls: classOf(pi) };
}
