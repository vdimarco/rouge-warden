// physics/actor.js (lane H)
// Integer AABB movers (Celeste / TowerFall model). Positions are whole pixels (top-left corner),
// sub-pixel motion collects in remX / remY, X moves before Y. Because a move is a swept range of
// tile columns or rows, nothing can tunnel at any speed.

import { TILE as T, ACTOR_FLAG as AF } from '../contracts.js';
import { TILE as TS } from '../config.js';

/**
 * @typedef {object} Actors  SoA store. Index = actor id.
 * @property {number} capacity
 * @property {number} count          high-water mark: ids 0..count-1 may be alive
 * @property {Int32Array} x          left, px
 * @property {Int32Array} y          top, px
 * @property {Int16Array} w
 * @property {Int16Array} h
 * @property {Float32Array} vx       px/s (owned by the controller; integrate() uses it)
 * @property {Float32Array} vy
 * @property {Float32Array} remX     sub-pixel remainder, -0.5..0.5
 * @property {Float32Array} remY
 * @property {Uint16Array} flags     ACTOR_FLAG bits
 * @property {Float32Array} liftX    px/s of the solid that last carried or pushed this actor (uncapped)
 * @property {Float32Array} liftY
 * @property {Float32Array} liftT    seconds of lift grace left (see decayLift)
 * @property {Uint8Array} alive
 * @property {Uint8Array} squished   set to 1 when a solid pushed the actor into something; the owner clears it
 * @property {Int32Array} leftX      whole pixels the last X move could not make (signed)
 * @property {Int32Array} leftY
 */

/**
 * @param {number} capacity
 * @returns {Actors}
 */
