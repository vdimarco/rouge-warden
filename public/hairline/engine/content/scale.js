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

// True when the square footprint of side s at (x, y) is clear of every blocked point. It samples a 2 px grid (the
// tile size of the floor plane) inset by `TOUCH`, so a face may touch a wall by that much.
const TOUCH = 1;
export function footprintClear(x, y, s, blocked) {
  const h = s / 2 - TOUCH;
  if (h <= 0) return !blocked(x, y);
  // A tile grid (tileBlocked) answers for the whole square at once. It gives the same answer as the samples below,
  // because samples at most 2 px apart, ends included, fall in every 2 px tile the square touches.
  // Both ways use the same end points, so they agree at a tile edge to the last bit.
  const x0 = x - h, y0 = y - h, x1 = x0 + 2 * h, y1 = y0 + 2 * h;
  if (blocked.rect) return !blocked.rect(x0, y0, x1, y1);
  const n = Math.max(1, Math.ceil(h));          // samples every 2 px or closer
  for (let j = 0; j <= n; j++) {
    const py = j === n ? y1 : y0 + (2 * h * j) / n;
    for (let i = 0; i <= n; i++) if (blocked(i === n ? x1 : x0 + (2 * h * i) / n, py)) return false;
  }
  return true;
}

// Where a held block of `angle` is: its far side touches the end of the line of sight, and its side is angle times
// the distance from the eye to its middle. So c = depth - s / 2 and s = angle * c, which gives
// c = depth / (1 + angle / 2). A clamped size moves the block so its far side still touches.
// The ray finds the first wall on the line of sight only. On a diagonal facing, or beside a wall, the square can
// still cut into a wall or hang off the deck, so the block comes back toward the eye (keeping its angle, and as close
// as 2 px when the hero stands against a wall) until its whole footprint is clear.
export function heldBlock(angle, hx, hy, facing8, blocked, out = { x: 0, y: 0, s: 0, depth: 0 }) {
  const depth = sightDepth(hx, hy, facing8, blocked), d = dirOf(facing8);
  const sizeAt = (c) => Math.min(SCALE_MAX, Math.max(SCALE_MIN, angle * c));
  let c = Math.max(NEAR, depth / (1 + angle / 2));
  let s = angle * c;
  if (s < SCALE_MIN || s > SCALE_MAX) { s = sizeAt(c); c = Math.max(NEAR, depth - s / 2); }
  while (c > 2 && !footprintClear(hx + d.x * c, hy + d.y * c, s, blocked)) { c = Math.max(2, c - 1); s = sizeAt(c); }
  // At the nearest point (the hero's face against a wall or a corner) the block shrinks until it fits.
  while (s > SCALE_MIN && !footprintClear(hx + d.x * c, hy + d.y * c, s, blocked)) s = Math.max(SCALE_MIN, s - 1);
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

// A blocked(x, y) for a grid of tiles (1 is solid; off the grid is solid), with blocked.rect(x0, y0, x1, y1): true when
// a solid tile touches the closed rectangle. A summed-area table makes each rect one lookup, so a held block costs
// a few hundred calls a tick in place of tens of thousands. Rebuild it when the tiles change.
// Source: the summed-area table (Crow, "Summed-area tables for texture mapping", SIGGRAPH 1984).
export function tileBlocked(tiles, w, h, size) {
  const W = w + 1, sat = new Int32Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) { row += tiles[y * w + x] === 1 ? 1 : 0; sat[(y + 1) * W + x + 1] = sat[y * W + x + 1] + row; }
  }
  const blocked = (x, y) => {
    const tx = Math.floor(x / size), ty = Math.floor(y / size);
    return tx < 0 || ty < 0 || tx >= w || ty >= h || tiles[ty * w + tx] === 1;
  };
  blocked.rect = (x0, y0, x1, y1) => {
    const a = Math.floor(x0 / size), b = Math.floor(y0 / size), c = Math.floor(x1 / size), d = Math.floor(y1 / size);
    if (a < 0 || b < 0 || c >= w || d >= h) return true;
    return sat[(d + 1) * W + c + 1] - sat[b * W + c + 1] - sat[(d + 1) * W + a] + sat[b * W + a] > 0;
  };
  return blocked;
}
