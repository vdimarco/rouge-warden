// Difficulty knobs (research/gameplay.md 4.12, research/engine.md 11.2). Package G4.
// think: ticks between hero thinks (30 Hz sim). react: ticks a new enemy hero must be seen before a bot
// acts on it (600 / 270 / 170 ms). lastHit: chance a last hit is timed right. aim: skill shot error as a
// share of the lead distance plus a flat spread in tiles. gank, group: roam and team calls.
// goldPct: passive gold bonus. fightRatio: local power ratio needed to start a fight. retreatHp: health
// share under which a bot near enemies backs off. holdFast: the bot team uses Hold Fast. castChance:
// chance a bot looks at its abilities on a think (slower, sloppier casting on Easy).
export const KNOBS = Object.freeze({
  easy: Object.freeze({
    name: 'easy', think: 9, react: 18, lastHit: 0.45, aimLead: 0.45, aimSpread: 1.6, gank: false, group: false, boss: false,
    goldPct: -20, fightRatio: 1.35, retreatHp: 0.25, holdFast: false, castChance: 0.35,
  }),
  normal: Object.freeze({
    name: 'normal', think: 7, react: 8, lastHit: 0.75, aimLead: 0.8, aimSpread: 0.6, gank: true, group: true, boss: true,
    goldPct: 0, fightRatio: 1.15, retreatHp: 0.33, holdFast: true, castChance: 0.8,
  }),
  hard: Object.freeze({
    name: 'hard', think: 5, react: 5, lastHit: 0.92, aimLead: 1, aimSpread: 0.25, gank: true, group: true, boss: true,
    goldPct: 15, fightRatio: 1.05, retreatHp: 0.35, holdFast: true, castChance: 1,
  }),
});

export const DIFFICULTIES = Object.freeze(['easy', 'normal', 'hard']);
export const knobsFor = (name) => KNOBS[name] || KNOBS.normal;
