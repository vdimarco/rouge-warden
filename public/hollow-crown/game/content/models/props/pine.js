// Pine (props-trees, the tall pine): tiered conifer, the proof recipe made for the map.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'pine', kind: 'prop', displayHeight: 3.4, materials: { bark: 'wood', needles: 'foliage' }, palette: PROP_PALETTE,
  parts: [
    { name: 'trunk', op: 'lathe', seg: 6, profile: [[0.3, 0], [0.2, 0.18], [0.16, 0.6], [0.13, 1.2], [0, 1.25]], material: 'bark', color: '#3a2a20',
      paint: { pattern: 'stripes', colors: ['#3a2a20', '#2a1d1c', '#6a4a30'], scale: 0.12, round: true, radius: 0.2 } },
    { name: 'canopy', op: 'lathe', seg: 7, jitter: 0.03, seed: 3, material: 'needles', color: '#21372c',
      // R2 (R2-CR-game-6, GFX-ground): no noise paint. The tier bands of the light give the shading; the
      // two-green noise made 1 to 2 px specks that doubled the strong steps over the lane forest.
      profile: [[0.2, 0.55], [0.8, 0.68], [0.62, 0.9], [1.0, 1.12], [0.95, 1.45], [0.62, 1.65], [0.7, 1.84], [0.55, 2.08], [0.35, 2.2], [0.25, 2.6], [0.14, 2.95], [0, 3.4]] },
  ],
};
