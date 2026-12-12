// Oriel, the Glasswright (BIBLE 4.3). No locked sheet: built from the BIBLE text, with the proportions
// of refs/heroes-1/oriel-sheet.webp (not locked; the critic reviews the look against BIBLE).
// An old, hunched glassblower: bald head with a white beard, round brass goggles pushed up on the
// forehead, bulky shoulders in a leather jerkin over grey-teal shirt sleeves, a long dark apron on
// straps with a belt of tools,
// leather bracers, thin legs, and a long blowpipe staff with a glowing glass bead on its end.
// Rest pose = the bind pose of rig heroes-1#oriel: arms hang, the blowpipe lies along +Z from the chest
// joint (mouth end at the origin, bead at 1.40); the clips stand it on the ground and bend his back.
// Units are tiles: proportions.height 1.5 (head top; sheet 185 px a tile).
const LEATHER = '#6b4a32', BIBLE_LEATHER = LEATHER, APRON = '#4a3a30', AMBER = '#f2b45a', GLINT = '#fff4d6', BRASS = '#b8862f';
// The jerkin and shoulder pads are a dark leather base: lit by the dusk key light they land on the BIBLE
// leather (#6b4a32 to #78543f), so leather is the largest cluster in the game camera (critic R1 CR-style
// 15: the dark apron cluster won, 0.082).
const JERKIN = '#3e2a1c';
const APRON_BASE = '#4a3a30';
const SHIRT = '#3e4c4e', PANTS = '#2a2a34', SKIN = '#d8a888', BEARD = '#e6e2da', WOOD = '#5a3a28', BOOT = '#3a2a20';
export default {
  id: 'oriel',
  rig: 'heroes-1#oriel',
  ref: {
    // not locked: IoU is reported, not enforced
    file: '../heroes-1/oriel-sheet.webp', locked: false, bg: '#606878', px: 3, pitch: 10, clip: 'idle',
    views: { front: [55, 141, 195, 300], threeQuarter: [298, 141, 187, 300], side: [572, 141, 137, 300], back: [780, 141, 196, 300] },
  },
  kind: 'hero', height: 1.5, displayHeight: 1.85,
  signature: BIBLE_LEATHER, // BIBLE main color (leather), the game-camera target without a locked sheet
  pivots: ['root'],
  materials: { cloth: 'cloth', leather: 'cloth', skin: 'skin', hair: 'fur', metal: 'metal', wood: 'wood', glass: 'glass' },
  palette: ['#0b0e24', '#10131f', LEATHER, JERKIN, '#39291f', '#8b654a', '#3d2b20', '#936a4b', '#7e5638', APRON, '#27201e', '#665447', AMBER, '#816338', '#ffdb76', GLINT, BRASS, '#624a1d', '#e0a846',
    SHIRT, '#273238', '#667776', '#212a2f', '#576867', PANTS, '#161724', '#434252', SKIN, '#735c55', '#ffcda9', BEARD, '#7a7c88', '#ffffff', WOOD, '#302019', '#78543f', BOOT],
  parts: [
    // thin legs, dark trousers, boots
    { name: 'thighL', op: 'capsule', r: 0.055, h: 0.17, seg: 6, at: [0.1, 0.375, 0], bone: 'thighL', mirror: 'thighR:thighR', material: 'cloth', color: PANTS },
    { name: 'shinL', op: 'capsule', r: 0.05, h: 0.15, seg: 6, at: [0.1, 0.15, 0], bone: 'shinL', mirror: 'shinR:shinR', material: 'cloth', color: PANTS },
    { name: 'bootL', op: 'roundBox', size: [0.1, 0.08, 0.18], r: 0.025, seg: 1, at: [0.1, 0.04, 0.03], bone: 'footL', mirror: 'bootR:footR', material: 'leather', color: BOOT },
    // body: hips, a barrel chest with bulky shoulders, a belt with a brass buckle
    { name: 'hips', op: 'cylinder', r: 0.15, h: 0.14, seg: 8, at: [0, 0.52, 0], bone: 'spine', material: 'cloth', color: PANTS },
    { name: 'torso', op: 'lathe', seg: 10, profile: [[0, 0.5], [0.16, 0.52], [0.18, 0.72], [0.24, 0.92], [0.15, 1.02], [0, 1.03]], bone: 'chest', material: 'leather', color: JERKIN },
    // bulky leather shoulders (BIBLE 4.3); from the game camera they keep the leather the main color
    { name: 'padL', op: 'sphere', r: 0.1, level: 1, scale: [1.2, 0.75, 1.15], at: [0.2, 0.96, -0.01], bone: 'chest', mirror: 'padR:chest', material: 'leather', color: JERKIN },
    { name: 'belt', op: 'cylinder', r: 0.17, h: 0.05, seg: 8, at: [0, 0.6, 0], bone: 'chest', material: 'leather', color: '#39291f' },
    { name: 'buckle', op: 'box', size: [0.06, 0.05, 0.02], at: [0, 0.6, 0.17], bone: 'chest', material: 'metal', color: BRASS },
    { name: 'strapL', op: 'box', size: [0.05, 0.42, 0.03], at: [0.13, 0.84, 0.17], rot: [0, 0, -10], bone: 'chest', mirror: 'strapR:chest', material: 'leather', color: '#39291f' },
    { name: 'vialL', op: 'capsule', r: 0.025, h: 0.04, seg: 5, at: [0.11, 0.54, -0.16], bone: 'chest', mirror: 'vialR:chest', material: 'glass', color: '#667776' },
    // leather apron from the chest to the shins (the apron bone swings it)
    { name: 'apron', op: 'extrude', shape: [[-0.12, 0.3], [-0.16, -0.33], [0.16, -0.33], [0.12, 0.3]], depth: 0.03, at: [0, 0.58, 0.19], rot: [-4, 0, 0], bone: 'apron', material: 'leather', color: APRON_BASE },
    { name: 'pocket', op: 'box', size: [0.12, 0.08, 0.02], at: [0.05, 0.47, 0.215], bone: 'apron', material: 'leather', color: LEATHER },
    // head: bald, a white beard, big nose, goggles pushed up on the forehead with a strap
    { name: 'neckPart', op: 'cylinder', r: 0.07, h: 0.1, seg: 6, at: [0, 1.06, 0.03], bone: 'neck', material: 'skin', color: SKIN },
    { name: 'head', op: 'sphere', r: 0.13, level: 2, scale: [1, 1.08, 1], at: [0, 1.32, 0.03], bone: 'head', material: 'skin', color: SKIN },
    { name: 'beard', op: 'sphere', r: 0.11, level: 1, scale: [1, 1.05, 0.7], at: [0, 1.2, 0.1], bone: 'head', material: 'hair', color: BEARD },
    { name: 'tuftL', op: 'sphere', r: 0.05, level: 1, at: [0.12, 1.3, -0.01], bone: 'head', mirror: 'tuftR:head', material: 'hair', color: BEARD },
    { name: 'nose', op: 'sphere', r: 0.03, level: 1, at: [0, 1.29, 0.155], bone: 'head', material: 'skin', color: '#ffcda9' },
    { name: 'strap', op: 'torus', R: 0.13, r: 0.016, seg: 12, seg2: 3, at: [0, 1.41, 0.03], bone: 'head', material: 'leather', color: '#39291f' },
    { name: 'goggleL', op: 'torus', R: 0.04, r: 0.014, seg: 8, seg2: 3, at: [0.048, 1.42, 0.15], rot: [90, 0, 0], bone: 'head', mirror: 'goggleR:head', material: 'metal', color: BRASS },
    { name: 'lensL', op: 'cylinder', r: 0.032, h: 0.012, seg: 8, at: [0.048, 1.42, 0.152], rot: [90, 0, 0], bone: 'head', mirror: 'lensR:head', material: 'glass', color: '#667776' },
    // arms: shirt sleeves to the elbow, leather bracers, big hands
    { name: 'upperArmL', op: 'capsule', r: 0.066, h: 0.17, seg: 6, at: [0.25, 0.86, 0], bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'cloth', color: SHIRT },
    { name: 'foreArmL', op: 'capsule', r: 0.064, h: 0.17, seg: 6, at: [0.25, 0.6, 0], bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'leather', color: LEATHER },
    { name: 'handL', op: 'sphere', r: 0.052, level: 1, at: [0.25, 0.46, 0], bone: 'handL', mirror: 'handR:handR', material: 'skin', color: SKIN },
    // blowpipe staff: brass-bound pipe along +Z, the glowing bead on the end
    { name: 'pipe', op: 'cylinder', r: 0.026, r2: 0.021, h: 1.14, seg: 6, at: [0, 0.74, 0.57], rot: [90, 0, 0], bone: 'weapon', material: 'wood', color: WOOD },
    { name: 'mouth', op: 'cylinder', r: 0.032, h: 0.06, seg: 6, at: [0, 0.74, 0.03], rot: [90, 0, 0], bone: 'weapon', material: 'metal', color: BRASS },
    { name: 'ring1', op: 'cylinder', r: 0.031, h: 0.03, seg: 6, at: [0, 0.74, 0.5], rot: [90, 0, 0], bone: 'weapon', material: 'metal', color: BRASS },
    { name: 'collet', op: 'cone', r: 0.06, h: 0.08, seg: 6, at: [0, 0.74, 1.11], rot: [90, 0, 0], bone: 'weapon', material: 'metal', color: BRASS },
    { name: 'bead', op: 'sphere', r: 0.11, level: 2, at: [0, 0.74, 1.2], bone: 'weapon', material: 'glass', color: AMBER, emissive: 0.9 },
    { name: 'beadGlint', op: 'sphere', r: 0.04, level: 1, at: [0.04, 0.78, 1.26], bone: 'weapon', material: 'glass', color: GLINT, emissive: 1 },
  ],
  sockets: {
    bead: { bone: 'weapon', at: [0, 0.74, 1.2] },
    mouth: { bone: 'weapon', at: [0, 0.74, 0] },
  },
  lights: [{ socket: 'bead', color: '#fff4d6', radius: 3, intensity: 0.6, steps: 3 }],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
