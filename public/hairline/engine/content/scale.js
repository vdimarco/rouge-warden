// Round 15 (user: "build the superliminal solid zone next"). The solid zone's way of seeing: size by distance.
// The hero lifts a loose core block. While it is held, the block keeps the size it has on the screen: it keeps the
// angle it fills in the hero's sight. It moves along the hero's line of sight until it touches the first thing in
// the way (the stack or the edge of the deck). Far away, it grows. Near, it shrinks. Let it go and it keeps the
// size it has there.
// Source: the general forced-perspective rule of size-by-distance puzzle games (an object keeps its size on the
// screen as it moves away from the eye). The room, the block, the names and the art are our own.
//
// Pure. All lengths are px of the solid room's floor plane (views/game.js SOLID_PLANE: game x and game y).
// A block is { x, y, s }: the middle of its footprint and the length of its side (it is a cube).

export const SCALE_MIN = 4;          // px: the smallest block
export const SCALE_MAX = 96;         // px: the biggest block (the deck is 100 px wide)
export const GRAB_REACH = 14;        // px from the feet to the near side of a block that the hero can lift
const NEAR = 8;                      // px: the closest a held block comes to the eye
const STEP = 1;                      // px: the march of the line of sight

// The unit vector of a facing8 (0 east, 2 south, 4 west, 6 north; y down).
export function dirOf(facing8) {
  const a = (Math.round(facing8 || 0) & 7) * Math.PI / 4;
  return { x: Math.round(Math.cos(a) * 1e6) / 1e6 + 0, y: Math.round(Math.sin(a) * 1e6) / 1e6 + 0 };
}

// The length of the line of sight from (x, y) along facing8, to the first point where blocked(px, py) is true.
export function sightDepth(x, y, facing8, blocked, max = 600) {
  const d = dirOf(facing8);
  for (let t = 0; t <= max; t += STEP) if (blocked(x + d.x * t, y + d.y * t)) return t;
  return max;
}

// The hero can lift a block when its feet are within GRAB_REACH of the block's near side.
export function canGrab(block, hx, hy) {
  return Math.hypot(block.x - hx, block.y - hy) <= block.s / 2 + GRAB_REACH;
}

// The angle a block fills in the sight of a hero at (hx, hy): its side over its distance. Kept while it is held.
export function angleOf(block, hx, hy) {
  return block.s / Math.max(NEAR, Math.hypot(block.x - hx, block.y - hy));
}

// Where a held block of `angle` is: its far side touches the end of the line of sight, and its side is angle times
// the distance from the eye to its middle. So c = depth - s / 2 and s = angle * c, which gives
// c = depth / (1 + angle / 2). A clamped size moves the block so its far side still touches.
export function heldBlock(angle, hx, hy, facing8, blocked, out = { x: 0, y: 0, s: 0, depth: 0 }) {
  const depth = sightDepth(hx, hy, facing8, blocked), d = dirOf(facing8);
  let c = Math.max(NEAR, depth / (1 + angle / 2));
  let s = angle * c;
  if (s < SCALE_MIN || s > SCALE_MAX) { s = Math.min(SCALE_MAX, Math.max(SCALE_MIN, s)); c = Math.max(NEAR, depth - s / 2); }
  out.x = hx + d.x * c; out.y = hy + d.y * c; out.s = s; out.depth = depth;
  return out;
}

// How a block sits on a socket { x, y, min, max, tol }. 'off': its footprint does not touch the socket's (a square of
// side max). 'small' or 'big': it touches with the wrong size. 'aside': the right size, but its middle is more than
// tol px off. 'fits': the right size, on the middle. A big block that touches the slot reads 'big', so the player
// learns why it does not go in.
export function fitOf(block, socket) {
  const dx = Math.abs(block.x - socket.x), dy = Math.abs(block.y - socket.y), r = (block.s + socket.max) / 2;
  if (dx > r || dy > r) return 'off';
  if (block.s < socket.min) return 'small';
  if (block.s > socket.max) return 'big';
  return dx <= socket.tol && dy <= socket.tol ? 'fits' : 'aside';
}
