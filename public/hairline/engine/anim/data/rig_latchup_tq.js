// Rig data latchup_tq (hairline.rig/1), round 6: Latch-up as it stands in the solid (three-quarter) room.
// Locked image: refs/locked/boss_latchup.jpg: a tower of four banded layers on legs, with a fire under it.
// LOCKED.md asks for flat-sided blocks, not pipes, so each layer is a square drum under a wider teal flange, drawn in
// the 2:1 projection of views/solid.js (a square of half side s is a diamond 4s wide and 2s tall). Three faces per
// block, one flat ramp step each: top light, left mid, right dark.
// About 100 px tall: 3 legs (two in front, one behind the plume), a hot plume from the vent to the underside, four
// layers that get narrower, a cap with a port. Origin: the centre of the feet, on the deck.
// Params (views/actors.js sets all but `charge`):
//   core     0.3 to 1: the size of the core window in the front corner of layer 1 and of the plume. 0.3 + 0.7 x boss.gain.
//   p2, p3   boss phase 2 and 3. Phase 1: cyan lines in the flanges. Phase 2: amber lines and lit vents.
//            Phase 3: red-hot lines, vents on both faces, a white seam under the cap.
//   latch    the window and the plume turn white. exposed: the window is green (hit it now).
//   charge   keyed by the wind-up clips: a white frame round the window and a white port.
import { bone, part, box, seg, poly, circle, oct } from './_enemy_common.js';

const PALETTE = {
  OUT: '#1a1220', INK: '#0b0d14', CU_1: '#3a1d10', CU_2: '#6b3216', CU_3: '#a2501f', CU_4: '#d9772c', CU_5: '#f2a24a', CU_6: '#ffd08a',
  T_1: '#12303a', T_2: '#1a4350', T_3: '#1f5a66', T_4: '#2b7b86', CY: '#3fe0ff', ICE: '#bff8ff',
  HOT: '#ff5a2a', AMBER: '#ffb23d', GOLD: '#ffd36b', WHITE: '#fff3c8', GREEN: '#7bff9a', FLASH: '#ffffff',
};

// The three faces of a block whose base centre is the bone origin moved up by y. s: half side, h: height.
function block(id, boneId, s, h, y, z, top, left, right) {
  return [
    part(id + 'R', boneId, poly(0, h - s, 2 * s, h, 2 * s, 0, 0, -s), z, [right], { at: [0, y], outline: 'OUT' }),
    part(id + 'L', boneId, poly(-2 * s, h, 0, h - s, 0, -s, -2 * s, 0), z + 1, [left], { at: [0, y], outline: 'OUT' }),
    part(id + 'T', boneId, poly(-2 * s, 0, 0, s, 2 * s, 0, 0, -s), z + 2, [top], { at: [0, y + h], outline: 'OUT' }),
  ];
}
// A line along the middle of both front faces of a flange (two pieces, they meet at the front corner).
function lines(id, boneId, s, y, z, slot, o) {
  return [
    part(id + 'L', boneId, seg(-2 * s + 1, y, -1, y - s + 0.5, 0.5), z, [slot], o),
    part(id + 'R', boneId, seg(1, y - s + 0.5, 2 * s - 1, y, 0.5), z + 1, [slot], o),
  ];
}
// A vent slot on a front face: x along the face from the front corner (left face: negative), y above the block base.
const vent = (id, boneId, x, s, y, z, slot, o) => part(id, boneId, box(3, 4), z, [slot], { at: [x, y - s + Math.abs(x) / 2], ...o });

