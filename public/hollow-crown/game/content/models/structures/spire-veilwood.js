// Veilwood Spire (the tower by the Bloomstone), from refs/structures/vei-towers.webp (right), BIBLE 7.1.
// A tall teal crystal obelisk with dark roots wound round it in three spirals, spreading out over a
// ring of stones at the foot. The crystal glows and its light pulses slowly.
// The sheet is not locked, so its IoU is reported only. Units: 1 = about 40 sheet px.
import { VEIL_PALETTE, MATS, shellParts } from './_common.js';
import { stoneBase, roots } from './_veil.js';

// obelisk radius at height y (follows the lathe profile below)
const PROF = [[1.0, 0.4], [1.05, 2.0], [0.88, 5.0], [0.58, 7.4], [0.22, 8.6], [0, 9.2]];
const rAt = (y) => {
  for (let i = 1; i < PROF.length; i++) if (y <= PROF[i][1]) { const [r0, y0] = PROF[i - 1], [r1, y1] = PROF[i]; return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0); }
  return 0;
};
// a root wound round the obelisk: `turns` turns from y0 to y1, starting at angle a0 (degrees)
function wrap(name, a0, y0, y1, turns) {
  const path = [], n = 14;
  for (let k = 0; k <= n; k++) {
    const t = k / n, y = y0 + (y1 - y0) * t, a = ((a0 + turns * 360 * t) * Math.PI) / 180, r = rAt(y) + 0.1;
    path.push([+(Math.cos(a) * r).toFixed(3), +y.toFixed(3), +(Math.sin(a) * r).toFixed(3)]);
  }
  return { name, op: 'sweep', shape: [[-0.16, -0.12], [0.16, -0.12], [0.12, 0.12], [-0.12, 0.12]], path, material: 'bark', color: '#2a1d1c' };
}

export default {
  id: 'spire-veilwood',
  ref: {
    file: 'structures/vei-towers.webp', locked: false, bg: '#313851', px: 3, pitch: 26, yaw: 0,
    views: { threeQuarter: { rect: [690, 72, 220, 405], keep: [[690, 72, 220, 360], { e: [800, 440, 105, 32] }] } },
  },
  kind: 'structure', displayHeight: 5.6,
  materials: MATS,
  palette: VEIL_PALETTE,
  parts: [
    stoneBase(1.7, 0.45),
    ...roots(8, 2.5, 1.5),
    { name: 'obelisk', op: 'lathe', seg: 6, profile: PROF, material: 'crystal', color: '#5ff2e0', emissive: 0.85, smooth: false,
      paint: { pattern: 'stripes', colors: ['#5ff2e0', '#5ff2e0', '#3d818c', '#c8fff4'], scale: 0.3 } },
    wrap('wrapA', 0, 0.8, 7.6, 1.3), wrap('wrapB', 120, 0.8, 7.2, 1.2), wrap('wrapC', 240, 0.8, 6.8, 1.1),
  ],
  sockets: { core: { at: [0, 4.0, 0] }, shot: { at: [0, 7.5, 0] } },
  lights: [
    { socket: 'core', color: '#5ff2e0', radius: 7, intensity: 1, steps: 4, pulse: 3.5, pulseDepth: 0.3 },
  ],
  emitters: [{ socket: 'core', fx: 'sporeSquare', rate: 0.8 }],
  // 66: the tip cracks off; 33: a wrap root breaks away and the crystal dims; 0: a broken crystal
  // stump in the torn roots.
  stages: {
    66: [{ name: 'obelisk', profile: [[1.0, 0.4], [1.05, 2.0], [0.88, 5.0], [0.58, 7.4], [0.3, 8.1], [0, 8.2]] },
      { name: 'tip66', op: 'lathe', seg: 6, profile: [[0, 0], [0.22, 0.2], [0, 0.8]], at: [1.9, 0.1, 1.2], rot: [0, 0, 70], material: 'crystal', color: '#5ff2e0', emissive: 0.6 }],
    33: [{ name: 'obelisk', profile: [[1.0, 0.4], [1.05, 2.0], [0.88, 5.0], [0.6, 6.4], [0.3, 6.9], [0, 7.0]], color: '#3d818c', emissive: 0.5 },
      { name: 'wrapA', hide: true },
      { name: 'tip33', op: 'lathe', seg: 6, profile: [[0, 0], [0.4, 0.3], [0, 1.4]], at: [2.0, 0.2, 1.2], rot: [0, 0, 75], material: 'crystal', color: '#3d818c', emissive: 0.4 },
      { name: 'log33', op: 'cylinder', r: 0.15, h: 1.8, seg: 6, at: [-1.6, 0.18, 1.3], rot: [0, 30, 90], material: 'bark', color: '#2a1d1c' }],
    0: [{ name: 'obelisk', profile: [[1.0, 0.4], [1.05, 1.6], [0.8, 2.3], [0.3, 2.1], [0, 2.0]], color: '#3d818c', emissive: 0.1 },
      { name: 'wrapA', hide: true }, { name: 'wrapB', hide: true }, { name: 'wrapC', path: [[1.1, 0.8, 0], [0.9, 1.6, 0.6], [0.2, 2.2, 1.0], [-0.6, 2.4, 1.3]] },
      { name: 'chunk0', op: 'lathe', seg: 6, profile: [[0, 0], [0.5, 0.3], [0, 1.6]], at: [2.0, 0.2, 1.0], rot: [0, 0, 80], material: 'crystal', color: '#3d818c' },
      { name: 'chunk0b', op: 'lathe', seg: 6, profile: [[0, 0], [0.35, 0.25], [0, 1.0]], at: [-1.8, 0.2, 1.3], rot: [0, 0, -75], material: 'crystal', color: '#3d818c' }],
  },
  variants: { holdFast: shellParts('veilwood', 2.0, 9.4) },
};
