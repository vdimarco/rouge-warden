// Ardenmere as a render scene (package G1). Pure: runs in node and in the page, no GL.
// buildMapScene(level, { recipes, buildRecipe }) ->
//   { terrain: [{ id, mesh, bounds: [x0, z0, x1, z1] }],   chunk meshes, object id 1 (ground)
//     waters:  [{ id, mesh }],                               river planes (draw with dl.water)
//     props:   [{ recipe, mesh, objectId, instances: [{ xform, at, h }] }],  (P5C: plus 'lantern-well' and
//              'beacon-stone' at the objectives, objective: true; content/map/objective-props.js)
//     lights:  renderer lights { x, y, z, color, intensity, radius, steps, flicker, pulse, torch, seed, place },
//     placeMap: { w: 128, h: 128, cell: 1, data },          place index per tile (PLACE_IDS order)
//     heightAt(x, z) }                                      ground height (tiles) at a point
// toSceneView(scene) gives the createSceneView.load({ statics, waters, lights }) shape.
// The terrain is built at nav resolution (0.5 tile cells): one top per cell, corners averaged with
// neighbours up to one level (0.5 tiles) away (smooth ramps and river banks), vertical faces at bigger
// steps (the base plateau cliff), after engine/mesh/terrain.js. The river and fords sink below the bank
// for the eye only; the level height layer stays flat for vision.
// Cell colors come from the shared palette (BIBLE 10) by material: a dark, mid and light step per
// material. R1 fix (CR-style 1) laid grain strips per cell. R2 (GFX-ground, change 2): each cell is one
// quad again; its attr bytes carry the material's three steps, and the G-buffer shader paints the ground
// pattern (blades 1/8 tile wide and 8 texels tall, staggered, dark and mid marks in clumps, soft patches
// from world noise) from the world position (engine/render/shaders/gbuffer.glsl.js).
// R2 (GFX-ground, change 9): the river bank follows a smoothed water share of the level cells (see
// waterField), and bank cells are split 4 x 4 with a world-anchored jitter, so the waterline is a smooth
// curve with a 1 to 2 px ragged edge, not a half-tile staircase. Other water (bog pools) slopes by the
// count of water cells round the corner.
import { createBuilder } from '../../../engine/mesh/build.js';
import { MATERIALS as M } from '../../../engine/light/ramps.js';
import { PLACES, PLACE_INDEX, placeOfRegion } from '../places.js';
import { GROUND_TABLE } from '../../../engine/render/shaders/gbuffer.glsl.js';
import { OBJECTIVES } from '../objectives.js';
import { OBJECTIVE_RECIPES, objectiveProps } from './objective-props.js';

// Ramp of a cell for the G-buffer ground pattern: [material | 32 when the base is dark, 1 + dark, mid, light]
// as indices in GROUND_TABLE.
const GROUND_INDEX = new Map(GROUND_TABLE.map((c, i) => [c, i]));
function rampAttr(m, steps, baseDark) {
  const ix = steps.map((c) => GROUND_INDEX.get(c));
  if (ix.some((i) => i === undefined)) throw new Error('ground color not in GROUND_TABLE: ' + steps.join(' '));
  return [m | (baseDark ? 32 : 0), ix[0] + 1, ix[1], ix[2]];
}

// Crack glow lights (F7): in the seam of their glow-crack prop, in the seam's magenta, at half the level's strength.
// Fix round (critic of 580d6f6c): reach 0.3 of the level radius, so the pool lies under the stones; at full reach it
// was still a flat lavender disc on the grass (#b07aff 14.9% of a crop by day).
const CRACK = { y: 0.3, reach: 0.3, intensity: 0.5, color: '#ff7ad8' };
const LAVA_DEPTH = -0.15, STEP = 0.5;
// Per place: material -> [dark, mid, light] (hex, all in the shared palette). `*` is the fallback.
const GRASS = ['#2d5837', '#406d48', '#86b641'], FLOOR = ['#21372c', '#2d5837', '#4f8a48'], RIVER_BED = ['#0d182c', '#1f3a5a', '#2f6a8a'];
const ROAD = ['#352f41', '#5d605c', '#979779'], PAVING = ['#241c34', '#48464c', '#5d605c'], GREY = ['#48464c', '#5d605c', '#979779'];
const TERRAIN = {
  // R2b: the Kilnreach moss edge (build-map) lifts to green under the Hearthstone pool, not orange. G6: its dark step
  // is dark green, not navy #192737 (navy blade strokes read as noise on the grass; the locked base ref is green).
  // G6 ground pass: the same ramp as FLOOR, topped with #4f8a48, so fewer lit cells snap to lime #86b641/#9cca43
  // in Day, and Night keeps its blade marks (a #2d5837 top made the base grass one flat plane at night).
  kilnreach: { [M.clay]: ['#2b1d1a', '#3a2a20', '#5a2e22'], [M.brick]: ['#5a2e22', '#7a1f24', '#9c4a2f'], [M.stone]: PAVING, [M.moss]: ['#21372c', '#2d5837', '#4f8a48'], [M.foliage]: FLOOR, '*': ['#2b1d1a', '#3a2a20', '#5a2e22'] },
  mossvault: { [M.moss]: ['#21372c', '#2d5837', '#4f8a48'], [M.wood]: ['#2b1d1a', '#3a2a20', '#6a4a30'], '*': FLOOR },
  'old-causeway': { [M.stone]: GREY, [M.ground]: ['#2d5837', '#406d48', '#8f9a4e'], [M.water]: RIVER_BED, '*': ['#2d5837', '#406d48', '#8f9a4e'] },
  crownscar: { [M.glass]: ROAD, [M.stone]: PAVING, [M.ground]: GRASS, '*': FLOOR },
  reedmarch: { [M.moss]: ['#21372c', '#2d5837', '#4f8a48'], [M.wood]: ['#3a2a20', '#6a4a30', '#9c4a2f'], [M.foliage]: FLOOR, [M.water]: RIVER_BED, '*': FLOOR },
  silverrun: { [M.water]: RIVER_BED, [M.stone]: PAVING, '*': GRASS },
  crownfall: { [M.stone]: ROAD, [M.glass]: ['#151c33', '#241c34', '#3c2a5a'], [M.water]: RIVER_BED, [M.ground]: GRASS, '*': FLOOR },
  'ashfern-wood': { [M.ground]: ['#3a2a20', '#6a4a30', '#9c4a2f'], [M.foliage]: ['#2b1d1a', '#3a2a20', '#6a4a30'], '*': ['#2b1d1a', '#3a2a20', '#6a4a30'] },
  'kilnmoor-ruins': { [M.ground]: ['#2b1d1a', '#3a2a20', '#6a4a30'], [M.brick]: ['#5a2e22', '#7a1f24', '#9c4a2f'], [M.foliage]: FLOOR, '*': FLOOR },
  'glowcap-hollow': { [M.moss]: ['#241c34', '#3c2a5a', '#6a4a9a'], [M.foliage]: ['#151c33', '#241c34', '#3c2a5a'], '*': ['#151c33', '#241c34', '#3c2a5a'] },
  shardfen: { [M.moss]: ['#192737', '#284157', '#3d818c'], [M.foliage]: ['#0d182c', '#192737', '#284157'], [M.water]: ['#0d182c', '#1f3a5a', '#3d818c'], '*': ['#0d182c', '#192737', '#284157'] },
  'cinder-hollow': { [M.glass]: ['#151c33', '#2b1d1a', '#352f41'], [M.lava]: ['#9c4a2f', '#ff6a1f', '#ffb347'], [M.stone]: ['#2b1d1a', '#3a2a20', '#5a2e22'], [M.water]: RIVER_BED, '*': ['#2b1d1a', '#3a2a20', '#5a2e22'] },
  'wellstone-ford': { [M.stone]: GREY, [M.water]: RIVER_BED, [M.ground]: GRASS, '*': GRASS },
};
const RIVER_PTS = [[-2, -2], [20, 22], [36, 36], [50, 48], [64, 64], [78, 80], [92, 92], [108, 106], [130, 130]], RIVER_HALF = 3.5;
const PROP_ID0 = 11, PROP_IDS = 129; // statics use 1 to 139 (game/view/scene.js); props cycle 11..139

