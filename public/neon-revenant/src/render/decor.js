// render/decor.js: props and set dressing, evaluated per pixel from rules. Lane F.
// One instanced quad per item in the batcher's TERRAIN_DECOR region, one program ('decor'), one
// draw call. The fragment shader switches on the item type and writes the three G-buffer targets.
// Nothing here is a stored sprite. Props get no outline (G6) and entity id 0.
//
// Types (DECOR): railing, ladder, girder (X-braced lattice), cable (hanging catenary bundle),
// crate, barrel, terminal, strip_light, portal (G5), silhouette (foreground, ramp 0), sign,
// pipe (variant 0 run, horizontal when w >= h; 1 elbow, outer corner top-left, flip mirrors it),
// lamp (rod, shade and bulb; its ramp is the light colour), drape (hanging cable loops).
// Biome props (world/dressing.js): lantern, stall, bunting, glyph, crowd, chain (variant 1 hook,
// 2 weight), furnace, pilot, pour (variant 1 sludge), vending, unit (0 AC, 1 junction box, 2 vent,
// 3 antenna), crystal, junk (foreground cluster), heat (a light with no picture). lantern, glyph and
// crystal take their colour from `ramp`; give them one.
//
// DecorItem = { type: string | number, x, y, w?, h?,     // top-left world px and size px
//               ramp?: string | number,   // palette ramp name or id; 0 / absent = the type's default.
//                                         // For emissive types this is the light colour; absent = room zone colour
//               variant?: number, seed?: number, shade?: number, flip?: boolean,
//               layer?: number, flags?: number, light?: boolean }   // light:false = no entry in decor.lights
// Defaults per type are in DECOR_DEFAULTS. portalItem(anchorX, anchorY, role) builds a portal
// from a template 'P' anchor (bottom centre).
//
// Instance record use (contracts.INST), kind INST_KIND.DECOR or PORTAL:
//   PIVOT top-left px; AXIS_X flip (1 / -1); DEPTH depthZ(layer, order); PARAM0 type;
//   PARAM1 variant | seed << 4; PARAM2, PARAM3 size; RAMP ramp id (0 = default); SHADE 128 + offset;
//   FLAGS extra GFLAG bits; LAYER layer.
//
// Lights: emissive fixtures do not light anything by themselves. After setLevel, decor.lights
// holds decor.lightCount records of DECOR_LIGHT_FLOATS (8) floats: x, y, radius, ramp id, intensity,
// height px, cone cosine (0 = omni; strip lights shine down: lights.setCone(id, 0, 1, cos)), reserved.
// The integrator feeds them to lane D's lights.add (colour = that ramp's level 5). Portal radius 72 (G5).
//
// Wiring (TD):
//   registerMaterialChunks(defineChunk); createProgramSet(ctx, [..., decorProgramDef()])
//   decor = createDecor(ctx, registry, programs, batcher, { rampId: palette.rampId, rampTex: palette.rampTex })
//   per room: decor.setLevel(items, roomWpx, roomHpx)
//   per frame: batcher.begin(); ...; decor.submit(view); ...; batcher.upload(); then in the
//   'gbuffer' pass decor.draw(view). decor.draw alone also works: it submits and uploads itself
//   when submit was not called since the last draw.

import { BATCH, INST, INST_KIND, LAYER, GFLAG, DEPTH_SORT_RANGE, PORTAL_ROLE_RAMP, depthZ } from '../contracts.js';
import { LOW_W, LOW_H, PAD_X, PAD_Y, BATCH_REGION } from '../config.js';
import { unwrapTexture } from './palette.js';
import { MATERIAL_UNIFORMS, MR, matRampTable, setMaterialUniforms, registerMaterialChunks } from '../shaders/chunks/materials.glsl.js';

export { registerMaterialChunks };

export const DECOR = Object.freeze({ RAILING: 0, LADDER: 1, GIRDER: 2, CABLE: 3, CRATE: 4, BARREL: 5, TERMINAL: 6, STRIP_LIGHT: 7, PORTAL: 8, SILHOUETTE: 9, SIGN: 10, PIPE: 11, LAMP: 12, DRAPE: 13,
  LANTERN: 14, STALL: 15, BUNTING: 16, GLYPH: 17, CROWD: 18, CHAIN: 19, FURNACE: 20, PILOT: 21, POUR: 22, VENDING: 23, UNIT: 24, CRYSTAL: 25, JUNK: 26, HEAT: 27 });
export const DECOR_NAMES = Object.freeze(['railing', 'ladder', 'girder', 'cable', 'crate', 'barrel', 'terminal', 'strip_light', 'portal', 'silhouette', 'sign', 'pipe', 'lamp', 'drape',
  'lantern', 'stall', 'bunting', 'glyph', 'crowd', 'chain', 'furnace', 'pilot', 'pour', 'vending', 'unit', 'crystal', 'junk', 'heat']);
/** Default size, layer and light (radius, intensity, height; radius 0 = none) per type. */
export const DECOR_DEFAULTS = Object.freeze([
  /* railing     */ { w: 32, h: 10, layer: LAYER.DECOR_BACK, light: [0, 0, 0] },
  /* ladder      */ { w: 16, h: 64, layer: LAYER.PROP, light: [0, 0, 0] },
  /* girder      */ { w: 16, h: 64, layer: LAYER.DECOR_BACK, light: [0, 0, 0] },
  /* cable       */ { w: 64, h: 14, layer: LAYER.DECOR_BACK, light: [0, 0, 0] },
  /* crate       */ { w: 16, h: 16, layer: LAYER.PROP, light: [0, 0, 0] },
  /* barrel      */ { w: 12, h: 16, layer: LAYER.PROP, light: [0, 0, 0] },
  /* terminal    */ { w: 14, h: 18, layer: LAYER.DECOR_BACK, light: [28, 0.5, 6] },
  /* strip_light */ { w: 32, h: 4, layer: LAYER.DECOR_BACK, light: [96, 1.0, 12] },
  /* portal      */ { w: 20, h: 36, layer: LAYER.DECOR_BACK, light: [72, 1.0, 8] },
  /* silhouette  */ { w: 96, h: 12, layer: LAYER.DECOR_FRONT, light: [0, 0, 0] },
  /* sign        */ { w: 22, h: 12, layer: LAYER.DECOR_BACK, light: [40, 0.6, 6] },
  /* pipe        */ { w: 64, h: 10, layer: LAYER.DECOR_BACK, light: [0, 0, 0] },
  /* lamp        */ { w: 16, h: 24, layer: LAYER.DECOR_BACK, light: [128, 1.35, 12] },
  /* drape       */ { w: 24, h: 36, layer: LAYER.DECOR_BACK, light: [0, 0, 0] },
  /* lantern     */ { w: 11, h: 20, layer: LAYER.DECOR_BACK, light: [56, 0.8, 8] },
  /* stall       */ { w: 46, h: 40, layer: LAYER.DECOR_BACK, light: [56, 0.7, 10] },
  /* bunting     */ { w: 96, h: 24, layer: LAYER.DECOR_BACK, light: [0, 0, 0] },
  /* glyph       */ { w: 18, h: 22, layer: LAYER.DECOR_BACK, light: [44, 0.45, 6] },
  /* crowd       */ { w: 96, h: 14, layer: LAYER.DECOR_FRONT, light: [0, 0, 0] },
  /* chain       */ { w: 11, h: 64, layer: LAYER.DECOR_BACK, light: [0, 0, 0] },
  /* furnace     */ { w: 44, h: 44, layer: LAYER.DECOR_BACK, light: [72, 0.7, 10] },
  /* pilot       */ { w: 9, h: 20, layer: LAYER.DECOR_BACK, light: [44, 0.9, 8] },
  /* pour        */ { w: 14, h: 64, layer: LAYER.DECOR_BACK, light: [88, 0.6, 10] },
  /* vending     */ { w: 20, h: 30, layer: LAYER.DECOR_BACK, light: [40, 0.55, 8] },
  /* unit        */ { w: 24, h: 18, layer: LAYER.DECOR_BACK, light: [0, 0, 0] },
  /* crystal     */ { w: 16, h: 14, layer: LAYER.DECOR_BACK, light: [34, 0.4, 6] },
  /* junk        */ { w: 56, h: 26, layer: LAYER.DECOR_FRONT, light: [0, 0, 0] },
  /* heat        */ { w: 32, h: 4, layer: LAYER.DECOR_BACK, light: [72, 0.45, 8] },
]);
export const DECOR_LIGHT_FLOATS = 8;
/** Cosine of the half angle of a strip light's downward cone (about 65 degrees). */
export const STRIP_CONE_COS = 0.42;
/** Cosine of the half angle of a hanging lamp's cone (about 29 degrees: a hard green shaft). */
export const LAMP_CONE_COS = 0.875;

