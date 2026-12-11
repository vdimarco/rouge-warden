// Builds game/content/map/ardenmere.json from layout.mjs (BIBLE 8), package G1.
// node -B games/hollow-crown/tools/map/build-map.mjs [--check]
//   --check: build and validate, do not write.
// Steps: paint the north half (z < 64) of walk, height, region and brush from the layout, copy it
// to the south half through the point mirror (so the map is exactly point-symmetric), block walkable
// cells that cannot be reached, paint materials per place, then place entities, zones, secret paths,
// lights and props. Runs engine/level validate and exits 1 on any error.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as L from './layout.mjs';
import { encodeLevel, parseLevel, validate } from '../../../../public/hollow-crown/engine/level/index.js';
import { polylineDistance } from '../../../../public/hollow-crown/engine/nav/index.js';
import { createRng } from '../../../../public/hollow-crown/engine/core/rng.js';
import { MATERIALS as M } from '../../../../public/hollow-crown/engine/light/ramps.js';
import { PLACES, PLACE_INDEX, SECRET_PATHS, MIRROR } from '../../../../public/hollow-crown/game/content/places.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../../../public/hollow-crown/game/content/map/ardenmere.json');
const NAV = 0.5, W = L.SIZE / NAV, H = W, N = W * H;
const R = Object.fromEntries(PLACES.map((p) => [p.id, p.region]));
const SECRET_R = Object.fromEntries(SECRET_PATHS.map((s) => [s.id, s.region]));
const dist = (a, x, z) => Math.hypot(x - a[0], z - a[1]);

// Mirror of a region code (places and secret paths).
const MIRROR_CODE = new Uint8Array(256);
for (let i = 0; i < 256; i++) MIRROR_CODE[i] = i;
for (const p of PLACES) MIRROR_CODE[p.region] = R[MIRROR[p.id]];
for (const s of L.SECRETS) { MIRROR_CODE[SECRET_R[s.id]] = SECRET_R[s.mirror]; MIRROR_CODE[SECRET_R[s.mirror]] = SECRET_R[s.id]; }

// ---------- features, both sides ----------
const both = (list) => [...list, ...list.map(L.mirror)];
const BASES = [{ team: 0, c: L.BASE.center, place: 'kilnreach' }, { team: 1, c: L.mirror(L.BASE.center), place: 'mossvault' }];
const BOWLS = [{ c: L.POS.lair, place: 'cinder-hollow' }, { c: L.POS.ford, place: 'wellstone-ford' }];
const MIRROR_JUNGLE = { 'ashfern-wood': 'shardfen', 'kilnmoor-ruins': 'glowcap-hollow' };
const JUNGLE = [];
for (const [place, paths] of Object.entries(L.JUNGLE_PATHS)) {
  JUNGLE.push({ place, paths });
  JUNGLE.push({ place: MIRROR_JUNGLE[place], paths: paths.map(L.mirrorPath) });
}
const CAMPS = [];
for (const [size, list] of Object.entries(L.POS.camps)) for (const at of both(list)) CAMPS.push({ size, at, r: L.CAMP_R[size] });
const SECRETS = [];
for (const s of L.SECRETS) {
  SECRETS.push({ id: s.id, points: s.points });
  SECRETS.push({ id: s.mirror, points: L.mirrorPath(s.points) });
}
const JBRUSH = both(L.JUNGLE_BRUSH), LBRUSH = both(L.LANE_BRUSH);

// Jungle quadrant: the river (x = z) and the Crownscar (x + z = 128) split the map in four.
function quadrant(x, z) {
  if (x < z) return x + z < 128 ? 'ashfern-wood' : 'kilnmoor-ruins';
  return x + z < 128 ? 'glowcap-hollow' : 'shardfen';
}

