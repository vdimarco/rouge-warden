// Public API of engine/light (ARCHITECTURE 2.4): toon ramp, stepped light pools, tiled lights, sun shadow,
// moods, clouds and fog of war.
//
// createLighting(gl, renderer, { quality, moods, timer }) -> Lighting
//   moods                          createMoods() for BIBLE 9.1
//   setMood(moodState)             sets the sun from a mood sample (also cloud strength)
//   setSun({ dir, color, intensity, sky, ground, shadowTint, haze, clouds })
//   setLights(list)                [{ x, y, z, color, intensity, radius, steps: 3|4, flicker, pulse, seed }]
//   setTime(seconds)               fx time for flicker, pulse and clouds
//   shadowPass(draw, camera, key?, dynamic?)
//                                  draw: fn(lightViewProj, shadow, part) or { drawDepth(lightViewProj, shadow, part) };
//                                  part 0 all casters, 1 static only, 2 animated only (R2 GFX-perf cache)
//   lightPass(gbuffer, camera, fog, out)
//       gbuffer: { albedo, normal, depth } textures, or a gl/target with color[0], color[1], depth
//       camera:  { viewProj } (column-major); fog: createFogTextures() result or null (all visible)
//       out:     optional gl/target with 2 RGBA8 colors; default is lighting.output (lit, glow seed)
//   setFog(fog), setQuality(name), setDebug({ shadows, lights, fog, clouds, stressLights }), stats(),
//   restore(gl), destroy()
//   Lights tagged `torch: true` are dropped while the last setMood() mood has torchesOn false.
//   setDebug({ stressLights: n }) adds n test lights spread over the view (perf checks at 128 lights).
import { QUALITY, m4, hex } from '../core/index.js';
import { target } from '../gl/index.js';
import { createMoods } from './moods.js';
import { createShadow } from './shadow.js';
import { createTileBuilder } from './tiles.js';
import { createLightPass } from './lightpass.js';
import { createClouds } from './clouds.js';
import { lightLevel } from './flicker.js';

export { createMoods, MOOD_TABLE, sunDirection } from './moods.js';
export { buildRamps, MATERIALS, SHINY, RAMP_W, RAMP_H } from './ramps.js';
export { createShadow } from './shadow.js';
export { buildTiles, createTileBuilder, TILE_PX, TILE_CAP } from './tiles.js';
export { createLightPass, OCT_GLSL, BAYER_GLSL } from './lightpass.js';
export { flicker, pulse, lightLevel, seedOf } from './flicker.js';
export { createFogTextures } from './fog.js';
export { createClouds, CLOUDS_GLSL, CLOUD_DEFAULTS } from './clouds.js';

const INK = hex('#0b0e24');

// Integer pixel of a coordinate whose fraction is fixed but noisy: floor when the fraction is near 0.5,
// round when it is near 0, so float noise never flips the result.
function stablePixel(v) {
  const f = v - Math.floor(v);
  return Math.abs(f - 0.5) < 0.25 ? Math.floor(v) : Math.round(v);
}

// Mood grade for the light pass (R0b CR-style 2): [hue weight, brightness]. The unlit value leans
// toward the mood ambient's hue by the hue weight, and is scaled by brightness. Both follow the key
// intensity, so day (1.0) is untouched, dusk (0.75) leans a little and night (0.35) leans and sinks.
// setSun({ grade: [w, k] }) overrides.
// out[2]: brightness kept on explored fog of war. At night the ambient is already low, so the day
// factor (0.5) turned explored ground into outline ink (R2 CR-game 3); night keeps more of it.
// out[3]: how much of the sun shadow shows. Moon shadows at night keep NIGHT_SHADOW of their depth, so
// the ground under the pines is not one ink color (R2 CR-game 3).
// At night the hue weight is at least NIGHT_HUE: a raised moon key would otherwise cut the lean
// (it follows the key) and turn the night ground green; the locked night places are navy.
// sun.night (0..1) is the mood's night weight (setMood). setSun({ grade: [w, k, fog, shadow] }) overrides.
// Actor fill on unit pixels (R2 GFX-units), [add, luma floor] by the dusk and night weights.
const ACTOR_DUSK = [0.12, 0.0], ACTOR_NIGHT = [0.3, 0.0];
export const SHADOW_DITHER_FINE = 0.5;
export const FOG_SEEN = 0.5, FOG_SEEN_NIGHT = 0.35, NIGHT_SINK = 0.05, NIGHT_SHADOW = 0.4, NIGHT_HUE = 0.75;
function moodGrade(sun, out) {
  if (sun.grade) { out[0] = sun.grade[0]; out[1] = sun.grade[1]; out[2] = sun.grade[2] ?? FOG_SEEN; out[3] = sun.grade[3] ?? 1; return out; }
  const k = sun.intensity;
  out[0] = Math.min(0.45, Math.max(0, (1 - k) * 0.6));
  out[1] = 1 - NIGHT_SINK * Math.min(1, Math.max(0, (0.75 - k) / 0.4));
  const night = Math.min(1, Math.max(0, sun.night || 0));
  const dusk = Math.min(1, Math.max(0, sun.dusk || 0));
  out[2] = FOG_SEEN + FOG_SEEN_NIGHT * Math.min(1, night + dusk);
  out[3] = 1 - (1 - NIGHT_SHADOW) * night;
  out[0] = Math.max(out[0], NIGHT_HUE * night);
  return out;
}