// One layer: a copper drum and a teal flange on it.
function layer(k, d, dh, f, fh) {
  const b = 'l' + k, z = 20 + k * 30, fy = dh + 2;
  return [
    ...block(b + 'Drum', b, d, dh, 0, z, 'CU_4', 'CU_3', 'CU_2'),
    part(b + 'Rivets', b, { t: 'sdfunion', k: 0, items: [{ ...box(1, 1), at: [-d, dh - d / 2 - 2] }, { ...box(1, 1), at: [-2 * d + 3, dh - 3] }, { ...box(1, 1), at: [d, dh - d / 2 - 2] }] }, z + 3, ['CU_5']),
    vent(b + 'Vent2', b, -d - 1, d, 4, z + 4, 'AMBER', { glow: 0.4, when: 'p2' }),
    vent(b + 'Vent3', b, -d - 1, d, 4, z + 5, 'HOT', { glow: 0.4, when: 'p3' }),
    vent(b + 'Vent3R', b, d + 1, d, 4, z + 6, 'HOT', { glow: 0.4, when: 'p3' }),
    ...block(b + 'Flange', b, f, fh, dh, z + 8, 'T_4', 'T_3', 'T_1'),
    ...lines(b + 'Line', b, f, fy, z + 11, 'CY', { glow: 0.4 }),
    ...lines(b + 'Line2', b, f, fy, z + 13, 'AMBER', { glow: 0.4, when: 'p2' }),
    ...lines(b + 'Line3', b, f, fy, z + 15, 'HOT', { glow: 0.4, when: 'p3' }),
    ...lines(b + 'LineC', b, f, fy, z + 17, 'WHITE', { glow: 0.4, when: 'charge' }),
  ];
}

