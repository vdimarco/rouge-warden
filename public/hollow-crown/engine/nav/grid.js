// Nav grid: walk cost, dynamic blocks, clearance and connected parts.
// Cells are navCell (0.5) tiles. Cell (cx, cy) covers world x in [cx, cx+1) * navCell, z the same.
// Walk value: 0 blocked, 1..255 move cost (1 = normal).
// Clearance is the distance in cells to the nearest blocked cell (or the map edge), from a two-pass
// 3-4 chamfer transform (Borgefors 1986). It is capped at CLEAR_CAP cells, so a dynamic block only
// needs a local rebuild. Research: research/engine.md 5.1.
import { CONFIG } from '../core/index.js';

export const CLEAR_CAP = 16; // cells; enough for the widest unit (Cindermaw about 2 tiles)
const CAP3 = CLEAR_CAP * 3;
const INF16 = 0xffff;

// Move offsets: 0-3 straight (E, W, S, N), 4-7 diagonal. Shared by A* and flow fields.
export const DX = Int8Array.from([1, -1, 0, 0, 1, 1, -1, -1]);
export const DY = Int8Array.from([0, 0, 1, -1, 1, -1, 1, -1]);

// Cells a unit of radius r (tiles) needs: its centre must be at least r from any blocked cell edge.
export function needCells(r, navCell = CONFIG.navCell) {
  return r > 0 ? Math.max(1, Math.ceil(r / navCell + 0.5 - 1e-9)) : 1;
}

