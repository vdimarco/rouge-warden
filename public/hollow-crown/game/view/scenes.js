// Engine testbed scenes (package EI), built from primitive stand-ins:
//   lane-dusk   A-01 framing: lane and river crossing under the Crown ring, a Watch, lamps, pines, ruins
//   clash-night B-05 framing: two waves meet on a paved lane by a stream, at night
//   day         lane-dusk content at Day (C-01 colors)
//   fight       perf scene: 200 moving units (16 animated), 64 lights, about 400 particles and 20 damage numbers at night
// A scene is { time (cycle seconds for the mood), camera:[x,z], scene (for view.load), units, explored }.
// units: [kind, team, x, z, { vx, vz, range }]. explored: fog discs drawn once as already seen.
import * as S from './standins.js';

const C = [64, 64];
const D45 = Math.PI / 4;

// Deterministic scatter (mulberry32) so the testbeds look the same every run.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Lamps are torches (lit at dusk and night only). Radius 2.4 keeps pools about a lamp apart
// (R0a CR-style 3). Particle colors are palette colors (R0a CR-style 14).
const LAMP_LIGHT = { color: '#ffb347', intensity: 1.25, radius: 2.4, steps: 4, flicker: 0.08, torch: true };
const EMBERS = { size: [1, 1], life: 1.4, speed: 0.35, gravity: -0.25, drag: 0.6, colors: ['#fff1c9', '#ffd27a', '#ffb347'], blend: 'add' };
const MOTES = { size: [1, 1], life: 2.2, speed: 0.25, gravity: -0.05, drag: 0.3, colors: ['#5ff2e0', '#3d818c'], blend: 'add' };
const SMOKE = { size: [1, 2], life: 2.5, speed: 0.4, gravity: -0.3, drag: 0.4, colors: ['#48464c', '#352f41'], blend: 'cut' };
const SPARKS = { size: [1, 2], life: 0.5, speed: 2.2, gravity: 2, drag: 0.8, colors: ['#fff1c9', '#ffd27a', '#ffb347'], blend: 'add' };
const TEAL_SPARKS = { size: [1, 2], life: 0.5, speed: 2.2, gravity: 2, drag: 0.8, colors: ['#c8fff4', '#5ff2e0', '#3d818c'], blend: 'add' };

// Ground colors from the palette: one grass color, the night road ramp for the lane (A-01 road
// #1f1733 family), stone edges, a stone river bed (R0a CR-style 2, 12).
const COLORS_DUSK = {
  grass: '#2d5837', lane: '#241c34', laneDark: '#151c33', laneEdge: '#48464c',
  bank: '#48464c', bed: '#352f41',
};
// Object ids (8 bits): ground 1, lane strip 1 (no seam lines), bridge 2, ring 3, Watch 4, bolts 5 to 7,
// water 8, crystals 9 and 10; every other static gets its own id from 11 to 139 (R0b CR-style 3: lamps
// and pines shared ids before, so no edge was drawn between them); units use 140 and up (scene.js).
// ids() -> a counter that hands out the prop ids in order.
const PROP_ID0 = 11, PROP_IDS = 129;
function ids() { let n = 0; return () => PROP_ID0 + (n++ % PROP_IDS); }

// Lamps on both sides of a lane segment every `step` tiles, skipping `skip(x, z)` spots.
function lampsAlong(lane, step, side, skip, out) {
  const dx = lane.b[0] - lane.a[0], dz = lane.b[1] - lane.a[1], len = Math.hypot(dx, dz);
  const ux = dx / len, uz = dz / len, px = -uz, pz = ux;
  for (let t = step / 2; t < len; t += step) {
    for (const s of [-1, 1]) {
      const x = lane.a[0] + ux * t + px * side * s, z = lane.a[1] + uz * t + pz * side * s;
      if (!skip(x, z)) out.push([x, z]);
    }
  }
  return out;
}

// Lane speeds and ranges (BIBLE 5: creeps walk 4.5 tiles/s; heroes 5.2 to 5.8): a mover bounces
// inside `range` of its home, a walk of 2 x range between turns, which is at least 2 stride cycles of
// its clip (R0b CR-motion 8).
const CREEP_SPEED = 4.5, RS2 = Math.SQRT1_2;

