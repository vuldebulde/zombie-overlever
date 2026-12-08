'use strict';
// ===== Void Roller – butikken: mønter fra hver tur og opgraderinger der varer for altid =====

const SHOP_ITEMS = [
  { id: 'shield', icon: '🛡️', name: 'Bubble Shield', desc: 'Smash through one red block per level, every run', cost: [120, 300] },
  { id: 'magnet', icon: '🧲', name: 'Crystal Magnet', desc: 'Grab crystals from further away',                cost: [60, 140, 260] },
  { id: 'easy',   icon: '🐢', name: 'Easy Start',    desc: 'Start 10% slower – speed catches up over 500 m', cost: [80, 200] },
  { id: 'turbo',  icon: '⚡', name: 'Long Boost',    desc: 'Boost stripes last 30% longer',                  cost: [90, 220] },
  { id: 'greed',  icon: '💰', name: 'Greed',         desc: '+15% coins',                                     cost: [150, 300, 500] },
  { id: 'skin',   icon: '🎨', name: 'Ball Skins',    desc: 'New look for your ball: Gold → Ice → Plasma',    cost: [100, 250, 500] },
];
const shop = Shop.create('vr_shop', SHOP_ITEMS);
const up = id => shop.lv(id);
const magnetR = () => 1.2 + 0.9 * up('magnet');
const startMul = () => 1 - 0.1 * up('easy');
const boostTime = () => 1.5 * (1 + 0.3 * up('turbo'));
const skinIdx = () => up('skin');

// mønter for turen indtil nu – og udbetaling, der kun kan ske én gang pr. tur
let paid = true;
function runCoins() { return Math.round((meters / 75 + ball.gems * 0.4) * (1 + 0.15 * up('greed'))); }
function payout() {
  if (paid) return 0;
  paid = true;
  const n = runCoins();
  shop.earn(n);
  return n;
}
addEventListener('pagehide', payout);