function hash2(x, z, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Spread a ramp over its neighbouring half-tiles. A one-cell tread between
// rises otherwise leaves a repeated flat spot in the middle of the path.
// Larger differences are real cliffs and contribute no smoothing.
function cellHeights(level) {
  const { w, h, layers } = level, L = layers.height, out = new Float32Array(w * h);
  const slope = (d) => Math.abs(d) === 1 ? d : 0;
  for (let i = 0; i < w * h; i++) {
    const y = L[i];
    const dz = (i >= w ? slope(L[i - w] - y) : 0) + (i + w < L.length ? slope(L[i + w] - y) : 0);
    const dx = (i % w ? slope(L[i - 1] - y) : 0) + ((i + 1) % w ? slope(L[i + 1] - y) : 0);
    out[i] = STEP * (y + (dx + dz) / 5) + (layers.material[i] === M.lava ? LAVA_DEPTH : 0);
  }
  return out;
}

// River bed height at a corner from its distance d to the river line (tiles): ground beyond the bank,
// a short slope to the waterline (y -0.25 is the water plane), then down to about -2.2 in the middle.
function riverBed(d, j) {
  const t = RIVER_HALF - d + j;
  if (t < -0.8) return 0;
  if (t < 0) return -0.3 * (t + 0.8) / 0.8;
  return -0.3 - Math.min(1.9, t * 0.6);
}
// R2 (GFX-ground, change 9): the river bank follows a smoothed water share, not the half-tile cells.
// waterField gives, at every corner (0.5-tile grid), the Gaussian-weighted share of water cells round it
// (sigma 1.1 cells). Its 0.47 contour is the waterline: a smooth curve through the cell staircase of the
// level. bankHeight maps the share to a height: land (share under 0.3), a short slope through the water
// plane (y -0.25), then deeper; in the open river the deep part follows the river line (riverBed), so the
// water pass keeps its depth bands. The level layers do not change (nav and vision as before).
function waterField(level) {
  const { w, h, layers } = level, W1 = w + 1, out = new Float32Array(W1 * (h + 1)), R = 3, KX = [], KZ = [], KW = [];
  for (let dz = -R; dz < R; dz++) for (let dx = -R; dx < R; dx++) {
    const ox = dx + 0.5, oz = dz + 0.5, k = Math.exp(-(ox * ox + oz * oz) / (2 * 1.1 * 1.1));
    if (k > 0.01) { KX.push(dx); KZ.push(dz); KW.push(k); }
  }
  let ksum = 0;
  for (const k of KW) ksum += k;
  // R2b (R2-CR-perf-7): flat kernel arrays and a water mask (the destructured loop over the material
  // layer was 40 ms of the map build). Same sums, same order, so the field is bit for bit the same.
  const wet = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) wet[i] = layers.material[i] === M.water ? 1 : 0;
  const nk = KW.length;
  for (let gz = 0; gz <= h; gz++) for (let gx = 0; gx <= w; gx++) {
    let sum = 0;
    for (let q = 0; q < nk; q++) {
      const x = Math.min(w - 1, Math.max(0, gx + KX[q])), z = Math.min(h - 1, Math.max(0, gz + KZ[q]));
      if (wet[z * w + x]) sum += KW[q];
    }
    out[gz * W1 + gx] = sum / ksum;
  }
  return out;
}
function bankHeight(W, d) {
  let y = W < 0.3 ? 0 : W < 0.6 ? -0.45 * (W - 0.3) / 0.3 : -0.45 - (W - 0.6) * 2;
  const t = Math.min(1, Math.max(0, (W - 0.8) / 0.2)), deep = riverBed(d, 0);
  return deep < y ? y + (deep - y) * t * t * (3 - 2 * t) : y;
}
const RIVER_NEAR = RIVER_HALF + 3;
// Depth relative to the local bank. A bog at the foot of a cliff must not climb to the plateau.
// River corners (near the river line) take bankHeight of the water field; other water (bog pools) slopes
// by the count of water cells round the corner.
function waterCorners(level, WF) {
  const { w, h, layers, navCell: s } = level, W1 = w + 1, out = new Float32Array(W1 * (h + 1)).fill(NaN);
  const river = level.river || RIVER_PTS;
  const isWater = (x, z) => x >= 0 && z >= 0 && x < w && z < h && layers.material[z * w + x] === M.water;
  for (let gz = 0; gz <= h; gz++) for (let gx = 0; gx <= w; gx++) {
    let n = 0;
    for (let dz = -1; dz <= 0; dz++) for (let dx = -1; dx <= 0; dx++) if (isWater(gx + dx, gz + dz)) n++;
    const X = gx * s, Z = gz * s, d = polyDist(river, X, Z), Wv = WF[gz * W1 + gx];
    let y;
    if (d < RIVER_NEAR && Wv > 0.25) y = bankHeight(Wv, d);
    else if (n) y = [0, -0.1, -0.3, -0.45, -0.8][n] + (hash2(gx, gz, 99) - 0.5) * 0.09;
    else continue;
    out[gz * W1 + gx] = y;
  }
  return out;
}
// R2b (R2-CR-perf-7): squared distances and one sqrt at the end (Math.hypot per segment was 55 ms of the
// map build). The nearest segment and the distance are the same.
function polyDist(pts, x, z) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0], az = pts[i - 1][1], bx = pts[i][0] - ax, bz = pts[i][1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz)));
    const ex = x - ax - bx * t, ez = z - az - bz * t, d2 = ex * ex + ez * ez;
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

