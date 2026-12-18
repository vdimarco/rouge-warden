// Ground decals in the low-res buffer: range rings (dotted 1 px), telegraphs (stepped filled
// circles, cones, lines), scorch marks, selection feet ring. Each pixel tests the scene point
// under it, so decals follow terrain height. Shader: shaders/effects.glsl.js (DECAL_*).
// Decal: { shape:'ring'|'circle'|'cone'|'line'|'scorch'|'feet'|'contact', x, y, z, r,
//          dir:[x,z], spread (cone half angle, radians), width (line), color:[r,g,b] or '#hex', alpha, dotted, flatPlane }
import { program, track } from '../gl/index.js';
import { hex } from '../core/color.js';
import { DECAL_VS, DECAL_FS } from './shaders/effects.glsl.js';
import { FRAME_BINDING } from './shaders/common.glsl.js';

export const DECAL_FLOATS = 16;
const DEFAULT_DIR = [0, 1];
const SHAPES = { ring: 0, circle: 1, cone: 2, line: 3, scorch: 4, feet: 5, contact: 6 };

// Pure: pack decals into out (Float32Array, grown when needed). -> { data, count }
export function packDecals(list, out) {
  let data = out && out.length >= list.length * DECAL_FLOATS ? out : new Float32Array(Math.max(64, list.length) * DECAL_FLOATS);
  for (let i = 0; i < list.length; i++) {
    const d = list[i], o = i * DECAL_FLOATS;
    const c = typeof d.color === 'string' ? hex(d.color) : d.color || [1, 1, 1];
    const dir = d.dir || DEFAULT_DIR;
    data[o] = d.x; data[o + 1] = d.y || 0; data[o + 2] = d.z; data[o + 3] = d.r || 1;
    data[o + 4] = dir[0]; data[o + 5] = dir[1];
    data[o + 6] = d.shape === 'cone' ? Math.cos(d.spread || 0.5) : d.inner || 0;
    data[o + 7] = d.width || 1;
    data[o + 8] = c[0]; data[o + 9] = c[1]; data[o + 10] = c[2]; data[o + 11] = d.alpha ?? 1;
    data[o + 12] = SHAPES[d.shape] ?? 0; data[o + 13] = d.dotted ? 1 : 0; data[o + 14] = d.flatPlane ? 1 : 0; data[o + 15] = 0;
  }
  return { data, count: list.length };
}

export function createDecalPass(gl) {
  let prog, vao, buf, cap = 0, scratch = null;
  return {
    build() {
      prog = program(gl, DECAL_VS, DECAL_FS, { name: 'decals' });
      prog.block('Frame', FRAME_BINDING);
      buf = track(gl, 'buffer', gl.createBuffer());
      cap = 0;
      vao = track(gl, 'vao', gl.createVertexArray());
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      for (let k = 0; k < 4; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, DECAL_FLOATS * 4, k * 16); gl.vertexAttribDivisor(k, 1); }
      gl.bindVertexArray(null);
    },
    // The caller binds a target without depth (it samples depthTex) and sets alpha blending.
    // normalTex (optional): the G-buffer normal target; decals skip unit pixels (material bit 7).
    draw(list, depthTex, stats, normalTex) {
      if (!list || !list.length) return;
      const p = packDecals(list, scratch);
      scratch = p.data;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      if (p.data.byteLength > cap) { cap = p.data.byteLength; gl.bufferData(gl.ARRAY_BUFFER, cap, gl.DYNAMIC_DRAW); }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, p.data.subarray(0, p.count * DECAL_FLOATS));
      gl.useProgram(prog.prog);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, depthTex.tex); gl.uniform1i(prog.u.uDepthTex, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, normalTex ? normalTex.tex : depthTex.tex); gl.uniform1i(prog.u.uNrmTex, 1);
      gl.uniform1i(prog.u.uSkipUnits, normalTex ? 1 : 0);
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, p.count);
      gl.bindVertexArray(null);
      if (stats) stats.draws++;
    },
  };
}
