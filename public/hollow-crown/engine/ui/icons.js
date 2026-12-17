// Icon atlas (ARCHITECTURE 2.10): 24 x 24 RGBA icons in one texture, the batch's second texture.
// Ability and item icons are rendered once at load: the integrator passes `render(recipe, size)`
// (the full pixel renderer drawing a small recipe) and calls addRecipe. Until then, or without a
// renderer, an icon can be painted from code with add(id, painter).
import { tex2D, generation } from '../gl/index.js';

export const ICON_SIZE = 24;

// opts: { size: 24, cols: 16, rows: 16, render(recipe, size) -> Uint8Array RGBA }
export function createIconAtlas(gl, opts = {}) {
  const size = opts.size || ICON_SIZE, cols = opts.cols || 16, rows = opts.rows || 16;
  const W = cols * size, H = rows * size;
  const data = new Uint8Array(W * H * 4);
  const slots = new Map();
  let tex = null, dirty = true, texGen = -1;
  const atlas = {
    size, w: W, h: H, data,
    get tex() {
      // New texture after a context restore (generation changed), as in render/particles.js.
      if (!tex || texGen !== generation(gl)) { tex = tex2D(gl, { w: W, h: H, format: 'rgba8', data }); texGen = generation(gl); dirty = false; } // tex2D uploads data
      if (dirty) { tex.upload(data); dirty = false; } return tex.tex; },
    has: (id) => slots.has(id),
    uv: (id) => slots.get(id),
    // pixels: Uint8Array size*size*4, or painter(set(x, y, '#rrggbb' | [r,g,b,a])) -> [u, v, size]
    add(id, pixels) {
      let at = slots.get(id);
      if (!at) {
        const n = slots.size;
        if (n >= cols * rows) throw new Error('icon atlas full');
        at = [(n % cols) * size, Math.floor(n / cols) * size, size];
        slots.set(id, at);
      }
      const px = typeof pixels === 'function' ? paint(size, pixels) : pixels;
      for (let y = 0; y < size; y++) data.set(px.subarray(y * size * 4, (y + 1) * size * 4), ((at[1] + y) * W + at[0]) * 4);
      dirty = true;
      return at;
    },
    addRecipe(id, recipe) {
      if (!opts.render) throw new Error('icon atlas: no renderer given');
      return atlas.add(id, opts.render(recipe, size));
    },
    // Keep the allocation when only the pixels change (minimap resize, artwork load).
    // The getter recreates the texture itself after a context loss.
    rebuild() { dirty = true; },
  };
  return atlas;
}

function paint(size, painter) {
  const px = new Uint8Array(size * size * 4);
  painter((x, y, c) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const v = typeof c === 'string' ? [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), 255] : c;
    px.set(v, (y * size + x) * 4);
  });
  return px;
}
