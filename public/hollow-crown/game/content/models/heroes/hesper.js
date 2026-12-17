// Hesper Slagwright, the Foundry Keeper (BIBLE 4.9). No sheet: built from the BIBLE text (R5, P5A).
// A broad foundry keeper in a heavy leather apron and gauntlets, an iron smith's hood with a glowing
// visor slit, slag-orange sleeves, and a long iron ladle-staff whose crucible holds molten slag (her
// personal light). Silhouette: a square iron head, a wide apron, a long pole ending in a bowl.
// Rest pose = the bind pose of rig heroes-3#hesper (Oriel's joints): arms hang, the weapon bone lies
// along +Z from the chest joint (0, 0.74, 0); grips handR 0.97, handL 0.75. The apron rides the `apron`
// joint (0, 0.55, 0.14). Units are tiles (proportions.height 1.5).
const LEATHER = '#6a4a30', LEATHER_D = '#3e2a1c', IRON = '#48464c', IRON_D = '#2b2b33', SLAG = '#e8702a', SLAG_D = '#9c4a2f';
const MOLTEN = '#ffb02e', SKIN = '#c8977a', PANTS = '#2a2a34', BOOT = '#2b1d1a';
export default {
  id: 'hesper',
  rig: 'heroes-3#hesper',
  ref: null,
  kind: 'hero', height: 1.5, displayHeight: 1.62,
  signature: LEATHER, // the apron: the largest mass
  pivots: ['root', 'spine'],
  materials: { cloth: 'cloth', leather: 'cloth', skin: 'skin', metal: 'metal', glow: 'lava' },
  palette: ['#0b0e24', LEATHER, LEATHER_D, '#8a6446', '#2b1d1a', IRON, IRON_D, '#6a6870', '#8a8890', SLAG, SLAG_D, '#ff9a4a',
    MOLTEN, '#ffd27a', '#fff1c9', SKIN, '#7b5a4a', PANTS, '#161724', BOOT],
  parts: [
    // legs: dark trousers, heavy boots
    { name: 'thighL', op: 'capsule', r: 0.075, h: 0.18, seg: 6, at: [0.1, 0.38, 0], bone: 'thighL', mirror: 'thighR:thighR', material: 'cloth', color: PANTS },
    { name: 'shinL', op: 'capsule', r: 0.07, h: 0.14, seg: 6, at: [0.1, 0.16, 0], bone: 'shinL', mirror: 'shinR:shinR', material: 'cloth', color: PANTS },
    { name: 'bootL', op: 'roundBox', size: [0.14, 0.12, 0.24], r: 0.04, seg: 1, at: [0.1, 0.06, 0.03], bone: 'footL', mirror: 'bootR:footR', material: 'cloth', color: BOOT },
    // body: a slag-orange smock under a broad leather apron
    { name: 'torso', op: 'lathe', seg: 10, profile: [[0, 0.48], [0.2, 0.5], [0.23, 0.7], [0.25, 0.92], [0.18, 1.04], [0, 1.06]], bone: 'chest', material: 'cloth', color: SLAG_D,
      bands: [{ y: [0.48, 0.56], color: LEATHER_D }] },
    { name: 'apron', op: 'extrude', shape: [[-0.17, 0.38], [-0.22, -0.36], [0.22, -0.36], [0.17, 0.38]], depth: 0.04, at: [0, 0.62, 0.2], rot: [-4, 0, 0], bone: 'apron', material: 'leather', color: LEATHER },
    { name: 'apronBib', op: 'extrude', shape: [[-0.13, 0.12], [-0.16, -0.12], [0.16, -0.12], [0.13, 0.12]], depth: 0.04, at: [0, 0.9, 0.23], bone: 'chest', material: 'leather', color: LEATHER },
    { name: 'pocket', op: 'box', size: [0.14, 0.08, 0.02], at: [0.06, 0.5, 0.24], bone: 'apron', material: 'leather', color: LEATHER_D },
    // shoulders: iron pauldrons; arms: slag sleeves, leather gauntlets
    { name: 'pauldronL', op: 'sphere', r: 0.12, level: 1, scale: [1.1, 0.8, 1], at: [0.25, 1.0, 0], bone: 'upperArmL', mirror: 'pauldronR:upperArmR', material: 'metal', color: IRON },
    { name: 'upperArmL', op: 'capsule', r: 0.065, h: 0.15, seg: 6, at: [0.26, 0.85, 0], bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'cloth', color: SLAG },
    { name: 'gauntletL', op: 'cylinder', r: 0.075, r2: 0.09, h: 0.2, seg: 7, at: [0.26, 0.6, 0.01], bone: 'foreArmL', mirror: 'gauntletR:foreArmR', material: 'leather', color: LEATHER_D },
    { name: 'fistL', op: 'sphere', r: 0.075, level: 1, at: [0.26, 0.46, 0.02], bone: 'handL', mirror: 'fistR:handR', material: 'leather', color: LEATHER_D },
    // head: a square iron hood with a glowing visor slit, a leather neck guard
    { name: 'neckGuard', op: 'cylinder', r: 0.15, r2: 0.12, h: 0.1, seg: 8, at: [0, 1.1, 0.02], bone: 'neck', material: 'leather', color: LEATHER_D },
    { name: 'hood', op: 'roundBox', size: [0.3, 0.3, 0.3], r: 0.06, seg: 1, at: [0, 1.3, 0.04], bone: 'head', material: 'metal', color: IRON },
    { name: 'crest', op: 'box', size: [0.05, 0.06, 0.3], at: [0, 1.47, 0.03], bone: 'head', material: 'metal', color: IRON_D },
    { name: 'visor', op: 'box', size: [0.22, 0.04, 0.02], at: [0, 1.31, 0.2], bone: 'head', material: 'glow', color: MOLTEN, emissive: 1 },
    { name: 'chin', op: 'box', size: [0.16, 0.06, 0.04], at: [0, 1.2, 0.19], bone: 'head', material: 'skin', color: SKIN },
    // the ladle-staff: an iron pole, a crucible bowl with molten slag
    { name: 'pole', op: 'cylinder', r: 0.026, h: 1.2, seg: 6, at: [0, 0.74, 0.6], rot: [90, 0, 0], bone: 'weapon', material: 'metal', color: IRON_D },
    { name: 'grip', op: 'cylinder', r: 0.034, h: 0.3, seg: 6, at: [0, 0.74, 0.86], rot: [90, 0, 0], bone: 'weapon', material: 'leather', color: LEATHER_D },
    { name: 'crucible', op: 'lathe', seg: 10, profile: [[0, -0.1], [0.1, -0.09], [0.15, 0], [0.16, 0.08], [0.12, 0.08], [0.11, 0.0], [0, -0.03]], at: [0, 0.74, 1.3], bone: 'weapon', material: 'metal', color: IRON },
    { name: 'slag', op: 'cylinder', r: 0.115, h: 0.03, seg: 10, at: [0, 0.8, 1.3], bone: 'weapon', material: 'glow', color: MOLTEN, emissive: 1 },
  ],
  sockets: {
    crucible: { bone: 'weapon', at: [0, 0.84, 1.3] },
    visor: { bone: 'head', at: [0, 1.31, 0.22] },
  },
  lights: [{ socket: 'crucible', color: '#ffb02e', radius: 3, intensity: 0.9, steps: 4, flicker: 0.1 }],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
