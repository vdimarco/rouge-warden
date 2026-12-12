// UI batch (ARCHITECTURE 2.10, 3.2 pass 10): one dynamic quad buffer, one mask atlas, one icon
// atlas, one draw call per frame (a second only if the buffer fills). Coordinates are whole UI
// pixels, origin top-left, y down; one UI pixel is k device pixels. Shaders read textures with
// texelFetch at the UI pixel, so glyphs and icons land pixel-exact at any whole scale.
// Quad modes: 0 flat or mask (atlas R8 x color), 1 icon (RGBA x tint), 2 cooldown sweep.
import { program, tex2D, track, generation } from '../gl/index.js';

export const QUAD_BYTES = 4 * 24; // 4 vertices x (x, y, u, v floats; rgba8; mode, steps, w, h bytes)
const MODE_MASK = 0, MODE_ICON = 1, MODE_SWEEP = 2;
export const SWEEP_STEPS = 16;

const VS = `
layout(location = 0) in vec4 aPos;
layout(location = 1) in vec4 aCol;
layout(location = 2) in uvec4 aMode;
uniform vec2 uScale;
out vec2 vUV;
out vec4 vCol;
flat out uvec4 vMode;
void main() {
  vUV = aPos.zw; vCol = aCol; vMode = aMode;
  gl_Position = vec4(aPos.x * uScale.x - 1.0, 1.0 - aPos.y * uScale.y, 0.0, 1.0);
}`;
const FS = `
uniform sampler2D uAtlas;
uniform sampler2D uIcons;
in vec2 vUV;
in vec4 vCol;
flat in uvec4 vMode;
out vec4 oColor;
const float TAU = 6.28318530718;
void main() {
  ivec2 t = ivec2(floor(vUV));
  if (vMode.x == 0u) {
    if (texelFetch(uAtlas, t, 0).r < 0.5) discard;
    oColor = vCol;
  } else if (vMode.x == 1u) {
    vec4 c = texelFetch(uIcons, t, 0);
    if (c.a < 0.5) discard;
    oColor = vec4(c.rgb * vCol.rgb, vCol.a);
  } else {
    // Cooldown shade: angle of this UI pixel's centre from 12 o'clock, clockwise.
    vec2 d = floor(vUV) + 0.5 - vec2(vMode.zw) * 0.5;
    float a = atan(d.x, -d.y);
    if (a < 0.0) a += TAU;
    float start = (1.0 - float(vMode.y) / ${SWEEP_STEPS}.0) * TAU;
    if (a < start) discard;
    oColor = vCol;
  }
}`;

// Packed RGBA (0xRRGGBBAA) from '#rrggbb' and an alpha 0..1. Cached.
const cache = new Map();
export function rgba(c, a = 1) {
  if (typeof c === 'number') return c >>> 0;
  // Two-level cache (color, then alpha): no key string per call (R2 GFX-perf, UI garbage).
  let m = cache.get(c);
  if (m === undefined) { m = new Map(); cache.set(c, m); }
  let v = m.get(a);
  if (v === undefined) {
    const n = parseInt(c.slice(1, 7), 16);
    v = ((n << 8) | Math.round(Math.max(0, Math.min(1, a)) * 255)) >>> 0;
    m.set(a, v);
  }
  return v;
}

// Shelf packer for the R8 mask atlas. Texel (0, 0) is white for flat rects.
export function createMaskAtlas(w = 512, h = 512) {
  const data = new Uint8Array(w * h);
  data[0] = 255;
  let x = 2, y = 0, rowH = 2;
  const atlas = {
    w, h, data, dirty: true,
    add(gw, gh, mask) {
      if (x + gw > w) { x = 0; y += rowH + 1; rowH = 0; }
      if (y + gh > h) throw new Error('ui atlas full');
      for (let j = 0; j < gh; j++) data.set(mask.subarray(j * gw, j * gw + gw), (y + j) * w + x);
      const at = [x, y];
      x += gw + 1; rowH = Math.max(rowH, gh);
      atlas.dirty = true;
      return at;
    },
  };
  return atlas;
}

