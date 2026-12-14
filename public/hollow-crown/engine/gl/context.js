// WebGL2 context, caps and context loss.
// Loss handling follows the Khronos wiki "HandlingContextLost": preventDefault on lost,
// then rebuild every GPU object from source data on restored.
import { createLog } from '../core/log.js';
import { resetContext, destroyAll as destroyTracked } from './registry.js';
import { MAX_DPR } from '../render/size.js';

const log = createLog('gl');

// research/rendering.md 3: the limits we design to, their spec minimum and our own rule.
export const LIMIT_RULES = [
  ['MAX_VERTEX_UNIFORM_VECTORS', 256, 'keep under 128; no bone or light arrays in uniforms'],
  ['MAX_FRAGMENT_UNIFORM_VECTORS', 224, 'keep under 64 per shader; lights in data textures'],
  ['MAX_UNIFORM_BLOCK_SIZE', 16384, 'one per-frame UBO under 4 KB'],
  ['MAX_TEXTURE_IMAGE_UNITS', 16, 'light pass uses at most 10'],
  ['MAX_VERTEX_TEXTURE_IMAGE_UNITS', 16, 'bone texture, trample, wind noise'],
  ['MAX_VERTEX_ATTRIBS', 16, 'mesh 4 + instance 4 = 8'],
  ['MAX_DRAW_BUFFERS', 4, 'we use 2'],
  ['MAX_COLOR_ATTACHMENTS', 4, 'we use 2'],
  ['MAX_TEXTURE_SIZE', 2048, 'shadow map 2048 max, 1024 on phones'],
  ['MAX_3D_TEXTURE_SIZE', 256, 'palette LUT is 32^3'],
  ['MAX_VARYING_VECTORS', 15, 'keep under 8'],
  ['MAX_SAMPLES', 4, 'no MSAA'],
];

const WANT_EXT = ['EXT_disjoint_timer_query_webgl2', 'EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear', 'EXT_texture_filter_anisotropic', 'KHR_parallel_shader_compile'];

function readCaps(gl) {
  const caps = {};
  // Every MAX_* enum on the WebGL2 prototype.
  const proto = WebGL2RenderingContext.prototype;
  for (const k of Object.getOwnPropertyNames(proto).sort()) {
    if (!k.startsWith('MAX_') || typeof gl[k] !== 'number') continue;
    let v = gl.getParameter(gl[k]);
    if (gl.getError() !== gl.NO_ERROR || v === null) continue; // a few MAX_* names are not getParameter enums
    if (v && typeof v.length === 'number') v = Array.from(v);
    caps[k] = v;
  }
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  caps.vendor = String(dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR));
  caps.renderer = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  caps.version = String(gl.getParameter(gl.VERSION));
  caps.glsl = String(gl.getParameter(gl.SHADING_LANGUAGE_VERSION));
  const prec = (shader) => {
    const out = {};
    for (const [name, t] of [['highFloat', gl.HIGH_FLOAT], ['mediumFloat', gl.MEDIUM_FLOAT], ['lowFloat', gl.LOW_FLOAT], ['highInt', gl.HIGH_INT], ['mediumInt', gl.MEDIUM_INT], ['lowInt', gl.LOW_INT]]) {
      const f = gl.getShaderPrecisionFormat(shader, t);
      out[name] = f ? { rangeMin: f.rangeMin, rangeMax: f.rangeMax, precision: f.precision } : null;
    }
    return out;
  };
  caps.precision = { vertex: prec(gl.VERTEX_SHADER), fragment: prec(gl.FRAGMENT_SHADER) };
  caps.extensions = gl.getSupportedExtensions() || [];
  caps.has = {};
  for (const e of WANT_EXT) caps.has[e] = caps.extensions.includes(e);
  return caps;
}

function enableExt(gl, caps) {
  const get = (n) => (caps.has[n] ? gl.getExtension(n) : null);
  return {
    timer: get('EXT_disjoint_timer_query_webgl2'),
    colorFloat: get('EXT_color_buffer_float'),
    colorHalf: get('EXT_color_buffer_half_float'),
    floatLinear: get('OES_texture_float_linear'),
    aniso: get('EXT_texture_filter_anisotropic'),
    parallel: get('KHR_parallel_shader_compile'),
  };
}

// Log every MAX_* value from the research table, with the spec minimum and a warning when below.
export function logCaps(caps) {
  log.info(`renderer ${caps.renderer} (${caps.version})`);
  for (const [name, min, rule] of LIMIT_RULES) {
    const v = caps[name];
    const low = typeof v === 'number' && v < min;
    (low ? log.warn : log.info)(`${name} ${v} (min ${min}; ${rule})${low ? ' BELOW SPEC' : ''}`);
  }
  const rest = Object.keys(caps).filter((k) => k.startsWith('MAX_') && !LIMIT_RULES.some((r) => r[0] === k));
  log.debug(rest.map((k) => `${k} ${JSON.stringify(caps[k])}`).join(', '));
  const hp = caps.precision.fragment.highFloat;
  log.info(`fragment highp float precision ${hp && hp.precision}; extensions: ${Object.keys(caps.has).filter((k) => caps.has[k]).join(' ') || 'none'}`);
}

export function createGL(canvas, opts = {}) {
  const attrs = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance', ...(opts.attrs || {}) };
  const gl = canvas.getContext('webgl2', attrs);
  if (!gl) throw new Error('WebGL2 is not available');
  const ctx = { gl, caps: null, ext: null, lost: false };
  const init = () => {
    ctx.caps = readCaps(gl);
    ctx.ext = enableExt(gl, ctx.caps);
  };
  init();
  logCaps(ctx.caps);

  const onLost = (e) => {
    e.preventDefault(); // allows a restore
    ctx.lost = true;
    resetContext(gl);
    log.warn('context lost');
    if (opts.onLost) opts.onLost();
  };
  const onRestored = () => {
    ctx.lost = false;
    resetContext(gl);
    init();
    log.info('context restored');
    if (opts.onRestored) opts.onRestored(gl);
  };
  canvas.addEventListener('webglcontextlost', onLost, false);
  canvas.addEventListener('webglcontextrestored', onRestored, false);

  // Size the drawing buffer in device pixels. DPR is capped at MAX_DPR (3; ARCHITECTURE 3.1 said 2, graphics
  // round 2 raised it so a DPR 3 phone's buffer is its physical pixels and texels land on whole pixels).
  ctx.resize = (cssW, cssH, dpr = 1) => {
    const d = Math.min(MAX_DPR, Math.max(1, dpr || 1));
    const w = Math.max(1, Math.round(cssW * d)), h = Math.max(1, Math.round(cssH * d));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    return { w, h, dpr: d };
  };
  ctx.destroyAll = () => {
    destroyTracked(gl);
    canvas.removeEventListener('webglcontextlost', onLost, false);
    canvas.removeEventListener('webglcontextrestored', onRestored, false);
  };
  return ctx;
}
