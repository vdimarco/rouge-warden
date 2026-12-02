// render/light/direct.js: direct lights. Lane D.
// Spec: SYNTHESIS 1.4 items 3 and 6, G9.
//
// One instanced draw: one quad per visible light (gl_InstanceID = light index, corners from
// gl_VertexID, no vertex buffer). The quad is the light's bounding square, so the rasterizer
// clips each light to its own area (the "scissor"). Additive blend into two RGBA16F targets:
//   light    rgb = sum of colour * intensity * falloff * N.L * visibility
//   fogLight rgb = sum of colour * intensity * falloff * visibility   (no normal term; LIGHT_FLAG.FOG only)
// Both are linear, unbounded, 576x352, texel = world pixel (CONTRACTS 2.4).
//
// Visibility: `taps` samples (quality.shadowTaps, 5 or 3) along the light's atlas row, spread over
// the angle its source radius subtends at the receiver. Occluder pixels compare at their JFA seed
// point (the nearest surface pixel) and take exp(sd / PENETRATION), so wall faces light up about
// 4 px deep without acne. Pixels without GF_RECV_SHADOW are never shadowed.
// Not built: LIGHT_FLAG.LINE and LIGHT_FLAG.NO_ENTITY (they are ignored), and the half-scale RGBA8
// light buffer of quality 'low'.
// State left behind: blend off, depth test off, framebuffer = light targets.

import { LOW_W, LOW_H, LIGHTING } from '../../config.js';
import { LIGHT_FLAG } from '../../contracts.js';

const f = (n) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

const DIRECT_VS = `
// ---- direct: one quad per light ----
uniform sampler2D uLightTex;
flat out int vLight;
void main() {
  vec4 l0 = texelFetch(uLightTex, ivec2(gl_InstanceID, 0), 0);
  vec2 c = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2.0 - 1.0;
  vLight = gl_InstanceID;
  gl_Position = vec4(pvWorldToClip(l0.xy + c * (l0.z + 1.0)), 0.0, 1.0);
}
`;

const DIRECT_FS = `
// ---- direct: falloff, N.L, soft atlas visibility ----
uniform sampler2D uG1;
uniform sampler2D uSdf;
uniform sampler2D uAtlas;
uniform sampler2D uLightTex;
uniform int uTaps;
flat in int vLight;
const float WRAP = 0.45;
const float WALL_SLOPE = 1.4;
const float CONE_APEX = 8.0;
const float CONE_SOFT = 0.3;
layout(location = 0) out vec4 oLight;
layout(location = 1) out vec4 oFog;

// d = receiver - light (world px, y down). 0 = shadowed, 1 = lit.
float visibility(vec2 d, float v, float src) {
  float dq = length(d);
  // atan(0, 0) is undefined in GLSL (NaN on some drivers); a light on a pixel centre reads u = 0.
  float u = dq > 1e-4 ? atan(d.y, d.x) * (1.0 / PV_TAU) : 0.0;
  // Angle the source subtends, seen from the receiver; spread the taps across it.
  float spread = min(src / max(dq, src), 0.5) * (1.0 / PV_TAU);
  float sum = 0.0;
  for (int k = 0; k < 5; k++) {
    if (k >= uTaps) break;
    float o = uTaps > 1 ? (float(k) / float(uTaps - 1) - 0.5) : 0.0;
    float h = texture(uAtlas, vec2(u + o * spread, v)).r;
    sum += clamp(h - dq + ${f(LIGHTING.shadowBias)} + 0.5, 0.0, 1.0);
  }
  return sum / float(uTaps);
}

void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 l0 = texelFetch(uLightTex, ivec2(vLight, 0), 0);
  vec2 wp = pvWorld(gl_FragCoord.xy);
  vec2 d = wp - l0.xy;
  float R = l0.z;
  float x2 = dot(d, d) / (R * R);
  if (x2 >= 1.0) discard;
  vec4 l1 = texelFetch(uLightTex, ivec2(vLight, 1), 0);
  vec4 l2 = texelFetch(uLightTex, ivec2(vLight, 2), 0);
  int lf = int(texelFetch(uLightTex, ivec2(vLight, 3), 0).x + 0.5);
  // Wall light: a flat core of about 30% of the radius, then a smooth fade over the rest, so a pool
  // ends in two or three ramp steps and never in a disc rim (round-2 style review 2e).
  float fall = clamp((1.0 - sqrt(x2)) * WALL_SLOPE, 0.0, 1.0);
  fall = fall * fall * (3.0 - 2.0 * fall);
  // Haze light has no flat core: brightest at the fixture, gone at the radius (review 2c).
  float fogFall = (1.0 - x2) * (1.0 - x2);

  float cone = 1.0;
  if ((lf & ${LIGHT_FLAG.CONE}) != 0) {
    // The apex sits CONE_APEX px behind the fixture, so the beam is already a fixture wide where it
    // leaves the lamp (a strip light is a line, not a point), and the edge fades over a wide angle.
    vec2 dv = d + l2.yz * CONE_APEX;
    float c = dot(dv, l2.yz) / max(length(dv), 1e-3);
    // A wide cone fades over CONE_SOFT; a narrow one (hanging lamps) keeps a hard edge.
    cone = smoothstep(l2.w - 0.03, l2.w + min(CONE_SOFT, (1.0 - l2.w) * 0.55), c);
    if (cone <= 0.0) discard;
  }

  vec4 g1 = texelFetch(uG1, ip, 0);
  vec4 s = texelFetch(uSdf, ip, 0);
  int gf = pvFlags(g1);
  bool occ = s.a > 0.5;

  float visP = 1.0, visS = 1.0;
  if ((lf & ${LIGHT_FLAG.SHADOW}) != 0) {
    float v = (float(vLight) + 0.5) * (1.0 / ${f(LIGHTING.atlasH)});
    visP = visibility(d, v, l2.x);
    visS = occ ? visibility(s.xy + uOrigin.xy - l0.xy, v, l2.x) : visP;
  }
  if (occ) visS *= exp(min(s.b + 0.5, 0.0) * (1.0 / ${f(LIGHTING.penetration)}));
  if ((gf & GF_RECV_SHADOW) == 0) visS = 1.0;

  // World y is down, normals are y up.
  vec3 n = pvNormal(g1);
  vec3 toL = normalize(vec3(-d.x, d.y, max(l0.w - pvHeightPx(g1), 1.0)));
  // Wrapped diffuse: flat walls far from the light keep a share, faces turned away go dark.
  float ndl = max((dot(n, toL) + WRAP) / (1.0 + WRAP), 0.0);

  vec3 c = l1.rgb * (l1.a * fall * cone);
  oLight = vec4(c * (ndl * visS), 0.0);
  oFog = (lf & ${LIGHT_FLAG.FOG}) != 0 ? vec4(l1.rgb * (l1.a * fogFall * cone * visP), 0.0) : vec4(0.0);
}
`;

