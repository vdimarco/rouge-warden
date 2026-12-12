// Geode Beetle, the Veilwood siege creep (BIBLE 5), from refs/locked/units/geode-beetle-sheet.webp.
// A low, dark teal beetle with six legs carrying a big glowing cyan geode on its shell.
// Rig units-2#geode-beetle (quadruped: front legs on the arm chain, hind legs on the leg chain,
// midL/midR the middle pair; the geode bone lifts the crystal for the attack).
// Empowered (BIBLE 5): two geodes.
import { limb, mirrorX, LINE } from './parts.js';
// one mid shell blue (the sheet's two mid blues read as one at game size)
const INK = '#0c0c2e', SHELL = '#234059', SHELL_D = '#101837', SHELL_L = SHELL, GEM = '#39f6d6', GEM_L = '#6af7e3', GEM_D = '#2aa49e', GEM_DD = '#235c6b', EYE = '#e89a3c';
const legs = [], OVER = 0.02;
for (const [chain, pts, w] of [
  [['upperArmL', 'foreArmL', 'handL'], [[0.24, 0.2, 0.18], [0.4, 0.14, 0.22], [0.44, 0.02, 0.26], [0.46, 0.0, 0.31]], 0.034],
  [['thighL', 'shinL', 'footL'], [[0.24, 0.2, -0.26], [0.4, 0.14, -0.3], [0.44, 0.02, -0.34], [0.46, 0.0, -0.38]], 0.034],
]) {
  const R = chain.map((b) => b.replace('L', 'R'));
  // the shin starts a little inside the thigh, so the joint stays closed when the knee folds
  // (R1 CR-motion 9: upperArmR-foreArmR opened 1.09 px in death)
  const past = (a, b, d) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); return b.map((v, k) => v + (b[k] - a[k]) * d / L); };
  for (let i = 0; i < 3; i++) {
    const start = i === 1 ? past(pts[i + 1], pts[i], OVER) : pts[i];
    legs.push(limb(`${chain[i]}Seg`, start, pts[i + 1], w - i * 0.004, { bone: chain[i], mirror: `${R[i]}Seg:${R[i]}`, material: 'shell', color: SHELL }));
  }
}
legs.push(limb('midLeg', [0.26, 0.19, -0.04], [0.44, 0.1, -0.04], 0.032, { bone: 'midL', mirror: 'midLegR:midR', material: 'shell', color: SHELL }));
legs.push(limb('midFoot', [0.44, 0.1, -0.04], [0.48, 0.0, -0.04], 0.028, { bone: 'midL', mirror: 'midFootR:midR', material: 'shell', color: SHELL }));
const geode = (name, x, z, s, bone) => [
  { name, op: 'sphere', r: 0.3 * s, level: 1, scale: [1.2, 0.75, 1.25], at: [x, 0.56, z], bone, material: 'gem', color: GEM, jitter: 0.03, emissive: 0.6,
    paint: { pattern: 'noise', colors: [GEM, GEM_D], scale: 0.08, threshold: 0 } },
  // short crystal points poking out of the top of the cluster
  { name: name + 'SpikeA', op: 'cone', r: 0.06 * s, h: 0.12 * s, seg: 5, at: [x, 0.56 + 0.24 * s, z + 0.05 * s], bone, material: 'gem', color: GEM_L },
  { name: name + 'SpikeB', op: 'cone', r: 0.055 * s, h: 0.11 * s, seg: 5, at: [x + 0.2 * s, 0.56 + 0.18 * s, z + 0.12 * s], rot: [0, 0, -30], bone, material: 'gem', color: GEM },
  { name: name + 'SpikeC', op: 'cone', r: 0.055 * s, h: 0.11 * s, seg: 5, at: [x - 0.2 * s, 0.56 + 0.18 * s, z - 0.1 * s], rot: [0, 0, 30], bone, material: 'gem', color: GEM },
  { name: name + 'SpikeD', op: 'cone', r: 0.05 * s, h: 0.1 * s, seg: 5, at: [x + 0.12 * s, 0.56 + 0.2 * s, z - 0.25 * s], rot: [-30, 0, -20], bone, material: 'gem', color: GEM_D },
  { name: name + 'SpikeE', op: 'cone', r: 0.05 * s, h: 0.1 * s, seg: 5, at: [x - 0.14 * s, 0.56 + 0.2 * s, z + 0.25 * s], rot: [30, 0, 20], bone, material: 'gem', color: GEM_D },
  { name: name + 'SpikeF', op: 'cone', r: 0.05 * s, h: 0.1 * s, seg: 5, at: [x, 0.56 + 0.15 * s, z + 0.36 * s], rot: [55, 0, 0], bone, material: 'gem', color: GEM },
];
export default {
  id: 'geode-beetle',
  rig: 'units-2#geode-beetle',
  ref: {
    file: 'units/geode-beetle-sheet.webp', bg: '#6a7381', px: 3, pitch: 25, tol: 80,
    views: { front: [20, 170, 220, 250], threeQuarter: [245, 165, 265, 255], side: [518, 165, 265, 255], back: [790, 170, 215, 245] },
    yaw: { front: 0, threeQuarter: -64, side: 71, back: 170 },
    // the sheet's back view shows the shell's other side
    mirror: ['back'],
    pose: { upperArmL: [0, 0, -20], thighL: [0, 0, -10], midL: [0, 0, -10], upperArmR: [0, 0, 0], thighR: [0, 0, 10] },
    // the sheet's front view looks down on the shell more than the others
    poses: { front: { spine: [-5, 0, 0] }, back: { spine: [6, 0, 0] }, threeQuarter: { geode: [3, 0, 0], midL: [0, 0, 0], thighL: [0, 0, 5] } },
  },
  kind: 'creep', height: 1, displayHeight: 1.3,
  pivots: ['root', 'neck'],
  materials: { shell: 'stone', gem: 'crystal', eye: 'lava' },
  palette: [INK, SHELL_D, SHELL, GEM, GEM_L, GEM_D, GEM_DD, EYE, LINE],
  parts: [
    // shell: a low dome on the spine, the front plate on the chest
    { name: 'shell', op: 'lathe', seg: 12, profile: [[0.34, 0.13], [0.42, 0.24], [0.41, 0.38], [0.33, 0.5], [0.16, 0.57], [0, 0.58]], scale: [1.04, 0.82, 1.21], at: [0, -0.09, 0], bone: 'spine', material: 'shell', color: SHELL_D },
    { name: 'thorax', op: 'sphere', r: 0.2, level: 1, scale: [1.3, 0.8, 1], at: [0, 0.19, 0.315], bone: 'chest', material: 'shell', color: SHELL_D },
    // head with a shield-shaped brow, orange eyes and pincers (jaw)
    { name: 'head', op: 'sphere', r: 0.15, level: 1, scale: [1.2, 0.75, 1], at: [0, 0.1, 0.515], bone: 'head', material: 'shell', color: SHELL },
    { name: 'eyeL', op: 'box', size: [0.035, 0.025, 0.02], at: [0.08, 0.2, 0.62], bone: 'head', material: 'eye', color: EYE, emissive: 0.8, mirror: 'eyeR:head' },
    { name: 'pincerL', op: 'cone', r: 0.03, h: 0.1, seg: 5, at: [0.07, 0.15, 0.64], rot: [90, 0, 0], bone: 'jaw', mirror: 'pincerR:jaw', material: 'shell', color: SHELL_D },
    ...legs,
    // the geode (lifts on the geode bone); the weapon bone is the spike at its crown
    ...geode('geode', 0, -0.08, 1, 'geode'),
    { name: 'tip', op: 'cone', r: 0.04, h: 0.08, seg: 5, at: [0, 0.86, -0.04], bone: 'weapon', material: 'gem', color: GEM_L },
  ],
  sockets: {
    geode: { bone: 'geode', at: [0, 0.7, -0.04] },
    tip: { bone: 'weapon', at: [0, 0.9, -0.04] },
  },
  lights: [{ socket: 'geode', color: GEM, radius: 2.2, intensity: 0.9, steps: 3, flicker: 0.04 }],
  variants: {
    empowered: [
      // a second, smaller geode grown on the back of the shell
      ...geode('geodeB', 0, -0.36, 0.6, 'spine').map((p) => ({ ...p, at: [p.at[0], p.at[1] - 0.12, p.at[2]] })),
    ],
    team: { veilwood: { ringColor: '#5ff2e0' } },
  },
};
