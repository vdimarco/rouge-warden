// Primitive stand-in models for the engine testbed scenes (package EI). Built with engine/mesh
// primitives, colored from the LOCKED palette. G1, G2a, G2b and G2c replace these with recipes.
// Every builder returns mesh data (engine/mesh format) with its base at y = 0.
import {
  box, cylinder, cone, sphere, lathe, plane, merge, transform, setColor, setMaterial, setBone, paint, flatNormals,
} from '../../engine/mesh/index.js';
import { MATERIALS as M } from '../../engine/light/index.js';

// Column-major 4x4: scale s, then rotate pitch (about X), roll (about Z), yaw (about Y), then move.
export function mat(x = 0, y = 0, z = 0, o = {}, out = new Float32Array(16)) {
  const s = o.s ?? 1, sx = (o.sx ?? 1) * s, sy = (o.sy ?? 1) * s, sz = (o.sz ?? 1) * s;
  const cy = Math.cos(o.yaw || 0), syw = Math.sin(o.yaw || 0);
  const cp = Math.cos(o.pitch || 0), sp = Math.sin(o.pitch || 0);
  const cr = Math.cos(o.roll || 0), sr = Math.sin(o.roll || 0);
  // R = Ry * Rx * Rz
  const r00 = cy * cr + syw * sp * sr, r01 = -cy * sr + syw * sp * cr, r02 = syw * cp;
  const r10 = cp * sr, r11 = cp * cr, r12 = -sp;
  const r20 = -syw * cr + cy * sp * sr, r21 = syw * sr + cy * sp * cr, r22 = cy * cp;
  out[0] = r00 * sx; out[1] = r10 * sx; out[2] = r20 * sx; out[3] = 0;
  out[4] = r01 * sy; out[5] = r11 * sy; out[6] = r21 * sy; out[7] = 0;
  out[8] = r02 * sz; out[9] = r12 * sz; out[10] = r22 * sz; out[11] = 0;
  out[12] = x; out[13] = y; out[14] = z; out[15] = 1;
  return out;
}

const part = (mesh, color, material, m, emissive = 0) => {
  const out = transform(mesh, m);
  setColor(out, color, emissive ? Math.round(255 * (1 - emissive)) : 255);
  return setMaterial(out, material);
};
// Primitives are centred on the origin: lift by half the height so the base sits on y = 0.
const up = (h) => h / 2;

// ---------- ground ----------
// A square of ground (n x n tiles, centred on cx, cz) with an optional river trough. The lane is not
// painted here: laneStrip() lays it on top, so its edges are clean lines (R0a CR-style 12).
// river: { a:[x,z], b:[x,z], w } segment in world tiles. The bed slopes from the bank to riverDepth at
// the middle, so the water pass finds every depth band and a shore line for foam (R0a CR-style 6).
// Grass is one color (R0a CR-style 2: no per-tile shade; terrain color comes from light).
function segDist(px, pz, s) {
  const ax = s.a[0], az = s.a[1], dx = s.b[0] - ax, dz = s.b[1] - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}
const hash = (x, z) => {
  let h = Math.imul((x | 0) * 374761393 + (z | 0) * 668265263, 1274126177) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) / 4294967296;
};

// Bed height at distance d from the river line: 0 on the bank, a smooth slope to -depth at the middle.
// bankJit: extra bank width at this spot (tiles), so the shore line is not straight.
export function riverBed(d, river, depth, bankJit = 0) {
  const edge = river.w * 0.5 + (river.bank ?? 1.2) + bankJit;
  if (d >= edge) return 0;
  const t = 1 - d / edge; // 0 at the bank top, 1 in the middle
  return -depth * Math.min(1, t * (2 - t) * 1.15);
}

