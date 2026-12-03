// Renderer. WebGL2. 480x270 low-res target, G-buffer, shape batch, light, outline, palette, blit.
// API: see ../API.md section 2 and "Decisions by render".

import { CONFIG, paletteFor, hexToRgb, RIM } from '../core/config.js';
import { createRampTable, STEPS, ROWS } from './palette.js';
import { fitScale, splitCamera, carryShift } from './target.js';
import { FLOATS, packShape } from './shapes.js';
import { SHAPE_VS, SHAPE_FS, FULL_VS, LIGHT_FS, RESOLVE_FS, TRANS_FS, BLIT_FS } from './shaders.js';
import { createPerfHud, perfLines } from './perfhud.js';

export { fitScale, splitCamera, carryShift } from './target.js';
export { createRampTable, namedRamps, rampTo8 } from './palette.js';
export { packShape, quantRot, FLOATS, MASK_BITS } from './shapes.js';
export { createPerfHud, perfLines } from './perfhud.js';

const VIEWS = { side: 0, plan: 1, solid: 2 };
const QUALITY = { low: 0, medium: 1, high: 2 };
const BAR = [11 / 255, 13 / 255, 20 / 255]; // UI panel colour for letterbox bars

function compile(gl, type, src, name) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(name + ' shader: ' + gl.getShaderInfoLog(s));
  return s;
}
function program(gl, vs, fs, name) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs, name + ' vertex'));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs, name + ' fragment'));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ' link: ' + gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    const nm = info.name.replace(/\[0\]$/, '');
    u[nm] = gl.getUniformLocation(p, info.name);
  }
  return { p, u };
}

