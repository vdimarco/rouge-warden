// Bots and the timed prizes (P4D, R4; M-OBJECTIVES): Lantern wells and Beacon stones (content/objectives.js,
// run by game/rules/index.js). Two parts:
//   objectiveGoals(rules, team, out) -> out: [{ k, kind, id, x, z, score }] for every objective worth a trip
//     now, best first. The announced Lantern Well scores 1.2, a well the enemy is filling 1.1, a held beacon
//     1.05 (R5 P5D fix, was 0.6); a lit well 1; a beacon the team does not hold 1 (R5 P5D fix, was 0.8);
//     a well that lights within `lead` seconds 0.7. Beacons are walked to from 1.3 x the tier's walk.
//   createObjectiveBots(ctx, C, { rules, knobs }) -> { think(tick, bots, out), stats }
//     The layer the bot team runs after its hero brains (bots/index.js think, the P4C wiring line):
//       objectiveBots.think(tick, bots, out);
//     bots: the hero bot list of createBots (each { id, team, action, task, rec }); out: that tick's commands.
//     Once a second, per team, it sends the best free hero to each goal (by score over distance, within the
//     tier's walk; at most `max` heroes a team at once). A sent hero's own commands are taken out of `out`
//     and replaced by a move onto the objective. Combat takes priority except for a short approach
//     to a featured well by a healthy runner. A hero that retreats, goes home or
//     dies, or whose goal closes or is taken, or that has walked `giveUp` seconds, is released.
//     stats: { sent, arrived, released } counts.
// Tiers: Easy sends one hero from 26 tiles, 5 s before a well lights; Normal two from 44 tiles, 15 s before;
// Hard two from 50 tiles, 20 s before.
import { OBJECTIVES } from '../content/objectives.js';

const TPS = 30;
const EVERY = 30; // ticks: the team pass
const REDIRECT_RANGE = 28; // maximum detour to the announced well, in tiles
const EARLY_GAME = 5 * 60; // seconds before the larger ranged waves arrive
const APPROACH = 14; // finish the last few steps before chasing a hero
const REISSUE = 15; // ticks: a sent hero's move is given again at most this often
const TIER = Object.freeze({
  easy: Object.freeze({ walk: 26, max: 1, lead: 5, minHp: 0.6 }),
  normal: Object.freeze({ walk: 44, max: 2, lead: 15, minHp: 0.5 }),
  hard: Object.freeze({ walk: 50, max: 2, lead: 20, minHp: 0.45 }),
});
const BUSY_TASKS = new Set(['boss', 'defend', 'guardian']);
const FREE_ACTIONS = new Set(['objective', 'farm', undefined]);

export function objectiveGoals(rules, team, out = [], lead = 8) {
  out.length = 0;
  const list = rules && rules.objectives;
  if (!list) return out;
  for (let k = 0; k < list.length; k++) {
    const o = rules.objectiveInfo(k);
    if (!o) continue;
    let score = 0;
    // The enemy is filling this well. Give it priority over other ordinary objectives.
    if (o.kind === 'well') score = o.lit ? (o.fill[1 - team] > 0 ? 1.1 : 1) : o.nextIn <= lead ? 0.7 : 0;
    // R5 P5D fix: stones rank as high as a lit well (0.8 / 0.6 left the Hollow and Ford stones under
    // 24 of 40 contests), and an owner answers a stone the enemy is filling.
    else if (o.open && o.owner !== team) score = 1;
    else if (o.owner === team && o.fill[1 - team] > 0) score = 1.05;
    if (score > 0) {
      const featured = o.kind === 'well' && o.featured;
      out.push({ k, kind: o.kind, id: o.id, x: o.x, z: o.z, score: featured ? 1.2 : score, featured });
    }
  }
  out.sort((a, b) => b.score - a.score);
  return out;
}