// Smooth 1D value noise in -1..1 (cubic between hashed integer points).
function noise1(t, seed) {
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
  const a = hash(i, seed) * 2 - 1, b = hash(i + 1, seed) * 2 - 1;
  return a + (b - a) * u;
}
// Extra bank width along the river: two octaves, about +-0.75 tiles (R0b CR-style 6).
export function bankJitter(px, pz, river, side) {
  const dx = river.b[0] - river.a[0], dz = river.b[1] - river.a[1], len = Math.hypot(dx, dz);
  const t = ((px - river.a[0]) * dx + (pz - river.a[1]) * dz) / len;
  const seed = side > 0 ? 17 : 29;
  return 0.5 * noise1(t * 0.55, seed) + 0.25 * noise1(t * 1.7, seed + 5);
}

export function ground(o) {
  const n = o.size, div = o.div || n, cx = o.center[0], cz = o.center[1];
  const g = plane(n, n, div);
  const P = g.positions;
  const bed = o.riverDepth ?? 2;
  // Jitter the grid points (a third of a cell) so the banks do not follow the mesh grid as a regular
  // sawtooth (R0b CR-style 6); flat grass stays flat, so it does not change its shade.
  const cell = n / div, jit = o.river ? cell * 0.35 : 0;
  for (let i = 0; i < P.length; i += 3) {
    P[i] += cx; P[i + 2] += cz;
    if (!o.river) continue;
    const kx = Math.round(P[i] * 8), kz = Math.round(P[i + 2] * 8);
    P[i] += (hash(kx, kz + 11) - 0.5) * 2 * jit; P[i + 2] += (hash(kx + 7, kz) - 0.5) * 2 * jit;
    const r = o.river, side = (P[i] - r.a[0]) * (r.b[1] - r.a[1]) - (P[i + 2] - r.a[1]) * (r.b[0] - r.a[0]);
    P[i + 1] = riverBed(segDist(P[i], P[i + 2], r), r, bed, bankJitter(P[i], P[i + 2], r, side));
  }
  const flat = flatNormals(g);
  const colors = o.colors;
  const painted = paint(flat, (p) => {
    if (o.river && p[1] < -0.12) return p[1] < -bed * 0.55 ? colors.bed : colors.bank;
    return colors.grass;
  }, { perFace: true });
  // Grass is ground material; the river bed and banks are stone.
  const A = painted.attrs;
  for (let i = 0; i < painted.positions.length / 3; i++) A[i * 4] = painted.positions[i * 3 + 1] < -0.12 ? M.stone : M.ground;
  return painted;
}

// The lane as a strip on the ground: fill on the night road ramp and a thin edge-stone line on both
// sides (A-01 road: dark violet fill, lit stone edges). lane: { a, b, w }; cut: [[t0, t1], ...] spans
// (tiles along the lane) left out, e.g. where a bridge crosses water.
export function laneStrip(lane, colors, cut = []) {
  const dx = lane.b[0] - lane.a[0], dz = lane.b[1] - lane.a[1], len = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz), ux = dx / len, uz = dz / len;
  const spans = [];
  let t = 0;
  for (const [c0, c1] of cut.slice().sort((p, q) => p[0] - q[0])) { if (c0 > t) spans.push([t, c0]); t = Math.max(t, c1); }
  if (t < len) spans.push([t, len]);
  const parts = [];
  const lx = Math.cos(yaw), lz = -Math.sin(yaw); // the lane's side direction (model +x after yaw)
  for (const [t0, t1] of spans) {
    const L = t1 - t0, mx = lane.a[0] + ux * (t0 + L / 2), mz = lane.a[1] + uz * (t0 + L / 2);
    // fill: dark stones in irregular runs of the two road shades
    const runs = Math.max(1, Math.round(L / 1.3));
    for (let k = 0; k < runs; k++) {
      const s0 = t0 + (k * L) / runs, sl = L / runs, h = hash(k * 13 + 7, Math.round(t0 * 3));
      const cxk = lane.a[0] + ux * (s0 + sl / 2), czk = lane.a[1] + uz * (s0 + sl / 2);
      parts.push(part(box(lane.w, 0.04, sl), h < 0.35 ? colors.laneDark : colors.lane, M.stone, mat(cxk, 0.02, czk, { yaw })));
    }
    // edge stones, about 1 low-res px wide at default zoom
    for (const s of [-1, 1]) {
      const ex = mx + lx * s * (lane.w / 2), ez = mz + lz * s * (lane.w / 2);
      parts.push(part(box(0.1, 0.07, L), colors.laneEdge, M.stone, mat(ex, 0.035, ez, { yaw })));
    }
  }
  return merge(parts);
}

