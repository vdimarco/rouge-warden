// Textures. Formats are named; data textures use NEAREST and are read with texelFetch
// (float linear filtering needs OES_texture_float_linear, which many phones lack).
import { track } from './registry.js';

// name -> [internalFormat, format, type]  (GL enum values)
const GL = {
  R8: 0x8229, RG8: 0x822b, RGBA8: 0x8058, SRGB8_ALPHA8: 0x8c43, R16F: 0x822d, RG16F: 0x822f, RGBA16F: 0x881a, R32F: 0x822e, RG32F: 0x8230, RGBA32F: 0x8814,
  R16UI: 0x8234, R32UI: 0x8236, RGBA16UI: 0x8d76, RGBA32UI: 0x8d70, R8UI: 0x8232,
  RED: 0x1903, RG: 0x8227, RGBA: 0x1908, RED_INTEGER: 0x8d94, RGBA_INTEGER: 0x8d99,
  UBYTE: 0x1401, USHORT: 0x1403, UINT: 0x1405, FLOAT: 0x1406, HALF: 0x140b,
};
export const FORMATS = {
  r8: [GL.R8, GL.RED, GL.UBYTE],
  rg8: [GL.RG8, GL.RG, GL.UBYTE],
  rgba8: [GL.RGBA8, GL.RGBA, GL.UBYTE],
  srgba8: [GL.SRGB8_ALPHA8, GL.RGBA, GL.UBYTE],
  r16f: [GL.R16F, GL.RED, GL.HALF],
  rg16f: [GL.RG16F, GL.RG, GL.HALF],
  rgba16f: [GL.RGBA16F, GL.RGBA, GL.HALF],
  r32f: [GL.R32F, GL.RED, GL.FLOAT],
  rg32f: [GL.RG32F, GL.RG, GL.FLOAT],
  rgba32f: [GL.RGBA32F, GL.RGBA, GL.FLOAT],
  r8ui: [GL.R8UI, GL.RED_INTEGER, GL.UBYTE],
  r16ui: [GL.R16UI, GL.RED_INTEGER, GL.USHORT],
  r32ui: [GL.R32UI, GL.RED_INTEGER, GL.UINT],
  rgba16ui: [GL.RGBA16UI, GL.RGBA_INTEGER, GL.USHORT],
  rgba32ui: [GL.RGBA32UI, GL.RGBA_INTEGER, GL.UINT],
};
export const isIntegerFormat = (name) => name.endsWith('ui');

function params(gl, target, filter, wrap, mips) {
  const lin = filter === 'linear';
  const min = mips ? (lin ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST) : (lin ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST);
  const w = wrap === 'repeat' ? gl.REPEAT : wrap === 'mirror' ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, w);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, w);
  if (target === gl.TEXTURE_3D) gl.texParameteri(target, gl.TEXTURE_WRAP_R, w);
}

// { w, h, format:'rgba8', data, filter:'nearest'|'linear', wrap:'clamp'|'repeat'|'mirror', mips }
export function tex2D(gl, o) {
  const fmt = FORMATS[o.format || 'rgba8'];
  if (!fmt) throw new Error('unknown texture format ' + o.format);
  const t = {
    tex: track(gl, 'texture', gl.createTexture()),
    w: o.w, h: o.h, format: o.format || 'rgba8',
    upload(data, x = 0, y = 0, w = t.w, h = t.h) {
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, fmt[1], fmt[2], data);
      if (o.mips) gl.generateMipmap(gl.TEXTURE_2D);
    },
    // Reallocate at a new size (contents are lost).
    resize(w, h, data = null) {
      t.w = w; t.h = h;
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, fmt[0], w, h, 0, fmt[1], fmt[2], data);
      if (o.mips && data) gl.generateMipmap(gl.TEXTURE_2D);
    },
    bind(unit) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t.tex); },
  };
  gl.bindTexture(gl.TEXTURE_2D, t.tex);
  const integer = isIntegerFormat(t.format);
  params(gl, gl.TEXTURE_2D, integer ? 'nearest' : o.filter, o.wrap, o.mips);
  t.resize(o.w, o.h, o.data || null);
  return t;
}

// { w, h, d, format, data, filter, wrap }
export function tex3D(gl, o) {
  const fmt = FORMATS[o.format || 'rgba8'];
  const t = {
    tex: track(gl, 'texture', gl.createTexture()),
    w: o.w, h: o.h, d: o.d, format: o.format || 'rgba8',
    upload(data) {
      gl.bindTexture(gl.TEXTURE_3D, t.tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, t.w, t.h, t.d, fmt[1], fmt[2], data);
    },
    bind(unit) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_3D, t.tex); },
  };
  gl.bindTexture(gl.TEXTURE_3D, t.tex);
  params(gl, gl.TEXTURE_3D, o.filter, o.wrap, false);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage3D(gl.TEXTURE_3D, 0, fmt[0], o.w, o.h, o.d, 0, fmt[1], fmt[2], o.data || null);
  return t;
}

// Depth texture. bits 24 (UNSIGNED_INT) or 32 (float) or 16. compare = true sets COMPARE mode with
// LINEAR filter for 2x2 hardware PCF (research/rendering.md 3).
export function depthTex(gl, w, h, bits = 24, compare = false) {
  const kinds = { 16: [gl.DEPTH_COMPONENT16, gl.UNSIGNED_SHORT], 24: [gl.DEPTH_COMPONENT24, gl.UNSIGNED_INT], 32: [gl.DEPTH_COMPONENT32F, gl.FLOAT] };
  const [ifmt, type] = kinds[bits] || kinds[24];
  const t = {
    tex: track(gl, 'texture', gl.createTexture()),
    w, h, bits, depth: true,
    resize(nw, nh) {
      t.w = nw; t.h = nh;
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, nw, nh, 0, gl.DEPTH_COMPONENT, type, null);
    },
    bind(unit) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t.tex); },
  };
  gl.bindTexture(gl.TEXTURE_2D, t.tex);
  const f = compare && bits !== 32 ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (compare) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  }
  t.resize(w, h);
  return t;
}

// Texture for data read with texelFetch: NEAREST, clamped. kind 'rgba32f' | 'rgba8' | 'r16ui' (or any format name).
export function dataTexture(gl, w, h, kind = 'rgba32f', data) {
  return tex2D(gl, { w, h, format: kind, data, filter: 'nearest', wrap: 'clamp' });
}
