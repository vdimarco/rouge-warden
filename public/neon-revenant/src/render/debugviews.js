// render/debugviews.js: debug views and the frame graph's small full-screen jobs. Lane C.
//
// One program, `fgUtil`, switched by uMode, so lane C spends one slot of the 24-program budget on
// all of this:
//   0  composite stand-in  (frame graph uses it when lane D's composite stage is not plugged in)
//   1  coverage            (alpha = 1 on drawn pixels and outline pixels, rgb and alpha 0 elsewhere)
//   2  debug view          (one of contracts.DEBUG_VIEWS, decoded to colour)
//   3  copy                (any texture stretched over the target; harness read-back)
//   4  flatten             (sky + parallax groups + scene at 1:1; harness read-back of "the picture")
//   5  void                (the biome void colour; the frame graph subtracts it from alpha-0 pixels)
//
// Empty rule: the frame graph clears g1 to (0, 0, 0, 0). No packed normal has r and g both under
// 0.02 (that would be the non-unit vector (-1, -1)), so `g1.r < 0.02 && g1.g < 0.02` means "no
// drawer wrote this pixel". The chunk 'fg.empty' gives other lanes the same test: fgEmpty(g1).
//
// Debug views (index = position in contracts.DEBUG_VIEWS):
//   lit       no debug pass                      ramp      ramp id at level 4
//   shade     base shade as grey (0 = mid)       normal    n.xy * 0.5 + 0.5, n.z
//   height    g1.b as grey                       flags     r occluder, g outline (+0.4 recv shadow), b unlit (+0.5 wet)
//   emissive  g2.rgb * strength                  sdf       distance bands, warm inside, cool outside
//   atlas     shadow atlas stretched, r / 128    direct    `light` target, l / (1 + l)
//   gi        `gi` target rgb                    ids       hashed colour per packed entity id
//   collision occluder flag in white over the dimmed ramp view (the tile map itself is lane F's)

import { DEBUG_VIEWS } from '../contracts.js';
import { defineChunk } from '../gl/shaders.js';
import { drawFullscreen, FULLSCREEN_VS } from '../gl/fullscreen.js';
import { SKY_GLSL } from './present.js';

export const UTIL_PROGRAM = 'fgUtil';
export const UTIL_MODE = Object.freeze({ COMPOSITE: 0, COVERAGE: 1, DEBUG: 2, COPY: 3, FLATTEN: 4, VOID: 5 });

export const EMPTY_GLSL = `
// ---- lane C: empty test ----
// True where no G-buffer drawer wrote (the frame graph clears g1 to zero).
bool fgEmpty(vec4 g1) { return g1.r < 0.02 && g1.g < 0.02; }
`;
defineChunk('fg.empty', EMPTY_GLSL);