// Stone paving: a slab of square stones with dark joints (B-05 lane).
export function paving(w, d, colors) {
  const parts = [];
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
    const h = hash(x * 7 + 3, z * 11 + 5);
    const c = h < 0.25 ? colors.dark : h > 0.8 ? colors.light : colors.mid;
    parts.push(part(box(0.9, 0.12, 0.9), c, M.stone, mat(x - w / 2 + 0.5, 0.06, z - d / 2 + 0.5)));
  }
  parts.push(part(box(w, 0.04, d), colors.joint, M.stone, mat(0, 0.02, 0)));
  return merge(parts);
}

export function waterPlane(w, d) {
  return setMaterial(setColor(plane(w, d, 1), '#2f6a8a'), M.water);
}

// ---------- props ----------
// Pines on the dark blue-green ink ramp (#192737 / #232e43 / #284157), not the grass ramp, so they
// keep their own colors against the ground at dusk and night (A-01 pines are dark blue-green on olive;
// R0b CR-style 3). The top tier is the lightest, so the key light picks it out.
export function pine(seed = 0) {
  const h = 0.85 + hash(seed, 7) * 0.4;
  return merge(
    part(cylinder(0.14, 0.7, 6), '#3a2a20', M.wood, mat(0, up(0.7), 0)),
    part(cone(0.95, 1.4, 7), '#192737', M.foliage, mat(0, 0.5 + 0.7, 0, { s: h })),
    part(cone(0.75, 1.2, 7), '#232e43', M.foliage, mat(0, (1.25 + 0.6) * h, 0, { s: h })),
    part(cone(0.5, 1.0, 7), '#284157', M.foliage, mat(0, (1.95 + 0.5) * h, 0, { s: h })),
  );
}

export function lampPost() {
  return merge(
    part(box(0.14, 1.2, 0.14), '#48464c', M.metal, mat(0, up(1.2), 0)),
    part(box(0.3, 0.08, 0.3), '#352f41', M.metal, mat(0, 1.24, 0)),
  );
}
// The lamp head has no baked glow: the scene gives it `torch: 0.9`, so it glows only with the torches
// (R0b CR-style 9).
export function lampHead() { return part(box(0.24, 0.26, 0.24), '#ffd27a', M.glass, mat(0, up(0.26), 0)); }

// The Emberhold Watch stand-in: brick shaft, lantern room, red cone roof. The glowing windows are a
// separate mesh (watchWindows) that the scene lights with the torches.
export function watch() {
  return merge(
    part(lathe([[1.0, 0], [0.95, 0.4], [0.8, 3.8], [0.95, 4.0]], 10, { offset: 0.5 }), '#9c4a2f', M.brick, mat()),
    part(cylinder(0.78, 0.9, 10), '#5a2e22', M.brick, mat(0, 4.0 + 0.45, 0)),
    part(cone(1.1, 1.5, 10), '#8a2f2a', M.clay, mat(0, 4.9 + 0.75, 0)),
    part(box(0.5, 0.9, 0.08), '#2b1d1a', M.wood, mat(0, 0.45, 0.93)),
  );
}
export function watchWindows() {
  return merge(
    part(box(0.5, 0.5, 0.1), '#ffb347', M.glass, mat(0, 4.45, 0.78)),
    part(box(0.1, 0.5, 0.5), '#ffb347', M.glass, mat(0.78, 4.45, 0)),
    part(box(0.1, 0.5, 0.5), '#ffb347', M.glass, mat(-0.78, 4.45, 0)),
  );
}

