// Glowing crack (Crownscar; graphics round 3, track W, art audit finding F7). The map has four 'crack glow'
// lights 0.1 tiles over bare ground with nothing drawn under them, so each one showed as a flat violet-blue
// disc on the grass. This is the crack itself: a few dark broken stones along a violet seam that glows, and two
// small shards standing in the seam. content/map/scene.js puts one at each crack light and moves the light into
// the seam (a stepped magenta pool round the crack, not a flat disc).
import { PROP_PALETTE } from './_palette.js';
export default {
  id: 'glow-crack', kind: 'prop', displayHeight: 0.5, materials: { glow: 'crystal', rock: 'stone' }, palette: PROP_PALETTE,
  parts: [
    { name: 'stone-a', op: 'sphere', r: 0.2, level: 0, at: [-0.3, 0.02, 0.12], scale: [1.4, 0.3, 0.9], rot: [0, 14, 0], material: 'rock', color: '#352f41' },
    { name: 'stone-b', op: 'sphere', r: 0.18, level: 0, at: [0.32, 0.02, -0.1], scale: [1.3, 0.3, 1], rot: [0, 40, 0], material: 'rock', color: '#241c34' },
    { name: 'stone-c', op: 'sphere', r: 0.13, level: 0, at: [0.08, 0.02, 0.3], scale: [1.3, 0.3, 1], rot: [0, -20, 0], material: 'rock', color: '#48464c' },
    { name: 'seam-a', op: 'box', size: [0.8, 0.05, 0.07], at: [0.0, 0.02, -0.02], rot: [0, 25, 0], material: 'glow', color: '#b07aff', emissive: 1 },
    { name: 'seam-b', op: 'box', size: [0.42, 0.05, 0.06], at: [-0.36, 0.02, -0.28], rot: [0, -40, 0], material: 'glow', color: '#b07aff', emissive: 0.9 },
    { name: 'seam-c', op: 'box', size: [0.36, 0.05, 0.06], at: [0.36, 0.02, 0.26], rot: [0, -55, 0], material: 'glow', color: '#ff7ad8', emissive: 0.8 },
    { name: 'shard-a', op: 'cone', r: 0.08, h: 0.36, seg: 4, at: [0.04, 0.15, -0.02], rot: [10, 15, -12], material: 'glow', color: '#b07aff', emissive: 0.9 },
    { name: 'shard-b', op: 'cone', r: 0.06, h: 0.22, seg: 4, at: [-0.2, 0.09, -0.16], rot: [-14, 40, 18], material: 'glow', color: '#ff7ad8', emissive: 0.7 },
  ],
};
