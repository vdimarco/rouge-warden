// render/rigdraw.js: the one raster path for rigs (SYNTHESIS 1.5). Lane E.
// One instanced quad per blend group in the batcher's RIG region. The fragment shader loops over
// the group's 1 to 8 parts (part and bone data read with texelFetch from two RGBA32F textures),
// smooth-unions them, tests d < 0 at the texel centre, and writes the three G-buffer targets.
// Quads are padded by config.RENDER.rigQuadPad px for the outer outline (G6).
//
// How the instance record (contracts.INST) is used for INST_KIND.RIG_GROUP:
//   PIVOT_X, PIVOT_Y   top-left of the group's world bounds, whole px
//   AXIS_X             facing (1 or -1); AXIS_Y unused (0)
//   SCALE_Y            index of the instance's first bone in the bone texture (a float holding an integer)
//   DEPTH              depthZ(layer, sortKey); sortKey packs the submit order and the group layer bias
//   PARAM0..3          first part row, part count, bounds w, bounds h
//   RAMP, SHADE, EMISSIVE, FLAGS   ramp override (0 = none), shade offset + 128, extra emissive, GFLAG bits OR-ed in
//   KIND, LAYER, ENTITY            RIG_GROUP, layer, packEntityId(entityId)
//
// Wiring (lane A / TD):
//   registerSdfChunks(defineChunk)                 once, next to registerContractChunks
//   createProgramSet(ctx, [..., rigProgramDef()])  the program is named 'rig'
//   rigDraw.setRampTexture(palette.rampTex)        emissive parts read their colour from the ramp texture
//   per frame: rigDraw.begin() next to batcher.begin(), submit(...) for each entity,
//   batcher.upload(), then rigDraw.flush(view) inside the 'gbuffer' pass (depth test LEQUAL with
//   depth write, blend off; this file sets no such state).
//
// GL state: ctx.gl is read at the top of every function (gl/context.js rule; recreateContext swaps
// it). Uploads bind on the scratch unit (gl/resources.js SCRATCH_UNIT) only. flush() binds the
// part, bone and ramp textures on `units` and leaves unit 0 active.

import { BATCH, INST, INST_KIND, PART, BONE, DEPTH_SORT_RANGE, depthZ, packEntityId } from '../contracts.js';
import { RENDER } from '../config.js';
import { packRig, groupBounds, LAYER_BIAS_MIN } from '../art/sdf.js';
import { GLSL_VERSION, GLSL_PRECISION, contract, gbufferOut } from '../shaders/chunks/contract.glsl.js';
import { sdf, PART_TEX_W, PART_TEX_H, BONE_TEX_W, BONE_TEX_H, registerSdfChunks } from '../shaders/chunks/sdf.glsl.js';
import { unwrapTexture } from './palette.js';
import { SCRATCH_UNIT } from '../gl/resources.js';

export { registerSdfChunks };

export const RIG_PROGRAM = 'rig';
export const RIG_UNIFORMS = Object.freeze(['uPartTex', 'uBoneTex', 'uRampTex']);
/** Entities per layer that get their own depth slot; later submits are nearer. */
export const RIG_SORT_SLOTS = 512;
const BIAS_SLOTS = 32;

/** Vertex stage body. Goes after the 'contract' chunk. */
export const RIG_VS = `
// ---- rig: vertex ----
layout(location=0) in vec2  aCorner;
layout(location=1) in vec2  aPivot;
layout(location=2) in vec2  aAxisX;
layout(location=3) in vec2  aScaleDepth;
layout(location=4) in uvec4 aParam;
layout(location=5) in uvec4 aMat;
layout(location=6) in uvec4 aMeta;
flat out ivec4 vParam;
flat out ivec4 vMat;
flat out ivec4 vMeta;
flat out vec2 vRig;
void main() {
  vec2 world = aPivot + aCorner * vec2(aParam.zw);
  vParam = ivec4(aParam); vMat = ivec4(aMat); vMeta = ivec4(aMeta);
  vRig = vec2(aAxisX.x < 0.0 ? -1.0 : 1.0, aScaleDepth.x);
  gl_Position = vec4(pvWorldToClip(world), pvClipZ(aScaleDepth.y), 1.0);
}
`;