function laneDusk(o = {}) {
  const lane = { a: [40, 88], b: [88, 40], w: 3.6 };
  const river = { a: [40, 40], b: [88, 88], w: 4.2 };
  const r = rng(11), pid = ids();
  const statics = [], lights = [], emitters = [];
  statics.push({ mesh: 'ground-a01', make: () => S.ground({ size: 52, div: 104, center: C, river, riverDepth: 2, colors: COLORS_DUSK }), opts: { id: 1 } });
  // The road, cut where the bridge crosses the river (lane length 67.9, bridge 10 long at the middle).
  statics.push({ mesh: 'lane-a01', make: () => S.laneStrip(lane, COLORS_DUSK, [[28.9, 39]]), opts: { id: 1 } });
  // Bridge deck where the lane crosses the river.
  statics.push({ mesh: 'bridge', make: () => S.paving(10, 5, { dark: '#352f41', mid: '#48464c', light: '#5d605c', joint: '#1d1b2a' }), xform: S.mat(64, -0.1, 64, { yaw: D45 }), opts: { id: 2 } });
  // The Crown ring stands across the river beside the bridge (upstream, behind the road on screen), a
  // leg on each bank (A-01; R0b CR-style 4). Its plane runs along the lane.
  const RING = [64 - 3.2 * RS2, 64 - 3.2 * RS2];
  statics.push({ mesh: 'crown-ring', make: S.crownRing, xform: S.mat(RING[0], 0, RING[1], { yaw: D45 }), opts: { id: 3 } });
  // A violet pool inside the ring, 3 steps; it reaches the banks under the legs and the bridge edge.
  lights.push({ x: RING[0], y: 1.6, z: RING[1], color: '#b07aff', intensity: 1.3, radius: 4.6, steps: 3, pulse: 0.2 });
  // The Watch beside the lane, between lane and river (A-01 left). Its lamp sits in the lantern room,
  // so it lights the ground around the tower, not its own wall (R0a CR-style 8). Its windows glow with
  // the torches only.
  statics.push({ mesh: 'watch', make: S.watch, xform: S.mat(52.5, 0, 69.5), opts: { id: 4 } });
  statics.push({ mesh: 'watch-windows', make: S.watchWindows, xform: S.mat(52.5, 0, 69.5), opts: { id: 4, outline: 'none' }, torch: 0.95 });
  lights.push({ x: 52.5, y: 4.45, z: 69.5, color: '#ffb347', intensity: 1.4, radius: 4.5, steps: 4, flicker: 0.07, torch: true });
  emitters.push({ spec: SMOKE, rate: 1.5, at: [52.5, 6.6, 69.5], dir: [0, 1, 0] });
  // A Watch beacon above the roof (lit with the torches).
  lights.push({ x: 52.5, y: 6.9, z: 69.5, color: '#ffd27a', intensity: 0.9, radius: 2.2, steps: 3, flicker: 0.05, torch: true });
  // Lamps.
  const onRiver = (x, z) => S.segDist(x, z, river) < river.w * 0.5 + 1.4 && Math.hypot(x - 64, z - 64) > 3.2;
  // Lamps stand just off the road edge, so their pools fall on the road.
  const lamps = lampsAlong(lane, 6, lane.w / 2 + 0.35, onRiver, []);
  lamps.forEach(([x, z], i) => {
    const id = pid();
    statics.push({ mesh: 'lamp-post', make: S.lampPost, xform: S.mat(x, 0, z), opts: { id } });
    statics.push({ mesh: 'lamp-head', make: S.lampHead, xform: S.mat(x, 1.28, z), opts: { id, outline: 'none' }, torch: 0.9 });
    lights.push({ x, y: 1.5, z, ...LAMP_LIGHT, seed: i });
    if (i % 4 === 0) emitters.push({ spec: EMBERS, rate: 1.2, at: [x, 1.6, z], torch: true });
  });
  // Pines, ruins, rocks and bushes off the lane, the river and the ring.
  const ringDist = (x, z) => S.segDist(x, z, { a: [RING[0] - 4.8 * RS2, RING[1] + 4.8 * RS2], b: [RING[0] + 4.8 * RS2, RING[1] - 4.8 * RS2] });
  const free = (x, z, pad) => S.segDist(x, z, lane) > lane.w / 2 + pad && S.segDist(x, z, river) > river.w / 2 + pad && Math.hypot(x - 52.5, z - 69.5) > 2.5 && Math.hypot(x - 64, z - 64) > 5 && ringDist(x, z) > 1.6;
  for (let n = 0; n < 90; n++) {
    const x = 40 + r() * 48, z = 40 + r() * 48;
    if (!free(x, z, 2.2)) continue;
    statics.push({ mesh: 'pine' + (n % 3), make: () => S.pine(n % 3), xform: S.mat(x, 0, z, { yaw: r() * 6.28 }), opts: { id: pid() } });
  }
  for (let n = 0; n < 14; n++) {
    const x = 42 + r() * 44, z = 42 + r() * 44;
    if (!free(x, z, 1.2)) continue;
    const kind = n % 3 === 0 ? 'ruin' : n % 3 === 1 ? 'rock' : 'bush';
    statics.push({ mesh: kind + (n % 2), make: () => S[kind](n % 2), xform: S.mat(x, 0, z, { yaw: r() * 6.28 }), opts: { id: pid() } });
  }
  shoreRocks(statics, river, 26, r, pid, (x, z) => Math.hypot(x - 64, z - 64) > 6 && ringDist(x, z) > 1.2);
  // A hanging crystal by a tree on the right (A-01 teal crystal) and fireflies.
  statics.push({ mesh: 'crystal', make: S.crystal, xform: S.mat(73.5, 1.6, 59.5), opts: { id: 9, outline: 'none' } });
  lights.push({ x: 73.5, y: 1.4, z: 59.5, color: '#5ff2e0', intensity: 1.1, radius: 3.4, steps: 3, pulse: 0.1 });
  emitters.push({ spec: MOTES, rate: 2, at: [73.5, 1.2, 59.5] });
  // The water plane covers the whole trough, so the shore is where the sloped bank meets it (foam).
  const waters = [{ mesh: 'river-a01', make: () => S.waterPlane(Math.hypot(48, 48) + 4, river.w + 4.5), xform: S.mat(64, -0.25, 64, { yaw: -D45 }), opts: { id: 8 } }];
  // Animated stand-in creeps walking the lane both ways at the creep speed, 3 tiles each way of home.
  const units = [], v = CREEP_SPEED * RS2;
  for (let k = 0; k < 4; k++) units.push(['creep', 0, 55 + k * 0.9 - (k % 2) * 0.6, 73 - k * 0.9 - (k % 2) * 0.6, { vx: v, vz: -v, range: 3 }]);
  for (let k = 0; k < 3; k++) units.push(['caster', 1, 72 - k * 0.9, 56 + k * 0.9 + (k % 2) * 0.6, { vx: -v, vz: v, range: 3 }]);
  return {
    time: o.time ?? 165, camera: [63, 64.5],
    scene: { statics, waters, lights, emitters, vision: [{ x: 52.5, z: 69.5, r: 9 }, { x: 64, z: 64, r: 11 }] },
    units, explored: [{ x: 64, z: 64, r: 18 }],
  };
}

