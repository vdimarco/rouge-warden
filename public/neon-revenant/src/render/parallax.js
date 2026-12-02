// render/parallax.js: pass 1, the city behind the play layer (SYNTHESIS G5). Lane C.
//
// Three groups, each drawn by one full-screen pass into its own 576x352 RGBA8 target `par0..2`
// (premultiplied alpha, a = 1 where the group covers). Nothing is stored: every pixel is a
// function of the layer pixel and integer hashes, so the picture is the same on every run.
//
//   group 0, factor 0.10  far skyline: one row of towers, one ramp step lighter than the sky behind
//                         them, tiny lit windows
//   group 1, factor 0.25  mid city: two rows of darker buildings with window grids, ledges, roof
//                         boxes, antennae with a blinking beacon, and neon signs built from SDF
//                         shapes (panel, vertical strip, hazard triangle, ring). A sign lights the
//                         wall around it in two flat bands of its own ramp
//   group 2, factor 0.50  near girders: X-braced lattice columns, beams with a rail, hanging cables
//
// World anchoring: layer pixel = floor(cam * factor) + view pixel. The fraction that floor() drops
// is kept in `frac` and applied by present, so each group scrolls smoothly at screen resolution.
// The sky itself is drawn by present (present.js SKY_GLSL), screen-anchored.
//
// Colour: every pixel is a ramp entry (palette distance 0). Hue is zoned: the layer x axis is cut
// into ZONE_W wide zones that cycle through three neon ramps (magenta, cyan, green by default),
// and signs, lit windows and beam edges take the ramp of their zone. Orange is never used
// (bible rule 2); the hazard triangle is the yellow `hazard` ramp. Sign cores are bright enough to
// pass bloom's parallax threshold; windows are not.
//
// No allocation in draw(). Registry objects only (context restore safe). Reads ctx.gl per call.

import { LOW_W, LOW_H, PAD_X, PAD_Y, INTERNAL_W, INTERNAL_H, RENDER } from '../config.js';
import { drawFullscreen, FULLSCREEN_VS } from '../gl/fullscreen.js';
import { SKY_GLSL } from './present.js';

export const PARALLAX_PROGRAM = 'parallax';
export const PARALLAX_GROUPS = 3;
/** Width of one colour zone, in layer px. */
export const ZONE_W = 220;

/** Pictures behind the play layer. 0 is the first build's dim city (the P1 room and tools). */
export const PARALLAX_STYLE = Object.freeze({ classic: 0, skyline: 1, bazaar: 2, foundry: 3 });
/** Ramp names used when the biome gives none, and their ids in scaffold.json for tools with no palette. */
export const PARALLAX_DEFAULTS = Object.freeze({
  seed: 7,
  far: 'teal_haze', mid: 'steel', near: 'cable', hazard: 'hazard', beacon: 'danger_red',
  /** Per style: ramps the style paints with beside the ones above (skyline: sky, towers a, towers b, accent). */
  extra: Object.freeze([
    Object.freeze(['teal_haze', 'neon_cyan', 'neon_green', 'neon_magenta']),
    Object.freeze(['teal_haze', 'neon_cyan', 'neon_green', 'neon_magenta']),
    Object.freeze(['neon_purple', 'hud_blue', 'neon_purple', 'neon_magenta']),
    Object.freeze(['rust', 'steel', 'flame', 'danger_red']),
  ]),
  zones: Object.freeze(['neon_magenta', 'neon_cyan', 'neon_green']),
  ids: Object.freeze({ teal_haze: 20, steel: 1, cable: 10, hazard: 12, danger_red: 18, neon_magenta: 16, neon_cyan: 14, neon_green: 15, neon_purple: 17, hud_blue: 19, rust: 2, flame: 13 }),
});

