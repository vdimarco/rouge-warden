// Rig data hero_3d (hairline.rig/1). Clips are in clips_hero.js.
// The hero of refs/locked/hero_sheet.jpg as boxes, at the audit A2 size for tier C: 24 px wide and
// 41 px tall (the side sizes times 1.2). Head 24 x 17 x 16, torso 17 x 12 x 12, legs 7, antenna 5.
// Axes: x right, y up, z toward the viewer. The model faces -z, so a chase camera sees its back
// (the right figure of the sheet). Draw option `yaw: 180` turns the face to the camera.
// `zb` is a draw order bias for the flat projection: legs under the torso, arms over it, the head
// over both, and each detail over the box it sits on. Parts with the same depth and bias join.
import { HERO_PALETTE, T_M, T_D, T_PIPE, O_L, O_D, box3, VISOR_GLOW, CORE_GLOW, TIP_GLOW } from './_hero_common.js';

const FLAT = { mode: 'flat' };
const P = (id, bone, prim, at, ramp, zb, extra) => ({ id, bone, prim, at, mat: { ramp }, bevel: FLAT, outline: 'inherit', zb, ...(extra || {}) });
const D = (id, bone, prim, at, ramp, zb, extra) => ({ id, bone, prim, at, mat: { ramp }, bevel: FLAT, outline: 'none', zb, ...(extra || {}) });

const leg = (s, x) => [
  { id: 'thigh' + s, parent: 'hip', pos: [x, 0, 0], len: 3.5, dir: [0, -1, 0], lim3: { x: [-50, 50], y: [-20, 20], z: [-15, 15] }, ik: 'two-bone', bend: 1 },
  { id: 'shin' + s, parent: 'thigh' + s, pos: [0, -3.5, 0], len: 3.5, dir: [0, -1, 0], lim3: { x: [-80, 0] } },
  { id: 'foot' + s, parent: 'shin' + s, pos: [0, -3.5, 0], len: 3, dir: [0, 0, -1], lim3: { x: [-35, 35] } },
];
const arm = (s, x, extra) => [
  { id: 'shoulder' + s, parent: 'torso', pos: [x, 11, 0], len: 0 },
  { id: 'upperArm' + s, parent: 'shoulder' + s, pos: [0, 0, 0], len: 5, dir: [0, -1, 0], lim3: { x: [-170, 170], z: [-90, 90] } },
  { id: 'foreArm' + s, parent: 'upperArm' + s, pos: [0, -5, 0], len: 5, dir: [0, -1, 0], lim3: { x: [0, 140] }, ...(extra || {}) },
];
const legParts = (s) => [
  P('thigh' + s, 'thigh' + s, box3(6, 4, 6, 1), [0, -1.75, 0], T_M, -2),
  P('shin' + s, 'shin' + s, box3(6, 3.5, 6, 1), [0, -1.75, 0], T_M, -2),
  D('sole' + s, 'foot' + s, box3(6, 1, 7), [0, 0.5, -0.5], O_D, -1),
];
const armParts = (s) => [
  P('arm' + s, 'upperArm' + s, box3(4, 6, 4, 1), [0, -2.5, 0], T_M, 2),
  P('fore' + s, 'foreArm' + s, box3(4, 6, 4, 1), [0, -2.5, 0], T_M, 2),
  P('hand' + s, 'foreArm' + s, box3(4, 3, 4, 1), [0, -6, 0], T_M, 2),
  D('cuff' + s, 'foreArm' + s, box3(4, 1, 4.2), [0, -3.5, 0], O_D, 3),
  D('grip' + s, 'foreArm' + s, box3(2, 1, 4.2), [0, -7, 0], ['OUT'], 3),
  D('cap' + s, 'upperArm' + s, box3(4, 1, 4.2), [0, 0, 0], O_L, 3),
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
    ...arm('L', -10), ...arm('R', 10, { mount: 'weaponMount' }),
  ],
  parts: [
    ...legParts('L'), ...legParts('R'),
    // Torso: box, dark band under the head, dark base band, chest slot in front, port on the back.
    P('torso', 'torso', box3(17, 12, 12, 2), [0, 6, 0], T_M, 0),
    D('torsoLight', 'torso', box3(15, 1, 12.2), [0, 10.5, 0], O_L, 1),
    D('torsoNeck', 'torso', box3(15, 1, 12.2), [0, 11.5, 0], O_D, 1),
    D('torsoBase', 'torso', box3(15, 2, 12.2), [0, 1, 0], O_D, 1),
    D('slot', 'torso', box3(5, 1, 1), [0, 7.5, -6.2], ['OUT'], 2),
    D('port', 'torso', box3(4, 3, 1), [0, 4.5, 6.2], ['SHELL_D'], 2),
    ...armParts('L'), ...armParts('R'),
    // Head: the big box. Two slots on the back, the visor panel on the face.
    P('head', 'head', box3(24, 17, 16, 2), [0, 8.5, 0], T_M, 4),
    D('headLight', 'head', box3(22, 2, 16.2, 1), [0, 16, 0], O_L, 5),
    D('headBase', 'head', box3(22, 2, 16.2, 1), [0, 1, 0], O_D, 5),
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
