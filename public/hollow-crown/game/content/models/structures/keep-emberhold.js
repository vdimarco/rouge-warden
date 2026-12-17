// Emberhold Keep (inner tower), from refs/locked/structures/emb-towers.webp (middle tower), BIBLE 7.1.
// Taller brick lighthouse with two brass bands round the shaft, an orange gallery ledge, the glowing
// brazier lantern under a ribbed brass dome with a knob, banner arm with the broken-ring sigil, door.
// Units: about 1 = 45 sheet px (as the Watch). displayHeight fitted to the 55 to 70 px band.
import { EMBER_PALETTE, MATS, shellParts } from './_common.js';

const oct = { seg: 8 };
export default {
  id: 'keep-emberhold',
  ref: { file: 'structures/emb-towers.webp', views: { threeQuarter: { rect: [430, 80, 210, 385], ignore: [[420, 330, 34, 78], [420, 408, 23, 60], [586, 428, 54, 40], [560, 458, 80, 10]] } }, bg: '#2d3144', px: 3, pitch: 22, yaw: 25 },
  kind: 'structure', displayHeight: 5.5,
  materials: MATS,
  palette: EMBER_PALETTE,
  parts: [
    { name: 'plinth', op: 'lathe', ...oct, profile: [[1.36, 0], [1.36, 0.42], [1.3, 0.48]], material: 'stone', color: '#979779',
      bands: [{ y: [0, 0.2], color: '#5d605c' }] },
    { name: 'shaft', op: 'lathe', ...oct, profile: [[1.32, 0.48], [1.2, 4.75]], material: 'brick', color: '#9c4a2f',
      paint: { pattern: 'bricks', colors: ['#9c4a2f', '#5a2e22'], scale: 0.4, rowHeight: 0.2, round: true, radius: 1.2, odd: 0.22 }, smooth: false },
    { name: 'bandLow', op: 'lathe', ...oct, profile: [[1.33, 2.62], [1.33, 3.2], [1.2, 3.22]], material: 'brass', color: '#b8862f',
      bands: [{ y: [2.62, 2.75], color: '#8a5a3a' }] },
    { name: 'bandHigh', op: 'lathe', ...oct, profile: [[1.31, 3.26], [1.31, 3.84], [1.2, 3.86]], material: 'brass', color: '#b8862f',
      bands: [{ y: [3.26, 3.39], color: '#8a5a3a' }] },
    { name: 'gallery', op: 'lathe', ...oct, profile: [[1.2, 4.75], [1.34, 4.85], [1.34, 5.22], [0, 5.24]], material: 'clay', color: '#c8703f',
      bands: [{ y: [4.7, 4.9], color: '#9c4a2f' }] },
    { name: 'lantern', op: 'lathe', ...oct, profile: [[1.01, 5.2], [1.01, 6.3], [0, 6.32]], material: 'glow', color: '#ffd27a', emissive: 1,
      paint: { pattern: 'stripes', colors: ['#ffd27a', '#ffd27a', '#8a5a3a'], scale: 0.22, round: true, radius: 1.0 } },
    { name: 'eave', op: 'lathe', ...oct, profile: [[1.04, 6.28], [1.28, 6.38], [1.28, 6.56], [0, 6.6]], material: 'brass', color: '#8a5a3a' },
    { name: 'dome', op: 'lathe', ...oct, profile: [[1.21, 6.56], [1.14, 6.95], [0.9, 7.35], [0.5, 7.62], [0, 7.7]], material: 'brass', color: '#b8862f',
      paint: { pattern: 'stripes', colors: ['#b8862f', '#b8862f', '#8a5a3a'], scale: 0.3, round: true, radius: 1.0 } },
    { name: 'knob', op: 'sphere', r: 0.16, level: 1, at: [0, 7.82, 0], material: 'brass', color: '#b8862f' },
    { name: 'arm', op: 'box', size: [1.5, 0.12, 0.12], at: [1.25, 3.95, 0.15], material: 'iron', color: '#4a4f57' },
    { name: 'armCap', op: 'box', size: [0.14, 0.4, 0.14], at: [1.95, 4.0, 0.15], material: 'brass', color: '#b8862f' },
    { name: 'banner', op: 'extrude', shape: [[-0.34, 0], [0.34, 0], [0.34, -1.8], [0, -2.1], [-0.34, -1.8]], depth: 0.06, at: [1.7, 3.85, 0.22], rot: [0, -12, 0], material: 'cloth', color: '#7a1f24' },
    { name: 'sigil', op: 'torus', R: 0.16, r: 0.04, seg: 8, seg2: 4, at: [1.71, 3.0, 0.27], rot: [90, -12, 0], material: 'brass', color: '#b8862f' },
    { name: 'door', op: 'box', size: [0.46, 0.9, 0.12], at: [0.55, 0.95, 1.13], rot: [0, 22, 0], material: 'wood', color: '#2b1d1a' },
    { name: 'doorArch', op: 'torus', R: 0.28, r: 0.07, seg: 8, seg2: 4, at: [0.55, 1.4, 1.15], rot: [90, 22, 0], material: 'brick', color: '#c8703f' },
    { name: 'step', op: 'box', size: [0.7, 0.16, 0.5], at: [0.66, 0.08, 1.6], rot: [0, 22, 0], material: 'stone', color: '#bdb6a8' },
  ],
  sockets: { lantern: { at: [0, 5.75, 0] }, shot: { at: [0, 5.9, 0] } },
  lights: [{ socket: 'lantern', color: '#ffd27a', radius: 7.5, intensity: 1, steps: 4, flicker: 0.08 }],
  beam: { socket: 'lantern', color: '#ffd27a', period: 12, phase: 1.5, start: 2, length: 6.5, count: 3, radius: 1.6, intensity: 0.8, steps: 3 },
  emitters: [{ socket: 'lantern', fx: 'emberSpark', rate: 1 }],
  stages: {
    66: [{ name: 'knob', hide: true }, { name: 'rubble66', op: 'box', size: [0.4, 0.25, 0.3], at: [1.7, 0.12, 0.5], rot: [0, 30, 0], material: 'brick', color: '#9c4a2f' }],
    33: [{ name: 'knob', hide: true }, { name: 'banner', hide: true }, { name: 'sigil', hide: true },
      { name: 'dome', profile: [[1.21, 6.56], [1.1, 7.0], [0.55, 7.1], [0, 7.15]] }, { name: 'bandHigh', hide: true },
      { name: 'rubble33', op: 'box', size: [0.5, 0.3, 0.4], at: [1.7, 0.15, 0.7], rot: [0, 30, 0], material: 'brass', color: '#b8862f' },
      { name: 'rubble33b', op: 'box', size: [0.35, 0.22, 0.3], at: [-1.6, 0.11, 0.9], rot: [0, -20, 0], material: 'brick', color: '#5a2e22' }],
    0: [{ name: 'knob', hide: true }, { name: 'banner', hide: true }, { name: 'sigil', hide: true }, { name: 'dome', hide: true }, { name: 'eave', hide: true },
      { name: 'lantern', hide: true }, { name: 'gallery', hide: true }, { name: 'bandHigh', hide: true }, { name: 'arm', hide: true }, { name: 'armCap', hide: true },
      { name: 'shaft', profile: [[1.32, 0.48], [1.28, 1.8], [1.24, 2.5], [0, 1.5]] },
      { name: 'bandLow', profile: [[1.33, 1.9], [1.33, 2.3], [1.2, 2.32]], bands: [{ y: [1.9, 2.0], color: '#8a5a3a' }] },
      { name: 'rubble0', op: 'box', size: [0.6, 0.3, 0.5], at: [1.8, 0.15, 0.6], rot: [0, 30, 0], material: 'brick', color: '#9c4a2f' },
      { name: 'rubble0b', op: 'box', size: [0.5, 0.25, 0.4], at: [-1.7, 0.12, 0.9], rot: [0, -20, 0], material: 'brick', color: '#5a2e22' }],
  },
  variants: { holdFast: shellParts('emberhold', 1.7, 7.9) },
};
