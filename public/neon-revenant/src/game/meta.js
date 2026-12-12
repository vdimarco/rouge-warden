// game/meta.js: what survives a run. Lane L.
//
// Neural Cells are carried during a biome and banked when the player takes a biome exit
// (run.takeExit). Death loses the cells in hand. Banked cells buy persistent unlocks.
// Stored through core/save.js under the 'meta' key; tests pass their own load and write.

import { loadSave, writeSave } from '../core/save.js';
import { RUNE } from '../contracts.js';
import { normalizeStory } from './story.js';
import { normalizeTutor } from './tutor.js';
import { clampHeat, HEAT_MAX } from './heat.js';
import { normalizeBody } from './lastbody.js';

/** Persistent unlocks: id -> cost in banked Neural Cells and a display name. */
export const UNLOCKS = Object.freeze({
  medkit2:   Object.freeze({ cost: 10, name: 'SECOND MEDKIT CHARGE' }),
  medkit3:   Object.freeze({ cost: 30, name: 'THIRD MEDKIT CHARGE', needs: 'medkit2' }),
  startBits: Object.freeze({ cost: 15, name: 'START WITH 50 BITS' }),
  cleaver:   Object.freeze({ cost: 25, name: 'THERMAL CLEAVER' }),
  blaster:   Object.freeze({ cost: 25, name: 'LASER BLASTER' }),
  recycler:  Object.freeze({ cost: 40, name: 'KEEP 20% OF CELLS ON DEATH' }),
  chassis1:  Object.freeze({ cost: 8, name: 'PLATED CHASSIS: +25 HEALTH' }),
  chassis2:  Object.freeze({ cost: 24, name: 'HEAVY CHASSIS: +25 HEALTH', needs: 'chassis1' }),
  edge1:     Object.freeze({ cost: 14, name: 'HONED CORE: +15% DAMAGE' }),
  edge2:     Object.freeze({ cost: 36, name: 'OVERCLOCKED CORE: +15% DAMAGE', needs: 'edge1' }),
});
/** What the safehouse bench sells, in list order: only unlocks that change the game (cleaver and blaster do not yet). */
export const BENCH = Object.freeze(['chassis1', 'chassis2', 'edge1', 'edge2', 'medkit2', 'medkit3', 'startBits', 'recycler']);
export const UPGRADE = Object.freeze({ chassisHp: 25, edgeMul: 0.15 });

export const META_DEFAULTS = Object.freeze({
  cells: 0,            // banked, unspent
  totalCells: 0,       // banked over all runs
  runes: 0,            // RUNE bitset
  unlocks: Object.freeze({}),
  runs: 0, deaths: 0, wins: 0,
  kills: 0,
  bestDepth: 0,
  bestTimeTicks: 0,    // fastest win, 0 = none
  heatMax: 0,          // jam build: the highest heat unlocked (game/heat.js)
  heat: 0,             // the heat the next run starts at (0..heatMax)
  bestHeat: -1,        // the highest heat won at, -1 = no win yet
});

const RUNE_MASK = RUNE.MAG_GRIPS | RUNE.PHASE_DASH | RUNE.GRAPPLE_LINE | RUNE.CORE_OVERLOAD;

/**
 * @param {{load?: (key:string, defaults:object) => object, write?: (key:string, data:object) => boolean}} [opts]
 *        default: core/save.js loadSave and writeSave (localStorage 'pv.meta')
 */
