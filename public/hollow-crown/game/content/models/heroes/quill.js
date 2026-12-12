// Quill Thornshot, the Bramble Archer (BIBLE 4.16). No sheet: built from the BIBLE text (R6, P6A).
// A wiry archer in a moss-brown hunting coat with a short hooded capelet of crow feathers, a leather
// quiver of long barbed darts on the back, bare forearms with leather bracers, a red feather in the hood,
// and a long thin dart-sling held at the hip: a carved yew rod with a hook and a glowing green bead at
// its tip (the personal light). Silhouette: a sharp feather capelet, a bundle of shafts sticking up over
// the shoulder, a long thin rod forward (Sela wears a tall hat and holds a short crossbow).
// Rest pose = the bind pose of rig heroes-3#quill (Sela's joints): arms hang, the weapon bone lies along
// +Z from the chest joint at (0, 0.84, 0). Units are tiles (proportions.height 1.45).
const COAT = '#4a4a2c', COAT_D = '#33331e', COAT_L = '#6a6a3e', FEATHER = '#1e1e2a', FEATHER_L = '#3a3a4e', RED = '#b8302a';
const LEATHER = '#6a4428', LEATHER_D = '#4a2e1a', SKIN = '#c89878', YEW = '#7a4a2a', IRON = '#2b2b33', BEAD = '#8af06a';
export default {
  id: 'quill',
  rig: 'heroes-3#quill',
  ref: null,
  kind: 'hero', height: 1.45, displayHeight: 1.6,
  signature: COAT, // the hunting coat
  pivots: ['root', 'spine', 'neck', 'lantern'],
  materials: { cloth: 'cloth', leather: 'cloth', skin: 'skin', wood: 'wood', metal: 'metal', glow: 'crystal' },
  palette: ['#0b0e24', COAT, COAT_D, COAT_L, '#8a8a52', FEATHER, FEATHER_L, '#5a5a70', RED, '#7a1a18', LEATHER, LEATHER_D, '#8a6040',
    SKIN, '#9a6a58', YEW, '#a87a4a', IRON, BEAD, '#c8ffb0'],
  parts: [
    // legs: wrapped trousers, soft boots
    { name: 'thighL', op: 'capsule', r: 0.055, h: 0.2, seg: 6, at: [0.08, 0.47, 0], bone: 'thighL', mirror: 'thighR:thighR', material: 'cloth', color: COAT_D },
    { name: 'shinL', op: 'capsule', r: 0.05, h: 0.2, seg: 6, at: [0.08, 0.18, 0], bone: 'shinL', mirror: 'shinR:shinR', material: 'leather', color: LEATHER_D },
    { name: 'bootL', op: 'roundBox', size: [0.1, 0.08, 0.22], r: 0.03, seg: 1, at: [0.08, 0.04, 0.04], bone: 'footL', mirror: 'bootR:footR', material: 'leather', color: LEATHER_D },
    // body: a fitted hunting coat with split tails on the coat bones, a belt
    { name: 'torso', op: 'lathe', seg: 10, profile: [[0, 0.6], [0.14, 0.62], [0.13, 0.82], [0.16, 1.0], [0.1, 1.07], [0, 1.08]], bone: 'chest', material: 'cloth', color: COAT,
      bands: [{ y: [0.64, 0.68], color: LEATHER }] },
    { name: 'tailF', op: 'extrude', shape: [[-0.12, 0.08], [-0.13, -0.24], [0.13, -0.24], [0.12, 0.08]], depth: 0.025, at: [0, 0.52, 0.12], rot: [-6, 0, 0], bone: 'coatF', material: 'cloth', color: COAT },
    { name: 'tailB', op: 'extrude', shape: [[-0.13, 0.08], [-0.16, -0.28], [0.16, -0.28], [0.13, 0.08]], depth: 0.025, at: [0, 0.52, -0.12], rot: [8, 0, 0], bone: 'coatB', material: 'cloth', color: COAT_D },
    // the feather capelet: a short dark cone over the shoulders, pointed feather tips
    { name: 'capelet', op: 'cone', r: 0.26, h: 0.2, seg: 8, at: [0, 1.04, 0], bone: 'chest', material: 'cloth', color: FEATHER, bands: [{ y: [-0.1, -0.07], color: FEATHER_L }] },
    // arms: coat sleeves to the elbow, bare forearms with bracers
    { name: 'upperArmL', op: 'capsule', r: 0.05, h: 0.18, seg: 6, at: [0.18, 0.93, 0], bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'cloth', color: COAT_L },
    { name: 'foreArmL', op: 'capsule', r: 0.042, h: 0.16, seg: 6, at: [0.18, 0.69, 0], bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'skin', color: SKIN },
    { name: 'bracerL', op: 'cylinder', r: 0.05, h: 0.1, seg: 6, at: [0.18, 0.66, 0], bone: 'foreArmL', mirror: 'bracerR:foreArmR', material: 'leather', color: LEATHER },
    { name: 'handL', op: 'sphere', r: 0.042, level: 1, at: [0.18, 0.55, 0], bone: 'handL', mirror: 'handR:handR', material: 'skin', color: SKIN },
    // head: a sharp face under a feather hood, a red plume
    { name: 'head', op: 'sphere', r: 0.115, level: 2, scale: [0.95, 1.1, 1], at: [0, 1.27, 0.02], bone: 'head', material: 'skin', color: SKIN },
    { name: 'eyeL', op: 'box', size: [0.025, 0.02, 0.01], at: [0.04, 1.28, 0.125], bone: 'head', mirror: 'eyeR:head', material: 'cloth', color: IRON },
    { name: 'hood', op: 'sphere', r: 0.14, level: 2, scale: [1, 1, 1.1], at: [0, 1.32, -0.02], bone: 'hat', material: 'cloth', color: FEATHER },
    { name: 'beak', op: 'cone', r: 0.06, h: 0.12, seg: 5, at: [0, 1.42, 0.1], rot: [75, 0, 0], bone: 'hat', material: 'cloth', color: FEATHER_L },
    { name: 'plume', op: 'extrude', shape: [[0, 0], [0.04, 0.1], [0.02, 0.3], [-0.02, 0.12]], depth: 0.015, at: [0.08, 1.4, -0.06], rot: [-20, 0, -15], bone: 'hat', material: 'cloth', color: RED },
    // the quiver on the back: a leather tube, dart shafts and dark fletching over the right shoulder
    { name: 'quiver', op: 'cylinder', r: 0.07, h: 0.5, seg: 7, at: [-0.08, 0.94, -0.17], rot: [-12, 0, 18], bone: 'chest', material: 'leather', color: LEATHER, bands: [{ y: [0.2, 0.23], color: LEATHER_D }] },
    { name: 'shafts', op: 'box', size: [0.1, 0.18, 0.06], at: [-0.17, 1.27, -0.23], rot: [-12, 0, 18], bone: 'chest', material: 'wood', color: YEW },
    { name: 'fletch', op: 'cone', r: 0.07, h: 0.1, seg: 5, at: [-0.2, 1.38, -0.25], rot: [-12, 0, 18], bone: 'chest', material: 'cloth', color: RED },
    // the dart-sling: a long yew rod along +Z, a leather grip, an iron hook and a glowing bead at the tip
    { name: 'grip', op: 'cylinder', r: 0.03, h: 0.14, seg: 6, at: [0, 0.84, 0.08], rot: [90, 0, 0], bone: 'weapon', material: 'leather', color: LEATHER },
    { name: 'rod', op: 'cylinder', r: 0.02, r2: 0.014, h: 0.7, seg: 6, at: [0, 0.84, 0.48], rot: [90, 0, 0], bone: 'weapon', material: 'wood', color: YEW },
    { name: 'hook', op: 'torus', R: 0.04, r: 0.012, seg: 8, seg2: 4, at: [0, 0.88, 0.8], rot: [0, 90, 0], bone: 'weapon', material: 'metal', color: IRON },
    { name: 'bead', op: 'sphere', r: 0.04, level: 1, at: [0, 0.84, 0.84], bone: 'weapon', material: 'glow', color: BEAD, emissive: 1 },
  ],
  sockets: {
    tip: { bone: 'weapon', at: [0, 0.84, 0.86] },
    quiver: { bone: 'chest', at: [-0.17, 1.3, -0.23] },
  },
  lights: [{ socket: 'tip', color: '#8af06a', radius: 2, intensity: 0.65, steps: 3, pulse: 0.15 }],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
