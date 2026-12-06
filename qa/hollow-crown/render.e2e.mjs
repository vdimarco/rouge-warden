// Renderer checks for Hollow Crown (package E2) in headless Chromium with SwiftShader.
// Run (site served on 8765): node qa/hollow-crown/render.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS=<dir> saves the canvas and pass views as PNG.
// Testbed: ground, a river trough with a water plane, two stone boxes, a lathe tower, two sphere
// units (unit outline flag) and a lamp (emissive head + point light), at night.
// Checks: outline pixels sit on the near side only and are never lighter than both neighbours;
// unit-flag objects have a dark border on 100% of silhouette pixels; with the palette on, 100% of
// low-res pixels are palette colors (and at most 48 colors); glow halo at most 2 px; water shows at
// least 3 depth bands and a foam line; debug toggles and pass views work; context loss and restore.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// The testbed module (served to the page by a route; stands in for engine/mesh, which is E4's).
export const TESTBED = String.raw`
import * as R from '/hollow-crown/engine/render/index.js';
const hx = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function builder() {
  const P = [], N = [], C = [], A = [];
  const tri = (a, b, c, col, mat, out, emis = 0) => {
    let u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) { const t = b; b = c; c = t; n = n.map((x) => -x); }
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    const rgb = hx(col);
    for (const p of [a, b, c]) { P.push(p[0], p[1], p[2]); N.push(n[0] / l, n[1] / l, n[2] / l); C.push(rgb[0], rgb[1], rgb[2], Math.round(255 * (1 - emis))); A.push(mat, 0, 0, 0); }
  };
  const quad = (a, b, c, d, col, mat, out, emis) => { tri(a, b, c, col, mat, out, emis); tri(a, c, d, col, mat, out, emis); };
  const mesh = () => ({ positions: new Float32Array(P), normals: new Float32Array(N), colors: new Uint8Array(C), attrs: new Uint8Array(A) });
  return { tri, quad, mesh };
}
// Box with its base centred at the origin.
function box(w, h, d, top, side, mat, emis = 0) {
  const b = builder(), x = w / 2, z = d / 2;
  const v = (i, j, k) => [i ? x : -x, j ? h : 0, k ? z : -z];
  b.quad(v(0, 1, 0), v(1, 1, 0), v(1, 1, 1), v(0, 1, 1), top, mat, [0, 1, 0], emis);
  b.quad(v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1), side, mat, [0, -1, 0], emis);
  b.quad(v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1), side, mat, [0, 0, 1], emis);
  b.quad(v(0, 0, 0), v(1, 0, 0), v(1, 1, 0), v(0, 1, 0), side, mat, [0, 0, -1], emis);
  b.quad(v(1, 0, 0), v(1, 0, 1), v(1, 1, 1), v(1, 1, 0), side, mat, [1, 0, 0], emis);
  b.quad(v(0, 0, 0), v(0, 0, 1), v(0, 1, 1), v(0, 1, 0), side, mat, [-1, 0, 0], emis);
  return b.mesh();
}
// Lathe around +Y from a profile [[r, y], ...] (bottom to top), flat shaded.
function lathe(profile, seg, cols, mat) {
  const b = builder();
  for (let i = 0; i + 1 < profile.length; i++) {
    const [r0, y0] = profile[i], [r1, y1] = profile[i + 1];
    const n2 = [y1 - y0, -(r1 - r0)];
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI * 2, a1 = ((s + 1) / seg) * Math.PI * 2, am = (a0 + a1) / 2;
      const out = [n2[0] * Math.cos(am), n2[1], n2[0] * Math.sin(am)];
      const p = (r, y, a) => [r * Math.cos(a), y, r * Math.sin(a)];
      b.quad(p(r0, y0, a0), p(r0, y0, a1), p(r1, y1, a1), p(r1, y1, a0), cols[i % cols.length], mat, out);
    }
  }
  return b.mesh();
}
function sphere(r, lat, lon, col, mat) {
  const b = builder();
  const p = (i, j) => { const t = (i / lat) * Math.PI, f = (j / lon) * Math.PI * 2; return [r * Math.sin(t) * Math.cos(f), r * Math.cos(t), r * Math.sin(t) * Math.sin(f)]; };
  for (let i = 0; i < lat; i++) for (let j = 0; j < lon; j++) {
    const a = p(i, j), bb = p(i + 1, j), c = p(i + 1, j + 1), d = p(i, j + 1);
    const m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2];
    if (i > 0) b.tri(a, bb, c, col, mat, m);
    if (i < lat - 1) b.tri(a, c, d, col, mat, m);
  }
  return b.mesh();
}
// Ground with a river trough along z: x in [66, 70], bed at y = -2 in the middle.
function ground() {
  const b = builder(), G = '#406d48', bed = '#5d605c';
  b.quad([40, 0, 40], [66, 0, 40], [66, 0, 90], [40, 0, 90], G, 14, [0, 1, 0]);
  b.quad([70, 0, 40], [92, 0, 40], [92, 0, 90], [70, 0, 90], G, 14, [0, 1, 0]);
  b.quad([66, 0, 40], [68, -2, 40], [68, -2, 90], [66, 0, 90], bed, 0, [1, 1, 0]);
  b.quad([68, -2, 40], [70, 0, 40], [70, 0, 90], [68, -2, 90], bed, 0, [-1, 1, 0]);
  return b.mesh();
}
function waterPlane() {
  const b = builder();
  b.quad([65.5, -0.15, 40], [70.5, -0.15, 40], [70.5, -0.15, 90], [65.5, -0.15, 90], '#2f6a8a', 10, [0, 1, 0]);
  return b.mesh();
}
const T = (x, y, z, s = 1) => new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, y, z, 1]);

export function createTestbed(canvas, opts = {}) {
  const r = R.createRenderer(canvas, { test: true, quality: opts.quality || 'high' });
  const m = {
    ground: r.uploadMesh(ground()), water: r.uploadMesh(waterPlane()),
    stone: r.uploadMesh(box(2, 1.5, 2, '#979779', '#5d605c', 0)),
    pillar: r.uploadMesh(box(1, 3, 1, '#c8703f', '#9c4a2f', 1)),
    tower: r.uploadMesh(lathe([[1.2, 0], [1.1, 4], [1.5, 4.2], [0.05, 6.2]], 10, ['#9c4a2f', '#9c4a2f', '#5a2e22'], 1)),
    unit: r.uploadMesh(sphere(0.6, 6, 10, '#c8703f', 2)),
    post: r.uploadMesh(box(0.16, 1.2, 0.16, '#48464c', '#352f41', 7)),
    head: r.uploadMesh(box(0.4, 0.4, 0.4, '#ffd27a', '#ffd27a', 8, 0.9)),
  };
  const dl = r.createDrawList();
  const cam = r.createCamera({ pitchDeg: 50, pxPerTile: 14 });
  const NIGHT = { sunDir: [-0.54, 0.64, 0.54], keyColor: '#9fb8ff', keyIntensity: 0.35, sky: '#1c2546', ground: '#151a24', shadowTint: '#0b0d1c', haze: '#1a2238', isNight: true };
  r.setMood(opts.mood || NIGHT);
  r.setPalette([R.DEFAULT_PALETTE]);
  const tb = {
    r, R, cam, ids: { units: [200, 201], ground: 1 },
    target: [63.5, 64.5],
    render(t = 0) {
      dl.clear();
      dl.mesh(m.ground, null, { id: 1 });
      dl.mesh(m.stone, T(58, 0, 62), { id: 10 });
      dl.mesh(m.pillar, T(61.5, 0, 69), { id: 11 });
      dl.mesh(m.tower, T(56, 0, 68), { id: 12 });
      dl.mesh(m.unit, T(62.3, 0.6, 65), { id: 200, outline: 'unit' });
      dl.mesh(m.unit, T(63.4, 0.6, 66.2), { id: 201, outline: 'unit' });
      dl.mesh(m.post, T(60, 0, 64), { id: 13 });
      dl.mesh(m.head, T(60, 1.2, 64), { id: 13 });
      dl.water(m.water, null, { id: 30 });
      cam.setTarget(tb.target[0], tb.target[1], 0);
      r.beginFrame(cam, 1, t);
      r.submit(dl);
      r.addLights([{ x: 60, y: 1.4, z: 64, color: '#ffb347', intensity: 1.4, radius: 4.5, steps: 4 }, { x: 68, y: 0.6, z: 61, color: '#5ff2e0', intensity: 1, radius: 3, steps: 3 }]);
      return r.endFrame();
    },
  };
  return tb;
}
`;

