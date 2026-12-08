'use strict';
// ===== Beast Slayer – kort: efter hver boss vælger man 1 af 3 opgraderinger, der gælder resten af runden =====
// rar = sjældenhed (c almindelig · r sjælden · e episk · l legendarisk), needs = våben-egenskab kortet kræver (fx 'proj' = rigtige kugler)
const CARDS = [
  { id: 'dmg',     icon: '💥', name: 'Heavy Bullets',    desc: '+20% damage',                                  max: 5, rar: 'c', needs: null },
  { id: 'rate',    icon: '🔫', name: 'Trigger Finger',   desc: '+15% fire rate',                               max: 5, rar: 'c', needs: null },
  { id: 'hp',      icon: '❤️', name: 'Vitality',         desc: '+25 max HP and heal 25',                       max: 8, rar: 'c', needs: null },
  { id: 'speed',   icon: '👟', name: 'Fleet Foot',       desc: '+12% move speed',                              max: 3, rar: 'c', needs: null },
  { id: 'dash',    icon: '💨', name: 'Swift Dash',       desc: 'Dash recharges 25% faster',                    max: 3, rar: 'c', needs: null },
  { id: 'regen',   icon: '🌿', name: 'Regeneration',     desc: 'Heal 1 HP every 2 seconds',                    max: 3, rar: 'c', needs: null },
  { id: 'ricochet',icon: '🏓', name: 'Ricochet',         desc: 'Bullets bounce off walls (+1 bounce)',         max: 3, rar: 'c', needs: 'proj' },
  { id: 'big',     icon: '🔴', name: 'Big Bullets',      desc: 'Bigger bullets and +10% damage',               max: 2, rar: 'c', needs: 'proj' },
  { id: 'velocity',icon: '➡️', name: 'Velocity',         desc: '+30% bullet speed and range',                  max: 2, rar: 'c', needs: 'proj' },
  { id: 'thorns',  icon: '🌵', name: 'Thorns',           desc: 'When you get hit, the nearest boss takes 40 damage', max: 3, rar: 'c', needs: null },
  { id: 'coin',    icon: '🪙', name: 'Lucky Coin',       desc: '+20% coins this run',                          max: 3, rar: 'c', needs: null },
  { id: 'iron',    icon: '🪨', name: 'Iron Skin',        desc: 'Take 7% less damage',                          max: 3, rar: 'c', needs: null },
  { id: 'breath',  icon: '🌬️', name: 'Second Breath',    desc: 'Heal 15% more after each boss',                max: 2, rar: 'c', needs: null },
  { id: 'multi',   icon: '🔱', name: 'Spread Shot',      desc: '+1 bullet per shot (each does 75% damage)',    max: 2, rar: 'r', needs: 'proj' },
  { id: 'pierce',  icon: '🗡️', name: 'Piercing',         desc: 'Bullets go through 1 more enemy',              max: 3, rar: 'r', needs: 'proj' },
  { id: 'leech',   icon: '🩸', name: 'Bloodthirst',      desc: 'Heal 1 HP for every 60 damage you deal',       max: 3, rar: 'r', needs: null },
  { id: 'crit',    icon: '🎯', name: 'Deadeye',          desc: '+12% chance to deal double damage',            max: 4, rar: 'r', needs: null },
  { id: 'dashhit', icon: '⚡', name: 'Shock Dash',       desc: 'Dashing through enemies deals 60 damage',      max: 2, rar: 'r', needs: null },
  { id: 'homing',  icon: '🧲', name: 'Homing',           desc: 'Bullets curve toward the target',              max: 2, rar: 'r', needs: 'proj' },
  { id: 'fire',    icon: '🔥', name: 'Incendiary',       desc: 'Hits set the boss on fire',                    max: 3, rar: 'r', needs: null },
  { id: 'venom',   icon: '🐍', name: 'Venom',            desc: 'Hits poison the boss – the poison stacks',     max: 3, rar: 'r', needs: null },
  { id: 'frost',   icon: '❄️', name: 'Frost Rounds',     desc: 'Every hit slows the boss a little (up to 30%)', max: 2, rar: 'r', needs: null },
  { id: 'execute', icon: '🪦', name: 'Execute',          desc: '+50% damage to bosses under 25% HP',           max: 2, rar: 'r', needs: null },
  { id: 'adren',   icon: '💉', name: 'Adrenaline',       desc: 'Under 35% HP: +30% fire rate and move speed',  max: 2, rar: 'r', needs: null },
  { id: 'evade',   icon: '🌀', name: 'Evasion',          desc: '8% chance to dodge a hit',                     max: 3, rar: 'r', needs: null },
  { id: 'after',   icon: '👥', name: 'Afterimage',       desc: 'Dashing leaves an image of you that explodes', max: 2, rar: 'r', needs: null },
  { id: 'ddash',   icon: '⏩', name: 'Double Dash',      desc: 'Two dash charges',                             max: 1, rar: 'r', needs: null },
  { id: 'over',    icon: '🔋', name: 'Overcharge',       desc: 'Every 8th shot deals 4× damage',               max: 2, rar: 'r', needs: 'proj' },
  { id: 'boom',    icon: '🧨', name: 'Explosive Rounds', desc: 'Bullets explode for 35% splash damage',        max: 2, rar: 'e', needs: 'proj' },
  { id: 'shield',  icon: '🛡️', name: 'Bone Shield',      desc: 'Blocks the first hit in every boss fight',     max: 1, rar: 'e', needs: null },
  { id: 'chain',   icon: '🌩️', name: 'Chain Lightning',  desc: 'Every 6th hit jumps to 3 more targets',        max: 2, rar: 'e', needs: null },
  { id: 'skulls',  icon: '💀', name: 'Orbiting Skulls',  desc: 'A skull circles you – it bites and blocks enemy shots', max: 3, rar: 'e', needs: null },
  { id: 'wolf',    icon: '🐺', name: 'Spirit Wolf',      desc: 'A ghost wolf hunts the boss for you',          max: 2, rar: 'e', needs: null },
  { id: 'glass',   icon: '🍷', name: 'Glass Cannon',     desc: '+45% damage, but −25% max HP',                 max: 1, rar: 'e', needs: null },
  { id: 'berserk', icon: '😡', name: 'Berserker',        desc: '+30% fire rate, but no healing between bosses', max: 1, rar: 'e', needs: null },
  { id: 'phoenix', icon: '🪶', name: 'Phoenix',          desc: 'Once per run: rise again with full HP and a wave of fire', max: 1, rar: 'l', needs: null },
  { id: 'twin',    icon: '🔁', name: 'Twin Gun',         desc: 'Every shot also fires backwards',              max: 1, rar: 'l', needs: 'proj' },
  { id: 'godslayer', icon: '👑', name: 'Godslayer',      desc: '+4% damage for every boss slain this run (up to +100%)',     max: 1, rar: 'l', needs: null },
  { id: 'midas',   icon: '✨', name: 'Midas',            desc: '+50% coins, and hard hits knock coins out of bosses', max: 1, rar: 'l', needs: null },
];
const RARITY_W = { c: 60, r: 28, e: 10, l: 2 };
const RARITY_NAME = { c: 'COMMON', r: 'RARE', e: 'EPIC', l: 'LEGENDARY' };
let cards = {}, choices = [], rerollsLeft = 0, pickTitle = '', pickReason = '';
const card = id => cards[id] || 0;

