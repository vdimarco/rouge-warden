// Sela Quickwick, the Lamplighter (BIBLE 4.2). No locked sheet: built from the BIBLE text, with the
// proportions of refs/heroes-1/sela-sheet.webp (not locked; the critic reviews the look against BIBLE).
// Slim and upright: a tall black stovepipe hat with a lit candle on top, grey hair, a cream scarf, a
// long crimson coat (base a shade under the BIBLE crimson, so the lit coat reads #a3242e) that flares at the hem, dark trousers and boots, and a brass lantern crossbow
// (wooden stock, brass bow across the front, a lantern hanging under the stock on a short chain).
// Rest pose = the bind pose of rig heroes-1#sela: arms hang, the crossbow lies along +Z from the chest
// joint (stock butt at the origin, bow at the tip); the clips carry it level at the hip. Units are tiles:
// proportions.height 1.45 is the head top under the hat; the hat brim sits at 1.5 and the candle flame
// at 2.0 (sheet: 169 px a tile).
const CRIMSON = '#8c1a24', CRIMSON_D = '#6e1820', BIBLE_COAT = '#a3242e', CREAM = '#f3dfb0', BRASS = '#b8862f', FLAME = '#ffd36b';
const IRON = '#2b2b33';
const BLACK = '#1d1b22', CLOTH = '#2a2a3a', SKIN = '#e8c4a8', HAIR = '#c8c8d0', WOOD = '#5a3a28', TEAL = '#2a5a5a';
export default {
  id: 'sela',
  rig: 'heroes-1#sela',
  ref: {
    // not locked: IoU is reported, not enforced
    file: '../heroes-1/sela-sheet.webp', locked: false, bg: '#6c7786', px: 3, pitch: 10, clip: 'idle',
    views: { front: [68, 86, 204, 374], threeQuarter: [309, 86, 173, 374], side: [545, 86, 162, 374], back: [747, 86, 207, 374] },
  },
  kind: 'hero', height: 1.45, displayHeight: 1.53,
  signature: BIBLE_COAT, // BIBLE main color (coat), the game-camera target without a locked sheet
  pivots: ['root'],
  materials: { cloth: 'cloth', skin: 'skin', hair: 'fur', metal: 'metal', wood: 'wood', glass: 'glass', wax: 'clay' },
  palette: ['#0b0e24', '#10131f', CRIMSON, CRIMSON_D, BIBLE_COAT, '#4b0f17', '#ab2d35', CREAM, '#817b6e', '#ffffd5', BRASS, '#624a1d', '#e0a846',
    BLACK, '#0f0f15', '#343238', CLOTH, '#161724', '#434252', SKIN, '#7b6c69', '#ffeccc', HAIR, '#6a6e81', '#f1f1f8',
    WOOD, '#302019', '#78543f', TEAL, FLAME, '#fff4d6', IRON, '#45454f', '#17171d', '#ffe7a0'],
  parts: [
    // legs: dark trousers, black boots
    { name: 'thighL', op: 'capsule', r: 0.055, h: 0.2, seg: 6, at: [0.08, 0.47, 0], bone: 'thighL', mirror: 'thighR:thighR', material: 'cloth', color: CLOTH },
    { name: 'shinL', op: 'capsule', r: 0.05, h: 0.2, seg: 6, at: [0.08, 0.2, 0], bone: 'shinL', mirror: 'shinR:shinR', material: 'cloth', color: BLACK },
    { name: 'bootL', op: 'roundBox', size: [0.09, 0.08, 0.17], r: 0.025, seg: 1, at: [0.08, 0.04, 0.03], bone: 'footL', mirror: 'bootR:footR', material: 'cloth', color: BLACK },
    // hips and coat body
    { name: 'hips', op: 'cylinder', r: 0.12, h: 0.12, seg: 8, at: [0, 0.62, 0], bone: 'spine', material: 'cloth', color: CRIMSON_D },
    { name: 'torso', op: 'lathe', seg: 10, profile: [[0, 0.6], [0.135, 0.62], [0.125, 0.82], [0.155, 1.0], [0.1, 1.07], [0, 1.08]], bone: 'chest', material: 'cloth', color: CRIMSON },
    { name: 'shirt', op: 'extrude', shape: [[-0.04, 0.12], [-0.05, -0.12], [0.05, -0.12], [0.04, 0.12]], depth: 0.02, at: [0, 0.86, 0.13], bone: 'chest', material: 'cloth', color: CLOTH },
    { name: 'belt', op: 'cylinder', r: 0.135, h: 0.035, seg: 8, at: [0, 0.7, 0], bone: 'chest', material: 'cloth', color: BLACK },
    // A rolled hood and a split back to the coat, visible from the
    // overhead camera when the lamplighter is walking up the lane.
    { name: 'hood', op: 'lathe', seg: 10, profile: [[0, -0.19], [0.13, -0.1], [0.175, 0.01], [0.14, 0.065], [0.095, 0.04], [0, -0.02]],
      at: [0, 1.02, -0.078], bone: 'chest', material: 'cloth', color: CRIMSON_D, bands: [{ y: [0.035, 0.065], color: CRIMSON }] },
    { name: 'scarf', op: 'torus', R: 0.099, r: 0.051, seg: 10, seg2: 5, at: [0, 1.08, 0.01], bone: 'neck', material: 'cloth', color: CREAM },
    { name: 'scarfEnd', op: 'roundBox', size: [0.07, 0.12, 0.04], r: 0.02, seg: 1, at: [0.03, 0.99, 0.12], rot: [10, 0, -8], bone: 'neck', material: 'cloth', color: CREAM },
    // long coat skirt: the back bell flares at the hem; the front flaps open over the trousers
    { name: 'coatBack', op: 'lathe', seg: 10, profile: [[0, 0.66], [0.14, 0.66], [0.17, 0.5], [0.21, 0.33], [0, 0.33]], bone: 'coatB', material: 'cloth', color: CRIMSON, bands: [{ y: [0.33, 0.36], color: CRIMSON_D }] },
    { name: 'tailL', op: 'extrude', shape: [[0.01, 0.17], [0.032, -0.18], [0.195, -0.15], [0.11, 0.17]], depth: 0.045, at: [0, 0.49, -0.185],
      rot: [24, 0, 0], bone: 'coatB', mirror: 'tailR:coatB', material: 'cloth', color: CRIMSON_D },
    { name: 'flapL', op: 'extrude', shape: [[0.02, 0.17], [0.03, -0.16], [0.17, -0.16], [0.13, 0.17]], depth: 0.025, at: [0, 0.49, 0.14], rot: [-8, 0, 0], bone: 'coatF', mirror: 'flapR:coatF', material: 'cloth', color: CRIMSON },
    // head: pale face, grey hair to the jaw
    { name: 'head', op: 'sphere', r: 0.115, level: 2, scale: [0.95, 1.1, 1], at: [0, 1.29, 0.01], bone: 'head', material: 'skin', color: SKIN },
    { name: 'hair', op: 'sphere', r: 0.125, level: 2, scale: [1.05, 0.95, 1], at: [0, 1.34, -0.05], bone: 'head', material: 'hair', color: HAIR },
    { name: 'lockL', op: 'roundBox', size: [0.05, 0.16, 0.08], r: 0.02, seg: 1, at: [0.1, 1.22, -0.02], bone: 'head', mirror: 'lockR:head', material: 'hair', color: HAIR },
    { name: 'eyeL', op: 'box', size: [0.025, 0.02, 0.01], at: [0.04, 1.3, 0.115], bone: 'head', mirror: 'eyeR:head', material: 'cloth', color: BLACK },
    // stovepipe hat with a lit candle (the hat bone springs and can fly off)
    { name: 'brim', op: 'cylinder', r: 0.196, h: 0.04, seg: 12, at: [0, 1.47, 0], bone: 'hat', material: 'cloth', color: BLACK },
    { name: 'crown', op: 'cylinder', r: 0.11, r2: 0.124, h: 0.34, seg: 10, at: [0, 1.65, 0], bone: 'hat', material: 'cloth', color: BLACK },
    { name: 'band', op: 'cylinder', r: 0.128, h: 0.068, seg: 10, at: [0, 1.51, 0], bone: 'hat', material: 'cloth', color: TEAL },
    // R1 fix (critic R1 CR-style 15): the flame is a lit teardrop of about 1.5 x 2.5 px at game size (it
    // was under 1 px and did not show)
    { name: 'candle', op: 'cylinder', r: 0.04, h: 0.1, seg: 6, at: [0, 1.87, 0], bone: 'hat', material: 'wax', color: CREAM },
    { name: 'flame', op: 'sphere', r: 0.045, level: 1, scale: [1, 1.6, 1], at: [0, 1.98, 0], bone: 'hat', material: 'glass', color: FLAME, emissive: 1 },
    { name: 'flameCore', op: 'sphere', r: 0.022, level: 0, scale: [1, 1.5, 1], at: [0, 1.965, 0.03], bone: 'hat', material: 'glass', color: '#fff4d6', emissive: 1 },
    // arms: crimson sleeves, dark gloves
    { name: 'upperArmL', op: 'capsule', r: 0.05, h: 0.18, seg: 6, at: [0.18, 0.93, 0], bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'cloth', color: CRIMSON },
    { name: 'foreArmL', op: 'capsule', r: 0.045, h: 0.16, seg: 6, at: [0.18, 0.69, 0], bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'cloth', color: CRIMSON },
    { name: 'handL', op: 'sphere', r: 0.042, level: 1, at: [0.18, 0.55, 0], bone: 'handL', mirror: 'handR:handR', material: 'cloth', color: TEAL },
    // lantern crossbow: stock along +Z from the chest joint, brass bow across the tip, a string
    { name: 'stock', op: 'roundBox', size: [0.05, 0.06, 0.55], r: 0.015, seg: 1, at: [0, 0.84, 0.275], bone: 'weapon', material: 'wood', color: WOOD },
    { name: 'bow', op: 'sweep', shape: [[-0.016, -0.016], [0.016, -0.016], [0.016, 0.016], [-0.016, 0.016]], path: [[-0.4, 0, -0.1], [-0.2, 0, -0.01], [0, 0, 0.02], [0.2, 0, -0.01], [0.4, 0, -0.1]], at: [0, 0.86, 0.5], bone: 'weapon', material: 'metal', color: BRASS },
    { name: 'string', op: 'box', size: [0.78, 0.01, 0.01], at: [0, 0.86, 0.4], bone: 'weapon', material: 'cloth', color: CREAM },
    { name: 'bolt', op: 'cone', r: 0.02, h: 0.12, seg: 4, at: [0, 0.885, 0.6], rot: [90, 0, 0], bone: 'weapon', material: 'metal', color: BRASS },
    // the lantern swings on its own bone under the stock
    { name: 'chain', op: 'cylinder', r: 0.008, h: 0.15, seg: 4, at: [0, 0.73, 0.3], bone: 'lantern', material: 'metal', color: BRASS },
    // a hard lantern: a lit glass box of about 2 x 3 px in a dark iron cage (four posts), brass cap and foot
    { name: 'lanternCap', op: 'cone', r: 0.09, h: 0.06, seg: 4, at: [0, 0.69, 0.3], rot: [0, 45, 0], bone: 'lantern', material: 'metal', color: BRASS },
    { name: 'lanternGlass', op: 'box', size: [0.13, 0.17, 0.13], at: [0, 0.58, 0.3], bone: 'lantern', material: 'glass', color: FLAME, emissive: 1 },
    { name: 'postA', op: 'box', size: [0.03, 0.19, 0.03], at: [0.07, 0.58, 0.37], bone: 'lantern', mirror: 'postB:lantern', material: 'metal', color: IRON },
    { name: 'postC', op: 'box', size: [0.03, 0.19, 0.03], at: [0.07, 0.58, 0.23], bone: 'lantern', mirror: 'postD:lantern', material: 'metal', color: IRON },
    { name: 'lanternFrame', op: 'box', size: [0.17, 0.03, 0.17], at: [0, 0.485, 0.3], bone: 'lantern', material: 'metal', color: BRASS },
  ],
  sockets: {
    candle: { bone: 'hat', at: [0, 1.99, 0] },
    boltTip: { bone: 'weapon', at: [0, 0.885, 0.66] },
    lantern: { bone: 'lantern', at: [0, 0.58, 0.3] },
  },
  // the candle is the personal light (BIBLE 4.2). The lantern is an emissive prop; a second light here
  // lit the coat off the palette in the model viewer (fit 88%), so its small pool is a GI request.
  lights: [{ socket: 'candle', color: '#ffd36b', radius: 3, intensity: 0.7, steps: 3 }],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
