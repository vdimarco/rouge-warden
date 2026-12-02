// render/composite.js: frame graph pass 8. Lane D.
// Spec: SYNTHESIS 1.4 items 5 to 8 and 10, G6 (outer outline), G18, CONTRACTS lane D notes.
//
// One full-screen pass. It draws into the framebuffer that is bound when run() is called (the
// frame graph binds `scene`, 576x352, which shares the G-buffer depth; depth is not touched).
//
// Per pixel:
//   1. light = direct + gi * ao + ambientFloor, all linear rgb. Light is quantized once, here,
//      after accumulation: level = pvLightLevel(weight(light), worldPx, g0 dither, g0 shade).
//      Entities (g0.a != 0) are held at pvEntityFloor. GF_UNLIT pixels sit at level 5 + shade.
//   2. colour = ramp[rampId][level] * mix(1, tint, uTint.a). `tint` is the hue of the light,
//      snapped to 24 hues x 3 saturation steps and scaled to keep brightness, so a magenta light
//      turns grey steel magenta and the set of colours on screen stays finite:
//      every lit pixel is (ramp entry) x (one of 73 tints). Entities take half of uTint.a, so
//      armour keeps its own ramp hue in every zone. Lit geometry is clamped to never be darker
//      than uVoid.rgb (a shadow must not read as a hole).
//   3. AO from the SDF: clamp(sd / aoRadius)^2 in air, exp(sd / penetration) inside occluders,
//      floor aoMin; applied to GI only. Half strength on the cascade tier.
//   4. Rim (GF_RIM entities): a silhouette pixel whose outer side has more haze light (fogLight:
//      the flux of the FOG lights, no normal term) than its inner side gains 1 or 2 levels and is
//      mixed RIM_MIX toward the pure hue of that light.
//   5. Outline (G6): an id-0 pixel with a 4-neighbour that has an id and GF_OUTLINE is drawn in that
//      neighbour's ramp level 0 mixed uVoid.a toward uVoid.rgb; skipped where the neighbour's lit
//      level is >= RENDER.outlineSkipLevel.
//   6. Emissive: colour = mix(colour, g2.rgb, min(strength, 1)).
//   7. Glow = fog (two octaves of world-anchored value noise x height falloff, lit by fogLight x 1.8
//      and GI x 0.4) + wet-ground streaks (GF_WET: 8 taps over 24 px of GI (the blurred emissive)
//      and fog light, mirrored about the nearest surface above, fading out 24 px down, cut into
//      2 px columns with a hashed gain and into puddles). Glow is posterized to GLOW_STEPS (24)
//      hard levels (no dither: a dithered haze reads as noise over the whole frame; tried again in
//      round 2 at half amplitude, same result) and screen-blended.
//   8. Optional 16^3 LUT grade.
// Output alpha: 1 on geometry, 0 on empty pixels (ramp 0, id 0, no flags), whose rgb is the void
// colour plus glow. Foreground silhouettes drawn in ramp 0 must set a flag (GF_UNLIT) to count.
// Not built: water mirror (lane F's water), the blob contact shadow, uTint.rgb.
//
// Biome block fields read: uAmbient.a (ambient floor), uVoid, uFogColor, uFogParams (x height
// falloff 0..1, y noise cells per px, zw scroll in cells per second), uTint.a (tint amount),
// uWeather.z (wetness). Frame block: uOrigin, uTime.y, uDebug.x ('sdf', 'direct', 'gi' views).
// State left behind: blend off, depth test off, depth mask off.

import { RENDER, LIGHTING } from '../config.js';
import { DEBUG_VIEWS } from '../contracts.js';
import { FULLSCREEN_VS, drawFullscreen } from '../gl/fullscreen.js';
import { GI_RANGE } from './light/giFlood.js';

export const GLOW_STEPS = 56;   // 24 drew visible rings round every lamp (round 4, walls)
export const TINT_HUES = 24;
export const TINT_SATS = 3;
/** Strength of the wet-ground streaks (1 = the wave-2 value, which did not read in play). */
export const WET_GAIN = 2.2;

const f = (n) => (Number.isInteger(n) ? n.toFixed(1) : String(n));
const dbg = (name) => DEBUG_VIEWS.indexOf(name) + 1;

