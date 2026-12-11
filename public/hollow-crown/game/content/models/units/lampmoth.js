// Lampmoth, the glowing moth camp monster (BIBLE 6), from refs/locked/units/lampmoth-sheet.webp.
// A fuzzy grey moth hovering over the ground: big upper wings and small lower wings with pale yellow
// spots, feathered antennae, a round glowing belly in pale gold rings. Rig units-2#lampmoth (flier,
// no foot planting: the legs dangle under the belly).
import { limb, LINE } from './parts.js';
const INK = '#252230', FUR = '#5e5359', FUR_D = '#463e4d', WING = FUR, WING_D = '#413642', SPOT = '#dabc89';
const FUR_L = '#746868'; // the sheet's lit grey fur
const BELLY = '#e9cf91', BELLY_D = '#b79270', BELLY_DD = '#886452', ANT = '#a1806b';
// wing outline (x out from the body, y up), flat, drawn in the XY plane; the spots go through the
// wing so they show from the front and the back
const UPPER = [[0, -0.04], [0.14, -0.1], [0.32, -0.08], [0.44, 0.02], [0.47, 0.14], [0.42, 0.24], [0.28, 0.27], [0.12, 0.2], [0, 0.08]].map(([x, y]) => [x * 1.2, y * 1.25]);
const LOWER = [[0, 0.02], [0.08, 0.06], [0.2, 0.04], [0.26, -0.04], [0.24, -0.14], [0.14, -0.2], [0.04, -0.14]].map(([x, y]) => [x * 1.35, y * 1.2]);
const wing = (name, shape, at, bone, mirrorTo) => [
  // a faint self light keeps the thin wings from going black when they turn edge-on
  { name, op: 'extrude', shape, depth: 0.025, at, bone, mirror: mirrorTo, material: 'wing', color: WING, emissive: 0.3 },
];
const spot = (name, at, s, bone, mirrorTo) => ({ name, op: 'box', size: [s, s * 0.8, 0.05], at, bone, mirror: mirrorTo, material: 'wing', color: SPOT });
export default {
  id: 'lampmoth',
  rig: 'units-2#lampmoth',
  ref: {
    file: 'units/lampmoth-sheet.webp', bg: '#6a7381', px: 3, pitch: 10, tol: 45,
    views: { front: [30, 150, 285, 245], threeQuarter: [330, 150, 180, 245], side: [550, 150, 140, 245], back: [718, 150, 280, 245] },
    ignore: [[100, 392, 140, 40], [340, 392, 140, 40], [560, 392, 140, 40], [790, 392, 140, 40]],
    yaw: { front: 0, threeQuarter: 45, side: 95, back: 180 },
    poses: { threeQuarter: { wingL: [0, 15, -15], wingR: [0, 15, -10], wing2L: [0, 7.5, 0], wing2R: [0, 15, 0] }, side: { wingL: [0, 0, 20], wingR: [20, 0, -40], antennaL: [-30, 0, 0], antennaR: [-15, 0, 0] } },
  },
  kind: 'monster', height: 1, displayHeight: 2.1,
  pivots: ['root', 'neck'],
  materials: { fur: 'fur', wing: 'cloth', belly: 'lava', ant: 'wood' },
  palette: [INK, FUR_D, FUR, FUR_L, WING_D, SPOT, BELLY, BELLY_D, BELLY_DD, ANT, LINE],
  parts: [
    // the glowing belly: stacked rings under the thorax
    { name: 'belly', op: 'lathe', seg: 12, profile: [[0.05, 0.2], [0.15, 0.24], [0.2, 0.32], [0.21, 0.42], [0.18, 0.52], [0.1, 0.58], [0, 0.6]], at: [0, 0, 0.02], bone: 'spine', material: 'belly', color: BELLY, emissive: 0.5,
      bands: [{ y: [0.27, 0.29], color: BELLY_D }, { y: [0.35, 0.37], color: BELLY_D }, { y: [0.43, 0.45], color: BELLY_D }, { y: [0.2, 0.235], color: BELLY_DD }] },
    // the fuzzy back of the abdomen hides the glow from behind
    { name: 'abdomen', op: 'sphere', r: 0.24, level: 2, scale: [1.05, 1.1, 1], at: [0, 0.42, -0.1], bone: 'spine', material: 'fur', color: FUR, jitter: 0.015 },
    // fuzzy thorax and head
    { name: 'thorax', op: 'sphere', r: 0.16, level: 2, scale: [1.15, 0.9, 1], at: [0, 0.62, 0.0], bone: 'chest', material: 'fur', color: FUR, jitter: 0.015 },
    { name: 'head', op: 'sphere', r: 0.14, level: 2, scale: [1.1, 1, 1], at: [0, 0.78, 0.04], bone: 'head', material: 'fur', color: FUR, jitter: 0.01 },
    { name: 'eyeL', op: 'sphere', r: 0.028, level: 1, at: [0.05, 0.79, 0.14], bone: 'head', mirror: 'eyeR:head', material: 'fur', color: INK },
    limb('antennaL', [0.04, 0.86, 0.04], [0.1, 1.0, 0.02], 0.02, { bone: 'antennaL', mirror: 'antennaR:antennaR', material: 'ant', color: ANT }),
    // wings: upper pair on wingL/R, lower pair on wing2L/R
    ...wing('wingL', UPPER, [0.08, 0.66, -0.05], 'wingL', 'wingR:wingR'),
    ...wing('wing2L', LOWER, [0.07, 0.5, -0.05], 'wing2L', 'wing2R:wing2R'),
    spot('spotA', [0.43, 0.81, -0.05], 0.07, 'wingL', 'spotAR:wingR'),
    spot('spotB', [0.49, 0.71, -0.05], 0.06, 'wingL', 'spotBR:wingR'),
    spot('spotC', [0.31, 0.91, -0.05], 0.06, 'wingL', 'spotCR:wingR'),
    spot('spotD', [0.3, 0.45, -0.05], 0.07, 'wing2L', 'spotDR:wing2R'),
    // little front legs hugging the belly, dangling hind legs
    limb('armL', [0.08, 0.56, 0.1], [0.11, 0.48, 0.15], 0.025, { bone: 'upperArmL', mirror: 'armR:upperArmR', material: 'fur', color: FUR_D }),
    limb('foreArmL', [0.11, 0.48, 0.15], [0.1, 0.42, 0.17], 0.022, { bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'fur', color: FUR_D }),
    { name: 'clawL', op: 'sphere', r: 0.025, level: 0, at: [0.1, 0.41, 0.17], bone: 'handL', mirror: 'clawR:handR', material: 'fur', color: INK },
    limb('thighL', [0.06, 0.23, 0], [0.06, 0.17, 0], 0.025, { bone: 'thighL', mirror: 'thighR:thighR', material: 'fur', color: FUR_D }),
    limb('shinL', [0.06, 0.17, 0], [0.06, 0.12, 0.01], 0.022, { bone: 'shinL', mirror: 'shinR:shinR', material: 'fur', color: FUR_D }),
    { name: 'footL', op: 'sphere', r: 0.022, level: 0, at: [0.06, 0.11, 0.02], bone: 'footL', mirror: 'footR:footR', material: 'fur', color: INK },
    // the weapon bone is the dust puff it spits: a pale tuft on the face
    { name: 'tuft', op: 'sphere', r: 0.035, level: 1, at: [0, 0.74, 0.14], bone: 'weapon', material: 'fur', color: FUR },
  ],
  sockets: {
    belly: { bone: 'spine', at: [0, 0.3, 0.35] },
    mouth: { bone: 'weapon', at: [0, 0.74, 0.18] },
  },
  // a soft glow in front of the belly: it lights the ground, not its own grey fur
  lights: [{ socket: 'belly', color: '#ffd98a', radius: 1.5, intensity: 0.5, steps: 3, flicker: 0.06 }],
  variants: { team: {} },
};
