// render/light/giFlood.js: GI tier A, the occlusion-aware flood. Lane D.
// Spec: SYNTHESIS 1.4 item 4 tier A, G7 (144x88).
//
// 1. Inject: each 144x88 texel averages the 4x4 block of g2 emissive under it and reads the SDF
//    at the block centre (a = 1 inside an occluder).
// 2. Flood: `iterations` ping-pong passes of v = max(E, T * avg4(v)), T = floodTSolid inside
//    occluders and floodTAir in air. The four taps sit 1.5 texels out on LINEAR, so one pass
//    spreads 2 texels; 12 passes reach about 24 texels (96 px).
//    Deviation: avg4 is mixed 50% with max4 (see FLOOD_MAX_MIX), or thin emitters do not carry.
//    The texel grid is anchored to world multiples of 4 px: texel (i, j) covers low-res pixels
//    4 * (i, j) - mod(origin, 4). Readers sample at uv = (lowPx + mod(uOrigin.xy, 4)) / LOW.
// 3. The last pass adds the biome ambient colour.
// Values are stored as sqrt(v / GI_RANGE), in RGBA16F (RGBA8 without float targets). Readers decode with v = t * t * GI_RANGE
// after one LINEAR fetch at the screen uv (the bilinear upsample).

import { LIGHTING } from '../../config.js';
import { FULLSCREEN_VS, drawFullscreen } from '../../gl/fullscreen.js';

/** Largest radiance the RGBA8 flood can hold. */
export const GI_RANGE = 4;

const f = (n) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

const INJECT_FS = `
// ---- GI flood: inject emissive, mark occluders ----
uniform sampler2D uG2;
uniform sampler2D uSdf;
out vec4 o;
void main() {
  // The 4 px grid is anchored to world multiples of 4, so GI does not shimmer when the camera scrolls.
  ivec2 b = ivec2(gl_FragCoord.xy) * 4 - ivec2(mod(uOrigin.xy, 4.0));
  vec3 e = vec3(0.0);
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
    vec4 g = texelFetch(uG2, clamp(b + ivec2(i, j), ivec2(0), ivec2(PV_LOW) - 1), 0);
    e += g.rgb * (g.a * PV_EMISSIVE_MAX);
  }
  e *= 1.0 / 16.0;
  // One texel, not a filtered corner: a filtered value is exactly 0 on a block-centred edge and its sign is noise.
  float sd = texelFetch(uSdf, clamp(b + 2, ivec2(0), ivec2(PV_LOW) - 1), 0).b;
  o = vec4(sqrt(clamp(e * (1.0 / ${f(GI_RANGE)}), 0.0, 1.0)), sd < 0.0 ? 1.0 : 0.0);
}
`;

const FLOOD_FS = `
// ---- GI flood: v = max(E, T * avg4(v)) ----
uniform sampler2D uE;      // inject result (NEAREST use, texelFetch)
uniform sampler2D uPrev;   // LINEAR
uniform vec4 uAmbient;     // rgb added by the last pass, a = 1 on the last pass
out vec4 o;
const float FLOOD_MAX_MIX = 0.5;
vec3 dec(vec3 t) { return t * t * ${f(GI_RANGE)}; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 e = texelFetch(uE, p, 0);
  vec2 px = 1.0 / vec2(${LIGHTING.floodW}.0, ${LIGHTING.floodH}.0);
  vec2 uv = gl_FragCoord.xy * px;
  vec3 a0 = dec(texture(uPrev, uv + vec2(1.5, 0.5) * px).rgb), a1 = dec(texture(uPrev, uv + vec2(-1.5, -0.5) * px).rgb);
  vec3 a2 = dec(texture(uPrev, uv + vec2(-0.5, 1.5) * px).rgb), a3 = dec(texture(uPrev, uv + vec2(0.5, -1.5) * px).rgb);
  // Half average, half maximum: a pure average loses a 3 px neon strip within 4 texels.
  vec3 a = mix((a0 + a1 + a2 + a3) * 0.25, max(max(a0, a1), max(a2, a3)), FLOOD_MAX_MIX);
  float T = e.a > 0.5 ? ${f(LIGHTING.floodTSolid)} : ${f(LIGHTING.floodTAir)};
  vec3 v = max(dec(e.rgb), a * T) + uAmbient.rgb * uAmbient.a;
  o = vec4(sqrt(clamp(v * (1.0 / ${f(GI_RANGE)}), 0.0, 1.0)), e.a);
}
`;

