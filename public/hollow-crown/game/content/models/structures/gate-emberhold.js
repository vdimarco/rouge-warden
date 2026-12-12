// Emberhold Gate (the lane's creep house), from refs/locked/structures/emb-gate.webp (the kiln-house on the
// right), BIBLE 7.1. A square brick kiln-house with brass corner posts and trim, a brick dome with a
// round chimney (square smoke comes from the emitter), lit windows, bellows wheels on both sides and a
// banner pole. The arch runs through the building along the lane (+Z to -Z, LOCKED.md caveat), its
// inside lined with kiln glow; creeps march out of it. The sheet shows the arch face only.
// Units: about 1 = 45 sheet px. Lane axis: model Z.
import { EMBER_PALETTE, MATS, shellParts, archWall, archBand } from './_common.js';

const W = 4.4, D = 4.4, H = 2.7, A = 0.95, YS = 1.35; // walls, arch half width and spring height
const DZ = -0.8; // the dome and chimney sit back from the arch face (fitted on the sheet)
const brick = { pattern: 'bricks', colors: ['#9c4a2f', '#5a2e22'], scale: 0.4, rowHeight: 0.2, odd: 0.25 };
const post = (name, x, z) => [
  { name, op: 'box', size: [0.62, 3.3, 0.62], at: [x, 1.65, z], material: 'brass', color: '#b8862f' },
  { name: name + 'Cap', op: 'box', size: [0.78, 0.4, 0.78], at: [x, 3.45, z], material: 'brass', color: '#e8a15a' },
];
export default {
  id: 'gate-emberhold',
  // keep: the building outline (soldiers, stools, paving and smoke in front of it are not the model)
  ref: { file: 'structures/emb-gate.webp', views: { threeQuarter: { rect: [600, 20, 360, 400],
    keep: [{ p: [[772, 121], [837, 121], [845, 150], [880, 185], [895, 210], [930, 220], [932, 322], [905, 345], [880, 395], [790, 410], [780, 405],
      [632, 328], [618, 300], [618, 245], [635, 205], [655, 197], [682, 190], [700, 166], [714, 176], [722, 185], [760, 152]] }] } },
    bg: '#25293c', px: 3, pitch: 28, yaw: -46 },
  kind: 'structure', displayHeight: 5.2,
  screenHeight: null, // no game camera height target (none in BUILD_PLAN G2c)
  materials: MATS,
  palette: EMBER_PALETTE,
  // the lane opening (model units), checked to be clear front to back
  passage: { w: 2 * (A - 0.06), h: YS },
  parts: [
    { name: 'walls', op: 'extrude', shape: archWall(W, H, A, YS), depth: D, at: [0, 0, 0], material: 'brick', color: '#9c4a2f', paint: brick },
    { name: 'wallL', op: 'box', size: [W / 2 - A, H, D], at: [-(W / 2 + A) / 2, H / 2, 0], material: 'brick', color: '#9c4a2f', paint: brick },
    { name: 'wallR', op: 'box', size: [W / 2 - A, H, D], at: [(W / 2 + A) / 2, H / 2, 0], material: 'brick', color: '#9c4a2f', paint: brick },
    { name: 'kilnGlow', op: 'extrude', shape: archBand(A - 0.06, A, YS, true), depth: D - 0.1, at: [0, 0, 0], material: 'glow', color: '#ff8a2a', emissive: 1 },
    { name: 'archFront', op: 'extrude', shape: archBand(A, A + 0.32, YS, true), depth: 0.16, at: [0, 0, D / 2 + 0.06], material: 'brick', color: '#c8703f',
      paint: { pattern: 'stripes', colors: ['#c8703f', '#9c4a2f'], scale: 0.22 } },
    { name: 'archBack', op: 'extrude', shape: archBand(A, A + 0.32, YS, true), depth: 0.16, at: [0, 0, -D / 2 - 0.06], material: 'brick', color: '#c8703f' },
    ...post('postFL', -W / 2, D / 2), ...post('postFR', W / 2, D / 2), ...post('postBL', -W / 2, -D / 2), ...post('postBR', W / 2, -D / 2),
    { name: 'trimF', op: 'box', size: [W, 0.26, 0.34], at: [0, H + 0.02, D / 2], material: 'brass', color: '#b8862f' },
    { name: 'trimB', op: 'box', size: [W, 0.26, 0.34], at: [0, H + 0.02, -D / 2], material: 'brass', color: '#b8862f' },
    { name: 'trimL', op: 'box', size: [0.34, 0.26, D], at: [-W / 2, H + 0.02, 0], material: 'brass', color: '#b8862f' },
    { name: 'trimR', op: 'box', size: [0.34, 0.26, D], at: [W / 2, H + 0.02, 0], material: 'brass', color: '#b8862f' },
    { name: 'roof', op: 'box', size: [W - 0.2, 0.2, D - 0.2], at: [0, H + 0.05, 0], material: 'brick', color: '#5a2e22' },
    { name: 'dome', op: 'lathe', seg: 10, profile: [[1.8, H], [1.75, H + 0.4], [1.47, H + 0.8], [0.97, H + 1.12], [0.6, H + 1.25]], at: [0, 0, DZ], material: 'brick', color: '#9c4a2f',
      paint: { pattern: 'bricks', colors: ['#9c4a2f', '#5a2e22'], scale: 0.4, rowHeight: 0.2, round: true, radius: 1.5, odd: 0.25 }, smooth: false },
    { name: 'domeRing', op: 'lathe', seg: 10, profile: [[1.86, H + 0.05], [1.86, H + 0.25], [1.75, H + 0.27]], at: [0, 0, DZ], material: 'brass', color: '#b8862f' },
    { name: 'chimney', op: 'lathe', seg: 10, profile: [[0.7, H + 1.1], [0.66, H + 2.3], [0.8, H + 2.35], [0.8, H + 2.7], [0.52, H + 2.72], [0.52, H + 2.6], [0, H + 2.55]], at: [0, 0, DZ], material: 'brick', color: '#9c4a2f',
      bands: [{ y: [H + 2.38, H + 2.75], color: '#c8703f' }] },
    { name: 'windowR1', op: 'box', size: [0.08, 0.5, 0.36], at: [W / 2 + 0.02, 1.7, -0.3], material: 'glow', color: '#ffd27a', emissive: 1 },
    { name: 'windowR2', op: 'box', size: [0.08, 0.5, 0.36], at: [W / 2 + 0.02, 1.7, -1.4], material: 'glow', color: '#ffd27a', emissive: 1 },
    { name: 'bellowsR', op: 'cylinder', r: 0.72, h: 0.16, seg: 12, at: [W / 2 + 0.2, 0.72, 0.9], rot: [0, 0, 90], material: 'wood', color: '#5a2e22',
      bands: [{ y: [-0.08, -0.03], color: '#4a4f57' }] },
    { name: 'bellowsHubR', op: 'cylinder', r: 0.18, h: 0.3, seg: 6, at: [W / 2 + 0.24, 0.72, 0.9], rot: [0, 0, 90], material: 'iron', color: '#4a4f57' },
    { name: 'bellowsBagR', op: 'box', size: [0.4, 0.5, 1.4], at: [W / 2 + 0.22, 0.6, -0.4], material: 'cloth', color: '#3a2a20' },
    { name: 'bench', op: 'box', size: [0.5, 0.45, 1.5], at: [W / 2 + 0.45, 0.45, -1.2], material: 'wood', color: '#3a2a20',
      bands: [{ y: [0.18, 0.24], color: '#3d818c' }] },
    { name: 'bellowsL', op: 'cylinder', r: 0.62, h: 0.16, seg: 12, at: [-W / 2 - 0.2, 1.4, 0.6], rot: [0, 0, 90], material: 'wood', color: '#5a2e22' },
    { name: 'bellowsHubL', op: 'cylinder', r: 0.16, h: 0.3, seg: 6, at: [-W / 2 - 0.24, 1.4, 0.6], rot: [0, 0, 90], material: 'iron', color: '#4a4f57' },
    { name: 'pole', op: 'cylinder', r: 0.06, h: 1.9, seg: 6, at: [-0.9, H + 0.95, D / 2 - 0.3], material: 'iron', color: '#4a4f57' },
    { name: 'banner', op: 'extrude', shape: [[-0.36, 0], [0.36, 0], [0.36, -1.5], [0, -1.75], [-0.36, -1.5]], depth: 0.06, at: [-0.9, H + 1.75, D / 2 - 0.15], material: 'cloth', color: '#7a1f24' },
    { name: 'sigil', op: 'torus', R: 0.18, r: 0.045, seg: 8, seg2: 4, at: [-0.9, H + 0.95, D / 2 - 0.1], rot: [90, 0, 0], material: 'brass', color: '#b8862f' },
  ],
  sockets: { arch: { at: [0, 0.8, D / 2] }, archBack: { at: [0, 0.8, -D / 2] }, chimneyTop: { at: [0, H + 2.7, DZ] }, windows: { at: [W / 2 + 0.3, 1.7, -0.8] }, spawn: { at: [0, 0, D / 2 + 0.8] } },
  lights: [
    { socket: 'arch', color: '#ff8a2a', radius: 4, intensity: 1, steps: 4, flicker: 0.1 },
    { socket: 'archBack', color: '#ff8a2a', radius: 3, intensity: 0.8, steps: 3, flicker: 0.1 },
    { socket: 'windows', color: '#ffb347', radius: 2.5, intensity: 0.6, steps: 3, flicker: 0.06 },
  ],
  emitters: [{ socket: 'chimneyTop', fx: 'smokeSquare', rate: 2 }],
  stages: {
    66: [{ name: 'banner', hide: true }, { name: 'sigil', hide: true }, { name: 'postFRCap', hide: true },
      { name: 'rubble66', op: 'box', size: [0.6, 0.3, 0.5], at: [W / 2 + 0.6, 0.15, 1.6], rot: [0, 25, 0], material: 'brick', color: '#9c4a2f' }],
    33: [{ name: 'banner', hide: true }, { name: 'sigil', hide: true }, { name: 'postFRCap', hide: true }, { name: 'postBLCap', hide: true }, { name: 'pole', hide: true },
      { name: 'chimney', profile: [[0.7, H + 1.1], [0.66, H + 1.7], [0.4, H + 1.75], [0, H + 1.6]] }, { name: 'bellowsBagR', hide: true },
      { name: 'dome', profile: [[1.8, H], [1.75, H + 0.4], [1.47, H + 0.8], [1.1, H + 0.95], [0.6, H + 1.0]] },
      { name: 'rubble33', op: 'box', size: [0.7, 0.34, 0.6], at: [W / 2 + 0.7, 0.17, 1.4], rot: [0, 25, 0], material: 'brick', color: '#9c4a2f' },
      { name: 'rubble33b', op: 'box', size: [0.5, 0.26, 0.4], at: [-W / 2 - 0.5, 0.13, -1.2], rot: [0, -15, 0], material: 'brass', color: '#b8862f' }],
    0: [{ name: 'banner', hide: true }, { name: 'sigil', hide: true }, { name: 'pole', hide: true }, { name: 'chimney', hide: true }, { name: 'dome', hide: true },
      { name: 'domeRing', hide: true }, { name: 'roof', hide: true }, { name: 'trimF', hide: true }, { name: 'trimL', hide: true }, { name: 'kilnGlow', hide: true },
      { name: 'windowR1', hide: true }, { name: 'windowR2', hide: true }, { name: 'bellowsBagR', hide: true },
      { name: 'postFRCap', hide: true }, { name: 'postBLCap', hide: true }, { name: 'postFLCap', hide: true }, { name: 'postBRCap', hide: true },
      { name: 'walls', shape: archWall(W, 1.9, A, YS - 0.3) }, { name: 'wallL', size: [W / 2 - A, 1.9, D], at: [-(W / 2 + A) / 2, 0.95, 0] },
      { name: 'wallR', size: [W / 2 - A, 2.3, D], at: [(W / 2 + A) / 2, 1.15, 0] }, { name: 'postFL', size: [0.62, 1.6, 0.62], at: [-W / 2, 0.8, D / 2] },
      { name: 'postFR', size: [0.62, 2.2, 0.62], at: [W / 2, 1.1, D / 2] }, { name: 'archFront', hide: true },
      { name: 'rubble0', op: 'box', size: [1.0, 0.4, 0.8], at: [W / 2 + 0.8, 0.2, 1.4], rot: [0, 25, 0], material: 'brick', color: '#9c4a2f' },
      { name: 'rubble0b', op: 'box', size: [0.8, 0.35, 0.6], at: [-W / 2 - 0.6, 0.17, -1.2], rot: [0, -15, 0], material: 'brick', color: '#5a2e22' }],
  },
  variants: { holdFast: shellParts('emberhold', 3.4, 6.0) },
};
