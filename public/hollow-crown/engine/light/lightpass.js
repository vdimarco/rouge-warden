// Light pass: one full-screen pass on the low-res target. Reads the G-buffer, writes lit color and a glow seed.
// Model (research/rendering.md 2.4 to 2.6, LOCKED.md "Shading" and "Light"):
// - Sun: n.l x hard shadow x cloud, mixed with the hemisphere term (n.y), looked up in the material's ramp
//   row -> 3 bands (4 on shiny materials). Each band has its own ambient (ground, mix, sky), the shadow band
//   pulls toward the mood's shadow tint and the lit band warms toward the key color (hue moves between bands).
// - Shiny materials (metal, glass, crystal, water): one hard specular step lifts a pixel into the 4th band.
// - Point lights from the tile lists: attenuation x a soft n.l, summed, quantized once to the strongest
//   light's 3 or 4 steps -> stepped pools. A light only ever lifts a pixel.
// - Mood grade: the unlit value takes the mood ambient's hue (dusk violet, night navy) and night sinks.
// - Haze as an even veil. Fog of war has three levels with a smooth spatial contour
//   and two-tone patches of world-anchored mist in the dark.
// G-buffer contract (written by engine/render, E2): RT0 RGBA8 = albedo rgb + emissive a;
// RT1 RGBA8 = octahedral world normal rg + material id b (byte, MATERIALS) + object id a; depth texture.
import { program, dataTexture, tex2D, FULLSCREEN_VS, drawFullscreen } from '../gl/index.js';
import { CLOUDS_GLSL } from './clouds.js';
import { buildRamps, RAMP_W, RAMP_H, MATERIALS } from './ramps.js';
import { TILE_CAP, TILE_ROW, POOL_DROP, POOL_FIT, FLOOR_MIN, FLOOR_MAX } from './tiles.js';

// Octahedral normal encoding (Cigolle et al., "A Survey of Efficient Representations for Independent
// Unit Vectors", JCGT 2014). E2 writes with octEncode; the light pass reads with octDecode.
export const OCT_GLSL = `
vec2 octWrap(vec2 v) { return (1.0 - abs(v.yx)) * vec2(v.x >= 0.0 ? 1.0 : -1.0, v.y >= 0.0 ? 1.0 : -1.0); }
vec2 octEncode(vec3 n) {
  n /= (abs(n.x) + abs(n.y) + abs(n.z));
  vec2 e = n.z >= 0.0 ? n.xy : octWrap(n.xy);
  return e * 0.5 + 0.5;
}
vec3 octDecode(vec2 f) {
  f = f * 2.0 - 1.0;
  vec3 n = vec3(f.x, f.y, 1.0 - abs(f.x) - abs(f.y));
  float t = clamp(-n.z, 0.0, 1.0);
  n.x += n.x >= 0.0 ? -t : t;
  n.y += n.y >= 0.0 ? -t : t;
  return normalize(n);
}`;

// 4 x 4 Bayer threshold, built from bits instead of a 16-entry table (same values as the table
// 0 8 2 10 / 12 4 14 6 / 3 11 1 9 / 15 7 13 5; a local array was slow in SwiftShader).
export const BAYER_GLSL = `
float bayer4(ivec2 q) {
  int x = q.x & 3, y = q.y & 3, e = x ^ y;
  int m = ((e & 1) << 3) | ((y & 1) << 2) | (e & 2) | ((y >> 1) & 1);
  return (float(m) + 0.5) / 16.0;
}`;

// Floor pools: a ring at level lv adds POOL_BASE + (1 - POOL_BASE) * lv of the light.
const POOL_BASE = 0.15;
// Rings on low floors (see the light pass).
const FLOOR_RINGS = 3;
// G6 cast shadow: share of the key kept in a cast shadow, and the pull toward the shadow tint's hue.
export const CAST_KEEP = 0.35, CAST_HUE = 0.3;