export function createActors(capacity) {
  const x = new Int32Array(capacity), y = new Int32Array(capacity);
  const w = new Int16Array(capacity), h = new Int16Array(capacity);
  const vx = new Float32Array(capacity), vy = new Float32Array(capacity);
  const remX = new Float32Array(capacity), remY = new Float32Array(capacity);
  const flags = new Uint16Array(capacity);
  const liftX = new Float32Array(capacity), liftY = new Float32Array(capacity), liftT = new Float32Array(capacity);
  const alive = new Uint8Array(capacity), squished = new Uint8Array(capacity);
  const leftX = new Int32Array(capacity), leftY = new Int32Array(capacity);
  const free = new Int32Array(capacity);
  let freeN = 0;

  function isFree(f, rx, ry, rw, rh, tiles, solids) {
    if ((f & AF.COLLIDE_TILES) && tiles && tiles.rectHitsSolid(rx, ry, rw, rh)) return false;
    if ((f & AF.COLLIDE_SOLIDS) && solids && solids.rectHits(rx, ry, rw, rh) >= 0) return false;
    return true;
  }

  const actors = {
    capacity, count: 0,
    x, y, w, h, vx, vy, remX, remY, flags, liftX, liftY, liftT, alive, squished, leftX, leftY,

    /** @returns {number} id, or -1 when the store is full */
    spawn(px, py, pw, ph, f) {
      let id;
      if (freeN > 0) id = free[--freeN];
      else if (actors.count < capacity) id = actors.count++;
      else return -1;
      x[id] = Math.round(px); y[id] = Math.round(py); w[id] = pw; h[id] = ph;
      vx[id] = 0; vy[id] = 0; remX[id] = 0; remY[id] = 0; flags[id] = f;
      liftX[id] = 0; liftY[id] = 0; liftT[id] = 0; squished[id] = 0; leftX[id] = 0; leftY[id] = 0;
      alive[id] = 1;
      return id;
    },

    kill(id) {
      if (id < 0 || id >= capacity || !alive[id]) return;
      alive[id] = 0; flags[id] = 0; w[id] = 0; h[id] = 0;
      free[freeN++] = id;
    },

    /** Teleport. Clears the remainders. */
    setPos(id, px, py) {
      x[id] = Math.round(px); y[id] = Math.round(py); remX[id] = 0; remY[id] = 0;
    },

    /** Moves a whole number of pixels on x, no remainder involved. True if blocked. */
    moveExactX(id, move, tiles, solids) {
      if (move === 0) { leftX[id] = 0; return false; }
      const f = flags[id];
      let allowed = move;
      if ((f & AF.COLLIDE_TILES) && tiles) allowed = tiles.sweepX(x[id], y[id], w[id], h[id], allowed);
      if (allowed !== 0 && (f & AF.COLLIDE_SOLIDS) && solids) allowed = solids.sweepX(x[id], y[id], w[id], h[id], allowed);
      x[id] += allowed;
      leftX[id] = move - allowed;
      return allowed !== move;
    },

    /** Moves a whole number of pixels on y. One-way tops stop a downward move (see ACTOR_FLAG). True if blocked. */
    moveExactY(id, move, tiles, solids) {
      if (move === 0) { leftY[id] = 0; return false; }
      const f = flags[id];
      let allowed = move;
      if ((f & AF.COLLIDE_TILES) && tiles) {
        const oneway = (f & AF.ONEWAY) !== 0 && (f & AF.IGNORE_ONEWAY) === 0;
        allowed = tiles.sweepY(x[id], y[id], w[id], h[id], allowed, oneway);
      }
      if (allowed !== 0 && (f & AF.COLLIDE_SOLIDS) && solids) allowed = solids.sweepY(x[id], y[id], w[id], h[id], allowed);
      y[id] += allowed;
      leftY[id] = move - allowed;
      return allowed !== move;
    },

    /**
     * Adds `amount` px (may be fractional) to the x remainder and moves the whole pixels.
     * @returns {boolean} true if blocked. The remainder is cleared; leftX[id] holds the pixels not moved.
     */
    moveX(id, amount, tiles, solids) {
      const r = remX[id] + amount;
      const move = Math.round(r);
      remX[id] = r - move;
      if (move === 0) { leftX[id] = 0; return false; }
      if (actors.moveExactX(id, move, tiles, solids)) { remX[id] = 0; return true; }
      return false;
    },

    moveY(id, amount, tiles, solids) {
      const r = remY[id] + amount;
      const move = Math.round(r);
      remY[id] = r - move;
      if (move === 0) { leftY[id] = 0; return false; }
      if (actors.moveExactY(id, move, tiles, solids)) { remY[id] = 0; return true; }
      return false;
    },

    /**
     * moveX with the step-up assist built in: when blocked, lift over a lip of at most maxPx
     * and go on with the pixels that were left. True only if still blocked afterwards.
     */
    moveXStep(id, amount, maxPx, tiles, solids) {
      const r = remX[id] + amount;
      const move = Math.round(r);
      remX[id] = r - move;
      if (move === 0) { leftX[id] = 0; return false; }
      if (!actors.moveExactX(id, move, tiles, solids)) return false;
      let left = leftX[id];
      const dir = left > 0 ? 1 : -1;
      while (left !== 0) {
        if (!actors.tryStepUp(id, dir, maxPx, tiles, solids)) { leftX[id] = left; remX[id] = 0; return true; }
        left -= dir;
        if (left === 0) break;
        if (!actors.moveExactX(id, left, tiles, solids)) break;
        left = leftX[id];
      }
      leftX[id] = 0;
      return false; // the sub-pixel remainder is kept, so a stair costs no distance
    },

    /**
     * True when something the actor collides with is exactly one pixel below its feet.
     * A one-way top counts only while the actor is not rising (vy[id] >= 0; y grows downward), so
     * an actor jumping up through a slab is not grounded on the tick its feet pass the slab top.
     */
    onGround(id, tiles, solids) {
      const f = flags[id];
      if ((f & AF.COLLIDE_TILES) && tiles) {
        const oneway = (f & AF.ONEWAY) !== 0 && (f & AF.IGNORE_ONEWAY) === 0 && vy[id] >= 0;
        if (tiles.sweepY(x[id], y[id], w[id], h[id], 1, oneway) === 0) return true;
      }
      if ((f & AF.COLLIDE_SOLIDS) && solids && solids.rectHits(x[id], y[id] + h[id], w[id], 1) >= 0) return true;
      return false;
    },

    /** Id of the solid directly under the feet, or -1. */
    groundSolid(id, solids) {
      return solids ? solids.rectHits(x[id], y[id] + h[id], w[id], 1) : -1;
    },

    /** True when a wall touches the side `dir` (-1 left, +1 right). */
    onWall(id, dir, tiles, solids) {
      const f = flags[id];
      if ((f & AF.COLLIDE_TILES) && tiles && tiles.sweepX(x[id], y[id], w[id], h[id], dir) === 0) return true;
      if ((f & AF.COLLIDE_SOLIDS) && solids &&
          solids.rectHits(dir > 0 ? x[id] + w[id] : x[id] - 1, y[id], 1, h[id]) >= 0) return true;
      return false;
    },

    /**
     * Step-up assist. Call after a blocked X move. Looks for the smallest lift k (1..maxPx) that
     * frees the cell one pixel ahead; on success the actor ends at (x + dir, y - k).
     */
    tryStepUp(id, dir, maxPx, tiles, solids) {
      const f = flags[id], ax = x[id], ay = y[id], aw = w[id], ah = h[id];
      for (let k = 1; k <= maxPx; k++) {
        if (!isFree(f, ax + dir, ay - k, aw, ah, tiles, solids)) continue;
        if (!isFree(f, ax, ay - k, aw, ah, tiles, solids)) return false; // ceiling above
        x[id] = ax + dir; y[id] = ay - k; remY[id] = 0;
        return true;
      }
      return false;
    },

    /**
     * Changes the box, feet and centre line kept. False (and no change) when the new box does not fit.
     */
    setSize(id, nw, nh, tiles, solids) {
      const nx = x[id] + ((w[id] - nw) >> 1), ny = y[id] + h[id] - nh;
      if ((nw > w[id] || nh > h[id]) && !isFree(flags[id], nx, ny, nw, nh, tiles, solids)) return false;
      x[id] = nx; y[id] = ny; w[id] = nw; h[id] = nh;
      return true;
    },

    /** True when the box overlaps a cell of the given TILE type (water, hazard, ladder...). */
    touches(id, type, tiles) {
      return tiles.rectHitsType(x[id], y[id], w[id], h[id], type);
    },

    /**
     * Ladder query for the climb state (G5): world x of the centre of a ladder cell under the
     * actor's centre line, or -1 when there is none. `reach` px are also checked below the feet,
     * so Down grabs a ladder whose top the actor is standing on.
     */
    ladderX(id, tiles, reach = 0) {
      const cx = x[id] + (w[id] >> 1);
      const tx = Math.floor(cx / TS);
      const ty0 = Math.floor(y[id] / TS), ty1 = Math.floor((y[id] + h[id] - 1 + reach) / TS);
      for (let ty = ty0; ty <= ty1; ty++) if (tiles.at(tx, ty) === T.LADDER) return tx * TS + (TS >> 1);
      return -1;
    },

    /**
     * Plain integrator for actors with no controller (pickups, grenades, gibs): gravity, X then Y.
     * @returns {number} bit 1 = blocked on x, bit 2 = blocked on y (that velocity is zeroed)
     */
    integrate(id, dt, gravity, maxFall, tiles, solids) {
      if (flags[id] & AF.GRAVITY) {
        let v = vy[id] + gravity * dt;
        if (v > maxFall) v = maxFall;
        vy[id] = v;
      }
      let hit = 0;
      if (actors.moveX(id, vx[id] * dt, tiles, solids)) { vx[id] = 0; hit |= 1; }
      if (actors.moveY(id, vy[id] * dt, tiles, solids)) { vy[id] = 0; hit |= 2; }
      return hit;
    },

    /** Call once per tick: counts the lift grace down and clears expired lift speeds. */
    decayLift(dt) {
      const n = actors.count;
      for (let i = 0; i < n; i++) {
        if (liftT[i] > 0) {
          liftT[i] -= dt;
          if (liftT[i] <= 0) { liftT[i] = 0; liftX[i] = 0; liftY[i] = 0; }
        }
      }
    },
  };
  return actors;
}
