// A charm is a tiny solid pickup. Both renderers follow the same throw,
// catch and release, including when a player scrubs the trip backwards.
import { lakeCharms } from './lake-charms.js';
import { cityCharms } from './city-charms.js';
import { labCharms } from './lab-charms.js';

export const designs = { ...lakeCharms, ...cityCharms, ...labCharms };
export const paint = {
  k: 0x191636,
  n: 0x37306a,
  s: 0x7182ac,
  l: 0xb8d6eb,
  w: 0xfffdec,
  y: 0xffdf43,
  h: 0xfff898,
  o: 0xff872d,
  b: 0xab4829,
  d: 0x83213b,
  r: 0xf63642,
  p: 0xff77ab,
  v: 0xae60ef,
  u: 0x364bea,
  a: 0x159eff,
  c: 0x68fff6,
  t: 0x06828a,
  g: 0x20c672,
  m: 0xabf642,
};
const cache = new Map();
export function pixels(id) {
  if (cache.has(id)) return cache.get(id);
  const rows = (designs[id] || designs.lab)
    .trim()
    .split('\n')
    .map((s) => s.trim());
  const w = rows[0].length + 4,
    h = rows.length + 4;
  const grid = Array.from({ length: h }, () => Array(w).fill(null));
  // Add a dark outline and a thinner glint behind it so the same icon
  // reads against sunny beaches, neon signs and deep space.
  for (let ring = 2; ring >= 0; ring--) {
    for (const [y, row] of rows.entries())
      for (let x = 0; x < row.length; x++) {
        if (row[x] === '.') continue;
        const color = ring === 2 ? 0xfff3b7 : ring ? paint.k : paint[row[x]];
        for (let i = -ring; i <= ring; i++)
          for (let j = -ring + Math.abs(i); j <= ring - Math.abs(i); j++)
            grid[y + 2 + i][x + 2 + j] = { color, ring };
      }
  }
  cache.set(id, grid);
  return grid;
}

const { sin, cos, PI, min, max } = Math;
function ease(a, b, t) {
  const x = max(0, min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}
export const exchange = 0.405;
export function handoff(plan, t) {
  const first = t < exchange;
  const id = first ? plan.from : plan.to;
  const vehicle = first ? plan.vehicle : plan.arrive;
  const change = plan.vehicle === plan.arrive ? 1 : ease(0, 0.06, Math.abs(t - exchange));
  const ripple = ease(0.34, 0.555, t);
  const u = first ? (t - 0.088) / (exchange - 0.088) : (t - exchange) / 0.306;
  const rise = ease(0, 0.32, u),
    fall = ease(0.71, 1, u);
  const size = rise * (1 - fall);
  const flare = (t - exchange + 0.036) / 0.16;
  const a = sin(PI * u) * plan.sign * (first ? 1 : -1);
  const x = a * (0.11 + 0.057 * cos(6 * u + plan.phase));
  const y = 0.55 - size * (0.263 + 0.021 * sin(6 * u)) - (first ? (1 - rise) * 0.09 : fall * 0.08);
  return {
    id,
    vehicle,
    first,
    change,
    ripple,
    x,
    y,
    size,
    tilt: -0.12 * a + 0.045 * cos(plan.phase + 18 * u),
    yaw: plan.sign * (0.47 * cos(7 * u) + 1.27 * (1 - rise + fall)),
    flare,
    sparkle: ease(0, 0.15, flare) * (1 - ease(0.15, 1, flare)),
  };
}

export function charmGeometry(T, id) {
  const grid = pixels(id);
  const w = grid[0].length,
    h = grid.length;
  const positions = [],
    rgb = [],
    index = [];
  const color = new T.Color();
  function face(a, b, c, d, light) {
    const i = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d);
    for (let j = 0; j < 4; j++) rgb.push(color.r * light, color.g * light, color.b * light);
    index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const front = (p) => (p ? 1.45 - p.ring * 0.44 : -1);
  for (const [j, row] of grid.entries()) {
    for (const [i, cell] of row.entries()) {
      if (!cell) continue;
      const x = i - w / 2,
        y = h / 2 - j,
        z = front(cell);
      color.setHex(cell.color);
      const corners = [
        [x, y, z],
        [x + 1, y, z],
        [x + 1, y - 1, z],
        [x, y - 1, z],
      ];
      face(...corners, 1);
      const neighbors = [grid[j - 1]?.[i], row[i + 1], grid[j + 1]?.[i], row[i - 1]];
      for (let k = 0; k < 4; k++) {
        const back = front(neighbors[k]);
        if (z <= back) continue;
        const a = corners[k],
          b = corners[(k + 1) % 4];
        face(a, b, [b[0], b[1], back], [a[0], a[1], back], [1.2, 0.42, 0.28, 0.78][k]);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  geometry.setIndex(index);
  const unit = 1 / max(w, h);
  return geometry.scale(unit, unit, unit);
}

// The lightweight renderer bakes each motif once at its native resolution.
export function drawCharms() {
  const tiles = new Map();
  return (ctx, state, half, accent) => {
    const { id, size, tilt, yaw, x, y, flare } = state;
    if (size > 0) {
      if (!tiles.has(id)) {
        const grid = pixels(id);
        const tile = document.createElement('canvas');
        tile.width = grid[0].length;
        tile.height = grid.length;
        const pen = tile.getContext('2d');
        grid.forEach((row, j) =>
          row.forEach((p, i) => {
            if (!p) return;
            pen.fillStyle = '#' + p.color.toString(16).padStart(6, '0');
            pen.fillRect(i, j, 1, 1);
          }),
        );
        tiles.set(id, tile);
      }
      const tile = tiles.get(id);
      const k = (size * min(115, half * 0.37)) / max(tile.width, tile.height);
      ctx.save();
      ctx.translate(x * min(half, 350), (y - 0.5) * 700);
      ctx.rotate(tilt);
      ctx.scale(k * cos(yaw), k);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tile, -tile.width / 2, -tile.height / 2);
      ctx.restore();
    }
    if (flare > 0 && flare < 1) {
      for (let i = 0; i < 20; i++) {
        const a = i * 2.4,
          r = (0.08 + flare * (0.59 + (i % 3) * 0.11)) * min(half, 350);
        const k = state.sparkle * 9;
        ctx.fillStyle = i % 2 ? '#fffaaf' : accent;
        ctx.fillRect(r * cos(a), 55 + r * sin(a), k, k);
      }
    }
  };
}
