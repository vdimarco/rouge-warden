// Held pixel store, package G6: the shapes the pen draws (rings, domes, wings, rain) are rebuilt every
// frame, so they need no speed, age or random numbers. This store writes the renderer's particle
// instance layout (engine/render/particles.js, PARTICLE_FLOATS: x, y, z, size, r, g, b, glow) straight
// into two typed arrays, cut pixels and additive pixels, and has the same draw interface
// (`count`, `upload(gl)`, `clear()`), so the renderer draws it like any particle store.
//
// Glow modes (the `glow` argument): 0 or false: a plain opaque pixel. 1 or true: an opaque pixel that
// also seeds the glow halo (it keeps its exact palette color, R1 fix for CR-style 18: additive pixels
// over a lit ground washed to white). 2: a true additive pixel.
// The pen (pen.js) writes into `cutArr` and `addArr` itself, through `nc` and `na`; `put` is the slow
// path for other callers.
import { PARTICLE_FLOATS } from '../../engine/render/index.js';
import { track, generation } from '../../engine/gl/index.js';
import { rgbOf } from './rgb.js';

export function createHeld(max = 4096) {
  const F = PARTICLE_FLOATS;
  const cut = new Float32Array(max * F), add = new Float32Array(max * F), out = new Float32Array(max * F);
  let buf = null, bufGen = null;
  const H = {
    max, cutArr: cut, addArr: add, nc: 0, na: 0,
    get count() { return H.nc + H.na; },
    cut: 0,
    // One pixel block of `size` texels at a world point; color is '#rrggbb' or [r, g, b].
    put(x, y, z, color, glow, size = 1) {
      if (H.nc + H.na >= max) return false;
      const c = typeof color === 'string' ? rgbOf(color) : color;
      let a, o;
      if (glow === 2) { a = add; o = H.na++ * F; } else { a = cut; o = H.nc++ * F; }
      a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = size;
      a[o + 4] = c[0]; a[o + 5] = c[1]; a[o + 6] = c[2]; a[o + 7] = glow ? 1 : 0;
      return true;
    },
    // Engine store interface, for code that emits through it (one pixel per call).
    emit(spec, n, at) { for (let k = 0; k < n; k++) H.put(at[0], at[1], at[2], spec.colors[0], spec.blend === 'add' ? 1 : 0, spec.size[0]); },
    update() {},
    clear() { H.nc = 0; H.na = 0; },
    pack() {
      const nc = H.nc, na = H.na;
      out.set(cut.subarray(0, nc * F), 0);
      out.set(add.subarray(0, na * F), nc * F);
      H.cut = nc;
      return (nc + na) * F;
    },
    data: out,
    upload(gl) {
      if (!buf || bufGen !== generation(gl)) {
        buf = track(gl, 'buffer', gl.createBuffer());
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, out.byteLength, gl.DYNAMIC_DRAW);
        bufGen = generation(gl);
      }
      const n = H.pack();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      if (n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, out.subarray(0, n));
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      return { buf, cut: H.nc, add: H.na };
    },
  };
  return H;
}
