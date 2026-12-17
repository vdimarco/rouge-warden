// Authored ward spots for the bots (P4C, M-TEAMPLAY: bots planted Watcher Seeds at random spots). Package P4C.
// WARD_SPOTS[team]: points that watch the ways into a team's half and the objectives: the approach to
// Cinder Hollow (the boss), the river on both sides of the Crownfall, Wellstone Ford (Mirefin), and the
// mouths of the own large and medium camps. Team 1's spots mirror team 0's across the river (x and z swap),
// as Ardenmere does. Each spot was snapped to open ground with clearance for a hero (nav grid, 2026-12-11).
// SPOT_TOLERANCE: a seed planted this close to a spot counts as on it (qa/hollow-crown/bot.mjs).
// createWardPlan(team) -> { free(x, z, reach, tick) -> [x, z] or null, planted(x, z, tick), spots }
// Prior art: Dota 2 bot scripts ward from fixed per-team spot tables; the bot API (Valve Developer Community,
// "Dota Bot Scripting") gives no ward planner, so script authors ship their own lists of map spots.
const TEAM0 = Object.freeze([
  Object.freeze([44.5, 45.5]), // Cinder Hollow approach
  Object.freeze([55.5, 56.5]), // river, boss side of the Crownfall
  Object.freeze([77.5, 82]), // river, Ford side of the Crownfall
  Object.freeze([89.5, 94]), // Wellstone Ford
  Object.freeze([44.5, 80]), // large camp mouth
  Object.freeze([62, 94.5]), // medium camp mouth
]);
export const WARD_SPOTS = Object.freeze([TEAM0, Object.freeze(TEAM0.map((p) => Object.freeze([p[1], p[0]])))]);
export const SPOT_TOLERANCE = 1.5;
const SEED_LIFE = 180 * 30; // ticks: a Watcher Sprout lives 180 s (content/abilities.js watcher-seed.use)

export function createWardPlan(team) {
  const spots = WARD_SPOTS[team === 1 ? 1 : 0];
  const until = new Int32Array(spots.length).fill(-1);
  const OUT = [0, 0];
  // The nearest spot within reach of (x, z) with no live seed of ours on it.
  function free(x, z, reach, tick) {
    let best = -1, bd = reach * reach;
    for (let k = 0; k < spots.length; k++) {
      if (until[k] > tick) continue;
      const dx = spots[k][0] - x, dz = spots[k][1] - z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = k; }
    }
    if (best < 0) return null;
    OUT[0] = spots[best][0]; OUT[1] = spots[best][1];
    return OUT;
  }
  function planted(x, z, tick) {
    for (let k = 0; k < spots.length; k++) {
      const dx = spots[k][0] - x, dz = spots[k][1] - z;
      if (dx * dx + dz * dz <= SPOT_TOLERANCE * SPOT_TOLERANCE) until[k] = tick + SEED_LIFE;
    }
  }
  return { free, planted, spots };
}
