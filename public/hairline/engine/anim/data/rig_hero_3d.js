// Rig data hero_3d (hairline.rig/1). Clips are in clips_hero.js.
// The hero of refs/locked/hero_sheet.jpg as boxes, at the audit A2 size for tier C: 24 px wide and
// 41 px tall (the side sizes times 1.2). Head 24 x 17 x 16, torso 14 x 12 x 12, legs 7, antenna 5.
// Round 4: the head and the torso are the light shell tone, the limbs are one tone darker and stand clear.
// Axes: x right, y up, z toward the viewer. The model faces -z, so a chase camera sees its back
// (the right figure of the sheet). Draw option `yaw: 180` turns the face to the camera.
// `zb` is a draw order bias for the flat projection: legs under the torso, arms over it, the head
// over both, and each detail over the box it sits on. Parts with the same depth and bias join.
import { HERO_PALETTE, T_L, T_D, T_PIPE, O_M, O_D, box3, VISOR_GLOW, CORE_GLOW, TIP_GLOW } from './_hero_common.js';

const FLAT = { mode: 'flat' };
const P = (id, bone, prim, at, ramp, zb, extra) => ({ id, bone, prim, at, mat: { ramp }, bevel: FLAT, outline: 'inherit', zb, ...(extra || {}) });
const D = (id, bone, prim, at, ramp, zb, extra) => ({ id, bone, prim, at, mat: { ramp }, bevel: FLAT, outline: 'none', zb, ...(extra || {}) });

// Limb tones. The limbs must read at 24 px, so they are not the tone of the box they hang on: the head and
// the torso are the light shell tone, an arm and a leg are the mid tone with a dark cuff, a dark hand and a
// dark foot, as on the sheet. Each arm stands 1 px clear of the torso, so the outline pass draws a line round it.
const T_LIMB = ['SHELL_D', 'SHELL_M', 'SHELL_M', 'SHELL_M'];
const T_HAND = ['SHELL_D', 'SHELL_D', 'SHELL_D', 'SHELL_D'];
const T_FOOT = ['OUT', 'OUT', 'OUT', 'SHELL_D'];          // the dark sole: it reads on brass and on steel

const leg = (s, x) => [
  { id: 'thigh' + s, parent: 'hip', pos: [x, 0, 0], len: 3.5, dir: [0, -1, 0], lim3: { x: [-50, 50], y: [-20, 20], z: [-15, 15] }, ik: 'two-bone', bend: 1 },
  { id: 'shin' + s, parent: 'thigh' + s, pos: [0, -3.5, 0], len: 3.5, dir: [0, -1, 0], lim3: { x: [-80, 0] } },
  { id: 'foot' + s, parent: 'shin' + s, pos: [0, -3.5, 0], len: 3, dir: [0, 0, -1], lim3: { x: [-35, 35] } },
];
const arm = (s, x, extra) => [
  { id: 'shoulder' + s, parent: 'torso', pos: [x, 10, 0], len: 0 },
  { id: 'upperArm' + s, parent: 'shoulder' + s, pos: [0, 0, 0], len: 5, dir: [0, -1, 0], lim3: { x: [-170, 170], z: [-90, 90] } },
  { id: 'foreArm' + s, parent: 'upperArm' + s, pos: [0, -5, 0], len: 5, dir: [0, -1, 0], lim3: { x: [0, 140] }, ...(extra || {}) },
];
// A leg is 5 px wide with a 3 px gap to the other leg. The foot is a dark block 2 px high.
const legParts = (s) => [
  P('thigh' + s, 'thigh' + s, box3(5, 4, 6), [0, -1.75, 0], T_LIMB, -2),
  P('shin' + s, 'shin' + s, box3(5, 2.5, 6), [0, -1.25, 0], T_LIMB, -2),
  P('sole' + s, 'foot' + s, box3(5, 2, 6), [0, 1, -0.5], T_FOOT, -1),
];
// An arm is 3 px wide and hangs 1 px clear of the torso, under the overhang of the head.
const armParts = (s) => [
  P('arm' + s, 'upperArm' + s, box3(3, 6, 4), [0, -2.5, 0], T_LIMB, 2),
  P('fore' + s, 'foreArm' + s, box3(3, 5, 4), [0, -2, 0], T_LIMB, 2),
  P('hand' + s, 'foreArm' + s, box3(3, 3, 4), [0, -5.5, 0], T_HAND, 2),
  D('cuff' + s, 'foreArm' + s, box3(3, 1, 4.2), [0, -3.5, 0], O_D, 3),
];

