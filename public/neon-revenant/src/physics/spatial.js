// physics/spatial.js (lane H)
// Uniform grid over the active area, rebuilt every tick with a counting sort into typed arrays.
// An entity is listed in every cell its box overlaps; queries report each entity once without
// any per-query state, so a query may run inside another query's callback.
// Queries test the live position and size arrays against the cell lists of the last rebuild. An
// entity whose w or h went to 0 after the rebuild (actors.kill does that) is skipped. An id must
// not be reused (killed, then spawned again) between a rebuild and the last query of that tick,
// or the new entity is looked up in the old entity's cells.

import { POOLS } from '../config.js';

/**
 * @typedef {object} Spatial
 * @property {number} cell
 * @property {number} capacity
 * @property {number} inserted  entities placed by the last rebuild
 */

/**
 * @param {number} [cell]
 * @param {number} [capacity] highest entity count passed to rebuild
 * @returns {Spatial}
 */
export function createSpatial(cell = POOLS.spatialCell, capacity = POOLS.entities) {
  const inv = 1 / cell;
  let ox = 0, oy = 0, cols = 0, rows = 0; // grid origin in cells, size in cells
  let cellStart = new Uint32Array(257);
  let cursor = new Uint32Array(256);
  let entries = new Uint16Array(capacity * 4);
  const minCx = new Int16Array(capacity), minCy = new Int16Array(capacity);
  const maxCx = new Int16Array(capacity), maxCy = new Int16Array(capacity);
  let xs = null, ys = null, ws = null, hs = null, count = 0;

  const spatial = {
    cell, capacity, inserted: 0,

    /**
     * @param xs, ys   left / top of each entity box (any indexable number arrays; kept by reference until the next rebuild)
     * @param ws, hs   box sizes; an entry with w <= 0 or h <= 0 is skipped (dead slot)
     * @param {number} count
     * @param {Float32Array} viewRect  x, y, w, h of the active area in world px (the caller adds the
     *   view margin, POOLS.activeMarginTiles). Entities that do not touch it are left out.
     */
    rebuild(xs_, ys_, ws_, hs_, count_, viewRect) {
      xs = xs_; ys = ys_; ws = ws_; hs = hs_;
      count = count_ < capacity ? count_ : capacity;
      ox = Math.floor(viewRect[0] * inv); oy = Math.floor(viewRect[1] * inv);
      cols = Math.ceil((viewRect[0] + viewRect[2]) * inv) - ox;
      rows = Math.ceil((viewRect[1] + viewRect[3]) * inv) - oy;
      if (cols < 1) cols = 1;
      if (rows < 1) rows = 1;
      const nCells = cols * rows;
      if (cellStart.length < nCells + 1) { // grows only when the active area grows
        cellStart = new Uint32Array(nCells + 1);
        cursor = new Uint32Array(nCells);
      }
      cellStart.fill(0, 0, nCells + 1);

      const vx0 = viewRect[0], vy0 = viewRect[1], vx1 = vx0 + viewRect[2], vy1 = vy0 + viewRect[3];
      let total = 0, inserted = 0;
      for (let i = 0; i < count; i++) {
        minCx[i] = -1;
        const ew = ws[i], eh = hs[i];
        if (!(ew > 0) || !(eh > 0)) continue;
        let cx0 = Math.floor(xs[i] * inv) - ox, cx1 = Math.ceil((xs[i] + ew) * inv) - 1 - ox;
        let cy0 = Math.floor(ys[i] * inv) - oy, cy1 = Math.ceil((ys[i] + eh) * inv) - 1 - oy;
        if (xs[i] >= vx1 || xs[i] + ew <= vx0 || ys[i] >= vy1 || ys[i] + eh <= vy0) continue;
        if (cx0 < 0) cx0 = 0;
        if (cy0 < 0) cy0 = 0;
        if (cx1 >= cols) cx1 = cols - 1;
        if (cy1 >= rows) cy1 = rows - 1;
        minCx[i] = cx0; minCy[i] = cy0; maxCx[i] = cx1; maxCy[i] = cy1;
        for (let cy = cy0; cy <= cy1; cy++) {
          for (let cx = cx0; cx <= cx1; cx++) cellStart[cy * cols + cx + 1]++;
        }
        total += (cx1 - cx0 + 1) * (cy1 - cy0 + 1);
        inserted++;
      }
      if (entries.length < total) entries = new Uint16Array(total * 2); // rare: many large boxes
      for (let c = 0; c < nCells; c++) {
        cellStart[c + 1] += cellStart[c];
        cursor[c] = cellStart[c];
      }
      for (let i = 0; i < count; i++) {
        if (minCx[i] < 0) continue;
        for (let cy = minCy[i]; cy <= maxCy[i]; cy++) {
          for (let cx = minCx[i]; cx <= maxCx[i]; cx++) entries[cursor[cy * cols + cx]++] = i;
        }
      }
      spatial.inserted = inserted;
    },

    /** Calls fn(id) once for every inserted entity whose box overlaps the rect. */
    queryRect(x, y, w, h, fn) {
      if (xs === null) return;
      let qx0 = Math.floor(x * inv) - ox, qx1 = Math.ceil((x + w) * inv) - 1 - ox;
      let qy0 = Math.floor(y * inv) - oy, qy1 = Math.ceil((y + h) * inv) - 1 - oy;
      // Clamp both ends into the grid: a box that sticks out of the active area sits in the
      // border cells, so a query outside the area still finds it there.
      qx0 = qx0 < 0 ? 0 : qx0 >= cols ? cols - 1 : qx0;
      qx1 = qx1 < 0 ? 0 : qx1 >= cols ? cols - 1 : qx1;
      qy0 = qy0 < 0 ? 0 : qy0 >= rows ? rows - 1 : qy0;
      qy1 = qy1 < 0 ? 0 : qy1 >= rows ? rows - 1 : qy1;
      const x1 = x + w, y1 = y + h;
      for (let cy = qy0; cy <= qy1; cy++) {
        for (let cx = qx0; cx <= qx1; cx++) {
          const c = cy * cols + cx;
          for (let e = cellStart[c], end = cellStart[c + 1]; e < end; e++) {
            const id = entries[e];
            // report only from the first shared cell, so each entity is seen once
            if (cx !== (minCx[id] > qx0 ? minCx[id] : qx0) || cy !== (minCy[id] > qy0 ? minCy[id] : qy0)) continue;
            if (!(ws[id] > 0) || !(hs[id] > 0)) continue; // died after the rebuild
            if (xs[id] < x1 && xs[id] + ws[id] > x && ys[id] < y1 && ys[id] + hs[id] > y) fn(id);
          }
        }
      }
    },

    /**
     * Calls fn(id, t) once for every inserted entity whose box, grown by `pad` px on every side,
     * is crossed by the segment. t (0..1) is where the segment enters the box (0 when it starts inside).
     * The order of the calls is not sorted by t.
     */
    querySegment(x0, y0, x1, y1, pad, fn) {
      if (xs === null) return;
      const lx = (x0 < x1 ? x0 : x1) - pad, hx = (x0 < x1 ? x1 : x0) + pad;
      const ly = (y0 < y1 ? y0 : y1) - pad, hy = (y0 < y1 ? y1 : y0) + pad;
      let qx0 = Math.floor(lx * inv) - ox, qx1 = Math.floor(hx * inv) - ox;
      let qy0 = Math.floor(ly * inv) - oy, qy1 = Math.floor(hy * inv) - oy;
      qx0 = qx0 < 0 ? 0 : qx0 >= cols ? cols - 1 : qx0;
      qx1 = qx1 < 0 ? 0 : qx1 >= cols ? cols - 1 : qx1;
      qy0 = qy0 < 0 ? 0 : qy0 >= rows ? rows - 1 : qy0;
      qy1 = qy1 < 0 ? 0 : qy1 >= rows ? rows - 1 : qy1;
      const dx = x1 - x0, dy = y1 - y0;
      for (let cy = qy0; cy <= qy1; cy++) {
        for (let cx = qx0; cx <= qx1; cx++) {
          const c = cy * cols + cx;
          for (let e = cellStart[c], end = cellStart[c + 1]; e < end; e++) {
            const id = entries[e];
            if (cx !== (minCx[id] > qx0 ? minCx[id] : qx0) || cy !== (minCy[id] > qy0 ? minCy[id] : qy0)) continue;
            if (!(ws[id] > 0) || !(hs[id] > 0)) continue; // died after the rebuild
            const bx0 = xs[id] - pad, bx1 = xs[id] + ws[id] + pad;
            const by0 = ys[id] - pad, by1 = ys[id] + hs[id] + pad;
            let t0 = 0, t1 = 1;
            if (dx === 0) { if (x0 < bx0 || x0 > bx1) continue; } else {
              let a = (bx0 - x0) / dx, b = (bx1 - x0) / dx;
              if (a > b) { const s = a; a = b; b = s; }
              if (a > t0) t0 = a;
              if (b < t1) t1 = b;
              if (t0 > t1) continue;
            }
            if (dy === 0) { if (y0 < by0 || y0 > by1) continue; } else {
              let a = (by0 - y0) / dy, b = (by1 - y0) / dy;
              if (a > b) { const s = a; a = b; b = s; }
              if (a > t0) t0 = a;
              if (b < t1) t1 = b;
              if (t0 > t1) continue;
            }
            fn(id, t0);
          }
        }
      }
    },
  };
  return spatial;
}