// Small rocks along both shores at the waterline, so the bank edge is broken like A-01's rock edges
// (R0b CR-style 6). ok(x, z) skips spots (bridge, ring legs).
function shoreRocks(statics, river, n, r, pid, ok) {
  const dx = river.b[0] - river.a[0], dz = river.b[1] - river.a[1], len = Math.hypot(dx, dz);
  const ux = dx / len, uz = dz / len, px = -uz, pz = ux;
  for (let k = 0; k < n; k++) {
    const t = r() * len, side = k % 2 ? 1 : -1, d = river.w * 0.5 + 0.5 + r() * 0.7;
    const x = river.a[0] + ux * t + px * d * side, z = river.a[1] + uz * t + pz * d * side;
    if (!ok(x, z)) continue;
    const s = 0.45 + r() * 0.4;
    statics.push({ mesh: 'rock' + (k % 2), make: () => S.rock(k % 2), xform: S.mat(x, -0.15, z, { yaw: r() * 6.28, s }), opts: { id: pid() } });
  }
}

const COLORS_NIGHT = {
  grass: '#20342a', lane: '#241c34', laneDark: '#151c33', laneEdge: '#48464c',
  bank: '#48464c', bed: '#352f41',
};
const PAVE = { dark: '#241c34', mid: '#352f41', light: '#48464c', joint: '#151c33' };

