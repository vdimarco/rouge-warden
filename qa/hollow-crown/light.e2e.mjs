// Browser checks for Hollow Crown lighting (package E3) in headless Chromium with SwiftShader.
// Run (site served on 8765): node qa/hollow-crown/light.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS (folder for the mood renders,
//      default games/hollow-crown/log/shots/e3).
// The renderer (E2) is not used: a small stub G-buffer writer lives in this file (served from memory),
// so the light module is tested on its own contract (albedo+emissive, oct normal+material+id, depth).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const PIXELS = process.env.PIXELS || 'high'; // pixel size of the game page (high: the players' default since 2026-12-14; graphics round 2)
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/e3');
const PAGE = SITE + '/hollow-crown/__light_check.html';
const BED = SITE + '/hollow-crown/__light_bed.js';

// ---------------- the stub testbed (runs in the page) ----------------
const BED_SRC = String.raw`
import * as G from '/hollow-crown/engine/gl/index.js';
import { m4 } from '/hollow-crown/engine/core/index.js';
import * as Lt from '/hollow-crown/engine/light/index.js';

const GB_VS = 'layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; uniform mat4 uModel; uniform mat4 uVP; out vec3 vN;' +
  'void main(){ vN = mat3(uModel) * aNor; gl_Position = uVP * uModel * vec4(aPos, 1.0); }';
const GB_FS = Lt.OCT_GLSL + '\nin vec3 vN; uniform vec3 uAlb; uniform float uMat, uEmis, uId;' +
  'layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;' +
  'void main(){ o0 = vec4(uAlb, uEmis); o1 = vec4(octEncode(normalize(vN)), uMat / 255.0, uId / 255.0); }';
const DEPTH_FS = 'void main(){}';

function meshData(gl, pos, nor, idx) {
  const vb = G.vbo(gl, new Float32Array(pos)), nb = G.vbo(gl, new Float32Array(nor));
  const ib = G.ibo(gl, new Uint16Array(idx));
  const va = G.vao(gl, [{ buf: vb, loc: 0, size: 3 }, { buf: nb, loc: 1, size: 3 }], ib);
  return { va, count: idx.length };
}
function plane(gl, x0, z0, x1, z1) {
  return meshData(gl, [x0, 0, z0, x0, 0, z1, x1, 0, z1, x1, 0, z0], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 1, 2, 0, 2, 3]);
}
function box(gl, sx, sy, sz) {
  const pos = [], nor = [], idx = [];
  const faces = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (const n of faces) {
    const u = n[1] !== 0 ? [1, 0, 0] : [0, 1, 0];
    const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const b = pos.length / 3;
    for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      pos.push((n[0] + u[0] * a + v[0] * c) * sx / 2, (n[1] + u[1] * a + v[1] * c) * sy / 2, (n[2] + u[2] * a + v[2] * c) * sz / 2);
      nor.push(...n);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return meshData(gl, pos, nor, idx);
}
function sphere(gl, r, seg = 32) {
  const pos = [], nor = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const th = i / seg * Math.PI;
    for (let j = 0; j <= seg * 2; j++) {
      const ph = j / (seg * 2) * Math.PI * 2;
      const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), -Math.sin(th) * Math.sin(ph)];
      pos.push(n[0] * r, n[1] * r, n[2] * r); nor.push(...n);
    }
  }
  const row = seg * 2 + 1;
  for (let i = 0; i < seg; i++) for (let j = 0; j < seg * 2; j++) {
    const a = i * row + j, b = a + row;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return meshData(gl, pos, nor, idx);
}

export function createBed(canvas, o = {}) {
  const W = o.lowW || 429, H = o.lowH || 242, ppu = o.ppu || 14;
  const ctx = G.createGL(canvas, {});
  const gl = ctx.gl;
  const gb = G.target(gl, { w: W, h: H, color: ['rgba8', 'rgba8'], depth: 24 });
  const gbProg = G.program(gl, GB_VS, GB_FS, { name: 'bed-gbuffer' });
  const dProg = G.program(gl, GB_VS, DEPTH_FS, { name: 'bed-depth' });
  const lighting = Lt.createLighting(gl, null, { quality: o.quality || 'high' });
  const M = { plane: plane(gl, -60, -60, 190, 190), box: box(gl, 1, 1, 1), sphere: sphere(gl, 1, 32) };
  let objects = [];
  const cam = { view: m4.create(), proj: m4.create(), viewProj: m4.create(), shift: [0, 0] };

  function setCamera(x, z) {
    const p = 50 * Math.PI / 180;
    m4.lookAt(cam.view, [x, Math.sin(p) * 80, z + Math.cos(p) * 80], [x, 0, z], [0, 1, 0]);
    // Snap the camera to whole low-res texels in camera space (the renderer does the same, rendering.md 2.2).
    const sx = Math.round(cam.view[12] * ppu), sy = Math.round(cam.view[13] * ppu);
    cam.view[12] = sx / ppu; cam.view[13] = sy / ppu;
    cam.shift = [sx, sy];
    m4.ortho(cam.proj, -W / ppu / 2, W / ppu / 2, -H / ppu / 2, H / ppu / 2, 20, 160);
    m4.mul(cam.viewProj, cam.proj, cam.view);
    return cam;
  }
  setCamera(0, 0);

  function model(ob) {
    const m = m4.create();
    m[0] = ob.s[0]; m[5] = ob.s[1]; m[10] = ob.s[2];
    m[12] = ob.p[0]; m[13] = ob.p[1]; m[14] = ob.p[2];
    return m;
  }
  function drawAll(prog, vp, casters) {
    gl.useProgram(prog.prog);
    gl.uniformMatrix4fv(prog.u.uVP, false, vp);
    for (const ob of objects) {
      if (casters && ob.cast === false) continue;
      gl.uniformMatrix4fv(prog.u.uModel, false, ob.model || (ob.model = model(ob)));
      if (!casters) {
        gl.uniform3fv(prog.u.uAlb, ob.alb); gl.uniform1f(prog.u.uMat, ob.mat || 0);
        gl.uniform1f(prog.u.uEmis, ob.emis || 0); gl.uniform1f(prog.u.uId, ob.id || 0);
      }
      const me = M[ob.mesh];
      me.va.bind();
      gl.drawElements(gl.TRIANGLES, me.count, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
  }

  function render(fog) {
    lighting.shadowPass((lvp) => drawAll(dProg, lvp, true), cam);
    gb.bind();
    gb.clear([0.02, 0.03, 0.08, 0]);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    drawAll(gbProg, cam.viewProj, false);
    gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST);
    return lighting.lightPass(gb, cam, fog || null);
  }
  function readTarget(t, i) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.fb);
    gl.readBuffer(gl.COLOR_ATTACHMENT0 + i);
    const out = new Uint8Array(t.w * t.h * 4);
    gl.readPixels(0, 0, t.w, t.h, gl.RGBA, gl.UNSIGNED_BYTE, out);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    return out;
  }
  // Pixel (bottom-left origin) of a world point.
  function toPixel(x, y, z) {
    const m = cam.viewProj;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    return [(cx * 0.5 + 0.5) * W, (cy * 0.5 + 0.5) * H];
  }
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); };
  return {
    gl, ctx, lighting, cam, gb, W, H, setCamera, toPixel, render,
    setObjects(list) { objects = list.map((ob) => ({ ...ob, model: null })); },
    lit: () => b64(readTarget(lighting.output, 0)),
    ids: () => b64(readTarget(gb, 1)),
    fog: (opt) => Lt.createFogTextures(gl, opt),
    Lt,
  };
}
`;

