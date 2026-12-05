// core/time.js: sim clock, time groups and per-entity hitstop. Lane B.
// SYNTHESIS 1.6: "Hitstop is a per-entity freeze timer plus per-group time scale;
// max(existing, new), never additive; input still buffers during it."
//
// Everything counts whole ticks. Nothing reads Date or performance.now().
//
// Use, once per fixed tick and before any system reads dt:
//   clock.advance()
//   player.update(clock.dtFor(TIMEGROUP.PLAYER, player.id))   // 0 while that entity is frozen
//   particles.update(clock.dt(TIMEGROUP.FX))                   // group scale only

import { DT, POOLS, COMBAT } from '../config.js';
import { TIMEGROUP_COUNT } from '../contracts.js';

/**
 * @param {number} [entityCapacity]   freeze timers; entity ids index it modulo this size
 */
export function createClock(entityCapacity = POOLS.entities) {
  const scale = new Float32Array(TIMEGROUP_COUNT).fill(1);
  // Timed scale per group: from scaleFrom, for scaleTotal ticks, scaleLeft remaining.
  const scaleFrom = new Float32Array(TIMEGROUP_COUNT).fill(1);
  const scaleLeft = new Int32Array(TIMEGROUP_COUNT);
  const scaleTotal = new Int32Array(TIMEGROUP_COUNT);
  const scaleEase = new Uint8Array(TIMEGROUP_COUNT);
  const freeze = new Uint8Array(entityCapacity);
  let frozenCount = 0;

  const clock = {
    /** Fixed ticks since the last reset(). */
    tick: 0,
    /** Current scale per TIMEGROUP. Read it; write through setScale(). */
    scale,
    /** Remaining freeze ticks per entity slot (id % entityCapacity). Read-only for callers. */
    freeze,

    /** Once per fixed tick, first thing. Counts down freeze timers and timed scales. */
    advance() {
      clock.tick++;
      if (frozenCount > 0) {
        for (let i = 0; i < entityCapacity; i++) {
          const f = freeze[i];
          if (f > 0) { freeze[i] = f - 1; if (f === 1) frozenCount--; }
        }
      }
      for (let g = 0; g < TIMEGROUP_COUNT; g++) {
        const left = scaleLeft[g];
        if (left <= 0) continue;
        const next = left - 1;
        scaleLeft[g] = next;
        if (next === 0) { scale[g] = 1; continue; }
        if (scaleEase[g]) {
          const u = 1 - next / scaleTotal[g];          // 0 at the start, 1 at the end
          scale[g] = scaleFrom[g] + (1 - scaleFrom[g]) * u * u;
        }
      }
    },

    /**
     * Set a group's time scale. The latest call for a group wins.
     *   seconds > 0   hold `s` for that long (real time, rounded to ticks), then go back to 1.
     *                 With easeBack the scale returns to 1 along a quadratic over the whole
     *                 duration (slow at first, then fast), instead of snapping at the end.
     *   seconds <= 0  hold `s` until the next setScale() for the group.
     * @param {number} group  TIMEGROUP
     * @param {number} s      0 = stopped, 1 = normal
     * @param {number} seconds
     * @param {boolean} [easeBack]
     */
    setScale(group, s, seconds, easeBack) {
      scale[group] = s;
      scaleFrom[group] = s;
      const ticks = seconds > 0 ? Math.max(1, Math.round(seconds / DT)) : 0;
      scaleLeft[group] = ticks;
      scaleTotal[group] = ticks;
      scaleEase[group] = easeBack ? 1 : 0;
    },

    /** Scaled step for a group, seconds. */
    dt(group) { return DT * scale[group]; },

    /**
     * Scaled step for one entity: 0 while it is in hitstop, else dt(group).
     * A negative entity id (no entity) is never frozen.
     */
    dtFor(group, entityId) {
      return entityId >= 0 && freeze[entityId % entityCapacity] > 0 ? 0 : DT * scale[group];
    },

    /**
     * Hitstop. Freezes one entity for `ticks` ticks. Called during tick T, the entity is
     * frozen at once (for whatever is left of tick T), stays frozen on ticks T + 1 .. T + ticks,
     * and moves again on tick T + ticks + 1.
     * max(existing, new), never additive. Capped at config.COMBAT.hitstopCap unless
     * `uncapped` is true.
     */
    freezeEntity(entityId, ticks, uncapped) {
      let t = ticks | 0;
      if (!uncapped && t > COMBAT.hitstopCap) t = COMBAT.hitstopCap;
      if (t > 254) t = 254;
      if (t <= 0 || !(entityId >= 0)) return;   // a negative id is "no entity": nothing to freeze
      const i = entityId % entityCapacity;
      const cur = freeze[i];
      // Stored value is ticks + 1: advance() runs before the systems on the next tick.
      if (t + 1 > cur) {
        if (cur === 0) frozenCount++;
        freeze[i] = t + 1;
      }
    },

    /** True while the entity is in hitstop. */
    frozen(entityId) { return freeze[entityId % entityCapacity] > 0; },

    /** Frozen ticks left, counting the current one (0 when the entity moves this tick). */
    freezeLeft(entityId) { return freeze[entityId % entityCapacity]; },

    /** Drop an entity's hitstop. Call when an entity id is destroyed or reused. */
    clearFreeze(entityId) {
      const i = entityId % entityCapacity;
      if (freeze[i] > 0) { freeze[i] = 0; frozenCount--; }
    },

    /** Back to tick 0, all scales 1, no freezes. Call on scene load. */
    reset() {
      clock.tick = 0;
      scale.fill(1); scaleFrom.fill(1); scaleLeft.fill(0); scaleTotal.fill(0); scaleEase.fill(0);
      freeze.fill(0);
      frozenCount = 0;
    },
  };
  return clock;
}
