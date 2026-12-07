'use strict';
// ===== Beast Slayer – kort: efter hver boss vælger man 1 af 3 opgraderinger, der gælder resten af runden =====
const CARDS = [
  { id: 'dmg',     icon: '💥', name: 'Heavy Bullets',    desc: '+20% damage',                                  max: 5 },
  { id: 'rate',    icon: '🔫', name: 'Trigger Finger',   desc: '+15% fire rate',                               max: 5 },
  { id: 'multi',   icon: '🔱', name: 'Spread Shot',      desc: '+1 bullet per shot (each does 75% damage)',    max: 2 },
  { id: 'pierce',  icon: '🗡️', name: 'Piercing',         desc: 'Bullets go through 1 more enemy',              max: 3 },
  { id: 'hp',      icon: '❤️', name: 'Vitality',         desc: '+25 max HP and heal 25',                       max: 8 },
  { id: 'dash',    icon: '💨', name: 'Swift Dash',       desc: 'Dash recharges 25% faster',                    max: 3 },
  { id: 'speed',   icon: '👟', name: 'Fleet Foot',       desc: '+12% move speed',                              max: 3 },
  { id: 'leech',   icon: '🩸', name: 'Bloodthirst',      desc: 'Heal 1 HP for every 60 damage you deal',       max: 3 },
  { id: 'crit',    icon: '🎯', name: 'Deadeye',          desc: '+12% chance to deal double damage',            max: 4 },
  { id: 'boom',    icon: '🧨', name: 'Explosive Rounds', desc: 'Bullets explode for 35% splash damage',        max: 2 },
  { id: 'regen',   icon: '🌿', name: 'Regeneration',     desc: 'Heal 1 HP every 2 seconds',                    max: 3 },
  { id: 'shield',  icon: '🛡️', name: 'Bone Shield',      desc: 'Blocks the first hit in every boss fight',     max: 1 },
  { id: 'dashhit', icon: '⚡', name: 'Shock Dash',       desc: 'Dashing through enemies deals 60 damage',      max: 2 },
];
let cards = {}, choices = [], rerollsLeft = 0, pickTitle = '', pickReason = '';
const card = id => cards[id] || 0;

function drawChoices() {
  const open = CARDS.filter(c => card(c.id) < c.max);
  const n = Math.min(open.length, 3 + up('choice'));
  const list = [];
  while (list.length < n) { const c = pick(open); if (!list.includes(c)) list.push(c); }
  return list;
}
function applyCard(id) {
  cards[id] = card(id) + 1;
  if (id === 'hp') { player.max = maxHp(); player.hp = Math.min(player.max, player.hp + 25); }
  if (id === 'shield') player.shield = true;
}
// valg-skærmen (knapperne er almindelige HTML-knapper – kun venstreklik)
function renderPick() {
  document.getElementById('pickTitle').textContent = pickTitle;
  document.getElementById('pickSub').textContent = pickReason;
  document.getElementById('cards').innerHTML = choices.map((c, i) =>
    `<button class="card" data-act="pick${i}"><span class="ci">${c.icon}</span><span class="cn">${c.name}</span><span class="cd">${c.desc}</span>` +
    `<span class="cl">${card(c.id) ? `Level ${card(c.id)} → ${card(c.id) + 1}` : 'NEW'} · press ${i + 1}</span></button>`).join('');
  const rb = document.getElementById('rerollBtn');
  rb.style.display = rerollsLeft > 0 ? '' : 'none';
  rb.textContent = `🔄 REROLL (${rerollsLeft} left) · R`;
}
