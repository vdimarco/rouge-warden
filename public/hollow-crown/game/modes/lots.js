// Drawn Lots: the second way to play (R6 P6E). Every hero in the match is drawn by lot, the player's
// own hero and side too. The player may trade the drawn hero once, for a hero nobody holds (one redraw).
// Then both teams play a normal match on Ardenmere, under the 10-minute rule (D3).
// Pure data, no GL: the menu screen (modes/lots-screen.js), main.js and the node checks share it.
//
// drawLots({ seed, size, ids }) -> lot = { mode: 'lots', seed, size, side, team, hero, picks: [ids0, ids1],
//   bans: [], redraws: 1 }
//   The teams share no hero. The player's hero is first in the player's team.
// redrawLot(lot) -> a new lot with the player's hero traded for an unheld hero (redraws 0), or the same
//   lot when no redraw is left or no hero is free.
// lotStart(lot, { difficulty }) -> the params for the loading screen and main.js startMatch:
//   { side, hero, difficulty, allies, size, draft: { picks, bans, team, hero }, mode: 'lots', lotSeed }
import { createRng } from '../../engine/core/rng.js';
import { HERO_IDS } from '../content/heroes.js';

export const MODE_ID = 'lots';
export const MODE_NAME = 'Drawn Lots';
export const MODE_LINE = 'Every hero is drawn by lot, yours too. One redraw.';
export const SIZES = [3, 5];

const shuffle = (a, r) => { const o = a.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };

export function drawLots({ seed = 1, size = 3, ids = HERO_IDS } = {}) {
  const n = SIZES.includes(size) ? size : 3;
  if (ids.length < 2 * n) throw new Error(`drawLots: ${ids.length} heroes cannot fill two teams of ${n}`);
  const s = createRng(((seed >>> 0) * 13 + 5) >>> 0).stream('lots'), r = () => s.float();
  const pool = shuffle(ids, r);
  const team = r() < 0.5 ? 0 : 1;
  const picks = [pool.slice(0, n), pool.slice(n, 2 * n)];
  if (team === 1) picks.reverse();
  return { mode: MODE_ID, seed: seed >>> 0, size: n, team, side: team ? 'veilwood' : 'emberhold', hero: picks[team][0], picks, bans: [], redraws: 1 };
}

// The heroes nobody holds in a lot.
export const freeHeroes = (lot, ids = HERO_IDS) => ids.filter((h) => !lot.picks[0].includes(h) && !lot.picks[1].includes(h));

export function redrawLot(lot, ids = HERO_IDS) {
  if (!lot || !(lot.redraws > 0)) return lot;
  const free = freeHeroes(lot, ids);
  if (!free.length) return lot;
  const s = createRng(((lot.seed >>> 0) * 13 + 7) >>> 0).stream('redraw');
  const next = free[Math.floor(s.float() * free.length)];
  const picks = lot.picks.map((t) => t.slice());
  picks[lot.team][picks[lot.team].indexOf(lot.hero)] = next;
  return { ...lot, picks, hero: next, redraws: lot.redraws - 1, was: lot.hero };
}

export function lotStart(lot, { difficulty = 'normal' } = {}) {
  return {
    side: lot.side, hero: lot.hero, difficulty, allies: difficulty, size: lot.size, mode: MODE_ID, lotSeed: lot.seed,
    draft: { picks: lot.picks.map((t) => t.slice()), bans: [], playerBans: [], team: lot.team, hero: lot.hero },
  };
}