// ---------------- node side ----------------
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.route(PAGE, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><canvas id="c" width="64" height="32"></canvas>' }));
await page.route(BED, (r) => r.fulfill({ contentType: 'text/javascript', body: BED_SRC }));
await page.goto(PAGE);
await page.evaluate(async (bed) => {
  const { createBed } = await import(bed);
  window.bed = createBed(document.getElementById('c'), { quality: 'high' });
}, BED);

let passed = 0, failed = 0;
const check = async (name, fn) => {
  try { await fn(); passed++; console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
};
const W = 429, H = 242;
const decode = (s) => new Uint8Array(Buffer.from(s, 'base64'));
const px = (img, x, y) => { const i = (y * W + x) * 4; return (img[i] << 16) | (img[i + 1] << 8) | img[i + 2]; };
const idAt = (ids, x, y) => ids[(y * W + x) * 4 + 3];
const hexOf = (c) => '#' + c.toString(16).padStart(6, '0');

// Scene helpers (sent to the page as data).
const PLANE = (alb, mat = 14) => ({ mesh: 'plane', p: [0, 0, 0], s: [1, 1, 1], alb, mat, id: 1, cast: false });
async function frame({ t, objects, lights = [], debug = {}, camera = [0, 0], fog = null, quality }) {
  return page.evaluate(({ t, objects, lights, debug, camera, fog, quality }) => {
    const b = window.bed;
    if (quality) b.lighting.setQuality(quality);
    b.lighting.setDebug(Object.assign({ shadows: true, lights: true, fog: true, clouds: true }, debug));
    b.lighting.setMood(b.lighting.moods.sample(t));
    b.lighting.setTime(t);
    b.lighting.setLights(lights);
    b.setObjects(objects);
    b.setCamera(camera[0], camera[1]);
    b.render(fog ? window.fogTex : null);
    return { lit: b.lit(), ids: b.ids(), stats: { ...b.lighting.stats() }, shift: b.cam.shift, center: b.toPixel(0, 0, 0) };
  }, { t, objects, lights, debug, camera, fog, quality });
}

// Distinct colors walking from (x, y) in direction (dx, dy) until the ambient (last) color.
function ringsAlong(img, x, y, dx, dy, len) {
  const seq = [];
  for (let k = 0; k <= len; k++) {
    const xx = Math.round(x + dx * k), yy = Math.round(y + dy * k);
    if (xx < 0 || yy < 0 || xx >= W || yy >= H * 0.8) break; // the top 18% carries the haze step
    seq.push(px(img, xx, yy));
  }
  const ambient = seq[seq.length - 1];
  const firstAmb = seq.indexOf(ambient);
  const rings = new Set(seq.slice(0, firstAmb));
  return { rings: rings.size, ambient, colors: [...rings].map(hexOf), radiusPx: firstAmb };
}

// 1. Pool rings.
// Floors cap a pool at 3 rings (R0b CR-style 7/8: fewer shades per material); walls keep the light's steps.
await check('pool: one lamp on a flat plane at night gives 3 stepped rings (floors cap steps at 3)', async () => {
  for (const steps of [4, 3]) {
    const r = await frame({ t: 240, objects: [PLANE([0.36, 0.34, 0.4])], lights: [{ x: 0, y: 1.5, z: 0, color: [1, 0.7, 0.28], intensity: 1.2, radius: 6, steps }] });
    const img = decode(r.lit);
    const [cx, cy] = r.center.map(Math.floor);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071]];
    const got = dirs.map(([dx, dy]) => ringsAlong(img, cx, cy, dx, dy, 110));
    console.log(`     steps ${steps}: rings per ray ${got.map((g) => g.rings).join(', ')}; radius px ${got.map((g) => g.radiusPx).join(', ')}; colors ${got[0].colors.join(' ')}`);
    for (const g of got) {
      assert.ok(g.rings >= 3 && g.rings <= 4, `rings ${g.rings}`);
      assert.equal(g.rings, Math.min(steps, 3), 'rings match steps, capped at 3 on floors');
    }
  }
});

