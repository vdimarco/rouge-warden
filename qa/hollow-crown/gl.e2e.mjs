// GL checks for Hollow Crown (package E1) in headless Chromium with SwiftShader.
// Run (site served on 8765): node qa/hollow-crown/gl.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765).
// Checks: context and caps, compile error shows the source line, program cache, UBO, MRT render and
// read back, a forced WEBGL_lose_context lose and restore with the test texture rebuilt, caps log lines.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const PAGE = SITE + '/hollow-crown/__gl_check.html';

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
const errors = [], logs = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { logs.push(m.text()); if (m.type() === 'error') errors.push(m.text()); });
// The check page lives only in this test: no file in public/ is needed.
await page.route(PAGE, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><canvas id="c" width="64" height="32"></canvas>' }));
await page.goto(PAGE);

let passed = 0;
const check = async (name, fn) => {
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { console.log('FAIL ' + name + '\n     ' + (e && e.message)); process.exitCode = 1; }
};

const res = await page.evaluate(async () => {
  const G = await import('/hollow-crown/engine/gl/index.js');
  const out = { names: Object.keys(G).sort() };
  const canvas = document.getElementById('c');
  let restored = null, lost = 0;
  const restoredP = new Promise((res) => { restored = res; });
  const ctx = G.createGL(canvas, { onLost: () => { lost++; }, onRestored: (gl) => restored(gl) });
  const { gl, caps, ext } = ctx;
  out.webgl2 = gl instanceof WebGL2RenderingContext;
  out.caps = caps;
  out.ext = Object.keys(ext);
  const core = await import('/hollow-crown/engine/core/index.js');
  out.quality = core.pickQuality(gl, caps, {});

  // 1. A broken shader names its source line.
  const badFs = 'in vec2 vUv;\nout vec4 o;\nvoid main() {\n  o = vec4(vUv, 0.0, 1.0);\n  o.x = undefinedThing * 2.0;\n}\n';
  try { G.program(gl, G.FULLSCREEN_VS, badFs, { name: 'bad' }); out.badErr = null; } catch (e) { out.badErr = e.message; }

  // 2. A test program writes two outputs and samples the test texture and a UBO.
  const fs = `
    uniform sampler2D uTex;
    layout(std140) uniform Frame { vec4 tint; float gain; };
    in vec2 vUv;
    layout(location = 0) out vec4 o0;
    layout(location = 1) out vec4 o1;
    void main() {
      ivec2 p = ivec2(gl_FragCoord.xy);
      o0 = texelFetch(uTex, p % 4, 0) * gain;
      o1 = tint + vec4(float(p.x) / 255.0, float(p.y) / 255.0, 0.0, 0.0);
    }`;
  // Source data for the test texture: kept here so a restore can rebuild it.
  const texData = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < 16; i++) texData.set([i * 16, 255 - i * 16, (i * 37) & 255, 255], i * 4);

  function build(gl) {
    const p = G.program(gl, G.FULLSCREEN_VS, fs, { name: 'mrt-test', defines: { TEST: 1 } });
    const tex = G.tex2D(gl, { w: 4, h: 4, format: 'rgba8', data: texData, filter: 'nearest', wrap: 'repeat' });
    const rt = G.target(gl, { w: 16, h: 8, color: ['rgba8', 'rgba8'], depth: true });
    const u = G.ubo(gl, [['tint', 'vec4'], ['gain', 'float']]);
    p.block('Frame', 0);
    return { p, tex, rt, u };
  }
  function drawAndRead(gl, s) {
    s.u.set('tint', [0.5, 0.25, 0, 1]); s.u.set('gain', 1); s.u.upload(); s.u.bind(0);
    s.rt.bind(); s.rt.clear();
    gl.useProgram(s.p.prog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, s.tex.tex); gl.uniform1i(s.p.u.uTex, 0);
    G.drawFullscreen(gl);
    const a = new Uint8Array(16 * 8 * 4), b = new Uint8Array(16 * 8 * 4);
    gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, 16, 8, gl.RGBA, gl.UNSIGNED_BYTE, a);
    gl.readBuffer(gl.COLOR_ATTACHMENT1); gl.readPixels(0, 0, 16, 8, gl.RGBA, gl.UNSIGNED_BYTE, b);
    s.rt.invalidateDepth();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { a: Array.from(a), b: Array.from(b), err: gl.getError() };
  }
  let s = build(gl);
  out.cached = G.program(gl, G.FULLSCREEN_VS, fs, { name: 'mrt-test', defines: { TEST: 1 } }) === s.p;
  out.uniforms = Object.keys(s.p.u);
  out.first = drawAndRead(gl, s);
  out.texData = Array.from(texData);

  // 3. The GPU timer is safe with or without its extension.
  const timer = G.createGpuTimer(gl, ext.timer);
  timer.begin('x'); timer.end('x'); out.timer = typeof timer.results();

  // 4. Resize keeps the target usable.
  s.rt.resize(16, 8);

  // 5. Lose and restore the context; rebuild from source data.
  const lc = gl.getExtension('WEBGL_lose_context');
  out.hasLose = !!lc;
  lc.loseContext();
  await new Promise((r) => setTimeout(r, 50));
  out.lostCalls = lost;
  out.isLost = gl.isContextLost();
  lc.restoreContext();
  const gl2 = await Promise.race([restoredP, new Promise((r) => setTimeout(() => r(null), 5000))]);
  out.restored = !!gl2;
  if (gl2) {
    s = build(gl2);
    out.second = drawAndRead(gl2, s);
    out.capsAfter = ctx.caps.MAX_TEXTURE_SIZE;
  }
  ctx.resize(320, 180, 2);
  out.size = [canvas.width, canvas.height];
  ctx.destroyAll();
  out.afterDestroy = gl.getError();
  return out;
});

