'use strict';
// ===== Rooftop Sniper – butikken: mønter fra hver runde og opgraderinger der varer for altid =====

const SHOP_ITEMS = [
  { id: 'steady',    icon: '🤲', name: 'Steady Hands',      desc: 'The scope sways 15% less',                    cost: [40, 90, 160] },
  { id: 'mag',       icon: '🔫', name: 'Bigger Magazine',   desc: '+1 round in the magazine',                    cost: [60, 140, 260] },
  { id: 'bolt',      icon: '⚙️', name: 'Smooth Bolt',       desc: '12% less time between shots',                 cost: [50, 110, 190, 300] },
  { id: 'reload',    icon: '⏱️', name: 'Fast Reload',       desc: 'Reload 15% faster',                           cost: [50, 110, 200] },
  { id: 'dmg',       icon: '💥', name: 'Hollow Points',     desc: '+20% damage on body shots',                   cost: [50, 110, 190, 300] },
  { id: 'pierce',    icon: '🗡️', name: 'Penetrator Rounds', desc: 'Bullets go through +1 zombie',                cost: [150, 350] },
  { id: 'barricade', icon: '🧱', name: 'Thicker Barricade', desc: '+25 barricade HP',                            cost: [40, 90, 160, 260] },
  { id: 'repair',    icon: '🔧', name: 'Repair Crew',       desc: '+10 barricade HP after every wave',           cost: [60, 140, 260] },
  { id: 'slowmo',    icon: '⏳', name: 'Bullet Time',       desc: 'Headshot slow-motion lasts 30% longer',       cost: [80, 180, 320] },
  { id: 'scope',     icon: '🔭', name: 'Wide Scope',        desc: 'The scope lens is 15% bigger',                cost: [60, 140, 260] },
  { id: 'lungs',     icon: '🫁', name: 'Iron Lungs',        desc: 'Hold your breath 40% longer',                 cost: [50, 120, 220] },
  { id: 'boom',      icon: '🧨', name: 'Explosive Tips',    desc: '10% chance that a shot explodes',             cost: [120, 260, 450] },
  { id: 'greed',     icon: '💰', name: 'Greed',             desc: '+15% coins',                                  cost: [150, 300, 500] },
];
const shop = Shop.create('sn_shop', SHOP_ITEMS);
const up = id => shop.lv(id);

// opgraderingernes virkning samlet ét sted
const swayAmp = () => 9 * (1 - 0.15 * up('steady'));
const magSize = () => 5 + up('mag');
const boltTime = () => 0.85 * (1 - 0.12 * up('bolt'));
const reloadTime = () => 2.1 * (1 - 0.15 * up('reload'));
const bodyDmg = () => 55 * (1 + 0.2 * up('dmg'));
const barricadeMax = () => 100 + 25 * up('barricade');
const slowTime = () => 0.45 * (1 + 0.3 * up('slowmo'));
const lensR = () => 118 * (1 + 0.15 * up('scope'));
const breathMax = () => 2.4 * (1 + 0.4 * up('lungs'));

// mønter for runden indtil nu – og udbetaling, der kun kan ske én gang pr. runde
let paid = true;
function runCoins() { return Math.round(((wave - 1) * 14 + headshots * 1.2 + kills * 0.4 + saved * 5) * (1 + 0.15 * up('greed'))); }
function payout() {
  if (paid) return 0;
  paid = true;
  const n = runCoins();
  shop.earn(n);
  return n;
}
addEventListener('pagehide', payout);