// 2. Bands on spheres.
async function sphereShades(mat, alb) {
  const r = await frame({
    t: 60, debug: { clouds: false },
    objects: [PLANE([0.3, 0.5, 0.22], 6), { mesh: 'sphere', p: [0, 3, 0], s: [3, 3, 3], alb, mat, id: 2 }],
  });
  const img = decode(r.lit), ids = decode(r.ids);
  const count = new Map();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (idAt(ids, x, y) === 2) { const c = px(img, x, y); count.set(c, (count.get(c) || 0) + 1); }
  return [...count.entries()].sort((a, b) => b[1] - a[1]);
}
await check('bands: a lit clay sphere shows exactly 3 bands, a metal sphere 4', async () => {
  const clay = await sphereShades(2, [0.75, 0.45, 0.3]);
  const metal = await sphereShades(7, [0.6, 0.62, 0.66]);
  console.log('     clay  ' + clay.map(([c, n]) => `${hexOf(c)}x${n}`).join(' '));
  console.log('     metal ' + metal.map(([c, n]) => `${hexOf(c)}x${n}`).join(' '));
  assert.equal(clay.length, 3, 'clay bands');
  assert.equal(metal.length, 4, 'metal bands');
  // Hue moves between bands: the shadow band is bluer relative to red than the lit band.
  const rgb = (c) => [c >> 16, (c >> 8) & 255, c & 255];
  const byLum = clay.map(([c]) => rgb(c)).sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
  const ratio = (c) => c[2] / Math.max(1, c[0]);
  assert.ok(ratio(byLum[0]) > ratio(byLum[2]), 'shadow band is cooler than the lit band');
});

// 3. Hard cast shadow.
const TOWER = { mesh: 'box', p: [0, 3, 0], s: [2, 6, 2], alb: [0.62, 0.3, 0.22], mat: 1, id: 3 };
function shadowEdges(img, ids, rowsOnly) {
  // Plane colors: lit = most common plane color, shadow = second most common.
  const count = new Map();
  for (let y = 0; y < H * 0.8; y++) for (let x = 0; x < W; x++) if (idAt(ids, x, y) === 1) { const c = px(img, x, y); count.set(c, (count.get(c) || 0) + 1); }
  const top = [...count.entries()].sort((a, b) => b[1] - a[1]);
  const lit = top[0][0], shade = top[1][0];
  const other = top.slice(2).reduce((s, e) => s + e[1], 0);
  let worst = 0, edges = 0;
  const scan = (get, n, m) => {
    for (let a = 0; a < m; a++) {
      const changes = [];
      let prev = -1;
      for (let b = 0; b < n; b++) {
        const v = get(a, b);
        if (v < 0) { prev = -1; continue; }
        if (prev >= 0 && v !== prev) changes.push(b);
        prev = v;
      }
      for (let i = 0; i < changes.length;) {
        let j = i;
        while (j + 1 < changes.length && changes[j + 1] - changes[j] <= 2) j++;
        worst = Math.max(worst, changes[j] - changes[i]);
        edges++;
        i = j + 1;
      }
    }
  };
  const cls = (x, y) => { if (idAt(ids, x, y) !== 1) return -1; const c = px(img, x, y); return c === lit ? 0 : c === shade ? 1 : 2; };
  scan((y, x) => cls(x, y), W, Math.floor(H * 0.8));
  if (!rowsOnly) scan((x, y) => (y < H * 0.8 ? cls(x, y) : -1), H, W);
  return { lit, shade, shadowPx: top[1][1], other, worst, edges };
}
await check('shadow: a cast shadow edge on the plane is hard (at most 1 px of dither)', async () => {
  for (const quality of ['high', 'medium', 'low']) {
    const r = await frame({ t: 60, debug: { clouds: false }, objects: [PLANE([0.3, 0.5, 0.22], 6), TOWER], quality });
    const s = shadowEdges(decode(r.lit), decode(r.ids));
    console.log(`     ${quality}: lit ${hexOf(s.lit)} shadow ${hexOf(s.shade)}, shadow px ${s.shadowPx}, other px ${s.other}, edges ${s.edges}, widest mixed zone ${s.worst} px`);
    assert.ok(s.shadowPx > 150, 'a shadow is cast');
    assert.equal(s.other, 0, 'only the lit and the shadow color on the plane');
    assert.ok(s.worst <= 1, 'mixed zone at most 1 px');
  }
  await frame({ t: 60, objects: [PLANE([0.3, 0.5, 0.22], 6)], quality: 'high' });
});