export function createRenderer(canvas, opts = {}) {
  const W = opts.width ?? CONFIG.width, H = opts.height ?? CONFIG.height;
  const test = !!opts.test;
  const gl = canvas.getContext('webgl2', {
    antialias: false, alpha: false, depth: false, stencil: false,
    preserveDrawingBuffer: test, powerPreference: 'high-performance',
  });
  if (!gl) throw new Error('WebGL2 is not available');

  const events = new Map();
  const emit = (n, d) => { for (const f of events.get(n) || []) f(d); };
  const ramps = createRampTable(opts.palette || 'B1', { strict: test });
  const lightingOpt = { current: opts.lighting || null };

  const R = {
    gl, size: { w: W, h: H }, canvas,
    quality: opts.quality || 'high',
    paletteId: opts.palette || 'B1',
    lost: false, ready: null, scale: 1, view: null,
    cpuMs: 0,                   // CPU work time of the last frame in ms (begin to the end of end). Feed lighting.frame with it.
    ramps,
  };

  // Frame state.
  let inst = new Float32Array(FLOATS * 512), count = 0;
  let frame = null, drawCalls = 0, shapes = 0;
  const passMs = { gbuffer: 0, light: 0, bloom: 0, post: 0, blit: 0 };
  let cpuMs = 0, endMs = 0, tBegin = 0, passes = 0;
  // CPU time to build the frame: from mark() (or from begin() when mark was not called) to the start of end().
  let buildMs = 0, buildPeakMs = 0, peakLeft = 0, tMark = 0;
  const dither = { band: 0.25 };
  let userLights = [];
  let ambient = [0.3, 0.3, 0.3];
  let trans = null;           // { t, zoomSnap, zoomLive, flash, flashColor }
  let hasSnap = false;
  let presented = null;       // fbo object last drawn, for readPixels
  let res = null;             // GL resources, null when lost
  let carry = { fx: 0, fy: 0 };
  let roomSDF = null;
  // Cached colour parse. The result is shared: do not change it.
  const rgbCache = new Map();
  const hexRgb = (h) => {
    let v = rgbCache.get(h);
    if (!v) { if (rgbCache.size > 512) rgbCache.clear(); v = hexToRgb(h); rgbCache.set(h, v); }
    return v;
  };
  // Scratch objects, reused every frame.
  const CAM0 = { x: 0, y: 0, zoom: 1, view: 'side' };
  const CLEAR0 = new Float32Array([0, 0, 0, 0]), CLEAR1 = new Float32Array([128 / 255, 128 / 255, 0, 0]), DEPTH1 = new Float32Array([1]);
  const NO_LIST = [];
  const lightsCut = [];
  const passIn = { origin: { x: 0, y: 0 }, camera: { x: 0, y: 0, zoom: 1 } };
  const one = [null];
  const rimSet = { color: null, strength: 0.6 };
  const bPos = new Float32Array(64), bCol = new Float32Array(64);
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  function tex(w, h, internal, format, type, filter = gl.NEAREST) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, internal, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function fbo(colors, depth) {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    colors.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.drawBuffers(colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer is not complete');
    return f;
  }

  function build() {
    const r = {};
    // G-buffer targets (A0 albedo row, A1 normal+height, A2 emissive) and depth.
    r.a0 = tex(W, H, gl.RGBA8); r.a1 = tex(W, H, gl.RGBA8); r.a2 = tex(W, H, gl.RGBA8);
    r.depth = tex(W, H, gl.DEPTH_COMPONENT24);
    r.gbuf = fbo([r.a0, r.a1, r.a2], r.depth);
    r.light = tex(W, H, gl.RGBA8); r.lightFbo = fbo([r.light]);
    r.finalA = tex(W, H, gl.RGBA8); r.fboA = fbo([r.finalA]);
    r.finalB = tex(W, H, gl.RGBA8); r.fboB = fbo([r.finalB]);
    r.snap = tex(W, H, gl.RGBA8); r.fboSnap = fbo([r.snap]);
    r.ramp = tex(STEPS, ROWS, gl.RGBA8);
    r.pal = tex(64, 1, gl.RGBA8);
    // Programs.
    r.shape = program(gl, SHAPE_VS, SHAPE_FS, 'shape');
    r.lightP = program(gl, FULL_VS, LIGHT_FS, 'light');
    r.resolve = program(gl, FULL_VS, RESOLVE_FS, 'resolve');
    r.trans = program(gl, FULL_VS, TRANS_FS, 'transition');
    r.blit = program(gl, FULL_VS, BLIT_FS, 'blit');
    // Quad and instance buffers.
    r.vao = gl.createVertexArray();
    gl.bindVertexArray(r.vao);
    const qb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    r.ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, r.ib);
    r.ibSize = 0;
    for (let k = 0; k < 9; k++) {
      gl.enableVertexAttribArray(1 + k);
      gl.vertexAttribPointer(1 + k, 4, gl.FLOAT, false, FLOATS * 4, k * 16);
      gl.vertexAttribDivisor(1 + k, 1);
    }
    r.vaoEmpty = gl.createVertexArray();
    gl.bindVertexArray(null);
    res = r;
    ramps.markDirty();
    uploadPalette();
    return r;
  }

  function uploadPalette() {
    gl.bindTexture(gl.TEXTURE_2D, res.ramp);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, STEPS, ROWS, gl.RGBA, gl.UNSIGNED_BYTE, ramps.rampData());
    gl.bindTexture(gl.TEXTURE_2D, res.pal);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 1, gl.RGBA, gl.UNSIGNED_BYTE, ramps.paletteData());
  }

  const bindTex = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const full = (prog) => { gl.useProgram(prog.p); gl.bindVertexArray(res.vaoEmpty); gl.drawArrays(gl.TRIANGLES, 0, 3); drawCalls++; };

  // ---- public API ----
  R.begin = function begin(f) {
    if (R.lost || !res) return;
    frame = f || {};
    tBegin = now();
    count = 0; shapes = 0; drawCalls = 0; passes = 0;
    if (frame.palette && frame.palette !== R.paletteId) R.setPalette(frame.palette);
    if (frame.ambient) ambient = frame.ambient;
    userLights = frame.lights || NO_LIST;
    const cam = frame.camera || CAM0;
    R.view = cam.view || 'side';
  };

  R.drawShape = function drawShape(batch) {
    if (R.lost || !res) return;
    let list = batch;
    if (!Array.isArray(batch)) { one[0] = batch; list = one; }
    for (let i = 0; i < list.length; i++) {
      const rec = list[i];
      if ((count + 1) * FLOATS > inst.length) { const n = new Float32Array(inst.length * 2); n.set(inst); inst = n; }
      packShape(rec, ramps.resolve(rec), inst, count * FLOATS, hexRgb);
      count++; shapes++;
    }
    one[0] = null;
  };

  R.setRoomSDF = function setRoomSDF(sdf) {
    roomSDF = sdf;
    if (lightingOpt.current?.setRoomSDF) lightingOpt.current.setRoomSDF(sdf);
  };
  let lgKey = '', lgRows = -1, lgStale = false;
  R.setLighting = (l) => { lightingOpt.current = l; lgKey = ''; if (l) { l.setDither?.(dither); if (roomSDF) l.setRoomSDF?.(roomSDF); } };

  // Rows of the ramp table in use (ROWS, 128, is the limit). For the shell and for tests.
  R.rampCount = () => ramps.count;
  R.setPalette = function setPalette(id) {
    paletteFor(id); // throws on unknown id
    R.paletteId = id;
    ramps.setPalette(id);
    lgStale = true;         // the table was emptied: the lighting module must read the rows again, also when their number is the same
    if (res) uploadPalette();
  };

  // Dither rule (AUDIT A4): flat ramp steps, Bayer only in a band at a step boundary.
  // band is the band width in steps: 0.25 by default, 0 = hard steps, 1 = dither everywhere (the old look).
  R.setDither = function setDither(d = {}) {
    if (d.band != null) dither.band = Math.max(0, Math.min(1, d.band));
    lightingOpt.current?.setDither?.(d);
    return { ...dither };
  };

  R.setQuality = function setQuality(q) {
    if (!(q in QUALITY)) throw new Error('unknown quality ' + q);
    if (q === R.quality) return;
    R.quality = q;
    lightingOpt.current?.setQuality?.(q);
    emit('quality', q);
  };

  R.on = function on(name, fn) {
    if (!events.has(name)) events.set(name, new Set());
    events.get(name).add(fn);
    return () => events.get(name).delete(fn);
  };

  // Transition: dither dissolve, integer zoom, exposure flash. See API.md "Decisions by render".
  R.transition = {
    // Copy the last finished frame. The next frames dissolve from it.
    capture() {
      if (!res || !presented) return false;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, presented === res.fboB ? res.fboB : res.fboA);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, res.fboSnap);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      hasSnap = true;
      return true;
    },
    // t: 0 snapshot, 1 live. zoomSnap and zoomLive: whole numbers. flash: 0..1.
    set(s) {
      trans = {
        t: s.t ?? 1, zoomSnap: Math.max(1, Math.round(s.zoomSnap ?? 1)), zoomLive: Math.max(1, Math.round(s.zoomLive ?? 1)),
        flash: s.flash ?? 0, flashColor: s.flashColor || '#ffffff',
      };
    },
    clear() { trans = null; },
    get active() { return !!trans && hasSnap; },
  };

  R.end = function end() {
    if (R.lost || !res || !frame) return;
    const cam = frame.camera || CAM0;
    const zoom = Math.max(1, Math.round(cam.zoom || 1));
    const sc = splitCamera(cam.x || 0, cam.y || 0);
    carry = zoom === 1 ? sc : { fx: 0, fy: 0 };
    const view = cam.view || 'side';
    let t0 = now();
    const tEnd = t0;
    buildMs = tEnd - (tMark > 0 ? tMark : tBegin); tMark = 0;
    // The peak is the largest build time of the last 120 frames or so.
    if (buildMs >= buildPeakMs || --peakLeft <= 0) { buildPeakMs = buildMs; peakLeft = 120; }

    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, W, H);
    if (ramps.dirty) uploadPalette();

    // 1. G-buffer.
    gl.bindFramebuffer(gl.FRAMEBUFFER, res.gbuf);
    gl.clearBufferfv(gl.COLOR, 0, CLEAR0);
    gl.clearBufferfv(gl.COLOR, 1, CLEAR1);
    gl.clearBufferfv(gl.COLOR, 2, CLEAR0);
    gl.clearBufferfv(gl.DEPTH, 0, DEPTH1);
    if (count) {
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
      gl.useProgram(res.shape.p);
      gl.bindVertexArray(res.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, res.ib);
      if (count * FLOATS * 4 > res.ibSize) { gl.bufferData(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW); res.ibSize = inst.byteLength; }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, count * FLOATS);
      gl.uniform2f(res.shape.u.uCam, sc.x, sc.y);
      gl.uniform1f(res.shape.u.uZoom, zoom);
      gl.uniform2f(res.shape.u.uSize, W, H);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      drawCalls++;
      gl.disable(gl.DEPTH_TEST);
    }
    passes++;
    gl.bindVertexArray(null);
    let t1 = now(); passMs.gbuffer = t1 - t0; t0 = t1;

    // 2. Light pass. Own module if set, else the built-in one.
    // The lighting module keeps its own limits (16 lights, and 4 cone lights that do not count in the 16).
    // The built-in pass takes the first 16 and has no cone lights.
    const lg = lightingOpt.current;
    const hasLg = !!(lg && typeof lg.pass === 'function');
    let lights = userLights;
    if (!hasLg) {
      let cut = lights.length > CONFIG.maxLights;
      for (let i = 0; !cut && i < lights.length; i++) if (lights[i].kind === 'cone') cut = true;
      if (cut) {
        lightsCut.length = 0;
        for (let i = 0; i < userLights.length && lightsCut.length < CONFIG.maxLights; i++) if (userLights[i].kind !== 'cone') lightsCut.push(userLights[i]);
        lights = lightsCut;
      }
    }
    const clearHex = frame.clear || ramps.palette[0];
    let lgBloomMs = 0;
    if (lg && typeof lg.pass === 'function') {
      // The solid view has no matrices for the light module yet: it is lit as a plan (screen position and height).
      lg.setView?.(view === 'solid' && !frame.solid ? 'plan' : view);
      syncLighting(lg, lights);
      const pi = passIn;
      pi.origin.x = sc.x; pi.origin.y = sc.y; pi.bg = clearHex;
      pi.renderer = R; pi.gl = gl; pi.width = W; pi.height = H; pi.a0 = res.a0; pi.a1 = res.a1; pi.a2 = res.a2; pi.depth = res.depth;
      pi.target = res.lightFbo; pi.targetTexture = res.light; pi.camera.x = sc.x; pi.camera.y = sc.y; pi.camera.zoom = zoom;
      pi.lights = lights; pi.occluders = frame.occluders || NO_LIST; pi.ambient = ambient; pi.view = view; pi.time = frame.time || 0;
      pi.quality = R.quality; pi.roomSDF = roomSDF;
      lg.pass(pi);
      // Count the module's own draw calls and passes (bloom chain plus the light pass).
      const ls = lg.stats?.();
      if (ls) { drawCalls += ls.drawCalls || 0; passes += ls.passes || 0; lgBloomMs = ls.passMs?.bloom || 0; }
      else passes++;
    } else {
      builtinLight(lights, view, zoom, sc, frame.time || 0);
      passes++;
    }
    t1 = now(); passMs.bloom = lgBloomMs; passMs.light = Math.max(0, t1 - t0 - lgBloomMs); t0 = t1;

    // 3. Resolve: outline, ramp step, dither, palette snap.
    gl.bindFramebuffer(gl.FRAMEBUFFER, res.fboA);
    gl.viewport(0, 0, W, H);
    gl.useProgram(res.resolve.p);
    const u = res.resolve.u;
    bindTex(0, res.a0); bindTex(1, res.a1); bindTex(2, res.a2); bindTex(3, res.depth); bindTex(4, res.light); bindTex(5, res.ramp); bindTex(6, res.pal);
    gl.uniform1i(u.tA0, 0); gl.uniform1i(u.tA1, 1); gl.uniform1i(u.tA2, 2); gl.uniform1i(u.tDepth, 3);
    gl.uniform1i(u.tLight, 4); gl.uniform1i(u.tRamp, 5); gl.uniform1i(u.tPal, 6);
    gl.uniform2f(u.uSize, W, H);
    gl.uniform1i(u.uPalN, ramps.palette.length);
    gl.uniform1i(u.uView, VIEWS[view] ?? 0);
    gl.uniform2i(u.uCam, sc.x, sc.y);
    const clear = hexRgb(clearHex);
    gl.uniform3f(u.uClear, clear[0] / 255, clear[1] / 255, clear[2] / 255);
    gl.uniform1f(u.uBand, dither.band);
    gl.uniform1i(u.uOutline, 1);
    gl.uniform1i(u.uLit, lg && typeof lg.pass === 'function' ? 1 : 0);
    full(res.resolve); passes++;
    presented = res.fboA;
    let presentTex = res.finalA;

    // 4. Transition.
    if (trans && hasSnap) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, res.fboB);
      gl.useProgram(res.trans.p);
      const tu = res.trans.u;
      bindTex(0, res.finalA); bindTex(1, res.snap); bindTex(2, res.pal);
      gl.uniform1i(tu.tLive, 0); gl.uniform1i(tu.tSnap, 1); gl.uniform1i(tu.tPal, 2);
      gl.uniform2f(tu.uSize, W, H);
      gl.uniform1f(tu.uT, trans.t); gl.uniform1f(tu.uZoomSnap, trans.zoomSnap); gl.uniform1f(tu.uZoomLive, trans.zoomLive);
      gl.uniform1f(tu.uFlash, trans.flash);
      const fc = hexRgb(ramps.nearest(trans.flashColor));
      gl.uniform3f(tu.uFlashCol, fc[0] / 255, fc[1] / 255, fc[2] / 255);
      gl.uniform1i(tu.uPalN, ramps.palette.length);
      full(res.trans); passes++;
      presented = res.fboB; presentTex = res.finalB;
    }
    t1 = now(); passMs.post = t1 - t0; t0 = t1;

    // 5. Blit with integer scale and nearest filter.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const dw = gl.drawingBufferWidth, dh = gl.drawingBufferHeight;
    gl.viewport(0, 0, dw, dh);
    const fit = fitScale(dw, dh, W, H);
    R.scale = fit.scale;
    const useCarry = opts.subpixelCarry !== false && !test;
    const sh = useCarry ? carryShift(carry.fx, carry.fy, fit.scale) : { dx: 0, dy: 0 };
    gl.useProgram(res.blit.p);
    const bu = res.blit.u;
    bindTex(0, presentTex);
    gl.uniform1i(bu.tSrc, 0);
    gl.uniform2f(bu.uSize, W, H);
    gl.uniform4f(bu.uView, fit.x, dh - fit.y - fit.h, fit.w, fit.h); // bottom-up origin
    gl.uniform1f(bu.uScale, fit.scale);
    gl.uniform2f(bu.uShift, sh.dx, -sh.dy);
    gl.uniform3f(bu.uBar, BAR[0], BAR[1], BAR[2]);
    full(res.blit); passes++;
    t1 = now(); passMs.blit = t1 - t0;
    endMs = t1 - tEnd; cpuMs = t1 - tBegin; R.cpuMs = cpuMs;
    frame = null;
    if (R.hud) R.hud.frame();
  };

  // Feed the lighting module with this frame's lights, ambient, occluders and ramps.
  // lgStale: setPalette emptied the ramp table since the last copy. A refill to the same number of rows is still a new table.
  function syncLighting(lg, lights) {
    if ((lgStale || lgKey !== R.paletteId || lgRows !== ramps.count) && lg.setPalette) { lg.setPalette(R.paletteId, ramps.rowsHex()); lgKey = R.paletteId; lgRows = ramps.count; lgStale = false; }
    lg.setLights?.(lights);
    if (frame.occluders) lg.setOccluders?.(frame.occluders);
    if (frame.ambient) lg.setAmbient?.(frame.ambient[0], frame.ambient[1], frame.ambient[2], 0.12);
    lg.setKeyLight?.(frame.key || null);            // frame.key: the key light of this frame (plan view shadows)
    rimSet.color = RIM[R.paletteId] || '#ffffff';
    lg.setRim?.(rimSet);
  }

  function builtinLight(lights, view, zoom, sc, time) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, res.lightFbo);
    gl.viewport(0, 0, W, H);
    const p = res.lightP, u = p.u;
    gl.useProgram(p.p);
    bindTex(0, res.a0); bindTex(1, res.a1); bindTex(2, res.a2);
    gl.uniform1i(u.tA0, 0); gl.uniform1i(u.tA1, 1); gl.uniform1i(u.tA2, 2);
    gl.uniform2f(u.uSize, W, H);
    gl.uniform1i(u.uView, VIEWS[view] ?? 0);
    const pos = bPos, col = bCol;
    pos.fill(0); col.fill(0);
    lights.forEach((l, i) => {
      const h = Array.isArray(l.color) ? null : hexRgb(l.color);
      const c = h ? [h[0] / 255, h[1] / 255, h[2] / 255] : l.color;
      let k = l.intensity ?? 1;
      if (l.flicker) k *= 1 + l.flicker.amp * Math.sin(time * l.flicker.hz * Math.PI * 2);
      pos[i * 4] = ((l.x - sc.x) - W / 2) * zoom + W / 2;
      pos[i * 4 + 1] = ((l.y - sc.y) - H / 2) * zoom + H / 2;
      pos[i * 4 + 2] = (l.z > 0 ? l.z : 18) * zoom;
      pos[i * 4 + 3] = Math.max(1, l.radius * zoom);
      col[i * 4] = c[0] * k; col[i * 4 + 1] = c[1] * k; col[i * 4 + 2] = c[2] * k;
    });
    gl.uniform4fv(u.uLPos, pos); gl.uniform4fv(u.uLCol, col);
    gl.uniform1i(u.uN, lights.length);
    gl.uniform3f(u.uAmbient, Math.max(ambient[0], 0.12), Math.max(ambient[1], 0.12), Math.max(ambient[2], 0.12)); // floor 12 percent
    const rim = hexRgb(RIM[R.paletteId] || '#ffffff');
    gl.uniform3f(u.uRimColor, rim[0] / 255, rim[1] / 255, rim[2] / 255);
    gl.uniform1f(u.uRimK, 0.6);
    gl.uniform1i(u.uQuality, QUALITY[R.quality]);
    full(p);
  }

  // Read from the last finished low-res frame (before the blit). Origin top-left, rows top-down.
  R.readPixels = function readPixels(x, y, w, h) {
    const out = new Uint8Array(w * h * 4);
    if (R.lost || !res || !presented) return out;
    const tmp = new Uint8Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, presented);
    // Textures are in image order (row y is screen y), so no flip is needed.
    gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, tmp);
    out.set(tmp);
    return out;
  };

  // FNV-1a hash of the last low-res frame. Used by __hl.frame().
  R.frameHash = function frameHash() {
    const px = R.readPixels(0, 0, W, H);
    let h = 0x811c9dc5;
    for (let i = 0; i < px.length; i++) { h ^= px[i]; h = Math.imul(h, 0x01000193) >>> 0; }
    return h >>> 0;
  };

  // Pick the largest whole scale for a css size. Sets the canvas backing size.
  R.resize = function resize(cssW, cssH, dpr) {
    const d = dpr || (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    if (canvas.style) { canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px'; }
    canvas.width = Math.max(1, Math.round(cssW * d));
    canvas.height = Math.max(1, Math.round(cssH * d));
    R.scale = fitScale(canvas.width, canvas.height, W, H).scale;
    return R.scale;
  };

  // drawCalls and passes include the lighting module's own (bloom chain and light pass).
  // cpuMs: CPU work time of the last frame, from begin() to the end of end(). This is the value for
  // lighting.frame(ms, dt). endMs: the part spent inside end(). passMs: CPU submit time per pass, not GPU time.
  // buildMs (round 6): the CPU time to build the frame, from mark() (or begin()) to the start of end(). rampRows: rows of the ramp table in use; rampMax (128) is the limit.
  R.stats = () => ({ drawCalls, passes, shapes, passMs: { ...passMs }, cpuMs, endMs, buildMs, rampRows: ramps.count, rampMax: ROWS, quality: R.quality, scale: R.scale, dither: { ...dither } });

  // Call at the start of the frame's own work (before the view builds its shape lists), so buildMs covers that
  // work too. Without it buildMs starts at begin() and holds only the packing of the shapes.
  R.mark = function mark() { tMark = now(); };

  // The numbers of the perf HUD, written into `out` (no object is made when out is given):
  // { drawCalls, passes, shapes, buildMs, buildPeakMs, cpuMs, endMs, rampRows, rampMax, quality, scale, occUploads, occBytes }.
  // occUploads and occBytes come from the lighting module (0 without one): how often and how many bytes of
  // the occluder map were sent since the module was made.
  R.perf = function perf(out = {}) {
    out.drawCalls = drawCalls; out.passes = passes; out.shapes = shapes;
    out.buildMs = buildMs; out.buildPeakMs = buildPeakMs; out.cpuMs = cpuMs; out.endMs = endMs;
    out.rampRows = ramps.count; out.rampMax = ROWS; out.quality = R.quality; out.scale = R.scale;
    const lg = lightingOpt.current;
    out.occUploads = lg && lg.occStats ? lg.occStats().uploads : 0;
    out.occBytes = lg && lg.occStats ? lg.occStats().bytes : 0;
    return out;
  };
  // Perf HUD: only on a test page, and only when the URL asks for it (?test&hud). See perfhud.js.
  R.hud = null;
  if (test && opts.hud !== false && typeof location !== 'undefined' && typeof document !== 'undefined'
    && (opts.hud === true || new URLSearchParams(location.search).has('hud'))) R.hud = createPerfHud(R);

  R.warmUp = function warmUp() {
    // Draw one of each shape type and run every pass, so the driver builds all pipelines now.
    const shapesList = [
      { type: 'capsule', x: 20, y: 20, w: 12, h: 4, palette: 0, z: 1 },
      { type: 'rbox', x: 40, y: 20, w: 12, h: 8, r: 2, palette: 0, z: 1, mask: 'outline' },
      { type: 'ring', x: 60, y: 20, w: 12, h: 3, palette: 0, z: 1 },
      { type: 'circle', x: 80, y: 20, w: 8, palette: 0, z: 1, emissive: { color: ramps.palette[0], k: 0.5 } },
      { type: 'poly', x: 100, y: 20, pts: [-4, -4, 4, -4, 0, 5], palette: 0, z: 1 },
    ];
    R.begin({ camera: { x: 0, y: 0, zoom: 1, view: 'side' }, time: 0, dt: 0, ambient: [0.3, 0.3, 0.3] });
    R.drawShape(shapesList);
    R.end();
    const wasTrans = trans, wasSnap = hasSnap;
    R.transition.capture();
    R.transition.set({ t: 0.5, zoomSnap: 2, flash: 0.5 });
    R.begin({ camera: { x: 0.5, y: 0.5, zoom: 2, view: 'solid' }, time: 0 });
    R.end();
    trans = wasTrans; hasSnap = wasSnap;
    gl.finish();
  };

  function whenCompiled() {
    // Wait for parallel shader compile if the browser has it. Then warm up.
    const ext = gl.getExtension('KHR_parallel_shader_compile');
    return new Promise((resolve) => {
      const progs = res ? [res.shape, res.lightP, res.resolve, res.trans, res.blit] : [];
      const poll = () => {
        if (!ext || progs.every((p) => gl.getProgramParameter(p.p, ext.COMPLETION_STATUS_KHR))) return resolve();
        setTimeout(poll, 4);
      };
      poll();
    });
  }

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    R.lost = true; res = null; presented = null; hasSnap = false;
    emit('contextlost');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    // Palette state is in JS, so the textures are rebuilt from it.
    build();
    R.lost = false;
    if (opts.warmup !== false) R.warmUp();
    lightingOpt.current?.rebuild?.(); lgKey = '';
    emit('contextrestored');
  });

  R.dispose = function dispose() {
    if (res) gl.getExtension('WEBGL_lose_context')?.loseContext();
    res = null; R.lost = true;
  };

  build();
  R.ready = whenCompiled().then(() => { if (opts.warmup !== false) R.warmUp(); return R; });
  return R;
}
