// Lighting for Hairline. Deferred light pass at 480x270.
// Reads the G-buffer (API.md 2.1), writes palette colours only. See "Decisions by light" in API.md.
import { CONFIG, hexToRgb, paletteFor } from '../core/config.js';
import { buildRoomSDF, edtSquared, sampleSDF } from './edt.js';
import { parseColor, flicker, packLights, rasterizeOccluders, occluderSignature, occluderBounds, occluderDiff, MAX_LIGHTS, MAX_SHADOW,
  packCones, keyGeom, keyShadowLevel, keyShadowLevelFast, coneGeom, beamLevel, glowLevel, shoulder, tintColor, MAX_CONES } from './lightmath.js';
import { RAMP_ROWS, buildGradeLUT, buildRampData, lutIndex, lutLookup, LUT_SIZE } from './grade.js';
import { createQualityLadder, QUALITY, LEVELS } from './quality.js';
import { VERT, FRAG_SEED, FRAG_SPREAD, FRAG_LIGHT } from './shaders.js';

export { buildRoomSDF, edtSquared, sampleSDF, parseColor, flicker, packLights, rasterizeOccluders, occluderSignature, occluderBounds, occluderDiff };
export { packCones, keyGeom, keyShadowLevel, keyShadowLevelFast, coneGeom, beamLevel, glowLevel, shoulder, tintColor, MAX_CONES };
export { buildGradeLUT, buildRampData, lutIndex, lutLookup, createQualityLadder, QUALITY, LEVELS };

const VIEW_ID = { side: 0, plan: 1, solid: 2 };
const SAMPLERS = ['uA0', 'uA1', 'uA2', 'uDepth', 'uSdf', 'uOcc', 'uRamp', 'uLut', 'uBloom', 'uShadowMap', 'uSeed'];
const UNIFORMS = ['uSize', 'uOrigin', 'uView', 'uSteps', 'uAO', 'uSoft', 'uHasSdf', 'uSdfSize', 'uSdfScale', 'uWallH', 'uAmb', 'uFloor',
  'uRimCol', 'uRimK', 'uBg', 'uBloomK', 'uSpread', 'uBand', 'uBandPx', 'uKnee', 'uGlowGain', 'uGlowBand', 'uGlowSteps', 'uGlowT', 'uLutSize', 'uCount', 'uShadowCount',
  'uL0', 'uL1', 'uL2', 'uInvVP', 'uVP', 'uLightVP', 'uShadowBias', 'uShadowTexel',
  'uKey0', 'uKey1', 'uKey2', 'uKeyDir', 'uKeyCol', 'uConeCount', 'uC0', 'uC1', 'uC2', 'uC3', 'uCB', 'uCP', 'uCS'];

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error('light shader: ' + gl.getShaderInfoLog(sh));
  return sh;
}
function program(gl, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('light link: ' + gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    const name = info.name.replace(/\[0\]$/, '');
    u[name] = gl.getUniformLocation(p, info.name);
  }
  return { p, u };
}
function tex(gl, w, h, internal, format, type, data, filter) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  return t;
}