/** Program definitions for createProgramSet. */
export function giFloodProgramDefs() {
  return [
    { name: 'giInject', vs: [FULLSCREEN_VS], fs: ['contract', INJECT_FS], uniforms: ['uG2', 'uSdf'], blocks: ['Frame'] },
    { name: 'giFlood', vs: [FULLSCREEN_VS], fs: [FLOOD_FS], uniforms: ['uE', 'uPrev', 'uAmbient'] },
  ];
}

/**
 * @param {import('../../gl/context.js').GLContext} ctx
 * @param {object} registry
 * @param {object} programs program set that contains giFloodProgramDefs()
 * @returns {GI}
 */
export function createGIFlood(ctx, registry, programs) {
  const W = LIGHTING.floodW, H = LIGHTING.floodH;
  // RGBA16F when float targets exist: 12 passes of 8-bit rounding leave +-2 steps of noise that
  // the level and tint quantizers turn into flicker when the camera scrolls. RGBA8 is the no-float path.
  const format = ctx.caps.float ? 'RGBA16F' : 'RGBA8';
  // LINEAR: the first flood pass samples it at texel boundaries, where NEAREST would pick by rounding noise.
  const texE = registry.texture2D('giE', { w: W, h: H, format: 'RGBA8', filter: 'linear', wrap: 'clamp' });
  const texA = registry.texture2D('gi', { w: W, h: H, format, filter: 'linear', wrap: 'clamp' });
  const texB = registry.texture2D('giB', { w: W, h: H, format, filter: 'linear', wrap: 'clamp' });
  const fboE = registry.fbo('giE', { color: [texE] });
  const fboA = registry.fbo('gi', { color: [texA] }), fboB = registry.fbo('giB', { color: [texB] });
  // An even pass count ends in texA ('gi'), so the result keeps one name.
  const iterations = LIGHTING.floodIterations + (LIGHTING.floodIterations & 1);
  const amb4 = new Float32Array(4);
  const gi = {
    tier: 'flood',
    /** Result texture (TexHandle), 144x88, LINEAR. */
    tex: texA,
    iterations,
    draws: iterations + 1,
    /**
     * @param {object} g2 TexHandle (emissive) @param {object} sdf TexHandle
     * @param {Float32Array} ambient rgb (linear) added to the result
     */
    run(g2, sdf, ambient) {
      const gl = ctx.gl;
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      let prog = programs.use('giInject');
      fboE.bind();
      g2.bind(0); sdf.bind(1);
      gl.uniform1i(prog.u.uG2, 0); gl.uniform1i(prog.u.uSdf, 1);
      drawFullscreen(ctx);

      prog = programs.use('giFlood');
      gl.uniform1i(prog.u.uE, 0); gl.uniform1i(prog.u.uPrev, 1);
      texE.bind(0);
      let src = texE, dst = fboB;
      for (let i = 0; i < iterations; i++) {
        const last = i === iterations - 1;
        dst.bind();
        src.bind(1);
        // Integrator, wave 2: a preallocated vec4, not uniform4f (V8 boxed 36 doubles per frame here).
        amb4[0] = ambient[0]; amb4[1] = ambient[1]; amb4[2] = ambient[2]; amb4[3] = last ? 1 : 0;
        gl.uniform4fv(prog.u.uAmbient, amb4);
        drawFullscreen(ctx);
        src = dst === fboB ? texB : texA;
        dst = dst === fboB ? fboA : fboB;
      }
    },
    /** Bind the result on `unitBase` (and again on unitBase + 1, so both composite samplers are valid). */
    bind(unitBase) { texA.bind(unitBase); texA.bind(unitBase + 1); },
  };
  return gi;
}