export function createNavGrid(level) {
  const navCell = level.navCell ?? CONFIG.navCell;
  const w = level.w ?? Math.round(level.size[0] / navCell);
  const h = level.h ?? Math.round(level.size[1] / navCell);
  const n = w * h;
  const L = level.layers ?? level;
  if (!L.walk || L.walk.length !== n) throw new Error(`nav grid: walk layer must have ${n} cells`);
  const base = Uint8Array.from(L.walk);           // static walk cost
  const open = Uint8Array.from(L.walk);           // walk cost with dynamic blocks applied
  const dyn = new Uint8Array(n);                  // dynamic blocker count per cell
  const heightLevel = L.height ? Uint8Array.from(L.height) : new Uint8Array(n);
  const region = L.region ? Uint8Array.from(L.region) : new Uint8Array(n);
  // Sight blockers: trees, ruins and cliffs are the statically blocked cells.
  const sight = L.sight ? Uint8Array.from(L.sight) : base.map((v) => (v === 0 ? 1 : 0));
  const d3 = new Uint16Array(n);                  // chamfer distance x3, capped
  const clearance = new Uint8Array(n);
  const comp = new Int32Array(n);
  const compQueue = new Int32Array(n);
  let compVersion = -1;
  let dirty = [];

  const grid = {
    w, h, navCell, open, base, dyn, clearance, region, heightLevel, sight, version: 0,
    walkable(cx, cy, r = 0) {
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) return false;
      return clearance[cy * w + cx] >= (r > 0 ? needCells(r, navCell) : 1);
    },
    cost(cx, cy) {
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) return 0;
      return open[cy * w + cx];
    },
    toCell(x, z) { return [Math.floor(x / navCell), Math.floor(z / navCell)]; },
    toWorld(cx, cy) { return [(cx + 0.5) * navCell, (cy + 0.5) * navCell]; },
    need(r) { return needCells(r, navCell); },
    // rect: world {x0, z0, x1, z1} in tiles, or cells {cx0, cy0, cx1, cy1} (end exclusive).
    cellRect(rect) {
      if (rect.cx0 !== undefined) return clampRect(rect.cx0, rect.cy0, rect.cx1, rect.cy1);
      return clampRect(Math.floor(rect.x0 / navCell), Math.floor(rect.z0 / navCell), Math.ceil(rect.x1 / navCell), Math.ceil(rect.z1 / navCell));
    },
    // Block a rectangle (summoned wall, structure). Returns the cell rect for unblock().
    block(rect) {
      const r = grid.cellRect(rect);
      let changed = false;
      for (let y = r.cy0; y < r.cy1; y++) for (let x = r.cx0; x < r.cx1; x++) {
        const i = y * w + x;
        if (dyn[i] < 255) dyn[i]++;
        if (dyn[i] === 1 && open[i] !== 0) { open[i] = 0; changed = true; }
      }
      if (changed) touch(r);
      return r;
    },
    unblock(rect) {
      const r = grid.cellRect(rect);
      let changed = false;
      for (let y = r.cy0; y < r.cy1; y++) for (let x = r.cx0; x < r.cx1; x++) {
        const i = y * w + x;
        if (dyn[i] === 0) continue;
        dyn[i]--;
        if (dyn[i] === 0 && open[i] !== base[i]) { open[i] = base[i]; changed = true; }
      }
      if (changed) touch(r);
      return r;
    },
    // Changed cell rects since the last call (for flow field refresh).
    takeDirty() { const d = dirty; dirty = []; return d; },
    // Connected parts for radius 0 (8 neighbours, no corner cutting). 0 = blocked. Rebuilt lazily.
    component() {
      if (compVersion !== grid.version) { labelComponents(); compVersion = grid.version; }
      return comp;
    },
    rebuildClearance() { chamfer(0, 0, w, h); },
  };

  function clampRect(cx0, cy0, cx1, cy1) {
    return { cx0: Math.max(0, cx0), cy0: Math.max(0, cy0), cx1: Math.min(w, cx1), cy1: Math.min(h, cy1) };
  }

  function touch(r) {
    // Only cells within CLEAR_CAP of the rect can change clearance.
    const m = CLEAR_CAP + 1;
    chamfer(Math.max(0, r.cx0 - m), Math.max(0, r.cy0 - m), Math.min(w, r.cx1 + m), Math.min(h, r.cy1 + m));
    grid.version++;
    dirty.push({ cx0: r.cx0, cy0: r.cy0, cx1: r.cx1, cy1: r.cy1 });
  }

  // Outside the map reads as blocked (0). Outside the window reads the stored value.
  function at(x, y) { return x < 0 || y < 0 || x >= w || y >= h ? 0 : d3[y * w + x]; }

  // Two-pass chamfer over the window [x0, x1) x [y0, y1).
  function chamfer(x0, y0, x1, y1) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d3[y * w + x] = open[y * w + x] === 0 ? 0 : INF16;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * w + x;
      let v = d3[i];
      if (v === 0) continue;
      v = Math.min(v, at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4);
      d3[i] = v > CAP3 ? CAP3 : v;
    }
    for (let y = y1 - 1; y >= y0; y--) for (let x = x1 - 1; x >= x0; x--) {
      const i = y * w + x;
      let v = d3[i];
      if (v === 0) continue;
      v = Math.min(v, at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4);
      d3[i] = v > CAP3 ? CAP3 : v;
      clearance[i] = (d3[i] / 3) | 0;
    }
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (d3[y * w + x] === 0) clearance[y * w + x] = 0;
  }

  function labelComponents() {
    comp.fill(0);
    let label = 0;
    for (let s = 0; s < n; s++) {
      if (comp[s] !== 0 || open[s] === 0) continue;
      label++;
      let head = 0, tail = 0;
      compQueue[tail++] = s; comp[s] = label;
      while (head < tail) {
        const i = compQueue[head++], x = i % w, y = (i / w) | 0;
        for (let k = 0; k < 8; k++) {
          const nx = x + DX[k], ny = y + DY[k];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (open[j] === 0 || comp[j] !== 0) continue;
          if (k >= 4 && (open[y * w + nx] === 0 || open[ny * w + x] === 0)) continue;
          comp[j] = label; compQueue[tail++] = j;
        }
      }
    }
  }

  chamfer(0, 0, w, h);
  return grid;
}

// Nearest cell to (cx, cy) within maxR cells that passes test(i). Ring by ring, nearest by distance.
export function nearestCell(grid, cx, cy, maxR, test) {
  const { w, h } = grid;
  if (cx >= 0 && cy >= 0 && cx < w && cy < h && test(cy * w + cx)) return cy * w + cx;
  for (let r = 1; r <= maxR; r++) {
    let best = -1, bestD = Infinity;
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r) continue;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = y * w + x, d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d < bestD && test(i)) { best = i; bestD = d; }
    }
    if (best >= 0) return best;
  }
  return -1;
}
