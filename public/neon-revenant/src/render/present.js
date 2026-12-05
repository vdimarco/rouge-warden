// render/present.js: pass 11, low-res picture to the backbuffer. Lane C.
//
// What it draws, back to front, per backbuffer pixel:
//   1. sky: banded haze gradient from one ramp (screen-anchored, lighter toward the bottom centre)
//   2. parallax groups par[0..2], each sharp-bilinear and shifted by its own sub-pixel fraction
//   3. `scene` (premultiplied alpha, a = 0 where the play layer is empty), shifted by camFrac
//   4. bloom, added at output resolution with plain bilinear sampling (soft glow over hard pixels)
//   5. vignette
// Outside the view rectangle the backbuffer is black (letterbox).
//
// Scale rule (presentLayout): 'fill' is the largest uniform scale that fits, except that a window
// within SNAP_ABOVE of an integer multiple uses that integer (small letterbox), and a window up
// to SNAP_BELOW short of one uses it too (small crop). At an integer scale sharp-bilinear is
// exactly nearest. 'integer' always uses the largest whole scale that fits.
//
// No allocation in draw(). Reads ctx.gl per call (context recreate safe). No GL objects of its own.

import { INTERNAL_W, INTERNAL_H, RENDER } from '../config.js';
import { drawFullscreen, FULLSCREEN_VS } from '../gl/fullscreen.js';

export const PRESENT_PROGRAM = 'present';
/** 'fill' snaps to integer n when n <= fit <= n * (1 + SNAP_ABOVE) ... */
export const SNAP_ABOVE = 0.10;
/** ... or when n * (1 - SNAP_BELOW) <= fit < n (the view is cropped by at most this fraction). */
export const SNAP_BELOW = 0.03;

/** Layout record offsets for presentLayout's out array. */
export const LAYOUT = Object.freeze({ SCALE: 0, X: 1, Y: 2, INTEGER: 3 });

/**
 * Where the 480x270 view lands on a backbuffer. Pure; no allocation.
 * @param {number} backW @param {number} backH backbuffer size, device px
 * @param {'fill'|'integer'} mode
 * @param {Float32Array|Float64Array|number[]} out [scale, offsetX, offsetY, isInteger (0|1)]; offsets are
 *        the top-left of the view on the backbuffer (y down) and are negative when the view is cropped.
 * @returns {number} scale (hot paths should read out[0] instead: a returned double is boxed by V8)
 */
export function presentLayout(backW, backH, mode, out) {
  layoutInto(backW, backH, mode, out);
  return out[LAYOUT.SCALE];
}
function layoutInto(backW, backH, mode, out) {
  const fit = Math.min(backW / INTERNAL_W, backH / INTERNAL_H);
  let scale = fit, integer = 0;
  if (mode === 'integer') {
    scale = Math.max(1, Math.floor(fit + 1e-6)); integer = 1;
  } else {
    const n = Math.round(fit);
    if (n >= 1 && ((fit >= n && fit - n <= SNAP_ABOVE * n + 1e-6) || (fit < n && n - fit <= SNAP_BELOW * n + 1e-6))) { scale = n; integer = 1; }
  }
  if (!(scale > 0)) scale = 1;
  out[LAYOUT.SCALE] = scale;
  out[LAYOUT.X] = Math.floor((backW - INTERNAL_W * scale) / 2);
  out[LAYOUT.Y] = Math.floor((backH - INTERNAL_H * scale) / 2);
  out[LAYOUT.INTEGER] = integer;
}

/**
 * GLSL shared by present and the frame graph's flatten pass: the sky behind the parallax groups.
 * q = view pixel (0..479, 0..269, y down), whole numbers. Returns the ramp level 0..3.
 * Bands are flat; the dither zone between two bands is 0.05 of a band (2 to 4 px) wide.
 */
