// game/heat.js: heat levels (jam build). Each win unlocks the next heat, up to HEAT_MAX. A run at heat n
// plays with the first n rules below, all at once. Pure: no DOM, no RNG. main.js and game/run.js apply it.
//
//   heatMods(n)             the numbers a run at heat n plays with
//   bossDefAtHeat(def, n)   a copy of a boss def with faster wind-ups and walk (rule 3), or def itself
//   clampHeat(n, max)       a stored or asked-for heat, made safe

export const HEAT_MAX = 5;

/** In the order they are added. The names and lines are shown on the title and the win screen. */
export const HEAT_RULES = Object.freeze([
  Object.freeze({ id: 'heavy', name: 'HEAVY HANDS', line: 'ENEMIES HIT 25% HARDER' }),
  Object.freeze({ id: 'iron', name: 'IRON SKIN', line: 'ENEMIES HAVE 30% MORE HEALTH' }),
  Object.freeze({ id: 'rushed', name: 'RUSHED BOSSES', line: 'BOSSES WIND UP AND WALK 15% FASTER' }),
  Object.freeze({ id: 'dry', name: 'NO MEDKITS', line: 'THE RUN STARTS WITH NO MEDKITS' }),
  Object.freeze({ id: 'glass', name: 'GLASS CORE', line: '25% LESS MAXIMUM HEALTH' }),
]);

export const HEAT_TUNE = Object.freeze({
  hurtMul: 1.25, enemyHpMul: 1.3, bossTelegraphMul: 0.85, bossWalkMul: 1.15, heroHpMul: 0.75,
  /** No boss wind-up is made shorter than this (s), whatever the heat: the game's readable-tell rule. */
  minTelegraph: 0.3,
});

/** @returns {number} an integer in 0..max (max defaults to HEAT_MAX) */
export function clampHeat(n, max) {
  const top = Math.max(0, Math.min(HEAT_MAX, max === undefined ? HEAT_MAX : Math.floor(+max) || 0));
  const v = Math.floor(+n);
  return isFinite(v) && v > 0 ? Math.min(v, top) : 0;
}

/** The numbers a run at heat n plays with. At heat 0 every multiplier is 1 and nothing is off. */
export function heatMods(n) {
  const h = clampHeat(n);
  return {
    heat: h,
    hurtMul: h >= 1 ? HEAT_TUNE.hurtMul : 1,
    enemyHpMul: h >= 2 ? HEAT_TUNE.enemyHpMul : 1,
    rushedBosses: h >= 3,
    noMedkits: h >= 4,
    heroHpMul: h >= 5 ? HEAT_TUNE.heroHpMul : 1,
  };
}

const ATTACKS = ['slam', 'cannon', 'charge', 'sweep', 'throw'];

/**
 * A boss def at heat n. Below heat 3 it is def itself. From heat 3 a copy whose phases wind up faster and walk
 * faster; a phase's telegraph multiplier is only lowered as far as keeps every attack's wind-up (and a slam's
 * follow-up) at HEAT_TUNE.minTelegraph or longer.
 */
export function bossDefAtHeat(def, n) {
  if (!heatMods(n).rushedBosses || !def || !Array.isArray(def.phases)) return def;
  let shortest = Infinity;
  for (const a of ATTACKS) {
    const at = def[a];
    if (!at) continue;
    if (at.telegraph > 0) shortest = Math.min(shortest, at.telegraph);
    if (at.followTelegraph > 0) shortest = Math.min(shortest, at.followTelegraph);
  }
  const phases = def.phases.map((p) => {
    const base = p.telegraphMul > 0 ? p.telegraphMul : 1;
    const floor = isFinite(shortest) ? HEAT_TUNE.minTelegraph / shortest : 0;
    const mul = Math.max(base * HEAT_TUNE.bossTelegraphMul, Math.min(base, floor));
    return { ...p, telegraphMul: mul, walk: (p.walk || 0) * HEAT_TUNE.bossWalkMul };
  });
  return { ...def, phases };
}