// The Crown ring stand-in: a large upright broken ring of lit stone blocks (LOCKED: hollow broken ring
// of stone, thin cracks with a cream core and violet edges; A-01 shows it about half the frame high,
// the brightest form). Radius 4.5 tiles, so it stands with a leg on each bank of the river; blocks on
// the light end of the stone ramp (#5d605c, #979779, #bdb6a8); 8 crack strips, 3 px violet edge and a
// 2 px cream core on both faces; two gaps; the legs go below the ground (R0b CR-style 4).
// The ring lies in its model x-y plane; the caller's yaw turns it.
export function crownRing() {
  const R = 4.5, cy = 3.7, n = 26, depth = 1.2, parts = [];
  const ramp = ['#979779', '#5d605c', '#bdb6a8', '#979779', '#5d605c'];
  const gaps = new Set([5, 18]);
  const cracks = new Set([1, 3, 8, 10, 12, 15, 21, 23]);
  for (let k = 0; k < n; k++) {
    if (gaps.has(k)) continue;
    const a = (k / n) * Math.PI * 2;
    const x = Math.sin(a) * R, y = cy + Math.cos(a) * R;
    if (y < -0.5) continue;
    const arc = (Math.PI * 2 * R) / n, h = hash(k, 31);
    const rad = 1.15 + h * 0.3; // thick enough to hold 5% of the lane-dusk frame (R0b CR-style 4)
    parts.push(part(box(arc * 0.94, rad, depth), ramp[k % ramp.length], M.stone, mat(x, y, 0, { roll: -a })));
    if (cracks.has(k)) {
      // violet edge with a cream core running across the block, on both faces
      const off = (h - 0.5) * arc * 0.4, cx = x + Math.cos(a) * off, cyy = y - Math.sin(a) * off;
      parts.push(part(box(0.32, rad * 0.92, depth + 0.04), '#b07aff', M.crystal, mat(cx, cyy, 0, { roll: -a }), 0.85));
      parts.push(part(box(0.14, rad * 0.96, depth + 0.08), '#fff0c0', M.crystal, mat(cx, cyy, 0, { roll: -a }), 0.95));
    }
  }
  return merge(parts);
}

export function ruin(seed = 0) {
  const parts = [];
  const n = 2 + Math.floor(hash(seed, 3) * 3);
  for (let i = 0; i < n; i++) {
    const h = 0.5 + hash(seed, i) * 1.4;
    parts.push(part(box(0.7, h, 0.6), i % 2 ? '#5d605c' : '#979779', M.stone, mat(i * 0.75 - n * 0.35, up(h), hash(i, seed) * 0.3)));
  }
  return merge(parts);
}

export function rock(seed = 0) {
  return part(sphere(0.45 + hash(seed, 1) * 0.3, 0), hash(seed, 2) < 0.5 ? '#5d605c' : '#48464c', M.stone, mat(0, 0.25, 0, { sy: 0.7 }));
}

export function crystal() {
  return merge(
    part(cylinder(0.03, 1.2, 4), '#352f41', M.metal, mat(0, 0.6, 0)),
    part(sphere(0.38, 0), '#5ff2e0', M.crystal, mat(0, -0.1, 0, { sy: 1.6 }), 0.8),
  );
}

// A glowing bolt in flight (fire or teal).
export function orb(color) { return part(sphere(0.22, 1), color, M.lava, mat(0, 0, 0), 0.95); }

export function brazier() {
  return merge(
    part(cylinder(0.3, 0.7, 6), '#48464c', M.metal, mat(0, 0.35, 0)),
    part(cylinder(0.42, 0.2, 6), '#352f41', M.metal, mat(0, 0.8, 0)),
    part(sphere(0.28, 0), '#ff8a2a', M.lava, mat(0, 0.95, 0), 0.95),
  );
}

