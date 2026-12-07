'use strict';
// ===== Udbrud – butikken: mønter man tjener i hver runde, og opgraderinger der varer for altid =====
// (selve butikken – gem, køb og kort – ligger i ../shared/shop.js, som alle spillene deler)
// Opgraderingerne virker i alle spiltilstande. Sandkassen giver ingen mønter, Mareridt giver ×1,5.

const SHOP_ITEMS = [
  { id: 'hp',     icon: '❤️', name: 'Tough Skin',          desc: '+15 max HP',                                cost: [40, 80, 140, 220, 320] },
  { id: 'dmg',    icon: '💥', name: 'Sharper Bullets',     desc: '+8% damage with your weapons',                  cost: [50, 100, 170, 260, 380] },
  { id: 'scrap',  icon: '🔩', name: 'Scrap Stash',         desc: '+15 scrap when you start',                   cost: [40, 80, 140, 220, 320] },
  { id: 'walls',  icon: '🧱', name: 'Reinforced Walls',    desc: 'Wood walls, gates and steel walls +10% HP',       cost: [50, 100, 170, 260, 380] },
  { id: 'turret', icon: '🗼', name: 'Better Turrets',      desc: 'Turrets +10% damage',                          cost: [60, 120, 200, 300, 440] },
  { id: 'bunker', icon: '🏠', name: 'Bunker Armor',        desc: 'Bunker +15% HP',                         cost: [80, 180, 320] },
  { id: 'repair', icon: '🔧', name: 'Cheap Repairs',       desc: 'Repairs cost 15% less',              cost: [60, 140, 260] },
  { id: 'gren',   icon: '💣', name: 'Grenade Belt',        desc: '+1 grenade at the start (and room for one more)', cost: [60, 140, 260] },
  { id: 'saw',    icon: '🪚', name: 'Sharper Saw Blades',  desc: 'Saw blades +15% damage',                     cost: [60, 140, 260] },
  { id: 'mine',   icon: '💥', name: 'Stronger Mines',      desc: 'Landmines +15% blast and damage',        cost: [60, 140, 260] },
  { id: 'loot',   icon: '⛏️', name: 'Better Looting',      desc: '+15% scrap from scrap piles and dawn',      cost: [80, 180, 320] },
  { id: 'speed',  icon: '🏃', name: 'Light Boots',         desc: '+5% speed',                                  cost: [60, 140, 260] },
  { id: 'day',    icon: '⏰', name: 'Longer Days',         desc: 'Days last 10% longer',                   cost: [80, 180, 320] },
  { id: 'greed',  icon: '💰', name: 'Greed',               desc: '+15% coins',                               cost: [150, 300, 500] },
];
const shop = Shop.create('ud_shop', SHOP_ITEMS);
const up = id => shop.lv(id);

// opgraderingernes virkning samlet ét sted
const dmgMul = () => 1 + 0.08 * up('dmg');
const turretMul = () => 1 + 0.1 * up('turret');
const sawMul = () => 1 + 0.15 * up('saw');
const mineMul = () => 1 + 0.15 * up('mine');
const lootMul = () => (mode.lootMul ?? 1) * (1 + 0.15 * up('loot'));
const speedMul = () => 1 + 0.05 * up('speed');
const grenMax = () => 5 + up('gren');
const bunkerHp = () => Math.round(900 * (1 + 0.15 * up('bunker')));
const WALLS = ['wood', 'gate', 'steel'];
const buildHp = def => Math.round(def.hp * (WALLS.includes(def.id) ? 1 + 0.1 * up('walls') : 1));
function repairCost(b) {
  const missing = 1 - b.hp / b.maxHp;
  return Math.max(1, Math.ceil((b === bunker ? 80 : b.def.cost) * missing * (1 - 0.15 * up('repair'))));
}

// mønter for runden indtil nu – og udbetaling, der kun kan ske én gang pr. runde
let paid = true;                                   // ingen runde i gang endnu
function runCoins() {
  if (mode.sandbox) return 0;
  const survived = mode.siege ? Math.max(0, day - 1) : stats.nights;     // Belejring: overståede bølger
  return Math.round((survived * (mode.siege ? 30 : 50) + stats.kills / 3 + stats.bosses * 15) * (mode.id === 'mareridt' ? 1.5 : 1) * (1 + 0.15 * up('greed')));
}
function payout() {
  if (paid) return 0;
  paid = true;
  const n = runCoins();
  shop.earn(n);
  return n;
}
addEventListener('pagehide', payout);              // lukker man fanen midt i en runde, får man stadig sine mønter