// ---------- paint one cell (north half) ----------
function paintCell(x, z) {
  const out = { walk: 0, height: 0, region: 0, brush: 0, river: false, lane: null };
  const laneD = L.LANES.map((l) => polylineDistance(l.points, x, z));
  const inLane = L.LANES.findIndex((l, i) => laneD[i] <= l.width / 2);
  const inVerge = L.LANES.findIndex((l, i) => laneD[i] <= l.width / 2 + L.VERGE);
  const riverD = polylineDistance(L.RIVER.points, x, z), inRiver = riverD <= L.RIVER.half;
  const secret = SECRETS.find((s) => polylineDistance(s.points, x, z) <= L.SECRET_HALF);
  const pathD = (j) => Math.min(...j.paths.map((p) => polylineDistance(p, x, z)));
  const margin = x < L.MARGIN || z < L.MARGIN || x > L.SIZE - L.MARGIN || z > L.SIZE - L.MARGIN;
  out.river = inRiver;
  out.lane = inLane >= 0 ? L.LANES[inLane].id : null;

  // Region (priority: base, lair/ford, crownfall, secret, lane band, river, verge and outer edge, jungle).
  const base = BASES.find((b) => dist(b.c, x, z) <= L.BASE.region);
  const bowl = BOWLS.find((b) => dist(b.c, x, z) <= L.BOWL.rim);
  const dC = dist(L.CENTER, x, z);
  if (base) out.region = R[base.place];
  else if (bowl) out.region = R[bowl.place];
  else if (dC <= L.CROWN.region) out.region = R.crownfall;
  else if (secret) out.region = SECRET_R[secret.id];
  else if (inLane >= 0) out.region = R[L.LANES[inLane].id];
  else if (inRiver) out.region = R.silverrun;
  else if (inVerge >= 0) out.region = R[L.LANES[inVerge].id];
  else if ((x < 9 || z < 9) && x + z < 128) out.region = R['old-causeway'];
  else if ((x > 119 || z > 119) && x + z > 128) out.region = R.reedmarch;
  else out.region = R[quadrant(x, z)];

  // Walk and height.
  let walk = 0, height = 0;
  const jungle = JUNGLE.find((j) => j.place === quadrant(x, z));
  const onPath = jungle && pathD(jungle) <= L.PATH_HALF;
  const inCamp = CAMPS.some((c) => dist(c.at, x, z) <= c.r);
  if (margin) walk = 0;
  else if (base && dist(base.c, x, z) <= L.BASE.rim) {
    const d = dist(base.c, x, z);
    if (d <= L.BASE.plateau) { walk = 1; height = 4; }
    else if (inLane >= 0) { walk = 1; height = Math.round((4 * (L.BASE.rampEnd - d)) / (L.BASE.rampEnd - L.BASE.plateau)); }
    else { walk = 0; height = 4; }
  } else if (bowl) {
    const d = dist(bowl.c, x, z);
    walk = d <= L.BOWL.floor || inRiver || secret ? 1 : 0;
  } else if (dC <= L.CROWN.plaza) {
    walk = L.CROWN.legs.some((p) => dist(p, x, z) <= L.CROWN.legBlock) ? 0 : 1;
  } else if (dC <= L.CROWN.region) {
    walk = inLane >= 0 || inRiver ? 1 : 0;
  } else if (secret || inLane >= 0 || inRiver || onPath || inCamp) walk = 1;
  // Ramps keep grading past the rim inside the lane band.
  if (walk && inLane >= 0) for (const b of BASES) {
    const d = dist(b.c, x, z);
    if (d > L.BASE.rim && d < L.BASE.rampEnd) height = Math.max(height, Math.round((4 * (L.BASE.rampEnd - d)) / (L.BASE.rampEnd - L.BASE.plateau)));
  }
  // R2b (CR-game R2-9): open the wall cells where lane creeps stood still for 15 to 43 s (bot.mjs 10).
  if (!walk && !margin && !base && FILLETS.some(([fx, fz, r]) => dist([fx, fz], x, z) <= r)) walk = 1;
  if (walk && inRiver && inLane < 0 && !base) walk = 2; // wading costs more for the path finder
  out.walk = walk; out.height = height;

  // Brush.
  if (walk) {
    if (secret) out.brush = 1;
    else if (dC <= L.CROWN.plaza && (L.CROWN.legs.some((p) => dist(p, x, z) <= L.CROWN.legBrush) || L.CROWN.pockets.some((p) => dist(p, x, z) <= L.CROWN.pocketR))) out.brush = 1;
    else if ((onPath || inCamp) && JBRUSH.some((p) => dist(p, x, z) <= 1.8)) out.brush = 1;
    else if (inLane >= 0 && LBRUSH.some((p) => dist(p, x, z) <= 1.5)) out.brush = 1;
  }
  return out;
}

// Wall cells opened as walk (first half of the map only; the mirror copies them): [x, z, radius].
// (115, 54.25): a 2-cell nub at a jungle path mouth on the Reedmarch (mirror: 13, 73.75 on the Causeway).
// (18, 14.25): the bump on the inside of the Old Causeway bend (mirror: 110, 114).
const FILLETS = [[115, 54.25, 0.4], [18, 14.25, 0.6]];