// ---------- units (rigid stand-ins; G2b replaces them) ----------
// Kilnguard stand-in: clay body, head, round shield. team color goes on the shield rim.
export function creep(team) {
  const body = team === 0 ? '#c8703f' : '#7a5a3a';
  const trim = team === 0 ? '#ff8a2a' : '#5ff2e0';
  return merge(
    part(cylinder(0.32, 0.6, 7), body, M.clay, mat(0, 0.45, 0)),
    part(sphere(0.22, 0), body, M.clay, mat(0, 0.95, 0)),
    part(cylinder(0.08, 0.3, 5), '#5a2e22', M.clay, mat(-0.15, 0.12, 0)),
    part(cylinder(0.08, 0.3, 5), '#5a2e22', M.clay, mat(0.15, 0.12, 0)),
    part(cylinder(0.3, 0.06, 8), '#5a2e22', M.wood, mat(0.36, 0.55, 0.12, { roll: Math.PI / 2 })),
    part(cylinder(0.12, 0.07, 6), trim, M.metal, mat(0.4, 0.55, 0.12, { roll: Math.PI / 2 })),
  );
}
// Ranged creep stand-in (hooded caster).
export function caster(team) {
  const robe = team === 0 ? '#9c4a2f' : '#6a4aa8';
  return merge(
    part(cone(0.36, 0.9, 7), robe, M.cloth, mat(0, 0.45, 0)),
    part(sphere(0.2, 0), robe, M.cloth, mat(0, 0.95, 0)),
    part(box(0.18, 0.1, 0.05), '#f2ead8', M.skin, mat(0, 0.93, 0.18)),
  );
}
// Siege stand-in: the clay pot on legs of B-05.
export function siege() {
  return merge(
    part(lathe([[0, 0], [0.55, 0.2], [0.7, 0.7], [0.45, 1.25], [0.35, 1.4], [0.42, 1.5], [0, 1.5]], 9, { offset: 0.5 }), '#c8703f', M.clay, mat(0, 0.35, 0)),
    part(cylinder(0.11, 0.5, 5), '#9c4a2f', M.clay, mat(-0.3, 0.25, 0)),
    part(cylinder(0.11, 0.5, 5), '#9c4a2f', M.clay, mat(0.3, 0.25, 0)),
    part(sphere(0.16, 0), '#ffb347', M.lava, mat(0, 1.0, 0.62), 0.9),
  );
}
// Hero stand-in (2.4 tiles display height): body, head and a glowing chest light.
export function hero(team) {
  const c = team === 0 ? '#b8862f' : '#3b6a47';
  return merge(
    part(cylinder(0.22, 0.8, 6), '#4a3a30', M.cloth, mat(0, 0.4, 0)),
    part(cylinder(0.4, 0.8, 8), c, M.metal, mat(0, 1.2, 0)),
    part(sphere(0.26, 0), '#c8703f', M.skin, mat(0, 1.85, 0)),
    part(box(0.18, 0.18, 0.06), team === 0 ? '#ff8a2a' : '#5ff2e0', M.glass, mat(0, 1.25, 0.4), 0.9),
  );
}

export function bush(seed = 0) {
  return part(sphere(0.55 + hash(seed, 4) * 0.2, 1), '#232e43', M.foliage, mat(0, 0.35, 0, { sy: 0.7 }));
}

