// Widen the narrow jungle ways by one walk cell on each side (P3D fix round, M-STUCK).
// The diagonal way from the top lane at (44, 12) down to (46, 21), and its mirror from (84, 116) up
// to (82, 107), are 4 tiles of walk cells in a stair of half-tile steps. For a creep or hero centre
// that leaves 2.5 tiles, so two units could not pass, and a unit sliding along the stair caught on
// each step. bot.mjs kept finding units standing there (hotspots (44.5, 13.5) and (83.5, 113.5)).
// This opens each closed cell inside the box that touches an open cell (one growth step), except
// cells within KEEP tiles of a prop that stands there (a pine, a boulder, a ruin), so no unit walks
// through a trunk. The result is point-symmetric round the map centre, as the map is.
//   widenWays(level, boxes, props) -> cells opened. level: parsed level (layers.walk, w, h,
//   navCell). boxes: [[x0, z0, x1, z1], ...] in tiles. props: [{ at: [x, z] }].
// Run: node games/hollow-crown/tools/nav/widen.mjs [--check]  (patches ardenmere.json in place)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const KEEP = 0.6; // tiles from a prop's centre that stay closed
// The two narrow ways (map half 1; the tool adds the mirror).
export const WAYS = [[40, 12.5, 48, 21]];

export function widenWays(level, boxes = WAYS, props = [], keep = KEEP) {
  const walk = level.layers.walk, w = level.w, h = level.h, s = level.navCell;
  const all = [];
  for (const [x0, z0, x1, z1] of boxes) {
    all.push([x0, z0, x1, z1]);
    all.push([w * s - x1, h * s - z1, w * s - x0, h * s - z0]);
  }
  const near = (x, z) => props.some((p) => (p.at[0] - x) ** 2 + (p.at[1] - z) ** 2 < keep * keep);
  const open = [];
  for (const [x0, z0, x1, z1] of all) {
    for (let cz = Math.ceil(z0 / s); cz < Math.floor(z1 / s); cz++) {
      for (let cx = Math.ceil(x0 / s); cx < Math.floor(x1 / s); cx++) {
        const i = cz * w + cx;
        if (walk[i] !== 0) continue;
        const touches = (cx > 0 && walk[i - 1] !== 0) || (cx < w - 1 && walk[i + 1] !== 0) ||
          (cz > 0 && walk[i - w] !== 0) || (cz < h - 1 && walk[i + w] !== 0);
        if (!touches) continue;
        if (near((cx + 0.5) * s, (cz + 0.5) * s) || near((w - cx - 0.5) * s, (h - cz - 0.5) * s)) continue;
        open.push(i, w * h - 1 - i); // point mirror: cell (x, z) <-> (w-1-x, h-1-z)
      }
    }
  }
  let n = 0;
  for (const i of open) if (walk[i] === 0) { walk[i] = 1; n++; }
  return n;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const R = new URL('../../../../public/hollow-crown/', import.meta.url);
  const { parseLevel, encodeLevel } = await import(new URL('engine/level/index.js', R));
  const file = new URL('game/content/map/ardenmere.json', R);
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  const level = parseLevel(json);
  const n = widenWays(level, WAYS, json.props || []);
  console.log(`widen: ${n} cells opened`);
  if (n && !process.argv.includes('--check')) {
    const out = encodeLevel(level);
    fs.writeFileSync(file, JSON.stringify({ ...json, layers: out.layers }));
    console.log('wrote ' + fileURLToPath(file));
  }
}
