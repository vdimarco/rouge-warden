// Toon ramp texture: 256 x 32 RGBA8, one row per material (research/rendering.md 2.4, LOCKED.md "Shading").
// The light pass looks up the row at u = light level (0..1) and reads:
//   R = band brightness (0 shadow, about 0.5 mid, 1 lit), G = band index * 64,
//   B = pull toward the mood's shadow tint, A = warm push toward the key light color.
// Three bands for every material; a 4th highlight band on metal, glass, crystal and water.
export const RAMP_W = 256, RAMP_H = 32;

export const MATERIALS = Object.freeze({
  stone: 0, brick: 1, clay: 2, wood: 3, cloth: 4, moss: 5, foliage: 6, metal: 7,
  glass: 8, crystal: 9, water: 10, skin: 11, fur: 12, lava: 13, ground: 14,
});
export const SHINY = Object.freeze(['metal', 'glass', 'crystal', 'water']);

// Per material: band edges on u, mid brightness, shadow tint pull, warm push.
// Foliage and moss keep a wider mid band (soft canopies); stone and brick a crisp, narrow one.
const DEFAULT = { edges: [0.34, 0.62], mid: 0.5, tint: [0.3, 0.12, 0], warm: [0, 0.1, 0.25] };
const SPEC = {
  stone: { edges: [0.36, 0.64], mid: 0.48 },
  brick: { edges: [0.36, 0.64], mid: 0.5 },
  clay: { edges: [0.34, 0.62], mid: 0.52 },
  wood: { edges: [0.34, 0.62], mid: 0.5 },
  cloth: { edges: [0.3, 0.6], mid: 0.55 },
  moss: { edges: [0.3, 0.6], mid: 0.52 },
  foliage: { edges: [0.28, 0.58], mid: 0.52, tint: [0.36, 0.14, 0] },
  metal: { edges: [0.34, 0.62, 0.9], mid: 0.45, hi: 1.0 },
  glass: { edges: [0.3, 0.6, 0.88], mid: 0.55, hi: 1.0 },
  crystal: { edges: [0.3, 0.6, 0.88], mid: 0.6, hi: 1.0 },
  water: { edges: [0.3, 0.6, 0.92], mid: 0.55, hi: 1.0 },
  skin: { edges: [0.3, 0.6], mid: 0.58, tint: [0.32, 0.12, 0] },
  fur: { edges: [0.3, 0.6], mid: 0.52 },
  lava: { edges: [0.3, 0.6], mid: 0.7, tint: [0.15, 0.05, 0] },
  ground: { edges: [0.34, 0.62], mid: 0.5 },
};

// materials: optional override { name: { edges, mid, tint, warm } }.
export function buildRamps(materials) {
  const data = new Uint8Array(RAMP_W * RAMP_H * 4);
  const rows = [];
  for (const name of Object.keys(MATERIALS)) {
    const s = Object.assign({}, DEFAULT, SPEC[name], materials && materials[name]);
    rows[MATERIALS[name]] = s;
  }
  for (let r = 0; r < RAMP_H; r++) {
    const s = rows[r] || rows[MATERIALS.stone];
    const levels = [0, s.mid, 1, s.hi || 1];
    const tint = s.tint || DEFAULT.tint, warm = s.warm || DEFAULT.warm;
    for (let x = 0; x < RAMP_W; x++) {
      const u = x / (RAMP_W - 1);
      let band = 0;
      while (band < s.edges.length && u >= s.edges[band]) band++;
      const i = (r * RAMP_W + x) * 4;
      data[i] = Math.round(levels[band] * 255);
      data[i + 1] = band * 64;
      data[i + 2] = Math.round((tint[band] || 0) * 255);
      data[i + 3] = Math.round((warm[Math.min(band, 2)] || 0) * 255);
    }
  }
  return data;
}