// ---------- rigged units (animated stand-ins; G2a and G2b replace them with recipes) ----------
// One box per bone, laid along the bone's rest tip and bound to that bone, so the GPU skins it with the
// animator's bone rows (engine/render bones.js, rig.solve). Model units, feet at y = 0, +z forward.
// look: { body, limb, leg, head, accent, glow } palette colors.
const FLAT = /^(wing|robe|coat|apron|scarf|halo|mane|quills|cloak)/;
const GLOWS = /^(kiln|lantern|halo|shard|smoke)/;
function boneWidth(n, H) {
  if (n === 'root') return 0;
  if (/^(spine|chest)$/.test(n)) return 0.12 * H;
  if (n === 'head') return 0.1 * H;
  if (n === 'neck') return 0.05 * H;
  if (/^(thigh|upperArm)/.test(n)) return 0.05 * H;
  if (/^(stoker\.spine|bellows|kiln)/.test(n)) return 0.1 * H;
  if (FLAT.test(n)) return 0.07 * H;
  return 0.04 * H;
}
function boneColor(n, look) {
  if (n === 'weapon') return look.weapon || '#979779';
  if (GLOWS.test(n)) return look.glow;
  if (n === 'head' || n === 'stoker.head') return look.head;
  if (/^(upperArm|foreArm|hand|claw|stoker\.arm)/.test(n)) return look.limb;
  if (/^(thigh|shin|foot|stoker\.leg)/.test(n)) return look.leg || look.limb;
  if (/^(spine|chest|neck|stoker\.spine|stoker\.root)$/.test(n)) return look.body;
  return look.accent;
}
function boneMaterial(n) {
  if (n === 'weapon') return M.metal;
  if (GLOWS.test(n)) return M.lava;
  if (/^(wing|antenna)/.test(n)) return M.glass;
  if (/^(robe|coat|apron|scarf|hat|cloak)/.test(n)) return M.cloth;
  if (/^moss/.test(n)) return M.moss;
  return M.clay;
}
// Column-major matrix that maps the unit box onto a bone: y along dir (length len), x and z across.
function alongMat(cx, cy, cz, dx, dy, dz, w, len, flat, out = new Float32Array(16)) {
  let ux = 0, uy = 1, uz = 0;
  if (Math.abs(dy) > 0.9) { ux = 1; uy = 0; uz = 0; }
  // a = up x dir, b = dir x a
  let ax = uy * dz - uz * dy, ay = uz * dx - ux * dz, az = ux * dy - uy * dx;
  const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al;
  const bx = dy * az - dz * ay, by = dz * ax - dx * az, bz = dx * ay - dy * ax;
  const wa = 2 * w, wb = 2 * w * (flat ? 0.3 : 1);
  out[0] = ax * wa; out[1] = ay * wa; out[2] = az * wa; out[3] = 0;
  out[4] = dx * len; out[5] = dy * len; out[6] = dz * len; out[7] = 0;
  out[8] = bx * wb; out[9] = by * wb; out[10] = bz * wb; out[11] = 0;
  out[12] = cx; out[13] = cy; out[14] = cz; out[15] = 1;
  return out;
}
export function rigStandin(rig, look) {
  const H = rig.height, R = rig.rest, parts = [];
  const add = (mesh, j) => { setBone(mesh, j); parts.push(mesh); };
  for (let j = 0; j < rig.count; j++) {
    const n = rig.names[j];
    const tx = rig.tip[j * 3], ty = rig.tip[j * 3 + 1], tz = rig.tip[j * 3 + 2];
    const len = Math.hypot(tx, ty, tz), w = boneWidth(n, H);
    if (w <= 0) continue;
    const px = R[j * 12 + 3], py = R[j * 12 + 7], pz = R[j * 12 + 11];
    const L = Math.max(len, 0.05 * H), d = len > 1e-4 ? [tx / len, ty / len, tz / len] : [0, 1, 0];
    const m = alongMat(px + d[0] * L / 2, py + d[1] * L / 2, pz + d[2] * L / 2, d[0], d[1], d[2], w, L, FLAT.test(n));
    const glow = GLOWS.test(n) ? 0.85 : 0;
    add(part(box(1, 1, 1), boneColor(n, look), boneMaterial(n), m, glow), j);
    if (n === 'chest') {
      // faction mark on the chest front (team light color, emissive)
      add(part(box(0.08 * H, 0.08 * H, 0.03 * H), look.glow, M.glass, mat(px + d[0] * L * 0.6, py + d[1] * L * 0.6, pz + w + 0.01 * H), 0.9), j);
    }
  }
  return merge(parts);
}

export const BUILDERS = { pine, lampPost, lampHead, watch, watchWindows, crownRing, ruin, rock, crystal, brazier, creep, caster, siege, hero, bush, orb };
export { hash as standHash, segDist, alongMat };
