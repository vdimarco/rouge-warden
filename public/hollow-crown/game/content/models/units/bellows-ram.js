// Bellows Ram, the Emberhold siege creep (BIBLE 5), from refs/locked/units/bellows-ram-sheet.webp.
// A round clay kiln on four stub legs with a glowing fire mouth in front and a brick chimney on top;
// a small hooded stoker walks behind it working a bellows. Rig units#bellows-ram (stand-in layout).
// The sheet shows smoke over the chimney and a fire blast in view 2: the compare paints them out.
// Empowered (BIBLE 5): twin chimneys.
import { limb } from './parts.js';
// the dome is a deep red that the studio light lifts to the sheet's clay
const INK = '#290f1c', CLAY = '#642426', CLAY_D = '#481d25', CLAY_L = '#913f30', BRICK = CLAY_L, BRICK_D = CLAY_D, DOME = '#400a14';
const FIRE = '#ffd27a', FIRE_D = '#e5a93d', HOOD = '#383a53', HOOD_D = '#2c2238', WOOD = CLAY, SOOT = '#3b3440';
const chimney = (name, x, z, bone) => [
  { name, op: 'cylinder', r: 0.13, h: 0.15, seg: 8, at: [x, 0.81, z], bone, material: 'brick', color: BRICK,
    bands: [{ y: [0.775, 0.79], color: BRICK_D }, { y: [0.83, 0.845], color: BRICK_D }] },
  { name: name + 'Cap', op: 'cylinder', r: 0.125, h: 0.04, seg: 8, at: [x, 0.9, z], bone: bone === 'neck' ? 'head' : bone, material: 'brick', color: CLAY },
  { name: name + 'Soot', op: 'cylinder', r: 0.08, h: 0.01, seg: 8, at: [x, 0.925, z], bone: bone === 'neck' ? 'head' : bone, material: 'clay', color: SOOT },
];
export default {
  id: 'bellows-ram',
  rig: 'units#bellows-ram',
  ref: {
    file: 'units/bellows-ram-sheet.webp', bg: '#6a7381', px: 3, pitch: 10, tol: 80,
    views: { front: [45, 200, 165, 235], threeQuarter: [280, 200, 210, 235], side: [540, 200, 230, 235], back: [815, 200, 160, 245] },
    yaw: { front: 0, threeQuarter: -30, side: -60, back: 170 },
    pose: { 'stoker.spine': [0, 0, 0], 'stoker.root': [10, 0, 0], 'stoker.armL': [-80, 0, 0], 'stoker.legR': [0, 0, 0], 'stoker.armR': [40, 0, 0], 'stoker.legL': [45, 0, 0], bellows: [-20, 0, 0] },
    ignore: [[200, 280, 105, 100]],
  },
  kind: 'creep', height: 1, displayHeight: 1.4,
  pivots: ['root', 'spine', 'smoke', 'weapon'],
  // the stoker is its own little figure behind the kiln, not joined to it
  floating: ['stoker.root'],
  materials: { clay: 'clay', brick: 'brick', fire: 'lava', cloth: 'cloth', wood: 'wood', skin: 'skin' },
  palette: [INK, CLAY_D, CLAY, CLAY_L, DOME, FIRE, FIRE_D, HOOD, HOOD_D, SOOT],
  parts: [
    // the kiln on the chest (the spine is a pure pivot: the kiln is one stiff pot)
    { name: 'belly', op: 'lathe', seg: 11, profile: [[0.12, 0.13], [0.26, 0.17], [0.33, 0.28], [0.35, 0.42], [0.35, 0.44], [0, 0.44]], bone: 'chest', material: 'clay', color: CLAY,
      paint: { pattern: 'noise', colors: [CLAY, CLAY_D], scale: 0.1, threshold: 0.35 } },
    { name: 'dome', op: 'lathe', seg: 11, profile: [[0.35, 0.43], [0.33, 0.56], [0.26, 0.66], [0.16, 0.72], [0, 0.73]], bone: 'chest', material: 'clay', color: DOME },
    { name: 'collar', op: 'cylinder', r: 0.21, r2: 0.2, h: 0.05, seg: 10, at: [0, 0.73, 0], bone: 'chest', material: 'clay', color: CLAY },
    // the fire mouth in front: a raised rim around a glowing hole
    { name: 'mouthRim', op: 'torus', R: 0.11, r: 0.035, seg: 10, seg2: 4, at: [0, 0.4, 0.33], rot: [90, 0, 0], bone: 'chest', material: 'clay', color: CLAY_D },
    { name: 'mouth', op: 'cylinder', r: 0.1, h: 0.04, seg: 10, at: [0, 0.4, 0.33], rot: [90, 0, 0], bone: 'chest', material: 'fire', color: FIRE, emissive: 1 },
    // stub legs (front on the arm chain, hind on the leg chain)
    { name: 'legFL', op: 'capsule', r: 0.075, h: 0.07, seg: 8, at: [0.2, 0.16, 0.26], bone: 'upperArmL', mirror: 'legFR:upperArmR', material: 'clay', color: CLAY_D },
    { name: 'shinFL', op: 'capsule', r: 0.07, h: 0.04, seg: 8, at: [0.2, 0.08, 0.26], bone: 'foreArmL', mirror: 'shinFR:foreArmR', material: 'clay', color: CLAY },
    { name: 'footFL', op: 'box', size: [0.13, 0.06, 0.15], at: [0.2, 0.03, 0.28], bone: 'handL', mirror: 'footFR:handR', material: 'clay', color: CLAY_D },
    { name: 'legHL', op: 'capsule', r: 0.075, h: 0.07, seg: 8, at: [0.18, 0.16, -0.29], bone: 'thighL', mirror: 'legHR:thighR', material: 'clay', color: CLAY_D },
    { name: 'shinHL', op: 'capsule', r: 0.07, h: 0.04, seg: 8, at: [0.19, 0.08, -0.29], bone: 'shinL', mirror: 'shinHR:shinR', material: 'clay', color: CLAY },
    { name: 'footHL', op: 'box', size: [0.13, 0.06, 0.15], at: [0.19, 0.03, -0.27], bone: 'footL', mirror: 'footHR:footR', material: 'clay', color: CLAY_D },
    // the brick chimney (neck) with its cap (head)
    ...chimney('chimney', 0, 0.02, 'neck'),
    // a clay boss over the mouth, fixed to the kiln; the weapon bone (the push point) is a pure pivot,
    // because its pivot sits 0.3 below the boss and the attack key swung the boss 2.2 px off the kiln
    // (R1 CR-motion 9)
    { name: 'brow', op: 'box', size: [0.18, 0.04, 0.06], at: [0, 0.53, 0.31], rot: [-20, 0, 0], bone: 'chest', material: 'clay', color: CLAY_D },
    // the stoker: a small hooded figure behind the kiln, working the bellows
    { name: 'stokerBody', op: 'lathe', seg: 8, profile: [[0.07, 0.15], [0.08, 0.22], [0.07, 0.3], [0.04, 0.34], [0, 0.35]], at: [0, 0, -0.6], bone: 'stoker.spine', material: 'cloth', color: HOOD },
    { name: 'stokerHips', op: 'sphere', r: 0.06, level: 1, scale: [1.1, 0.8, 1], at: [0, 0.19, -0.6], bone: 'stoker.root', material: 'cloth', color: HOOD_D },
    { name: 'stokerHood', op: 'sphere', r: 0.125, level: 1, scale: [1, 1.1, 1], at: [0, 0.38, -0.6], bone: 'stoker.head', material: 'cloth', color: HOOD_D },
    limb('stokerArmL', [0.065, 0.33, -0.6], [0.06, 0.28, -0.49], 0.03, { bone: 'stoker.armL', mirror: 'stokerArmR:stoker.armR', material: 'cloth', color: HOOD }),
    { name: 'stokerLegL', op: 'capsule', r: 0.028, h: 0.1, seg: 5, at: [0.035, 0.08, -0.6], bone: 'stoker.legL', mirror: 'stokerLegR:stoker.legR', material: 'cloth', color: HOOD_D },
    { name: 'bellows', op: 'box', size: [0.16, 0.12, 0.06], at: [0, 0.28, -0.47], bone: 'bellows', material: 'wood', color: WOOD },
    limb('nozzle', [0, 0.28, -0.47], [0, 0.28, -0.33], 0.025, { bone: 'bellows', material: 'wood', color: CLAY_D }),
  ],
  sockets: {
    mouth: { bone: 'chest', at: [0, 0.4, 0.37] },
    chimney: { bone: 'head', at: [0, 0.94, 0.02] },
  },
  lights: [{ socket: 'mouth', color: '#ffb347', radius: 2.5, intensity: 1, steps: 4, flicker: 0.12 }],
  emitters: [{ socket: 'chimney', fx: 'smokeSquare', rate: 2 }],
  variants: {
    empowered: [
      { name: 'chimney', at: [0.1, 0.8, 0.02] }, { name: 'chimneyCap', at: [0.1, 0.9, 0.02] }, { name: 'chimneySoot', at: [0.1, 0.925, 0.02] },
      ...chimney('chimney2', -0.1, 0.02, 'head'),
    ],
    team: { emberhold: { ringColor: '#ff8a2a' } },
  },
};
