'use strict';
// ===== Tune Island – drift-point, udfordringer, stjerner, mønter =====
// Drift: bilen glider mere end 12° ved over 30 km/t. Point pr. sekund = vinkel × fart × DRIFT_K × multiplikator;
// multiplikatoren stiger 1 for hver 2 s i kæden (max ×10). Driften "bankes" (→ mønter) efter 1,2 s uden drift;
// et hårdt stød før det taber hele combo'en. Udfordringer startes ved at køre ind i en lysende ring (eller fra kortet).
// Medaljer: første gang man når en ny medalje, gives fuld præmie for hvert nyt trin; en gentagelse giver 20 %.

const DRIFT_ANG = 12 * Math.PI / 180, DRIFT_SPD = 30 / 3.6, DRIFT_IDLE = 1.2, DRIFT_CRASH_E = 8;
const DRIFT_K = 0.08, DRIFT_PER_COIN = 150, STAR_COINS = 250;              // 150 point = 1 mønt (kalibreret med drift-bot: ae86 ≈ 200/min)
const RING_R = 7, CP_R = 12, STAR_R = 3.5;
const KNOCK_COINS = { cone: 1, parked: 5, lamp: 3, smalltree: 2 };   // ødelæggelses-bonus (lille); andre ting 2

const drift = { on: false, pts: 0, mult: 1, chainT: 0, idleT: 0, add: 0, last: null, carry: 0 };   // last: {pts, coins} eller {lost}; carry = mønt-brøkdel til næste drift
const msgs = [];                                                      // beskeder til HUD'en: {text, sub, color, t}
function say(text, sub, color) { msgs.push({ text, sub: sub || '', color: color || '#ffffff', t: 0 }); if (msgs.length > 5) msgs.shift(); }
const fmtN = n => Math.round(n).toLocaleString('en-US');

function resetDrift() { drift.on = false; drift.pts = 0; drift.mult = 1; drift.chainT = 0; drift.idleT = 0; drift.add = 0; }
function coinsForDrift(pts) { return Math.max(0, Math.floor(Math.round(pts) / DRIFT_PER_COIN)); }
function updateDrift(b, dt) {
  drift.add = 0;
  const ang = Math.abs(b.slip);
  if (!b.air && ang > DRIFT_ANG && b.speed > DRIFT_SPD && b.fwd > 0) {
    drift.on = true; drift.idleT = 0; drift.chainT += dt;
    drift.mult = Math.min(10, 1 + Math.floor(drift.chainT / 2));
    const deg = Math.min(60, ang * 180 / Math.PI), kmh = Math.min(250, b.speed * 3.6);
    drift.add = deg * kmh * DRIFT_K * drift.mult * dt;
    drift.pts += drift.add;
    b.nitro = Math.min(1, (b.nitro || 0) + dt * 0.12);               // nitro fyldes op, mens man drifter
  } else if (drift.on && !b.air) {                                    // i luften (hop midt i en drift) holder kæden
    drift.idleT += dt;
    if (drift.idleT > DRIFT_IDLE) bankDrift();
  }
}
function bankDrift() {
  const pts = Math.round(drift.pts), exact = pts / DRIFT_PER_COIN + drift.carry, coins = Math.floor(exact);   // små slæb (FWD) lægges sammen
  drift.carry = Math.min(0.999, exact - coins);
  if (coins > 0) wallet.earn(coins);
  drift.last = { pts, coins, t: 0 };
  if (G && pts > G.best.drift) {
    G.best.drift = pts; saveGarage();
    try { localStorage.setItem('ti_best', String(pts)); } catch (e) {}
  }
  resetDrift();
}
function crashDrift() {
  if (!drift.on) return false;
  drift.last = { lost: Math.round(drift.pts), t: 0 };
  if (chal && chal.ch.type === 'drift') chal.combo = 0;
  resetDrift();
  say('CRASH!', 'Drift combo lost', '#ff5a4a');
  return true;
}
// et stød (samme energi-mål som skaderne, J/kg) bryder driften, hvis det er hårdere end et let skrab
function driftHit(energy) { return energy > DRIFT_CRASH_E ? crashDrift() : false; }

