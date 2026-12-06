// Cairnback, the stone troll camp monster (BIBLE 6), from refs/locked/units/cairnback-sheet.webp.
// A hunched grey stone troll with mossy shoulders, long arms with big fists, cyan eyes in a heavy
// face pushed forward under a cairn of stacked flat stones on its back. Rig units-2#cairnback.
// The sheet shows a Pebbling beside the troll in every view: the compare paints it out (`ignore`).
import { limb } from './parts.js';
const STONE_DD = '#2b2a36'; // crevice shadow between the slabs
const INK = '#161427', STONE = '#555058', STONE_D = '#393944', STONE_L = '#7a776c', MOSS = '#6f7a3a', MOSS_D = '#57584a', PALE = '#a0a492', EYE = '#5ff2e0';
const CAIRN = { y: 0.6, step: 0.062, r0: 0.21, dr: 0.022, h: 0.055 };
const slab = (name, y, r, h) => ({ name, op: 'cylinder', r, r2: r * 0.86, h, seg: 9, at: [0, y, -0.06], scale: [1, 1, 0.9], bone: 'cairn', material: 'stone', color: STONE, jitter: 0.012,
  bands: [{ y: [y + h * 0.2, y + h], color: STONE_L }] });
export default {
  id: 'cairnback',
  rig: 'units-2#cairnback',
  ref: {
    file: 'units/cairnback-sheet.webp', bg: '#6a7381', px: 3, pitch: 10, tol: 45,
    views: { front: [55, 115, 225, 330], threeQuarter: [285, 115, 225, 330], side: [535, 115, 210, 330], back: [755, 115, 225, 330] },
    ignore: [[55, 375, 58, 70], [288, 370, 56, 70], [686, 370, 58, 70], [920, 375, 58, 70]],
    yaw: { front: -10, threeQuarter: -35, side: 120, back: 170 },
    poses: { side: { upperArmR: [15, 0, 0], thighL: [0, 0, 0], thighR: [0, 0, 0] }, threeQuarter: { upperArmL: [30, 0, 0] } },
    pose: { spine: [8, 0, 0], head: [0, 0, 0], neck: [-10, 0, 0], upperArmL: [30, 0, -10], upperArmR: [15, 0, 10] },
  },
  kind: 'monster', height: 1, displayHeight: 1.65,
  pivots: ['root', 'neck'],
  materials: { stone: 'stone', moss: 'moss', eye: 'crystal' },
  palette: [INK, STONE_DD, STONE_D, STONE, STONE_L, PALE, MOSS, MOSS_D, EYE],
  parts: [
    // hips and belly on the spine, the wide chest and shoulders on the chest
    { name: 'belly', op: 'sphere', r: 0.2, level: 2, scale: [1.25, 1, 0.95], at: [0, 0.36, 0.03], bone: 'spine', material: 'stone', color: STONE_L, jitter: 0.01 },
    { name: 'chest', op: 'sphere', r: 0.25, level: 2, scale: [1, 1.15, 0.9], at: [0, 0.52, 0.0], bone: 'chest', material: 'stone', color: STONE, jitter: 0.012,
      paint: { pattern: 'noise', colors: [STONE, MOSS], scale: 0.09, threshold: 0.35 } },
    // the cairn: five stacked slabs and a cap stone
    // seven flat stones stacked from wide to small
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => slab('slab' + (i + 1), CAIRN.y + i * CAIRN.step, CAIRN.r0 - i * CAIRN.dr, CAIRN.h)),
    { name: 'capStone', op: 'sphere', r: 0.06, level: 1, scale: [1, 0.8, 1], at: [0, 1.04, -0.06], bone: 'cairn', material: 'stone', color: STONE_L },
    { name: 'mossRing', op: 'torus', R: 0.18, r: 0.04, seg: 10, seg2: 4, at: [0, 0.6, -0.06], scale: [1, 1, 0.9], bone: 'cairn', material: 'moss', color: MOSS },
    // head pushed forward under the cairn, cyan eyes, a heavy jaw
    { name: 'head', op: 'roundBox', size: [0.19, 0.15, 0.16], r: 0.05, seg: 2, at: [0.09, 0.57, 0.24], bone: 'head', material: 'stone', color: STONE_L },
    { name: 'brow', op: 'box', size: [0.17, 0.04, 0.05], at: [0.09, 0.62, 0.27], bone: 'head', material: 'stone', color: STONE_D },
    { name: 'eyeL', op: 'box', size: [0.035, 0.025, 0.02], at: [0.13, 0.595, 0.285], bone: 'head', material: 'eye', color: EYE, emissive: 1 },
    { name: 'eyeR', op: 'box', size: [0.035, 0.025, 0.02], at: [0.05, 0.595, 0.285], bone: 'head', material: 'eye', color: EYE, emissive: 1 },
    { name: 'teeth', op: 'box', size: [0.08, 0.025, 0.02], at: [0.09, 0.53, 0.285], bone: 'head', material: 'stone', color: PALE },
    // long arms, mossy on the shoulders, big fists
    limb('upperArmL', [0.18, 0.56, 0.02], [0.22, 0.39, 0.04], 0.085, { bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'stone', color: STONE,
      paint: { pattern: 'noise', colors: [STONE, MOSS], scale: 0.08, threshold: 0.3 } }),
    limb('foreArmL', [0.31, 0.39, 0.04], [0.31, 0.26, 0.07], 0.075, { bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'stone', color: STONE }),
    { name: 'fistL', op: 'sphere', r: 0.08, level: 1, scale: [1, 0.9, 1], at: [0.25, 0.2, 0.08], bone: 'handL', material: 'stone', color: STONE_L, jitter: 0.008 },
    { name: 'fistR', op: 'sphere', r: 0.08, level: 1, scale: [1, 0.9, 1], at: [-0.22, 0.2, 0.08], bone: 'weapon', material: 'stone', color: STONE_L, jitter: 0.008 },
    { name: 'wristR', op: 'sphere', r: 0.06, level: 1, at: [-0.31, 0.25, 0.07], bone: 'handR', material: 'stone', color: STONE },
    // short thick legs
    limb('thighL', [0.11, 0.28, 0], [0.11, 0.15, 0], 0.08, { bone: 'thighL', mirror: 'thighR:thighR', material: 'stone', color: STONE }),
    limb('shinL', [0.11, 0.15, 0], [0.11, 0.05, 0.01], 0.07, { bone: 'shinL', mirror: 'shinR:shinR', material: 'stone', color: STONE_D }),
    { name: 'footL', op: 'roundBox', size: [0.13, 0.06, 0.17], r: 0.025, seg: 1, at: [0.11, 0.03, 0.04], bone: 'footL', mirror: 'footR:footR', material: 'stone', color: STONE },
  ],
  sockets: {
    fistR: { bone: 'weapon', at: [-0.31, 0.15, 0.1] },
    fistL: { bone: 'handL', at: [0.31, 0.15, 0.1] },
    cairn: { bone: 'cairn', at: [0, 1.0, -0.06] },
  },
  variants: { team: {} },
};
