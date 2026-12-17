// Pell Sootstep, the Flue Runner (BIBLE 4.8). No sheet: built from the BIBLE text (R5, P5A).
// A short, wiry chimney sweep: a soot-black coat and trousers, an ember-red neckerchief, a flat cap with
// brass goggles, a lumpy soot sack on the back, and a long flue brush on a pole whose bristle head
// hides a live coal (his personal light). The cap, the sack and the brush make a silhouette no other
// hero has: low and round on top, a bump behind, a long pole forward.
// Rest pose = the bind pose of rig heroes-3#pell (Brannoc's joints, heroes-3.json): arms hang, the
// weapon bone points forward (+Z) from the chest joint (0, 0.62, 0); grips at 0.2 and 0.72. The sack
// rides the `kiln` joint (0, 0.74, -0.28). Units are tiles (proportions.height 1.35).
const SOOT = '#2a2630', SOOT_D = '#1a171f', SOOT_L = '#433d4a', RED = '#c8402a', RED_D = '#8a2a20', BRASS = '#b8862f';
const SKIN = '#d8a888', ASH = '#8a8690', SACK = '#5d5650', ROPE = '#a8865a', WOOD = '#6a4a30', BRISTLE = '#262126', COAL = '#ff6a3a';
export default {
  id: 'pell',
  rig: 'heroes-3#pell',
  ref: null, // no reference sheet (the model checks report height, light and signature only)
  kind: 'hero', height: 1.35, displayHeight: 1.6,
  signature: RED, // the BIBLE accent the eye finds first: the neckerchief over the soot
  pivots: ['root', 'spine', 'neck'],
  materials: { cloth: 'cloth', skin: 'skin', metal: 'metal', wood: 'wood', fur: 'fur', glow: 'lava' },
  palette: ['#0b0e24', SOOT, SOOT_D, SOOT_L, '#56505e', RED, RED_D, '#e8603a', BRASS, '#624a1d', '#e0a846', SKIN, '#a8786a', '#f3cdb0',
    ASH, '#b4b0b8', SACK, '#3e3834', '#7a726a', ROPE, WOOD, '#3a2a20', BRISTLE, COAL, '#ffd27a'],
  parts: [
    // legs: thin soot trousers, black boots
    { name: 'thighL', op: 'capsule', r: 0.075, h: 0.12, seg: 6, at: [0.12, 0.31, 0], bone: 'thighL', mirror: 'thighR:thighR', material: 'cloth', color: SOOT },
    { name: 'shinL', op: 'capsule', r: 0.07, h: 0.1, seg: 6, at: [0.125, 0.14, 0.01], bone: 'shinL', mirror: 'shinR:shinR', material: 'cloth', color: SOOT_D },
    { name: 'bootL', op: 'roundBox', size: [0.15, 0.1, 0.26], r: 0.04, seg: 1, at: [0.13, 0.05, 0.04], bone: 'footL', mirror: 'bootR:footR', material: 'cloth', color: SOOT_D },
    // body: a short coat with tails, a belt with a brass buckle
    { name: 'coat', op: 'lathe', seg: 10, profile: [[0, 0.3], [0.24, 0.32], [0.26, 0.46], [0.27, 0.66], [0.25, 0.84], [0.17, 0.92], [0, 0.93]], bone: 'chest', material: 'cloth', color: SOOT,
      bands: [{ y: [0.32, 0.36], color: SOOT_L }] },
    { name: 'belt', op: 'cylinder', r: 0.265, h: 0.05, seg: 10, at: [0, 0.5, 0], bone: 'chest', material: 'cloth', color: SOOT_D },
    { name: 'buckle', op: 'box', size: [0.08, 0.06, 0.03], at: [0, 0.5, 0.265], bone: 'chest', material: 'metal', color: BRASS },
    { name: 'kerchief', op: 'torus', R: 0.14, r: 0.055, seg: 10, seg2: 5, at: [0, 0.9, 0.02], bone: 'chest', material: 'cloth', color: RED },
    { name: 'kerchiefTip', op: 'cone', r: 0.08, h: 0.14, seg: 4, at: [0, 0.81, 0.15], rot: [180, 0, 0], bone: 'chest', material: 'cloth', color: RED_D },
    // arms: soot sleeves rolled to red cuffs, bare forearms smudged ash
    { name: 'upperArmL', op: 'capsule', r: 0.075, h: 0.12, seg: 6, at: [0.31, 0.77, 0], bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'cloth', color: SOOT },
    { name: 'cuffL', op: 'torus', R: 0.075, r: 0.025, seg: 8, seg2: 4, at: [0.31, 0.65, 0], bone: 'foreArmL', mirror: 'cuffR:foreArmR', material: 'cloth', color: RED },
    { name: 'foreArmL', op: 'capsule', r: 0.06, h: 0.11, seg: 6, at: [0.31, 0.54, 0.01], bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'skin', color: ASH },
    { name: 'fistL', op: 'sphere', r: 0.07, level: 1, at: [0.31, 0.42, 0.02], bone: 'handL', mirror: 'fistR:handR', material: 'cloth', color: SOOT_D },
    // head: a soot-smudged face, a flat cap with a short peak, brass goggles on the brow
    { name: 'head', op: 'sphere', r: 0.17, level: 2, scale: [1, 1.02, 0.98], at: [0, 1.1, 0.05], bone: 'head', material: 'skin', color: SKIN },
    { name: 'smudge', op: 'sphere', r: 0.1, level: 1, scale: [1.2, 0.55, 0.6], at: [0, 1.03, 0.16], bone: 'head', material: 'skin', color: ASH },
    { name: 'cap', op: 'cylinder', r: 0.2, r2: 0.18, h: 0.09, seg: 10, at: [0, 1.25, 0.02], bone: 'head', material: 'cloth', color: SOOT_L },
    { name: 'peak', op: 'roundBox', size: [0.26, 0.03, 0.14], r: 0.01, seg: 1, at: [0, 1.21, 0.2], bone: 'head', material: 'cloth', color: SOOT_D },
    { name: 'goggleL', op: 'cylinder', r: 0.05, h: 0.04, seg: 8, at: [0.07, 1.17, 0.18], rot: [90, 0, 0], bone: 'head', mirror: 'goggleR:head', material: 'metal', color: BRASS },
    { name: 'eyeL', op: 'box', size: [0.03, 0.025, 0.01], at: [0.06, 1.09, 0.205], bone: 'head', mirror: 'eyeR:head', material: 'cloth', color: SOOT_D },
    // the soot sack on the back, tied with rope
    { name: 'sack', op: 'sphere', r: 0.24, level: 2, scale: [1.05, 1.2, 0.85], at: [0, 0.8, -0.3], bone: 'kiln', material: 'fur', color: SACK,
      paint: { pattern: 'noise', colors: [SACK, '#3e3834'], scale: 0.1, threshold: 0.45 } },
    { name: 'sackTie', op: 'torus', R: 0.07, r: 0.03, seg: 8, seg2: 4, at: [0, 1.08, -0.3], bone: 'kiln', material: 'cloth', color: ROPE },
    { name: 'strap', op: 'box', size: [0.06, 0.5, 0.03], at: [0.12, 0.72, 0.2], rot: [0, 0, 25], bone: 'chest', material: 'cloth', color: ROPE },
    // the flue brush: a pole on the weapon bone, a round bristle head with the coal inside
    { name: 'pole', op: 'cylinder', r: 0.028, h: 0.84, seg: 6, at: [0, 0.62, 0.4], rot: [90, 0, 0], bone: 'weapon', material: 'wood', color: WOOD },
    { name: 'ferrule', op: 'cylinder', r: 0.045, h: 0.07, seg: 6, at: [0, 0.62, 0.83], rot: [90, 0, 0], bone: 'weapon', material: 'metal', color: BRASS },
    { name: 'brush', op: 'sphere', r: 0.17, level: 1, scale: [1, 1, 0.8], at: [0, 0.62, 0.99], bone: 'weapon', material: 'fur', color: BRISTLE },
    { name: 'coal', op: 'sphere', r: 0.06, level: 1, at: [0, 0.62, 1.12], bone: 'weapon', material: 'glow', color: COAL, emissive: 1 },
  ],
  sockets: {
    coal: { bone: 'weapon', at: [0, 0.62, 1.14] },
    sack: { bone: 'kiln', at: [0, 1.1, -0.3] },
  },
  lights: [{ socket: 'coal', color: '#ff6a3a', radius: 2, intensity: 0.8, steps: 3, flicker: 0.12 }],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
