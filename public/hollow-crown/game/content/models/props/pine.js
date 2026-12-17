// Juniper, cedar and goldleaf. Each family shares one instanced mesh. The
// seeds, height and spread of the original map still set the forest skyline.
// Overlapping branch fans give each tree a dark skirt and a sunlit crown.
// Leaf clusters follow Raymond Schlitter, Pixelblog 15, Plant Life.
import { PROP_PALETTE } from './_palette.js';

export const PINE_SEEDS = { 'pine-b': 7, 'pine-c': 5, 'pine-d': 11, 'pine-e': 16 };
const cedars = {
  pine: [3.40, 1.00, ['#1a2a26', '#2d5837', '#406d48']],
  'pine-b': [2.76, 0.89, ['#1a2a26', '#21372c', '#2d5837']],
  'pine-c': [4.11, 0.87, ['#192737', '#21372c', '#2d5837', '#4f8a48']],
  'pine-d': [3.04, 1.06, ['#6a4a30', '#c8703f', '#e8a15a', '#ffb347']],
  'pine-e': [3.72, 1.15, ['#21372c', '#2d5837', '#406d48', '#4f8a48']],
};
const r2 = v => Math.round(v * 100) / 100;

export function pineVariant(seed, id) {
  const [height, spread, shades] = cedars[id] || cedars.pine;
  const parts = [{
    name: 'trunk', op: 'lathe', seg: 5, profile: [[0.31, 0], [0.16, 0.42], [0.10, 1.63], [0, 1.95]],
    material: 'bark', color: '#6a4a30',
  }];
  if (id === 'pine-d') {
    // Masses sweep up one long side. Amber is reserved for the upper tips.
    const crown = [
      [0, 1.67, 0, 1, 0], [-0.35, 1.98, -0.12, 0.92, 1], [0.53, 1.87, 0.15, 0.66, 1],
      [0.21, 2.19, -0.56, 0.68, 2], [-0.43, 2.17, 0.46, 0.59, 1], [0.45, 2.20, 0.45, 0.61, 2],
      [-0.31, 2.44, -0.27, 0.76, 2], [0.18, 2.66, 0.13, 0.58, 3],
    ];
    for (const [x, y, z, r, step] of crown) parts.push({
      name: 'tuft' + parts.length, op: 'sphere', level: 0, r, at: [x, y, z], scale: [1, 0.78, 0.94],
      jitter: 0.05, seed: seed + parts.length, material: 'needles', color: shades[step],
    });
  } else {
    // Interleaved, drooping boughs. A different tilt and twist on each
    // branch fan makes a broken silhouette when viewed down the crown.
    const stem = height * 0.19, n = shades.length;
    for (let i = 0; i < n; i++) {
      const a = i / (n - 1), yaw = i * 141 + seed * 37;
      const r = spread * (1.05 - 0.53 * a), y = stem + (height - stem) * a * 0.63;
      const h = i === n - 1 ? height - y : (height - stem) * 1.55 / n;
      parts.push({
        name: 'fan' + i, op: 'lathe', seg: 6, at: [r2(0.13 * a), r2(y), r2(0.08 * Math.sin(yaw))],
        rot: [i % 2 ? -6 : 5, yaw, -4], jitter: 0.055, seed: seed + i * 2, twist: 0.4,
        profile: [[r2(r * 0.25), 0.1], [r2(r), 0.0], [r2(r * 0.62), r2(h * 0.32)], [0, r2(h)]],
        material: 'needles', color: shades[i],
      });
    }
  }
  return { id, kind: 'prop', displayHeight: height, materials: { bark: 'wood', needles: 'foliage' }, palette: PROP_PALETTE, parts };
}

export default pineVariant(3, 'pine');