// opts: { maxQuads (default 8192) }
export function createBatch(gl, opts = {}) {
  const maxQuads = Math.min(16384, opts.maxQuads || 8192);
  const f32 = new Float32Array(maxQuads * 24);
  const u32 = new Uint32Array(f32.buffer);
  const u8 = new Uint8Array(f32.buffer);
  const atlas = createMaskAtlas(opts.atlasW || 512, opts.atlasH || 512);
  let prog, vao, vbuf, ibuf, atlasTex, dummy, icons = null;
  let n = 0, devW = 1, devH = 1, k = 1, draws = 0, quads = 0;
  let builtGen = -1; // context generation the GL objects belong to

  function build() {
    prog = program(gl, VS, FS, { name: 'ui' });
    vbuf = track(gl, 'buffer', gl.createBuffer());
    gl.bindBuffer(gl.ARRAY_BUFFER, vbuf);
    gl.bufferData(gl.ARRAY_BUFFER, f32.byteLength, gl.DYNAMIC_DRAW);
    const idx = new Uint16Array(maxQuads * 6);
    for (let q = 0; q < maxQuads; q++) idx.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 2, q * 4 + 1, q * 4 + 3], q * 6);
    vao = track(gl, 'vao', gl.createVertexArray());
    gl.bindVertexArray(vao);
    ibuf = track(gl, 'buffer', gl.createBuffer());
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 24, 16);
    gl.enableVertexAttribArray(2); gl.vertexAttribIPointer(2, 4, gl.UNSIGNED_BYTE, 24, 20);
    gl.bindVertexArray(null);
    atlasTex = tex2D(gl, { w: atlas.w, h: atlas.h, format: 'r8', data: atlas.data });
    dummy = tex2D(gl, { w: 1, h: 1, format: 'rgba8', data: new Uint8Array(4) });
    atlas.dirty = false;
    builtGen = generation(gl);
  }

  // One vertex: position, uv, color, mode bytes.
  function vert(i, x, y, u, v, col, mode, steps, w, h) {
    const o = i * 6;
    f32[o] = x; f32[o + 1] = y; f32[o + 2] = u; f32[o + 3] = v;
    u32[o + 4] = ((col >>> 24) & 255) | (((col >>> 16) & 255) << 8) | (((col >>> 8) & 255) << 16) | ((col & 255) << 24);
    const b = (o + 5) * 4;
    u8[b] = mode; u8[b + 1] = steps; u8[b + 2] = w; u8[b + 3] = h;
  }
  function quad(x, y, w, h, u0, v0, u1, v1, col, mode, steps = 0) {
    if (w <= 0 || h <= 0) return;
    if (n >= maxQuads) flush();
    const i = n * 4, sw = Math.min(255, w), sh = Math.min(255, h);
    vert(i, x, y, u0, v0, col, mode, steps, sw, sh);
    vert(i + 1, x + w, y, u1, v0, col, mode, steps, sw, sh);
    vert(i + 2, x, y + h, u0, v1, col, mode, steps, sw, sh);
    vert(i + 3, x + w, y + h, u1, v1, col, mode, steps, sw, sh);
    n++; quads++;
  }
  function flush() {
    if (!n) return;
    if (gl.isContextLost()) { n = 0; return; } // nothing can draw; build after the restore
    if (!prog) build();
    if (atlas.dirty) { atlasTex.upload(atlas.data); atlas.dirty = false; }
    gl.useProgram(prog.prog);
    gl.uniform2f(prog.u.uScale, (2 * k) / devW, (2 * k) / devH);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlasTex.tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, icons ? icons.tex : dummy.tex);
    gl.uniform1i(prog.u.uAtlas, 0); gl.uniform1i(prog.u.uIcons, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, f32, 0, n * 24);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
    draws++;
    n = 0;
  }

  const batch = {
    atlas,
    get k() { return k; },
    get stats() { return { draws, quads }; },
    // icons: { tex } with an RGBA texture (from icons.js)
    setIcons(i) { icons = i; },
    // Device size of the target and the UI scale.
    begin(w, h, scale) {
      devW = w; devH = h; k = Math.max(1, scale | 0);
      n = 0; draws = 0; quads = 0;
      // A lost and restored context bumps the generation (gl/registry.js): the old handles are
      // dead, so build again from the CPU copies on the next flush. Same check as render/particles.js.
      if (prog && builtGen !== generation(gl)) { prog = null; atlas.dirty = true; if (icons && icons.rebuild) icons.rebuild(); }
      gl.viewport(0, 0, w, h);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST);
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    },
    // Flat rect. col: packed RGBA or '#hex'.
    rect(x, y, w, h, col) { quad(x, y, w, h, 0.5, 0.5, 0.5, 0.5, typeof col === 'number' ? col : rgba(col), MODE_MASK); },
    // Atlas mask (glyphs): a mw x mh atlas area at (u, v) stretched over the quad.
    mask(x, y, w, h, u, v, mw, mh, col) { quad(x, y, w, h, u, v, u + mw, v + mh, typeof col === 'number' ? col : rgba(col), MODE_MASK); },
    // Icon atlas area (RGBA) times a tint.
    icon(x, y, w, h, u, v, iw, ih, tint = 0xffffffff) { quad(x, y, w, h, u, v, u + iw, v + ih, typeof tint === 'number' ? tint : rgba(tint), MODE_ICON); },
    // Cooldown shade over a w x h box: `steps` of 16 shaded, clockwise from 12 o'clock.
    sweep(x, y, w, h, steps, col) {
      const s = Math.max(0, Math.min(SWEEP_STEPS, steps | 0));
      if (s) quad(x, y, w, h, 0, 0, w, h, typeof col === 'number' ? col : rgba(col), MODE_SWEEP, s);
    },
    end() { flush(); return { draws, quads }; },
    // After a lost context: rebuild GL objects from the CPU copies.
    rebuild() { prog = null; atlas.dirty = true; build(); },
  };
  return batch;
}
