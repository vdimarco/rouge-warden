// Rig data killer_particle (hairline.rig/1), round 6. Locked image: refs/locked/enemy_killer_particle.jpg.
// A grey spiked ball the size of the hero's head: 19 px across at rest (a 13 px ball, 8 spikes of 3 px), a dark
// outline, a pink glint on the lower half. In the wind-up the spikes grow to 5 px and a hot eye opens.
// Three entries, one per view. The ball is the same; the light is not: the side room's lamp hangs above it, the plan
// room's key light and the solid room's lamp are up and to the left.
import { bone, part, circle, oval, box, variant, partOf } from './_enemy_common.js';

const side = {
  schema: 'hairline.rig/1', id: 'killer_particle', view: 'side', axes: 'x right, y up, origin at body centre', size: [19, 19],
  palette: { OUT: '#0b0d14', ST_D: '#2a3238', ST_M: '#4a555c', ST_L: '#7d8a90', ST_H: '#b6c2c6', HOT: '#ff5a2a', GOLD: '#ffd08a', GLINT: '#ff8fb0', FLASH: '#ffffff' },
  params: [{ id: 'flare', def: 0, min: 0, max: 1 }, { id: 'squash', def: 1, min: 0.7, max: 1.3 }],
  bones: [
    bone('root', null, [0, 0]),
    bone('body', 'root', [0, 0], { len: 6, dir: [1, 0] }),
    bone('glintA', 'body', [0, 0], { len: 3, dir: [1, 1], lim: [-360, 360] }),
    bone('glintB', 'body', [0, 0], { len: 2, dir: [-1, 1], lim: [-360, 360] }),
  ],
  parts: [
    { ...part('spikes', 'body', { t: 'spikes', n: 8, r0: 5.5, len: 4, lenFlare: 6, w: 3.4, seed: 5 }, 1, ['ST_L', 'ST_L', 'ST_H'], { outline: 'OUT' }), paramScale: 'flare' },
    part('core', 'body', circle(6.5), 2, ['ST_M', 'ST_L', 'ST_L', 'ST_H'], { bevel: 3, outline: 'OUT' }),
    part('shine', 'body', oval(2.5, 1.5), 3, ['ST_H'], { at: [-1, 3.5] }),
    part('underGlow', 'body', oval(4.5, 2), 4, ['GLINT'], { at: [0, -3.5], glow: 0.4 }),
    part('underCore', 'body', box(3, 1), 5, ['GOLD'], { at: [0, -4.5], glow: 0.4 }),
    part('eye', 'body', circle(2.5), 6, ['HOT'], { glow: 0.9, when: 'flare' }),
    part('eyeCore', 'body', box(2, 2), 7, ['GOLD'], { glow: 1, when: 'flare' }),
    part('glintA', 'glintA', box(1, 1), 8, ['GLINT'], { at: [4, 0], glow: 0.6 }),
    part('glintB', 'glintB', box(1, 1), 9, ['ST_H'], { at: [2, 0], glow: 0.6 }),
  ],
  chains: [{ id: 'squashSpring', kind: 'spring', root: 'body', n: 1, stick: 0, k: 300, zeta: 0.5 }],
  boxes: {
    hurt: [{ id: 'body', shape: 'circle', bone: 'body', at: [0, 0], r: 7, state: 'always' }],
    hit: [{ id: 'touch', shape: 'circle', bone: 'body', at: [0, 0], r: 8, state: 'charge', dmg: 1 }],
  },
  clips: [], biomes: ['B1'], role: 'enemy',
};

// Plan room: light from the upper left. The shine moves there and the pink glint to the lower right.
export const KILLER_PARTICLE_TOP = variant(side, 'killer_particle_top', (parts, r) => {
  r.view = 'side'; r.axes = 'drawn for the plan view; x right, y up, origin at body centre';
  partOf(parts, 'shine').at = [-3, 3]; partOf(parts, 'underGlow').at = [1.5, -3.5]; partOf(parts, 'underCore').at = [2, -4.5];
});
// Solid room: seen from above the deck. A wide shine on the top, the glint low, facing the deck.
export const KILLER_PARTICLE_TQ = variant(side, 'killer_particle_tq', (parts, r) => {
  r.axes = 'drawn for the solid (three-quarter) view; x right, y up, origin at body centre';
  const s = partOf(parts, 'shine'); s.prim = oval(3.5, 1.5); s.at = [-1.5, 4];
  partOf(parts, 'underGlow').prim = oval(4, 1.5); partOf(parts, 'underGlow').at = [0.5, -4]; partOf(parts, 'underCore').at = [0.5, -5];
});

export default side;
