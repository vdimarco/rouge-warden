// A small stand-in three-lane level for engine tests and testbeds, built from code.
// Not the real map (G1 builds Ardenmere). Layout after BIBLE 8.1: 128 x 128 tiles, team 0 base in
// the south-west, team 1 in the north-east, three lanes, a river from the north-west corner to the
// south-east corner, jungle of tree clumps between, and camps in clearings.
// Sample ids: material 0 ground, 1 lane, 2 water, 3 base stone, 4 trees.
// region 1 base 0, 2 base 1, 3 west/north lane, 4 middle lane, 5 south/east lane, 6 river, 7 jungle.
import { createRng, CONFIG } from '../core/index.js';
import { polylineDistance, DX, DY } from '../nav/index.js';

export function makeSampleLevel(opts = {}) {
  const size = 128, navCell = CONFIG.navCell, w = size / navCell, h = w, n = w * h;
  const rng = createRng(opts.seed ?? 1).stream('sample-level');
  const L = { height: new Uint8Array(n), material: new Uint8Array(n), walk: new Uint8Array(n), region: new Uint8Array(n), brush: new Uint8Array(n) };
  const lanes = [
    { id: 'causeway', width: 8, points: [[12, 104], [9, 64], [9, 9], [64, 9], [104, 12]] },
    { id: 'crownscar', width: 8, points: [[22, 106], [64, 64], [106, 22]] },
    { id: 'reedmarch', width: 8, points: [[24, 116], [64, 119], [119, 119], [119, 64], [116, 24]] },
  ];
  const bases = [{ team: 0, at: [14, 114] }, { team: 1, at: [114, 14] }];
  const river = [[0, 0], [36, 36], [64, 64], [92, 92], [128, 128]];
  const camps = [[24, 48], [80, 104], [58, 98], [34, 72]].flatMap((p) => [p, [size - p[0], size - p[1]]]);

  // Paint each cell from its world centre.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, wx = (x + 0.5) * navCell, wz = (y + 0.5) * navCell;
    if (wx < 3 || wz < 3 || wx > size - 3 || wz > size - 3) continue; // cliffs round the edge
    L.walk[i] = 1; L.region[i] = 7;
    const dr = polylineDistance(river, wx, wz);
    if (dr <= 3) { L.material[i] = 2; L.region[i] = 6; }
    lanes.forEach((lane, k) => { if (polylineDistance(lane.points, wx, wz) <= lane.width / 2) { L.material[i] = 1; L.region[i] = 3 + k; } });
    bases.forEach((b, t) => {
      if (Math.hypot(wx - b.at[0], wz - b.at[1]) <= 13) { L.material[i] = 3; L.region[i] = 1 + t; L.height[i] = 4; }
    });
  }
  // Tree clumps in the jungle, away from lanes, river, bases and camps.
  const props = [];
  for (let k = 0; k < 150; k++) {
    const cx = rng.range(6, size - 6), cz = rng.range(6, size - 6), r = rng.range(1.5, 4);
    const clear = (p, d) => Math.hypot(cx - p[0], cz - p[1]) < d + r;
    if (lanes.some((l) => polylineDistance(l.points, cx, cz) < l.width / 2 + r + 1)) continue;
    if (polylineDistance(river, cx, cz) < 3 + r + 1 || bases.some((b) => clear(b.at, 14)) || camps.some((c) => clear(c, 4))) continue;
    props.push({ recipe: 'pine', at: [round(cx), round(cz)], yaw: round(rng.range(0, 6.28)), scale: round(rng.range(0.8, 1.2)), seed: k });
    const R = Math.ceil(r / navCell);
    const ccx = Math.floor(cx / navCell), ccy = Math.floor(cz / navCell);
    for (let y = ccy - R; y <= ccy + R; y++) for (let x = ccx - R; x <= ccx + R; x++) {
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      if (Math.hypot((x + 0.5) * navCell - cx, (y + 0.5) * navCell - cz) <= r) { const i = y * w + x; L.walk[i] = 0; L.material[i] = 4; }
    }
  }
  // Brush pockets beside the lanes.
  for (let k = 0; k < 40; k++) {
    const cx = rng.range(6, size - 6), cz = rng.range(6, size - 6);
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      const i = (Math.floor(cz / navCell) + y) * w + Math.floor(cx / navCell) + x;
      if (i >= 0 && i < n && L.walk[i] && L.region[i] === 7 && x * x + y * y <= 16) L.brush[i] = 1;
    }
  }
  // Close any pocket the clumps cut off, so every walkable cell is reachable.
  const seen = new Uint8Array(n), q = new Int32Array(n);
  const s0 = Math.floor(bases[0].at[1] / navCell) * w + Math.floor(bases[0].at[0] / navCell);
  let head = 0, tail = 0;
  q[tail++] = s0; seen[s0] = 1;
  while (head < tail) {
    const i = q[head++], x = i % w, y = (i / w) | 0;
    for (let k = 0; k < 8; k++) {
      const nx = x + DX[k], ny = y + DY[k], j = ny * w + nx;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[j] || !L.walk[j]) continue;
      if (k >= 4 && (!L.walk[y * w + nx] || !L.walk[ny * w + x])) continue;
      seen[j] = 1; q[tail++] = j;
    }
  }
  for (let i = 0; i < n; i++) if (L.walk[i] && !seen[i]) { L.walk[i] = 0; L.material[i] = 4; }

  // Structures and camps (prefab names are placeholders for game content).
  const entities = [];
  const along = (pts, t) => pointAlong(pts, t).map(round);
  bases.forEach((b) => entities.push({ prefab: 'crownstone', team: b.team, at: b.at.slice(), yaw: 0 }));
  for (const lane of lanes) {
    for (const [t, prefab] of [[0.3, 'watch'], [0.18, 'keep'], [0.06, 'gate']]) {
      entities.push({ prefab, team: 0, at: along(lane.points, t), yaw: 0 });
      entities.push({ prefab, team: 1, at: along(lane.points, 1 - t), yaw: 0 });
    }
  }
  const campKinds = ['camp_small', 'camp_small', 'camp_medium', 'camp_large'];
  camps.forEach((c, k) => entities.push({ prefab: campKinds[k >> 1], team: -1, at: c.slice(), yaw: 0 }));
  entities.push({ prefab: 'boss_lair', team: -1, at: [36, 36], yaw: 0 });
  const lights = [];
  for (const lane of lanes) for (let t = 0.1; t < 0.95; t += 0.12) { const p = along(lane.points, t); lights.push({ at: [p[0], 1.5, p[1]], color: '#ffb060', radius: 5, flicker: 0.2 }); }
  const zones = [
    { id: 'river', kind: 'water', poly: river.map((p) => p.slice()) },
    { id: 'fountain-0', kind: 'fountain', at: [6, 122], radius: 4 },
    { id: 'fountain-1', kind: 'fountain', at: [122, 6], radius: 4 },
    { id: 'lair', kind: 'lair', at: [36, 36], radius: 5 },
  ];
  return {
    format: 'hollow-crown-map', version: 1, id: 'sample', size: [size, size], navCell, w, h, layers: L,
    palette: 'sample', sun: { dir: [-0.4, -1, -0.3], color: '#ffd9a0' },
    lanes, bases, entities, lights, props, zones,
  };
}

const round = (v) => Math.round(v * 100) / 100;

function pointAlong(pts, t) {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  let d = t * total;
  for (let i = 1; i < pts.length; i++) {
    const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (d <= L) { const k = d / L; return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k]; }
    d -= L;
  }
  return pts[pts.length - 1].slice();
}