export const SKY_GLSL = `
// ---- lane C: sky ----
int fgSkyLevel(vec2 q) {
  vec2 s = (q + 0.5) / PV_INTERNAL;
  float e = (s.x - 0.5) * 2.0;
  float g = 1.0 - 0.75 * e * e;                       // widest in the centre, a shallow curve with no kink
  float t = s.y * (0.6 + 0.4 * g) * 1.12;
  // + 0.6: level 1 starts near row 20, so the top of the sky is not one flat colour (round-2 style 5).
  float v = t * 4.0 + 0.6 + (pvBayer4(ivec2(q)) - 0.5) * 0.05;
  return int(clamp(floor(v), 0.0, 3.0));
}
vec3 fgSky(vec2 q, sampler2D rampTex, int ramp) { return pvRamp(rampTex, ramp, fgSkyLevel(q)); }
`;

export const PRESENT_FS = `
// ---- lane C: present ----
uniform sampler2D uScene;     // LINEAR, premultiplied alpha
uniform sampler2D uBloom;     // LINEAR, bloom mip 0 (covers the whole padded low-res rect)
uniform sampler2D uPar0;      // LINEAR, premultiplied alpha
uniform sampler2D uPar1;
uniform sampler2D uPar2;
uniform sampler2D uRampTex;
uniform vec2 uOffset;         // top-left of the view on the backbuffer, px, y down
uniform vec2 uParFrac[3];     // sub-pixel fraction of each parallax group
uniform vec4 uParams;         // bloom strength, vignette, parallax group count, sky ramp id (< 0: no sky)
in vec2 vUv;
out vec4 oColor;

// One LINEAR fetch that is nearest inside a texel and a 1-output-pixel ramp across its edge.
vec2 sharpUv(vec2 t, float scale) {
  vec2 tf = floor(t);
  vec2 c = t - tf - 0.5;
  vec2 region = vec2(0.5 - 0.5 / scale);
  vec2 f = (c - clamp(c, -region, region)) * scale + 0.5;
  return (tf + f) / PV_LOW;
}

void main() {
  float zoom = max(uPad.z, 0.05);
  float scale = max(uBack.z * zoom, 1.0);
  vec2 px = vec2(gl_FragCoord.x, uBack.y - gl_FragCoord.y);      // backbuffer px, y down
  vec2 v = (px - uOffset) / uBack.z;                             // view texel, continuous
  if (any(lessThan(v, vec2(0.0))) || any(greaterThanEqual(v, PV_INTERNAL))) { oColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec2 vz = (v - PV_INTERNAL * 0.5) / zoom + PV_INTERNAL * 0.5;  // camera zoom about the view centre
  vec2 base = vz + PV_PAD;

  vec2 t = base + uView.zw;                                      // low-res texel + camFrac
  vec4 s = texture(uScene, sharpUv(t, scale));
  vec3 col = vec3(0.0);
  if (s.a < 0.999) {                                             // most of a room is covered: skip 3 fetches there
    int skyRamp = int(uParams.w);
    if (skyRamp >= 0) col = fgSky(floor(vz), uRampTex, skyRamp);
    int groups = int(uParams.z);
    if (groups > 0) { vec4 p = texture(uPar0, sharpUv(base + uParFrac[0], scale)); col = col * (1.0 - p.a) + p.rgb; }
    if (groups > 1) { vec4 p = texture(uPar1, sharpUv(base + uParFrac[1], scale)); col = col * (1.0 - p.a) + p.rgb; }
    if (groups > 2) { vec4 p = texture(uPar2, sharpUv(base + uParFrac[2], scale)); col = col * (1.0 - p.a) + p.rgb; }
  }
  col = col * (1.0 - s.a) + s.rgb;

  col += texture(uBloom, t / PV_LOW).rgb * uParams.x;            // bilinear, at output resolution

  vec2 d = v / PV_INTERNAL - 0.5;
  col *= 1.0 - uParams.y * smoothstep(0.18, 0.75, dot(d, d) * 2.0);
  oColor = vec4(col, 1.0);
}
`;

export const PRESENT_UNIFORMS = Object.freeze(['uScene', 'uBloom', 'uPar0', 'uPar1', 'uPar2', 'uRampTex', 'uOffset', 'uParFrac', 'uParams']);

/** Program definition for createProgramSet. */
export function presentProgramDef() {
  return { name: PRESENT_PROGRAM, vs: [FULLSCREEN_VS], fs: ['contract', SKY_GLSL, PRESENT_FS], uniforms: PRESENT_UNIFORMS.slice(), blocks: ['Frame', 'Biome'] };
}

