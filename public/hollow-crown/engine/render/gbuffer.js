// G-buffer pass and instance upload. RT0 RGBA8 albedo + emissive, RT1 RGBA8 oct normal (RG) +
// material byte (B) + object id (A), depth 24 texture (research/rendering.md 2.3).
// Also draws the same draw list depth-only for the sun shadow map (used by engine/light).
import { program, dynamicBuffer, tex2D } from '../gl/index.js';
import { MESH_VS, GBUFFER_FS, DEPTH_FS, GROUND_RGB } from './shaders/gbuffer.glsl.js';
import { FRAME_BINDING } from './shaders/common.glsl.js';
import { INSTANCE_FLOATS } from './draw.js';
import { getMesh } from './meshes.js';

const STRIDE = INSTANCE_FLOATS * 4;

// Ground blend (2026-12-14): rg value noise for the edge warp, 64 x 64, read with a linear filter and repeat.
const NOISE_N = 64;
function groundNoise() {
  const d = new Uint8Array(NOISE_N * NOISE_N * 2);
  for (let i = 0; i < d.length; i++) {
    let h = Math.imul(i + 1, 2654435761) ^ 0x9e3779b9;
    h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); h ^= h >>> 16;
    d[i] = (h >>> 0) & 255;
  }
  return d;
}