export const UTIL_FS = `
// ---- lane C: frame graph utility passes ----
uniform sampler2D uG0;
uniform sampler2D uG1;
uniform sampler2D uG2;
uniform sampler2D uRampTex;
uniform sampler2D uSrc;
uniform sampler2D uPar0;
uniform sampler2D uPar1;
uniform sampler2D uPar2;
uniform int uMode;
uniform ivec4 uParams;     // mode 2: debug view index. mode 4: parallax group count, sky ramp id (< 0 none)
in vec2 vUv;
out vec4 oColor;

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (uMode == 3) { oColor = texture(uSrc, vUv); return; }
  if (uMode == 5) { oColor = vec4(uVoid.rgb, 0.0); return; }
  if (uMode == 4) {
    vec3 col = vec3(0.0);
    int sky = uParams.y, n = uParams.x;
    if (sky >= 0) col = fgSky(vec2(p) - PV_PAD, uRampTex, sky);
    if (n > 0) { vec4 a = texelFetch(uPar0, p, 0); col = col * (1.0 - a.a) + a.rgb; }
    if (n > 1) { vec4 a = texelFetch(uPar1, p, 0); col = col * (1.0 - a.a) + a.rgb; }
    if (n > 2) { vec4 a = texelFetch(uPar2, p, 0); col = col * (1.0 - a.a) + a.rgb; }
    if (uParams.z == 0) { vec4 s = texelFetch(uSrc, p, 0); col = col * (1.0 - s.a) + s.rgb; }   // z = 1: leave the scene out
    oColor = vec4(col, 1.0);
    return;
  }
  vec4 g0 = texelFetch(uG0, p, 0);
  vec4 g1 = texelFetch(uG1, p, 0);
  bool empty = fgEmpty(g1);

  if (uMode == 1) {
    // Drawn with blend (ZERO, SRC_ALPHA) for rgb and (ONE, ZERO) for alpha: rgb is kept where
    // cov = 1 and zeroed where cov = 0, alpha becomes cov.
    float cov = empty ? 0.0 : 1.0;
    if (empty) {
      for (int i = 0; i < 4; i++) {
        ivec2 q = p + ivec2(i == 0 ? -1 : (i == 1 ? 1 : 0), i == 2 ? -1 : (i == 3 ? 1 : 0));
        vec4 n1 = texelFetch(uG1, q, 0);
        if (!fgEmpty(n1) && pvHasFlag(n1, GF_OUTLINE) && pvEntityId(texelFetch(uG0, q, 0)) != 0) cov = 1.0;
      }
    }
    oColor = vec4(0.0, 0.0, 0.0, cov);
    return;
  }

  vec4 g2 = texelFetch(uG2, p, 0);
  int ramp = pvRampId(g0);
  int shade = pvShade(g0);
  vec3 n = pvNormal(g1);

  if (uMode == 0) {
    // Stand-in for lane D: ambient plus one fixed key from the upper left, quantized by the contract.
    if (empty) { oColor = vec4(0.0); return; }
    float amb = uAmbient.a > 0.0 ? uAmbient.a : 0.3;
    float light = amb + 0.9 * max(dot(n, normalize(vec3(-0.35, 0.55, 0.75))), 0.0);
    int level = pvLightLevel(light, pvWorldPx(gl_FragCoord.xy), pvDither(g0), shade);
    if (pvEntityId(g0) != 0) level = pvEntityFloor(level);
    if (pvHasFlag(g1, GF_UNLIT)) level = clamp(5 + shade, 0, PV_BANDS - 1);
    vec3 col = pvRamp(uRampTex, ramp, level);
    col = mix(col, g2.rgb, clamp(g2.a * PV_EMISSIVE_MAX, 0.0, 1.0));
    oColor = vec4(col, 1.0);
    return;
  }

  // uMode == 2: debug views.
  int view = uParams.x;
  vec2 uv = gl_FragCoord.xy / PV_LOW;
  vec3 col = vec3(0.0);
  if (view == 7) {                                   // sdf
    float d = texture(uSrc, uv).z;
    float v = fract(abs(d) / 16.0);
    col = d < 0.0 ? vec3(0.9, 0.5, 0.2) * (0.4 + 0.6 * v) : vec3(0.2, 0.5, 0.9) * (0.25 + 0.75 * v);
  } else if (view == 8) {                            // atlas
    col = vec3(texture(uSrc, uv).r / 128.0);
  } else if (view == 9) {                            // direct
    vec3 c = max(texture(uSrc, uv).rgb, 0.0);
    col = c / (1.0 + c);
  } else if (view == 10) {                           // gi
    col = texture(uSrc, uv).rgb;
  } else if (!empty) {
    if (view == 1) col = pvRamp(uRampTex, ramp, 4);
    else if (view == 2) col = vec3(clamp(float(shade + 4) / 8.0, 0.0, 1.0));
    else if (view == 3) col = vec3(n.xy * 0.5 + 0.5, n.z);
    else if (view == 4) col = vec3(g1.b);
    else if (view == 5) {
      int f = pvFlags(g1);
      col = vec3((f & GF_OCCLUDER) != 0 ? 1.0 : 0.0,
                 ((f & GF_OUTLINE) != 0 ? 0.6 : 0.0) + ((f & GF_RECV_SHADOW) != 0 ? 0.4 : 0.0),
                 ((f & GF_UNLIT) != 0 ? 0.5 : 0.0) + ((f & GF_WET) != 0 ? 0.5 : 0.0)) * 0.9 + 0.1;
    }
    else if (view == 6) col = g2.rgb * clamp(g2.a * PV_EMISSIVE_MAX, 0.0, 1.0);
    else if (view == 11) {
      int id = pvEntityId(g0);
      col = id == 0 ? vec3(0.08) : vec3(pvRand2(ivec2(id, 1)), pvRand2(ivec2(id, 2)), pvRand2(ivec2(id, 3))) * 0.7 + 0.3;
    }
    else if (view == 12) col = pvHasFlag(g1, GF_OCCLUDER) ? vec3(1.0) : pvRamp(uRampTex, ramp, 4) * 0.5;
    else col = pvRamp(uRampTex, ramp, clamp(4 + shade, 0, PV_BANDS - 1));
  }
  oColor = vec4(col, 1.0);
}
`;

export const UTIL_UNIFORMS = Object.freeze(['uG0', 'uG1', 'uG2', 'uRampTex', 'uSrc', 'uPar0', 'uPar1', 'uPar2', 'uMode', 'uParams']);

/** Program definition for createProgramSet. */
export function utilProgramDef() {
  return { name: UTIL_PROGRAM, vs: [FULLSCREEN_VS], fs: ['contract', 'fg.empty', SKY_GLSL, UTIL_FS], uniforms: UTIL_UNIFORMS.slice(), blocks: ['Frame', 'Biome'] };
}

/** Which target a debug view samples through uSrc, by view name. */
export const DEBUG_SOURCE = Object.freeze({ sdf: 'sdf', atlas: 'atlas', direct: 'light', gi: 'gi' });

// The CONTRACTS signature is a free function, so the current view lives at module level. It is a
// single integer: 0 = off, otherwise index into DEBUG_VIEWS + 1 (the value of Frame uDebug.x).
let currentView = 0;

/**
 * Select a debug view for every frame graph. null or 'lit' = the lit picture.
 * @param {'lit'|'ramp'|'shade'|'normal'|'height'|'flags'|'emissive'|'sdf'|'atlas'|'direct'|'gi'|'ids'|'collision'|null} name
 */
