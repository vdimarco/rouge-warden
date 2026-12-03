// Rig data hero_top (hairline.rig/1). Clips are in clips_hero.js.
// The hero of refs/locked/hero_sheet.jpg seen from above, at the audit A2 size: the head top is 20 px
// across and 14 px deep. Hands and feet peek out in front. Higher parts shift up the screen (leanPx).
// Axes: +x forward, +y right, z up. The rig is turned to 8 facings at draw time.
import { HERO_PALETTE, T_L, T_M, T_D, T_PIPE, O_M, O_D, piece, detail, rbox, VISOR_GLOW, CORE_GLOW, TIP_GLOW } from './_hero_common.js';

const arm = (side, y, extra) => [
  { id: 'upperArm' + side, parent: 'torso', pos: [0, y, 1], len: 4, dir: [1, 0, 0], lim: [-170, 170] },
  { id: 'foreArm' + side, parent: 'upperArm' + side, pos: [4, 0, 0], len: 4, dir: [1, 0, 0], lim: [0, 140], ...(extra || {}) },
];
const armParts = (side, z) => [
  piece('arm' + side, 'upperArm' + side, rbox(5, 3, 1), [2, 0], z, T_M, { join: 'arm' + side }),
  piece('fore' + side, 'foreArm' + side, rbox(4, 3, 1), [2, 0], z, T_M, { join: 'arm' + side }),
  piece('hand' + side, 'foreArm' + side, rbox(3, 3, 1), [4.5, 0], z, T_D, { join: 'arm' + side }),
];

export default {
  schema: 'hairline.rig/1',
  id: 'hero_top',
  view: 'top',
  axes: 'aim-local: +x forward, +y right, z up; rig turned to 8 facings',
  size: [17, 20],
  facings: 8,
  palette: HERO_PALETTE,
  params: [
    { id: 'armed', def: 0, min: 0, max: 1 },
    { id: 'leanPx', def: 0.33, min: 0, max: 0.5 },
    { id: 'shadowScale', def: 1, min: 0.5, max: 1 },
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
    piece('footL', 'footL', rbox(6, 5, 1), null, 0, T_D),
    piece('footR', 'footR', rbox(6, 5, 1), null, 1, T_D),
    piece('torso', 'torso', rbox(10, 14, 2), null, 2, T_D),
    ...armParts('L', 3), ...armParts('R', 4),
    // Head top: light, with a mid band along the back edge.
    piece('head', 'head', rbox(14, 20, 3), null, 10, T_L),
    detail('headBack', 'head', rbox(2, 16, 0), [-6, 0], 11, O_M),
    // The visor is on the front face. From above it shows as a cyan bar along the front edge.
    detail('bezel', 'head', rbox(3, 16, 1), [5.5, 0], 12, ['OUT']),
    detail('visor', 'head', rbox(2, 12, 0), [6, 0], 13, ['VISOR'], { emissive: VISOR_GLOW(16) }),
    detail('visorCore', 'head', rbox(1, 6, 0), [6.5, 0], 14, ['VISOR_C'], { emissive: CORE_GLOW }),
    // Antenna: collar, pipe to the front, amber tip. Drawn last.
    piece('collar', 'antenna', rbox(4, 4, 1), null, 20, T_D, { join: 'antenna' }),
    piece('antennaArm', 'antenna', rbox(4, 2, 0), [3, 0], 20, T_PIPE, { join: 'antenna' }),
    piece('tip', 'antenna', rbox(2, 2, 0), [6, 0], 21, ['ANT', 'ANT', 'ANT_C', 'ANT_C'], { emissive: TIP_GLOW(10) }),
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
void O_D;