export function createGBufferPass(gl) {
  let gbProg, depthProg, inst, upOff = 0, noiseTex = null, groundTex = null, groundMap = null;
  function makeGround() {
    if (groundTex) { gl.deleteTexture(groundTex.tex); groundTex = null; }
    if (groundMap) groundTex = tex2D(gl, { w: groundMap.w, h: groundMap.h, format: 'rgba8', data: groundMap.data, filter: 'nearest', wrap: 'clamp' });
  }
  // One group into the instance buffer at upOff (no subarray view, no closure per frame: R2 GFX-perf).
  function put(g) {
    if (!g.count) return;
    g.offset = upOff;
    inst.write(g.data, upOff, 0, g.count * INSTANCE_FLOATS);
    upOff += g.count * STRIDE;
  }
  const pass = {
    build() {
      gbProg = program(gl, MESH_VS, GBUFFER_FS, { name: 'gbuffer' });
      depthProg = program(gl, MESH_VS, DEPTH_FS, { name: 'mesh-depth', defines: { SHADOW: 1 } });
      for (const p of [gbProg, depthProg]) p.block('Frame', FRAME_BINDING);
      // Ground pattern ramp table (R2 GFX-ground), set once.
      gl.useProgram(gbProg.prog);
      gl.uniform3fv(gl.getUniformLocation(gbProg.prog, 'uGroundCols'), GROUND_RGB);
      inst = dynamicBuffer(gl, 256 * 1024);
      noiseTex = tex2D(gl, { w: NOISE_N, h: NOISE_N, format: 'rg8', data: groundNoise(), filter: 'linear', wrap: 'repeat' });
      groundTex = null;
      makeGround();
    },
    // Ground map for the blend across cell edges: { w, h, cell, data: Uint8Array(w * h * 4) } or null (off).
    setGround(map) { groundMap = map && map.data ? map : null; if (gbProg) makeGround(); },
    get ground() { return groundMap; },
    get program() { return gbProg; },

    // Copy every group of the draw list (solid and water) into one instance buffer.
    upload(dl) {
      let floats = 0;
      for (const id of dl.order) floats += dl.groups.get(id).count * INSTANCE_FLOATS;
      for (const g of dl.waterGroups.values()) floats += g.count * INSTANCE_FLOATS;
      inst.ensure(floats * 4);
      upOff = 0;
      for (const id of dl.order) put(dl.groups.get(id));
      for (const g of dl.waterGroups.values()) put(g);
    },

    // Draw groups (Map meshId -> group, in `ids` order) with a program whose VS is MESH_VS.
    // vis: draw only the first g.visCount instances (the on-screen ones, put first by the renderer's view
    // cull) when the group has a visCount.
    // part (shadow cache): 0 every group, 1 groups that are not skinned, 2 skinned groups only.
    // cullStatic: back-face cull for groups that are not skinned, two-sided units (G-buffer only).
    drawGroups(prog, groups, ids, viewProj, bonesTex, stats, low = false, vis = false, part = 0, cullStatic = false) {
      let culling = -1;
      gl.useProgram(prog.prog);
      if (prog.u.uVP) gl.uniformMatrix4fv(prog.u.uVP, false, viewProj);
      if (prog.u.uBones) { gl.activeTexture(gl.TEXTURE0 + 7); gl.bindTexture(gl.TEXTURE_2D, bonesTex); gl.uniform1i(prog.u.uBones, 7); }
      for (const id of ids) {
        const g = groups.get(id);
        if (!g || !g.count || (low && g.noLowShadow) || (prog === depthProg && g.noShadow)) continue;
        if ((part === 1 && g.skinned) || (part === 2 && !g.skinned)) continue;
        const n = vis && g.visCount != null ? g.visCount : g.count;
        if (!n) continue;
        const rec = getMesh(gl, id);
        if (!rec) continue;
        if (cullStatic) { const c = g.skinned ? 0 : 1; if (c !== culling) { culling = c; if (c) gl.enable(gl.CULL_FACE); else gl.disable(gl.CULL_FACE); } }
        gl.bindVertexArray(rec.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
        for (let k = 0; k < 6; k++) gl.vertexAttribPointer(4 + k, 4, gl.FLOAT, false, STRIDE, g.offset + k * 16);
        gl.drawElementsInstanced(gl.TRIANGLES, rec.count, rec.type, 0, n);
        if (stats) { stats.draws++; stats.tris += rec.tris * n; }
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
      // R2b (GFX-perf, R2-CR-perf-1): back faces of terrain and props are culled (drawGroups, cullStatic).
      // The meshes are closed and wound the same way (the shadow pass already culls front faces): 4 to 9 px
      // a frame change (seams of the vertex snap, same object), and the look.mjs metrics are the same within
      // 0.1 point. It takes the rasterizer setup of the hidden half of every prop off (about 1 ms on Low). Units
      // stay two-sided: culling them too saved about 2.7 ms more on Low, but a back face showed in 2 to
      // 18 px a frame where the 1/16 texel vertex snap opens a seam inside a unit, and look.mjs read the
      // unit outline rule 0.3 to 1.4 points lower (measured and reverted, log/HISTORY.md R2b GFX-perf).
      gl.cullFace(gl.BACK);
      gl.useProgram(gbProg.prog);
      const U = gbProg.u;
      if (U.uGroundMap) {
        noiseTex.bind(5); gl.uniform1i(U.uGroundNoise, 5);
        (groundTex || noiseTex).bind(6); gl.uniform1i(U.uGroundMap, 6);
        if (groundTex) gl.uniform4f(U.uGroundGrid, 1 / (groundMap.cell || 1), groundMap.w, groundMap.h, 1);
        else gl.uniform4f(U.uGroundGrid, 1, 1, 1, 0);
      }
      pass.drawGroups(gbProg, dl.groups, dl.order, viewProj, bonesTex, stats, false, true, 0, true);
      gl.disable(gl.CULL_FACE);
    },

    // Depth-only draw of all solid groups (for a shadow map). The caller binds the target.
    // low: Low quality leaves out animated units and meshes drawn with lowShadow false (GI R1: unit
    // skinning and the terrain's depth fill were most of the shadow pass in the real fight).
    drawDepth(dl, viewProj, bonesTex, stats, low = false, part = 0) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      pass.drawGroups(depthProg, dl.groups, dl.order, viewProj, bonesTex, stats, low, false, part);
    },
  };
  return pass;
}