export function createObjectiveBots(ctx, C, opts = {}) {
  const rules = opts.rules;
  const tier = TIER[(opts.knobs && opts.knobs.name) || 'normal'] || TIER.normal;
  const w = ctx.world, f = w.f;
  const D = (C && C.OBJECTIVES) || OBJECTIVES;
  const stats = { sent: 0, arrived: 0, released: 0 };
  // sent hero id -> { k, x, z, r, since, last, inside }
  const sent = new Map();
  const goals = [[], []];
  const taken = new Set(), mineCmds = new Set();
  let lastPass = -EVERY;
  const radiusOf = (kind) => {
    return (kind === 'well' ? D.well : D.beacon).radius;
  };

  function free(b) {
    if (!w.alive(b.id)) return false;
    const i = w.idx(b.id);
    if (f.dead[i] || f.hp[i] < f.hpMax[i] * tier.minHp) return false;
    if (b.sieging || !FREE_ACTIONS.has(b.action)) return false;
    if (b.task && BUSY_TASKS.has(b.task.kind)) return false;
    if (b.signal) return false; // R5 P5D: a ping (gather or danger) comes before a trip
    return true;
  }
  function release(id) { if (sent.delete(id)) stats.released++; }

  function pass(tick, bots) {
    for (const team of [0, 1]) {
      let mine = 0;
      for (let q = 0; q < bots.length; q++) if (bots[q].team === team) { mine++; break; }
      if (!mine) continue;
      const G = objectiveGoals(rules, team, goals[team], tier.lead);
      // release heroes whose goal is gone
      for (const [id, s] of sent) {
        const b = bots.find((x) => x.id === id);
        if (!b || b.team !== team) continue;
        const goal = G.find((g) => g.k === s.k);
        if (!goal || tick - s.since > s.giveUp) release(id);
        else s.featured = goal.featured;
      }
      let count = 0;
      for (const [id] of sent) { const b = bots.find((x) => x.id === id); if (b && b.team === team) count++; }
      for (let g = 0; g < G.length; g++) {
        const goal = G[g];
        // Normal and Hard may set out before the announcement. Only an
        // unfinished trip to the other well can change course, even at cap.
        if (count >= tier.max && !goal.featured) break;
        let have = false;
        for (const [, s] of sent) if (s.k === goal.k && s.team === team) { have = true; break; }
        if (have) continue;
        let best = null, bs = -Infinity, bd = 0;
        for (let q = 0; q < bots.length; q++) {
          const b = bots[q];
          if (b.team !== team || !free(b)) continue;
          const trip = sent.get(b.id);
          if (!trip && count >= tier.max) continue;
          const i = w.idx(b.id), d = Math.hypot(f.x[i] - goal.x, f.z[i] - goal.z);
          if (trip) {
            if (!goal.featured || trip.inside || d > REDIRECT_RANGE || tick < b.unstick) continue;
            if (Math.hypot(f.x[i] - trip.x, f.z[i] - trip.z) <= trip.r) continue;
            if (f.castPhase[i] === 1 || f.castPhase[i] === 3) continue;
            if (!G.some((g) => g.k === trip.k && g.kind === 'well')) continue;
          }
          if (d > tier.walk * (goal.kind === 'beacon' ? 1.3 : 1)) continue; // R5 P5D fix: stones sit far out by the corners
          const sc = goal.score / (1 + d / 20);
          if (sc > bs) { bs = sc; best = b; bd = d; }
        }
        if (!best) continue;
        // give up after the walk at a slow pace plus the hold and a fight
        const giveUp = Math.round((bd / 3 + 20) * TPS);
        if (sent.has(best.id)) release(best.id);
        else count++;
        sent.set(best.id, {
          k: goal.k, team, x: goal.x, z: goal.z, r: radiusOf(goal.kind), since: tick, last: -REISSUE, giveUp,
          inside: false, featured: goal.featured, arrival: -1, closing: -1,
        });
        stats.sent++;
      }
    }
  }

  function think(tick, bots, out) {
    if (!rules || !rules.objectives || !rules.objectives.length) return out;
    if (tick - lastPass >= EVERY) { lastPass = tick; pass(tick, bots); }
    if (!sent.size) return out;
    taken.clear(); mineCmds.clear();
    for (const [id, s] of sent) {
      const b = bots.find((x) => x.id === id);
      if (!b || !w.alive(id)) { release(id); continue; }
      const i = w.idx(id);
      // R5 P5D fix: a team call (defend a building, the boss, Mirefin) releases the hero too. Before, a sent
      // hero kept walking to its well while the team defended, and the creep waves decided the match.
      if (f.dead[i] || b.sieging || b.action === 'retreat' || b.action === 'home' || b.action === 'dead' || b.signal || (b.task && BUSY_TASKS.has(b.task.kind))) { release(id); continue; }
      const dx = f.x[i] - s.x, dz = f.z[i] - s.z, d2 = dx * dx + dz * dz, r = s.r * 0.5;
      if (s.featured && d2 <= s.r * s.r && s.arrival < 0) s.arrival = tick;
      if (b.action === 'fight') {
        // A fresh chase outside the circle otherwise concedes the capture.
        // Commit for at most four seconds, including up to two on the point.
        // Easy takes the fight on the way. In the second half all tiers
        // keep their normal attacks as the larger waves threaten towers.
        if (!s.featured || tier === TIER.easy || rules.time() >= EARLY_GAME) continue;
        if (d2 > APPROACH * APPROACH || f.hp[i] < f.hpMax[i] * 0.6) continue;
        if (s.arrival >= 0 && tick - s.arrival >= 2 * TPS) continue;
        if (s.closing < 0) s.closing = tick;
        if (tick - s.closing > 4 * TPS) continue;
      }
      // Keep the assignment, but let the hero finish its dodge or escape.
      // This also defers automatic move reissues while the danger persists.
      if (tick < b.unstick) continue;
      if (f.castPhase[i] === 1 || f.castPhase[i] === 3) continue; // R5 P5D: a move would cancel the cast or channel
      taken.add(id);
      if (!s.inside && d2 <= s.r * s.r) { s.inside = true; stats.arrived++; }
      const hadOwn = out.some((c) => c.unit === id);
      if (d2 > r * r && (hadOwn || tick - s.last >= REISSUE)) {
        s.last = tick;
        const c = { unit: id, type: 'move', x: s.x, z: s.z };
        mineCmds.add(c);
        out.push(c);
      }
    }
    if (taken.size) {
      let n = 0;
      for (let q = 0; q < out.length; q++) { const c = out[q]; if (!taken.has(c.unit) || mineCmds.has(c)) out[n++] = c; }
      out.length = n;
    }
    return out;
  }

  return { think, stats, sent };
}
