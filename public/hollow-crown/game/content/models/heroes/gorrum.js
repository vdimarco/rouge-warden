// Gorrum, the Rootfist (BIBLE 4.5), from refs/locked/heroes-2/gorrum-turnaround.webp (knuckle-walk
// stance: front, three-quarter, side; there is no back view in this stance).
// A huge, hunched tree-ape on all fours: a heavy bark chest leaning forward, two huge arms set wide and
// down to grey stone fists on the ground, short bent legs behind, a small head held high in front with
// a moss cap and two short antler twigs, one mounded moss mantle over the back, and teal cracks glowing
// in the bark.
// Rest pose = the knuckle stance (rig heroes-2#gorrum, sheet rest: all zeros). Units are tiles. The
// sizes are measured on the sheet (142 px a tile): 1.75 wide at the fists, 1.9 long, moss top 1.55,
// antlers to 1.8. The sheet's head and arms sit further out than the rig joints, so those parts are
// placed where the sheet draws them and ride their bones rigidly.
// The sheet pool is painted out under the feet (`ignore`).
// R1 fix (critic R1 CR-style 15): the bark parts are darker than the palette's bark ramp (base just above
// the ink line in lightness), so lit bark snaps to the dark browns; the mantle is bark with moss patches,
// and moss is mainly the cap; the cracks are wider so they show at game size. Darker bark went under the
// ink and broke the outline (84%), so the game signature stops at 0.109 (bark #493027 against the
// sheet's painted #271920; was 0.385 with moss).
const BARK = '#1c0e0b', BARK_L = '#1c0e0b', BARK_D = '#1a0c09', MOSS = '#597652', MOSS_L = '#798a58', MOSS_D = '#2c5846';
const MANTLE = '#241007'; // mantle bark: chroma over 0.03, so its snap ramp is the bark browns, not the moss greens
const STONE = '#8f8c80', STONE_D = '#5a5a58', GLOW = '#5ff2e0';
const crack = (name, bone, at, rot, size = [0.06, 0.24, 0.05]) => ({ name, op: 'box', size, at, rot, bone, material: 'glow', color: GLOW, emissive: 1 });
export default {
  id: 'gorrum',
  rig: 'heroes-2#gorrum',
  ref: {
    file: 'heroes-2/gorrum-turnaround.webp', bg: '#1b1e32', px: 3, pitch: 5,
    views: { front: [52, 172, 260, 274], threeQuarter: [352, 156, 295, 300], side: [682, 159, 280, 300] },
    yaw: { threeQuarter: 80, side: 106 }, // fitted on IoU; the sheet's three-quarter and side views face right
    ignore: [[126, 416, 106, 40], [355, 429, 150, 30], [685, 431, 145, 28]],
  },
  kind: 'hero', height: 1.55, displayHeight: 1.2,
  pivots: ['root'],
  materials: { bark: 'wood', moss: 'moss', stone: 'stone', glow: 'crystal' },
  palette: ['#0b0e24', '#131521', '#1e1316', BARK, BARK_D, MANTLE, '#271920', '#2e1f1f', '#3a2620', '#5b4434', '#523d35', '#493027', '#65493d',
    MOSS_D, MOSS, MOSS_L, '#77966d', '#9aac74', '#2f4133', '#404c37', '#17302c', '#457560',
    STONE, STONE_D, '#b2aea0', '#665c44', GLOW, '#c8fff4'],
  parts: [
    // legs: short, thick and bent, set behind the body
    { name: 'thighL', op: 'capsule', r: 0.15, h: 0.22, seg: 8, at: [0.22, 0.53, 0], rot: [-15, 0, 0], bone: 'thighL', mirror: 'thighR:thighR', material: 'bark', color: BARK },
    { name: 'shinL', op: 'capsule', r: 0.12, h: 0.18, seg: 8, at: [0.22, 0.27, -0.02], rot: [15, 0, 0], bone: 'shinL', mirror: 'shinR:shinR', material: 'bark', color: BARK },
    { name: 'footL', op: 'roundBox', size: [0.22, 0.13, 0.4], r: 0.05, seg: 1, at: [0.22, 0.095, -0.02], bone: 'footL', mirror: 'footR:footR', material: 'bark', color: BARK_D },
    // body: hips on the spine, a big chest leaning forward
    { name: 'hips', op: 'sphere', r: 1, level: 2, scale: [0.34, 0.27, 0.3], at: [0, 0.7, 0.35], bone: 'spine', material: 'bark', color: BARK },
    { name: 'chest', op: 'sphere', r: 1, level: 2, scale: [0.5, 0.36, 0.38], at: [0, 0.945, 0.6], rot: [-15, 0, 0], bone: 'chest', material: 'bark', color: BARK,
      paint: { pattern: 'noise', colors: [BARK, BARK_L], scale: 0.18, threshold: 0.4 } },
    crack('crackChest', 'chest', [0.2, 0.98, 0.94], [20, 0, 25]),
    crack('crackBelly', 'chest', [-0.16, 0.8, 0.86], [40, 0, -15]),
    // moss mantle mounded over the back, from the hips to the head
    { name: 'mantle', op: 'sphere', r: 1, level: 2, scale: [0.38, 0.295, 0.56], at: [0, 1.3, 0.895], rot: [-18, 0, 0], bone: 'mossCap', material: 'bark', color: MANTLE,
      paint: { pattern: 'noise', colors: [MANTLE, MOSS], scale: 0.12, threshold: 0.3 } },
    // a thick neck reaching forward from the chest to the head
    { name: 'neck', op: 'capsule', r: 0.13, h: 0.26, seg: 8, at: [0, 1.17, 1.04], rot: [56, 0, 0], bone: 'neck', material: 'bark', color: BARK },
    // head: small and high in front, with a muzzle, teal eyes, a moss cap and two antler twigs
    { name: 'head', op: 'sphere', r: 0.18, level: 2, scale: [1, 1, 1.05], at: [0, 1.34, 1.28], bone: 'head', material: 'bark', color: BARK_L },
    { name: 'muzzle', op: 'sphere', r: 0.11, level: 1, scale: [1.1, 0.8, 0.9], at: [0, 1.28, 1.44], bone: 'head', material: 'bark', color: '#665c44' },
    { name: 'chin', op: 'sphere', r: 0.1, level: 1, scale: [1.1, 0.7, 1], at: [0, 1.2, 1.28], bone: 'jaw', material: 'bark', color: BARK_L },
    { name: 'eyeL', op: 'box', size: [0.04, 0.03, 0.02], at: [0.07, 1.38, 1.45], bone: 'head', mirror: 'eyeR:head', material: 'glow', color: GLOW, emissive: 1 },
    { name: 'capMoss', op: 'sphere', r: 0.17, level: 1, scale: [1.15, 0.55, 1], at: [0, 1.49, 1.22], bone: 'head', material: 'moss', color: MOSS },
    { name: 'antlerL', op: 'cylinder', r: 0.026, r2: 0.016, h: 0.3, seg: 5, at: [0.11, 1.66, 1.2], rot: [-10, 0, -25], bone: 'head', mirror: 'antlerR:head', material: 'bark', color: BARK_L },
    { name: 'tineL', op: 'cylinder', r: 0.018, r2: 0.01, h: 0.13, seg: 4, at: [0.12, 1.72, 1.2], rot: [0, 0, 30], bone: 'head', mirror: 'tineR:head', material: 'bark', color: BARK_L },
    // arms: set wide, deltoid, upper arm, forearm, huge grey stone fist on the ground
    { name: 'shoulderL', op: 'sphere', r: 0.25, level: 2, at: [0.36, 0.94, 0.755], bone: 'upperArmL', mirror: 'shoulderR:upperArmR', material: 'bark', color: BARK },
    { name: 'upperArmL', op: 'capsule', r: 0.25, h: 0.26, seg: 8, at: [0.5, 0.66, 0.87], rot: [10, 0, 8], bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'bark', color: BARK },
    { name: 'foreArmL', op: 'capsule', r: 0.235, h: 0.2, seg: 8, at: [0.55, 0.38, 0.91], bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'bark', color: BARK_L },
    crack('crackArmL', 'foreArmL', [0.72, 0.4, 0.91], [0, 0, 10]),
    crack('crackArmR', 'foreArmR', [-0.72, 0.42, 0.91], [0, 0, -15]),
    crack('crackThighL', 'thighL', [0.37, 0.52, -0.1], [0, 0, 10], [0.03, 0.12, 0.03]),
    { name: 'fistL', op: 'roundBox', size: [0.38, 0.3, 0.44], r: 0.1, seg: 2, at: [0.56, 0.15, 0.6], bone: 'handL', mirror: 'fistR:handR', material: 'stone', color: STONE },
    { name: 'knucklesL', op: 'roundBox', size: [0.34, 0.1, 0.1], r: 0.04, seg: 1, at: [0.56, 0.08, 0.82], bone: 'handL', mirror: 'knucklesR:weapon', material: 'stone', color: STONE_D },
  ],
  sockets: {
    core: { bone: 'chest', at: [0, 0.96, 0.96] },
    fistL: { bone: 'handL', at: [0.56, 0.02, 0.6] },
    fistR: { bone: 'weapon', at: [-0.56, 0.02, 0.6] },
  },
  lights: [{ socket: 'core', color: '#5ff2e0', radius: 3, intensity: 0.8, steps: 3, pulse: 0.25 }],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