export function loadMeta(opts) {
  const load = (opts && opts.load) || loadSave;
  const write = (opts && opts.write) || writeSave;
  const d = load('meta', META_DEFAULTS) || {};
  const num = (v) => (typeof v === 'number' && isFinite(v) && v > 0 ? Math.floor(v) : 0);

  const meta = {
    cells: num(d.cells),
    totalCells: num(d.totalCells),
    runes: num(d.runes) & RUNE_MASK,
    /** @type {{[id:string]: boolean}} */
    unlocks: {},
    runs: num(d.runs), deaths: num(d.deaths), wins: num(d.wins),
    kills: num(d.kills),
    bestDepth: num(d.bestDepth),
    bestTimeTicks: num(d.bestTimeTicks),
    /** Jam build: heat levels (game/heat.js). */
    heatMax: clampHeat(d.heatMax),
    heat: clampHeat(d.heat, clampHeat(d.heatMax)),
    bestHeat: typeof d.bestHeat === 'number' && d.bestHeat >= 0 ? clampHeat(d.bestHeat) : -1,
    /** Lane STORY: what the story has shown and found (game/story.js). A save without one gets a fresh record. */
    story: normalizeStory(d.story),
    /** Lane TUTOR: lessons learned, skipped and in progress (game/tutor.js). */
    tutor: normalizeTutor(d.tutor),
    /** Jam twist: the body the hero died in last run (game/lastbody.js), or null once beaten. */
    lastBody: normalizeBody(d.lastBody),
    /** False when the last save() could not be stored. */
    saved: true,

    /** Add cells to the bank and save. */
    bankCells(n) {
      n = num(n);
      if (n === 0) return;
      meta.cells += n; meta.totalCells += n;
      meta.save();
    },

    has(id) { return meta.unlocks[id] === true; },

    /** True when the unlock exists, is not owned, its prerequisite is owned and the bank covers it. */
    canUnlock(id) {
      const u = UNLOCKS[id];
      if (!u || meta.unlocks[id]) return false;
      if (u.needs && !meta.unlocks[u.needs]) return false;
      return meta.cells >= u.cost;
    },

    /** Buy a persistent unlock with banked cells. @returns {boolean} true when it was bought now */
    unlock(id) {
      if (!meta.canUnlock(id)) return false;
      meta.cells -= UNLOCKS[id].cost;
      meta.unlocks[id] = true;
      meta.save();
      return true;
    },

    /** Runes are permanent from the moment they are picked up. */
    grantRune(bit) {
      bit &= RUNE_MASK;
      if ((meta.runes & bit) === bit) return;
      meta.runes |= bit;
      meta.save();
    },

    /** Called by the run when it ends. result: { died, won, timeTicks, depth, kills }. */
    recordRun(result) {
      meta.runs++;
      if (result.died) meta.deaths++;
      let unlocked = 0;
      if (result.won) {
        meta.wins++;
        const h = clampHeat(result.heat);
        if (h > meta.bestHeat) meta.bestHeat = h;
        if (h >= meta.heatMax && meta.heatMax < HEAT_MAX) { meta.heatMax = h + 1; unlocked = meta.heatMax; }
        if (meta.bestTimeTicks === 0 || result.timeTicks < meta.bestTimeTicks) meta.bestTimeTicks = num(result.timeTicks);
      }
      meta.kills += num(result.kills);
      if (num(result.depth) > meta.bestDepth) meta.bestDepth = num(result.depth);
      meta.save();
      return unlocked;
    },

    /** Jam build: the heat the next run starts at, kept within what is unlocked. */
    setHeat(n) {
      const h = clampHeat(n, meta.heatMax);
      if (h === meta.heat) return h;
      meta.heat = h;
      meta.save();
      return h;
    },

    /** Extra maximum health from the bench. */
    bonusHp() { return ((meta.unlocks.chassis1 ? 1 : 0) + (meta.unlocks.chassis2 ? 1 : 0)) * UPGRADE.chassisHp; },
    /** Damage multiplier from the bench. */
    damageMul() { return 1 + ((meta.unlocks.edge1 ? 1 : 0) + (meta.unlocks.edge2 ? 1 : 0)) * UPGRADE.edgeMul; },

    /** Medkit charges a run starts with. */
    medkitCharges() { return 1 + (meta.unlocks.medkit2 ? 1 : 0) + (meta.unlocks.medkit3 ? 1 : 0); },

    serialize() {
      return {
        cells: meta.cells, totalCells: meta.totalCells, runes: meta.runes, unlocks: Object.assign({}, meta.unlocks),
        runs: meta.runs, deaths: meta.deaths, wins: meta.wins, kills: meta.kills,
        bestDepth: meta.bestDepth, bestTimeTicks: meta.bestTimeTicks,
        heatMax: meta.heatMax, heat: meta.heat, bestHeat: meta.bestHeat,
        story: meta.story,
        tutor: meta.tutor,
        lastBody: meta.lastBody,
      };
    },

    save() {
      meta.saved = write('meta', meta.serialize()) === true;
      return meta.saved;
    },
  };

  if (d.unlocks && typeof d.unlocks === 'object') {
    for (const id of Object.keys(d.unlocks)) if (UNLOCKS[id] && d.unlocks[id] === true) meta.unlocks[id] = true;
  }
  return meta;
}