// 4. 256 lights.
function manyLights(n, seed) {
  let s = seed;
  const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const cols = [[1, 0.7, 0.28], [0.37, 0.95, 0.88], [0.69, 0.48, 1], [1, 0.42, 0.12]];
  return Array.from({ length: n }, (_, i) => ({ x: (r() - 0.5) * 28, y: 0.5 + r(), z: (r() - 0.5) * 20, color: cols[i % 4], intensity: 0.4 + r(), radius: 0.8 + r() * 2.2, steps: 3 + (i & 1), flicker: i % 3 === 0 }));
}
await check('lights: 256 lights on screen render with no tile over 32 (low quality keeps 64)', async () => {
  const lights = manyLights(256, 9);
  const r = await frame({ t: 240, objects: [PLANE([0.3, 0.3, 0.35])], lights });
  console.log(`     high: lights ${r.stats.lights}, max per tile ${r.stats.maxPerTile}, light pass cpu ${r.stats.lightCpuMs.toFixed(2)} ms`);
  assert.equal(r.stats.lights, 256);
  assert.ok(r.stats.maxPerTile <= 32 && r.stats.maxPerTile > 1);
  const img = decode(r.lit);
  const colors = new Set();
  for (let i = 0; i < img.length; i += 4) colors.add((img[i] << 16) | (img[i + 1] << 8) | img[i + 2]);
  assert.ok(colors.size > 20, 'pools drawn');
  const lo = await frame({ t: 240, objects: [PLANE([0.3, 0.3, 0.35])], lights, quality: 'low' });
  console.log(`     low: lights ${lo.stats.lights}, max per tile ${lo.stats.maxPerTile}`);
  assert.equal(lo.stats.lights, 64);
  await frame({ t: 240, objects: [PLANE([0.3, 0.3, 0.35])], lights: [], quality: 'high' });
});

