// The broken Crown ring (Crownfall, A-01): a vast stone ring half buried, standing upright in the
// east-west plane over the river and the middle lane. Radius 7; its feet touch the ground near
// (57, 64) and (71, 64), where the level blocks the cells.
// R1 fix (CR-style 4): upright grey stone (A-01: grey stone #5d605c to #bdb6a8, the brightest form in
// the frame) with cracks of light. Emissive keeps the ring about 0.1 lighter than the ground.
// R2b fix (GFX-ground, R2-STYLE-1): the ring read as 5 long flat box segments ("a stone bridge") with a
// 1 px magenta line at each joint (the cream glass cracks). Method: pixelcore surfaces.md 6 and 7
// (material marks: a surface is many small units with value steps, and a thing keeps its own ramp).
// The ring is now a shell of small stone blocks laid in courses: 44 cells round the circle (17 above the
// ground), 2 staggered half-blocks across the outer face and 2 layers on the front face, with a dark
// mortar core that shows in the 1 px gaps.
// Each block takes a value step of the stone ramp from a hash, so no two neighbours are one flat field.
// Cracks are cream stone strips (#fff1c9, the top of the lava ramp; stone material, not glass) with a
// dark violet edge. Cream #fff0c0 is in the violet ramp and turns magenta (#ff7ad8) at night. One block run at the upper left is missing (the break).
import { PROP_PALETTE } from './_palette.js';

const R = 7, CY = -1.5, N = 44, T = 1.2, D = 1.32, parts = [];
const NJ = 2, NK = 2, GAP = 0.12, GAPZ = 0.16;  // courses across the outer face, layers on the front face, joints
const CORE = '#6a6458';
const deg = (a) => (a * 180) / Math.PI;
const hash = (i, j, k) => { let h = (i * 374761393 + j * 668265263 + k * 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Stone ramp, dark to light. The outer (top) face is lit by the key light, so it takes the upper steps.
const TOP = ['#bdb6a8', '#bdb6a8', '#979779', '#bdb6a8', '#8e8a86', '#979779'];
const SIDE = ['#979779', '#8e8a86', '#bdb6a8', '#6a6458'];
const CRACKS = new Set([3, 7, 12, 17, 22, 26, 31, 36, 40]);
const BREAK = [15, 16, 17];
const arcLen = (2 * Math.PI * R) / N;
for (let i = 0; i < N; i++) {
  const a = ((i + 0.5) / N) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
  if (CY + Math.sin(a) * R < -0.7) continue;  // under the ground
  if (BREAK.includes(i)) continue;            // the break, upper left
  const rot = [0, 0, deg(a) + 90];
  // Mortar core: dark stone just under the block faces; it shows only in the gaps.
  parts.push({ name: `core-${i}`, op: 'box', size: [arcLen, T - 0.16, D - 0.16], at: [ca * R, CY + sa * R, 0], rot, material: 'stone', color: CORE, emissive: 0.3 });
  const crack = CRACKS.has(i);
  // Outer face: NJ courses across the depth (z). Blocks in alternate courses shift by half a block.
  for (let j = 0; j < NJ; j++) {
    const z = -D / 2 + (j + 0.5) * (D / NJ), stag = (j % 2) * 0.5;
    for (let h = 0; h < 2; h++) {
      // Each arc cell holds 2 half blocks; with the stagger the joints do not line up across courses.
      const u0 = (h * 0.5 + stag * 0.5) % 1, len = arcLen * 0.5 - GAP;
      const aa = a + ((u0 - 0.25) * arcLen) / R;
      const rr = R + T / 2 - 0.12, n = hash(i * 2 + h, j, 7);
      parts.push({ name: `top-${i}-${j}-${h}`, op: 'box', size: [len, 0.24, D / NJ - GAPZ], at: [Math.cos(aa) * rr, CY + Math.sin(aa) * rr, z],
        rot: [0, 0, deg(aa) + 90], material: 'stone', color: TOP[Math.floor(n * TOP.length)], emissive: 0.8 });
    }
  }
  // Front face (toward the camera, +z): NK layers from the inner to the outer edge.
  for (let k = 0; k < NK; k++) {
    const rr = R - T / 2 + (k + 0.5) * ((T - 0.24) / NK), n = hash(i, k, 11);
    parts.push({ name: `front-${i}-${k}`, op: 'box', size: [arcLen - GAP, (T - 0.24) / NK - GAP, 0.22], at: [ca * rr, CY + sa * rr, D / 2 - 0.11],
      rot, material: 'stone', color: SIDE[Math.floor(n * SIDE.length)], emissive: 0.45 });
  }
  if (crack) {
    // Crack of light across the outer face: a cream stone strip in a dark violet seam.
    const ab = a + (0.5 * arcLen) / R, rr = R + T / 2 - 0.095;
    const rb = [0, 0, deg(ab) + 90];
    parts.push({ name: `crack-rim-${i}`, op: 'box', size: [0.3, 0.2, D - 0.1], at: [Math.cos(ab) * rr, CY + Math.sin(ab) * rr, 0], rot: rb, material: 'stone', color: '#352f41' });
    parts.push({ name: `crack-${i}`, op: 'box', size: [0.14, 0.24, D - 0.2], at: [Math.cos(ab) * (rr - 0.015), CY + Math.sin(ab) * (rr - 0.015), 0], rot: rb, material: 'stone', color: '#fff1c9', emissive: 1 });
  }
}
// Rubble at the feet.
parts.push({ name: 'rubble-a', op: 'box', size: [0.9, 0.5, 0.8], at: [-6.4, 0.25, 1.4], rot: [0, 25, 8], material: 'stone', color: '#48464c' });
parts.push({ name: 'rubble-b', op: 'box', size: [0.8, 0.45, 0.7], at: [6.5, 0.22, -1.3], rot: [0, -20, -6], material: 'stone', color: '#5d605c' });
parts.push({ name: 'rubble-c', op: 'box', size: [0.5, 0.35, 0.5], at: [-5.6, 0.18, -1.2], rot: [0, 40, 4], material: 'stone', color: '#8e8a86' });

export default {
  id: 'crown-ring', kind: 'prop', displayHeight: 6, height: 6, materials: { stone: 'stone', glass: 'crystal' }, palette: PROP_PALETTE,
  parts,
};
