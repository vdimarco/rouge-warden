// Water pass (research/rendering.md 2.11): copies the lit image, then draws water planes over it
// with depth bands, a foam line, stepped glints and whole-texel refraction. See shaders/water.glsl.js.
import { program } from '../gl/index.js';
import { MESH_VS } from './shaders/gbuffer.glsl.js';
import { WATER_FS } from './shaders/water.glsl.js';
import { FRAME_BINDING } from './shaders/common.glsl.js';

export function createWaterPass(gl) {
  let prog;
  const ids = [];
  const ZERO = new Float32Array(4);
  return {
    build() {
      prog = program(gl, MESH_VS, WATER_FS, { name: 'water' });
      prog.block('Frame', FRAME_BINDING);
    },
    // src: target holding the lit image (attachment 0); dst: target [lit copy, water info];
    // nrmTex: G-buffer normal texture (object id in a, for the bank test).
    draw(gbPass, dl, src, dst, depthTex, viewProj, bonesTex, full, stats, nrmTex) {
      // Copy lit -> dst attachment 0.
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src.fb);
      gl.readBuffer(gl.COLOR_ATTACHMENT0);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst.fb);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]);
      gl.blitFramebuffer(0, 0, src.w, src.h, 0, 0, dst.w, dst.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      dst.bind();
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.clearBufferfv(gl.COLOR, 1, ZERO);
      ids.length = 0;
      for (const [id, g] of dl.waterGroups) if (g.count) ids.push(id);
      if (!ids.length) return;
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(prog.prog);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, depthTex.tex); gl.uniform1i(prog.u.uDepthTex, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, src.color[0].tex); gl.uniform1i(prog.u.uLitTex, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, nrmTex.tex); gl.uniform1i(prog.u.uNrmTex, 2);
      gl.uniform1i(prog.u.uFull, full ? 1 : 0);
      gbPass.drawGroups(prog, dl.waterGroups, ids, viewProj, bonesTex, stats);
    },
  };
}
