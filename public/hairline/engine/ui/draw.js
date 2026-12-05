// The UI pen. It turns rectangles, text and numbers into ShapeRecords for renderer.drawShape.
// Records come from a pool and are used again by the next begin(): a frame makes no record, no array, no string.
//
// Colour. Every record has a flat ramp (one colour three times) and the masks noglow and noshadow, so the light
// pass cannot move its colour or put a halo or a shadow on it. Colours are from the SHARED palette (core/config.js),
// which is part of every biome palette.
//
// Position. UI coordinates are screen px (0..479, 0..269). begin(out, camX, camY) adds the camera's whole px, so
// the shapes can go into a view's frame. Depth: z is clamped to 2000 by the renderer; the UI uses 1990 to 1999.
// At the same z the later shape wins, so draw back to front.
import { glyphOf, textWidth, intWidth } from './font.js';

// SHARED palette slots used by the UI.
export const C = Object.freeze({
  panel: '#0b0d14', ink: '#1a1220', text: '#e8e4dc', dim: '#c9b79a', mute: '#6e5f52',
  cyan: '#3fe0ff', visor: '#5ff3ff', core: '#e8ffff', white: '#ffffff', red: '#ff4d4d', green: '#7bff9a',
  amber: '#ffb23d', cream: '#fff3c8', copper: '#d9772c', violet: '#7a52e0',
});

export const UI_Z = 1990;
const MASK = Object.freeze(['noglow', 'noshadow']);
const flat3 = new Map();
const flatRamp = (c) => { let r = flat3.get(c); if (!r) { r = Object.freeze([c, c, c]); flat3.set(c, r); } return r; };

export function createPen() {
  const pool = [];
  let n = 0, out = null, ox = 0, oy = 0, z0 = UI_Z;

  function rect(x, y, w, h, color, layer = 0) {
    if (w <= 0 || h <= 0) return;
    let r = pool[n];
    if (!r) {
      r = { type: 'rbox', x: 0, y: 0, w: 1, h: 1, r: 0, rot: 0, palette: '', ramp: null, normalMode: 'flat', bevel: 0, emissive: null, z: 0, mask: MASK, height: 60 };
      pool.push(r);
    }
    n++;
    r.x = ox + x + w / 2; r.y = oy + y + h / 2; r.w = w; r.h = h; r.palette = color; r.ramp = flatRamp(color); r.z = z0 + layer;
    out.push(r);
  }

  function glyph(g, x, y, color, sc, layer) {
    const runs = g.runs;
    for (let i = 0; i < runs.length; i += 3) rect(x + runs[i + 1] * sc, y + runs[i] * sc, runs[i + 2] * sc, sc, color, layer);
  }

  const pen = {
    // Start a frame. out: the array that takes the records. camX, camY: the camera of the frame the shapes go into.
    begin(target, camX = 0, camY = 0, z = UI_Z) { out = target; ox = Math.floor(camX); oy = Math.floor(camY); z0 = z; n = 0; return pen; },
    // Go on in another array with the same pool (two lists in one frame).
    into(target) { out = target; return pen; },
    rect,
    // A filled box with a 1 px (times t) border.
    frame(x, y, w, h, fill, border, t = 1, layer = 0) {
      rect(x, y, w, h, border, layer);
      rect(x + t, y + t, w - 2 * t, h - 2 * t, fill, layer);
    },
    // Text with its top-left at (x, y). Returns the width in px.
    text(str, x, y, color, sc = 1, layer = 2) {
      let gx = x;
      for (let i = 0; i < str.length; i++) {
        const g = glyphOf(str.charCodeAt(i));
        if (g.n) glyph(g, gx, y, color, sc, layer);
        gx += (g.w + 1) * sc;
      }
      return str.length ? gx - sc - x : 0;
    },
    textRight(str, xRight, y, color, sc = 1, layer = 2) { return pen.text(str, xRight - textWidth(str, sc), y, color, sc, layer); },
    textCentre(str, xMid, y, color, sc = 1, layer = 2) { return pen.text(str, Math.round(xMid - textWidth(str, sc) / 2), y, color, sc, layer); },
    // A whole number, 0 or more, with its top-left at (x, y). No string is made. Returns the width.
    int(v, x, y, color, sc = 1, layer = 2) {
      v = Math.max(0, Math.floor(v));
      const w = intWidth(v, sc);
      let gx = x + w - 3 * sc;
      do { glyph(glyphOf(48 + (v % 10)), gx, y, color, sc, layer); gx -= 4 * sc; v = Math.floor(v / 10); } while (v > 0);
      return w;
    },
    intRight(v, xRight, y, color, sc = 1, layer = 2) { return pen.int(v, xRight - intWidth(v, sc), y, color, sc, layer); },
    get count() { return n; },
    get poolSize() { return pool.length; },
  };
  return pen;
}

export { textWidth, intWidth };
