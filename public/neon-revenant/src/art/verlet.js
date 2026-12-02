// art/verlet.js: verlet chains for scarves, cables, chains and hanging signs. Lane G.
// World px, y down. Node 0 is pinned. No allocation after createChain.
//
// Every step ends with one exact pass from the pin outward, so each segment is exactly segLen
// long when chainStep returns. A rig part drawn on a chain bone can therefore be a capsule of
// length segLen and never shows a gap.

import { ANIMATION, DT } from '../config.js';

/**
 * @typedef {object} Chain
 * @property {number} n node count
 * @property {number} segLen px between nodes
 * @property {Float32Array} pos n * 2 world positions (x, y)
 * @property {Float32Array} prev n * 2 positions one step ago
 * @property {number} damping velocity kept per step (ANIMATION.verletDamping)
 * @property {number} iterations constraint passes (ANIMATION.verletIterations)
 * @property {boolean} live false until the first chainStep, which lays the chain out
 */

/**
 * @param {number} nodes node count, at least 2
 * @param {number} [segLen] px, default ANIMATION.verletSeg
 * @returns {Chain}
 */
export function createChain(nodes, segLen) {
  const n = Math.max(2, nodes | 0);
  return {
    n,
    segLen: segLen > 0 ? segLen : ANIMATION.verletSeg,
    pos: new Float32Array(n * 2),
    prev: new Float32Array(n * 2),
    damping: ANIMATION.verletDamping,
    iterations: ANIMATION.verletIterations,
    live: false,
  };
}

/** Lay the chain out straight from (pinX, pinY) along (dirX, dirY) with no velocity. */
export function chainReset(chain, pinX, pinY, dirX, dirY) {
  let l = Math.sqrt(dirX * dirX + dirY * dirY);
  if (l < 1e-6) { dirX = 0; dirY = 1; l = 1; }
  const sx = dirX / l * chain.segLen, sy = dirY / l * chain.segLen;
  const p = chain.pos, q = chain.prev;
  for (let i = 0; i < chain.n; i++) {
    p[i * 2] = q[i * 2] = pinX + sx * i;
    p[i * 2 + 1] = q[i * 2 + 1] = pinY + sy * i;
  }
  chain.live = true;
}

/**
 * One step. Call once per tick.
 * @param {Chain} chain
 * @param {number} pinX world position of node 0
 * @param {number} pinY
 * @param {number} gx acceleration, px/s^2 (gravity is (0, ANIMATION.verletGravity))
 * @param {number} gy
 * @param {number} windX extra x acceleration, px/s^2
 * @param {number} dt seconds; 0 only moves the pin
 * @param {{solidAt(px:number, py:number):boolean}} [tiles] a node that would enter a solid tile stays out and the
 *        chain lies along the surface. Point tests only: a fast chain can still clip a thin slab.
 */
export function chainStep(chain, pinX, pinY, gx, gy, windX, dt, tiles) {
  if (!chain.live) chainReset(chain, pinX, pinY, gx + windX, gy);
  const p = chain.pos, q = chain.prev, n = chain.n, seg = chain.segLen;
  if (!(dt > 0) && p[0] === pinX && p[1] === pinY) return;   // frozen time, pin not moved: bit-identical
  if (dt > 0) {
    const ax = (gx + windX) * dt * dt, ay = gy * dt * dt, k = chain.damping;
    for (let i = 1; i < n; i++) {
      const o = i * 2;
      const x = p[o], y = p[o + 1];
      p[o] = x + (x - q[o]) * k + ax;
      p[o + 1] = y + (y - q[o + 1]) * k + ay;
      q[o] = x; q[o + 1] = y;
    }
  }
  p[0] = pinX; p[1] = pinY; q[0] = pinX; q[1] = pinY;
  for (let it = 0; it < chain.iterations; it++) {
    for (let i = 0; i < n - 1; i++) {
      const a = i * 2, b = a + 2;
      const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1];
      const l = Math.sqrt(dx * dx + dy * dy);
      if (l < 1e-6) continue;
      const diff = (l - seg) / l;
      if (i === 0) { p[b] -= dx * diff; p[b + 1] -= dy * diff; }
      else {
        const hx = dx * 0.5 * diff, hy = dy * 0.5 * diff;
        p[a] += hx; p[a + 1] += hy; p[b] -= hx; p[b + 1] -= hy;
      }
    }
  }
  if (tiles) {
    for (let i = 1; i < n; i++) {
      const o = i * 2;
      if (tiles.solidAt(p[o], p[o + 1]) && !tiles.solidAt(q[o], q[o + 1])) { p[o] = q[o]; p[o + 1] = q[o + 1]; }
    }
  }
  // Exact pass from the pin outward: every segment ends exactly segLen long.
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2, b = a + 2;
    let dx = p[b] - p[a], dy = p[b + 1] - p[a + 1];
    let l = Math.sqrt(dx * dx + dy * dy);
    if (l < 1e-6) { dx = 0; dy = 1; l = 1; }
    const s = seg / l;
    let nx = p[a] + dx * s, ny = p[a + 1] + dy * s;
    if (tiles && tiles.solidAt(nx, ny)) {          // lie along the surface instead of sinking in
      const hx = p[a] + (dx >= 0 ? seg : -seg);
      if (!tiles.solidAt(hx, p[a + 1])) { nx = hx; ny = p[a + 1]; }
      else if (!tiles.solidAt(p[a] * 2 - hx, p[a + 1])) { nx = p[a] * 2 - hx; ny = p[a + 1]; }
    }
    p[b] = nx; p[b + 1] = ny;
  }
}

/** Move the whole chain, keeping its velocity. Call on teleports and portal room swaps. */
export function chainShift(chain, dx, dy) {
  const p = chain.pos, q = chain.prev;
  for (let i = 0; i < chain.n; i++) {
    p[i * 2] += dx; p[i * 2 + 1] += dy; q[i * 2] += dx; q[i * 2 + 1] += dy;
  }
}

/**
 * Push the nodes within `radius` of (x, y) with velocity (vx, vy) px/s, fading to 0 at the rim.
 * Use for a body or a slash passing through a cable.
 */
export function chainPush(chain, x, y, radius, vx, vy) {
  if (!(radius > 0)) return;
  const p = chain.pos, q = chain.prev, dt = DT;
  for (let i = 1; i < chain.n; i++) {
    const o = i * 2, dx = p[o] - x, dy = p[o + 1] - y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= radius * radius) continue;
    const f = 1 - Math.sqrt(d2) / radius;
    q[o] -= vx * dt * f; q[o + 1] -= vy * dt * f;
  }
}
