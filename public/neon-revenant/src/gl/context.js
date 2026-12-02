// gl/context.js: WebGL2 context, capability probe, loss/restore hooks, backbuffer resize. Lane A.
// Spec: SYNTHESIS 1.3 (attributes), G10 (desynchronized off by default, parallel compile optional).
//
// Rule for every other module: read `ctx.gl` when you use it. Do not keep `const gl = ctx.gl`
// in a closure that outlives one call, because recreateContext() (the G10 low-latency toggle)
// swaps the canvas and the context object. After a plain loss/restore `ctx.gl` is the same object.

import { CONTEXT_ATTRIBS, BACKBUFFER_MAX_W, BACKBUFFER_MAX_H } from '../config.js';

/**
 * @typedef {Object} GLCaps
 * @property {boolean} float           EXT_color_buffer_float (render to 16F / 32F)
 * @property {boolean} floatLinear     OES_texture_float_linear (never relied on, G9)
 * @property {boolean} parallelCompile KHR_parallel_shader_compile
 * @property {boolean} timerQuery      EXT_disjoint_timer_query_webgl2
 * @property {boolean} floatBlend      EXT_float_blend (only needed for 32F blending)
 * @property {number}  maxDrawBuffers
 * @property {number}  maxTextureSize
 * @property {string}  renderer
 *
 * @typedef {Object} GLContext
 * @property {WebGL2RenderingContext} gl
 * @property {HTMLCanvasElement} canvas
 * @property {GLCaps} caps
 * @property {boolean} lost
 * @property {number} generation   bumped on every restore or recreate; GPU objects from an older generation are dead
 * @property {{parallel: any, timer: any, loseContext: any}} ext   extension objects (null when absent)
 * @property {boolean} lowLatency  G10 setting the context was created with
 */

/** Attributes for getContext. G10: low latency needs preserveDrawingBuffer or the canvas can flicker. */
function attribsFor(lowLatency) {
  const a = { ...CONTEXT_ATTRIBS };
  if (lowLatency) { a.desynchronized = true; a.preserveDrawingBuffer = true; }
  return a;
}

/** Query extensions and limits. Must run again after every restore: extensions are per context life. */
function probe(ctx) {
  const gl = ctx.gl;
  const caps = ctx.caps;
  caps.float = !!gl.getExtension('EXT_color_buffer_float');
  caps.floatLinear = !!gl.getExtension('OES_texture_float_linear');
  caps.floatBlend = !!gl.getExtension('EXT_float_blend');
  ctx.ext.parallel = gl.getExtension('KHR_parallel_shader_compile');
  ctx.ext.timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  ctx.ext.loseContext = gl.getExtension('WEBGL_lose_context');
  caps.parallelCompile = !!ctx.ext.parallel;
  caps.timerQuery = !!ctx.ext.timer;
  caps.maxDrawBuffers = gl.getParameter(gl.MAX_DRAW_BUFFERS);
  caps.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  caps.renderer = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  // State every lane can rely on. Data textures are tightly packed (RGB LUT rows, R8 rows).
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.pixelStorei(gl.PACK_ALIGNMENT, 1);
}

/** Run every callback even when one throws; the first error is rethrown after the last one ran. */
function runAll(list) {
  let first = null, failed = false;
  for (let i = 0; i < list.length; i++) {
    try { list[i](); } catch (err) { if (!failed) { failed = true; first = err; } }
  }
  if (failed) throw first;
}

function attach(ctx) {
  const canvas = ctx.canvas;
  ctx._onLost = (e) => {
    e.preventDefault();               // without this the browser never restores
    ctx.lost = true;
    runAll(ctx._lostFns);
  };
  ctx._onRestored = () => {
    ctx.lost = false;
    ctx.generation++;
    probe(ctx);
    runAll(ctx._restoredFns);
  };
  canvas.addEventListener('webglcontextlost', ctx._onLost, false);
  canvas.addEventListener('webglcontextrestored', ctx._onRestored, false);
}

/**
 * Create the WebGL2 context with config.CONTEXT_ATTRIBS.
 * @param {HTMLCanvasElement} canvas
 * @param {{lowLatency?: boolean}} [opts]  G10 "low latency (may tear)" setting, off by default
 * @returns {GLContext}
 */
export function createContext(canvas, opts) {
  const lowLatency = !!(opts && opts.lowLatency);
  const gl = /** @type {WebGL2RenderingContext|null} */ (canvas.getContext('webgl2', attribsFor(lowLatency)));
  if (!gl) throw new Error('WebGL2 is not available');
  const ctx = {
    gl, canvas, lost: gl.isContextLost(), generation: 0, lowLatency,
    caps: { float: false, floatLinear: false, floatBlend: false, parallelCompile: false, timerQuery: false, maxDrawBuffers: 0, maxTextureSize: 0, renderer: '' },
    ext: { parallel: null, timer: null, loseContext: null },
    _lostFns: [], _restoredFns: [], _onLost: null, _onRestored: null, _fs: null,
  };
  probe(ctx);
  attach(ctx);
  return ctx;
}

/** Call fn when the context is lost. Stop issuing GL calls until restored (check ctx.lost). */
export function onContextLost(ctx, fn) { ctx._lostFns.push(fn); }

/**
 * Call fn after the context is back and caps are re-probed. Callbacks run in the order they were
 * registered, so register `() => registry.restoreAll()` first, then `() => programs.restore()`,
 * then anything that re-uploads data.
 */
export function onContextRestored(ctx, fn) { ctx._restoredFns.push(fn); }