const LEG = { outline: 'OUT' };
export default {
  schema: 'hairline.rig/1', id: 'latchup_tq', view: 'side', axes: 'drawn for the solid (three-quarter) view; x right, y up, origin at the centre of the feet', size: [72, 100],
  palette: PALETTE,
  params: [
    { id: 'core', def: 0.3, min: 0.3, max: 1 }, { id: 'p2', def: 0, min: 0, max: 1 }, { id: 'p3', def: 0, min: 0, max: 1 },
    { id: 'latch', def: 0, min: 0, max: 1 }, { id: 'gain', def: 0, min: 0, max: 1 }, { id: 'exposed', def: 0, min: 0, max: 1 }, { id: 'charge', def: 0, min: 0, max: 1 },
  ],
  bones: [
    bone('root', null, [0, 0]),
    bone('legs', 'root', [0, 0]),
    bone('body', 'root', [0, 30]),
    bone('l1', 'body', [0, 0]),
    bone('l2', 'l1', [0, 18]),
    bone('l3', 'l2', [0, 14]),
    bone('l4', 'l3', [0, 13]),
    bone('cap', 'l4', [0, 12]),
  ],
  parts: [
    // The third leg, behind the plume.
    part('legBack', 'legs', seg(0, 32, 0, 19, 2), 1, ['CU_2'], LEG),
    part('footBack', 'legs', oct(5), 2, ['CU_2'], { at: [0, 18], outline: 'OUT' }),
    // The plume: hot gas from the vent in the deck to the underside. Three flat steps. It widens with the gain.
    part('plume', 'legs', box(12, 24, 3), 3, ['HOT'], { at: [0, 13], glow: 0.8, scale: 'core' }),
    part('plumeMid', 'legs', box(8, 22, 2), 4, ['AMBER'], { at: [0, 13], glow: 0.9, scale: 'core' }),
    part('plumeCore', 'legs', box(4, 20, 1), 5, ['WHITE'], { at: [0, 13], glow: 1, scale: 'core' }),
    part('plumeLatch', 'legs', box(12, 24, 3), 6, ['WHITE'], { at: [0, 13], glow: 1.2, scale: 'core', when: 'latch' }),
    // The two front legs: a thigh from the underside out to a knee, a shin down to a foot pad.
    part('footL', 'legs', oct(6), 7, ['CU_2', 'CU_3', 'CU_4'], { at: [-33, 2], outline: 'OUT' }),
    part('footR', 'legs', oct(6), 8, ['CU_2', 'CU_3', 'CU_4'], { at: [33, 2], outline: 'OUT' }),
    part('shinL', 'legs', seg(-32, 4, -28, 18, 2.5), 9, ['CU_3', 'CU_4', 'CU_5'], { bevel: 1, ...LEG }),
    part('shinR', 'legs', seg(32, 4, 28, 18, 2.5), 10, ['CU_2', 'CU_3', 'CU_4'], { bevel: 1, ...LEG }),
    part('thighL', 'legs', seg(-28, 18, -17, 29, 3), 11, ['CU_3', 'CU_4', 'CU_5'], { bevel: 1, ...LEG }),
    part('thighR', 'legs', seg(28, 18, 17, 29, 3), 12, ['CU_2', 'CU_3', 'CU_4'], { bevel: 1, ...LEG }),
    part('kneeL', 'legs', circle(3.5), 13, ['T_1', 'T_3', 'T_4'], { at: [-28, 18], bevel: 1, ...LEG }),
    part('kneeR', 'legs', circle(3.5), 14, ['T_1', 'T_2', 'T_3'], { at: [28, 18], bevel: 1, ...LEG }),
    // Four layers, bottom to top.
    ...layer(1, 14, 12, 17, 6),
    ...layer(2, 12, 8, 15, 6),
    ...layer(3, 10.5, 8, 13, 5),
    ...layer(4, 9, 7, 11, 5),
    // The core window in the front corner of layer 1: a dark bezel and three flat steps that grow with `core`.
    part('bezel', 'l1', box(14, 12, 1), 70, ['INK'], { at: [0, -6], outline: 'OUT' }),
    part('bezelIn', 'l1', box(12, 10), 71, ['CU_1'], { at: [0, -6] }),
    part('chargeFrame', 'l1', box(14, 12, 1), 72, ['WHITE'], { at: [0, -6], glow: 1, when: 'charge' }),
    part('chargeIn', 'l1', box(12, 10), 73, ['CU_1'], { at: [0, -6], when: 'charge' }),
    part('core', 'l1', box(12, 10), 74, ['HOT'], { at: [0, -6], glow: 0.8, scale: 'core' }),
    part('coreMid', 'l1', box(8, 6), 75, ['AMBER'], { at: [0, -6], glow: 0.9, scale: 'core' }),
    part('coreHot', 'l1', box(4, 2), 76, ['WHITE'], { at: [0, -6], glow: 1, scale: 'core' }),
    part('coreLatch', 'l1', box(12, 10), 77, ['WHITE'], { at: [0, -6], glow: 1.2, scale: 'core', when: 'latch' }),
    part('coreOpen', 'l1', box(12, 10), 78, ['GREEN'], { at: [0, -6], glow: 0.9, when: 'exposed' }),
    part('coreOpenIn', 'l1', box(6, 4), 79, ['WHITE'], { at: [0, -6], glow: 1, when: 'exposed' }),
    // The cap and its port.
    part('seam', 'l4', box(40, 3), 168, ['WHITE'], { at: [0, 12.5], glow: 1.2, when: 'p3' }),
    ...block('cap', 'cap', 7.5, 5, 0, 170, 'CU_5', 'CU_4', 'CU_2'),
    part('port', 'cap', box(4, 5), 174, ['CU_3', 'CU_4', 'CU_5'], { at: [0, 8], outline: 'OUT' }),
    part('portLamp', 'cap', box(2, 2), 175, ['CY'], { at: [0, 9], glow: 0.9 }),
    part('portLamp2', 'cap', box(2, 2), 176, ['AMBER'], { at: [0, 9], glow: 0.9, when: 'p2' }),
    part('portLamp3', 'cap', box(2, 2), 177, ['HOT'], { at: [0, 9], glow: 1, when: 'p3' }),
    part('portCharge', 'cap', box(4, 5), 178, ['WHITE'], { at: [0, 8], glow: 1.2, when: 'charge' }),
  ],
  chains: [],
  boxes: {
    hurt: [
      { id: 'core', shape: 'rect', bone: 'l1', at: [0, -6], size: [12, 10], state: 'exposed', dmg: 1 },
      { id: 'armour', shape: 'rect', bone: 'root', at: [0, 48], size: [56, 96], state: 'always', dmg: 0.5 },
    ],
    hit: [],
  },
  clips: [], biomes: ['B1'], role: 'boss',
};
