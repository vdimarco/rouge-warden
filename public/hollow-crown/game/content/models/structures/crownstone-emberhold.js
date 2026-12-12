// Emberhold Crownstone, the Hearthstone, from refs/locked/structures/emb-heart.webp and emb-heart-stages.webp,
// BIBLE 7.1. An amber shard the size of a house in an open brass cage on a round brick plinth with a
// stone ring, three fire bowls and two banners on the cage arms; the strongest warm light on the map
// (radius 14, 4 steps). Stages (BIBLE 7.1, emb-heart-stages): 66 cracks, a bent bar, fallen bricks;
// 33 more cracks, the shard tip broken off onto the ring, grey bent bars; 0 a rubble ring with snapped
// bars and one banner. Units: about 1 = 45 sheet px.
import { EMBER_PALETTE, MATS, shellParts } from './_common.js';

const SH = [[0.85, 0.9], [1.2, 2.6], [1.15, 4.4], [0.75, 6.0], [0.28, 7.1], [0, 7.4]]; // shard profile
const ring = (name, y, R, r = 0.11) => ({ name, op: 'torus', R, r, seg: 16, seg2: 4, at: [0, y, 0], material: 'brass', color: '#b8862f' });
const bars = [];
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
  bars.push({ name: `bar${i}`, op: 'box', size: [0.16, 3.9, 0.16], at: [+(Math.sin(a) * 1.92).toFixed(3), 2.95, +(Math.cos(a) * 1.92).toFixed(3)], rot: [0, (a * 180) / Math.PI, 0], material: 'brass', color: '#b8862f' });
}
// the two big open arms of the cage: from the top ring out and up, then down to the plinth
const armPath = (s) => [[s * 1.85, 4.9, 0], [s * 2.25, 5.9, 0], [s * 2.55, 6.4, 0], [s * 2.75, 6.1, 0], [s * 2.75, 4.0, 0], [s * 2.6, 1.0, 0]];
const BAR = [[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1]];
const bowl = (name, a) => {
  const x = +(Math.sin(a) * 3.35).toFixed(3), z = +(Math.cos(a) * 3.35).toFixed(3);
  return [
    { name, op: 'lathe', seg: 8, profile: [[0.42, 0], [0.44, 0.5], [0.36, 0.52], [0.36, 0.4], [0, 0.4]], at: [x, 0, z], material: 'brick', color: '#5a2e22',
      bands: [{ y: [0.38, 0.55], color: '#b8862f' }] },
    { name: name + 'Fire', op: 'cone', r: 0.24, h: 0.42, seg: 5, at: [x, 0.6, z], material: 'glow', color: '#ffd27a', emissive: 1 },
  ];
};
const cracks = (n, seed) => Array.from({ length: n }, (_, i) => {
  const a = ((i * 137 + seed) % 360), y = 2.2 + ((i * 53 + seed) % 30) / 10;
  const rad = (a * Math.PI) / 180, rr = 1.18;
  return { name: `crack${seed}_${i}`, op: 'box', size: [0.08, 0.9, 0.05], at: [+(Math.sin(rad) * rr).toFixed(3), y, +(Math.cos(rad) * rr).toFixed(3)], rot: [0, a, 18 - (i % 3) * 18], material: 'crystal', color: '#8a5a3a' };
});
const chunk = (name, x, z, s) => ({ name, op: 'lathe', seg: 5, profile: [[s, 0], [s * 0.8, s * 0.9], [0, s * 1.5]], at: [x, 0.95, z], rot: [0, 20, 25], smooth: false, material: 'crystal', color: '#ffd27a', emissive: 0.7 });
const brickBit = (name, x, z, s = 0.34) => ({ name, op: 'box', size: [s, s * 0.6, s * 0.8], at: [x, s * 0.3, z], rot: [0, 35, 0], material: 'brick', color: '#9c4a2f' });
const hide = (...names) => names.map((name) => ({ name, hide: true }));

