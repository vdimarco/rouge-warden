// Kilnguard, the Emberhold melee creep (BIBLE 5), from refs/units/kilnguard-sheet.webp (the sheet is
// not locked yet: the compare reports IoU only). A short clay soldier in a stepped kiln helmet with three
// glowing window slits, a brass club in the right fist and a round wooden shield on the left arm.
// Critic note: the shield emblem is a plain broken ring (no face). Rig units-2#kilnguard.
// Empowered (BIBLE 5): a brass shield and a flame crest on the helmet.
import { limb, LINE } from './parts.js';
const INK = '#221938', CLAY = '#c77158', CLAY_D = '#9b4d4b', CLAY_L = '#c98e69', UNDER = '#3d3856', UNDER_D = '#262241';
const WOOD = '#763f4d', WOOD_D = '#673345', BRASS = '#c9a24a', BRASS_D = '#8a6a32', GLOW = '#eabe86', FLAME = '#ff8a2a', FLAME_L = '#ffd27a';
// the emblem: an arc of 300 deg (a broken ring), opening at the top right
const ring = [];
for (let i = 0; i <= 10; i++) { const a = (70 + 300 * (i / 10)) * Math.PI / 180; ring.push([+(Math.cos(a) * 0.075).toFixed(4), +(Math.sin(a) * 0.075).toFixed(4), 0]); }
const shieldAt = [0.4, 0.33, 0.1], shieldRot = [90, 30, 0];
export default {
  id: 'kilnguard',
  rig: 'units-2#kilnguard',
  ref: {
    file: 'units/kilnguard-sheet.webp', dir: '.', locked: false, bg: '#6a7381', px: 3, pitch: 10, tol: 80,
    views: { front: [15, 150, 270, 265], threeQuarter: [285, 150, 255, 265], side: [555, 150, 175, 265], back: [745, 150, 265, 265] },
    yaw: { front: 0, threeQuarter: -20, side: -90, back: 180 },
  },
  kind: 'creep', height: 1, displayHeight: 1.1,
  pivots: ['root', 'neck'],
  materials: { clay: 'clay', under: 'cloth', wood: 'wood', brass: 'metal', glow: 'lava' },
  // the lit tones the window glow gives the clay, the brass and the grey under-cloth
  palette: [INK, CLAY_D, CLAY, CLAY_L, UNDER, UNDER_D, WOOD, WOOD_D, BRASS, BRASS_D, GLOW, FLAME, FLAME_L, '#f6a077', '#685a2a', '#605a70', LINE],
  parts: [
    // legs: dark under-cloth, clay boots
    limb('thighL', [0.1, 0.17, 0], [0.1, 0.09, 0], 0.07, { bone: 'thighL', mirror: 'thighR:thighR', material: 'under', color: UNDER }),
    limb('shinL', [0.1, 0.09, 0], [0.1, 0.05, 0.01], 0.07, { bone: 'shinL', mirror: 'shinR:shinR', material: 'clay', color: CLAY_D }),
    { name: 'bootL', op: 'roundBox', size: [0.13, 0.06, 0.16], r: 0.02, seg: 1, at: [0.1, 0.03, 0.03], bone: 'footL', mirror: 'bootR:footR', material: 'clay', color: CLAY },
    // body: a squat clay barrel over the under-cloth
    { name: 'hips', op: 'roundBox', size: [0.42, 0.18, 0.3], r: 0.07, seg: 1, at: [0, 0.25, 0], bone: 'spine', material: 'clay', color: CLAY },
    { name: 'torso', op: 'roundBox', size: [0.5, 0.22, 0.34], r: 0.09, seg: 1, at: [0, 0.42, 0], bone: 'chest', material: 'clay', color: CLAY,
      bands: [{ y: [-0.11, -0.02], color: CLAY_D }] },
    { name: 'collar', op: 'cylinder', r: 0.17, h: 0.05, seg: 8, at: [0, 0.54, 0], scale: [1, 1, 0.8], bone: 'chest', material: 'under', color: UNDER },
    // arms: blue sleeves, clay gauntlets
    limb('upperArmL', [0.27, 0.48, 0], [0.29, 0.36, 0.02], 0.07, { bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'under', color: UNDER }),
    limb('foreArmL', [0.29, 0.34, 0.02], [0.29, 0.3, 0.12], 0.065, { bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'clay', color: CLAY }),
    { name: 'fistL', op: 'sphere', r: 0.06, level: 1, at: [0.29, 0.3, 0.16], bone: 'handL', mirror: 'fistR:handR', material: 'clay', color: CLAY_L },
    // the brass club in the right fist, pointing out to the side
    limb('clubHaft', [-0.3, 0.3, 0.16], [-0.46, 0.3, 0.18], 0.025, { bone: 'handR', material: 'wood', color: WOOD }),
    { name: 'clubHead', op: 'sphere', r: 0.065, level: 1, scale: [1.3, 1, 1], at: [-0.52, 0.3, 0.18], bone: 'handR', material: 'brass', color: BRASS },
    { name: 'clubKnob', op: 'sphere', r: 0.04, level: 1, at: [-0.41, 0.3, 0.18], bone: 'handR', material: 'brass', color: BRASS_D },
    // the round shield on the left arm with a brass rim and the broken-ring emblem
    { name: 'shield', op: 'cylinder', r: 0.17, h: 0.05, seg: 12, at: shieldAt, rot: shieldRot, scale: [0.85, 1, 1], bone: 'weapon', material: 'wood', color: WOOD,
      paint: { pattern: 'planks', colors: [WOOD_D, INK], scale: 0.08, odd: 0.4 } },
    { name: 'shieldRim', op: 'torus', R: 0.165, r: 0.022, seg: 14, seg2: 4, at: [0.413, 0.33, 0.122], rot: shieldRot, scale: [0.85, 1, 1], bone: 'weapon', material: 'brass', color: BRASS },
    { name: 'emblem', op: 'sweep', shape: [[-0.022, -0.022], [0.022, -0.022], [0.022, 0.022], [-0.022, 0.022]], path: ring, at: [0.421, 0.33, 0.137], rot: [0, 30, 0], bone: 'weapon', material: 'brass', color: FLAME_L },
    // A dark flue under the roof and bright windows on all sides. The roof
    // vent rings the flame crest when empowered, and is visible from above.
    { name: 'helmet', op: 'box', size: [0.6, 0.22, 0.46], at: [0, 0.7, 0], bone: 'head', material: 'clay', color: CLAY_D },
    { name: 'windowBand', op: 'box', size: [0.55, 0.16, 0.48], at: [0, 0.71, 0], bone: 'head', material: 'clay', color: INK },
    { name: 'windowL', op: 'box', size: [0.105, 0.125, 0.02], at: [0.155, 0.71, 0.245], bone: 'head', mirror: 'windowR:head', material: 'glow', color: FLAME_L, emissive: 1 },
    { name: 'windowM', op: 'box', size: [0.095, 0.125, 0.02], at: [0, 0.71, 0.245], bone: 'head', material: 'glow', color: FLAME_L, emissive: 1 },
    { name: 'ventL', op: 'box', size: [0.105, 0.12, 0.02], at: [0.085, 0.71, -0.244], bone: 'head', mirror: 'ventR:head', material: 'glow', color: FLAME_L, emissive: 1 },
    { name: 'brim', op: 'box', size: [0.66, 0.04, 0.5], at: [0, 0.8, 0], bone: 'head', material: 'brass', color: BRASS },
    { name: 'roof1', op: 'box', size: [0.58, 0.06, 0.42], at: [0, 0.85, 0], bone: 'head', material: 'clay', color: CLAY_D },
    { name: 'roof2', op: 'box', size: [0.46, 0.05, 0.34], at: [0, 0.905, 0], bone: 'head', material: 'clay', color: CLAY_L },
    { name: 'roof3', op: 'box', size: [0.31, 0.05, 0.24], at: [0, 0.955, 0], bone: 'head', material: 'clay', color: INK },
    { name: 'coals', op: 'box', size: [0.16, 0.02, 0.095], at: [0, 0.98, 0], bone: 'head', material: 'glow', color: FLAME, emissive: 1 },
    { name: 'skirtBrim', op: 'box', size: [0.64, 0.04, 0.48], at: [0, 0.6, 0], bone: 'head', material: 'clay', color: CLAY_D },
  ],
  sockets: {
    windows: { bone: 'head', at: [0, 0.73, 0.26] },
    club: { bone: 'handR', at: [-0.52, 0.3, 0.18] },
    crest: { bone: 'head', at: [0, 0.98, 0] },
  },
  lights: [{ socket: 'windows', color: '#ffc870', radius: 1.4, intensity: 0.7, steps: 3, flicker: 0.1 }],
  variants: {
    empowered: [
      { name: 'shield', color: BRASS, material: 'brass', paint: { pattern: 'planks', colors: [BRASS, BRASS_D], scale: 0.05, odd: 0.4 } },
      { name: 'emblem', color: WOOD_D, material: 'wood' },
      { name: 'crestA', op: 'cone', r: 0.06, h: 0.16, seg: 5, at: [0, 1.06, 0], bone: 'head', material: 'glow', color: FLAME, emissive: 1 },
      { name: 'crestB', op: 'cone', r: 0.045, h: 0.11, seg: 5, at: [0.07, 1.03, -0.02], rot: [0, 0, -20], bone: 'head', material: 'glow', color: FLAME_L, emissive: 1 },
      { name: 'crestC', op: 'cone', r: 0.045, h: 0.11, seg: 5, at: [-0.07, 1.03, 0.02], rot: [0, 0, 20], bone: 'head', material: 'glow', color: FLAME_L, emissive: 1 },
    ],
    team: { emberhold: { ringColor: '#ff8a2a' } },
  },
};
