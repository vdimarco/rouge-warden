// Lighting for Hairline. Deferred light pass at 480x270.
// Reads the G-buffer (API.md 2.1), writes palette colours only. See "Decisions by light" in API.md.
import { CONFIG, hexToRgb, paletteFor } from '../core/config.js';
import { buildRoomSDF, edtSquared, sampleSDF } from './edt.js';
import { parseColor, flicker, packLights, rasterizeOccluders, occluderSignature, occluderBounds, MAX_LIGHTS, MAX_SHADOW } from './lightmath.js';
import { buildGradeLUT, buildRampData, lutIndex, lutLookup, LUT_SIZE } from './grade.js';
import { createQualityLadder, QUALITY, LEVELS } from './quality.js';
import { VERT, FRAG_EXTRACT, FRAG_DOWN, FRAG_UP, FRAG_LIGHT } from './shaders.js';

export { buildRoomSDF, edtSquared, sampleSDF, parseColor, flicker, packLights, rasterizeOccluders, occluderSignature, occluderBounds };
export { buildGradeLUT, buildRampData, lutIndex, lutLookup, createQualityLadder, QUALITY, LEVELS };

const VIEW_ID = { side: 0, plan: 1, solid: 2 };
const SAMPLERS = ['uA0', 'uA1', 'uA2', 'uDepth', 'uSdf', 'uOcc', 'uRamp', 'uLut', 'uBloom', 'uShadowMap'];
const UNIFORMS = ['uSize', 'uOrigin', 'uView', 'uSteps', 'uAO', 'uSoft', 'uHasSdf', 'uSdfSize', 'uSdfScale', 'uWallH', 'uAmb', 'uFloor',
  'uRimCol', 'uRimK', 'uBg', 'uBloomK', 'uSpread', 'uBand', 'uGlowGain', 'uGlowBand', 'uLutSize', 'uCount', 'uShadowCount',
  'uL0', 'uL1', 'uL2', 'uInvVP', 'uVP', 'uLightVP', 'uShadowBias', 'uShadowTexel'];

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
  const dither = { band: 0.25, spread: 0 };
  // Halo: gain scales the bloom value to the band scale. band = dither width at a halo band boundary.
  const glow = { gain: 2.4, band: 0.35 };
  let sdfDirty = true, lutDirty = true, rampDirty = true;
  // Occluder map. One CPU buffer for the life of the module. It is drawn and uploaded again only when
  // the list or the origin changes, and then only the box that changed is sent (texSubImage2D).
  const occBuf = new Uint8Array(W * H * 2);
  let occSig = [], occSigNew = [], occListDirty = true, occTexDirty = true;
  let occOx = NaN, occOy = NaN;
  const occBox = [0, 0, 0, 0], occNew = [0, 0, 0, 0];
  let occUploads = 0;
  let pk = null;                 // packed lights, reused
  let bgSrc = null, bgRgb = [0.02, 0.03, 0.05];
  const lastStats = { passMs: { bloom: 0, light: 0 }, quality: 'high', lights: 0, shadowLights: 0, drawCalls: 0, passes: 0, occUploads: 0 };
  const ORIGIN0 = { x: 0, y: 0 };
  const clock = () => (typeof performance !== 'undefined' ? performance.now() : 0);

  const ladder = createQualityLadder({
    level: opts.quality || 'high', auto: opts.auto !== false,
    onChange: (info) => { if (events) events.emit('quality', info); if (api.onQuality) api.onQuality(info); },
  });

  let R = null; // GL resources
  function initGL() {
    const prog = { extract: program(gl, FRAG_EXTRACT), down: program(gl, FRAG_DOWN), up: program(gl, FRAG_UP), light: program(gl, FRAG_LIGHT) };
    // Sampler units never change. Set them once.
    gl.useProgram(prog.extract.p); gl.uniform1i(prog.extract.u.uA2 ?? null, 0);
    gl.useProgram(prog.down.p); gl.uniform1i(prog.down.u.uSrc ?? null, 0);
    gl.useProgram(prog.up.p); gl.uniform1i(prog.up.u.uSrc ?? null, 0); gl.uniform1i(prog.up.u.uAdd ?? null, 1);
    gl.useProgram(prog.light.p);
    SAMPLERS.forEach((n, i) => gl.uniform1i(prog.light.u[n] ?? null, i));
    // A missing uniform (the compiler removed it) gets a null location. gl.uniform* ignores null.
    for (const n of UNIFORMS) if (prog.light.u[n] === undefined) prog.light.u[n] = null;
    const mk = (w, h) => {
      const t = tex(gl, w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR);
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return { t, f, w, h };
    };
    const hw = Math.ceil(W / 2), hh = Math.ceil(H / 2);
    const lv = [mk(hw, hh), mk(Math.ceil(hw / 2), Math.ceil(hh / 2)), mk(Math.ceil(hw / 4), Math.ceil(hh / 4))];
    const up = [mk(lv[1].w, lv[1].h), mk(hw, hh)]; // up[0] has size of lv[1], up[1] has size of lv[0]
    const nearest = gl.NEAREST;
    R = {
      prog, lv, up,
      occ: tex(gl, W, H, gl.RG8, gl.RG, gl.UNSIGNED_BYTE, new Uint8Array(W * H * 2), nearest),
      ramp: tex(gl, 8, 64, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(8 * 64 * 4), nearest),
      lut: tex(gl, LUT_SIZE * LUT_SIZE, LUT_SIZE, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(LUT_SIZE ** 3 * 4), nearest),
      sdf: tex(gl, 1, 1, gl.R16F, gl.RED, gl.FLOAT, new Float32Array([4096]), gl.LINEAR),
      dummyDepth: tex(gl, 1, 1, gl.R8, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([255]), nearest),
      dummyRGBA: tex(gl, 1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]), nearest),
    };
    occTexDirty = occListDirty = sdfDirty = lutDirty = rampDirty = true;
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
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 8, 64, 0, gl.RGBA, gl.UNSIGNED_BYTE, r.data);
    rampDirty = false;
  }
  // Draw the list into occBuf and send the changed box. Called only when the list or origin changed.
  function uploadOcc(ox, oy) {
    const full = occTexDirty; // new texture (first use or after a lost context): send all of it
    // Clear the old box, draw the new list, then send the union of both boxes.
    for (let y = occBox[1]; y < occBox[3]; y++) occBuf.fill(0, (y * W + occBox[0]) * 2, (y * W + occBox[2]) * 2);
    const o = { x: ox, y: oy };
    occluderBounds(occluders, W, H, o, occNew);
    rasterizeOccluders(occluders, W, H, o, occBuf);
    let x0 = Math.min(occBox[0], occNew[0]), y0 = Math.min(occBox[1], occNew[1]);
    let x1 = Math.max(occBox[2], occNew[2]), y1 = Math.max(occBox[3], occNew[3]);
    if (occBox[2] <= occBox[0] || occBox[3] <= occBox[1]) { x0 = occNew[0]; y0 = occNew[1]; x1 = occNew[2]; y1 = occNew[3]; }
    else if (occNew[2] <= occNew[0] || occNew[3] <= occNew[1]) { x0 = occBox[0]; y0 = occBox[1]; x1 = occBox[2]; y1 = occBox[3]; }
    if (full) { x0 = 0; y0 = 0; x1 = W; y1 = H; }
    occBox[0] = occNew[0]; occBox[1] = occNew[1]; occBox[2] = occNew[2]; occBox[3] = occNew[3];
    occListDirty = false; occTexDirty = false; occOx = ox; occOy = oy;
    if (x1 <= x0 || y1 <= y0) return;
    gl.bindTexture(gl.TEXTURE_2D, R.occ);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, W);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x1 - x0, y1 - y0, gl.RG, gl.UNSIGNED_BYTE, occBuf, (y0 * W + x0) * 2);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    occUploads++;
  }

  function bindTex(unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }
  let draws = 0;
  function fsPass(fbo, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    draws++;
  }

  // Bloom: extract emissive at half size, dual filter down, dual filter up. All at low resolution.
  function bloom(a2) {
    const { prog, lv, up } = R;
    const levels = QUALITY[ladder.level].bloomLevels; // 2 or 3 down levels
    gl.useProgram(prog.extract.p);
    bindTex(0, a2);
    fsPass(lv[0].f, lv[0].w, lv[0].h);
    gl.useProgram(prog.down.p);
    for (let i = 1; i < levels; i++) {
      bindTex(0, lv[i - 1].t);
      gl.uniform2f(prog.down.u.uTexel, 1 / lv[i - 1].w, 1 / lv[i - 1].h);
      fsPass(lv[i].f, lv[i].w, lv[i].h);
    }
    gl.useProgram(prog.up.p);
    // Walk up. With 3 levels: lv2 -> up0 (size lv1, adds lv1) -> up1 (size lv0, adds lv0).
    let src = lv[levels - 1];
    for (let i = levels - 2; i >= 0; i--) {
      const dst = i === 1 ? up[0] : up[1];
      bindTex(0, src.t); bindTex(1, lv[i].t);
      gl.uniform2f(prog.up.u.uTexel, 1 / src.w, 1 / src.h);
      fsPass(dst.f, dst.w, dst.h);
      src = dst;
    }
    return src.t;
  }


  const api = {
    get quality() { return ladder.level; },
    set quality(q) { api.setQuality(q); },
    ladder,
    onQuality: null,

    // The list is read at pass time. At most 16 are used.
    setLights(list) { lights = list; },
    // May be called every frame. The map is drawn again only when the numbers in the list change.
    setOccluders(list) {
      occluders = list;
      occluderSignature(list, occSigNew);
      let same = occSigNew.length === occSig.length;
      for (let i = 0; same && i < occSigNew.length; i++) if (occSigNew[i] !== occSig[i]) same = false;
      if (!same) { const t = occSig; occSig = occSigNew; occSigNew = t; occListDirty = true; }
    },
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
    setDither(d = {}) {
      if (d.band != null) dither.band = Math.max(0, Math.min(1, d.band));
      if (d.spread != null) dither.spread = Math.max(0, d.spread);
      return { ...dither };
    },
    // Halo. gain: larger makes every halo wider and brighter (default 2.4). band: dither width at a halo
    // band boundary, in bands (default 0.35). Per lamp, the emissive k and the lamp size set the halo.
    setGlow(g = {}) {
      if (g.gain != null) glow.gain = Math.max(0, g.gain);
      if (g.band != null) glow.band = Math.max(0, Math.min(1, g.band));
      return { ...glow };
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
    state() { return { view, floor, ambient: amb.slice(), bloom: bloomK, dither: { ...dither }, glow: { ...glow }, lights: Math.min(lights.length, MAX_LIGHTS), occluders: occluders.length, hasSDF: !!sdf }; },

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
      if (occListDirty || occTexDirty || origin.x !== occOx || origin.y !== occOy) uploadOcc(origin.x, origin.y);

      const t0 = clock();
      const bloomTex = bloom(inp.a2);
      const t1 = clock();

      const u = R.prog.light.u;
      gl.useProgram(R.prog.light.p);
      bindTex(0, inp.a0); bindTex(1, inp.a1); bindTex(2, inp.a2);
      bindTex(3, inp.depth || R.dummyDepth); bindTex(4, R.sdf); bindTex(5, R.occ);
      bindTex(6, R.ramp); bindTex(7, R.lut); bindTex(8, bloomTex);
      bindTex(9, (inp.solid && inp.solid.shadowMap) || R.dummyDepth);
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
      gl.uniform1f(u.uGlowGain, glow.gain);
      gl.uniform1f(u.uGlowBand, glow.band);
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
      lastStats.drawCalls = draws; lastStats.passes = draws; lastStats.occUploads = occUploads;
    },
    dispose() { /* GL objects are freed with the context */ },
  };
  return api;
}