/** A portal item from a template 'P' anchor (bottom centre of the oval). role = contracts.PORTAL_ROLE. */
export function portalItem(anchorX, anchorY, role) {
  return { type: DECOR.PORTAL, x: anchorX - 10, y: anchorY - 36, w: 20, h: 36, ramp: PORTAL_ROLE_RAMP[role] || PORTAL_ROLE_RAMP[0] };
}

export const DECOR_PROGRAM = 'decor';
export const DECOR_UNIFORMS = Object.freeze(['uRampTex', ...MATERIAL_UNIFORMS]);

export const DECOR_VS = `
// ---- decor: vertex ----
layout(location=0) in vec2  aCorner;
layout(location=1) in vec2  aPivot;
layout(location=2) in vec2  aAxisX;
layout(location=3) in vec2  aScaleDepth;
layout(location=4) in uvec4 aParam;
layout(location=5) in uvec4 aMat;
layout(location=6) in uvec4 aMeta;
flat out ivec4 vParam;
flat out ivec4 vMat;
flat out vec3 vPivot;      // xy top-left, z flip
void main() {
  vec2 world = aPivot + aCorner * vec2(aParam.zw);
  vParam = ivec4(aParam); vMat = ivec4(aMat);
  vPivot = vec3(aPivot, aAxisX.x < 0.0 ? -1.0 : 1.0);
  gl_Position = vec4(pvWorldToClip(world), pvClipZ(aScaleDepth.y), 1.0);
}
`;

