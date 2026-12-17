// Instanced grass blades per terrain chunk (research/rendering.md 2.12). Blades use the terrain
// normal, sway in whole texels at the tip, and bend where units stand (trample texture).
// setGrass(chunkId, data): data Float32Array, GRASS_FLOATS per blade:
//   x, y, z, height, terrain normal x, y, z, phase, r, g, b, 0.
// Quality: 'full' all blades, 'half' every other blade (the caller should shuffle), 'off' none.
import { program, track, tex2D } from '../gl/index.js';
import { GRASS_VS, GRASS_FS } from './shaders/foliage.glsl.js';
import { FRAME_BINDING } from './shaders/common.glsl.js';
import { CONFIG } from '../core/config.js';

export const GRASS_FLOATS = 12;
const TRAMPLE = 128; // texels over the map

export function createFoliage(gl) {
  const chunks = new Map(); // chunkId -> { data, count, buf, vao }
  const trampleData = new Uint8Array(TRAMPLE * TRAMPLE);
  let prog, trample;
  const upload = (c) => {
    c.buf = track(gl, 'buffer', gl.createBuffer());
    gl.bindBuffer(gl.ARRAY_BUFFER, c.buf);
    gl.bufferData(gl.ARRAY_BUFFER, c.data, gl.STATIC_DRAW);
    c.vao = track(gl, 'vao', gl.createVertexArray());
    gl.bindVertexArray(c.vao);
    for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, GRASS_FLOATS * 4, k * 16); gl.vertexAttribDivisor(k, 1); }
    gl.bindVertexArray(null);
  };
  const f = {
    build() {
      prog = program(gl, GRASS_VS, GRASS_FS, { name: 'grass' });
      prog.block('Frame', FRAME_BINDING);
      trample = tex2D(gl, { w: TRAMPLE, h: TRAMPLE, format: 'r8', data: trampleData, filter: 'linear', wrap: 'clamp' });
      for (const c of chunks.values()) upload(c);
    },
    setGrass(chunkId, data) {
      const c = { data, count: (data.length / GRASS_FLOATS) | 0 };
      chunks.set(chunkId, c);
      upload(c);
    },
    // units: [x, z, radius, ...] in world tiles. Rasterized on the CPU (16 KB upload).
    setTrample(units) {
      trampleData.fill(0);
      const k = TRAMPLE / CONFIG.map.w;
      for (let i = 0; i + 2 < units.length; i += 3) {
        const cx = units[i] * k, cz = units[i + 1] * k, r = Math.max(0.5, units[i + 2] * k);
        for (let y = Math.max(0, Math.floor(cz - r)); y <= Math.min(TRAMPLE - 1, Math.ceil(cz + r)); y++) {
          for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(TRAMPLE - 1, Math.ceil(cx + r)); x++) {
            if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cz) ** 2 <= r * r) trampleData[y * TRAMPLE + x] = 255;
          }
        }
      }
      trample.upload(trampleData);
    },
    // Draw the listed chunks into the bound G-buffer.
    draw(ids, quality, wind, stats) {
      if (!ids.length || quality === 'off') return;
      gl.useProgram(prog.prog);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, trample.tex); gl.uniform1i(prog.u.uTrample, 0);
      gl.uniform4f(prog.u.uTrampleInfo, CONFIG.map.w, CONFIG.map.h, wind, 0);
      for (const id of ids) {
        const c = chunks.get(id);
        if (!c || !c.count) continue;
        const n = quality === 'half' ? c.count >> 1 : c.count;
        gl.bindVertexArray(c.vao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, n);
        if (stats) { stats.draws++; stats.tris += n; }
      }
      gl.bindVertexArray(null);
    },
  };
  return f;
}
