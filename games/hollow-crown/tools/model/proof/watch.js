// Proof recipe: Emberhold Watch (outer tower), from refs/locked/structures/emb-towers.webp (left tower).
// Brick lighthouse: grey stone plinth, tapered octagonal brick shaft, orange gallery ledge, glowing
// lantern with dark mullions, flared slate cone roof with a finial, banner arm with the broken-ring
// sigil, arched door and step. Units: 1 = 40 sheet px; displayHeight scales it (see the note there).
const oct = { seg: 8 };
const K = 0.86; // radius factor, fitted against the reference silhouette
const r = (v) => +(v * K).toFixed(3);
export default {
  id: 'proof-emb-watch',
  ref: { file: 'structures/emb-towers.webp', views: { threeQuarter: [192, 160, 176, 372] }, bg: '#2d3144', px: 3, pitch: 26, yaw: { threeQuarter: 12 } },
  kind: 'structure', displayHeight: 5.7, // 7.0 in ARCHITECTURE 0.2 gives 81 px in game for this wide tower; 5.7 gives the 55 to 70 px band
  materials: { brick: 'brick', clay: 'clay', stone: 'stone', slate: 'stone', glow: 'lava', iron: 'metal', brass: 'metal', cloth: 'cloth', wood: 'wood' },
  palette: ['#0b0e24', '#2b1d1a', '#5a2e22', '#8a5a3a', '#9c4a2f', '#c8703f', '#e8a15a', '#ffd27a', '#fff1c9', '#7a1f24', '#b8862f',
    '#4a4f57', '#151c33', '#241c34', '#352f41', '#4a4458', '#48464c', '#5d605c', '#979779', '#bdb6a8'],
  parts: [
    { name: 'plinth', op: 'lathe', ...oct, profile: [[r(1.7), 0], [r(1.7), 0.5], [r(1.54), 0.56]], material: 'stone', color: '#5d605c',
      bands: [{ y: [0.5, 0.6], color: '#979779' }] },
    { name: 'shaft', op: 'lathe', ...oct, profile: [[r(1.52), 0.56], [r(1.2), 3.7]], material: 'brick', color: '#5a2e22',
      // odd bricks darker red, not lighter: lit, a light odd brick snapped to orange and read as patches.
      // Flat facets: the reference shaft is an octagon with one tone per face, and smooth bands cut
      // across the brick rows (R0b, CR-style 17).
      paint: { pattern: 'bricks', colors: ['#5a2e22', '#7a1f24'], scale: 0.4, rowHeight: 0.2, round: true, radius: 1.2, odd: 0.22 }, smooth: false },
    { name: 'corbel', op: 'lathe', ...oct, profile: [[r(1.2), 3.7], [r(1.5), 3.95]], material: 'brick', color: '#5a2e22' },
    { name: 'gallery', op: 'lathe', ...oct, profile: [[r(1.54), 3.95], [r(1.54), 4.4], [0, 4.42]], material: 'clay', color: '#c8703f',
      bands: [{ y: [3.9, 4.05], color: '#9c4a2f' }] },
    { name: 'lantern', op: 'lathe', ...oct, profile: [[r(1.0), 4.4], [r(1.0), 5.5], [0, 5.52]], material: 'glow', color: '#ffd27a', emissive: 1,
      paint: { pattern: 'stripes', colors: ['#ffd27a', '#ffd27a', '#5a2e22'], scale: 0.24, round: true, radius: 1.0 } },
    { name: 'eave', op: 'lathe', ...oct, profile: [[r(1.02), 5.48], [r(1.46), 5.6], [r(1.46), 5.82], [0, 5.86]], material: 'slate', color: '#241c34' },
    { name: 'roof', op: 'lathe', ...oct, profile: [[r(1.36), 5.82], [r(1.05), 6.4], [r(0.7), 7.0], [r(0.36), 7.55], [0, 7.8]], material: 'slate', color: '#241c34',
      paint: { pattern: 'bands', colors: ['#241c34', '#241c34', '#352f41'], scale: 0.18 } },
    { name: 'finial', op: 'cone', r: 0.13, h: 0.45, seg: 6, at: [0, 7.92, 0], material: 'slate', color: '#241c34' },
    { name: 'arm', op: 'box', size: [1.3, 0.12, 0.12], at: [r(1.6) + 0.15, 3.7, 0.15], material: 'iron', color: '#4a4f57' },
    { name: 'armCap', op: 'box', size: [0.16, 0.34, 0.16], at: [r(1.6) + 0.75, 3.8, 0.15], material: 'brass', color: '#b8862f' },
    { name: 'banner', op: 'extrude', shape: [[-0.3, 0], [0.3, 0], [0.3, -1.3], [0, -1.55], [-0.3, -1.3]], depth: 0.06, at: [r(1.6) + 0.35, 3.62, 0.22], rot: [0, -12, 0], material: 'cloth', color: '#7a1f24' },
    { name: 'sigil', op: 'torus', R: 0.16, r: 0.04, seg: 8, seg2: 4, at: [r(1.6) + 0.36, 3.05, 0.27], rot: [90, -12, 0], material: 'brass', color: '#b8862f' },
    { name: 'window', op: 'box', size: [0.16, 0.34, 0.1], at: [r(0.95), 2.6, r(0.8)], rot: [0, 50, 0], material: 'glow', color: '#ffd27a', emissive: 1 },
    { name: 'door', op: 'box', size: [0.46, 0.9, 0.12], at: [r(0.57), 1.0, r(1.34)], rot: [0, 22, 0], material: 'wood', color: '#2b1d1a' },
    { name: 'doorArch', op: 'torus', R: 0.28, r: 0.07, seg: 8, seg2: 4, at: [r(0.57), 1.45, r(1.36)], rot: [90, 22, 0], material: 'brick', color: '#9c4a2f' },
    { name: 'step', op: 'box', size: [0.7, 0.18, 0.5], at: [r(0.68), 0.09, r(1.84)], rot: [0, 22, 0], material: 'stone', color: '#979779' },
  ],
  sockets: { lantern: { at: [0, 4.85, 0] }, window: { at: [r(0.98), 2.6, r(0.87)] } },
  lights: [
    { socket: 'lantern', color: '#ffd27a', radius: 7, intensity: 1, steps: 4, flicker: 0.08 },
    { socket: 'window', color: '#ff8a2a', radius: 2, intensity: 0.5, steps: 3 },
  ],
  stages: {
    66: [{ name: 'finial', hide: true }],
    33: [{ name: 'finial', hide: true }, { name: 'banner', hide: true }, { name: 'sigil', hide: true }, { name: 'roof', profile: [[r(1.36), 5.82], [r(1.0), 6.5], [r(0.5), 6.8], [0, 6.9]] }],
    0: [{ name: 'finial', hide: true }, { name: 'banner', hide: true }, { name: 'sigil', hide: true }, { name: 'roof', hide: true }, { name: 'lantern', hide: true }, { name: 'eave', hide: true }],
  },
};
