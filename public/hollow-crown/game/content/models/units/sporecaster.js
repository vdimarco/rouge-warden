// Sporecaster, the Veilwood ranged creep (BIBLE 5), from refs/units/sporecaster-sheet.webp (the sheet
// is not locked yet: the compare reports IoU only). A small cloaked figure under a huge purple
// mushroom cap, holding a glowing spore puff in both hands.
// Critic notes: lilac #c8b0ff spots on the cap, #b07aff spores, the face in shadow, no halos.
// Rig units-2#sporecaster (the cap bone tilts the cap, the cloak bone sways the cloak).
// Empowered (BIBLE 5): a second, smaller cap on top and a bigger, brighter spore puff.
import { limb } from './parts.js';
const INK = '#1a1f32', CAP = '#472f7b', CAP_D = '#301c61', CAP_L = '#654394', SPOT = '#c8b0ff', GILL = '#a8807a', GILL_D = '#7a5868';
const CLOAK = '#24223f', CLOAK_D = '#1b1539', FACE = '#3a4440', FACE_D = '#2a3130', SPORE = '#b07aff', SPORE_L = '#d8b8ff', EYE = '#9a6ae0';
// spots: [angle around the cap, height on the cap, size]
// R2 CR-style 8: the top spots are 0.055 to 0.06 (were 0.035 to 0.04), so each one is a 2 x 2 px cluster
// in the game camera and not a lone px.
const SPOTS = [[20, 0.74, 0.05], [80, 0.7, 0.045], [140, 0.76, 0.05], [200, 0.71, 0.045], [260, 0.75, 0.05], [320, 0.7, 0.045], [50, 0.86, 0.06], [170, 0.87, 0.06], [290, 0.86, 0.06], [0, 0.94, 0.055]];
const capR = (y) => (y < 0.66 ? 0.39 : 0.39 * Math.sqrt(Math.max(0, 1 - ((y - 0.62) / 0.36) ** 2)));
const spots = (pre, sc, dy, bone) => SPOTS.map(([a, y, s], i) => {
  const r = capR(y) * sc, t = a * Math.PI / 180;
  return { name: `${pre}${i}`, op: 'sphere', r: s * sc, level: 0, scale: [1, 0.6, 1], at: [+(Math.sin(t) * r).toFixed(3), +(dy + y * (sc === 1 ? 1 : 1)).toFixed(3), +(Math.cos(t) * r).toFixed(3)], bone, material: 'cap', color: SPOT };
});
export default {
  id: 'sporecaster',
  rig: 'units-2#sporecaster',
  ref: {
    file: 'units/sporecaster-sheet.webp', dir: '.', locked: false, bg: '#6a7381', px: 3, pitch: 10, tol: 80,
    views: { front: [50, 145, 220, 295], threeQuarter: [295, 145, 210, 295], side: [530, 145, 205, 295], back: [755, 145, 215, 295] },
    yaw: { front: 0, threeQuarter: -30, side: -90, back: 180 },
  },
  kind: 'creep', height: 1, displayHeight: 1.08,
  pivots: ['root', 'neck'],
  materials: { cap: 'foliage', gill: 'cloth', cloak: 'cloth', skin: 'skin', spore: 'lava' },
  // the last four are the lit tones the spore glow gives the cloak, the cap and the face
  palette: [INK, CAP_D, CAP, CAP_L, SPOT, GILL, GILL_D, CLOAK, CLOAK_D, FACE, FACE_D, SPORE, SPORE_L, EYE, '#4a426a', '#8058b0', '#d8a8a8', '#f0d0f8'],
  parts: [
    // legs under the cloak, grey-green feet
    limb('thighL', [0.05, 0.2, 0], [0.05, 0.11, 0], 0.035, { bone: 'thighL', mirror: 'thighR:thighR', material: 'cloak', color: CLOAK_D }),
    limb('shinL', [0.05, 0.11, 0], [0.05, 0.04, 0.01], 0.032, { bone: 'shinL', mirror: 'shinR:shinR', material: 'skin', color: FACE }),
    { name: 'footL', op: 'roundBox', size: [0.06, 0.04, 0.09], r: 0.015, seg: 1, at: [0.05, 0.02, 0.025], bone: 'footL', mirror: 'footR:footR', material: 'skin', color: FACE },
    // body: robe on the spine and chest, the cloak hangs from the shoulders behind
    { name: 'robe', op: 'lathe', seg: 10, profile: [[0.12, 0.1], [0.11, 0.2], [0.1, 0.3], [0, 0.3]], bone: 'spine', material: 'cloak', color: CAP_D },
    { name: 'torso', op: 'lathe', seg: 10, profile: [[0.1, 0.29], [0.1, 0.38], [0.07, 0.44], [0, 0.45]], bone: 'chest', material: 'cloak', color: CLOAK },
    { name: 'cloak', op: 'lathe', seg: 10, profile: [[0.19, 0.06], [0.17, 0.2], [0.14, 0.34], [0.1, 0.42], [0, 0.43]], at: [0, 0, -0.03], scale: [1, 1, 0.8], bone: 'cloak', material: 'cloak', color: CLOAK, cap: false },
    // arms bring both hands together in front of the chest
    limb('upperArmL', [0.1, 0.38, 0.01], [0.12, 0.31, 0.04], 0.03, { bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'cloak', color: CLOAK }),
    limb('foreArmL', [0.12, 0.31, 0.04], [0.1, 0.29, 0.11], 0.027, { bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'skin', color: FACE }),
    { name: 'handL', op: 'sphere', r: 0.028, level: 1, at: [0.09, 0.29, 0.13], bone: 'handL', mirror: 'handR:handR', material: 'skin', color: FACE },
    // the face, kept in the cap's shadow, with two dim eyes
    { name: 'face', op: 'sphere', r: 0.085, level: 1, scale: [1, 0.9, 0.9], at: [0, 0.5, 0.02], bone: 'head', material: 'skin', color: FACE_D },
    { name: 'eyeL', op: 'box', size: [0.025, 0.015, 0.01], at: [0.03, 0.51, 0.095], bone: 'head', mirror: 'eyeR:head', material: 'skin', color: EYE },
    // the cap: a wide dome with a gill skirt under the rim, lilac spots on top
    { name: 'cap', op: 'lathe', seg: 12, profile: [[0.06, 0.56], [0.3, 0.58], [0.39, 0.6], [0.4, 0.64], [0.37, 0.74], [0.3, 0.84], [0.19, 0.93], [0, 0.98]], bone: 'cap', material: 'cap', color: CAP,
      paint: { pattern: 'noise', colors: [CAP, CAP_L], scale: 0.14, threshold: 0.35 } },
    { name: 'gills', op: 'cylinder', r: 0.37, r2: 0.07, h: 0.04, seg: 12, at: [0, 0.575, 0], bone: 'cap', material: 'gill', color: GILL },
    ...spots('spot', 1, 0, 'cap'),
    // the spore puff held in both hands (weapon bone)
    { name: 'puff', op: 'sphere', r: 0.065, level: 1, at: [0, 0.29, 0.17], bone: 'weapon', material: 'spore', color: SPORE, emissive: 0.85, jitter: 0.008 },
    { name: 'puffSpeck', op: 'box', size: [0.02, 0.02, 0.02], at: [0.03, 0.31, 0.23], bone: 'weapon', material: 'spore', color: SPORE_L, emissive: 1 },
  ],
  sockets: {
    puff: { bone: 'weapon', at: [0, 0.29, 0.17] },
    capTop: { bone: 'cap', at: [0, 0.98, 0] },
  },
  lights: [{ socket: 'puff', color: SPORE, radius: 1.5, intensity: 0.8, steps: 3, flicker: 0.08 }],
  emitters: [{ socket: 'puff', fx: 'sporeSquare', rate: 2 }],
  variants: {
    empowered: [
      { name: 'capTop2', op: 'lathe', seg: 12, profile: [[0.05, 0.9], [0.18, 0.92], [0.2, 0.95], [0.17, 1.02], [0.1, 1.07], [0, 1.09]], bone: 'cap', material: 'cap', color: CAP_L },
      { name: 'capTop2Spot', op: 'sphere', r: 0.03, level: 1, scale: [1, 0.6, 1], at: [0.08, 1.05, 0.08], bone: 'cap', material: 'cap', color: SPOT },
      { name: 'puff', r: 0.08, color: SPORE_L, emissive: 1 },
      { name: 'puffSpeck2', op: 'box', size: [0.02, 0.02, 0.02], at: [-0.04, 0.27, 0.24], bone: 'weapon', material: 'spore', color: SPORE_L, emissive: 1 },
    ],
    team: { veilwood: { ringColor: '#5ff2e0' } },
  },
};