const RULE_NAMES = ['MAX_VERTEX_UNIFORM_VECTORS', 'MAX_FRAGMENT_UNIFORM_VECTORS', 'MAX_UNIFORM_BLOCK_SIZE', 'MAX_TEXTURE_IMAGE_UNITS',
  'MAX_VERTEX_TEXTURE_IMAGE_UNITS', 'MAX_VERTEX_ATTRIBS', 'MAX_DRAW_BUFFERS', 'MAX_COLOR_ATTACHMENTS', 'MAX_TEXTURE_SIZE',
  'MAX_3D_TEXTURE_SIZE', 'MAX_VARYING_VECTORS', 'MAX_SAMPLES'];

await check('gl index exports the contract names', () => {
  for (const n of ['createGL', 'program', 'vbo', 'ibo', 'dynamicBuffer', 'vao', 'tex2D', 'tex3D', 'depthTex', 'dataTexture', 'target', 'ubo', 'createGpuTimer', 'drawFullscreen']) {
    assert.ok(res.names.includes(n), 'missing ' + n);
  }
});

await check('creates a WebGL2 context with caps', () => {
  assert.ok(res.webgl2);
  for (const n of RULE_NAMES) assert.equal(typeof res.caps[n], 'number', n);
  const maxKeys = Object.keys(res.caps).filter((k) => k.startsWith('MAX_'));
  assert.ok(maxKeys.length >= 30, 'every MAX_* value: ' + maxKeys.length);
  assert.ok(Array.isArray(res.caps.MAX_VIEWPORT_DIMS));
  assert.equal(typeof res.caps.renderer, 'string');
  assert.ok(res.caps.precision && res.caps.precision.fragment.highFloat.precision > 0);
  assert.ok(Array.isArray(res.caps.extensions));
  for (const e of ['EXT_disjoint_timer_query_webgl2', 'EXT_color_buffer_float', 'OES_texture_float_linear']) assert.equal(typeof res.caps.has[e], 'boolean', e);
  console.log('     renderer: ' + res.caps.renderer);
  assert.equal(res.quality, 'low', 'SwiftShader picks Low quality');
});

await check('compile error shows the source line', () => {
  assert.ok(res.badErr, 'bad shader threw');
  assert.match(res.badErr, /bad/);
  assert.match(res.badErr, /line 5/);
  assert.ok(res.badErr.includes('o.x = undefinedThing * 2.0;'), res.badErr);
});

await check('programs are cached by source and list uniforms', () => {
  assert.ok(res.cached);
  assert.ok(res.uniforms.includes('uTex'));
});

function checkPixels(r, texData) {
  assert.equal(r.err, 0, 'gl error ' + r.err);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) {
    const i = (y * 16 + x) * 4, t = ((y % 4) * 4 + (x % 4)) * 4;
    for (let c = 0; c < 4; c++) assert.ok(Math.abs(r.a[i + c] - texData[t + c]) <= 1, `o0 at ${x},${y} ch ${c}: ${r.a[i + c]} vs ${texData[t + c]}`);
    const want = [Math.round(0.5 * 255 + x), Math.round(0.25 * 255 + y), 0, 255];
    for (let c = 0; c < 4; c++) assert.ok(Math.abs(r.b[i + c] - want[c]) <= 1, `o1 at ${x},${y} ch ${c}: ${r.b[i + c]} vs ${want[c]}`);
  }
}

await check('renders to an MRT target and reads both attachments back', () => checkPixels(res.first, res.texData));

await check('GPU timer works or is a no-op', () => assert.equal(res.timer, 'object'));

await check('survives WEBGL_lose_context lose and restore with the texture rebuilt', () => {
  assert.ok(res.hasLose);
  assert.equal(res.lostCalls, 1);
  assert.ok(res.isLost);
  assert.ok(res.restored, 'onRestored called');
  checkPixels(res.second, res.texData);
  assert.equal(res.capsAfter, res.caps.MAX_TEXTURE_SIZE);
});

await check('resize uses device pixels, capped DPR 2', () => assert.deepEqual(res.size, [640, 360]));

await check('caps logs every MAX_* value from the rendering research table', () => {
  const capLog = logs.filter((l) => l.includes('[gl]'));
  for (const n of RULE_NAMES) assert.ok(capLog.some((l) => l.includes(n)), 'log line for ' + n);
  console.log('     ' + capLog.filter((l) => l.includes('MAX_')).slice(0, 3).join('\n     '));
});

await check('no page errors', () => {
  assert.deepEqual(errors, []);
});

await browser.close();
console.log(`${passed}/10 gl checks passed`);
