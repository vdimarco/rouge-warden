// Vertex, index and dynamic buffers, and vertex array objects.
import { track } from './registry.js';

const USAGE = { static: 0x88e4, dynamic: 0x88e8, stream: 0x88e0 }; // STATIC_DRAW, DYNAMIC_DRAW, STREAM_DRAW
const usageOf = (u) => (typeof u === 'number' ? u : USAGE[u || 'static']);

export function vbo(gl, data, usage) {
  const buf = track(gl, 'buffer', gl.createBuffer());
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data, usageOf(usage));
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  return buf;
}

export function ibo(gl, data, usage) {
  const buf = track(gl, 'buffer', gl.createBuffer());
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, usageOf(usage));
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  return buf;
}

// A buffer written each frame. write(typed, offsetBytes, srcOffset?, length?) uploads part of it; it never shrinks.
// Grow by calling ensure(bytes); a VAO that uses it must be rebuilt after a grow.
export function dynamicBuffer(gl, bytes, target) {
  const tgt = target || gl.ARRAY_BUFFER;
  const d = {
    buf: track(gl, 'buffer', gl.createBuffer()),
    bytes,
    // srcOffset and length (elements, optional): upload part of typed with no subarray view (no garbage).
    write(typed, offset = 0, srcOffset = 0, length) {
      gl.bindBuffer(tgt, d.buf);
      if (length === undefined) gl.bufferSubData(tgt, offset, typed);
      else gl.bufferSubData(tgt, offset, typed, srcOffset, length);
    },
    ensure(n) {
      if (n <= d.bytes) return false;
      d.bytes = Math.max(n, d.bytes * 2);
      gl.bindBuffer(tgt, d.buf);
      gl.bufferData(tgt, d.bytes, gl.DYNAMIC_DRAW);
      return true;
    },
  };
  gl.bindBuffer(tgt, d.buf);
  gl.bufferData(tgt, bytes, gl.DYNAMIC_DRAW);
  gl.bindBuffer(tgt, null);
  return d;
}

const TYPES = { float: 0x1406, byte: 0x1400, ubyte: 0x1401, short: 0x1402, ushort: 0x1403, int: 0x1404, uint: 0x1405, half: 0x140b };

// layout = [{ buf, loc, size, type, norm, stride, offset, divisor, int }]; index = optional IBO.
export function vao(gl, layout, index) {
  const id = track(gl, 'vao', gl.createVertexArray());
  gl.bindVertexArray(id);
  for (const a of layout) {
    const buf = a.buf && a.buf.buf ? a.buf.buf : a.buf;
    const type = typeof a.type === 'number' ? a.type : TYPES[a.type || 'float'];
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(a.loc);
    if (a.int) gl.vertexAttribIPointer(a.loc, a.size, type, a.stride || 0, a.offset || 0);
    else gl.vertexAttribPointer(a.loc, a.size, type, !!a.norm, a.stride || 0, a.offset || 0);
    if (a.divisor) gl.vertexAttribDivisor(a.loc, a.divisor);
  }
  if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  return { id, bind() { gl.bindVertexArray(id); } };
}
