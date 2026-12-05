// Round 14 (user: "build the viewfinder plan zone next"; earlier: "take inspiration from Fez", "viewfinder",
// "superliminal"). The plan zone's way of seeing: keep a view and lay it down.
// The hero holds a lens. A square frame lies on the floor ahead of the hero. Press LENS once: the lens keeps
// the signal wiring under the frame (a picture). Press again: the picture is laid on the floor under the frame
// and takes the place of the wiring there. The picture keeps its turn: a piece that runs east and south runs east
// and south where it is laid. A wire seen over a wall can be kept, because the frame lies past the hero.
// Source: the general rule of photo-placement puzzle games (a kept picture of a place becomes the world where it is
// put down). The room, the wiring, the names and the art are our own.
//
// Pure. The wiring is its own grid over the plan room's tiles (8 px cells). It does not change the walls.
// Cells: '.' none, '-' east and west, '|' north and south, '+' all four sides, 'S' a source (all four sides),
// 'P' a port contact (all four sides). A cell is live when a chain of joined cells runs to a source. Two cells are
// joined when each has a side that faces the other.

export const LENS_N = 4;                 // cells: the frame is 4 x 4 cells (32 x 32 px)
export const LENS_REACH = 36;            // px from the hero's feet to the middle of the frame
const CELL = 8;

// The sides of a cell: east, south, west, north (as facing8 / 2 in the plan view, y down).
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const SIDES = Object.freeze({ '-': [1, 0, 1, 0], '|': [0, 1, 0, 1], '+': [1, 1, 1, 1], S: [1, 1, 1, 1], P: [1, 1, 1, 1] });
export const hasSide = (c, d) => !!(SIDES[c] && SIDES[c][d]);
// A source and a contact are part of the room: a picture neither keeps them as they are nor covers them.
const FIXED = (c) => c === 'S' || c === 'P';

// A wiring grid from rows of strings. sealed: rectangles { x, y, w, h } (cells) that a picture may be kept from but
// not laid on (a sealed bay: the piece in it stays, so a lay in the wrong place never loses it).
export function makeWires(rows, sealed = []) {
  const h = rows.length, w = rows[0].length, c = new Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c[y * w + x] = rows[y][x];
  const fixed = c.map(FIXED);
  for (const r of sealed) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (x >= 0 && y >= 0 && x < w && y < h) fixed[y * w + x] = true;
  return { w, h, c, fixed, at(x, y) { return x < 0 || y < 0 || x >= w || y >= h ? '.' : c[y * w + x]; } };
}

// The frame for a hero at (x, y) px (its feet) that looks along facing8 (0 east, 2 south, 4 west, 6 north).
// Returns the cell of its top-left corner. The frame is on whole cells.
export function frameAt(x, y, facing8) {
  const a = (Math.round(facing8 || 0) & 7) * Math.PI / 4;
  const cx = x + Math.round(Math.cos(a) * LENS_REACH), cy = y + Math.round(Math.sin(a) * LENS_REACH);
  return { x: Math.round(cx / CELL - LENS_N / 2), y: Math.round(cy / CELL - LENS_N / 2) };
}

// Keep the wiring under the frame: a picture of LENS_N x LENS_N cells, row by row. The lens does not see a source or
// a contact: they are kept as empty cells. So a picture carries wire only, and a room decides which shapes of wire
// a player can get.
export function keepView(wires, fx, fy) {
  const pic = [];
  for (let y = 0; y < LENS_N; y++) for (let x = 0; x < LENS_N; x++) {
    const k = wires.at(fx + x, fy + y);
    pic.push(FIXED(k) ? '.' : k);
  }
  return pic;
}

// Lay a picture with its top-left corner on cell (fx, fy). It takes the place of the wiring under it, empty cells
// too. A fixed cell, a cell outside the room and a cell where `solid(x, y)` is true (a wall) keep what they have.
// Returns the number of cells that changed.
export function layView(wires, pic, fx, fy, solid) {
  let n = 0;
  for (let y = 0; y < LENS_N; y++) for (let x = 0; x < LENS_N; x++) {
    const cx = fx + x, cy = fy + y;
    if (cx < 0 || cy < 0 || cx >= wires.w || cy >= wires.h) continue;
    const i = cy * wires.w + cx;
    if (wires.fixed[i] || (solid && solid(cx, cy))) continue;
    const k = pic[y * LENS_N + x];
    if (wires.c[i] !== k) { wires.c[i] = k; n++; }
  }
  return n;
}

// The live cells: every cell joined to a source by a chain. Returns { live: Uint8Array, contact: true when a port
// contact is live }.
export function powerOf(wires) {
  const { w, h, c } = wires, live = new Uint8Array(w * h), todo = [];
  for (let i = 0; i < c.length; i++) if (c[i] === 'S') { live[i] = 1; todo.push(i); }
  let contact = false;
  while (todo.length) {
    const i = todo.pop(), x = i % w, y = (i / w) | 0;
    if (c[i] === 'P') contact = true;
    for (let d = 0; d < 4; d++) {
      if (!hasSide(c[i], d)) continue;
      const nx = x + DX[d], ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (live[j] || !hasSide(c[j], (d + 2) & 3)) continue;
      live[j] = 1; todo.push(j);
    }
  }
  return { live, contact };
}

// Round 16 (user: "How do I lay wire? It's not clear"): what a lay did, so the message can say it.
// before: { contact, live } of powerOf() before the lay (live copied); after: the same after it; changed: layView's count.
//   'none'   no cell changed
//   'power'  the contact has power now, and had none before
//   'cut'    a cell that was live is not live now (the lay broke the bus)
//   'dark'   the contact still has no power
//   'laid'   any other lay (the contact had power and still has)
export function layResult(before, after, changed) {
  if (!changed) return 'none';
  if (after.contact && !before.contact) return 'power';
  for (let i = 0; i < before.live.length; i++) if (before.live[i] && !after.live[i]) return 'cut';
  return after.contact ? 'laid' : 'dark';
}

// The sides of a cell that the floor shows. A cross ('+') shows only the sides joined to a neighbour, so the turn in
// the sealed bay reads as a turn (west and south), not a cross. A cross with fewer than two joined sides shows all
// four. Other cells show all their sides. Returns a 4-bit mask (bit d: side d).
export function shownSides(wires, x, y) {
  const c = wires.at(x, y);
  let all = 0, joined = 0, n = 0;
  for (let d = 0; d < 4; d++) {
    if (!hasSide(c, d)) continue;
    all |= 1 << d;
    if (hasSide(wires.at(x + DX[d], y + DY[d]), (d + 2) & 3)) { joined |= 1 << d; n++; }
  }
  return c === '+' && n >= 2 ? joined : all;
}

// The open ends of the live wiring: a live wire cell with a shown side that no neighbour joins. A wire can go on
// from there. Returns [{ x, y, d }] (the cell and the side).
export function liveEnds(wires, live) {
  const out = [];
  for (let y = 0; y < wires.h; y++) for (let x = 0; x < wires.w; x++) {
    const i = y * wires.w + x, c = wires.c[i];
    if (!live[i] || c === 'S' || c === 'P' || c === '.') continue;
    const m = shownSides(wires, x, y);
    for (let d = 0; d < 4; d++) if (((m >> d) & 1) && !hasSide(wires.at(x + DX[d], y + DY[d]), (d + 2) & 3)) out.push({ x, y, d });
  }
  return out;
}