// hvert trin i Lucky Draw flytter 8 point fra almindelig til sjælden +4, episk +3, legendarisk +1
function rarityWeights(luck = 0) { const k = Math.max(0, luck); return { c: RARITY_W.c - 8 * k, r: RARITY_W.r + 4 * k, e: RARITY_W.e + 3 * k, l: RARITY_W.l + 1 * k }; }
function rollRarity(luck = 0, only = null) {
  const w = rarityWeights(luck), keys = Object.keys(w).filter(k => !only || only.includes(k));
  let r = Math.random() * keys.reduce((s, k) => s + w[k], 0);
  for (const k of keys) if ((r -= w[k]) <= 0) return k;
  return keys[keys.length - 1];
}
const cardFits = c => !c.needs || weapon.tags.includes(c.needs);       // virker kortet med det valgte våben?
function drawChoices(rareFirst = false) {
  const open = CARDS.filter(c => card(c.id) < c.max && cardFits(c));
  const n = Math.min(open.length, 3 + up('choice'));
  const list = [];
  while (list.length < n) {
    const left = open.filter(c => !list.includes(c)), rars = [...new Set(left.map(c => c.rar))];
    const want = rareFirst && !list.length && rars.some(r => r !== 'c') ? rars.filter(r => r !== 'c') : rars;   // Card Memory: første kort er sjældent+
    const rar = rollRarity(up('luck'), want);
    list.push(pick(left.filter(c => c.rar === rar)));
  }
  return list;
}
function applyCard(id) {
  cards[id] = card(id) + 1;
  if (id === 'hp') { player.max = maxHp(); player.hp = Math.min(player.max, player.hp + 25); }
  if (id === 'glass') { player.max = maxHp(); player.hp = Math.min(player.max, player.hp); }
  if (id === 'shield') player.shield = true;
}
const healAfterBoss = () => card('berserk') ? 0 : healBetween() + 0.15 * card('breath');
const coinMul = () => 1 + 0.2 * card('coin') + 0.5 * card('midas');
// ekstra skade fra kortene – lægges på i hitBoss/tickDamage (så bulletDmg() og butikstallene er uændrede)
function playerMul(t) {
  let m = (1 + 0.1 * card('big')) * (card('glass') ? 1.45 : 1) * (1 + Math.min(1, 0.04 * card('godslayer') * bossesKilled));   // loft +100 % (25 bosser)
  if (card('execute') && t && t.def && t.hp < t.max * 0.25) m *= 1 + 0.5 * card('execute');
  return m;
}
// det der sker, når et af spillerens skud rammer: ild, gift, frost, kædelyn og Midas-mønter
let bonusCoins = 0;
function onHitEffects(t, n, hx, hy) {
  if (t.dead) return;
  if (t.def && !t.decoy) {
    if (card('fire')) t.burn = { dps: 0.6 * baseDmg() * card('fire'), t: 3 };
    if (card('venom')) { const cap = 6 * card('venom'); t.venom = { n: Math.min(cap, (t.venom ? t.venom.n : 0) + 1), dps: 0.12 * baseDmg(), t: 4 }; }
    if (card('frost')) t.frost = Math.min(0.15 * card('frost'), (t.frost || 0) + 0.025);
    if (card('midas') && n >= 2.5 * baseDmg() && chance(0.3)) { bonusCoins++; floatText(hx, hy - 20, '+1 🪙', '#ffd860', 16, 0.8); }
  }
  if (card('chain') && ++player.hitN % (card('chain') >= 2 ? 4 : 6) === 0) chainZap(t, n * 0.6);
}
// valg-skærmen (knapperne er almindelige HTML-knapper – kun venstreklik)
function renderPick() {
  document.getElementById('pickTitle').textContent = pickTitle;
  document.getElementById('pickSub').textContent = pickReason;
  document.getElementById('cards').innerHTML = choices.map((c, i) =>
    `<button class="card rar-${c.rar}" data-act="pick${i}"><span class="cr">${RARITY_NAME[c.rar]}</span><span class="ci">${c.icon}</span><span class="cn">${c.name}</span><span class="cd">${c.desc}</span>` +
    `<span class="cl">${card(c.id) ? `Level ${card(c.id)} → ${card(c.id) + 1}` : 'NEW'} · press ${i + 1}</span></button>`).join('');
  const rb = document.getElementById('rerollBtn');
  rb.style.display = rerollsLeft > 0 ? '' : 'none';
  rb.textContent = `🔄 REROLL (${rerollsLeft} left) · R`;
}
