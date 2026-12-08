'use strict';
// ===== Beast Slayer – verdener, rækkefølgen af bosser, og hvilke bosser man nogensinde har dræbt =====
// En runde går gennem verden 1 → 2 → 3. The Butcher er altid først, The Abyss Lord altid sidst; resten blandes inden for
// sin verden hver runde. Når man går ind i en ny verden: ny arena, fuldt liv og 2 kortvalg.

const WORLDS = [
  { n: 1, name: 'THE PIT', sub: 'Where it all began' },
  { n: 2, name: 'THE DROWNED MIRE', sub: 'Something stirs beneath the water' },
  { n: 3, name: 'THE HELLFORGE', sub: 'The floor itself is burning' },
];
const BOSSES = [...BOSSES_W1, ...BOSSES_W2, ...BOSSES_W3];
const BOSS_BY_ID = Object.fromEntries(BOSSES.map(d => [d.id, d]));
const OLD_ORDER = ['butcher', 'brood', 'eye', 'hounds', 'titan'];   // den faste rækkefølge før verdenerne kom
const FIRST_KILL_COINS = 100;
let runOrder = [], slain = new Set(), firstKills = 0;

function shuffled(a) {
  const o = a.slice();
  for (let i = o.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}
function buildOrder() {
  const out = [];
  for (const w of WORLDS) {
    const list = BOSSES.filter(d => d.world === w.n);
    const fixedFirst = list.filter(d => d.id === 'butcher'), fixedLast = list.filter(d => d.id === 'abyss');
    out.push(...fixedFirst, ...shuffled(list.filter(d => d.id !== 'butcher' && d.id !== 'abyss')), ...fixedLast);
  }
  return out;
}
const curWorld = () => (runOrder[bossIdx] || runOrder[0] || BOSSES[0]).world;
const hudLine = () => `WORLD ${curWorld()} · BOSS ${bossIdx + 1}/${BOSSES.length} · LOOP ${loop + 1}`;

// bosser man har dræbt mindst én gang (låser våben op og giver første-drab-bonus)
function loadSlain() {
  let ids = null;
  try { ids = JSON.parse(localStorage.getItem('bs_slain')); } catch (e) { ids = null; }
  if (!Array.isArray(ids)) {                                         // gammel spiller: rekorden siger hvor langt man nåede
    const best = Math.floor(+(localStorage.getItem('bs_best') || 0)) || 0;
    ids = OLD_ORDER.slice(0, Math.max(0, Math.min(5, best)));
  }
  slain = new Set(ids.filter(x => typeof x === 'string'));
}
function markSlain(id) {
  if (!id || slain.has(id)) return false;
  slain.add(id);
  try { localStorage.setItem('bs_slain', JSON.stringify([...slain])); } catch (e) {}
  const w = WEAPONS.find(w => w.unlock === id);                       // et nyt våben er låst op
  if (w) floatText(player.x, player.y - 92, `NEW WEAPON: ${w.icon} ${w.name}`, '#7fe0ff', 24, 2.6);
  return true;
}

// ind i en ny verden: banner, ny arena, fuldt liv og to kort – derefter then()
function enterWorld(w, then) {
  const W = WORLDS[w - 1];
  resetArena(); paintArena(w);
  banner = `WORLD ${w} – ${W.name}`; banner2 = W.sub; bannerT = 2.6; sfx('roar');
  player.hp = player.max; markReached(w);
  openPick(banner, 'Healed to full · pick 2 upgrades for the new world', () => openPick(banner, 'Pick one more upgrade', then));
}

// Shortcut (butikken): start runden i en verden man har nået før. Verden w kræver Shortcut-trin ≥ w−1.
let reached = 1, startWorld = 1;
function loadReached() {
  const n = Math.floor(+(localStorage.getItem('bs_reached') || 0)) || 0;
  const fromSlain = Math.max(1, ...[...slain].map(id => BOSS_BY_ID[id] ? BOSS_BY_ID[id].world : 1));   // har man dræbt en boss i verden 2, har man nået den
  reached = clamp(Math.max(n, fromSlain), 1, WORLDS.length);
}
function markReached(w) {
  if (w <= reached) return;
  reached = w;
  try { localStorage.setItem('bs_reached', String(w)); } catch (e) {}
}
const worldOpen = w => w === 1 || (w >= 2 && w <= WORLDS.length && up('shortcut') >= w - 1 && reached >= w);
function selectStartWorld(w) {
  if (!worldOpen(w)) return false;
  startWorld = w;
  try { localStorage.setItem('bs_startworld', String(w)); } catch (e) {}
  return true;
}
function loadStartWorld() {
  const w = Math.floor(+(localStorage.getItem('bs_startworld') || 1)) || 1;
  startWorld = worldOpen(w) ? w : 1;
}
const SHORTCUT_PICKS = { 1: 0, 2: 4, 3: 8 };                         // gratis kort for at springe verdener over
function worldsHtml() {
  return `<div class="world-pick">${WORLDS.map(W => {
    const open = worldOpen(W.n), on = startWorld === W.n;
    const why = open ? (on ? '✔ START HERE' : W.n > 1 ? `SELECT · ${SHORTCUT_PICKS[W.n]} free cards` : 'SELECT')
      : reached < W.n ? `🔒 Reach world ${W.n} first` : `🔒 Shortcut level ${W.n - 1} (shop)`;
    return `<button class="world-btn${open ? '' : ' locked'}${on ? ' eq' : ''}" data-world="${W.n}"><b>WORLD ${W.n}</b><span>${W.name}</span><span class="wp">${why}</span></button>`;
  }).join('')}</div>`;
}

loadSlain(); loadReached();
