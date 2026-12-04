// Round 13 (user: "in each zone you can shift different views, different angles ... you start with just one angle,
// then you unlock a second ... then you zoom down"; "take inspiration from Fez", "viewfinder", "superliminal").
// A turn room: a block of voxels seen from one of four sides. Each view is flat: the hero walks in two dimensions,
// and the depth along the line of sight does not count. A platform at the back and a platform at the front are one
// floor if they line up on the screen. A gap that is wide in one view can be closed in the next.
// Source: the general rule of perspective-turning platformers (a 3D level shown as a 2D view from one of four
// sides, collision taken from the flat picture). The rooms, the names and the art are our own.
//
// Pure. The view code reads `tiles` from the room as usual: here it is a getter that collapses the voxels for the
// room's current angle, so parseRoom, the tile world and the side drawing work with no change.
//
// Axes: x right (0 .. N-1), y down (rows), z away from the first camera (0 .. N-1). The angles turn the camera
// a quarter to the right each time, round the room:
//   angle 0: the camera looks along +z, screen right is +x (the front)
//   angle 1: the camera looks along -x, screen right is +z (the right side)
//   angle 2: the camera looks along -z, screen right is -x (the back)
//   angle 3: the camera looks along +x, screen right is -z (the left side)
// u: the screen column. d: the depth from the camera (0 is the nearest).

export const TURN_TILE = 16;

// Voxel (x, z) of screen column u at depth d, for an angle. All in tiles.
export function toWorld(angle, u, d, n) {
  switch (angle & 3) {
    case 0: return [u, d];
    case 1: return [n - 1 - d, u];
    case 2: return [n - 1 - u, n - 1 - d];
    default: return [d, n - 1 - u];
  }
}
// Screen column and depth of voxel (x, z), for an angle.
export function toView(angle, x, z, n) {
  switch (angle & 3) {
    case 0: return [x, z];
    case 1: return [z, n - 1 - x];
    case 2: return [n - 1 - x, n - 1 - z];
    default: return [n - 1 - z, x];
  }
}

// A volume from boxes. size: [n (x and z), h (rows)]. boxes: { x: [a, b], y: [a, b], z: [a, b], c } (inclusive).
// Later boxes paint over earlier ones.
export function makeVolume(n, h, boxes) {
  const v = new Array(n * h * n).fill('.');
  for (const b of boxes) {
    for (let y = b.y[0]; y <= b.y[1]; y++) for (let z = b.z[0]; z <= b.z[1]; z++) for (let x = b.x[0]; x <= b.x[1]; x++) {
      if (x >= 0 && x < n && z >= 0 && z < n && y >= 0 && y < h) v[(y * n + z) * n + x] = b.c;
    }
  }
  return { n, h, v, boxes, at: (x, y, z) => v[(y * n + z) * n + x] };
}

// The flat view of a volume: rows of strings, as a side room's tiles. A solid voxel anywhere on the line of sight
// makes the tile solid. Else a one-way voxel makes it one-way.
export function collapse(vol, angle) {
  const rows = [];
  for (let y = 0; y < vol.h; y++) {
    let row = '';
    for (let u = 0; u < vol.n; u++) {
      let c = '.';
      for (let d = 0; d < vol.n && c !== '#'; d++) {
        const [x, z] = toWorld(angle, u, d, vol.n), k = vol.at(x, y, z);
        if (k === '#' || (k === '=' && c === '.')) c = k;
      }
      row += c;
    }
    rows.push(row);
  }
  return rows;
}

// The depth (in tiles) of the nearest voxel that is not empty in screen column u and row y. -1 when the line is clear.
export function frontDepth(vol, angle, u, y) {
  for (let d = 0; d < vol.n; d++) {
    const [x, z] = toWorld(angle, u, d, vol.n);
    if (vol.at(x, y, z) !== '.') return d;
  }
  return -1;
}

