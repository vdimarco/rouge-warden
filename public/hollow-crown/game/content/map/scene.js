// Ardenmere as a render scene (package G1). Pure: runs in node and in the page, no GL.
// buildMapScene(level, { recipes, buildRecipe }) ->
//   { terrain: [{ id, mesh, bounds: [x0, z0, x1, z1] }],   chunk meshes, object id 1 (ground)
//     waters:  [{ id, mesh }],                               river planes (draw with dl.water)
//     props:   [{ recipe, mesh, objectId, instances: [{ xform, at, h }] }],
//     lights:  renderer lights { x, y, z, color, intensity, radius, steps, flicker, pulse, torch, seed, place },
//     placeMap: { w: 128, h: 128, cell: 1, data },          place index per tile (PLACE_IDS order)
//     heightAt(x, z) }                                      ground height (tiles) at a point
// toSceneView(scene) gives the createSceneView.load({ statics, waters, lights }) shape.
// The terrain is built at nav resolution (0.5 tile cells): a flat top per cell, corners averaged with
// neighbours within a step of 0.375 tiles (smooth ramps and river banks), vertical faces at bigger
// steps (the base plateau cliff), after engine/mesh/terrain.js. The river and fords sink 0.6 tiles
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

// Ramp of a cell for the G-buffer ground pattern: [material | 32 when the base is dark, 1 + dark, mid, light]
// as indices in GROUND_TABLE.
const GROUND_INDEX = new Map(GROUND_TABLE.map((c, i) => [c, i]));
function rampAttr(m, steps, baseDark) {
  const ix = steps.map((c) => GROUND_INDEX.get(c));
  if (ix.some((i) => i === undefined)) throw new Error('ground color not in GROUND_TABLE: ' + steps.join(' '));
  return [m | (baseDark ? 32 : 0), ix[0] + 1, ix[1], ix[2]];
}

const WATER_DEPTH = -0.6, LAVA_DEPTH = -0.15, STEP = 0.375;
// Per place: material -> [dark, mid, light] (hex, all in the shared palette). `*` is the fallback.
const GRASS = ['#2d5837', '#406d48', '#86b641'], FLOOR = ['#21372c', '#2d5837', '#4f8a48'], RIVER_BED = ['#0d182c', '#1f3a5a', '#2f6a8a'];
const ROAD = ['#151c33', '#241c34', '#352f41'], PAVING = ['#241c34', '#352f41', '#48464c'], GREY = ['#48464c', '#5d605c', '#979779'];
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

// Visual height of every cell (tiles): level height (0.5 tile levels), water and lava sunk.
function cellHeights(level) {
  const { w, h, layers } = level, out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const m = layers.material[i];
    out[i] = layers.height[i] * 0.5 + (m === M.water ? WATER_DEPTH : m === M.lava ? LAVA_DEPTH : 0);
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
// Corners next to water: one height per corner position, so all cells round it agree (no cliff faces).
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
    // Base level under the corner (bridges and fords sit on level 0; keep the highest level round it).
    let lv = 0;
    for (let dz = -1; dz <= 0; dz++) for (let dx = -1; dx <= 0; dx++) {
      const x = gx + dx, z = gz + dz;
      if (x >= 0 && z >= 0 && x < w && z < h) lv = Math.max(lv, layers.height[z * w + x] * 0.5);
    }
    out[gz * W1 + gx] = lv + y;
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
  const { w, h } = level, out = new Float32Array(w * h * 4), WC = waterCorners(level, WF);
  const at = (x, z) => H[Math.min(h - 1, Math.max(0, z)) * w + Math.min(w - 1, Math.max(0, x))];
  const K = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const me = at(x, z);
    for (let k = 0; k < 4; k++) {
      const cx = K[k][0], cz = K[k][1];
      let s = 0, n = 0;
      for (let dz = cz - 1; dz <= cz; dz++) for (let dx = cx - 1; dx <= cx; dx++) {
        const v = at(x + dx, z + dz);
        if (Math.abs(v - me) < STEP) { s += v; n++; }
      }
      const g = WC[(z + cz) * (w + 1) + x + cx];
      out[(z * w + x) * 4 + k] = g === g ? g : s / n;   // a corner next to water takes the river height
    }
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

function buildTerrainChunks(level, H, C, chunk = 32, withFlecks = true, WF) {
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
          const hi = a0 + a1 >= b0 + b1, mm = hi ? m : layers.material[i + 1];
          b.setColor(cliffColor(hi ? i : i + 1)).setAttr([mm === M.water ? M.stone : mm, 0, 0, 0]);
          const q = [[X1, b1, Z1], [X1, b0, Z0], [X1, a0, Z0], [X1, a1, Z1]];
          b.poly(hi ? q : q.reverse());
        }
      }
      if (z + 1 < h) {
        const j = (i + w) * 4, a0 = C[k + 3], a1 = C[k + 2], b0 = C[j], b1 = C[j + 1];
        if (Math.abs(a0 - b0) > 1e-4 || Math.abs(a1 - b1) > 1e-4) {
          const hi = a0 + a1 >= b0 + b1, mm = hi ? m : layers.material[i + w];
          b.setColor(cliffColor(hi ? i : i + w)).setAttr([mm === M.water ? M.stone : mm, 0, 0, 0]);
          const q = [[X0, b0, Z1], [X1, b1, Z1], [X1, a1, Z1], [X0, a0, Z1]];
          b.poly(hi ? q : q.reverse());
        }
      }
    }
    out.push({ mesh: b.finish(), bounds: [cx0 * s, cz0 * s, Math.min(w, cx0 + chunk) * s, Math.min(h, cz0 + chunk) * s] });
  }
  return out;

  // Cliff faces: the darker shade of the upper cell's place (rock and earth under the top).
  function cliffColor(i) {
    const place = placeOf(i), t = TERRAIN[place] || TERRAIN['ashfern-wood'];
    return (t[M.stone] || t[M.brick] || t['*'])[1];
  }
}
const hexRGB = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