/** Program definitions for createProgramSet. */
export function directProgramDefs() {
  return [{ name: 'directLight', vs: ['contract', DIRECT_VS], fs: ['contract', DIRECT_FS], uniforms: ['uG1', 'uSdf', 'uAtlas', 'uLightTex', 'uTaps'], blocks: ['Frame'] }];
}

const ZERO = new Float32Array(4);

/**
 * @param {import('../../gl/context.js').GLContext} ctx
 * @param {object} registry
 * @param {object} programs program set that contains directProgramDefs()
 * @returns {Direct}
 */
export function createDirect(ctx, registry, programs) {
  if (!ctx.caps.float) throw new Error('direct: needs EXT_color_buffer_float (the RGBA8 half-scale path is not built)');
  const spec = { w: LOW_W, h: LOW_H, format: 'RGBA16F', filter: 'nearest', wrap: 'clamp' };
  const light = registry.texture2D('light', spec);
  const fogLight = registry.texture2D('fogLight', { w: LOW_W, h: LOW_H, format: 'RGBA16F', filter: 'linear', wrap: 'clamp' });
  const fbo = registry.fbo('light', { color: [light, fogLight] });
  const vao = registry.vao('light.quad', () => {});
  const direct = {
    light, fogLight, fbo,
    /** Shadow taps per light (quality.shadowTaps): 5 or 3. */
    taps: LIGHTING.shadowTapsHigh,
    /** Draw calls issued by the last run() (0 or 1), for the integrator's draw counter. */
    draws: 0,
    /**
     * Clear both targets and accumulate `count` lights.
     * @param {object} g1 @param {object} sdf @param {object} atlas @param {object} lightTex TexHandles
     * @param {number} count visible lights
     */
    run(g1, sdf, atlas, lightTex, count) {
      const gl = ctx.gl;
      gl.disable(gl.DEPTH_TEST);
      fbo.bind();
      gl.disable(gl.BLEND);
      gl.clearBufferfv(gl.COLOR, 0, ZERO);
      gl.clearBufferfv(gl.COLOR, 1, ZERO);
      direct.draws = count > 0 ? 1 : 0;
      if (count <= 0) return;
      const prog = programs.use('directLight');
      g1.bind(0); sdf.bind(1); atlas.bind(2); lightTex.bind(3);
      gl.uniform1i(prog.u.uG1, 0); gl.uniform1i(prog.u.uSdf, 1); gl.uniform1i(prog.u.uAtlas, 2); gl.uniform1i(prog.u.uLightTex, 3);
      gl.uniform1i(prog.u.uTaps, direct.taps > 5 ? 5 : direct.taps < 1 ? 1 : direct.taps);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(vao.obj);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
    },
  };
  return direct;
}
