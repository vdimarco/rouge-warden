// Crystal cluster, teal (props-rocks; Shardfen; strong teal light at night): faceted prisms that glow.
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'crystal-teal', kind: 'prop', displayHeight: 1.4, materials: { crystal: 'crystal', rock: 'stone' }, palette: PROP_PALETTE,
  parts: [
    { name: 'rock', op: 'sphere', r: 0.45, level: 0, scale: [1.3, 0.45, 1.1], at: [0, 0.1, 0], material: 'rock', color: '#48464c' },
    { name: 'main', op: 'lathe', seg: 5, profile: [[0.2, 0], [0.24, 0.9], [0, 1.4]], at: [0, 0.05, 0], rot: [6, 0, -8], material: 'crystal', color: '#5ff2e0', emissive: 0.45,
      bands: [{ y: [0.95, 1.5], color: '#c8fff4' }] },
    { name: 'side-a', op: 'lathe', seg: 5, profile: [[0.12, 0], [0.15, 0.5], [0, 0.85]], at: [0.3, 0.05, 0.1], rot: [0, 0, -30], material: 'crystal', color: '#5ff2e0', emissive: 0.35 },
    { name: 'side-b', op: 'lathe', seg: 5, profile: [[0.1, 0], [0.12, 0.4], [0, 0.65]], at: [-0.25, 0.05, 0.2], rot: [20, 0, 28], material: 'crystal', color: '#3d818c', emissive: 0.3 },
  ],
};
