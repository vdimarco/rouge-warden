// Corran Bellhammer, the Anvil Bell (BIBLE 4.12). No sheet: built from the BIBLE text (R6, P6A).
// A broad bell-founder: a dark iron-grey work coat with a scorched leather apron, bronze bracers, a round
// bronze helm shaped like a small bell, a short grey beard, and a long-hafted hammer whose head is a
// bronze bell with a forge ember glowing in its mouth (his personal light). A small anvil rides his back.
// Silhouette: a domed helm, a wide body, a heavy bell on a pole forward, a square lump behind.
// Rest pose = the bind pose of rig heroes-3#corran (Brannoc's joints, heroes-3.json): arms hang, the
// weapon bone points forward (+Z) from the chest joint (0, 0.62, 0). The anvil rides the `kiln` joint
// (0, 0.74, -0.28). Units are tiles (proportions.height 1.4).
const COAT = '#4a3a34', COAT_D = '#2e2420', COAT_L = '#6a5650', BRONZE = '#b8862f', BRONZE_D = '#7a5a20', BRONZE_L = '#e0b050';
const STEEL = '#8a8f96', STEEL_D = '#4a4e56', LEATHER = '#6a4a30', SKIN = '#c8977a', BEARD = '#9a9aa0', WOOD = '#5a3a28', EMBER = '#ffb84a';
export default {
  id: 'corran',
  rig: 'heroes-3#corran',
  ref: null, // no reference sheet (the model checks report height, light and signature only)
  kind: 'hero', height: 1.4, displayHeight: 1.69,
  signature: BRONZE, // the bell helm and the bell hammer
  pivots: ['root', 'spine', 'neck'],
  materials: { cloth: 'cloth', leather: 'cloth', skin: 'skin', metal: 'metal', wood: 'wood', glow: 'lava' },
  palette: ['#0b0e24', COAT, COAT_D, COAT_L, BRONZE, BRONZE_D, BRONZE_L, STEEL, STEEL_D, '#b4b8c0', LEATHER, '#3e2a1c', SKIN, '#7b5a4a',
    BEARD, '#d0d0d4', WOOD, '#3a2a20', EMBER, '#ffe0a0'],
  parts: [
    // legs: short and thick, iron-grey trousers, heavy boots
    { name: 'thighL', op: 'capsule', r: 0.095, h: 0.12, seg: 6, at: [0.13, 0.31, 0], bone: 'thighL', mirror: 'thighR:thighR', material: 'cloth', color: COAT_D },
    { name: 'shinL', op: 'capsule', r: 0.085, h: 0.1, seg: 6, at: [0.135, 0.14, 0.01], bone: 'shinL', mirror: 'shinR:shinR', material: 'cloth', color: COAT_D },
    { name: 'bootL', op: 'roundBox', size: [0.18, 0.11, 0.28], r: 0.04, seg: 1, at: [0.14, 0.055, 0.04], bone: 'footL', mirror: 'bootR:footR', material: 'leather', color: LEATHER },
    // body: a barrel-wide coat, a scorched leather apron in front
    { name: 'coat', op: 'lathe', seg: 10, profile: [[0, 0.3], [0.29, 0.32], [0.32, 0.5], [0.33, 0.68], [0.3, 0.86], [0.2, 0.94], [0, 0.95]], bone: 'chest', material: 'cloth', color: COAT,
      bands: [{ y: [0.32, 0.37], color: COAT_L }] },
    { name: 'apron', op: 'extrude', shape: [[-0.2, 0.26], [-0.24, -0.26], [0.24, -0.26], [0.2, 0.26]], depth: 0.04, at: [0, 0.52, 0.3], rot: [-6, 0, 0], bone: 'chest', material: 'leather', color: LEATHER },
    { name: 'belt', op: 'cylinder', r: 0.33, h: 0.05, seg: 10, at: [0, 0.52, 0], bone: 'chest', material: 'leather', color: '#3e2a1c' },
    // arms: thick sleeves, bronze bracers, big fists
    { name: 'shoulderL', op: 'sphere', r: 0.13, level: 1, scale: [1.1, 0.85, 1], at: [0.33, 0.86, 0], bone: 'upperArmL', mirror: 'shoulderR:upperArmR', material: 'cloth', color: COAT_L },
    { name: 'upperArmL', op: 'capsule', r: 0.09, h: 0.12, seg: 6, at: [0.32, 0.76, 0], bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'cloth', color: COAT },
    { name: 'bracerL', op: 'cylinder', r: 0.085, r2: 0.095, h: 0.16, seg: 8, at: [0.32, 0.55, 0.01], bone: 'foreArmL', mirror: 'bracerR:foreArmR', material: 'metal', color: BRONZE },
    { name: 'fistL', op: 'sphere', r: 0.085, level: 1, at: [0.32, 0.42, 0.02], bone: 'handL', mirror: 'fistR:handR', material: 'skin', color: SKIN },
    // head: a broad face with a grey beard under a bronze bell helm with a knob on top
    { name: 'head', op: 'sphere', r: 0.17, level: 2, scale: [1.05, 1, 1], at: [0, 1.08, 0.05], bone: 'head', material: 'skin', color: SKIN },
    { name: 'beard', op: 'sphere', r: 0.13, level: 1, scale: [1.1, 0.8, 0.7], at: [0, 0.99, 0.13], bone: 'head', material: 'cloth', color: BEARD },
    { name: 'helm', op: 'lathe', seg: 12, profile: [[0, 1.4], [0.1, 1.38], [0.17, 1.3], [0.2, 1.2], [0.24, 1.13], [0.22, 1.12], [0, 1.18]], bone: 'head', material: 'metal', color: BRONZE },
    { name: 'helmLip', op: 'torus', R: 0.23, r: 0.025, seg: 12, seg2: 4, at: [0, 1.13, 0.02], bone: 'head', material: 'metal', color: BRONZE_D },
    { name: 'helmKnob', op: 'sphere', r: 0.04, level: 1, at: [0, 1.42, 0.0], bone: 'head', material: 'metal', color: BRONZE_L },
    { name: 'eyeL', op: 'box', size: [0.035, 0.025, 0.01], at: [0.065, 1.08, 0.205], bone: 'head', mirror: 'eyeR:head', material: 'cloth', color: COAT_D },
    // the anvil on the back: a steel block with a horn, on leather straps
    { name: 'anvil', op: 'roundBox', size: [0.34, 0.16, 0.18], r: 0.02, seg: 1, at: [0, 0.86, -0.32], bone: 'kiln', material: 'metal', color: STEEL,
      bands: [{ y: [0.06, 0.08], color: STEEL_D }] },
    { name: 'anvilHorn', op: 'cone', r: 0.07, h: 0.16, seg: 6, at: [0.24, 0.88, -0.32], rot: [0, 0, -90], bone: 'kiln', material: 'metal', color: STEEL },
    { name: 'anvilFoot', op: 'box', size: [0.18, 0.1, 0.14], at: [0, 0.74, -0.32], bone: 'kiln', material: 'metal', color: STEEL_D },
    { name: 'strap', op: 'box', size: [0.06, 0.5, 0.03], at: [-0.12, 0.72, 0.31], rot: [0, 0, -25], bone: 'chest', material: 'leather', color: LEATHER },
    // the bell hammer: a long haft on the weapon bone, a bronze bell head with an ember in its mouth
    { name: 'haft', op: 'cylinder', r: 0.032, h: 0.86, seg: 6, at: [0, 0.62, 0.42], rot: [90, 0, 0], bone: 'weapon', material: 'wood', color: WOOD },
    { name: 'haftBand', op: 'cylinder', r: 0.042, h: 0.06, seg: 6, at: [0, 0.62, 0.8], rot: [90, 0, 0], bone: 'weapon', material: 'metal', color: BRONZE_D },
    { name: 'bell', op: 'lathe', seg: 10, profile: [[0, 0.17], [0.07, 0.16], [0.1, 0.08], [0.12, -0.04], [0.16, -0.12], [0.14, -0.13], [0, -0.06]], at: [0, 0.62, 0.98], rot: [90, 0, 0], bone: 'weapon', material: 'metal', color: BRONZE },
    { name: 'bellRim', op: 'torus', R: 0.15, r: 0.025, seg: 10, seg2: 4, at: [0, 0.62, 1.1], rot: [90, 0, 0], bone: 'weapon', material: 'metal', color: BRONZE_L },
    { name: 'ember', op: 'sphere', r: 0.06, level: 1, at: [0, 0.62, 1.08], bone: 'weapon', material: 'glow', color: EMBER, emissive: 1 },
  ],
  sockets: {
    bell: { bone: 'weapon', at: [0, 0.62, 1.12] },
    anvil: { bone: 'kiln', at: [0, 0.96, -0.32] },
  },
  lights: [{ socket: 'bell', color: '#ffb84a', radius: 2.5, intensity: 0.8, steps: 3, flicker: 0.1 }],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
