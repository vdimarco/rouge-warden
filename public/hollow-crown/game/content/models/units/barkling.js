// Barkling, the Veilwood melee creep (BIBLE 5), from refs/locked/units/barkling-sheet.webp (four views).
// A walking stump: one stiff bark trunk with a moss cap, two stub legs, a stub arm and a round wooden
// shield, cyan sap cracks and two cyan eyes. Rig units#barkling (stand-in layout, height 1).
// The sheet draws the shield on the creep's right arm; the pose table keys it on the left (weapon bone
// under foreArmL), so the compare flips the sheet (`ref.mirror`).
// Empowered (BIBLE 5): a cyan crystal tip on the free arm.
import { limb } from './parts.js';
const BARK = '#6c3632', BARK_D = '#42242f', BARK_L = '#864e3e', INK = '#1d1324', MOSS = '#5d6b30', MOSS_D = '#3e4a22', MOSS_L = '#7d9a3c';
const SAP = '#5ff2e0', SAP_D = '#2fb8b0', SHIELD = '#704039', SHIELD_D = '#42242f', ROOT = '#9c6a4a';
export default {
  id: 'barkling',
  rig: 'units#barkling',
  ref: {
    file: 'units/barkling-sheet.webp', bg: '#6a7381', px: 3, pitch: 10, tol: 80, mirror: ['front', 'threeQuarter', 'side'],
    views: { front: [30, 170, 240, 260], threeQuarter: [275, 170, 235, 260], side: [550, 170, 165, 260], back: [735, 170, 235, 260] },
    yaw: { front: 0, threeQuarter: 10, side: -80, back: 200 },
  },
  kind: 'creep', height: 1, displayHeight: 0.95,
  pivots: ['root', 'neck'],
  materials: { bark: 'wood', moss: 'moss', sap: 'crystal', shield: 'wood' },
  palette: [INK, BARK_D, BARK, BARK_L, ROOT, MOSS_D, MOSS, MOSS_L, SAP, SAP_D, SHIELD, '#394439', '#2b3141', '#4b6257'],
  parts: [
    // the trunk: lower half on the spine, upper half on the chest (they bend together, within 6 deg)
    { name: 'trunkLow', op: 'cylinder', r: 0.25, r2: 0.25, h: 0.3, seg: 10, at: [0, 0.415, 0], scale: [1, 1, 0.92], bone: 'spine', material: 'bark', color: BARK,
      paint: { pattern: 'stripes', colors: [BARK_D, BARK], scale: 0.145, round: true, radius: 0.25 } },
    { name: 'trunkHigh', op: 'cylinder', r: 0.25, r2: 0.24, h: 0.3, seg: 10, at: [0, 0.69, 0], scale: [1, 1, 0.92], bone: 'chest', material: 'bark', color: BARK,
      paint: { pattern: 'stripes', colors: [BARK_D, BARK], scale: 0.145, round: true, radius: 0.25 } },
    // moss cap with a lumpy top and drips over the rim
    { name: 'moss', op: 'lathe', seg: 10, profile: [[0.255, 0.8], [0.265, 0.88], [0.25, 0.96], [0.20, 0.985], [0, 0.97]], scale: [1, 1, 0.92], bone: 'head', material: 'moss', color: MOSS,
      paint: { pattern: 'noise', colors: [MOSS_D, MOSS], scale: 0.16, threshold: 0.12 } },
    // Two overlapping, folded leaves pick out the crown of the stump.
    { name: 'leafL', op: 'sphere', level: 0, r: 0.16, scale: [0.71, 0.42, 1.22], at: [0.077, 0.966, -0.102], rot: [16, -24, -8], bone: 'head', material: 'moss', color: MOSS_L },
    { name: 'leafR', op: 'sphere', level: 0, r: 0.159, scale: [0.67, 0.37, 1.08], at: [-0.102, 0.973, 0.012], rot: [6, 43, 11], bone: 'head', material: 'moss', color: MOSS_L },
    { name: 'bud', op: 'sphere', level: 0, r: 0.068, scale: [1.12, 0.68, 1], at: [0, 0.96, 0.076], bone: 'head', material: 'sap', color: SAP, emissive: 0.82 },
    { name: 'dripA', op: 'box', size: [0.06, 0.1, 0.03], at: [-0.06, 0.78, 0.225], bone: 'head', material: 'moss', color: MOSS_D },
    { name: 'dripB', op: 'box', size: [0.05, 0.07, 0.03], at: [0.1, 0.79, 0.215], bone: 'head', material: 'moss', color: MOSS_D },
    // face: two cyan eyes, sap cracks front and back
    { name: 'eyeL', op: 'box', size: [0.084, 0.084, 0.03], at: [0.08, 0.66, 0.228], bone: 'chest', material: 'sap', color: SAP, emissive: 1, mirror: 'eyeR:chest' },
    { name: 'crackFront', op: 'box', size: [0.025, 0.14, 0.02], at: [-0.04, 0.5, 0.232], rot: [0, 0, -25], bone: 'spine', material: 'sap', color: SAP_D, emissive: 0.8 },
    { name: 'crackBackA', op: 'box', size: [0.055, 0.3, 0.02], at: [0.06, 0.62, -0.232], rot: [0, 0, 8], bone: 'chest', material: 'sap', color: SAP_D, emissive: 0.8 },
    { name: 'crackBackB', op: 'box', size: [0.025, 0.2, 0.02], at: [-0.1, 0.5, -0.232], rot: [0, 0, -20], bone: 'spine', material: 'sap', color: SAP_D, emissive: 0.8 },
    // the free arm (right): a thick bark stub with a rounded club hand
    { name: 'armR', op: 'capsule', r: 0.085, h: 0.1, seg: 8, at: [-0.295, 0.6, 0], bone: 'upperArmR', material: 'bark', color: BARK },
    // shoulders: a stub from the arm top in to the shoulder pivot inside the trunk, so the arm stays
    // on the body when it swings out in death (R1 CR-motion 9: 1.31 px)
    limb('shoulderR', [-0.2, 0.786, 0], [-0.29, 0.68, 0], 0.07, { bone: 'upperArmR', material: 'bark', color: BARK }),
    limb('shoulderL', [0.2, 0.786, 0], [0.295, 0.68, 0], 0.065, { bone: 'upperArmL', material: 'bark', color: BARK }),
    { name: 'foreArmR', op: 'capsule', r: 0.08, h: 0.08, seg: 8, at: [-0.37, 0.42, 0], bone: 'foreArmR', material: 'bark', color: BARK },
    { name: 'handR', op: 'sphere', r: 0.08, level: 1, scale: [0.9, 1.1, 1], at: [-0.4, 0.29, 0], bone: 'handR', material: 'bark', color: BARK_L },
    // the shield arm (left) behind a round plank shield
    { name: 'armL', op: 'capsule', r: 0.075, h: 0.1, seg: 8, at: [0.3, 0.6, 0], bone: 'upperArmL', material: 'bark', color: BARK },
    { name: 'foreArmL', op: 'capsule', r: 0.07, h: 0.06, seg: 8, at: [0.31, 0.46, 0.04], bone: 'foreArmL', material: 'bark', color: BARK },
    { name: 'handL', op: 'sphere', r: 0.07, level: 1, at: [0.31, 0.38, 0.06], bone: 'handL', material: 'bark', color: BARK_L },
    { name: 'shield', op: 'cylinder', r: 0.22, h: 0.06, seg: 12, at: [0.33, 0.4, 0.1], rot: [90, 50, 0], bone: 'weapon', material: 'shield', color: SHIELD,
      paint: { pattern: 'planks', colors: [SHIELD_D, ROOT], scale: 0.11, odd: 0.4 } },
    { name: 'shieldRim', op: 'torus', R: 0.21, r: 0.025, seg: 12, seg2: 4, at: [0.353, 0.4, 0.12], rot: [90, 50, 0], bone: 'weapon', material: 'shield', color: SHIELD_D },
    { name: 'boss', op: 'cylinder', r: 0.116, h: 0.036, seg: 6, at: [0.368, 0.4, 0.132], rot: [90, 50, 0], bone: 'weapon', material: 'shield', color: BARK_D },
    { name: 'seed', op: 'cone', r: 0.084, h: 0.05, seg: 4, at: [0.398, 0.4, 0.157], rot: [90, 50, 0], bone: 'weapon', material: 'sap', color: SAP_D, emissive: 0.89 },
    // stub legs with splayed root toes
    { name: 'thighL', op: 'capsule', r: 0.085, h: 0.06, seg: 8, at: [0.14, 0.22, 0], bone: 'thighL', mirror: 'thighR:thighR', material: 'bark', color: BARK },
    { name: 'shinL', op: 'capsule', r: 0.08, h: 0.06, seg: 8, at: [0.14, 0.11, 0.01], bone: 'shinL', mirror: 'shinR:shinR', material: 'bark', color: BARK },
    { name: 'footL', op: 'roundBox', size: [0.16, 0.07, 0.22], r: 0.03, seg: 1, at: [0.15, 0.035, 0.027], rot: [0, 25, 0], bone: 'footL', mirror: 'footR:footR', material: 'bark', color: BARK },
  ],
  sockets: {
    eyes: { bone: 'chest', at: [0, 0.66, 0.26] },
    shield: { bone: 'weapon', at: [0.38, 0.4, 0.16] },
    hit: { bone: 'handR', at: [-0.4, 0.23, 0.04] },
  },
  lights: [{ socket: 'eyes', color: SAP, radius: 1.2, intensity: 0.6, steps: 3, flicker: 0.05 }],
  variants: {
    empowered: [
      { name: 'crystal', op: 'cone', r: 0.07, h: 0.18, seg: 6, at: [-0.4, 0.18, 0.02], rot: [180, 0, 0], bone: 'handR', material: 'sap', color: SAP, emissive: 0.6 },
      { name: 'crystalB', op: 'cone', r: 0.04, h: 0.12, seg: 5, at: [-0.45, 0.21, 0.04], rot: [160, 0, 20], bone: 'handR', material: 'sap', color: SAP_D, emissive: 0.4 },
    ],
    team: { veilwood: { ringColor: '#5ff2e0' } },
  },
};
