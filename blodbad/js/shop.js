'use strict';
// ===== Mutant Blodbad – butikken: mønter man tjener i hver runde, og opgraderinger der varer for altid =====
// (selve butikken – gem, køb og kort – ligger i ../shared/shop.js, som alle spillene deler)

const SHOP_ITEMS = [
  { id: 'hp',      icon: '❤️', name: 'Tough Skin',         desc: '+15 max HP',                              cost: [40, 80, 140, 220, 320] },
  { id: 'dmg',     icon: '💥', name: 'Sharper Bullets',    desc: '+8% damage with all weapons',                cost: [50, 100, 170, 260, 380] },
  { id: 'rate',    icon: '🔥', name: 'Quick Trigger',      desc: '+6% fire rate',                       cost: [50, 100, 170, 260, 380] },
  { id: 'gren',    icon: '💣', name: 'Grenade Belt',       desc: '+1 grenade when you start',                 cost: [60, 140, 260] },
  { id: 'patch',   icon: '🩹', name: 'Patch Kit',          desc: '+10 HP after every wave',                 cost: [60, 140, 260] },
  { id: 'arsenal', icon: '🔓', name: 'Armory',             desc: 'Weapons unlock one wave earlier',            cost: [120, 260, 450] },
  { id: 'vamp',    icon: '🩸', name: 'Bloodthirst',        desc: '+1 HP for every mutant you slay',        cost: [100, 220, 400] },
  { id: 'luck',    icon: '🍀', name: 'Lucky',              desc: 'Dead mutants drop health and grenades more often', cost: [80, 180, 320] },
  { id: 'jump',    icon: '🦘', name: 'Triple Jump',        desc: 'One extra jump in mid-air',                   cost: [400] },
  { id: 'nade',    icon: '🧨', name: 'Bigger Grenades',    desc: '+15% blast size and damage',                cost: [80, 180, 320] },
  { id: 'pierce',  icon: '🗡️', name: 'Piercing Bullets',   desc: 'Pistol and machine gun go through +1 mutant', cost: [150, 350] },
  { id: 'combo',   icon: '⏱️', name: 'Longer Combo',       desc: 'Combos last half a second longer', cost: [60, 140, 260] },
  { id: 'life',    icon: '🐦‍🔥', name: 'Second Life',        desc: 'Get back up once per run',       cost: [900] },
  { id: 'greed',   icon: '💰', name: 'Greed',              desc: '+15% coins',                             cost: [150, 300, 500] },
];
const shop = Shop.create('mb_shop', SHOP_ITEMS);
const up = id => shop.lv(id);

// opgraderingernes virkning samlet ét sted
const dmgMul = () => 1 + 0.08 * up('dmg');
const rateMul = () => 1 + 0.06 * up('rate');
const nadeMul = () => 1 + 0.15 * up('nade');
const comboTime = () => 2.4 + 0.5 * up('combo');
const unlockWave = W => Math.max(1, W.unlock - up('arsenal'));

// mønter for runden indtil nu – og udbetaling, der kun kan ske én gang pr. runde
let paid = true;                                   // ingen runde i gang endnu
// kvadratroden af pointene: combo'er giver stadig flere mønter, men én lang runde kan ikke købe hele butikken
function runCoins() { return Math.round((Math.sqrt(score) * 1.2 + (wave - 1) * 8) * (1 + 0.15 * up('greed'))); }
function payout() {
  if (paid) return 0;
  paid = true;
  const n = runCoins();
  shop.earn(n);
  return n;
}
addEventListener('pagehide', payout);              // lukker man fanen midt i en runde, får man stadig sine mønter
