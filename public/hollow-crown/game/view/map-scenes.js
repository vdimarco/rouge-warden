// Check scenes on the real map (package GI): Ardenmere with the G2 models, at the Crownfall crossing
// where the mid lane meets the river under the Crown ring.
//   match-lane-dusk    A-01 framing: two waves and four heroes on the mid lane under the ring, dusk
//   match-clash-night  B-05 framing: two creep waves meet on the mid lane, night
//   match-day          match-lane-dusk at Day (C-01)
//   match-fight        perf scene: a team fight at a creep clash at 10:00 (two waves a side met: 8 melee,
//                      4 ranged and 1 siege each; economy.js wavePlan), ten heroes, night, sparks, numbers
// The units are the testbed's (scenes.js) with their kinds turned into model ids; they stand on the
// stand-in world, so they move and attack on their own timers, not by the sim. The map gives the
// ground, props and lights (main.js loads it).
// A scene: { map: true, time, camera: [x, z], scene: { emitters, numbers }, units, explored }.
import { SCENES } from './scenes.js';

const MODEL = {
  creep: ['kilnguard', 'barkling'], caster: ['sparkslinger', 'sporecaster'], siege: ['bellows-ram', 'geode-beetle'],
};
const SPARKS = { size: [1, 2], life: 0.5, speed: 2.2, gravity: 2, drag: 0.8, colors: ['#fff1c9', '#ffd27a', '#ffb347'], blend: 'add' };
const TEAL_SPARKS = { size: [1, 2], life: 0.5, speed: 2.2, gravity: 2, drag: 0.8, colors: ['#c8fff4', '#5ff2e0', '#3d818c'], blend: 'add' };

// Testbed unit -> map unit: kind kept (bars, vision), model and pose table from the faction.
function withModel([kind, team, x, z, o = {}]) {
  const m = MODEL[kind] ? MODEL[kind][team] : o.anim || (kind === 'hero' ? (team ? 'mirrow' : 'brannoc') : null);
  return [kind, team, x, z, { ...o, anim: m, model: m, rig: true, light: true }];
}

function fromTestbed(name, o = {}) {
  const s = SCENES[name]();
  return {
    map: true, time: o.time ?? s.time, camera: o.camera || s.camera,
    scene: { emitters: (s.scene.emitters || []).filter((e) => e.spec.blend === 'add' && e.spec.gravity > 0), numbers: s.scene.numbers || null },
    units: s.units.map(withModel).concat(o.units || []), explored: [{ x: 64, z: 64, r: 30 }],
  };
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Ten heroes and two creep waves a side meeting on the mid lane at the crossing, at night.
const HEROES = [['brannoc', 'sela', 'oriel', 'gorrum', 'wren'], ['mirrow', 'gorrum', 'wren', 'oriel', 'sela']];
function fight() {
  const r = rng(5);
  const RS2 = Math.SQRT1_2, at = (u, v) => [64 + RS2 * u + RS2 * v, 64 - RS2 * u + RS2 * v];
  const units = [];
  for (const team of [0, 1]) {
    const dir = team ? 1 : -1;
    for (let k = 0; k < 12; k++) {
      const kind = k % 3 === 2 ? 'caster' : 'creep';
      const u = dir * (0.6 + (kind === 'caster' ? 2.5 : 0) + r() * 3), v = (r() - 0.5) * 7;
      const [x, z] = at(u, v);
      units.push(withModel([kind, team, x, z, { attack: kind === 'caster' ? 1.6 : 1.2, atkPoint: 0.4, attackPhase: r() }]));
    }
    for (let k = 0; k < 1; k++) {
      const [x, z] = at(dir * (6 + r() * 2), 0);
      units.push(withModel(['siege', team, x, z, { attack: 3, atkPoint: 1, attackPhase: r() * 3 }]));
    }
    HEROES[team].forEach((h, k) => {
      const [x, z] = at(dir * (2 + r() * 4), (k - 2) * 2), a = r() * 6.28;
      units.push(['hero', team, x, z, { anim: h, model: h, rig: true, light: true, vx: Math.cos(a) * 5.4, vz: Math.sin(a) * 5.4, range: 3 + r() * 2 }]);
    });
  }
  const emitters = [
    { spec: SPARKS, rate: 140, at: [63.4, 1, 64.6] },
    { spec: TEAL_SPARKS, rate: 140, at: [64.6, 1, 63.4] },
  ];
  const numbers = [];
  for (let k = 0; k < 20; k++) numbers.push({ x: 59 + (k % 5) * 2.5, y: 2.6, z: 60 + Math.floor(k / 5) * 2.5, text: String(40 + k * 7), color: k % 3 ? '#ffd27a' : '#fff1c9' });
  return { map: true, time: 240, camera: [64, 64.5], scene: { emitters, numbers }, units, explored: [{ x: 64, z: 64, r: 30 }] };
}

// The A-01 framing: the ring's top and its legs in frame, the lane crossing below it.
const A01 = [64, 63.2];
// A-01 shows the road and the ring; two heroes walk the lane there in our frame (hero scale check).
const A01_HEROES = [
  ['hero', 0, 60.2, 67.4, { anim: 'brannoc', model: 'brannoc', rig: true, light: true, vx: 3.9, vz: -3.9, range: 2.5, home: [60.2, 67.4] }],
  ['hero', 1, 67.6, 61.0, { anim: 'mirrow', model: 'mirrow', rig: true, light: true, vx: -3.9, vz: 3.9, range: 2.5, home: [67.6, 61.0] }],
];
export const MAP_SCENES = {
  'match-lane-dusk': () => fromTestbed('lane-dusk', { camera: A01, units: A01_HEROES }),
  'match-clash-night': () => fromTestbed('clash-night', { camera: [63.5, 64.5] }),
  'match-day': () => fromTestbed('day', { camera: A01, units: A01_HEROES }),
  'match-fight': () => fight(),
};
export const MAP_SCENE_NAMES = Object.keys(MAP_SCENES);
