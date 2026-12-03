// Rig data hero_side (hairline.rig/1). Clips are in clips_hero.js.
// Built from refs/locked/hero_sheet.jpg (left figure) at the audit A2 size: 20 px wide, 34 px tall.
// Head 20 x 13, torso 14 x 10, legs 6, antenna 5 (the sheet has a taller antenna and a flatter head
// than the A2 targets; both are inside the 1 px tolerance). Feet centre is the origin. x forward, y up.
import { HERO_PALETTE, T_M, T_D, T_PIPE, O_L, O_D, piece, detail, rbox, VISOR_GLOW, CORE_GLOW, TIP_GLOW } from './_hero_common.js';

const leg = (side, x) => [
  { id: 'thigh' + side, parent: 'hip', pos: [x, 0], len: 3, dir: [0, -1], lim: [-50, 50], ik: 'two-bone', bend: 1 },
  { id: 'shin' + side, parent: 'thigh' + side, pos: [0, -3], len: 3, dir: [0, -1], lim: [-80, 0] },
  { id: 'foot' + side, parent: 'shin' + side, pos: [0, -3], len: 3, dir: [1, 0], lim: [-35, 35] },
];
const arm = (side, x, extra) => [
  { id: 'upperArm' + side, parent: 'torso', pos: [x, 9], len: 4, dir: [0, -1], lim: [-170, 170] },
  { id: 'foreArm' + side, parent: 'upperArm' + side, pos: [0, -4], len: 4, dir: [0, -1], lim: [0, 140], ...(extra || {}) },
];

// Thigh, shin and sole of one leg share a z and a join tag, so they read as one block.
const legParts = (side, z, tone) => [
  piece('thigh' + side, 'thigh' + side, rbox(5, 4, 1), [0, -1.5], z, tone, { join: 'leg' + side }),
  piece('shin' + side, 'shin' + side, rbox(5, 3, 1), [0, -1.5], z, tone, { join: 'leg' + side }),
  piece('sole' + side, 'foot' + side, rbox(6, 1, 0), [0.5, 0.5], z, T_D, { join: 'leg' + side }),
];
// Arm: sleeve, forearm and gripper hand share a z. A light cap on the shoulder, a dark cuff band
// and a dark notch between the gripper fingers sit on top.
const armParts = (name, side, z, tone, lit) => [
  piece('arm' + name, 'upperArm' + side, rbox(4, 5, 1), [0, -2], z, tone, { join: 'arm' + name }),
  piece('fore' + name, 'foreArm' + side, rbox(4, 5, 1), [0, -2], z, tone, { join: 'arm' + name }),
  piece('hand' + name, 'foreArm' + side, rbox(4, 3, 1), [0, -4.5], z, tone, { join: 'arm' + name }),
  detail('cuff' + name, 'foreArm' + side, rbox(4, 1, 0), [0, -2.5], z + 1, O_D),
  detail('grip' + name, 'foreArm' + side, rbox(2, 1, 0), [0, -5.5], z + 2, ['OUT']),
  ...(lit ? [detail('cap' + name, 'upperArm' + side, rbox(4, 1, 0), [0, 0], z + 3, O_L)] : []),
];