// Turn the hero. pos: { x, y } (feet, px in the view), ground: does the hero stand. depth: the hero's depth in px
// (kept between turns, so a turn in the air and back lands the hero where it was). Returns the new place:
//   { ok, x, y, depth } or { ok: false, why } when the hero would stand inside a solid tile.
// The rule for the depth (after Fez's general rule): a hero that stands is set on the nearest voxel under its feet,
// so the floor it stands on stays under it after the turn.
export function turnHero(vol, from, to, pos, ground, depth) {
  const T = TURN_TILE, S = vol.n * T;
  const u = Math.max(0, Math.min(vol.n - 1, Math.floor(pos.x / T)));
  let dpx = depth;
  if (ground) {
    const row = Math.round(pos.y / T);
    const d = row < vol.h ? frontDepth(vol, from, u, row) : -1;
    if (d >= 0) dpx = d * T + T / 2;
  }
  // The point in the room (continuous px), then its column and depth in the new view.
  const fu = pos.x, fd = dpx;
  let X, Z;
  switch (from & 3) {
    case 0: X = fu; Z = fd; break;
    case 1: X = S - fd; Z = fu; break;
    case 2: X = S - fu; Z = S - fd; break;
    default: X = fd; Z = S - fu;
  }
  let nx, nd;
  switch (to & 3) {
    case 0: nx = X; nd = Z; break;
    case 1: nx = Z; nd = S - X; break;
    case 2: nx = S - X; nd = S - Z; break;
    default: nx = S - Z; nd = X;
  }
  // Keep inside the room and on a whole px.
  nx = Math.max(12, Math.min(S - 12, Math.round(nx)));
  // The hero is about one tile wide and two tall. It may not stand inside a solid tile of the new view.
  const tiles = collapse(vol, to);
  const c0 = Math.floor((nx - 5) / T), c1 = Math.floor((nx + 4) / T);
  const r0 = Math.floor((pos.y - 24) / T), r1 = Math.floor((pos.y - 1) / T);
  for (let r = Math.max(0, r0); r <= Math.min(vol.h - 1, r1); r++) {
    for (let c = Math.max(0, c0); c <= Math.min(vol.n - 1, c1); c++) if (tiles[r][c] === '#') return { ok: false, why: 'blocked' };
  }
  return { ok: true, x: nx, y: pos.y, depth: nd, X, Z };
}

// ---------------------------------------------------------------- the turn itself (round 13 b: "make the turn
// actually rotate like fez"). While a turn plays, the camera swings round the room's vertical axis, in an
// orthographic view with a level camera: each box shows as its two near sides, each a flat rectangle on the screen.
// phi: the camera angle in radians (angle a is a * PI / 2). All results in px.

// The screen x of a point (X, Z) of the room, and its depth from the camera.
export function spinX(vol, X, Z, phi) {
  const c = vol.n * TURN_TILE / 2;
  return c + (X - c) * Math.cos(phi) + (Z - c) * Math.sin(phi);
}
export function spinDepth(vol, X, Z, phi) {
  const c = vol.n * TURN_TILE / 2;
  return -(X - c) * Math.sin(phi) + (Z - c) * Math.cos(phi);
}

// The faces of the volume's boxes that face the camera, far ones first.
// Each face: { x0, x1, y0, y1, depth, facing (0 edge-on .. 1 square to the camera), c, side, tiles (its length) }.
const SIDES = [
  { n: [-1, 0], a: (b) => [b.X0, b.Z1], e: (b) => [b.X0, b.Z0] },
  { n: [1, 0], a: (b) => [b.X1, b.Z0], e: (b) => [b.X1, b.Z1] },
  { n: [0, -1], a: (b) => [b.X0, b.Z0], e: (b) => [b.X1, b.Z0] },
  { n: [0, 1], a: (b) => [b.X1, b.Z1], e: (b) => [b.X0, b.Z1] },
];
export function spinFaces(vol, phi, out = []) {
  out.length = 0;
  const T = TURN_TILE, fx = -Math.sin(phi), fz = Math.cos(phi);       // the camera's forward direction in the room
  for (const b of vol.boxes) {
    const bb = { X0: b.x[0] * T, X1: (b.x[1] + 1) * T, Z0: b.z[0] * T, Z1: (b.z[1] + 1) * T };
    for (let i = 0; i < 4; i++) {
      const s = SIDES[i], dot = s.n[0] * fx + s.n[1] * fz;
      if (dot > -1e-6) continue;                                     // the side looks away from the camera
      const [ax, az] = s.a(bb), [ex, ez] = s.e(bb);
      const xa = spinX(vol, ax, az, phi), xe = spinX(vol, ex, ez, phi);
      const x0 = Math.min(xa, xe), x1 = Math.max(xa, xe);
      if (x1 - x0 < 0.5) continue;
      out.push({ x0, x1, y0: b.y[0] * T, y1: (b.y[1] + 1) * T, depth: spinDepth(vol, (ax + ex) / 2, (az + ez) / 2, phi), facing: -dot, c: b.c, side: i,
        tiles: Math.round(Math.hypot(ex - ax, ez - az) / T) });
    }
  }
  out.sort((p, q) => q.depth - p.depth);
  return out;
}

// The camera angle of a turn from angle a to angle b at time k (0 to 1): a quarter turn the short way, eased in and out.
export function spinPhi(a, b, k) {
  const d = ((b - a + 4) & 3) === 3 ? -1 : 1, e = k * k * (3 - 2 * k);
  return (a + d * e) * Math.PI / 2;
}
export const TURN_TICKS = 30;   // half a second

// The names of the four views, for the label after a turn.
export const VIEW_NAMES = Object.freeze(['FRONT', 'RIGHT', 'BACK', 'LEFT']);

// The next angle of a turn: a quarter to the right, through the first `count` angles and round again.
// -1 when the hero has one view only.
export function nextAngle(angle, count) {
  return count < 2 ? -1 : (angle + 1) % count;
}
