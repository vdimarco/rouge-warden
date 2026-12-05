// ui/draw.js: the HUD primitive layer. Lane O. Spec: SYNTHESIS G18, CONTRACTS "Lane O: UI".
//
// Everything the HUD and the menus draw is one instanced draw of the batcher's BATCH.HUD region
// with the program 'ui' (uiProgramDefs()). Records are submitted back to front (G13) and drawn
// on the backbuffer at backbuffer resolution, between hudLayer.begin() and hudLayer.end().
//
// Record layout (contracts.INST byte offsets), coordinates in backbuffer px, origin top-left, y down:
//   PIVOT_X, PIVOT_Y   top-left corner
//   PARAM2, PARAM3     width, height in px
//   PARAM0, PARAM1     colour: r | g << 8,  b | a << 8   (straight alpha, 0..255)
//   KIND               INST_KIND.HUD_RECT | HUD_GLYPH | HUD_RING | HUD_ICON
//   AXIS_X, AXIS_Y, SCALE_Y   three floats, per kind:
//     HUD_RECT   corner radius px, border px (0 = filled, > 0 = only a ring of that width),
//                segment pitch px (0 = none; RESERVED byte = gap px at the end of each segment)
//     HUD_RING   ring thickness px, fraction 0..1 drawn clockwise from 12 o'clock, unused
//     HUD_GLYPH, HUD_ICON   atlas origin x, y in texels, px per texel. The texel colour is
//                multiplied by the record colour (glyph ink is white, its outline near black).
// One more rule, for dev/profiler.js: a HUD_RECT with alpha 0 and a RAMP byte is a plain
// rectangle in that ramp's colour (uRampCol, filled by ui.setPalette).
//
// No allocation after create. Owns no GL objects (the atlas belongs to the font).

import { INST, INST_KIND, BATCH } from '../contracts.js';
import { HUDLAYER_GLSL } from '../render/hudlayer.js';

export const UI_PROGRAM = 'ui';
export const UI_RAMPS = 32;

const K = INST_KIND;

export const UI_VS = `
// ---- lane O: ui vertex ----
layout(location=0) in vec2  aCorner;
layout(location=1) in vec2  aPivot;
layout(location=2) in vec2  aAxisX;
layout(location=3) in vec2  aScaleDepth;
layout(location=4) in uvec4 aParam;
layout(location=5) in uvec4 aMat;
layout(location=6) in uvec4 aMeta;
flat out vec4 vCol;
flat out vec4 vF;        // f0, f1, f2, gap px
flat out vec2 vSize;
flat out ivec2 vKind;    // kind, ramp
out vec2 vLocal;
void main() {
  vSize = vec2(aParam.zw);
  vLocal = aCorner * vSize;
  vCol = vec4(float(aParam.x & 255u), float(aParam.x >> 8u), float(aParam.y & 255u), float(aParam.y >> 8u)) / 255.0;
  vF = vec4(aAxisX, aScaleDepth.x, float(aMeta.w));
  vKind = ivec2(int(aMeta.x), int(aMat.x));
  gl_Position = vec4(pvHudToClip(aPivot + vLocal), 0.0, 1.0);
}
`;

export const UI_FS = `
// ---- lane O: ui fragment ----
uniform sampler2D uAtlas;
uniform vec3 uRampCol[${UI_RAMPS}];
flat in vec4 vCol;
flat in vec4 vF;
flat in vec2 vSize;
flat in ivec2 vKind;
in vec2 vLocal;
out vec4 oColor;
void main() {
  int kind = vKind.x;
  vec4 col = vCol;
  vec2 hs = vSize * 0.5;
  if (kind == ${K.HUD_RECT}) {
    if (vCol.a <= 0.0) {
      if (vKind.y == 0) discard;
      oColor = vec4(uRampCol[min(vKind.y, ${UI_RAMPS - 1})], 1.0);
      return;
    }
    float r = min(vF.x, min(hs.x, hs.y));
    vec2 q = abs(vLocal - hs) - (hs - r);
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
    if (d >= 0.0) discard;
    if (vF.y > 0.0 && d < -vF.y) discard;
    if (vF.z > 0.0 && mod(vLocal.x, vF.z) >= vF.z - vF.w) discard;
  } else if (kind == ${K.HUD_RING}) {
    vec2 p = vLocal - hs;
    float rad = length(p), R = min(hs.x, hs.y);
    if (rad >= R || rad < R - vF.x) discard;
    float t = atan(p.x, -p.y) / 6.28318530718;
    if (t < 0.0) t += 1.0;
    if (t >= vF.y) discard;
  } else {
    ivec2 t = ivec2(vF.xy) + ivec2(floor(vLocal / max(vF.z, 1.0)));
    vec4 tx = texelFetch(uAtlas, t, 0);
    if (tx.a < 0.5) discard;
    col = vec4(tx.rgb * vCol.rgb, vCol.a);
  }
  oColor = col;
}
`;

