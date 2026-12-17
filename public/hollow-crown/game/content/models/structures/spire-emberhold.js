// Emberhold Spire (base guard tower), from refs/locked/structures/emb-towers.webp (right tower), BIBLE 7.1.
// Tall brass-capped lighthouse of pale brick: a stone drum with a door, a ledge, a tapering octagonal
// shaft with a lit window strip on every face, a gallery, the glowing lantern and a ribbed brass dome.
// Units: about 1 = 45 sheet px (as the Watch). displayHeight fitted to the 55 to 70 px band.
import { EMBER_PALETTE, MATS, shellParts, widen } from './_common.js';

const oct = { seg: 8 };
const R0 = 1.04, R1 = 0.8, Y0 = 1.5, Y1 = 4.9; // shaft radius and height at its foot and top
// one lit window strip on each of the 8 faces, tilted with the taper
const windows = [];
for (let i = 0; i < 8; i++) {
  const a = (i + 0.5) * 45, rad = (a * Math.PI) / 180, rm = ((R0 + R1) / 2) * Math.cos(Math.PI / 8) + 0.02;
  const tilt = (Math.atan2(R0 - R1, Y1 - Y0) * 180) / Math.PI;
  windows.push({ name: `window${i}`, op: 'box', size: [0.2, 2.9, 0.06], at: [Math.sin(rad) * rm, (Y0 + Y1) / 2, Math.cos(rad) * rm], rot: [tilt, a, 0],
    material: 'glow', color: '#ffd27a', emissive: 1, paint: { pattern: 'bands', colors: ['#ffd27a', '#ffd27a', '#ffd27a', '#c8703f'], scale: 0.09 } });
}
export default {
  id: 'spire-emberhold',
  ref: { file: 'structures/emb-towers.webp', views: { threeQuarter: { rect: [690, 30, 150, 370], ignore: [[680, 280, 30, 120], [812, 362, 40, 40], [790, 390, 60, 12]] } }, bg: '#2d3144', px: 3, pitch: 24, yaw: 15 },
  kind: 'structure', displayHeight: 5.8,
  materials: MATS,
  palette: EMBER_PALETTE,
  // widen(0.9): fitted on the silhouette (IoU)
  parts: widen([
    { name: 'drum', op: 'lathe', ...oct, profile: [[1.18, 0], [1.18, 1.2], [1.12, 1.22]], material: 'stone', color: '#e8a15a',
      bands: [{ y: [0, 0.16], color: '#c8703f' }] },
    { name: 'ledge', op: 'lathe', ...oct, profile: [[1.24, 1.2], [1.24, 1.48], [R0, 1.5]], material: 'brick', color: '#c8703f',
      bands: [{ y: [1.2, 1.28], color: '#9c4a2f' }] },
    { name: 'shaft', op: 'lathe', ...oct, profile: [[R0, Y0], [R1, Y1]], material: 'brick', color: '#e8a15a', smooth: false },
    ...windows,
    { name: 'gallery', op: 'lathe', ...oct, profile: [[R1, Y1], [1.0, 5.0], [1.0, 5.45], [0, 5.47]], material: 'brick', color: '#c8703f',
      bands: [{ y: [4.85, 5.05], color: '#9c4a2f' }] },
    { name: 'lantern', op: 'lathe', ...oct, profile: [[0.9, 5.44], [0.9, 6.05], [0, 6.07]], material: 'glow', color: '#ffd27a', emissive: 1,
      paint: { pattern: 'stripes', colors: ['#ffd27a', '#ffd27a', '#9c4a2f'], scale: 0.2, round: true, radius: 0.9 } },
    { name: 'eave', op: 'lathe', ...oct, profile: [[0.92, 6.03], [1.02, 6.1], [1.02, 6.22], [0, 6.25]], material: 'brass', color: '#8a5a3a' },
    { name: 'dome', op: 'lathe', ...oct, profile: [[0.98, 6.2], [0.92, 6.6], [0.7, 6.95], [0.36, 7.16], [0, 7.22]], material: 'brass', color: '#b8862f',
      paint: { pattern: 'stripes', colors: ['#b8862f', '#b8862f', '#8a5a3a'], scale: 0.26, round: true, radius: 0.9 } },
    { name: 'knob', op: 'cone', r: 0.12, h: 0.42, seg: 6, at: [0, 7.4, 0], material: 'brass', color: '#b8862f' },
    { name: 'door', op: 'box', size: [0.42, 0.85, 0.1], at: [0.62, 0.55, 0.92], rot: [0, 33, 0], material: 'wood', color: '#241c34' },
    { name: 'doorArch', op: 'torus', R: 0.25, r: 0.06, seg: 8, seg2: 4, at: [0.62, 0.95, 0.94], rot: [90, 33, 0], material: 'brick', color: '#c8703f' },
    { name: 'step', op: 'box', size: [0.66, 0.14, 0.44], at: [0.74, 0.07, 1.3], rot: [0, 33, 0], material: 'stone', color: '#bdb6a8' },
  ], 0.9),
  sockets: { lantern: { at: [0, 5.75, 0] }, shot: { at: [0, 5.8, 0] }, windows: { at: [0, 3.2, 0] } },
  lights: [
    { socket: 'lantern', color: '#ffd27a', radius: 8, intensity: 1, steps: 4, flicker: 0.06 },
    { socket: 'windows', color: '#ffb347', radius: 3, intensity: 0.5, steps: 3 },
  ],
  beam: { socket: 'lantern', color: '#ffd27a', period: 14, phase: 3, start: 2, length: 7, count: 3, radius: 1.6, intensity: 0.8, steps: 3 },
  stages: Object.fromEntries(Object.entries({
    66: [{ name: 'knob', hide: true }, { name: 'window2', hide: true },
      { name: 'rubble66', op: 'box', size: [0.4, 0.22, 0.3], at: [1.5, 0.11, 0.4], rot: [0, 30, 0], material: 'brick', color: '#e8a15a' }],
    33: [{ name: 'knob', hide: true }, { name: 'window2', hide: true }, { name: 'window3', hide: true }, { name: 'window4', hide: true },
      { name: 'dome', profile: [[0.98, 6.2], [0.9, 6.6], [0.45, 6.7], [0, 6.75]] },
      { name: 'rubble33', op: 'box', size: [0.5, 0.26, 0.4], at: [1.5, 0.13, 0.6], rot: [0, 30, 0], material: 'brass', color: '#b8862f' },
      { name: 'rubble33b', op: 'box', size: [0.35, 0.2, 0.3], at: [-1.4, 0.1, 0.8], rot: [0, -20, 0], material: 'brick', color: '#c8703f' }],
    0: [{ name: 'knob', hide: true }, { name: 'dome', hide: true }, { name: 'eave', hide: true }, { name: 'lantern', hide: true }, { name: 'gallery', hide: true },
      ...windows.map((w) => ({ name: w.name, hide: true })),
      { name: 'shaft', profile: [[R0, Y0], [0.98, 2.4], [0.95, 2.9], [0, 2.0]] },
      { name: 'rubble0', op: 'box', size: [0.6, 0.3, 0.5], at: [1.6, 0.15, 0.5], rot: [0, 30, 0], material: 'brick', color: '#e8a15a' },
      { name: 'rubble0b', op: 'box', size: [0.5, 0.25, 0.4], at: [-1.5, 0.12, 0.8], rot: [0, -20, 0], material: 'brick', color: '#c8703f' }],
  }).map(([k, v]) => [k, widen(v, 0.9)])),
  variants: { holdFast: shellParts('emberhold', 1.5, 7.5) },
};