export function setDebugView(name) {
  if (name === null || name === undefined) { currentView = 0; return; }
  const i = DEBUG_VIEWS.indexOf(name);
  if (i < 0) throw new Error(`setDebugView: unknown view "${name}" (have ${DEBUG_VIEWS.join(', ')})`);
  currentView = i + 1;
}
/** Value for Frame uDebug.x: 0 off, else DEBUG_VIEWS index + 1. */
export function debugViewId() { return currentView; }
/** Name of the current view ('lit' when off). */
export function debugViewName() { return currentView ? DEBUG_VIEWS[currentView - 1] : 'lit'; }
/** True when a view other than the lit picture is selected. */
export function debugViewActive() { return currentView > 1; }

/**
 * The utility passes. Every method draws one full-screen triangle into the framebuffer that is
 * bound when it is called, and leaves unit 0 active. No allocation.
 * @param {{gl: WebGL2RenderingContext}} ctx
 * @param {object} registry unused; kept for a uniform create signature
 * @param {{use: (name: string) => {u: object}}} programs set that contains utilProgramDef()
 */
export function createDebugViews(ctx, registry, programs) {
  function begin(t, rampTex, src, mode, a, b, c) {
    const gl = ctx.gl;
    const prog = programs.use(UTIL_PROGRAM);
    const u = prog.u;
    const any = t.g0;
    t.g0.bind(0); t.g1.bind(1); t.g2.bind(2);
    (rampTex || any).bind(3);
    (src || any).bind(4);
    (t.par[0] || any).bind(5); (t.par[1] || any).bind(6); (t.par[2] || any).bind(7);
    gl.uniform1i(u.uG0, 0); gl.uniform1i(u.uG1, 1); gl.uniform1i(u.uG2, 2); gl.uniform1i(u.uRampTex, 3);
    gl.uniform1i(u.uSrc, 4); gl.uniform1i(u.uPar0, 5); gl.uniform1i(u.uPar1, 6); gl.uniform1i(u.uPar2, 7);
    gl.uniform1i(u.uMode, mode);
    gl.uniform4i(u.uParams, a, b, c || 0, 0);
  }
  function end() {
    drawFullscreen(ctx);
    ctx.gl.activeTexture(ctx.gl.TEXTURE0);
  }
  return {
    /** Stand-in composite: writes premultiplied colour, alpha 0 on empty pixels. */
    composite(t, rampTex) { begin(t, rampTex, null, UTIL_MODE.COMPOSITE, 0, 0); end(); },
    /** Make `scene` premultiplied: keep drawn and outline pixels, zero the rest. Sets and restores blend. */
    coverage(t) {
      const gl = ctx.gl;
      begin(t, null, null, UTIL_MODE.COVERAGE, 0, 0);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ZERO, gl.SRC_ALPHA, gl.ONE, gl.ZERO);
      end();
      gl.disable(gl.BLEND);
    },
    /**
     * For a composite that writes straight colour with alpha 0 on empty pixels and "void colour +
     * glow" in their rgb (lane D): take the void colour back out of the alpha-0 pixels, so present
     * adds only the glow over the city. dst.rgb -= void * (1 - dst.a); alpha is untouched.
     */
    subtractVoid(t) {
      const gl = ctx.gl;
      begin(t, null, null, UTIL_MODE.VOID, 0, 0);
      gl.enable(gl.BLEND);
      gl.blendEquationSeparate(gl.FUNC_REVERSE_SUBTRACT, gl.FUNC_ADD);
      gl.blendFuncSeparate(gl.ONE_MINUS_DST_ALPHA, gl.ONE, gl.ZERO, gl.ONE);
      end();
      gl.blendEquation(gl.FUNC_ADD);
      gl.disable(gl.BLEND);
    },
    /** Decode debug view `id` (DEBUG_VIEWS index + 1; ids 0 and 1 draw the ramp-and-shade view). */
    view(t, rampTex, id) {
      const name = id > 0 ? DEBUG_VIEWS[id - 1] : 'lit';
      const srcName = DEBUG_SOURCE[name];
      begin(t, rampTex, srcName ? t[srcName] : null, UTIL_MODE.DEBUG, id - 1, 0);
      end();
    },
    /** Decode one float lighting target by the view that shows it ('sdf' | 'atlas' | 'direct' | 'gi'). */
    decode(t, viewName, src) { begin(t, null, src, UTIL_MODE.DEBUG, DEBUG_VIEWS.indexOf(viewName), 0); end(); },
    /** Stretch `src` over the bound target. */
    copy(t, src) { begin(t, null, src, UTIL_MODE.COPY, 0, 0); end(); },
    /** Sky + `parCount` parallax groups + `scene` (premultiplied; null = leave it out), 1:1. skyRamp < 0 = no sky. */
    flatten(t, rampTex, scene, parCount, skyRamp) { begin(t, rampTex, scene, UTIL_MODE.FLATTEN, parCount, rampTex ? skyRamp : -1, scene ? 0 : 1); end(); },
  };
}
