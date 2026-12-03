// Lighting for Hairline. Deferred light pass at 480x270.
// Reads the G-buffer (API.md 2.1), writes palette colours only. See "Decisions by light" in API.md.
import { CONFIG, hexToRgb, paletteFor } from '../core/config.js';
import { buildRoomSDF, edtSquared, sampleSDF } from './edt.js';
import { parseColor, flicker, packLights, rasterizeOccluders, MAX_LIGHTS, MAX_SHADOW } from './lightmath.js';
import { buildGradeLUT, buildRampData, LUT_SIZE } from './grade.js';
import { createQualityLadder, QUALITY, LEVELS } from './quality.js';
import { VERT, FRAG_EXTRACT, FRAG_DOWN, FRAG_UP, FRAG_LIGHT } from './shaders.js';

export { buildRoomSDF, edtSquared, sampleSDF, parseColor, flicker, packLights, rasterizeOccluders };
export { buildGradeLUT, buildRampData, createQualityLadder, QUALITY, LEVELS };

const VIEW_ID = { side: 0, plan: 1, solid: 2 };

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
  let rim = { color: [0.25, 0.88, 1.0], strength: 0.6 };
  let bloomK = 1, paletteHex = paletteFor(opts.palette || 'B1');
  let rampRows = [], gradeOpts = {};
  let occDirty = true, occOrigin = { x: NaN, y: NaN }, sdfDirty = true, lutDirty = true, rampDirty = true;
  let lastStats = { passMs: { bloom: 0, light: 0 }, quality: 'high', lights: 0, shadowLights: 0 };

  const ladder = createQualityLadder({
    level: opts.quality || 'high', auto: opts.auto !== false,
    onChange: (info) => { if (events) events.emit('quality', info); if (api.onQuality) api.onQuality(info); },
  });

  let R = null; // GL resources
  function initGL() {
    const prog = { extract: program(gl, FRAG_EXTRACT), down: program(gl, FRAG_DOWN), up: program(gl, FRAG_UP), light: program(gl, FRAG_LIGHT) };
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
    occDirty = sdfDirty = lutDirty = rampDirty = true;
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
  function uploadOcc(origin) {
    const data = rasterizeOccluders(occluders, W, H, origin);
    gl.bindTexture(gl.TEXTURE_2D, R.occ);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, W, H, 0, gl.RG, gl.UNSIGNED_BYTE, data);
    occDirty = false; occOrigin = { x: origin.x, y: origin.y };
  }

  function bindTex(unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }
  function fsPass(fbo, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Bloom: extract emissive at half size, dual filter down, dual filter up. All at low resolution.
  function bloom(a2) {
    const { prog, lv, up } = R;
    const levels = QUALITY[ladder.level].bloomLevels; // 2 or 3 down levels
    gl.useProgram(prog.extract.p);
    bindTex(0, a2); gl.uniform1i(prog.extract.u.uA2, 0);
    fsPass(lv[0].f, lv[0].w, lv[0].h);
    gl.useProgram(prog.down.p);
    gl.uniform1i(prog.down.u.uSrc, 0);
    for (let i = 1; i < levels; i++) {
      bindTex(0, lv[i - 1].t);
      gl.uniform2f(prog.down.u.uTexel, 1 / lv[i - 1].w, 1 / lv[i - 1].h);
      fsPass(lv[i].f, lv[i].w, lv[i].h);
    }
    gl.useProgram(prog.up.p);
    gl.uniform1i(prog.up.u.uSrc, 0); gl.uniform1i(prog.up.u.uAdd, 1);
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

  function setU(u, name, fn) { if (u[name] !== undefined && u[name] !== null) fn(u[name]); }

  const api = {
    get quality() { return ladder.level; },
    set quality(q) { api.setQuality(q); },
    ladder,
    onQuality: null,

    setLights(list) { lights = list.slice(0, MAX_LIGHTS); },
    setOccluders(list) { occluders = list; occDirty = true; },
    setRoomSDF(s) { sdf = s; sdfDirty = true; },
    setAmbient(r, g, b, fl = 0.12) { amb = [r, g, b]; floor = Math.max(0.12, fl); },
    setRim(r) { rim = { color: parseColor(r.color), strength: r.strength == null ? 0.6 : r.strength }; },
    setView(v) { if (!(v in VIEW_ID)) throw new Error('unknown view ' + v); view = v; },
    setBloom(k) { bloomK = k; },
    // palette: id ('B1') or array of hex. ramps: array of ramp rows (hex arrays, dark to light), row = index.
    setPalette(p, ramps, grade) {
      paletteHex = typeof p === 'string' ? paletteFor(p) : p;
      if (ramps) rampRows = ramps;
      if (grade) gradeOpts = grade;
      lutDirty = rampDirty = true;
    },
    setRamps(rows) { rampRows = rows; rampDirty = true; },
    // Quality. The player choice pins the level. setAuto(true) lets the ladder drop it again.
    setQuality(q) { ladder.set(q); },
    setAuto(on) { ladder.setAuto(on); },
    // Call once per rendered frame with the frame time in ms. May drop one level.
    frame(ms, dtSec) { return ladder.push(ms, dtSec); },
    rebuild() { initGL(); },
    stats() { return Object.assign({}, lastStats, { quality: ladder.level }); },
    state() { return { view, floor, ambient: amb.slice(), bloom: bloomK, lights: lights.length, occluders: occluders.length, hasSDF: !!sdf }; },

    // inputs: { a0, a1, a2, depth?, target?, width?, height?, origin?:{x,y}, time?, bg?, solid? }
    //   solid = { invViewProj, viewProj, lightViewProj, shadowMap, shadowBias?, shadowSize? } (Float32Array 16 each)
    pass(inp) {
      const q = QUALITY[ladder.level];
      const origin = inp.origin || { x: 0, y: 0 };
      const time = inp.time || 0;
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST);
      gl.colorMask(true, true, true, true);
      if (lutDirty) uploadLUT();
      if (rampDirty) uploadRamps();
      if (sdfDirty) uploadSDF();
      if (occDirty || origin.x !== occOrigin.x || origin.y !== occOrigin.y) uploadOcc(origin);

      const t0 = (typeof performance !== 'undefined' ? performance.now() : 0);
      const bloomTex = bloom(inp.a2);

      const { prog } = R; const P = prog.light; const u = P.u;
      gl.useProgram(P.p);
      bindTex(0, inp.a0); bindTex(1, inp.a1); bindTex(2, inp.a2);
      bindTex(3, inp.depth || R.dummyDepth); bindTex(4, R.sdf); bindTex(5, R.occ);
      bindTex(6, R.ramp); bindTex(7, R.lut); bindTex(8, bloomTex);
      bindTex(9, (inp.solid && inp.solid.shadowMap) || R.dummyDepth);
      ['uA0', 'uA1', 'uA2', 'uDepth', 'uSdf', 'uOcc', 'uRamp', 'uLut', 'uBloom', 'uShadowMap'].forEach((n, i) => setU(u, n, (l) => gl.uniform1i(l, i)));
      const w = inp.width || W, h = inp.height || H;
      const pk = packLights(lights, time);
      setU(u, 'uSize', (l) => gl.uniform2f(l, w, h));
      setU(u, 'uOrigin', (l) => gl.uniform2f(l, origin.x, origin.y));
      setU(u, 'uView', (l) => gl.uniform1i(l, VIEW_ID[view]));
      setU(u, 'uSteps', (l) => gl.uniform1i(l, q.steps));
      setU(u, 'uAO', (l) => gl.uniform1i(l, q.aoTaps));
      setU(u, 'uSoft', (l) => gl.uniform1i(l, q.soft ? 1 : 0));
      setU(u, 'uHasSdf', (l) => gl.uniform1i(l, sdf ? 1 : 0));
      setU(u, 'uSdfSize', (l) => gl.uniform2f(l, sdf ? sdf.w : 1, sdf ? sdf.h : 1));
      setU(u, 'uSdfScale', (l) => gl.uniform1f(l, sdf ? sdf.scale : 1));
      setU(u, 'uWallH', (l) => gl.uniform1f(l, sdf && sdf.wallHeight ? sdf.wallHeight : 1e6));
      setU(u, 'uAmb', (l) => gl.uniform3f(l, amb[0], amb[1], amb[2]));
      setU(u, 'uFloor', (l) => gl.uniform1f(l, floor));
      setU(u, 'uRimCol', (l) => gl.uniform3f(l, rim.color[0], rim.color[1], rim.color[2]));
      setU(u, 'uRimK', (l) => gl.uniform1f(l, rim.strength * 0.5));
      const bg = inp.bg ? parseColor(inp.bg) : [0.02, 0.03, 0.05];
      setU(u, 'uBg', (l) => gl.uniform3f(l, bg[0], bg[1], bg[2]));
      setU(u, 'uBloomK', (l) => gl.uniform1f(l, bloomK));
      setU(u, 'uSpread', (l) => gl.uniform1f(l, 0.09));
      setU(u, 'uLutSize', (l) => gl.uniform1i(l, LUT_SIZE));
      setU(u, 'uCount', (l) => gl.uniform1i(l, pk.count));
      setU(u, 'uShadowCount', (l) => gl.uniform1i(l, pk.shadowCount));
      setU(u, 'uL0', (l) => gl.uniform4fv(l, pk.L0));
      setU(u, 'uL1', (l) => gl.uniform4fv(l, pk.L1));
      setU(u, 'uL2', (l) => gl.uniform4fv(l, pk.L2));
      const s = inp.solid;
      if (s) {
        setU(u, 'uInvVP', (l) => gl.uniformMatrix4fv(l, false, s.invViewProj));
        setU(u, 'uVP', (l) => gl.uniformMatrix4fv(l, false, s.viewProj));
        setU(u, 'uLightVP', (l) => gl.uniformMatrix4fv(l, false, s.lightViewProj));
        setU(u, 'uShadowBias', (l) => gl.uniform1f(l, s.shadowBias == null ? 0.002 : s.shadowBias));
        setU(u, 'uShadowTexel', (l) => gl.uniform2f(l, 1 / (s.shadowSize || 512), 1 / (s.shadowSize || 512)));
      }
      fsPass(inp.target || null, w, h);
      lastStats = {
        passMs: { bloom: 0, light: (typeof performance !== 'undefined' ? performance.now() : 0) - t0 },
        quality: ladder.level, lights: pk.count, shadowLights: pk.shadowCount,
      };
    },
    dispose() { /* GL objects are freed with the context */ },
  };
  return api;
}