// Corner heights per cell (x0z0, x1z0, x1z1, x0z1), averaged with neighbours within STEP.
function cornerHeights(level, H, WF) {
  const { w, h } = level, L = level.layers.height, out = new Float32Array(w * h * 4), WC = waterCorners(level, WF);
  // Work once per shared vertex. Walkability can change in the middle of a
  // slope (e.g. under trees). Only an actual gap in levels calls for a wall.
  for (let z = 0; z <= h; z++) for (let x = 0; x <= w; x++) {
    const left = Math.max(x - 1, 0), right = Math.min(x, w - 1);
    const north = Math.max(z - 1, 0) * w, south = Math.min(z, h - 1) * w;
    const a = north + left, b = north + right, c = south + left, d = south + right;
    const g = WC[z * (w + 1) + x];
    let A = L[a] * STEP, B = L[b] * STEP, C = L[c] * STEP, D = L[d] * STEP;
    const lo = Math.min(A, B, C, D), hi = Math.max(A, B, C, D);
    if (g === g) {
      // Lower only the bank beside the pool. Leave the dry cliff top alone.
      if (A === lo) A += g;
      if (B === lo) B += g;
      if (C === lo) C += g;
      if (D === lo) D += g;
    } else if (hi - lo <= STEP) {
      A = B = C = D = (H[a] + H[b] + H[c] + H[d]) * 0.25;
    } else if (hi - lo === 2 * STEP) {
      // A pair of slopes meeting the end of a two-level cliff share its
      // midpoint. Without the intermediate level, retain the full drop.
      const mid = lo + STEP;
      if (A === mid || B === mid || C === mid || D === mid) A = B = C = D = mid;
    }
    if (x && z) out[4 * a + 2] = A;
    if (x < w && z) out[4 * b + 3] = B;
    if (x && z < h) out[4 * c + 1] = C;
    if (x < w && z < h) out[4 * d] = D;
  }
  return out;
}

// Soft patches: value noise on a 3-tile lattice (6 cells), so the ground has a few large clusters per
// screen under the grain.
function patch(cx, cz, seed) {
  const S = 6, gx = cx / S, gz = cz / S, x0 = Math.floor(gx), z0 = Math.floor(gz), fx = gx - x0, fz = gz - z0;
  const v = (x, z) => hash2(x, z, seed);
  const a = v(x0, z0) + (v(x0 + 1, z0) - v(x0, z0)) * fx, b = v(x0, z0 + 1) + (v(x0 + 1, z0 + 1) - v(x0, z0 + 1)) * fx;
  return a + (b - a) * fz;
}
export function terrainSteps(place, mat) {
  const t = TERRAIN[place] || TERRAIN['ashfern-wood'];
  return t[mat] || t['*'];
}
// Base step of a cell: mid, or dark in the patches.
export function terrainColor(place, mat, cx, cz, code) {
  const st = terrainSteps(place, mat);
  return patch(cx, cz, code * 7 + mat) < 0.68 ? st[1] : st[0];
}
// Small props that are the size of a unit (BIBLE: a creep is about 0.6 to 1 tile). On lane cells they read
// like units or debris (R2-CR-game-6), so the scene moves them out of the walk band: to 0.6 tiles past the
// lane edge, on the same side. Bank props near the river stay (they cover the foam edge). The level keeps
// the props where they are (nav and vision do not change).
const LANE_CLEAR = new Set(['fern', 'bush', 'mushrooms']);
function outOfLane(level, x, z) {
  if (polyDist(level.river || RIVER_PTS, x, z) < RIVER_HALF + 2) return null;
  for (const ln of level.lanes || []) {
    const half = (ln.width || 7) / 2, q = polyNearest(ln.points, x, z), d = Math.hypot(x - q[0], z - q[1]);
    if (d > half) continue;
    let nx = x - q[0], nz = z - q[1];
    if (d < 1e-3) { nx = -q[3]; nz = q[2]; } else { nx /= d; nz /= d; }
    return [q[0] + nx * (half + 0.6), q[1] + nz * (half + 0.6)];
  }
  return null;
}
// Nearest point on a polyline: [x, z, dirx, dirz] (dir: unit direction of that segment).
function polyNearest(pts, x, z) {
  let best = Infinity, out = null;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0], az = pts[i - 1][1], bx = pts[i][0] - ax, bz = pts[i][1] - az, L = Math.hypot(bx, bz) || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz)));
    const px = ax + bx * t, pz = az + bz * t, d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; out = [px, pz, bx / L, bz / L]; }
  }
  return out;
}

const BANK_N = 4, BANK_JIT = 0.12;
// Height on the cell's two triangles (the builder fans from (x0, z1)): u, v in 0..1 along x and z.
function cellHeight(C, k, u, v) {
  if (u + v <= 1) return C[k] + u * (C[k + 1] - C[k]) + v * (C[k + 3] - C[k]);
  return C[k + 2] + (1 - u) * (C[k + 3] - C[k + 2]) + (1 - v) * (C[k + 1] - C[k + 2]);
}

