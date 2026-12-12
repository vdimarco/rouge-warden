// Level files: parse, validate, instantiate. Format: ARCHITECTURE 2.7, research/engine.md 15.
//
// { format: 'hollow-crown-map', version: 1, id, size: [128, 128], navCell: 0.5,
//   layers: { height, material, walk, region, brush },   // 'rle:<base64>' or plain arrays
//   palette, sun, lanes: [{ id, points: [[x, z], ...], width }], bases: [{ team, at: [x, z] }],
//   entities: [{ prefab, team, at: [x, z], yaw }], lights: [{ at: [x, y, z], color, radius, flicker }],
//   props: [{ recipe, at: [x, z], yaw, scale, seed }], zones: [{ id, kind, poly | at + radius }] }
//
// Every layer has one byte per nav cell (size / navCell squared, row by row, north to south).
// walk: 0 blocked, 1..255 move cost. height: levels of 0.5 tile. region: place id. brush: 1 in brush.
// Lane points run from team 0's base to team 1's base. Positions are in tiles (world x, z).
import { CONFIG } from '../core/index.js';
import { createNavGrid, nearestCell, buildLaneField, laneDistanceField, DX, DY } from '../nav/index.js';
import { unrle } from './rle.js';

export const FORMAT = 'hollow-crown-map';
export const VERSION = 1;
export const LAYERS = ['height', 'material', 'walk', 'region', 'brush'];
const LISTS = ['lanes', 'bases', 'entities', 'lights', 'props', 'zones'];
const KNOWN = new Set(['format', 'version', 'id', 'size', 'navCell', 'layers', 'palette', 'sun', ...LISTS]);

export function parseLevel(json) {
  if (json.format !== FORMAT) throw new Error(`level: format must be '${FORMAT}', got '${json.format}'`);
  if (json.version !== VERSION) throw new Error(`level: version ${json.version} is not supported (want ${VERSION})`);
  const size = json.size ?? [CONFIG.map.w, CONFIG.map.h];
  const navCell = json.navCell ?? CONFIG.navCell;
  const w = Math.round(size[0] / navCell), h = Math.round(size[1] / navCell);
  const layers = {};
  for (const k of LAYERS) {
    const src = json.layers?.[k];
    if (src === undefined) {
      if (k === 'walk') throw new Error('level: walk layer missing');
      layers[k] = new Uint8Array(w * h);
    } else if (typeof src === 'string') {
      if (!src.startsWith('rle:')) throw new Error(`level: layer ${k} must start with 'rle:'`);
      layers[k] = unrle(src.slice(4), w * h);
    } else {
      if (src.length !== w * h) throw new Error(`level: layer ${k} has ${src.length} cells, want ${w * h}`);
      layers[k] = Uint8Array.from(src);
    }
  }
  const level = { format: FORMAT, version: VERSION, id: json.id ?? 'level', size: [size[0], size[1]], navCell, w, h, layers };
  if (json.palette !== undefined) level.palette = json.palette;
  if (json.sun !== undefined) level.sun = clone(json.sun);
  for (const k of LISTS) level[k] = clone(json[k] ?? []);
  // Unknown top-level keys pass through untouched.
  for (const k of Object.keys(json)) if (!KNOWN.has(k)) level[k] = clone(json[k]);
  return level;
}

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

