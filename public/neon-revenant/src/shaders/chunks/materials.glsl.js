// shaders/chunks/materials.glsl.js: procedural surface materials. Lane F.
// Chunk 'materials' (needs 'contract'). Everything is evaluated per world pixel from integer
// hashes, so patterns are anchored to the world and never swim under a scrolling camera.
//
// Tone rule (G18, round-1 style review): the light quantizer adds `shade` to the lit level, so a
// material is only allowed these shade offsets relative to its base:
//   0 flat face, -1 seam / web / stain, +1 rivet or speckle highlight (under 8% of pixels),
//   +2 the 1 px top lip, -2 the 1 px under-edge or a mortar line.
// That is 5 adjacent ramp entries at one light level, and 3 on a flat face. `dither` stays at
// MAT_DITHER_FLAT (0.12) on big faces so band edges are narrow, not checker fields.
//
// Public GLSL:
//   struct PvMat { int ramp; int shade; float height; int flags; vec3 normal; float dither; float emissive; int emLevel; };
//   PvMat materialEx(int id, ivec2 worldPx, float sd, vec2 sn, vec4 edge);
//   void  material(int id, ivec2 worldPx, float sd, vec2 sn, out int ramp, out int shade, out float height, out int flags);
//   PvMat matBackWall(ivec2 worldPx, vec4 edge);
//   int   matLattice(vec2 f, float cell, bool vertical);   PvMat matGirder(int part, int baseShade);
//   int   matZoneRamp(float worldX);                        // colour zone of the room: left, centre, right
//   int   matLadder(vec2 f);                                // 16 px wide ladder cell: 0 hole, else part
//   PvMat matOneWay(int id, ivec2 wp, vec2 f, vec4 edge);   PvMat matHazard(ivec2 wp, vec2 f, bool fromTop);
// id = contracts.MATERIAL. sd = signed distance to the nearest open surface (negative inside, px).
// sn = unit outward direction to that surface, world space, y DOWN ((0,0) when deeper than 16 px).
// edge = distance in px from this pixel centre to the open face on the (left, top, right, bottom)
//        of the solid, 99 when that side continues into solid. The first row under a top face has
//        edge.y = 0.5.
// A returned ramp of -1 means "hole": the caller discards (gratings, lattice gaps).
//
// Ramp ids are not hard-coded: `uniform int uMatRamp[MR_COUNT]` holds palette ramp ids, filled by
// setMaterialUniforms() from palette.rampId(name). `uniform vec4 uMatLevel` = room width px,
// room height px, 0, 0 (colour zones split the room width in thirds: bible light script).

import { GFLAG, MATERIAL } from '../../contracts.js';

/** Slots of uMatRamp and the palette ramp name each one takes (scaffold.json names). */
export const MAT_RAMP_NAMES = Object.freeze([
  'steel', 'rust', 'concrete', 'cable', 'glass', 'hazard', 'void',
  'neon_magenta', 'neon_cyan', 'neon_green', 'danger_red', 'drone_shell', 'skin',
  'flame', 'neon_purple', 'hud_blue',
]);
export const MR = Object.freeze({ STEEL: 0, RUST: 1, CONCRETE: 2, CABLE: 3, GLASS: 4, HAZARD: 5, VOID: 6, ZONE_L: 7, ZONE_C: 8, ZONE_R: 9, RED: 10, SHELL: 11, PIPE: 12, FLAME: 13, PURPLE: 14, BLUE: 15, COUNT: 16 });
/** Fallback ids when no palette is given: the scaffold.json order (CONTRACTS 2.9). */
export const MAT_RAMP_DEFAULT = Object.freeze([1, 2, 3, 10, 11, 12, 0, 16, 14, 15, 18, 9, 4, 13, 17, 19]);
/** Room look themes (uMatLevel.z). */
export const MAT_THEME = Object.freeze({ STREET: 0, SEWER: 1, BAZAAR: 2, FOUNDRY: 3 });
/** Ramp slot overrides of the sewer theme (Undercroft): no magenta zone, green and cyan only. */
export const SEWER_RAMPS = Object.freeze({ zone_l: 'neon_green', zone_c: 'neon_green', zone_r: 'neon_cyan' });
/** Ramp slot overrides of Neon Bazaar and Foundry Deck (refs/locked/biome-bazaar.png, biome-foundry.png). */
export const BAZAAR_RAMPS = Object.freeze({ zone_l: 'neon_magenta', zone_c: 'neon_magenta', zone_r: 'neon_magenta' });
export const FOUNDRY_RAMPS = Object.freeze({ zone_l: 'flame', zone_c: 'flame', zone_r: 'flame' });
export const MATERIAL_UNIFORMS = Object.freeze(['uMatRamp', 'uMatLevel']);
export const MAT_DITHER_FLAT = 0.12;

/**
 * Ramp table for uMatRamp. `rampId` is palette.rampId; names it does not know keep the default.
 * `overrides` maps a slot name (MR key, lower or upper case) to a ramp name or id, for other biomes.
 * @param {((name:string) => number)|null} [rampId]
 * @param {{[slot:string]: string|number}} [overrides]
 * @returns {Int32Array}
 */
export function matRampTable(rampId, overrides) {
  const t = new Int32Array(MR.COUNT);
  for (let i = 0; i < MR.COUNT; i++) {
    let id = MAT_RAMP_DEFAULT[i];
    if (rampId) { try { const v = rampId(MAT_RAMP_NAMES[i]); if (v >= 0) id = v; } catch { /* keep default */ } }
    t[i] = id;
  }
  if (overrides) for (const k in overrides) {
    const slot = MR[k.toUpperCase()];
    if (slot === undefined || slot >= MR.COUNT) continue;
    const v = overrides[k];
    t[slot] = typeof v === 'number' ? v : (rampId ? rampId(v) : t[slot]);
  }
  return t;
}

