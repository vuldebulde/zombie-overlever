'use strict';
// ===== Blood Road – butikken: mønter fra hver tur og opgraderinger til bilen der varer for altid =====

const SHOP_ITEMS = [
  { id: 'armor',    icon: '🛡️', name: 'Armor Plating',  desc: '+25 car HP',                                        cost: [50, 110, 190, 300] },
  { id: 'engine',   icon: '⚙️', name: 'Big Engine',     desc: '+8% top speed and faster acceleration',             cost: [60, 140, 260] },
  { id: 'tank',     icon: '⛽', name: 'Bigger Tank',    desc: '+20% fuel capacity',                                cost: [50, 120, 220] },
  { id: 'economy',  icon: '🍃', name: 'Fuel Saver',     desc: '12% less fuel use',                                 cost: [60, 140, 260] },
  { id: 'nitro',    icon: '🚀', name: 'Nitro Tank',     desc: '+30% nitro, and it refills faster',                 cost: [50, 120, 220] },
  { id: 'plow',     icon: '🔱', name: 'Spiked Plow',    desc: 'Zombies do 20% less damage · tanks go down at lower speed', cost: [80, 180, 320] },
  { id: 'gun',      icon: '💥', name: 'Heavy Rounds',   desc: '+20% gun damage',                                   cost: [50, 110, 190, 300] },
  { id: 'firerate', icon: '🔫', name: 'Fast Gun',       desc: '+12% fire rate',                                    cost: [60, 140, 260] },
  { id: 'cooling',  icon: '❄️', name: 'Gun Cooling',    desc: '+25% shots before the gun overheats',               cost: [50, 120, 220] },
  { id: 'tires',    icon: '🛞', name: 'Grippy Tires',   desc: 'Sharper steering and less sliding on oil',          cost: [50, 120, 220] },
  { id: 'magnet',   icon: '🧲', name: 'Scrap Magnet',   desc: 'Pull in scrap and fuel from farther away',          cost: [60, 140, 260] },
  { id: 'repair',   icon: '🔧', name: 'Self-Repair',    desc: 'The car repairs itself: +0.35 HP per second',       cost: [100, 220, 400] },
  { id: 'greed',    icon: '💰', name: 'Greed',          desc: '+15% coins',                                        cost: [150, 300, 500] },
];
const shop = Shop.create('br_shop', SHOP_ITEMS);
const up = id => shop.lv(id);

// opgraderingernes virkning samlet ét sted
const carMax = () => 100 + 25 * up('armor');
const topSpeed = () => 400 * (1 + 0.08 * up('engine'));
const accel = () => 230 * (1 + 0.15 * up('engine'));
const fuelMax = () => 100 * (1 + 0.2 * up('tank'));
const fuelRate = () => (1 + meters / 9000) * (1 - 0.12 * up('economy'));     // bilen bruger mere jo længere man er nået
const nitroMax = () => 100 * (1 + 0.3 * up('nitro'));
const nitroRegen = () => 4 * (1 + 0.3 * up('nitro'));
const plowMul = () => 1 - 0.2 * up('plow');
const tankKillV = () => 330 - 40 * up('plow');
const gunDmg = () => 15 * (1 + 0.2 * up('gun'));
const fireRate = () => 9 * (1 + 0.12 * up('firerate'));
const heatShots = () => 28 * (1 + 0.25 * up('cooling'));
const coolRate = () => 38;
const tireGrip = () => 1 + 0.12 * up('tires');
const magnetR = () => 60 + 45 * up('magnet');

// mønter for turen indtil nu – og udbetaling, der kun kan ske én gang pr. tur
let paid = true;
function runCoins() { return Math.round((meters / 80 + kills * 0.15 + scrap * 0.3 + bossKills * 30) * (1 + 0.15 * up('greed'))); }
function payout() {
  if (paid) return 0;
  paid = true;
  const n = runCoins();
  shop.earn(n);
  return n;
}
addEventListener('pagehide', payout);
