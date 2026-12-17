// Charcoal pit (Ashfern Wood): a low mound of earth with glowing vents.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'charcoal-pit', kind: 'prop', displayHeight: 0.8, materials: { earth: 'ground', fire: 'lava' }, palette: PROP_PALETTE,
  parts: [
    { name: 'mound', op: 'lathe', seg: 8, profile: [[1.1, 0], [0.9, 0.4], [0.5, 0.7], [0, 0.8]], material: 'earth', color: '#3a2a20',
      paint: { pattern: 'noise', colors: ['#3a2a20', '#48464c'], scale: 0.3 } },
    { name: 'vent-a', op: 'box', size: [0.25, 0.12, 0.25], at: [0.4, 0.55, 0.3], material: 'fire', color: '#ff6a1f', emissive: 0.9 },
    { name: 'vent-b', op: 'box', size: [0.2, 0.1, 0.2], at: [-0.35, 0.6, -0.2], material: 'fire', color: '#ffb02e', emissive: 0.9 },
  ],
};