function clashNight() {
  const lane = { a: [46, 82], b: [82, 46], w: 7 };
  const stream = { a: [42, 64], b: [64, 42], w: 3.4 };
  const statics = [], lights = [], emitters = [];
  statics.push({ mesh: 'ground-b05', make: () => S.ground({ size: 44, div: 88, center: C, river: stream, riverDepth: 1.8, colors: COLORS_NIGHT }), opts: { id: 1 } });
  statics.push({ mesh: 'paving-b05', make: () => S.paving(30, 7, PAVE), xform: S.mat(64, 0, 64, { yaw: D45 }), opts: { id: 2 } });
  const waters = [{ mesh: 'stream-b05', make: () => S.waterPlane(36, stream.w + 2.8), xform: S.mat(53, -0.2, 53, { yaw: D45 }), opts: { id: 30 } }];
  // Crystals and bushes by the lane (B-05 bottom right), trees on the left.
  [[71, 72], [72.5, 70.5]].forEach(([x, z], i) => {
    statics.push({ mesh: 'crystal', make: S.crystal, xform: S.mat(x, 0.6, z), opts: { id: 9 + i, outline: 'none' } });
    lights.push({ x, y: 0.6, z, color: '#5ff2e0', intensity: 0.9, radius: 2.6, steps: 3, pulse: 0.1 });
  });
  // Slow teal motes over the crystals, so the air holds some light between bolts.
  emitters.push({ spec: MOTES, rate: 2, at: [71.7, 1.2, 71.2] });
  const r = rng(5);
  let id = 10;
  for (let n = 0; n < 40; n++) {
    const x = 44 + r() * 40, z = 44 + r() * 40;
    if (S.segDist(x, z, lane) < lane.w / 2 + 1.5 || S.segDist(x, z, stream) < stream.w / 2 + 1.2) continue;
    const kind = n % 4 === 0 ? 'rock' : n % 2 ? 'bush' : 'pine';
    statics.push({ mesh: kind + (n % 2), make: () => S[kind](n % 2), xform: S.mat(x, 0, z, { yaw: r() * 6.28 }), opts: { id: propId(id++) } });
  }
  // Two fire bolts and one teal bolt in the air between the waves.
  for (const [x, z, c] of [[62.6, 63.4, '#ffb347'], [64.2, 63.2, '#ffb347'], [65.6, 61.8, '#5ff2e0']]) {
    statics.push({ mesh: c === '#ffb347' ? 'bolt-fire' : 'bolt-teal', make: () => S.orb(c), xform: S.mat(x, 1.1, z), opts: { id: 11, outline: 'none' } });
    lights.push({ x, y: 1.2, z, color: c, intensity: 1.3, radius: 3.2, steps: 4 });
    emitters.push({ spec: c === '#ffb347' ? SPARKS : TEAL_SPARKS, rate: 6, at: [x, 1.2, z] });
  }
  const units = [];
  // The front rows trade blows: an attack every 1.2 to 1.6 s, the hit at 0.4 s (casters release at 0.42 s).
  const atk = (k, every, extra = {}) => ({ attack: every, atkPoint: 0.4, attackPhase: (k * 0.37) % every, ...extra });
  // Emberhold wave (bottom left): a block of Kilnguard stand-ins, the siege pot, two heroes.
  for (let k = 0; k < 10; k++) {
    const row = Math.floor(k / 3), col = k % 3;
    const front = row === 0;
    units.push(['creep', 0, 56.5 + col * 1.1 - row * 0.9, 69 + col * 0.2 + row * 0.9 - col * 0.9, front ? atk(k, 1.4) : { vx: 0.15, vz: -0.15, range: 0.6 }]);
  }
  units.push(['siege', 0, 59.6, 64.8, atk(3, 3.2, { atkPoint: 0.875 })]);
  units.push(['hero', 0, 61, 67.2, { vx: 0.2, vz: -0.2, range: 0.5, anim: 'brannoc' }]);
  units.push(['hero', 0, 60, 68.4, atk(1, 1.6, { anim: 'sela', atkPoint: 0.5 })]);
  // Veilwood wave (top right): stump creeps and casters, and two heroes behind them.
  for (let k = 0; k < 6; k++) units.push(['creep', 1, 67.5 + (k % 3) * 1.1, 61 - Math.floor(k / 3) * 1.2 + (k % 3) * 0.3, k < 3 ? atk(k + 2, 1.3) : { vx: -0.15, vz: 0.15, range: 0.6 }]);
  for (let k = 0; k < 4; k++) units.push(['caster', 1, 66.2 + k * 1.1, 58.6 - k * 0.4, atk(k, 1.5, { atkPoint: 0.42 })]);
  units.push(['hero', 1, 69.8, 57.2, { vx: -0.2, vz: 0.2, range: 0.6, anim: 'mirrow' }]);
  units.push(['hero', 1, 71.4, 58.8, atk(2, 1.8, { anim: 'wren', atkPoint: 0.5 })]);
  return {
    time: 240, camera: [63.5, 64],
    scene: { statics, waters, lights, emitters, vision: [{ x: 64, z: 64, r: 7 }] },
    units, explored: [{ x: 64, z: 64, r: 16 }],
  };
}

