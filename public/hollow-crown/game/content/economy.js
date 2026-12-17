// Match numbers the rules read: gold, bounties, XP, respawn, waves, camps, boss, timers (BIBLE 5 to 7, 9, 14, 16;
// research/gameplay.md 4 and 5 where the BIBLE gives no number). Package G3. Times are in seconds.
// P3F (R3, D3 set by the user 2026-12-11): a match takes 10 minutes at most. Normal bots end 7:00 to 10:00.
// Heroes reach the ultimate (level 5) by about 2:30, a full core build and level 12 by about 8:00. The Spire
// stage end starts at 6:00 and the hard stop is 10:00. Measured with qa/hollow-crown/bot.mjs (see HISTORY).
export const ECONOMY = Object.freeze({
  // P3F fix (critic R3): 3 -> 10 a second, so the 5-item core build is done by 8:00 (bot.mjs 40 normal 1:
  // 4.9 of 5 at 8:00, 90% of heroes done; it was 2.5 of 5). Last hits are few in bot play, so passive gold carries it.
  // P4D (R4 carry-over): start 600 -> 800; 10 -> 4 a second and none while dead, so gold follows last hits, lane time, kills
  // and objectives; a hero that only feeds ends far below the median (qa/hollow-crown/objectives.mjs feed).
  // laneShare: an enemy creep that dies to creeps or towers (no hero last hit) pays this share of its bounty
  // to the heroes within creepXpRange, split (a last hit pays the whole bounty to the hero).
  // P5B fix (R5 critic, M-COMEBACK): catchUp: the team behind in net worth by more than `from` gets perK gold a
  // second more for each 1000 behind past it, at most max (rules step, checked once a second).
  // P6C (R5 playtest problem 2: an idle hero kept pace): perSecond 4 -> 1.5; catchUp is now a % on gold from play
  // (creeps, lane share, camps, kills, assists) for the team behind: perK % for each 1000 past `from`, at most max %.
  // A small living income covers the gap between shopping trips.
  gold: Object.freeze({ start: 800, perSecond: 2, from: 10, whileDead: false, laneShare: 1,
    catchUp: Object.freeze({ from: 200, perK: 15, max: 40 }) }),
  // Passive XP for every living hero (P3F): supports and junglers keep up, so the team reaches the ultimate early.
  // P3F fix: 2 -> 3 a second, so the mean level is 11.8 at 8:00 (it was 10.6) and level 12 comes by about 8:00.
  // P4D: 3 -> 1.8 a second; lastHit: the killer of a creep or camp monster gets this share of its XP on top
  // of the shared XP; kill: the killer of a hero gets this share of the kill XP on top.
  // P5B (R5 carry-over, D3: level 12 by about 8:00): 1.8 -> 4.6 a second, also while dead (whileDead), and catchUp %
  // more passive XP a level below the match's highest hero; lastHit 1 -> 0.3 and kill 1 -> 0.4. With the curve below
  // (60 + 54 (L - 1)) most heroes reach level 12 in a narrow band: economy.mjs 20 normal 1 --objectives, median
  // 7:40 (quartiles 7:18 to 8:20), 78% by 10:00 (R4 layer on: median 7:29, 63%); layer off median 7:32, 89%.
  // Matches that end before 8:00 keep some heroes under 12; 4.4 gave 75%, 4.8 a median of 7:22.
  // P5B fix (R5 critic): perSecond 4.6 -> 4.1 and catchUp 50 -> 100. P5D's bots fight more (about 13 kills a match),
  // so kill XP came faster and the median fell to 7:18 while slow heroes never got there. The stronger catch-up
  // keeps the band narrow: economy.mjs 20 normal|hard 1 --objectives at 4.2 gave medians 7:35 and 7:32 (quartiles
  // 7:14 to 7:53), 100% by 10:00; 4.1 moves the median away from the 7:30 floor.
  // P6C (R5 playtest problem 2: idle Hesper reached level 12 at 7:36): perSecond 4.1 -> 1.6, none while dead, and the
  // catch-up (catchUp % a level below the highest hero, at most catchUpMax x) now lifts only XP from play (rules addXp),
  // so an idle hero gets passive XP alone. Creep XP x1.8 (units.js) and lastHit 0.3 -> 0.5 carry the levels.
  // P6C fix (R6 critic: level-12 median 7:22 on Normal, 71% by 10:00 on Hard): the level-12 times spread over two
  // minutes between matches (5:33 in a farm-heavy match, 8:30 in a slow one), so a median in the band left a quarter
  // of the heroes short. catchUp 100 -> 300 % a level below the highest hero (at most catchUpMax 5 x) evens out a
  // team; pace evens out matches: XP from play is scaled toward XP_TOTAL[12] x (t / pace.at) ^ pace.power (level 5
  // near 2:30, level 12 near pace.at). A hero behind it gets 1 + gain x (pace XP - its XP) / pace XP more, from min
  // to max x, from hero level pace.from. Together they give at most boostMax x, and only to a hero
  // that was over outRange tiles from its fountain in the last outFor s. Both scale XP from play only, so an idle hero still falls behind (economy.mjs idle).
  xp: Object.freeze({ perSecond: 1.6, from: 10, lastHit: 0.5, kill: 0.4, whileDead: false, catchUp: 300, catchUpMax: 5, boostMax: 8, outRange: 14, outFor: 30,
    pace: Object.freeze({ from: 5, at: 465, power: 1.7, gain: 5, min: 0.4, max: 5, floor: 200 }) }),
  // P5B fix (R5 critic): base 150 -> 100 and perLevel 15 -> 10, so a team that wins the first fights does not
  // snowball as fast (kill gap at 10:00 with the tithe and gold.catchUp below).
  heroKill: Object.freeze({ base: 100, perLevel: 10, streakPer: 40, streakFrom: 3, streakMax: 240, assistShare: 0.5, assistRange: 12 }),
  // P5B fix (R5 critic): perLevel 30 -> 20, so kills lift the winning team's levels less (kill gap, D3 level band)
  heroXp: Object.freeze({ base: 40, perLevel: 20, range: 10 }),
  creepXpRange: 10,
  deny: Object.freeze({ hpBelow: 0.5, xpShare: 0.5 }),
  levelCap: 12,
  // XP to go from level L to L + 1 is 80 + 35 (L - 1); XP_TOTAL[L - 1] is the total to reach level L (2805 to 12).
  // R1 CR-game 9: research/gameplay.md's 80 + 60 (L - 1) (4180 to 12) fits a 30-minute game; matches here end
  // 13:00 to 20:00, where it left the mean final level at 7.5. The BIBLE gives no XP curve.
  // P3F: 60 + 24 (L - 1), 1980 XP to level 12, so level 12 comes by about 8:00 in a 10-minute match.
  // P4D: 60 + 26 (L - 1), 2090 XP to level 12 (was 60 + 24, 1980). With passive XP cut and XP on last hits
  // and kills (xp above), the ultimate comes near 2:00 to 2:30 and level 12 moves from about 7:00 to 8:30-9:00.
  // P4D fix (critic R4): target from D3 (set by the user): level 12 by about 8:00 for the median hero. 60 + 26
  // gives that (objectives.mjs 40, 3v3: median of all heroes 8:01 to 8:20). 28 and 30 left the median 3v3
  // hero short of level 12 at the end; the R3 carry-over's 9:00 would too. Heroes who do reach it still do
  // near 7:15 to 7:20 with 26, 28 or 30 (the fast ones), so the curve is not what moves that number.
  // P5B (R5): 60 + 54 (L - 1), 3630 XP to level 12 (was 60 + 26, 2090), with the passive XP above.
  // P6C (R6): 60 + 50 (L - 1), 3410 XP to level 12 (was 3630): with passive XP cut, 54 left the Normal level-12 median
  // at 8:26 and 56% by 10:00 (economy.mjs 12 tiers 1 --objectives); 46 made it 7:13.
  // P6C fix (R6 critic): 60 + 56 (L - 1), 3740 XP to level 12. With xp.pace the time of level 12 follows pace.at
  // more than this curve; the curve sets how much XP a level is worth to the pace.
  xpToNext: Object.freeze({ base: 60, perLevel: 56 }),
  // Basic rank n needs hero level 2n - 1; the ultimate's ranks come at 5, 9 and 12 (BIBLE 4).
  ultLevels: Object.freeze([5, 9, 12]),
  respawn: Object.freeze({ base: 3, perLevel: 1.5, lateAdd: 5, lateFrom: 360 }),
  waves: Object.freeze({
    first: 15, every: 25, melee: 3, ranged: 1, siegeEvery: 3, siegeFrom: 90, extraMeleeFrom: 180, extraRangedFrom: 300,
    growthEvery: 60, growthPct: 6, growthCap: 9, fieldGrace: 90, spacing: 1.2,
    // P4D: creep gold and XP grow bountyPct a growth step (a minute, up to growthCap), so late lanes pay more
    bountyPct: 18,
  }),
  empowered: Object.freeze({ hpPct: 40, dmgPct: 30, gold: 10 }),
  // patience: a camp monster or Mirefin that cannot reach its target (target past the leash from home, or
  // no progress toward it) for this many seconds walks home; one that cannot walk home for as long is put
  // back (R1 CR-game 4).
  camps: Object.freeze({ first: 30, respawn: 45, leash: 8, clearRadius: 5, patience: 3 }),
  mirefin: Object.freeze({ first: 120, respawn: 120, leash: 8, buff: 'swiftwater' }),
  boss: Object.freeze({
    // R1 CR-game 2: enrage after 75 s (BIBLE 6.2 said 60). Boss numbers come from a kill budget of 30 to 40 s
    // for five level-6 heroes; see units.js and abilities.js. Lead: write them into BIBLE 6.2.
    // P3F: first at 4:00 (was 6:00), back after 2:30 (was 4:00) for the 10-minute match. Spit hits 2 heroes
    // (was 3): with 3 the bots lost every try (bot.mjs 10 normal 1: 0 kills; 5 of 10 with Spit and Quake off).
    first: 240, respawn: 150, growPct: 10, leash: 6, healPct: 2, enrageAfter: 75, spitEvery: 10, spitCount: 2,
    quakeAt: 0.5, quakeEvery: 20, buff: 'regents-ember', charm: 'second-wick', emberRange: 8, wickRevive: 2, wickHp: 0.4,
  }),
  // P5B (R5 carry-over): tower shots on a hero do heroDmgPct % at hero level 1 and heroDmgPerLevel more a level (100% from
  // level 6). A Watch shot on a level-1 hero is then at most 15% of its HP (R4: 128 of 520, 25%), and a level-1
  // hero that walks into range lives more than 4 s (qa/hollow-crown/economy.mjs tower).
  // P6C (R5 playtest problem 9: a ramped shot did 110 of 520, 21%): heroDmgPct 60 -> 42 and heroDmgPerLevel 8 -> 12, so
  // even the third ramped shot (+60%) on a level-1 hero stays under 15% of its HP, and towers hit in full from level 6.
  structures: Object.freeze({ backdoorRange: 10, backdoorCut: 0.7, backdoorRegen: 30, rampPer: 0.2, rampMax: 0.6, heroDmgPct: 42, heroDmgPerLevel: 12 }),
  holdFast: Object.freeze({ seconds: 5, cooldown: 180 }),
  fountain: Object.freeze({ healPct: 8, damage: 200, healRadius: 6, attackRadius: 8 }),
  shop: Object.freeze({ range: 14, slots: 6, sellShare: 0.5, fullRefund: 10 }),
  // Waystones (P5B, D6 approved): a `seconds` channel within `range` tiles of the edge of an allied tower of `types`
  // opens the shop there until the hero walks off. slack: tiles the hero may be pushed before the channel breaks.
  waystone: Object.freeze({ seconds: 3, range: 4, types: Object.freeze(['watch']), slack: 0.3 }),
  // Day 2:30 then night 2:30 from dawn (BIBLE 9.1). Vision blends over dawn (0:00 to 0:30) and dusk (2:30 to 3:00).
  cycle: Object.freeze({ length: 300, nightFrom: 150, blend: 30 }),
  vision: Object.freeze({ day: 13, night: 7, candleNight: 9, snuffed: 2, creep: 8, tower: 10 }),
  // Basic attacks reward an active lane. A living hero close to the target
  // lends the wave siege strength. Otherwise creeps chip the building until
  // the late surge. Lane damage applies only against enemy lane creeps.
  siege: Object.freeze({ laneHit: 3.5, hero: 5, radius: 14, escorted: 1.75, solo: 0.35, soloUntil: 510 }),
  // From 6:00 (P3F, D3; was 13:00): creeps +50% damage to buildings; Crownstones lose 5 armor at 6:00 and each
  // minute after (floor 0). Spire stage end (also from 6:00): Spires lose 5 armor a minute and their backdoor
  // guard, and the Crownstone opens when crownAfterSpires of its Spires are down (2 before 6:00).
  // Sudden death (P3F, D3) from suddenFrom (8:00): every building takes suddenPct more damage from anyone.
  finish: Object.freeze({ from: 360, creepBuildingPct: 50, crownArmorPerMin: 5, spireArmorPerMin: 5, crownAfterSpires: 1, suddenFrom: 480, suddenPct: 50 }),
  // Hard stop at 10:00 (D3): more buildings standing wins, then building HP, then kills; an exact tie is a draw.
  hardStop: 600,
  // Surrender opens at 8:00, the time the pause screen shows (ui/screens/pause.js SURRENDER_FROM). P3F had
  // 5:00 here, so the rules and the menu disagreed; 5:00 waits for the pause screen to read this value.
  surrenderFrom: 480,
  // Ember Tithe (P4D, M-COMEBACK): a kill on a hero whose team leads in net worth (gold + items) by more than
  // gapFrom pays the killer's team (gap - gapFrom) x perGap gold, at most max, and xpShare x that in XP, shared
  // by the killer and the assists. A banner shows it from bannerFrom gold. A hero of the trailing team
  // respawns up to respawnCut faster, in full at a gap of respawnGap.
  // P5B fix (R5 critic): gapFrom 200 -> 100, perGap 0.15 -> 0.35, max 400 -> 1000, xpShare 0.5 -> 1, respawnCut 0.15 ->
  // 0.6 at respawnGap 3000 -> 2000: about 13 kills a match (P5D) had pushed the kill gap at 10:00 to 3.25 to 3.67.
  // economy.mjs 20 normal 1 and 21 --objectives: 2.90 and 2.85. Note: two even teams with 12 kills a match
  // already differ by about 2.8 by chance (mean |a - b| of two Poisson(6) counts), so 3.0 is near the floor.
  // Rally (P6C fix, R6 critic: kill gap at 10:00 3.17 to 4.58): the team behind in hero kills by more than `from`
  // takes perKill % less damage from enemy heroes for each kill past it, at most max %, and deals hit x that %
  // more to enemy heroes. A lead in kills then costs the leader in the next fight; the tithe alone pays gold.
  // Keep small fights winnable on either side of a lead. Gold, XP and
  // respawn catch-up already help the team behind.
  rally: Object.freeze({ from: 0, perKill: 5, max: 25, hit: 1 }),
  tithe: Object.freeze({ gapFrom: 100, perGap: 0.35, max: 1000, bannerFrom: 100, xpShare: 1, respawnCut: 0.6, respawnGap: 2000 }),
  // Crown surge (P4D, sudden death): from 8:30 the team ahead in net worth and hero kills
  // (checked at each wave, buildings break ties) sends waves with hpPct and dmgPct more, buildingPct more against buildings;
  // the other Crownstone opens (openCrown) and takes crownPct more from the team ahead. A stomp ends on a
  // Crownstone before 10:00.
  surge: Object.freeze({ from: 510, killValue: 600, hpPct: 75, dmgPct: 100, buildingPct: 100, crownPct: 50, openCrown: true }),
  // Recall (P3F, M-RECALL): a 4 s channel home. slack: tiles the hero may be pushed before it breaks.
  recall: Object.freeze({ seconds: 4, slack: 0.3 }),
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
