// Team picks with no hero on both sides (P4C, user decision D2). Package P4C.
// disjointPicks({ playerHero, playerTeam, size, rng }) -> [team0 ids, team1 ids]
// D2: the "3 own-faction + 2 other-faction" rule goes once there are 10 heroes; until then teams are
// disjoint and 3v3 is the default (DEFAULT_SIZE). Factions stay flavour: a team draws from all heroes.
// With fewer heroes than 2 * size (5v5 with the six heroes) the second team takes every hero left, then
// fills up with heroes of the first team, so mirrors are as few as the roster allows.
// The player's hero is first in the player's team.
import { HERO_IDS } from '../content/heroes.js';

export const DEFAULT_SIZE = 3;

export function disjointPicks({ playerHero = null, playerTeam = 0, size = DEFAULT_SIZE, rng = Math.random, ids = HERO_IDS } = {}) {
  const pool = ids.slice();
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const me = playerTeam === 1 ? 1 : 0;
  const teams = [[], []];
  if (playerHero && ids.includes(playerHero)) teams[me].push(playerHero);
  for (const id of pool) if (teams[me].length < size && !teams[me].includes(id)) teams[me].push(id);
  for (const id of pool) if (teams[1 - me].length < size && !teams[me].includes(id)) teams[1 - me].push(id);
  // too few heroes for two disjoint teams: fill with repeats, in the shuffled order
  for (const id of pool) if (teams[1 - me].length < size && !teams[1 - me].includes(id)) teams[1 - me].push(id);
  return teams;
}
