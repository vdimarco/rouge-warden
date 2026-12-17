// Vision on the nav grid (BIBLE 8.6). A cell is seen when the straight line from the viewer's cell
// to it crosses no sight blocker (trees, ruins, cliffs: grid.sight) and no cell higher than the
// viewer. Cells higher than the viewer are never seen: units below cannot see up; units above see
// down. The blocker itself is seen (its face). Lines are integer Bresenham lines.

// Marks seen cells with 1 in out (Uint8Array of w * h; not cleared here, so several viewers can
// add to one mask). x, z, r in tiles. Returns the number of cells marked by this call.
export function visibleCells(grid, x, z, r, heightLevel, out) {
  const { w, h, navCell, sight } = grid, hl = grid.heightLevel;
  const ox = Math.floor(x / navCell), oy = Math.floor(z / navCell);
  const rc = r / navCell, rc2 = rc * rc, R = Math.ceil(rc);
  let count = 0;
  for (let ty = Math.max(0, oy - R); ty <= Math.min(h - 1, oy + R); ty++) {
    for (let tx = Math.max(0, ox - R); tx <= Math.min(w - 1, ox + R); tx++) {
      const ddx = tx - ox, ddy = ty - oy;
      if (ddx * ddx + ddy * ddy > rc2) continue;
      const t = ty * w + tx;
      if (hl[t] > heightLevel) continue;
      if (!clearLine(ox, oy, tx, ty, w, sight, hl, heightLevel)) continue;
      if (!out[t]) { out[t] = 1; count++; }
    }
  }
  return count;
}

// Bresenham from (x0, y0) to (x1, y1); false when a cell between the ends blocks sight.
function clearLine(x0, y0, x1, y1, w, sight, hl, level) {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (;;) {
    if (x === x1 && y === y1) return true;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
    if (x === x1 && y === y1) return true;
    const i = y * w + x;
    if (sight[i] || hl[i] > level) return false;
  }
}