/** Fragment stage body. Goes after the 'contract', 'gbufferOut' and 'sdf' chunks. */
export const RIG_FS = `
// ---- rig: fragment ----
uniform sampler2D uRampTex;
flat in ivec4 vParam;
flat in ivec4 vMat;
flat in ivec4 vMeta;
flat in vec2 vRig;
void main() {
  vec2 wp = pvWorld(gl_FragCoord.xy);
  sdfFacing = vRig.x;
  sdfBoneBase = int(vRig.y + 0.5);
  vec3 dg; int win;
  if (!sdfEvalGroup(vParam.x, min(vParam.y, ${PART.MAX_PER_GROUP}), wp, dg, win)) discard;
  vec4 t0 = sdfPartTexel(win, 0), t2 = sdfPartTexel(win, 2), t3 = sdfPartTexel(win, 3);
  vec4 bv = pvBevel(dg.x, dg.yz, t2.w);
  float height = max(t0.z, 0.0) + bv.w;
  int ramp = vMat.x != 0 ? vMat.x : int(t3.x + 0.5);
  int shade = int(floor(t3.y + 0.5)) + vMat.y - 128;
  int flags = sdfPartFlags(t3.w) | vMat.w;
  float em = sdfPartEmissive(t3.w) + float(vMat.z) * (PV_EMISSIVE_MAX / 255.0);
  oG0 = pvPackG0(ramp, shade, t3.z, vMeta.z);
  oG1 = pvPackG1(bv.xyz, height, flags);   // pvQuantizeNormal handles n.y = -0 itself (round-1 fix)
  oG2 = em > 0.0 ? pvPackG2(pvRamp(uRampTex, ramp, clamp(SDF_EMISSIVE_LEVEL + shade, 0, PV_BANDS - 1)), em) : pvNoEmissive();
}
`;

/** Complete sources, for tools and tests that compile without gl/shaders.js. */
export const RIG_VS_SOURCE = GLSL_VERSION + GLSL_PRECISION + contract + RIG_VS;
export const RIG_FS_SOURCE = GLSL_VERSION + GLSL_PRECISION + contract + gbufferOut + sdf + RIG_FS;

/** Program definition for createProgramSet: chunk names first, then this file's own code. */
export function rigProgramDef() {
  return { name: RIG_PROGRAM, vs: ['contract', RIG_VS], fs: ['contract', 'gbufferOut', 'sdf', RIG_FS], uniforms: RIG_UNIFORMS.slice(), blocks: ['Frame'] };
}

/**
 * @param {{gl: WebGL2RenderingContext}} ctx
 * @param {object} registry gl/resources.js registry (null in tools: raw textures are made)
 * @param {{use: (name:string) => {u: object}}} programs program set that contains rigProgramDef()
 * @param {object} batcher gl/batch.js batcher
 * @param {{rampId?: (name:string) => number, units?: [number, number, number]}} [opts]
 *        rampId resolves ramp names in rig JSON (pass palette.rampId); units = texture units for
 *        the part, bone and ramp textures (default 0, 1, 2).
 * @returns {RigDraw}
 */