export function createLighting(gl, renderer, opts = {}) {
  let quality = typeof opts.quality === 'string' ? QUALITY[opts.quality] : (opts.quality || QUALITY.high);
  const moods = createMoods(opts.moods);
  const clouds = createClouds(opts.clouds);
  const timer = opts.timer || (renderer && renderer.timer) || null;
  let shadow, builder, pass, output = null;
  const debug = { shadows: true, lights: true, fog: true, clouds: true, stressLights: 0 };
  let torchesOn = true;
  const stress = [];
  const sun = { dir: [0.45, 0.77, 0.45], color: [1, 1, 1], intensity: 1, sky: [0.6, 0.7, 0.9], ground: [0.4, 0.45, 0.3], shadowTint: [0.2, 0.25, 0.43], haze: [0.8, 0.88, 0.94], clouds: 0, hazeAmount: 0.12, grade: null, night: 0, dusk: 0 };
  let lights = [];
  const evals = [], active = [];
  let time = 0;
  let fogRef = null;
  const st = { lights: 0, maxPerTile: 0, shadowMs: null, lightMs: null, shadowCpuMs: 0, lightCpuMs: 0, fogMs: null, fogCpuMs: 0, culled: 0 };
  const inv = m4.create();
  const u = {
    invViewProj: inv, shadowMat: null, sunDir: new Float32Array(3), keyColor: new Float32Array(3), keyIntensity: 1,
    sky: new Float32Array(3), ground: new Float32Array(3), shadowTint: new Float32Array(3), haze: new Float32Array(3),
    viewDir: new Float32Array(3), ink: new Float32Array(INK), ambient: 0.6, pool: 1.3, dusk: 0, hazeAmount: 0.12,
    shadowOn: 1, shadowTexel: 0, shadowSize: 2048, shadowDither: 0, grainWidth: 1, fogOn: 0, lightsOn: 1,
    lowW: 1, lowH: 1, fogScale: [1 / 128, 1 / 128], origin: [0, 0], tilesX: 1, clouds: null, cloudDim: 0, grade: [0, 1, 0.5, 1], actor: [0, 0],
  };

  function init() {
    shadow = createShadow(gl, { size: quality.shadowSize, casterHeight: opts.casterHeight });
    builder = createTileBuilder(quality.maxLights);
    pass = createLightPass(gl, { maxLights: 256, materials: opts.materials });
    output = null;
  }
  init();

  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  // Test lights on a jittered grid over the ground the camera sees (inv = inverse viewProj).
  const STRESS_COLORS = [hex('#ffb347'), hex('#5ff2e0'), hex('#b07aff'), hex('#ffd27a')];
  function stressLights(n) {
    while (stress.length < n) stress.push({ x: 0, y: 1.2, z: 0, color: null, intensity: 1, radius: 2.4, steps: 4, seed: stress.length });
    const corner = (sx, sy, out) => {
      // Ray from the near to the far plane through screen point (sx, sy), cut at y = 0.
      const p = (z) => { const w = inv[3] * sx + inv[7] * sy + inv[11] * z + inv[15]; return [0, 1, 2].map((k) => (inv[k] * sx + inv[4 + k] * sy + inv[8 + k] * z + inv[12 + k]) / w); };
      const a = p(-1), b = p(1), t = a[1] / (a[1] - b[1] || 1);
      out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[2] + (b[2] - a[2]) * t;
    };
    const lo = [0, 0], hi = [0, 0];
    corner(-1, -1, lo); corner(1, 1, hi);
    const cols = Math.ceil(Math.sqrt(n * 1.8)), rows = Math.ceil(n / cols);
    for (let i = 0; i < n; i++) {
      const l = stress[i], cx = i % cols, cy = Math.floor(i / cols);
      const jx = ((i * 7919) % 97) / 97 - 0.5, jz = ((i * 104729) % 89) / 89 - 0.5;
      l.x = lo[0] + (hi[0] - lo[0]) * (cx + 0.5 + jx * 0.6) / cols;
      l.z = lo[1] + (hi[1] - lo[1]) * (cy + 0.5 + jz * 0.6) / rows;
      l.color = STRESS_COLORS[i & 3];
      l.radius = 1.8 + (i % 5) * 0.4;
    }
  }

  function evalLights() {
    const ns = debug.stressLights | 0;
    if (ns > 0) stressLights(ns);
    const total = lights.length + ns;
    while (evals.length < total) evals.push({ x: 0, y: 0, z: 0, color: null, intensity: 0, radius: 0, steps: 4 });
    active.length = 0;
    for (let i = 0; i < total; i++) {
      const l = i < lights.length ? lights[i] : stress[i - lights.length];
      if (l.torch && !torchesOn) continue;   // torches burn at dusk and night only (BIBLE 9.1)
      const e = evals[i];
      active.push(e);
      e.x = l.x; e.y = l.y; e.z = l.z; e.color = l.color; e.radius = l.radius; e.steps = l.steps || 4;
      e.intensity = lightLevel(l, time);
    }
    return active;
  }

  function ensureOutput(w, h) {
    if (output && output.w === w && output.h === h) return output;
    if (output) output.resize(w, h);
    else output = target(gl, { w, h, color: ['rgba8', 'rgba8'] });
    return output;
  }

  const L = {
    moods,
    get output() { return output; },
    get shadow() { return shadow; },
    get quality() { return quality.name; },

    setSun(s) {
      if (s.dir) sun.dir = s.dir;
      if (s.color) sun.color = s.color;
      if (s.intensity !== undefined) sun.intensity = s.intensity;
      if (s.sky) sun.sky = s.sky;
      if (s.ground) sun.ground = s.ground;
      if (s.shadowTint) sun.shadowTint = s.shadowTint;
      if (s.haze) sun.haze = s.haze;
      if (s.clouds !== undefined) sun.clouds = s.clouds;
      if (s.hazeAmount !== undefined) sun.hazeAmount = s.hazeAmount;
      if (s.grade !== undefined) sun.grade = s.grade;
      if (s.night !== undefined) sun.night = s.night;
      if (s.dusk !== undefined) sun.dusk = s.dusk;
    },
    setMood(m) {
      if (m.torchesOn !== undefined) torchesOn = !!m.torchesOn;
      L.setSun({ dir: m.sunDir, color: m.keyColor, intensity: m.keyIntensity, sky: m.sky, ground: m.ground, shadowTint: m.shadowTint, haze: m.haze, clouds: m.cloudShadow, hazeAmount: m.isNight ? 0.03 : 0.04, night: m.weights ? m.weights.night || 0 : m.isNight ? 1 : 0, dusk: m.weights ? m.weights.dusk || 0 : m.name === 'dusk' ? 1 : 0 });
    },
    setLights(list) { lights = list || []; },
    setTime(t) { time = t; },
    setFog(f) { fogRef = f; if (f && timer && !f.timer) f.timer = timer; },
    setQuality(name) {
      const q = QUALITY[name] || quality;
      if (q === quality) return;
      quality = q;
      shadow.setSize(q.shadowSize);
      builder = createTileBuilder(q.maxLights);
    },
    setDebug(flags) { Object.assign(debug, flags); },

    // casterKey (optional, R2 GFX-perf): a hash of the static casters; dynamic: animated casters are in the
    // list too. The same key and light matrix as the last draw keep the static depth (shadow.js cache).
    // null: always draw every caster.
    shadowPass(draw, camera, casterKey = null, dynamic = false) {
      const t0 = now();
      shadow.fit(camera, sun.dir);
      if (debug.shadows && sun.intensity > 0) {
        if (timer) timer.begin('shadow');
        shadow.render(draw, casterKey, dynamic);
        if (timer) timer.end('shadow');
      }
      st.shadowCpuMs = now() - t0;
    },

    lightPass(gbuffer, camera, fog, out) {
      const t0 = now();
      const albedo = gbuffer.albedo || gbuffer.color[0];
      const normal = gbuffer.normal || gbuffer.color[1];
      const depth = gbuffer.depth;
      const w = gbuffer.w || albedo.w, h = gbuffer.h || albedo.h;
      const dst = out || ensureOutput(w, h);
      const f = fog === undefined ? fogRef : fog;

      // Tiles for this camera.
      m4.invert(inv, camera.viewProj);
      const tiles = builder.build(debug.lights ? evalLights() : [], camera, w, h);
      pass.uploadLights(tiles);
      st.lights = tiles.count; st.maxPerTile = tiles.maxPerTile; st.culled = tiles.culled;

      // Camera values.
      const vp = camera.viewProj;
      // Direction toward the camera: the near point minus the far point of the screen center ray.
      const nz = [inv[8] * -1 + inv[12], inv[9] * -1 + inv[13], inv[10] * -1 + inv[14]];
      const fz = [inv[8] + inv[12], inv[9] + inv[13], inv[10] + inv[14]];
      const vx = nz[0] - fz[0], vy = nz[1] - fz[1], vz = nz[2] - fz[2], vl = Math.hypot(vx, vy, vz) || 1;
      u.viewDir[0] = vx / vl; u.viewDir[1] = vy / vl; u.viewDir[2] = vz / vl;
      // Pixel of the world origin: the dither pattern moves with the world, never with the screen.
      // The snapped camera keeps its fraction fixed (0 or 0.5 by size parity); never round near the .5 point.
      u.origin[0] = stablePixel((vp[12] / vp[15] * 0.5 + 0.5) * w);
      u.origin[1] = stablePixel((vp[13] / vp[15] * 0.5 + 0.5) * h);

      u.shadowMat = shadow.matrix;
      u.sunDir.set(sun.dir); u.keyColor.set(sun.color); u.keyIntensity = sun.intensity;
      u.sky.set(sun.sky); u.ground.set(sun.ground); u.shadowTint.set(sun.shadowTint); u.haze.set(sun.haze);
      u.hazeAmount = sun.hazeAmount;
      moodGrade(sun, u.grade);
      const wd = Math.min(1, Math.max(0, sun.dusk || 0)), wn = Math.min(1, Math.max(0, sun.night || 0));
      u.dusk = wd;
      u.actor[0] = ACTOR_DUSK[0] * wd + ACTOR_NIGHT[0] * wn; u.actor[1] = ACTOR_DUSK[1] * wd + ACTOR_NIGHT[1] * wn;
      u.shadowOn = debug.shadows ? 1 : 0;
      u.shadowTexel = shadow.texelWorld; u.shadowSize = shadow.mapSize; // real map texels (with the snap pad)
      // On the fine grid (detail over 1) a shadow-map texel is about one screen texel or more, and the hard
      // threshold drew its steps; a world-anchored dither of half the filtered range breaks them up over
      // at most about one texel (light.e2e: mixed zone at most 1 px). The classic grid keeps the hard edge.
      const detail = renderer?.size?.detail || 1;
      u.shadowDither = detail > 1 ? SHADOW_DITHER_FINE : 0;
      u.grainWidth = Math.max(1, Math.round(detail));
      u.lightsOn = debug.lights ? 1 : 0;
      u.fogOn = f && debug.fog ? 1 : 0;
      if (f && timer && !f.timer) f.timer = timer;
      if (f) { st.fogCpuMs = f.cpuMs || 0; u.fogScale[0] = 1 / f.mapSize[0]; u.fogScale[1] = 1 / f.mapSize[1]; }
      u.lowW = w; u.lowH = h; u.tilesX = tiles.tilesX;
      u.clouds = clouds.uniforms(time);
      u.cloudDim = debug.clouds && quality.clouds ? clouds.dim(sun.clouds) : 0;

      const blend = gl.isEnabled(gl.BLEND), dt = gl.isEnabled(gl.DEPTH_TEST);
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      dst.bind();
      if (timer) timer.begin('light');
      pass.draw(u, { albedo, normal, depth, shadow: shadow.texture, shadowDyn: shadow.dynTexture || shadow.texture, fog: f ? f.textures.fog : null, viewProj: camera.viewProj, line: gbuffer.line });
      if (timer) timer.end('light');
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (blend) gl.enable(gl.BLEND); if (dt) gl.enable(gl.DEPTH_TEST);
      st.lightCpuMs = now() - t0;
      return dst;
    },

    stats() {
      if (timer && timer.supported) {
        const r = timer.results();
        if (r.shadow !== undefined) st.shadowMs = r.shadow;
        if (r.light !== undefined) st.lightMs = r.light;
        if (r.fog !== undefined) st.fogMs = r.fog;
      }
      return st;
    },
    // After a context restore: rebuild every GPU object from source data.
    restore() { init(); },
    destroy() {
      shadow.destroy(); pass.destroy();
      if (output) { for (const c of output.color) gl.deleteTexture(c.tex); gl.deleteFramebuffer(output.fb); }
    },
  };
  return L;
}
