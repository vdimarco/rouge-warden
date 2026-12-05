// render/light/shadowatlas.js: the 1024x64 polar shadow atlas. Lane D.
// Spec: SYNTHESIS 1.4 item 3, G9.
//
// Row = visible light index (the column of the light data texture). Column x holds the distance
// in px from the light to the first occluder along angle (x + 0.5) * TAU / 1024, measured the way
// atan(dy, dx) measures it with world y down. A clear ray stores the light radius.
// Format R16F, LINEAR, REPEAT in x. Readers sample at the row centre v = (row + 0.5) / 64 (G9).
//
// One draw fills every used row (the viewport is 1024 x count). Each texel sphere-traces the SDF,
// at most `steps` steps (quality.shadowSteps, cap 32).
// G9 rules built in:
//   - a light whose centre is outside the padded rect starts each ray where it enters the rect;
//     a ray that never enters is clear; a ray that leaves the rect is clear from there on.
//   - a light that starts inside an occluder (a lamp housing) walks out of it first, for at most
//     its source radius + 4 px.
// State left behind: blend off, depth test off, framebuffer = atlas, viewport 1024 x count.

import { LIGHTING } from '../../config.js';
import { FULLSCREEN_VS, drawFullscreen } from '../../gl/fullscreen.js';

export const ATLAS_MAX_STEPS = 32;

const ATLAS_FS = `
// ---- shadow atlas: one sphere-traced ray per texel ----
uniform sampler2D uSdf;        // LINEAR; b = signed distance px
uniform sampler2D uLightTex;   // 64x4 RGBA32F, texelFetch
uniform int uSteps;
out vec4 o;
void main() {
  int row = int(gl_FragCoord.y);
  vec4 l0 = texelFetch(uLightTex, ivec2(row, 0), 0);
  vec4 l2 = texelFetch(uLightTex, ivec2(row, 2), 0);
  float ang = (floor(gl_FragCoord.x) + 0.5) * (PV_TAU / ${LIGHTING.atlasW}.0);
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 L = pvWorldToLow(l0.xy);
  float R = l0.z;
  vec2 lo = vec2(0.5), hi = PV_LOW - 0.5;
  float t = 0.0;
  if (any(lessThan(L, lo)) || any(greaterThan(L, hi))) {
    // G9: start where the ray enters the padded rect; the part outside is clear.
    vec2 inv = 1.0 / (dir + vec2(equal(dir, vec2(0.0))) * 1e-6);
    vec2 a = (lo - L) * inv, b = (hi - L) * inv;
    float tn = max(min(a.x, b.x), min(a.y, b.y));
    float tf = min(max(a.x, b.x), max(a.y, b.y));
    if (tf < max(tn, 0.0) || tn >= R) { o = vec4(R, 0.0, 0.0, 1.0); return; }
    t = max(tn, 0.0) + 0.01;
  }
  float hit = R;
  float skipEnd = t + l2.x + 4.0;
  bool inside = true, done = false;
  float last = 100.0;
  for (int i = 0; i < ${ATLAS_MAX_STEPS}; i++) {
    if (i >= uSteps) break;
    if (t >= R) { done = true; break; }
    vec2 p = L + dir * t;
    if (any(lessThan(p, lo)) || any(greaterThan(p, hi))) { done = true; break; }
    float sd = texture(uSdf, p * uOrigin.zw).b;
    if (sd < 0.5) {
      if (inside && t < skipEnd) { t += 1.0; continue; }
      hit = t; done = true; break;
    }
    inside = false;
    last = sd;
    t += max(sd - 0.25, 0.75);
  }
  // Out of steps while skimming a surface: call it a hit here, so grazing rays do not leak.
  if (!done && last < 2.0) hit = t;
  o = vec4(min(hit, R), 0.0, 0.0, 1.0);
}
`;

/** Program definitions for createProgramSet. */
export function shadowAtlasProgramDefs() {
  return [{ name: 'shadowAtlas', vs: [FULLSCREEN_VS], fs: ['contract', ATLAS_FS], uniforms: ['uSdf', 'uLightTex', 'uSteps'], blocks: ['Frame'] }];
}

/**
 * @param {import('../../gl/context.js').GLContext} ctx
 * @param {object} registry
 * @param {object} programs program set that contains shadowAtlasProgramDefs()
 * @returns {ShadowAtlas}
 */
export function createShadowAtlas(ctx, registry, programs) {
  if (!ctx.caps.float) throw new Error('shadowatlas: needs EXT_color_buffer_float (the RGBA8 packed path is not built)');
  const atlas = registry.texture2D('atlas', { w: LIGHTING.atlasW, h: LIGHTING.atlasH, format: 'R16F', filter: 'linear', wrap: 'repeatX' });
  const fbo = registry.fbo('atlas', { color: [atlas] });
  return {
    /** Result texture (TexHandle). */
    atlas,
    fbo,
    /**
     * Fill rows 0..count-1. Returns the atlas TexHandle.
     * @param {object} sdf TexHandle from occluder.build @param {object} lightTex TexHandle from lights.createTexture
     * @param {number} count visible lights @param {number} steps quality.shadowSteps
     */
    fill(sdf, lightTex, count, steps) {
      const gl = ctx.gl;
      if (count <= 0) return atlas;
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      const prog = programs.use('shadowAtlas');
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.obj);
      gl.viewport(0, 0, LIGHTING.atlasW, count < LIGHTING.atlasH ? count : LIGHTING.atlasH);
      sdf.bind(0); lightTex.bind(1);
      gl.uniform1i(prog.u.uSdf, 0); gl.uniform1i(prog.u.uLightTex, 1);
      gl.uniform1i(prog.u.uSteps, steps < ATLAS_MAX_STEPS ? steps : ATLAS_MAX_STEPS);
      drawFullscreen(ctx);
      return atlas;
    },
  };
}