/**
 * G10: change the low-latency setting. Context attributes are fixed for the life of a canvas, so
 * this swaps in a clone of the canvas, makes a new context on it and runs the restored callbacks
 * (the same path as a real context restore). `ctx.gl` and `ctx.canvas` change; observeResize must
 * be called again on the new canvas by the caller.
 * @returns {HTMLCanvasElement} the new canvas
 */
export function recreateContext(ctx, opts) {
  const lowLatency = !!(opts && opts.lowLatency);
  const old = ctx.canvas;
  old.removeEventListener('webglcontextlost', ctx._onLost, false);
  old.removeEventListener('webglcontextrestored', ctx._onRestored, false);
  const canvas = /** @type {HTMLCanvasElement} */ (old.cloneNode(false));
  canvas.width = old.width; canvas.height = old.height;
  const gl = /** @type {WebGL2RenderingContext|null} */ (canvas.getContext('webgl2', attribsFor(lowLatency)));
  if (!gl) { attach(ctx); throw new Error('WebGL2 is not available on the new canvas'); }
  if (old.parentNode) old.parentNode.replaceChild(canvas, old);
  if (ctx.ext.loseContext) ctx.ext.loseContext.loseContext();   // free the old context's GPU memory now
  ctx.canvas = canvas; ctx.gl = gl; ctx.lowLatency = lowLatency;
  attach(ctx);
  ctx._onRestored();
  return canvas;
}

/**
 * Backbuffer size for a canvas content box in device pixels (SYNTHESIS 1.2): the device size when
 * it fits in BACKBUFFER_MAX, else divided by the smallest whole number that makes it fit, so CSS
 * stretches the canvas by an exact integer. Pure; exported for tests.
 * @param {Int32Array|number[]} out  [backW, backH]
 */
export function backbufferSize(deviceW, deviceH, out) {
  let w = Math.max(1, Math.round(deviceW)), h = Math.max(1, Math.round(deviceH));
  const div = Math.max(1, Math.ceil(w / BACKBUFFER_MAX_W), Math.ceil(h / BACKBUFFER_MAX_H));
  if (div > 1) { w = Math.max(1, Math.floor(w / div)); h = Math.max(1, Math.floor(h / div)); }
  out[0] = w; out[1] = h;
}

/**
 * Phones: 100vh is taller than what is visible while the browser's address bar shows, which cuts the
 * bottom of the picture (and the HUD) off. Size the full-page canvas in dynamic viewport units
 * instead. Only for a fixed full-page canvas on a coarse pointer; elsewhere nothing changes.
 * @param {HTMLCanvasElement} canvas
 */
export function fitViewport(canvas) {
  if (typeof window === 'undefined' || !window.matchMedia || !window.matchMedia('(pointer: coarse)').matches) return false;
  if (typeof CSS === 'undefined' || !CSS.supports || !CSS.supports('height', '100dvh')) return false;
  if (!canvas.style || getComputedStyle(canvas).position !== 'fixed') return false;
  canvas.style.width = '100vw';
  canvas.style.height = '100dvh';
  return true;
}

/**
 * Track the canvas size in device pixels (device-pixel-content-box, falling back to CSS size x
 * devicePixelRatio). Never resizes in the middle of a frame.
 *
 * Setting canvas.width clears the backbuffer, so the new size must be applied BEFORE the frame is
 * drawn. The render loop does that: call `stop.apply()` as the first thing in its render callback.
 * It sets canvas.width/height when a new size is pending, runs cb(backW, backH) and returns true;
 * with nothing pending it returns false and costs two compares. A page with no loop (a harness)
 * needs no call: a pending size is applied by a fallback animation frame. That fallback runs after
 * any loop callback queued earlier in the same frame, which is the one-blank-frame case, so a page
 * with a loop must call apply() itself.
 * @param {HTMLCanvasElement} canvas
 * @param {(backW: number, backH: number) => void} cb
 * @returns {(() => void) & {apply: () => boolean, pending: () => boolean}} stop observing (extra
 *   to the spec; needed by recreateContext callers), with `apply` and `pending` as properties
 */
export function observeResize(canvas, cb) {
  fitViewport(canvas);
  const size = new Int32Array(2);
  let wantW = 0, wantH = 0, raf = 0, stopped = false, pending = false;
  const applyNow = () => {
    if (stopped || !pending) return false;
    pending = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    backbufferSize(wantW, wantH, size);
    if (canvas.width !== size[0] || canvas.height !== size[1]) { canvas.width = size[0]; canvas.height = size[1]; }
    cb(size[0], size[1]);
    return true;
  };
  const apply = () => { raf = 0; applyNow(); };
  const request = (w, h) => {
    if (w === wantW && h === wantH) return;
    wantW = w; wantH = h;
    pending = true;
    if (!raf) raf = requestAnimationFrame(apply);
  };
  const fallback = () => {
    const dpr = window.devicePixelRatio || 1;
    request(Math.round(canvas.clientWidth * dpr), Math.round(canvas.clientHeight * dpr));
  };
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver((entries) => {
      const e = entries[entries.length - 1];
      const dp = e.devicePixelContentBoxSize && e.devicePixelContentBoxSize[0];
      if (dp) request(dp.inlineSize, dp.blockSize);
      else fallback();
    });
    try { ro.observe(canvas, { box: 'device-pixel-content-box' }); }
    catch { ro.observe(canvas); }
  } else {
    window.addEventListener('resize', fallback);
  }
  fallback();
  const stop = () => {
    stopped = true;
    if (ro) ro.disconnect(); else window.removeEventListener('resize', fallback);
    if (raf) cancelAnimationFrame(raf);
  };
  stop.apply = applyNow;
  stop.pending = () => pending && !stopped;
  return stop;
}
