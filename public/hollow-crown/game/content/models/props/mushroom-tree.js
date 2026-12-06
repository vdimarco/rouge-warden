// Giant mushroom (Glowcap Hollow): pale stalk, a wide violet cap with a glowing underside.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'mushroom-tree', kind: 'prop', displayHeight: 3.0, materials: { stalk: 'clay', cap: 'moss', gills: 'crystal' }, palette: PROP_PALETTE,
  parts: [
    { name: 'stalk', op: 'lathe', seg: 7, profile: [[0.4, 0], [0.24, 0.3], [0.2, 1.6], [0.28, 2.1], [0, 2.15]], material: 'stalk', color: '#bdb6a8',
      paint: { pattern: 'bands', colors: ['#bdb6a8', '#979779'], scale: 0.35 } },
    { name: 'gills', op: 'cylinder', r: 1.15, r2: 0.3, h: 0.25, seg: 9, at: [0, 2.05, 0], material: 'gills', color: '#b07aff', emissive: 0.6 },
    { name: 'cap', op: 'lathe', seg: 9, profile: [[1.3, 2.1], [1.25, 2.35], [0.95, 2.7], [0.5, 2.95], [0, 3.0]], material: 'cap', color: '#6a4a9a',
      paint: { pattern: 'noise', colors: ['#6a4a9a', '#3c2a5a'], scale: 0.4 } },
    { name: 'spots', op: 'sphere', r: 0.12, level: 0, at: [0.6, 2.75, 0.4], material: 'gills', color: '#ff7ad8', emissive: 0.5 },
  ],
};
