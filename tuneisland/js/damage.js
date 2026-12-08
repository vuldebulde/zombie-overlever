'use strict';
// ===== Tune Island – skader i 4 zoner (for, bag, venstre, højre), 0..1 hver =====
// Stød giver skade efter energi (pr. kg bil) og bilens holdbarhed. Let skade = intet; meget skade = lavere topfart og
// bilen trækker til en side; 100 % = "kører på fælgen" (maks 40 km/t). Aldrig game over. Reparation nulstiller alt.

const DMG_K = 0.006;                                                  // skade pr. (J/kg) energi ved holdbarhed 1
const zoneOf = a => {                                                 // vinkel i bilens ramme: 0 = for, π = bag, +π/2 = venstre
  if (typeof a === 'string') return a;
  const c = Math.cos(a), s = Math.sin(a);
  return c > 0.7071 ? 'f' : c < -0.7071 ? 'b' : s > 0 ? 'l' : 'r';
};
function applyImpact(dmg, angle, energy, durability) {
  if (!(energy > 0)) return 0;
  const z = zoneOf(angle), d = energy * DMG_K / Math.max(0.3, durability || 1);
  dmg[z] = Math.min(1, dmg[z] + d);
  return d;
}
// stød mod verden (b.hit fra fysikken): energi = ½·(fart ind − 3 m/s)²
function worldImpact(dmg, hit, durability) {
  const v = Math.max(0, hit.speedIn - 3);
  return applyImpact(dmg, hit.zone, 0.5 * v * v, durability);
}
// hård landing (b.land = lodret fart ved landing): lidt skade for og bag
function landImpact(dmg, land, durability) {
  const v = Math.max(0, land - 9);
  if (!v) return 0;
  applyImpact(dmg, 'f', 0.25 * v * v, durability);
  return applyImpact(dmg, 'b', 0.25 * v * v, durability);
}
function dmgTotal(d) { const m = Math.max(d.f, d.b, d.l, d.r); return Math.min(1, Math.max(0.8 * m, (d.f + d.b + d.l + d.r) / 2.2)); }
function damageFx(d) {
  const total = dmgTotal(d);
  return {
    total,
    topMul: 1 - 0.3 * Math.max(0, total - 0.4) / 0.6,
    pull: Math.max(-1, Math.min(1, (d.r - d.l) * 1.2)) * sstepD(0.3, 0.8, total),
    limp: total >= 1,
    parts: { bumperF: d.f > 0.35, bumperB: d.b > 0.35, mirrors: d.l > 0.3 || d.r > 0.3, mirrorL: d.l > 0.3, mirrorR: d.r > 0.3, spoiler: d.b > 0.5, hood: d.f > 0.6 },
    cracked: total > 0.4,
    smoke: d.f > 0.6 || total > 0.7,
    zones: { f: d.f, b: d.b, l: d.l, r: d.r },                       // til buler i 3D-modellen
  };
}
// kaldes af carStats (tuning.js): skaden ændrer bilens tal
function damageStats(st, d) {
  if (!d) return;
  const fx = damageFx(d);
  st.topMul = fx.topMul; st.pull = fx.pull; st.limp = fx.limp;
}
function clearDamage(d) { d.f = d.b = d.l = d.r = 0; return d; }
function sstepD(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
