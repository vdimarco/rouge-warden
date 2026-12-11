// GPU mesh store. Vertex format, 24 bytes: position f32x3, normal snorm8x4, color unorm8x4,
// attr u8x4 (material, bone0, bone1, weight1). Mesh data from engine/mesh:
// { positions: Float32Array(3n), normals: Float32Array(3n) | Int8Array(4n), colors: Uint8Array(4n | 3n),
//   attrs: Uint8Array(4n), indices: Uint16Array | Uint32Array }.
// Color alpha 255 = plain surface; lower alpha = emissive with strength 1 - a / 255.
// Source data is kept so every mesh can be uploaded again after a context loss.
import { track } from '../gl/index.js';

export const VERTEX_BYTES = 24;
const stores = new WeakMap();

function storeFor(gl) {
  let s = stores.get(gl);
  if (!s) { s = { next: 1, meshes: new Map() }; stores.set(gl, s); }
  return s;
}

// Interleave mesh data into the 24-byte format. Pure; exported for tests and tools.
export function packVertices(m) {
  const n = m.positions.length / 3;
  const buf = new ArrayBuffer(n * VERTEX_BYTES);
  const f = new Float32Array(buf), b = new Int8Array(buf), u = new Uint8Array(buf);
  const nrm = m.normals, col = m.colors, att = m.attrs;
  const nStride = nrm && nrm.length === n * 4 ? 4 : 3;
  const cStride = col && col.length === n * 3 ? 3 : 4;
  for (let i = 0; i < n; i++) {
    const o = i * 6, ob = i * VERTEX_BYTES;
    f[o] = m.positions[i * 3]; f[o + 1] = m.positions[i * 3 + 1]; f[o + 2] = m.positions[i * 3 + 2];
    if (nrm) {
      if (nrm instanceof Int8Array) { b[ob + 12] = nrm[i * nStride]; b[ob + 13] = nrm[i * nStride + 1]; b[ob + 14] = nrm[i * nStride + 2]; }
      else {
        const x = nrm[i * nStride], y = nrm[i * nStride + 1], z = nrm[i * nStride + 2];
        const l = Math.hypot(x, y, z) || 1;
        b[ob + 12] = Math.round((x / l) * 127); b[ob + 13] = Math.round((y / l) * 127); b[ob + 14] = Math.round((z / l) * 127);
      }
    } else b[ob + 13] = 127;
    if (col) {
      u[ob + 16] = col[i * cStride]; u[ob + 17] = col[i * cStride + 1]; u[ob + 18] = col[i * cStride + 2];
      u[ob + 19] = cStride === 4 ? col[i * 4 + 3] : 255;
    } else { u[ob + 16] = u[ob + 17] = u[ob + 18] = u[ob + 19] = 255; }
    if (att) { u[ob + 20] = att[i * 4]; u[ob + 21] = att[i * 4 + 1]; u[ob + 22] = att[i * 4 + 2]; u[ob + 23] = att[i * 4 + 3]; }
  }
  return buf;
}

function upload(gl, rec) {
  const vbo = track(gl, 'buffer', gl.createBuffer());
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, rec.packed, gl.STATIC_DRAW);
  const ibo = track(gl, 'buffer', gl.createBuffer());
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, rec.indices, gl.STATIC_DRAW);
  // One VAO per mesh: vertex attributes 0-3 fixed; instance attributes 4-9 are set per draw.
  const vao = track(gl, 'vao', gl.createVertexArray());
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VERTEX_BYTES, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, VERTEX_BYTES, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, VERTEX_BYTES, 16);
  gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, VERTEX_BYTES, 20);
  for (let l = 4; l <= 9; l++) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  rec.vbo = vbo; rec.ibo = ibo; rec.vao = vao;
}

// Model-space extent [radius in xz, lowest y, highest y] (R2 GFX-light: the unit cleanup pass draws over
// each unit's screen box). Meshes given only packed have no positions: null (the caller uses a default).
function extentOf(pos) {
  if (!pos) return null;
  let r2 = 0, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    const d = pos[i] * pos[i] + pos[i + 2] * pos[i + 2];
    if (d > r2) r2 = d;
    if (pos[i + 1] < y0) y0 = pos[i + 1];
    if (pos[i + 1] > y1) y1 = pos[i + 1];
  }
  return y0 <= y1 ? [Math.sqrt(r2), y0, y1] : null;
}

// Model-space box [x0, y0, z0, x1, y1, z1] (R2 GFX-perf: the G-buffer pass leaves out instances whose
// box is off screen). null when the mesh has no positions.
function boxOf(pos) {
  if (!pos || !pos.length) return null;
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) {
    const v = pos[i + k];
    if (v < b[k]) b[k] = v;
    if (v > b[k + 3]) b[k + 3] = v;
  }
  return b;
}

export function uploadMesh(gl, meshData) {
  const s = storeFor(gl);
  const indices = meshData.indices || (() => { const n = meshData.positions.length / 3, a = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = i; return a; })();
  const rec = {
    packed: meshData.packed || packVertices(meshData),
    indices,
    count: indices.length,
    type: indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
    tris: indices.length / 3,
    ext: extentOf(meshData.positions),
    box: boxOf(meshData.positions),
  };
  upload(gl, rec);
  const id = s.next++;
  s.meshes.set(id, rec);
  return id;
}

export function freeMesh(gl, id) {
  const s = storeFor(gl), rec = s.meshes.get(id);
  if (!rec) return;
  if (!gl.isContextLost()) { gl.deleteBuffer(rec.vbo); gl.deleteBuffer(rec.ibo); gl.deleteVertexArray(rec.vao); }
  s.meshes.delete(id);
}

export function getMesh(gl, id) { return storeFor(gl).meshes.get(id); }

// After a context restore: upload every kept mesh again (same ids).
export function restoreMeshes(gl) {
  for (const rec of storeFor(gl).meshes.values()) upload(gl, rec);
}
