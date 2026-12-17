// Leaf-cluster canopies (graphics round 3, track W, 2026-12-14; design.md "Tree canopies in clusters").
// A crown was one flattened sphere, so from the game camera it read as a flat disc (critic: "tree canopies are
// flat"). canopy() gives a crown of lumps instead: a shadowed under-mass, a core, a ring of side clusters and
// lit top clusters. Every lump is a small smooth sphere, so the light pass's 3 toon bands give each one its own
// lit side and shadow side, and the painted value steps (shadow, mid, lit: three greens of the place) keep the
// form at dusk and night, when the key light is weak. The outline then shows bumps, not a circle.
// After the "cluster" method of painted pixel-art trees (Saint11's tree tutorial: a dark base mass, mid clumps,
// a few lit clumps on the light side) and the lumpy-sphere foliage of low-poly stylised trees.
import { PROP_PALETTE } from './_palette.js';

function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r2 = (v) => Math.round(v * 100) / 100;

// o: { name, at: [x, y, z], r, squash (y scale), colors: [shadow, mid, lit], accent (color, optional: every second
//      side cluster), topColors (optional, one per top cluster, else lit), side (count), tops (count), lumpLevel (sphere level of the small lumps, default 0: 20 faces, smooth normals), seed, material }. Props stand at a random yaw, so the painted values run by height only
// (shadow under, mid round the middle, lit on top); the light pass gives the sun side and the shade side.
export function canopy(o) {
  const R = rng(o.seed || 1), [cx, cy, cz] = o.at, r = o.r, sq = o.squash ?? 0.8, mat = o.material || 'leaves';
  const [shadow, mid, lit] = o.colors;
  const parts = [];
  // Under-mass: wide, low, the shadow green.
  parts.push({ name: o.name + '-under', op: 'sphere', r: r2(r * 0.9), level: 1, at: [cx, r2(cy - r * 0.28 * sq), cz], scale: [1.15, r2(sq * 0.7), 1.15], jitter: 0.06, seed: o.seed, material: mat, color: shadow });
  // Core.
  parts.push({ name: o.name + '-core', op: 'sphere', r: r2(r * 0.8), level: 1, at: [cx, cy, cz], scale: [1, sq, 1], jitter: 0.07, seed: (o.seed || 1) + 1, material: mat, color: mid });
  // Side clusters round the middle (every second one the accent, when there is one).
  const n = o.side ?? 4, a0 = R() * Math.PI * 2;
  for (let k = 0; k < n; k++) {
    // Fix round: the clusters sit deeper in the core (0.5 r out, was 0.62), so the crown reads as one mass with a
    // lumpy rim, not a cabbage of separate balls each with its own inner outline.
    const a = a0 + (k / n) * Math.PI * 2 + (R() - 0.5) * 0.6, d = r * (0.5 + R() * 0.08);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const col = o.accent && k % 2 === 1 ? o.accent : mid;
    parts.push({ name: `${o.name}-side${k}`, op: 'sphere', r: r2(r * (0.45 + R() * 0.1)), level: o.lumpLevel ?? 0, at: [r2(cx + x), r2(cy + (R() - 0.7) * r * 0.2 * sq), r2(cz + z)], scale: [1, sq, 1], jitter: 0.06, seed: (o.seed || 1) + 10 + k, material: mat, color: col });
  }
  // Lit top clusters.
  const tops = o.tops ?? 2;
  for (let k = 0; k < tops; k++) {
    // Tops sit low in the core (0.3 r up, was 0.42) and are painted no lighter than the place's mid step by the
    // callers: the light pass gives them their lit side, so they do not outshine heroes at dusk and night.
    const a = a0 + 0.8 + k * (Math.PI * 2 / Math.max(1, tops)), d = r * (0.22 + R() * 0.1);
    const col = o.topColors ? o.topColors[k % o.topColors.length] : lit;
    parts.push({ name: `${o.name}-top${k}`, op: 'sphere', r: r2(r * (0.42 + R() * 0.08)), level: o.lumpLevel ?? 0, at: [r2(cx + Math.cos(a) * d), r2(cy + r * 0.3 * sq), r2(cz + Math.sin(a) * d)], scale: [1, sq, 1], jitter: 0.05, seed: (o.seed || 1) + 20 + k, material: mat, color: col });
  }
  return parts;
}
export { PROP_PALETTE };