function buildTerrainChunks(level, C, chunk = 32, withFlecks = true, WF) {
  const { w, h, layers, navCell: s } = level, out = [];
  const river = level.river || RIVER_PTS;
  // R2 (GFX-ground, change 9): river bank cells are split into BANK_N x BANK_N quads whose heights follow
  // the smoothed water field (bankHeight) with a jitter on a 1/8-tile world grid. The waterline then runs
  // along the river with a 1 to 2 px ragged edge (pixelcore surfaces.md 2, style.md 9: organic edges
  // chipped), not along the half-tile cells. Corners keep their heights, and a split edge next to a
  // cell that is not split stays straight, so there are no cracks.
  const bankCells = new Uint8Array(w * h), W1 = w + 1;
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    if (polyDist(river, (x + 0.5) * s, (z + 0.5) * s) > RIVER_NEAR) continue;
    let lo = 1, hi = 0;
    for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const v = WF[(z + dz) * W1 + x + dx]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (hi > 0.3 && lo < 0.7) bankCells[z * w + x] = 1;
  }
  // Water share at a point (bilinear from the corner grid) with a jitter on a 1/8-tile world grid.
  const bankF = (X, Z) => {
    const gx = Math.min(w - 1e-6, Math.max(0, X / s)), gz = Math.min(h - 1e-6, Math.max(0, Z / s)), x0 = Math.floor(gx), z0 = Math.floor(gz), fx = gx - x0, fz = gz - z0;
    const a = WF[z0 * W1 + x0], b2 = WF[z0 * W1 + x0 + 1], c = WF[(z0 + 1) * W1 + x0], d = WF[(z0 + 1) * W1 + x0 + 1];
    const Wv = (a + (b2 - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz + (hash2(Math.round(X * 8), Math.round(Z * 8), 77) - 0.5) * BANK_JIT;
    return bankHeight(Wv, polyDist(river, X, Z));
  };
  function bankCell(b, C, k, x, z, s) {
    const N = BANK_N, V = [], f00 = bankF(x * s, z * s), f10 = bankF((x + 1) * s, z * s), f11 = bankF((x + 1) * s, (z + 1) * s), f01 = bankF(x * s, (z + 1) * s);
    const F = [f00, f10, f11, f01];
    const split = (dx, dz) => { const xx = x + dx, zz = z + dz; return xx >= 0 && zz >= 0 && xx < w && zz < h && bankCells[zz * w + xx] === 1; };
    const sw = split(-1, 0), se = split(1, 0), sn = split(0, -1), ss = split(0, 1);
    for (let jz = 0; jz <= N; jz++) for (let jx = 0; jx <= N; jx++) {
      const u = jx / N, v = jz / N, X = (x + u) * s, Z = (z + v) * s;
      const edge = (jx === 0 && !sw) || (jx === N && !se) || (jz === 0 && !sn) || (jz === N && !ss);
      const corner = (jx === 0 || jx === N) && (jz === 0 || jz === N);
      const dlt = edge || corner ? 0 : bankF(X, Z) - cellHeight(F, 0, u, v);
      V.push([X, cellHeight(C, k, u, v) + dlt, Z]);
    }
    for (let jz = 0; jz < N; jz++) for (let jx = 0; jx < N; jx++) {
      const a = jz * (N + 1) + jx;
      b.poly([V[a + N + 1], V[a + N + 2], V[a + 1], V[a]]);
    }
  }
  const placeOf = (i) => placeOfRegion(layers.region[i]) || 'ashfern-wood';
  // The exposed rim is stone below the grass, even under a patch of moss or wood.
  const cliffAttr = withFlecks ? rampAttr(M.stone, PAVING, false) : [M.stone, 0, 0, 0];
  for (let cz0 = 0; cz0 < h; cz0 += chunk) for (let cx0 = 0; cx0 < w; cx0 += chunk) {
    const b = createBuilder();
    for (let z = cz0; z < Math.min(h, cz0 + chunk); z++) for (let x = cx0; x < Math.min(w, cx0 + chunk); x++) {
      const i = z * w + x, k = i * 4, m = layers.material[i], code = layers.region[i];
      const place = placeOf(i), steps = terrainSteps(place, m), col = terrainColor(place, m, x, z, code);
      const X0 = x * s, X1 = (x + 1) * s, Z0 = z * s, Z1 = (z + 1) * s;
      // R2 (GFX-ground, change 2): one quad per cell. With flecks on, the attr bytes carry the cell's ramp
      // and the G-buffer shader paints the ground pattern (2 x 2 px marks in clumps) from the world position.
      const pat = withFlecks && m !== M.water ? rampAttr(m, steps, col === steps[0]) : [m, 0, 0, 0];
      b.setColor(m === M.lava ? [...hexRGB(col), 90] : col).setAttr(pat);
      if (bankCells[i]) bankCell(b, C, k, x, z, s);
      else b.poly([[X0, C[k + 3], Z1], [X1, C[k + 2], Z1], [X1, C[k + 1], Z0], [X0, C[k], Z0]]);
      // Faces on the east and south edges where the corners do not meet (cliffs).
      if (x + 1 < w) {
        const j = (i + 1) * 4, a0 = C[k + 1], a1 = C[k + 2], b0 = C[j], b1 = C[j + 3];
        if (Math.abs(a0 - b0) > 1e-4 || Math.abs(a1 - b1) > 1e-4) {
          const hi = a0 + a1 >= b0 + b1;
          b.setColor(PAVING[1]).setAttr(cliffAttr);
          const q = [[X1, b1, Z1], [X1, b0, Z0], [X1, a0, Z0], [X1, a1, Z1]];
          b.poly(hi ? q : q.reverse());
        }
      }
      if (z + 1 < h) {
        const j = (i + w) * 4, a0 = C[k + 3], a1 = C[k + 2], b0 = C[j], b1 = C[j + 1];
        if (Math.abs(a0 - b0) > 1e-4 || Math.abs(a1 - b1) > 1e-4) {
          const hi = a0 + a1 >= b0 + b1;
          b.setColor(PAVING[1]).setAttr(cliffAttr);
          const q = [[X0, b0, Z1], [X1, b1, Z1], [X1, a1, Z1], [X0, a0, Z1]];
          b.poly(hi ? q : q.reverse());
        }
      }
    }
    out.push({ mesh: b.finish(), bounds: [cx0 * s, cz0 * s, Math.min(w, cx0 + chunk) * s, Math.min(h, cz0 + chunk) * s] });
  }
  return out;
}
const hexRGB = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

const RIVER_PLANE_HALF = 4.6;
// River planes: one quad per river segment, a little wider than the channel, at y -0.25.
function buildWater(level, out = null) {
  const pts = out || level.river || [[-2, -2], [20, 22], [36, 36], [50, 48], [64, 64], [78, 80], [92, 92], [108, 106], [130, 130]];
  const b = createBuilder().setColor('#2f6a8a').setAttr([M.water, 0, 0, 0]);
  const half = RIVER_PLANE_HALF, y = -0.25;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], c = pts[i], L = Math.hypot(c[0] - a[0], c[1] - a[1]), ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L;
    const nx = -uz * half, nz = ux * half, ex = ux * 1.5, ez = uz * 1.5; // overlap the joints
    const p0 = [a[0] - ex + nx, y, a[1] - ez + nz], p1 = [c[0] + ex + nx, y, c[1] + ez + nz], p2 = [c[0] + ex - nx, y, c[1] + ez - nz], p3 = [a[0] - ex - nx, y, a[1] - ez - nz];
    const up = (p1[0] - p0[0]) * (p3[2] - p0[2]) - (p1[2] - p0[2]) * (p3[0] - p0[0]) < 0;
    b.poly(up ? [p0, p1, p2, p3] : [p3, p2, p1, p0]);
  }
  return b.finish();
}

