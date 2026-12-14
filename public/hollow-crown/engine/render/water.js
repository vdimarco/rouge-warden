// Water pass (research/rendering.md 2.11): copies the lit image, then draws water planes over it
// with depth bands, a foam line, stepped glints and whole-texel refraction. See shaders/water.glsl.js.
// Round 5: bog pools (game/content/map/scene.js buildPools) are water meshes whose vertex alpha is 0; they
// are drawn with a second build of the shader (POOL defined: still water with a depth rim; no reflection
// march, refraction wobble, foam loops, glints, ripples or flow lines), so the pool choice is fixed per draw
// and costs the river nothing.
import { program } from '../gl/index.js';
import { getMesh } from './meshes.js';
import { MESH_VS } from './shaders/gbuffer.glsl.js';
import { WATER_FS } from './shaders/water.glsl.js';
import { FRAME_BINDING } from './shaders/common.glsl.js';

export function createWaterPass(gl) {
  let prog, poolProg;
  const ids = [], poolIds = [];
  const isPool = new Map(); // mesh id -> vertex alpha 0 (a pool mesh)
  const ZERO = new Float32Array(4);
  function poolMesh(id) {
    let v = isPool.get(id);
    if (v === undefined) {
      const rec = getMesh(gl, id);
      v = !!(rec && rec.packed && rec.packed.byteLength >= 24 && new Uint8Array(rec.packed, 19, 1)[0] === 0);
      isPool.set(id, v);
    }
    return v;
  }
  function bind(p, depthTex, src, nrmTex, full) {
    gl.useProgram(p.prog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, depthTex.tex); gl.uniform1i(p.u.uDepthTex, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, src.color[0].tex); gl.uniform1i(p.u.uLitTex, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, nrmTex.tex); gl.uniform1i(p.u.uNrmTex, 2);
    gl.uniform1i(p.u.uFull, full ? 1 : 0);
    // Pools only: the glow seed (src attachment 1), whose alpha marks fog of war.
    if (p.u.uSeedTex) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, src.color[1].tex); gl.uniform1i(p.u.uSeedTex, 3); }
  }
  return {
    build() {
      prog = program(gl, MESH_VS, WATER_FS, { name: 'water' });
      prog.block('Frame', FRAME_BINDING);
      poolProg = program(gl, MESH_VS, WATER_FS, { name: 'water-pool', defines: { POOL: 1 } });
      poolProg.block('Frame', FRAME_BINDING);
      isPool.clear();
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
      ids.length = 0; poolIds.length = 0;
      for (const [id, g] of dl.waterGroups) if (g.count) (poolMesh(id) ? poolIds : ids).push(id);
      if (!ids.length && !poolIds.length) return;
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      if (ids.length) { bind(prog, depthTex, src, nrmTex, full); gbPass.drawGroups(prog, dl.waterGroups, ids, viewProj, bonesTex, stats); }
      if (poolIds.length) { bind(poolProg, depthTex, src, nrmTex, full); gbPass.drawGroups(poolProg, dl.waterGroups, poolIds, viewProj, bonesTex, stats); }
    },
  };
}