// 4b. 128 test lights through the stressLights hook (the ARCHITECTURE 3.2 fight condition).
await check('lights: stressLights adds 128 lights over the view; light pass time logged against no lights', async () => {
  const r = await frame({ t: 240, objects: [PLANE([0.3, 0.3, 0.35])], lights: [], debug: { stressLights: 128 } });
  console.log(`     stress: lights ${r.stats.lights}, max per tile ${r.stats.maxPerTile}`);
  assert.equal(r.stats.lights, 128);
  assert.ok(r.stats.maxPerTile <= 32 && r.stats.maxPerTile >= 2);
  // Wall time of 8 light passes, each synced by a 1 pixel read (SwiftShader has no GPU timer).
  const ms = await page.evaluate(() => {
    const b = window.bed, gl = b.gl, px = new Uint8Array(4);
    const time = (n) => {
      b.lighting.setDebug({ stressLights: n });
      b.render(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const out = [];
      for (let i = 0; i < 8; i++) {
        const t0 = performance.now();
        b.lighting.lightPass(b.gb, b.cam, null);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        out.push(performance.now() - t0);
      }
      out.sort((a, c) => a - c);
      return out[4];
    };
    const r0 = time(0), r128 = time(128);
    b.lighting.setDebug({ stressLights: 0 });
    return [r0, r128];
  });
  console.log(`     light pass median (render sync): 0 lights ${ms[0].toFixed(2)} ms, 128 lights ${ms[1].toFixed(2)} ms`);
  assert.ok(ms[1] > 0 && Number.isFinite(ms[1]));
  await frame({ t: 240, objects: [PLANE([0.3, 0.3, 0.35])], lights: [], debug: { stressLights: 0 } });
});

// 5. Shadow edges do not move during a slow pan.
await check('pan: shadow edges do not move during a slow camera pan (3 tiles/s, 30 frames)', async () => {
  const objects = [PLANE([0.3, 0.5, 0.22], 6), TOWER, { ...TOWER, p: [5, 2, -3], s: [1.5, 4, 1.5], id: 4 }, { mesh: 'sphere', p: [-5, 1.5, 2], s: [1.5, 1.5, 1.5], alb: [0.3, 0.55, 0.25], mat: 6, id: 5 }];
  let prev = null, bad = 0, compared = 0, moves = 0, shadowPx = 0;
  for (let f = 0; f <= 30; f++) {
    const cx = f * 0.1, cz = f * 0.05; // 3 tiles/s east plus a little south, at 30 frames a second
    const r = await frame({ t: 60, debug: { clouds: false }, objects, camera: [cx, cz] });
    const img = decode(r.lit), ids = decode(r.ids);
    const cur = { img, ids, shift: r.shift };
    if (prev) {
      // Undo the integer shift: the snapped view translation (in texels) is how far world content moved.
      const dx = cur.shift[0] - prev.shift[0], dy = cur.shift[1] - prev.shift[1];
      if (dx || dy) moves++;
      for (let y = 4; y < H * 0.8 - 4; y++) for (let x = 4; x < W - 4; x++) {
        const xp = x - dx, yp = y - dy;
        if (xp < 0 || yp < 0 || xp >= W || yp >= H * 0.8) continue;
        if (idAt(ids, x, y) !== idAt(prev.ids, xp, yp)) continue; // geometry edge sampling, not shadow
        compared++;
        if (px(img, x, y) !== px(prev.img, xp, yp)) bad++;
      }
    }
    if (f === 0) shadowPx = shadowEdges(img, ids, true).shadowPx;
    prev = cur;
  }
  console.log(`     frames 31, frames with a texel move ${moves}, pixels compared ${compared}, changed ${bad}, shadow px ${shadowPx}`);
  assert.ok(moves >= 10, 'the camera moved by whole texels');
  assert.equal(bad, 0, 'no pixel changed after undoing the shift');
});

// 6. Fog of war.
await check('fog: 3 levels (visible, explored, unknown) with an edge of at most 2 px', async () => {
  await page.evaluate(() => {
    const b = window.bed;
    window.fogTex = b.fog({ size: 256, mapW: 128, mapH: 128 });
    for (let i = 0; i < 4; i++) window.fogTex.update([{ x: 64, z: 64, r: 12 }], null, 0.1);
    for (let i = 0; i < 4; i++) window.fogTex.update([{ x: 64, z: 64, r: 5 }], null, 0.1);
  });
  const objects = [{ ...PLANE([0.36, 0.5, 0.3]), p: [64, 0, 64] }];
  const r = await frame({ t: 60, debug: { clouds: false, shadows: false }, objects, camera: [64, 64], fog: true });
  const img = decode(r.lit);
  const [cx, cy] = [Math.floor(W / 2), Math.floor(H / 2)];
  // Plateau colors: runs of at least 6 pixels along rows through the center.
  const runs = new Map();
  let worst = 0, edges = 0;
  for (let y = cy - 30; y <= cy + 30; y++) {
    const seq = [];
    for (let x = 2; x < W - 2; x++) seq.push(px(img, x, y));
    let start = 0;
    for (let i = 1; i <= seq.length; i++) if (i === seq.length || seq[i] !== seq[start]) { if (i - start >= 6) runs.set(seq[start], (runs.get(seq[start]) || 0) + 1); start = i; }
    // Edge zones: spans between two different long runs.
    const longRuns = [];
    start = 0;
    for (let i = 1; i <= seq.length; i++) if (i === seq.length || seq[i] !== seq[start]) { if (i - start >= 6) longRuns.push([start, i - 1, seq[start]]); start = i; }
    for (let k = 1; k < longRuns.length; k++) {
      const gap = longRuns[k][0] - longRuns[k - 1][1] - 1;
      worst = Math.max(worst, gap); edges++;
    }
  }
  const levels = [...runs.keys()];
  console.log(`     levels ${levels.map(hexOf).join(' ')}, edges ${edges}, widest edge ${worst} px`);
  assert.equal(levels.length, 3, '3 fog levels');
  assert.ok(worst <= 2, 'edge at most 2 px');
  const lum = (c) => (c >> 16) + ((c >> 8) & 255) + (c & 255);
  const center = px(img, cx, cy);
  const sorted = levels.slice().sort((a, b) => lum(b) - lum(a));
  assert.equal(sorted[0], center, 'visible is brightest, at the vision center');
});

// 7. Mood renders for the critic.
function testbed() {
  const o = [];
  let id = 10;
  o.push(PLANE([0.32, 0.52, 0.24], 6));
  o.push({ mesh: 'box', p: [0, 0.05, 0], s: [60, 0.1, 3.2], alb: [0.42, 0.38, 0.44], mat: 0, id: id++ });          // lane
  o.push({ mesh: 'box', p: [4, 0.02, 7], s: [40, 0.04, 4], alb: [0.25, 0.55, 0.7], mat: 10, id: id++ });          // river strip
  o.push({ mesh: 'box', p: [-7, 3.5, -4], s: [2.4, 7, 2.4], alb: [0.62, 0.3, 0.22], mat: 1, id: id++ });          // watch tower
  o.push({ mesh: 'box', p: [-7, 7.4, -4], s: [1.6, 0.8, 1.6], alb: [1, 0.75, 0.35], mat: 9, emis: 0.9, id: id++ }); // tower lamp
  o.push({ mesh: 'box', p: [6, 1.6, -5], s: [2.8, 3.2, 2.8], alb: [0.45, 0.43, 0.42], mat: 0, id: id++ });       // ruin
  o.push({ mesh: 'sphere', p: [9, 2.2, -4], s: [1.6, 2.2, 1.6], alb: [0.62, 0.64, 0.7], mat: 7, id: id++ });      // metal urn
  for (const [x, z, k] of [[-12, -6, 2.4], [-14, -1, 1.8], [12, 3, 2.2], [14, -6, 2.6], [-3, -8, 2], [3, 4, 1.6]]) {
    o.push({ mesh: 'box', p: [x, 0.8, z], s: [0.4, 1.6, 0.4], alb: [0.35, 0.24, 0.16], mat: 3, id: id++ });
    o.push({ mesh: 'sphere', p: [x, 1.6 + k, z], s: [k * 0.8, k, k * 0.8], alb: [0.2, 0.42, 0.22], mat: 6, id: id++ });
  }
  const lights = [];
  for (const x of [-10, -5, 0, 5, 10]) for (const z of [-2.2, 2.2]) {
    o.push({ mesh: 'box', p: [x, 0.7, z], s: [0.25, 1.4, 0.25], alb: [0.22, 0.2, 0.24], mat: 7, id: id++ });
    o.push({ mesh: 'box', p: [x, 1.5, z], s: [0.35, 0.3, 0.35], alb: [1, 0.82, 0.48], mat: 9, emis: 1, id: id++, cast: false });
    lights.push({ x, y: 1.5, z, color: [1, 0.7, 0.28], intensity: 1.1, radius: 3.2, steps: 4, flicker: true });
  }
  o.push({ mesh: 'box', p: [8, 1.2, 1], s: [0.7, 1.6, 0.7], alb: [0.37, 0.95, 0.88], mat: 9, emis: 0.8, id: id++, cast: false }); // crystal
  lights.push({ x: 8, y: 1.2, z: 1, color: [0.37, 0.95, 0.88], intensity: 1.2, radius: 4.5, steps: 4, pulse: true });
  lights.push({ x: -7, y: 7.4, z: -4, color: [1, 0.7, 0.28], intensity: 1, radius: 5, steps: 3, flicker: true });
  return { objects: o, lights };
}
await check('moods: day, dusk and night renders saved next to mood-2-day, mood-3-dusk, mood-4-night', async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const { objects, lights } = testbed();
  const saved = [];
  for (const [name, t, ref] of [['day', 60, 'mood-2-day.webp'], ['dusk', 165, 'mood-3-dusk.webp'], ['night', 240, 'mood-4-night.webp']]) {
    const lit = name === 'day' ? [] : lights; // torches switch on at dusk
    const r = await frame({ t, objects, lights: lit, camera: [0, -1] });
    const refUrl = 'data:image/webp;base64,' + fs.readFileSync(path.join(ROOT, 'games/hollow-crown/refs/locked/places', ref)).toString('base64');
    const png = await page.evaluate(async ({ lit, refUrl, W, H }) => {
      const raw = Uint8Array.from(atob(lit), (c) => c.charCodeAt(0));
      const src = document.createElement('canvas'); src.width = W; src.height = H;
      const id = new ImageData(W, H);
      for (let y = 0; y < H; y++) id.data.set(raw.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); // flip to top-down
      src.getContext('2d').putImageData(id, 0, 0);
      const img = new Image(); img.src = refUrl; await img.decode();
      const S = 3, out = document.createElement('canvas');
      const rw = Math.round(img.width * (H * S) / img.height);
      out.width = W * S + 8 + rw; out.height = H * S;
      const g = out.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.fillStyle = '#000'; g.fillRect(0, 0, out.width, out.height);
      g.drawImage(src, 0, 0, W * S, H * S);
      g.imageSmoothingEnabled = true;
      g.drawImage(img, W * S + 8, 0, rw, H * S);
      return out.toDataURL('image/jpeg', 0.9).split(',')[1];
    }, { lit: r.lit, refUrl, W, H });
    // JPEG keeps each file well under the 1.5 MB repo limit (R0a CR-code 3); the old PNGs are removed.
    const file = path.join(SHOTS, `e3-${name}-vs-${ref.replace('.webp', '')}.jpg`);
    fs.rmSync(file.replace(/\.jpg$/, '.png'), { force: true });
    fs.writeFileSync(file, Buffer.from(png, 'base64'));
    const bytes = fs.statSync(file).size;
    assert.ok(bytes < 1572864, `${path.basename(file)} is ${bytes} B, over 1.5 MB`);
    saved.push(`${path.relative(ROOT, file)} (${(bytes / 1024).toFixed(0)} KB)`);
  }
  console.log('     saved ' + saved.join(', '));
  assert.equal(saved.length, 3);
});