// ---------- materials per place ----------
// Uses the cell's own region, walk and position (the mirror copy keeps shapes, the look is per place).
function hash2(x, z, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(s, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const ROAD_HALF = 2, KILN_PLAZA = 6;
// Kilnreach fire bowls (on a ring round the base centre) and kiln mouths (lights()).
const KILN_BOWLS = Array.from({ length: 4 }, (_, i) => [L.BASE.center[0] + Math.cos(0.6 + (i / 4) * Math.PI * 2) * 10.5, L.BASE.center[1] + Math.sin(0.6 + (i / 4) * Math.PI * 2) * 10.5])
  .filter(([x, z]) => x > 2.5 && z < 125.5);
const KILN_MOUTHS = [[5, 106], [20, 121]];
function materialOf(code, walk, x, z, cx, cz, river) {
  const place = code >= 1 && code <= PLACES.length ? PLACES[code - 1].id : 'secret';
  const n = hash2(cx >> 1, cz >> 1, code);
  switch (place) {
    case 'kilnreach': {
      // R2b (CR-style R2-4): the terracotta plaza is a disc of 6 tiles round the Hearthstone, with a
      // paving curb, paving roads out along the lanes, paving pads under the fire bowls and kilns, and
      // a moss edge to the rim, so the base is not one orange field (base-kilnreach-night: a warm
      // plaza with green and dark round it). Clay or brick roads and clay pads kept the night base
      // frame over 40% warm.
      if (!walk) return dist(L.BASE.center, x, z) <= L.BASE.rim ? M.brick : M.foliage;
      const d = dist(L.POS.crownstone, x, z);
      if (d <= KILN_PLAZA) return M.clay;
      if (d <= KILN_PLAZA + 1) return M.stone;
      if (L.LANES.some((l) => polylineDistance(l.points, x, z) <= ROAD_HALF)) return M.stone;
      if ([...KILN_BOWLS, ...KILN_MOUTHS].some((p) => dist(p, x, z) <= 2.5)) return M.stone; // paved pads under the fire bowls and kilns
      return M.moss;
    }
    case 'mossvault': return walk ? M.moss : M.wood;
    case 'old-causeway':
      if (!walk) return M.ground;
      if (river) return Math.hypot(x - 15.5, z - 10.5) < 2.2 ? M.water : M.stone; // bridge with a collapsed span
      return polylineDistance(L.LANES[0].points, x, z) <= ROAD_HALF ? M.stone : M.ground;
    // R1 (CR-style 3): lanes are a paved road 4 tiles wide (ROAD_HALF) with grass verges.
    case 'crownscar': return walk ? (polylineDistance(L.LANES[1].points, x, z) <= ROAD_HALF ? M.glass : M.ground) : M.foliage;
    case 'reedmarch':
      if (!walk) return M.foliage;
      if (river) return M.water;
      return polylineDistance(L.LANES[2].points, x, z) < 1.7 ? M.wood : M.moss; // plank road down the middle
    case 'silverrun': return M.water;
    case 'crownfall':
      if (!walk) return M.foliage;
      if (river && polylineDistance(L.LANES[1].points, x, z) > 2.5) return M.water;
      return polylineDistance(L.LANES[1].points, x, z) <= ROAD_HALF ? M.stone : M.ground; // the road through, grass round it (A-01)
    case 'ashfern-wood': return walk ? M.ground : M.foliage;
    case 'kilnmoor-ruins': return walk ? (n < 0.9 ? M.ground : M.brick) : (n < 0.2 ? M.brick : M.foliage);
    case 'glowcap-hollow': return walk ? M.moss : M.foliage;
    case 'shardfen': return walk ? M.moss : (n < 0.25 ? M.water : M.foliage);
    case 'cinder-hollow': {
      if (!walk) return M.stone;
      const d = dist(L.POS.lair, x, z), a = Math.atan2(z - L.POS.lair[1], x - L.POS.lair[0]);
      // The river runs through as a narrow channel on the crater floor (steam where lava meets water).
      if (river && (d > L.BOWL.floor || polylineDistance(L.RIVER.points, x, z) < 1.6)) return M.water;
      const crack = Math.abs(Math.sin(a * 3 + d * 0.9)) < 0.12 && d > 1.2; // lava rivulets running out
      return crack ? M.lava : M.glass;
    }
    case 'wellstone-ford': return walk ? (river && dist(L.POS.ford, x, z) > 2.2 ? M.water : M.stone) : M.stone; // the well-house stands on a stone footing
    default: return M.ground; // secret paths
  }
}

// ---------- build ----------
export function buildMap() {
  const layers = { height: new Uint8Array(N), material: new Uint8Array(N), walk: new Uint8Array(N), region: new Uint8Array(N), brush: new Uint8Array(N) };
  const river = new Uint8Array(N);
  for (let cz = 0; cz < H / 2; cz++) for (let cx = 0; cx < W; cx++) {
    const x = (cx + 0.5) * NAV, z = (cz + 0.5) * NAV, i = cz * W + cx, c = paintCell(x, z);
    layers.walk[i] = c.walk; layers.height[i] = c.height; layers.region[i] = c.region; layers.brush[i] = c.brush; river[i] = c.river ? 1 : 0;
  }
  // Point mirror: cell i <-> N - 1 - i.
  for (let i = N / 2; i < N; i++) {
    const j = N - 1 - i;
    layers.walk[i] = layers.walk[j]; layers.height[i] = layers.height[j]; layers.brush[i] = layers.brush[j];
    layers.region[i] = MIRROR_CODE[layers.region[j]]; river[i] = river[j];
  }
  // Block walkable cells the base cannot reach (8-way without corner cutting, as the nav grid).
  const seen = new Uint8Array(N), q = new Int32Array(N);
  const start = Math.floor(L.POS.crownstone[1] / NAV) * W + Math.floor(L.POS.crownstone[0] / NAV);
  let head = 0, tail = 0; q[tail++] = start; seen[start] = 1;
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];
  while (head < tail) {
    const c = q[head++], x = c % W, z = (c / W) | 0;
    for (let k = 0; k < 8; k++) {
      const nx = x + DX[k], nz = z + DZ[k];
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const j = nz * W + nx;
      if (seen[j] || !layers.walk[j]) continue;
      if (k >= 4 && (!layers.walk[z * W + nx] || !layers.walk[nz * W + x])) continue;
      seen[j] = 1; q[tail++] = j;
    }
  }
  let cut = 0;
  for (let i = 0; i < N; i++) if (layers.walk[i] && !seen[i]) { layers.walk[i] = 0; layers.brush[i] = 0; cut++; }
  for (let cz = 0; cz < H; cz++) for (let cx = 0; cx < W; cx++) {
    const i = cz * W + cx;
    layers.material[i] = materialOf(layers.region[i], layers.walk[i], (cx + 0.5) * NAV, (cz + 0.5) * NAV, cx, cz, river[i]);
  }

  const level = {
    format: 'hollow-crown-map', version: 1, id: 'ardenmere', size: [L.SIZE, L.SIZE], navCell: NAV, w: W, h: H, layers,
    sun: { dir: [-0.55, -0.75, -0.35] },
    lanes: L.LANES.map((l) => ({ id: l.id, points: l.points.map((p) => [...p]), width: l.width })),
    bases: [{ team: 0, at: [...L.POS.crownstone] }, { team: 1, at: L.mirror(L.POS.crownstone) }],
    entities: entities(), zones: zones(), secrets: SECRETS.map((s) => ({ id: s.id, region: SECRET_R[s.id], points: s.points.map((p) => [...p]), width: 2 * L.SECRET_HALF })),
    lights: [], props: [],
  };
  level.lights = lights(level);
  level.props = props(level);
  return { level, cut };
}

// ---------- entities and zones ----------
function entities() {
  const out = [];
  const yaw0 = -Math.PI / 4; // Emberhold faces north-east, toward the enemy
  const add = (prefab, team, at, yaw = yaw0) => out.push({ prefab, team, at: [...at], yaw: +yaw.toFixed(4) });
  const pair = (prefab, at) => { add(prefab, 0, at); add(prefab, 1, L.mirror(at), yaw0 + Math.PI); };
  pair('crownstone', L.POS.crownstone);
  for (const p of L.POS.spires) pair('spire', p);
  pair('fountain', L.POS.fountain);
  pair('shop', L.POS.shop);
  for (const t of Object.values(L.POS.towers)) { pair('watch', t.watch); pair('keep', t.keep); pair('gate', t.gate); }
  for (const [size, list] of Object.entries(L.POS.camps)) for (const at of list) { add('camp-' + size, -1, at, 0); add('camp-' + size, -1, L.mirror(at), Math.PI); }
  add('cindermaw', -1, L.POS.lair, Math.PI / 4);
  add('mirefin', -1, L.POS.ford, Math.PI / 4 + Math.PI);
  return out;
}
function zones() {
  return [
    { id: 'cinder-hollow', kind: 'lair', at: [...L.POS.lair], radius: L.BOWL.floor },
    { id: 'wellstone-ford', kind: 'ford', at: [...L.POS.ford], radius: 4 },
    { id: 'crownfall', kind: 'crownfall', at: [...L.POS.crownfall], radius: L.CROWN.plaza },
  ];
}

// ---------- lights (BIBLE 9.2), per place ----------
// Level light: { at: [x, y, z], color, radius, intensity, steps, flicker, pulse, torch, place, kind }.
function lights(level) {
  const out = [], P = Object.fromEntries(PLACES.map((p) => [p.id, p]));
  const add = (place, k, x, y, z, o = {}) => {
    const s = P[place].lights[k];
    out.push({ at: [+x.toFixed(2), y, +z.toFixed(2)], color: s.color, radius: o.radius ?? s.radius, intensity: o.intensity ?? 1.2, steps: s.steps,
      flicker: s.flicker || 0, pulse: s.pulse || 0, torch: !!s.torch, night: !!s.night, place, kind: o.kind || s.kind, seed: out.length });
  };
  const ring = (c, r, n, a0 = 0) => Array.from({ length: n }, (_, i) => [c[0] + Math.cos(a0 + (i / n) * Math.PI * 2) * r, c[1] + Math.sin(a0 + (i / n) * Math.PI * 2) * r]);
  // Kilnreach: braziers round the plaza, kiln mouths at the rim.
  // Brazier light sits in the bowl (0.8 up) with a wide reach, so the pool shows its 3 or 4 rings.
  // R1 (CR-style 12): the plaza was 7 overlapping discs and washed out. Now four fire bowls and the
  // Hearthstone, each pool at most 3 tiles.
  for (const [x, z] of KILN_BOWLS) add('kilnreach', 0, x, 0.8, z, { radius: 2.5 });
  for (const [x, z] of KILN_MOUTHS) add('kilnreach', 1, x, 0.6, z, { radius: 2, intensity: 0.9 });
  add('kilnreach', 1, L.POS.crownstone[0], 1.6, L.POS.crownstone[1], { radius: 3, intensity: 0.9, kind: 'hearthstone' }); // the Hearthstone glows in the middle
  // Mossvault: lantern pods hang from the trunks, glow mushrooms on the floor.
  const mv = L.mirror(L.BASE.center);
  for (const [x, z] of ring(mv, 10, 6, 0.5)) if (x < 125.5 && z > 2.5) add('mossvault', 1, x, 2.2, z);
  for (const [x, z] of ring(mv, 5.5, 5, 1.1)) add('mossvault', 0, x, 0.3, z);
  const bloom = L.mirror(L.POS.crownstone);
  add('mossvault', 1, bloom[0], 1.8, bloom[1], { radius: 5, intensity: 1, kind: 'bloomstone' }); // the Bloomstone in its root cradle
  // Lanes: lamp posts at the band edge.
  const along = (pts, every, side, fn) => {
    let carry = every / 2;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
      for (let d = carry; d < len; d += every) fn(a[0] + ux * d - uz * side, a[1] + uz * d + ux * side);
      carry = (carry - len) % every; if (carry < 0) carry += every;
    }
  };
  // R4 P4F (M-LAMPS): lamps mark landmarks, not every 4 tiles of road (205 posts were one repeated disc and
  // no help to find your way). A lamp stands at: each tower (on its inner road edge), each jungle path
  // mouth on a lane (on the mouth's side), both heads of the two corner bridges, each lane's exit from a
  // base (a pair), and the Crownfall avenue (both edges every 4 tiles within AVENUE of the ring). Prior
  // art: Kevin Lynch, The Image of the City (1960): paths are remembered by their nodes and landmarks,
  // so lights at the nodes (junctions, gates, crossings) carry the map, a light every few tiles does not.
  const cellAt = (x, z) => Math.floor(z / NAV) * W + Math.floor(x / NAV);
  const lampOk = (x, z) => x > 1 && z > 1 && x < L.SIZE - 1 && z < L.SIZE - 1 && level.layers.material[cellAt(x, z)] !== M.water &&
    L.CROWN.legs.every((p) => Math.hypot(x - p[0], z - p[1]) > 2);
  const EDGE = ROAD_HALF + 0.45, AVENUE = 14, AVE_EDGE = ROAD_HALF - 0.4;
  const lanePlace = { 'old-causeway': 'old-causeway', crownscar: 'crownscar', reedmarch: 'reedmarch' };
  // Nearest point on a lane: [x, z, ux, uz] (unit direction of that segment).
  const onLane = (pts, x, z) => {
    let best = Infinity, out = null;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], bx = b[0] - a[0], bz = b[1] - a[1], len = Math.hypot(bx, bz);
      const t = Math.max(0, Math.min(1, ((x - a[0]) * bx + (z - a[1]) * bz) / (len * len))), px = a[0] + bx * t, pz = a[1] + bz * t, d = Math.hypot(x - px, z - pz);
      if (d < best) { best = d; out = [px, pz, bx / len, bz / len]; }
    }
    return out;
  };
  // A lamp on the road edge next to (x, z): on the side of `toward` (a point), shifted `along` tiles.
  const lampBy = (lane, x, z, toward, along = 0, kind = 0) => {
    const [px, pz, ux, uz] = onLane(lane.points, x, z), qx = px + ux * along, qz = pz + uz * along;
    const nx = -uz, nz = ux, sgn = (toward[0] - qx) * nx + (toward[1] - qz) * nz >= 0 ? 1 : -1;
    const lx = qx + nx * sgn * EDGE, lz = qz + nz * sgn * EDGE;
    if (lampOk(lx, lz)) add(lanePlace[lane.id], kind, lx, kind ? 0.1 : 1.5, lz, kind ? { intensity: 0.7 } : {});
  };
  const LANE = Object.fromEntries(L.LANES.map((l) => [l.id, l]));
  const MIRROR_LANE = { 'old-causeway': 'reedmarch', crownscar: 'crownscar', reedmarch: 'old-causeway' };
  const C = L.CENTER;
  for (const side of [0, 1]) {
    const mp = (p) => (side ? L.mirror(p) : p), ln = (id) => LANE[side ? MIRROR_LANE[id] : id];
    // Towers.
    for (const [id, t] of Object.entries(L.POS.towers)) for (const k of ['watch', 'keep', 'gate']) { const [x, z] = mp(t[k]); lampBy(ln(id), x, z, C, 1.5); }
    // Jungle path mouths (a path end within the lane band plus 3).
    for (const paths of Object.values(L.JUNGLE_PATHS)) for (const path of paths) for (const end of [path[0], path[path.length - 1]]) {
      const [x, z] = mp(end);
      const lane = L.LANES.map((l) => ({ l, d: polylineDistance(l.points, x, z) })).filter((q) => q.d <= q.l.width / 2 + 3).sort((a, b) => a.d - b.d)[0];
      if (lane) lampBy(lane.l, x, z, [x + (x - onLane(lane.l.points, x, z)[0]) * 4 + 1e-3, z + (z - onLane(lane.l.points, x, z)[1]) * 4], 0);
    }
    // Lane exits from the base: a pair where each lane crosses the ramp end.
    const bc = mp(L.BASE.center);
    for (const lane of L.LANES) {
      const pts = side ? lane.points.slice().reverse() : lane.points;
      // first point on the lane RAMP_END + 1 from the base centre
      let at = null;
      for (let i = 1; i < pts.length && !at; i++) {
        const a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let d = 0; d <= len; d += 0.25) { const x = a[0] + ((b[0] - a[0]) * d) / len, z = a[1] + ((b[1] - a[1]) * d) / len; if (Math.hypot(x - bc[0], z - bc[1]) >= L.BASE.rampEnd + 1) { at = [x, z]; break; } }
      }
      if (!at) continue;
      const [px, pz, ux, uz] = onLane(lane.points, at[0], at[1]);
      for (const s of [1, -1]) { const lx = px - uz * s * EDGE, lz = pz + ux * s * EDGE; if (lampOk(lx, lz)) add(lanePlace[lane.id], 0, lx, 1.5, lz); }
    }
  }
  // The corner bridges: a lamp at each bridgehead, on the outer edge of the bend.
  for (const [b, lane] of [[[15.5, 15.5], LANE['old-causeway']], [[112.5, 112.5], LANE.reedmarch]]) for (const along of [-4.5, 4.5]) lampBy(lane, b[0], b[1], [b[0] - (C[0] - b[0]), b[1] - (C[1] - b[1])], along);
  // The Crownfall avenue: both edges of the middle road every 4 tiles within AVENUE of the ring.
  along(L.LANES[1].points, 4, AVE_EDGE, (x, z) => { if (lampOk(x, z) && Math.hypot(x - C[0], z - C[1]) <= AVENUE) add('crownscar', 0, x, 1.5, z); });
  along(L.LANES[1].points.map(([x, z]) => [x + 1.41, z - 1.41]), 4, -AVE_EDGE, (x, z) => { if (lampOk(x, z) && Math.hypot(x - C[0], z - C[1]) <= AVENUE) add('crownscar', 0, x, 1.5, z); });
  along(L.LANES[1].points, 20, -0.8, (x, z) => { if (lampOk(x, z) && Math.hypot(x - 64, z - 64) > 12 && Math.hypot(x - L.BASE.center[0], z - L.BASE.center[1]) > 19 && Math.hypot(x - mv[0], z - mv[1]) > 19) add('crownscar', 1, x, 0.1, z, { intensity: 0.7 }); });
  // Silverrun: bank lanterns.
  // Bank lanterns stand on the bank, 5 tiles off the river line, on both sides.
  for (const [x, z] of [[24.5, 32], [40, 46], [88, 82], [104, 96]]) add('silverrun', 0, x, 1.1, z, { radius: 3.6 });
  // Crownfall (R1, CR-style 4): one faint violet light under the ring, at most 2 tiles; the cracks are
  // emissive on the ring itself, so no cream pools on the ground.
  add('crownfall', 0, 64, 0.3, 64, { radius: 1.8, intensity: 0.5 });
  // Jungles.
  for (const [x, z] of [[28, 61], [17, 46]]) add('ashfern-wood', 0, x, 0.4, z);
  for (const [x, z] of [[52, 101], [74, 98], [63, 92]]) add('kilnmoor-ruins', 0, x, 0.8, z);
  for (const [x, z] of [[70, 23], [57, 40], [66, 39], [52, 31]]) add('glowcap-hollow', 0, x, 2.4, z);
  for (const [x, z] of [[62, 34], [78, 26]]) add('glowcap-hollow', 1, x, 0.6, z);
  for (const [x, z] of [[100, 67], [111, 82], [96, 72], [86, 66]]) add('shardfen', 0, x, 0.9, z);
  for (const [x, z] of [[104, 76], [90, 57]]) add('shardfen', 1, x, 1.2, z);
  // Cinder Hollow: lava rivulets round the floor, the core under the boss.
  for (const [x, z] of ring(L.POS.lair, 3.4, 5, 0.3)) add('cinder-hollow', 0, x, 0.7, z, { intensity: 1.1 });
  add('cinder-hollow', 1, L.POS.lair[0], 0.8, L.POS.lair[1], { intensity: 1.2 });
  // Wellstone Ford: the well-house lantern, one on the bank.
  add('wellstone-ford', 0, 93.5, 1.9, 90.5, { intensity: 1.3 });
  add('wellstone-ford', 0, 88.5, 1.5, 96.5, { intensity: 0.9 });
  return out;
}

