// Hollin Barkward, the Moss Shell (BIBLE 4.15). No sheet: built from the BIBLE text (R6, P6A).
// A broad, low beast on all fours that carries a hollow log on its back like a shell. The log is grey-green
// birch with dark knots, and a holly hedge grows from its open top: dark glossy leaves and red berries.
// The beast under it is ash-brown with a short blunt snout, round ears and heavy paws with pale claws.
// A red berry glow sits in the hedge (its personal light). Silhouette: a long, flat-topped log lying
// along the back with a bushy crown (Gorrum is a tall moss mound with antlers and huge front arms).
// Rest pose = the knuckle stance of rig heroes-3#hollin (Gorrum's joints, rest all zeros). Units are tiles.
const FUR = '#4a3a30', FUR_D = '#33261f', FUR_L = '#6a5444', BIRCH = '#8a9080', BIRCH_D = '#5c6458', KNOT = '#2a2620';
const LEAF = '#2c5a3a', LEAF_D = '#1c3a28', LEAF_L = '#4a7a4c', BERRY = '#c8302a', CLAW = '#b8ae98', GLOW = '#ff5a40';
const berry = (name, at) => ({ name, op: 'sphere', r: 0.045, level: 1, at, bone: 'mossCap', material: 'glow', color: BERRY, emissive: 0.6 });
export default {
  id: 'hollin',
  rig: 'heroes-3#hollin',
  ref: null,
  kind: 'hero', height: 1.45, displayHeight: 1.2,
  signature: BIRCH, // the log shell
  pivots: ['root', 'neck'],
  materials: { fur: 'cloth', bark: 'wood', leaf: 'moss', claw: 'stone', glow: 'lava' },
  palette: ['#0b0e24', '#131521', FUR, FUR_D, FUR_L, '#8a6c56', BIRCH, BIRCH_D, '#a8ac9c', '#3c4238', KNOT,
    LEAF, LEAF_D, LEAF_L, '#6a9a5a', BERRY, '#7a1a18', '#ff8a6a', CLAW, '#7a7262', GLOW],
  parts: [
    // legs: short and thick behind the body
    { name: 'thighL', op: 'capsule', r: 0.14, h: 0.2, seg: 8, at: [0.22, 0.52, 0], rot: [-15, 0, 0], bone: 'thighL', mirror: 'thighR:thighR', material: 'fur', color: FUR },
    { name: 'shinL', op: 'capsule', r: 0.11, h: 0.18, seg: 8, at: [0.22, 0.27, -0.02], rot: [15, 0, 0], bone: 'shinL', mirror: 'shinR:shinR', material: 'fur', color: FUR_D },
    { name: 'footL', op: 'roundBox', size: [0.22, 0.12, 0.34], r: 0.05, seg: 1, at: [0.22, 0.09, 0], bone: 'footL', mirror: 'footR:footR', material: 'fur', color: FUR_D },
    // body: a long low barrel of fur
    { name: 'hips', op: 'sphere', r: 1, level: 2, scale: [0.34, 0.26, 0.32], at: [0, 0.66, 0.32], bone: 'spine', material: 'fur', color: FUR },
    { name: 'chest', op: 'sphere', r: 1, level: 2, scale: [0.42, 0.3, 0.38], at: [0, 0.82, 0.66], rot: [-8, 0, 0], bone: 'chest', material: 'fur', color: FUR,
      paint: { pattern: 'noise', colors: [FUR, FUR_L], scale: 0.16, threshold: 0.45 } },
    // the log shell: lying along the back, open at the top, with knots and bands
    { name: 'log', op: 'cylinder', r: 0.34, h: 1.0, seg: 10, at: [0, 1.12, 0.5], rot: [90, 0, 0], bone: 'mossCap', material: 'bark', color: BIRCH,
      bands: [{ y: [-0.42, -0.38], color: BIRCH_D }, { y: [0.05, 0.09], color: BIRCH_D }, { y: [0.38, 0.42], color: BIRCH_D }] },
    { name: 'logEndF', op: 'cylinder', r: 0.3, h: 0.03, seg: 10, at: [0, 1.12, 1.01], rot: [90, 0, 0], bone: 'mossCap', material: 'bark', color: '#a8ac9c' },
    { name: 'logEndB', op: 'cylinder', r: 0.3, h: 0.03, seg: 10, at: [0, 1.12, -0.01], rot: [90, 0, 0], bone: 'mossCap', material: 'bark', color: BIRCH_D },
    { name: 'knot1', op: 'sphere', r: 0.05, level: 1, scale: [1, 0.6, 1], at: [0.33, 1.14, 0.3], bone: 'mossCap', material: 'bark', color: KNOT },
    { name: 'knot2', op: 'sphere', r: 0.04, level: 1, scale: [1, 0.6, 1], at: [-0.33, 1.08, 0.72], bone: 'mossCap', material: 'bark', color: KNOT },
    // the holly hedge on top: three leafy mounds, red berries
    { name: 'hedgeA', op: 'sphere', r: 1, level: 2, scale: [0.3, 0.2, 0.28], at: [0, 1.48, 0.28], bone: 'mossCap', material: 'leaf', color: LEAF,
      paint: { pattern: 'noise', colors: [LEAF, LEAF_D], scale: 0.1, threshold: 0.45 } },
    { name: 'hedgeB', op: 'sphere', r: 1, level: 2, scale: [0.26, 0.22, 0.26], at: [0.05, 1.52, 0.62], bone: 'mossCap', material: 'leaf', color: LEAF_L,
      paint: { pattern: 'noise', colors: [LEAF_L, LEAF], scale: 0.1, threshold: 0.45 } },
    { name: 'hedgeC', op: 'sphere', r: 1, level: 1, scale: [0.18, 0.16, 0.18], at: [-0.12, 1.46, 0.86], bone: 'mossCap', material: 'leaf', color: LEAF_D },
    berry('berry1', [0.16, 1.62, 0.5]), berry('berry2', [-0.14, 1.58, 0.32]), berry('berry3', [0.04, 1.7, 0.66]), berry('berry4', [-0.18, 1.52, 0.8]),
    // head: low in front, a blunt snout, round ears
    { name: 'head', op: 'sphere', r: 0.17, level: 2, scale: [1.05, 0.95, 1.05], at: [0, 1.02, 1.12], bone: 'head', material: 'fur', color: FUR_L },
    { name: 'snout', op: 'sphere', r: 0.1, level: 1, scale: [1, 0.75, 1.1], at: [0, 0.96, 1.28], bone: 'head', material: 'fur', color: '#8a6c56' },
    { name: 'nose', op: 'sphere', r: 0.035, level: 0, at: [0, 0.99, 1.39], bone: 'head', material: 'fur', color: KNOT },
    { name: 'jawFur', op: 'sphere', r: 0.09, level: 1, scale: [1.1, 0.6, 1], at: [0, 0.9, 1.18], bone: 'jaw', material: 'fur', color: FUR },
    { name: 'eyeL', op: 'box', size: [0.035, 0.03, 0.02], at: [0.07, 1.07, 1.27], bone: 'head', mirror: 'eyeR:head', material: 'glow', color: GLOW, emissive: 0.8 },
    { name: 'earL', op: 'sphere', r: 0.06, level: 1, scale: [1, 1, 0.5], at: [0.14, 1.18, 1.06], bone: 'head', mirror: 'earR:head', material: 'fur', color: FUR_D },
    // forelegs: thick, set under the chest, heavy paws with pale claws
    { name: 'shoulderL', op: 'sphere', r: 0.18, level: 2, at: [0.3, 0.84, 0.76], bone: 'upperArmL', mirror: 'shoulderR:upperArmR', material: 'fur', color: FUR },
    { name: 'upperArmL', op: 'capsule', r: 0.15, h: 0.24, seg: 8, at: [0.4, 0.6, 0.84], rot: [10, 0, 6], bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'fur', color: FUR },
    { name: 'foreArmL', op: 'capsule', r: 0.14, h: 0.18, seg: 8, at: [0.46, 0.34, 0.88], bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'fur', color: FUR_D },
    { name: 'pawL', op: 'roundBox', size: [0.3, 0.16, 0.34], r: 0.06, seg: 1, at: [0.5, 0.1, 0.66], bone: 'handL', mirror: 'pawR:handR', material: 'fur', color: FUR_D },
    { name: 'clawsL', op: 'box', size: [0.24, 0.05, 0.08], at: [0.5, 0.05, 0.85], bone: 'handL', mirror: 'clawsR:weapon', material: 'claw', color: CLAW },
  ],
  sockets: {
    hedge: { bone: 'mossCap', at: [0, 1.62, 0.5] },
    core: { bone: 'chest', at: [0, 0.86, 0.96] },
    fistL: { bone: 'handL', at: [0.5, 0.02, 0.66] },
    fistR: { bone: 'weapon', at: [-0.5, 0.02, 0.66] },
  },
  lights: [{ socket: 'hedge', color: '#ff5a40', radius: 2.5, intensity: 0.6, steps: 3, pulse: 0.2 }],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
