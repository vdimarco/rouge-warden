// The draft (P5C, R5, M-ROSTER pick part). Replaces content/heroes.js pickTeams and bots/picks.js for
// the real match. Pure: runs in node and in the page.
//
// draftTeams({ playerHero, playerTeam, size, bans, rng, ids }) -> [team0 ids, team1 ids]
//   The two teams never share a hero and never take a banned one. The player's hero is first in the
//   player's team. Bots pick in snake order (the player's team has the first pick, then 2 and 2), and
//   each bot pick fills a role group its team does not have yet (front, damage, support), so a team
//   is not three assassins. Ties go to the rng. With fewer free heroes than 2 * size the second team
//   takes repeats of the first team's heroes, last (never needed with ten heroes and the bans below).
// maxBans(size, ids) -> bans each team may make: (heroes - 2 * size) / 2, so 2 at 3v3 and 0 at 5v5
//   with ten heroes. The pick screen offers one player ban at 3v3.
// botBans({ playerHero, playerBans, size, rng, count }) -> the enemy bots' bans: heroes that are not
//   the player's hero and not banned already, the strongest damage roles first.
// matchDraft({ seed, side, hero, size, bans }) -> { picks, bans, team }: the whole draft of one match
//   from its seed (the player's ban, then the bots' answer ban, then the picks). The loading card and
//   createMatch call it with the same inputs, so the card shows the lineups the match plays.
// abilityStats(id) -> { passive, cooldown: [r1, rN], mana: [r1, rN], range, damage: [r1, rN] | null,
//   heal, shield: [r1, rN] | null }: the numbers the pick screen shows per ability, read from the ability data.
// statLine(id, level) -> the short text of those numbers ('9s  80 mana  range 7  70-170 dmg'); level 1
//   and 2 are shorter forms for narrow screens.
// rememberDraft(d) / takeDraft({ team, hero, size }): the menu's draft for the next match (see below).
import { HERO_IDS, HEROES } from './heroes.js';
import { ABILITY_BY_ID } from './abilities.js';
import { createRng } from '../../engine/core/index.js';

// Role groups for the bots' picks. Every role in heroes.js is in one group.
export const ROLE_GROUP = {
  tank: 'front', bruiser: 'front',
  carry: 'damage', mage: 'damage', siege: 'damage', assassin: 'damage',
  support: 'support', controller: 'support',
};
const GROUP_WANT = { front: 1, damage: 2, support: 1 }; // a 5-hero team wants about this many; 3v3 the first of each

// R6 integration: with 16 heroes the formula alone gave 5 at 3v3 and 3 at 5v5. BAN_CAP keeps the R5 rule
// (2 a team at 3v3, none at 5v5); a later decision may raise it.
export const BAN_CAP = Object.freeze({ 3: 2, 5: 0 });
export const maxBans = (size, ids = HERO_IDS) => Math.max(0, Math.min(BAN_CAP[size] ?? 0, Math.floor((ids.length - 2 * size) / 2)));

