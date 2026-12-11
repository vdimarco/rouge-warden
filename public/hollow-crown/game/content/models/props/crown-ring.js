// The broken Crown ring (Crownfall, A-01): a vast stone ring half buried, standing upright in the
// east-west plane over the river and the middle lane. Radius 7; its feet touch the ground near
// (57, 64) and (71, 64), where the level blocks the cells.
// R1 fix (CR-style 4): the ring was a thin violet glass torus that read as a band on the ground. It is
// now upright grey stone blocks (A-01: grey stone #5d605c to #bdb6a8, the brightest form in the frame)
// with 9 cracks of light, each a cream core with a violet edge on the outer face, plus a cream strip
// down the front face. One block at the upper left is missing (the break). Emissive 0.22 keeps the
// ring about 0.1 lighter than the dusk ground. The faint light under it is a level light.
import { PROP_PALETTE } from './_palette.js';

const R = 7, CY = -1.5, N = 22, parts = [];
const deg = (a) => (a * 180) / Math.PI;
for (let i = 0; i < N; i++) {
  const a = (i / N) * Math.PI * 2, x = Math.cos(a) * R, y = CY + Math.sin(a) * R;
  if (y < -0.6) continue;               // under the ground
  if (i === 8) continue;                // the break, upper left
  const big = i % 3 === 0;
  parts.push({ name: 'block-' + i, op: 'box', size: [1.95, big ? 1.25 : 1.05, big ? 1.35 : 1.2], at: [x, y, (i % 2) * 0.08], rot: [0, 0, deg(a) + 90],
    material: 'stone', color: big ? '#bdb6a8' : '#979779', emissive: 0.22, paint: { pattern: 'noise', colors: big ? ['#bdb6a8', '#979779'] : ['#979779', '#5d605c', '#bdb6a8'], scale: 0.6, threshold: 0.35 } });
}
// Cracks of light: cream cores in violet rims across the outer face of a block (the face the camera
// sees from above) and down the front face.
const CRACKS = [1, 2, 4, 5, 10, 12, 14, 16, 19];
for (const i of CRACKS) {
  const a = ((i + 0.5) / N) * Math.PI * 2, rr = R + 0.56, x = Math.cos(a) * rr, y = CY + Math.sin(a) * rr;
  if (y < 0) continue;
  parts.push({ name: `crack-rim-${i}`, op: 'box', size: [0.34, 0.06, 1.3], at: [x, y, 0.05], rot: [0, 0, deg(a) - 90], material: 'glass', color: '#b07aff', emissive: 0.7 });
  parts.push({ name: `crack-${i}`, op: 'box', size: [0.16, 0.08, 1.34], at: [x, y, 0.05], rot: [0, 0, deg(a) - 90], material: 'glass', color: '#fff0c0', emissive: 1 });
  const fx = Math.cos(a) * R, fy = CY + Math.sin(a) * R;
  parts.push({ name: `crack-front-${i}`, op: 'box', size: [0.16, 0.9, 0.06], at: [fx, fy, 0.68], rot: [0, 0, deg(a) - 90], material: 'glass', color: '#fff0c0', emissive: 1 });
}
// Rubble at the feet.
parts.push({ name: 'rubble-a', op: 'box', size: [0.9, 0.5, 0.8], at: [-6.4, 0.25, 1.4], rot: [0, 25, 8], material: 'stone', color: '#48464c' });
parts.push({ name: 'rubble-b', op: 'box', size: [0.8, 0.45, 0.7], at: [6.5, 0.22, -1.3], rot: [0, -20, -6], material: 'stone', color: '#5d605c' });

export default {
  id: 'crown-ring', kind: 'prop', displayHeight: 6, height: 6, materials: { stone: 'stone', glass: 'crystal' }, palette: PROP_PALETTE,
  parts,
};