export const DECOR_FS = `
// ---- decor: fragment ----
uniform sampler2D uRampTex;
flat in ivec4 vParam;
flat in ivec4 vMat;
flat in vec3 vPivot;

int dRamp(int slot) { return vMat.x != 0 ? vMat.x : uMatRamp[slot]; }
int dGlow() { return vMat.x != 0 ? vMat.x : matZoneRamp(vPivot.x + float(vParam.z) * 0.5); }
void dEmit(inout PvMat m, int ramp, int level, float strength) {
  m.ramp = ramp; m.emLevel = level; m.emissive = strength; m.shade = level - 5; m.flags = GF_UNLIT; m.dither = 0.0;
}

PvMat dRailing(vec2 p, vec2 s) {
  int x = int(p.x), y = int(p.y), w = int(s.x), k = int(p.x) & 15;
  PvMat m = matNew(MR_STEEL, 0, 5.0, GF_RECV_SHADOW); m.ramp = dRamp(MR_STEEL); m.dither = 0.0;
  bool post = k < 2 || x >= w - 2;
  // Round-3 finding 6: the hand rail is a bright unlit line over a dark one, posts a step under it.
  if (y == 0) { m.ramp = uMatRamp[MR_SHELL]; m.shade = -1; m.flags = GF_UNLIT; }
  else if (y == 1) m.shade = -2;
  else if (post) m.shade = (k == 0 || x == w - 2) ? 2 : -2;
  else if (y == 5) m.shade = 1;
  else m.ramp = -1;
  return m;
}

PvMat dCable(vec2 p, vec2 s, int variant, bool front) {
  PvMat m = matNew(MR_CABLE, -1, 3.0, 0); m.ramp = dRamp(MR_CABLE); m.dither = 0.0;
  float t = p.x / s.x;
  float k = 4.0 * t * (1.0 - t), dk = 4.0 * (1.0 - 2.0 * t) / s.x;
  int strands = variant == 1 ? 1 : 3;
  float fat = front ? 3.0 : 2.0;
  for (int i = 0; i < 3; i++) {
    if (i >= strands) break;
    float th = i == 0 ? fat : 1.0;
    float sag = (s.y - fat - 1.0) * (1.0 - 0.3 * float(i));
    float yc = fat * 0.5 + sag * k;
    float tol = max(0.5, abs(sag * dk) * 0.5) + (th - 1.0) * 0.5;
    float dy = p.y - yc;
    if (abs(dy) <= tol) { m.shade = (i == 0 && dy < -0.4) ? 0 : (i == 2 ? -2 : -1); return m; }
  }
  m.ramp = -1;
  return m;
}

// Crates (round-3: props must read as things to break): a 1 px dark outline, a lit top, then
// variant 0 riveted steel with a Z brace, 1 the same with a hazard band, 2 red slatted crate,
// 3 taped cardboard box. An item ramp recolours variants 0 and 1 (chests).
PvMat dCrate(vec2 p, vec2 s, int variant) {
  int x = int(p.x), y = int(p.y), w = int(s.x), h = int(s.y);
  PvMat m = matNew(MR_STEEL, 1, 6.0, GF_RECV_SHADOW); m.ramp = dRamp(MR_STEEL); m.dither = 0.0;
  if (vMat.x == 0) {
    if (variant == 2) m.ramp = uMatRamp[MR_RED];
    else if (variant == 3) m.ramp = uMatRamp[MR_HAZARD];
    else m.ramp = uMatRamp[MR_SHELL];
  }
  bool ex = x == 0 || x == w - 1, ey = y == 0 || y == h - 1;
  if (ex && ey) { m.ramp = -1; return m; }
  if (ex || ey) { m.ramp = uMatRamp[MR_VOID]; m.shade = -4; return m; }
  bool red = vMat.x == 0 && variant == 2;                    // the red ramp is emissive: held lower
  int base = red ? -2 : -1;
  if (y == 1) { m.shade = base + 3; m.normal = normalize(vec3(0.0, 0.7, 0.7)); }
  else if (y == h - 2 || x == w - 2) m.shade = base - 1;
  else if (x == 1) m.shade = base + 1;
  else if (variant == 3) m.shade = (abs(x - w / 2) < 2) ? base - 1 : (y == h / 3 ? base - 1 : base);
  else if (variant == 2) m.shade = ((y & 3) == 0) ? base - 2 : ((x == 4 || x == w - 5) ? base + 1 : base);
  else {
    bool band = x < 4 || x >= w - 4 || y < 4 || y >= h - 4;
    if (band) m.shade = ((x == 2 || x == w - 3) && (y == 2 || y == h - 3)) ? base + 3 : base + 1;
    else {
      m.height = 4.0;
      float u = (p.x - 4.0) / (s.x - 8.0), v = (p.y - 4.0) / (s.y - 8.0);
      m.shade = abs(u + v - 1.0) < 1.8 / (s.x - 8.0) ? base + 1 : base - 1;
    }
    if (variant == 1 && abs(p.y - s.y * 0.5) < 2.0) {
      bool stripe = ((x + y) & 3) < 2;
      m.ramp = uMatRamp[stripe ? MR_HAZARD : MR_CABLE]; m.shade = stripe ? 0 : -1;
    }
  }
  return m;
}

// Rusty main: a shaded cylinder with a steel flange collar every 40 px and rust patches.
PvMat dPipeBody(float across, float d, float along, vec2 n2, int seed) {
  PvMat m = matNew(MR_PIPE, 0, 5.0, GF_RECV_SHADOW); m.dither = 0.0;
  float t = across / d;                                       // 0 lit side .. 1 under side
  int s = t < 0.14 ? -1 : (t < 0.4 ? 1 : (t < 0.66 ? 0 : (t < 0.86 ? -1 : -3)));
  ivec2 q = ivec2(int(floor(along)), int(floor(across)));
  if (pvRand2(ivec2(q.x >> 2, (q.y >> 1) + seed)) < 0.17) { m.ramp = uMatRamp[MR_RUST]; s = min(s, 0); }
  else if (pvRand2(q + ivec2(seed, 41)) < 0.03) s += 1;
  float c = mod(along + float(seed % 23), 40.0);
  if (c < 3.0) { m.ramp = uMatRamp[MR_SHELL]; s = c < 1.0 ? -3 : (t < 0.45 ? -1 : -3); }
  m.shade = s;
  float k = 1.0 - 2.0 * t;
  m.normal = normalize(vec3(n2 * (k * 0.85), sqrt(max(1.0 - k * k * 0.72, 0.05))));
  return m;
}
PvMat dPipe(vec2 p, vec2 s, int variant, int seed) {
  if (variant == 1) {                                         // elbow: quarter ring around the bottom-right corner
    float d = floor(s.x * 0.5);
    vec2 v = s - p;
    float r = length(v);
    if (r > s.x || r < s.x - d) { PvMat h = matHole(); return h; }
    return dPipeBody(s.x - r, d, atan(v.y, v.x + 1e-4) * s.x + 8.0, v / max(r, 1.0) * vec2(-1.0, 1.0), seed);
  }
  if (s.x >= s.y) return dPipeBody(p.y, s.y, p.x, vec2(0.0, 1.0), seed);
  return dPipeBody(p.x, s.x, p.y, vec2(-1.0, 0.0), seed);
}

// Hanging lamp: a rod from the ceiling, a grey dome, a dull amber rim and the lit mouth.
PvMat dLamp(vec2 p, vec2 s) {
  int x = int(p.x), y = int(p.y), w = int(s.x), h = int(s.y), r = y - (h - 10);
  PvMat m = matNew(MR_SHELL, 0, 6.0, GF_RECV_SHADOW); m.dither = 0.0;
  int cx = abs(2 * x + 1 - w) / 2;                            // 0 at the two middle columns
  if (r < 0) {
    if (cx == 0) m.shade = x < w / 2 ? -1 : -2; else if (cx <= 1 && (y < 2 || r > -3)) m.shade = 0; else m.ramp = -1;
    return m;
  }
  if (r < 6) {                                                // dome
    int half_ = 2 + (r * 5) / 5;
    if (cx > half_) { m.ramp = -1; return m; }
    m.shade = cx == half_ ? -3 : (r == 0 ? 1 : (x < w / 2 ? 0 : -2));
    m.flags = GF_UNLIT; m.shade -= 1;
    return m;
  }
  if (r < 8) { if (cx > 7) { m.ramp = -1; return m; } dEmit(m, uMatRamp[MR_HAZARD], r == 6 ? 5 : 4, 2.0); return m; }
  if (cx > 4) { m.ramp = -1; return m; }
  if (cx > 2) dEmit(m, dGlow(), 6, 5.0); else dEmit(m, uMatRamp[MR_HAZARD], 7, 6.5);
  return m;
}

// Cable drape: two strands that hang to different depths and meet in a loop, plus a loose tail
// with a plug. s.x is the span, s.y the deepest point.
PvMat dDrape(vec2 p, vec2 s, int seed, bool front) {
  PvMat m = matNew(MR_CABLE, 0, 3.0, 0); m.dither = 0.0;
  if (front) { m.ramp = uMatRamp[MR_VOID]; m.shade = -5; m.flags = GF_UNLIT; }
  float t = p.x / s.x, k = 4.0 * t * (1.0 - t), dk = 4.0 * (1.0 - 2.0 * t) / s.x;
  for (int i = 0; i < 2; i++) {
    float sag = (s.y - 3.0) * (i == 0 ? 1.0 : 0.55 + 0.2 * float(seed % 3));
    float tol = max(0.5, abs(sag * dk) * 0.5) + (i == 0 ? 0.5 : 0.0);
    float dy = p.y - (1.0 + sag * k);
    if (abs(dy) <= tol) { if (!front) m.shade = i == 0 ? (dy < -0.3 ? 2 : 0) : 1; return m; }
  }
  float tx = floor(s.x * (0.2 + 0.1 * float(seed % 7)));
  float len = floor(s.y * (0.55 + 0.1 * float((seed >> 3) % 5)));
  float wob = floor(sin(p.y * 0.22 + float(seed)) * 1.4 * p.y / s.y + 0.5);
  float dx = floor(p.x) - tx - wob;
  if (p.y < len && dx >= 0.0 && dx < (front ? 2.0 : 1.0)) { if (!front) m.shade = 1; return m; }
  if (p.y >= len && p.y < len + 3.0 && dx >= -1.0 && dx <= 1.0) {
    if (!front) { m.ramp = uMatRamp[MR_SHELL]; m.shade = p.y < len + 1.0 ? 0 : -2; }
    return m;
  }
  m.ramp = -1;
  return m;
}

PvMat dBarrel(vec2 p, vec2 s) {
  int x = int(p.x), y = int(p.y), w = int(s.x), h = int(s.y);
  PvMat m = matNew(MR_RUST, 0, 6.0, GF_RECV_SHADOW); m.ramp = dRamp(MR_RUST); m.dither = 0.0;
  if ((y == 0 || y == h - 1) && (x < 2 || x >= w - 2)) { m.ramp = -1; return m; }
  float xn = p.x / s.x;
  int sh = xn < 0.17 ? -1 : (xn < 0.42 ? 1 : (xn < 0.8 ? 0 : -1));
  int mid = h / 2;
  if (y == 2 || y == mid || y == h - 4) sh = min(sh + 1, 2);
  else if (y == 3 || y == mid + 1 || y == h - 3) sh = max(sh - 1, -2);
  if (x == (w * 3) / 10 && y > 2 && y < h - 1) sh = 2;       // rim highlight column
  if (y == 0) sh = 1; else if (y == 1) sh = -2; else if (y == h - 1) sh = -2;   // lid, then its shadow line
  m.shade = sh;
  float nx = (xn - 0.5) * 1.7;
  m.normal = normalize(vec3(nx, 0.02, sqrt(max(1.0 - nx * nx, 0.05))));
  return m;
}

PvMat dTerminal(vec2 p, vec2 s, int seed) {
  int x = int(p.x), y = int(p.y), w = int(s.x), h = int(s.y);
  PvMat m = matNew(MR_STEEL, 0, 4.0, GF_RECV_SHADOW); m.dither = 0.0;
  // Grey bezel: lit top edge, dark right and bottom edges, corner rivets one step up.
  if (y == 0) { m.shade = 1; return m; }
  if (x == w - 1 || y == h - 1) { m.shade = -2; return m; }
  if (x < 2 || x >= w - 2 || y < 2) { m.shade = ((x == 1 || x == w - 2) && (y == 1 || y == h - 2)) ? 1 : -1; return m; }
  if (y >= h - 6) {
    m.shade = -2;
    if (y == h - 5 && x == w - 4) dEmit(m, dGlow(), 6, 2.5);
    else if (y == h - 3 && (x & 1) == 1 && x < w - 3) m.shade = 0;
    else if (y == h - 6) m.shade = -3;
    return m;
  }
  // Screen: a dark field (ramp level 2, barely emissive) with bright glyph dashes. Only the glyphs glow.
  int r = y - 3, line = (y - 3) >> 1;
  bool text = false;
  if (r >= 0 && (r & 1) == 0 && x >= 3 && x < w - 3) {
    int len = 2 + int(pvRand2(ivec2(line, seed + 5)) * float(w - 7));
    text = (x - 3) < len && pvRand2(ivec2((x - 3) >> 1, line + seed * 31)) > 0.22;
  }
  dEmit(m, dGlow(), text ? 6 : 2, text ? 3.5 : 0.25);
  if (!text && (x == 2 || y == 2)) m.shade = -4;             // inset shadow: level 1 along the top and left
  return m;
}

PvMat dStrip(vec2 p, vec2 s) {
  int x = int(p.x), w = int(s.x), y = int(p.y) - (int(s.y) - 4);
  PvMat m = matNew(MR_STEEL, 0, 3.0, GF_RECV_SHADOW); m.dither = 0.0;
  if (y < 0) { if (x == 2 || x == w - 3) m.shade = -1; else m.ramp = -1; return m; }   // hanger rods
  if (y == 0) { m.shade = 0; return m; }
  if (y == 1 || x == 0 || x == w - 1) { m.shade = -1; return m; }
  if (dGlow() == uMatRamp[MR_FLAME] || dGlow() == uMatRamp[MR_RED]) {                        // Foundry: a caged lamp, bars over a low orange tube
    if ((x & 5) == 5 || x < 4 || x >= w - 4) { m.shade = -2; return m; }
    dEmit(m, dGlow(), y == 2 ? 4 : 3, y == 2 ? 2.2 : 1.4); return m;
  }
  if (y == 2) dEmit(m, dGlow(), 7, 7.0); else dEmit(m, dGlow(), 5, 5.0);
  return m;
}

PvMat dPortal(vec2 p, vec2 s) {
  vec2 a = s * 0.5;
  vec2 q = (p - a) / a;
  float r = length(q);
  PvMat m = matNew(MR_STEEL, -1, 4.0, GF_RECV_SHADOW); m.dither = 0.0;
  if (r > 1.0) { m.ramp = -1; return m; }
  float d = (r - 1.0) * r / max(length(q / a), 1e-4);      // approx px distance to the oval, negative inside
  if (d > -2.0) {
    // Grey frame ring, 2 px, in 6 segments: lit upper half, dark joints between the segments.
    float seg = fract(atan(q.y, q.x + 1e-4) * (6.0 / PV_TAU) + 0.5);
    m.shade = (seg < 0.1) ? -3 : (d > -1.0 ? (q.y < -0.2 ? 1 : -1) : (q.y < -0.2 ? 0 : -2));
    return m;
  }
  int glow = dGlow();
  // Saturated rim, then the ramp's own colour inside; only a crescent on the upper left goes pale.
  if (d > -3.1) { dEmit(m, glow, 3, 4.0); return m; }
  if (d > -4.3) { dEmit(m, glow, 4, 5.5); return m; }
  // Core: hot white-ish centre whose edge wobbles at 12 Hz, with a few darker flecks circling.
  float step12 = floor(uTime.x / 5.0);
  float ang = step12 * 0.23;
  vec2 qr = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * q;
  float v = pvValueNoise(vec2(q.y * 5.0 - step12 * 0.31, q.x * 2.0 + 9.0));
  float w = pvValueNoise(qr * vec2(4.2, 6.0) + vec2(31.0, 17.0));
  bool crescent = length(q - vec2(-0.2, -0.28)) < 0.5 + 0.08 * v && length(q - vec2(0.1, -0.1)) > 0.5;
  if (w > 0.74 && r > 0.25) dEmit(m, glow, 3, 3.0);
  else if (crescent) dEmit(m, glow, 7, 7.5);
  else if (d < -5.4 - 2.2 * v) dEmit(m, glow, 6, 6.5);
  else dEmit(m, glow, 5, 6.0);
  return m;
}

PvMat dSilhouette(vec2 p, vec2 s, int variant) {
  PvMat m = matNew(MR_VOID, -5, 12.0, GF_UNLIT); m.dither = 0.0;
  if (variant == 1) {
    PvMat c = dCable(p, s, 0, true);
    if (c.ramp < 0) m.ramp = -1;
    return m;
  }
  if (variant == 0) {
    bool horiz = s.x >= s.y;
    float across = horiz ? p.y : p.x, along = horiz ? p.x : p.y, half_ = (horiz ? s.y : s.x) * 0.5;
    bool flange = mod(along + 20.0, 48.0) < 4.0;
    if (!flange && abs(across - half_) > half_ - 2.0) m.ramp = -1;
  }
  return m;
}

PvMat dSign(vec2 p, vec2 s, int seed) {
  int x = int(p.x), y = int(p.y), w = int(s.x), h = int(s.y);
  PvMat m = matNew(MR_STEEL, -2, 2.0, GF_RECV_SHADOW); m.dither = 0.0;
  int glow = dGlow();
  if (x == 0 || y == 0 || x == w - 1 || y == h - 1) {
    if ((x == 0 || x == w - 1) && (y == 0 || y == h - 1)) { m.ramp = -1; return m; }
    dEmit(m, glow, 5, 4.0); return m;
  }
  int gx = x - 3, gy = y - 3;
  if (gx >= 0 && gy >= 0 && x < w - 2 && y < h - 2) {
    int lx = gx & 3, ly = matMod(gy, 6);
    if (lx < 3 && ly < 5) {
      uint bits = pvHash2(ivec2((gx >> 2) + seed * 17, gy / 6));
      if (((bits >> uint(lx + ly * 3)) & 1u) == 1u) dEmit(m, glow, 6, 4.5);
    }
  }
  return m;
}

// ---- Neon Bazaar, Foundry Deck and Undercroft props (world/dressing.js places them). ----
void dFlat(inout PvMat m, int slot, int level, float em) { dEmit(m, uMatRamp[slot], level, em); }
PvMat dBase(int slot, int shade) { PvMat m = matNew(slot, shade, 4.0, GF_RECV_SHADOW); m.dither = 0.0; return m; }
void dNone(inout PvMat m) { m.ramp = -1; }

// Paper lantern on a cord: ribbed barrel with dark caps and a tassel. s.y includes the cord.
PvMat dLantern(vec2 p, vec2 s, int variant) {
  int x = int(p.x), y = int(p.y), w = int(s.x), h = int(s.y), top = h - 15;
  PvMat m = dBase(MR_CABLE, 0);
  int cx = abs(2 * x + 1 - w) / 2, r = y - top;
  if (r < 0) { if (cx != 0) dNone(m); return m; }
  if (r < 2 || (r >= 11 && r < 13)) { if (cx > 2) dNone(m); else m.shade = 1; return m; }
  if (r >= 13) { if (cx != 0) dNone(m); else dEmit(m, vMat.x, 3, 0.5); return m; }
  float d = length(vec2(float(cx) / 5.6, (float(r) - 6.0) / 5.6));
  if (d > 1.0) { dNone(m); return m; }
  int lv = cx < 2 ? 6 : (cx < 4 ? 5 : 4);
  if ((r & 1) == 0) lv -= 1;
  dEmit(m, vMat.x != 0 ? vMat.x : uMatRamp[MR_HAZARD], lv, lv >= 5 ? 1.8 : 1.1);
  return m;
}
// Street food cart: striped scalloped awning, posts, a lit counter with goods, body and wheels.
// variant: 0 red and cream, 1 yellow and orange-brown, 2 cyan and white. vMat.x = light ramp.
PvMat dStall(vec2 p, vec2 s, int variant, int seed) {
  int x = int(p.x), y = int(p.y), w = int(s.x), h = int(s.y);
  PvMat m = dBase(MR_RUST, 0);
  int a = variant == 1 ? uMatRamp[MR_HAZARD] : (variant == 2 ? uMatRamp[MR_ZONE_R] : uMatRamp[MR_RED]);
  if (y < 11) {
    int inset = y < 3 ? 3 - y : 0;
    if (x < inset || x >= w - inset) { dNone(m); return m; }
    bool stripe = ((x + 1) / 5 & 1) == 0;
    int k = matMod(x + 1, 5);
    if (y > 7 && y - 8 > min(k, 4 - k)) { dNone(m); return m; }
    if (stripe) dEmit(m, a, y == 0 ? 5 : (y > 6 ? 3 : 4), 0.8);
    else dEmit(m, uMatRamp[MR_SHELL], y > 6 ? 5 : 7, 0.5);
    return m;
  }
  int ct = h - 17;                                            // counter top row
  if (y < ct) {
    if (x == 2 || x == 3 || x == w - 3 || x == w - 4) { m.ramp = uMatRamp[MR_RUST]; m.shade = (x == 2 || x == w - 4) ? 1 : -1; return m; }
    if (x < 3 || x > w - 4) { dNone(m); return m; }
    if (y == 12 && matMod(x, 8) == 4) { dFlat(m, MR_HAZARD, 7, 2.6); return m; }          // bulbs
    // goods heaped on the counter
    int g = (x - 5) / 7, gx = matMod(x - 5, 7);
    int gh = 2 + int(pvRand2(ivec2(g, seed)) * 6.0);
    if (x > 5 && x < w - 6 && y >= ct - gh && gx < 6 && !(y == ct - gh && (gx == 0 || gx == 5))) {
      float c = pvRand2(ivec2(g, seed + 3));
      dFlat(m, c < 0.5 ? MR_HAZARD : (c < 0.75 ? MR_RED : MR_ZONE_R), y == ct - gh ? 6 : (((y + gx) & 3) == 0 ? 3 : 4), 0.45);
      return m;
    }
    dFlat(m, MR_RUST, y < 15 ? 1 : 2, 0.0);                  // warm dark inside
    return m;
  }
  if (y == ct) { dFlat(m, MR_SHELL, 6, 0.3); return m; }
  if (y == ct + 1) { m.ramp = uMatRamp[MR_RUST]; m.shade = -2; return m; }
  // wheels
  float wl = length(vec2(p.x - 10.0, p.y - float(h - 5))), wr = length(vec2(p.x - float(w - 10), p.y - float(h - 5)));
  float wd = min(wl, wr);
  if (wd < 5.0) { m.ramp = uMatRamp[MR_STEEL]; m.shade = wd > 3.4 ? -2 : (wd > 2.0 ? 1 : -1); if (wd < 1.2) m.shade = 2; return m; }
  if (y >= h - 5 || x < 1 || x >= w - 1) { dNone(m); return m; }
  m.ramp = variant == 2 ? uMatRamp[MR_GLASS] : (variant == 0 ? uMatRamp[MR_RED] : uMatRamp[MR_RUST]);
  int sh = variant == 0 ? -2 : 0;
  m.shade = y == ct + 2 ? sh + 2 : ((x & 7) == 0 ? sh - 1 : sh);
  if (x == 1 || x == w - 2) m.shade = sh - 2;
  return m;
}
// A sagging wire with flags and small lamps.
PvMat dBunting(vec2 p, vec2 s, int seed) {
  PvMat m = dBase(MR_CABLE, 0);
  float sag = max(s.y - 14.0, 2.0);
  int slot = int(p.x) / 13, lx = int(p.x) - slot * 13;
  float tc = (float(slot * 13) + 6.5) / s.x;
  int hy = int(floor(p.y - (1.0 + sag * 4.0 * tc * (1.0 - tc))));
  float h = pvRand2(ivec2(slot, seed + 11));
  if (h < 0.5 && lx >= 2 && lx < 11 && hy >= 1 && hy < 11 && !(hy > 7 && abs(lx - 6) < hy - 7)) {
    int slotR = h < 0.17 ? MR_ZONE_L : (h < 0.34 ? MR_ZONE_R : MR_HAZARD);
    dFlat(m, slotR, lx < 4 ? 3 : 4, 0.35);
    return m;
  }
  if (h > 0.76 && hy >= 1 && hy < 5 && lx >= 5 && lx < 8) { dFlat(m, MR_HAZARD, 6 + (lx == 6 ? 1 : 0), 2.4); return m; }
  float t = p.x / s.x;
  if (abs(p.y - (1.0 + sag * 4.0 * t * (1.0 - t))) < max(0.6, abs(sag * 4.0 * (1.0 - 2.0 * t) / s.x) * 0.5)) { m.shade = 2; return m; }
  dNone(m); return m;
}
// Floating glyph board: pale frame, saturated face, blocky strokes.
PvMat dGlyph(vec2 p, vec2 s, int seed) {
  int x = int(p.x), y = int(p.y), w = int(s.x), h = int(s.y);
  PvMat m = dBase(MR_STEEL, -2);
  bool ex = x == 0 || x == w - 1, ey = y == 0 || y == h - 1;
  if (ex && ey) { dNone(m); return m; }
  if (ex || ey) { dEmit(m, vMat.x, 4, 1.2); return m; }
  if (x == 1 || y == 1 || x == w - 2 || y == h - 2) { dEmit(m, vMat.x, 2, 0.8); return m; }
  int gx = (x - 4) / 2, gy = (y - 4) / 2, nx = (w - 8) / 2, ny = (h - 8) / 2;
  if (x >= 4 && y >= 4 && gx < nx && gy < ny) {
    int blk = gy / 7, ly = gy - blk * 7;
    bool on = ly < 6 && (ly == int(pvRand2(ivec2(blk, seed)) * 3.0) || (gx == nx / 2 && pvRand2(ivec2(blk, seed + 1)) > 0.3)
              || pvRand2(ivec2(gx * 7 + gy * 31, seed + 2)) < 0.3 || (ly == 5 && pvRand2(ivec2(blk, seed + 4)) > 0.5));
    if (on) { dEmit(m, vMat.x, 6, 1.8); return m; }
  }
  dEmit(m, vMat.x, 2, 0.6);
  return m;
}
// Foreground crowd: black heads and shoulders with a thin neon rim.
PvMat dCrowd(vec2 p, vec2 s, int seed) {
  PvMat m = matNew(MR_VOID, -5, 12.0, GF_UNLIT); m.dither = 0.0;
  int slot = int(p.x) / 15;
  float cx = float(slot * 15) + 7.0, h = pvRand2(ivec2(slot, seed));
  if (h < 0.22) { dNone(m); return m; }
  float top = 1.0 + floor(h * 5.0);
  float head = length((p - vec2(cx, top + 3.5)) / vec2(3.5, 3.8));
  float body = length((p - vec2(cx, top + 14.0)) / vec2(6.8, 8.0));
  if (head > 1.0 && body > 1.0) { dNone(m); return m; }
  bool rim = (head <= 1.0 && p.y < top + 1.3) || (head > 1.0 && body > 0.8 && p.y < top + 10.0);
  if (rim && h > 0.5) dEmit(m, uMatRamp[h > 0.75 ? MR_ZONE_L : MR_PURPLE], 2, 0.3);
  return m;
}
// Heavy chain: alternating links; variant 1 ends in a hook, 2 in a ladle block.
PvMat dChain(vec2 p, vec2 s, int variant) {
  int x = int(p.x), y = int(p.y), w = int(s.x), h = int(s.y);
  PvMat m = dBase(MR_RUST, 0);
  int cx = x - w / 2, end = h - (variant == 0 ? 0 : 14);
  if (y < end) {
    int k = matMod(y, 9);
    bool ring = abs(cx) <= 2 && k < 6 && (abs(cx) == 2 || k == 0 || k == 5) && !(abs(cx) == 2 && (k == 0 || k == 5));
    bool bar = cx == 0 && k >= 5;
    if (!ring && !bar) { dNone(m); return m; }
    m.shade = ring ? (cx < 0 ? 1 : -1) : 0;
    return m;
  }
  vec2 q = vec2(float(cx), float(y - end));
  if (variant == 1) {
    float d = abs(length(q - vec2(-1.0, 9.0)) - 3.5);
    bool block = abs(cx) <= 4 && q.y < 6.0;
    if (block) { m.ramp = uMatRamp[MR_HAZARD]; m.shade = q.y < 1.0 ? 0 : -2; if (abs(cx) == 4) m.shade = -3; return m; }
    if (d < 1.2 && !(q.x < -1.0 && q.y < 9.0)) { dFlat(m, MR_FLAME, 2, 0.4); return m; }
    dNone(m); return m;
  }
  m.ramp = uMatRamp[MR_STEEL];
  m.shade = q.y < 2.0 ? 2 : (abs(cx) >= 4 ? -2 : (matMod(int(q.y), 4) == 0 ? -2 : 0));
  if (q.y > 11.0) { if (abs(cx) < 2) dFlat(m, MR_FLAME, 5, 2.0); else dNone(m); }
  return m;
}
// Furnace: a domed iron housing, riveted, with an arched mouth of boiling light and a stack.
PvMat dFurnace(vec2 p, vec2 s, int variant) {
  int x = int(p.x), y = int(p.y), w = int(s.x), h = int(s.y);
  PvMat m = dBase(MR_STEEL, 0);
  int cx = abs(2 * x + 1 - w) / 2, half_ = w / 2;
  if (y < 9) { if (cx > 4) dNone(m); else { m.shade = cx == 4 ? -2 : (y == 0 ? 2 : (x < half_ ? 0 : -1)); if (matMod(y, 4) == 3) m.shade = -2; } return m; }
  int roof = y < 19 ? half_ - 3 - (19 - y) : half_ - 3;
  if (y >= h - 5) roof = half_;
  if (cx > roof) { dNone(m); return m; }
  m.shade = cx == roof ? -2 : (y == 9 || y == h - 5 ? 2 : 0);
  if (y == 19 || y == 20) m.shade = y == 19 ? 1 : -2;
  if ((x & 7) == 3 && (y == 23 || y == h - 8) ) m.shade = 2;
  vec2 q = vec2(float(cx), float(y - 31));
  float d = q.y < 0.0 ? length(q) - 9.0 : max(q.x - 9.0, q.y - 7.0);
  if (d < 0.0) {
    int t = int(floor(uTime.x / 7.0));
    float n = pvValueNoise(vec2(float(x) / 4.0, float(y + t) / 3.0));
    if (d > -1.5) dFlat(m, MR_FLAME, 2, 1.2);
    else if (q.y > 1.0 - n * 7.0) dFlat(m, MR_FLAME, n > 0.62 ? 6 : (n > 0.4 ? 4 : 3), n > 0.62 ? 2.0 : 1.2);
    else dFlat(m, MR_FLAME, 1, 0.6);
    if (matMod(x, 5) == 2 && q.y > 3.0) dFlat(m, MR_RUST, 1, 0.0);
    return m;
  }
  if (d < 2.5) { m.ramp = uMatRamp[MR_RUST]; m.shade = d < 1.2 ? 1 : -2; return m; }
  return m;
}
// Blue pilot flame on a short iron post (refs/locked/biome-foundry.png).
PvMat dPilot(vec2 p, vec2 s, int seed) {
  int x = int(p.x), y = int(p.y), w = int(s.x), h = int(s.y);
  PvMat m = dBase(MR_STEEL, 0);
  int cx = abs(2 * x + 1 - w) / 2;
  if (y >= h - 7) { if ((y >= h - 2 && cx <= 4) || cx <= 1 || (y == h - 7 && cx <= 3)) { m.shade = y == h - 7 ? 2 : -1; return m; } dNone(m); return m; }
  int t = int(floor(uTime.x / 5.0));
  float n = pvRand2(ivec2(t, x + seed));
  float top = 1.0 + n * 5.0 + float(cx * cx) * 0.9;
  if (float(y) < top || cx > 3) { dNone(m); return m; }
  int lv = cx == 0 && y > h - 13 ? 7 : (cx <= 1 ? 5 : 4);
  dFlat(m, MR_BLUE, lv, lv >= 7 ? 2.4 : 1.5);
  return m;
}
// A falling stream of slag (or, with a sludge ramp, a drain outflow): spout, wobbling column, splash.
PvMat dPour(vec2 p, vec2 s, int variant) {
  int x = int(p.x), y = int(p.y), w = int(s.x), h = int(s.y);
  PvMat m = dBase(MR_STEEL, 0);
  int cx = x - w / 2;
  if (y < 6) { m.shade = y == 0 ? 2 : (abs(cx) > w / 2 - 2 ? -2 : -1); if (y == 5) m.shade = 1; return m; }
  int t = int(floor(uTime.x / 3.0));
  float n = pvValueNoise(vec2(float(x) / 2.0, float(y - t * 3) / 7.0));
  float half_ = 2.0 + n * 1.6;
  if (y > h - 7) half_ += float(y - (h - 7)) * (0.5 + n * 0.5);
  if (abs(float(cx) + 0.5) > half_) {
    if (y > h - 16 && pvRand3(ivec3(x, y + t * 2, t >> 1)) > 0.965) { dFlat(m, MR_FLAME, 5, 2.0); if (variant == 1) m.ramp = uMatRamp[MR_RUST]; return m; }
    dNone(m); return m;
  }
  bool edge = abs(float(cx) + 0.5) > half_ - 1.2;
  if (variant == 1) { dFlat(m, MR_FLAME, edge ? 0 : (n > 0.55 ? 2 : 1), 0.25); return m; }       // sludge
  dFlat(m, MR_FLAME, edge ? 2 : (n > 0.66 ? 5 : (n > 0.35 ? 4 : 3)), edge ? 0.7 : (n > 0.66 ? 1.7 : 1.1));
  return m;
}
PvMat dVending(vec2 p, vec2 s, int seed) {
  int x = int(p.x), y = int(p.y), w = int(s.x), h = int(s.y);
  PvMat m = dBase(MR_PURPLE, -1);
  if (vMat.x != 0) m.ramp = vMat.x;
  if (x == 0 || y == 0) { m.shade = 1; return m; }
  if (x == w - 1 || y >= h - 2) { m.shade = -3; return m; }
  if (x >= 3 && x < w - 5 && y >= 3 && y < h - 11) {
    int row = (y - 3) / 4, ly = (y - 3) & 3, it = (x - 3) / 3;
    if (ly == 3) dFlat(m, MR_SHELL, 4, 0.3);
    else if (matMod(x - 3, 3) < 2 && ly > 0) { float c = pvRand2(ivec2(it, row + seed)); dFlat(m, c < 0.4 ? MR_HAZARD : (c < 0.7 ? MR_RED : MR_ZONE_R), 4, 0.6); }
    else dFlat(m, MR_ZONE_R, 3, 0.5);
    return m;
  }
  if (x >= w - 4 && x < w - 2 && y > 4 && y < 12) { dFlat(m, MR_ZONE_R, (y & 2) == 0 ? 5 : 2, 1.0); return m; }
  if (y >= h - 8 && y < h - 5 && x > 3 && x < w - 5) { m.ramp = uMatRamp[MR_VOID]; m.shade = -3; return m; }
  return m;
}
// Wall and roof hardware: 0 AC unit with a fan, 1 junction box with cables and an LED,
// 2 vent louvres, 3 roof antenna mast with a beacon.
PvMat dUnit(vec2 p, vec2 s, int variant, int seed) {
  int x = int(p.x), y = int(p.y), w = int(s.x), h = int(s.y);
  PvMat m = dBase(MR_SHELL, -1);
  if (variant == 3) {
    int cx = x - w / 2;
    m.ramp = uMatRamp[MR_STEEL]; m.shade = 0;
    if (y < 2 && abs(cx) <= 1) { dFlat(m, MR_RED, 5, (int(uTime.x) / 45 + seed) % 2 == 0 ? 2.6 : 0.3); return m; }
    if (cx == 0) return m;
    if ((y == 8 || y == 15) && abs(cx) < (y == 8 ? 5 : 7)) { m.shade = -1; return m; }
    if (y > h - 12 && abs(cx) == (y - (h - 12)) / 2 + 1) { m.shade = -1; return m; }
    dNone(m); return m;
  }
  bool ex = x == 0 || x == w - 1, ey = y == 0 || y == h - 1;
  if (ex && ey) { dNone(m); return m; }
  if (y == 0) m.shade = 1; else if (ex || y == h - 1) m.shade = -3;
  if (variant == 0) {
    float r = length(p - vec2(s.y * 0.5 + 1.0, s.y * 0.5));
    float R = s.y * 0.5 - 2.0;
    if (r < R) {
      float a = atan(p.y - s.y * 0.5, p.x - s.y * 0.5 - 1.0 + 1e-4) + floor(uTime.x / 4.0) * 0.5 + float(seed);
      m.ramp = uMatRamp[MR_STEEL]; m.shade = r < 1.5 ? 1 : (fract(a * 3.0 / PV_TAU) < 0.45 ? -1 : -3);
    } else if (r < R + 1.0) m.shade = -3;
    else if (x > h + 2 && x < w - 2 && (y & 2) == 0 && y > 2 && y < h - 3) m.shade = -3;
  } else if (variant == 1) {
    if (x == w / 2) m.shade = -3;
    if (y == 3 && (x == 3 || x == w - 4)) dFlat(m, x == 3 ? MR_ZONE_R : MR_RED, 5, 1.6);
    if (y > h - 6 && !ex && (x % 5) == 2) { m.ramp = uMatRamp[MR_CABLE]; m.shade = 1; }
  } else { if (!ex && y > 1 && y < h - 2) { m.shade = (y & 3) == 2 ? -3 : ((y & 3) == 3 ? 0 : -2); } }
  return m;
}
// Crystal cluster: three to four faceted shards growing from the floor.
PvMat dCrystal(vec2 p, vec2 s, int seed) {
  PvMat m = dBase(MR_CABLE, 0);
  for (int i = 0; i < 4; i++) {
    float h1 = pvRand2(ivec2(i, seed)), h2 = pvRand2(ivec2(i, seed + 9));
    float bx = 2.5 + float(i) * (s.x - 5.0) / 3.0, ht = 5.0 + h1 * (s.y - 5.0), lean = (h2 - 0.5) * 0.6;
    float up = s.y - p.y, dx = p.x - bx - lean * up;
    float half_ = 2.3 * min(1.0, (ht - up) / 4.0);
    if (up >= 0.0 && up < ht && abs(dx) < half_) {
      int lv = dx < -0.5 ? 4 : (dx < 0.7 ? 3 : 2);
      if (up > ht - 2.0) lv = 5;
      dEmit(m, vMat.x, lv, lv >= 4 ? 1.1 : 0.6);
      return m;
    }
  }
  dNone(m); return m;
}
// Foreground junk: a black cluster of tanks, boxes, a leaning pipe and rails, with a broken
// 1 px rim in the room zone colour so it reads as a shape and not as a hole.
bool dJunkAt(vec2 p, vec2 s, int seed) {
  if (p.x < 0.0 || p.x >= s.x || p.y < 0.0 || p.y >= s.y) return false;
  float up = s.y - p.y;
  int slot = int(p.x) / 14;
  float h = pvRand2(ivec2(slot, seed));
  float lx = p.x - float(slot * 14);
  float top = 4.0 + h * (s.y - 8.0);
  if (h < 0.35) return length(vec2((lx - 7.0) / 6.5, max(up - top + 4.0, 0.0) / 4.0)) < 1.0;      // tank
  if (h < 0.7) return up < top * 0.7 && lx > 1.0 && lx < 13.0;                                     // box
  return up < 3.0 || abs(lx - 6.0) < 1.5 && up < top + 4.0 || abs(up - top - 3.0) < 1.2;          // post and rail
}
PvMat dJunk(vec2 p, vec2 s, int seed) {
  PvMat m = matNew(MR_VOID, -5, 12.0, GF_UNLIT); m.dither = 0.0;
  if (!dJunkAt(p, s, seed)) { dNone(m); return m; }
  if (!dJunkAt(p - vec2(0.0, 1.0), s, seed) && pvRand2(ivec2(int(p.x) >> 2, seed)) > 0.4) dEmit(m, dGlow(), 1, 0.2);
  return m;
}

void main() {
  vec2 s = vec2(vParam.zw);
  vec2 p = pvWorld(gl_FragCoord.xy) - vPivot.xy;
  if (vPivot.z < 0.0) p.x = s.x - p.x;
  int type = vParam.x, variant = vParam.y & 15, seed = vParam.y >> 4;
  PvMat m;
  if (type == ${DECOR.RAILING}) m = dRailing(p, s);
  else if (type == ${DECOR.LADDER}) { m = matLadderMat(matLadder(vec2(p.x - (s.x - 16.0) * 0.5, p.y))); if (vMat.x != 0 && m.ramp >= 0) m.ramp = vMat.x; }
  else if (type == ${DECOR.GIRDER}) { bool vert = s.y >= s.x; m = matGirder(matLattice(p, vert ? s.x : s.y, vert), variant == 1 ? -1 : 0); if (vMat.x != 0 && m.ramp >= 0) m.ramp = vMat.x; }
  else if (type == ${DECOR.CABLE}) m = dCable(p, s, variant, false);
  else if (type == ${DECOR.CRATE}) m = dCrate(p, s, variant);
  else if (type == ${DECOR.BARREL}) m = dBarrel(p, s);
  else if (type == ${DECOR.TERMINAL}) m = dTerminal(p, s, seed);
  else if (type == ${DECOR.STRIP_LIGHT}) m = dStrip(p, s);
  else if (type == ${DECOR.PORTAL}) m = dPortal(p, s);
  else if (type == ${DECOR.SILHOUETTE}) m = dSilhouette(p, s, variant);
  else if (type == ${DECOR.SIGN}) m = dSign(p, s, seed);
  else if (type == ${DECOR.PIPE}) { m = dPipe(p, s, variant, seed); }
  else if (type == ${DECOR.LAMP}) m = dLamp(p, s);
  else if (type == ${DECOR.DRAPE}) m = dDrape(p, s, seed, variant == 1);
  else if (type == ${DECOR.LANTERN}) m = dLantern(p, s, variant);
  else if (type == ${DECOR.STALL}) m = dStall(p, s, variant, seed);
  else if (type == ${DECOR.BUNTING}) m = dBunting(p, s, seed);
  else if (type == ${DECOR.GLYPH}) m = dGlyph(p, s, seed);
  else if (type == ${DECOR.CROWD}) m = dCrowd(p, s, seed);
  else if (type == ${DECOR.CHAIN}) m = dChain(p, s, variant);
  else if (type == ${DECOR.FURNACE}) m = dFurnace(p, s, variant);
  else if (type == ${DECOR.PILOT}) m = dPilot(p, s, seed);
  else if (type == ${DECOR.POUR}) m = dPour(p, s, variant);
  else if (type == ${DECOR.VENDING}) m = dVending(p, s, seed);
  else if (type == ${DECOR.UNIT}) m = dUnit(p, s, variant, seed);
  else if (type == ${DECOR.CRYSTAL}) m = dCrystal(p, s, seed);
  else if (type == ${DECOR.JUNK}) m = dJunk(p, s, seed);
  else discard;                                                 // 'heat' is a light with no picture
  if (m.ramp < 0) discard;
  if (m.emissive <= 0.0) m.shade += vMat.y - 128;
  vec3 n = m.normal;
  if (vPivot.z < 0.0) n.x = -n.x;
  if (abs(n.y) < 1e-5) n.y = 1e-5;      // SwiftShader atan(-0, x < 0), see docs/log/INTEGRATION.md
  oG0 = pvPackG0(m.ramp, m.shade, m.dither, 0);
  oG1 = pvPackG1(n, m.height, m.flags | vMat.w);
  oG2 = m.emissive > 0.0 ? pvPackG2(pvRamp(uRampTex, m.ramp, m.emLevel), m.emissive) : pvNoEmissive();
}
`;

