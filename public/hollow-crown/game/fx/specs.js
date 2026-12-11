// Particle specs (ARCHITECTURE 4.6), package G6. Colors are BIBLE 3 and 10 palette colors.
// A spec: { size:[minPx, maxPx], life, speed, gravity, drag, colors:[hex over life], blend:'cut'|'add' }.
// Colors step through the list over a particle's life (no blending). Gravity is tiles/s^2 (negative rises).
// Named specs are shared: recipes name `emberSpark`, `smokeSquare` and `sporeSquare` (G2b, G2c).

const S = (size, life, speed, gravity, drag, colors, blend) => ({ size, life, speed, gravity, drag, colors, blend });

// Warm (Emberhold) and cool (Veilwood) ramps, hot to cool.
export const WARM = ['#fff1c9', '#ffd27a', '#e8a15a', '#c8703f', '#9c4a2f', '#5a2e22'];
export const COOL = ['#c8fff4', '#5ff2e0', '#3d818c', '#23304a'];
export const VIOLET = ['#e6e0ff', '#b07aff', '#6a4a9a', '#3c2a5a'];

export const SPECS = {
  // Shared names (recipes and emitters).
  emberSpark: S([1, 1], 0.9, 0.8, -0.6, 1.2, ['#fff1c9', '#ffd27a', '#e8a15a', '#9c4a2f'], 'add'),
  smokeSquare: S([2, 3], 1.8, 0.45, -0.55, 0.9, ['#5d605c', '#48464c', '#352f41'], 'cut'),
  sporeSquare: S([1, 1], 1.6, 0.4, -0.2, 0.6, ['#c8fff4', '#b07aff', '#6a4a9a'], 'add'),

  // Hits and sparks.
  spark: S([1, 2], 0.35, 4.5, 3, 2.5, ['#fff1c9', '#ffd27a', '#e8a15a'], 'add'),
  sparkTeal: S([1, 2], 0.35, 4.5, 3, 2.5, ['#c8fff4', '#5ff2e0', '#3d818c'], 'add'),
  sparkViolet: S([1, 2], 0.35, 4, 3, 2.5, ['#e6e0ff', '#b07aff', '#6a4a9a'], 'add'),
  sparkStone: S([1, 2], 0.4, 3.5, 6, 2, ['#bdb6a8', '#8a8f96', '#5d605c'], 'cut'),
  hotFlash: S([2, 3], 0.12, 1.5, 0, 4, ['#fff1c9', '#ffd27a'], 'add'),
  ember: S([1, 2], 1.1, 1.6, -0.9, 1.4, ['#ffd27a', '#ff8a2a', '#c8703f', '#7a1f24'], 'add'),
  emberRing: S([1, 2], 0.45, 3.2, 0, 4, ['#ffd27a', '#ff8a2a', '#c8703f', '#7a1f24'], 'add'),
  coalBit: S([1, 2], 0.8, 3, 9, 0.5, ['#ffd27a', '#ff8a2a', '#9c4a2f'], 'add'),
  flame: S([1, 1], 0.45, 0.7, -2.2, 1.5, ['#fff1c9', '#ffd27a', '#ff8a2a', '#a8301a'], 'add'),
  smallSmoke: S([1, 2], 1.2, 0.35, -0.5, 0.9, ['#5d605c', '#48464c', '#352f41'], 'cut'),
  dust: S([1, 2], 0.7, 1.6, -0.2, 3, ['#979779', '#5d605c', '#48464c'], 'cut'),
  // Cool magic.
  mote: S([1, 1], 1.0, 0.9, -0.4, 1.6, ['#c8fff4', '#5ff2e0', '#3d818c'], 'add'),
  moteViolet: S([2, 3], 1.0, 0.9, -0.3, 1.6, ['#b07aff', '#8a5cc8', '#6a4a9a'], 'add'),
  moteRing: S([1, 2], 0.5, 3, 0, 3.5, ['#5ff2e0', '#b07aff', '#6a4a9a'], 'add'),
  leaf: S([1, 2], 1.1, 3.6, -1.2, 1.4, ['#c8fff4', '#5ff2e0', '#4f8a48', '#2f5a3a'], 'add'),
  leafGreen: S([1, 2], 1.3, 1.6, 1.5, 1.2, ['#4f8a48', '#2f5a3a'], 'cut'),
  dustViolet: S([1, 2], 1.4, 1.6, -0.15, 1.8, ['#b07aff', '#6a4a9a', '#3c2a5a'], 'cut'),
  // Shards (deaths, glass, crystal).
  shardAmber: S([2, 3], 0.9, 3.2, 8, 0.6, ['#f2b45a', '#e8a15a', '#c8703f'], 'add'),
  shardTeal: S([2, 3], 0.9, 3.2, 8, 0.6, ['#5ff2e0', '#3d818c', '#2fb8b0'], 'add'),
  shardStone: S([1, 2], 1.0, 2.8, 9, 0.5, ['#bdb6a8', '#8a8f96', '#5d605c', '#48464c'], 'cut'),
  shardGlass: S([1, 2], 1.2, 2.6, 7, 0.6, ['#3a2a2e', '#241a1e', '#0e0a0c'], 'cut'),
  brick: S([1, 2], 1.2, 2.4, 10, 0.4, ['#c8703f', '#9c4a2f', '#5a2e22'], 'cut'),
  bark: S([1, 2], 1.2, 2.4, 10, 0.4, ['#6a4a30', '#3a2a20'], 'cut'),
  // Projectile trails.
  trailEmber: S([1, 2], 0.3, 0.3, -0.4, 2, ['#ffd27a', '#e8a15a', '#9c4a2f', '#5a2e22'], 'add'),
  trailGold: S([1, 1], 0.25, 0.3, -0.6, 2, ['#fff1c9', '#ffd36b', '#e8a15a'], 'add'),
  trailTeal: S([1, 1], 0.35, 0.25, 0, 2, ['#5ff2e0', '#3d818c'], 'add'),
  trailViolet: S([1, 1], 0.35, 0.25, 0, 2, ['#b07aff', '#6a4a9a'], 'add'),
  trailRoot: S([1, 2], 0.7, 0, 0, 0, ['#6a4a30', '#3a2a20', '#2a1d1c'], 'cut'),
  // Life and weather.
  ash: S([1, 1], 3.2, 0.25, 0.12, 0.3, ['#979779', '#5d605c', '#48464c'], 'cut'),
  ashEmber: S([1, 1], 2.6, 0.25, -0.1, 0.3, ['#ffb02e', '#ff6a1f', '#a8301a'], 'add'),
  sporeDrift: S([1, 1], 4, 0.18, -0.04, 0.2, ['#b07aff', '#5ff2e0', '#3d818c'], 'add'),
  windDust: S([1, 1], 1.0, 3.2, 0, 0, ['#bdb6a8', '#8e8a86'], 'cut'),
  splash: S([1, 1], 0.35, 1.6, 7, 0.5, ['#e8fbff', '#a8e0e8', '#5fa8c0'], 'cut'),
  lava: S([1, 2], 0.6, 1.8, 5, 0.6, ['#fff1c9', '#ffb02e', '#ff6a1f', '#a8301a'], 'add'),
  water: S([1, 1], 0.4, 1.2, 6, 0.6, ['#e8fbff', '#a8e0e8', '#5fa8c0'], 'cut'),
  gold: S([1, 1], 0.9, 2.4, -1.8, 1.4, ['#fff1c9', '#ffd27a', '#e8a15a'], 'add'),
  bleed: S([1, 1], 0.5, 0.6, 5, 1, ['#a3242e', '#7a1f24'], 'cut'),
  scale: S([1, 1], 0.8, 2.6, 8, 0.5, ['#e8fbff', '#bdb6a8', '#8a8f96'], 'cut'),
  dustLilac: S([1, 2], 1.2, 1.0, -0.2, 1.6, ['#e8e0d0', '#8d74b8', '#6a4a9a'], 'cut'),
  steam: S([1, 2], 1.6, 0.35, -0.6, 0.8, ['#e8e0d0', '#bdb6a8', '#8e8a86'], 'cut'),
};

// Spec by name or the spec itself.
export const specOf = (s) => (typeof s === 'string' ? SPECS[s] : s);

// Every spec obeys the engine rules: whole-pixel sizes, two blend modes, palette hex colors.
export function checkSpec(s, name = 'spec') {
  const out = [];
  if (!s || typeof s !== 'object') return [name + ': not a spec'];
  if (!Array.isArray(s.size) || s.size.length !== 2 || s.size.some((v) => !Number.isInteger(v) || v < 1 || v > 4)) out.push(name + ': size must be two whole pixels 1 to 4');
  if (!(s.life > 0)) out.push(name + ': life');
  if (s.blend !== 'cut' && s.blend !== 'add') out.push(name + ': blend');
  if (!Array.isArray(s.colors) || !s.colors.length || s.colors.some((c) => !/^#[0-9a-f]{6}$/.test(c))) out.push(name + ': colors');
  return out;
}
