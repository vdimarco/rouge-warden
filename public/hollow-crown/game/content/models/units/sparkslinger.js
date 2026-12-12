// Sparkslinger, the Emberhold ranged creep (BIBLE 5), from refs/locked/units/sparkslinger-sheet.webp.
// A kid in a brown tunic and a red scarf, a glowing ember ball in a leather sling (right hand) and a
// pouch of embers on the belt. Rig units#sparkslinger (stand-in layout, height 1).
// Empowered (BIBLE 5): a second sling and ember in the left hand.
import { limb } from './parts.js';
const INK = '#221024', SKIN = '#c27246', SKIN_D = '#8c4632', HAIR = '#8c4632', HAIR_D = '#6e302e', TUNIC = '#582d30', TUNIC_D = '#43212d';
const SCARF = '#621f2d', SCARF_D = '#43212d', LEATHER = '#43212d', BOOT = '#582d30', EMBER = '#ffb347', EMBER_D = '#dd9d46';
const sling = (side, s) => [
  { name: `cord${side}`, op: 'sweep', shape: [[-0.01, -0.01], [0.01, -0.01], [0.01, 0.01], [-0.01, 0.01]],
    path: [[s * 0.2, 0.32, 0.06], [s * 0.2, 0.2, 0.08], [s * 0.21, 0.14, 0.1], [s * 0.2, 0.2, 0.12], [s * 0.2, 0.3, 0.12]],
    bone: side === 'R' ? 'slingCord' : `hand${side}`, material: 'leather', color: LEATHER },
];
export default {
  id: 'sparkslinger',
  rig: 'units#sparkslinger',
  ref: {
    file: 'units/sparkslinger-sheet.webp', bg: '#6a7381', px: 3, pitch: 10, tol: 95,
    views: { front: [30, 140, 210, 310], threeQuarter: [284, 140, 230, 310], side: [545, 140, 175, 310], back: [775, 140, 220, 310] },
    yaw: { front: 0, threeQuarter: -51, side: 85, back: 180 },
    poses: { threeQuarter: { scarf2: [0, -30, 0], root: [0, 30, 0], head: [0, 45, 0], upperArmR: [0, 0, 7.5], scarf1: [10, -10, 0] }, back: { scarf1: [10, -30, 0], upperArmR: [0, 0, 5], root: [0, -10, 0], foreArmL: [-7.5, 0, 0] } },
    // the sheet pose: ember hand out at the hip, elbow bent forward; feet apart
    pose: { slingCord: [12.5, 0, 15], scarf2: [-7.5, 0, 0], chest: [0, -8, 0], upperArmR: [10, 0, 0], foreArmR: [-40, 0, -60], weapon: [65, 0, 40], upperArmL: [0, 0, 12], foreArmL: [-35, 0, 0], thighL: [8, 0, 3], thighR: [-10, 0, -13], shinL: [0, 0, -6], shinR: [35, 0, 6] },
  },
  kind: 'creep', height: 1, displayHeight: 1.05,
  pivots: ['root', 'neck'],
  materials: { skin: 'skin', hair: 'fur', cloth: 'cloth', leather: 'cloth', ember: 'lava' },
  palette: [INK, SKIN, SKIN_D, TUNIC, TUNIC_D, HAIR_D, SCARF_D, '#621f2d', '#ab5737', EMBER, EMBER_D],
  parts: [
    // legs: brown trousers, boots
    { name: 'thighL', op: 'cylinder', r: 0.07, r2: 0.075, h: 0.2, seg: 7, at: [0.06, 0.33, 0], bone: 'thighL', mirror: 'thighR:thighR', material: 'cloth', color: TUNIC_D },
    { name: 'shinL', op: 'cylinder', r: 0.065, r2: 0.07, h: 0.16, seg: 7, at: [0.085, 0.14, 0], bone: 'shinL', mirror: 'shinR:shinR', material: 'cloth', color: TUNIC_D },
    { name: 'bootL', op: 'roundBox', size: [0.1, 0.09, 0.15], r: 0.03, seg: 1, at: [0.145, 0.045, 0.03], bone: 'footL', mirror: 'bootR:footR', material: 'leather', color: BOOT },
    // tunic: skirt on the spine, chest on the chest; belt and ember pouch
    { name: 'skirt', op: 'lathe', seg: 10, profile: [[0.18, 0.34], [0.17, 0.44], [0.15, 0.57], [0, 0.57]], scale: [1.2, 1, 0.8], bone: 'spine', material: 'cloth', color: TUNIC },
    { name: 'torso', op: 'lathe', seg: 10, profile: [[0.15, 0.56], [0.16, 0.62], [0.16, 0.66], [0.09, 0.7], [0, 0.71]], scale: [1.16, 1, 0.85], bone: 'chest', material: 'cloth', color: TUNIC },
    { name: 'belt', op: 'cylinder', r: 0.16, h: 0.03, seg: 10, at: [0, 0.48, 0], scale: [1.12, 1, 0.82], bone: 'spine', material: 'leather', color: LEATHER },
    { name: 'pouch', op: 'roundBox', size: [0.09, 0.08, 0.05], r: 0.02, seg: 1, at: [-0.06, 0.43, 0.125], bone: 'spine', material: 'leather', color: LEATHER },
    { name: 'pouchEmbers', op: 'box', size: [0.06, 0.03, 0.02], at: [-0.06, 0.45, 0.15], bone: 'spine', material: 'ember', color: EMBER, emissive: 0.8 },
    // red scarf around the neck, the ends blow back
    { name: 'scarf', op: 'torus', R: 0.085, r: 0.04, seg: 10, seg2: 5, at: [0, 0.69, 0], scale: [1, 1, 0.85], bone: 'chest', material: 'cloth', color: SCARF },
    { name: 'scarfTail1', op: 'roundBox', size: [0.19, 0.07, 0.2], r: 0.025, seg: 1, at: [0.02, 0.69, -0.13], bone: 'scarf1', material: 'cloth', color: SCARF },
    { name: 'scarfTail2', op: 'roundBox', size: [0.135, 0.05, 0.18], r: 0.02, seg: 1, at: [0.03, 0.6, -0.29], bone: 'scarf2', material: 'cloth', color: SCARF_D },
    // arms: bare skin, leather bracers
    limb('upperArmL', [0.18, 0.67, 0], [0.2, 0.525, 0], 0.05, { bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'skin', color: SKIN }),
    limb('foreArmL', [0.2, 0.525, 0], [0.2, 0.39, 0.01], 0.045, { bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'skin', color: SKIN }),
    { name: 'bracerL', op: 'cylinder', r: 0.055, h: 0.05, seg: 6, at: [0.2, 0.42, 0.01], bone: 'foreArmL', mirror: 'bracerR:foreArmR', material: 'leather', color: LEATHER },
    { name: 'handL', op: 'sphere', r: 0.05, level: 1, at: [0.2, 0.36, 0.01], bone: 'handL', mirror: 'handR:handR', material: 'skin', color: SKIN },
    // head: big round head, brown bob with a bun at the back
    { name: 'head', op: 'sphere', r: 0.155, level: 1, scale: [1, 1.05, 0.95], at: [0, 0.84, 0.01], bone: 'head', material: 'skin', color: SKIN },
    { name: 'hair', op: 'sphere', r: 0.155, level: 1, scale: [1.02, 0.85, 1], at: [0, 0.965, -0.015], bone: 'head', material: 'hair', color: HAIR },
    { name: 'bun', op: 'sphere', r: 0.045, level: 1, at: [0.02, 0.96, -0.12], bone: 'head', material: 'hair', color: HAIR_D },
    { name: 'eyeL', op: 'box', size: [0.035, 0.02, 0.01], at: [0.05, 0.85, 0.13], bone: 'head', material: 'skin', color: INK, mirror: 'eyeR:head' },
    // the sling: cord on the slingCord bone, the ember in the pocket on the weapon bone
    ...sling('R', -1),
    { name: 'ember', op: 'sphere', r: 0.065, level: 1, at: [-0.2, 0.36, 0.08], bone: 'weapon', material: 'ember', color: EMBER, emissive: 1 },
  ],
  sockets: {
    ember: { bone: 'weapon', at: [-0.2, 0.36, 0.08] },
    hand: { bone: 'handR', at: [-0.2, 0.33, 0.05] },
  },
  lights: [{ socket: 'ember', color: '#ffb347', radius: 1.5, intensity: 0.8, steps: 3, flicker: 0.15 }],
  emitters: [{ socket: 'ember', fx: 'sparkSquare', rate: 3 }],
  variants: {
    empowered: [
      ...sling('L', 1),
      { name: 'emberL', op: 'sphere', r: 0.065, level: 1, at: [0.2, 0.36, 0.08], bone: 'handL', material: 'ember', color: EMBER, emissive: 1 },
    ],
    team: { emberhold: { ringColor: '#ff8a2a' } },
  },
};