// Round 5 (bog pools drawn as water): the 200 small bog pools off the river were bare terrain cells,
// square dips in the place's water ramp (flat squares by day, black square holes at dusk and night).
// Each pool now gets a flat water plane at its level minus POOL_SINK, over its water cells and their 8
// neighbours, so the water pass draws it: the pass discards where terrain stands above the plane, and
// the shore is where the plane cuts the sloped corner heights of waterCorners() (Catlike Coding,
// "Looking Through Water": a flat plane over sloped ground gives an organic shore); the shader moves the
// level by a small world noise so the shore is not a straight line along a row of cells. Cells whose four
// corners all stand above the highest noisy level are left out (no plane over dry ground), and cells of one
// row with the same level are merged into one quad. Cells whose middle lies under the river planes (within
// RIVER_PLANE_HALF of the river line) are left to them. The vertex colour's alpha is 0: engine/render/water.js
// reads it from the packed mesh and draws these with the pool variant of the water shader (no reflection
// march, refraction wobble, broken foam, glints, ripples or flow lines; a depth rim instead of the foam line).
const POOL_SINK = 0.14, POOL_WOB = 0.1; // POOL_WOB: the shader's shore noise (water.glsl.js), so planes cover it
function buildPools(level, C) {
  const { w, h, layers, navCell: s } = level, river = level.river || RIVER_PTS;
  const isWater = (x, z) => x >= 0 && z >= 0 && x < w && z < h && layers.material[z * w + x] === M.water;
  const b = createBuilder().setColor([47, 106, 138, 0]).setAttr([M.water, 0, 0, 0]);
  let quads = 0;
  for (let z = 0; z < h; z++) {
    let run = -1, runY = 0;
    const flush = (x1) => {
      if (run < 0) return;
      const X0 = run * s, X1 = x1 * s, Z0 = z * s, Z1 = (z + 1) * s;
      b.poly([[X0, runY, Z1], [X1, runY, Z1], [X1, runY, Z0], [X0, runY, Z0]]);
      quads++; run = -1;
    };
    for (let x = 0; x < w; x++) {
      let y = NaN;
      let wet = false;
      for (let dz = -1; dz <= 1 && !wet; dz++) for (let dx = -1; dx <= 1; dx++) if (isWater(x + dx, z + dz)) { wet = true; break; }
      if (wet && polyDist(river, (x + 0.5) * s, (z + 0.5) * s) >= RIVER_PLANE_HALF) {
        const k = (z * w + x) * 4, yy = layers.height[z * w + x] * 0.5 - POOL_SINK;
        if (Math.min(C[k], C[k + 1], C[k + 2], C[k + 3]) < yy + POOL_WOB) y = yy;
      }
      if (run >= 0 && y !== runY) flush(x);
      if (y === y && run < 0) { run = x; runY = y; }
    }
    flush(w);
  }
  return quads ? b.finish() : null;
}

// ---------- the apron (R4 P4F, M-VOID) ----------
// Why the edge showed void: the camera clamp works, but while the camera follows the hero it keeps the hero
// in the middle of the screen, also at the map edge (user 2026-12-11, game/view/camera.js `centred`), so
// at a spawn or on a side lane 18 to 52% of the frame lay past the map, where nothing is drawn and the
// clear color (#0b0e24) showed. The rule stays; the world now goes on past the edge.
// The apron is ground APRON tiles deep round the map, with trees and rocks of the edge's place, never
// walkable (the level and the nav grid are unchanged). Prior art: the skirts of chunked terrain (Thatcher
// Ulrich, "Rendering Massive Terrains using Chunked Level of Detail Control", 2002) close the seam where
// two grids meet; RTS and lane-battle maps dress the unplayable border as more of the same world (cliffs,
// trees) rather than leave it empty. Here a ring of half-tile cells copies the map's own edge corners (so
// the seam is watertight, cliff faces included), and coarse 1-tile cells beyond take a smooth height:
// the edge's level height, a rise to low hills from 4 tiles out, and the river bed where the Silverrun
// runs on out of the two corners.
export const APRON = 32;
const APRON_CHUNK = 64;
function vnoise(x, z, seed) {
  const x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const v = (a, b) => hash2(a, b, seed);
  const a = v(x0, z0) + (v(x0 + 1, z0) - v(x0, z0)) * sx, b = v(x0, z0 + 1) + (v(x0 + 1, z0 + 1) - v(x0, z0 + 1)) * sx;
  return a + (b - a) * sz;
}
const smooth01 = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
// River line run on past the map to the apron's far corners.
function riverOut(level) {
  const pts = (level.river || RIVER_PTS).map((p) => p.slice()), a = pts[0], b = pts[1], y = pts[pts.length - 1], z = pts[pts.length - 2];
  const ext = (p, q) => { const L = Math.hypot(p[0] - q[0], p[1] - q[1]); return [p[0] + ((p[0] - q[0]) / L) * (APRON + 8), p[1] + ((p[1] - q[1]) / L) * (APRON + 8)]; };
  return [ext(a, b), ...pts, ext(y, z)];
}
// Height of the apron ground at a point outside the map (tiles).
function apronField(level) {
  const { w, h, layers, navCell: s } = level, size = [w * s, h * s], river = riverOut(level);
  // Level height along the edge, smoothed over 3 tiles each way (water cells count as level 0).
  const edgeBase = (x, z) => {
    let sum = 0, n = 0;
    const along = x <= 0 || x >= size[0] ? 'z' : 'x';
    for (let d = -3; d <= 3; d += s) {
      const px = Math.min(size[0] - s / 2, Math.max(s / 2, along === 'x' ? x + d : x)), pz = Math.min(size[1] - s / 2, Math.max(s / 2, along === 'z' ? z + d : z));
      const i = Math.floor(pz / s) * w + Math.floor(px / s);
      sum += layers.material[i] === M.water ? 0 : layers.height[i] * 0.5; n++;
    }
    return sum / n;
  };
  return (x, z) => {
    const cx = Math.min(size[0], Math.max(0, x)), cz = Math.min(size[1], Math.max(0, z)), out = Math.hypot(x - cx, z - cz);
    const dr = polyDist(river, x, z), dry = smooth01(RIVER_HALF + 1, RIVER_HALF + 5, dr);
    const hill = smooth01(4, 14, out) * (0.3 + 1.3 * vnoise(x / 7, z / 7, 31)) * dry;
    return edgeBase(cx, cz) * (1 - smooth01(6, 16, out) * 0.5) + hill + riverBed(dr, 0) * smooth01(0.4, 2, out);
  };
}
// Place and material of an apron point: the place of the nearest map tile, the material of the nearest edge
// cell (blocked ground: foliage, ground, moss), water in the river bed. Built materials at the edge (the
// base rims, paving, planks) give way to the place's wild ground: the world past the map is not built.
const BUILT = new Set([M.brick, M.clay, M.stone, M.glass, M.wood, M.lava, M.water]);
const WILD = { kilnreach: M.moss, mossvault: M.moss, 'old-causeway': M.ground, crownscar: M.ground, reedmarch: M.moss, crownfall: M.ground,
  silverrun: M.foliage, 'cinder-hollow': M.stone, 'wellstone-ford': M.ground };