export const PARALLAX_FS = `
// ---- lane C: parallax city ----
uniform sampler2D uRampTex;
uniform int uLayer;           // 0 far, 1 mid, 2 near
uniform vec4 uLayerOrigin;    // xy = layer px of low-res texel (0, 0), z = seed, w = tick
uniform ivec4 uRamps;         // far, mid, near, hazard
uniform ivec4 uZoneRamps;     // zone a, zone b, zone c, beacon
uniform vec4 uRoom;           // x = room width px (0: zones cycle every ZONE_W layer px), y = world x minus layer x
uniform ivec4 uStyle;         // x = PARALLAX_STYLE, y = rain strength 0..100
uniform ivec4 uExtra;         // sky, towers a, towers b, accent
in vec2 vUv;
out vec4 oColor;

int gSeed;
float h3(int a, int b, int c) { return pvRand3(ivec3(a, b, c + gSeed)); }
int idiv(int a, int b) { return int(floor(float(a) / float(b))); }      // floor division for any sign
int imod(int a, int b) { return a - idiv(a, b) * b; }
vec4 rc(int ramp, int level) { return vec4(pvRamp(uRampTex, ramp, level), 1.0); }
int zoneRamp(int x) {
  int k;
  if (uRoom.x > 0.0) {
    // The room's own light zones (left, centre, right third, as matZoneRamp): what stands behind
    // the teal shaft is teal, whatever the camera has scrolled to.
    float t = (float(x) + uRoom.y) / uRoom.x;
    k = t < 0.34 ? 0 : (t < 0.67 ? 1 : 2);
  } else k = imod(idiv(x, ${ZONE_W}), 3);
  return k == 0 ? uZoneRamps.x : (k == 1 ? uZoneRamps.y : uZoneRamps.z);
}

// One row of hashed towers on cells cw wide, standing on baseY.
// Returns 0 outside, 1 body, 2 roof box, 3 antenna, 4 antenna tip.
// lp = pixel inside the tower (x from its left wall, y from its roof line), size = its width and height.
int tower(ivec2 p, int row, int cw, int baseY, int hMin, int hRange, out ivec2 lp, out ivec2 size, out int cell) {
  cell = idiv(p.x, cw);
  int padL = 1 + int(h3(cell, row, 1) * float(cw) * 0.2);
  int padR = int(h3(cell, row, 2) * float(cw) * 0.2);
  int w = cw - padL - padR;
  int h = hMin + int(h3(cell, row, 0) * float(hRange));
  lp = ivec2(p.x - cell * cw - padL, p.y - (baseY - h));
  size = ivec2(w, h);
  if (lp.x < 0 || lp.x >= w) return 0;
  int crown = int(h3(cell, row, 3) * 4.0);
  if (lp.y >= 0) {
    int inset = 0;
    if (crown == 1 && lp.y < 10) inset = max(w / 5, 2);
    if (crown == 2) { if (lp.y < 6) inset = max(w / 3, 3); else if (lp.y < 14) inset = max(w / 6, 2); }
    return (lp.x < inset || lp.x >= w - inset) ? 0 : 1;
  }
  if (crown == 3 && lp.y >= -4 && lp.x >= w / 4 && lp.x < w / 4 + max(4, w / 3)) return 2;
  if (h3(cell, row, 4) > 0.55) {
    int ax = crown == 2 ? w / 2 : (w * 2) / 3;
    int len = 6 + int(h3(cell, row, 5) * 18.0);
    if (lp.x == ax && lp.y >= -len) return lp.y == -len ? 4 : 3;
  }
  return 0;
}

vec4 layerFar(ivec2 p, vec2 q) {
  ivec2 lp, size; int cell;
  int k = tower(p, 0, 26, 252, 40, 150, lp, size, cell);
  if (k == 0 && p.y < 236) return vec4(0.0);
  int lvl = fgSkyLevel(q) + 1;                       // always one step off the sky behind it
  if (k == 1 && lp.x > 0 && lp.x < size.x - 1 && lp.y > 2 && imod(lp.x, 3) == 1 && imod(lp.y, 5) < 2
      && h3(cell * 131 + lp.x / 3, lp.y / 5, 9) < 0.09) lvl += 1;
  return rc(uRamps.x, min(lvl, 6));
}

vec4 midRow(ivec2 p, int row, int cw, int baseY, int hMin, int hRange, int baseLvl, float signChance) {
  ivec2 lp, size; int cell;
  int k = tower(p, row + 1, cw, baseY, hMin, hRange, lp, size, cell);
  int ramp = uRamps.y;
  if (k == 0 && p.y < baseY - 24) return vec4(0.0);
  if (k == 4) {
    bool on = imod(int(uLayerOrigin.w) / 45 + cell, 2) == 0;      // 0.75 s on, 0.75 s off, from the tick
    return on ? rc(uZoneRamps.w, 5) : rc(ramp, baseLvl + 1);
  }
  // Haze: the lowest band of every building is one step lighter. One thin dither row, no gradient.
  int lvl = baseLvl + ((float(p.y) + (pvBayer4(p) - 0.5) * 4.0 >= float(baseY - 72)) ? 1 : 0);
  if (k != 1) return rc(ramp, lvl);
  int zr = zoneRamp(cell * cw + cw / 2);
  vec4 col = rc(ramp, lvl);
  bool glow = false;

  if (h3(cell, row, 10) < signChance && size.x >= 14 && size.y > 46) {
    float tr = h3(cell, row, 11);
    int type = tr < 0.36 ? 0 : (tr < 0.72 ? 1 : (tr < 0.88 ? 3 : 2));   // panels and strips are common, the triangle is rare
    if (type >= 2 && size.x < 22) type = 1;
    vec2 c = vec2(float(size.x / 2), 12.0 + floor(h3(cell, row, 12) * min(float(size.y) - 42.0, 46.0)));
    int sramp = zr, slvl = -1;
    float d;
    if (type == 0) {                                  // panel: 1 px frame, dark face, lit glyph rows
      vec2 hs = vec2(min(5.0 + floor(h3(cell, row, 13) * 6.0), float(size.x / 2) - 2.0), 4.0 + floor(h3(cell, row, 14) * 3.0));
      vec2 f = vec2(lp) + 0.5 - c;
      vec2 a = abs(f) - hs;
      d = length(max(a, 0.0)) + min(max(a.x, a.y), 0.0);
      if (d < 0.0) {
        ivec2 g = ivec2(floor(f + hs));
        ivec2 n = ivec2(hs * 2.0);
        if (d > -1.0) slvl = 5;
        else if (g.x >= 2 && g.x < n.x - 2 && g.y >= 2 && g.y < n.y - 2 && imod(g.y, 2) == 0
                 && h3(cell * 7 + g.x / 2, g.y, 15 + row) < 0.65) slvl = 6;
        else slvl = 1;
      }
    } else if (type == 1) {                           // vertical strip, 3 px: hot core, coloured edges
      vec2 hs = vec2(1.5, 8.0 + floor(h3(cell, row, 13) * 12.0));
      vec2 f = vec2(lp) - c;
      vec2 a = abs(f) - hs;
      d = length(max(a, 0.0)) + min(max(a.x, a.y), 0.0);
      if (d < 0.0) {
        if (imod(int(floor(f.y + hs.y)), 6) == 5) d = 0.5;         // gap between glyph blocks
        else slvl = abs(f.x) < 0.5 ? 7 : 5;
      }
    } else if (type == 2) {                           // hazard triangle, point up
      sramp = uRamps.w;
      vec2 f = vec2(lp) + 0.5 - c;
      float R = 8.0;
      d = max(0.866 * abs(f.x) - 0.5 * (f.y + R), f.y - R * 0.5);
      if (d < 0.0) {
        if (d > -1.8) slvl = 6;
        else if (abs(f.x) < 1.0 && ((f.y > -3.0 && f.y < 1.0) || (f.y > 1.9 && f.y < 3.1))) slvl = 6;
        else slvl = 1;
      }
    } else {                                          // ring with a hot centre dot
      vec2 f = vec2(lp) + 0.5 - c;
      float R = 5.0 + floor(h3(cell, row, 13) * 3.0);
      float l = length(f);
      d = l - R - 1.0;
      if (d < 0.0) slvl = l > R - 1.0 ? 5 : (l < 1.5 ? 7 : 1);
    }
    // Round-3 finding 6: the city stays behind the play layer. A sign is drawn two to three levels
    // under a play-layer terminal (face 1, trim 2..3, core 4) and lights only a thin band of wall.
    if (slvl >= 0) return rc(sramp, slvl >= 7 ? 4 : (slvl >= 5 ? slvl - 3 : slvl));
    if (d < 2.5) { col = rc(sramp, 1); glow = true; }
  }

  // Windows: 2x3 on a 5x7 grid. Lit ones take the zone colour, unlit ones sit one step under the wall.
  if (lp.x >= 2 && lp.x < size.x - 2 && lp.y >= 4 && p.y < baseY - 10) {
    int wx = lp.x - 2, wy = lp.y - 4;
    if (imod(wx, 5) < 2 && imod(wy, 7) < 3) {
      int wxi = wx / 5, wyi = wy / 7;
      float fill = 0.03 + 0.07 * h3(cell, row, 22);
      bool band = h3(cell, row, 23) > 0.8 && h3(cell, wyi, 24 + row) < 0.18;
      // Lit windows are always the haze teal; zone colour is for signs only (round-2 style 5).
      if (band || h3(cell * 97 + wxi, wyi, 21 + row) < fill) return rc(uRamps.x, 3);
      if (!glow) return rc(ramp, max(lvl - 1, 0));
    }
  }
  if (!glow && (lp.x == 0 || imod(lp.y, 16) == 0)) return rc(ramp, lvl + 1);   // lit left edge, ledges
  return col;
}

vec4 layerMid(ivec2 p) {
  vec4 c = midRow(p, 1, 58, 300, 50, 90, 1, 0.6);
  if (c.a > 0.0) return c;
  return midRow(p, 0, 44, 300, 110, 130, 2, 0.3);
}

vec4 layerNear(ivec2 p) {
  const int CW = 176;
  const int RH = 112;
  int ramp = uRamps.z;
  int cell = idiv(p.x, CW);
  int lx = p.x - cell * CW;
  // X-braced lattice column.
  if (h3(cell, 0, 40) < 0.7) {
    int cx = lx - (16 + int(h3(cell, 0, 41) * float(CW - 46)));
    if (cx >= 0 && cx < 14) {
      int yy = imod(p.y, 48);
      if (cx < 2 || cx >= 12) return rc(ramp, cx == 0 ? 3 : 1);
      if (yy < 3) return rc(ramp, yy == 0 ? 3 : 1);
      float u = float(cx - 2) + 0.5, t = (float(yy - 3) + 0.5) * (10.0 / 45.0);
      if (abs(u - t) < 0.9 || abs(u - (10.0 - t)) < 0.9) return rc(ramp, 1);
    }
  }
  // Beams every RH px, each present on some cells only. by = 0 is the top of the beam.
  int brow = idiv(p.y - 36 + 16, RH);
  int by = p.y - 36 - brow * RH;
  if (h3(cell, brow, 42) < 0.55) {
    if (by >= 0 && by < 5) return by == 0 ? rc(zoneRamp(p.x), 1) : rc(ramp, 1);    // top edge catches the zone light
    if (by >= 5 && by < 8 && imod(lx, 16) < 2) return rc(ramp, 1);
    if (h3(cell, brow, 43) < 0.5) {                                              // catwalk rail
      if (by == -9) return rc(ramp, 2);
      if (by > -9 && by < 0 && imod(lx, 12) == 0) return rc(ramp, 1);
    }
    if (h3(cell, brow, 44) < 0.6) {                                              // hanging cable
      float u = (float(lx) + 0.5) / float(CW);
      float sag = 10.0 + h3(cell, brow, 45) * 26.0;
      float slope = abs(sag * 4.0 * (1.0 - 2.0 * u) / float(CW));
      if (abs(float(by) + 0.5 - (7.0 + sag * 4.0 * u * (1.0 - u))) < max(0.6, 0.5 * slope + 0.1)) return rc(ramp, 1);
    }
  }
  return vec4(0.0);
}

// -- Scaffold Row skyline (refs/locked/biome-scaffold.png, PIXELGAME.jpg): a lit teal sky with the
//    glow low down, two rows of distinct bright towers (teal, green on the right), then a darker
//    near row with signs, so the girders and walkways in front stay the darkest, sharpest layer.
int zoneThird(int x) {
  if (uRoom.x > 0.0) { float t = (float(x) + uRoom.y) / uRoom.x; return t < 0.34 ? 0 : (t < 0.67 ? 1 : 2); }
  return imod(idiv(x, ${ZONE_W}), 3);
}
// A feature tower: one of five crowns, a lit left edge, its own window pattern.
vec4 feature(ivec2 p, int row, int cw, int baseY, int hMin, int hRange, int ramp, int body, float present) {
  int cell = idiv(p.x, cw);
  if (h3(cell, row, 60) > present) return vec4(0.0);
  int w = cw * 2 / 5 + int(h3(cell, row, 61) * float(cw) * 0.45);
  int x = p.x - cell * cw - int(h3(cell, row, 62) * float(cw - w));
  int h = hMin + int(h3(cell, row, 63) * float(hRange));
  int y = p.y - (baseY - h);
  if (x < 0 || x >= w) return vec4(0.0);
  int crown = int(h3(cell, row, 64) * 5.0);
  int half_ = w / 2, cx = abs(x - half_);
  if (y < 0) {
    // spire or twin masts above the roof
    if (crown == 0 && y >= -34 && cx <= (y > -12 ? 2 : (y > -24 ? 1 : 0))) return rc(ramp, body);
    if (crown == 3 && y >= -16 && (x == w / 4 || x == w * 3 / 4)) return rc(ramp, body);
    return vec4(0.0);
  }
  int inset = 0;
  if (crown == 0 && y < 16) inset = max(half_ - 3 - y, 0) / 2;                       // pointed cap
  if (crown == 1) inset = y < 9 ? w / 4 : (y < 20 ? w / 8 : 0);                      // set-backs
  if (crown == 2 && y < w / 2) inset = max(w / 2 - y * 2, 0) / 2;                    // slope
  if (crown == 4) inset = y < 5 ? 3 : (y < 8 ? 1 : 0);
  if (x < inset || x >= w - inset) return vec4(0.0);
  int lvl = body;
  if (x >= w - inset - max(w / 4, 3)) lvl = body - 1;                                // shaded flank
  if (x == inset || y == 0) return rc(ramp, body + 2);
  if (crown == 1 && (y == 9 || y == 20)) return rc(ramp, body + 1);
  int style = int(h3(cell, row, 65) * 3.0);
  if (y > 6 && x > inset + 2 && x < w - inset - 2) {
    bool lit = false;
    if (style == 0) lit = imod(x, 5) < 3 && imod(y, 6) < 3 && h3(cell * 31 + x / 5, y / 6, 66 + row) < 0.55;   // grid
    else if (style == 1) lit = imod(y, 7) < 2 && h3(cell, y / 7, 67 + row) < 0.75;                             // floors
    else lit = imod(x, 6) < 2 && imod(y, 23) < 19 && h3(cell * 17 + x / 6, y / 23, 68 + row) < 0.7;            // fins
    if (lit) lvl = body + (h3(cell * 5 + x / 7, y / 11, 69) < 0.22 ? 2 : 1);
  }
  // A few magenta bands and one tall light strip tie the towers to the left zone.
  if (h3(cell, row, 70) > 0.62 && y > 26 && imod(y, 46) < 2 && x > inset + 3 && x < w * 2 / 3) return rc(uExtra.w, body + 1);
  if (h3(cell, row, 71) > 0.55 && x >= w / 5 && x < w / 5 + 2 && y > 14 && y < 70) return rc(ramp, 5);
  return rc(ramp, min(lvl, 5));
}
int skyLevel(ivec2 f, vec2 q) {
  float t = (q.y - 20.0) / 200.0 + (pvBayer4(f) - 0.5) * 0.12;
  return clamp(int(floor(t * 3.4)) + 1, 1, 3);
}
vec4 skylineFar(ivec2 p, ivec2 f, vec2 q) {
  int z = zoneThird(p.x);
  int ramp = z == 2 ? uExtra.z : uExtra.y;
  vec4 c = feature(p, 1, 54, 286, 106, 140, ramp, 2, 0.8);
  if (c.a > 0.0) return c;
  // The furthest row: flat hazy blocks one step off the sky, with thin window columns.
  ivec2 lp, size; int cell;
  int k = tower(p, 0, 30, 270, 70, 120, lp, size, cell);
  int sky = skyLevel(f, q);
  if (k != 0) {
    int lvl = sky + 1;
    if (k == 1 && lp.y > 3 && imod(lp.x, 4) == 1 && lp.x < size.x - 1 && h3(cell * 13 + lp.x, lp.y / 9, 8) < 0.3) lvl += 1;
    return rc(uExtra.x, min(lvl, 5));
  }
  return rc(uExtra.x, sky);
}
vec4 skylineMid(ivec2 p) {
  int z = zoneThird(p.x);
  vec4 c = feature(p, 4, 96, 332, 90, 96, z == 2 ? uExtra.z : uExtra.y, 3, 0.4);
  if (c.a > 0.0) return c;
  vec4 d = midRow(p, 1, 52, 330, 34, 76, 2, 0.6);
  if (d.a > 0.0) return d;
  return vec4(0.0);
}

// -- Neon Bazaar (refs/locked/biome-bazaar.png): a violet night, navy blocks with warm windows,
//    floating glyph boards and, near, sagging lantern wires with flags.
vec4 bazaarFar(ivec2 p, ivec2 f, vec2 q) {
  ivec2 lp, size; int cell;
  int k = tower(p, 0, 38, 268, 70, 130, lp, size, cell);
  int sky = skyLevel(f, q) >= 3 ? 1 : 0;
  if (k == 0) {
    if (p.y >= 268) return rc(uExtra.y, 1);
    return rc(uExtra.x, sky);
  }
  if (k == 1 && lp.y > 4 && lp.x > 2 && lp.x < size.x - 3 && imod(lp.x, 6) < 4 && imod(lp.y, 7) < 2) {
    float h = h3(cell * 41 + lp.x / 6, lp.y / 7, 80);
    if (h < 0.07) return rc(uRamps.w, h < 0.02 ? 5 : 3);
    if (h3(cell, 1, 81) > 0.7 && h < 0.5) return rc(uExtra.y, 2);
  }
  return rc(uExtra.y, k == 1 && (lp.x == 0 || lp.y == 0) ? 2 : 1);
}
// One lit glyph board: a coloured rounded square with a pale frame and blocky glyph strokes.
vec4 glyphBoard(ivec2 p, int cw, int ch, int salt, float present) {
  ivec2 cell = ivec2(idiv(p.x, cw), idiv(p.y, ch));
  if (h3(cell.x, cell.y, salt) > present) return vec4(0.0);
  bool tall = h3(cell.x, cell.y, salt + 1) > 0.7;
  ivec2 sz = tall ? ivec2(12, 34) : ivec2(18, 22);
  ivec2 o = ivec2(2 + int(h3(cell.x, cell.y, salt + 2) * float(cw - sz.x - 4)), 2 + int(h3(cell.x, cell.y, salt + 3) * float(ch - sz.y - 4)));
  ivec2 l = p - cell * ivec2(cw, ch) - o;
  float hc = h3(cell.x, cell.y, salt + 4);
  int ramp = hc < 0.45 ? uZoneRamps.x : (hc < 0.72 ? uZoneRamps.z : uRamps.w);
  if (any(lessThan(l, ivec2(-2))) || any(greaterThanEqual(l, sz + 2))) return vec4(0.0);
  if (any(lessThan(l, ivec2(0))) || any(greaterThanEqual(l, sz))) return rc(ramp, 1);     // halo band
  if ((l.x == 0 || l.x == sz.x - 1) && (l.y == 0 || l.y == sz.y - 1)) return rc(ramp, 1);
  if (l.x == 0 || l.y == 0 || l.x == sz.x - 1 || l.y == sz.y - 1) return rc(ramp, 4);
  ivec2 g = l - ivec2(tall ? 3 : 4, 4);
  if (g.x >= 0 && g.y >= 0 && g.x < (tall ? 6 : 10) && g.y < sz.y - 8) {
    ivec2 s = g / 2;
    int blk = s.y / 7;
    bool stroke = imod(s.y, 7) < 6 && (h3(cell.x * 53 + s.x, cell.y * 29 + s.y, salt + 5) < 0.34
                  || (imod(s.y, 7) == 0 + int(h3(cell.x, blk, salt + 6) * 3.0)) || (s.x == (tall ? 1 : 2) && h3(cell.y, blk, salt + 7) > 0.4));
    if (stroke) return rc(ramp, 6);
  }
  return rc(ramp, 3);
}
vec4 bazaarMid(ivec2 p) {
  vec4 b = glyphBoard(p, 96, 88, 90, 0.34);
  if (b.a > 0.0 && p.y < 250) return b;
  ivec2 lp, size; int cell;
  int k = tower(p, 3, 62, 310, 46, 100, lp, size, cell);
  if (k == 0 && p.y < 292) return vec4(0.0);
  if (k != 1) return rc(uRamps.y, 1);
  if (lp.y > 5 && lp.x > 3 && lp.x < size.x - 4 && imod(lp.x - 4, 9) < 5 && imod(lp.y, 11) < 4) {
    float h = h3(cell * 23 + lp.x / 9, lp.y / 11, 85);
    if (h < 0.12) return rc(h < 0.03 ? uZoneRamps.x : uRamps.w, h < 0.03 ? 2 : 3);
    return rc(uRamps.y, 0);
  }
  return rc(uRamps.y, lp.x == 0 || imod(lp.y, 22) == 0 ? 3 : 2);
}
vec4 bazaarNear(ivec2 p) {
  const int CW = 150;
  const int RH = 96;
  int cell = idiv(p.x, CW), row = idiv(p.y - 30, RH);
  int lx = p.x - cell * CW, ly = p.y - 30 - row * RH;
  if (h3(cell, row, 100) < 0.6) {
    float u = (float(lx) + 0.5) / float(CW);
    float sag = 12.0 + h3(cell, row, 101) * 22.0;
    float wire = 6.0 + sag * 4.0 * u * (1.0 - u);
    // lanterns and flags hang every 25 px
    int slot = lx / 25, sx = lx - slot * 25 - 12;
    float us = (float(slot * 25 + 12) + 0.5) / float(CW);
    int hy = ly - int(6.0 + sag * 4.0 * us * (1.0 - us));
    float h = h3(cell * 7 + slot, row, 102);
    if (h < 0.45 && hy >= 1 && hy < 15) {
      int ramp = h < 0.18 ? uRamps.w : (h < 0.34 ? uZoneRamps.w : uZoneRamps.z);
      float d = length(vec2(float(sx) / 5.0, (float(hy) - 7.5) / 6.0));
      if (hy < 2 || hy > 13) { if (abs(sx) <= 2) return rc(uRamps.z, 2); }
      else if (d < 1.0) return rc(ramp, abs(sx) <= 1 ? 5 : (imod(hy, 3) == 0 ? 3 : 4));
    } else if (h > 0.7 && hy >= 1 && hy < 13 && abs(sx) <= 5 && !(hy > 10 && abs(sx) < 2)) {
      return rc(h > 0.85 ? uZoneRamps.x : uZoneRamps.z, sx < -2 ? 2 : 3);
    }
    if (abs(float(ly) + 0.5 - wire) < 0.7) return rc(uRamps.z, 2);
  }
  return vec4(0.0);
}

// -- Foundry Deck (refs/locked/biome-foundry.png): an indoor hall. Tanks and stacks against a red
//    dark, distant pour streams, then pipe runs, then heavy chains and hooks near.
vec4 foundryFar(ivec2 p, ivec2 f) {
  float t = (float(p.y) - 60.0) / 220.0 + (pvBayer4(f) - 0.5) * 0.1;
  int sky = clamp(int(floor(t * 3.0)), 0, 2);
  int cell = idiv(p.x, 74), x = p.x - cell * 74;
  float h = h3(cell, 0, 110);
  int w = 30 + int(h3(cell, 0, 111) * 30.0);
  int top = 70 + int(h3(cell, 0, 112) * 110.0);
  if (h < 0.7 && x < w && p.y >= top) {
    int cx = abs(x - w / 2);
    if (p.y - top < 8 && cx > w / 2 - (8 - (p.y - top))) return rc(uExtra.x, sky + 1);
    if (imod(p.y - top, 38) < 3) return rc(uExtra.y, imod(x, 8) == 1 ? 3 : 2);              // hoops
    // a furnace mouth on some tanks
    ivec2 m = ivec2(cx, p.y - top - 52);
    if (h < 0.25 && m.x < 7 && m.y >= 0 && m.y < 12 && !(m.y < 4 && m.x > 3 + m.y)) return rc(uExtra.z, m.x < 4 && m.y > 3 ? 4 : 2);
    return rc(uExtra.y, x < 3 ? 2 : (x > w - w / 3 ? 0 : 1));
  }
  // pour streams between tanks, falling
  if (h3(cell, 0, 113) > 0.62) {
    int px = x - 66;
    int wob = int(pvValueNoise(vec2(float(p.y) / 7.0 - uLayerOrigin.w / 9.0, float(cell))) * 2.5);
    if (px >= -1 && px <= wob + 1 && p.y > 36) {
      int lv = pvValueNoise(vec2(float(px), float(p.y) / 9.0 - uLayerOrigin.w / 5.0)) > 0.5 ? 4 : 3;
      return rc(uExtra.z, px == wob + 1 || px == -1 ? 1 : lv);
    }
    if (abs(px) < 8 && p.y > 24 && p.y <= 36) return rc(uExtra.y, p.y > 33 ? 2 : 1);
  }
  if (p.y > 262) return rc(uExtra.z, p.y > 274 ? 2 : (p.y > 268 ? 1 : 0));
  return rc(uExtra.x, sky);
}
vec4 foundryMid(ivec2 p) {
  int row = idiv(p.y, 76), y = p.y - row * 76;
  int cell = idiv(p.x, 160), x = p.x - cell * 160;
  // vertical stack pipes
  int sx = x - 20 - int(h3(cell, 0, 120) * 100.0);
  if (h3(cell, 0, 121) < 0.6 && sx >= 0 && sx < 13) {
    if (imod(p.y, 44) < 4) return rc(uRamps.y, sx < 4 ? 4 : 2);
    return rc(uExtra.x, sx < 2 ? 2 : (sx < 5 ? 3 : (sx < 10 ? 1 : 0)));
  }
  if (h3(cell, row, 122) < 0.5 && y >= 20 && y < 29) {
    if (imod(p.x, 40) < 4) return rc(uRamps.y, 2);
    return rc(uExtra.x, y == 20 ? 3 : (y < 24 ? 2 : (y == 28 ? 0 : 1)));
  }
  // a lit grating lamp now and then
  if (h3(cell, row, 123) > 0.8 && x >= 130 && x < 136 && y >= 40 && y < 44) return rc(uExtra.z, y == 40 ? 4 : 3);
  return vec4(0.0);
}
vec4 foundryNear(ivec2 p) {
  const int CW = 122;
  int cell = idiv(p.x, CW), lx = p.x - cell * CW;
  float h = h3(cell, 0, 130);
  if (h < 0.55) {
    int len = 50 + int(h3(cell, 0, 131) * 170.0);
    int cx = lx - 20 - int(h3(cell, 0, 132) * 80.0);
    int y = p.y;
    if (y < len) {
      int k = imod(y, 10);
      // links alternate: face-on ovals and edge-on bars
      if (k < 7) { if (abs(cx) <= 3 && (abs(cx) >= 2 || k == 0 || k == 6)) return rc(uRamps.z, cx < 0 ? 3 : 1); }
      else if (cx == 0 || cx == 1) return rc(uRamps.z, 2);
      if (k >= 5 && (cx == 0 || cx == 1)) return rc(uRamps.z, 2);
      return vec4(0.0);
    }
    ivec2 q = ivec2(cx, y - len);
    if (h < 0.3) {                                              // hook
      float d = abs(length(vec2(float(q.x) + 3.0, float(q.y) - 11.0)) - 5.0);
      if ((abs(q.x) <= 4 && q.y < 7) || (d < 1.7 && q.y > 8) || (q.x >= 1 && q.x <= 3 && q.y >= 6 && q.y < 12)) return rc(uRamps.y, q.x < 0 ? 2 : 1);
    } else if (abs(q.x) <= 9 && q.y < 22) return rc(uRamps.y, q.x == -9 || q.y == 0 ? 3 : (imod(q.y, 6) < 2 ? 0 : 1));   // weight
  }
  return vec4(0.0);
}

// Rain in the near group: slanted 1 px streaks over the city, two lengths, world anchored.
vec4 rainStreak(ivec2 p) {
  int t = int(uLayerOrigin.w);
  int x = p.x + (p.y >> 2);                                     // slant: 1 px across per 4 px down
  int col = idiv(x, 3);
  float h = h3(col, 0, 140);
  if (h > float(uStyle.y) * 0.0062 || imod(x, 3) != 0) return vec4(0.0);
  int period = 54 + int(h3(col, 1, 141) * 70.0);
  int v = imod(p.y - t * (7 + int(h3(col, 2, 142) * 4.0)) + int(h3(col, 3, 143) * 997.0), period);
  int len = 7 + int(h * 900.0) % 11;
  if (v >= len) return vec4(0.0);
  return rc(uExtra.x, v > len - 3 ? 6 : 4);
}

void main() {
  gSeed = int(uLayerOrigin.z);
  ivec2 f = ivec2(gl_FragCoord.xy);
  ivec2 p = f + ivec2(uLayerOrigin.xy);
  vec2 q = vec2(f) - PV_PAD;
  // Plain branches on the uniform, one style body each: a ternary chain made software renderers
  // evaluate every style for every pixel (3x the pass time on SwiftShader).
  int style = uStyle.x;
  vec4 c = vec4(0.0);
  if (uLayer == 0) {
    if (style == 0) c = layerFar(p, q);
    else if (style == 1) c = skylineFar(p, f, q);
    else if (style == 2) c = bazaarFar(p, f, q);
    else c = foundryFar(p, f);
  } else if (uLayer == 1) {
    if (style == 0) c = layerMid(p);
    else if (style == 1) c = skylineMid(p);
    else if (style == 2) c = bazaarMid(p);
    else c = foundryMid(p);
  } else {
    if (style <= 1) c = layerNear(p);
    else if (style == 2) c = bazaarNear(p);
    else c = foundryNear(p);
    if (c.a == 0.0 && uStyle.y > 0) c = rainStreak(p);
  }
  oColor = c;
}
`;