export function createLighting(renderer, opts = {}) {
  const gl = (renderer && renderer.gl) || opts.gl;
  if (!gl) throw new Error('createLighting needs a WebGL2 context');
  const W = (renderer && renderer.size && renderer.size.w) || opts.width || CONFIG.width;
  const H = (renderer && renderer.size && renderer.size.h) || opts.height || CONFIG.height;
  const events = opts.events || null;

  // CPU state. Kept so the GL side can be rebuilt after a lost context.
  let view = 'side', lights = [], occluders = [], sdf = null;
  let amb = [0.1, 0.12, 0.18], floor = 0.12;
  let rim = { color: [0.25, 0.88, 1.0], strength: 0.6 }, rimSrc = null;
  let bloomK = 1, paletteHex = paletteFor(opts.palette || 'B1');
  let rampRows = [], gradeOpts = {};
  // Dither: band = width of the Bayer band at a ramp step boundary, in steps. spread = colour dither (0 = flat).
  // px = the band is never wider than this many pixels (round 4). band 1 turns the pixel limit off (the old look).
  const dither = { band: 0.25, spread: 0, px: 2 };
  // Halo: flat rings. gain scales the bloom value to the ring scale. steps = number of rings (2: a bright inner
  // ring and a dim outer ring). band = dither width at a ring boundary, in rings (0 = hard rings, the default).
  const glow = { gain: 2.2, band: 0, steps: 2, radius: 10, rings: [0.4, 0.6, 0.8] };
  // Tone: knee of the soft shoulder for light above 1. 0 = the old straight line.
  const tone = { knee: 0.8 };
  // Key light (plan view): direction, short hard shadows. null = off. kg holds its packed numbers.
  let key = null;
  const kg = {};
  let pc = null;                 // packed cone lights, reused
  let sdfDirty = true, lutDirty = true, rampDirty = true;
  // Occluder map. One CPU buffer for the life of the module. Round 6: each occluder is compared with its
  // own last state (occluderDiff). Only the pixel box of the ones that changed is drawn again and sent
  // (texSubImage2D), so a hero that walks next to a large fixed caster sends a few hundred bytes, and a
  // move that covers the same pixels sends nothing.
  const occBuf = new Uint8Array(W * H * 2);
  const occState = {}, occBox = [0, 0, 0, 0], occOrigin = { x: 0, y: 0 };
  let occTexDirty = true, occCovered = false;
  let occUploads = 0, occBytes = 0;
  const occCount = { uploads: 0, bytes: 0 };
  let pk = null;                 // packed lights, reused
  let bgSrc = null, bgRgb = [0.02, 0.03, 0.05];
  const lastStats = { passMs: { bloom: 0, light: 0 }, quality: 'high', lights: 0, shadowLights: 0, cones: 0, key: false, keySteps: 0, keyStride: 0, drawCalls: 0, passes: 0, occUploads: 0, occBytes: 0 };
  const ORIGIN0 = { x: 0, y: 0 };
  const clock = () => (typeof performance !== 'undefined' ? performance.now() : 0);

  const ladder = createQualityLadder({
    level: opts.quality || 'high', auto: opts.auto !== false,
    onChange: (info) => { if (events) events.emit('quality', info); if (api.onQuality) api.onQuality(info); },
  });

  let R = null; // GL resources
  function initGL() {
    const prog = { seed: program(gl, FRAG_SEED), spread: program(gl, FRAG_SPREAD), light: program(gl, FRAG_LIGHT) };
    // Sampler units never change. Set them once.
    gl.useProgram(prog.seed.p); gl.uniform1i(prog.seed.u.uA2 ?? null, 0); gl.uniform1i(prog.seed.u.uA1 ?? null, 1); gl.uniform1i(prog.seed.u.uOcc ?? null, 2);
    gl.useProgram(prog.spread.p); gl.uniform1i(prog.spread.u.uSrc ?? null, 0);
    gl.useProgram(prog.light.p);
    SAMPLERS.forEach((n, i) => gl.uniform1i(prog.light.u[n] ?? null, i));
    // A missing uniform (the compiler removed it) gets a null location. gl.uniform* ignores null.
    for (const n of UNIFORMS) if (prog.light.u[n] === undefined) prog.light.u[n] = null;
    const mk = (w, h) => {
      const t = tex(gl, w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.NEAREST);
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return { t, f, w, h };
    };
    // The halo field: three full size targets. [0] holds the seed and is kept (the key light reads the caster
    // heights from its alpha). The spread passes write [1] and [2] in turn.
    const halo = [mk(W, H), mk(W, H), mk(W, H)];
    const nearest = gl.NEAREST;
    R = {
      prog, halo,
      occ: tex(gl, W, H, gl.RG8, gl.RG, gl.UNSIGNED_BYTE, new Uint8Array(W * H * 2), nearest),
      ramp: tex(gl, 8, RAMP_ROWS, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(8 * RAMP_ROWS * 4), nearest),
      lut: tex(gl, LUT_SIZE * LUT_SIZE, LUT_SIZE, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(LUT_SIZE ** 3 * 4), nearest),
      sdf: tex(gl, 1, 1, gl.R16F, gl.RED, gl.FLOAT, new Float32Array([4096]), gl.LINEAR),
      dummyDepth: tex(gl, 1, 1, gl.R8, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([255]), nearest),
      dummyRGBA: tex(gl, 1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]), nearest),
    };
    occTexDirty = sdfDirty = lutDirty = rampDirty = true;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  initGL();

  function uploadSDF() {
    gl.bindTexture(gl.TEXTURE_2D, R.sdf);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (sdf) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, sdf.w, sdf.h, 0, gl.RED, gl.FLOAT, sdf.data);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 1, 1, 0, gl.RED, gl.FLOAT, new Float32Array([4096]));
    sdfDirty = false;
  }
  function uploadLUT() {
    const lut = buildGradeLUT(paletteHex, gradeOpts);
    gl.bindTexture(gl.TEXTURE_2D, R.lut);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, lut.width, lut.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, lut.data);
    lutDirty = false;
  }
  function uploadRamps() {
    const r = buildRampData(rampRows);
    gl.bindTexture(gl.TEXTURE_2D, R.ramp);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 8, r.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, r.data);
    rampDirty = false;
  }
  // Bring the occluder map up to date. Draws and sends only the box of the occluders that changed.
  function syncOcc(ox, oy) {
    occOrigin.x = ox; occOrigin.y = oy;
    let dirty = occluderDiff(occluders, W, H, occOrigin, occState, occBox);
    if (occTexDirty) {
      // New texture (first use or after a lost context): draw and send all of it.
      occBox[0] = 0; occBox[1] = 0; occBox[2] = W; occBox[3] = H; dirty = true; occTexDirty = false;
    }
    if (!dirty) return;
    const x0 = occBox[0], y0 = occBox[1], x1 = occBox[2], y1 = occBox[3];
    for (let y = y0; y < y1; y++) occBuf.fill(0, (y * W + x0) * 2, (y * W + x1) * 2);
    rasterizeOccluders(occluders, W, H, occOrigin, occBuf, occBox);
    occCovered = occluders.length > 0;
    gl.bindTexture(gl.TEXTURE_2D, R.occ);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, W);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x1 - x0, y1 - y0, gl.RG, gl.UNSIGNED_BYTE, occBuf, (y0 * W + x0) * 2);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    occUploads++; occBytes += (x1 - x0) * (y1 - y0) * 2;
  }

  function bindTex(unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }
  let draws = 0;
  function fsPass(fbo, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    draws++;
  }

  // Halo field (the bloom of this renderer): a seed pass, then spread passes with strides 4, 2, 1
  // (Low: 2, 1). All at full size, so the rings do not move when the camera scrolls by one pixel.
  // With a key light the seed also writes the caster height of each pixel, and the spread passes carry
  // its maximum (the key march reads both; see shaders.js).
  let haloReach = 0;
  function bloom(a2, a1, keyOn) {
    const { prog, halo } = R;
    const strides = QUALITY[ladder.level].haloStrides;
    gl.useProgram(prog.seed.p);
    gl.uniform2f(prog.seed.u.uSize, W, H);
    gl.uniform2f(prog.seed.u.uKeyOn, keyOn ? 1 : 0, occCovered ? 1 : 0);
    bindTex(0, a2); bindTex(1, a1); bindTex(2, R.occ);
    fsPass(halo[0].f, W, H);
    gl.useProgram(prog.spread.p);
    gl.uniform2f(prog.spread.u.uSize, W, H);
    gl.uniform1f(prog.spread.u.uRadius, Math.max(1, glow.radius));
    let src = 0;
    haloReach = 0;
    for (let i = 0; i < strides.length; i++) {
      const dst = src === 1 ? 2 : 1;
      bindTex(0, halo[src].t);
      gl.uniform1f(prog.spread.u.uStride, strides[i]);
      fsPass(halo[dst].f, W, H);
      src = dst; haloReach += strides[i];
    }
    return halo[src].t;
  }

  const api = {
    get quality() { return ladder.level; },
    set quality(q) { api.setQuality(q); },
    ladder,
    onQuality: null,

    // The list is read at pass time. At most 16 are used.
    setLights(list) { lights = list; },
    // May be called every frame, and the caller may keep one list and change its entries. The list is read at
    // pass time. The map is drawn again only where an occluder changed (see syncOcc).
    setOccluders(list) { occluders = list || []; },
    setRoomSDF(s) { sdf = s; sdfDirty = true; },
    setAmbient(r, g, b, fl = 0.12) { amb = [r, g, b]; floor = Math.max(0.12, fl); },
    setRim(r) {
      if (r.color !== rimSrc) { rimSrc = r.color; rim.color = parseColor(r.color); }
      rim.strength = r.strength == null ? 0.6 : r.strength;
    },
    setView(v) { if (!(v in VIEW_ID)) throw new Error('unknown view ' + v); view = v; },
    setBloom(k) { bloomK = k; },
    // Dither rule (AUDIT A4). band: width of the Bayer band at a ramp step boundary, in steps (default 0.25,
    // 0 = hard steps, 1 = the old full-area dither). spread: colour dither before the palette lookup (default 0).
    // px: the band is at most this many pixels wide (default 2), so a slow light falloff gives flat steps with a
    // thin dithered line between them, never a wide spray. band 1 ignores px.
    setDither(d = {}) {
      if (d.band != null) dither.band = Math.max(0, Math.min(1, d.band));
      if (d.spread != null) dither.spread = Math.max(0, d.spread);
      if (d.px != null) dither.px = Math.max(0, d.px);
      return { ...dither };
    },
    // Tone. knee: soft shoulder for light above 1 (default 0.8, 0 = none). The lit colour is also capped at the
    // top ramp step of the material, always.
    setTone(t = {}) {
      if (t.knee != null) tone.knee = Math.max(0, t.knee);
      return { ...tone };
    },
    // Key light: a directional light for the plan view. Raised pieces (G-buffer height, and dynamic occluders
    // with a height) throw a short hard shadow. See keyGeom in lightmath.js for the fields. null turns it off.
    // The object is read at pass time, so a view may keep one object and change its fields.
    setKeyLight(k) { key = k || null; },
    // Halo: flat rings round every lamp (round 4). The halo value at a pixel is
    //   v = max over lamp pixels of (s - distance / radius) * gain / 2.2,   s = pow(k, 0.7) * size factor.
    // gain (default 2.2): larger makes every halo wider. radius (default 10): px a halo of s = 1 can reach.
    // rings (default [0.4, 0.6, 0.8]): the values where the outer, inner and third ring start.
    // steps: number of rings, 1 to 3 (default 2: a dim outer ring and a bright inner ring).
    // band: dither width at a ring boundary, in rings (default 0 = hard rings). Cone beams use the same band.
    setGlow(g = {}) {
      if (g.gain != null) glow.gain = Math.max(0, g.gain);
      if (g.band != null) glow.band = Math.max(0, Math.min(1, g.band));
      if (g.steps != null) glow.steps = Math.max(1, Math.min(3, Math.round(g.steps)));
      if (g.radius != null) glow.radius = Math.max(1, g.radius);
      if (g.rings) for (let i = 0; i < 3; i++) if (g.rings[i] != null) glow.rings[i] = g.rings[i];
      return { ...glow, rings: glow.rings.slice() };
    },
    // palette: id ('B1') or array of hex. ramps: array of ramp rows (hex arrays, dark to light), row = index.
    setPalette(p, ramps, grade) {
      const next = typeof p === 'string' ? paletteFor(p) : p;
      // The grade LUT is costly to build. Build it again only when the palette or the grade changes.
      let same = !grade && next.length === paletteHex.length;
      for (let i = 0; same && i < next.length; i++) if (next[i] !== paletteHex[i]) same = false;
      paletteHex = next;
      if (ramps) { rampRows = ramps; rampDirty = true; }
      if (grade) gradeOpts = grade;
      if (!same) lutDirty = true;
    },
    setRamps(rows) { rampRows = rows; rampDirty = true; },
    // Quality. The player choice pins the level. setAuto(true) lets the ladder drop it again.
    setQuality(q) { ladder.set(q); },
    setAuto(on) { ladder.setAuto(on); },
    // Call once per rendered frame. May drop one level.
    //   ms: CPU WORK time of the frame in ms (update plus draw, e.g. renderer.stats().cpuMs).
    //       It is NOT the time between two frames. With vsync that time is 16.7 ms on every machine,
    //       which is over the 12 ms limit, so the ladder would fall to Low everywhere (AUDIT E1).
    //   dtSec: real time since the last frame in seconds. It only counts how long the work stayed slow.
    frame(ms, dtSec) { return ladder.push(ms, dtSec); },
    rebuild() { initGL(); },
    stats() { return { ...lastStats, passMs: { ...lastStats.passMs }, quality: ladder.level }; },
    // Occluder map counters, in one reused object: { uploads, bytes } since the module was made.
    occStats() { occCount.uploads = occUploads; occCount.bytes = occBytes; return occCount; },
    state() { return { view, floor, ambient: amb.slice(), bloom: bloomK, dither: { ...dither }, glow: { ...glow, rings: glow.rings.slice() }, tone: { ...tone }, key: key ? { ...key } : null, lights: Math.min(lights.length, MAX_LIGHTS), occluders: occluders.length, hasSDF: !!sdf }; },

    // inputs: { a0, a1, a2, depth?, target?, width?, height?, origin?:{x,y}, time?, bg?, solid? }
    //   solid = { invViewProj, viewProj, lightViewProj, shadowMap, shadowBias?, shadowSize? } (Float32Array 16 each)
    pass(inp) {
      const q = QUALITY[ladder.level];
      const origin = inp.origin || ORIGIN0;
      const time = inp.time || 0;
      draws = 0;
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST);
      gl.colorMask(true, true, true, true);
      if (lutDirty) uploadLUT();
      if (rampDirty) uploadRamps();
      if (sdfDirty) uploadSDF();
      syncOcc(origin.x, origin.y);
      // Key light. Not used in the solid view with matrices.
      keyGeom(view === 'solid' ? null : key, q.keySteps, kg);

      const t0 = clock();
      const bloomTex = bloom(inp.a2, inp.a1, kg.on);
      const t1 = clock();

      const u = R.prog.light.u;
      gl.useProgram(R.prog.light.p);
      bindTex(0, inp.a0); bindTex(1, inp.a1); bindTex(2, inp.a2);
      bindTex(3, inp.depth || R.dummyDepth); bindTex(4, R.sdf); bindTex(5, R.occ);
      bindTex(6, R.ramp); bindTex(7, R.lut); bindTex(8, bloomTex);
      bindTex(9, (inp.solid && inp.solid.shadowMap) || R.dummyDepth);
      bindTex(10, R.halo[0].t);
      const w = inp.width || W, h = inp.height || H;
      pk = packLights(lights, time, MAX_LIGHTS, MAX_SHADOW, pk);
      gl.uniform2f(u.uSize, w, h);
      gl.uniform2f(u.uOrigin, origin.x, origin.y);
      gl.uniform1i(u.uView, VIEW_ID[view]);
      gl.uniform1i(u.uSteps, q.steps);
      gl.uniform1i(u.uAO, q.aoTaps);
      gl.uniform1i(u.uSoft, q.soft ? 1 : 0);
      gl.uniform1i(u.uHasSdf, sdf ? 1 : 0);
      gl.uniform2f(u.uSdfSize, sdf ? sdf.w : 1, sdf ? sdf.h : 1);
      gl.uniform1f(u.uSdfScale, sdf ? sdf.scale : 1);
      gl.uniform1f(u.uWallH, sdf && sdf.wallHeight ? sdf.wallHeight : 1e6);
      gl.uniform3f(u.uAmb, amb[0], amb[1], amb[2]);
      gl.uniform1f(u.uFloor, floor);
      gl.uniform3f(u.uRimCol, rim.color[0], rim.color[1], rim.color[2]);
      gl.uniform1f(u.uRimK, rim.strength * 0.5);
      if (inp.bg !== bgSrc) { bgSrc = inp.bg; bgRgb = inp.bg ? parseColor(inp.bg) : [0.02, 0.03, 0.05]; }
      gl.uniform3f(u.uBg, bgRgb[0], bgRgb[1], bgRgb[2]);
      gl.uniform1f(u.uBloomK, bloomK);
      gl.uniform1f(u.uSpread, dither.spread);
      gl.uniform1f(u.uBand, dither.band);
      gl.uniform1f(u.uBandPx, dither.band >= 1 ? 1e6 : dither.px);
      gl.uniform1f(u.uKnee, tone.knee);
      gl.uniform1f(u.uGlowGain, glow.gain / 2.2);          // 2.2 is the neutral gain (kept from round 3)
      gl.uniform1f(u.uGlowBand, glow.band);
      gl.uniform1f(u.uGlowSteps, glow.steps);
      gl.uniform3f(u.uGlowT, glow.rings[0], glow.rings[1], glow.rings[2]);
      // Key light and cone lights.
      gl.uniform4f(u.uKey0, kg.on ? kg.sx : 0, kg.on ? kg.sy : 0, kg.on ? kg.rise : 1, kg.on ? kg.n : 0);
      if (kg.on) {
        gl.uniform4f(u.uKey1, kg.drop, kg.tip, kg.bias, occCovered ? 1 : 0);
        gl.uniform4f(u.uKey2, Math.floor(haloReach / kg.step), 0, 0, 0);
        gl.uniform3f(u.uKeyDir, kg.dx, kg.dy, kg.dz);
        gl.uniform3f(u.uKeyCol, kg.r, kg.g, kg.b);
      }
      pc = packCones(lights, time, pc);
      gl.uniform1i(u.uConeCount, view === 'solid' ? 0 : pc.count);
      if (pc.count) {
        gl.uniform4fv(u.uC0, pc.C0); gl.uniform4fv(u.uC1, pc.C1); gl.uniform4fv(u.uC2, pc.C2); gl.uniform4fv(u.uC3, pc.C3);
        gl.uniform3fv(u.uCB, pc.B); gl.uniform3fv(u.uCP, pc.P); gl.uniform3fv(u.uCS, pc.S);
      }
      gl.uniform1i(u.uLutSize, LUT_SIZE);
      gl.uniform1i(u.uCount, pk.count);
      gl.uniform1i(u.uShadowCount, pk.shadowCount);
      gl.uniform4fv(u.uL0, pk.L0);
      gl.uniform4fv(u.uL1, pk.L1);
      gl.uniform4fv(u.uL2, pk.L2);
      const s = inp.solid;
      if (s) {
        gl.uniformMatrix4fv(u.uInvVP, false, s.invViewProj);
        gl.uniformMatrix4fv(u.uVP, false, s.viewProj);
        gl.uniformMatrix4fv(u.uLightVP, false, s.lightViewProj);
        gl.uniform1f(u.uShadowBias, s.shadowBias == null ? 0.002 : s.shadowBias);
        gl.uniform2f(u.uShadowTexel, 1 / (s.shadowSize || 512), 1 / (s.shadowSize || 512));
      }
      fsPass(inp.target || null, w, h);
      // CPU submit times, not GPU times.
      lastStats.passMs.bloom = t1 - t0; lastStats.passMs.light = clock() - t1;
      lastStats.quality = ladder.level; lastStats.lights = pk.count; lastStats.shadowLights = pk.shadowCount;
      lastStats.cones = pc.count; lastStats.key = kg.on; lastStats.keySteps = kg.on ? kg.n : 0; lastStats.keyStride = kg.on ? kg.step : 0;
      lastStats.drawCalls = draws; lastStats.passes = draws; lastStats.occUploads = occUploads; lastStats.occBytes = occBytes;
    },
    dispose() { /* GL objects are freed with the context */ },
  };
  return api;
}
