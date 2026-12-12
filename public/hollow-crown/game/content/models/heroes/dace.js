// Dace Kettleback, the Boiler Gunner (BIBLE 4.14). No sheet: built from the BIBLE text (R6, P6A).
// A lean gunner bent under a riveted copper boiler on his back, with a short chimney puffing steam, a grey
// oilskin coat, a rust-red scarf, a round leather cap with welding goggles, and a stubby iron cannon
// held at the hip, its muzzle glowing with hot steam (his personal light). Silhouette: a tall round
// tank with a pipe behind the head, a thick barrel forward (Sela carries a slim crossbow under a tall hat).
// Rest pose = the bind pose of rig heroes-3#dace (Sela's joints): arms hang, the weapon bone lies along
// +Z from the chest joint (0, 0.84, 0). The muzzle rides the weapon bone too. Units are tiles
// (proportions.height 1.45).
const OIL = '#6a6870', OIL_D = '#48464c', OIL_L = '#8a8890', RUST = '#9c4a2f', RUST_D = '#6a2a1c', COPPER = '#b8762f', COPPER_D = '#7a4a20';
const IRON = '#2b2b33', IRON_L = '#4a4a54', LEATHER = '#5a3a28', SKIN = '#d8a888', BRASS = '#b8862f', STEAM = '#ffd080';
export default {
  id: 'dace',
  rig: 'heroes-3#dace',
  ref: null,
  kind: 'hero', height: 1.45, displayHeight: 1.63,
  signature: COPPER, // the boiler on his back
  pivots: ['root', 'spine', 'neck', 'hat', 'lantern'],
  materials: { cloth: 'cloth', leather: 'cloth', skin: 'skin', metal: 'metal', glow: 'lava' },
  palette: ['#0b0e24', OIL, OIL_D, OIL_L, RUST, RUST_D, COPPER, COPPER_D, '#e0a060', IRON, IRON_L, LEATHER, '#3a2418', SKIN, '#a87868',
    BRASS, '#e0b050', STEAM, '#fff1c9'],
  parts: [
    // legs: long, in dark trousers, high boots
    { name: 'thighL', op: 'capsule', r: 0.065, h: 0.22, seg: 6, at: [0.08, 0.47, 0], bone: 'thighL', mirror: 'thighR:thighR', material: 'cloth', color: OIL_D },
    { name: 'shinL', op: 'capsule', r: 0.06, h: 0.2, seg: 6, at: [0.08, 0.18, 0], bone: 'shinL', mirror: 'shinR:shinR', material: 'leather', color: LEATHER },
    { name: 'bootL', op: 'roundBox', size: [0.12, 0.09, 0.24], r: 0.03, seg: 1, at: [0.08, 0.045, 0.04], bone: 'footL', mirror: 'bootR:footR', material: 'leather', color: '#3a2418' },
    // body: an oilskin coat to the knees, front and back flaps on the coat bones
    { name: 'torso', op: 'lathe', seg: 10, profile: [[0, 0.6], [0.18, 0.62], [0.2, 0.8], [0.21, 0.98], [0.15, 1.08], [0, 1.1]], bone: 'chest', material: 'cloth', color: OIL },
    { name: 'coatF', op: 'extrude', shape: [[-0.17, 0.1], [-0.2, -0.3], [0.2, -0.3], [0.17, 0.1]], depth: 0.03, at: [0, 0.54, 0.13], rot: [-6, 0, 0], bone: 'coatF', material: 'cloth', color: OIL },
    { name: 'coatB', op: 'extrude', shape: [[-0.18, 0.1], [-0.22, -0.32], [0.22, -0.32], [0.18, 0.1]], depth: 0.03, at: [0, 0.54, -0.14], rot: [8, 0, 0], bone: 'coatB', material: 'cloth', color: OIL_D },
    { name: 'scarf', op: 'torus', R: 0.12, r: 0.05, seg: 10, seg2: 5, at: [0, 1.08, 0.02], bone: 'chest', material: 'cloth', color: RUST },
    // arms: oilskin sleeves, leather gloves
    { name: 'upperArmL', op: 'capsule', r: 0.055, h: 0.18, seg: 6, at: [0.19, 0.94, 0], bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'cloth', color: OIL_L },
    { name: 'foreArmL', op: 'capsule', r: 0.05, h: 0.16, seg: 6, at: [0.19, 0.69, 0.01], bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'cloth', color: OIL },
    { name: 'gloveL', op: 'sphere', r: 0.055, level: 1, at: [0.19, 0.56, 0.02], bone: 'handL', mirror: 'gloveR:handR', material: 'leather', color: LEATHER },
    // head: a round leather cap, goggles up on the brow, a stubbled face
    { name: 'head', op: 'sphere', r: 0.13, level: 2, at: [0, 1.22, 0.03], bone: 'head', material: 'skin', color: SKIN },
    { name: 'cap', op: 'sphere', r: 0.14, level: 1, scale: [1, 0.7, 1], at: [0, 1.31, 0.0], bone: 'head', material: 'leather', color: LEATHER },
    { name: 'gogglesL', op: 'cylinder', r: 0.045, h: 0.035, seg: 8, at: [0.055, 1.31, 0.13], rot: [70, 0, 0], bone: 'head', mirror: 'gogglesR:head', material: 'metal', color: BRASS },
    { name: 'eyeL', op: 'box', size: [0.025, 0.02, 0.01], at: [0.05, 1.21, 0.155], bone: 'head', mirror: 'eyeR:head', material: 'cloth', color: IRON },
    // the boiler: a riveted copper tank with iron bands, a chimney behind the head, a pressure dial
    { name: 'boiler', op: 'cylinder', r: 0.2, h: 0.56, seg: 10, at: [0, 1.0, -0.3], bone: 'chest', material: 'metal', color: COPPER,
      bands: [{ y: [0.18, 0.22], color: IRON_L }, { y: [-0.2, -0.16], color: IRON_L }] },
    { name: 'boilerTop', op: 'sphere', r: 0.2, level: 1, scale: [1, 0.45, 1], at: [0, 1.28, -0.3], bone: 'chest', material: 'metal', color: COPPER_D },
    { name: 'chimney', op: 'cylinder', r: 0.05, r2: 0.065, h: 0.3, seg: 6, at: [0.1, 1.48, -0.36], bone: 'chest', material: 'metal', color: IRON },
    { name: 'dial', op: 'cylinder', r: 0.05, h: 0.02, seg: 8, at: [-0.15, 1.1, -0.18], rot: [0, 0, 90], bone: 'chest', material: 'metal', color: BRASS },
    { name: 'pipe', op: 'capsule', r: 0.025, h: 0.4, seg: 5, at: [-0.16, 0.88, 0.0], rot: [60, 0, 0], bone: 'chest', material: 'metal', color: COPPER_D },
    // the kettle cannon: a thick iron barrel along +Z, a copper breech, a brass muzzle ring, glowing steam
    { name: 'breech', op: 'sphere', r: 0.11, level: 1, scale: [1, 1, 1.2], at: [0, 0.84, 0.08], bone: 'weapon', material: 'metal', color: COPPER },
    { name: 'barrel', op: 'cylinder', r: 0.075, r2: 0.085, h: 0.46, seg: 8, at: [0, 0.84, 0.3], rot: [90, 0, 0], bone: 'weapon', material: 'metal', color: IRON,
      bands: [{ y: [-0.05, 0.0], color: IRON_L }] },
    { name: 'muzzleRing', op: 'torus', R: 0.09, r: 0.025, seg: 10, seg2: 4, at: [0, 0.84, 0.53], rot: [90, 0, 0], bone: 'weapon', material: 'metal', color: BRASS },
    { name: 'steam', op: 'sphere', r: 0.055, level: 1, at: [0, 0.84, 0.56], bone: 'weapon', material: 'glow', color: STEAM, emissive: 1 },
  ],
  sockets: {
    muzzle: { bone: 'weapon', at: [0, 0.84, 0.6] },
    chimney: { bone: 'chest', at: [0.1, 1.64, -0.36] },
  },
  lights: [{ socket: 'muzzle', color: '#ffd080', radius: 2, intensity: 0.75, steps: 3, flicker: 0.12 }],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