// Problems as plain sentences; [] means the level is good.
export function validate(level, opts = {}) {
  const errors = [];
  const { w, h, navCell, layers } = level;
  for (const k of LAYERS) if (!layers[k] || layers[k].length !== w * h) errors.push(`layer ${k} must have ${w * h} cells`);
  if (errors.length) return errors;
  const grid = createNavGrid(level);
  const comp = grid.component();
  const open = grid.open;
  const cellOf = (at) => [Math.floor(at[0] / navCell), Math.floor(at[1] / navCell)];

  // Bases.
  const bases = level.bases ?? [];
  const baseCell = [];
  for (const team of [0, 1]) {
    const b = bases.find((x) => x.team === team);
    if (!b) { errors.push(`needs a base for team ${team}`); continue; }
    const [cx, cy] = cellOf(b.at);
    const c = nearestCell(grid, cx, cy, 16, (i) => open[i] > 0);
    if (c < 0) errors.push(`base of team ${team} at (${b.at}) has no walkable ground near it`);
    else baseCell[team] = c;
  }

  // Every walkable cell reachable from both bases.
  if (baseCell[0] !== undefined && baseCell[1] !== undefined) {
    const c0 = comp[baseCell[0]], c1 = comp[baseCell[1]];
    if (c0 !== c1) errors.push('the two bases are not connected');
    for (const [team, c] of [[0, c0], [1, c1]]) {
      let count = 0, first = -1;
      for (let i = 0; i < w * h; i++) if (open[i] > 0 && comp[i] !== c) { count++; if (first < 0) first = i; }
      if (count) {
        const fx = first % w, fy = (first / w) | 0;
        errors.push(`unreachable: ${count} walkable cells cannot be reached from the base of team ${team} (first at cell ${fx},${fy}, tile ${(fx * navCell).toFixed(1)},${(fy * navCell).toFixed(1)})`);
      }
      if (c0 === c1) break; // same part: one report covers both bases
    }
  }

  // Lanes: end near each base, and connected inside their own band.
  const reach = opts.baseReach ?? 20;
  const dist = new Float32Array(w * h), seen = new Uint8Array(w * h), queue = new Int32Array(w * h);
  for (const lane of level.lanes ?? []) {
    const p = lane.points;
    if (!p || p.length < 2) { errors.push(`lane ${lane.id} needs at least two points`); continue; }
    const b0 = bases.find((x) => x.team === 0), b1 = bases.find((x) => x.team === 1);
    const near = (a, b) => b && Math.hypot(a[0] - b.at[0], a[1] - b.at[1]) <= reach;
    if (!near(p[0], b0) || !near(p[p.length - 1], b1)) errors.push(`lane ${lane.id} does not run from the team 0 base to the team 1 base`);
    const half = (lane.width ?? 8) / 2;
    laneDistanceField(grid, p, dist);
    const inBand = (i) => open[i] > 0 && dist[i] <= half;
    const [sx, sy] = cellOf(p[0]), [ex, ey] = cellOf(p[p.length - 1]);
    const s = nearestCell(grid, sx, sy, 8, inBand), e = nearestCell(grid, ex, ey, 8, inBand);
    if (s < 0 || e < 0) { errors.push(`lane ${lane.id} is disconnected: an end has no walkable ground`); continue; }
    seen.fill(0);
    let head = 0, tail = 0;
    queue[tail++] = s; seen[s] = 1;
    while (head < tail && !seen[e]) {
      const i = queue[head++], x = i % w, y = (i / w) | 0;
      for (let k = 0; k < 8; k++) {
        const nx = x + DX[k], ny = y + DY[k];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (seen[j] || !inBand(j)) continue;
        if (k >= 4 && (open[y * w + nx] === 0 || open[ny * w + x] === 0)) continue;
        seen[j] = 1; queue[tail++] = j;
      }
    }
    if (!seen[e]) {
      // Report where the walk from the start stopped: the reached band cell nearest the far end.
      let best = s, bd = Infinity;
      for (let k = 0; k < tail; k++) { const i = queue[k], d = Math.hypot(i % w - ex, ((i / w) | 0) - ey); if (d < bd) { bd = d; best = i; } }
      errors.push(`lane ${lane.id} is disconnected: its band is cut near tile ${((best % w) * navCell).toFixed(1)},${(((best / w) | 0) * navCell).toFixed(1)}`);
    }
  }

  // Prefabs stand on walkable cells.
  for (const e of level.entities ?? []) {
    const [cx, cy] = cellOf(e.at);
    if (cx < 0 || cy < 0 || cx >= w || cy >= h) errors.push(`prefab ${e.prefab} at (${e.at}) is outside the map`);
    else if (open[cy * w + cx] === 0) errors.push(`prefab ${e.prefab} at (${e.at}) is on a blocked cell`);
  }

  // Lights per world tile under the renderer's cap.
  const cap = opts.lightsPerTile ?? CONFIG.lightsPerTile;
  const tw = level.size[0], th = level.size[1];
  const count = new Uint16Array(tw * th);
  for (const l of level.lights ?? []) {
    const lx = l.at[0], lz = l.at.length > 2 ? l.at[2] : l.at[1], r = l.radius ?? 0;
    for (let ty = Math.max(0, Math.floor(lz - r)); ty <= Math.min(th - 1, Math.floor(lz + r)); ty++)
      for (let tx = Math.max(0, Math.floor(lx - r)); tx <= Math.min(tw - 1, Math.floor(lx + r)); tx++) {
        const dx = Math.max(tx - lx, 0, lx - tx - 1), dz = Math.max(ty - lz, 0, lz - ty - 1);
        if (dx * dx + dz * dz <= r * r) count[ty * tw + tx]++;
      }
  }
  let over = 0, worst = 0, at = -1;
  for (let i = 0; i < count.length; i++) if (count[i] > cap) { over++; if (count[i] > worst) { worst = count[i]; at = i; } }
  if (over) errors.push(`too many lights: ${over} tiles have more than ${cap} lights (worst ${worst} at tile ${at % tw},${(at / tw) | 0})`);

  return errors;
}

// Build the runtime pieces: nav grid with clearance, two flow fields per lane (one per team),
// and one hook call per entity, prop, light and zone. Prefab meaning lives in game content.
export function instantiate(level, hooks = {}) {
  const grid = createNavGrid(level);
  const fields = {};
  for (const lane of level.lanes ?? []) {
    const o = { halfWidth: (lane.width ?? 8) / 2 };
    fields[lane.id] = [buildLaneField(grid, lane.points, 0, o), buildLaneField(grid, lane.points, 1, o)];
  }
  for (const e of level.entities ?? []) hooks.entity?.(e, grid);
  for (const p of level.props ?? []) hooks.prop?.(p, grid);
  for (const l of level.lights ?? []) hooks.light?.(l, grid);
  for (const z of level.zones ?? []) hooks.zone?.(z, grid);
  return { level, grid, fields, lanes: level.lanes ?? [] };
}
