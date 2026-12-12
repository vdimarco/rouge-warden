// Pine (props-trees, the tall pine): tiered conifer, the proof recipe made for the map.
// R4 P4F (M-TREES): the map had 1512 copies of this one mesh. pineVariant(seed, id) grows more pines from a
// seed: tier count, height, spread, the droop of each tier, a lean of the top and the needle shade. The
// default export is the R3 pine, unchanged; index.js registers pine-b to pine-e from seeds, and the map
// generator (games/hollow-crown/tools/map/build-map.mjs) picks one per tree from its position.
// Prior art: proctree.js (Paul Brunt): one seeded parameter set (levels, taper, drop, sweep) grows a whole
// family of trees from one generator; here the parameters drive the lathe profile of the tiers.
import { PROP_PALETTE } from './_palette.js';

const BARK = { pattern: 'stripes', colors: ['#3a2a20', '#2a1d1c', '#6a4a30'], scale: 0.12, round: true, radius: 0.2 };
export default {
  id: 'pine', kind: 'prop', displayHeight: 3.4, materials: { bark: 'wood', needles: 'foliage' }, palette: PROP_PALETTE,
  parts: [
    { name: 'trunk', op: 'lathe', seg: 6, profile: [[0.3, 0], [0.2, 0.18], [0.16, 0.6], [0.13, 1.2], [0, 1.25]], material: 'bark', color: '#3a2a20',
      paint: BARK },
    { name: 'canopy', op: 'lathe', seg: 7, jitter: 0.03, seed: 3, material: 'needles', color: '#21372c',
      // R2 (R2-CR-game-6, GFX-ground): no noise paint. The tier bands of the light give the shading; the
      // two-green noise made 1 to 2 px specks that doubled the strong steps over the lane forest.
      profile: [[0.2, 0.55], [0.8, 0.68], [0.62, 0.9], [1.0, 1.12], [0.95, 1.45], [0.62, 1.65], [0.7, 1.84], [0.55, 2.08], [0.35, 2.2], [0.25, 2.6], [0.14, 2.95], [0, 3.4]] },
  ],
};

function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Needle shades: dark, the R3 green, a lighter one (all in the shared palette).
const NEEDLES = ['#1a2a26', '#21372c', '#21372c', '#2d5837'];
const r2 = (v) => Math.round(v * 100) / 100;
// A pine from a seed: tiers 3 to 5, height 2.7 to 4.3 tiles, spread 0.75 to 1.15, the droop of each
// tier, 6 to 8 sides, the needle shade, and a canopy lean of up to 3 degrees.
export function pineVariant(seed, id) {
  const r = rng(seed);
  const tiers = 3 + Math.floor(r() * 3), H = 2.7 + r() * 1.6, R = 0.75 + r() * 0.4, base = 0.45 + r() * 0.35;
  const top = H * (0.78 + r() * 0.06), span = (top - base) / tiers, prof = [[r2(0.18), r2(base)]];
  for (let i = 0; i < tiers; i++) {
    const k = 1 - (i / tiers) * (0.62 + r() * 0.12), out = R * k * (0.92 + r() * 0.16), droop = 0.18 + r() * 0.14;
    prof.push([r2(out), r2(base + span * i + span * droop)]);
    prof.push([r2(out * (0.55 + r() * 0.12)), r2(base + span * (i + 1))]);
  }
  prof.push([r2(0.14), r2(top + (H - top) * 0.45)], [0, r2(H)]);
  const trunkTop = Math.min(base + span, 1.3);
  return {
    id, kind: 'prop', displayHeight: r2(H), materials: { bark: 'wood', needles: 'foliage' }, palette: PROP_PALETTE,
    parts: [
      { name: 'trunk', op: 'lathe', seg: 6, profile: [[0.28, 0], [0.19, 0.18], [0.15, r2(trunkTop * 0.5)], [0.12, r2(trunkTop)], [0, r2(trunkTop + 0.05)]], material: 'bark', color: '#3a2a20', paint: BARK },
      { name: 'canopy', op: 'lathe', seg: 6 + Math.floor(r() * 3), jitter: 0.03 + r() * 0.03, seed: 3 + seed, material: 'needles', color: NEEDLES[Math.floor(r() * NEEDLES.length)],
        profile: prof, rot: [0, 0, r2((r() - 0.5) * 6)] },
    ],
  };
}
// The seeds of pine-b to pine-e, picked so they differ: b short with 5 tiers (2.8), c tall and dark with 3
// tiers (4.1), d light green with 5 tiers (3.0), e broad with 4 tiers (3.7).
export const PINE_SEEDS = { 'pine-b': 7, 'pine-c': 5, 'pine-d': 11, 'pine-e': 16 };
