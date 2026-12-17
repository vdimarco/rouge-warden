// Mirrow, the Duskmoth (BIBLE 4.4), from refs/locked/heroes-2/mirrow-turnaround.webp (four views).
// Thin and hunched: a hood with a dark face and two teal eye dots, a pale fur collar, folded moth wings
// hanging from the shoulders like a cloak (a teal eye-spot on each), thin pale legs, dark arms with
// hooked pale sickle claws, and two feathery antennae above the hood.
// Rest pose = the turnaround stance (rig heroes-2#mirrow, sheet rest: all zeros). Units are tiles,
// proportions.height 1.4 (hood top), antennae to 1.7. The right claw rides the weapon bone.
// The sheet pools are painted out (`ignore`) beside the feet; crops end at the soles.
const FUR = '#dfcdb8', WING = '#936d8c', HOOD = '#684c6a', DARK = '#2c223d', TEAL = '#4fe0d0';
const CLAW = [[-0.022, 0], [0, 0.026], [0.022, 0], [0, -0.026]];
// eye-spot centres on the wing surface: on the back and on the outer side
const SPOT_B = [0.2, 0.66, -0.25], SPOT_S = [0.32, 0.6, -0.11];
const CLAW_PATH = [[0, 0.01, 0], [0.012, -0.06, 0.05], [0.024, -0.14, 0.13], [0.03, -0.2, 0.22]];
export default {
  id: 'mirrow',
  rig: 'heroes-2#mirrow',
  ref: {
    file: 'heroes-2/mirrow-turnaround.webp', bg: '#1e2436', px: 3, pitch: 10,
    views: { front: [50, 66, 192, 427], threeQuarter: [293, 72, 206, 421], side: [536, 72, 188, 421], back: [775, 67, 202, 426] },
    yaw: { threeQuarter: -38, side: 57 }, // fitted on IoU (the sheet's side view is turned toward the viewer)
    ignore: [[50, 453, 70, 40], [169, 453, 73, 40], [293, 453, 62, 40], [411, 453, 88, 40], [536, 453, 78, 40], [664, 453, 60, 40], [775, 453, 77, 40], [899, 453, 78, 40]],
  },
  kind: 'hero', height: 1.4, displayHeight: 1.69,
  pivots: ['root', 'neck'],
  materials: { cloth: 'cloth', fur: 'fur', wing: 'cloth', skin: 'skin', claw: 'stone', glow: 'crystal' },
  palette: ['#0b0e24', '#10131f', '#181327', DARK, '#3c2a5a', '#4a2f53', HOOD, '#6a4a9a', '#8d74b8', WING, '#b896b0',
    FUR, '#e8e0d0', '#b8a890', TEAL, '#c8fff4',
    // lit and shadow bands of the main colors (studio and game light)
    '#4e3c57', '#b78cad', '#372a42', '#876887', '#777173', '#fff6dd', '#453956', '#574276', '#66486e', '#625c5a', '#e0cdb1'],
  parts: [
    // legs: thin and pale, small feet
    { name: 'thighL', op: 'capsule', r: 0.048, h: 0.2, seg: 6, at: [0.07, 0.5, 0], bone: 'thighL', mirror: 'thighR:thighR', material: 'skin', color: FUR },
    { name: 'shinL', op: 'capsule', r: 0.042, h: 0.2, seg: 6, at: [0.07, 0.23, -0.01], bone: 'shinL', mirror: 'shinR:shinR', material: 'skin', color: FUR },
    { name: 'footL', op: 'roundBox', size: [0.08, 0.05, 0.17], r: 0.02, seg: 1, at: [0.07, 0.03, 0.05], bone: 'footL', mirror: 'footR:footR', material: 'skin', color: '#b8a890' },
    // body: short dark tunic, belt, pale fur collar
    { name: 'skirt', op: 'lathe', seg: 8, profile: [[0, 0.52], [0.13, 0.55], [0.11, 0.7], [0.09, 0.8], [0, 0.82]], bone: 'spine', material: 'cloth', color: '#4a2f53' },
    { name: 'body', op: 'capsule', r: 0.095, h: 0.2, seg: 8, at: [0, 0.9, 0.1], bone: 'chest', material: 'cloth', color: '#3c2a5a' },
    { name: 'belt', op: 'cylinder', r: 0.1, h: 0.04, seg: 8, at: [0, 0.78, 0.08], bone: 'chest', material: 'cloth', color: '#181327' },
    { name: 'collar', op: 'torus', R: 0.145, r: 0.075, seg: 10, seg2: 5, scale: [1, 0.9, 1.1], at: [0, 1.04, 0.05], bone: 'chest', material: 'fur', color: FUR },
    // hood with a dark face and two teal eye dots
    { name: 'hood', op: 'sphere', r: 0.143, level: 2, scale: [1, 1.3, 1.1], at: [0, 1.16, 0.09], bone: 'head', material: 'cloth', color: HOOD },
    { name: 'hoodTip', op: 'cone', r: 0.085, h: 0.16, seg: 6, at: [0, 1.42, 0.04], rot: [-25, 0, 0], bone: 'head', material: 'cloth', color: HOOD },
    { name: 'face', op: 'sphere', r: 0.09, level: 1, scale: [1, 1.15, 0.6], at: [0, 1.19, 0.18], bone: 'head', material: 'skin', color: '#181327' },
    { name: 'eyeL', op: 'box', size: [0.03, 0.03, 0.02], at: [0.035, 1.2, 0.235], bone: 'head', mirror: 'eyeR:head', material: 'glow', color: TEAL, emissive: 1 },
    // feathery antennae, splayed out
    { name: 'antennaL', op: 'sphere', r: 1, level: 1, scale: [0.08, 0.208, 0.07], at: [0.08, 1.528, 0.11], rot: [-15.5, 0, -17], bone: 'antennaL', mirror: 'antennaR:antennaR', material: 'fur', color: '#b8a890' },
    // arms: thin and dark, hands
    { name: 'upperArmL', op: 'capsule', r: 0.036, h: 0.22, seg: 6, at: [0.14, 0.85, 0.06], bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'cloth', color: DARK },
    { name: 'foreArmL', op: 'capsule', r: 0.034, h: 0.17, seg: 6, at: [0.135, 0.59, 0.08], bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'cloth', color: DARK },
    { name: 'handL', op: 'sphere', r: 0.045, level: 1, at: [0.13, 0.46, 0.1], bone: 'handL', mirror: 'handR:handR', material: 'skin', color: '#181327' },
    // hooked sickle claws (the right one is the weapon bone)
    { name: 'clawL', op: 'sweep', shape: CLAW, path: CLAW_PATH, taper: [1, 0.15], at: [0.13, 0.44, 0.1], bone: 'clawL', mirror: 'clawR:weapon', material: 'claw', color: FUR },
    // folded wings hanging like a cloak, an eye-spot on each
    // a teardrop lathe: narrow under the collar, widest near the hem (y 0.33 to 1.1)
    { name: 'wingL', op: 'lathe', seg: 10, profile: [[0, -0.395], [0.13, -0.363], [0.195, -0.237], [0.195, -0.079], [0.143, 0.126], [0.078, 0.3], [0, 0.395]], scale: [1.15, 1.1, 0.688], at: [0.14, 0.635, -0.12], rot: [22, 7.5, -2], bone: 'wingL', mirror: 'wingR:wingR', material: 'wing', color: WING },
    // eye-spots: teal rings of about 3 px at game size, one on the back of each wing and one on its outer
    // side, so a spot shows from the back, the side and the three-quarter views (R1: the one ring sat flat
    // on the back and was hidden at 3/4)
    { name: 'spotL', op: 'torus', R: 0.075, r: 0.028, seg: 10, seg2: 4, at: SPOT_B, rot: [112, 7.5, -2], bone: 'wingL', mirror: 'spotR:wingR', material: 'glow', color: TEAL, emissive: 1 },
    { name: 'spotCoreL', op: 'sphere', r: 0.05, level: 1, scale: [1, 1, 0.4], at: [SPOT_B[0], SPOT_B[1], SPOT_B[2] + 0.005], rot: [22, 7.5, -2], bone: 'wingL', mirror: 'spotCoreR:wingR', material: 'wing', color: '#4a2f53' },
    { name: 'sideSpotL', op: 'torus', R: 0.07, r: 0.026, seg: 10, seg2: 4, at: SPOT_S, rot: [0, 0, 90], bone: 'wingL', mirror: 'sideSpotR:wingR', material: 'glow', color: TEAL, emissive: 1 },
    { name: 'sideCoreL', op: 'sphere', r: 0.045, level: 1, scale: [0.4, 1, 1], at: [SPOT_S[0] - 0.005, SPOT_S[1], SPOT_S[2]], bone: 'wingL', mirror: 'sideCoreR:wingR', material: 'wing', color: '#4a2f53' },
  ],
  sockets: {
    eyeSpots: { bone: 'chest', at: [0, 0.65, -0.28] },
    spotL: { bone: 'wingL', at: SPOT_B },
    spotR: { bone: 'wingR', at: [-SPOT_B[0], SPOT_B[1], SPOT_B[2]] },
    clawTipL: { bone: 'clawL', at: [0.16, 0.24, 0.32] },
    clawTipR: { bone: 'weapon', at: [-0.16, 0.24, 0.32] },
  },
  lights: [{ socket: 'eyeSpots', color: '#4fe0d0', radius: 2, intensity: 0.7, steps: 3 }],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