// River planes: one quad per river segment, a little wider than the channel, at y -0.25.
function buildWater(level) {
  const pts = level.river || [[-2, -2], [20, 22], [36, 36], [50, 48], [64, 64], [78, 80], [92, 92], [108, 106], [130, 130]];
  const b = createBuilder().setColor('#2f6a8a').setAttr([M.water, 0, 0, 0]);
  const half = 4.6, y = -0.25;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], c = pts[i], L = Math.hypot(c[0] - a[0], c[1] - a[1]), ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L;
    const nx = -uz * half, nz = ux * half, ex = ux * 1.5, ez = uz * 1.5; // overlap the joints
    const p0 = [a[0] - ex + nx, y, a[1] - ez + nz], p1 = [c[0] + ex + nx, y, c[1] + ez + nz], p2 = [c[0] + ex - nx, y, c[1] + ez - nz], p3 = [a[0] - ex - nx, y, a[1] - ez - nz];
    const up = (p1[0] - p0[0]) * (p3[2] - p0[2]) - (p1[2] - p0[2]) * (p3[0] - p0[0]) < 0;
    b.poly(up ? [p0, p1, p2, p3] : [p3, p2, p1, p0]);
  }
  return b.finish();
}

// Column-major placement: yaw about y, uniform scale, at (x, y, z). Same convention as the view.
export function placeMatrix(x, y, z, yaw, s) {
  const c = Math.cos(yaw) * s, n = Math.sin(yaw) * s;
  return [c, 0, -n, 0, 0, s, 0, 0, n, 0, c, 0, x, y, z, 1];
}

export function buildMapScene(level, { recipes = {}, buildRecipe = null, flecks = true } = {}) {
  const H = cellHeights(level), WF = waterField(level), C = cornerHeights(level, H, WF);
  const { w, h, navCell: s, layers } = level;
  const heightAt = (x, z) => {
    const cx = Math.min(w - 1, Math.max(0, Math.floor(x / s))), cz = Math.min(h - 1, Math.max(0, Math.floor(z / s)));
    return Math.max(0, H[cz * w + cx]);
  };
  const terrain = buildTerrainChunks(level, H, C, 32, flecks, WF).map((c, k) => ({ id: 'map-terrain-' + k, ...c }));
  const waters = [{ id: 'map-river', mesh: buildWater(level) }];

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

  const lights = (level.lights || []).map((l, k) => {
    const x = l.at[0], z = l.at.length > 2 ? l.at[2] : l.at[1], y = (l.at.length > 2 ? l.at[1] : 1) + heightAt(x, z);
    return { x, y, z, color: l.color, intensity: l.intensity ?? 1, radius: l.radius, steps: l.steps ?? 3, flicker: l.flicker || 0, pulse: l.pulse || 0,
      torch: !!l.torch, seed: l.seed ?? k, place: l.place || null };
  });

  // Place map, one texel per tile, from the region at the tile's centre cell.
  const pw = level.size[0], ph = level.size[1], data = new Uint8Array(pw * ph), per = Math.round(1 / s);
  for (let tz = 0; tz < ph; tz++) for (let tx = 0; tx < pw; tx++) {
    const id = placeOfRegion(layers.region[(tz * per + (per >> 1)) * w + tx * per + (per >> 1)]);
    data[tz * pw + tx] = id ? PLACE_INDEX[id] : 0;
  }
  return { terrain, waters, props: [...groups.values()], lights, placeMap: { w: pw, h: ph, cell: 1, data }, heightAt };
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
