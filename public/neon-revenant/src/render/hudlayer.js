// render/hudlayer.js: pass 12, the layer other lanes draw the HUD into (G18). Lane C.
//
// The HUD is drawn straight onto the backbuffer, after present, at backbuffer resolution. It is
// not camera-shifted and not pixel-doubled. This module gives HUD drawers three things:
//
//   1. The layout of the frame: where the 480x270 game view sits on the backbuffer (viewX, viewY,
//      viewW, viewH, in backbuffer px, y down) and `uiScale`, the whole-number scale HUD art
//      should use (the present scale rounded down, at least 1). Place widgets relative to the
//      view rectangle, not the backbuffer, so letterbox bars stay empty.
//   2. A projection. Coordinates are backbuffer px with the origin at the top-left and y down.
//      GLSL chunk 'hudlayer':  uniform vec4 uHudProj;  vec2 pvHudToClip(vec2 backPx);
//      hud.bindProj(program) sets uHudProj when the program lists that uniform. The same four
//      numbers are in hud.proj for drawers that build their own matrix.
//   3. Two immediate shapes for transitions and plain boxes: fill() (rounded rectangle, SDF) and
//      iris() (everything outside a circle; lane L's room-swap wipe).
//
// State inside the pass (set by begin): framebuffer null, viewport = backbuffer, depth test off,
// blend on with straight alpha: (SRC_ALPHA, ONE_MINUS_SRC_ALPHA) for rgb and (ONE,
// ONE_MINUS_SRC_ALPHA) for alpha, so the backbuffer's alpha stays 1. HUD batch records (BATCH.HUD)
// must be submitted back to front (G13).
//
// No allocation after create. Owns no GL objects. Reads ctx.gl per call.

import { INTERNAL_W, INTERNAL_H } from '../config.js';
import { defineChunk } from '../gl/shaders.js';
import { drawFullscreen, FULLSCREEN_VS } from '../gl/fullscreen.js';

export const HUD_FILL_PROGRAM = 'hudFill';

export const HUDLAYER_GLSL = `
// ---- lane C: HUD layer projection ----
uniform vec4 uHudProj;      // backbuffer px (origin top-left, y down) -> clip: xy scale, zw offset
vec2 pvHudToClip(vec2 backPx) { return backPx * uHudProj.xy + uHudProj.zw; }
`;
defineChunk('hudlayer', HUDLAYER_GLSL);

export const HUD_FILL_FS = `
// ---- lane C: HUD fill ----
uniform vec4 uRect;       // mode 0: x, y, w, h in backbuffer px (y down). mode 1: cx, cy, radius, 0
uniform vec4 uColor;      // straight alpha
uniform vec2 uShape;      // corner radius px, mode (0 rounded rect, 1 iris)
in vec2 vUv;
out vec4 oColor;
void main() {
  vec2 px = vec2(gl_FragCoord.x, uBack.y - gl_FragCoord.y);
  float d;
  if (uShape.y > 0.5) {
    d = uRect.z - length(px - uRect.xy);              // negative outside the circle: filled
  } else {
    vec2 hs = uRect.zw * 0.5;
    float r = min(uShape.x, min(hs.x, hs.y));
    vec2 q = abs(px - (uRect.xy + hs)) - (hs - r);
    d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
  if (d >= 0.0) discard;                               // hard edge: the HUD is crisp, no soft rims
  oColor = uColor;
}
`;

export const HUD_FILL_UNIFORMS = Object.freeze(['uRect', 'uColor', 'uShape']);

/** Program definition for createProgramSet. */
export function hudFillProgramDef() {
  return { name: HUD_FILL_PROGRAM, vs: [FULLSCREEN_VS], fs: ['contract', HUD_FILL_FS], uniforms: HUD_FILL_UNIFORMS.slice(), blocks: ['Frame', 'Biome'] };
}

/**
 * @param {{gl: WebGL2RenderingContext}} ctx
 * @param {{use: (name: string) => {u: object}}} programs set that contains hudFillProgramDef()
 * @returns {HudLayer}
 */
