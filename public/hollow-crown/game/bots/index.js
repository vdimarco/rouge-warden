// Hero bots (ARCHITECTURE 8, 8.1; BIBLE 4, 14, 16, 17; research/engine.md 11; research/gameplay.md 4.12).
// Package G4.
// createBots(ctx, content, { difficulty, skip, rules, team }) -> { think(tick) -> commands[], bots, team, stats() }
// - skip: hero ids the bots leave alone (the player). team: drive one team only (default both).
// - rules: the createRules object (also read from ctx.rules). Bots buy, learn and use Hold Fast through
//   it; without rules they only move and fight.
// - think returns engine/sim command objects; GI queues them with queueCommand. The array is reused.
// Two layers: a team coordinator every second (lanes, fronts, defend, push, gank, the boss) and a
// hero brain per bot every few ticks (brain.js). Difficulty knobs are in knobs.js.
// P4C (R4): a focus target per team (focusOf), refreshed every FOCUS_EVERY ticks: the enemy hero in the
// fight that dies first (effective health, disables, what the player hits), kept with hysteresis. Ward
// spots per team (wards.js). Each team's first hit on a new focus is logged (initiator or not).
// teams[team].focus: { id, since, engaged, by } (by: the hero id that landed the first hit).
import { MASK, canSee, rankAt } from '../../engine/sim/index.js';
import { createInfluence } from '../../engine/ai/index.js';
import { losXZ } from '../../engine/nav/index.js';
import { HEROES, HERO_IDS } from '../content/heroes.js';
import { knobsFor } from './knobs.js';
import { createObjectiveBots } from './objectives.js';
import { createLaneMap } from './map.js';
import { createHeroBot } from './brain.js';
import { createThreats } from './threat.js';
import { createWardPlan } from './wards.js';
import { signalsOf, GATHER_REACH, DANGER_REACH } from './signals.js';
import { spendPoints, shopStep, partsValue, bagOf, missingParts, buildOf } from './shop.js';

export { DIFFICULTIES, KNOBS } from './knobs.js';
export { SKILLS } from './shop.js';
export { KITS } from './kits.js';
export { WARD_SPOTS } from './wards.js';
export { disjointPicks, DEFAULT_SIZE } from './picks.js';
export { signalsOf, PING_TYPES } from './signals.js';

const XP = (typeof process !== 'undefined' && process.env && process.env.G4X) ? JSON.parse(process.env.G4X) : {}; // TEMP experiments
const TEAM_EVERY = 30; // ticks: team layer at 1 Hz
const TPS = 30;
const FRONT_SKIP = 1; // the front skips this many lead creeps (bot runs: 1 gave shorter matches than 0 or 2)
const BOSS_TTK = 50; // seconds (P3F: 45 -> 50 with a 2600 HP boss and Spit dodges): go for the boss only when the estimated kill is faster (enrage at 60)
const BOSS_SPELLS = 0.9; // attack damage times this: measured kills ran 30% slower than raw attack damage
const BOSS_RETRY_UNDER = 0.6; // a second try on the same boss spawn only if the last got it under this share (P3F: 0.3 -> 0.6)
// Match times (P3F, D3: a match takes 10 minutes at most). LATE_PUSH follows ECONOMY.finish.from.
const FOCUS_EVERY = 6; // ticks: the focus target is chosen again 5 times a second
const FOCUS_NEAR = 11; // tiles: an enemy hero this close to one of our heroes is in the fight
const FOCUS_KEEP = 1.3; // a new focus must score this much better than the current one
// Heroes that start fights (BIBLE 4 roles: tank, bruiser, assassin). With knobs.initiate the others hold
// back a moment until one of them has hit the focus (brain.js).
export const INITIATORS = Object.freeze(HERO_IDS.filter((id) => ['tank', 'bruiser', 'assassin'].includes(HEROES[id].role)));
const GANK_FROM = 150; // s: no ganks before this unless a tower is down
const JUNGLE_UNTIL = 330; // s: the jungler farms camps until 5:30, then joins the lanes
const SPIRE_FROM = 360; // s: at the spires without an edge only from 6:00

// Rank by combat role so both factions get the same lane priorities. Heroes of
// equal fit retain draft order. A new hero can join any lane from its first match.
const FIT = {
  mid: ['mage', 'controller', 'assassin', 'carry', 'support', 'siege', 'bruiser', 'tank'],
  jungle: ['assassin', 'bruiser', 'tank', 'carry', 'mage', 'controller', 'siege', 'support'],
  carry: ['carry', 'siege', 'mage', 'assassin', 'bruiser', 'controller', 'tank', 'support'],
  support: ['support', 'tank', 'controller', 'mage', 'bruiser', 'carry', 'siege', 'assassin'],
  solo: ['bruiser', 'tank', 'siege', 'controller', 'assassin', 'carry', 'mage', 'support'],
};
const fitRank = (role, id) => { const k = FIT[role].indexOf(HEROES[id]?.role); return k < 0 ? 99 : k; };