export default {
  schema: 'hairline.rig/1',
  id: 'hero_side',
  view: 'side',
  axes: 'x forward, y up, origin at feet centre',
  size: [20, 34],
  palette: HERO_PALETTE,
  params: [
    { id: 'armed', def: 0, min: 0, max: 1 },
    { id: 'squashX', def: 1, min: 0.6, max: 1.4 },
    { id: 'squashY', def: 1, min: 0.6, max: 1.4 },
  ],
  bones: [
    { id: 'root', parent: null, pos: [0, 0], len: 0 },
    { id: 'hip', parent: 'root', pos: [0, 6], len: 0 },
    { id: 'torso', parent: 'hip', pos: [0, 0], len: 10, dir: [0, 1], lim: [-12, 12] },
    { id: 'head', parent: 'torso', pos: [0, 10], len: 13, dir: [0, 1], lim: [-15, 15] },
    { id: 'antenna', parent: 'head', pos: [-2, 13], len: 5, dir: [0, 1], lim: [-40, 40] },
    ...leg('Near', -3), ...leg('Far', 3),
    ...arm('L', -6), ...arm('R', 5, { mount: 'weaponMount' }),
  ],
  parts: [
    // Far side first: it sits behind the torso and peeks out in front.
    ...armParts('Far', 'R', 1, T_D, false),
    ...legParts('Far', 6, T_D),
    ...legParts('Near', 8, T_M),
    // Torso: box, a dark band under the head, a dark base band, one chest slot.
    piece('torso', 'torso', rbox(14, 10, 2), [0, 5], 20, T_M),
    detail('torsoLight', 'torso', rbox(12, 1, 0), [0, 8.5], 21, O_L),
    detail('torsoNeck', 'torso', rbox(12, 1, 0), [0, 9.5], 22, O_D),
    detail('torsoBase', 'torso', rbox(12, 2, 0), [0, 1], 23, O_D),
    detail('slot', 'torso', rbox(4, 1, 0), [4, 6.5], 24, ['OUT']),
    // Head: the big box. Light top band, dark bottom band, ear slot at the back, visor panel in front.
    piece('head', 'head', rbox(20, 13, 3), [0, 6.5], 30, T_M),
    detail('headLight', 'head', rbox(18, 2, 1), [0, 12], 31, O_L),
    detail('headBase', 'head', rbox(18, 2, 1), [0, 1], 32, O_D),
    detail('ear', 'head', rbox(2, 3, 0), [-6, 6.5], 33, ['OUT']),
    detail('bezel', 'head', rbox(10, 9, 1), [4, 6.5], 34, ['OUT']),
    detail('visor', 'head', rbox(8, 5, 0), [4, 6.5], 35, ['VISOR'], { emissive: VISOR_GLOW(16) }),
    detail('visorCore', 'head', rbox(4, 2, 0), [5, 7], 36, ['VISOR_C'], { emissive: CORE_GLOW }),
    // Antenna: dark collar, copper pipe up, 90 degree bend to the front, amber tip.
    piece('collar', 'antenna', rbox(4, 1, 0), [0, 0.5], 40, T_D, { join: 'antenna' }),
    piece('antenna', 'antenna', rbox(2, 4, 0), [0, 3], 40, T_PIPE, { join: 'antenna' }),
    piece('antennaArm', 'antenna', rbox(4, 2, 0), [2, 4], 40, T_PIPE, { join: 'antenna' }),
    piece('tip', 'antenna', rbox(2, 2, 0), [5, 4], 40, ['ANT', 'ANT', 'ANT_C', 'ANT_C'], { join: 'antenna', emissive: TIP_GLOW(10) }),
    // Near arm in front.
    ...armParts('Near', 'L', 50, T_M, true),
  ],
  chains: [
    // The antenna is a stiff pipe. It leans back with speed and wobbles when the speed changes.
    { id: 'antennaLag', kind: 'spring', root: 'antenna', n: 1, stick: 0, k: 260, zeta: 0.35, drive: 'vel', gain: 0.1, range: 16 },
    { id: 'headLag', kind: 'spring', root: 'head', n: 1, stick: 0, k: 200, zeta: 0.6 },
  ],
  boxes: {
    hurt: [
      { id: 'stand', shape: 'rect', bone: 'root', at: [0, 14], size: [14, 28], state: 'always' },
      { id: 'low', shape: 'rect', bone: 'root', at: [0, 7], size: [14, 14], state: 'roll' },
    ],
    hit: [],
  },
  clips: [],
  biomes: [],
  role: 'hero',
  outlinePrepend: true,
};