function apronGround(level, x, z, y) {
  const { w, h, layers, navCell: s } = level;
  const px = Math.min(w - 1, Math.max(0, Math.floor(x / s))), pz = Math.min(h - 1, Math.max(0, Math.floor(z / s))), i = pz * w + px;
  const place = placeOfRegion(layers.region[i]) || 'ashfern-wood';
  let m = layers.material[i];
  if (y < -0.3) m = M.water;
  else if (BUILT.has(m)) m = WILD[place] ?? M.foliage;
  return { place, m, code: layers.region[i] };
}
function buildApron(level, C, withFlecks) {
  const { w, h, navCell: s } = level, S = w * s, f = apronField(level);
  const chunks = new Map();
  const chunkOf = (x, z) => {
    const k = Math.floor(x / APRON_CHUNK) + ',' + Math.floor(z / APRON_CHUNK);
    let c = chunks.get(k);
    if (!c) { c = { b: createBuilder(), x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }; chunks.set(k, c); }
    return c;
  };
  // One quad (corners c00 at x0 z0, c10 at x1 z0, c11 at x1 z1, c01 at x0 z1), colored by its centre.
  const quad = (x0, z0, x1, z1, c00, c10, c11, c01) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ch = chunkOf(cx, cz), b = ch.b;
    const g = apronGround(level, cx, cz, (c00 + c10 + c11 + c01) / 4);
    const steps = terrainSteps(g.place, g.m), col = g.m === M.water ? RIVER_BED[1] : terrainColor(g.place, g.m, Math.floor(cx / s), Math.floor(cz / s), g.code);
    b.setColor(col).setAttr(withFlecks && g.m !== M.water ? rampAttr(g.m, steps, col === steps[0]) : [g.m, 0, 0, 0]);
    b.poly([[x0, c01, z1], [x1, c11, z1], [x1, c10, z0], [x0, c00, z0]]);
    ch.x0 = Math.min(ch.x0, x0); ch.z0 = Math.min(ch.z0, z0); ch.x1 = Math.max(ch.x1, x1); ch.z1 = Math.max(ch.z1, z1);
    return b;
  };
  // A cliff face where two ring cells meet with different inner corners (as in buildTerrainChunks).
  const face = (b, pts, hi) => { b.setColor('#352f41').setAttr([M.stone, 0, 0, 0]); b.poly(hi ? pts : pts.slice().reverse()); };
  // Ring: half-tile cells along each edge; inner corners are the map's own corners, outer ones on the field.
  const fo = (x, z) => {
    const along = x < 0 || x > S ? z : x;
    if (Math.abs(along - Math.round(along)) < 1e-6) return f(x, z);
    return x < 0 || x > S ? (f(x, z - 0.5) + f(x, z + 0.5)) / 2 : (f(x - 0.5, z) + f(x + 0.5, z)) / 2; // a half point: on the coarse edge
  };
  const Ck = (cx, cz, k) => C[(cz * w + cx) * 4 + k];
  const R = s; // ring depth: one nav cell
  for (let i = 0; i < h; i++) { // west and east
    const z0 = i * s, z1 = (i + 1) * s;
    const bw = quad(-R, z0, 0, z1, fo(-R, z0), Ck(0, i, 0), Ck(0, i, 3), fo(-R, z1));
    if (i + 1 < h && Math.abs(Ck(0, i, 3) - Ck(0, i + 1, 0)) > 1e-4) { const a = Ck(0, i, 3), bb = Ck(0, i + 1, 0); face(bw, [[-R, fo(-R, z1), z1], [0, bb, z1], [0, a, z1]], a >= bb); }
    const be = quad(S, z0, S + R, z1, Ck(w - 1, i, 1), fo(S + R, z0), fo(S + R, z1), Ck(w - 1, i, 2));
    if (i + 1 < h && Math.abs(Ck(w - 1, i, 2) - Ck(w - 1, i + 1, 1)) > 1e-4) { const a = Ck(w - 1, i, 2), bb = Ck(w - 1, i + 1, 1); face(be, [[S, bb, z1], [S + R, fo(S + R, z1), z1], [S, a, z1]], a >= bb); }
  }
  for (let i = 0; i < w; i++) { // north and south
    const x0 = i * s, x1 = (i + 1) * s;
    const bn = quad(x0, -R, x1, 0, fo(x0, -R), fo(x1, -R), Ck(i, 0, 1), Ck(i, 0, 0));
    if (i + 1 < w && Math.abs(Ck(i, 0, 1) - Ck(i + 1, 0, 0)) > 1e-4) { const a = Ck(i, 0, 1), bb = Ck(i + 1, 0, 0); face(bn, [[x1, a, 0], [x1, bb, 0], [x1, fo(x1, -R), -R]], a >= bb); }
    const bs = quad(x0, S, x1, S + R, Ck(i, h - 1, 3), Ck(i, h - 1, 2), fo(x1, S + R), fo(x0, S + R));
    if (i + 1 < w && Math.abs(Ck(i, h - 1, 2) - Ck(i + 1, h - 1, 3)) > 1e-4) { const a = Ck(i, h - 1, 2), bb = Ck(i + 1, h - 1, 3); face(bs, [[x1, bb, S], [x1, a, S], [x1, fo(x1, S + R), S + R]], a >= bb); }
  }
  // Ring corners.
  quad(-R, -R, 0, 0, f(-R, -R), f(0, -R), Ck(0, 0, 0), f(-R, 0));
  quad(S, -R, S + R, 0, f(S, -R), f(S + R, -R), f(S + R, 0), Ck(w - 1, 0, 1));
  quad(-R, S, 0, S + R, f(-R, S), Ck(0, h - 1, 3), f(0, S + R), f(-R, S + R));
  quad(S, S, S + R, S + R, Ck(w - 1, h - 1, 2), f(S + R, S), f(S + R, S + R), f(S, S + R));
  // Coarse cells: 1 tile, outside the ring.
  const XS = [];
  for (let x = -APRON; x <= -1; x++) XS.push(x);
  XS.push(-R);
  for (let x = 0; x <= S; x++) XS.push(x);
  XS.push(S + R);
  for (let x = S + 1; x <= S + APRON; x++) XS.push(x);
  const F = new Float32Array(XS.length * XS.length);
  for (let j = 0; j < XS.length; j++) for (let i = 0; i < XS.length; i++) F[j * XS.length + i] = f(XS[i], XS[j]);
  for (let j = 0; j + 1 < XS.length; j++) for (let i = 0; i + 1 < XS.length; i++) {
    const x0 = XS[i], x1 = XS[i + 1], z0 = XS[j], z1 = XS[j + 1];
    if (x0 >= -R && x1 <= S + R && z0 >= -R && z1 <= S + R) continue; // the map and the ring
    const n = XS.length;
    quad(x0, z0, x1, z1, F[j * n + i], F[j * n + i + 1], F[(j + 1) * n + i + 1], F[(j + 1) * n + i]);
  }
  const out = [];
  let k = 0;
  for (const c of chunks.values()) out.push({ id: 'map-apron-' + k++, mesh: c.b.finish(), bounds: [c.x0, c.z0, c.x1, c.z1] });
  return { chunks: out, heightAt: f, river: riverOut(level) };
}
// Apron props: a jittered 2-tile grid, denser near the map; each place keeps a forest of its own kind.
// Pines are split over the pine variants by position (as the map generator does).
const APRON_MIX = {
  kilnreach: [['ash-tree', 3], ['pine*', 3], ['boulder', 2], ['dead-tree', 1]],
  mossvault: [['veil-tree', 3], ['root-trunk', 2], ['mushroom-tree', 2], ['pine*', 1]],
  'glowcap-hollow': [['mushroom-tree', 3], ['veil-tree', 2], ['pine*', 2], ['mushrooms', 1]],
  shardfen: [['veil-tree', 3], ['pine*', 3], ['crystal-teal', 1], ['mossy-rocks', 1]],
  reedmarch: [['pine*', 5], ['veil-tree', 2], ['reeds', 2], ['mossy-rocks', 1]],
  silverrun: [['reeds', 3], ['pine*', 3], ['mossy-rocks', 2]],
  'cinder-hollow': [['dead-tree', 2], ['glass-rock', 1], ['pine*', 2]],
  'kilnmoor-ruins': [['pine*', 4], ['bent-tree', 2], ['ruin-arch', 1], ['bush', 1]],
  '*': [['pine*', 7], ['ash-tree', 1], ['bent-tree', 1], ['boulder', 1]],
};
const APRON_PINES = [['pine', 0.4], ['pine-b', 0.15], ['pine-c', 0.15], ['pine-d', 0.15], ['pine-e', 0.15]];
function apronProps(level, ap, recipes) {
  const S = level.size[0], out = [], step = 2;
  for (let gz = -APRON + 1; gz < S + APRON - 1; gz += step) for (let gx = -APRON + 1; gx < S + APRON - 1; gx += step) {
    const x = gx + (hash2(gx * 4, gz * 4, 501) - 0.5) * 1.6, z = gz + (hash2(gx * 4, gz * 4, 502) - 0.5) * 1.6;
    const cx = Math.min(S, Math.max(0, x)), cz = Math.min(S, Math.max(0, z)), d = Math.hypot(x - cx, z - cz);
    if (d < 1.2) continue;
    const keep = d < 12 ? 0.9 : d < 20 ? 0.6 : 0.35;
    if (hash2(gx * 4, gz * 4, 503) > keep) continue;
    const y = ap.heightAt(x, z), dr = polyDist(ap.river, x, z);
    const g = apronGround(level, x, z, y);
    const list = APRON_MIX[g.place] || APRON_MIX['*'];
    let r = hash2(gx * 4, gz * 4, 504) * list.reduce((a, e) => a + e[1], 0), pick = list[0][0];
    for (const [id, wt] of list) { if ((r -= wt) < 0) { pick = id; break; } }
    if (dr < RIVER_HALF + 1.5 && pick !== 'reeds') continue;
    if (pick === 'pine*') {
      let q = hash2(Math.round(x * 16), Math.round(z * 16), 4441);
      pick = 'pine';
      for (const [id, wt] of APRON_PINES) { if ((q -= wt) < 0) { pick = id; break; } }
    }
    if (!recipes[pick]) continue;
    out.push({ recipe: pick, at: [+x.toFixed(2), +z.toFixed(2)], y, yaw: hash2(gx * 4, gz * 4, 505) * Math.PI * 2, scale: 0.85 + hash2(gx * 4, gz * 4, 506) * 0.3 });
  }
  return out;
}

