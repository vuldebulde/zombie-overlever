'use strict';
// ===== Beast Slayer – butikken: mønter fra hver runde og opgraderinger der varer for altid =====

const SHOP_ITEMS = [
  { id: 'vitality', icon: '❤️', name: 'Vitality',      desc: '+15 max HP',                                cost: [50, 110, 190, 300] },
  { id: 'power',    icon: '💥', name: 'Power',         desc: '+10% damage',                               cost: [50, 110, 190, 300] },
  { id: 'trigger',  icon: '🔫', name: 'Quick Trigger', desc: '+8% fire rate',                             cost: [60, 140, 260] },
  { id: 'dashcd',   icon: '💨', name: 'Quick Dash',    desc: 'Dash recharges 10% faster',                 cost: [50, 120, 220] },
  { id: 'boots',    icon: '👟', name: 'Light Boots',   desc: '+6% move speed',                            cost: [50, 120, 220] },
  { id: 'armor',    icon: '🛡️', name: 'Thick Skin',    desc: 'Take 8% less damage',                       cost: [70, 160, 300] },
  { id: 'crit',     icon: '🎯', name: 'Sharp Eye',     desc: '+5% chance to deal double damage',          cost: [60, 140, 260] },
  { id: 'heal',     icon: '🧪', name: 'Field Medic',   desc: 'Heal 10% more between bosses',              cost: [50, 120, 220] },
  { id: 'reroll',   icon: '🔄', name: 'Card Reroll',   desc: '+1 reroll of the upgrade cards per run',    cost: [80, 200] },
  { id: 'choice',   icon: '🃏', name: 'Extra Card',    desc: 'Choose from 4 cards instead of 3',          cost: [250] },
  { id: 'start',    icon: '🎁', name: 'Head Start',    desc: 'Pick a free card before the first boss',    cost: [120, 300] },
  { id: 'revive',   icon: '💚', name: 'Second Wind',   desc: 'Get back up once per run with half your HP', cost: [400] },
  { id: 'greed',    icon: '💰', name: 'Greed',         desc: '+15% coins',                                cost: [150, 300, 500] },
];
const shop = Shop.create('bs_shop', SHOP_ITEMS);
const up = id => shop.lv(id);
const healBetween = () => 0.3 + 0.1 * up('heal');

// mønter for runden indtil nu – og udbetaling, der kun kan ske én gang pr. runde
let paid = true;
function runCoins() { return Math.round((bossesKilled * 22 + dmgDealt / 500) * (1 + 0.15 * up('greed'))); }
function payout() {
  if (paid) return 0;
  paid = true;
  const n = runCoins();
  shop.earn(n);
  return n;
}
addEventListener('pagehide', payout);