const FS = `
uniform sampler2D uAlbedo;
uniform sampler2D uNormal;
uniform sampler2D uDepth;
uniform sampler2D uRamp;
uniform sampler2D uLights;
uniform highp usampler2D uTiles;
uniform sampler2D uFog;
uniform highp sampler2DShadow uShadow;
uniform highp sampler2DShadow uShadowDyn; // High: animated casters (shadow.js cache); else the same map as uShadow
uniform mat4 uInvViewProj;
uniform mat4 uShadowMat;
uniform mat4 uViewProj;   // forward camera matrix (unit rim: the screen direction of the moon or the lamp)
uniform int uLine;        // unit line width in texels (size.js line: 1 at 'high', round(detail) elsewhere)
uniform vec3 uSunDir, uKeyColor, uSky, uGround, uShadowTint, uHaze, uViewDir, uInk;
uniform vec4 uGrade;
uniform vec2 uActor;      // actor fill on unit pixels (R2 GFX-units): x add (alb x x), y luma floor; by mood
uniform float uKeyI, uAmbK, uPoolK, uHazeAmt, uShadowOn, uShadowTexel, uShadowSize, uShadowDither, uFogOn, uLightsOn;
uniform vec2 uLow, uFogScale;
uniform ivec2 uOrigin;
uniform float uGrainWidth; // texels per painted mark, snapped to the pixel grid
uniform int uTilesX;
uniform int uShinyMask;

const float POOL_ALB = 0.25, POOL_FLAT = 0.5, POOL_HUE_L = 0.8, POOL_TINT = 0.5;
const float RING_JIT = 0.3;
const float CAST_KEEP = ${CAST_KEEP.toFixed(3)}, CAST_HUE = ${CAST_HUE.toFixed(3)};
// Lamp rim on units (R2 GFX-units; pixelcore SKILL.md lever 5, the rim is a lit plane): a unit pixel whose
// normal faces a point light (n.l x falloff over LAMP_RIM_T) and grazes the view (n.v under LAMP_RIM_GRAZE)
// takes the lit band in that light's hue. It is picked in the unit's own ramp (composite).
const float LAMP_RIM_T = 0.08, LAMP_RIM_GRAZE = 0.7, LAMP_RIM_K = 1.1;
const float FLOOR_RINGS = ${FLOOR_RINGS.toFixed(1)};
${OCT_GLSL}
${BAYER_GLSL}
${CLOUDS_GLSL}
layout(location = 0) out vec4 oLit;
layout(location = 1) out vec4 oGlow;

vec3 worldPos(ivec2 p, float d) {
  vec4 ndc = vec4((vec2(p) + 0.5) / uLow * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec4 w = uInvViewProj * ndc;
  return w.xyz / w.w;
}

// Hard sun shadow: 1 compare tap on High, 4 below, then a threshold with at most 1 px of world-anchored dither.
float sunShadow(vec3 wp, vec3 n, ivec2 q) {
  vec3 sp = (uShadowMat * vec4(wp + n * uShadowTexel * 1.5, 1.0)).xyz;
  if (sp.x <= 0.0 || sp.y <= 0.0 || sp.x >= 1.0 || sp.y >= 1.0 || sp.z >= 1.0) return 1.0;
  float s;
  if (uShadowSize >= 2048.0) {
    // High: one nearest compare tap (shadow.js); a 2048 map is finer than the low-res pixel, so the
    // edge is hard (0 px mixed zone in light.e2e). Smaller maps need the 4 linear taps to stay within 1 px.
    s = texture(uShadow, sp) * texture(uShadowDyn, sp);
  } else {
    float o = 0.5 / uShadowSize;
    s = 0.25 * (texture(uShadow, vec3(sp.xy + vec2(-o, -o), sp.z)) + texture(uShadow, vec3(sp.xy + vec2(o, -o), sp.z))
              + texture(uShadow, vec3(sp.xy + vec2(-o, o), sp.z)) + texture(uShadow, vec3(sp.xy + vec2(o, o), sp.z)));
  }
  return s > 0.5 + (bayer4(q) - 0.5) * uShadowDither ? 1.0 : 0.0;
}

const float FOLIAGE_RIM = 1.2, FOLIAGE_SKY = 0.3;
const float UNIT_LIGHT_W = 0.35, UNIT_LIGHT_SHARE = 0.66, UNIT_LIGHT_FLOOR = 0.16; // units under a lamp (high-res pass; graphics round 2: share 0.6 -> 0.66, floor 0.12 -> 0.16)
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// Unit night read (track U): the actor fill's night add (light/index.js ACTOR_NIGHT x), the night light floor and
// its pull, and the rim's gain (a share of the pixel's lightness, added in the albedo's hue).
const float ACTOR_NIGHT_X = 0.3, UNIT_NIGHT_FLOOR = 0.26, UNIT_POOL_FLOOR = 0.2, UNIT_FLOOR_PULL = 0.5;
const float UNIT_RIM_GAIN = 1.08;
// The albedo's hue at lightness 1 (a dark albedo is not blown up past a fixed gain).
vec3 unitHue(vec3 a) { return a / max(luma(a), 0.08); }
bool sameUnit(ivec2 q, int oid) {
  vec4 m = texelFetch(uNormal, clamp(q, ivec2(0), ivec2(uLow) - 1), 0);
  return (int(m.b * 255.0 + 0.5) & 128) != 0 && int(m.a * 255.0 + 0.5) == oid;
}
const float FOG_FLOOR_NIGHT = 0.1;   // unknown fog of war at night: luma floor (P5C)
const vec3 FOG_LIFT = vec3(0.62, 0.72, 1.0); // a cool night blue
const float FOG_GROUND_L = 0.3;      // unknown fog: lightness of the plain ground under it
const float FOG_FLOOR_GROUND = 0.18; // unknown ground at night: luma floor of the light mist patches
const float FOG_MIST = 2.5, FOG_MIST_CUT = 0.44;
float mistHash(vec2 i) { return fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453); }
float mistNoise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mistHash(i), mistHash(i + vec2(1.0, 0.0)), f.x), mix(mistHash(i + vec2(0.0, 1.0)), mistHash(i + 1.0), f.x), f.y);
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 alb = texelFetch(uAlbedo, p, 0);
  float d = texelFetch(uDepth, p, 0).r;
  if (d >= 1.0) { oLit = vec4(alb.rgb, 1.0); oGlow = vec4(0.0); return; }
  vec4 nm = texelFetch(uNormal, p, 0);
  vec3 wp = worldPos(p, d);
  vec3 n = octDecode(nm.rg);
  int mat = int(nm.b * 255.0 + 0.5) & 31;
  bool terrain = int(nm.a * 255.0 + 0.5) == 1;
  bool paving = terrain && (mat == ${MATERIALS.stone} || mat == ${MATERIALS.glass} || mat == ${MATERIALS.clay} || mat == ${MATERIALS.brick});
  ivec2 q = p - uOrigin;

  // Sun through the ramp.
  float nl = max(dot(n, uSunDir), 0.0);
  float shv = uShadowOn > 0.5 && nl > 0.0 ? sunShadow(wp, n, q) : 1.0;  // 1 lit, 0 in the cast shadow
  float sh = 1.0 - (1.0 - shv) * uGrade.w;   // moon-weighted highlight
  float cl = cloudMask(wp.xz);
  // G6 (shadows): a cast shadow keeps CAST_KEEP of the key, so a sunlit face in shadow drops one ramp
  // band (lit to mid), not to the form-shadow band. Faces turned from the sun keep band 0 (pixelcore
  // light.md 4 and 11: an umbra floor of .2-.45 of the key; t3ssel8r: cast shadow one step down the ramp).
  // The moon casts the same one-band shadow: it is no longer black, so NIGHT_SHADOW no longer thins it.
  float u = clamp(nl * mix(CAST_KEEP, 1.0, shv) * cl * 0.78 + (n.y * 0.5 + 0.5) * 0.22, 0.0, 1.0);
  vec4 rp = texelFetch(uRamp, ivec2(int(u * 255.0 + 0.5), mat), 0);
  int band = int(rp.g * 255.0 / 64.0 + 0.5);
  float level = rp.r;
  if (!paving && ((uShinyMask >> mat) & 1) == 1 && sh * cl > 0.5 && nl > 0.0) {
    vec3 hv = normalize(uSunDir + uViewDir);
    if (pow(max(dot(n, hv), 0.0), 48.0) > 0.5) { band = 3; level = 1.0; }
  }
  vec3 amb = band == 0 ? mix(uGround, uSky, 0.35) : band == 1 ? mix(uGround, uSky, 0.65) : uSky;
  vec3 c = alb.rgb * (amb * uAmbK + uKeyColor * uKeyI * level);
  c = mix(c, uShadowTint, rp.b);                                   // shadow bands go cool
  // G6: cast shadow takes the mood's shadow tint as a hue at its own lightness (no darker), so it reads
  // as cool shade in the material's own ramp, not as a black slab.
  c = mix(c, uShadowTint * (luma(c) / max(luma(uShadowTint), 1e-3)), CAST_HUE * (1.0 - shv));
  c = mix(c, c * uKeyColor * 1.15, rp.a);                          // lit bands go warm
  if (band == 3) c = mix(c, uKeyColor * (0.55 + 0.45 * uKeyI), 0.45); // highlight
  // R2b (GFX-ground, R2-STYLE-6): moon rim on foliage. In dim light the 3 bands of a pine fell to one
  // navy (83% of pine px at night, 2 colors). The mid and lit bands lift by up to FOLIAGE_RIM as the key
  // dims (pixelcore light.md 10, actor light used on props), so a pine keeps 3 steps toward the moon.
  // In the shadow band the tier tops that face the sky lift by half, so a pine in shadow keeps 2 steps.
  if (mat == ${MATERIALS.foliage}) c *= 1.0 + FOLIAGE_RIM * clamp((1.0 - uKeyI) / 0.4, 0.0, 1.0) * (band == 2 ? 1.0 : band == 1 ? 0.5 : n.y > FOLIAGE_SKY ? 0.25 : 0.0);

  // Mood grade (R0b CR-style 2): the unlit value takes the hue of the mood's ambient (ground bounce
  // and sky), with its lightness kept, so dusk leans violet and night navy before the palette pick.
  // Night also sinks a little. Point-lit pixels are set below and keep their light's color.
  vec3 tint = mix(uGround, uSky, 0.5);
  c = mix(c, tint * (luma(c) / max(luma(tint), 1e-3)), uGrade.x) * uGrade.y;
  // Separate the cool canopy and lit crowns without introducing extra bands.
  if (mat == ${MATERIALS.foliage}) {
    c *= band == 0 ? vec3(0.74, 0.84, 1.18) : band == 1 ? vec3(0.88, 0.91, 1.07) : vec3(1.05, 1.0, 0.91);
  }
  // The grade encodes 1 - 0.6 * night weight. Retain one distinct plane
  // for moon shadows after the palette lifts the darks.
  float nightW = clamp((1.0 - uGrade.w) / 0.6, 0.0, 1.0);
  if (shv < 0.5) c *= mix(vec3(1.0), vec3(0.53, 0.60, 0.86), nightW);
  // Keep the playing surface at least a value step below hero metal.
  if (paving) c *= mix(0.79, 1.0, nightW);
  float sunL = luma(c);

  // Point lights: stepped pools. Two lists per tile (tiles.js): low floors read the floor list and
  // skip the first POOL_DROP tiles of height (a lamp 1.5 tiles up still puts its brightest ring on the
  // ground under it); everything else reads the sphere list with a plain 3D distance.
  // The falloff of every light is summed first and quantized once, to the steps of the strongest
  // light, so overlapping pools still give 3 or 4 rings (R0b CR-style 7).
  vec3 pe = vec3(0.0);
  float pw = 0.0, best = 0.0, pst = 3.0, share = 0.0;
  bool isUnit = (int(nm.b * 255.0 + 0.5) & 128) != 0;
  float rimBest = 0.0;
  vec3 rimHue = vec3(0.0), rimPos = vec3(0.0);
  // Helmets and shoulders must use the same actor exposure as vertical faces.
  // The floor list permits lights far above the ground and flattens the albedo.
  bool floorLow = !isUnit && n.y > 0.7 && wp.y >= ${FLOOR_MIN.toFixed(3)} && wp.y <= ${FLOOR_MAX.toFixed(3)};
  if (uLightsOn > 0.5) {
    int row = ((p.y >> 4) * uTilesX + (p.x >> 4)) * 2 + (floorLow ? 1 : 0);
    float drop = floorLow ? ${POOL_DROP.toFixed(3)} : 0.0;
    float fit = floorLow ? ${POOL_FIT.toFixed(3)} : 1.0;   // floor pools end at POOL_FIT of the radius
    // Broken stone and blades catch the fringe of a lamp differently. A small
    // bias by the painted surface keeps the outer ring from becoming a disc.
    if (floorLow) {
      // Only erode the outer fringe. The tile light list stops at fit.
      float grain = mistHash(floor(vec2(q) / uGrainWidth)) - 0.5;
      float bounce = min(1.0, 2.8 * luma(alb.rgb));
      fit *= mix(1.0, min(1.0, 0.62 + 0.33 * bounce + grain * 0.35), nightW);
    }
    uvec4 tq = texelFetch(uTiles, ivec2(0, row), 0);    // count + first 3 slots
    int cnt = min(int(tq.r), ${TILE_CAP});
    for (int i = 0; i < cnt; i++) {                    // ends at the list's real count
      int k = i + 1;
      if ((k & 3) == 0) tq = texelFetch(uTiles, ivec2(k >> 2, row), 0);
      int li = int(tq[k & 3]);
      vec4 a = texelFetch(uLights, ivec2(li * 2, 0), 0);
      vec3 L = a.xyz - wp;
      float dy = max(abs(L.y) - drop, 0.0);
      float d2 = L.x * L.x + L.z * L.z + dy * dy;
      float rr = a.w * fit;
      if (d2 >= rr * rr) continue;                   // rejected on squared distance, before any other math
      vec4 b = texelFetch(uLights, ivec2(li * 2 + 1, 0), 0);
      float nlp = dot(n, L) * inversesqrt(max(dot(L, L), 1e-8));
      float x = (1.0 - sqrt(d2) / rr) * (floorLow ? 1.0 : clamp(0.8 + 0.2 * nlp, 0.0, 1.0));
      pe += b.rgb * x;
      pw += x;
      if (isUnit && nlp * x > rimBest) { rimBest = nlp * x; rimHue = b.rgb; rimPos = a.xyz; }
      if (x > best) { best = x; pst = b.w; }
    }
  }
  if (pw > 0.0) {
    // Floors keep at most FLOOR_RINGS rings: a pool there often crosses two materials (grass and road),
    // and each material shows its own color of the ring it splits, so 3 rings read as 3 or 4 shades.
    float st = floorLow ? min(pst, FLOOR_RINGS) : pst;
    // Ring edges on floors are broken by up to 1 px in small world-anchored clusters, so the pools
    // are not perfect target discs (they follow the ground, LOCKED "Light").
    float jit = floorLow ? (mistHash(floor(vec2(q) * 0.5)) - 0.5) * RING_JIT : 0.0;
    float lv = clamp(ceil(min(pw, 1.0) * st + jit - 0.001), 1.0, st) / st;   // one quantize for the summed light
    vec3 hue = pe / pw;                                  // light color, mixed where pools meet
    vec3 lc;
    if (!isUnit && n.y > 0.7) {
      // Floors: a ring sets the lightness: the unshadowed floor plus a step per ring (as R0a: ring 1
      // jumps a full ramp step, each next ring about one more), from the albedo's lightness pulled
      // half way to POOL_ALB and the light's hue at a fixed lightness. The hue is the albedo's leaned
      // toward the light. So a ring stays one shade with or without a cast shadow under it, where
      // amber and teal pools mix, and mostly on a patterned floor (R0b CR-style 7, 8).
      float u0 = clamp(nl * cl * 0.78 + (n.y * 0.5 + 0.5) * 0.22, 0.0, 1.0);
      vec4 r0 = texelFetch(uRamp, ivec2(int(u0 * 255.0 + 0.5), mat), 0);
      int b0 = int(r0.g * 255.0 / 64.0 + 0.5);
      vec3 a0 = (b0 == 0 ? mix(uGround, uSky, 0.35) : b0 == 1 ? mix(uGround, uSky, 0.65) : uSky) * uAmbK + uKeyColor * uKeyI * r0.r;
      // A cast sun shadow shows through the outer ring only (the shadowed sun value there); inner rings
      // cover it. Dropping every ring by one in shadow kept more shadow but cut the lamp rays with 3 or
      // 4 shades from 65% to 40% (R0b, measured), and no shadow at all hid every night sun shadow.
      // A shadow from the moon never crosses 0.5 in the weighted test (min 0.6).
      // Use coverage here so the outer ring retains a visible cast shadow.
      float lvf = shv * cl < 0.5 && nl > 0.0 && lv < 1.5 / st ? 0.0 : lv;
      float la = mix(luma(alb.rgb), POOL_ALB, POOL_FLAT * uGrade.w); // retain more of the painted texture at night
      // At night vary light reflected off the chipped lip of a flagstone.
      if (terrain) la *= 1.0 + nightW * clamp(2.2 * (luma(alb.rgb) - 0.32), -0.34, 0.27);
      // In sunlight the lamp tints worn stone but the ironed edge of a
      // paving slab should never become a second white spell telegraph.
      float exposure = terrain ? (paving ? mix(0.65, 1.0, nightW) : mix(0.82, 1.0, nightW)) : 1.0;
      float lt = la * luma(a0) * (paving ? mix(0.76, 1.0, nightW) : 1.0) + exposure * (la * 0.8 + 0.2) * POOL_HUE_L * (${POOL_BASE} + ${1 - POOL_BASE} * lvf) * uPoolK;
      vec3 h = (alb.rgb / max(luma(alb.rgb), 0.02)) * mix(vec3(1.0), hue / max(luma(hue), 1e-3), POOL_TINT);
      if (paving) lt = min(lt, mix(0.59, 0.69, nightW));
      // Green moss already reflects the sky. Keep a cool fire over the
      // grass below the mint rim of the towers and the nearby health bars.
      if (terrain && mat == ${MATERIALS.moss} && hue.b > hue.r)
        lt = min(lt, 0.32 + 0.19 * lvf + 0.15 * nightW);
      lc = lvf > 0.0 ? h * (lt / max(luma(h), 1e-3)) : c;
    } else {
      // Walls and units: the light picks the mid band, or the lit band at the full ring, of the
      // material in the light's color, instead of adding a new shade.
      float plev = lv > 0.99 ? 1.0 : 0.5;
      vec3 pamb = lv > 0.99 ? uSky : mix(uGround, uSky, 0.65);
      lc = alb.rgb * (pamb * uAmbK + hue * plev * 0.9);
      // Units under a lamp (high-res pass, lamp glare): the light is added on top of the sun value, not
      // in its place, through a soft shoulder (Reinhard et al. 2002, "Photographic Tone Reproduction for
      // Digital Images", L / (1 + L / W) on the point-light part only), and its share of the pixel is
      // capped at UNIT_LIGHT_SHARE, so the sun's form bands and the albedo stay and the warm hue shows.
      if (isUnit) {
        // Broad, hard light planes. Back faces keep the cool shadow, upper
        // faces keep their own material rather than taking on the lamp colour.
        float front = rimBest > 0.23 ? 1.0 : rimBest > 0.025 ? 0.85 : 0.48;
        vec3 P = max(lc - c, vec3(0.0)) * front;
        P /= 1.0 + luma(P) / UNIT_LIGHT_W;
        float cap = UNIT_LIGHT_SHARE / (1.0 - UNIT_LIGHT_SHARE) * max(sunL, UNIT_LIGHT_FLOOR), pl = luma(P);
        if (pl > cap) P *= cap / pl;
        lc = c + P;
      }
    }
    // A light never darkens: it can only lift the pixel (R0b CR-style 10).
    float ll = luma(lc);
    if (ll > sunL) { share = 1.0 - sunL / ll; c = lc; }
  }

  // Actor fill (R2 GFX-units; pixelcore light.md 10, "murk" row: actorLight). Units carry a small light of
  // their own at dusk and night, so a unit on dark ground is lighter than the ground round it and its
  // interior stays above the outline ink. It adds alb x uActor: the unit's own hue, its own ramp.
  if (isUnit && rimBest > LAMP_RIM_T && dot(n, uViewDir) < LAMP_RIM_GRAZE) {
    vec3 rc = alb.rgb * (uSky * uAmbK + rimHue * LAMP_RIM_K);
    if (luma(rc) > luma(c)) c = rc;
  }
  if (isUnit) {
    // Keep the two planes warm and cool even when both are in a lantern pool.
    if (band == 0 && rimBest < 0.23) c *= vec3(0.89, 0.94, 1.14);
    if (band >= 2) c *= vec3(1.10, 1.04, 0.98);
    c += alb.rgb * (uActor.x + 0.175);
    // On readable planes the key carries an ivory reflection. A dark material
    // still takes some light, while lit steel reaches its brightest ramp step.
    if (band >= 2 || rimBest > 0.23) c += vec3(0.20, 0.155, 0.08);
    else if (band == 1 || rimBest > 0.025) c += vec3(0.075, 0.07, 0.08);
    // Keep armour highlights and cloth from turning white in overlapping
    // spell pools. Only the facing rim and emissive details can go brighter.
    float lu = luma(c);
    if (lu > 0.64) c *= (0.64 + min(0.12, (lu - 0.64) * 0.25)) / lu;
    if (lu < uActor.y) c = lu > 1e-3 ? c * (uActor.y / lu) : alb.rgb * uActor.y / max(luma(alb.rgb), 1e-3);
    // Unit night read (track U, 2026-12-14; fix round 2026-12-14). Dim weight: the actor fill's share of its
    // night value (dusk about 0.4, night 1, day 0).
    float dimW = clamp(uActor.x / ACTOR_NIGHT_X, 0.0, 1.0);
    if (dimW > 0.0) {
      // Light floor: off a lamp pool a unit is a value step above the dark ground (UNIT_NIGHT_FLOOR); in a pool
      // (by its summed falloff) the floor eases to UNIT_POOL_FLOOR, which only keeps the darkest bands off the
      // ink. The lamp already lifts the unit there (the capped addition above) and the unit keeps its own darker
      // value on the lit ring: a floor raised over the pool (1.25x its value) lifted red bodies into the
      // palette's orange ramp (critic: Sela's dress one flat clipped orange), and so did 0.26 inside the pool;
      // no floor in the pool let 4 dark pixels fall to ink (render.e2e clash-night). The lift is the albedo's own
      // hue (a neutral moon fill on the unit's ramp), not a scale of the lit colour; a soft floor
      // (UNIT_FLOOR_PULL of the way) keeps the form bands.
      float fl = mix(UNIT_NIGHT_FLOOR, UNIT_POOL_FLOOR, min(pw, 1.0)) * dimW;
      lu = luma(c);
      if (lu < fl) c += unitHue(alb.rgb) * ((fl - lu) * UNIT_FLOOR_PULL);
    }
    // One-texel rim on the light-facing silhouette (pixel-art rim or back light: Saint11's rim-light and
    // selout notes, Ronja's toon rim (n.l-masked), done in screen space as Ben Golus sizes lines: the texel
    // just inside the unit's line on the side that faces the lamp, else the moon, takes a lighter value.
    // The composite still draws the line itself (team colour inside ink at 'high'), so the rim sits inside it.
    // The rim adds light in the albedo's hue tinted by the light, so it reads as a lit edge, not a clip.
    // (A hue-keeping rescale of channels over 1 was tried and dropped: lamp-lit pale Kilnguards went from
    // the clamp's pale yellow to saturated orange, and dusk unit contrast fell.)
    int oid = int(nm.a * 255.0 + 0.5);
    vec3 to = rimBest > LAMP_RIM_T ? rimPos : wp + uSunDir * 4.0;
    vec4 c0 = uViewProj * vec4(wp, 1.0), c1 = uViewProj * vec4(to, 1.0);
    vec2 sd = c1.xy / c1.w - c0.xy / c0.w;
    float sl = length(sd);
    if (sl > 1e-5) {
      ivec2 st = ivec2(round(sd / sl));
      if (sameUnit(p + st * uLine, oid) && !sameUnit(p + st * (uLine + 1), oid)) {
        vec3 hue = rimBest > LAMP_RIM_T ? rimHue : uKeyColor;
        vec3 h = unitHue(alb.rgb) * mix(vec3(1.0), hue / max(luma(hue), 1e-3), 0.5);
        // Even in daylight an edge carries the hue of the light. Keep the
        // fill below this accent so a fighter reads against an active spell.
        c += mix(h, hue, 0.28) * (max(luma(c), UNIT_NIGHT_FLOOR) * UNIT_RIM_GAIN);
      }
    }
  }

  // Foliage needs larger value groups than metal. Give a warm canopy
  // three broad steps, with gold only at the tips. Even high noon must leave
  // a step for the heroes and the luminous parts of the environment.
  if (mat == ${MATERIALS.foliage} && !terrain && !isUnit) {
    bool copper = alb.r > alb.g * 1.15;
    float value = luma(c);
    float cap = copper ? 0.73 : 0.58;
    if (alb.r > 0.95 && copper) cap = 0.84;
    float roll = copper ? 0.43 : 0.36;
    float exposure = min(cap, min(value, roll) + 0.42 * max(value - roll, 0.0));
    c *= exposure / max(value, 0.001) * (1.0 - 0.21 * nightW);
  }
  // Emissive pixels light themselves and seed the glow.
  float e = alb.a;
  c = mix(c, alb.rgb, e);
  oGlow = vec4(alb.rgb * e, 1.0);

  // Haze: one even veil of the mood's haze color over the whole view. The old step over the top 18%
  // was a screen-space edge and shimmered on its row when the camera moved (R0b CR-style 12).
  c = mix(c, uHaze, uHazeAmt);

  // Fog of war: visible, explored (darker, desaturated), unknown (near ink).
  if (uFogOn > 0.5) {
    // Smooth sampling (Inigo Quilez, "Better texture filtering", iquilezles.org/articles/texture): the
    // bilinear weights go through a smoothstep, so the 0.5 contour has no kink at each fog texel (the
    // half-tile stairs next to the fine pixels). One fetch, as before.
    vec2 fs = vec2(textureSize(uFog, 0)), fu = wp.xz * uFogScale * fs + 0.5, fi = floor(fu), ff = fu - fi;
    ff = ff * ff * (3.0 - 2.0 * ff);
    vec2 f = texture(uFog, (fi + ff - 0.5) / fs).rg;
    // The contour is a plain 0.5 threshold of the smooth-sampled fog (track U fix round, 2026-12-14). A 4 x 4
    // Bayer jitter of it (+-0.06) left lone dark texels on alternate cells where a lamp pool meets the fog at
    // dusk, the dot grid of dusk.e2e (Medium, high pixels: 0.38 against a gate of 0.3; traced by track W). The
    // smooth sampling above already gives the contour its shape, so the dither added only the lattice.
    float t = 0.5;
    if (f.r < t) {
      float l = dot(c, vec3(0.3, 0.59, 0.11));
      // A small amount of the object's own value above the blue fog floor keeps
      // distant silhouettes visible.
      if (f.g >= t) c = mix(vec3(l), c, 0.35) * uGrade.z + uShadowTint * 0.12;
      else {
        // Ground (object id 1) in unknown fog keeps only its shape, not its own colour: the mood tint at
        // a fixed lightness, shaded by the slope. Its cell pattern (path against grass) no longer shows
        // through the dark (2026-12-14). Props and buildings keep a little of their own value.
        if (int(nm.a * 255.0 + 0.5) == 1) {
          vec3 ft = mix(uGround, uSky, 0.5);
          c = ft * (FOG_GROUND_L * (0.6 + 0.4 * max(n.y, 0.0)) / max(luma(ft), 1e-3));
          l = luma(c);
        }
        bool fogGround = int(nm.a * 255.0 + 0.5) == 1;
        c = uInk + mix(c, mix(vec3(l), c, 0.3), nightW) * mix(0.06, 0.18, nightW);
        // Unknown ground skips the composite's night lift (it would pick a ramp per albedo step), so its
        // floor is set at the lifted level here: a dim cool plain, not a near-black band.
        // Two levels in soft world-anchored patches (value noise, FOG_MIST tiles): a flat plane at the
        // lifted level made the night as bright as dusk, one at the dark floor a near-black band on phones.
        float mist = fogGround ? step(FOG_MIST_CUT, mistNoise(wp.xz / FOG_MIST)) : 0.0;
        // At dusk the same mist gathers in the distance. Daylight stays flat.
        float mistW = min(1.0, uActor.x / 0.12); // full by dusk
        float dayFloor = fogGround ? mix(0.176, 0.135 + 0.08 * mist, mistW) : 0.117;
        float lf = luma(c), floorL = mix(dayFloor, mix(FOG_FLOOR_NIGHT, FOG_FLOOR_GROUND, mist), nightW);
        if (lf < floorL) c += (floorL - lf) * FOG_LIFT / luma(FOG_LIFT);
      }
      // Glow seed alpha marks fog for the composite: 0 unknown, 1/255 explored (under its halo threshold).
      oGlow = vec4(0.0, 0.0, 0.0, f.g >= t ? 1.0 / 255.0 : 0.0);
      share = 0.0;
    }
  }
  // Alpha: 1 - the point-light share of the lit value (1 = no point light). Free for the composite
  // to pick a light-tinted ramp where a light dominates (CR-style R0b 1, E2).
  oLit = vec4(clamp(c, 0.0, 1.0), 1.0 - share);
}`;

const IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const SHINY_MASK = (1 << MATERIALS.metal) | (1 << MATERIALS.glass) | (1 << MATERIALS.crystal) | (1 << MATERIALS.water);

// GPU side of the light pass: program, ramp texture, light and tile data textures.
export function createLightPass(gl, opts = {}) {
  const maxLights = opts.maxLights || 256;
  const prog = program(gl, FULLSCREEN_VS, FS, { name: 'light' });
  const ramp = tex2D(gl, { w: RAMP_W, h: RAMP_H, format: 'rgba8', data: buildRamps(opts.materials), filter: 'nearest' });
  const lightTex = dataTexture(gl, maxLights * 2, 1, 'rgba32f');
  let tileTex = dataTexture(gl, TILE_ROW / 4, 1, 'rgba16ui');
  const blankFog = tex2D(gl, { w: 1, h: 1, format: 'rg8', data: new Uint8Array([255, 255]) });

  return {
    prog, ramp, lightTex,
    get tileTex() { return tileTex; },
    rebuildRamps(materials) { ramp.upload(buildRamps(materials)); },
    // tiles: result of the tile builder.
    uploadLights(tiles) {
      if (tiles.count) lightTex.upload(tiles.lightData.subarray(0, tiles.count * 8), 0, 0, tiles.count * 2, 1);
      const rows = tiles.tilesX * tiles.tilesY * 2;   // two lists per tile
      if (tileTex.h !== rows) tileTex.resize(TILE_ROW / 4, rows);
      tileTex.upload(tiles.tileData, 0, 0, TILE_ROW / 4, rows);
    },
    // u: per-frame values from lighting/index.js. tex: { albedo, normal, depth, shadow, shadowDyn, fog }.
    draw(u, tex) {
      const U = prog.u;
      gl.useProgram(prog.prog);
      tex.albedo.bind(0); tex.normal.bind(1); tex.depth.bind(2); ramp.bind(3); lightTex.bind(4); tileTex.bind(5);
      (tex.fog || blankFog).bind(6); tex.shadow.bind(7); (tex.shadowDyn || tex.shadow).bind(8);
      gl.uniform1i(U.uAlbedo, 0); gl.uniform1i(U.uNormal, 1); gl.uniform1i(U.uDepth, 2); gl.uniform1i(U.uRamp, 3);
      gl.uniform1i(U.uLights, 4); gl.uniform1i(U.uTiles, 5); gl.uniform1i(U.uFog, 6); gl.uniform1i(U.uShadow, 7); gl.uniform1i(U.uShadowDyn, 8);
      gl.uniformMatrix4fv(U.uInvViewProj, false, u.invViewProj);
      gl.uniformMatrix4fv(U.uShadowMat, false, u.shadowMat);
      gl.uniformMatrix4fv(U.uViewProj, false, tex.viewProj || IDENT);
      gl.uniform1i(U.uLine, Math.max(1, Math.min(2, tex.line || 1)));
      gl.uniform3fv(U.uSunDir, u.sunDir); gl.uniform3fv(U.uKeyColor, u.keyColor); gl.uniform1f(U.uKeyI, u.keyIntensity);
      gl.uniform3fv(U.uSky, u.sky); gl.uniform3fv(U.uGround, u.ground); gl.uniform3fv(U.uShadowTint, u.shadowTint);
      gl.uniform3fv(U.uHaze, u.haze); gl.uniform3fv(U.uViewDir, u.viewDir); gl.uniform3fv(U.uInk, u.ink);
      gl.uniform4f(U.uGrade, u.grade[0], u.grade[1], u.grade[2], u.grade[3]);
      gl.uniform1f(U.uAmbK, u.ambient); gl.uniform2f(U.uActor, u.actor ? u.actor[0] : 0, u.actor ? u.actor[1] : 0); gl.uniform1f(U.uPoolK, u.pool); gl.uniform1f(U.uHazeAmt, u.hazeAmount);
      gl.uniform1f(U.uShadowOn, u.shadowOn); gl.uniform1f(U.uShadowTexel, u.shadowTexel); gl.uniform1f(U.uShadowSize, u.shadowSize);
      gl.uniform1f(U.uShadowDither, u.shadowDither); gl.uniform1f(U.uFogOn, u.fogOn); gl.uniform1f(U.uLightsOn, u.lightsOn);
      gl.uniform2f(U.uLow, u.lowW, u.lowH); gl.uniform2f(U.uFogScale, u.fogScale[0], u.fogScale[1]);
      gl.uniform2i(U.uOrigin, u.origin[0], u.origin[1]);
      gl.uniform1f(U.uGrainWidth, u.grainWidth || 1);
      gl.uniform1i(U.uTilesX, u.tilesX); gl.uniform1i(U.uShinyMask, SHINY_MASK);
      gl.uniform4fv(U.uClouds, u.clouds); gl.uniform1f(U.uCloudDim, u.cloudDim);
      drawFullscreen(gl);
    },
    destroy() {
      for (const t of [ramp, lightTex, tileTex, blankFog]) gl.deleteTexture(t.tex);
    },
  };
}