const require = createRequire(import.meta.url);
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
export const BROWSER_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

// Open a page with the testbed module routed in. -> { browser, page, errors }
export async function openTestbed(viewport) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: BROWSER_ARGS });
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const PAGE = SITE + '/hollow-crown/__render_check.html';
  await page.route(PAGE, (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#000}canvas{display:block;width:${viewport.width}px;height:${viewport.height}px}</style><canvas id="c"></canvas>` }));
  await page.route(SITE + '/hollow-crown/__render_testbed.js', (r) => r.fulfill({ contentType: 'text/javascript', body: TESTBED }));
  await page.goto(PAGE);
  return { browser, page, errors };
}

async function main() {
  const { browser, page, errors } = await openTestbed({ width: 1280, height: 720 });
  let passed = 0, failed = 0;
  const check = async (name, fn) => {
    try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
    catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
  };

  const info = await page.evaluate(async () => {
    const { createTestbed } = await import('/hollow-crown/__render_testbed.js');
    const tb = createTestbed(document.getElementById('c'));
    window.tb = tb;
    const st = tb.render(0);
    return { size: tb.r.size, stats: { draws: st.draws, tris: st.tris, lights: st.lights }, quality: tb.r.quality, renderer: tb.r.caps.renderer };
  });
  console.log(`     ${info.renderer}; low ${info.size.low.join('x')} scale ${info.size.scale}; quality ${info.quality}; draws ${info.stats.draws}, tris ${info.stats.tris}`);

  // In-page helpers for the image checks.
  await page.evaluate(() => {
    const tb = window.tb, r = tb.r;
    const [W, H] = r.size.low;
    const lum = (a, i) => 0.299 * a[i * 4] + 0.587 * a[i * 4 + 1] + 0.114 * a[i * 4 + 2];
    const depth = () => { const d = r.readPass('depth'), out = new Float64Array(W * H); for (let i = 0; i < W * H; i++) out[i] = (d[i * 4] * 65536 + d[i * 4 + 1] * 256 + d[i * 4 + 2]) / 16777215; return out; };
    const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    window.H = { W, H, lum, depth, N4,
      frame(flags) { r.setDebug(flags); tb.render(0); return { fin: r.readLowRes(), edges: r.readPass('edges') }; },
    };
  });

  await check('outline pixels exist on the near side only and are never lighter than both neighbours', async () => {
    const res = await page.evaluate(() => {
      const { W, H: Hh, lum, depth, N4 } = window.H;
      const out = {};
      for (const pal of [false, true]) {
        const { fin, edges } = window.H.frame({ palette: pal, outlines: true, glow: true, pass: null });
        const D = depth();
        let n = 0, notNear = 0, lighter = 0;
        for (let y = 1; y < Hh - 1; y++) for (let x = 1; x < W - 1; x++) {
          const i = y * W + x;
          if (edges[i * 4] < 200) continue; // world outline only (unit outlines checked below)
          n++;
          let near = false, ok = false;
          for (const [dx, dy] of N4) {
            const j = (y + dy) * W + x + dx, o = (y - dy) * W + x - dx;
            if (D[j] > D[i]) {
              near = true;
              if (lum(fin, i) <= Math.max(lum(fin, j), lum(fin, o)) + 0.5) ok = true;
            }
          }
          if (!near) notNear++;
          else if (!ok) lighter++;
        }
        out[pal ? 'paletteOn' : 'paletteOff'] = { n, notNear, lighter };
      }
      return out;
    });
    for (const k of ['paletteOff', 'paletteOn']) {
      assert.ok(res[k].n > 50, `${k}: only ${res[k].n} outline pixels`);
      assert.equal(res[k].notNear, 0, `${k}: ${res[k].notNear} outline pixels not on the near side`);
      assert.equal(res[k].lighter, 0, `${k}: ${res[k].lighter} outline pixels lighter than both neighbours`);
    }
    return `world outline pixels: ${res.paletteOff.n} (palette off), ${res.paletteOn.n} (on); all near side, none lighter`;
  });

  await check('unit-flag objects have a dark border on 100% of silhouette pixels', async () => {
    const res = await page.evaluate(() => {
      const { W, H: Hh, lum, N4 } = window.H, r = window.tb.r;
      const off = window.H.frame({ palette: false, outlines: false, glow: true, pass: null }).fin;
      const { fin, edges } = window.H.frame({ palette: false, outlines: true });
      const nm = r.readPass('id');
      const res = { sil: 0, bordered: 0, dark: 0, maxLum: 0, unitPixels: 0 };
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, id = nm[i * 4 + 3];
        if (id !== 200 && id !== 201) continue;
        res.unitPixels++;
        let sil = x === 0 || y === 0 || x === W - 1 || y === Hh - 1;
        for (const [dx, dy] of N4) { const j = (y + dy) * W + x + dx; if (!sil && nm[j * 4 + 3] !== id) sil = true; }
        if (!sil) continue;
        res.sil++;
        if (edges[i * 4] > 100 && edges[i * 4] < 160) res.bordered++;
        const L = lum(fin, i);
        res.maxLum = Math.max(res.maxLum, L);
        if (L <= 40 && L <= lum(off, i)) res.dark++;
      }
      return res;
    });
    assert.ok(res.sil > 20, `only ${res.sil} silhouette pixels`);
    assert.equal(res.bordered, res.sil, `unit outline flag on ${res.bordered}/${res.sil}`);
    assert.equal(res.dark, res.sil, `dark on ${res.dark}/${res.sil} (max luma ${res.maxLum.toFixed(1)})`);
    return `${res.sil} silhouette pixels of ${res.unitPixels} unit pixels, all outlined, max luma ${res.maxLum.toFixed(1)}/255`;
  });

  await check('with the palette on, 100% of low-res pixels are palette colors (at most 48 colors)', async () => {
    const res = await page.evaluate(() => {
      const { W, H: Hh } = window.H;
      const pal = new Set(window.tb.R.DEFAULT_PALETTE.map((h) => parseInt(h.slice(1), 16)));
      const { fin } = window.H.frame({ palette: true, outlines: true, glow: true, dither: true, pass: null });
      let bad = 0; const used = new Set();
      for (let i = 0; i < W * Hh; i++) { const v = (fin[i * 4] << 16) | (fin[i * 4 + 1] << 8) | fin[i * 4 + 2]; used.add(v); if (!pal.has(v)) bad++; }
      const raw = window.H.frame({ palette: false }).fin, rawSet = new Set();
      for (let i = 0; i < W * Hh; i++) rawSet.add((raw[i * 4] << 16) | (raw[i * 4 + 1] << 8) | raw[i * 4 + 2]);
      return { bad, total: W * Hh, used: used.size, palette: pal.size, rawColors: rawSet.size };
    });
    assert.equal(res.bad, 0, `${res.bad}/${res.total} pixels off the palette`);
    assert.ok(res.used <= 48, `${res.used} colors`);
    assert.ok(res.rawColors > res.used, 'palette off should show more colors');
    return `${res.total} pixels all in the ${res.palette}-color palette; ${res.used} colors used (palette off: ${res.rawColors})`;
  });

  await check('glow halo is at most 2 px and stepped', async () => {
    const res = await page.evaluate(() => {
      const { W, H: Hh } = window.H, r = window.tb.r;
      const off = window.H.frame({ palette: false, outlines: true, glow: false }).fin;
      const on = window.H.frame({ palette: false, outlines: true, glow: true }).fin;
      const alb = r.readPass('albedo');
      const em = [];
      for (let i = 0; i < W * Hh; i++) if (alb[i * 4 + 3] > 0) em.push(i);
      const emSet = new Uint8Array(W * Hh); for (const i of em) emSet[i] = 1;
      let halo = 0, far = 0, maxD = 0;
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (on[i * 4] === off[i * 4] && on[i * 4 + 1] === off[i * 4 + 1] && on[i * 4 + 2] === off[i * 4 + 2]) continue;
        if (emSet[i]) continue;
        halo++;
        let d = 99;
        for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < W && yy < Hh && emSet[yy * W + xx]) d = Math.min(d, Math.max(Math.abs(dx), Math.abs(dy)));
        }
        maxD = Math.max(maxD, d);
        if (d > 2) far++;
      }
      return { emissive: em.length, halo, far, maxD };
    });
    assert.ok(res.emissive > 0, 'no emissive pixels');
    assert.ok(res.halo > 0, 'no halo at all');
    assert.equal(res.far, 0, `${res.far} halo pixels farther than 2 px (max ${res.maxD})`);
    return `${res.emissive} emissive pixels, ${res.halo} halo pixels, farthest ${res.maxD} px`;
  });

  await check('water shows at least 3 depth bands and a foam line', async () => {
    const res = await page.evaluate(() => {
      const { W, H: Hh, N4 } = window.H, r = window.tb.r;
      window.H.frame({ palette: true, outlines: true, glow: true });
      const w = r.readPass('water');
      const bands = new Map(); let water = 0, foam = 0, foamOnShore = 0;
      for (let y = 1; y < Hh - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (!w[i * 4 + 3]) continue;
        water++;
        bands.set(w[i * 4], (bands.get(w[i * 4]) || 0) + 1);
        if (w[i * 4 + 1] > 0) {
          foam++;
          let shore = false;
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (!w[((y + dy) * W + x + dx) * 4 + 3]) shore = true;
          if (shore) foamOnShore++;
        }
      }
      // Foam thickness: along each row, runs of foam pixels.
      let maxRun = 0;
      for (let y = 0; y < Hh; y++) { let run = 0; for (let x = 0; x < W; x++) { const i = y * W + x; if (w[i * 4 + 1] > 0) { run++; maxRun = Math.max(maxRun, run); } else run = 0; } }
      return { water, foam, foamOnShore, bands: [...bands.entries()].sort((a, b) => a[0] - b[0]), maxRun };
    });
    assert.ok(res.water > 500, `only ${res.water} water pixels`);
    assert.ok(res.bands.filter((b) => b[1] > 20).length >= 3, 'bands: ' + JSON.stringify(res.bands));
    assert.ok(res.foam > 20, `foam pixels ${res.foam}`);
    assert.equal(res.foamOnShore, res.foam, 'foam away from the shore');
    assert.ok(res.maxRun <= 3, `foam run ${res.maxRun} px wide`);
    return `${res.water} water pixels; bands ${res.bands.map((b) => Math.round(b[0] / 85) + ':' + b[1]).join(' ')}; foam ${res.foam} px, widest run ${res.maxRun}`;
  });

  await check('debug toggles (palette, outlines, glow, pass views) work through setDebug', async () => {
    const res = await page.evaluate(() => {
      const { W, H: Hh } = window.H, r = window.tb.r;
      const count = (a) => { const s = new Set(); for (let i = 0; i < W * Hh; i++) s.add((a[i * 4] << 16) | (a[i * 4 + 1] << 8) | a[i * 4 + 2]); return s.size; };
      const sum = (a, c) => { let s = 0; for (let i = 0; i < W * Hh; i++) s += a[i * 4 + c] > 0 ? 1 : 0; return s; };
      const base = window.H.frame({ palette: true, outlines: true, glow: true, pass: null });
      const noLines = window.H.frame({ outlines: false });
      const out = { edgesOn: sum(base.edges, 0), edgesOff: sum(noLines.edges, 0) };
      window.H.frame({ outlines: true, glow: false });
      out.haloOff = sum(r.readPass('edges'), 3);
      window.H.frame({ glow: true });
      out.haloOn = sum(r.readPass('edges'), 3);
      out.colorsOn = count(window.H.frame({ palette: true }).fin);
      out.colorsOff = count(window.H.frame({ palette: false }).fin);
      out.views = {};
      for (const p of ['albedo', 'normal', 'id', 'depth', 'lit', 'glow', 'edges', 'water', 'material']) {
        const v = window.H.frame({ pass: p }).fin;
        let diff = 0; for (let i = 0; i < W * Hh * 4; i++) if (v[i] !== base.fin[i]) diff++;
        out.views[p] = diff;
      }
      // albedo view equals the albedo buffer
      const a = window.H.frame({ pass: 'albedo' }).fin, ab = r.readPass('albedo');
      let same = 0; for (let i = 0; i < W * Hh; i++) if (a[i * 4] === ab[i * 4] && a[i * 4 + 1] === ab[i * 4 + 1] && a[i * 4 + 2] === ab[i * 4 + 2]) same++;
      out.albedoSame = same / (W * Hh);
      out.state = r.setDebug({ pass: null });
      window.H.frame({ pass: null });
      return out;
    });
    assert.ok(res.edgesOn > 0 && res.edgesOff === 0, `edges on ${res.edgesOn}, off ${res.edgesOff}`);
    assert.ok(res.haloOn > 0 && res.haloOff === 0, `halo on ${res.haloOn}, off ${res.haloOff}`);
    assert.ok(res.colorsOff > res.colorsOn, `colors on ${res.colorsOn}, off ${res.colorsOff}`);
    for (const [p, d] of Object.entries(res.views)) assert.ok(d > 1000, `pass view ${p} did not change the output`);
    assert.equal(res.albedoSame, 1);
    return `edges ${res.edgesOn}/${res.edgesOff}, halo ${res.haloOn}/${res.haloOff}, colors ${res.colorsOn}/${res.colorsOff}; 9 pass views`;
  });

  await check('context loss and restore rebuild every pass (same image)', async () => {
    const res = await page.evaluate(async () => {
      const r = window.tb.r;
      const before = window.H.frame({ palette: true, outlines: true, glow: true, pass: null }).fin;
      const ext = r.gl.getExtension('WEBGL_lose_context');
      const restored = new Promise((res) => r.onRestored(res));
      ext.loseContext();
      await new Promise((res) => setTimeout(res, 50));
      ext.restoreContext();
      await restored;
      const after = window.H.frame({}).fin;
      let diff = 0; for (let i = 0; i < before.length; i++) if (before[i] !== after[i]) diff++;
      return { diff };
    });
    assert.equal(res.diff, 0, `${res.diff} bytes differ after restore`);
  });

  const perf = await page.evaluate(() => {
    const r = window.tb.r;
    window.H.frame({ palette: true, outlines: true, glow: true, pass: null });
    const t0 = performance.now(); let st;
    for (let i = 0; i < 10; i++) st = window.tb.render(i / 30);
    r.gl.finish();
    return { ms: (performance.now() - t0) / 10, draws: st.draws, tris: st.tris, gpu: st.gpuMs };
  });
  console.log(`     frame ${perf.ms.toFixed(1)} ms in SwiftShader, ${perf.draws} draws, ${perf.tris} tris, gpu timers ${JSON.stringify(perf.gpu)}`);

  if (process.env.SHOTS) {
    fs.mkdirSync(process.env.SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(process.env.SHOTS, 'render-testbed.png') });
    for (const p of ['albedo', 'normal', 'depth', 'lit', 'edges', 'water']) {
      await page.evaluate((p) => window.H.frame({ pass: p }), p);
      await page.screenshot({ path: path.join(process.env.SHOTS, `render-pass-${p}.png`) });
    }
    await page.evaluate(() => window.H.frame({ pass: null, palette: false }));
    await page.screenshot({ path: path.join(process.env.SHOTS, 'render-palette-off.png') });
    console.log('     shots in ' + process.env.SHOTS);
  }

  await check('no page errors', async () => { assert.deepEqual(errors, []); });
  await browser.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await main();
