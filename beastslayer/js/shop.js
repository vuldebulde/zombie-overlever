'use strict';
// ===== Beast Slayer – butikken: mønter fra hver runde og opgraderinger der varer for altid =====

const SHOP_ITEMS = [
  // --- Stats: din krop og dit våben ---
  { id: 'vitality',  group: 'Stats', icon: '❤️', name: 'Vitality',       desc: '+15 max HP',                                         cost: [50, 110, 190, 300] },
  { id: 'power',     group: 'Stats', icon: '💥', name: 'Power',          desc: '+10% damage',                                        cost: [50, 110, 190, 300] },
  { id: 'trigger',   group: 'Stats', icon: '🔫', name: 'Quick Trigger',  desc: '+8% fire rate',                                      cost: [60, 140, 260] },
  { id: 'dashcd',    group: 'Stats', icon: '💨', name: 'Quick Dash',     desc: 'Dash recharges 10% faster',                          cost: [50, 120, 220] },
  { id: 'boots',     group: 'Stats', icon: '👟', name: 'Light Boots',    desc: '+6% move speed',                                     cost: [50, 120, 220] },
  { id: 'armor',     group: 'Stats', icon: '🛡️', name: 'Thick Skin',     desc: 'Take 8% less damage',                                cost: [70, 160, 300] },
  { id: 'crit',      group: 'Stats', icon: '🎯', name: 'Sharp Eye',      desc: '+5% chance to deal double damage',                   cost: [60, 140, 260] },
  { id: 'heal',      group: 'Stats', icon: '🧪', name: 'Field Medic',    desc: 'Heal 10% more between bosses',                       cost: [50, 120, 220] },
  { id: 'thornmail', group: 'Stats', icon: '🌵', name: 'Thorn Mail',     desc: 'A boss that hurts you takes 30 damage back',         cost: [80, 180, 320] },
  { id: 'evadetr',   group: 'Stats', icon: '🌀', name: 'Evasion Training', desc: '+3% chance to dodge a hit completely',            cost: [90, 200, 360] },
  { id: 'dashx',     group: 'Stats', icon: '⚡', name: 'Dash Charge',    desc: '+1 dash charge – dash twice in a row',               cost: [350] },
  // --- Run: hver runde ---
  { id: 'reroll',    group: 'Run', icon: '🔄', name: 'Card Reroll',      desc: '+1 reroll of the upgrade cards per run',             cost: [80, 200] },
  { id: 'choice',    group: 'Run', icon: '🃏', name: 'Extra Card',       desc: 'Choose from 4 cards instead of 3',                   cost: [250] },
  { id: 'start',     group: 'Run', icon: '🎁', name: 'Head Start',       desc: 'Pick a free card before the first boss',             cost: [120, 300] },
  { id: 'revive',    group: 'Run', icon: '💚', name: 'Second Wind',      desc: 'Get back up with half your HP (once per level, per run)', cost: [400, 900] },
  { id: 'greed',     group: 'Run', icon: '💰', name: 'Greed',            desc: '+15% coins',                                         cost: [150, 300, 500] },
  { id: 'luck',      group: 'Run', icon: '🍀', name: 'Lucky Draw',       desc: 'Rare, epic and legendary cards show up more often',  cost: [120, 260, 450] },
  { id: 'hearts',    group: 'Run', icon: '💗', name: 'Heart Drops',      desc: 'Wounded bosses drop hearts – each heals 5',          cost: [100, 220, 380] },
  { id: 'bounty',    group: 'Run', icon: '🏆', name: 'Boss Bounty',      desc: '+8 coins for every boss slain',                      cost: [100, 220, 380] },
  { id: 'spirit',    group: 'Run', icon: '👻', name: 'Spirit Companion', desc: 'A little spirit floats beside you and shoots',       cost: [200, 400, 700] },
  { id: 'shortcut',  group: 'Run', icon: '🗺️', name: 'Shortcut',         desc: 'Start in a world you have reached (choose it under Weapons)', cost: [300, 700] },
  { id: 'memory',    group: 'Run', icon: '🧠', name: 'Card Memory',      desc: 'Your first card choice of a run always holds a rare+ card (level 2: first two)', cost: [150, 350] },
  // --- Endless: ingen top, men hvert trin giver lidt mindre ---
  { id: 'e_might',   group: 'Endless', icon: '⚔️', name: 'Might',   desc: 'More damage – no limit, but it slows down (up to +60%)',    endless: { base: 150, mul: 1.15 } },
  { id: 'e_vigor',   group: 'Endless', icon: '💪', name: 'Vigor',   desc: 'More max HP – no limit, but it slows down (up to +150)',    endless: { base: 150, mul: 1.15 } },
  { id: 'e_haste',   group: 'Endless', icon: '⏱️', name: 'Haste',   desc: 'Faster shooting – no limit, but it slows down (up to +40%)', endless: { base: 200, mul: 1.15 } },
  { id: 'e_fortune', group: 'Endless', icon: '💎', name: 'Fortune', desc: 'More coins – no limit, but it slows down (up to +100%)',     endless: { base: 200, mul: 1.15 } },
];
const shop = Shop.create('bs_shop', SHOP_ITEMS);
const up = id => shop.lv(id);
const healBetween = () => 0.3 + 0.1 * up('heal');
// de uendelige varer: et loft man nærmer sig (Shop.asymp), så de aldrig ødelægger spillet
const mightK = () => 1 + Shop.asymp(up('e_might'), 0.6);
const vigorHp = () => Math.round(Shop.asymp(up('e_vigor'), 150));
const hasteK = () => 1 + Shop.asymp(up('e_haste'), 0.4);
const fortuneK = () => 1 + Shop.asymp(up('e_fortune'), 1);

// mønter for runden indtil nu – og udbetaling, der kun kan ske én gang pr. runde
let paid = true;
function runCoins() {
  return Math.round((bossesKilled * 22 + dmgDealt / 500) * (1 + 0.15 * up('greed')) * coinMul() * fortuneK())
    + firstKills * FIRST_KILL_COINS + bonusCoins + 8 * up('bounty') * bossesKilled;   // Boss Bounty er et fast beløb pr. boss
}
function payout() {
  if (paid) return 0;
  paid = true;
  const n = runCoins();
  shop.earn(n);
  return n;
}
addEventListener('pagehide', payout);