export function createHudLayer(ctx, programs) {
  const hud = {
    backW: 0, backH: 0,
    /** The game view rectangle on the backbuffer, px, y down. Negative origin = the view is cropped. */
    viewX: 0, viewY: 0, viewW: INTERNAL_W, viewH: INTERNAL_H,
    /** Present scale (may be fractional) and the whole-number scale for HUD art. */
    scale: 1, uiScale: 1,
    /** backbuffer px -> clip: clip = px * proj.xy + proj.zw. */
    proj: new Float32Array(4),
    active: false,

    /**
     * Start the HUD pass. `layout` is present.layoutData: [scale, offsetX, offsetY, isInteger].
     * @param {{backW: number, backH: number}} view
     * @param {ArrayLike<number>} layout
     */
    begin(view, layout) {
      const gl = ctx.gl;
      hud.backW = view.backW; hud.backH = view.backH;
      hud.scale = layout[0];
      hud.uiScale = Math.max(1, Math.floor(layout[0] + 1e-6));
      hud.viewX = layout[1]; hud.viewY = layout[2];
      hud.viewW = INTERNAL_W * layout[0]; hud.viewH = INTERNAL_H * layout[0];
      hud.proj[0] = 2 / view.backW; hud.proj[1] = -2 / view.backH; hud.proj[2] = -1; hud.proj[3] = 1;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, view.backW, view.backH);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      hud.active = true;
    },

    /** End the pass: blend off, unit 0 active. */
    end() {
      const gl = ctx.gl;
      gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
      gl.activeTexture(gl.TEXTURE0);
      hud.active = false;
    },

    /** Set `uHudProj` on a program that lists it (the program must be in use). */
    bindProj(program) {
      const loc = program.u.uHudProj;
      if (loc) ctx.gl.uniform4fv(loc, hud.proj);
    },

    /** Put the pass state back after a drawer changed blend or framebuffer. */
    reset() { hud.begin(hud, LAYOUT_SCRATCH(hud)); },

    /**
     * Filled rounded rectangle, backbuffer px, y down. Colour is straight alpha, 0..1.
     * Scissored to the rectangle, so the cost is its area.
     */
    fill(x, y, w, h, radius, r, g, b, a) {
      const gl = ctx.gl;
      const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
      const x1 = Math.min(hud.backW, Math.ceil(x + w)), y1 = Math.min(hud.backH, Math.ceil(y + h));
      if (x1 <= x0 || y1 <= y0) return;
      const prog = programs.use(HUD_FILL_PROGRAM);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x0, hud.backH - y1, x1 - x0, y1 - y0);
      gl.uniform4f(prog.u.uRect, x, y, w, h);
      gl.uniform4f(prog.u.uColor, r, g, b, a);
      gl.uniform2f(prog.u.uShape, radius, 0);
      drawFullscreen(ctx);
      gl.disable(gl.SCISSOR_TEST);
    },

    /** Fill everything outside the circle (cx, cy, radius), backbuffer px. radius <= 0 fills the screen. */
    iris(cx, cy, radius, r, g, b, a) {
      const gl = ctx.gl;
      const prog = programs.use(HUD_FILL_PROGRAM);
      gl.uniform4f(prog.u.uRect, cx, cy, Math.max(radius, 0), 0);
      gl.uniform4f(prog.u.uColor, r, g, b, a);
      gl.uniform2f(prog.u.uShape, 0, 1);
      drawFullscreen(ctx);
    },

    /** View px (0..480, 0..270, y down) -> backbuffer px. For widgets pinned to world things. */
    viewToBackX(vx) { return hud.viewX + vx * hud.scale; },
    viewToBackY(vy) { return hud.viewY + vy * hud.scale; },
  };
  const scratch = new Float32Array(4);
  function LAYOUT_SCRATCH(h) { scratch[0] = h.scale; scratch[1] = h.viewX; scratch[2] = h.viewY; scratch[3] = 0; return scratch; }
  return hud;
}
