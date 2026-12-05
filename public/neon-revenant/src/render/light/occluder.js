// render/light/occluder.js: occluder seed + jump flood + SDF resolve. Lane D.
// Spec: SYNTHESIS 1.4 items 1 and 2, frame graph passes 3 and 4.
//
// Input: g1 (occluder mask = g1.a bit GF_OCCLUDER). Output: `sdf`, 576x352 RGBA16F, LINEAR:
//   rg = nearest boundary seed, in low-res texel coordinates of the pixel CENTRE (x + 0.5, y + 0.5)
//        (world px = rg + uOrigin.xy). Read with texelFetch; a filtered seed means nothing.
//   b  = signed distance in px to the occluder surface: negative inside. The surface sits half a
//        pixel outside the boundary pixel centres. Safe to read with LINEAR.
//   a  = 1 on occluder pixels, 0 elsewhere.
// With no occluder in the padded view, b = SDF_FAR everywhere.
//
// Seeds are boundary pixels (occupied with an empty 4-neighbour). The jump flood runs
// LIGHTING.jfaPasses steps (512, 256 ... 1) plus one more step-1 pass.
//
// Wiring: add occluderProgramDefs() to createProgramSet; createOccluder(ctx, registry, programs);
// per frame `occluder.build(g1)` inside profiler passes 'occluder' and 'jfa' (pass a profiler in
// opts and build() labels them itself). Float path only: needs caps.float (EXT_color_buffer_float).
// State left behind: blend off, depth test off, framebuffer = the sdf target.

import { LOW_W, LOW_H, LIGHTING } from '../../config.js';
import { FULLSCREEN_VS, drawFullscreen } from '../../gl/fullscreen.js';

export const SDF_FAR = 512;

const SEED_FS = `
// ---- occluder: boundary seeds ----
uniform sampler2D uG1;
out vec4 o;
bool occ(ivec2 p) {
  if (p.x < 0 || p.y < 0 || p.x >= int(PV_LOW.x) || p.y >= int(PV_LOW.y)) return true;   // off-target counts as solid: no seed on the border
  return (int(texelFetch(uG1, p, 0).a * 255.0 + 0.5) & GF_OCCLUDER) != 0;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  bool seed = occ(p) && !(occ(p + ivec2(1, 0)) && occ(p - ivec2(1, 0)) && occ(p + ivec2(0, 1)) && occ(p - ivec2(0, 1)));
  o = seed ? vec4(vec2(p) + 0.5, 0.0, 1.0) : vec4(-4096.0, -4096.0, 0.0, 1.0);
}
`;

const JFA_FS = `
// ---- occluder: one jump flood step ----
uniform sampler2D uSeed;
uniform int uStep;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 c = vec2(p) + 0.5;
  vec2 best = vec2(-4096.0);
  float bd = 1e12;
  ivec2 hi = ivec2(PV_LOW) - 1;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 q = p + ivec2(i, j) * uStep;
    if (q.x < 0 || q.y < 0 || q.x > hi.x || q.y > hi.y) continue;
    vec2 s = texelFetch(uSeed, q, 0).rg;
    if (s.x < 0.0) continue;
    vec2 d = s - c;
    float dd = dot(d, d);
    if (dd < bd) { bd = dd; best = s; }
  }
  o = vec4(best, 0.0, 1.0);
}
`;

const RESOLVE_FS = `
// ---- occluder: seeds -> signed distance ----
uniform sampler2D uSeed;
uniform sampler2D uG1;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 s = texelFetch(uSeed, p, 0).rg;
  bool occ = (int(texelFetch(uG1, p, 0).a * 255.0 + 0.5) & GF_OCCLUDER) != 0;
  float d = s.x < 0.0 ? ${SDF_FAR}.0 : min(length(s - (vec2(p) + 0.5)), ${SDF_FAR}.0);
  // The surface is half a pixel outside the boundary pixel centres.
  float sd = occ ? -(d + 0.5) : d - 0.5;
  o = vec4(s.x < 0.0 ? vec2(p) + 0.5 : s, sd, occ ? 1.0 : 0.0);
}
`;

/** Program definitions for createProgramSet. */
export function occluderProgramDefs() {
  return [
    { name: 'occSeed', vs: [FULLSCREEN_VS], fs: ['contract.constants', SEED_FS], uniforms: ['uG1'] },
    { name: 'occJfa', vs: [FULLSCREEN_VS], fs: ['contract.constants', JFA_FS], uniforms: ['uSeed', 'uStep'] },
    { name: 'occResolve', vs: [FULLSCREEN_VS], fs: ['contract.constants', RESOLVE_FS], uniforms: ['uSeed', 'uG1'] },
  ];
}

/**
 * @param {import('../../gl/context.js').GLContext} ctx
 * @param {object} registry
 * @param {object} programs program set that contains occluderProgramDefs()
 * @param {{profiler?: object, passes?: number}} [opts] passes = jump flood steps before the final step-1 pass
 * @returns {Occluder}
 */
export function createOccluder(ctx, registry, programs, opts) {
  if (!ctx.caps.float) throw new Error('occluder: needs EXT_color_buffer_float (the RGBA8 packed path is not built)');
  const o = opts || {};
  const profiler = o.profiler || null;
  const passes = o.passes || LIGHTING.jfaPasses;
  const spec = { w: LOW_W, h: LOW_H, format: 'RG16F', filter: 'nearest', wrap: 'clamp' };
  const jfaA = registry.texture2D('jfaA', spec), jfaB = registry.texture2D('jfaB', spec);
  const sdf = registry.texture2D('sdf', { w: LOW_W, h: LOW_H, format: 'RGBA16F', filter: 'linear', wrap: 'clamp' });
  const fboA = registry.fbo('jfaA', { color: [jfaA] }), fboB = registry.fbo('jfaB', { color: [jfaB] });
  const fboSdf = registry.fbo('sdf', { color: [sdf] });

  const occluder = {
    /** Result texture (TexHandle). */
    sdf,
    fbo: fboSdf,
    passes,
    /** Fullscreen draws issued by the last build(). */
    draws: 0,
    /**
     * Seed, flood and resolve. Returns the sdf TexHandle.
     * @param {object} g1 TexHandle of the G-buffer shape target
     */
    build(g1) {
      const gl = ctx.gl;
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      if (profiler) profiler.gpuBegin('occluder');
      let prog = programs.use('occSeed');
      fboA.bind();
      g1.bind(0); gl.uniform1i(prog.u.uG1, 0);
      drawFullscreen(ctx);
      if (profiler) { profiler.gpuEnd(); profiler.gpuBegin('jfa'); }

      prog = programs.use('occJfa');
      gl.uniform1i(prog.u.uSeed, 0);
      let src = jfaA, dstFbo = fboB, dst = jfaB;
      for (let i = 0; i <= passes; i++) {
        const step = i < passes ? 1 << (passes - 1 - i) : 1;
        dstFbo.bind();
        src.bind(0);
        gl.uniform1i(prog.u.uStep, step);
        drawFullscreen(ctx);
        const t = src; src = dst; dst = t;
        dstFbo = dstFbo === fboB ? fboA : fboB;
      }
      if (profiler) { profiler.gpuEnd(); profiler.gpuBegin('occluder'); }

      prog = programs.use('occResolve');
      fboSdf.bind();
      src.bind(0); g1.bind(1);
      gl.uniform1i(prog.u.uSeed, 0); gl.uniform1i(prog.u.uG1, 1);
      drawFullscreen(ctx);
      if (profiler) profiler.gpuEnd();
      occluder.draws = passes + 3;
      return sdf;
    },
  };
  return occluder;
}