// 8. Pool rings on the real lane-dusk scene (R0a CR-style 3): rays from each lamp's ground point, ground
// pixels only (object id 1), outline pixels skipped, colors counted in runs of 2 px or more until the frame
// matches the lights-off frame for 4 px. Same method as the critic. Lamp spots follow game/view/scenes.js
// (lampsAlong: step 6, 2.15 tiles off the lane line, none on the river).
await check('pool on the real scene: lamp rays in lane-dusk show 3 or 4 shades (dusk and night)', async () => {
  const gp = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  gp.on('pageerror', (e) => errors.push('game: ' + e.message));
  await gp.goto(SITE + '/hollow-crown/?test&pixels=' + PIXELS);
  await gp.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await gp.evaluate(async () => { await window.__hc.ready; });
  for (const mood of ['dusk', 'night']) {
    const g = await gp.evaluate((mood) => {
      const hc = window.__hc;
      hc.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null });
      hc.scene('lane-dusk'); hc.setQuality('high'); hc.setMood(mood); hc.step(45);
      const arr = (r) => Array.from(r.data);
      const fin = hc.readLowRes(), nor = hc.readPass('normal'), edg = hc.readPass('edges');
      hc.debug({ lights: false }); hc.render();
      const off = hc.readLowRes();
      hc.debug({ lights: true }); hc.render();
      const lamps = [];
      const a = [40, 88], b = [88, 40], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
      const riv = (x, z) => { const t = Math.max(0, Math.min(1, ((x - 40) * 48 + (z - 40) * 48) / (2 * 48 * 48))); return Math.hypot(x - 40 - 48 * t, z - 40 - 48 * t); };
      for (let t = 3; t < len; t += 6) for (const s of [-1, 1]) {
        const x = a[0] + ux * t - uz * 2.15 * s, z = a[1] + uz * t + ux * 2.15 * s;
        if (riv(x, z) < 3.5 && Math.hypot(x - 64, z - 64) > 3.2) continue;
        lamps.push(hc.project(x, 0, z));
      }
      return { w: fin.w, h: fin.h, fin: arr(fin), off: arr(off), nor: arr(nor), edg: arr(edg), lamps, detail: hc.cameraInfo().detail || 1 };
    }, mood);
    const { w, h } = g;
    // Graphics round 2: the ray reach, the frame margin and the run lengths were set in fine texels (D 2 at
    // 1280x720). They now scale with the detail D, so a ray covers the same ground (35 base texels) at every
    // pixel size; on 'high' (D 2.25) the 70-texel ray stopped short of the outer rings.
    const f = g.detail / 2, K = Math.round(70 * f), MARG = Math.round(25 * f), RUN = Math.max(2, Math.round(2 * f)), SAME = Math.max(4, Math.round(4 * f)), LIT = Math.round(6 * f);
    const at = (buf, x, y, c) => buf[((h - 1 - y) * w + x) * 4 + c];       // y from the top
    const col = (buf, x, y) => (at(buf, x, y, 0) << 16) | (at(buf, x, y, 1) << 8) | at(buf, x, y, 2);
    const shades = [];
    for (const [sx, sy] of g.lamps) {
      if (!(sx > MARG && sx < w - MARG && sy > MARG && sy < h - MARG)) continue;
      for (let ang = 0; ang < 360; ang += 30) {
        const du = Math.cos(ang * Math.PI / 180), dv = Math.sin(ang * Math.PI / 180);
        const seq = [];
        let same = 0, lit = 0;
        for (let k = 3; k < K; k++) {
          const x = Math.round(sx + du * k), y = Math.round(sy + dv * k);
          if (x < 0 || y < 0 || x >= w || y >= h) break;
          if (at(g.nor, x, y, 3) !== 1 || at(g.edg, x, y, 0) > 0) { seq.push(null); continue; }
          const c = col(g.fin, x, y), unlit = c === col(g.off, x, y);
          same = unlit ? same + 1 : 0;
          if (same >= SAME) break;
          seq.push(unlit ? null : c);
          if (!unlit) lit++;
        }
        if (lit < LIT) continue;
        const runs = new Set();
        for (let i = 0; i < seq.length;) { let j = i; while (j < seq.length && seq[j] === seq[i]) j++; if (seq[i] !== null && j - i >= RUN) runs.add(seq[i]); i = j; }
        shades.push(runs.size);
      }
    }
    shades.sort((p, q) => p - q);
    const good = shades.filter((n) => n >= 3 && n <= 4).length / shades.length;
    const median = shades[Math.floor(shades.length / 2)];
    const hist = {}; for (const n of shades) hist[n] = (hist[n] || 0) + 1;
    console.log(`     ${mood}: rays ${shades.length}, 3 or 4 shades ${(good * 100).toFixed(0)}%, median ${median}, shades per ray ${JSON.stringify(hist)}`);
    assert.ok(shades.length >= 30, 'enough lamp rays on screen');
    assert.ok(median >= 3 && median <= 4, 'median ray has 3 or 4 shades');
    // R0a level kept as a guard: the count also depends on E2's composite (pool map, light ramp), which
    // changes in the same round. R0b measured 55 to 71% with the full renderer; the 90% target is not met.
    assert.ok(good >= 0.45, 'at least 45% of rays have 3 or 4 shades');
  }
  await gp.close();
});

