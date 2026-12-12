// Difficulty knobs (research/gameplay.md 4.12, research/engine.md 11.2). Package G4, retuned in R4 (P4C).
// think: ticks between hero thinks (30 Hz sim). reactMs: how long a new enemy hero must be seen before a
// bot acts on it, 450 / 300 / 220 ms (P4C); react is the same in ticks. lastHit: chance a last hit is
// timed right. lhReach: tiles past its attack range a bot walks for a last hit. aim: skill shot error as a
// share of the lead distance plus a flat spread in tiles. gank, group: roam and team calls.
// pushFrom: match time from which the team pushes as one; groupFrom: from then a team with group calls
// also groups at mean level 7; pushOwn: from then a lane bot pushes its own wave (before, it only farms).
// goldPct: passive gold change. Hard gets none (P4C, user decision D7: no gold edge on Hard); Easy keeps
// its handicap. fightRatio: local power ratio needed to start a fight. retreatHp: health share under which
// a bot near enemies backs off. holdFast: the bot team uses Hold Fast. castChance: chance a bot looks at
// its abilities on a think. boss: the team may start Cindermaw; bossTtk scales the kill-time bar.
// laneTrade: scales the urge to fight a healthy hero alone in lane (Hard farms, Easy brawls).
// towerHits: chance a bot turns on a building it may hit (Easy leaves the pushing to its creeps).
// siege: chance a pushing bot hits a building its creeps tank before it looks for last hits.
// waveDefend: one hero goes to clear an enemy wave at a building with no allied creeps (off: it cost
// pushes more than it saved in R4 runs). focus: chance a bot follows the team's focus target in a fight.
// kite: chance a ranged bot steps back from a melee hero that is after it, between its attacks. dodge:
// chance a bot steps out of an enemy hero's spell when it sees the windup. initiate: the team waits up to
// 1.5 s for an initiator's first hit on a fresh focus.
// P4C fix (R4): campFarm: tiles to a camp a lane bot clears between waves (0 off); camp kills are last hits.
// clear: chance a pushing bot hits the weakest enemy creep in reach outside tower fire. denyNear: tiles an
// enemy hero must be within for a deny (0: Easy denies anywhere and thins its own wave). Hard splits the
// lanes until 5:00 (pushFrom, groupFrom 300), so it farms more before it groups.
// P5D: pings: chance a bot sends a danger flare when it sees a group of enemy heroes by an exposed ally.
// P5D (kill rate, R4 carry-over: about 5 kills a match): commit: fight value kept while in a fight; edge:
// fight value per share of health the bot has over its target; chase: tiles past the reach a bot follows a
// hero under 45%; homeHp: health share under which a bot with no enemy near walks home; fleeRatio: local
// power ratio under which a bot backs off; fightLH: chance a bot in a fight takes a ready last hit first;
// gankHp, gankDepth, gankReach: a gank goes for a seen enemy hero under gankHp of its health, at most
// gankDepth of the way down its lane, with allies within gankReach tiles.
// R5 P5D fix (critic R5): creepDefend: heroes go back to a building that a creep wave of at least this
// many (more than ours there) hits with no enemy hero, one per creepsPer creeps, the whole team at a base
// building (0 or unset: off); only base buildings (gate, spires, Crownstone) unless creepLanes. dive: chance a pushing bot with an ally by it and no enemy hero near hits a
// building that shoots it. pushHit: chance a pushing bot swings at the wave on a think (Easy holds back).
// creepDefend and dive are off on every tier after the fix round: on lanes they made 5v5 matches run to
// 10:00 (9 of 40), and at the base only they moved the series and idle results within noise (idle 57%
// and 63%, Easy 43%, Hard 40%). The code stays for the next balance round.
// R6 P6B (tiers by reaction time and target choice): Easy thinks every 20 ticks, reacts after 1.2 s, never
// follows the team's focus, rarely casts, aims wide and does not dodge. Against Normal it won 9 of 30
// (series seeds 1..15) where the R5 Easy won 16 of 30.
// R6 P6B (Hard side bias): Hard clears camps within 18 tiles of its lane, as Normal does. With 36, Emberhold
// won 34% of 50 Hard swap matches (balance.mjs 25 hard 1) and lost the first structure in 37 of 50; with 18,
// 46% and 25 of 50.
// R6 P6B fix (critic: play must matter): creepDefend 2 on every lane (creepLanes), dive 0.6 and siege 0.6 on
// Normal and Hard; Easy keeps them off. Heroes now answer a creep push on any building and hit a building their
// creeps tank. Normal 20 (seeds 1): the team with more hero kills won 13 of 18 (was 7 of 17); idle 30: 27 to 37%
// (was 57%); 3 of 20 matches on the 10:00 limit. Creep waves still do most of the building damage, so the
// rest needs the rule change filed with P6C (creep damage to buildings after 6:00). creepLanesUntil: lane
// buildings count for creepDefend only before this match time (4:00); with lanes to 10:00, 3 of 10 5v5 matches
// (seeds 301) ran to the limit, with 6:00 none. With 6:00 the team ahead at 6:00 won only 24 of 40 (3v3,
// objectives.mjs); with 4:00 it wins 30 of 40, and idle 30 (seeds 1) is 33%.
// edgeOne (off on every tier, an experiment): one enemy down with more of us standing counts as an edge.
import { PRACTICE_KNOBS } from './practice-tier.js'; // R5 P5F: the guided practice match's bots
const TPS = 30;
const tier = (o) => Object.freeze({ ...o, react: o.reactMs * TPS / 1000 });
export const KNOBS = Object.freeze({
  easy: tier({
    name: 'easy', think: 20, reactMs: 1200, lastHit: 0.15, lhReach: 1, aimLead: 0.2, aimSpread: 3, gank: false, group: false,
    pushFrom: 330, groupFrom: 330, pushOwn: 90, boss: true, bossTtk: 1.6, goldPct: -20, fightRatio: 1.35, retreatHp: 0.2,
    holdFast: false, castChance: 0.1, laneTrade: 1, towerHits: 0.3, siege: 0, waveDefend: false,
    focus: 0, kite: 0, dodge: 0, initiate: false, campFarm: 0, clear: 0, denyNear: 0, pings: 0.3,
    commit: 0.2, edge: 0.5, chase: 3, homeHp: 0.3, fleeRatio: 0.7, fightLH: 0, pushHit: 0.5,
  }),
  normal: tier({
    name: 'normal', think: 7, reactMs: 300, lastHit: 0.8, lhReach: 3, aimLead: 0.8, aimSpread: 0.6, gank: true, group: true,
    pushFrom: 210, groupFrom: 150, pushOwn: 90, boss: true, bossTtk: 1, goldPct: 0, fightRatio: 0.9, retreatHp: 0.25,
    holdFast: true, castChance: 0.8, laneTrade: 1, towerHits: 1, siege: 0, waveDefend: false,
    focus: 0.85, kite: 0.5, dodge: 0.5, initiate: true, campFarm: 18, clear: 0.6, denyNear: 10, pings: 0.8,
    commit: 0.4, edge: 1.5, chase: 9, homeHp: 0.22, fleeRatio: 0.55, gankHp: 1.01, gankDepth: 0.8, gankReach: 45, fightLH: 0,
    creepDefend: 2, creepLanes: true, creepLanesUntil: 240, creepsPer: 2, dive: 0.6, siege: 0.6, // R6 P6B fix: on, see the note above
  }),
  hard: tier({
    name: 'hard', think: 5, reactMs: 220, lastHit: 0.95, lhReach: 4.5, aimLead: 1, aimSpread: 0.25, gank: true, group: true,
    pushFrom: 300, groupFrom: 300, pushOwn: 90, boss: true, bossTtk: 1, goldPct: 0, fightRatio: 0.9, retreatHp: 0.25,
    holdFast: true, castChance: 1, laneTrade: 1, towerHits: 1, siege: 0, waveDefend: false,
    focus: 1, kite: 1, dodge: 0.6, initiate: true, campFarm: 18, clear: 0.9, denyNear: 10, pings: 1,
    commit: 0.4, edge: 1.5, chase: 9, homeHp: 0.22, fleeRatio: 0.55, gankHp: 1.01, gankDepth: 0.55, gankReach: 30, fightLH: 1,
    creepDefend: 2, creepLanes: true, creepLanesUntil: 240, creepsPer: 2, dive: 0.6, siege: 0.6, // R6 P6B fix: on, see the note above
  }),
  practice: tier(PRACTICE_KNOBS), // R5 P5F (practice tier only; not in DIFFICULTIES)
});

export const DIFFICULTIES = Object.freeze(['easy', 'normal', 'hard']);
export const knobsFor = (name) => KNOBS[name] || KNOBS.normal;
