// Shape batch packing. Pure code: runs in node.
// One instance = 36 floats. Layout (vec4 each):
//  0: x, y, w, h        1: r, rot, bevel, z       2: type, row, step, flags
//  3: emissive r,g,b, k 4: height, material, 0, 0   5..8: poly points (8 x,y pairs)
// flags (a whole number in a float): bits 0-1 normal mode, 2-6 mask bits 0-4, 7 flip x, 8 flip y, 9-12 poly point
// count, 13-14 mask bits 5-6. The shader puts the mask in the G-buffer (A1.A, with bit 7 set).
export const FLOATS = 36;
export const TYPES = { capsule: 0, rbox: 1, ring: 2, circle: 3, poly: 4 };
export const NORMAL_MODES = { sdf: 0, edge: 1, flat: 2 };
// noglow: the halo of a lamp is never drawn over this shape (for the hero and other things that must stay readable).
// receive (round 6): with noshadow, the shape still casts no key shadow, but it is darkened inside one (the hero
//   under a wall shadow). Without noshadow it changes nothing: a shape receives by default.
// glowover (round 6): on a lamp shape. Its halo is also drawn over noglow shapes (the hero's own antenna tip).
export const MASK_BITS = { none: 0, outline: 1, noshadow: 2, occluder: 4, noglow: 8, receive: 16, glowover: 32 };
const BLACK = [0, 0, 0];
export const ROT_STEPS = 24;       // rotation is quantised to 15 degrees

export const quantRot = (rot) => Math.round(((rot || 0) / (Math.PI * 2)) * ROT_STEPS) * ((Math.PI * 2) / ROT_STEPS);

export function maskFlags(mask) {
  if (!mask) return 0;
  if (typeof mask === 'string') {
    const b = MASK_BITS[mask];
    if (b === undefined) throw new Error('unknown mask ' + mask);
    return b;
  }
  let f = 0;
  for (let i = 0; i < mask.length; i++) {
    const b = MASK_BITS[mask[i]];
    if (b === undefined) throw new Error('unknown mask ' + mask[i]);
    f |= b;
  }
  return f;
}

// Write one record into out[o..o+36). `row` is the resolved palette row.
export function packShape(rec, row, out, o, hexRgb) {
  const type = TYPES[rec.type];
  if (type === undefined) throw new Error('unknown shape type ' + rec.type);
  const nm = NORMAL_MODES[rec.normalMode ?? 'sdf'];
  if (nm === undefined) throw new Error('unknown normalMode ' + rec.normalMode);
  let w = rec.w ?? 1, h = rec.h ?? w;
  if (type === TYPES.circle) h = w;
  let npts = 0;
  out.fill(0, o + 18, o + FLOATS);
  if (type === TYPES.poly) {
    const p = rec.pts || [];
    npts = p.length >> 1;
    if (npts < 3 || npts > 8) throw new Error('poly needs 3 to 8 points');
    for (let i = 0; i < npts * 2; i++) out[o + 20 + i] = p[i];
    // Bounds for the quad: the box of the points about the centre (round 6; it was the largest point distance).
    let mx = 0.5, my = 0.5;
    for (let i = 0; i < npts; i++) { const ax = Math.abs(p[i * 2]), ay = Math.abs(p[i * 2 + 1]); if (ax > mx) mx = ax; if (ay > my) my = ay; }
    w = mx * 2; h = my * 2;
  }
  const mk = maskFlags(rec.mask);
  const fl = nm | ((mk & 31) << 2) | ((rec.flip?.x ? 1 : 0) << 7) | ((rec.flip?.y ? 1 : 0) << 8) | (npts << 9) | ((mk >> 5) << 13);
  const em = rec.emissive;
  const rgb = em ? hexRgb(em.color) : BLACK;
  out[o] = rec.x; out[o + 1] = rec.y; out[o + 2] = w; out[o + 3] = h;
  out[o + 4] = rec.r ?? 0; out[o + 5] = type === TYPES.poly ? 0 : quantRot(rec.rot); out[o + 6] = rec.bevel ?? 2; out[o + 7] = rec.z ?? 0;
  out[o + 8] = type; out[o + 9] = row; out[o + 10] = rec.step ?? 128; out[o + 11] = fl;
  out[o + 12] = rgb[0] / 255; out[o + 13] = rgb[1] / 255; out[o + 14] = rgb[2] / 255; out[o + 15] = em ? (em.k ?? 1) : 0;
  out[o + 16] = rec.height ?? 0; out[o + 17] = rec.material ?? 0;
  return o + FLOATS;
}
