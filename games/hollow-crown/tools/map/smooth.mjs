// Smooth the wall round the spots where units waited in the R3 playtest (R4 P4F carry-over, M-STUCK).
// The playtest found units standing 15 to 22 s at (83.5, 114.5), (44.3, 13.5), (25.4, 98.5) and
// (31.1, 43.0): a notch in the wall at a jungle mouth, a wall stair next to the Crownscar gate, and the
// jagged entry of the Hollow Stair. Within RADIUS tiles of each spot (and of its mirror):
//   notches  a wall cell with at least 5 of its 8 neighbours open is opened (repeated, at most 3 passes),
//   stairs   then, once, a wall cell whose two orthogonal neighbours of an L and the diagonal between them
//            are open is opened (the inner corner of a half-tile stair), so the edge runs smoother.
// Never opened: cells within KEEP tiles of a prop (no unit walks through a trunk), cells in the margin,
// cells next to the body of a building (pockets.mjs fills those strips after this step), water, and a
// cell with an open neighbour of another region (no new way between places; the secret paths keep their
// 2-tile width).
// The walk value of an opened cell is 1; region, brush and material stay (they are paint).
// The result is point-symmetric round the map centre, as the map is.
//   smoothSpots(level, spots, props, bodies) -> cells opened. bodies: [{ at: [x, z], r }].
export const SPOTS = [[83.5, 114.5], [44.3, 13.5], [25.4, 98.5], [31.1, 43.0]];
export const RADIUS = 3, KEEP = 0.6, BODY_GAP = 2.2, MARGIN = 2;

export function smoothSpots(level, spots = SPOTS, props = [], bodies = [], o = {}) {
  const walk = level.layers.walk, mat = level.layers.material, w = level.w, h = level.h, s = level.navCell, N = w * h;
  const radius = o.radius ?? RADIUS, keep = o.keep ?? KEEP, WATER = o.water ?? 5;
  const all = [];
  for (const [x, z] of spots) { all.push([x, z]); all.push([w * s - x, h * s - z]); }
  const inBox = (cx, cz) => all.some(([x, z]) => Math.hypot((cx + 0.5) * s - x, (cz + 0.5) * s - z) <= radius);
  const nearProp = (x, z) => props.some((p) => (p.at[0] - x) ** 2 + (p.at[1] - z) ** 2 < keep * keep);
  const nearBody = (x, z) => bodies.some((b) => Math.hypot(b.at[0] - x, b.at[1] - z) < b.r + BODY_GAP);
  const allowed = (cx, cz) => {
    const x = (cx + 0.5) * s, z = (cz + 0.5) * s, mx = w * s - x, mz = h * s - z;
    if (x < MARGIN || z < MARGIN || x > w * s - MARGIN || z > h * s - MARGIN) return false;
    if (mat[cz * w + cx] === WATER || !sameRegion(cx, cz)) return false;
    return !nearProp(x, z) && !nearProp(mx, mz) && !nearBody(x, z) && !nearBody(mx, mz);
  };
  const open = (cx, cz) => cx >= 0 && cz >= 0 && cx < w && cz < h && walk[cz * w + cx] !== 0;
  const reg = level.layers.region;
  const sameRegion = (cx, cz) => {
    const r = reg[cz * w + cx];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if ((dx || dz) && open(cx + dx, cz + dz) && reg[(cz + dz) * w + cx + dx] !== r) return false;
    return true;
  };
  let n = 0;
  const apply = (list) => { for (const i of list) for (const j of [i, N - 1 - i]) if (walk[j] === 0) { walk[j] = 1; n++; } return list.length; };
  for (let pass = 0; pass < 3; pass++) {
    const list = [];
    for (let cz = 0; cz < h; cz++) for (let cx = 0; cx < w; cx++) {
      if (walk[cz * w + cx] !== 0 || !inBox(cx, cz) || !allowed(cx, cz)) continue;
      let k = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if ((dx || dz) && open(cx + dx, cz + dz)) k++;
      if (k >= 5) list.push(cz * w + cx);
    }
    if (!apply(list)) break;
  }
  const list = [];
  for (let cz = 0; cz < h; cz++) for (let cx = 0; cx < w; cx++) {
    if (walk[cz * w + cx] !== 0 || !inBox(cx, cz) || !allowed(cx, cz)) continue;
    for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (open(cx + dx, cz) && open(cx, cz + dz) && open(cx + dx, cz + dz)) { list.push(cz * w + cx); break; }
  }
  apply(list);
  return n;
}