// ---------- udfordringer ----------
const CH_TYPES = {
  drift: { better: 'high', unit: 'pts', verb: 'Drift inside the zone!' },
  jump: { better: 'high', unit: 'm', verb: 'Hit the ramp and fly!' },
  time: { better: 'low', unit: 's', verb: 'Reach every checkpoint!' },
  cones: { better: 'high', unit: 'cones', verb: 'Knock down the cones!' },
  speed: { better: 'high', unit: 'km/h', verb: 'Speed camera' },
};
let chal = null;                     // aktiv: {ch, t, score, combo, cp, air, fromLip}
let ringIn = null;                   // ringen bilen holder i – en ring starter først igen, når man er kørt ud af den
const chById = id => ISLAND.challenges.find(c => c.id === id);
const fmtRes = (ch, r) => ch.type === 'time' ? r.toFixed(1) + ' s' : ch.type === 'jump' ? r.toFixed(1) + ' m' : fmtN(r) + ' ' + CH_TYPES[ch.type].unit;

function medalFor(ch, result) {
  if (!Number.isFinite(result)) return 0;
  const low = CH_TYPES[ch.type].better === 'low';
  let m = 0;
  for (let i = 0; i < 3; i++) if (low ? result <= ch.goals[i] : result >= ch.goals[i]) m = i + 1;
  return m;
}
// prev = bedste medalje før (0 = aldrig): nye trin giver fuld præmie hver; ellers 20 % af den opnåede medaljes præmie
function rewardFor(ch, medal, prev) {
  prev = prev || 0;
  if (medal > prev) { let s = 0; for (let i = prev; i < medal; i++) s += ch.reward[i]; return s; }
  return medal > 0 ? Math.round(ch.reward[medal - 1] * 0.2) : 0;
}
function startChallenge(id) {
  const ch = chById(id);
  if (!ch) return false;
  chal = { ch, t: 0, score: 0, combo: 0, cp: 0, air: false, fromLip: false };
  ringIn = ch.id;
  if (ch.type === 'cones' && typeof props !== 'undefined') for (const p of props) if (p.chal === ch.id && p.knocked) resetProp(p);
  if (ch.type !== 'speed') say(ch.name, CH_TYPES[ch.type].verb, '#ff8a1e');
  return true;
}
function abortChallenge() { if (chal) { say(chal.ch.name, 'Cancelled', '#aaaaaa'); chal = null; } }
function finishChallenge(result, timeout) {
  const ch = chal.ch;
  chal = null; ringIn = ch.id;
  const medal = timeout ? 0 : medalFor(ch, result), prev = (G.medals[ch.id] || 0), reward = rewardFor(ch, medal, prev);
  if (medal > prev) { G.medals[ch.id] = medal; saveGarage(); }
  if (reward > 0) wallet.earn(reward);
  const name = ['No medal', 'BRONZE', 'SILVER', 'GOLD'][medal];
  say(ch.name + ' – ' + name, (timeout ? 'Time is up' : fmtRes(ch, result)) + (reward ? ' · +' + fmtN(reward) + ' coins' : ''),
    ['#bbbbbb', '#d08a4a', '#dfe6ee', '#ffd34a'][medal]);
  return { id: ch.id, type: ch.type, result, medal, prev, reward, timeout: !!timeout };
}