// Column-major placement: yaw about y, uniform scale, at (x, y, z). Same convention as the view.
export function placeMatrix(x, y, z, yaw, s) {
  const c = Math.cos(yaw) * s, n = Math.sin(yaw) * s;
  return [c, 0, -n, 0, 0, s, 0, 0, n, 0, c, 0, x, y, z, 1];
}

export function buildMapScene(level, { recipes = {}, buildRecipe = null, flecks = true, apron = true, objectives = OBJECTIVES } = {}) {
  const H = cellHeights(level), WF = waterField(level), C = cornerHeights(level, H, WF);
  const { w, h, navCell: s, layers } = level;
  const heightAt = (x, z) => {
    const cx = Math.min(w - 1, Math.max(0, Math.floor(x / s))), cz = Math.min(h - 1, Math.max(0, Math.floor(z / s)));
    // Follow the triangles on ramps so the camera, feet and ground decals stay together.
    const u = Math.min(1, Math.max(0, x / s - cx)), v = Math.min(1, Math.max(0, z / s - cz));
    return Math.max(0, cellHeight(C, (cz * w + cx) * 4, u, v));
  };
  const terrain = buildTerrainChunks(level, C, 64, flecks, WF).map((c, k) => ({ id: 'map-terrain-' + k, ...c }));
  // R4 P4F (M-VOID): the apron round the map (chunks after the map's, ids map-apron-*); apron: false leaves it out.
  const ap = apron ? buildApron(level, C, flecks) : null;
  if (ap) for (const c of ap.chunks) terrain.push(c);
  const waters = [{ id: 'map-river', mesh: buildWater(level, ap ? ap.river : null) }];
  const pools = buildPools(level, C);
  if (pools) waters.push({ id: 'map-pools', mesh: pools });

  // Props grouped by recipe.
  const groups = new Map();
  let nextId = 0;
  for (const p of level.props || []) {
    const r = recipes[p.recipe];
    if (!r) continue;
    let g = groups.get(p.recipe);
    if (!g) {
      const built = buildRecipe ? buildRecipe(r, { seed: 0 }) : null;
      g = { recipe: p.recipe, mesh: built ? built.mesh : null, scale: built ? built.displayScale : 1, objectId: PROP_ID0 + (nextId++ % PROP_IDS), instances: [] };
      groups.set(p.recipe, g);
    }
    const at = (LANE_CLEAR.has(p.recipe) && outOfLane(level, p.at[0], p.at[1])) || p.at;
    const y = p.recipe === 'crown-ring' ? 0 : heightAt(at[0], at[1]);
    g.instances.push({ at, h: (r.displayHeight || 1) * (p.scale || 1), xform: placeMatrix(at[0], y, at[1], p.yaw || 0, (p.scale || 1) * g.scale) });
  }

  // Apron props (R4 P4F): the same recipes, so they join the map's groups (no new meshes, no new draws).
  if (ap) for (const p of apronProps(level, ap, recipes)) {
    const r = recipes[p.recipe];
    let g = groups.get(p.recipe);
    if (!g) {
      const built = buildRecipe ? buildRecipe(r, { seed: 0 }) : null;
      g = { recipe: p.recipe, mesh: built ? built.mesh : null, scale: built ? built.displayScale : 1, objectId: PROP_ID0 + (nextId++ % PROP_IDS), instances: [] };
      groups.set(p.recipe, g);
    }
    g.instances.push({ at: p.at, h: (r.displayHeight || 1) * p.scale, apron: true, xform: placeMatrix(p.at[0], p.y, p.at[1], p.yaw, p.scale * g.scale) });
  }

  // P5C (R5): the Lantern wells and Beacon stones (objective-props.js), at the rules' spots. On the
  // river the plinth stands on the water (y 0); objectives: null leaves them out.
  if (objectives && buildRecipe) for (const p of objectiveProps(objectives)) {
    const r = OBJECTIVE_RECIPES[p.recipe];
    let g = groups.get(p.recipe);
    if (!g) {
      const built = buildRecipe(r, { seed: 0 });
      g = { recipe: p.recipe, mesh: built ? built.mesh : null, scale: built ? built.displayScale : 1, objectId: PROP_ID0 + (nextId++ % PROP_IDS), instances: [], objective: true };
      groups.set(p.recipe, g);
    }
    g.instances.push({ at: p.at, h: r.displayHeight * p.scale, xform: placeMatrix(p.at[0], heightAt(p.at[0], p.at[1]), p.at[1], p.yaw, p.scale * g.scale) });
  }

  // Graphics round 3 (track W, art audit F7): a 'crack glow' light had nothing under it, and a cool light
  // (blue over red) lifts the ground straight into its own ramp, so its pool was a flat violet-blue disc on bare
  // grass. Each one now stands on a glow-crack prop (broken stones along a glowing seam), and the light (CRACK)
  // sits in the seam in the seam's magenta at half strength: red over blue, so the composite draws it as a
  // stepped pool with a dithered rim (the warm-pool path), a glow from the crack, not a disc. Dropping the light
  // instead uncovered a lime fringe on the next lamp's pool edge (dusk.e2e green halo 4.97 -> 5.02%, gate 5).
  const crackRecipe = recipes['glow-crack'];
  if (crackRecipe) for (const l of level.lights || []) {
    if (l.kind !== 'crack glow') continue;
    const x = l.at[0], z = l.at.length > 2 ? l.at[2] : l.at[1];
    let g = groups.get('glow-crack');
    if (!g) {
      const built = buildRecipe ? buildRecipe(crackRecipe, { seed: 0 }) : null;
      g = { recipe: 'glow-crack', mesh: built ? built.mesh : null, scale: built ? built.displayScale : 1, objectId: PROP_ID0 + (nextId++ % PROP_IDS), instances: [] };
      groups.set('glow-crack', g);
    }
    const yaw = ((l.seed ?? 0) * 2.399) % (Math.PI * 2);
    g.instances.push({ at: [x, z], h: crackRecipe.displayHeight || 0.5, xform: placeMatrix(x, heightAt(x, z), z, yaw, g.scale) });
  }

  const lights = (level.lights || []).map((l, k) => {
    const x = l.at[0], z = l.at.length > 2 ? l.at[2] : l.at[1], crack = !!crackRecipe && l.kind === 'crack glow';
    const y = (crack ? CRACK.y : l.at.length > 2 ? l.at[1] : 1) + heightAt(x, z);
    return { x, y, z, color: crack ? CRACK.color : l.color, intensity: (l.intensity ?? 1) * (crack ? CRACK.intensity : 1), radius: l.radius * (crack ? CRACK.reach : 1), steps: l.steps ?? 3, flicker: l.flicker || 0, pulse: l.pulse || 0,
      torch: !!l.torch, seed: l.seed ?? k, place: l.place || null };
  });

  // Place map, one texel per tile, from the region at the tile's centre cell.
  const pw = level.size[0], ph = level.size[1], data = new Uint8Array(pw * ph), per = Math.round(1 / s);
  for (let tz = 0; tz < ph; tz++) for (let tx = 0; tx < pw; tx++) {
    const id = placeOfRegion(layers.region[(tz * per + (per >> 1)) * w + tx * per + (per >> 1)]);
    data[tz * pw + tx] = id ? PLACE_INDEX[id] : 0;
  }
  return { terrain, waters, props: [...groups.values()], lights, placeMap: { w: pw, h: ph, cell: 1, data }, groundMap: flecks ? groundMap(level) : null, heightAt };
}

