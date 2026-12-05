// Rig data via_void (hairline.rig/1), round 6. Locked image: refs/locked/enemy_via_void.jpg: a dark hole in a wide
// copper flange, with thin tendrils that rise from the rim.
// Three entries, one per view. The flange keeps its size (it is the footprint); the hole grows with `grow`.
//   via_void      side room: the flange lies on the floor 13 px under the origin and is seen edge-on; tendrils rise.
//   via_void_top  plan room: seen from above: a round flange, the hole, the lit inner wall, tendrils on the floor.
//   via_void_tq   solid room: a 2:1 oval on the deck with a rim edge; tendrils rise.
// 4 tendrils of 1 px in two pieces each: the clips sway them. `crack` (set by views/actors.js at half hp) shows two
// cracks through the rim and two broken pieces. `open` above 0.5 (the wind-up and the open pit) lights a hot rim.
import { bone, part, circle, oval, box, ring, seg, oct, poly } from './_enemy_common.js';

const PALETTE = { OUT: '#3a1d10', CU_1: '#3a1d10', CU_2: '#6b3216', CU_3: '#a2501f', CU_4: '#d9772c', CU_5: '#f2a24a', CU_6: '#ffd08a', VOID: '#04080c', HOT: '#ff5a2a', FLASH: '#ffffff' };
const PARAMS = [{ id: 'grow', def: 0.35, min: 0.35, max: 1 }, { id: 'open', def: 0, min: 0, max: 1 }, { id: 'crack', def: 0, min: 0, max: 1 }];
const BOXES = { hurt: [{ id: 'hole', shape: 'circle', bone: 'core', at: [0, 0], r: 9, state: 'always', scaleParam: 'grow', rMin: 3 }], hit: [] };
const CHAINS = [{ id: 'tendrilSway', kind: 'spring', root: 'ring', n: 4, stick: 0, k: 120, zeta: 0.7 }];

// roots: [x, y, dx, dy] of each tendril: where it leaves the rim and which way it grows. Lower piece 8 px, upper 7 px.
function bones(roots) {
  const list = [bone('root', null, [0, 0]), bone('ring', 'root', [0, 0], { len: 12, dir: [1, 0] })];
  roots.forEach((t, i) => list.push(bone('tl' + i, 'ring', [t[0], t[1]], { len: 8, dir: [t[2], t[3]], lim: [-40, 40] })));
  list.push(bone('core', 'root', [0, 0], { len: 8, dir: [1, 0], mount: 'mouth' }));
  roots.forEach((t, i) => list.push(bone('tu' + i, 'tl' + i, [t[2] * 8, t[3] * 8], { len: 7, dir: [t[2], t[3]], lim: [-50, 50] })));
  return list;
}
const tendrils = (z) => [
  part('tendrils', 'ring', { ...seg(0, 0, 0, 8, 0.5), perBone: 'tl*' }, z, ['CU_5'], { glow: 0.3 }),
  part('tendrilTips', 'ring', { ...seg(0, 0, 0, 7, 0.5), perBone: 'tu*' }, z + 1, ['CU_6'], { glow: 0.6 }),
];
const rig = (id, axes, size, roots, parts) => ({
  schema: 'hairline.rig/1', id, view: 'side', axes, size, palette: PALETTE, params: PARAMS, bones: bones(roots), parts,
  chains: CHAINS, boxes: BOXES, clips: [], biomes: ['B1'], role: 'enemy',
});

