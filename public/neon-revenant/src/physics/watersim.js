// physics/watersim.js (lane H)
// Water surface as a row of vertical springs (Hoffman, "Make a Splash"). Per-tick units at 60 Hz.
// Only the surface is simulated; the body of water is TILE.WATER cells in the collision layer.

import { ANIMATION } from '../config.js';

const MAX_OFFSET = ANIMATION.waterMaxOffset;     // px, keeps a splash inside a one-tile-deep pool
const MAX_SPEED = ANIMATION.waterMaxSpeed;       // px per tick
const SPLASH_SCALE = ANIMATION.waterSplashScale; // entry speed in px/s -> column speed in px per tick
const REST_EPS = 0.01;

/**
 * @typedef {object} WaterPool
 * @property {number} x        left of the pool, world px
 * @property {number} y        rest surface line, world px
 * @property {number} w
 * @property {number} h        depth below the surface line
 * @property {number} n        column count
 * @property {number} colW     column width in px (config.ANIMATION.waterColumn)
 * @property {Float32Array} off  surface offset per column in px, world y: negative = raised
 * @property {Float32Array} vel  px per tick
 * @property {boolean} awake   false while the surface is flat (poolStep does nothing)
 */

/**
 * @param {number} x @param {number} y surface line @param {number} w @param {number} h
 * @returns {WaterPool}
 */
export function createPool(x, y, w, h) {
  const colW = ANIMATION.waterColumn;
  const n = Math.max(1, Math.ceil(w / colW));
  return {
    x, y, w, h, n, colW,
    off: new Float32Array(n),
    vel: new Float32Array(n),
    _l: new Float32Array(n),
    _r: new Float32Array(n),
    awake: false,
  };
}

/** One 60 Hz tick: spring per column, then neighbour spread. */
export function poolStep(pool) {
  if (!pool.awake) return;
  const n = pool.n, off = pool.off, vel = pool.vel, l = pool._l, r = pool._r;
  const k = ANIMATION.waterK, d = ANIMATION.waterD, spread = ANIMATION.waterSpread;
  for (let i = 0; i < n; i++) {
    let v = vel[i] - k * off[i] - d * vel[i];
    if (v > MAX_SPEED) v = MAX_SPEED; else if (v < -MAX_SPEED) v = -MAX_SPEED;
    vel[i] = v;
    off[i] += v;
  }
  for (let p = ANIMATION.waterPasses; p > 0; p--) {
    for (let i = 0; i < n; i++) {
      if (i > 0) { l[i] = spread * (off[i] - off[i - 1]); vel[i - 1] += l[i]; }
      if (i < n - 1) { r[i] = spread * (off[i] - off[i + 1]); vel[i + 1] += r[i]; }
    }
    for (let i = 0; i < n; i++) {
      if (i > 0) off[i - 1] += l[i];
      if (i < n - 1) off[i + 1] += r[i];
    }
  }
  let energy = 0;
  for (let i = 0; i < n; i++) {
    let o = off[i];
    if (o > MAX_OFFSET) { o = MAX_OFFSET; off[i] = o; } else if (o < -MAX_OFFSET) { o = -MAX_OFFSET; off[i] = o; }
    const a = o < 0 ? -o : o, b = vel[i] < 0 ? -vel[i] : vel[i];
    if (a > energy) energy = a;
    if (b > energy) energy = b;
  }
  if (energy < REST_EPS) {
    off.fill(0); vel.fill(0);
    pool.awake = false;
  }
}

/**
 * Something crossed the surface at worldX. `speed` is its vertical speed in px/s
 * (positive = moving down, which pushes the surface down).
 */
export function poolSplash(pool, worldX, speed) {
  const i = Math.floor((worldX - pool.x) / pool.colW);
  if (i < 0 || i >= pool.n) return;
  let v = speed * SPLASH_SCALE;
  if (v > MAX_SPEED) v = MAX_SPEED; else if (v < -MAX_SPEED) v = -MAX_SPEED;
  pool.vel[i] += v;
  if (i > 0) pool.vel[i - 1] += v * 0.5;
  if (i < pool.n - 1) pool.vel[i + 1] += v * 0.5;
  pool.awake = true;
}

/** World y of the surface at worldX (rest line outside the pool). */
export function poolSurfaceY(pool, worldX) {
  const i = Math.floor((worldX - pool.x) / pool.colW);
  if (i < 0 || i >= pool.n) return pool.y;
  return pool.y + pool.off[i];
}
