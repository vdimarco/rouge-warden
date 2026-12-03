// world/traversal.js: the collision the HERO moves through. Lane K (play-test 1, traversal).
//
// Play-test 1: "I can go through [the slabs], but I can't go through the roofs." A walkway one
// tile thick drawn as solid plate stopped the hero's head, so the next storey was out of reach
// unless a ladder was near. The hero now treats every such thin walkway as a one-way slab: he
// jumps up through it, lands on it, and drops through it with Down + Jump.
//
// Only the hero uses this grid. Enemies, shots, pickups, grenades and light rays keep the real
// collision, so a thin roof still stops a bolt and still holds a brawler. The terrain is drawn
// from the real collision too, so nothing changes on screen.
//
//   walkCollision(w, h, collision) -> Uint8Array   a copy with thin roofs turned into TILE.ONEWAY
//   isThinRoof(w, h, collision, tx, ty) -> boolean
//
// A thin roof cell is SOLID (not BREAKABLE), not on the room's border rows or columns, with a
// cell that is not solid both above and below it. A wall (solid above or below) never qualifies.

import { TILE } from '../contracts.js';

function solidAt(w, h, col, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= w || ty >= h) return true;
  const c = col[ty * w + tx];
  return c === TILE.SOLID || c === TILE.BREAKABLE;
}

/** True when cell (tx, ty) is a one-tile-thick solid walkway the hero may pass up through. */
export function isThinRoof(w, h, col, tx, ty) {
  if (tx <= 0 || ty <= 0 || tx >= w - 1 || ty >= h - 1) return false;
  if (col[ty * w + tx] !== TILE.SOLID) return false;
  return !solidAt(w, h, col, tx, ty - 1) && !solidAt(w, h, col, tx, ty + 1);
}

/**
 * The hero's collision for a room: a copy of `collision` with every thin roof made ONEWAY.
 * @param {number} w tiles @param {number} h tiles @param {Uint8Array} collision row major
 * @returns {Uint8Array}
 */
export function walkCollision(w, h, collision) {
  if (!(collision instanceof Uint8Array) || collision.length < w * h) throw new Error('walkCollision: collision must be a Uint8Array of w * h bytes');
  const out = collision.slice(0, w * h);
  for (let ty = 1; ty < h - 1; ty++) {
    for (let tx = 1; tx < w - 1; tx++) if (isThinRoof(w, h, collision, tx, ty)) out[ty * w + tx] = TILE.ONEWAY;
  }
  return out;
}