// Side room. Floor line at y -13. The flange is seen a little from above, as the stage top of the room is.
const F = -9;
const side = rig('via_void', 'x right, y up, origin 13 px above the floor', [28, 30],
  [[-11, F + 1, -0.26, 0.97], [-5, F + 3, 0.17, 0.98], [5, F + 3, -0.17, 0.98], [11, F + 1, 0.26, 0.97]], [
    ...tendrils(1),
    part('edge', 'root', oval(14, 4), 3, ['CU_2'], { at: [0, F - 2], outline: 'OUT' }),
    part('flange', 'root', oval(14, 4), 4, ['CU_4'], { at: [0, F], outline: 'OUT' }),
    part('lip', 'root', oval(11, 3), 5, ['CU_5'], { at: [0, F] }),
    part('hotRim', 'core', oval(10.5, 3), 6, ['HOT'], { at: [0, F], glow: 0.9, scale: 'grow', when: 'open' }),
    part('wall', 'core', oval(9.5, 2.5), 7, ['CU_2'], { at: [0, F], scale: 'grow' }),
    part('core', 'core', oval(9, 2), 8, ['VOID'], { at: [0, F + 0.5], scale: 'grow' }),
    // Half hp: two zigzag cracks through the flange and its edge, and two pieces broken out of the rim.
    part('crackA', 'root', poly(-10, F + 3, -8, F + 3, -9, F, -7, F - 6, -9, F - 6, -11, F), 9, ['VOID'], { when: 'crack' }),
    part('crackB', 'root', poly(6, F + 3, 8, F + 3, 7, F - 1, 9, F - 6, 7, F - 6, 5, F - 1), 10, ['VOID'], { when: 'crack' }),
    part('notch', 'root', box(4, 4), 11, ['VOID'], { at: [13, F + 1], when: 'crack' }),
    part('notchB', 'root', box(3, 3), 12, ['VOID'], { at: [-13.5, F - 3.5], when: 'crack' }),
  ]);

// Plan room: from above.
const D = 0.71;
export const VIA_VOID_TOP = rig('via_void_top', 'drawn for the plan view; x right, y up, origin at the centre of the hole', [28, 28],
  [[-9.5, 9.5, -D, D], [9.5, 9.5, D, D], [-9.5, -9.5, -D, -D], [9.5, -9.5, D, -D]], [
    ...tendrils(1),
    part('flange', 'root', ring(14, 5), 3, ['CU_3', 'CU_4', 'CU_4', 'CU_5'], { bevel: 1.5, outline: 'OUT' }),
    part('lip', 'root', ring(10, 1), 4, ['CU_5']),
    part('hotRim', 'core', ring(10, 1), 5, ['HOT'], { glow: 0.9, scale: 'grow', when: 'open' }),
    // The inner wall that the key light reaches (lower right), then the hole.
    part('wall', 'core', circle(9), 6, ['CU_2'], { scale: 'grow' }),
    part('core', 'core', circle(8), 7, ['VOID'], { at: [-1, 1], scale: 'grow' }),
    part('crackA', 'root', poly(-14, 4, -14, 2, -11, 2, -9, 0, -9, 2, -11, 4), 8, ['VOID'], { when: 'crack' }),
    part('crackB', 'root', poly(3, -9, 5, -9, 6, -11, 8, -14, 6, -14, 4, -11), 9, ['VOID'], { when: 'crack' }),
    part('notch', 'root', box(4, 4), 10, ['VOID'], { at: [12, 7], when: 'crack' }),
    part('notchB', 'root', box(3, 3), 11, ['VOID'], { at: [-7, -12], when: 'crack' }),
  ]);

// Solid room: a 2:1 oval on the deck.
export const VIA_VOID_TQ = rig('via_void_tq', 'drawn for the solid (three-quarter) view; x right, y up, origin at the centre of the hole', [30, 30],
  [[-12, 3, -0.26, 0.97], [-5, 6, 0.17, 0.98], [5, 6, -0.17, 0.98], [12, 3, 0.26, 0.97]], [
    ...tendrils(1),
    part('edge', 'root', oct(15), 3, ['CU_2'], { at: [0, -2], outline: 'OUT' }),
    part('flange', 'root', oct(15), 4, ['CU_3', 'CU_4', 'CU_5'], { outline: 'OUT' }),
    part('lip', 'root', oct(11), 5, ['CU_5']),
    part('hotRim', 'core', oval(10.5, 5), 6, ['HOT'], { glow: 0.9, scale: 'grow', when: 'open' }),
    part('wall', 'core', oval(9.5, 4.5), 7, ['CU_2'], { scale: 'grow' }),
    part('core', 'core', oval(8.5, 3.5), 8, ['VOID'], { at: [-0.5, 0.5], scale: 'grow' }),
    part('crackA', 'root', poly(-14, 2, -12, 3, -10, 0, -9, -3, -11, -4, -12, -1), 9, ['VOID'], { when: 'crack' }),
    part('crackB', 'root', poly(4, -4, 6, -4, 7, -6, 9, -9, 7, -9, 5, -6), 10, ['VOID'], { when: 'crack' }),
    part('notch', 'root', box(4, 3), 11, ['VOID'], { at: [13, 2], when: 'crack' }),
    part('notchB', 'root', box(3, 3), 12, ['VOID'], { at: [-8, 6], when: 'crack' }),
  ]);

export default side;