/** Program definition for createProgramSet. Needs the 'materials' chunk registered. */
export function decorProgramDef() {
  return { name: DECOR_PROGRAM, vs: ['contract', DECOR_VS], fs: ['contract', 'gbufferOut', 'materials', DECOR_FS], uniforms: DECOR_UNIFORMS.slice(), blocks: ['Frame'] };
}

/**
 * @param {{gl: WebGL2RenderingContext}} ctx
 * @param {object} registry unused (the batcher owns the buffers); kept for the contract
 * @param {{use: (name:string) => {u: object}}} programs set that contains decorProgramDef()
 * @param {object} batcher gl/batch.js batcher
 * @param {{rampId?: (name:string) => number, rampTex?: object, ramps?: object, unit?: number}} [opts]
 */
export function createDecor(ctx, registry, programs, batcher, opts) { // eslint-disable-line no-unused-vars
  const o = opts || {};
  const unit = o.unit === undefined ? 1 : o.unit;
  const cap = BATCH_REGION.terrainDecor;
  let rampTable = matRampTable(o.rampId || null, o.ramps);
  let rampTex = o.rampTex || null;
  const geo = new Float32Array(cap * 4);        // x, y, w, h
  const depth = new Float32Array(cap);
  const meta = new Uint16Array(cap * 2);        // type, variant | seed << 4
  const mat = new Uint8Array(cap * 4);          // ramp, shade + 128, flags, layer
  const flip = new Int8Array(cap);
  let count = 0, roomW = 480, roomH = 270;
  let submitted = false;

  function resolveRamp(r) {
    if (r === undefined || r === null || r === 0) return 0;
    if (typeof r === 'number') return r & 255;
    if (!o.rampId) throw new Error(`decor: ramp '${r}' needs opts.rampId`);
    return o.rampId(r) & 255;
  }
  function typeOf(t) {
    if (typeof t === 'number') return t;
    const i = DECOR_NAMES.indexOf(t);
    if (i < 0) throw new Error(`decor: unknown type '${t}'`);
    return i;
  }
  function zoneRamp(x) {
    const t = x / Math.max(roomW, 1);
    return rampTable[t < 0.34 ? MR.ZONE_L : (t < 0.67 ? MR.ZONE_C : MR.ZONE_R)];
  }

  const decor = {
    /** x, y, radius, ramp id, intensity, height px per fixture light. Valid after setLevel. */
    lights: new Float32Array(64 * DECOR_LIGHT_FLOATS),
    lightCount: 0,
    get count() { return count; },
    /** Items dropped by the last submit because the batch region was full. */
    dropped: 0,

    setRampTexture(tex) { rampTex = tex; },
    setRamps(rampId, ramps) { rampTable = matRampTable(rampId || o.rampId || null, ramps); },

    /**
     * Load a room's items (allocates nothing after the first room; items beyond the region size
     * of ${cap} are ignored). Draw order = list order inside a layer.
     * @param {object[]} items DecorItem[]
     * @param {number} [roomWpx] room size in px, for the colour zones (left, centre, right thirds)
     * @param {number} [roomHpx]
     */
    setLevel(items, roomWpx, roomHpx) {
      if (roomWpx > 0) roomW = roomWpx;
      if (roomHpx > 0) roomH = roomHpx;
      count = 0; decor.lightCount = 0;
      const n = Math.min(items ? items.length : 0, cap);
      for (let i = 0; i < n; i++) {
        const it = items[i];
        const type = typeOf(it.type), def = DECOR_DEFAULTS[type];
        const x = Math.round(it.x), y = Math.round(it.y);
        const w = Math.max(1, Math.round(it.w || def.w)), h = Math.max(1, Math.round(it.h || def.h));
        const layer = it.layer === undefined ? def.layer : it.layer;
        const ramp = resolveRamp(it.ramp);
        geo[i * 4] = x; geo[i * 4 + 1] = y; geo[i * 4 + 2] = w; geo[i * 4 + 3] = h;
        depth[i] = depthZ(layer, (i + 1) * (DEPTH_SORT_RANGE / (cap + 2)));
        meta[i * 2] = type; meta[i * 2 + 1] = ((it.variant | 0) & 15) | (((it.seed | 0) & 0xfff) << 4);
        mat[i * 4] = ramp; mat[i * 4 + 1] = 128 + (it.shade | 0); mat[i * 4 + 2] = (it.flags | 0) & 255; mat[i * 4 + 3] = layer;
        flip[i] = it.flip ? -1 : 1;
        if (def.light[0] > 0 && it.light !== false && decor.lightCount < 64) {
          const L = decor.lights, k = decor.lightCount++ * DECOR_LIGHT_FLOATS;
          L[k] = x + w * 0.5;
          L[k + 1] = type === DECOR.STRIP_LIGHT || type === DECOR.LAMP ? y + h + 2
            : (type === DECOR.FURNACE ? y + h - 10 : (type === DECOR.POUR ? y + h - 8 : (type === DECOR.STALL ? y + 16 : y + h * 0.5)));
          L[k + 2] = def.light[0];
          L[k + 3] = ramp || zoneRamp(x + w * 0.5);
          L[k + 4] = def.light[1];
          L[k + 5] = def.light[2];
          L[k + 6] = type === DECOR.STRIP_LIGHT ? STRIP_CONE_COS : (type === DECOR.LAMP ? LAMP_CONE_COS : 0);
          L[k + 7] = 0;
        }
      }
      count = n;
    },

    /** Push the items that touch the padded view into the batcher. No allocation. */
    submit(view) {
      submitted = true;
      decor.dropped = 0;
      const x0 = view.camIntX - PAD_X, y0 = view.camIntY - PAD_Y, x1 = x0 + LOW_W, y1 = y0 + LOW_H;
      const f32 = batcher.f32, u16 = batcher.u16, u8 = batcher.u8;
      for (let i = 0; i < count; i++) {
        const x = geo[i * 4], y = geo[i * 4 + 1], w = geo[i * 4 + 2], h = geo[i * 4 + 3];
        if (x >= x1 || y >= y1 || x + w <= x0 || y + h <= y0) continue;
        const b = batcher.push(BATCH.TERRAIN_DECOR);
        if (b < 0) { decor.dropped++; continue; }
        const type = meta[i * 2];
        f32[(b + INST.PIVOT_X) >> 2] = x;
        f32[(b + INST.PIVOT_Y) >> 2] = y;
        f32[(b + INST.AXIS_X) >> 2] = flip[i];
        f32[(b + INST.AXIS_Y) >> 2] = 0;
        f32[(b + INST.SCALE_Y) >> 2] = 1;
        f32[(b + INST.DEPTH) >> 2] = depth[i];
        u16[(b + INST.PARAM0) >> 1] = type;
        u16[(b + INST.PARAM1) >> 1] = meta[i * 2 + 1];
        u16[(b + INST.PARAM2) >> 1] = w;
        u16[(b + INST.PARAM3) >> 1] = h;
        u8[b + INST.RAMP] = mat[i * 4];
        u8[b + INST.SHADE] = mat[i * 4 + 1];
        u8[b + INST.EMISSIVE] = 0;
        u8[b + INST.FLAGS] = mat[i * 4 + 2];
        u8[b + INST.KIND] = type === DECOR.PORTAL ? INST_KIND.PORTAL : INST_KIND.DECOR;
        u8[b + INST.LAYER] = mat[i * 4 + 3];
        u8[b + INST.ENTITY] = 0;
        u8[b + INST.RESERVED] = 0;
      }
    },

    /** Draw the TERRAIN_DECOR region into the bound G-buffer. One draw call. */
    draw(view) {
      if (!submitted) { decor.submit(view); batcher.upload(); }
      submitted = false;
      if (batcher.count(BATCH.TERRAIN_DECOR) === 0) return;
      const gl = ctx.gl;
      const prog = programs.use(DECOR_PROGRAM);
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, unwrapTexture(rampTex));
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(prog.u.uRampTex, unit);
      setMaterialUniforms(gl, prog, rampTable, roomW, roomH);
      batcher.draw(BATCH.TERRAIN_DECOR, prog);
    },
  };
  // GFLAG is part of the public item contract (item.flags); keep the import referenced for tools.
  decor.GFLAG = GFLAG;
  return decor;
}
