// Brannoc, the Kilnwarden (BIBLE 4.1), from refs/locked/heroes-1/brannoc-sheet.webp (four views).
// Wide, short dwarf: barrel chest, stubby legs, a big banded clay kiln on his back with a glowing mouth,
// a short chimney with a glow dot, and a huge iron coal shovel. Body from the E4 proof
// (games/hollow-crown/tools/model/proof/brannoc.js), split per bone so every joint bends cleanly.
// Rest pose = the bind pose of rig heroes-1#brannoc: arms hanging, legs straight, the weapon bone
// pointing forward (+Z) from the chest joint; clips put the shovel at port arms.
// The sheet holds the shovel differently in each view, so the compare paints it out of the sheet
// (`ignore`) and leaves the shovel parts out (`hide`), as the E4 proof did.
// Units are tiles at rest (proportions.height 1.35).
const SHAFT = '#8a5a3a', IRON = '#2b2b33';
export default {
  id: 'brannoc',
  rig: 'heroes-1#brannoc',
  ref: {
    file: 'heroes-1/brannoc-sheet.webp', bg: '#7b828d', px: 3, pitch: 10,
    views: { front: [45, 170, 205, 235], threeQuarter: [265, 170, 235, 235], side: [530, 170, 200, 220], back: [765, 170, 225, 220] },
    yaw: { front: -10, threeQuarter: -40, side: 65, back: 185 },
    ignore: [[50, 176, 72, 60], [270, 190, 75, 72], [455, 365, 15, 30], [536, 184, 62, 38], [712, 352, 15, 30], [915, 266, 72, 70]],
    hide: ['shaft', 'blade', 'ferrule'],
  },
  kind: 'hero', height: 1.35, displayHeight: 1.4,
  pivots: ['root', 'spine', 'neck'],
  materials: { clay: 'clay', brass: 'metal', glow: 'lava', skin: 'skin', hair: 'fur', cloth: 'cloth', leather: 'cloth', boot: 'cloth', iron: 'metal', wood: 'wood' },
  palette: ['#0b0e24', '#2b1d1a', '#5a2e22', '#9c4a2f', '#c8703f', '#e8a15a', '#ffd27a', '#ff8a2a', '#b8862f', '#4a4f57',
    '#8a5a3a', '#3a2a20', '#764634', '#2f5a5a', '#3d818c', '#d39a72', '#a8644a', '#431d1e', IRON],
  parts: [
    // legs: thigh and shin per side, boots on the feet
    { name: 'thighL', op: 'cylinder', r: 0.115, h: 0.24, seg: 7, at: [0.13, 0.32, 0], bone: 'thighL', mirror: 'thighR:thighR', material: 'cloth', color: '#2b1d1a' },
    { name: 'shinL', op: 'cylinder', r: 0.105, h: 0.16, seg: 7, at: [0.135, 0.15, 0.01], bone: 'shinL', mirror: 'shinR:shinR', material: 'cloth', color: '#2b1d1a' },
    { name: 'bootL', op: 'roundBox', size: [0.22, 0.17, 0.32], r: 0.05, seg: 1, at: [0.14, 0.085, 0.03], bone: 'footL', mirror: 'bootR:footR', material: 'boot', color: '#3a2a20',
      bands: [{ y: [0.03, 0.085], color: '#2b1d1a' }] },
    // barrel chest: leather vest over a teal shirt, belt with a brass buckle
    { name: 'torso', op: 'lathe', seg: 10, profile: [[0.3, 0.3], [0.38, 0.42], [0.42, 0.62], [0.4, 0.8], [0.3, 0.92], [0, 0.94]], bone: 'chest', material: 'leather', color: '#5a2e22',
      scale: [1.15, 1, 0.98],
      bands: [{ y: [0.3, 0.42], color: '#2f5a5a', material: 'cloth' }, { y: [0.42, 0.5], color: '#2b1d1a' }] },
    { name: 'buckle', op: 'box', size: [0.12, 0.08, 0.04], at: [0, 0.46, 0.4], bone: 'chest', material: 'brass', color: '#b8862f' },
    // arms: teal sleeve, leather bracer, big fist
    { name: 'upperArmL', op: 'capsule', r: 0.12, h: 0.16, seg: 8, at: [0.4, 0.76, 0], bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'cloth', color: '#2f5a5a' },
    { name: 'foreArmL', op: 'cylinder', r: 0.11, r2: 0.12, h: 0.2, seg: 7, at: [0.44, 0.56, 0.02], bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'leather', color: '#764634' },
    { name: 'fistL', op: 'sphere', r: 0.11, level: 1, at: [0.44, 0.41, 0.03], bone: 'handL', mirror: 'fistR:handR', material: 'skin', color: '#d39a72' },
    // head: big (chibi), sunk into the shoulders, with a big dark beard down to the belly
    { name: 'head', op: 'sphere', r: 0.194, level: 1, at: [0, 1.088, 0.149], bone: 'head', material: 'skin', color: '#d39a72' },
    { name: 'hair', op: 'sphere', r: 0.22, level: 1, scale: [1.05, 0.6, 1], at: [0, 1.22, 0.08], bone: 'head', material: 'hair', color: '#2b1d1a' },
    { name: 'beard', op: 'sphere', r: 0.2, level: 1, scale: [1.05, 0.95, 0.7], at: [0, 0.85, 0.246], bone: 'head', material: 'hair', color: '#2b1d1a' },
    { name: 'nose', op: 'sphere', r: 0.044, level: 0, at: [0, 1.053, 0.342], bone: 'head', material: 'skin', color: '#a8644a' },
    // the kiln: upright clay barrel with brass hoops, a chimney with a glow dot and a glowing mouth facing back
    { name: 'kiln', op: 'lathe', seg: 12, profile: [[0.3, 0.32], [0.42, 0.46], [0.48, 0.7], [0.48, 0.96], [0.42, 1.2], [0.3, 1.38], [0, 1.42]], at: [0, -0.04, -0.3], scale: [0.95, 0.95, 1.12], bone: 'kiln',
      material: 'clay', color: '#431d1e',
      paint: { pattern: 'stripes', colors: ['#431d1e', '#2b1d1a'], scale: 0.12, round: true, radius: 0.5 },
      bands: [{ y: [0.66, 0.73], color: '#b8862f', material: 'brass' }, { y: [1.04, 1.11], color: '#b8862f', material: 'brass' }] },
    { name: 'chimney', op: 'cylinder', r: 0.09, r2: 0.1, h: 0.2, seg: 7, at: [0, 1.385, -0.3], bone: 'kiln', material: 'clay', color: '#9c4a2f' },
    { name: 'chimneyCap', op: 'torus', R: 0.1, r: 0.035, seg: 8, seg2: 4, at: [0, 1.48, -0.3], bone: 'kiln', material: 'brass', color: '#b8862f' },
    { name: 'chimneyGlow', op: 'box', size: [0.08, 0.04, 0.08], at: [0, 1.48, -0.3], bone: 'kiln', material: 'glow', color: '#ffd27a', emissive: 1 },
    { name: 'mouth', op: 'box', size: [0.14, 0.14, 0.06], at: [0, 0.72, -0.838], bone: 'kiln', material: 'glow', color: '#ff8a2a', emissive: 1 },
    { name: 'mouthRim', op: 'box', size: [0.2, 0.2, 0.04], at: [0, 0.72, -0.816], bone: 'kiln', material: 'brass', color: '#2b1d1a' },
    // the coal shovel on the weapon bone (origin at the chest joint, pointing +Z); grips at 0.2 and 0.72.
    // R1 fix: shaft 0 to 1.0 and blade 1.0 to 1.4 (was -0.45 to 1.94), so the shovel stays inside the
    // 24 px game height when a clip points it at the camera (critic R1 CR-style 10).
    { name: 'shaft', op: 'cylinder', r: 0.036, h: 1.04, seg: 6, at: [0, 0.62, 0.5], rot: [90, 0, 0], bone: 'weapon', material: 'wood', color: SHAFT },
    { name: 'ferrule', op: 'cylinder', r: 0.05, h: 0.08, seg: 6, at: [0, 0.62, 0.99], rot: [90, 0, 0], bone: 'weapon', material: 'iron', color: '#4a4f57' },
    { name: 'blade', op: 'extrude', shape: [[-0.16, 0], [0.16, 0], [0.18, 0.21], [0.1, 0.35], [0, 0.4], [-0.1, 0.35], [-0.18, 0.21]], depth: 0.05, at: [0, 0.62, 1.0], rot: [90, 0, 0], bone: 'weapon', material: 'iron', color: IRON },
  ],
  sockets: {
    kilnMouth: { bone: 'kiln', at: [0, 0.72, -0.88] },
    chimney: { bone: 'kiln', at: [0, 1.52, -0.3] },
    bladeTip: { bone: 'weapon', at: [0, 0.62, 1.4] },
  },
  lights: [{ socket: 'kilnMouth', color: '#ff8a2a', radius: 3.5, intensity: 1, steps: 4, flicker: 0.1 }],
  emitters: [{ socket: 'chimney', fx: 'smokeSquare', rate: 2 }],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