/** Program definitions for createProgramSet. */
export function uiProgramDefs() {
  return [{ name: UI_PROGRAM, vs: [HUDLAYER_GLSL, UI_VS], fs: [UI_FS], uniforms: ['uHudProj', 'uAtlas', 'uRampCol'] }];
}

/**
 * Write one HUD record. Shared by the font and the shapes. Returns the byte offset or -1 when
 * the HUD region is full (the batcher counts the drop).
 * @param {object} batcher @param {number} kind INST_KIND.HUD_*
 * @param {number} rgb 0xRRGGBB @param {number} alpha 0..1
 */
export function pushHud(batcher, kind, x, y, w, h, rgb, alpha, f0, f1, f2, gap) {
  if (w <= 0 || h <= 0) return -1;
  const o = batcher.push(BATCH.HUD);
  if (o < 0) return -1;
  const f32 = batcher.f32, u16 = batcher.u16, u8 = batcher.u8;
  f32[(o + INST.PIVOT_X) >> 2] = x; f32[(o + INST.PIVOT_Y) >> 2] = y;
  f32[(o + INST.AXIS_X) >> 2] = f0; f32[(o + INST.AXIS_Y) >> 2] = f1; f32[(o + INST.SCALE_Y) >> 2] = f2;
  let a = (alpha * 255 + 0.5) | 0;
  if (a < 1) a = 1; else if (a > 255) a = 255;
  u16[(o + INST.PARAM0) >> 1] = ((rgb >> 16) & 255) | (rgb & 0xff00);
  u16[(o + INST.PARAM1) >> 1] = (rgb & 255) | (a << 8);
  u16[(o + INST.PARAM2) >> 1] = w > 65535 ? 65535 : w; u16[(o + INST.PARAM3) >> 1] = h > 65535 ? 65535 : h;
  u8[o + INST.KIND] = kind; u8[o + INST.RESERVED] = gap;
  return o;
}

/**
 * @param {{gl: WebGL2RenderingContext}} ctx
 * @param {{use: (name: string) => {u: object, program: WebGLProgram}}} programs set that contains uiProgramDefs()
 * @param {object} batcher gl/batch.js batcher
 * @param {object} font ui/font.js font (owns the atlas texture and the icon table)
 * @returns {Ui}
 */
