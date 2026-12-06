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
// Cell colors come from the place palette (BIBLE 10) by material, with a second shade in soft
// patches a few tiles wide, so ground reads as pixel clusters, not noise.
import { createBuilder } from '../../../engine/mesh/build.js';
import { MATERIALS as M } from '../../../engine/light/ramps.js';
import { PLACES, PLACE_INDEX, placeOfRegion } from '../places.js';

const WATER_DEPTH = -0.6, LAVA_DEPTH = -0.15, STEP = 0.375;
// Per place: material -> [main, second] (hex). `*` is the fallback for that place.
const TERRAIN = {
  kilnreach: { [M.clay]: ['#c8703f', '#9c4a2f'], [M.brick]: ['#5a2e22', '#7a1f24'], '*': ['#9c4a2f', '#5a2e22'] },
  mossvault: { [M.moss]: ['#2f5a3a', '#4f8a48'], [M.wood]: ['#23304a', '#10131f'], '*': ['#2f5a3a', '#23304a'] },
  'old-causeway': { [M.stone]: ['#8e8a86', '#5f5e66'], [M.ground]: ['#7a8f52', '#4a5a3a'], [M.water]: ['#2f6a8a', '#1f3a5a'], '*': ['#7a8f52', '#4a5a3a'] },
  crownscar: { [M.glass]: ['#2a2636', '#4a4458'], [M.stone]: ['#4a4458', '#14121c'], '*': ['#2a2636', '#14121c'] },
  reedmarch: { [M.moss]: ['#5f6e3a', '#3a4a32'], [M.wood]: ['#6a5a3a', '#3a4a32'], [M.foliage]: ['#3a4a32', '#1e2a24'], [M.water]: ['#2f6a8a', '#1f3a5a'], '*': ['#3a4a32', '#1e2a24'] },
  silverrun: { [M.water]: ['#2f6a8a', '#1f3a5a'], '*': ['#6a7a6a', '#1f3a5a'] },
  crownfall: { [M.stone]: ['#6a6480', '#2a2636'], [M.glass]: ['#2a2636', '#6a6480'], [M.water]: ['#2f6a8a', '#1f3a5a'], '*': ['#2a2636', '#6a6480'] },
  'ashfern-wood': { [M.ground]: ['#4a4038', '#6a7a3a'], [M.foliage]: ['#3f4a2a', '#2a2420'], '*': ['#3f4a2a', '#2a2420'] },
  'kilnmoor-ruins': { [M.ground]: ['#5a3a2a', '#3a5a2a'], [M.brick]: ['#8a5a3a', '#5a3a2a'], [M.foliage]: ['#3a5a2a', '#2b1d1a'], '*': ['#3a5a2a', '#2b1d1a'] },
  'glowcap-hollow': { [M.moss]: ['#2f4a3a', '#4f6a48'], [M.foliage]: ['#2a2040', '#121020'], '*': ['#2a2040', '#121020'] },
  shardfen: { [M.moss]: ['#3f6a4a', '#2f5a5a'], [M.foliage]: ['#1f3a40', '#0f1a20'], [M.water]: ['#1f3a40', '#2f5a5a'], '*': ['#1f3a40', '#0f1a20'] },
  'cinder-hollow': { [M.glass]: ['#241a1e', '#3a2a2e'], [M.lava]: ['#ff6a1f', '#a8301a'], [M.stone]: ['#3a2a2e', '#5a3a34'], [M.water]: ['#2f6a8a', '#1f3a5a'], '*': ['#3a2a2e', '#241a1e'] },
  'wellstone-ford': { [M.stone]: ['#5a6470', '#9aa4ae'], [M.water]: ['#2f6a8a', '#1f3a5a'], '*': ['#5a6470', '#2a3038'] },
};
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

// Corner heights per cell (x0z0, x1z0, x1z1, x0z1), averaged with neighbours within STEP.
function cornerHeights(level, H) {
  const { w, h } = level, out = new Float32Array(w * h * 4);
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
      out[(z * w + x) * 4 + k] = s / n;
    }
  }
  return out;
}

// Second shade in soft patches: value noise on a 3-tile lattice (6 cells), so the ground reads as
// a few clusters per screen, not a checkerboard.
function patch(cx, cz, seed) {
  const S = 6, gx = cx / S, gz = cz / S, x0 = Math.floor(gx), z0 = Math.floor(gz), fx = gx - x0, fz = gz - z0;
  const v = (x, z) => hash2(x, z, seed);
  const a = v(x0, z0) + (v(x0 + 1, z0) - v(x0, z0)) * fx, b = v(x0, z0 + 1) + (v(x0 + 1, z0 + 1) - v(x0, z0 + 1)) * fx;
  return a + (b - a) * fz;
}
export function terrainColor(place, mat, cx, cz, code) {
  const t = TERRAIN[place] || TERRAIN['ashfern-wood'];
  const pair = t[mat] || t['*'];
  return patch(cx, cz, code * 7 + mat) < 0.68 ? pair[0] : pair[1];
}

function buildTerrainChunks(level, H, C, chunk = 32) {
  const { w, h, layers, navCell: s } = level, out = [];
  const placeOf = (i) => placeOfRegion(layers.region[i]) || 'ashfern-wood';
  for (let cz0 = 0; cz0 < h; cz0 += chunk) for (let cx0 = 0; cx0 < w; cx0 += chunk) {
    const b = createBuilder();
    for (let z = cz0; z < Math.min(h, cz0 + chunk); z++) for (let x = cx0; x < Math.min(w, cx0 + chunk); x++) {
      const i = z * w + x, k = i * 4, m = layers.material[i], code = layers.region[i];
      const col = terrainColor(placeOf(i), m, x, z, code);
      b.setColor(m === M.lava ? [...hexRGB(col), 90] : col).setAttr([m, 0, 0, 0]);
      const X0 = x * s, X1 = (x + 1) * s, Z0 = z * s, Z1 = (z + 1) * s;
      b.poly([[X0, C[k + 3], Z1], [X1, C[k + 2], Z1], [X1, C[k + 1], Z0], [X0, C[k], Z0]]);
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

export function buildMapScene(level, { recipes = {}, buildRecipe = null } = {}) {
  const H = cellHeights(level), C = cornerHeights(level, H);
  const { w, h, navCell: s, layers } = level;
  const heightAt = (x, z) => {
    const cx = Math.min(w - 1, Math.max(0, Math.floor(x / s))), cz = Math.min(h - 1, Math.max(0, Math.floor(z / s)));
    return Math.max(0, H[cz * w + cx]);
  };
  const terrain = buildTerrainChunks(level, H, C).map((c, k) => ({ id: 'map-terrain-' + k, ...c }));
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
    const y = p.recipe === 'crown-ring' ? 0 : heightAt(p.at[0], p.at[1]);
    g.instances.push({ at: p.at, h: (r.displayHeight || 1) * (p.scale || 1), xform: placeMatrix(p.at[0], y, p.at[1], p.yaw || 0, (p.scale || 1) * g.scale) });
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
