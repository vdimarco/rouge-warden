// The practice tier (R5 P5F, M-ONBOARD): the bots of the guided practice match. Both teams' bots use it,
// so the player's lane is calm while the guide teaches move, tower range, last hit, learn, cast, shop and
// recall. The bots farm slowly, never start a fight with a hero, run home early, cast little and leave
// buildings and the boss alone. pushFrom past the 10-minute cap: they never group to push.
// knobs.js adds it as KNOBS.practice (practice is not in DIFFICULTIES, so tier series do not run it).
// Plain data, no imports: the bots, the page and node checks all load it.
export const PRACTICE_KNOBS = Object.freeze({
  name: 'practice', think: 12, reactMs: 600, lastHit: 0.1, lhReach: 0.5, aimLead: 0.3, aimSpread: 2, gank: false, group: false,
  pushFrom: 900, groupFrom: 900, pushOwn: 900, boss: false, bossTtk: 2, goldPct: -40, fightRatio: 50, retreatHp: 0.6,
  holdFast: false, castChance: 0.1, laneTrade: 0, towerHits: 0, siege: 0, waveDefend: false,
  focus: 0, kite: 0, dodge: 0, initiate: false, campFarm: 0, clear: 0, denyNear: 0, pings: 0,
  commit: 0, edge: 0, chase: 0, homeHp: 0.6, fleeRatio: 2, fightLH: 0,
});
