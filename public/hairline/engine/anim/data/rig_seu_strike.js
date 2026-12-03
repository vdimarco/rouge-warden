// Rig data seu_strike (hairline.rig/1), round 6. Locked image: refs/locked/enemy_seu_strike.jpg: a bright ring with a
// white core and thin rays.
// Colour (the open question of LOCKED.md and RIG.md section 8, decided here): the ring is the EUV violet ramp of B2
// in a B2 room. A B1 room has one violet, the shared #7a52e0. There the ring is that violet at its edge, the B1 pink
// #ff8fb0 as its bright step, and white. No brown. views/actors.js draws the strike mark in the same two colours.
// The white ring is 3 px wide inside a pink and violet edge, 18 px across; the rays reach 26 px. It is a flat disc of light that faces the camera in
// every view. `seu_strike` uses the top-view math (plan room); `seu_strike_side` is the same drawing in the side-view
// math (side and solid rooms). In the wind-up the rays grow and a white outer ring shows.
import { bone, part, circle, ring, seg, variant } from './_enemy_common.js';

const DIRS = [[1, 0], [0.71, 0.71], [0, 1], [-0.71, 0.71], [-1, 0], [-0.71, -0.71], [0, -1], [0.71, -0.71]];

const top = {
  schema: 'hairline.rig/1', id: 'seu_strike', view: 'top', axes: 'top view: x right, y down the screen, origin at the centre', size: [26, 26],
  palette: { OUT: '#2a1458', V_2: '#4a2a9a', V_3: '#7a52e0', V_4: '#b49cff', W: '#e0e8f6', FLASH: '#ffffff' },
  variants: { B1: { OUT: '#1a1220', V_2: '#7a52e0', V_3: '#7a52e0', V_4: '#ff8fb0', W: '#ffffff' } },
  params: [{ id: 'strike', def: 0, min: 0, max: 1 }],
  bones: [
    bone('root', null, [0, 0, 0]),
    bone('ring', 'root', [0, 0, 0], { len: 6, dir: [1, 0, 0], lim: [-360, 360] }),
    bone('core', 'root', [0, 0, 0], { len: 2, dir: [1, 0, 0] }),
    ...DIRS.map((d, i) => bone('ray' + i, 'ring', [0, 0, 0], { len: 4, dir: [d[0], d[1], 0], lim: [-10, 10] })),
  ],
  parts: [
    part('flashRing', 'root', ring(14.5, 1), 1, ['W'], { glow: 0.4, when: 'strike' }),
    // 8 thin rays. They grow to 17 px from the centre as `strike` rises.
    part('rays', 'ring', { ...seg(10, 0, 13, 0, 0.5), perBone: 'ray*', bLenStrike: 17 }, 2, ['V_4'], { glow: 0.4 }),
    // The disc: a violet edge, 1.5 px of the bright step, a white ring of 3 px, the bright step again, a white core.
    part('edge', 'ring', circle(9), 3, ['V_2'], { outline: 'OUT' }),
    part('ring', 'ring', circle(8), 4, ['V_4'], { glow: 0.4 }),
    part('ringHot', 'ring', circle(6.5), 5, ['W'], { glow: 0.4 }),
    part('halo', 'core', circle(3.5), 6, ['V_4'], { glow: 0.4 }),
    part('core', 'core', circle(1.5), 7, ['W'], { glow: 1.2, light: { color: 'V_4', radius: 14, k: 0.6, shadow: false } }),
  ],
  chains: [],
  boxes: { hurt: [{ id: 'body', shape: 'circle', bone: 'root', at: [0, 0], r: 8, state: 'always' }], hit: [] },
  clips: [], biomes: ['B2'], role: 'enemy',
};

export const SEU_STRIKE_SIDE = variant(top, 'seu_strike_side', (parts, r) => {
  r.view = 'side'; r.axes = 'drawn for the side and the solid view; x right, y up, origin at the centre';
});

export default top;
