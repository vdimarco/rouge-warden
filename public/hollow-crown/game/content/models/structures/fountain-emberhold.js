// Emberhold fountain (the base where heroes heal), from refs/locked/structures/emb-fountain.webp.
// A round two-step stone basin of teal water on a terracotta tile ring, with four brass fire bowls on
// stone pillars around it (left, back, right, front) and steam rising from the water.
// Units: 1 = about 40 sheet px. The fountain's radius is 3 tiles (content/structures.js), so the tile
// ring (model radius 3.3) is scaled to about 2.9 tiles.
import { EMBER_PALETTE, MATS, shellParts } from './_common.js';

const R = 3.3; // tile ring radius
const PIL = 2.48; // pillar distance from the middle
const DIRS = [['L', 180], ['B', 270], ['R', 0], ['F', 90]];
const at = (a, d, y) => [+(Math.cos((a * Math.PI) / 180) * d).toFixed(3), y, +(Math.sin((a * Math.PI) / 180) * d).toFixed(3)];

// one pillar with a brass bowl and its fire
function pillar(k, a) {
  return [
    { name: `pillar${k}`, op: 'box', size: [0.62, 1.3, 0.62], at: at(a, PIL, 0.65), rot: [0, -a, 0], material: 'stone', color: '#5d605c',
      paint: { pattern: 'bricks', colors: ['#5d605c', '#48464c'], scale: 0.3, rowHeight: 0.22 } },
    { name: `pillarCap${k}`, op: 'box', size: [0.72, 0.12, 0.72], at: at(a, PIL, 1.34), rot: [0, -a, 0], material: 'stone', color: '#979779' },
    { name: `bowl${k}`, op: 'lathe', seg: 10, profile: [[0.2, 1.4], [0.42, 1.55], [0.5, 1.82], [0.4, 1.84]], at: at(a, PIL, 0), material: 'brass', color: '#b8862f',
      bands: [{ y: [1.7, 1.84], color: '#e8a15a' }] },
    { name: `fire${k}`, op: 'cone', r: 0.3, h: 0.62, seg: 6, at: at(a, PIL, 2.1), material: 'glow', color: '#ffb347', emissive: 1 },
  ];
}

export default {
  id: 'fountain-emberhold',
  ref: {
    file: 'structures/emb-fountain.webp', bg: '#282c4b', px: 3, pitch: 34, yaw: 0,
    // keep: the basin, the tile ring and the bowls (not the steam squares or the drop shadow)
    views: { threeQuarter: { rect: [380, 200, 280, 192], keep: [{ e: [514, 317, 122, 70] }, [440, 240, 150, 30], [405, 240, 42, 60], [490, 203, 38, 45], [585, 232, 40, 55]] } },
  },
  kind: 'structure', displayHeight: 2.7, // 2.1 before the fountain playtest ("more obvious"): drawn 1.3 times larger
  screenHeight: null, // no game camera height target (none in BUILD_PLAN G2c)
  materials: MATS,
  palette: EMBER_PALETTE,
  parts: [
    { name: 'tiles', op: 'cylinder', r: R, h: 0.12, seg: 16, at: [0, 0.06, 0], material: 'clay', color: '#c8703f',
      paint: { pattern: 'bricks', colors: ['#c8703f', '#9c4a2f'], scale: 0.4, rowHeight: 0.4 } },
    { name: 'basinLow', op: 'lathe', seg: 16, profile: [[2.45, 0.1], [2.45, 0.5], [2.2, 0.55]], material: 'stone', color: '#5d605c',
      paint: { pattern: 'bricks', colors: ['#5d605c', '#48464c'], scale: 0.35, rowHeight: 0.2, round: true, radius: 2.45 } },
    { name: 'basinHigh', op: 'lathe', seg: 16, profile: [[2.15, 0.5], [2.15, 0.95], [1.95, 1.0], [1.7, 1.0], [1.7, 0.8]], material: 'stone', color: '#979779',
      paint: { pattern: 'bricks', colors: ['#979779', '#5d605c'], scale: 0.35, rowHeight: 0.22, round: true, radius: 2.15 } },
    { name: 'water', op: 'cylinder', r: 1.72, h: 0.05, seg: 16, at: [0, 0.86, 0], material: 'water', color: '#3d818c', emissive: 0.35,
      bands: [{ y: [0.8, 0.9], color: '#5fa8c0' }] },
    ...DIRS.flatMap(([k, a]) => pillar(k, a)),
  ],
  sockets: {
    water: { at: [0, 0.9, 0] },
    ...Object.fromEntries(DIRS.map(([k, a]) => [`bowl${k}`, { at: at(a, PIL, 2.0) }])),
  },
  lights: [
    { socket: 'water', color: '#5fa8c0', radius: 4, intensity: 0.6, steps: 3, pulse: 4, pulseDepth: 0.2 },
    { socket: 'bowlF', color: '#ffb347', radius: 3, intensity: 0.8, steps: 3, flicker: 0.1 },
    { socket: 'bowlL', color: '#ffb347', radius: 3, intensity: 0.8, steps: 3, flicker: 0.1 },
    { socket: 'bowlR', color: '#ffb347', radius: 3, intensity: 0.8, steps: 3, flicker: 0.1 },
  ],
  emitters: [{ socket: 'water', fx: 'smokeSquare', rate: 2 }, ...DIRS.map(([k]) => ({ socket: `bowl${k}`, fx: 'emberSpark', rate: 0.6 }))],
  // The fountain is not attacked in play; the stages are kept for the shared contract (crumbled rim,
  // fires out, dry basin).
  stages: {
    66: [{ name: 'fireB', hide: true }, { name: 'chip66', op: 'box', size: [0.35, 0.2, 0.3], at: [2.9, 0.22, 1.2], rot: [0, 25, 0], material: 'stone', color: '#5d605c' }],
    33: [{ name: 'fireB', hide: true }, { name: 'fireL', hide: true }, { name: 'bowlB', hide: true },
      { name: 'water', color: '#2f6a8a', emissive: 0.1 },
      { name: 'chip33', op: 'box', size: [0.45, 0.25, 0.35], at: [2.9, 0.22, 1.2], rot: [0, 25, 0], material: 'stone', color: '#5d605c' }],
    0: [...DIRS.map(([k]) => ({ name: `fire${k}`, hide: true })), { name: 'bowlB', hide: true }, { name: 'bowlL', hide: true }, { name: 'water', hide: true },
      { name: 'pillarB', size: [0.62, 0.6, 0.62], at: at(270, PIL, 0.3) }, { name: 'pillarCapB', hide: true },
      { name: 'chip0', op: 'box', size: [0.5, 0.3, 0.4], at: [-2.9, 0.2, 1.4], rot: [0, -20, 0], material: 'stone', color: '#5d605c' }],
  },
  variants: { holdFast: shellParts('emberhold', 3.2, 2.4) },
};
