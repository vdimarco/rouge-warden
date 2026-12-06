// Proof recipe: pine, from refs/locked/structures/props-trees.webp (the tall pine, left of the sheet).
// Tiered conifer: a rooted bark trunk and one zig-zag lathe canopy whose drooping tiers give the
// stepped outline of the reference. Units: 1 = 40 sheet px. The cast shadow on the ground is not
// part of the model, so `ignore` paints it out of the reference crop before the masks are made.
const K = 1; // radius factor, fitted against the reference silhouette
const r = (v) => +(v * K).toFixed(3);
export default {
  id: 'proof-pine',
  ref: { file: 'structures/props-trees.webp', views: { threeQuarter: [18, 158, 140, 228] }, bg: '#313448', px: 3, pitch: 8, yaw: { threeQuarter: 0 },
    ignore: [[18, 350, 55, 42], [101, 350, 57, 42]] },
  kind: 'prop', displayHeight: 3.2,
  materials: { bark: 'wood', needles: 'foliage' },
  palette: ['#0b0e24', '#1a2a26', '#20342a', '#2d5837', '#406d48', '#4f8a48', '#2a1d1c', '#3a2a20', '#6a4a30'],
  parts: [
    { name: 'trunk', op: 'lathe', seg: 7, profile: [[0.48, 0], [0.32, 0.18], [0.27, 0.6], [0.22, 1.4], [0, 1.45]], material: 'bark', color: '#3a2a20',
      paint: { pattern: 'stripes', colors: ['#3a2a20', '#2a1d1c', '#6a4a30'], scale: 0.18, round: true, radius: 0.3 } },
    { name: 'canopy', op: 'lathe', seg: 8, jitter: 0.03, seed: 3, material: 'needles', color: '#20342a',
      profile: [[r(0.3), 0.85], [r(1.25), 1.05], [r(1.0), 1.4], [r(1.6), 1.75], [r(1.55), 2.3], [r(1.0), 2.6], [r(1.15), 2.9], [r(0.95), 3.25],
        [r(0.6), 3.45], [r(0.45), 4.05], [r(0.25), 4.65], [0, 5.35]],
      paint: { pattern: 'noise', colors: ['#1a2a26', '#20342a', '#2d5837', '#20342a'], scale: 0.7 } }, // dark needles, as the reference
  ],
};