// Ground map for the blend across cell edges (2026-12-14; engine/render/shaders/gbuffer.glsl.js): per
// terrain cell the bytes of its ramp, as rampAttr puts them on the cell's vertices (1 + dark, mid, light,
// material). Water cells are 0 (no pattern; a neighbour keeps its own ramp there).
export function groundMap(level) {
  const { w, h, navCell: s, layers } = level, data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const m = layers.material[i];
    if (m === M.water) continue;
    const place = placeOfRegion(layers.region[i]) || 'ashfern-wood', a = rampAttr(m, terrainSteps(place, m), false);
    data[i * 4] = a[1]; data[i * 4 + 1] = a[2]; data[i * 4 + 2] = a[3]; data[i * 4 + 3] = m;
  }
  return { w, h, cell: s, data };
}

// Shape for game/view/scene.js createSceneView.load: one static per terrain chunk and per prop.
export function toSceneView(scene) {
  const statics = [];
  for (const t of scene.terrain) statics.push({ mesh: t.id, make: () => t.mesh, xform: null, opts: { id: 1 } });
  for (const g of scene.props) if (g.mesh) for (const inst of g.instances) statics.push({ mesh: 'prop-' + g.recipe, make: () => g.mesh, xform: inst.xform, opts: { id: g.objectId } });
  const waters = scene.waters.map((wt) => ({ mesh: wt.id, make: () => wt.mesh, xform: null, opts: { id: 8 } }));
  return { statics, waters, lights: scene.lights, emitters: [] };
}

export const PLACE_COUNT = PLACES.length;