// 9. Shades per material on the real scene (R0b CR-style 8). A shade counts when it covers at least 3%
// of the object's non-outline pixels. The bridge (object id 2) has 3 paving tones and the ring (id 3)
// has 5, so the count mixes albedo tones, pool rings, the sun shadow and the composite's dither.
// Measured in R0b with the full renderer: bridge 8 to 9 / 7 to 8, ring 6 / 5 to 6 (dusk / night); the
// R0a light code gave bridge 10 / 8. The bound is the R0a level, 10, as a regression guard, because E2's
// composite changes the count too. The critic's target (3 bands per material) is not met.
await check('bands on the real scene: bridge and ring show at most 10 shades each (dusk, night)', async () => {
  const gp = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  gp.on('pageerror', (e) => errors.push('game: ' + e.message));
  await gp.goto(SITE + '/hollow-crown/?test&pixels=' + PIXELS);
  await gp.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await gp.evaluate(async () => { await window.__hc.ready; });
  const res = [];
  for (const mood of ['dusk', 'night']) {
    const g = await gp.evaluate((mood) => {
      const hc = window.__hc;
      hc.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null });
      hc.scene('lane-dusk'); hc.setQuality('high'); hc.setMood(mood); hc.step(45);
      const arr = (r) => Array.from(r.data);
      const fin = hc.readLowRes(), nor = hc.readPass('normal'), edg = hc.readPass('edges');
      hc.debug({ lights: false }); hc.render();
      const off = hc.readLowRes();
      hc.debug({ lights: true }); hc.render();
      return { w: fin.w, h: fin.h, fin: arr(fin), off: arr(off), nor: arr(nor), edg: arr(edg) };
    }, mood);
    const n = g.w * g.h;
    const shades = (buf, id) => {
      const m = new Map(); let tot = 0;
      for (let i = 0; i < n; i++) {
        if (g.nor[i * 4 + 3] !== id || g.edg[i * 4] || g.edg[i * 4 + 1] || g.edg[i * 4 + 2] || g.edg[i * 4 + 3]) continue;
        const c = (buf[i * 4] << 16) | (buf[i * 4 + 1] << 8) | buf[i * 4 + 2];
        m.set(c, (m.get(c) || 0) + 1); tot++;
      }
      return { n: [...m.values()].filter((v) => v >= 0.03 * tot).length, px: tot };
    };
    for (const [name, id] of [['bridge', 2], ['ring', 3]]) {
      const on = shades(g.fin, id), off = shades(g.off, id);
      console.log(`     ${mood} ${name}: ${on.n} shades lit, ${off.n} with lights off (${on.px} px)`);
      res.push({ mood, name, on, off });
    }
  }
  await gp.close();
  for (const { mood, name, on, off } of res) {
    assert.ok(on.px >= 30, `${mood} ${name} on screen`);
    assert.ok(on.n <= 10, `${mood} ${name}: at most 10 shades (${on.n})`);
  }
});