const COMPOSITE_FS = `
// ---- composite ----
uniform sampler2D uG0;
uniform sampler2D uG1;
uniform sampler2D uG2;
uniform sampler2D uSdf;
uniform sampler2D uLight;
uniform sampler2D uFogLight;
uniform sampler2D uGi;
uniform sampler2D uGiDir;
uniform sampler2D uRampTex;
uniform sampler3D uLut;
uniform ivec4 uOpts;      // GI tier (0 flood, 1 cascades), wet on, fog on, LUT on
in vec2 vUv;
out vec4 oColor;

const vec3 LW = vec3(0.30, 0.45, 0.25);   // level weight: keeps blue and magenta lights from reading as dark
const float RIM_MIX = 0.6;                 // share of the light's hue in a rim pixel
const float RIM_VALUE = 0.95;              // brightness of that hue
// Characters: light above the knee is squeezed, so a portal or a lamp tints them but never takes
// them to the pale end of their ramps; the haze in front of them is capped for the same reason.
const float ENT_KNEE = 0.55;
const float ENT_OVER = 0.08;
const float ENT_GLOW_MAX = 0.05;
// Walls: the light weight is nudged per masonry block, so the edge of a light pool steps along
// the blocks instead of drawing a ring.
const vec2 WALL_BLOCK = vec2(8.0, 4.0);
const float WALL_BREAK = 0.30;

// Hue of a light as a brightness-keeping multiplier, snapped to ${TINT_HUES} hues x ${TINT_SATS} saturation steps.
vec3 tintOf(vec3 c) {
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  if (mx < 1e-4) return vec3(1.0);
  float sq = floor((mx - mn) / mx * ${f(TINT_SATS)} + 0.5) * (1.0 / ${f(TINT_SATS)});
  if (sq <= 0.0) return vec3(1.0);
  float dl = mx - mn, h;
  if (c.r >= mx) h = (c.g - c.b) / dl;
  else if (c.g >= mx) h = 2.0 + (c.b - c.r) / dl;
  else h = 4.0 + (c.r - c.g) / dl;
  h = floor(h * ${f(TINT_HUES / 6)} + 0.5) * (1.0 / ${f(TINT_HUES / 6)});
  vec3 pure = clamp(abs(mod(h + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  vec3 t = mix(vec3(1.0), pure, sq);
  return min(t / dot(t, LW), vec3(2.5));
}

vec3 giAt(vec2 lowPx, vec3 n) {
  vec2 uv = lowPx * uOrigin.zw;
  if (uOpts.x == 0) {
    vec3 t = texture(uGi, (lowPx + mod(uOrigin.xy, 4.0)) * uOrigin.zw).rgb;   // world-anchored 4 px grid
    return t * t * ${f(GI_RANGE)};
  }
  vec3 t = texture(uGi, uv).rgb;
  vec2 dm = texture(uGiDir, uv).rg;
  return t * t * (${f(LIGHTING.rcDirBase)} + ${f(LIGHTING.rcDirGain)} * max(dot(vec2(n.x, -n.y), dm), ${f(LIGHTING.rcDirMin)}));
}

// Accumulated light at a pixel (linear rgb).
vec3 lightAt(ivec2 p, vec4 g1) {
  vec4 s = texelFetch(uSdf, p, 0);
  bool occ = s.a > 0.5;
  float ao;
  if (occ) {
    // Inside an occluder GI fades with depth like direct light does; deep interiors keep the floor only.
    ao = exp(min(s.b + 0.5, 0.0) * (1.0 / ${f(LIGHTING.penetration)}));
  } else {
    ao = mix(${f(LIGHTING.aoMin)}, 1.0, pow(clamp(s.b * (1.0 / ${f(LIGHTING.aoRadius)}), 0.0, 1.0), 2.0));
    if (uOpts.x != 0) ao = mix(1.0, ao, ${f(LIGHTING.aoCascadeScale)});
  }
  // Occluder pixels take GI at their nearest surface pixel, so a wall face is lit by the room.
  vec3 gi = giAt(occ ? s.xy : vec2(p) + 0.5, pvNormal(g1));
  return texelFetch(uLight, p, 0).rgb + gi * ao + vec3(uAmbient.a);
}

int levelOf(vec3 light, ivec2 p, vec4 g0, vec4 g1) {
  int shade = pvShade(g0);
  if (pvHasFlag(g1, GF_UNLIT)) return clamp(5 + shade, 0, PV_BANDS - 1);
  ivec2 wp = p + ivec2(uOrigin.xy);
  bool entity = pvEntityId(g0) != 0;
  float w = dot(light, LW);
  if (entity) {
    if (w > ENT_KNEE) w = ENT_KNEE + (w - ENT_KNEE) * ENT_OVER;
  } else {
    // World-anchored blocks, every other course shifted by half a block, plus a finer second size.
    vec2 q = vec2(wp) / WALL_BLOCK;
    q.x += 0.5 * mod(floor(q.y), 2.0);
    w *= 1.0 + (pvRand2(ivec2(floor(q))) - 0.5) * WALL_BREAK;
  }
  int level = pvLightLevel(w, wp, pvDither(g0), shade);
  return entity ? pvEntityFloor(level) : level;
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 wpx = p + ivec2(uOrigin.xy);
  vec4 g0 = texelFetch(uG0, p, 0);
  vec4 g1 = texelFetch(uG1, p, 0);
  vec4 g2 = texelFetch(uG2, p, 0);
  int id = pvEntityId(g0);
  int flags = pvFlags(g1);
  int ramp = pvRampId(g0);
  bool empty = ramp == 0 && id == 0 && flags == 0;

  vec3 light = lightAt(p, g1);
  int level = levelOf(light, p, g0, g1);
  // The neutral floor is taken half out of the tint source, so dim lit walls keep their hue.
  vec3 tintSrc = light - vec3(uAmbient.a * 0.75);

  int view = int(uDebug.x + 0.5);
  if (view == ${dbg('sdf')}) {
    vec4 s = texelFetch(uSdf, p, 0);
    float d = abs(s.b);
    float band = floor(d * 0.25) * 0.04;
    oColor = vec4(s.a > 0.5 ? vec3(0.9 - band * 2.0, 0.35, 0.1) : vec3(0.05, 0.25 + band, 0.6 - band), 1.0);
    if (d < 1.0) oColor.rgb = vec3(1.0);
    return;
  }
  if (view == ${dbg('direct')}) { vec3 d = texelFetch(uLight, p, 0).rgb; oColor = vec4(d / (1.0 + d), 1.0); return; }
  if (view == ${dbg('gi')}) { vec3 g = giAt(vec2(p) + 0.5, pvNormal(g1)); oColor = vec4(sqrt(g / (1.0 + g)), 1.0); return; }

  // Rim: silhouette pixels of GF_RIM entities, on the side the light comes from.
  bool rim = false;
  if (id != 0 && (flags & GF_RIM) != 0 && (flags & GF_UNLIT) == 0) {
    ivec2 e = ivec2(0);
    if (pvEntityId(texelFetch(uG0, p + ivec2(1, 0), 0)) != id) e.x += 1;
    if (pvEntityId(texelFetch(uG0, p - ivec2(1, 0), 0)) != id) e.x -= 1;
    if (pvEntityId(texelFetch(uG0, p + ivec2(0, 1), 0)) != id) e.y += 1;
    if (pvEntityId(texelFetch(uG0, p - ivec2(0, 1), 0)) != id) e.y -= 1;
    if (e != ivec2(0)) {
      ivec2 hi = ivec2(PV_LOW) - 1;
      // The haze light is the flux of the room's coloured lights with no normal term, so it is the
      // same whatever stands behind the character (the direct buffer is not: over the open shaft
      // there is no surface to light). Brighter outside than inside = the light comes from there.
      vec3 lo = texelFetch(uFogLight, clamp(p + e * 3, ivec2(0), hi), 0).rgb;
      vec3 li = texelFetch(uFogLight, clamp(p - e * 4, ivec2(0), hi), 0).rgb;
      float a = dot(lo, LW), b = dot(li, LW);
      if (a > 0.1 && a > b * 1.04) {
        // One step only inside a very bright source (a portal): two took the silhouette to white.
        level = min(level + (a > 0.7 && a < 1.6 ? 2 : 1), PV_BANDS - 1);
        tintSrc = lo + vec3(uAmbient.a * 0.5);
        rim = true;
      }
    }
  }

  vec3 col = pvRamp(uRampTex, ramp, level);
  if ((flags & GF_UNLIT) == 0) {
    // Entities take half the wall tint, so a ramp colour stays inside its own ramp (red armour stays
    // red in the magenta zone); their rim pixels take the full hue of the light that hits them.
    // In very strong light (a portal) they take almost none: a cyan multiply greys red armour out.
    float ta = id == 0 ? uTint.a : uTint.a * 0.5 * clamp(1.6 - dot(light, LW), 0.2, 1.0);
    col = min(col * mix(vec3(1.0), tintOf(tintSrc), ta), vec3(1.0));
    if (rim) {
      // A multiply tint cannot put teal on red armour (it only darkens it). The rim is half ramp
      // colour, half the pure hue of the light: one fixed mix per (ramp entry, tint), still finite.
      vec3 hue = tintOf(tintSrc);
      col = mix(col, hue * (RIM_VALUE / max(hue.r, max(hue.g, hue.b))), RIM_MIX);
    }
    // Lit geometry is never darker than the void behind it: a shadow reads as shadow, not as a hole.
    if (!empty) col = max(col, uVoid.rgb);
  }
  float alpha = 1.0;

  if (id == 0) {
    // G6 outer outline. First neighbour in the order right, left, down, up wins.
    for (int k = 0; k < 4; k++) {
      ivec2 q = p + (k == 0 ? ivec2(1, 0) : k == 1 ? ivec2(-1, 0) : k == 2 ? ivec2(0, 1) : ivec2(0, -1));
      vec4 n0 = texelFetch(uG0, q, 0);
      if (pvEntityId(n0) == 0) continue;
      vec4 n1 = texelFetch(uG1, q, 0);
      if (!pvHasFlag(n1, GF_OUTLINE)) continue;
      if (levelOf(lightAt(q, n1), q, n0, n1) < ${RENDER.outlineSkipLevel}) {
        col = mix(pvRamp(uRampTex, pvRampId(n0), 0), uVoid.rgb, uVoid.a);
        empty = false;
      }
      break;
    }
  }
  if (empty) { col = uVoid.rgb; alpha = 0.0; }

  col = mix(col, g2.rgb, clamp(g2.a * PV_EMISSIVE_MAX, 0.0, 1.0));

  // Glow: fog and shafts, wet streaks. Posterized, then screen-blended.
  vec3 glow = vec3(0.0);
  if (uOpts.z != 0 && uFogColor.a > 0.0) {
    vec2 wp = vec2(wpx) + 0.5;
    float nz = pvValueNoise2Oct(wp * uFogParams.y + uFogParams.zw * uTime.y);
    float hf = clamp(1.0 - uFogParams.x * (1.0 - (float(p.y) + 0.5) / PV_LOW.y), 0.0, 1.0);
    float dens = uFogColor.a * (0.85 + 0.15 * nz) * hf;
    // Integrator, wave 2: characters stand in front of most of the haze. At full strength the
    // screen-blended glow washed the hero's ramp out to a grey-teal and hid the outline.
    if (id != 0) dens *= 0.3;
    // Round-3 finding 6: over the open shaft (nothing in the play layer) the haze is thinner, so the
    // city stays dark and the walkways in front of it keep their contrast.
    if (empty) dens *= 0.6;
    // Cone light counts double against the GI wash, so a shaft under a strip reads as a shaft.
    vec3 fl = texelFetch(uFogLight, p, 0).rgb * 1.8 + giAt(vec2(p) + 0.5, vec3(0.0, 0.0, 1.0)) * 0.4;
    glow += (fl + uFogColor.rgb) * dens;
    if (id != 0) {
      float mg = max(glow.r, max(glow.g, glow.b));
      if (mg > ENT_GLOW_MAX) glow *= ENT_GLOW_MAX / mg;
    }
  }
  if (uOpts.y != 0 && (flags & GF_WET) != 0 && uWeather.z > 0.0) {
    vec4 s = texelFetch(uSdf, p, 0);
    // Mirror about the nearest surface when it is above this pixel; otherwise reflect from 1 px up.
    float dd = (s.a > 0.5 && s.y < float(p.y)) ? float(p.y) + 0.5 - s.y : 1.0;
    float fade = clamp(1.0 - dd * (1.0 / ${f(RENDER.wetStreakLength)}), 0.0, 1.0);
    if (fade > 0.0) {
      // Half-rate mirror: 24 px of floor depth shows 12 px of the scene above, stretched into a streak.
      float my = float(p.y) + 0.5 - dd * 1.5 - 1.0;
      vec3 acc = vec3(0.0);
      for (int k = 0; k < ${RENDER.wetStreakTaps}; k++) {
        vec2 q = vec2(float(p.x) + 0.5, my - float(k) * ${f(RENDER.wetStreakLength / RENDER.wetStreakTaps)});
        float w = 1.0 - float(k) * (1.0 / ${f(RENDER.wetStreakTaps)});
        // The GI buffer is the blurred emissive, so 3 px tap spacing cannot step over a small emitter.
        vec3 e = max(giAt(q, vec3(0.0, 0.0, 1.0)) - uAmbient.rgb, vec3(0.0));
        acc += (e + texture(uFogLight, q * uOrigin.zw).rgb * 0.5) * w;
      }
      // Streaks, not a sheet: 2 px columns with a hashed gain, broken where puddles end (world-anchored).
      float sg = pvRand2(ivec2(wpx.x >> 1, 3));
      float pud = pvValueNoise(vec2(float(wpx.x) * (1.0 / 22.0), 5.0));
      float streak = (0.15 + 1.1 * sg * sg) * smoothstep(0.25, 0.5, pud);
      glow += acc * (uWeather.z * fade * streak * ${f(WET_GAIN)} / ${f(RENDER.wetStreakTaps + 1)});
    }
  }
  float gm = max(glow.r, max(glow.g, glow.b));
  if (gm > 1e-3) {
    float gc = gm / (1.0 + gm);
    // No dither here (tried in round 2 at half amplitude: checker fields over most of the wall).
    float q = floor(gc * ${f(GLOW_STEPS)} + 0.5) * (1.0 / ${f(GLOW_STEPS)});
    if (q > 0.0) {
      vec3 t = tintOf(glow);
      vec3 add = t / max(t.r, max(t.g, t.b)) * q;
      col = col + add * (1.0 - col);
    }
  }

  if (uOpts.w != 0) col = texture(uLut, col * (15.0 / 16.0) + 0.5 / 16.0).rgb;
  oColor = vec4(col, alpha);
}
`;

