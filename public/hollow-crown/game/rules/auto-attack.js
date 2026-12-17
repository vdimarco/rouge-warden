// Auto attack for the player's hero (phone controls; settings 'autoAttack'). Plain functions over the sim
// world (struct of arrays), so node tests can call them with a small stand-in world.
//
// pickAutoTarget(w, i, o) -> sim id of the unit hero index i should attack now, or -1.
//   Only enemies the team sees, in attack reach (range + radii + o.slack). Order, the same classes as the
//   desktop attack-move (engine/ai/lane.js), with the hero's own safety first:
//     0. an enemy hero that is hitting this hero (its attack target, or its last hero hit in the last second);
//     1. finishing blows on lane creeps, then other creeps and summons (neutral camps only when they hit this hero);
//     2. other enemy heroes;
//     3. buildings.
//   Nearest edge distance inside a class. Never by itself under an enemy tower: a target in an enemy tower's
//   reach, or any target while the hero stands in that reach, is skipped unless that tower targets the hero.
// shouldDrop(w, i, target, anchor, o) -> true when an auto target has left the leash: the target is further
//   than reach + LEASH from where the auto attack started, or the hero has walked LEASH from there.
//   The player's own orders (a tap on a foe, the attack button) have no leash.
// o: { seen(j) -> bool (team vision), tick, slack }
import { ECONOMY } from '../content/economy.js';
import { MASK, FLAG } from '../../engine/sim/world.js';

export const LEASH = 2.5; // tiles
export const RECENT = 30; // ticks: a hero hit in the last second counts as hitting
const SLACK = 0.25; // tiles past attack reach (the sim's own reach check is exact)

const NO = () => true;
function live(w, j) { const f = w.f; return !f.dead[j] && w.isLive(j) && !(f.flags[j] & FLAG.UNTARGETABLE); }
const dist = (f, a, b) => Math.hypot(f.x[a] - f.x[b], f.z[a] - f.z[b]);

// The same basic-hit estimate drives the gold bar tip and auto target priority.
// Callers check team sight. This uses current health, without predicting other
// attacks in flight, a critical hit, an ability proc or the next cooldown.
export function canLastHit(w, i, j) {
  const f = w.f, mask = f.mask[j];
  if (!(mask & MASK.CREEP) || (mask & (MASK.NEUTRAL | MASK.SUMMON)) || f.team[j] === f.team[i]) return false;
  if (f.dead[i] || f.dead[j] || (f.flags[j] & (FLAG.INVULN | FLAG.UNTARGETABLE)) || !(f.hp[j] > 0)) return false;
  const hit = f.damage[i] * ECONOMY.siege.laneHit * f.dmgDealt[i] * f.armorMul[j] * f.dmgTaken[j];
  return f.hp[j] <= hit && dist(f, i, j) <= f.range[i] + f.radius[i] + f.radius[j];
}

// Index of an enemy tower whose reach covers unit j (or the point of unit i), not targeting hero `me`.
function towerOver(w, i, j, me) {
  const f = w.f, team = f.team[i];
  for (let n = 0; n < w.count; n++) {
    const t = w.live[n];
    if (!(f.mask[t] & MASK.STRUCTURE) || f.team[t] === team || !(f.damage[t] > 0) || !live(w, t)) continue;
    if (f.target[t] === me || f.atkTarget[t] === me) continue; // it already shoots this hero
    const reach = f.range[t] + f.radius[t];
    if (dist(f, t, j) <= reach + f.radius[j] || dist(f, t, i) <= reach + f.radius[i]) return t;
  }
  return -1;
}

function classOf(w, i, j, me, tick) {
  const f = w.f, m = f.mask[j];
  if (m & MASK.STRUCTURE) return 3;
  if (m & MASK.HERO) {
    const hits = f.atkTarget[j] === me || (f.aggrVictim[j] === me && f.aggrTick[j] >= tick - RECENT);
    return hits ? 0 : 2;
  }
  if (m & MASK.NEUTRAL) return f.atkTarget[j] === me ? 1 : -1; // a camp is not pulled by itself
  return canLastHit(w, i, j) ? 0.5 : 1;
}

export function pickAutoTarget(w, i, o = {}) {
  const f = w.f, me = w.id(i), seen = o.seen || NO, tick = o.tick | 0, slack = o.slack ?? SLACK;
  if (f.dead[i] || !(f.damage[i] > 0)) return -1;
  const reach = f.range[i] + f.radius[i] + slack;
  let best = -1, bc = 9, bd = Infinity;
  for (let n = 0; n < w.count; n++) {
    const j = w.live[n];
    if (j === i || !(f.mask[j] & MASK.UNIT) || f.team[j] === f.team[i] || !live(w, j)) continue;
    if (!seen(j)) continue;
    const d = dist(f, i, j) - f.radius[j];
    if (d > reach) continue;
    const c = classOf(w, i, j, me, tick);
    if (c < 0 || c > bc || (c === bc && d >= bd)) continue;
    if (towerOver(w, i, j, me) >= 0) continue;
    bc = c; bd = d; best = j;
  }
  return best < 0 ? -1 : w.id(best);
}

// anchor: [x, z] where the auto attack started.
export function shouldDrop(w, i, target, anchor, o = {}) {
  const f = w.f;
  if (!w.alive(target)) return true;
  const j = w.idx(target);
  if (!live(w, j) || (o.seen && !o.seen(j))) return true;
  const reach = f.range[i] + f.radius[i] + f.radius[j];
  if (Math.hypot(f.x[j] - anchor[0], f.z[j] - anchor[1]) > reach + LEASH) return true;
  if (Math.hypot(f.x[i] - anchor[0], f.z[i] - anchor[1]) > LEASH) return true;
  return towerOver(w, i, j, w.id(i)) >= 0;
}

// The nearest seen enemy within `r` tiles of hero i (heroes only with o.heroes), for the attack button:
// a tap attack-moves toward it, a hold locks onto the nearest enemy hero. -> sim id or -1.
export function nearestEnemy(w, i, r, o = {}) {
  const f = w.f, seen = o.seen || NO;
  let best = -1, bd = Infinity;
  for (let n = 0; n < w.count; n++) {
    const j = w.live[n];
    if (j === i || !(f.mask[j] & MASK.UNIT) || f.team[j] === f.team[i] || !live(w, j) || !seen(j)) continue;
    if (o.heroes && !(f.mask[j] & MASK.HERO)) continue;
    if ((f.mask[j] & MASK.NEUTRAL) && !o.neutral) continue;
    const d = dist(f, i, j) - f.radius[j];
    if (d <= r && d < bd) { bd = d; best = j; }
  }
  return best < 0 ? -1 : w.id(best);
}