// ---------- props, per place ----------
// Scattered on blocked ground on a jittered grid; each place has its own mix (weights). Fixed props
// (the Crown ring, bridges, light holders) are placed first.
const MIX = {
  kilnreach: [['banner-pole', 2], ['chimney', 2], ['bush', 1], ['boulder', 1]],
  mossvault: [['root-trunk', 4], ['mushrooms', 2], ['veil-tree', 2]],
  'old-causeway': [['pine', 5], ['bent-tree', 3], ['boulder', 2], ['milestone', 1], ['banner-pole', 1]],
  crownscar: [['pine', 6], ['glass-rock', 2], ['ruin-arch', 1], ['boulder', 1], ['dead-tree', 1]],
  reedmarch: [['reeds', 6], ['bush', 2], ['dead-tree', 1], ['mossy-rocks', 1]],
  silverrun: [['boulder', 1]],
  crownfall: [['pine', 6], ['ruin-arch', 1], ['ivy-wall', 1], ['boulder', 1], ['crystal-violet', 1]],
  'ashfern-wood': [['ash-tree', 5], ['pine', 2], ['fern', 3], ['boulder', 1]],
  'kilnmoor-ruins': [['ivy-wall', 3], ['bent-tree', 3], ['bush', 2], ['ruin-arch', 1], ['ruin-kiln', 1]],
  'glowcap-hollow': [['mushroom-tree', 4], ['mushrooms', 3], ['veil-tree', 2], ['root-trunk', 1]],
  shardfen: [['veil-tree', 3], ['crystal-teal', 2], ['crystal-sky', 1], ['reeds', 2], ['mossy-rocks', 2]],
  'cinder-hollow': [['glass-rock', 3], ['dead-tree', 2], ['boulder', 1]],
  'wellstone-ford': [['reeds', 3], ['mossy-rocks', 1]],
};
// Lane forest (R1, CR-style 3): within LANE_FOREST tiles of a lane band the forest is tiered pine with
// ruins and stones (A-01), whatever the place; deeper in, each place keeps its own mix.
const LANE_FOREST = 6, LANE_MIX = [['pine', 8], ['ruin-arch', 1], ['ivy-wall', 1], ['boulder', 1], ['bush', 1]];
// R4 P4F (M-TREES): the pine of a tree spot, from a hash of its position (not the rng, so the scatter
// stays as it was): the R3 pine 40%, pine-b to pine-e 15% each (props/pine.js pineVariant).
export const PINES = [['pine', 0.52], ['pine-b', 0.12], ['pine-c', 0.12], ['pine-d', 0.12], ['pine-e', 0.12]];
export function pineAt(x, z) {
  let r = hash2(Math.round(x * 16), Math.round(z * 16), 4441);
  for (const [id, w] of PINES) { if ((r -= w) < 0) return id; }
  return 'pine';
}
// Holders (lamp posts, braziers, ...) R3 placed with the props stream: 205 lamps and 34 others.
const R3_HOLDERS = 239;
// Scale range per recipe (1 = the recipe's display height).
const SCALE = { reeds: [0.8, 1.2], fern: [0.8, 1.2], mushrooms: [0.8, 1.2], bush: [0.8, 1.2] };

