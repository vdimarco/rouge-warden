// Rig data hero_top (hairline.rig/1). Clips are in clips_hero.js.
// The hero of refs/locked/hero_sheet.jpg in the plan view (round 4). It stands on the floor as a three-quarter
// figure, as in refs/locked/topdown.jpg: head top and one face, torso, two arms, two legs. 20 px wide,
// about 29 px tall with the antenna. The origin is at the feet.
// `draw: 'tq'` sends this rig to anim/tq.js. That file places the parts for each of the 8 facings. No part is
// turned: every record is a box square to the pixel grid. The `prim` sizes below are the sizes seen from the
// front (facing 2). Bones are in the floor plane: +x forward, +y right, z up. tq.js reads them as numbers
// (foot stride, arm swing, twist, tumble); see the list at the top of that file.
import { HERO_PALETTE, T_L, T_M, T_D, T_PIPE, piece, detail, rbox, VISOR_GLOW, CORE_GLOW } from './_hero_common.js';

const arm = (side, y, extra) => [
  { id: 'upperArm' + side, parent: 'torso', pos: [0, y, 1], len: 4, dir: [1, 0, 0], lim: [-170, 170] },
  { id: 'foreArm' + side, parent: 'upperArm' + side, pos: [4, 0, 0], len: 4, dir: [1, 0, 0], lim: [0, 140], ...(extra || {}) },
];
// z of the parts (round 5): feet 0 to 7, torso 20, arms 30 to 37, head 50 to 57, antenna 60, tip 61. tq.js adds
// 4 to the near foot, 10 to the near arm and takes 20 from the far arm, so no two parts that overlap share a z.
const armParts = (side) => { const z = side === 'L' ? 30 : 34; return [
  piece('arm' + side, 'upperArm' + side, rbox(3, 4, 1), null, z, T_M, { join: 'arm' + side, ...LINE }),
  piece('fore' + side, 'foreArm' + side, rbox(3, 3, 0), null, z, T_M, { join: 'arm' + side, ...LINE }),
  piece('hand' + side, 'foreArm' + side, rbox(3, 2, 0), null, z, T_M, { join: 'arm' + side, ...LINE }),
  // Round 5 (critic, hero item 4): a dark gap between arm and torso, a cuff band, a gap between the gripper fingers.
  detail('gap' + side, 'upperArm' + side, rbox(1, 5, 0), null, z + 1, DARK),
  detail('cuff' + side, 'foreArm' + side, rbox(3, 2, 0), null, z + 2, ['SHELL_D']),
  detail('grip' + side, 'foreArm' + side, rbox(1, 1, 0), null, z + 3, DARK),
]; };
const DARK = ['OUT'];
// Round 6 (critic, hero item 2): the outline of this rig is brown, not the violet-black (palette slot LINE).
// The base colour is the darkest tone of the cream ramp (#6e5f52, shared, so the rig loads in any biome). In a
// B1 room the variant makes it the dark copper brown #3a1d10: on the plan floor (#433c50, #524a60, #62504f)
// a #6e5f52 line is as light as the floor and the figure lost its edge. Details that must stay dark (bezel,
// slots, gaps) keep OUT.
const LINE = { outline: 'LINE' };
// Round 5 (critic, hero item 2): the tip is amber-white and strong enough for the light pass to draw one amber
// halo ring round it (the ring starts at about 0.45). The hero's own shapes have the noglow mask, so the ring
// shows on the floor beside the antenna and does not cover the head.
const TIP = { slot: 'ANT', k: 0.7, light: { color: 'ANT', radius: 10, k: 0.5, shadow: false } };

