// Pebbling, the little stone of the Cairnback camp (BIBLE 6), from refs/locked/units/cairnback-sheet.webp
// (the small round stone beside the troll in each view). A round grey stone with two cyan eyes, stub
// arms and stub legs. Rig units-2#pebbling.
import { limb } from './parts.js';
// a lighter shade than the troll's dark stone: at this size the lit top reads pale and the shade soft
const INK = '#161427', STONE = '#555058', STONE_D = '#44434d', STONE_L = '#7a776c', PALE = '#a0a492', EYE = '#5ff2e0';
export default {
  id: 'pebbling',
  rig: 'units-2#pebbling',
  ref: {
    file: 'units/cairnback-sheet.webp', bg: '#6a7381', px: 1, pitch: 10, tol: 45,
    views: { front: [58, 380, 52, 54], threeQuarter: [289, 375, 52, 57], side: [684, 375, 52, 57], back: [922, 380, 50, 54] },
    yaw: { front: 0, threeQuarter: -45, side: 50, back: 210 },
  },
  kind: 'creep', height: 1, displayHeight: 1.0,
  pivots: ['root', 'neck'],
  materials: { stone: 'stone', eye: 'crystal' },
  palette: [INK, STONE_D, STONE, STONE_L, PALE, EYE],
  parts: [
    // the ball: bottom on the spine, middle on the chest, top on the head
    { name: 'ballLow', op: 'sphere', r: 0.4, level: 2, scale: [1, 0.75, 0.95], at: [0, 0.48, 0], bone: 'spine', material: 'stone', color: STONE },
    { name: 'ballTop', op: 'sphere', r: 0.4, level: 2, scale: [1.08, 1.15, 0.95], at: [0, 0.48, 0], bone: 'head', material: 'stone', color: STONE_L },
    { name: 'band', op: 'cylinder', r: 0.395, h: 0.12, seg: 12, at: [0, 0.5, 0], scale: [1, 1, 0.95], bone: 'chest', material: 'stone', color: STONE },
    { name: 'eyeL', op: 'box', size: [0.08, 0.07, 0.04], at: [0.13, 0.62, 0.36], bone: 'head', mirror: 'eyeR:head', material: 'eye', color: EYE, emissive: 1 },
    limb('armL', [0.36, 0.48, 0.02], [0.42, 0.36, 0.02], 0.06, { bone: 'upperArmL', mirror: 'armR:upperArmR', material: 'stone', color: STONE }),
    limb('foreArmL', [0.42, 0.36, 0.02], [0.42, 0.3, 0.04], 0.055, { bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'stone', color: STONE }),
    { name: 'handL', op: 'sphere', r: 0.055, level: 1, at: [0.38, 0.27, 0.05], bone: 'handL', mirror: 'handR:handR', material: 'stone', color: STONE_L },
    limb('thighL', [0.14, 0.2, 0], [0.14, 0.1, 0], 0.07, { bone: 'thighL', mirror: 'thighR:thighR', material: 'stone', color: STONE }),
    limb('shinL', [0.14, 0.1, 0], [0.14, 0.05, 0.02], 0.065, { bone: 'shinL', mirror: 'shinR:shinR', material: 'stone', color: STONE }),
    { name: 'footL', op: 'roundBox', size: [0.12, 0.06, 0.16], r: 0.025, seg: 1, at: [0.14, 0.03, 0.05], bone: 'footL', mirror: 'footR:footR', material: 'stone', color: STONE },
    // the weapon bone is a chip of stone at the front that it throws
    { name: 'chip', op: 'sphere', r: 0.05, level: 0, at: [0, 0.4, 0.4], bone: 'weapon', material: 'stone', color: STONE_L },
  ],
  sockets: { chip: { bone: 'weapon', at: [0, 0.4, 0.45] } },
  variants: { team: {} },
};