export function createRigDraw(ctx, registry, programs, batcher, opts) {
  const o = opts || {};
  const units = o.units || [0, 1, 2];
  const pad = RENDER.rigQuadPad;
  const partCap = PART_TEX_H, boneCap = BONE_TEX_W * BONE_TEX_H;
  const partData = new Float32Array(PART_TEX_W * PART_TEX_H * 4);
  const boneData = new Float32Array(boneCap * BONE.FLOATS);
  const rect = new Float64Array(4);
  const rigs = [];                // { packed, row0 }
  const handles = new Map();      // rig object -> handle
  let partRows = 0, dirty0 = partCap, dirty1 = 0;
  let boneUsed = 0, order = 0, pending = 0, flushed = false, begun = false;
  let rampTex = null;
  let partGl = null, boneGl = null;   // WebGLTexture last seen, to notice a context restore

  function rawFloatTexture(w, h) {
    const gl = ctx.gl;
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h);
    gl.activeTexture(gl.TEXTURE0);
    return { tex, raw: true };
  }
  const useRegistry = registry && typeof registry.textureData === 'function';
  let partTex = useRegistry ? registry.textureData('rig.parts', PART_TEX_W, PART_TEX_H, ctx.gl.RGBA32F) : rawFloatTexture(PART_TEX_W, PART_TEX_H);
  let boneTex = useRegistry ? registry.textureData('rig.bones', BONE_TEX_W, BONE_TEX_H, ctx.gl.RGBA32F) : rawFloatTexture(BONE_TEX_W, BONE_TEX_H);

  function nearest(gl) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /**
   * Upload what changed. A new WebGLTexture behind a handle (context restore) forces a full upload.
   * Binds on the scratch unit only, so the caller's units keep their textures.
   */
  function syncTextures(gl) {
    const pt = unwrapTexture(partTex), bt = unwrapTexture(boneTex);
    gl.activeTexture(gl.TEXTURE0 + SCRATCH_UNIT);
    if (pt !== partGl) { partGl = pt; dirty0 = 0; dirty1 = partRows; gl.bindTexture(gl.TEXTURE_2D, pt); nearest(gl); }
    if (bt !== boneGl) { boneGl = bt; gl.bindTexture(gl.TEXTURE_2D, bt); nearest(gl); }
    if (dirty1 > dirty0) {
      gl.bindTexture(gl.TEXTURE_2D, pt);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, dirty0, PART_TEX_W, dirty1 - dirty0, gl.RGBA, gl.FLOAT, partData, dirty0 * PART.FLOATS);
      dirty0 = partCap; dirty1 = 0;
    }
    if (boneUsed > 0) {
      const rows = Math.ceil(boneUsed / BONE_TEX_W);
      gl.bindTexture(gl.TEXTURE_2D, bt);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, BONE_TEX_W, rows, gl.RGBA, gl.FLOAT, boneData, 0);
    }
  }

  function writeRows(packed, row0) {
    partData.set(packed.parts, row0 * PART.FLOATS);
    if (row0 < dirty0) dirty0 = row0;
    if (row0 + packed.partCount > dirty1) dirty1 = row0 + packed.partCount;
  }

  const stats = { rigs: 0, partRows: 0, instances: 0, bones: 0, dropped: 0, droppedTotal: 0 };

  function resetFrame() {
    boneUsed = 0; order = 0; pending = 0; flushed = false;
    stats.instances = 0; stats.bones = 0; stats.dropped = 0;
  }

  const rigDraw = {
    /**
     * Counters. instances, bones and dropped belong to the frame being built (dropped = rigs or
     * groups refused this frame because the bone texture or the batch region was full);
     * droppedTotal counts since creation; rigs and partRows are totals. Mutated in place.
     */
    stats,

    /**
     * Start a frame: forget last frame's bones and instances. Call it next to batcher.begin(),
     * every frame, whether or not flush() will run. A caller that never calls begin() still gets
     * the old behaviour (the first submit after a flush starts the frame), but then a frame that
     * submits without flushing piles its bones on top of the previous one.
     */
    begin() { begun = true; resetFrame(); },

    /**
     * Pack a rig's parts into the part texture. Registering the same rig object again returns
     * the same handle.
     * @param {object} rig lane G Rig ({ parts[], bones[], boneCount }) or a PackedRig from art/sdf.js packRig
     * @returns {number} rigHandle
     */
    registerRig(rig) {
      const known = handles.get(rig);
      if (known !== undefined) return known;
      const packed = packRig(rig, o.rampId ? { rampId: o.rampId } : undefined);
      if (partRows + packed.partCount > partCap) throw new Error(`rigdraw: part texture is full (${partCap} parts)`);
      if (packed.boneCount > boneCap) throw new Error('rigdraw: rig has more bones than the bone texture holds');
      const handle = rigs.length;
      rigs.push({ packed, row0: partRows });
      writeRows(packed, partRows);
      partRows += packed.partCount;
      handles.set(rig, handle);
      stats.rigs = rigs.length; stats.partRows = partRows;
      return handle;
    },

    /**
     * Re-pack an edited rig into the rows of an existing handle (viewer sliders). The part count
     * must not change. Returns false when it did; register the rig as a new one in that case.
     */
    updateRig(rigHandle, rig) {
      const r = rigs[rigHandle];
      const packed = packRig(rig, { rampId: o.rampId, fresh: true });
      if (!r || packed.partCount !== r.packed.partCount) return false;
      r.packed = packed;
      writeRows(packed, r.row0);
      return true;
    },

    /** The packed form of a registered rig (groups, bounds, part floats). */
    packed(rigHandle) { return rigs[rigHandle].packed; },

    /** Ramp texture (palette.rampTex) that emissive parts take their colour from. */
    setRampTexture(tex) { rampTex = tex; },

    /**
     * Queue one rig for this frame.
     * `bones` holds boneCount * 4 floats (x, y, cos, sin) RELATIVE to the root: the bone texture
     * gets (round(rootX) + x, round(rootY) + y, cos, sin). Pass rootX = rootY = 0 when the bones
     * are already in world space. With facing = -1 the bones must already be mirrored (direction
     * flipped in x); this function only negates part-space y so the parts mirror with them.
     * Later submits on the same layer draw in front of earlier ones.
     * @param {number} flags GFLAG bits OR-ed into every part's own flags
     * @param {number} rampSwap ramp id that replaces every part's ramp, 0 = none
     * @param {number} [shadeOffset] signed levels added to every part's base shade
     * @param {number} [emissive] 0..255 extra emissive strength (255 = EMISSIVE_MAX), for hit flashes
     */
    submit(rigHandle, bones, rootX, rootY, facing, layer, entityId, flags, rampSwap, shadeOffset, emissive) {
      const r = rigs[rigHandle];
      if (!r) return;
      if (flushed && !begun) resetFrame();
      const packed = r.packed, bc = packed.boneCount;
      if (boneUsed + bc > boneCap) { stats.dropped++; stats.droppedTotal++; return; }
      const rx = Math.round(rootX), ry = Math.round(rootY);
      const base = boneUsed, have = Math.min(bc, bones.length >> 2);
      for (let i = 0; i < bc; i++) {
        const d = (base + i) * BONE.FLOATS;
        if (i < have) {
          const s = i * BONE.FLOATS;
          boneData[d] = bones[s] + rx; boneData[d + 1] = bones[s + 1] + ry; boneData[d + 2] = bones[s + 2]; boneData[d + 3] = bones[s + 3];
        } else { boneData[d] = rx; boneData[d + 1] = ry; boneData[d + 2] = 1; boneData[d + 3] = 0; }
      }
      boneUsed += bc;
      const f = facing < 0 ? -1 : 1;
      const slot = (order++ % RIG_SORT_SLOTS) * BIAS_SLOTS;
      const f32 = batcher.f32, u16 = batcher.u16, u8 = batcher.u8;
      const shadeByte = 128 + (shadeOffset | 0), emByte = emissive | 0, ent = packEntityId(entityId);
      for (let g = 0; g < packed.groupCount; g++) {
        if (!groupBounds(packed, g, boneData, base, f, 0, 0, pad, rect)) continue;
        const i = batcher.push(BATCH.RIG);
        if (i < 0) { stats.dropped++; stats.droppedTotal++; continue; }
        const sortKey = (slot + packed.groupLayer[g] - LAYER_BIAS_MIN) * (DEPTH_SORT_RANGE / (RIG_SORT_SLOTS * BIAS_SLOTS));
        f32[(i + INST.PIVOT_X) >> 2] = rect[0];
        f32[(i + INST.PIVOT_Y) >> 2] = rect[1];
        f32[(i + INST.AXIS_X) >> 2] = f;
        f32[(i + INST.AXIS_Y) >> 2] = 0;
        f32[(i + INST.SCALE_Y) >> 2] = base;
        f32[(i + INST.DEPTH) >> 2] = depthZ(layer, sortKey);
        u16[(i + INST.PARAM0) >> 1] = r.row0 + packed.groupRow[g];
        u16[(i + INST.PARAM1) >> 1] = packed.groupSize[g];
        u16[(i + INST.PARAM2) >> 1] = rect[2] - rect[0];
        u16[(i + INST.PARAM3) >> 1] = rect[3] - rect[1];
        u8[i + INST.RAMP] = rampSwap;
        u8[i + INST.SHADE] = shadeByte;
        u8[i + INST.EMISSIVE] = emByte;
        u8[i + INST.FLAGS] = flags;
        u8[i + INST.KIND] = INST_KIND.RIG_GROUP;
        u8[i + INST.LAYER] = layer;
        u8[i + INST.ENTITY] = ent;
        u8[i + INST.RESERVED] = 0;
        pending++; stats.instances++;
      }
      stats.bones = boneUsed;
    },

    /**
     * Upload part and bone rows and draw the RIG region. Call inside the G-buffer pass, after
     * batcher.upload(). May be called more than once per frame (it redraws the same data). The
     * next begin() starts a new frame (or, for callers that never call begin(), the next submit()).
     */
    flush(view) { // eslint-disable-line no-unused-vars
      flushed = true;
      if (pending === 0) return;
      const gl = ctx.gl;
      syncTextures(gl);
      const prog = programs.use(RIG_PROGRAM);
      gl.activeTexture(gl.TEXTURE0 + units[0]); gl.bindTexture(gl.TEXTURE_2D, partGl);
      gl.activeTexture(gl.TEXTURE0 + units[1]); gl.bindTexture(gl.TEXTURE_2D, boneGl);
      gl.activeTexture(gl.TEXTURE0 + units[2]); gl.bindTexture(gl.TEXTURE_2D, unwrapTexture(rampTex));
      gl.activeTexture(gl.TEXTURE0);
      const u = prog.u;
      gl.uniform1i(u.uPartTex, units[0]);
      gl.uniform1i(u.uBoneTex, units[1]);
      gl.uniform1i(u.uRampTex, units[2]);
      batcher.draw(BATCH.RIG, prog);
    },

    /** Recreate raw (non-registry) textures after a context restore. Registry textures restore themselves. */
    restore() {
      if (!useRegistry) { partTex = rawFloatTexture(PART_TEX_W, PART_TEX_H); boneTex = rawFloatTexture(BONE_TEX_W, BONE_TEX_H); }
      partGl = null; boneGl = null;
    },
  };
  return rigDraw;
}