/**
 * @param {{gl: WebGL2RenderingContext}} ctx
 * @param {object} registry unused (present owns no GPU objects); kept for the CONTRACTS signature
 * @param {{use: (name: string) => {u: object}}} programs set that contains presentProgramDef()
 * @returns {Present}
 */
export function createPresent(ctx, registry, programs) {
  const layout = new Float64Array(4);
  const zeroFrac = new Float32Array(6);
  // Uniform scratch: computed doubles handed straight to gl.uniform*f are boxed by V8.
  const offset = new Float32Array(2), params = new Float32Array(4);
  const present = {
    /** Last layout: [scale, offsetX, offsetY, isInteger]. Filled by layout() and by draw(). */
    layoutData: layout,
    /** Bloom strength used when the Biome block's uHazeTop.a is 0. */
    bloomStrength: (RENDER.bloomStrengthMin + RENDER.bloomStrengthMax) * 0.5,
    vignette: RENDER.vignette,
    /** Ramp texture and ramp id for the sky. skyRamp < 0 draws no sky (black behind the groups). */
    rampTex: null,
    skyRamp: -1,
    /** Sub-pixel fractions of the parallax groups, x0, y0, x1, y1, x2, y2 (parallax.frac). */
    parFrac: zeroFrac,
    parCount: 0,
    /**
     * Where this frame's bloom strength is read from: strengthSrc[strengthIndex]. The frame graph
     * points it at the Biome block's uHazeTop.a. null = use bloomStrength.
     */
    strengthSrc: null,
    strengthIndex: 0,

    /** Compute the layout for a backbuffer size into layoutData. layoutData[0] is the scale for Frame uBack.z. */
    layout(backW, backH, mode) { layoutInto(backW, backH, mode || 'fill', layout); },

    /**
     * Draw to the backbuffer. The Frame block must already hold this frame's view and the scale
     * returned by layout() in uBack.z. Leaves framebuffer null, blend and depth test off, unit 0 active.
     * @param {object} view View record (backW, backH are read)
     * @param {object} sceneTex TexHandle, LINEAR, premultiplied alpha
     * @param {object} bloomTex TexHandle, LINEAR (bloom mip 0)
     * @param {object[]} parTex up to 3 TexHandles; entries past parCount are bound but not read
     * @param {'fill'|'integer'} mode
     */
    draw(view, sceneTex, bloomTex, parTex, mode) {
      const gl = ctx.gl;
      layoutInto(view.backW, view.backH, mode || 'fill', layout);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, view.backW, view.backH);
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
      gl.depthMask(false);
      const prog = programs.use(PRESENT_PROGRAM);
      const u = prog.u;
      const n = parTex ? Math.min(parTex.length, present.parCount) : 0;
      sceneTex.bind(0);
      (bloomTex || sceneTex).bind(1);
      (n > 0 ? parTex[0] : sceneTex).bind(2);
      (n > 1 ? parTex[1] : sceneTex).bind(3);
      (n > 2 ? parTex[2] : sceneTex).bind(4);
      (present.rampTex || sceneTex).bind(5);
      gl.uniform1i(u.uScene, 0); gl.uniform1i(u.uBloom, 1);
      gl.uniform1i(u.uPar0, 2); gl.uniform1i(u.uPar1, 3); gl.uniform1i(u.uPar2, 4); gl.uniform1i(u.uRampTex, 5);
      offset[0] = layout[LAYOUT.X]; offset[1] = layout[LAYOUT.Y];
      gl.uniform2fv(u.uOffset, offset);
      gl.uniform2fv(u.uParFrac, present.parFrac);
      params[0] = bloomTex ? (present.strengthSrc ? present.strengthSrc[present.strengthIndex] : present.bloomStrength) : 0;
      params[1] = present.vignette; params[2] = n; params[3] = present.rampTex ? present.skyRamp : -1;
      gl.uniform4fv(u.uParams, params);
      drawFullscreen(ctx);
      gl.activeTexture(gl.TEXTURE0);
    },
  };
  return present;
}