export function createUi(ctx, programs, batcher, font) {
  const rampCol = new Float32Array(UI_RAMPS * 3).fill(1);
  const tmp = new Float32Array(3);
  const ui = {
    batcher, font,
    /** Layout of the frame, set by begin(). All in backbuffer px. */
    left: 0, top: 0, right: 480, bottom: 270, backW: 480, backH: 270,
    /** HUD unit in px: half a game pixel at even present scales, never under 1. */
    u: 1,
    /** Backbuffer px per CSS px of the canvas (main.js sets it before begin); 1 when unknown. */
    density: 1,
    /** The hud layer of this frame (viewToBackX / viewToBackY, scale). */
    layer: null,
    drawn: 0,

    /** Ramp colours for the profiler's ramp-coloured rectangles and for font colours under 256. */
    setPalette(palette) {
      for (let i = 0; i < UI_RAMPS; i++) {
        palette.color(i, 6, tmp);
        rampCol[i * 3] = tmp[0]; rampCol[i * 3 + 1] = tmp[1]; rampCol[i * 3 + 2] = tmp[2];
      }
      if (font && font.setPalette) font.setPalette(palette);
    },

    /** Take the frame layout from render/hudlayer.js. Call first in the 'hud' drawer. */
    begin(layer) {
      ui.layer = layer;
      ui.backW = layer.backW; ui.backH = layer.backH;
      ui.left = Math.max(0, Math.round(layer.viewX)); ui.top = Math.max(0, Math.round(layer.viewY));
      ui.right = Math.min(layer.backW, Math.round(layer.viewX + layer.viewW));
      ui.bottom = Math.min(layer.backH, Math.round(layer.viewY + layer.viewH));
      // One unit is at least one CSS px: on a phone at devicePixelRatio 3 the backbuffer is 3x its CSS
      // size, and a 1 px unit drew a HUD a third of the size it was designed at (FIX7, finding 2).
      ui.u = Math.max(1, layer.uiScale >> 1, Math.ceil(ui.density - 0.25));
    },

    /** Filled rounded rectangle. */
    rect(x, y, w, h, radius, rgb, alpha) { pushHud(batcher, K.HUD_RECT, x, y, w, h, rgb, alpha, radius, 0, 0, 0); },
    /** Outline of a rounded rectangle, `border` px wide, inside the rectangle. */
    frame(x, y, w, h, radius, border, rgb, alpha) { pushHud(batcher, K.HUD_RECT, x, y, w, h, rgb, alpha, radius, border, 0, 0); },
    /** Filled rectangle cut into segments: `pitch` px each, the last `gap` px of each left open. */
    segments(x, y, w, h, pitch, gap, rgb, alpha) { pushHud(batcher, K.HUD_RECT, x, y, w, h, rgb, alpha, 0, 0, pitch, gap); },
    /** Ring of outer diameter `d`, drawn clockwise from the top for `fraction` of a turn. */
    ring(x, y, d, thickness, fraction, rgb, alpha) {
      if (fraction <= 0) return;
      pushHud(batcher, K.HUD_RING, x, y, d, d, rgb, alpha, thickness, fraction >= 1 ? 2 : fraction, 0, 0);
    },
    /** Filled disc. */
    disc(x, y, d, rgb, alpha) { pushHud(batcher, K.HUD_RECT, x, y, d, d, rgb, alpha, d * 0.5, 0, 0, 0); },
    /** An icon of the font's atlas (ui/icons.js ICON ids) at a whole-number scale. */
    icon(id, x, y, scale, rgb, alpha) {
      const t = font.icons, o = id * 4;
      pushHud(batcher, K.HUD_ICON, x, y, t[o + 2] * scale, t[o + 3] * scale, rgb, alpha, t[o], t[o + 1], scale, 0);
    },
    iconW(id) { return font.icons[id * 4 + 2]; },
    iconH(id) { return font.icons[id * 4 + 3]; },
    /** Shortcut for font.draw on this batcher. Returns the x after the last glyph. */
    text(s, x, y, rgb, size, scale, alpha) { return font.draw(batcher, s, x, y, rgb, size, scale, alpha); },
    number(v, x, y, rgb, size, scale, minDigits, alpha) { return font.drawNumber(batcher, v, x, y, rgb, size, scale, minDigits, alpha); },

    /**
     * Send the HUD records and draw them: one upload, one instanced draw. Call last in the 'hud'
     * drawer, after everything (HUD, menus, profiler) has pushed.
     */
    flush() {
      const n = batcher.count(BATCH.HUD);
      ui.drawn = n;
      if (n === 0) return;
      const gl = ctx.gl;
      batcher.upload();
      const prog = programs.use(UI_PROGRAM);
      if (ui.layer) gl.uniform4fv(prog.u.uHudProj, ui.layer.proj);
      gl.uniform1i(prog.u.uAtlas, 0);
      gl.uniform3fv(prog.u.uRampCol, rampCol);
      font.atlas.bind(0);
      batcher.draw(BATCH.HUD, prog);
    },
  };
  return ui;
}