export default {
  id: 'crownstone-emberhold',
  ref: {
    file: 'structures/emb-heart.webp', bg: '#0e0f24', px: 3, pitch: 27, yaw: 0,
    // keep: the plinth ring and everything standing on it (the ground pool around it is light, not the model)
    views: { threeQuarter: { rect: [340, 60, 340, 410], keep: [{ e: [513, 383, 162, 76] }, { p: [[352, 383], [350, 330], [377, 300], [377, 132], [398, 112], [430, 125],
      [470, 120], [515, 76], [560, 125], [590, 150], [600, 195], [642, 200], [642, 310], [680, 330], [675, 383]] }, [485, 383, 46, 80]] } },
    // the four damage stages, side by side in emb-heart-stages
    stageViews: {
      66: { file: 'structures/emb-heart-stages.webp', rect: [290, 175, 210, 230], bg: '#0e0f22', keep: [{ e: [397, 341, 94, 43] }, { p: [[303, 341], [310, 310], [332, 300], [335, 260], [322, 258], [322, 215], [338, 203],
        [350, 225], [373, 215], [397, 183], [417, 200], [433, 218], [437, 240], [462, 248], [467, 260], [462, 300], [480, 318], [490, 341]] }] },
      33: { file: 'structures/emb-heart-stages.webp', rect: [545, 175, 210, 230], bg: '#0e0f22', keep: [{ e: [648, 340, 98, 46] }, { p: [[553, 340], [572, 230], [580, 205], [612, 205], [648, 182], [700, 200], [716, 230], [745, 340]] }] },
      0: { file: 'structures/emb-heart-stages.webp', rect: [790, 195, 210, 210], bg: '#0e0f22', pitch: 42, yaw: 0, keep: [{ e: [893, 333, 82, 54] }, [838, 203, 112, 100], [806, 218, 30, 64]] },
    },
    // the ground pool of emb-heart, for the step count: centre and rays (dx, dy, start px)
    pool: { file: 'structures/emb-heart.webp', c: [513, 383], bg: [35, 36, 61], rays: [[1, 0, 165], [-1, 0, 165], [1, 0.3, 165], [-1, 0.3, 165], [1, -0.25, 165], [-1, -0.25, 165], [0, 1, 80]], ours: 3.7 },
  },
  kind: 'structure', displayHeight: 6.2,
  // game camera height target in px (about 90, BUILD_PLAN G2c); compare.mjs reads it once E4 adds recipe targets
  screenHeight: [85, 95],
  materials: MATS,
  palette: EMBER_PALETTE,
  parts: [
    { name: 'stoneRing', op: 'lathe', seg: 16, profile: [[3.6, 0], [3.6, 0.2], [2.7, 0.24]], material: 'stone', color: '#979779',
      paint: { pattern: 'stripes', colors: ['#979779', '#5d605c'], scale: 0.7, round: true, radius: 3.4 } },
    { name: 'drum', op: 'lathe', seg: 16, profile: [[2.55, 0], [2.55, 0.95], [2.2, 1.0]], material: 'brick', color: '#9c4a2f',
      paint: { pattern: 'bricks', colors: ['#9c4a2f', '#5a2e22'], scale: 0.5, rowHeight: 0.24, round: true, radius: 2.5, odd: 0.3 }, smooth: false },
    { name: 'drumTop', op: 'lathe', seg: 16, profile: [[2.3, 0.95], [2.3, 1.08], [0, 1.1]], material: 'brass', color: '#b8862f' },
    { name: 'shard', op: 'lathe', seg: 6, profile: SH, at: [0, 0, 0], rot: [0, 10, 0], smooth: false, material: 'crystal', color: '#ffd27a', emissive: 1,
      paint: { pattern: 'bands', colors: ['#ffd27a', '#ffd27a', '#fff1c9', '#e8a15a'], scale: 0.5 } },
    ring('ringLow', 1.15, 2.0, 0.14), ring('ringMid', 2.6, 1.98), ring('ringHigh', 4.0, 2.05, 0.13), ring('ringTop', 4.9, 1.85),
    ...bars,
    { name: 'armL', op: 'sweep', shape: BAR, path: armPath(-1), material: 'brass', color: '#b8862f' },
    { name: 'armR', op: 'sweep', shape: BAR, path: armPath(1).map(([x, y, z]) => [x * 0.92, y * 0.82, z]), material: 'brass', color: '#b8862f' },
    { name: 'bannerL', op: 'extrude', shape: [[-0.26, 0], [0.26, 0], [0.26, -1.7], [0, -1.95], [-0.26, -1.7]], depth: 0.06, at: [-3.0, 6.0, 0.1], material: 'cloth', color: '#7a1f24' },
    { name: 'bannerR', op: 'extrude', shape: [[-0.36, 0], [0.36, 0], [0.36, -2.2], [0, -2.5], [-0.36, -2.2]], depth: 0.06, at: [2.85, 5.1, 0.3], rot: [0, -15, 0], material: 'cloth', color: '#7a1f24' },
    { name: 'sigilR', op: 'torus', R: 0.2, r: 0.05, seg: 8, seg2: 4, at: [2.86, 4.1, 0.37], rot: [90, -15, 0], material: 'brass', color: '#b8862f' },
    ...bowl('bowlF', 0), ...bowl('bowlL', (-2 * Math.PI) / 3 - 0.2), ...bowl('bowlR', (2 * Math.PI) / 3 + 0.2),
  ],
  sockets: { core: { at: [0, 1.3, 0] }, top: { at: [0, 7.4, 0] }, bowlF: { at: [0, 0.8, 3.35] } },
  lights: [
    { socket: 'core', color: '#ffd27a', radius: 14, intensity: 1.2, steps: 4, flicker: 0.04 },
    { socket: 'bowlF', color: '#ff8a2a', radius: 2.5, intensity: 0.6, steps: 3, flicker: 0.1 },
  ],
  emitters: [{ socket: 'top', fx: 'emberSpark', rate: 3 }],
  stages: {
    66: [...cracks(5, 11), { name: 'bar1', rot: [0, 67, 14] }, { name: 'bannerL', hide: true },
      brickBit('brick66a', 2.9, 1.6), brickBit('brick66b', -2.6, 2.2), brickBit('brick66c', 1.9, 2.9, 0.28)],
    33: [...cracks(9, 23), { name: 'shard', profile: [[0.85, 0.9], [1.2, 2.6], [1.15, 4.4], [0.85, 5.3], [0.4, 5.6], [0.6, 5.9], [0, 6.1]] },
      { name: 'bar1', rot: [0, 67, 14], color: '#5d605c', material: 'iron' }, { name: 'bar5', rot: [0, 247, -16], color: '#5d605c', material: 'iron' },
      { name: 'ringHigh', color: '#5d605c' }, { name: 'bannerL', hide: true },
      chunk('chunk33a', 1.5, 3.2, 0.36), chunk('chunk33b', 2.2, 2.6, 0.28), chunk('chunk33c', 0.7, 3.6, 0.22),
      brickBit('brick33a', 2.9, 1.6), brickBit('brick33b', -2.6, 2.2), brickBit('brick33c', -3.0, -0.4)],
    0: [...hide('shard', 'ringMid', 'ringHigh', 'ringTop', 'armL', 'armR', 'bannerR', 'sigilR', 'bowlFFire', 'bowlLFire', 'bowlRFire', 'drumTop', ...bars.map((b) => b.name)),
      { name: 'stoneRing', profile: [[3.96, 0], [3.96, 0.2], [2.7, 0.24]] }, // the ring is seen wider in the dead view
      { name: 'drum', profile: [[2.55, 0], [2.55, 0.75], [2.2, 0.85], [1.6, 0.5], [0, 0.45]] },
      // three snapped grey bars still standing at the back with a bent piece of ring across them
      { name: 'snapA', op: 'box', size: [0.2, 4.62, 0.2], at: [-0.98, 3.15, -1.8], rot: [0, 0, 3], material: 'iron', color: '#5d605c' },
      { name: 'snapB', op: 'box', size: [0.2, 5.06, 0.2], at: [-0.14, 3.37, -2.0], material: 'iron', color: '#5d605c' },
      { name: 'snapC', op: 'box', size: [0.2, 5.39, 0.2], at: [0.77, 3.48, -1.9], rot: [0, 0, -4], material: 'iron', color: '#5d605c' },
      { name: 'snapRing', op: 'sweep', shape: BAR, path: [[-0.84, 3.69, -1.9], [0, 3.91, -2.0], [0.84, 3.69, -1.9], [1.4, 3.25, -1.6]], material: 'iron', color: '#5d605c' },
      { name: 'snapBent', op: 'sweep', shape: BAR, path: [[1.33, 3.25, -1.6], [1.68, 4.02, -1.4], [2.1, 4.46, -1.2]], material: 'iron', color: '#5d605c' },
      { name: 'bannerL', at: [-3.4, 5.3, -1.0] },
      { name: 'pile', op: 'lathe', seg: 12, profile: [[2.2, 0.3], [1.7, 0.75], [0.9, 0.9], [0, 0.92]], jitter: 0.12, smooth: false, material: 'brick', color: '#5a2e22',
        paint: { pattern: 'noise', colors: ['#5a2e22', '#2b1d1a'], scale: 0.4 } },
      brickBit('brick0a', 2.9, 1.6), brickBit('brick0b', -2.6, 2.2), brickBit('brick0c', -3.0, -0.4), brickBit('brick0d', 1.0, 3.4), brickBit('brick0e', 3.2, -0.8)],
  },
  variants: { holdFast: shellParts('emberhold', 3.0, 7.8) },
};
