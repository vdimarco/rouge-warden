// Light self-test page driver. Builds a mock G-buffer, runs the light pass, shows it at 2x.
// Test hooks: window.__lt (see qa/hairline/light.e2e.mjs).
import { createLighting } from './index.js';
import { createCore } from '../core/index.js';
import { paletteFor } from '../core/config.js';
import { W, H, sideScene, planScene, solidScene, mockRamps } from './mock-gbuffer.js';

const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, alpha: false });
const out = document.getElementById('out');
if (!gl) { out.textContent = 'no webgl2'; throw new Error('no webgl2'); }

const palette = paletteFor('B1');
const palSet = new Set(palette.map((h) => h.toLowerCase()));

function mkTex(w, h, internal, format, type, data) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  return t;
}
const rgba = (d) => mkTex(W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, d);

// Output target: a 480x270 texture.
const outTex = mkTex(W, H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null);
const outFbo = gl.createFramebuffer();
gl.bindFramebuffer(gl.FRAMEBUFFER, outFbo);
gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, outTex, 0);

const core = createCore({ seed: 1, step() {}, render() {} });
const lighting = createLighting({ gl, size: { w: W, h: H } }, { events: core.events, palette: 'B1' });
lighting.setPalette('B1', mockRamps());
const events = [];
core.events.on('quality', (e) => events.push(e));

let scene = null, sceneKey = '', texCache = {};

function loadScene(cfg) {
  const key = JSON.stringify([cfg.scene, cfg.opts || {}]);
  if (key === sceneKey) return;
  sceneKey = key;
  if (cfg.scene === 'plan') scene = planScene(cfg.opts);
  else if (cfg.scene === 'solid') scene = solidScene(cfg.opts);
  else scene = sideScene(cfg.opts);
  texCache = { a0: rgba(scene.a0), a1: rgba(scene.a1), a2: rgba(scene.a2) };
  if (scene.depth) texCache.depth = mkTex(W, H, gl.R32F, gl.RED, gl.FLOAT, scene.depth);
  if (scene.solid) texCache.shadow = mkTex(scene.solid.shadowSize, scene.solid.shadowSize, gl.R32F, gl.RED, gl.FLOAT, scene.solid.shadowMap);
}

function show() {
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, outFbo);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  gl.disable(gl.SCISSOR_TEST);
  // Rows are image order, so flip once here (the blit does it in the real renderer).
  gl.blitFramebuffer(0, 0, W, H, 0, canvas.height, canvas.width, 0, gl.COLOR_BUFFER_BIT, gl.NEAREST);
}

function hash(buf) {
  let h = 2166136261;
  for (let i = 0; i < buf.length; i++) { h ^= buf[i]; h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function read(x, y, w, h) {
  const b = new Uint8Array(w * h * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, outFbo);
  gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
  return b; // row 0 is image row y (top first)
}

// cfg: { scene, opts, quality, bloom, dither:{band,spread,px}, glow:{gain,band,steps}, tone:{knee}, key, lights, occluders, ambient, time }
// Each call starts from the module defaults, so a setting of one call does not leak into the next.
function render(cfg = {}) {
  loadScene(cfg);
  const k = scene.kind;
  lighting.setView(k);
  if (cfg.quality) lighting.setQuality(cfg.quality);
  lighting.setBloom(cfg.bloom == null ? 1 : cfg.bloom);
  lighting.setDither({ band: 0.25, spread: 0, px: 2, ...(cfg.dither || {}) });
  lighting.setGlow({ gain: 2.2, band: 0, steps: 2, radius: 10, rings: [0.4, 0.6, 0.8], ...(cfg.glow || {}) });
  lighting.setTone({ knee: 0.8, ...(cfg.tone || {}) });
  lighting.setKeyLight(cfg.key || null);
  const a = cfg.ambient || [0.1, 0.12, 0.18];
  lighting.setAmbient(a[0], a[1], a[2], cfg.floor == null ? 0.12 : cfg.floor);
  lighting.setRoomSDF(k === 'side' ? scene.sdf : (k === 'plan' ? { w: 1, h: 1, scale: 1, data: new Float32Array([4096]), wallHeight: 24 } : null));
  let lights = cfg.lights;
  if (!lights) {
    if (k === 'side') lights = [{ x: scene.lampPos.x, y: scene.lampPos.y, z: 0, color: '#ffd08a', radius: 420, intensity: 2.2, shadow: true }];
    else if (k === 'plan') lights = [{ x: 240, y: 135, z: 40, color: '#ffd08a', radius: 300, intensity: 2.4, shadow: true }];
    else lights = [{ x: scene.light.x, y: scene.light.y, z: scene.light.z, color: '#ffd08a', radius: 500, intensity: 2.2, shadow: true }];
  }
  lighting.setLights(lights);
  lighting.setOccluders(cfg.occluders || (k === 'plan' ? scene.occluders : (k === 'side' && cfg.opts && cfg.opts.hero ? [{ type: 'rect', x: scene.hero.x, y: scene.hero.y, w: scene.hero.w, h: scene.hero.h }] : [])));
  const inp = { a0: texCache.a0, a1: texCache.a1, a2: texCache.a2, target: outFbo, width: W, height: H, origin: { x: 0, y: 0 }, time: cfg.time || 0, bg: '#04080c' };
  if (texCache.depth) inp.depth = texCache.depth;
  if (k === 'solid') inp.solid = Object.assign({}, scene.solid, { shadowMap: texCache.shadow });
  lighting.pass(inp);
  show();
  const px = read(0, 0, W, H);
  return { w: W, h: H, hash: hash(px), quality: lighting.quality };
}

function offPalette() {
  const b = read(0, 0, W, H);
  let bad = 0;
  for (let i = 0; i < b.length; i += 4) {
    const hex = '#' + [b[i], b[i + 1], b[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
    if (!palSet.has(hex)) bad++;
  }
  return bad;
}

window.__lt = {
  ready: Promise.resolve(),
  render, read, offPalette,
  lighting, events,
  scene: () => scene,
  info: () => ({ gl: gl.getParameter(gl.VERSION), renderer: 'webgl2' }),
};
render({ scene: 'side' });
out.textContent = 'ok';