export default {
  schema: 'hairline.rig/1',
  id: 'hero_3d',
  view: '3d',
  axes: 'right-handed; x right, y up, z toward viewer; model faces -z; origin at feet centre',
  size: [24, 41, 16],
  palette: HERO_PALETTE,
  params: [{ id: 'armed', def: 0, min: 0, max: 1 }],
  bones: [
    { id: 'root', parent: null, pos: [0, 0, 0], len: 0 },
    { id: 'hip', parent: 'root', pos: [0, 7, 0], len: 0 },
    { id: 'torso', parent: 'hip', pos: [0, 0, 0], len: 12, dir: [0, 1, 0], lim3: { x: [-12, 12], y: [-30, 30], z: [-12, 12] } },
    { id: 'head', parent: 'torso', pos: [0, 12, 0], len: 17, dir: [0, 1, 0], lim3: { x: [-15, 15], y: [-60, 60], z: [-10, 10] } },
    { id: 'antenna', parent: 'head', pos: [0, 17, 0], len: 5, dir: [0, 1, 0], lim3: { x: [-40, 40], z: [-40, 40] } },
    ...leg('L', -4), ...leg('R', 4),
    ...arm('L', -9.5), ...arm('R', 9.5, { mount: 'weaponMount' }),
  ],
  parts: [
    ...legParts('L'), ...legParts('R'),
    // Torso: box, dark band under the head, dark base band, chest slot in front, port on the back.
    // The torso is 14 px wide (it was 17), so each arm has a 1 px gap to it inside the 24 px of the head.
    P('torso', 'torso', box3(14, 12, 12, 1), [0, 6, 0], T_L, 0),
    D('torsoNeck', 'torso', box3(12, 2, 12.2), [0, 11, 0], O_D, 1),
    D('torsoBase', 'torso', box3(12, 2, 12.2), [0, 1, 0], O_M, 1),
    D('slot', 'torso', box3(5, 1, 1), [0, 7.5, -6.2], ['OUT'], 2),
    D('port', 'torso', box3(4, 3, 1), [0, 4.5, 6.2], ['SHELL_D'], 2),
    ...armParts('L'), ...armParts('R'),
    // Head: the big box. Two slots on the back, the visor panel on the face.
    P('head', 'head', box3(24, 17, 16, 2), [0, 8.5, 0], T_L, 4),
    D('headBase', 'head', box3(22, 2, 16.2, 1), [0, 1, 0], O_M, 5),
    D('earL', 'head', box3(1, 3, 1), [-5.5, 9.5, 8.2], ['OUT'], 6),
    D('earR', 'head', box3(1, 3, 1), [5.5, 9.5, 8.2], ['OUT'], 6),
    D('bezel', 'head', box3(20, 10, 1), [0, 8.5, -8.2], ['OUT'], 6),
    D('visor', 'head', box3(16, 6, 1), [0, 8.5, -8.4], ['VISOR'], 7, { emissive: VISOR_GLOW(18) }),
    D('visorCore', 'head', box3(8, 2, 1), [0, 8.5, -8.6], ['VISOR_C'], 8, { emissive: CORE_GLOW }),
    // Antenna: collar, pipe up, then a bend to the model's left side, as on the sheet's front and
    // back figures. Amber tip at the end.
    P('collar', 'antenna', box3(4, 1, 4), [0, 0.5, 0], T_D, 5),
    P('antenna', 'antenna', box3(2, 4, 2), [0, 3, 0], T_PIPE, 5),
    P('antennaArm', 'antenna', box3(4, 2, 2), [-3, 4, 0], T_PIPE, 5),
    P('tip', 'antenna', box3(2, 2, 2), [-6, 4, 0], ['ANT', 'ANT', 'ANT_C', 'ANT_C'], 5, { emissive: TIP_GLOW(12) }),
  ],
  chains: [
    { id: 'antennaLag', kind: 'spring', root: 'antenna', n: 1, stick: 0, k: 260, zeta: 0.35, ch: 'rx' },
    { id: 'headLag', kind: 'spring', root: 'head', n: 1, stick: 0, k: 200, zeta: 0.6, ch: 'ry' },
  ],
  boxes: {
    hurt: [
      { id: 'stand', shape: 'capsule', bone: 'root', at: [0, 3.5, 0], size: [27], r: 7, state: 'always' },
      { id: 'low', shape: 'capsule', bone: 'root', at: [0, 3.5, 0], size: [14], r: 7, state: 'roll' },
    ],
    hit: [],
  },
  clips: [],
  biomes: [],
  role: 'hero',
  outlinePrepend: true,
};