// Perf scene: 200 moving units (16 animated heroes, the rest static stand-ins), 48 lamps (64 lights
// with the heroes' lights), about 400 particles and 20 damage numbers (R0a CR-perf 11).
const HEROES = ['brannoc', 'sela', 'oriel', 'mirrow', 'gorrum', 'wren'];
function fight() {
  const lane = { a: [40, 88], b: [88, 40], w: 9 };
  const statics = [], lights = [];
  statics.push({ mesh: 'ground-fight', make: () => S.ground({ size: 56, div: 28, center: C, colors: COLORS_NIGHT }), opts: { id: 1 } });
  statics.push({ mesh: 'paving-fight', make: () => S.paving(40, 8, PAVE), xform: S.mat(64, 0, 64, { yaw: D45 }), opts: { id: 2 } });
  const r = rng(3);
  // 48 lamps in a ring of rows around the fight.
  let n = 0;
  for (let gz = 0; gz < 6; gz++) for (let gx = 0; gx < 8; gx++) {
    const x = 52 + gx * 3.4 + (gz % 2) * 1.2, z = 56 + gz * 3.2;
    statics.push({ mesh: 'lamp-post', make: S.lampPost, xform: S.mat(x, 0, z), opts: { id: propId(n) } });
    statics.push({ mesh: 'lamp-head', make: S.lampHead, xform: S.mat(x, 1.28, z), opts: { id: propId(n), outline: 'none' } });
    lights.push({ x, y: 1.5, z, ...LAMP_LIGHT, seed: n++ });
  }
  for (let k = 0; k < 20; k++) {
    const x = 44 + r() * 40, z = 44 + r() * 40;
    if (S.segDist(x, z, lane) < 6) continue;
    statics.push({ mesh: 'pine' + (k % 3), make: () => S.pine(k % 3), xform: S.mat(x, 0, z), opts: { id: propId(k) } });
  }
  const units = [];
  const kinds = ['creep', 'creep', 'caster'];
  for (let i = 0; i < 200; i++) {
    const team = i % 2, hero = i < 16;
    const kind = hero ? 'hero' : kinds[i % 3];
    const x = 54 + r() * 20, z = 56 + r() * 16;
    const sp = 0.6 + r() * 0.8, a = r() * Math.PI * 2;
    units.push([kind, team, x, z, { vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, range: 3 + r() * 3, rig: hero, light: hero, anim: hero ? HEROES[i % 6] : null }]);
  }
  // Particles: sparks over the fight and embers from 8 braziers, about 400 alive.
  const emitters = [{ spec: SPARKS, rate: 200, at: [64, 1, 64] }];
  for (let k = 0; k < 8; k++) emitters.push({ spec: EMBERS, rate: 26, at: [56 + k * 2.4, 1.2, 60 + (k % 3) * 3] });
  // 20 damage numbers floating over the fight (world UI, 3x5 font).
  const numbers = [];
  for (let k = 0; k < 20; k++) numbers.push({ x: 56 + (k % 5) * 4, y: 2.6, z: 58 + Math.floor(k / 5) * 3.5, text: String(40 + k * 7), color: k % 3 ? '#ffd27a' : '#fff1c9' });
  return {
    time: 240, camera: [64, 64],
    scene: { statics, waters: [], lights, emitters, vision: [], numbers },
    units, explored: [{ x: 64, z: 64, r: 30 }],
  };
}

export const SCENES = {
  'lane-dusk': () => laneDusk(),
  'clash-night': () => clashNight(),
  day: () => laneDusk({ time: 60 }),
  fight: () => fight(),
};
export const SCENE_NAMES = Object.keys(SCENES);
// Named in ARCHITECTURE 6 but owned by later packages (heroes, structures, boss, ui).
export const LATER_SCENES = ['hero-<id>', 'structures', 'boss', 'ui'];