export const COMPOSITE_UNIFORMS = Object.freeze(['uG0', 'uG1', 'uG2', 'uSdf', 'uLight', 'uFogLight', 'uGi', 'uGiDir', 'uRampTex', 'uLut', 'uOpts']);

/** Program definitions for createProgramSet. */
export function compositeProgramDefs() {
  return [{ name: 'composite', vs: [FULLSCREEN_VS], fs: ['contract', COMPOSITE_FS], uniforms: COMPOSITE_UNIFORMS.slice(), blocks: ['Frame', 'Biome'] }];
}

/**
 * @param {import('../gl/context.js').GLContext} ctx
 * @param {object} registry
 * @param {object} programs program set that contains compositeProgramDefs()
 * @returns {Composite}
 */
export function createComposite(ctx, registry, programs) {
  const composite = {
    /** Quality switches (quality.wet, quality.fog). */
    wet: true,
    fog: true,
    /**
     * Draw the lit, quantized frame into the bound framebuffer.
     * @param {{g0:object, g1:object, g2:object, sdf:object, light:object, fogLight:object}} targets TexHandles
     * @param {{tier:string, bind:(unit:number)=>void}} gi
     * @param {object} rampTex TexHandle (palette.rampTex)
     * @param {object|null} lutTex Tex3DHandle (palette.lutTex), or null for no grade
     * @param {object|null} biome unused: the Biome uniform block carries it
     * @param {object} view unused: the Frame uniform block carries it
     */
    run(targets, gi, rampTex, lutTex, biome, view) {
      const gl = ctx.gl;
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
      const prog = programs.use('composite');
      const u = prog.u;
      targets.g0.bind(0); targets.g1.bind(1); targets.g2.bind(2); targets.sdf.bind(3);
      targets.light.bind(4); targets.fogLight.bind(5);
      gi.bind(6);
      rampTex.bind(8);
      gl.uniform1i(u.uG0, 0); gl.uniform1i(u.uG1, 1); gl.uniform1i(u.uG2, 2); gl.uniform1i(u.uSdf, 3);
      gl.uniform1i(u.uLight, 4); gl.uniform1i(u.uFogLight, 5); gl.uniform1i(u.uGi, 6); gl.uniform1i(u.uGiDir, 7);
      gl.uniform1i(u.uRampTex, 8); gl.uniform1i(u.uLut, 9);
      gl.activeTexture(gl.TEXTURE9);
      gl.bindTexture(gl.TEXTURE_3D, lutTex ? lutTex.obj : null);
      gl.uniform4i(u.uOpts, gi.tier === 'cascades' ? 1 : 0, composite.wet ? 1 : 0, composite.fog ? 1 : 0, lutTex ? 1 : 0);
      drawFullscreen(ctx);
      gl.activeTexture(gl.TEXTURE0);
    },
  };
  return composite;
}
