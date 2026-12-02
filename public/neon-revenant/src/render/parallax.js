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

/** Ramp names used when the biome gives none, and their ids in scaffold.json for tools with no palette. */
export const PARALLAX_DEFAULTS = Object.freeze({
  seed: 7,
  far: 'teal_haze', mid: 'steel', near: 'cable', hazard: 'hazard', beacon: 'danger_red',
  zones: Object.freeze(['neon_magenta', 'neon_cyan', 'neon_green']),
  ids: Object.freeze({ teal_haze: 20, steel: 1, cable: 10, hazard: 12, danger_red: 18, neon_magenta: 16, neon_cyan: 14, neon_green: 15 }),
});

export const PARALLAX_FS = `
// ---- lane C: parallax city ----
uniform sampler2D uRampTex;
uniform int uLayer;           // 0 far, 1 mid, 2 near
uniform vec4 uLayerOrigin;    // xy = layer px of low-res texel (0, 0), z = seed, w = tick
uniform ivec4 uRamps;         // far, mid, near, hazard
uniform ivec4 uZoneRamps;     // zone a, zone b, zone c, beacon
uniform vec4 uRoom;           // x = room width px (0: zones cycle every ZONE_W layer px), y = world x minus layer x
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

void main() {
  gSeed = int(uLayerOrigin.z);
  ivec2 f = ivec2(gl_FragCoord.xy);
  ivec2 p = f + ivec2(uLayerOrigin.xy);
  if (uLayer == 0) oColor = layerFar(p, vec2(f) - PV_PAD);
  else if (uLayer == 1) oColor = layerMid(p);
  else oColor = layerNear(p);
}
`;

export const PARALLAX_UNIFORMS = Object.freeze(['uRampTex', 'uLayer', 'uLayerOrigin', 'uRamps', 'uZoneRamps', 'uRoom']);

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
     *   { seed, groups, factors: [f0, f1, f2], far, mid, near, hazard, beacon, zones: [a, b, c] }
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