function props(level) {
  const { layers } = level, out = [];
  const rng = createRng(20261206).stream('props'), hrng = createRng(20261206).stream('holders');
  const add = (recipe, x, z, yaw = 0, scale = 1) => out.push({ recipe, at: [+x.toFixed(2), +z.toFixed(2)], yaw: +yaw.toFixed(3), scale: +scale.toFixed(3), seed: out.length });
  const cell = (x, z) => Math.floor(z / NAV) * W + Math.floor(x / NAV);
  const blockedAround = (x, z, r) => {
    for (let dz = -r; dz <= r; dz += NAV) for (let dx = -r; dx <= r; dx += NAV) {
      const xx = x + dx, zz = z + dz;
      if (xx < 0 || zz < 0 || xx >= L.SIZE || zz >= L.SIZE) continue;
      if (layers.walk[cell(xx, zz)]) return false;
    }
    return true;
  };
  // Fixed props.
  add('crown-ring', 64, 64, -Math.PI / 4, 1); // arches over the middle lane, plane along the river (user request 2026-12-06)
  add('stone-bridge', 15.5, 15.5, -Math.PI / 4, 1);
  add('plank-bridge', 112.5, 112.5, -Math.PI / 4, 1);
  add('well-house', 93.5, 90.5, 0.3, 1);
  add('root-bridge', 115, 23, Math.PI / 4, 1);
  for (const l of level.lights) {
    const [x, , z] = l.at;
    const holder = { 'lamp post': 'lamp-post', 'broken lamp post': 'lamp-post', 'lantern post': 'lamp-post', 'bank lantern': 'lamp-post', brazier: 'brazier',
      'lantern pod': 'pod-lantern', 'glow mushrooms': 'mushrooms', 'charcoal pit': 'charcoal-pit', 'smouldering kiln': 'ruin-kiln', 'kiln mouth': 'ruin-kiln',
      'giant mushroom cap': 'mushroom-tree', 'small caps': 'mushrooms', 'crystal cluster': 'crystal-teal', 'sky crystal': 'crystal-sky' }[l.kind];
    if (holder) add(holder, x, z, hrng.range(0, 6.28), 1);
  }
  // R4 P4F: the holders take their turn from their own stream; the props stream skips the 239 draws the R3
  // holders took, so the scatter below (trees, rocks, verge plants) stays where it was.
  for (let k = 0; k < R3_HOLDERS; k++) rng.range(0, 6.28);
  // Plank road pieces along the Reedmarch, torches at the Kilnreach gate ramps.
  for (let x = 40; x <= 104; x += 8) add('plank-road', x, 119, 0, 1);
  for (let z = 40; z <= 104; z += 8) add('plank-road', 119, z, Math.PI / 2, 1);
  for (const [x, z] of [[8.5, 99], [15.5, 97.5], [29, 112.5], [29.5, 120], [23, 98], [31, 105]]) add('torch', x, z, 0, 1);
  // Scatter.
  const weights = Object.fromEntries(Object.entries(MIX).map(([k, v]) => [k, { list: v, sum: v.reduce((s, e) => s + e[1], 0) }]));
  const step = 1.9;
  for (let gz = step / 2; gz < L.SIZE; gz += step) for (let gx = step / 2; gx < L.SIZE; gx += step) {
    const x = gx + rng.range(-0.8, 0.8), z = gz + rng.range(-0.8, 0.8);
    if (x < 0.5 || z < 0.5 || x > L.SIZE - 0.5 || z > L.SIZE - 0.5) continue;
    const code = layers.region[cell(x, z)], place = code >= 1 && code <= PLACES.length ? PLACES[code - 1].id : null;
    if (!place) continue;
    const mix = weights[place];
    if (!blockedAround(x, z, 0.5)) continue;
    if (place === 'silverrun' && rng.float() > 0.2) continue;
    const nearLane = !['kilnreach', 'mossvault', 'silverrun'].includes(place) && L.LANES.some((l) => polylineDistance(l.points, x, z) < l.width / 2 + LANE_FOREST);
    const list = nearLane ? LANE_MIX : mix.list, sum = list.reduce((a, e) => a + e[1], 0);
    let r = rng.float() * sum, pick = list[0][0];
    for (const [id, wgt] of list) { if ((r -= wgt) < 0) { pick = id; break; } }
    // Tall trees keep off the edge next to walkable ground, so they do not hide the paths.
    const s = SCALE[pick] || [0.85, 1.15];
    add(pick === 'pine' ? pineAt(x, z) : pick, x, z, rng.range(0, Math.PI * 2), rng.range(s[0], s[1]));
  }
  // A second, offset row of pines in the lane forest (A-01 is dense pine on both sides of the road).
  for (let gz = step; gz < L.SIZE; gz += step) for (let gx = step; gx < L.SIZE; gx += step) {
    const x = gx + rng.range(-0.6, 0.6), z = gz + rng.range(-0.6, 0.6);
    if (x < 0.5 || z < 0.5 || x > L.SIZE - 0.5 || z > L.SIZE - 0.5 || rng.float() > 0.7) continue;
    const code = layers.region[cell(x, z)], place = code >= 1 && code <= PLACES.length ? PLACES[code - 1].id : null;
    if (!place || ['kilnreach', 'mossvault', 'silverrun'].includes(place) || !blockedAround(x, z, 0.5)) continue;
    if (!L.LANES.some((l) => polylineDistance(l.points, x, z) < l.width / 2 + LANE_FOREST)) continue;
    add(pineAt(x, z), x, z, rng.range(0, Math.PI * 2), rng.range(0.8, 1.1));
  }
  // Ground props on the lane verges (R1, CR-style 1): small ferns and stones on the grass between the
  // road and the band edge, about one per 5 tiles of verge. Visual only (units walk through them).
  for (const lane of L.LANES) {
    const pts = lane.points;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
      for (let d = 1; d < len; d += 1.7) for (const side of [1, -1]) {
        if (rng.float() > 0.55) continue;
        const off = side * rng.range(ROAD_HALF + 0.9, lane.width / 2 - 0.2), x = a[0] + ux * d - uz * off, z = a[1] + uz * d + ux * off;
        if (x < 1 || z < 1 || x > L.SIZE - 1 || z > L.SIZE - 1) continue;
        const c = cell(x, z), mat = layers.material[c];
        if (!layers.walk[c] || mat === M.water || mat === M.wood) continue;
        const k = rng.float();
        if (k < 0.55) add('fern', x, z, rng.range(0, 6.28), rng.range(0.45, 0.7));
        else if (k < 0.85) add('boulder', x, z, rng.range(0, 6.28), rng.range(0.22, 0.35));
        else add('mushrooms', x, z, rng.range(0, 6.28), rng.range(0.5, 0.7));
      }
    }
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const t = Date.now();
  const { level, cut } = buildMap();
  const json = encodeLevel(level);
  const text = JSON.stringify(json);
  const errors = validate(parseLevel(json));
  console.log(`built in ${Date.now() - t} ms: ${text.length} bytes, ${level.entities.length} entities, ${level.props.length} props, ${level.lights.length} lights, ${cut} unreachable cells blocked`);
  if (errors.length) { console.error('validate:\n  ' + errors.join('\n  ')); process.exit(1); }
  console.log('validate: ok');
  if (!process.argv.includes('--check')) { fs.writeFileSync(OUT, text); console.log('wrote ' + path.relative(process.cwd(), OUT)); }
}
