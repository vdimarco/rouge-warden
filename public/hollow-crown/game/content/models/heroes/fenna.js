// Fenna, the Silk Mender (BIBLE 4.10). No sheet: built from the BIBLE text (R5, P5A).
// A small weaver in a wide moss-green bell skirt over silk-white layers, a leaf-shaped hood, white
// sleeves, and a spindle staff crowned with a glowing ball of wound silk (her personal light). Three
// small silk cocoons float round her head. Silhouette: a wide low bell, a tall thin staff with a ball,
// three dots above (Wren's bell is tall and narrow with a fork).
// Rest pose = the turnaround stance of rig heroes-3#fenna (Wren's joints, sheet rest: all zeros). The
// rig holds the staff by IK at the weapon origin (-0.17, 0.96, 0.12) (grip handR 0). The robe hides the
// legs, so they are pivots. Units are tiles (proportions.height 1.6).
const MOSS = '#4f8a48', MOSS_D = '#2c5846', MOSS_L = '#77966d', SILK = '#e8e6d8', SILK_D = '#b4b0a0', VIOLET = '#6a4a9a';
const SKIN = '#c8977a', HAIR = '#3a2a20', WOOD = '#5a4433', GLOW = '#c8fff4', TEAL = '#5ff2e0';
const SX = -0.17, SY = 0.96, SZ = 0.12; // the grip = the weapon origin
const cocoon = (k) => {
  const a = (k * 120 * Math.PI) / 180;
  return { name: `cocoon${k + 1}`, op: 'sphere', r: 1, level: 1, scale: [0.04, 0.06, 0.04], at: [+(0.24 * Math.sin(a)).toFixed(3), 1.66, +(0.04 + 0.24 * Math.cos(a)).toFixed(3)], bone: 'halo', material: 'glow', color: SILK, emissive: 0.7 };
};
export default {
  id: 'fenna',
  rig: 'heroes-3#fenna',
  ref: null,
  kind: 'hero', height: 1.6, displayHeight: 1.5,
  signature: MOSS, // the skirt
  pivots: ['root', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'],
  floating: ['halo'],
  materials: { cloth: 'cloth', skin: 'skin', wood: 'wood', glow: 'crystal' },
  palette: ['#0b0e24', '#10131f', MOSS, MOSS_D, MOSS_L, '#2f4133', '#9aac74', SILK, SILK_D, '#f5f3e8', '#8a8676', VIOLET, '#3c2a5a', '#8d74b8',
    SKIN, '#6a534c', '#f1ba99', HAIR, WOOD, '#3a2a20', '#7b5a44', GLOW, TEAL],
  parts: [
    // the wide bell skirt to the ground, a violet hem
    { name: 'skirt', op: 'lathe', seg: 12, profile: [[0, 0.01], [0.36, 0.01], [0.35, 0.08], [0.3, 0.28], [0.24, 0.55], [0.18, 0.76], [0, 0.78]], bone: 'spine', material: 'cloth', color: MOSS,
      bands: [{ y: [0, 0.06], color: VIOLET }, { y: [0.3, 0.34], color: MOSS_D }] },
    { name: 'robeFront', op: 'extrude', shape: [[-0.07, 0.36], [-0.17, -0.36], [0.17, -0.36], [0.07, 0.36]], depth: 0.03, at: [0, 0.39, 0.3], rot: [-9, 0, 0], bone: 'robeF', material: 'cloth', color: SILK },
    { name: 'robeBack', op: 'extrude', shape: [[-0.14, 0.36], [-0.3, -0.36], [0.3, -0.36], [0.14, 0.36]], depth: 0.04, at: [0, 0.39, -0.24], rot: [12, 0, 0], bone: 'robeB', material: 'cloth', color: MOSS_D },
    // body: a silk bodice, a moss shawl on the shoulders
    { name: 'torso', op: 'lathe', seg: 10, profile: [[0, 0.72], [0.16, 0.74], [0.14, 0.92], [0.16, 1.06], [0, 1.12]], bone: 'chest', material: 'cloth', color: SILK },
    { name: 'shawl', op: 'cone', r: 0.24, h: 0.16, seg: 10, at: [0, 1.15, 0.01], bone: 'neck', material: 'cloth', color: MOSS_L, bands: [{ y: [-0.08, -0.05], color: VIOLET }] },
    // a leaf-shaped hood (pointed back), the face inside
    { name: 'hood', op: 'sphere', r: 0.14, level: 2, scale: [0.85, 0.9, 1.1], at: [0, 1.36, -0.02], bone: 'head', material: 'cloth', color: MOSS },
    { name: 'hoodTip', op: 'cone', r: 0.07, h: 0.2, seg: 6, at: [0, 1.44, -0.16], rot: [-60, 0, 0], bone: 'head', material: 'cloth', color: MOSS_D },
    { name: 'face', op: 'sphere', r: 0.08, level: 1, scale: [0.95, 1.05, 0.5], at: [0, 1.34, 0.11], bone: 'head', material: 'skin', color: SKIN },
    { name: 'hair', op: 'sphere', r: 0.085, level: 1, scale: [1.05, 0.45, 0.6], at: [0, 1.4, 0.1], bone: 'head', material: 'cloth', color: HAIR },
    // arms: silk sleeves, violet cuffs
    { name: 'upperArmL', op: 'capsule', r: 0.055, h: 0.2, seg: 6, at: [0.16, 0.96, 0], rot: [0, 0, 10], bone: 'upperArmL', material: 'cloth', color: SILK },
    { name: 'foreArmL', op: 'capsule', r: 0.065, h: 0.18, seg: 6, at: [0.195, 0.71, 0.01], rot: [0, 0, 8], bone: 'foreArmL', material: 'cloth', color: SILK },
    { name: 'cuffL', op: 'torus', R: 0.06, r: 0.02, seg: 8, seg2: 4, at: [0.205, 0.6, 0.01], bone: 'foreArmL', material: 'cloth', color: VIOLET },
    { name: 'handL', op: 'sphere', r: 0.04, level: 1, at: [0.21, 0.55, 0.02], bone: 'handL', material: 'skin', color: SKIN },
    { name: 'upperArmR', op: 'capsule', r: 0.055, h: 0.2, seg: 6, at: [-0.155, 0.97, 0.05], rot: [-21, 0, 0], bone: 'upperArmR', material: 'cloth', color: SILK },
    { name: 'foreArmR', op: 'capsule', r: 0.058, h: 0.14, seg: 6, at: [-0.15, 0.89, 0.2], rot: [63, 0, 0], bone: 'foreArmR', material: 'cloth', color: SILK },
    { name: 'handR', op: 'sphere', r: 0.05, level: 1, at: [-0.15, 0.94, 0.3], bone: 'handR', material: 'skin', color: SKIN },
    // the spindle staff: upright through the grip, a whorl, and the glowing silk ball on top
    { name: 'shaft', op: 'cylinder', r: 0.02, h: 1.66, seg: 5, at: [SX, SY - 0.06, SZ], bone: 'weapon', material: 'wood', color: WOOD },
    { name: 'whorl', op: 'cylinder', r: 0.07, h: 0.03, seg: 8, at: [SX, SY + 0.55, SZ], bone: 'weapon', material: 'wood', color: '#7b5a44' },
    { name: 'silkBall', op: 'sphere', r: 0.11, level: 2, at: [SX, SY + 0.86, SZ], bone: 'weapon', material: 'glow', color: GLOW, emissive: 0.9 },
    { name: 'silkWrap', op: 'torus', R: 0.11, r: 0.02, seg: 10, seg2: 4, at: [SX, SY + 0.86, SZ], rot: [70, 0, 20], bone: 'weapon', material: 'cloth', color: SILK },
    cocoon(0), cocoon(1), cocoon(2),
  ],
  sockets: {
    silk: { bone: 'weapon', at: [SX, SY + 0.86, SZ] },
    halo: { bone: 'halo', at: [0, 1.66, 0.04] },
  },
  lights: [{ socket: 'silk', color: '#c8fff4', radius: 2.5, intensity: 0.7, steps: 3, pulse: 0.2 }],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
