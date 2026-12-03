// Rig data hero_top (hairline.rig/1). Clips are in clips_hero.js.
// The hero of refs/locked/hero_sheet.jpg in the plan view (round 4). It stands on the floor as a three-quarter
// figure, as in refs/locked/topdown.jpg: head top and one face, torso, two arms, two legs. 20 px wide,
// about 29 px tall with the antenna. The origin is at the feet.
// `draw: 'tq'` sends this rig to anim/tq.js. That file places the parts for each of the 8 facings. No part is
// turned: every record is a box square to the pixel grid. The `prim` sizes below are the sizes seen from the
// front (facing 2). Bones are in the floor plane: +x forward, +y right, z up. tq.js reads them as numbers
// (foot stride, arm swing, twist, tumble); see the list at the top of that file.
import { HERO_PALETTE, T_M, T_D, T_PIPE, O_L, piece, detail, rbox, VISOR_GLOW, CORE_GLOW } from './_hero_common.js';

const arm = (side, y, extra) => [
  { id: 'upperArm' + side, parent: 'torso', pos: [0, y, 1], len: 4, dir: [1, 0, 0], lim: [-170, 170] },
  { id: 'foreArm' + side, parent: 'upperArm' + side, pos: [4, 0, 0], len: 4, dir: [1, 0, 0], lim: [0, 140], ...(extra || {}) },
];
const armParts = (side) => [
  piece('arm' + side, 'upperArm' + side, rbox(3, 4, 1), null, side === 'L' ? 8 : 9, T_M, { join: 'arm' + side }),
  piece('fore' + side, 'foreArm' + side, rbox(3, 3, 0), null, side === 'L' ? 8 : 9, T_M, { join: 'arm' + side }),
  piece('hand' + side, 'foreArm' + side, rbox(3, 2, 0), null, side === 'L' ? 8 : 9, T_D, { join: 'arm' + side }),
];
const DARK = ['OUT'];
// The tip glows, but under the strength where the light pass draws a halo ring (about 0.45): at this size a
// ring would swallow the antenna.
const TIP = { slot: 'ANT', k: 0.4, light: { color: 'ANT', radius: 10, k: 0.5, shadow: false } };

export default {
  schema: 'hairline.rig/1',
  id: 'hero_top',
  view: 'top',
  draw: 'tq',
  axes: 'bones in the floor plane: +x forward, +y right, z up; drawn as a three-quarter figure, one pose per facing',
  size: [20, 29],
  facings: 8,
  palette: HERO_PALETTE,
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
    piece('footL', 'footL', rbox(5, 4, 1), null, 0, T_D),
    piece('footR', 'footR', rbox(5, 4, 1), null, 1, T_D),
    piece('torso', 'torso', rbox(12, 7, 1), null, 6, T_M),
    detail('slot', 'torso', rbox(4, 1, 0), null, 7, DARK),
    ...armParts('L'), ...armParts('R'),
    // Head: the box is the mid tone (the face we see). The top face is the light tone.
    piece('head', 'head', rbox(20, 15, 3), null, 20, T_M),
    detail('headTop', 'head', rbox(18, 5, 2), null, 21, O_L),
    // The visor panel on the front face: dark bezel, cyan panel, bright core. tq.js moves and narrows it as
    // the hero turns. From the back it is gone and two vent slots show.
    detail('bezel', 'head', rbox(16, 8, 1), null, 22, DARK),
    detail('visor', 'head', rbox(12, 4, 0), null, 26, ['VISOR'], { emissive: VISOR_GLOW(16) }),
    detail('visorCore', 'head', rbox(6, 2, 0), null, 27, ['VISOR_C'], { emissive: CORE_GLOW }),
    detail('ear', 'head', rbox(2, 3, 0), null, 23, DARK),
    detail('ventL', 'head', rbox(2, 3, 0), null, 24, DARK),
    detail('ventR', 'head', rbox(2, 3, 0), null, 25, DARK),
    // Antenna: collar, copper pipe, the bend toward the facing, amber tip. Drawn last.
    piece('collar', 'antenna', rbox(4, 3, 1), null, 30, T_D, { join: 'antenna' }),
    piece('antenna', 'antenna', rbox(2, 4, 0), null, 30, T_PIPE, { join: 'antenna' }),
    piece('antennaArm', 'antenna', rbox(5, 2, 0), null, 30, T_PIPE, { join: 'antenna' }),
    piece('tip', 'antenna', rbox(2, 2, 0), null, 31, ['ANT', 'ANT', 'ANT_C', 'ANT_C'], { emissive: TIP }),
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
  biomes: [],
  role: 'hero',
  outlinePrepend: true,
};
