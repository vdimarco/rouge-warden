// Uniform buffer with std140 layout (OpenGL ES 3.0 spec, section 2.12.6.4 "Standard Uniform Block Layout").
// layout: [['name', 'type'], ...] or { name: 'type' }. Types: float int uint vec2 vec3 vec4 ivec4 uvec4 mat3 mat4,
// and arrays like 'vec4[8]'. Arrays and mat3 use a 16-byte stride per element or column.
import { track } from './registry.js';

const BASE = { float: [4, 4, 1], int: [4, 4, 1], uint: [4, 4, 1], vec2: [8, 8, 2], ivec2: [8, 8, 2], vec3: [16, 12, 3], ivec3: [16, 12, 3], vec4: [16, 16, 4], ivec4: [16, 16, 4], uvec4: [16, 16, 4] };

export function std140(layout) {
  const entries = Array.isArray(layout) ? layout : Object.entries(layout);
  let off = 0;
  const fields = {};
  for (const [name, type] of entries) {
    const m = type.match(/^(\w+)(?:\[(\d+)\])?$/);
    const base = m[1], count = m[2] ? +m[2] : 0;
    let align, size, stride, comps, cols = 1;
    if (base === 'mat4') { align = 16; stride = 64; comps = 4; cols = 4; }
    else if (base === 'mat3') { align = 16; stride = 48; comps = 3; cols = 3; }
    else { const b = BASE[base]; if (!b) throw new Error('ubo: unknown type ' + type); align = b[0]; comps = b[2]; stride = b[1]; }
    if (count) { align = 16; stride = Math.ceil(stride / 16) * 16; }
    off = Math.ceil(off / align) * align;
    size = count ? stride * count : stride;
    fields[name] = { offset: off, type: base, count, comps, cols, stride, int: base.startsWith('i') || base === 'int', uint: base.startsWith('u') };
    off += size;
  }
  return { fields, size: Math.ceil(off / 16) * 16 };
}

export function ubo(gl, layout) {
  const { fields, size } = std140(layout);
  const data = new ArrayBuffer(size);
  const f32 = new Float32Array(data), i32 = new Int32Array(data), u32 = new Uint32Array(data);
  const u = {
    buf: track(gl, 'buffer', gl.createBuffer()),
    size, fields, data: f32,
    // value: number or array-like. mat3 takes 9 numbers (column-major); arrays take count * comps numbers.
    set(name, value) {
      const fd = fields[name];
      if (!fd) throw new Error('ubo: no field ' + name);
      const arr = fd.uint ? u32 : fd.int ? i32 : f32;
      let o = fd.offset >> 2;
      if (typeof value === 'number') { arr[o] = value; return; }
      if (fd.type === 'mat3') {
        for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) arr[o + c * 4 + r] = value[c * 3 + r];
        return;
      }
      if (fd.count) {
        const step = fd.stride >> 2;
        for (let e = 0; e < fd.count; e++) for (let k = 0; k < fd.comps * fd.cols; k++) {
          const v = value[e * fd.comps * fd.cols + k];
          if (v !== undefined) arr[o + e * step + k] = v;
        }
        return;
      }
      for (let k = 0; k < fd.comps * fd.cols; k++) arr[o + k] = value[k];
    },
    upload() {
      gl.bindBuffer(gl.UNIFORM_BUFFER, u.buf);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, f32);
      gl.bindBuffer(gl.UNIFORM_BUFFER, null);
    },
    bind(point) { gl.bindBufferBase(gl.UNIFORM_BUFFER, point, u.buf); },
  };
  gl.bindBuffer(gl.UNIFORM_BUFFER, u.buf);
  gl.bufferData(gl.UNIFORM_BUFFER, size, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.UNIFORM_BUFFER, null);
  return u;
}
