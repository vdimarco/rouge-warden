// physics/solid.js (lane H)
// Moving solids (platforms, lifts, crushers). Thorson's algorithm: collect riders before the
// move, move one axis at a time, push any actor the solid now overlaps by exactly the overlap
// (push wins), otherwise carry the riders by the full amount.

import { ACTOR_FLAG as AF } from '../contracts.js';
import { TICK_RATE, PLAYER } from '../config.js';

/**
 * @typedef {object} Solids  SoA store. Index = solid id.
 * @property {number} capacity
 * @property {number} count           high-water mark
 * @property {Int32Array} x
 * @property {Int32Array} y
 * @property {Int32Array} w
 * @property {Int32Array} h
 * @property {Float32Array} remX
 * @property {Float32Array} remY
 * @property {Float32Array} vx        px/s of the last move() call
 * @property {Float32Array} vy
 * @property {Uint8Array} alive
 * @property {Uint8Array} collidable  0 = actors pass through (also used while the solid moves)
 */

/**
 * @param {number} capacity
 * @returns {Solids}
 */
export function createSolids(capacity) {
  const x = new Int32Array(capacity), y = new Int32Array(capacity);
  const w = new Int32Array(capacity), h = new Int32Array(capacity);
  const remX = new Float32Array(capacity), remY = new Float32Array(capacity);
  const vx = new Float32Array(capacity), vy = new Float32Array(capacity);
  const alive = new Uint8Array(capacity), collidable = new Uint8Array(capacity);
  const free = new Int32Array(capacity);
  let freeN = 0;
  let riding = new Uint8Array(0); // sized once to actors.capacity on the first move

  const solids = {
    capacity, count: 0, x, y, w, h, remX, remY, vx, vy, alive, collidable,

    /** @returns {number} id, or -1 when the store is full */
    spawn(px, py, pw, ph) {
      let id;
      if (freeN > 0) id = free[--freeN];
      else if (solids.count < capacity) id = solids.count++;
      else return -1;
      x[id] = Math.round(px); y[id] = Math.round(py); w[id] = pw; h[id] = ph;
      remX[id] = 0; remY[id] = 0; vx[id] = 0; vy[id] = 0; alive[id] = 1; collidable[id] = 1;
      return id;
    },

    kill(id) {
      if (id < 0 || id >= capacity || !alive[id]) return;
      alive[id] = 0; collidable[id] = 0;
      free[freeN++] = id;
    },

    /** Id of the first collidable solid the rect overlaps, or -1. */
    rectHits(rx, ry, rw, rh) {
      const n = solids.count;
      for (let i = 0; i < n; i++) {
        if (collidable[i] && rx < x[i] + w[i] && rx + rw > x[i] && ry < y[i] + h[i] && ry + rh > y[i]) return i;
      }
      return -1;
    },

    /** Signed distance (0..dx) the rect can move on x before touching a collidable solid. */
    sweepX(rx, ry, rw, rh, dx) {
      const n = solids.count;
      let allowed = dx;
      for (let i = 0; i < n; i++) {
        if (!collidable[i] || ry >= y[i] + h[i] || ry + rh <= y[i]) continue;
        if (dx > 0) {
          const d = x[i] - (rx + rw);
          if (d >= 0 && d < allowed) allowed = d;
        } else {
          const d = x[i] + w[i] - rx;
          if (d <= 0 && d > allowed) allowed = d;
        }
      }
      return allowed;
    },

    sweepY(rx, ry, rw, rh, dy) {
      const n = solids.count;
      let allowed = dy;
      for (let i = 0; i < n; i++) {
        if (!collidable[i] || rx >= x[i] + w[i] || rx + rw <= x[i]) continue;
        if (dy > 0) {
          const d = y[i] - (ry + rh);
          if (d >= 0 && d < allowed) allowed = d;
        } else {
          const d = y[i] + h[i] - ry;
          if (d <= 0 && d > allowed) allowed = d;
        }
      }
      return allowed;
    },

    /**
     * Moves solid `id` by (dx, dy) px this tick (fractions collect in the remainders).
     * Actors with RIDER standing on it are carried; actors with PUSHABLE that it runs into are
     * pushed, and get squished[id] = 1 when the push is blocked. Carried and pushed actors get
     * liftX / liftY (px/s, uncapped) and a fresh lift grace.
     * Solids do not collide with tiles or with each other; `tiles` only blocks the actors.
     */
    move(id, dx, dy, actors, tiles) {
      vx[id] = dx * TICK_RATE; vy[id] = dy * TICK_RATE;
      const rx = remX[id] + dx, ry = remY[id] + dy;
      const mx = Math.round(rx), my = Math.round(ry);
      remX[id] = rx - mx; remY[id] = ry - my;
      if (mx === 0 && my === 0) return;
      if (!actors) { x[id] += mx; y[id] += my; return; }

      const n = actors.count;
      if (riding.length < actors.capacity) riding = new Uint8Array(actors.capacity);
      const ax = actors.x, ay = actors.y, aw = actors.w, ah = actors.h, af = actors.flags, aa = actors.alive;
      const sw = w[id], sh = h[id];
      const top = y[id], left = x[id];
      const wasCollidable = collidable[id];
      for (let a = 0; a < n; a++) { // a non-collidable solid carries nobody
        riding[a] = (wasCollidable && aa[a] && (af[a] & AF.RIDER) && ay[a] + ah[a] === top &&
          ax[a] < left + sw && ax[a] + aw[a] > left) ? 1 : 0;
      }

      collidable[id] = 0; // pushed actors must not collide with the solid that pushes them
      const lx = vx[id], ly = vy[id];

      if (mx !== 0) {
        x[id] += mx;
        const sx = x[id], sy = y[id];
        for (let a = 0; a < n; a++) {
          if (!aa[a]) continue;
          if ((af[a] & AF.PUSHABLE) && wasCollidable &&
              ax[a] < sx + sw && ax[a] + aw[a] > sx && ay[a] < sy + sh && ay[a] + ah[a] > sy) {
            const push = mx > 0 ? sx + sw - ax[a] : sx - (ax[a] + aw[a]);
            if (actors.moveExactX(a, push, tiles, solids)) actors.squished[a] = 1;
            actors.liftX[a] = lx; actors.liftY[a] = ly; actors.liftT[a] = PLAYER.liftGrace;
          } else if (riding[a]) {
            actors.moveExactX(a, mx, tiles, solids);
            actors.liftX[a] = lx; actors.liftY[a] = ly; actors.liftT[a] = PLAYER.liftGrace;
          }
        }
      }
      if (my !== 0) {
        y[id] += my;
        const sx = x[id], sy = y[id];
        for (let a = 0; a < n; a++) {
          if (!aa[a]) continue;
          if ((af[a] & AF.PUSHABLE) && wasCollidable &&
              ax[a] < sx + sw && ax[a] + aw[a] > sx && ay[a] < sy + sh && ay[a] + ah[a] > sy) {
            const push = my > 0 ? sy + sh - ay[a] : sy - (ay[a] + ah[a]);
            if (actors.moveExactY(a, push, tiles, solids)) actors.squished[a] = 1;
            actors.liftX[a] = lx; actors.liftY[a] = ly; actors.liftT[a] = PLAYER.liftGrace;
          } else if (riding[a]) {
            actors.moveExactY(a, my, tiles, solids);
            actors.liftX[a] = lx; actors.liftY[a] = ly; actors.liftT[a] = PLAYER.liftGrace;
          }
        }
      }
      collidable[id] = wasCollidable;
    },
  };
  return solids;
}