// kaldes hver frame efter updateDrift: væltede ting (bonus + keglebaner), ringe, aktiv udfordring → resultat eller null
function updateChallenges(b, dt) {
  if (typeof knockLog !== 'undefined' && knockLog.length) {
    let coins = 0;
    for (const k of knockLog) {
      coins += KNOCK_COINS[k.type] || 2;
      if (chal && chal.ch.type === 'cones' && k.chal === chal.ch.id) chal.score++;
    }
    knockLog.length = 0;
    wallet.earn(coins);
  }
  if (ringIn) { const c = chById(ringIn); if (!c || Math.hypot(b.x - c.x, b.z - c.z) > RING_R + 8) ringIn = null; }
  if (!chal) {
    if (ringIn) return null;
    for (const c of ISLAND.challenges) {
      if (Math.abs(b.x - c.x) < RING_R && Math.abs(b.z - c.z) < RING_R && Math.hypot(b.x - c.x, b.z - c.z) < RING_R) { startChallenge(c.id); break; }
    }
    if (!chal) return null;
  }
  const C = chal, ch = C.ch;
  C.t += dt;
  switch (ch.type) {
    case 'speed':
      return finishChallenge(b.speed * 3.6);
    case 'drift': {
      if (Math.hypot(b.x - ch.zone[0], b.z - ch.zone[1]) < ch.zone[2]) C.combo += drift.add;
      if (!drift.on) { C.score += C.combo; C.combo = 0; }             // banket (et stød har allerede nulstillet combo'en)
      if (C.t >= ch.time) return finishChallenge(Math.round(C.score + C.combo));
      break;
    }
    case 'jump': {
      const r = ISLAND.ramps[ch.ramp], lx = r.x + r.fx * r.len, lz = r.z + r.fz * r.len;
      if (b.air && !C.air) { C.air = true; C.fromLip = Math.hypot(b.x - lx, b.z - lz) < 10; }
      else if (!b.air && C.air) {
        C.air = false;
        const d = Math.hypot(b.x - lx, b.z - lz);
        if (C.fromLip && d > 3) return finishChallenge(d);
      }
      if (C.t > 15) return finishChallenge(0, true);
      break;
    }
    case 'time': {
      const cp = ch.cps[C.cp];
      if (Math.hypot(b.x - cp[0], b.z - cp[1]) < CP_R) {
        C.cp++;
        if (C.cp >= ch.cps.length) return finishChallenge(C.t);
        say('Checkpoint ' + C.cp + '/' + ch.cps.length, C.t.toFixed(1) + ' s', '#ff8a1e');
      }
      if (C.t > ch.goals[0] * 1.5) return finishChallenge(C.t, true);
      break;
    }
    case 'cones':
      if (C.t >= ch.time || C.score >= ch.cones) return finishChallenge(C.score);
      break;
  }
  return null;
}

// ---------- stjerner ----------
function checkStars(b) {
  const S = ISLAND.stars;
  for (let i = 0; i < S.length; i++) {
    const s = S[i];
    if (Math.abs(b.x - s[0]) > STAR_R || Math.abs(b.z - s[1]) > STAR_R || Math.hypot(b.x - s[0], b.z - s[1]) > STAR_R || G.stars.includes(i)) continue;
    G.stars.push(i); saveGarage();
    wallet.earn(STAR_COINS);
    say('★ Star found!', G.stars.length + '/' + S.length + ' · +' + STAR_COINS + ' coins', '#ffd34a');
    return i;
  }
  return -1;
}

// ---------- garage-dør og værksteder ----------
let trigIn = null;
function resetTriggers() { trigIn = null; }
function checkTriggers(b) {
  if (trigIn) {
    if (Math.hypot(b.x - trigIn.x, b.z - trigIn.z) < trigIn.r + 3) return null;
    trigIn = null;
  }
  const g = ISLAND.garage;
  if (Math.hypot(b.x - g.x, b.z - g.z) < g.r) { trigIn = g; return 'garage'; }
  for (const R of ISLAND.repairs) {
    if (Math.hypot(b.x - R.x, b.z - R.z) >= R.r) continue;
    trigIn = R;
    const cost = repairCost(G.car);
    if (!cost) say(R.name, 'No damage – nothing to fix', '#cccccc');
    else if (repair(G.car)) say(R.name, 'Repaired · −' + fmtN(cost) + ' coins', '#7dff9a');
    else say(R.name, 'Repair costs ' + fmtN(cost) + ' coins – not enough', '#ff5a4a');
    return 'repair';
  }
  return null;
}
