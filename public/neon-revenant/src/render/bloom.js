// render/bloom.js: pass 10. Lane C.
//
//   prefilter  scene + g2 + parallax groups -> bloom.src (576x352), exact texel reads
//   down       13-tap (Jimenez) : bloom.src -> bloom0 (288x176) -> bloom1 (144x88) -> bloom2 (72x44) -> bloom3 (36x22)
//   up         3x3 tent, added into the next larger mip: bloom3 -> bloom2 -> bloom1 -> bloom0
// The result is bloom0. It is never added to `scene`: present adds it at output resolution.
//
// Bloom source per texel (section 1.4 item 9): max(emissive, lit colour over the threshold).
//   emissive  = g2.rgb * min(strength / 2, 1)   (strength 2 and up is full brightness)
//   threshold = Biome uHazeBottom.a (RENDER.bloomThreshold when the block holds 0)
//   A texel at full emissive strength (g2.a = 1) is a rig drawn with the 255 flash byte (nothing
//   authored goes past strength 6.5): it blooms nothing, so a flashed body keeps its shape.
// Where the play layer is empty (scene.a < 0.5) the nearest covered parallax texel counts when its
// brightest channel is over PAR_THRESHOLD, so the city signs glow too.
//
// All targets RGBA8, LINEAR, CLAMP. No allocation in run(). Registry objects only (restore safe).

import { LOW_W, LOW_H, RENDER } from '../config.js';
import { drawFullscreen, FULLSCREEN_VS } from '../gl/fullscreen.js';

export const BLOOM_PROGRAM = 'bloom';
export const BLOOM_MIPS_MAX = 4;
/** A parallax texel glows when max(r, g, b) is over this. Sign cores and frames are; windows are not. */
export const PAR_THRESHOLD = 0.8;
export const PAR_GAIN = 0.6;

export const BLOOM_FS = `
// ---- lane C: bloom ----
uniform sampler2D uSrc;       // mode 0: scene. modes 1, 2: the mip being read (LINEAR)
uniform sampler2D uG2;        // mode 0
uniform sampler2D uPar0;      // mode 0
uniform sampler2D uPar1;
uniform sampler2D uPar2;
uniform int uMode;            // 0 prefilter, 1 down, 2 up
uniform vec4 uParams;         // modes 1, 2: 1 / source size (xy), weight (z). mode 0: par count (x), par threshold (y), par gain (z)
in vec2 vUv;
out vec4 oColor;

float max3(vec3 c) { return max(c.r, max(c.g, c.b)); }

void main() {
  if (uMode == 0) {
    ivec2 p = ivec2(gl_FragCoord.xy);
    vec4 s = texelFetch(uSrc, p, 0);
    vec4 e = texelFetch(uG2, p, 0);
    float thr = uHazeBottom.a > 0.0 ? uHazeBottom.a : ${RENDER.bloomThreshold.toFixed(3)};
    vec3 b = max(e.rgb * min(e.a * PV_EMISSIVE_MAX * 0.5, 1.0), max(s.rgb - thr, 0.0) / max(1.0 - thr, 1e-3));
    if (s.a < 0.5) {
      int n = int(uParams.x);
      vec4 q = vec4(0.0);
      if (n > 2) q = texelFetch(uPar2, p, 0);
      if (q.a < 0.5 && n > 1) q = texelFetch(uPar1, p, 0);
      if (q.a < 0.5 && n > 0) q = texelFetch(uPar0, p, 0);
      if (q.a >= 0.5 && max3(q.rgb) > uParams.y) b = max(b, q.rgb * uParams.z);
    }
    if (e.a > 0.99) b = vec3(0.0);
    oColor = vec4(b, 1.0);
    return;
  }
  vec2 t = uParams.xy;
  if (uMode == 1) {
    vec3 a = texture(uSrc, vUv + t * vec2(-2.0, -2.0)).rgb;
    vec3 b = texture(uSrc, vUv + t * vec2( 0.0, -2.0)).rgb;
    vec3 c = texture(uSrc, vUv + t * vec2( 2.0, -2.0)).rgb;
    vec3 d = texture(uSrc, vUv + t * vec2(-2.0,  0.0)).rgb;
    vec3 e = texture(uSrc, vUv).rgb;
    vec3 f = texture(uSrc, vUv + t * vec2( 2.0,  0.0)).rgb;
    vec3 g = texture(uSrc, vUv + t * vec2(-2.0,  2.0)).rgb;
    vec3 h = texture(uSrc, vUv + t * vec2( 0.0,  2.0)).rgb;
    vec3 i = texture(uSrc, vUv + t * vec2( 2.0,  2.0)).rgb;
    vec3 j = texture(uSrc, vUv + t * vec2(-1.0, -1.0)).rgb;
    vec3 k = texture(uSrc, vUv + t * vec2( 1.0, -1.0)).rgb;
    vec3 l = texture(uSrc, vUv + t * vec2(-1.0,  1.0)).rgb;
    vec3 m = texture(uSrc, vUv + t * vec2( 1.0,  1.0)).rgb;
    oColor = vec4(e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125, 1.0);
    return;
  }
  vec3 acc = texture(uSrc, vUv).rgb * 4.0;
  acc += (texture(uSrc, vUv + t * vec2(-1.0, 0.0)).rgb + texture(uSrc, vUv + t * vec2(1.0, 0.0)).rgb
        + texture(uSrc, vUv + t * vec2(0.0, -1.0)).rgb + texture(uSrc, vUv + t * vec2(0.0, 1.0)).rgb) * 2.0;
  acc += texture(uSrc, vUv + t * vec2(-1.0, -1.0)).rgb + texture(uSrc, vUv + t * vec2(1.0, -1.0)).rgb
       + texture(uSrc, vUv + t * vec2(-1.0, 1.0)).rgb + texture(uSrc, vUv + t * vec2(1.0, 1.0)).rgb;
  oColor = vec4(acc * (uParams.z / 16.0), 1.0);
}
`;

