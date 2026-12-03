// Rig data hero_side (hairline.rig/1). Clips are in clips_hero.js.
// Built from refs/locked/hero_sheet.jpg (left figure) at the audit A2 size: 20 px wide, 34 px tall.
// Head 20 x 13, torso 14 x 10, legs 6, antenna 5 (the sheet has a taller antenna and a flatter head
// than the A2 targets; both are inside the 1 px tolerance). Feet centre is the origin. x forward, y up.
// Round 4: bezel round the visor, a clean bent antenna, a cuff and a two finger gripper, a 3 px gap
// between the legs, and three flat tones on the head and on the torso.
import { HERO_PALETTE, T_L, T_M, T_D, T_PIPE, O_D, piece, detail, rbox, CORE_GLOW } from './_hero_common.js';

// Glow of the side rig (round 4). The visor panel and the tip are small, so their halo must stay small:
// a strong halo covered the bezel and turned the antenna into a ball. The lights keep their strength.
const VISOR_GLOW = { slot: 'VISOR', k: 0.3, light: { color: 'VISOR', radius: 16, k: 0.45, shadow: false } };
const TIP_GLOW = { slot: 'ANT', k: 0.5, light: { color: 'ANT', radius: 10, k: 0.5, shadow: false } };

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
// Each leg is 5 px wide. The legs stand 3 px apart, so the gap shows the floor line between them.
const legParts = (side, z, tone) => [
  piece('thigh' + side, 'thigh' + side, rbox(5, 4, 1), [0, -1.5], z, tone, { join: 'leg' + side }),
  piece('shin' + side, 'shin' + side, rbox(5, 3, 0), [0, -1.5], z, tone, { join: 'leg' + side }),
  piece('sole' + side, 'foot' + side, rbox(5, 1, 0), [0, 0.5], z, T_D, { join: 'leg' + side }),
];
// Arm: sleeve, forearm and gripper hand share a z. On top: a light cap on the shoulder, a cuff (a light
// line over a dark band 2 px high) and a dark notch that splits the gripper into two fingers.
// The hand is lighter than the sleeve, so the gripper reads.
// A band that reaches the edge of the silhouette is a piece with the z and the join tag of its parent, not a
// detail. The outline pass draws a line only next to a pixel with the outline mask, so a detail on the edge
// made a hole in the outline. Equal z: the later record wins, so a band comes after its parent in the list.
const armParts = (name, side, z, tone, hand, lit) => [
  piece('arm' + name, 'upperArm' + side, rbox(4, 5, 1), [0, -2], z, tone, { join: 'arm' + name }),
  piece('fore' + name, 'foreArm' + side, rbox(4, 5, 0), [0, -2], z, tone, { join: 'arm' + name }),
  piece('hand' + name, 'foreArm' + side, rbox(4, 3, 1), [0, -4.5], z, hand, { join: 'arm' + name }),
  piece('cuff' + name, 'foreArm' + side, rbox(4, 2, 0), [0, -2], z, T_D, { join: 'arm' + name }),
  ...(lit ? [
    piece('cuffLine' + name, 'foreArm' + side, rbox(4, 1, 0), [0, -0.5], z, T_L, { join: 'arm' + name }),
    piece('cap' + name, 'upperArm' + side, rbox(4, 1, 0), [0, 0], z, T_L, { join: 'arm' + name }),
  ] : []),
  detail('grip' + name, 'foreArm' + side, rbox(2, 2, 0), [0, -5], z + 2, ['OUT']),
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
    ...leg('Near', -4.5), ...leg('Far', 3.5),
    ...arm('L', -7), ...arm('R', 6, { mount: 'weaponMount' }),
  ],
  parts: [
    // Far side first: it sits behind the torso and peeks out in front.
    ...armParts('Far', 'R', 1, T_D, T_D, false),
    ...legParts('Far', 6, T_D),
    ...legParts('Near', 8, T_M),
    // Torso: a box in three tones. The side face is the mid tone. The front face (the front 5 px) is the
    // light tone and carries the chest slot. A dark band lies under the head and a dark band at the base.
    piece('torso', 'torso', rbox(14, 10, 2), [0, 5], 20, T_M, { join: 'torso' }),
    piece('torsoFront', 'torso', rbox(5, 7, 0), [4.5, 5.5], 20, T_L, { join: 'torso' }),
    piece('torsoBase', 'torso', rbox(12, 2, 0), [0, 1], 20, T_D, { join: 'torso' }),
    detail('torsoNeck', 'torso', rbox(12, 1, 0), [0, 9.5], 22, O_D),
    detail('slot', 'torso', rbox(4, 1, 0), [4, 6.5], 24, ['OUT']),
    // Head: the big box in three tones. Light top (3 rows), mid face, dark bottom (2 rows).
    // Ear slot at the back. The visor is a dark bezel 10 x 8 with a cyan panel 8 x 4 and a bright core.
    piece('head', 'head', rbox(20, 13, 3), [0, 6.5], 30, T_M, { join: 'head' }),
    piece('headLight', 'head', rbox(18, 3, 2), [0, 11.5], 30, T_L, { join: 'head' }),
    piece('headBase', 'head', rbox(16, 2, 1), [0, 1], 30, T_D, { join: 'head' }),
    detail('ear', 'head', rbox(2, 3, 0), [-6, 6.5], 33, ['OUT']),
    detail('bezel', 'head', rbox(10, 8, 1), [4, 6], 34, ['OUT']),
    detail('visor', 'head', rbox(8, 4, 0), [4, 6], 35, ['VISOR'], { emissive: VISOR_GLOW }),
    detail('visorCore', 'head', rbox(4, 2, 0), [4, 6], 36, ['VISOR_C'], { emissive: CORE_GLOW }),
    // Antenna, as on the sheet: a dark collar, a copper pipe 2 px thick that rises 4 px and bends 90 degrees
    // to the front. The top of the bend has a light line. The amber tip is the lead's choice (audit A3).
    piece('collar', 'antenna', rbox(4, 1, 0), [0, 0.5], 40, T_D, { join: 'antenna' }),
    piece('antenna', 'antenna', rbox(2, 4, 0), [0, 3], 40, T_PIPE, { join: 'antenna' }),
    piece('antennaArm', 'antenna', rbox(4, 2, 0), [2, 4], 40, T_PIPE, { join: 'antenna' }),
    piece('tip', 'antenna', rbox(2, 2, 0), [5, 4], 40, ['ANT', 'ANT', 'ANT', 'ANT_C'], { join: 'antenna', emissive: TIP_GLOW }),
    // Near arm in front.
    ...armParts('Near', 'L', 50, T_M, T_L, true),
  ],
  chains: [
    // The antenna is a stiff pipe. It leans back with speed and wobbles when the speed changes.
    { id: 'antennaLag', kind: 'spring', root: 'antenna', n: 1, stick: 0, k: 260, zeta: 0.5, drive: 'vel', gain: 0.1, range: 16 },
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
