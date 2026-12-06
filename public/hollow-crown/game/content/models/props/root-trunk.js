// Giant trunk (Mossvault ring, Glowcap roots): a wide flared trunk with roots and moss.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'root-trunk', kind: 'prop', displayHeight: 3.6, materials: { wood: 'wood', moss: 'moss' }, palette: PROP_PALETTE,
  parts: [
    { name: 'trunk', op: 'lathe', seg: 7, twist: 30, profile: [[1.3, 0], [0.8, 0.4], [0.7, 2.5], [0.8, 3.4], [0, 3.6]], material: 'wood', color: '#3a2a20',
      paint: { pattern: 'stripes', colors: ['#3a2a20', '#2a1d1c'], scale: 0.25, round: true, radius: 0.8 } },
    { name: 'moss', op: 'lathe', seg: 7, profile: [[0.85, 3.2], [0.9, 3.45], [0.5, 3.7], [0, 3.75]], material: 'moss', color: '#2d5837' },
    { name: 'root', op: 'box', size: [1.6, 0.35, 0.4], at: [1.0, 0.15, 0.3], rot: [0, 30, -12], material: 'wood', color: '#2a1d1c' },
  ],
};
