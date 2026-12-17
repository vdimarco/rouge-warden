// The half-buried Crown at the river. Its two banks of stone are separated
// by a break to the left of the keystone. All angles are in masonry cells
// (44 to the full circle). The map turns the finished arch across the lane.
import { PROP_PALETTE } from './_palette.js';

const R = 7, CY = -1.5, STEP = 2 * Math.PI / 44, parts = [];
const TOP = ['#bdb6a8', '#979779', '#bdb6a8', '#8e8a86', '#979779'];
const SIDE = ['#979779', '#8e8a86', '#bdb6a8', '#6a6458'];
const CRACKS = new Set([3, 7, 12, 14]);
const hash = (i, j, k) => { let h = (i * 374761393 + j * 668265263 + k * 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const polar = (cell, dr) => [Math.cos(cell * STEP) * (R + dr), CY + Math.sin(cell * STEP) * (R + dr)];

// A wedge of masonry, cut exactly along the radius at both joints. The
// engraved bands sit proud of the front face, towards the camera (+Z).
function wedge(name, from, to, inner, outer, z, depth, color, emissive, material = 'stone') {
  const shape = [polar(from, inner), polar(from, outer), polar(to, outer), polar(to, inner)];
  parts.push({ name, op: 'extrude', shape, depth, at: [0, 0, z], color, emissive, material });
}

for (let i = 1; i <= 20; i++) {
  if (i >= 15 && i < 18) continue;
  wedge(`core-${i}`, i, i + 1, -0.51, 0.49, 0, 1.12, '#48464c', 0.35);
  // Two interlocking courses. Raised blocks and occasional chips break up
  // the top edge while the dark core stays visible in the mortar joints.
  for (let row = 0; row < 2; row++) {
    const seam = i + (row ? 0.37 : 0.63);
    for (let j = 0; j < 2; j++) {
      const n = hash(i, j, row + 7);
      wedge(`cap-${i}-${row}-${j}`, j ? seam + 0.05 : i + 0.05, j ? i + 0.95 : seam - 0.05,
        0.39, 0.56 + 0.17 * n, row ? 0.34 : -0.34, 0.57, TOP[Math.floor(n * TOP.length)], 0.78);
    }
    const bottom = row ? 0.07 : -0.28;
    wedge(`face-${i}-${row}`, i + 0.05, i + 0.95, bottom, bottom + 0.29, 0.55, 0.18,
      SIDE[Math.floor(hash(i, row, 11) * SIDE.length)], 0.45);
  }

  // The gold lip catches the light from the amethyst beneath it.
  wedge(`lip-${i}`, i + 0.04, i + 0.96, -0.43, -0.32, 0.58, 0.16, i % 3 ? '#ffd27a' : '#c8703f', 0.82, 'brass');
  wedge(`inlay-${i}`, i + 0.07, i + 0.93, -0.55, -0.44, 0.34, 0.51, i % 3 ? '#6a4a9a' : '#b07aff', 0.96, 'glass');
  if (CRACKS.has(i)) {
    // Cream on a violet surround. The ramp for #fff0c0 turns pink at night.
    const joint = i + 1;
    wedge(`socket-${i}`, joint - 0.18, joint + 0.18, -0.48, 0.70, 0, 1.45, '#3c2a5a', 0.6);
    wedge(`seam-${i}`, joint - 0.09, joint + 0.09, -0.43, 0.74, 0, 1.51, '#fff1c9', 1);
  }
}

// Sky-glass splinters at the ragged end of the break. Their tips grow
// along the tangent, surrounded by the remains of the inner purple vein.
wedge('fracture', 17.93, 18.05, -0.38, 0.35, 0, 1.01, '#3c2a5a', 0.6);
for (const [r, z, tilt, size] of [[0.23, -0.24, -7, 0.69], [-0.04, 0.15, -56, 0.95], [-0.3, -0.24, -71, 0.50]]) {
  parts.push({
    name: `shard-${r}`, op: 'lathe', seg: 5, smooth: false, profile: [[0.24, 0], [0.18, 0.48], [0, 0.94]],
    at: [...polar(18.07, r), z], scale: size, rot: [0, 0, tilt], material: 'glass', color: '#6a4a9a', emissive: 0.6,
    bands: [{ y: [0.48, 0.94], color: '#b07aff', emissive: 1 }],
  });
}

// A dropped keystone with a gilded crest following the slant of its bevel.
parts.push({
  name: 'keystone', op: 'extrude', depth: 1.48, bevel: 0.16, at: [0, CY + R, 0],
  shape: [[-0.53, -0.76], [0.53, -0.76], [0.8, 0.66], [0.6, 0.87], [-0.6, 0.87], [-0.8, 0.66]],
  color: '#48464c', emissive: 0.37, material: 'stone',
});
const crest = [[-0.7, -0.15], [0.7, -0.15], [1.04, 1.45], [0.42, 0.83],
  [0, 1.91], [-0.42, 0.83], [-1.04, 1.45]];
const gem = [[0, -0.40], [0.42, 0.17], [0, 0.81], [-0.42, 0.17]];
const slope = 24, angle = slope * Math.PI / 180;
function relief(name, shape, depth, offset, color, emissive, material) {
  const at = [0, CY + R + offset * Math.sin(angle), 1.03 + offset * Math.cos(angle)];
  parts.push({ name, op: 'extrude', shape, at, rot: [-slope, 0, 0], depth, color, emissive, material });
}
relief('crown', crest, 0.31, -0.12, '#c8703f', 0.78, 'brass');
relief('gilt', crest.map(([x, y]) => [0.84 * x, 0.88 * y]), 0.12, 0.06, '#ffd27a', 1, 'brass');
relief('bezel', gem, 0.34, 0.02, '#3c2a5a', 0.49, 'stone');
relief('jewel', gem.map(([x, y]) => [x * 0.65, 0.06 + y * 0.72]), 0.13, 0.19, '#b07aff', 1, 'glass');
relief('glint', [[0, 0.16], [0.18, 0.19], [0, 0.54]], 0.05, 0.25, '#fff1c9', 1, 'glass');

// Broken springers rise from stone piers at the waterline.
for (const side of [-1, 1]) {
  const x = side * 6.73;
  parts.push(
    { name: `foot-${side}`, op: 'box', size: [2.03, 0.65, 1.99], at: [x, 0.14, 0], material: 'stone', color: '#48464c' },
    { name: `plinth-${side}`, op: 'box', size: [1.79, 0.48, 1.78], at: [x, 0.68, 0], material: 'stone', color: '#979779', emissive: 0.45 },
    { name: `rim-${side}`, op: 'box', size: [1.89, 0.13, 1.88], at: [x, 0.50, 0], material: 'brass', color: '#e8a15a', emissive: 0.65 }
  );
}
parts.push({ name: 'rubble-a', op: 'box', size: [0.9, 0.5, 0.8], at: [-6.4, 0.25, 1.4], rot: [0, 25, 8], material: 'stone', color: '#48464c' });
parts.push({ name: 'rubble-b', op: 'box', size: [0.8, 0.45, 0.7], at: [6.5, 0.22, -1.3], rot: [0, -20, -6], material: 'stone', color: '#5d605c' });
parts.push({ name: 'rubble-c', op: 'box', size: [0.5, 0.35, 0.5], at: [-5.6, 0.18, -1.2], rot: [0, 40, 4], material: 'stone', color: '#8e8a86' });

export default {
  id: 'crown-ring', kind: 'prop', displayHeight: 7.3, height: 7.3, materials: { stone: 'stone', glass: 'crystal', brass: 'metal' }, palette: PROP_PALETTE,
  parts,
};
