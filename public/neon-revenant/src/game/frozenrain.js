// game/frozenrain.js: frozen rain (OpenGame Jam twist). A parry freezes the rain. For a moment the
// drops hang in the air: the rain in the room stops falling, and a few drops by the hero turn to ice
// you can stand on. Swing while they hang and the drops near you fly the way you face and hit
// what they meet. When the moment ends, the ice melts.
//
//   const fr = createFrozenRain()
//   fr.trigger(x, y, facing, walk, real)   a parry at the hero's feet (x, y): freeze, place the ice
//   fr.swing(x, y, facing, aimAt)          the hero swung: the ice in reach flies at a target in front, or down to chest height
//   fr.update(hitAt)                       once per tick; hitAt(x, y) -> a target id or -1, called for flying shards
//   fr.clear()                             a room swap or a new run: the ice is gone, the grid is as it was
//   fr.frozen                              ticks of freeze left (0 = the rain falls); fr.fade 0..1 for the drawer
//   fr.shards                              { n, x, y, state, t } for the drawer and tests
//
// The ice is one-way cells in the hero's walk grid only (world/traversal.js), so enemies do not use it.
// A cell is used only when it is empty in both grids and nothing else was there; each is put back as it was.
// Pure: no DOM and no RNG. main.js draws it, deals the damage and says when a parry and a swing happened.

import { TILE } from '../contracts.js';

export const FROZEN_TUNE = Object.freeze({
  ticks: 84,            // the freeze: 1.4 s at 60 Hz
  fadeTicks: 12,        // the last ticks melt (the drawer fades the ice)
  cooldown: 90,         // ticks after a freeze ends before another parry can start one
  reach: 52,            // px from the hero within which a swing sends a shard
  speed: 330,           // px/s of a flying shard
  life: 50,             // ticks a flying shard lives
  damage: 14,
  hitRadius: 12,
  /** Where the ice goes, in cells from the hero's feet cell, x along the facing: a step up ahead, one higher, one behind. */
  pattern: Object.freeze([[1, -2], [3, -4], [-2, -3], [5, -5]]),
});

const S_NONE = 0, S_HANG = 1, S_FLY = 2;
export const SHARD_STATE = Object.freeze({ NONE: S_NONE, HANG: S_HANG, FLY: S_FLY });

export function createFrozenRain(tune = FROZEN_TUNE) {
  const MAX = tune.pattern.length;
  const sx = new Float32Array(MAX), sy = new Float32Array(MAX), svx = new Float32Array(MAX), svy = new Float32Array(MAX);
  const st = new Uint8Array(MAX), sl = new Int16Array(MAX);
  const cx = new Int16Array(MAX), cy = new Int16Array(MAX), was = new Uint8Array(MAX), held = new Uint8Array(MAX);
  let walk = null, cool = 0;

  function release(i) {
    if (held[i] && walk) walk.set(cx[i], cy[i], was[i]);
    held[i] = 0;
  }

  const fr = {
    frozen: 0,
    /** 1 while frozen, falling to 0 over the last fadeTicks. */
    get fade() { return fr.frozen <= 0 ? 0 : Math.min(1, fr.frozen / tune.fadeTicks); },
    shards: { n: MAX, x: sx, y: sy, state: st, t: sl },
    /** Freezes started and shards that hit, since the last clear (tests, play-test counters). */
    freezes: 0, hits: 0,

    /**
     * A parry. Starts a freeze unless one is running or cooling down. Places ice in the pattern where the cell is
     * empty in both grids (walk: the hero's grid, real: the room's).
     * @returns {number} shards placed (0 when no freeze started)
     */
    trigger(x, y, facing, walkTiles, realTiles) {
      if (fr.frozen > 0 || cool > 0) return 0;
      fr.clear();
      walk = walkTiles || null;
      fr.frozen = tune.ticks; fr.freezes++;
      const f = facing < 0 ? -1 : 1, fx = Math.floor(x / 16), fy = Math.floor((y - 1) / 16);
      let n = 0;
      for (let i = 0; i < MAX; i++) {
        const tx = fx + f * tune.pattern[i][0], ty = fy + tune.pattern[i][1];
        const a = walk ? walk.at(tx, ty) : TILE.SOLID, b = realTiles ? realTiles.at(tx, ty) : a;
        if (a !== TILE.EMPTY || b !== TILE.EMPTY) continue;
        cx[i] = tx; cy[i] = ty; was[i] = a;
        walk.set(tx, ty, TILE.ONEWAY); held[i] = 1;
        st[i] = S_HANG; sl[i] = 0;
        sx[i] = tx * 16 + 8; sy[i] = ty * 16;      // the top edge of the cell: where feet stand
        n++;
      }
      return n;
    },

    /**
     * The hero swung while the drops hang: the ice within reach flies the way the hero faces. The drops hang above
     * head height, so each one aims: at the point aimAt(x, y, dir) gives (an enemy in front), else down to the
     * hero's chest height a little ahead. A shard never flies backwards.
     * @param {(x:number, y:number, dir:number) => ({x:number, y:number}|null)} [aimAt]
     */
    swing(x, y, facing, aimAt) {
      if (fr.frozen <= 0) return 0;
      const f = facing < 0 ? -1 : 1;
      let n = 0;
      for (let i = 0; i < MAX; i++) {
        if (st[i] !== S_HANG) continue;
        const dx = sx[i] - x, dy = sy[i] - (y - 14);
        if (dx * dx + dy * dy > tune.reach * tune.reach) continue;
        release(i);
        st[i] = S_FLY; sl[i] = tune.life;
        const t = aimAt ? aimAt(sx[i], sy[i], f) : null;
        let ax = t ? t.x - sx[i] : f * 100, ay = t ? t.y - sy[i] : (y - 12) - sy[i];
        if (ax * f < 24) ax = f * 24;                         // always forward, never straight down
        const len = Math.hypot(ax, ay) || 1;
        svx[i] = ax / len * tune.speed; svy[i] = ay / len * tune.speed;
        n++;
      }
      return n;
    },

    /** @param {(x:number, y:number, r:number, dir:number) => boolean} [hitAt] deals the damage; true when it hit something */
    update(hitAt) {
      if (cool > 0) cool--;
      if (fr.frozen > 0 && --fr.frozen === 0) {
        for (let i = 0; i < MAX; i++) if (st[i] === S_HANG) { release(i); st[i] = S_NONE; }
        cool = tune.cooldown;
      }
      for (let i = 0; i < MAX; i++) {
        if (st[i] !== S_FLY) continue;
        sx[i] += svx[i] / 60; sy[i] += svy[i] / 60;
        if (--sl[i] <= 0) { st[i] = S_NONE; continue; }
        if (hitAt && hitAt(sx[i], sy[i] - 3, tune.hitRadius, svx[i] < 0 ? -1 : 1)) { st[i] = S_NONE; fr.hits++; }
      }
    },

    clear() {
      for (let i = 0; i < MAX; i++) { release(i); st[i] = S_NONE; }
      fr.frozen = 0; cool = 0; walk = null;
    },
  };
  return fr;
}
