// Shared parts of the structure recipes (package G2c): palettes, the Hold Fast shell and stage helpers.
// Pure data and small functions; runs in node.

// Emberhold: BIBLE 3.1 key, the stone and night-paving ramps (BIBLE 10.1), lamp light and water.
export const EMBER_PALETTE = Object.freeze([
  '#0b0e24', '#2b1d1a', '#5a2e22', '#8a5a3a', '#9c4a2f', '#c8703f', '#e8a15a', '#ffb347', '#ffd27a', '#fff1c9',
  '#ff8a2a', '#7a1f24', '#b8862f', '#4a4f57', '#151c33', '#241c34', '#352f41', '#48464c', '#5d605c', '#979779',
  '#bdb6a8', '#1f3a5a', '#2f6a8a', '#3d818c', '#5fa8c0', '#a8e0e8', '#e8fbff', '#3a2a20', '#6a4a30',
]);

// Veilwood: BIBLE 3.2 key, bark, moss, stone and ink ramps, plus the rest of the shared ramps of BIBLE 10.1
// (every scene palette adds them).
export const VEIL_PALETTE = Object.freeze([
  '#0b0e24', '#10131f', '#111930', '#23304a', '#232e43', '#3c2a5a', '#6a4a9a', '#b07aff', '#2f5a3a', '#4f8a48',
  '#20342a', '#406d48', '#5ff2e0', '#c8fff4', '#3d818c', '#8a8f96', '#3a2a20', '#6a4a30', '#2a1d1c', '#352f41',
  '#48464c', '#5d605c', '#979779', '#1f3a5a', '#2f6a8a',
  '#0d182c', '#192737', '#284157', '#2d5837', '#bdb6a8', '#151c33', '#241c34', '#5fa8c0', '#a8e0e8', '#e8fbff',
]);

export const MATS = Object.freeze({
  brick: 'brick', clay: 'clay', stone: 'stone', slate: 'stone', glow: 'lava', iron: 'metal', brass: 'metal',
  cloth: 'cloth', wood: 'wood', bark: 'wood', moss: 'moss', crystal: 'crystal', glass: 'glass', water: 'water',
  leaf: 'foliage', skin: 'skin',
});

// Damage stages (BIBLE 7.1): 100, 66, 33 and 0 (dead). Light strength per stage: the pool dims as the
// building breaks and dies with it.
export const STAGES = Object.freeze([100, 66, 33, 0]);
export const STAGE_LIGHT = Object.freeze({ 100: 1, 66: 0.75, 33: 0.5, 0: 0 });
export function stageFor(hp, hpMax) {
  if (!(hp > 0)) return 0;
  const f = hp / (hpMax || 1);
  return f > 2 / 3 ? 100 : f > 1 / 3 ? 66 : 33;
}

// Hold Fast (BIBLE 7): a glass (Emberhold) or bark (Veilwood) shell that flashes over the building.
// A cage of ribs and rings, so the building still reads through it. r: radius at the base, h: height
// (model units). -> part list for `variants.holdFast`.
export function shellParts(faction, r, h, at = [0, 0, 0]) {
  const ember = faction === 'emberhold';
  const rib = ember ? '#ffd27a' : '#6a4a30', ring = ember ? '#fff1c9' : '#5ff2e0';
  const ribMat = ember ? 'glass' : 'bark', parts = [];
  const n = 8, top = h * 1.04;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 360;
    // each rib: a curve from the base ring up and in to the crown, as a short sweep
    const path = [];
    for (let k = 0; k <= 4; k++) {
      const t = k / 4, rr = r * (1.08 - 0.75 * t * t);
      path.push([rr, t * top, 0]);
    }
    parts.push({ name: `shellRib${i}`, op: 'sweep', shape: [[-0.06, -0.06], [0.06, -0.06], [0.06, 0.06], [-0.06, 0.06]], path,
      at: [at[0], at[1], at[2]], rot: [0, a, 0], material: ribMat, color: rib, emissive: ember ? 0.6 : 0 });
  }
  for (const [k, t] of [[0, 0.05], [1, 0.5], [2, 0.85]]) {
    parts.push({ name: `shellRing${k}`, op: 'torus', R: r * (1.08 - 0.75 * t * t), r: 0.07, seg: 16, seg2: 4,
      at: [at[0], at[1] + t * top, at[2]], material: ember ? 'glass' : 'crystal', color: ring, emissive: 1 });
  }
  return parts;
}

// Scale the width of a recipe's parts by k (lathe radii, `r`, and the x and z of `at`), keeping heights.
// Used after fitting a silhouette to its reference. Returns the same array.
export function widen(parts, k) {
  for (const p of parts) {
    if (p.profile) p.profile = p.profile.map(([a, b]) => [+(a * k).toFixed(4), b]);
    if (p.r != null && p.op !== 'sphere' && p.op !== 'torus') p.r = +(p.r * k).toFixed(4);
    if (p.at) p.at = [+(p.at[0] * k).toFixed(4), p.at[1], +(p.at[2] * k).toFixed(4)];
  }
  return parts;
}

// 2D shapes for arches (x across, y up). archWall: the lintel of a wall h tall over an arched opening of
// half-width a, straight sides up to ys, then a half circle (w is kept for the call shape). archBand: a band from radius r0 to r1 over
// the arch (and down its straight sides to y = 0 when legs is true).
export function archWall(w, h, a, ys, seg = 8) {
  // the lintel over the opening only (the sides are boxes): ear clipping stays simple
  const s = [[-a, h], [-a, ys]];
  for (let i = 1; i < seg; i++) { const t = Math.PI - (i / seg) * Math.PI; s.push([+(a * Math.cos(t)).toFixed(4), +(ys + a * Math.sin(t)).toFixed(4)]); }
  s.push([a, ys], [a, h]);
  return s;
}
export function archBand(r0, r1, ys, legs = false, seg = 8) {
  const outer = [], inner = [];
  for (let i = 0; i <= seg; i++) {
    const t = Math.PI - (i / seg) * Math.PI;
    outer.push([+(r1 * Math.cos(t)).toFixed(4), +(ys + r1 * Math.sin(t)).toFixed(4)]);
    inner.push([+(r0 * Math.cos(t)).toFixed(4), +(ys + r0 * Math.sin(t)).toFixed(4)]);
  }
  if (legs) return [[-r1, 0], ...outer, [r1, 0], [r0, 0], ...inner.reverse(), [-r0, 0]];
  return [...outer, ...inner.reverse()];
}