// 10. Night in a live match (R2 CR-game 3). Match with bots, seed 3, Low, 1280x720. After 30 s the
// clock is set to night (4:00) and the camera is put on 4 fixed spots on the Emberhold half (lane,
// river and base; fog of war on), so the frames do not follow the bots. Per spot, on the world frame
// (low res, 1-texel margin left out): the share of near black pixels (luma under 40) and of bright
// ones (over 100, the lamp pools). Gate: the mean near black share is at most NIGHT_DARK_MAX and the
// pools keep at least 1% bright pixels. The CR-game target is 55%, but the locked mood-4-night is 91%
// near black, and a brighter night drops places.e2e palette fit under 90% (mossvault, mood-night):
// the 55% target waits on a lead decision. Until then the gate stops the night from going back.
const NIGHT_DARK_MAX = 75, NIGHT_DARK_TARGET = 55;
await check('night in a live match: mean near black share at most 75% on 4 fixed spots (target 55%), lamp pools still bright', async () => {
  const gp = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  gp.on('pageerror', (e) => errors.push('game: ' + e.message));
  await gp.goto(SITE + '/hollow-crown/?test&quality=low&seed=3&pixels=' + PIXELS);
  await gp.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await gp.evaluate(async () => { await window.__hc.ready; });
  await gp.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'sela', bot: true, lock: false, seed: 3 }));
  const rows = await gp.evaluate(() => {
    const hc = window.__hc;
    hc.step(900);
    hc.command({ type: 'center', on: false });
    hc.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null });
    hc.setMood('night'); hc.step(150);
    const out = [];
    for (const [x, z] of [[64, 64], [40, 88], [52, 76], [30, 98]]) {
      hc.camera(x, z); hc.step(1); hc.render();
      const st = hc.state(), f = hc.readLowRes(), d = f.data;
      let n = 0, lo = 0, hi = 0;
      for (let y = 1; y < f.h - 1; y++) for (let x2 = 1; x2 < f.w - 1; x2++) {
        const i = (y * f.w + x2) * 4, l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        n++; if (l < 40) lo++; if (l > 100) hi++;
      }
      const md = st.mood;
      out.push({ at: [x, z], t: Math.round(st.time), mood: typeof md === 'string' ? md : md && md.name, under40: 100 * lo / n, over100: 100 * hi / n });
    }
    return out;
  });
  await gp.close();
  const mean = rows.reduce((a, r) => a + r.under40, 0) / rows.length;
  for (const r of rows) console.log(`     ${r.at.join(',')} at ${r.t} s ${r.mood}: luma under 40 ${r.under40.toFixed(1)}%, over 100 ${r.over100.toFixed(1)}%`);
  console.log(`     mean near black ${mean.toFixed(1)}% (gate ${NIGHT_DARK_MAX}, target ${NIGHT_DARK_TARGET}: ${mean <= NIGHT_DARK_TARGET ? 'met' : 'not met'})`);
  for (const r of rows) {
    assert.equal(r.mood, 'night', `${r.at} is night`);
    assert.ok(r.over100 >= 1, `${r.at}: lamp pools ${r.over100.toFixed(1)}% over luma 100 (at least 1)`);
  }
  assert.ok(mean <= NIGHT_DARK_MAX, `mean near black ${mean.toFixed(1)}% (at most ${NIGHT_DARK_MAX})`);
});

await check('no page errors', async () => {
  assert.deepEqual(errors, []);
});

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