/** Set the two material uniforms on a bound program. No allocation. */
export function setMaterialUniforms(gl, prog, table, levelWpx, levelHpx, theme) {
  if (prog.u.uMatRamp) gl.uniform1iv(prog.u.uMatRamp, table);
  if (prog.u.uMatLevel) gl.uniform4f(prog.u.uMatLevel, levelWpx, levelHpx, theme || 0, 0);
}

const M = MATERIAL;
const SOLID_FLAGS = GFLAG.OCCLUDER | GFLAG.RECV_SHADOW;

export const materials = `
// ---- materials (lane F) ----
const int MR_STEEL = ${MR.STEEL}; const int MR_RUST = ${MR.RUST}; const int MR_CONCRETE = ${MR.CONCRETE};
const int MR_CABLE = ${MR.CABLE}; const int MR_GLASS = ${MR.GLASS}; const int MR_HAZARD = ${MR.HAZARD};
const int MR_VOID = ${MR.VOID}; const int MR_ZONE_L = ${MR.ZONE_L}; const int MR_ZONE_C = ${MR.ZONE_C};
const int MR_ZONE_R = ${MR.ZONE_R}; const int MR_RED = ${MR.RED}; const int MR_SHELL = ${MR.SHELL}; const int MR_PIPE = ${MR.PIPE};
const int MR_FLAME = ${MR.FLAME}; const int MR_PURPLE = ${MR.PURPLE}; const int MR_BLUE = ${MR.BLUE};
const float MAT_DITHER = ${MAT_DITHER_FLAT};
uniform int uMatRamp[${MR.COUNT}];
uniform vec4 uMatLevel;

struct PvMat { int ramp; int shade; float height; int flags; vec3 normal; float dither; float emissive; int emLevel; };

PvMat matNew(int rampSlot, int shade, float height, int flags) {
  return PvMat(uMatRamp[rampSlot], shade, height, flags, vec3(0.0, 0.0, 1.0), MAT_DITHER, 0.0, 0);
}
PvMat matHole() { PvMat m = matNew(MR_VOID, 0, 0.0, 0); m.ramp = -1; return m; }
int matMod(int a, int b) { return a - b * int(floor(float(a) / float(b))); }
// Sparse speckle: frac of pixels, half one level down, half one level up.
int matSpeck(ivec2 wp, float frac) {
  float h = pvRand2(wp);
  return h < frac * 0.5 ? -1 : (h < frac ? 1 : 0);
}
// Colour zone of the room (bible: magenta left, teal centre, green right for Scaffold Row).
int matZoneRamp(float worldX) {
  float t = worldX / max(uMatLevel.x, 1.0);
  return uMatRamp[t < 0.34 ? MR_ZONE_L : (t < 0.67 ? MR_ZONE_C : MR_ZONE_R)];
}
// Edge bevel: the outer 2 px of a solid turn toward the open side so lights catch lips.
void matBevel(inout PvMat m, float sd, vec2 sn) {
  if (sd > -2.0 && dot(sn, sn) > 0.25) {
    vec4 b = pvBevel(sd, sn, 2.0);
    m.normal = b.xyz;
  }
}
// The accents every solid shares: 1 px top lip +2, 1 px under-edge -2, side faces -1.
void matEdges(inout PvMat m, vec4 e) {
  if (e.y < 1.0) m.shade = 2;
  else if (e.w < 1.0) m.shade = -2;
  else if (e.x < 1.0 || e.z < 1.0) m.shade = min(m.shade, -1);
}
// Riveted lip: rows 0..4 under a top face. Returns true when it wrote the shade.
bool matLip(inout PvMat m, ivec2 wp, float top) {
  if (top >= 5.0) return false;
  int r = int(top);
  int k = wp.x & 7;
  if (r == 0) m.shade = 2;
  else if (r == 4) m.shade = -1;
  else if (r == 2 && k == 3) m.shade = 1;
  else if (r == 3 && k == 3) m.shade = -1;
  else m.shade = 0;
  return true;
}

int matTheme() { return int(uMatLevel.z + 0.5); }
bool matSewer() { return matTheme() == ${MAT_THEME.SEWER}; }
bool matBazaar() { return matTheme() == ${MAT_THEME.BAZAAR}; }
bool matFoundry() { return matTheme() == ${MAT_THEME.FOUNDRY}; }
// A fixed colour that ignores the lights: ramp slot and level 0..7, no bloom of its own.
void matFlat(inout PvMat m, int slot, int level, float em) {
  m.ramp = uMatRamp[slot]; m.emLevel = level; m.shade = level - 5; m.emissive = em; m.flags |= GF_UNLIT; m.dither = 0.0;
}
// Lit lip (round-3 finding 6): the 1 px walking surface glows in the colour of the room zone, with a
// light edge under it, so every floor and walkway reads above whatever is behind it. Underground the
// lip is broken into green and dull yellow dashes (refs/locked/biome-undercroft.png).
void matLitLip(inout PvMat m, ivec2 wp, float top) {
  if (top >= 2.0) return;
  if (top >= 1.0) { m.shade = 2; return; }
  float h = pvRand2(ivec2(wp.x >> 3, wp.y >> 4));
  m.ramp = matZoneRamp(float(wp.x));
  m.emLevel = h < 0.22 ? 3 : 4;
  if (matSewer() && h > 0.74) { m.ramp = uMatRamp[MR_HAZARD]; m.emLevel = 5; }
  if (matFoundry()) m.emLevel = h < 0.22 ? 2 : 3;               // a heat-lit deck edge, under the slag's value
  m.shade = m.emLevel - 5; m.emissive = 1.0; m.flags |= GF_UNLIT; m.dither = 0.0;
}
// Wet floor (reference: streak reflections): thin broken vertical smears of the zone light under the
// lip of a thick floor. World anchored, static.
void matWetSmear(inout PvMat m, ivec2 wp, float top) {
  if (top < 5.0 || top >= 15.0) return;
  float h = pvRand2(ivec2(wp.x, (wp.y >> 4) + 311));
  if (h > 0.11) return;
  float len = 3.0 + h * 90.0;
  int r = int(top);
  if (top - 5.0 > len || (r & 3) == 3) return;
  m.ramp = matZoneRamp(float(wp.x));
  m.emLevel = top < 8.0 ? 3 : 2;
  m.shade = m.emLevel - 5; m.emissive = 0.8; m.flags |= GF_UNLIT; m.dither = 0.0;
}

// -- plate metal: bonded 32x16 panels, seams, corner rivets, 5% speckle. A slab one tile thick
//    becomes a girder section: riveted lip, recessed web with stiffener ribs, bottom flange.
void matPlate(ivec2 wp, float sd, vec2 sn, vec4 e, inout PvMat m) {
  m.ramp = uMatRamp[MR_STEEL];
  bool thin = e.y < 17.0 && e.w < 17.0;
  if (thin) {
    int r = int(e.y);
    if (!matLip(m, wp, e.y)) {
      int k = wp.x & 15;
      if (r < 11) {
        // Riveted truss: a post with a gusset every 32 px, X braces over a dark recess between.
        int p = wp.x & 31;
        int u = wp.x & 15, v = r - 5;
        bool brace = abs(u - (v * 3 - 1)) <= 1 || abs((15 - u) - (v * 3 - 1)) <= 1;
        if (p < 4) { m.shade = p == 0 ? 1 : (p == 3 ? -2 : 0); if (p == 1 && (v == 1 || v == 4)) m.shade = 2; }
        else if ((p < 6 || p > 29) && (v == 0 || v == 5)) m.shade = 0;
        else if (brace) m.shade = abs(u - (v * 3 - 1)) <= 0 ? 1 : 0;
        else { m.ramp = uMatRamp[MR_VOID]; m.shade = -3; m.height -= 4.0; }
      }
      else if (r == 11) m.shade = 1;
      else if (r == 12) m.shade = (wp.x & 7) == 3 ? 2 : 0;
      else if (r == 13) m.shade = (wp.x & 7) == 3 ? -2 : 0;
      else if (r == 14) m.shade = -1;
      else m.shade = -2;
    }
    if (e.x < 1.0 || e.z < 1.0) m.shade = min(m.shade, -1);
  } else {
    int row = wp.y >> 4;
    int px = (wp.x + (row & 1) * 16) & 31;
    int py = wp.y & 15;
    int s = 0;
    if (px == 0 || py == 0) s = -1;
    else if ((px == 3 || px == 29) && (py == 3 || py == 12)) s = 1;
    else if ((px == 3 || px == 29) && (py == 4 || py == 13)) s = -1;
    else s = matSpeck(wp, 0.05);
    m.shade = s;
    if (!matLip(m, wp, e.y)) matEdges(m, e);
  }
  // Rain pools on top faces: the top 4 px reflect what is above them (composite wet streaks).
  if (e.y < 4.0) m.flags |= GF_WET;
  matBevel(m, sd, sn);
  if (!thin) matWetSmear(m, wp, e.y);
  matLitLip(m, wp, e.y);
}

// -- concrete: 48x32 pour panels, tie holes, hard-edged drip stains, 5% speckle.
void matConcrete(ivec2 wp, float sd, vec2 sn, vec4 e, inout PvMat m) {
  m.ramp = uMatRamp[MR_CONCRETE];
  int px = matMod(wp.x, 48), py = wp.y & 31;
  int s = 0;
  if (px == 0 || py == 0) s = -1;
  else if ((px == 12 || px == 36) && (py == 8 || py == 24)) s = -2;
  else if (pvValueNoise(vec2(wp) / vec2(9.0, 30.0)) > 0.66) s = -1;
  else s = matSpeck(wp, 0.05);
  m.shade = s;
  matEdges(m, e);
  m.dither = 0.15;
  // A concrete floor holds water deeper than a steel lip: the top 14 px take streak reflections.
  if (e.y < 14.0) m.flags |= GF_WET;
  matBevel(m, sd, sn);
  matWetSmear(m, wp, e.y);
  matLitLip(m, wp, e.y);
}

// -- brick: 8x4 running bond, dark mortar, per-brick tone, a few missing bricks.
void matBrick(ivec2 wp, float sd, vec2 sn, vec4 e, inout PvMat m) {
  m.ramp = uMatRamp[MR_RUST];
  int row = wp.y >> 2;
  int bx = wp.x + (row & 1) * 4;
  int px = bx & 7, py = wp.y & 3;
  float h = pvRand2(ivec2(bx >> 3, row));
  int s = h < 0.03 ? -2 : (h < 0.25 ? -1 : (h > 0.86 ? 1 : 0));
  if (py == 3 || px == 7) s = -2;
  m.shade = s;
  matEdges(m, e);
  m.dither = 0.08;
  matBevel(m, sd, sn);
  // Underground, every walking surface is a fat rusty main (refs/locked/biome-undercroft.png).
  if (matSewer() && e.y < 8.0) {
    int r = int(e.y), cx = wp.x & 31;
    m.ramp = uMatRamp[MR_PIPE];
    m.shade = r <= 2 ? 0 : (r <= 4 ? -1 : (r <= 6 ? -2 : -3));
    if (r == 2 && (wp.x & 7) < 5) m.shade = 1;
    if (pvRand2(ivec2(wp.x >> 1, wp.y >> 1)) < 0.16) { m.ramp = uMatRamp[MR_RUST]; m.shade = r < 4 ? 0 : -2; }
    if (cx < 3 && r < 7) { m.ramp = uMatRamp[MR_SHELL]; m.shade = cx == 1 ? 0 : -2; }
    m.flags |= GF_WET;
    float ny = 1.0 - e.y / 3.5;
    m.normal = normalize(vec3(0.0, ny * 0.8, 0.7));
  }
  matLitLip(m, wp, e.y);
}

// -- grating: a framed 16 px panel of bars with real holes. Light passes, so no OCCLUDER.
void matGrating(ivec2 wp, float sd, vec2 sn, vec4 e, inout PvMat m) {
  m.ramp = uMatRamp[MR_STEEL];
  m.flags = GF_RECV_SHADOW;
  int fx = wp.x & 15, fy = wp.y & 15;
  bool frame = fx < 2 || fx > 13 || fy < 2 || fy > 13;
  if (frame) m.shade = (fy == 0 || fx == 0) ? 1 : ((fy == 15 || fx == 15) ? -1 : 0);
  else if ((fy & 3) == 2) m.shade = 0;
  else if ((fx & 3) == 2) m.shade = -1;
  else { m.ramp = -1; return; }
  m.height -= 3.0;
  if (e.y < 1.0) m.shade = 2; else if (e.w < 1.0) m.shade = -2;
  m.dither = 0.0;
}

// -- pipework: three stacked horizontal pipes per tile with flange collars every 32 px.
void matPipes(ivec2 wp, float sd, vec2 sn, vec4 e, inout PvMat m) {
  int py = wp.y & 15, px = wp.x & 31;
  int r, n; int slot = MR_STEEL;
  if (py < 6) { r = py; n = 6; }
  else if (py == 6 || py == 11) { r = -1; n = 1; }
  else if (py < 11) { r = py - 7; n = 4; slot = MR_RUST; }
  else { r = py - 12; n = 4; }
  if (r < 0) { m.ramp = uMatRamp[MR_CABLE]; m.shade = -2; m.height -= 4.0; }
  else {
    m.ramp = uMatRamp[slot];
    float t = (float(r) + 0.5) / float(n);            // 0 top .. 1 bottom of the pipe
    int s = t < 0.4 ? (r == 0 && n == 6 ? 0 : 1) : (t < 0.7 ? 0 : (r == n - 1 ? -2 : -1));
    if (px < 2) s = min(s + 1, 1); else if (px == 2) s = max(s - 1, -2);
    m.shade = s;
    float ny = 1.0 - 2.0 * t;
    m.normal = normalize(vec3(0.0, ny * 0.9, sqrt(max(1.0 - ny * ny * 0.81, 0.05))));
  }
  if (e.y < 1.0) m.shade = 2; else if (e.w < 1.0) m.shade = -2;
  m.dither = 0.0;
}

// -- neon trim: dark housing with an emissive strip that follows the surface 2 to 5 px in.
//    Hot core (ramp level 7) between two level 5 rows, in the colour of the room zone.
void matNeon(ivec2 wp, float sd, vec2 sn, vec4 e, inout PvMat m) {
  m.ramp = uMatRamp[MR_STEEL];
  m.shade = -1;
  float d = -sd;
  if (d >= 2.0 && d < 5.0) {
    m.ramp = matZoneRamp(float(wp.x));
    bool core = d >= 3.0 && d < 4.0;
    m.emLevel = core ? 7 : 5;
    m.emissive = core ? 6.0 : 3.5;
    m.shade = core ? 2 : 0;
    m.flags |= GF_UNLIT;
    m.dither = 0.0;
    return;
  }
  if (d < 1.0) m.shade = e.y < 1.0 ? 1 : -2;
  else if (d >= 5.0 && d < 6.0) m.shade = -2;
  matBevel(m, sd, sn);
}

void matGlass(ivec2 wp, float sd, vec2 sn, vec4 e, inout PvMat m) {
  if ((wp.x & 15) == 0 || (wp.y & 15) == 0) { m.ramp = uMatRamp[MR_STEEL]; m.shade = 0; }
  else { m.ramp = uMatRamp[MR_GLASS]; m.shade = ((wp.x + wp.y) & 31) < 3 ? 0 : -1; m.height -= 2.0; }
  matEdges(m, e);
  m.dither = 0.0;
}

void matCables(ivec2 wp, float sd, vec2 sn, vec4 e, inout PvMat m) {
  m.ramp = uMatRamp[MR_CABLE];
  int wob = int(floor(pvValueNoise(vec2(float(wp.x) / 14.0, float(wp.y >> 2))) * 4.0));
  int v = (wp.y + wob) & 3;
  m.shade = v == 0 ? 1 : (v == 3 ? -1 : 0);
  matEdges(m, e);
  m.dither = 0.0;
}

void matDirt(ivec2 wp, float sd, vec2 sn, vec4 e, inout PvMat m) {
  m.ramp = uMatRamp[MR_RUST];
  int s = pvValueNoise(vec2(wp) / vec2(13.0, 7.0)) > 0.6 ? -1 : 0;
  int k = matSpeck(wp, 0.1);
  m.shade = k != 0 ? k : s;
  matEdges(m, e);
  m.dither = 0.2;
  matBevel(m, sd, sn);
}

void matWood(ivec2 wp, float sd, vec2 sn, vec4 e, inout PvMat m) {
  m.ramp = uMatRamp[MR_RUST];
  int row = wp.y >> 2, py = wp.y & 3;
  int px = matMod(wp.x + row * 11, 24);
  int s = pvRand2(ivec2(wp.x >> 2, row)) < 0.25 ? -1 : 0;
  if (py == 3 || px == 0) s = -2;
  else if (px == 2 && py == 1) s = 1;
  m.shade = s;
  matEdges(m, e);
  m.dither = 0.0;
  matBevel(m, sd, sn);
}

// -- Neon Bazaar (refs/locked/biome-bazaar.png): thick solids are stacked shipping containers on a
//    96x48 grid, each in one of five paints; thin slabs are purple decks with a pink dash course.
void matContainer(ivec2 wp, float sd, vec2 sn, vec4 e, inout PvMat m) {
  bool thin = e.y < 17.0 && e.w < 17.0;
  if (thin) {
    int r = int(e.y);
    m.ramp = uMatRamp[MR_STEEL];
    if (!matLip(m, wp, e.y)) {
      if (r < 8) m.shade = r == 5 ? 1 : 0;
      else if (r < 11 && matMod(wp.x, 24) < 14) { m.ramp = uMatRamp[MR_PURPLE]; m.shade = r == 8 ? -2 : -3; }
      else m.shade = r == 15 ? -2 : -1;
    }
    matLitLip(m, wp, e.y);
    if (e.y < 4.0) m.flags |= GF_WET;
    return;
  }
  int row = int(floor(float(wp.y) / 48.0));
  int ox = wp.x + (row & 1) * 40;
  int cx = int(floor(float(ox) / 96.0));
  int lx = ox - cx * 96, ly = wp.y - row * 48;
  float h = pvRand2(ivec2(cx, row + 41));
  int paint = h < 0.24 ? MR_ZONE_L : (h < 0.46 ? MR_BLUE : (h < 0.66 ? MR_PURPLE : (h < 0.82 ? MR_GLASS : MR_RUST)));
  int base = paint == MR_ZONE_L ? -3 : (paint == MR_PURPLE ? -3 : (paint == MR_BLUE ? -3 : -2));
  m.ramp = uMatRamp[paint];
  int s;
  if (ly < 4) s = ly == 0 ? base + 2 : (ly == 3 ? base - 1 : base + 1);                  // top rail
  else if (ly >= 44) s = ly == 47 ? base - 2 : (ly == 44 ? base + 1 : base);             // bottom rail
  else if (lx < 4 || lx >= 92) s = (lx == 0 || lx == 92) ? base + 1 : (lx == 95 || lx == 3 ? base - 2 : base);
  else { int k = lx & 7; s = k < 2 ? base - 1 : (k == 2 ? base + 1 : base); m.height -= (k < 2 ? 2.0 : 0.0); }
  if ((lx == 30 || lx == 62) && ly >= 6 && ly < 42) s = base + 1;                        // door bars
  if ((lx >= 27 && lx < 34 || lx >= 59 && lx < 66) && ly >= 24 && ly < 27) s = base - 2; // latches
  if (e.x < 1.0 || e.z < 1.0) s = min(s, base - 1);
  m.shade = s; m.dither = 0.05;
  if (e.y < 1.0) m.shade = base + 3;
  matBevel(m, sd, sn);
  matLitLip(m, wp, e.y);
  if (e.y < 4.0) m.flags |= GF_WET;
}
// -- Foundry Deck (refs/locked/biome-foundry.png): dark iron. Thin slabs are deck beams with a row
//    of rectangular slots; thick mass is bolted 32x32 plate with the odd hot seam.
void matIron(ivec2 wp, float sd, vec2 sn, vec4 e, inout PvMat m) {
  m.ramp = uMatRamp[MR_STEEL];
  bool thin = e.y < 17.0 && e.w < 17.0;
  if (thin) {
    int r = int(e.y), k = matMod(wp.x, 24);
    if (!matLip(m, wp, e.y)) {
      if (r == 5) m.shade = -2;
      else if (r < 12) { bool slot = k >= 4 && k < 21 && r >= 7 && r < 11; m.shade = slot ? -3 : (k == 1 ? 1 : 0); if (slot) m.height -= 3.0; if (slot && r == 10) m.shade = -1; }
      else if (r == 12) m.shade = 1;
      else if (r == 15) { m.ramp = uMatRamp[MR_RUST]; m.shade = -2; }
      else m.shade = (k == 12 && r == 13) ? 1 : -1;
    }
  } else {
    int px = wp.x & 31, py = wp.y & 31;
    float h = pvRand2(wp >> 5);
    if (h < 0.35) m.ramp = uMatRamp[MR_RUST];
    int s = -1;
    if (px == 0 || py == 0) s = -3;
    else if (py == 1 || px == 1) s = 0;
    else if ((px == 4 || px == 27) && (py == 4 || py == 27)) s = 1;
    else if (h > 0.84 && px > 7 && px < 25 && py > 9 && py < 23) s = (py & 3) == 2 ? -3 : -1;   // vent
    else s = -1 + min(matSpeck(wp, 0.05), 0);
    m.shade = s;
    if (!matLip(m, wp, e.y)) matEdges(m, e);
    if (h > 0.93 && px == 0 && py > 6 && py < 22) matFlat(m, MR_FLAME, py > 10 && py < 18 ? 3 : 2, 1.1);
  }
  matBevel(m, sd, sn);
  matLitLip(m, wp, e.y);
}

PvMat materialEx(int id, ivec2 wp, float sd, vec2 sn, vec4 e) {
  PvMat m = matNew(MR_STEEL, 0, 8.0, ${SOLID_FLAGS});
  if (matBazaar() && id == ${M.CONCRETE}) matContainer(wp, sd, sn, e, m);
  else if (matFoundry() && id == ${M.DIRT}) matIron(wp, sd, sn, e, m);
  else if (id == ${M.PLATE_METAL}) matPlate(wp, sd, sn, e, m);
  else if (id == ${M.CONCRETE}) matConcrete(wp, sd, sn, e, m);
  else if (id == ${M.BRICK}) matBrick(wp, sd, sn, e, m);
  else if (id == ${M.GRATING}) matGrating(wp, sd, sn, e, m);
  else if (id == ${M.PIPEWORK}) matPipes(wp, sd, sn, e, m);
  else if (id == ${M.NEON_TRIM}) matNeon(wp, sd, sn, e, m);
  else if (id == ${M.GLASS_PANEL}) matGlass(wp, sd, sn, e, m);
  else if (id == ${M.CABLE_MASS}) matCables(wp, sd, sn, e, m);
  else if (id == ${M.DIRT}) matDirt(wp, sd, sn, e, m);
  else if (id == ${M.WOOD}) matWood(wp, sd, sn, e, m);
  else matPlate(wp, sd, sn, e, m);
  return m;
}

// The CONTRACTS signature. Edge distances are rebuilt from sd and sn (axis faces only).
void material(int id, ivec2 worldPx, float sd, vec2 sn, out int ramp, out int shade, out float height, out int flags) {
  vec4 e = vec4(99.0);
  float d = -sd;
  if (sn.x < -0.7) e.x = d; else if (sn.x > 0.7) e.z = d;
  if (sn.y < -0.7) e.y = d; else if (sn.y > 0.7) e.w = d;
  PvMat m = materialEx(id, worldPx, sd, sn, e);
  ramp = m.ramp; shade = m.shade; height = m.height; flags = m.flags;
}

// -- background wall (BACK.WALL): three tones only, two below the play layer's base.
PvMat matBackWall(ivec2 wp, vec4 e) {
  PvMat m = matNew(MR_STEEL, -2, 0.0, GF_RECV_SHADOW);
  if (matBazaar()) {
    // Navy tenement wall: tall pilasters, shutter slats, a few dim warm and cyan windows.
    int cx = int(floor(float(wp.x) / 40.0)), cy = wp.y >> 5;
    int px = wp.x - cx * 40, py = wp.y & 31;
    float h = pvRand2(ivec2(cx + 13, cy + 61));
    m.ramp = uMatRamp[MR_BLUE];
    int s = -4;
    if (px < 3) s = px == 0 ? -3 : -4;
    else if (py == 0) s = -3;
    else if (h < 0.3 && px >= 9 && px < 31 && py >= 7 && py < 27) s = (py & 3) == 0 ? -3 : -5;
    else if (h > 0.9 && px >= 14 && px < 26 && py >= 9 && py < 21) {
      if (px == 20 || py == 15) s = -5;
      else { matFlat(m, h > 0.95 ? MR_HAZARD : MR_ZONE_L, h > 0.95 ? 3 : 1, 0.35); return m; }
    }
    if (pvRand2(ivec2(cx, 7)) < 0.3) { m.ramp = uMatRamp[MR_PURPLE]; s = max(s, -4); }
    if (e.y < 1.0) s = -2; else if (e.w < 1.0 || e.x < 1.0 || e.z < 1.0) s = -5;
    m.shade = s; m.dither = 0.06;
    return m;
  }
  if (matFoundry()) {
    // Furnace hall wall: a fine square tile grid, brown, warmer toward the slag at the bottom.
    int px = wp.x & 15, py = wp.y & 15;
    ivec2 big = wp >> 6;
    float h = pvRand2(big + ivec2(5, 29));
    m.ramp = uMatRamp[MR_RUST];
    int s = -2;
    if (px == 0 || py == 0) s = -3;
    else if (h < 0.3) { m.ramp = uMatRamp[MR_STEEL]; s = -2; }
    else s += min(matSpeck(wp, 0.06), 0);
    if ((wp.x & 127) < 5) { m.ramp = uMatRamp[MR_STEEL]; s = (wp.x & 127) == 0 ? -1 : -3; }   // columns
    float low = uMatLevel.y - float(wp.y);                     // px above the room floor
    if (low < 150.0 && s > -3 && pvRand2(ivec2(wp.x >> 4, wp.y >> 4)) > low / 150.0) { m.ramp = uMatRamp[MR_RUST]; s += 1; }
    if (e.y < 1.0) s = -1; else if (e.w < 1.0 || e.x < 1.0 || e.z < 1.0) s = -3;
    m.shade = s; m.dither = 0.06;
    return m;
  }
  if (matSewer()) {
    // Deep dark recesses: arched culverts in the wall on a 112x64 grid, with a brick rim.
    int ax = int(floor(float(wp.x) / 112.0)), ay = wp.y >> 6;
    if (pvRand2(ivec2(ax + 3, ay + 17)) < 0.42) {
      vec2 q = vec2(float(wp.x - ax * 112) - 56.0, float(wp.y & 63) - 34.0);
      float d = q.y < 0.0 ? length(q) - 24.0 : max(abs(q.x) - 24.0, q.y - 26.0);
      if (d < 0.0) {
        m.ramp = uMatRamp[MR_VOID]; m.shade = -4; m.dither = 0.0;
        if (q.y > 10.0 && abs(mod(q.x + 24.0, 8.0) - 4.0) < 0.9) m.shade = -2;        // grille bars
        return m;
      }
      if (d < 5.0) {
        m.ramp = uMatRamp[MR_RUST];
        float a = q.y < 0.0 ? atan(q.y, q.x + 1e-4) * 28.0 : q.y;
        m.shade = (d > 4.0 || mod(a, 8.0) < 1.0) ? -3 : (d < 1.0 ? 0 : -1); m.dither = 0.0;
        return m;
      }
    }
    // Rust-brown brickwork breaks the teal tile in broad patches.
    if (pvValueNoise(vec2(wp) / vec2(70.0, 44.0) + 9.0) > 0.5) {
      int row = wp.y >> 3, bx = wp.x + (row & 1) * 8;
      float h = pvRand2(ivec2(bx >> 4, row));
      m.ramp = uMatRamp[MR_RUST];
      int s = h < 0.2 ? -3 : (h > 0.85 ? -1 : -2);
      if ((wp.y & 7) == 0 || (bx & 15) == 0) s = -3;
      if (e.y < 1.0) s = -1; else if (e.w < 1.0 || e.x < 1.0 || e.z < 1.0) s = -3;
      m.shade = s; m.dither = 0.08;
      return m;
    }
    // Underground: big dim teal tiles, one calm value so walkways and pipes stand off it.
    int row = wp.y >> 4;
    int tx = (wp.x + (row & 1) * 12) % 24, ty = wp.y & 15;
    float h = pvRand2(ivec2((wp.x + (row & 1) * 12) / 24, row + 97));
    m.ramp = uMatRamp[MR_GLASS];
    int s = h < 0.18 ? -3 : -2;
    if (tx == 0 || ty == 0) s = -3;
    else if (ty == 1 && h > 0.6) s = -1;
    else if (h > 0.93 && ty > 3 && ty < 12 && tx > 5 && tx < 19) s = (ty & 2) == 0 ? -3 : -1;
    if (e.y < 1.0) s = -1; else if (e.w < 1.0 || e.x < 1.0 || e.z < 1.0) s = -3;
    m.shade = s; m.dither = 0.08;
    return m;
  }
  int px = wp.x & 31, py = wp.y & 31;
  ivec2 panel = wp >> 5;
  float h = pvRand2(panel + ivec2(71, 13));
  // About a third of the panels are rust-brown plate between the blue-black steel ones (round-2
  // style 4b): whole columns mostly, with a few single panels, so the towers are not one hue.
  bool rust = pvRand2(ivec2(panel.x, 5)) < 0.22 || h > 0.92;
  if (rust) m.ramp = uMatRamp[MR_RUST];
  int s = -2;
  if (px == 0 || py == 0) s = -3;
  else if (py == 1) s = -1;                                         // lit top edge of each panel row
  else if ((px == 3 || px == 28) && (py == 3 || py == 28)) s = -1;
  else if (h < 0.14 && px >= 8 && px < 24 && py >= 9 && py < 23) s = (py & 3) == 1 ? -3 : ((py & 3) == 2 ? -1 : -2);
  else if (h > 0.8 && (px == 20 || px == 21)) s = px == 20 ? -1 : -3;
  else if (pvValueNoise(vec2(wp) / vec2(11.0, 40.0)) > 0.78) s = -3;
  else s += matSpeck(wp, 0.07);                                     // 7% speckle, one level up or down
  if (e.y < 1.0) s = -1; else if (e.w < 1.0 || e.x < 1.0 || e.z < 1.0) s = -3;
  // The rust ramp is a step lighter than steel at the same level; hold the wall at one value.
  // Floor -3, so rust spans 6 adjacent entries over back wall and props, as steel does (G18).
  m.shade = rust ? max(s - 1, -3) : s;
  m.dither = 0.1;
  return m;
}

// -- lattice girder cell: X brace between two rails with a tie plate at each cell boundary.
//    f = position inside the girder, px; cell = girder width. 0 hole, 1 rail lit edge, 2 rail,
//    3 rail dark edge, 4 brace, 5 tie plate, 6 rivet.
int matLattice(vec2 f, float cell, bool vertical) {
  vec2 q = vertical ? f : f.yx;
  float a = q.x;                       // across the girder, 0..cell
  float b = mod(q.y, cell);            // along it
  float rail = cell >= 24.0 ? 4.0 : 3.0;
  if (a < rail || a >= cell - rail) {
    float k = a < rail ? a : cell - a;
    if (b < 2.0 && k > 1.0 && k < 2.0) return 6;
    return k < 1.0 ? (a < rail ? 1 : 3) : (k >= rail - 1.0 ? (a < rail ? 3 : 1) : 2);
  }
  if (b < 2.0) return 5;
  float u = (a - rail) / (cell - 2.0 * rail);
  float v = (b - 2.0) / (cell - 2.0);
  float w = 1.1 / (cell - 2.0 * rail);
  if (abs(u - v) < w || abs(u - (1.0 - v)) < w) return 4;
  return 0;
}
PvMat matGirder(int part, int baseShade) {
  PvMat m = matNew(MR_STEEL, baseShade, 2.0, GF_RECV_SHADOW);
  if (part == 0) { m.ramp = -1; return m; }
  m.shade = baseShade + (part == 1 ? 1 : (part == 3 || part == 4 ? -1 : (part == 6 ? 1 : 0)));
  if (part == 4) m.height = 1.0;
  m.dither = 0.0;
  return m;
}

// -- ladder cell, 16 px wide: rails at x 3..4 and 11..12, a 2 px rung every 8 px.
//    0 hole, 1 rail light, 2 rail dark, 3 rung top, 4 rung under, 5 outline.
//    Round-3 finding 6: the lit edges are unlit (they keep their value in the dark) and a 1 px dark
//    outline outside each rail separates the ladder from whatever is behind it.
int matLadder(vec2 f) {
  int x = int(f.x) & 15, y = int(f.y) & 7;
  if (x == 3 || x == 11) return 1;
  if (x == 4 || x == 12) return 2;
  if (x == 2 || x == 13) return 5;
  if (x > 4 && x < 11) { if (y == 2) return 3; if (y == 3) return 4; if (y == 4) return 5; }
  return 0;
}
PvMat matLadderMat(int part) {
  PvMat m = matNew(MR_SHELL, 0, 4.0, GF_RECV_SHADOW);
  if (part == 0) { m.ramp = -1; return m; }
  m.shade = part == 1 || part == 3 ? 2 : 0;
  if (part == 1 || part == 3) { m.shade = 0; m.flags |= GF_UNLIT; if (part == 3) m.shade = -1; }
  if (part == 5) { m.ramp = uMatRamp[MR_VOID]; m.shade = -3; }
  m.dither = 0.0;
  return m;
}

// -- one-way slab: a 5 px riveted plate at the top of the cell, a gusset under every second tile.
//    e = (left, top, right, bottom) of the plate; left/right 99 when the slab continues.
PvMat matOneWay(int id, ivec2 wp, vec2 f, vec4 e) {
  PvMat m = matNew(id == ${M.WOOD} ? MR_RUST : MR_STEEL, 0, 6.0, ${SOLID_FLAGS});
  if (f.y < 5.0) {
    int r = int(f.y), k = wp.x & 7;
    m.shade = r == 0 ? 2 : (r == 4 ? -2 : (r == 3 ? -1 : ((r == 1 && k == 3) ? 1 : ((r == 2 && k == 3) ? -1 : 0))));
    if (e.x < 1.0 || e.z < 1.0) m.shade = min(m.shade, -1);
    if (r < 3) m.flags |= GF_WET;
    if (r == 0) m.normal = normalize(vec3(0.0, 0.7, 0.7));
    m.dither = 0.0;
    matLitLip(m, wp, f.y);
    return m;
  }
  if (matSewer() && id != ${M.WOOD}) {
    // Catwalk frame: a lower chord with a post every 8 px.
    if (f.y >= 9.0 && f.y < 11.0) { m.shade = f.y < 10.0 ? 1 : -1; m.flags = GF_RECV_SHADOW; m.dither = 0.0; return m; }
    if (f.y < 9.0 && (wp.x & 7) < 2) { m.shade = (wp.x & 7) == 0 ? 0 : -1; m.flags = GF_RECV_SHADOW; m.dither = 0.0; return m; }
    m.ramp = -1;
    return m;
  }
  if (matFoundry()) {
    // Deck beam under the grate: slots between two flanges.
    if (f.y < 10.0) {
      int k = matMod(wp.x, 24); int r = int(f.y);
      if (k >= 4 && k < 21 && r >= 6 && r < 9) { m.ramp = -1; return m; }
      m.ramp = uMatRamp[MR_STEEL]; m.shade = r == 9 ? -2 : (k == 1 ? 1 : 0); m.flags = GF_RECV_SHADOW; m.dither = 0.0;
      return m;
    }
    m.ramp = -1; return m;
  }
  // Heavy riveted truss (round-4 finding): a post with gusset plates every 32 px, X braces in each
  // 16 px bay and a riveted bottom chord. The bays are real holes: the city shows through.
  m.ramp = uMatRamp[MR_STEEL]; m.flags = GF_RECV_SHADOW; m.dither = 0.0; m.height = 3.0;
  int r = int(f.y), p = wp.x & 31, u = wp.x & 15, v = r - 5;
  if (r >= 12 && r < 15) {
    m.shade = r == 12 ? 1 : (r == 13 ? 0 : -2);
    if (r == 13 && (wp.x & 7) == 3) m.shade = 2;
    return m;
  }
  if (r >= 15) { if (p < 7 || p > 29) { m.shade = -2; return m; } m.ramp = -1; return m; }
  if (p < 4) { m.shade = p == 0 ? 1 : (p == 3 ? -2 : 0); if (p == 1 && (v == 1 || v == 5)) m.shade = 2; return m; }
  if ((p < 7 || p > 29) && (v <= 1 || v >= 5)) { m.shade = v <= 1 ? 0 : -1; return m; }
  int a = u - (v * 2 + 1), b = (15 - u) - (v * 2 + 1);
  if (a == 0 || a == 1 || b == 0 || b == 1) { m.shade = (a == 0 || b == 0) ? 0 : -1; return m; }
  m.ramp = -1;
  return m;
}

// -- hazard: a row of 8 px steel teeth with glowing red tips. fromTop hangs them from a ceiling.
PvMat matHazard(ivec2 wp, vec2 f, bool fromTop) {
  PvMat m = matNew(MR_STEEL, 0, 5.0, GF_RECV_SHADOW);
  if (matFoundry() && !fromTop) {
    // Molten slag channel: a hot skin that heaves, a flowing orange body, dark crust rafts.
    int t = int(floor(uTime.x / 8.0));
    float sy = 3.0 + floor(pvValueNoise(vec2(float(wp.x + t) / 11.0, float(t) * 0.17)) * 4.0);
    float d = f.y - sy;
    if (d < 0.0) {
      // Spitting drops above the skin.
      if (d > -5.0 && pvRand3(ivec3(wp.x >> 1, wp.y >> 1, t >> 1)) > 0.975) { matFlat(m, MR_FLAME, 5, 2.4); return m; }
      m.ramp = -1; return m;
    }
    if (d < 2.0) { matFlat(m, MR_FLAME, d < 1.0 ? 5 : 4, d < 1.0 ? 1.7 : 1.3); return m; }
    float n = pvValueNoise(vec2(float(wp.x - t) / 9.0, float(wp.y) / 4.0));
    int lv = n > 0.7 ? 4 : (n > 0.4 ? 3 : (n > 0.22 ? 2 : 1));
    matFlat(m, MR_FLAME, lv, lv >= 4 ? 1.1 : (lv == 3 ? 0.8 : 0.2));
    return m;
  }
  float yb = fromTop ? f.y : 16.0 - f.y;          // distance from the base, 0.5 at the base row
  int c = wp.x & 7;
  float h = c < 4 ? float(c) * 3.0 + 2.0 : float(7 - c) * 3.0 + 2.0;   // 2 5 8 11 11 8 5 2
  if (yb < 2.0) { m.shade = yb < 1.0 ? -1 : 0; return m; }
  if (yb > h) { m.ramp = -1; return m; }
  m.shade = c < 4 ? 1 : -1;
  if (yb > h - 3.0 && (c == 3 || c == 4)) {
    m.ramp = uMatRamp[MR_RED]; m.emLevel = yb > h - 1.5 ? 6 : 5; m.emissive = 2.5; m.flags |= GF_UNLIT; m.shade = 0;
  }
  m.dither = 0.0;
  return m;
}
`;

/** Register the chunk with gl/shaders.js: registerMaterialChunks(defineChunk). */
export function registerMaterialChunks(defineChunk) {
  defineChunk('materials', materials);
}

export default materials;