export const BLOOM_UNIFORMS = Object.freeze(['uSrc', 'uG2', 'uPar0', 'uPar1', 'uPar2', 'uMode', 'uParams']);

/** Program definition for createProgramSet. */
export function bloomProgramDef() {
  return { name: BLOOM_PROGRAM, vs: [FULLSCREEN_VS], fs: ['contract', BLOOM_FS], uniforms: BLOOM_UNIFORMS.slice(), blocks: ['Frame', 'Biome'] };
}

/**
 * @param {{gl: WebGL2RenderingContext}} ctx
 * @param {object} registry gl/resources.js registry
 * @param {{use: (name: string) => {u: object}}} programs set that contains bloomProgramDef()
 * @param {number} mips 1..4 (quality.bloomMips)
 * @returns {Bloom}
 */
export function createBloom(ctx, registry, programs, mips) {
  const tex = [], fbo = [];
  const spec = (w, h) => ({ w, h, format: 'RGBA8', filter: 'linear', wrap: 'clamp' });
  const srcTex = registry.texture2D('bloom.src', spec(LOW_W, LOW_H));
  const srcFbo = registry.fbo('bloom.src', { color: [srcTex] });
  for (let i = 0; i < BLOOM_MIPS_MAX; i++) {
    tex.push(registry.texture2D('bloom' + i, spec(RENDER.bloomBaseW >> i, RENDER.bloomBaseH >> i)));
    fbo.push(registry.fbo('bloom' + i, { color: [tex[i]] }));
  }
  const clamp = (n) => Math.max(1, Math.min(BLOOM_MIPS_MAX, n | 0));
  // Uniform values go through this array: a computed double passed straight to gl.uniform4f is
  // boxed by V8 (12 bytes each, measured with the sampling heap profiler), a typed array is not.
  const params = new Float32Array(4);

  const bloom = {
    /** Mip textures, largest first. tex[0] is the result. */
    tex,
    srcTex,
    mips: clamp(mips === undefined ? RENDER.bloomMips : mips),
    /**
     * Weight of each up-sampled mip when it is added to the next larger one. Over 1 favours the
     * wide mips: result = D0 + w * (D1 + w * (D2 + w * D3)). Thin neon (1 to 3 px) loses most of
     * its energy in the down chain, so 1.0 gives a glow too tight to see.
     */
    upWeight: 1.7,
    /** Full-screen draws made by the last run(). */
    draws: 0,
    setMips(n) { bloom.mips = clamp(n); },

    /**
     * @param {object} sceneTex TexHandle `scene` (premultiplied alpha)
     * @param {object} emissiveTex TexHandle `g2`
     * @param {object[]} [parTex] parallax group textures
     * @param {number} [parCount] how many of them hold this frame's picture
     * @returns {object} TexHandle bloom mip 0 (288x176)
     */
    run(sceneTex, emissiveTex, parTex, parCount) {
      const gl = ctx.gl;
      const n = bloom.mips;
      const pc = parTex ? Math.min(parTex.length, parCount === undefined ? parTex.length : parCount) : 0;
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
      gl.depthMask(false);
      const prog = programs.use(BLOOM_PROGRAM);
      const u = prog.u;
      gl.uniform1i(u.uSrc, 0); gl.uniform1i(u.uG2, 1);
      gl.uniform1i(u.uPar0, 2); gl.uniform1i(u.uPar1, 3); gl.uniform1i(u.uPar2, 4);

      // Prefilter.
      srcFbo.bind();
      sceneTex.bind(0); emissiveTex.bind(1);
      (pc > 0 ? parTex[0] : sceneTex).bind(2);
      (pc > 1 ? parTex[1] : sceneTex).bind(3);
      (pc > 2 ? parTex[2] : sceneTex).bind(4);
      gl.uniform1i(u.uMode, 0);
      params[0] = pc; params[1] = PAR_THRESHOLD; params[2] = PAR_GAIN; params[3] = 0;
      gl.uniform4fv(u.uParams, params);
      drawFullscreen(ctx);

      // Down chain.
      gl.uniform1i(u.uMode, 1);
      let src = srcTex;
      for (let i = 0; i < n; i++) {
        fbo[i].bind();
        src.bind(0);
        params[0] = 1 / src.w; params[1] = 1 / src.h; params[2] = 1;
        gl.uniform4fv(u.uParams, params);
        drawFullscreen(ctx);
        src = tex[i];
      }

      // Up chain: add each smaller mip into the next larger one.
      gl.uniform1i(u.uMode, 2);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = n - 2; i >= 0; i--) {
        fbo[i].bind();
        tex[i + 1].bind(0);
        params[0] = 1 / tex[i + 1].w; params[1] = 1 / tex[i + 1].h; params[2] = bloom.upWeight;
        gl.uniform4fv(u.uParams, params);
        drawFullscreen(ctx);
      }
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);
      bloom.draws = 1 + n + Math.max(0, n - 1);
      return tex[0];
    },
  };
  return bloom;
}
