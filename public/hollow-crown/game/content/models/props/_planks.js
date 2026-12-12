// Plank decks as one box per plank (R4 P4F, M-SURFACES). Paint is one color per face, so a deck that is
// one box drew as one flat color (GFX-6). Here each plank is its own box with its own shade, a small
// seeded lift and a dark gap to the next, so the road reads as built boards at 11 px a tile (a plank is
// about 4 px wide). Prior art: pixelcore scenes.md `createPlanks` and `blockNormal` (each board its own
// unit, a little out of plane, so a lamp's bands step board by board) and surfaces.md `'boards'`
// (long members side by side with butt ends): 4 board shades, a dark seam, a few short boards.
//   planks({ length, width, plank, gap, colors, weights, seed, y, thick, material, stringer })
//   -> recipe parts: planks across local x (each plank spans the width along z), stringers under the
//   two long edges. colors: board shades; weights: their shares.
const hash = (i, s) => {
  let h = Math.imul(i + 1, 374761393) ^ Math.imul(s | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function planks(o) {
  const { length, width, plank = 0.38, gap = 0.05, colors, weights, seed = 1, y = 0, thick = 0.08, material = 'wood', stringer = '#2a1d1c' } = o;
  const n = Math.max(1, Math.round(length / (plank + gap))), step = length / n, sum = weights.reduce((a, b) => a + b, 0), parts = [];
  for (const side of [-1, 1]) parts.push({ name: 'stringer-' + (side < 0 ? 'n' : 's'), op: 'box', size: [length, thick, 0.16], at: [0, y + thick * 0.5, side * (width / 2 - 0.12)], material, color: stringer });
  for (let i = 0; i < n; i++) {
    let r = hash(i, seed) * sum, k = 0;
    while (k < colors.length - 1 && (r -= weights[k]) >= 0) k++;
    const lift = hash(i, seed + 7) * 0.03, short = hash(i, seed + 13) < 0.15 ? 0.25 : 0; // a few short boards
    const w = width - short, off = short ? (hash(i, seed + 19) < 0.5 ? -short / 2 : short / 2) : 0;
    parts.push({ name: 'plank-' + i, op: 'box', size: [step - gap, thick, w], at: [-length / 2 + step * (i + 0.5), y + thick + thick * 0.5 + lift, off], material, color: colors[k] });
  }
  return parts;
}
