// Ash tree (Ashfern Wood): pale grey trunk, a rounded grey-green crown with orange leaves.
// Graphics round 3 (track W): the crown is a cluster of leaf lumps (_canopy.js), not one flattened sphere: a
// shadow-green under-mass, green and orange side clusters and lit tops, so it reads as a crown with a lit and
// a shaded side, not a flat disc.
import { PROP_PALETTE } from './_palette.js';
import { canopy } from './_canopy.js';
export default {
  id: 'ash-tree', kind: 'prop', displayHeight: 3.2, materials: { bark: 'wood', leaves: 'foliage' }, palette: PROP_PALETTE,
  parts: [
    { name: 'trunk', op: 'lathe', seg: 6, profile: [[0.28, 0], [0.18, 0.2], [0.15, 1.4], [0.1, 1.9], [0, 1.95]], material: 'bark', color: '#979779',
      paint: { pattern: 'stripes', colors: ['#979779', '#5d605c'], scale: 0.1, round: true, radius: 0.2 } },
    { name: 'branch', op: 'cylinder', r: 0.06, r2: 0.04, h: 0.8, at: [0.25, 1.6, 0], rot: [0, 0, -40], material: 'bark', color: '#5d605c' },
    // Fix round: the old crown's mid green (#406d48) on top, not the lighter #4f8a48 (it lit to lime and outshone
    // heroes at dusk), and the orange on the top clusters, as the old orange-topped autumn crown, not on the sides.
    ...canopy({ name: 'crown', at: [0, 2.35, 0], r: 1.05, squash: 0.78, colors: ['#2d5837', '#406d48', '#406d48'], topColors: ['#c8703f', '#406d48', '#c8703f'], side: 4, tops: 3, seed: 2 }),
  ],
};