export const PARALLAX_UNIFORMS = Object.freeze(['uRampTex', 'uLayer', 'uLayerOrigin', 'uRamps', 'uZoneRamps', 'uRoom', 'uStyle', 'uExtra']);

/** Program definition for createProgramSet. */
export function parallaxProgramDef() {
  return { name: PARALLAX_PROGRAM, vs: [FULLSCREEN_VS], fs: ['contract', SKY_GLSL, PARALLAX_FS], uniforms: PARALLAX_UNIFORMS.slice(), blocks: ['Frame', 'Biome'] };
}

/**
 * @param {{gl: WebGL2RenderingContext}} ctx
 * @param {object} registry gl/resources.js registry
 * @param {{use: (name: string) => {u: object}}} programs set that contains parallaxProgramDef()
 * @param {{rampId?: (name: string) => number, rampTex?: object}} [opts] rampId = palette.rampId
 * @returns {Parallax}
 */
export function createParallax(ctx, registry, programs, opts) {
  const o = opts || {};
  const tex = [], fbo = [];
  for (let i = 0; i < PARALLAX_GROUPS; i++) {
    tex.push(registry.texture2D('par' + i, { w: LOW_W, h: LOW_H, format: 'RGBA8', filter: 'linear', wrap: 'clamp' }));
    fbo.push(registry.fbo('par' + i, { color: [tex[i]] }));
  }
  const ramps = new Int32Array(4), zoneRamps = new Int32Array(4);
  const style = new Int32Array(4), extra = new Int32Array(4);
  const factors = new Float32Array(PARALLAX_GROUPS);
  const origin = new Float32Array(4), roomU = new Float32Array(4);
  let wasWide = true;             // the padding of par0..2 has never been cleared
  let gen = -1;                   // ctx.generation the targets were last drawn in
  const CLEAR = new Float32Array(4);
  let rampIdFn = o.rampId || null;
  const idOf = (name) => {
    let id = -1;
    if (rampIdFn) { try { id = rampIdFn(name); } catch { id = -1; } }
    if (!(id >= 0)) id = PARALLAX_DEFAULTS.ids[name];
    return id >= 0 ? id : 0;
  };

  const parallax = {
    /** Group textures and their framebuffers, far first. Premultiplied alpha. */
    tex, fbo,
    /** Sub-pixel fraction per group for present: x0, y0, x1, y1, x2, y2. Filled by draw(). */
    frac: new Float32Array(PARALLAX_GROUPS * 2),
    /** Groups drawn per frame, 0..3. */
    count: PARALLAX_GROUPS,
    factors,
    seed: PARALLAX_DEFAULTS.seed,
    rampTex: o.rampTex || null,
    /** Ramp id of the far group; present draws the sky from the same ramp. */
    skyRamp: 0,
    draws: 0,

    /** Room width in px: signs and beam edges then take the room's light zone (thirds). 0 = zones cycle. */
    roomW: 0,
    setRoom(widthPx) { parallax.roomW = widthPx > 0 ? widthPx : 0; },
    setRampTexture(t) { parallax.rampTex = t; },
    setRampResolver(fn) { rampIdFn = fn; },

    /**
     * Read `def.parallax` (every field optional):
     *   { style, rain: 0..1, seed, groups, factors: [f0, f1, f2], far, mid, near, hazard, beacon, zones: [a, b, c] }
     * Ramp fields are ramp names resolved with the rampId function, or numbers.
     */
    setBiome(def) {
      const p = (def && def.parallax) || {};
      const D = PARALLAX_DEFAULTS;
      const pick = (v, d) => (typeof v === 'number' ? v : idOf(v || d));
      parallax.seed = p.seed === undefined ? D.seed : p.seed | 0;
      parallax.count = p.groups === undefined ? PARALLAX_GROUPS : Math.max(0, Math.min(PARALLAX_GROUPS, p.groups | 0));
      for (let i = 0; i < PARALLAX_GROUPS; i++) factors[i] = p.factors && p.factors[i] !== undefined ? p.factors[i] : RENDER.parallaxFactors[i];
      ramps[0] = pick(p.far, D.far); ramps[1] = pick(p.mid, D.mid); ramps[2] = pick(p.near, D.near); ramps[3] = pick(p.hazard, D.hazard);
      const z = p.zones || D.zones;
      zoneRamps[0] = pick(z[0], D.zones[0]); zoneRamps[1] = pick(z[1], D.zones[1]); zoneRamps[2] = pick(z[2], D.zones[2]);
      zoneRamps[3] = pick(p.beacon, D.beacon);
      style[0] = PARALLAX_STYLE[p.style] || 0;
      style[1] = Math.round(Math.max(0, Math.min(1, p.rain || 0)) * 100);
      for (let i = 0; i < 4; i++) extra[i] = idOf(D.extra[style[0]][i]);
      // Each style has its own default mid ramp (the bazaar's blocks are navy, not steel).
      if (style[0] === PARALLAX_STYLE.bazaar && p.mid === undefined) ramps[1] = idOf('hud_blue');
      parallax.skyRamp = ramps[0];
    },

    /**
     * Draw the groups for this view. Needs the Frame block bound. Leaves blend, depth test and
     * scissor off and unit 0 active.
     */
    draw(view) {
      const gl = ctx.gl;
      const n = parallax.rampTex ? parallax.count : 0;
      parallax.draws = n;
      if (n === 0) return;
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.enable(gl.SCISSOR_TEST);
      const prog = programs.use(PARALLAX_PROGRAM);
      const u = prog.u;
      parallax.rampTex.bind(0);
      gl.uniform1i(u.uRampTex, 0);
      gl.uniform4iv(u.uRamps, ramps);
      gl.uniform4iv(u.uZoneRamps, zoneRamps);
      gl.uniform4iv(u.uStyle, style);
      gl.uniform4iv(u.uExtra, extra);
      const wide = view.zoom < 1;
      if (ctx.generation !== gen) wasWide = true;
      for (let i = 0; i < n; i++) {
        const lx = view.camX * factors[i], ly = view.camY * factors[i];
        const ix = Math.floor(lx), iy = Math.floor(ly);
        parallax.frac[i * 2] = lx - ix; parallax.frac[i * 2 + 1] = ly - iy;
        fbo[i].bind();
        // The view window plus 2 texels: present reads at most 1 texel past it. A zoomed-out
        // camera (zoom < 1) shows the padding too, so then the whole target is drawn.
        if (wide) gl.scissor(0, 0, LOW_W, LOW_H);
        else {
          // Back from a zoomed-out view (or first frame, or a restored context): the padding still
          // holds an old city, and bloom's prefilter reads the whole target. Clear it once.
          if (wasWide) { gl.scissor(0, 0, LOW_W, LOW_H); gl.clearBufferfv(gl.COLOR, 0, CLEAR); }
          gl.scissor(PAD_X - 2, PAD_Y - 2, INTERNAL_W + 4, INTERNAL_H + 4);
        }
        gl.uniform1i(u.uLayer, i);
        origin[0] = ix - PAD_X; origin[1] = iy - PAD_Y; origin[2] = parallax.seed; origin[3] = view.tick;
        gl.uniform4fv(u.uLayerOrigin, origin);
        roomU[0] = parallax.roomW; roomU[1] = view.camIntX - ix;
        gl.uniform4fv(u.uRoom, roomU);
        drawFullscreen(ctx);
      }
      wasWide = wide; gen = ctx.generation;
      gl.disable(gl.SCISSOR_TEST);
      gl.activeTexture(gl.TEXTURE0);
    },
  };
  parallax.setBiome(null);
  return parallax;
}