export function createBots(ctx, content, opts = {}) {
  const C = content;
  const rules = opts.rules || ctx.rules || null;
  const knobs0 = knobsFor(opts.difficulty);
  const knobs = XP.k && XP.k[knobs0.name] ? { ...knobs0, ...XP.k[knobs0.name] } : knobs0; // TEMP experiments
  const LATE_PUSH = C.ECONOMY && C.ECONOMY.finish ? C.ECONOMY.finish.from : 360; // with an enemy gate down, the open lane comes before the boss
  const BOSS_FROM = (C.ECONOMY && C.ECONOMY.boss ? C.ECONOMY.boss.first : 240) + 20; // s: no boss try before its spawn settles
  const skip = new Set(opts.skip || []);
  const onlyTeam = opts.team === 0 || opts.team === 1 ? opts.team : -1;
  const w = ctx.world, f = w.f;
  const rng = ctx.rng.stream('ai' + (onlyTeam < 0 ? '' : onlyTeam));
  const lanePts = rules && rules.lanes && rules.lanes.length ? rules.lanes : (ctx.level && ctx.level.lanes) || [];
  const lanes = lanePts.length ? createLaneMap(lanePts) : null;
  const influence = createInfluence(32, 32, ctx.map.w, ctx.map.h);
  const out = [];
  const bots = [];
  const known = new Set();
  // One kept read-out per hero, filled in place once a tick (rules.heroInfoInto): no garbage a tick.
  const infoRecs = new Map(); // id -> { tick, o }
  let lastTeam = -1;
  const LN = lanes ? lanes.count : 0;
  const TS = [0, 1].map((t) => ({
    team: t, goal: 'farm', pushLane: -1, bossAbort: -1, bossFrom: 0, bossHit: -1, bossDmg: 0, bossGo: false, defendId: -1, defendUntil: 0, stage: null,
    front: new Array(LN).fill(-1), next: new Array(LN).fill(null), ownTowers: [], holdAt: -1,
    // reused per pass: the lane slots for next[], the team lists, and the boss task
    nextSlots: Array.from({ length: LN }, () => ({ id: -1, idx: -1, p: 0, off: 0, prot: false, x: 0, z: 0, tower: false, type: '' })),
    mine: [], alive: [], enemy: [], sorted: [], bossParty: [], player: null, playerLane: -1,
    bossTask: { kind: 'boss', stage: null, go: false, lane: 0, x: 0, z: 0, camp: -1 },
    bossSpawn: -1, bossTriesSpawn: 0, bossLow: 1, bossPow: 0, bossRate: 0, bossRatePow: 0,
    guardPair: [], guardFrom: 0, guardAbort: -1, guardNext: -1,
    focus: { id: -1, since: 0, engaged: false, by: -1, initiator: false }, focusAt: -1, wards: createWardPlan(t),
  }));
  const stats = { thinkTicks: 0, commands: 0, bossQuit: 0, bossTries: [], goals: { farm: 0, push: 0, defend: 0, boss: 0, guardian: 0, gank: 0 },
    focus: { picks: 0, engaged: 0, byInitiator: 0, withInitiator: 0 }, wards: { planted: 0, onSpot: 0 } };
  // R4 P4D: the objective layer (wells and stones) runs after the brains. R5 P5D: on by default (the real
  // match and bot.mjs); opts.objectives === false leaves it out (objectives.mjs wraps its own copy).
  const objectiveBots = opts.objectives !== false && rules && rules.objectives ? createObjectiveBots(ctx, content, { rules, knobs }) : null;

  // ---------- env for the hero brains ----------
  const env = {
    ctx, rules, C, knobs, rng, influence, initiators: INITIATORS, threats: createThreats(ctx, C),
    info(id) {
      if (!rules) return null;
      let r = infoRecs.get(id);
      if (!r) { r = { tick: -1, o: {} }; infoRecs.set(id, r); }
      if (r.tick !== ctx.tick) {
        if (!(rules.heroInfoInto ? rules.heroInfoInto(id, r.o) : Object.assign(r.o, rules.heroInfo(id)))) return null;
        r.tick = ctx.tick;
      }
      return r.o;
    },
    // Learn skills and shop (shopping works at the fountain or while dead). After a change the kept
    // read-out is filled again, so the rest of the think sees the new bag.
    spend(bot, info) {
      if (!rules || !info) return;
      let changed = false;
      if (info.points > 0 && spendPoints(rules, bot.id, bot.heroId, info, rankOf) > 0) changed = true;
      if (info.nearShop && shopStep(rules, C, bot.heroId, bot.id, info, bot.shop)) changed = true;
      if (changed) { infoRecs.get(bot.id).tick = -1; env.info(bot.id); }
    },
    wantShop(bot, info) {
      if (!info) return false;
      const build = buildOf(C, bot.heroId, info); // the rules' line for this hero, as shopStep buys it
      if (bot.shop.step >= build.length) return false;
      const want = build[bot.shop.step];
      let rest = C.ITEMS[want].cost - partsValue(C.ITEMS, want, bagOf(info, BAG));
      if (XP.oldShop) { rest = C.ITEMS[want].cost; const miss = missingParts(C.ITEMS, want, BAG); for (const p of C.ITEMS[want].from) if (!miss.includes(p)) rest -= C.ITEMS[p].cost; }
      return info.gold >= rest + 30;
    },
    home: (team) => homeOf(team),
    // The influence map is read only on a retreat, so it is brought up to date only then (2 Hz at most).
    safest(x, z, r, team) { influence.update(ctx); return influence.safest(x, z, r, team); },
    night: () => (rules && rules.cycleInfo ? rules.cycleInfo(rules.time(), CYC).night : false),
    stand, campOf,
    // P4C: a live camp within reach of (x, z) that a bot of this level may take: its own side's camps, the
    // other side's from level 7 (as pickCamp). -1 if none.
    nearCamp(bot, x, z, reach) {
      if (!rules || !rules.camps) return -1;
      const lvl = f.level[w.idx(bot.id)], home = homeOf(bot.team), away = homeOf(1 - bot.team);
      let best = -1, bd = reach;
      for (let k = 0; k < rules.camps.length; k++) {
        const c = rules.camps[k];
        if (!c.spawned || !campAlive(c)) continue;
        if (lvl < 7 && len(c.x - home[0], c.z - home[1]) > len(c.x - away[0], c.z - away[1])) continue;
        if ((c.type === 'medium' && lvl < 2) || (c.type === 'large' && lvl < 4)) continue;
        const d = len(c.x - x, c.z - z);
        if (d < bd) { bd = d; best = k; }
      }
      return best;
    },
    campLive: (k) => { const c = campOf(k); return !!c && c.spawned && campAlive(c); },
    boss() {
      if (!rules || !rules.boss) return null;
      const b = rules.boss;
      BOSS.alive = w.alive(b.id) && !f.dead[w.idx(b.id)]; BOSS.id = b.id; BOSS.x = b.x; BOSS.z = b.z; BOSS.r = b.r;
      return BOSS;
    },
    ownTowers: (team) => TS[team].ownTowers,
    // P4C: the team's focus target (world index) or -1, its record, and the ward plan
    focus(team) { const F = TS[team].focus; return F.id >= 0 && w.alive(F.id) && !f.dead[w.idx(F.id)] ? w.idx(F.id) : -1; },
    focusRec: (team) => TS[team].focus,
    hasInitiator(team, x, z, r) {
      for (let k = 0; k < bots.length; k++) {
        const b = bots[k];
        if (b.team !== team || !INITIATORS.includes(b.heroId)) continue;
        const i = w.idx(b.id);
        if (!f.dead[i] && len(f.x[i] - x, f.z[i] - z) <= r) return true;
      }
      return false;
    },
    wardSpot: (team, x, z, reach) => TS[team].wards.free(x, z, reach, ctx.tick),
    planted(team, x, z) {
      stats.wards.planted++;
      const S = TS[team].wards.spots;
      for (let k = 0; k < S.length; k++) if (len(S[k][0] - x, S[k][1] - z) <= 1.5) { stats.wards.onSpot++; break; }
      TS[team].wards.planted(x, z, ctx.tick);
    },
  };
  const BAG = [], CYC = {}, BOSS = { alive: false, id: -1, x: 0, z: 0, r: 5 };
  const rankOf = (id, s) => rankAt(ctx, id, s);
  const homes = [[8, 120], [120, 8]];
  function homeOf(team) { return homes[team]; }
  if (rules && rules.structures) {
    for (const s of rules.structures) if (s.type === 'fountain' && (s.team === 0 || s.team === 1)) { homes[s.team][0] = s.x; homes[s.team][1] = s.z; }
  }

  // Our heroes' damage to the boss, for the boss clock and the kill projection.
  if (ctx.events && ctx.events.on) {
    ctx.events.on('damaged', (e) => {
      // the first hit of a team on its focus: who started the fight (P4C)
      const sb = botById.get(e.source) || (skip.has(e.source) && rules?.heroes?.find((r) => r.id === e.source));
      if (sb) {
        const F = TS[sb.team].focus;
        if (F.id === e.target && !F.engaged) {
          F.engaged = true; F.by = e.source; stats.focus.engaged++;
          if (F.initiator) stats.focus.withInitiator++;
          if (INITIATORS.includes(sb.heroId)) stats.focus.byInitiator++;
        }
      }
      if (!rules || !rules.boss || e.target !== rules.boss.id) return;
      if (!sb) return;
      const T = TS[sb.team];
      if (T.goal !== 'boss') return;
      if (T.bossHit < 0) T.bossHit = ctx.tick;
      T.bossDmg += e.amount;
    });
  }
  const botById = new Map();

  // ---------- heroes ----------
  function refreshHeroes() {
    const list = rules && rules.heroes ? rules.heroes : scanHeroes();
    let added = false;
    for (let q = 0; q < list.length; q++) {
      const rec = list[q];
      if (known.has(rec.id)) continue;
      known.add(rec.id);
      if (skip.has(rec.id) || (onlyTeam >= 0 && rec.team !== onlyTeam)) continue;
      // Scale the actual payment. A separate deduction would charge dead
      // bots and make the end screen report more than they earned.
      if (rules?.heroes) rec.passiveGoldScale = 1 + (knobs.goldPct || 0) / 100;
      const b = createHeroBot(env, rec, bots.length);
      bots.push(b); botById.set(rec.id, b);
      added = true;
    }
    if (added) assignLanes();
  }
  function scanHeroes() {
    const list = [];
    w.each(MASK.HERO, (i) => { const k = ctx.kindList[f.kind[i]]; if (k) list.push({ id: w.id(i), heroId: k.name, team: f.team[i] }); });
    return list;
  }
  // Mid, jungle (5 a side), a duo lane (carry and support) and a solo lane.
  function assignLanes() {
    if (!lanes) return;
    for (const team of [0, 1]) {
      const mine = bots.filter((b) => b.team === team);
      const teamSize = rules && rules.heroes ? rules.heroes.filter((r) => r.team === team).length : mine.length;
      TS[team].player = rules?.heroes?.find((r) => r.team === team && skip.has(r.id)) || null;
      TS[team].playerLane = -1;
      const duo = lanes.count >= 3 ? (team === 0 ? 2 : 0) : 0, solo = lanes.count >= 3 ? (team === 0 ? 0 : 2) : 0, mid = lanes.count >= 2 ? 1 : 0;
      const slots = teamSize >= 5 ? [['mid', mid], ['jungle', -1], ['carry', duo], ['support', duo], ['solo', solo]]
        : teamSize === 4 ? [['mid', mid], ['carry', duo], ['support', duo], ['solo', solo]]
          : [['mid', mid], ['solo', solo], ['carry', duo]];
      const free = mine.slice();
      for (const [role, lane] of slots) {
        if (!free.length) break;
        free.sort((a, b) => fitRank(role, a.heroId) - fitRank(role, b.heroId));
        const b = free.shift();
        b.role = role === 'jungle' ? 'jungle' : 'lane';
        b.lane = lane < 0 ? (team === 0 ? 2 : 0) : lane;
      }
      for (const b of free) { b.role = 'lane'; b.lane = mid; }
    }
  }

  // ---------- lane state (team layer) ----------
  // front[lane]: furthest own creep progress (or -1); next[lane]: the next enemy structure on the lane.
  // The front is the second furthest creep: one straggler stuck deep in a lane (the sim leaves some
  // against walls for a minute) would otherwise pull the whole team's stand spot toward it.
  // top[team * 4 + lane]: the FRONT_SKIP + 1 furthest creep progress values, largest first; topN: count.
  const TOPK = FRONT_SKIP + 1;
  const top = new Float64Array(8 * TOPK), topN = new Int32Array(8);
  function addCreep(i) {
    const t = f.team[i];
    if (t > 1) return;
    const k = lanes.nearestLane(f.x[i], f.z[i]);
    if (lanes.last[1] > 10 || k > 3) return;
    const v = lanes.progress(k, t, lanes.project(k, f.x[i], f.z[i])[0]);
    const b = (t * 4 + k) * TOPK, n = topN[t * 4 + k];
    // insert v into the sorted top list
    let at = Math.min(n, TOPK);
    while (at > 0 && top[b + at - 1] < v) { if (at < TOPK) top[b + at] = top[b + at - 1]; at--; }
    if (at < TOPK) top[b + at] = v;
    topN[t * 4 + k] = n + 1;
  }
  function laneState() {
    for (const T of TS) { T.front.fill(-1); T.ownTowers.length = 0; T.next.fill(null); }
    topN.fill(0);
    w.each(MASK.CREEP, addCreep);
    for (const T of TS) {
      for (let k = 0; k < lanes.count && k < 4; k++) {
        const n = topN[T.team * 4 + k];
        if (n <= FRONT_SKIP) continue; // a lone creep is no front
        T.front[k] = top[(T.team * 4 + k) * TOPK + Math.min(n - 1, FRONT_SKIP)];
      }
    }
    if (!rules || !rules.structures) return;
    const S = rules.structures;
    for (let q = 0; q < S.length; q++) {
      const s = S[q];
      if (!s.alive || s.type === 'fountain' || s.type === 'shop') continue;
      const i = w.idx(s.id);
      if (f.damage[i] > 0) TS[s.team].ownTowers.push(i);
      const enemy = TS[1 - s.team];
      // lane structures by lane; base structures (spires, crownstone) close every lane once its gate is down
      for (let k = 0; k < lanes.count; k++) {
        if (s.lane >= 0 && s.lane !== k) continue;
        const pj = lanes.project(k, s.x, s.z), off = pj[1];
        const pr = lanes.progress(k, enemy.team, pj[0]);
        const prot = rules.isProtected(s.id);
        const cur = enemy.next[k];
        // the first structure on the way that can be hurt, else the first standing one
        const better = !cur || (prot === cur.prot ? pr < cur.p - 0.5 || (pr < cur.p + 0.5 && off < cur.off) : !prot);
        if (!better) continue;
        const o = enemy.nextSlots[k];
        o.id = s.id; o.idx = i; o.p = pr; o.off = off; o.prot = !!prot; o.x = s.x; o.z = s.z; o.tower = f.damage[i] > 0; o.type = s.type;
        enemy.next[k] = o;
      }
    }
  }

  // Where a bot of team stands on a lane: behind the creep front, outside enemy tower reach unless our
  // creeps tank it. push: report the structure to hit when our creeps are on it.
  const SPOT = { x: 0, z: 0, attack: -1 }, PT = [0, 0];
  function stand(team, k, range, push) {
    SPOT.attack = -1;
    if (!lanes) { const h = homeOf(team); SPOT.x = h[0]; SPOT.z = h[1]; return SPOT; }
    const T = TS[team], E = TS[1 - team], L = lanes.lanes[k].length;
    const own = T.front[k], enemyF = E.front[k] >= 0 ? L - E.front[k] : -1;
    let clash;
    // When the old wave dies, meet the next one at the front. Following a new
    // wave all the way back to its spawn leaves the lane empty between waves.
    if (own >= 0 && enemyF >= 0) clash = Math.min(push ? Math.max(own, Math.min(enemyF - 4, L * 0.55)) : own, enemyF);
    else if (own >= 0) clash = own;
    else if (enemyF >= 0) clash = enemyF - 4;
    else clash = Math.min(L * 0.4, outerTower(team, k) + 6);
    // farming: just behind the clash for last hits; pushing: into the enemy wave to clear it
    let p = push ? clash + 2 : clash - (range > 2 ? range * 0.75 : 1);
    const nx = T.next[k];
    // Backdoor rule (BIBLE 7): without our creeps near it a building takes 30% damage and heals 30 HP
    // a second, so heroes alone cannot take it. Siege only with our wave at it, as Dota bots push with
    // the creep wave (research/G4-unblock.md 2). The Crownstone stops healing once the spires fall.
    const guarded = nx && C.STRUCTURES[nx.type] && C.STRUCTURES[nx.type].backdoor;
    const wave = nx ? waveAt(nx, team) : 0;
    if (nx && nx.tower) {
      const safe = nx.p - (f.range[nx.idx] + 2.5);
      const creepsOn = guarded ? wave >= 2 : own >= nx.p - 8;
      if (p > safe && !creepsOn) p = safe;
      if (push && creepsOn && !nx.prot) SPOT.attack = nx.id;
    } else if (nx && push && !nx.prot && (guarded ? wave >= 1 || nx.type === 'crownstone' : own >= nx.p - 9)) SPOT.attack = nx.id;
    else if (nx && push && !nx.tower && p > nx.p - 10) p = nx.p - 10;
    const pt = lanes.pointAt(k, lanes.fromProgress(k, team, Math.max(4, p)), PT);
    SPOT.x = pt[0]; SPOT.z = pt[1];
    clearOfBuildings(SPOT);
    return SPOT;
  }
  // Lane points run through the buildings. A hero sent to a spot inside a building's body walks into
  // it and is pushed back every tick, so move the spot just outside the body.
  function clearOfBuildings(P) {
    if (!rules || !rules.structures) return;
    const S = rules.structures;
    for (let q = 0; q < S.length; q++) {
      const s = S[q];
      if (!s.alive) continue;
      const R = f.radius[w.idx(s.id)] + 1.2, dx = P.x - s.x, dz = P.z - s.z, d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      const d = Math.sqrt(d2);
      const k = d > 1e-3 ? R / d : 0;
      P.x = k ? s.x + dx * k : s.x + R; P.z = k ? s.z + dz * k : s.z;
    }
  }
  // Our live creeps within the backdoor range of building s (cached per team layer pass).
  const waveQ = new Int32Array(64);
  function waveAt(s, team) {
    const key = s.id * 2 + team;
    for (let q = 0; q < waveN; q++) if (waveKey[q] === key) return waveVal[q];
    const r = (C.ECONOMY && C.ECONOMY.structures ? C.ECONOMY.structures.backdoorRange : 10) - 0.5;
    const n = ctx.ensureHash().queryCircle(s.x, s.z, r, MASK.CREEP, waveQ);
    let c = 0;
    for (let q = 0; q < n; q++) if (f.team[waveQ[q]] === team && !f.dead[waveQ[q]]) c++;
    if (waveN < waveKey.length) { waveKey[waveN] = key; waveVal[waveN] = c; waveN++; }
    return c;
  }
  // per-tick cache of waveAt: keys and counts
  const waveKey = new Float64Array(32), waveVal = new Int32Array(32);
  let waveN = 0;
  function outerTower(team, k) {
    let best = 8;
    if (!rules || !rules.structures) return best;
    for (const s of rules.structures) {
      if (!s.alive || s.team !== team || s.lane !== k) continue;
      const pr = lanes.progress(k, team, lanes.project(k, s.x, s.z)[0]);
      if (pr > best) best = pr;
    }
    return best;
  }

  // Staging spot for the boss: open ground 7 tiles out from the lair, in sight of it, nearest our base.
  function bossStage(B, h) {
    const g = ctx.nav;
    let best = null, bd = Infinity;
    for (let a = 0; a < 32; a++) {
      const x = B.x + Math.cos(a * Math.PI / 16) * 7, z = B.z + Math.sin(a * Math.PI / 16) * 7;
      if (g && (!g.walkable(Math.floor(x / g.navCell), Math.floor(z / g.navCell), 1) || !losXZ(g, B.x, B.z, x, z, 0.5))) continue;
      const d = len(h[0] - x, h[1] - z);
      if (d < bd) { bd = d; best = [x, z]; }
    }
    return best || [B.x, B.z];
  }

  // Seconds the heroes in list need to kill the boss: attack damage after its armor, plus a share
  // for abilities, against its health now. Heroes measured 95 to 110 damage a second at levels 6 and 7
  // in bot runs (4 to 5 heroes on the boss); BOSS_SPELLS is set so the estimate matches that.
  // After a try, the damage a second measured in it (bossRate) is scaled by the attack power brought
  // now against then (bossRatePow), so the next estimate follows what really happened (R1 CR-game 1).
  function rawPower(list, bi) {
    let dps = 0;
    for (let k = 0; k < list.length; k++) { const i = w.idx(list[k].id); dps += f.damage[i] / (f.atkInterval[i] || 1) * f.armorMul[bi]; }
    return dps;
  }
  function bossTimeToKill(list, bi) {
    const T = TS[list.length ? list[0].team : 0], pow = rawPower(list, bi);
    const dps = !XP.noRate && T.bossRate > 0 && T.bossRatePow > 0 ? T.bossRate * pow / T.bossRatePow : pow * BOSS_SPELLS;
    return dps > 0 ? f.hp[bi] / dps : Infinity;
  }

  // ---------- camps and the boss ----------
  function campOf(k) { return rules && rules.camps && rules.camps[k] ? rules.camps[k] : null; }
  function campAlive(c) {
    for (let q = 0; q < c.members.length; q++) { const id = c.members[q]; if (w.alive(id) && !f.dead[w.idx(id)]) return true; }
    return false;
  }
  function pickCamp(bot, team) {
    if (!rules || !rules.camps) return -1;
    const i = w.idx(bot.id), lvl = f.level[i];
    const home = homeOf(team), away = homeOf(1 - team);
    let best = -1, bd = Infinity;
    for (let k = 0; k < rules.camps.length; k++) {
      const c = rules.camps[k];
      if (!c.spawned || !campAlive(c)) continue;
      const mine = len(c.x - home[0], c.z - home[1]) < len(c.x - away[0], c.z - away[1]);
      if (!mine && lvl < 7) continue;
      if (c.type === 'medium' && lvl < 2) continue;
      if (c.type === 'large' && lvl < 4) continue;
      const d = len(c.x - f.x[i], c.z - f.z[i]);
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  }

  // ---------- team layer ----------
  // Team goals with a commit and an abort, as Dota bots weigh team desires (Valve Developer Community,
  // "Dota Bot Scripting": team and mode desires; research/G4-unblock.md 3).
  function setTask(b, kind, lane, x, z, camp) {
    const o = b.tk || (b.tk = { kind: '', lane: 0, x: 0, z: 0, camp: -1, stage: null, go: false });
    o.kind = kind; o.lane = lane; o.x = x; o.z = z; o.camp = camp;
    b.task = o;
  }
  const len = (dx, dz) => Math.sqrt(dx * dx + dz * dz);
  const distB = (b, x, z) => { const i = w.idx(b.id); return len(f.x[i] - x, f.z[i] - z); };
  const hpOf = (b) => { const i = w.idx(b.id); return f.hp[i] / f.hpMax[i]; };
  const DQ = new Int32Array(128);
  let sortX = 0, sortZ = 0;
  const byDistTo = (a, b) => distB(a, sortX, sortZ) - distB(b, sortX, sortZ);
  // An enemy gate is down: the base of that side is open (BIBLE 7).
  function gateDown(team) {
    if (!rules || !rules.structures) return false;
    const S = rules.structures;
    for (let q = 0; q < S.length; q++) if (S[q].team === 1 - team && S[q].type === 'gate' && !S[q].alive) return true;
    return false;
  }
  function anyTowerDown() {
    if (!rules || !rules.structures) return true;
    const S = rules.structures;
    for (let q = 0; q < S.length; q++) if (!S[q].alive && (S[q].type === 'watch' || S[q].type === 'keep')) return true;
    return false;
  }

  // A human picks a lane by walking into it. Fill the open lane once, leaving
  // the jungler at camp and the duo together in 5v5. Later rotations are free.
  function coverPlayerLane(T, t) {
    if (T.playerLane >= 0 || t > 75 || knobs.name === 'practice' || !lanes || lanes.count !== 3) return;
    if (T.mine.length !== 2 && T.mine.length !== 4) return;
    const i = w.idx(T.player.id), home = homeOf(T.team);
    if (len(f.x[i] - home[0], f.z[i] - home[1]) < 20) return;
    const lane = lanes.nearestLane(f.x[i], f.z[i]);
    if (lanes.last[1] > 5) return;
    T.playerLane = lane;
    const laners = T.mine.filter((b) => b.role === 'lane');
    const open = [0, 1, 2].find((k) => k !== lane && !laners.some((b) => b.lane === k));
    if (open === undefined) return;
    const candidates = laners.filter((b) => b.lane === lane);
    candidates.sort((a, b) => fitRank('solo', a.heroId) - fitRank('solo', b.heroId));
    if (candidates.length) candidates[0].lane = open;
  }

  function teamThink(team) {
    const T = TS[team];
    const mine = T.mine, alive = T.alive, enemyRecs = T.enemy;
    mine.length = alive.length = enemyRecs.length = 0;
    for (let k = 0; k < bots.length; k++) if (bots[k].team === team) { mine.push(bots[k]); if (!f.dead[w.idx(bots[k].id)]) alive.push(bots[k]); }
    if (!mine.length) return;
    const t = rules ? rules.time() : ctx.tick / TPS;
    const player = T.player && !f.dead[w.idx(T.player.id)] ? T.player : null;
    if (player) coverPlayerLane(T, t);
    const home = homeOf(team);
    const fielded = alive.length + (player && distB(player, home[0], home[1]) > 14 ? 1 : 0);
    if (rules && rules.heroes) for (let k = 0; k < rules.heroes.length; k++) if (rules.heroes[k].team !== team) enemyRecs.push(rules.heroes[k]);
    let enemyDead = 0, lvlSum = 0, hpSum = 0, hpMin = 1;
    for (let k = 0; k < enemyRecs.length; k++) if (f.dead[w.idx(enemyRecs[k].id)]) enemyDead++;
    for (let k = 0; k < mine.length; k++) { const b = mine[k]; lvlSum += f.level[w.idx(b.id)]; b.task = null; b.gank = -1; }
    for (let k = 0; k < alive.length; k++) { const h = hpOf(alive[k]); hpSum += h; if (h < hpMin) hpMin = h; }
    const avgLvl = lvlSum / mine.length, hpAvg = hpSum / Math.max(1, alive.length);
    // Late game with an enemy gate down: the open lane comes before the boss (R1 CR-game 1).
    const endgame = !XP.noEnd && t >= LATE_PUSH && gateDown(team);

    // defend: an own structure with enemies at it
    let defend = null, threatBest = 0, dX = 0, dZ = 0, dHeroes = 0, dLane = -1, wave = null, wdBest = 0;
    const wdOn = !!knobs.waveDefend && t >= 60;
    let cWave = null, cdBest = 0, cCreeps = 0, cBase = false;
    const cdOn = (knobs.creepDefend || 0) > 0 && t >= 120;
    if (rules && rules.structures) {
      const hash = ctx.ensureHash(), S = rules.structures;
      for (let q = 0; q < S.length; q++) {
        const s = S[q];
        if (!s.alive || s.team !== team || s.type === 'fountain' || s.type === 'shop') continue;
        const n = hash.queryCircle(s.x, s.z, 10, MASK.UNIT, DQ);
        let heroes = 0, creeps = 0;
        for (let k = 0; k < n; k++) {
          const j = DQ[k];
          if (f.team[j] !== 1 - team || f.dead[j]) continue;
          if (!canSeeTeam(team, w.id(j))) continue;
          if (f.mask[j] & MASK.HERO) heroes++; else if (f.mask[j] & MASK.CREEP) creeps++;
        }
        const i = w.idx(s.id);
        const base = s.lane < 0 ? 2 : 1;
        const threat = (heroes * 2 + creeps * 0.5) * base * (rules.isProtected(s.id) ? 0.3 : 1);
        // keep a defence going for a while once called, so the team does not flip every second
        const held = T.defendId === s.id && ctx.tick < T.defendUntil && threat >= 1.5;
        if (heroes > 0 && (threat >= 3 || held) && threat + (held ? 2 : 0) > threatBest) {
          threatBest = threat + (held ? 2 : 0); defend = s; dX = s.x; dZ = s.z; dHeroes = heroes; dLane = s.lane;
        }
        // P4C: an enemy wave at a building with none of ours there: one hero goes to clear it (knobs.waveDefend)
        if (wdOn && heroes === 0 && creeps >= 3 && !rules.isProtected(s.id) && f.hp[i] < f.hpMax[i] * 0.97) {
          let own = 0;
          for (let k = 0; k < n; k++) { const j = DQ[k]; if (f.team[j] === team && !f.dead[j] && (f.mask[j] & MASK.CREEP)) own++; }
          if (own < 2 && creeps > wdBest) { wdBest = creeps; wave = s; }
        }
        // R5 P5D fix: a creep push with no enemy hero (knobs.creepDefend creeps or more, few of ours there).
        // Creep-only waves took whole lanes and bases while the bots fought elsewhere, so the match result
        // barely followed how strong a side was. Base buildings weigh most.
        if (cdOn && heroes === 0 && creeps >= knobs.creepDefend && !rules.isProtected(s.id) && f.hp[i] < f.hpMax[i] * 0.99) {
          let own = 0;
          for (let k = 0; k < n; k++) { const j = DQ[k]; if (f.team[j] === team && !f.dead[j] && (f.mask[j] & MASK.CREEP)) own++; }
          const baseB = s.lane < 0 || s.type === 'gate';
          // knobs.creepLanes off: the base only (lane towers too made 5v5 matches stall to 10:00)
          const sc = (creeps - own) * (baseB ? 3 : 1) * (2 - f.hp[i] / f.hpMax[i]);
          if ((baseB || (knobs.creepLanes && t < (knobs.creepLanesUntil ?? 600))) && creeps - own >= knobs.creepDefend - 1 && sc > cdBest) { cdBest = sc; cWave = s; cCreeps = creeps - own; cBase = baseB; }
        }
        // Hard also shields against a solo siege or a full wave, while
        // defenders still have time to arrive.
        const shield = knobs.siegeDefense
          ? (heroes > 0 || creeps >= 4) && f.hp[i] < f.hpMax[i] * 0.55
          : heroes >= 2 && f.hp[i] < f.hpMax[i] * 0.35;
        if (knobs.holdFast && shield && !rules.isProtected(s.id) && rules.holdFast) {
          if (rules.holdFast(team).ok) T.holdAt = ctx.tick;
        }
      }
    }
    if (defend && defend.id !== T.defendId) { T.defendId = defend.id; T.defendUntil = ctx.tick + 8 * TPS; }
    if (!defend) T.defendId = -1;

    // a building we are about to take: finish it before anything else (it heals 30 HP a second)
    let finishLane = -1;
    if (lanes) {
      for (let k = 0; k < lanes.count && finishLane < 0; k++) {
        const nx = T.next[k];
        if (!nx || nx.prot) continue;
        if (f.hp[nx.idx] > f.hpMax[nx.idx] * 0.55) continue;
        let near = player && distB(player, nx.x, nx.z) < 15 ? 1 : 0;
        for (let q = 0; q < alive.length; q++) if (distB(alive[q], nx.x, nx.z) < 15) near++;
        if (near >= 2) finishLane = k;
      }
    }

    // The boss: a grouped team that can kill it before it enrages (BIBLE 6.2). At most one attempt per
    // boss spawn, unless the last one got it under BOSS_RETRY_UNDER (R1 CR-game 1). The kill-time estimate
    // uses the damage the team measured in its last attempt, scaled by its attack power since then.
    let boss = null;
    const B = env.boss();
    if (B && B.id !== T.bossSpawn) { T.bossSpawn = B.id; T.bossTriesSpawn = 0; T.bossLow = 1; }
    const bossAllowed = XP.noCap || T.bossTriesSpawn === 0 || T.bossLow < BOSS_RETRY_UNDER || (XP.retry && T.bossRate > 0);
    const ttkMax = (T.bossTriesSpawn > 0 && T.bossLow >= BOSS_RETRY_UNDER && XP.retry ? BOSS_TTK * XP.retry : BOSS_TTK) * (knobs.bossTtk || 1);
    if (knobs.boss && B && B.alive && t >= BOSS_FROM && !defend && finishLane < 0 && !endgame && (bossAllowed || T.goal === 'boss') && ctx.tick > T.bossAbort) {
      const bi = w.idx(B.id);
      // Include a player who went to the pit. A 3v3 party used to abort
      // every attempt on its second tick because it had only two bots.
      const party = T.bossParty;
      party.length = 0;
      for (const b of alive) party.push(b);
      const joining = player && distB(player, B.x, B.z) < 15;
      if (joining) party.push(player);
      const ttk = bossTimeToKill(party, bi);
      // Safe to start: the other team cannot contest it. Two of them dead, one dead with four of us
      // up, or three of them seen far from the lair. Both teams run this code, and without it they
      // met at the lair at the same moment and fought there instead.
      let seenFar = 0, seenNear = 0;
      for (let k = 0; k < enemyRecs.length; k++) {
        const j = w.idx(enemyRecs[k].id);
        if (f.dead[j] || !canSeeTeam(team, enemyRecs[k].id)) continue;
        const d = len(f.x[j] - B.x, f.z[j] - B.z);
        if (d > 35) seenFar++; else if (d < 16) seenNear++;
      }
      // P3F (10-minute match): a looser start, as the window for the boss is 4:20 to about 7:00.
      // P3F fix (critic R3): one enemy seen far is enough (was two); the gate sat at 4 of 10 on Normal.
      const safe = seenNear === 0 && (joining || enemyDead >= 1 || seenFar >= 1);
      const ready = party.length >= Math.min(4, mine.length + (T.player ? 1 : 0)) && hpAvg > 0.6 && hpMin > 0.4 && ttk < ttkMax && safe;
      if (ready || T.goal === 'boss') {
        const stage = T.stage || (T.stage = bossStage(B, homeOf(team)));
        let gathered = 0;
        for (let k = 0; k < alive.length; k++) if (distB(alive[k], stage[0], stage[1]) < 10 || distB(alive[k], B.x, B.z) < 9) gathered++;
        if (T.goal !== 'boss') { T.bossFrom = ctx.tick; T.bossGo = false; T.bossHit = -1; T.bossDmg = 0; T.bossTriesSpawn++; T.bossLow = 1; T.bossPow = rawPower(party, bi); }
        // the fight clock starts at our first hit (onDamaged): walking and gathering do not count
        const fightS = T.bossHit < 0 ? 0 : (ctx.tick - T.bossHit) / TPS;
        T.bossLow = Math.min(T.bossLow, f.hp[bi] / f.hpMax[bi]);
        // after 10 s of hitting, project the kill from the damage we actually did
        let hopeless = false;
        if (fightS >= 15) {
          const rate = T.bossDmg / fightS;
          hopeless = rate <= 0 || fightS + f.hp[bi] / rate > 70; // P3F: 10 s / 58 s -> 15 s / 70 s (enrage at 75)
        }
        const slow = T.bossHit < 0 && ctx.tick - T.bossFrom > 40 * TPS; // never got going
        const contested = T.bossHit < 0 && seenNear >= 2; // they came: fight them, not the boss
        if (T.goal === 'boss' && (party.length < 3 || (hpAvg < 0.35 && f.hp[bi] > f.hpMax[bi] * 0.35) || hopeless || slow || contested || fightS > 70)) {
          // keep what this try measured: damage a second against the attack power we brought
          if (fightS >= 5 && T.bossPow > 0) { T.bossRate = T.bossDmg / fightS; T.bossRatePow = T.bossPow; }
          // a try that never started (contested, no start) does not use up the spawn's attempt
          if (T.bossHit < 0) T.bossTriesSpawn = Math.max(0, T.bossTriesSpawn - 1);
          // P3F: shorter waits (were 150 / 20 / 45 s) for the 10-minute match
          T.bossAbort = ctx.tick + (hopeless || fightS > 70 ? 60 : contested ? 15 : 25) * TPS; T.goal = 'farm';
          stats.bossQuit++;
          const why = party.length < 3 ? 'few' : hpAvg < 0.35 ? 'hurt' : hopeless ? 'slow kill' : contested ? 'contested' : slow ? 'no start' : 'long';
          if (stats.bossTries.length < 40) stats.bossTries.push({ team, from: T.bossFrom / TPS, hit: T.bossHit < 0 ? -1 : T.bossHit / TPS, hpLeft: f.hp[bi] / f.hpMax[bi], why });
        } else {
          boss = T.bossTask;
          boss.stage = stage;
          boss.go = gathered >= Math.min(3, alive.length) || (T.goal === 'boss' && T.bossGo);
          T.bossGo = boss.go;
        }
      }
    }

    // The river guardian (BIBLE 6.1, R1 CR-game 3): two heroes from the side lane nearer the Ford go
    // when Mirefin is up, no enemy hero is seen near the Ford, and both are over 60% health.
    let guard = null;
    const G = rules && rules.guardian;
    if (!XP.noGuard && G && lanes && !boss && !defend && w.alive(G.id) && !f.dead[w.idx(G.id)] && ctx.tick > T.guardAbort && (!XP.guardGap || ctx.tick > T.guardNext || T.goal === 'guardian')) {
      const gi = w.idx(G.id);
      let seenNear = 0;
      for (let k = 0; k < enemyRecs.length; k++) {
        const j = w.idx(enemyRecs[k].id);
        if (!f.dead[j] && canSeeTeam(team, enemyRecs[k].id) && len(f.x[j] - G.x, f.z[j] - G.z) < 12) seenNear++;
      }
      if (T.goal === 'guardian') {
        // keep the pair; give up when hurt, contested or slow
        const pair = T.guardPair;
        let ok = 0, hurt = false;
        for (let k = 0; k < pair.length; k++) {
          const b = pair[k];
          if (f.dead[w.idx(b.id)]) continue;
          ok++;
          if (hpOf(b) < 0.3) hurt = true;
        }
        const long = ctx.tick - T.guardFrom > 50 * TPS;
        if (ok < 2 && f.hp[gi] > f.hpMax[gi] * 0.3 || hurt || seenNear > 0 || long) { T.guardAbort = ctx.tick + 40 * TPS; T.goal = 'farm'; }
        else guard = pair;
      } else if (seenNear === 0) {
        const gl = lanes.nearestLane(G.x, G.z);
        const pair = T.guardPair;
        pair.length = 0;
        // the side lane's heroes first, then the jungler, then the nearest other hero
        for (let pass = 0; pass < 3 && pair.length < 2; pass++) {
          sortX = G.x; sortZ = G.z;
          const cand = T.sorted;
          cand.length = 0;
          for (let k = 0; k < alive.length; k++) {
            const b = alive[k];
            if (pair.includes(b) || hpOf(b) <= 0.6) continue;
            if (XP.guardLvl && f.level[w.idx(b.id)] < XP.guardLvl) continue;
            const P = XP.guardJF ? (pass === 0 ? 1 : pass === 1 ? 0 : 2) : pass;
            if (P === 0 ? b.role === 'lane' && b.lane === gl : P === 1 ? b.role === 'jungle' : b.lane !== 1) cand.push(b);
          }
          cand.sort(byDistTo);
          for (let k = 0; k < cand.length && pair.length < 2; k++) pair.push(cand[k]);
        }
        if (pair.length >= 2) { guard = pair; T.guardFrom = ctx.tick; T.guardNext = ctx.tick + (XP.guardGap || 0) * TPS; }
      }
    }

    // push: late game, or two enemy heroes down, or the Ember
    let push = -1, pushWhy = '';
    if (lanes && !boss) {
      const late = t >= knobs.pushFrom;
      // an edge: two more of us standing, or two of them dead
      // R5 P5D fix: knobs.edgeOne: one of them down and more of us standing is an edge too (3v3: a kill
      // turns into a push instead of more ganks while the creep waves decide the match).
      const edge = (enemyDead >= 2 && fielded >= 3) || fielded - (enemyRecs.length - enemyDead) >= 2 ||
        (!!knobs.edgeOne && enemyDead >= 1 && fielded > enemyRecs.length - enemyDead);
      if (late || edge || endgame || (knobs.group && t >= (knobs.groupFrom ?? 150) && avgLvl >= 7)) {
        let best = -1, bp = -Infinity;
        for (let k = 0; k < lanes.count; k++) {
          const nx = T.next[k];
          if (!nx) continue;
          // at the spires before 12:00 only with an edge: five at home with the fountain win
          if (!edge && t < SPIRE_FROM && nx.type === 'spire') continue;
          // base buildings sit off some lanes: push the lane whose waves walk past it. In the end game
          // the open lane (its next building is in the base) comes first.
          const open = endgame && (nx.type === 'spire' || nx.type === 'crownstone') ? 60 : 0;
          const score = T.front[k] + nx.p * -0.5 + (nx.tower ? 0 : 20) + (k === T.pushLane ? 30 : 0) - Math.max(0, nx.off - 4) * 4 + open;
          if (score > bp) { bp = score; best = k; }
        }
        push = best;
        pushWhy = edge || endgame ? 'edge' : 'late';
      }
    }
    if (finishLane >= 0 && !boss) { push = finishLane; pushWhy = 'finish'; }
    T.pushLane = push;
    T.goal = defend ? 'defend' : boss ? 'boss' : guard ? 'guardian' : push >= 0 ? 'push' : 'farm';
    stats.goals[T.goal]++;

    // assign tasks
    if (defend) {
      const n = knobs.group ? Math.min(alive.length, dHeroes + 1 + (dLane < 0 ? 2 : 0)) : 1;
      const byDist = T.sorted;
      byDist.length = 0;
      for (let k = 0; k < alive.length; k++) byDist.push(alive[k]);
      sortX = dX; sortZ = dZ;
      byDist.sort(byDistTo);
      for (let k = 0; k < byDist.length; k++) {
        const b = byDist[k];
        if (k < n || (dLane >= 0 && b.lane === dLane && b.role === 'lane')) setTask(b, 'defend', b.lane, dX, dZ, -1);
      }
    }
    // the wave at a building: the nearest hero without a task (not one on the boss) clears it
    if (wave && !boss) {
      let bestB = null, bd = Infinity;
      for (let k = 0; k < alive.length; k++) {
        const b = alive[k];
        if (b.task || (guard && guard.includes(b))) continue;
        const d = distB(b, wave.x, wave.z);
        if (d < bd) { bd = d; bestB = b; }
      }
      if (bestB && bd < 60) { setTask(bestB, 'defend', bestB.lane, wave.x, wave.z, -1); stats.goals.waveDefend = (stats.goals.waveDefend || 0) + 1; }
    }
    // Hard leaves the rest of the team pushing when a single defender can
    // clear the wave. A large base attack or an exposed Crownstone calls everyone.
    if (cWave && (!boss || cBase)) {
      const all = cBase && (!knobs.siegeDefense || cCreeps >= 6 || cWave.type === 'crownstone');
      const want = all ? alive.length : Math.max(1, Math.min(alive.length - 1, Math.ceil(cCreeps / (knobs.creepsPer || 5))));
      const byDist = T.sorted;
      byDist.length = 0;
      for (let k = 0; k < alive.length; k++) if (!alive[k].task || (cBase && alive[k].task.kind !== 'defend')) byDist.push(alive[k]);
      sortX = cWave.x; sortZ = cWave.z;
      byDist.sort(byDistTo);
      let sent = 0;
      for (let k = 0; k < byDist.length && sent < want; k++) {
        const b = byDist[k];
        if (!cBase && distB(b, cWave.x, cWave.z) > 70) continue;
        setTask(b, 'defend', b.lane, cWave.x, cWave.z, -1); sent++;
      }
      if (sent) stats.goals.creepDefend = (stats.goals.creepDefend || 0) + 1;
    }
    if (guard && !defend) for (let k = 0; k < guard.length; k++) if (!f.dead[w.idx(guard[k].id)] && !(guard[k].task && guard[k].task.kind === 'defend')) setTask(guard[k], 'guardian', guard[k].lane, G.x, G.z, -1);
    for (let q = 0; q < alive.length; q++) {
      const b = alive[q];
      if (b.task) continue;
      if (boss) { b.task = boss; continue; }
      if (push >= 0 && (b.role === 'lane' || t >= JUNGLE_UNTIL)) {
        // Reserve a side lane for farm through the mid game. A kill, an open
        // base or a low tower still draws everyone to the same push.
        const farmT = knobs.group && pushWhy === 'late' && t < 350;
        if (farmT && b.role === 'lane' && b.lane !== push && b.lane !== 1) { setTask(b, 'push', b.lane, 0, 0, -1); continue; }
        if (!(farmT && XP.jungle && b.role === 'jungle')) { setTask(b, 'push', push, 0, 0, -1); continue; }
      }
      if (b.role === 'jungle' && t < JUNGLE_UNTIL) {
        const k = pickCamp(b, team);
        if (k >= 0) { setTask(b, 'jungle', b.lane, 0, 0, k); continue; }
      }
      // side lanes push their own wave in the mid game
      const pushOwn = t >= (knobs.pushOwn ?? 90) && b.role === 'lane';
      setTask(b, pushOwn ? 'push' : 'farm', b.role === 'jungle' ? (team === 0 ? 2 : 0) : b.lane, 0, 0, -1);
    }

    // gank: an exposed enemy hero the team sees in another lane. Not before the first tower falls or
    // GANK_FROM: before that every difficulty keeps the same lane time (R1 CR-game 8).
    if (knobs.gank && !boss && !defend && (XP.oldGank || t >= GANK_FROM || anyTowerDown())) {
      for (let q = 0; q < enemyRecs.length; q++) {
        const r = enemyRecs[q], j = w.idx(r.id);
        if (f.dead[j] || !canSeeTeam(team, r.id) || f.hp[j] > f.hpMax[j] * (knobs.gankHp ?? 0.55)) continue;
        const k = lanes ? lanes.nearestLane(f.x[j], f.z[j]) : -1;
        if (k < 0 || lanes.progress(k, team, lanes.project(k, f.x[j], f.z[j])[0]) > lanes.lanes[k].length * (knobs.gankDepth ?? 0.55)) continue;
        let n = 0;
        for (let p = 0; p < alive.length && n < 2; p++) {
          const b = alive[p];
          if (b.task && (b.task.kind === 'guardian' || b.task.kind === 'defend')) continue;
          if ((b.role === 'jungle' || b.lane === 1 || b.lane === k) && distB(b, f.x[j], f.z[j]) < (knobs.gankReach ?? 30)) { setTask(b, 'defend', b.lane, f.x[j], f.z[j], -1); b.gank = r.id; n++; }
        }
        if (n) { stats.goals.gank++; break; }
      }
    }
  }
  // ---------- the focus target (P4C, M-TEAMPLAY) ----------
  // The enemy hero in the fight that our team can kill first: seen, within FOCUS_NEAR of one of our heroes
  // (the player too), scored by effective health (health over the armour multiplier), a disable on it, how
  // near our heroes are, and an enemy hero the player is attacking (the allies follow the player up).
  // The current focus stays unless another scores FOCUS_KEEP better. Easy bots follow it less (knobs.focus).
  const OURS = [];
  function teamFocus(team) {
    const F = TS[team].focus;
    if (!rules || !rules.heroes) return;
    let mine = 0;
    for (let k = 0; k < bots.length; k++) if (bots[k].team === team) { mine++; break; }
    if (!mine) return;
    OURS.length = 0;
    let playerTarget = -1;
    for (let k = 0; k < rules.heroes.length; k++) {
      const r = rules.heroes[k];
      if (r.team !== team || !w.alive(r.id)) continue;
      const i = w.idx(r.id);
      if (f.dead[i]) continue;
      OURS.push(i);
      // a hero no bot drives (the player) that is attacking an enemy hero
      if (!botById.has(r.id) && f.order[i] === 3 && f.ordTarget[i] >= 0) playerTarget = f.ordTarget[i];
    }
    let best = -1, bs = -Infinity, cur = -Infinity;
    for (let k = 0; k < rules.heroes.length; k++) {
      const r = rules.heroes[k];
      if (r.team === team || !w.alive(r.id)) continue;
      const j = w.idx(r.id);
      if (f.dead[j] || (f.flags[j] & 64) || !canSeeTeam(team, r.id)) continue; // 64: FLAG.UNTARGETABLE
      let dmin = Infinity;
      for (let q = 0; q < OURS.length; q++) { const i = OURS[q], d = len(f.x[i] - f.x[j], f.z[i] - f.z[j]); if (d < dmin) dmin = d; }
      if (dmin > FOCUS_NEAR) continue;
      const ehp = f.hp[j] / Math.max(0.2, f.armorMul[j]);
      const held = (f.flags[j] & 3) !== 0; // FLAG.STUN | FLAG.ROOT
      // lower is better: the effective health, plus 25 health a tile of distance; a disabled hero counts
      // as 30% easier, and the player's target as 40% easier
      let score = -(ehp + dmin * 25) * (held ? 0.7 : 1) * (r.id === playerTarget ? 0.6 : 1);
      if (r.id === F.id) cur = score;
      if (score > bs) { bs = score; best = r.id; }
    }
    if (best < 0) { F.id = -1; return; }
    if (best === F.id) return;
    // hysteresis: keep the current focus unless the new one is clearly better (scores are negative)
    if (cur > -Infinity && bs * FOCUS_KEEP < cur) return;
    F.id = best; F.since = ctx.tick; F.engaged = false; F.by = -1;
    const j = w.idx(best);
    F.initiator = knobs.initiate && env.hasInitiator(team, f.x[j], f.z[j], 12);
    stats.focus.picks++;
  }
  function canSeeTeam(team, id) {
    // A visible tile can still hide a hero in brush or under a cloak.
    return canSee(ctx, team, id);
  }

  // ---------- signals (R5 P5D, M-PINGS; signals.js) ----------
  // Each bot keeps the team ping it answers (bot.signal): the nearest live danger ping within DANGER_REACH,
  // else the newest live gather ping within GATHER_REACH that it did not send itself. brain.js acts on it.
  // A new gather ping from a hero no bot drives (the player) gets an 'on my way' flare from the nearest bot
  // that answers it.
  const signals = signalsOf(ctx);
  const PINGS = [];
  let signalSeq = -1;
  const sigStats = { gather: 0, danger: 0, omw: 0, botDanger: 0 };
  const answered = new Set();
  function applySignals(team) {
    const P = signals.active(team, PINGS);
    let omwFor = null, omwBot = null, omwD = Infinity;
    for (let k = 0; k < bots.length; k++) {
      const b = bots[k];
      if (b.team !== team) continue;
      const i = w.idx(b.id);
      b.signal = null;
      if (!P.length || f.dead[i]) continue;
      let best = null, bd = Infinity;
      for (let q = 0; q < P.length; q++) {
        const p = P[q];
        if (p.type !== 'danger') continue;
        const d = len(f.x[i] - p.x, f.z[i] - p.z);
        if (d < DANGER_REACH && d < bd) { bd = d; best = p; }
      }
      if (!best && !(b.task && b.task.kind === 'boss' && b.task.go)) {
        for (let q = P.length - 1; q >= 0; q--) {
          const p = P[q];
          if (p.type !== 'gather' || p.from === b.id) continue;
          const d = len(f.x[i] - p.x, f.z[i] - p.z);
          if (d <= GATHER_REACH) { best = p; bd = d; break; }
        }
      }
      b.signal = best;
      if (!best) continue;
      const key = best.seq * 64 + k;
      if (!answered.has(key)) { answered.add(key); sigStats[best.type]++; }
      if (best.type === 'gather' && !best.bot && !botById.has(best.from) && !answered.has(-best.seq) && bd < omwD) { omwFor = best; omwBot = b; omwD = bd; }
    }
    if (omwFor && bd2ok(omwD)) {
      answered.add(-omwFor.seq);
      const i = w.idx(omwBot.id);
      if (signals.ping(team, 'omw', f.x[i], f.z[i], omwBot.id, { bot: true })) sigStats.omw++;
    }
    if (answered.size > 4096) answered.clear();
  }
  const bd2ok = (d) => d > 4; // a bot already at the spot does not say it is on its way
  // Danger flares from bots (1 Hz, with the team layer): two or more enemy heroes the team sees within 8
  // tiles of each other, near an allied hero (the player too) with fewer allies by it than enemies there.
  // One flare a team every DANGER_GAP s, rolled against knobs.pings.
  const DANGER_GAP = 12 * TPS;
  const dangerAt = [-1e9, -1e9];
  function botDanger(team) {
    if (!rules || !rules.heroes || ctx.tick - dangerAt[team] < DANGER_GAP) return;
    const H = rules.heroes;
    for (let a = 0; a < H.length; a++) {
      const ea = H[a];
      if (ea.team === team || !w.alive(ea.id)) continue;
      const ja = w.idx(ea.id);
      if (f.dead[ja] || !canSeeTeam(team, ea.id)) continue;
      let c = 0, cx = 0, cz = 0;
      for (let q = 0; q < H.length; q++) {
        const e = H[q];
        if (e.team === team || !w.alive(e.id)) continue;
        const j = w.idx(e.id);
        if (f.dead[j] || !canSeeTeam(team, e.id) || len(f.x[j] - f.x[ja], f.z[j] - f.z[ja]) > 8) continue;
        c++; cx += f.x[j]; cz += f.z[j];
      }
      if (c < 2) continue;
      cx /= c; cz /= c;
      // the ally nearest the group, and how many allies stand by it
      let near = -1, nd = Infinity;
      for (let q = 0; q < H.length; q++) {
        const r = H[q];
        if (r.team !== team || !w.alive(r.id)) continue;
        const j = w.idx(r.id);
        if (f.dead[j]) continue;
        const d = len(f.x[j] - cx, f.z[j] - cz);
        if (d < nd) { nd = d; near = j; }
      }
      if (near < 0 || nd > 16 || nd < 3) continue;
      let mates = 0;
      for (let q = 0; q < H.length; q++) {
        const r = H[q];
        if (r.team !== team || !w.alive(r.id)) continue;
        const j = w.idx(r.id);
        if (!f.dead[j] && len(f.x[j] - f.x[near], f.z[j] - f.z[near]) <= 12) mates++;
      }
      if (mates >= c) continue;
      // the sender: the team's bot nearest the group
      let from = null, fd = Infinity;
      for (let q = 0; q < bots.length; q++) {
        const b = bots[q];
        if (b.team !== team || f.dead[w.idx(b.id)]) continue;
        const d = distB(b, cx, cz);
        if (d < fd) { fd = d; from = b; }
      }
      if (!from) return;
      dangerAt[team] = ctx.tick;
      if (rng.float() >= (knobs.pings ?? 1)) return;
      if (signals.ping(team, 'danger', cx, cz, from.id, { bot: true })) sigStats.botDanger++;
      return;
    }
  }

  // ---------- the tick ----------
  // New lane creeps face their way before their first step (R6 P6B side bias). Units spawn facing yaw 0
  // (+z), and a mover turns at its turn rate before it walks: team 0's waves head toward -z and stood
  // turning for some ticks while team 1's walked off, so the waves met off the middle (with the mirrored
  // lane fields: Emberhold 60% over 100 swap matches; with this, 50%). The rules spawn the wave after
  // the sim step and the world lists them only at the next one, so this looks at every slot before it. Rule request to P6C: set the yaw at spawn instead.
  const faced = new Int32Array(f.gen.length);
  function faceNewCreeps() {
    if (!ctx.flow) return;
    // every slot, not w.live: a wave spawned after the last sim step is not committed (listed) yet
    for (let i = 0, n = w.cap; i < n; i++) {
      if (!(f.mask[i] & MASK.CREEP) || f.dead[i] || faced[i] === f.gen[i]) continue;
      if (onlyTeam >= 0 && f.team[i] !== onlyTeam) continue;
      faced[i] = f.gen[i];
      if (f.vx[i] !== 0 || f.vz[i] !== 0) continue; // walking already
      const v = ctx.flow.sample(f.ordField[i], f.x[i], f.z[i], FACE);
      if (v && (v[0] !== 0 || v[1] !== 0)) f.yaw[i] = f.pyaw[i] = Math.atan2(v[0], v[1]);
    }
  }
  const FACE = new Float64Array(2);

  function think(tick) {
    if (out.length) out.length = 0;
    waveN = 0;
    faceNewCreeps();
    refreshHeroes();
    if (!bots.length) return out;
    stats.thinkTicks++;
    if (lanes && (lastTeam < 0 || tick - lastTeam >= TEAM_EVERY)) {
      lastTeam = tick;
      laneState();
      for (const team of [0, 1]) teamThink(team);
      for (const team of [0, 1]) if (onlyTeam < 0 || onlyTeam === team) botDanger(team);
      signalSeq = -1; // the team layer reset the tasks: read the pings again
    }
    if (signals.seq !== signalSeq || (signals.list.length && tick % 15 === 0)) { signalSeq = signals.seq; for (const team of [0, 1]) if (onlyTeam < 0 || onlyTeam === team) applySignals(team); }
    for (const T of TS) if (T.focusAt < 0 || tick - T.focusAt >= FOCUS_EVERY) { T.focusAt = tick; teamFocus(T.team); }
    for (let k = 0; k < bots.length; k++) bots[k].think(tick, out);
    if (objectiveBots) objectiveBots.think(tick, bots, out);
    stats.commands += out.length;
    return out;
  }

  // Warm up: run the team layer and one dry think per brain now, so tick 0 is not a cold-start spike
  // (CR-perf R1 6). The team layer runs again on the first tick.
  if (opts.warm !== false && ctx.tick === 0) {
    refreshHeroes();
    if (bots.length && lanes) { laneState(); for (const team of [0, 1]) teamThink(team); }
    for (let k = 0; k < bots.length; k++) bots[k].warm();
    for (const k in stats.goals) stats.goals[k] = 0;
    for (const T of TS) { T.goal = 'farm'; T.pushLane = -1; T.defendId = -1; }
    waveN = 0;
  }

  // focusOf(team): the team's focus target id, or -1 (bot.mjs measures the focus-fire share with it)
  const focusOf = (team) => { const F = TS[team].focus; return F.id >= 0 && w.alive(F.id) && !f.dead[w.idx(F.id)] ? F.id : -1; };
  stats.signals = sigStats;
  return { think, bots, knobs, stats: () => stats, teams: TS, lanes, focusOf, objectiveBots, signals, applySignals };
}