export default {
  schema: 'hairline.rig/1',
  id: 'hero_top',
  view: 'top',
  draw: 'tq',
  axes: 'bones in the floor plane: +x forward, +y right, z up; drawn as a three-quarter figure, one pose per facing',
  size: [20, 29],
  facings: 8,
  palette: { ...HERO_PALETTE, LINE: '#6e5f52' },
  variants: { B1: { LINE: '#3a1d10' } },
  params: [
    { id: 'armed', def: 0, min: 0, max: 1 },
    { id: 'leanPx', def: 0.33, min: 0, max: 0.5 },
    { id: 'shadowScale', def: 1, min: 0.5, max: 1 },
    { id: 'bob', def: 0, min: 0, max: 2 },
  ],
  bones: [
    { id: 'root', parent: null, pos: [0, 0, 0], len: 0 },
    { id: 'hip', parent: 'root', pos: [0, 0, 0], len: 0 },
    { id: 'torso', parent: 'hip', pos: [0, 0, 4], len: 0, lim: [-30, 30] },
    { id: 'head', parent: 'torso', pos: [0, 0, 4], len: 0, lim: [-45, 45] },
    { id: 'antenna', parent: 'head', pos: [-2, 0, 4], len: 2, dir: [0, 0, 1] },
    { id: 'footL', parent: 'root', pos: [3, -4, 0], len: 0, lim: [0, 3] },
    { id: 'footR', parent: 'root', pos: [3, 4, 0], len: 0, lim: [0, 3] },
    ...arm('L', -9), ...arm('R', 9, { mount: 'weaponMount' }),
  ],
  parts: [
    // Round 5 (critic, hero item 3): cream legs on a brown sole.
    piece('footL', 'footL', rbox(3, 4, 0), null, 0, T_M, LINE),
    piece('footR', 'footR', rbox(3, 4, 0), null, 1, T_M, LINE),
    detail('soleL', 'footL', rbox(3, 1, 0), null, 2, ['SHELL_D']),
    detail('soleR', 'footR', rbox(3, 1, 0), null, 3, ['SHELL_D']),
    piece('torso', 'torso', rbox(12, 7, 1), null, 20, T_M, LINE),
    detail('slot', 'torso', rbox(4, 1, 0), null, 21, DARK),
    ...armParts('L'), ...armParts('R'),
    // Head: the box is the mid tone (the face we see). The top face is the light tone.
    piece('head', 'head', rbox(20, 15, 3), null, 50, T_M, LINE),
    detail('headTop', 'head', rbox(18, 5, 2), null, 51, ['LINE', ...T_L]),
    detail('rim', 'head', rbox(1, 6, 0), null, 58, ['SHELL_L']),
    // The visor panel on the front face: dark bezel, cyan panel, bright core. tq.js moves and narrows it as
    // the hero turns. From the back it is gone and two vent slots show.
    detail('bezel', 'head', rbox(16, 8, 1), null, 52, DARK),
    detail('visor', 'head', rbox(12, 4, 0), null, 56, ['VISOR'], { emissive: VISOR_GLOW(16) }),
    detail('visorCore', 'head', rbox(6, 2, 0), null, 57, ['VISOR_C'], { emissive: CORE_GLOW }),
    detail('ear', 'head', rbox(2, 3, 0), null, 53, DARK),
    detail('ventL', 'head', rbox(2, 3, 0), null, 54, DARK),
    detail('ventR', 'head', rbox(2, 3, 0), null, 55, DARK),
    // Antenna: collar, copper pipe, the bend toward the facing, amber tip. Drawn last.
    piece('collar', 'antenna', rbox(4, 3, 1), null, 60, T_D, { join: 'antenna', ...LINE }),
    piece('antenna', 'antenna', rbox(2, 4, 0), null, 60, T_PIPE, { join: 'antenna', ...LINE }),
    piece('antennaArm', 'antenna', rbox(6, 2, 0), null, 60, T_PIPE, { join: 'antenna', ...LINE }),
    piece('tip', 'antenna', rbox(2, 2, 0), null, 61, ['ANT', 'ANT', 'ANT', 'ANT_C'], { emissive: TIP, ...LINE }),
  ],
  chains: [
    { id: 'tipLag', kind: 'spring', root: 'antenna', n: 1, stick: 0, k: 200, zeta: 0.6 },
    { id: 'headLag', kind: 'spring', root: 'head', n: 1, stick: 0, k: 200, zeta: 0.6 },
  ],
  boxes: {
    hurt: [{ id: 'body', shape: 'circle', bone: 'root', at: [0, 0], r: 7, state: 'always' }],
    hit: [],
  },
  clips: [],
  biomes: ['B1'],
  role: 'hero',
  outlinePrepend: true,
};
