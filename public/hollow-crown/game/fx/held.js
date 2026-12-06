// Held pixel store, package G6: the shapes the pen draws (rings, domes, wings, rain) are rebuilt every
// frame, so they need no speed, age or random numbers. This store writes the renderer's particle
// instance layout (engine/render/particles.js, PARTICLE_FLOATS: x, y, z, size, r, g, b, glow) straight
// into two typed arrays, cut pixels and additive pixels, and has the same draw interface
// (`count`, `upload(gl)`, `clear()`), so the renderer draws it like any particle store.
import { PARTICLE_FLOATS } from '../../engine/render/index.js';
import { track, generation } from '../../engine/gl/index.js';
import { hex } from '../../engine/core/index.js';

export function createHeld(max = 4096) {
  const F = PARTICLE_FLOATS;
  const cut = new Float32Array(max * F), add = new Float32Array(max * F), out = new Float32Array(max * F);
  const colors = new Map();
  let nc = 0, na = 0, buf = null, bufGen = null;
  const rgb = (c) => { let v = colors.get(c); if (!v) { v = hex(c); colors.set(c, v); } return v; };
  const H = {
    get count() { return nc + na; },
    cut: 0,
    // One pixel block of `size` texels at a world point; color is '#rrggbb'.
    put(x, y, z, color, glow, size) {
      if (nc + na >= max) return false;
      const a = glow ? add : cut, o = (glow ? na++ : nc++) * F, c = rgb(color);
      a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = size;
      a[o + 4] = c[0]; a[o + 5] = c[1]; a[o + 6] = c[2]; a[o + 7] = glow ? 1 : 0;
      return true;
    },
    // Engine store interface, for code that emits through it (one pixel per call).
    emit(spec, n, at) { for (let k = 0; k < n; k++) H.put(at[0], at[1], at[2], spec.colors[0], spec.blend === 'add', spec.size[0]); },
    update() {},
    clear() { nc = 0; na = 0; },
    pack() {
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
      return { buf, cut: nc, add: na };
    },
  };
  return H;
}
