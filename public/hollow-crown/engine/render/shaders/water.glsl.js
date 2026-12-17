// Water pass (research/rendering.md 2.11). Flat water planes drawn after the light pass.
// The pass has no depth attachment; it tests scene depth itself so it can read it.
// Depth below the surface picks one of 4 color bands; a 1 px foam line sits on water pixels next
// to land: a neighbour whose scene is above the plane and whose G-buffer id is terrain (id 1), so
// the bridge, the ring and props in the river get no foam outline (CR-style R0b 5). Glints are stepped
// sparkle pixels keyed to world texels and stepped time; refraction offsets are whole texels.
import { COMMON_GLSL } from './common.glsl.js';

export const WATER_FS = COMMON_GLSL + `
in vec3 vNrm;
in vec3 vWorld;
in vec4 vCol;
in float vFlash;
flat in uvec2 vInfo;
uniform highp sampler2D uDepthTex;
uniform sampler2D uLitTex;
uniform sampler2D uNrmTex;     // G-buffer normal: a = object id
uniform sampler2D uSeedTex;    // light pass glow seed: alpha under 0.5 is fog of war (lightpass.js)
uniform int uFull;           // 1 = full water (refraction, glints), 0 = flat bands
layout(location = 0) out vec4 oLit;
layout(location = 1) out vec4 oInfo;  // band / 3, foam, 0 (b is the effects cover, see index.js), 1

// River ramp (BIBLE 10.1): shallow to deep, and foam.
const vec3 B0 = vec3(0.373, 0.659, 0.753); // #5fa8c0
const vec3 B1 = vec3(0.239, 0.506, 0.549); // #3d818c
const vec3 B2 = vec3(0.184, 0.416, 0.541); // #2f6a8a
const vec3 B3 = vec3(0.122, 0.227, 0.353); // #1f3a5a
const vec3 FOAM = vec3(0.910, 0.984, 1.0);  // #e8fbff
const int TERRAIN = 1;
const int REFL_TAPS = 14;
const float REFL_GAP = 0.3;   // share of rows with no mirror (R2b: 0.18 -> 0.3 with REFL_STEP 2, R2-CR-perf-5)
const float RIPPLE = 0.84;    // 1 - share of ripple dashes
const int REFL_STEP = 2;    // march stride in px (the match test takes +-1 px, so a 2 px step misses no row)
const float BAND_JIT = 0.4;  // depth jitter on band edges (tiles), keyed to 1/4-tile world cells
const float DEEP_DASH = 1.0; // flow line levels across the noise range
const float FLOW_S = 2.0;   // flow noise cell (tiles)
const float FLOW_W = 2.0;   // spacing of the flow lines across the river (tiles)

// Flow level at a world point: slow value noise plus a ramp down the river (see the flow lines in main).
float flowN(vec2 xz, float drift) {
  vec2 fq = xz / vec2(FLOW_S * 1.6, FLOW_S) + vec2(drift, 0.0), fi = floor(fq), ff = fq - fi;
  ff = ff * ff * (3.0 - 2.0 * ff);
  return mix(mix(hash21(fi), hash21(fi + vec2(1.0, 0.0)), ff.x), mix(hash21(fi + vec2(0.0, 1.0)), hash21(fi + vec2(1.0)), ff.x), ff.y) * DEEP_DASH + xz.y / FLOW_W;
}

// Depth (0..1) of the water plane y = h seen through low-res pixel q.
float planeDepth(ivec2 q, float h) {
  vec3 ro = worldAt(vec2(q) + 0.5, 0.0);
  vec3 rd = uCamFwd.xyz;
  vec3 P = ro + rd * ((h - ro.y) / rd.y);
  vec4 c = uViewProj * vec4(P, 1.0);
  return c.z / c.w * 0.5 + 0.5;
}

// Terrain above the water plane at q.
bool bank(ivec2 q, float h) {
  return texelFetch(uDepthTex, q, 0).r < planeDepth(q, h) - 2e-5 && int(texelFetch(uNrmTex, q, 0).a * 255.0 + 0.5) == TERRAIN;
}

// Round 5, bog pools: the pool's level is the plane height moved up or down (lift) by value noise
// on POOL_WOB_S-tile cells. The pool cells' corner heights slope in straight lines (waterCorners in
// game/content/map/scene.js), so a flat plane met them in straight shore runs along the old cell rows;
// the noisy level makes the shore a ragged curve at the world texel rate (the same idea as the band jitter,
// but smooth, so it holds still on a pan). POOL_WOB matches POOL_WOB in scene.js (the planes cover it).
const float POOL_WOB = 0.1;
const float POOL_WOB_S = 0.2;
const float POOL_RIM = 1.1;  // rim depth in texels' worth of height (bank slope about 0.6 a tile)
// The rim is the shallow band, lit like the bands, scaled so it lands on one water-ramp step above the body.
// At 1.0 it fell between two steps and the composite dithered the 1 to 2 texel rim into isolated dots.
const float POOL_RIM_K = 0.9;
// Round 5 fix (critic: dusk pool bodies mottled). The pools are shallow (0.1 to 0.6 under the level), so a
// band edge at 0.3 with +-0.4 of jitter crossed most of a pool's body and broke it into light and mid patches.
// The body now has one edge, at POOL_CORE, where a pool deepens toward its middle, and the jitter there is
// +-POOL_JIT/2 x BAND_JIT (0.12): the edge is still a ragged curve, but it no longer cuts islands.
const float POOL_CORE = 0.45;
const float POOL_JIT = 0.6;
float vnoise(vec2 q) {
  vec2 i = floor(q), f = q - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0)), f.x), f.y);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float scene = texelFetch(uDepthTex, p, 0).r;
  float self = gl_FragCoord.z;
  float h = vWorld.y;
  // Reconstruct with the whole-texel camera offset before converting to world
  // units. Interpolation on a clipped river triangle can otherwise nudge a
  // sample across a hash boundary during a pan, even with time frozen.
  vec2 viewXY = (vec2(anchored(p)) + 0.5 - uLow.xy * 0.5) * uCamFwd.w;
  vec2 waterXZ = vec2(viewXY.x, (h * uDepth.w - viewXY.y) / uDepth.z);
  // Round 5: bog pools (game/content/map/scene.js buildPools; vertex alpha 0, drawn by water.js with this
  // shader built with POOL defined, so every pool test below is decided when the shader compiles and
  // the river's program is the same as before) are still water.
  // They skip the river's refraction wobble, reflection march and broken foam (cost), and their rim is
  // the shallow band a step up, never the near-white river foam (Slynyrd, Pixelblog 20: a small pool is a
  // dark body with a lighter one-step rim, not a bright outline). Their shore is where the terrain under
  // the pixel rises over the pool's noisy level (plane + lift), not where it rises over the flat plane.
#ifdef POOL
  const bool pool = true;
#else
  const bool pool = false;
#endif
  // Unknown pools stay hidden. Remembered water gets a static rim and body in the composite.
  float vision = texelFetch(uSeedTex, p, 0).a;
  if (pool && vision < 0.5 / 255.0) discard;
  bool full = uFull != 0 && !pool && vision >= 0.5;
  // Dry ground under a pool plane (terrain more than POOL_WOB over it) leaves before the noise is made.
  if (pool && scene < self - 1e-6 && linDepth(self - scene) * uDepth.z > POOL_WOB) discard;
  float wn = pool ? vnoise(waterXZ / POOL_WOB_S + vec2(31.0, 7.0)) : 0.5;
  float lift = (wn - 0.5) * 2.0 * POOL_WOB;    // the pool's level over its plane here
  if (scene < self - 1e-6) {
    // Something stands in front of the water. A pool still covers terrain that stays under its level.
    if (!pool || int(texelFetch(uNrmTex, p, 0).a * 255.0 + 0.5) != TERRAIN || linDepth(self - scene) * uDepth.z > lift) discard;
  } else if (pool && scene < 1.0 && linDepth(scene - self) * uDepth.z < -lift) discard;
  float along = scene >= 1.0 ? 99.0 : linDepth(scene - self);
  float below = along * uDepth.z;              // vertical depth under the surface
  float below0 = below;
  // A smooth shift in world space breaks up the squared edges of the river bed.
  below += pool ? (wn - 0.5) * BAND_JIT * POOL_JIT : (vnoise(waterXZ * 2.7 + vec2(17.0, 3.0)) - 0.5) * BAND_JIT;
  int band = below < 0.3 ? 0 : below < 0.8 ? 1 : below < 1.6 ? 2 : 3;
  // A pool's body is a step darker than river water of its depth, so the shallow tone is left for its rim:
  // two body tones (B1 shallow, B2 core) split at POOL_CORE.
  if (pool) band = below < POOL_CORE ? 1 : 2;
  vec3 col = band == 0 ? B0 : band == 1 ? B1 : band == 2 ? B2 : B3;
  // Light the water like a surface facing up: ambient plus key, banded.
  vec3 key = uKey.rgb * uSunDir.w;
  col *= uSky.rgb * 0.35 + key * (uSunDir.y > 0.3 ? 0.85 : 0.6) + 0.12;

  ivec2 a = anchored(p);
  float t = uTime.y;
  vec3 refr = vec3(0.0);
  if (full) {
    // Whole-texel refraction offset from a stepped world-space wobble.
    float wob = hash21(floor(waterXZ * 2.0) + vec2(floor(t * 2.0), 0.0));
    ivec2 off = ivec2(wob < 0.33 ? -1 : wob < 0.66 ? 0 : 1, 0);
    ivec2 q = clampPix(p + off);
    if (texelFetch(uDepthTex, q, 0).r < self) q = p;
    refr = texelFetch(uLitTex, q, 0).rgb;
  } else {
    refr = texelFetch(uLitTex, p, 0).rgb;
  }
  float mixR = band == 0 ? 0.55 : band == 1 ? 0.3 : band == 2 ? 0.12 : 0.0;
  // A pool shows less of its bed: the bed is the old square dip, and at 0.55 its lit cell sides read as
  // a pale box under the water.
  if (pool) mixR *= 0.35;
  col = mix(col, refr, mixR);

  // R2 (GFX-ground, change 10): reflections. pixelcore light.md 19 and scenes.md 8.15 mirror across a
  // screen row on a side view; our camera looks down at a pitch, so a point at height hq over the water
  // plane shows its mirror 2 x hq x cos(pitch) x px-per-tile px lower on screen. The pass marches up the
  // column (the low-res target has row 0 at the top, so up is -y) from this water pixel and takes the first pixel whose height over the plane matches its
  // distance (banks, pines, the ring, lamp heads). The mirror is a step darker toward the water color,
  // and whole rows break off (gap) or shift by 1 px (jitter), keyed to world rows and stepped time.
  // Medium and High only: on Low the march cost 3 to 5 ms in the SwiftShader fight (perf.e2e).
  {
    float ppt = 1.0 / uCamFwd.w, cp = uDepth.w;
    ivec2 ap = anchored(p);
    float ts = uFull != 0 ? floor(t * 2.0) : 0.0;
    float rowH = hash21(vec2(float(ap.y), ts * 13.0 + 5.0));
    if (full && rowH > REFL_GAP) {
      int jit = rowH > 0.9 ? 1 : rowH < REFL_GAP + 0.08 ? -1 : 0;
      for (int k = 2; k <= REFL_TAPS; k += REFL_STEP) {
        ivec2 q = ivec2(p.x + jit, p.y - k);
        if (q.y < 0 || q.x < 0 || q.x >= int(uLow.x)) break;
        float dq = texelFetch(uDepthTex, q, 0).r;
        if (dq >= 1.0) continue;
        float hq = worldAt(vec2(q) + 0.5, dq).y - h;
        if (hq < 0.08) continue;
        if (abs(2.0 * hq * cp * ppt - float(k)) <= 1.0) {
          vec3 rc = mix(texelFetch(uLitTex, q, 0).rgb, col, 0.35) * 0.85;
          col = mix(col, rc, band == 0 ? 0.45 : 0.6);
          break;
        }
      }
    }
  }

  // R2 (GFX-ground, change 10): ripple dashes on band 2, in band 1 (the one band pair with a luma step
  // under 25, so the dashes do not add strong steps) (pixelcore
  // scenes.md 8.15: ripples on dark water are the sky's tones). Each dash is about 0.4 tile long and 1/4
  // tile (2 to 3 px) tall, keyed to world cells and stepped time, so it holds still on a pan. At night there are fewer (the water
  // is lit by the moon only).
  if (band == 2 && !pool && vision >= 0.5) {
    float ts2 = uFull != 0 ? floor(t * 1.5) : 0.0;
    vec2 rc2 = vec2(floor(waterXZ.x * 2.5 + hash21(vec2(floor(waterXZ.y * 4.0), 3.0)) * 2.0), floor(waterXZ.y * 4.0));
    if (hash21(rc2 + vec2(ts2 * 7.0, 11.0)) > RIPPLE + (1.0 - RIPPLE) * 0.6 * (1.0 - clamp((uSunDir.w - 0.35) / 0.4, 0.0, 1.0))) {
      col = mix(col, B1 * (uSky.rgb * 0.35 + key * (uSunDir.y > 0.3 ? 0.85 : 0.6) + 0.12), 0.75);
    }
  }

  // R2b (GFX-ground, R2-STYLE-7): flow lines on the deep bands. The deep band was the largest one-color
  // region of the crossing frame (up to 10.6%; band 2.5) and its rows ran flat. Contour lines of a world
  // ramp (one line each FLOW_W tiles down the screen) bent by a slow noise (FLOW_S-tile cells) cross bands
  // 2 and 3 in the next lighter tone, 1 px wide (pixelcore checks: a calm area is steps and soft large
  // structure, never one flat fill). The ramp keeps the lines open (no closed rings round a noise peak),
  // so they cut the band into strips. They hold still on a pan and drift with stepped time on Medium and High.
  if (band >= 2 && DEEP_DASH > 0.0 && !pool && vision >= 0.5) {
    // A line pixel is one whose flow level is in another whole step than the pixel one texel up or one
    // texel left. The test uses world texel sizes, not fwidth: fwidth comes from 2 x 2 pixel quads, and a
    // pan by an odd number of texels pairs other pixels, so the lines moved under a still scene (shimmer.e2e).
    float drift = uFull != 0 ? floor(t * 0.5) * 0.07 : 0.0, tw = uCamFwd.w;
    float f0 = floor(flowN(waterXZ, drift));
    if (f0 != floor(flowN(waterXZ - vec2(0.0, tw / max(uDepth.z, 0.2)), drift)) || f0 != floor(flowN(waterXZ - vec2(tw, 0.0), drift))) {
      // One step up the river ramp from the tone this pixel is matched to (the composite picks water
      // in the river ramp), so the line reads at every mood: at dusk all deep water lands on #1f3a5a.
      float d3 = dot(col - B3, col - B3), d2 = dot(col - B2, col - B2), d1 = dot(col - B1, col - B1);
      col = d3 <= d2 && d3 <= d1 ? B2 : d2 <= d1 ? B1 : B0;
    }
  }

  // Foam: this water pixel touches the bank (a 4-neighbour of terrain whose scene is above the plane).
  // The line is LW = uPix.y texels wide (round(detail), at most 2; 1 at 'high'), so on the fine grid it keeps the classic
  // on-screen width of one base texel; the broken line is the next LW texels, its dither cells LW wide.
  int LW = clamp(int(uPix.y + 0.5), 1, 2);
  float foam = 0.0;
  ivec2 N[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
#ifdef POOL
  // A pool's rim from depth alone (Roystan, "Toon Water Shader": the shoreline is where the water over the
  // ground is shallower than a threshold), so it needs no neighbour reads: terrain within POOL_RIM texels'
  // worth of height under the pool's level, at the pool banks' usual slope. Objects standing in the pool
  // are not terrain under it, so they get no rim.
  if (scene < 1.0 && below0 + lift < POOL_RIM * uCamFwd.w) foam = 1.0;
#else
  for (int i = 0; i < 4 * LW; i++) {
    ivec2 q = clampPix(p + N[i & 3] * (1 + (i >> 2)));
    if (bank(q, h)) foam = 1.0;
  }
  // A second, broken foam pixel steps along the shore over time.
  if (foam == 0.0 && full) {
    ivec2 ab = ivec2(floor(vec2(a) / float(LW)));
    for (int i = 0; i < 4 * LW; i++) {
      ivec2 q = clampPix(p + N[i & 3] * (LW + 1 + (i >> 2)));
      if (bayer4(ab + ivec2(int(t * 4.0), 0)) < 0.35 && bank(q, h)) foam = 0.5;
    }
  }
  // Foam gate (high-res pass; Roystan, "Toon Water Shader", foam from depth with an object mask): no foam
  // within 2 texels of an object that stands over the water (the bridge, its piers, props), so the bridge
  // foot gets no white band.
  if (foam > 0.0) {
    for (int i = 0; i < 8; i++) {
      ivec2 q = clampPix(p + N[i & 3] * (1 + (i >> 2)));
      int qi = int(texelFetch(uNrmTex, q, 0).a * 255.0 + 0.5);
      if (qi != TERRAIN && texelFetch(uDepthTex, q, 0).r < 1.0) { foam = 0.0; break; }
    }
  }
#endif
  if (!pool && vision < 0.5) foam = 0.0;
  // Glints (high-res pass; t3ssel8r water devlog, stepped highlights): a short dash of 2 or 3 texels along x
  // at a hashed point of a 1/4-tile world cell, about one cell in 330 a time step, not a 1/7-tile speck.
  // Sized in texels (uCamFwd.w: world size of a texel), so they keep their shape at every pixel size.
  float glint = 0.0;
  if (full && band > 0 && foam == 0.0) {
    vec2 gc = floor(waterXZ * 4.0), gu = fract(waterXZ * 4.0);
    float g = hash21(gc + vec2(0.0, floor(t * 3.0) * 17.0));
    if (g > 0.997) {
      vec2 at = vec2(hash21(gc + vec2(5.0, 9.0)), hash21(gc + vec2(13.0, 2.0))) * 0.6 + 0.2;
      float tw = max(uCamFwd.w, 1e-4), dx = (gu.x - at.x) * 0.25 / tw, dz = (gu.y - at.y) * 0.25 * max(uDepth.z, 0.2) / tw;
      float len = g > 0.9985 ? 3.0 : 2.0;
      if (dx >= 0.0 && dx < len && abs(dz) < 0.5) glint = 1.0;
    }
  }
  // Broken light on flowing water (Pixelblog 10). Each group has a long
  // crest and a much shorter broken echo. The groups drift downstream in
  // discrete steps, and only the sun-facing sliver catches the sky.
  if (vision >= 0.5 && foam == 0.0) {
    float slide = full ? floor(t * 3.0) / 48.0 : 0.0;
    vec2 meander = waterXZ * vec2(0.63, 1.75) - vec2(slide, slide * 0.35);
    meander.x += hash21(vec2(floor(meander.y), 7.0));
    vec2 cell = floor(meander), uv = fract(meander);
    float spray = hash21(cell + vec2(26.0, 5.0));
    if (spray > 0.62) {
      float d = uv.x - 0.5;
      float y = uv.y - 0.45 + d * d * 0.43;
      if (abs(d) < (spray - 0.62) * 0.73 + 0.06 && abs(y) < 0.058) col = band > 1 ? B0 : vec3(0.61, 0.84, 0.87);
      if (spray > 0.84 && abs(d - 0.14) < 0.085 && abs(y - 0.22) < 0.045) col = B0;
    }
    if (band < 2) col = max(col, (band == 0 ? B0 : B1) * mix(0.73, 1.0, uSunDir.w));
  }
  vec3 lightCol = key + uSky.rgb * 0.3;
  // Foam color follows the mood's light, with a floor so at night it stays clearly lighter than the
  // shallow band and the line keeps its read (CR-style R0b 5).
  // R2 (GFX-ground, change 9): the foam takes the mood's water color in dim light. By day it is the
  // near-white foam; at dusk it is mostly the shallow band and at night the shallow band a step up,
  // so the bank never gets a near-white outline at night (LOCKED; pixelcore scenes.md 8.15: ripples on dark
  // water are in the sky's tones).
  float dayF = clamp((uSunDir.w - 0.6) / 0.4, 0.0, 1.0);
  if (foam > 0.0) col = pool ? POOL_RIM_K * B0 * (uSky.rgb * 0.35 + key * (uSunDir.y > 0.3 ? 0.85 : 0.6) + 0.12) : mix(B0 * 1.2, FOAM, dayF) * clamp(lightCol + 0.25, 0.55, 1.0);
  if (glint > 0.0) col = mix(col, FOAM, 0.8) * clamp(lightCol + 0.4, 0.0, 1.2);
  oLit = vec4(col, 1.0);
#ifdef POOL
  // A pool's rim is a band step, not foam: it is written as band 0 (the pool's body is band 1 to 3), and
  // the foam channel stays for the river's foam line (no pass reads it; the checks measure river foam).
  oInfo = vec4(foam > 0.0 ? 0.0 : float(band) / 3.0, 0.0, 0.0, 1.0);
#else
  oInfo = vec4(float(band) / 3.0, foam, 0.0, 1.0);
#endif
}`;
