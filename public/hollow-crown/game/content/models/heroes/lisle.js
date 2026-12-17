// Lisle Mistcaller, the Fog Warden (BIBLE 4.17). No sheet: built from the BIBLE text (R6, P6A).
// A tall, still marsh keeper in a long slate-blue oilcloth cloak with a wide reed-woven collar, a broad
// flat reed hat with a hanging veil of grey cords, pale grey-green hands, and a tall pole hung with a
// glass jar of glowing marsh water at its crook (the personal light). Two small lily pads float at her
// knees. Silhouette: a very wide flat hat on a narrow column and a hooked pole (Wren has a tall narrow
// bell and a fork; Fenna a wide low skirt and a ball staff).
// Rest pose = the turnaround stance of rig heroes-3#lisle (Wren's joints, rest all zeros). The rig holds
// the pole by IK at the weapon origin (-0.17, 0.96, 0.12) (grip handR 0). The cloak hides the legs, so
// they are pivots. Units are tiles (proportions.height 1.6).
const SLATE = '#3a4a5c', SLATE_D = '#26323e', SLATE_L = '#56687a', REED = '#9a8a5a', REED_D = '#6a5c3a', CORD = '#7a8288';
const SKIN = '#9aa894', WOOD = '#4a3a2a', GLASS = '#5a8a8a', WATER = '#9ad8ff', LILY = '#4a7a4c';
const SX = -0.17, SY = 0.96, SZ = 0.12; // the grip = the weapon origin
const pad = (name, at) => ({ name, op: 'cylinder', r: 0.07, h: 0.015, seg: 8, at, bone: 'halo', material: 'leaf', color: LILY });
export default {
  id: 'lisle',
  rig: 'heroes-3#lisle',
  ref: null,
  kind: 'hero', height: 1.6, displayHeight: 1.49,
  signature: SLATE, // the cloak
  pivots: ['root', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'],
  floating: ['halo'],
  materials: { cloth: 'cloth', reed: 'wood', skin: 'skin', wood: 'wood', leaf: 'moss', glass: 'glass', glow: 'crystal' },
  palette: ['#0b0e24', '#10131f', SLATE, SLATE_D, SLATE_L, '#1f3a5a', '#7a8ea0', REED, REED_D, '#c0ae78', CORD, '#545a60', SKIN, '#6a7866',
    WOOD, '#2a2018', GLASS, '#3a5a5a', WATER, '#c8fff4', LILY, '#2c5846'],
  parts: [
    // the long cloak to the ground, a dark hem
    { name: 'cloak', op: 'lathe', seg: 12, profile: [[0, 0.01], [0.26, 0.01], [0.25, 0.1], [0.2, 0.4], [0.17, 0.7], [0.15, 0.9], [0, 0.92]], bone: 'spine', material: 'cloth', color: SLATE,
      bands: [{ y: [0, 0.06], color: SLATE_D }, { y: [0.42, 0.45], color: SLATE_D }] },
    { name: 'cloakFront', op: 'extrude', shape: [[-0.06, 0.36], [-0.14, -0.36], [0.14, -0.36], [0.06, 0.36]], depth: 0.03, at: [0, 0.39, 0.22], rot: [-7, 0, 0], bone: 'robeF', material: 'cloth', color: SLATE_L },
    { name: 'cloakBack', op: 'extrude', shape: [[-0.12, 0.36], [-0.24, -0.36], [0.24, -0.36], [0.12, 0.36]], depth: 0.04, at: [0, 0.39, -0.2], rot: [10, 0, 0], bone: 'robeB', material: 'cloth', color: SLATE_D },
    // body: a narrow column, the reed collar
    { name: 'torso', op: 'lathe', seg: 10, profile: [[0, 0.8], [0.15, 0.82], [0.14, 0.98], [0.15, 1.1], [0, 1.14]], bone: 'chest', material: 'cloth', color: SLATE },
    { name: 'collar', op: 'cone', r: 0.22, h: 0.12, seg: 10, at: [0, 1.15, 0.01], bone: 'neck', material: 'reed', color: REED, bands: [{ y: [-0.06, -0.04], color: REED_D }] },
    // head: a grey-green face, a wide flat reed hat with a veil of cords
    { name: 'face', op: 'sphere', r: 0.085, level: 1, scale: [0.95, 1.1, 0.8], at: [0, 1.33, 0.06], bone: 'head', material: 'skin', color: SKIN },
    { name: 'eyeL', op: 'box', size: [0.022, 0.018, 0.01], at: [0.035, 1.34, 0.13], bone: 'head', mirror: 'eyeR:head', material: 'glow', color: WATER, emissive: 0.7 },
    { name: 'hatBrim', op: 'cylinder', r: 0.34, r2: 0.3, h: 0.03, seg: 14, at: [0, 1.46, 0.01], bone: 'head', material: 'reed', color: REED, bands: [{ y: [-0.01, 0.01], color: REED_D }] },
    // A broad slate-lacquered band and a glass pin break up the disc
    // at the high game camera. Leave the outer woven rim exposed.
    { name: 'hatCrown', op: 'lathe', seg: 12, profile: [[0, 0], [0.235, 0], [0.205, 0.04], [0.12, 0.055], [0.06, 0.11], [0, 0.11]],
      at: [0, 1.472, 0.01], bone: 'head', material: 'reed', color: '#1f3a5a', bands: [{ y: [0.055, 0.11], color: REED_D }] },
    { name: 'mistPin', op: 'sphere', r: 0.065, level: 1, scale: [0.85, 0.68, 1.45], at: [0.155, 1.533, 0.045], rot: [0, 24, 0], bone: 'head', material: 'glass', color: WATER, emissive: 0.33 },
    { name: 'veilL', op: 'box', size: [0.02, 0.16, 0.2], at: [0.28, 1.37, 0.01], bone: 'head', mirror: 'veilR:head', material: 'cloth', color: CORD },
    { name: 'veilB', op: 'box', size: [0.4, 0.16, 0.02], at: [0, 1.37, -0.27], bone: 'head', material: 'cloth', color: CORD },
    // arms: slate sleeves, pale hands
    { name: 'upperArmL', op: 'capsule', r: 0.055, h: 0.2, seg: 6, at: [0.16, 0.96, 0], rot: [0, 0, 10], bone: 'upperArmL', material: 'cloth', color: SLATE_L },
    { name: 'foreArmL', op: 'capsule', r: 0.06, h: 0.18, seg: 6, at: [0.195, 0.71, 0.01], rot: [0, 0, 8], bone: 'foreArmL', material: 'cloth', color: SLATE_L },
    { name: 'handL', op: 'sphere', r: 0.04, level: 1, at: [0.21, 0.55, 0.02], bone: 'handL', material: 'skin', color: SKIN },
    { name: 'upperArmR', op: 'capsule', r: 0.055, h: 0.2, seg: 6, at: [-0.155, 0.97, 0.05], rot: [-21, 0, 0], bone: 'upperArmR', material: 'cloth', color: SLATE_L },
    { name: 'foreArmR', op: 'capsule', r: 0.058, h: 0.14, seg: 6, at: [-0.15, 0.89, 0.2], rot: [63, 0, 0], bone: 'foreArmR', material: 'cloth', color: SLATE_L },
    { name: 'handR', op: 'sphere', r: 0.05, level: 1, at: [-0.15, 0.94, 0.3], bone: 'handR', material: 'skin', color: SKIN },
    // the keeper's pole: upright through the grip, a crook at the top, a jar of glowing water on a cord
    { name: 'pole', op: 'cylinder', r: 0.02, h: 1.7, seg: 5, at: [SX, SY - 0.04, SZ], bone: 'weapon', material: 'wood', color: WOOD },
    { name: 'crook', op: 'torus', R: 0.08, r: 0.02, seg: 10, seg2: 4, at: [SX - 0.08, SY + 0.86, SZ], rot: [90, 0, 0], bone: 'weapon', material: 'wood', color: WOOD },
    { name: 'jarCord', op: 'cylinder', r: 0.006, h: 0.1, seg: 4, at: [SX - 0.16, SY + 0.8, SZ], bone: 'weapon', material: 'cloth', color: CORD },
    { name: 'jar', op: 'cylinder', r: 0.06, h: 0.13, seg: 8, at: [SX - 0.16, SY + 0.69, SZ], bone: 'weapon', material: 'glass', color: GLASS },
    { name: 'water', op: 'sphere', r: 0.05, level: 1, at: [SX - 0.16, SY + 0.68, SZ], bone: 'weapon', material: 'glow', color: WATER, emissive: 0.9 },
    pad('padL', [0.22, 0.42, 0.12]), pad('padR', [-0.24, 0.36, -0.04]),
  ],
  sockets: {
    jar: { bone: 'weapon', at: [SX - 0.16, SY + 0.68, SZ] },
    halo: { bone: 'halo', at: [0, 0.4, 0.04] },
  },
  lights: [{ socket: 'jar', color: '#9ad8ff', radius: 2.5, intensity: 0.7, steps: 3, pulse: 0.3 }],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
