// G-buffer pass and instance upload. RT0 RGBA8 albedo + emissive, RT1 RGBA8 oct normal (RG) +
// material byte (B) + object id (A), depth 24 texture (research/rendering.md 2.3).
// Also draws the same draw list depth-only for the sun shadow map (used by engine/light).
import { program, dynamicBuffer } from '../gl/index.js';
import { MESH_VS, GBUFFER_FS, DEPTH_FS } from './shaders/gbuffer.glsl.js';
import { FRAME_BINDING } from './shaders/common.glsl.js';
import { INSTANCE_FLOATS } from './draw.js';
import { getMesh } from './meshes.js';

const STRIDE = INSTANCE_FLOATS * 4;

export function createGBufferPass(gl) {
  let gbProg, depthProg, inst;
  const pass = {
    build() {
      gbProg = program(gl, MESH_VS, GBUFFER_FS, { name: 'gbuffer' });
      depthProg = program(gl, MESH_VS, DEPTH_FS, { name: 'mesh-depth', defines: { SHADOW: 1 } });
      for (const p of [gbProg, depthProg]) p.block('Frame', FRAME_BINDING);
      inst = dynamicBuffer(gl, 256 * 1024);
    },
    get program() { return gbProg; },

    // Copy every group of the draw list (solid and water) into one instance buffer.
    upload(dl) {
      let floats = 0;
      for (const id of dl.order) floats += dl.groups.get(id).count * INSTANCE_FLOATS;
      for (const g of dl.waterGroups.values()) floats += g.count * INSTANCE_FLOATS;
      inst.ensure(floats * 4);
      let off = 0;
      const put = (g) => {
        if (!g.count) return;
        g.offset = off;
        inst.write(g.data.subarray(0, g.count * INSTANCE_FLOATS), off);
        off += g.count * STRIDE;
      };
      for (const id of dl.order) put(dl.groups.get(id));
      for (const g of dl.waterGroups.values()) put(g);
    },

    // Draw groups (Map meshId -> group, in `ids` order) with a program whose VS is MESH_VS.
    drawGroups(prog, groups, ids, viewProj, bonesTex, stats, low = false) {
      gl.useProgram(prog.prog);
      if (prog.u.uVP) gl.uniformMatrix4fv(prog.u.uVP, false, viewProj);
      if (prog.u.uBones) { gl.activeTexture(gl.TEXTURE0 + 7); gl.bindTexture(gl.TEXTURE_2D, bonesTex); gl.uniform1i(prog.u.uBones, 7); }
      for (const id of ids) {
        const g = groups.get(id);
        if (!g || !g.count || (low && g.noLowShadow)) continue;
        const rec = getMesh(gl, id);
        if (!rec) continue;
        gl.bindVertexArray(rec.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
        for (let k = 0; k < 6; k++) gl.vertexAttribPointer(4 + k, 4, gl.FLOAT, false, STRIDE, g.offset + k * 16);
        gl.drawElementsInstanced(gl.TRIANGLES, rec.count, rec.type, 0, g.count);
        if (stats) { stats.draws++; stats.tris += rec.tris * g.count; }
      }
      gl.bindVertexArray(null);
    },

    draw(target, dl, viewProj, bonesTex, stats) {
      target.bind();
      target.clear([0, 0, 0, 0]);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      pass.drawGroups(gbProg, dl.groups, dl.order, viewProj, bonesTex, stats);
    },

    // Depth-only draw of all solid groups (for a shadow map). The caller binds the target.
    // low: Low quality leaves out animated units and meshes drawn with lowShadow false (GI R1: unit
    // skinning and the terrain's depth fill were most of the shadow pass in the real fight).
    drawDepth(dl, viewProj, bonesTex, stats, low = false) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      pass.drawGroups(depthProg, dl.groups, dl.order, viewProj, bonesTex, stats, low);
    },
  };
  return pass;
}