const shuffled = (a, rng) => { const o = a.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
const groupOf = (id) => ROLE_GROUP[HEROES[id] && HEROES[id].role] || 'damage';

// The best free hero for a team: the group it lacks most, then the shuffled order.
function botPick(team, free, rng) {
  const have = { front: 0, damage: 0, support: 0 };
  for (const id of team) have[groupOf(id)]++;
  let best = null, bestScore = -Infinity;
  for (const id of shuffled(free, rng)) {
    const g = groupOf(id), score = (GROUP_WANT[g] || 1) - have[g];
    if (score > bestScore) { best = id; bestScore = score; }
  }
  return best;
}

export function draftTeams({ playerHero = null, playerTeam = 0, size = 3, bans = [], rng = Math.random, ids = HERO_IDS } = {}) {
  const me = playerTeam === 1 ? 1 : 0;
  const banned = new Set(bans.filter((b) => b !== playerHero));
  const teams = [[], []];
  const taken = new Set();
  if (playerHero && ids.includes(playerHero)) { teams[me].push(playerHero); taken.add(playerHero); }
  // Snake order after the player's first pick: the other team picks twice, then two and two.
  let turn = teams[me].length ? 1 - me : me, left = teams[me].length ? 2 : 1;
  let guard = 0;
  while ((teams[0].length < size || teams[1].length < size) && guard++ < 64) {
    if (teams[turn].length >= size) { turn = 1 - turn; left = 2; continue; }
    const free = ids.filter((id) => !taken.has(id) && !banned.has(id));
    // Too few heroes for two disjoint teams: repeats of the other team, never of its own.
    const pool = free.length ? free : ids.filter((id) => !teams[turn].includes(id));
    const id = botPick(teams[turn], pool, rng);
    if (!id) break;
    teams[turn].push(id); taken.add(id);
    if (--left <= 0) { turn = 1 - turn; left = 2; }
  }
  return teams;
}

// The bots' answer bans: the strongest free damage heroes first (by base damage), with the rng
// breaking near ties, never the player's hero or a banned one.
export function botBans({ playerHero = null, playerBans = [], size = 3, rng = Math.random, count = null, ids = HERO_IDS } = {}) {
  const n = count ?? Math.min(maxBans(size, ids), playerBans.length);
  const out = [];
  const free = ids.filter((id) => id !== playerHero && !playerBans.includes(id));
  const score = (id) => { const s = HEROES[id].kind.stats; return s.damage / s.atkInterval + (groupOf(id) === 'damage' ? 20 : 0) + rng() * 12; };
  const order = free.map((id) => [id, score(id)]).sort((a, b) => b[1] - a[1]).map((e) => e[0]);
  for (const id of order) if (out.length < n) out.push(id);
  return out;
}

// One match's draft from its seed (createMatch and the loading card).
export function matchDraft({ seed = 1, side = 'emberhold', hero = null, size = 3, bans = [] } = {}) {
  const team = side === 'veilwood' ? 1 : 0;
  const playerHero = HEROES[hero] ? hero : HERO_IDS[team === 1 ? 3 : 0];
  const rng = createRng((seed >>> 0) * 7 + 3).stream('picks');
  const r = () => rng.float();
  const own = bans.filter((b) => HEROES[b] && b !== playerHero).slice(0, Math.min(1, maxBans(size)));
  const all = own.concat(botBans({ playerHero, playerBans: own, size, rng: r }));
  const picks = draftTeams({ playerHero, playerTeam: team, size, bans: all, rng: r });
  return { picks, bans: all, playerBans: own, team, hero: playerHero };
}

// ---------- the menu's draft for the next match ----------
// The loading card shows the lineups; main.js starts the match with createMatch, which does not get
// the ban from the start params yet (P5D request: pass `bans: p.bans` to createMatch). Until then the
// loading card remembers its draft here and createMatch takes it once, only for the same team, hero
// and size, and only within 30 s. createMatch's own `opts.picks` / `opts.bans` win over it.
let remembered = null;
const nowMs = () => (globalThis.performance ? performance.now() : Date.now());
export function rememberDraft(d) { remembered = d ? { ...d, at: nowMs() } : null; }
export function takeDraft({ team, hero, size }) {
  const d = remembered;
  remembered = null;
  if (!d || d.team !== team || d.hero !== hero || d.picks[team].length !== size || nowMs() - d.at > 30000) return null;
  return d;
}

// ---------- ability numbers for the pick screen ----------
const range2 = (v) => (Array.isArray(v) ? [v[0], v[v.length - 1]] : [v || 0, v || 0]);
// Sums the damage, heal and shield of an effect tree at rank 1 and the last rank. A zone or a channel
// counts every pulse (duration / every); amounts read from a status value ('value') are not counted.
function add(out, key, amount, scale) {
  if (typeof amount === 'string' || amount === undefined) return;
  const [a, b] = range2(amount);
  out[key] = out[key] ? [out[key][0] + a * scale, out[key][1] + b * scale] : [a * scale, b * scale];
}
function walk(effects, out, scale = 1) {
  for (const e of effects || []) {
    if (!e || typeof e !== 'object') continue;
    const s = scale * (e.scale || 1);
    if (e.op === 'damage') add(out, 'damage', e.amount, s);
    else if (e.op === 'heal') add(out, 'heal', e.amount, scale);
    else if (e.op === 'shield') add(out, 'shield', e.amount, scale);
    const pulses = e.op === 'spawnZone' && e.every ? Math.max(1, Math.round(first(e.duration) / e.every)) : 1;
    for (const k of ['effects', 'onHit', 'onLand', 'onExpire', 'onEnd', 'then', 'fx']) if (Array.isArray(e[k])) walk(e[k], out, scale * pulses);
  }
}
const first = (v) => (Array.isArray(v) ? v[0] : v || 0);
export function abilityStats(id) {
  const a = ABILITY_BY_ID[id];
  if (!a) return null;
  const out = { passive: a.target === 'passive', cooldown: range2(a.cooldown), mana: range2(a.cost && a.cost.mana), range: Array.isArray(a.range) ? a.range[0] : a.range || 0, damage: null, heal: null, shield: null };
  walk(a.effects, out);
  if (a.channel && a.channel.every) walk(a.channel.effects, out, Math.max(1, Math.round(first(a.channel.seconds) / a.channel.every)));
  for (const k of ['damage', 'heal', 'shield']) if (out[k]) out[k] = out[k].map((v) => Math.round(v));
  return out;
}
const span = (r) => (r[0] === r[1] ? String(r[0]) : `${r[0]}-${r[1]}`);
// level 0: '80-60s  150-200 mana  range 8  240-440 dmg'; 1: one space, 'r8'; 2: the first rank only.
export function statLine(id, level = 0) {
  const s = abilityStats(id);
  if (!s) return '';
  const sp = level >= 2 ? (r) => String(r[0]) : span;
  const parts = [];
  if (s.passive) parts.push('passive');
  else {
    if (s.cooldown[0]) parts.push(sp(s.cooldown) + 's');
    parts.push(s.mana[0] ? sp(s.mana) + ' mana' : 'no mana');
  }
  if (s.range) parts.push(level >= 1 ? 'r' + s.range : 'range ' + s.range);
  if (s.damage) parts.push(sp(s.damage) + ' dmg');
  else if (s.heal) parts.push(sp(s.heal) + ' heal');
  else if (s.shield) parts.push(sp(s.shield) + ' shield');
  return parts.join(level >= 1 ? ' ' : '  ');
}
