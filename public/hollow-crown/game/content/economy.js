// Match numbers the rules read: gold, bounties, XP, respawn, waves, camps, boss, timers (BIBLE 5 to 7, 9, 14, 16;
// research/gameplay.md 4 and 5 where the BIBLE gives no number). Package G3. Times are in seconds.
export const ECONOMY = Object.freeze({
  gold: Object.freeze({ start: 450, perSecond: 1.5, from: 15 }),
  heroKill: Object.freeze({ base: 120, perLevel: 12, streakPer: 40, streakFrom: 3, streakMax: 240, assistShare: 0.5, assistRange: 12 }),
  heroXp: Object.freeze({ base: 40, perLevel: 30, range: 10 }),
  creepXpRange: 10,
  deny: Object.freeze({ hpBelow: 0.5, xpShare: 0.5 }),
  levelCap: 12,
  // XP to go from level L to L + 1 is 80 + 35 (L - 1); XP_TOTAL[L - 1] is the total to reach level L (2805 to 12).
  // R1 CR-game 9: research/gameplay.md's 80 + 60 (L - 1) (4180 to 12) fits a 30-minute game; matches here end
  // 13:00 to 20:00, where it left the mean final level at 7.5. The BIBLE gives no XP curve.
  xpToNext: Object.freeze({ base: 80, perLevel: 35 }),
  // Basic rank n needs hero level 2n - 1; the ultimate's ranks come at 5, 9 and 12 (BIBLE 4).
  ultLevels: Object.freeze([5, 9, 12]),
  respawn: Object.freeze({ base: 4, perLevel: 2, lateAdd: 5, lateFrom: 780 }),
  waves: Object.freeze({
    first: 15, every: 25, melee: 3, ranged: 1, siegeEvery: 3, siegeFrom: 180, extraMeleeFrom: 360, extraRangedFrom: 600,
    growthEvery: 120, growthPct: 5, growthCap: 7, spacing: 1.2,
  }),
  empowered: Object.freeze({ hpPct: 40, dmgPct: 30, gold: 10 }),
  // patience: a camp monster or Mirefin that cannot reach its target (target past the leash from home, or
  // no progress toward it) for this many seconds walks home; one that cannot walk home for as long is put
  // back (R1 CR-game 4).
  camps: Object.freeze({ first: 45, respawn: 60, leash: 8, clearRadius: 5, patience: 3 }),
  mirefin: Object.freeze({ first: 180, respawn: 180, leash: 8, buff: 'swiftwater' }),
  boss: Object.freeze({
    // R1 CR-game 2: enrage after 75 s (BIBLE 6.2 said 60). Boss numbers come from a kill budget of 30 to 40 s
    // for five level-6 heroes; see units.js and abilities.js. Lead: write them into BIBLE 6.2.
    first: 360, respawn: 240, growPct: 10, leash: 6, healPct: 2, enrageAfter: 75, spitEvery: 8, spitCount: 3,
    quakeAt: 0.5, quakeEvery: 20, buff: 'regents-ember', charm: 'second-wick', emberRange: 8, wickRevive: 2, wickHp: 0.4,
  }),
  structures: Object.freeze({ backdoorRange: 10, backdoorCut: 0.7, backdoorRegen: 30, rampPer: 0.2, rampMax: 0.6 }),
  holdFast: Object.freeze({ seconds: 5, cooldown: 180 }),
  fountain: Object.freeze({ healPct: 8, damage: 200, healRadius: 6, attackRadius: 8 }),
  shop: Object.freeze({ range: 14, slots: 6, sellShare: 0.5, fullRefund: 10 }),
  // Day 2:30 then night 2:30 from dawn (BIBLE 9.1). Vision blends over dawn (0:00 to 0:30) and dusk (2:30 to 3:00).
  cycle: Object.freeze({ length: 300, nightFrom: 150, blend: 30 }),
  vision: Object.freeze({ day: 13, night: 7, candleNight: 9, snuffed: 2, creep: 8, tower: 10 }),
  // From 13:00: creeps +50% damage to buildings; Crownstones lose 5 armor at 13:00 and each minute after (floor 0).
  // Spire stage end (also from 13:00): Spires lose 5 armor a minute and their backdoor guard,
  // and the Crownstone opens when crownAfterSpires of its Spires are down (2 before 13:00).
  finish: Object.freeze({ from: 780, creepBuildingPct: 50, crownArmorPerMin: 5, spireArmorPerMin: 5, crownAfterSpires: 1 }),
  hardStop: 1200,
  surrenderFrom: 480,
});

const E = ECONOMY;
export const xpToNext = (level) => (level >= E.levelCap ? Infinity : E.xpToNext.base + E.xpToNext.perLevel * (level - 1));
export const XP_TOTAL = Object.freeze(Array.from({ length: E.levelCap }, (_, k) => {
  let t = 0;
  for (let l = 1; l <= k; l++) t += xpToNext(l);
  return t;
}));
export const levelForXp = (xp) => { let l = 1; while (l < E.levelCap && xp >= XP_TOTAL[l]) l++; return l; };
export const respawnSeconds = (level, time) => E.respawn.base + E.respawn.perLevel * level + (time >= E.respawn.lateFrom ? E.respawn.lateAdd : 0);
export const heroKillGold = (level, streak) => E.heroKill.base + E.heroKill.perLevel * level +
  Math.min(E.heroKill.streakMax, Math.max(0, streak - (E.heroKill.streakFrom - 1)) * E.heroKill.streakPer);
export const heroKillXp = (level) => E.heroXp.base + E.heroXp.perLevel * level;
// Highest rank allowed in a slot at a hero level (slot 0..2 basics, 3 ultimate).
export const maxRank = (slot, level) => (slot === 3 ? E.ultLevels.filter((l) => level >= l).length : Math.min(3, Math.floor((level + 1) / 2)));

// The wave sent at time t seconds (on the wave clock) or null: { index, time, melee, ranged, siege, growth }.
export function waveAt(t) {
  const W = E.waves;
  if (t < W.first) return null;
  const k = (t - W.first) / W.every;
  if (Math.abs(k - Math.round(k)) > 1e-6) return null;
  return wavePlan(Math.round(k));
}
// Wave number n (0 based): siege on every 3rd wave (n = 2, 5, 8, ...) sent at or after 3:00.
export function wavePlan(n) {
  const W = E.waves, time = W.first + n * W.every;
  return {
    index: n, time,
    melee: W.melee + (time >= W.extraMeleeFrom ? 1 : 0),
    ranged: W.ranged + (time >= W.extraRangedFrom ? 1 : 0),
    siege: time >= W.siegeFrom && (n + 1) % W.siegeEvery === 0 ? 1 : 0,
    growth: Math.min(W.growthCap, Math.floor(time / W.growthEvery)),
  };
}
