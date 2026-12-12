// Ossery, the Seed Mortar (BIBLE 4.11). No sheet: built from the BIBLE text (R5, P5A).
// A shelled walker on four legs: a domed teal-green shell over a bark body, a wide seed mortar standing
// up out of the shell like a chimney with an amber seed glowing in its mouth (its personal light), a
// low beetle head with two hooked mandibles, and thin jointed legs. Silhouette: low and long with a
// tall barrel on the back (Gorrum is a hunched ape with huge fists).
// Rest pose = the stance of rig heroes-3#ossery (Gorrum's joints, sheet rest: all zeros): front legs on
// the arm joints reach the ground at (+-0.32, 0.04, 0.88), hind legs on the leg joints. The mortar
// rides the `mossCap` joint (0, 1.02, 0.31). Units are tiles (proportions.height 1.55).
const BARK = '#3a2a20', BARK_L = '#5a4433', SHELL = '#2f5a55', SHELL_D = '#1c3a38', SHELL_L = '#457560', SEED = '#d8a040';
const IRONWOOD = '#2b1d1a', GLOW = '#7af2c0', CLAW = '#b2aea0';
export default {
  id: 'ossery',
  rig: 'heroes-3#ossery',
  ref: null,
  kind: 'hero', height: 1.55, displayHeight: 1.36,
  signature: SHELL, // the shell dome
  pivots: ['root', 'neck', 'weapon'],
  materials: { bark: 'wood', shell: 'stone', glow: 'crystal', seed: 'clay' },
  palette: ['#0b0e24', '#131521', BARK, BARK_L, '#7b5a44', '#271920', SHELL, SHELL_D, SHELL_L, '#77966d', '#17302c',
    SEED, '#9c6a2a', '#f2c46a', IRONWOOD, GLOW, '#c8fff4', CLAW, '#665c44'],
  parts: [
    // hind legs: thin, bent, set behind
    { name: 'thighL', op: 'capsule', r: 0.08, h: 0.24, seg: 6, at: [0.22, 0.53, -0.05], rot: [-20, 0, 10], bone: 'thighL', mirror: 'thighR:thighR', material: 'bark', color: BARK },
    { name: 'shinL', op: 'capsule', r: 0.06, h: 0.2, seg: 6, at: [0.22, 0.22, -0.14], rot: [10, 0, 0], bone: 'shinL', mirror: 'shinR:shinR', material: 'bark', color: BARK_L },
    { name: 'footL', op: 'roundBox', size: [0.12, 0.08, 0.2], r: 0.03, seg: 1, at: [0.2, 0.06, -0.14], bone: 'footL', mirror: 'footR:footR', material: 'shell', color: CLAW },
    // body: a long bark belly under the shell
    { name: 'hips', op: 'sphere', r: 1, level: 2, scale: [0.3, 0.24, 0.32], at: [0, 0.66, 0.2], bone: 'spine', material: 'bark', color: BARK },
    { name: 'chest', op: 'sphere', r: 1, level: 2, scale: [0.32, 0.26, 0.34], at: [0, 0.78, 0.6], bone: 'chest', material: 'bark', color: BARK_L },
    // the domed shell with a light rim, the mortar standing out of it
    { name: 'shell', op: 'sphere', r: 1, level: 2, scale: [0.46, 0.3, 0.62], at: [0, 0.92, 0.36], bone: 'mossCap', material: 'shell', color: SHELL,
      paint: { pattern: 'stripes', colors: [SHELL, SHELL_D], scale: 0.14, round: true, radius: 0.5 } },
    { name: 'shellRim', op: 'torus', R: 0.44, r: 0.04, seg: 12, seg2: 4, scale: [1, 1, 1.32], at: [0, 0.8, 0.36], bone: 'mossCap', material: 'shell', color: SHELL_L },
    { name: 'mortar', op: 'cylinder', r: 0.15, r2: 0.12, h: 0.42, seg: 8, at: [0, 1.3, 0.24], rot: [-18, 0, 0], bone: 'mossCap', material: 'bark', color: IRONWOOD,
      bands: [{ y: [0.08, 0.13], color: SEED, material: 'seed' }, { y: [-0.12, -0.07], color: SEED, material: 'seed' }] },
    { name: 'muzzleRing', op: 'torus', R: 0.13, r: 0.035, seg: 10, seg2: 4, at: [0, 1.5, 0.31], rot: [-18, 0, 0], bone: 'mossCap', material: 'seed', color: SEED },
    { name: 'seed', op: 'sphere', r: 0.08, level: 1, at: [0, 1.5, 0.31], bone: 'mossCap', material: 'glow', color: GLOW, emissive: 1 },
    // head: low in front, a broad beetle head with two hooked mandibles on the jaw, glowing eyes
    { name: 'head', op: 'sphere', r: 0.16, level: 2, scale: [1.1, 0.8, 1], at: [0, 0.98, 0.98], bone: 'head', material: 'shell', color: SHELL_D },
    { name: 'mandibleL', op: 'cone', r: 0.035, h: 0.2, seg: 5, at: [0.08, 0.92, 1.14], rot: [80, 0, -20], bone: 'jaw', mirror: 'mandibleR:jaw', material: 'shell', color: CLAW },
    { name: 'eyeL', op: 'box', size: [0.04, 0.03, 0.02], at: [0.08, 1.02, 1.13], bone: 'head', mirror: 'eyeR:head', material: 'glow', color: GLOW, emissive: 1 },
    // front legs on the arm joints: thin, jointed, claw tips on the ground
    { name: 'upperArmL', op: 'capsule', r: 0.07, h: 0.32, seg: 6, at: [0.32, 0.68, 0.76], rot: [-12, 0, 0], bone: 'upperArmL', mirror: 'upperArmR:upperArmR', material: 'bark', color: BARK },
    { name: 'foreArmL', op: 'capsule', r: 0.055, h: 0.26, seg: 6, at: [0.32, 0.24, 0.85], rot: [-6, 0, 0], bone: 'foreArmL', mirror: 'foreArmR:foreArmR', material: 'bark', color: BARK_L },
    { name: 'clawL', op: 'roundBox', size: [0.12, 0.08, 0.18], r: 0.03, seg: 1, at: [0.32, 0.05, 0.92], bone: 'handL', material: 'shell', color: CLAW },
    { name: 'clawR', op: 'roundBox', size: [0.12, 0.08, 0.18], r: 0.03, seg: 1, at: [-0.32, 0.05, 0.92], bone: 'handR', material: 'shell', color: CLAW },
  ],
  sockets: {
    muzzle: { bone: 'mossCap', at: [0, 1.56, 0.33] },
    jaw: { bone: 'jaw', at: [0, 0.92, 1.2] },
  },
  lights: [{ socket: 'muzzle', color: '#7af2c0', radius: 2, intensity: 0.7, steps: 3, pulse: 0.3 }],
  variants: { team: { emberhold: { ringColor: '#ff8a2a' }, veilwood: { ringColor: '#5ff2e0' } } },
};
