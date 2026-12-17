#!/usr/bin/env node
// How a night match reads (P5C, R5 carry-over of the R4 night findings). Match with bots, seed 3, at
// 1280x720 and 390x844, fog of war on. After 30 s the mood is set to night and the camera is put on
// fixed spots (lane, base, the top of the map, river). On the low-res world frame:
//  1. night bands: no horizontal band 25% of the frame tall is more than BAND_MAX % near black (luma
//     under 40). R4 measured the top 35% of a 390x844 night frame as near black (fog of war was ink).
//  2. lamp pools at 1280: at most DISC_MAX flat discs per view. A pool is a 4-connected patch of warm
//     terrain pixels that a point light reaches (light pass alpha: share over 15%); a flat disc is a pool
//     of at least 150 px that is one colour over half its area, or whose rim is a hard circle (perimeter
//     under 1.3 x that of a circle of its area).
//  3. rain: with the cycle's weather forced to rain, the pixels that change against the same frame with
//     clear weather (streaks, ripples) cover at most RAIN_MAX % of the frame.
// Usage: NODE_PATH=/opt/node22/lib/node_modules SITE_URL=http://127.0.0.1:8765 node qa/hollow-crown/night-read.e2e.mjs
//   SHOTS=<dir> keeps the screenshots.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
export const BAND_MAX = 70, DISC_MAX = 4, RAIN_MAX = 10;
const SPOTS = [['lane', 64, 64], ['base', 30, 98], ['top', 40, 40], ['river', 52, 76]];
const DISC_SPOTS = [['lane', 64, 64], ['crownscar-mid', 40, 88], ['river', 52, 76], ['base', 30, 98], ['crossing', 64, 66]];

const luma = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
// Worst band: rows top-down (readLowRes rows are bottom-up), share of near black px per row, the
// darkest run of 25% of the rows.
export function worstBand(f) {
  const { w, h, data: d } = f, row = new Float64Array(h);
  for (let y = 0; y < h; y++) { let n = 0; const r = h - 1 - y; for (let x = 0; x < w; x++) if (luma(d, (r * w + x) * 4) < 40) n++; row[y] = n / w; }
  const band = Math.round(h * 0.25); let worst = 0, at = 0, s = 0;
  for (let y = 0; y < h; y++) { s += row[y]; if (y >= band) s -= row[y - band]; if (y >= band - 1 && s / band > worst) { worst = s / band; at = y - band + 1; } }
  return { worst: 100 * worst, at: Math.round((100 * at) / h) };
}
// Lamp pools (see 2): returns [{ n, top, rough }] for pools of at least 150 px.
export function pools(f) {
  const { w, h, data: d, lit, id } = f, warm = new Uint8Array(w * h), col = new Int32Array(w * h);
  for (let k = 0; k < w * h; k++) {
    const r = d[k * 4], g = d[k * 4 + 1], b = d[k * 4 + 2];
    col[k] = (r << 16) | (g << 8) | b;
    if (id[k] !== 1 || lit[k] > 0.85 * 255) continue;
    if (Math.max(r, g, b) < 60 || r < g || r < b || r - b < 40) continue;
    warm[k] = 1;
  }
  const seen = new Uint8Array(w * h), out = [];
  for (let s = 0; s < w * h; s++) {
    if (!warm[s] || seen[s]) continue;
    const st = [s], px = []; seen[s] = 1;
    while (st.length) {
      const k = st.pop(); px.push(k); const x = k % w, y = (k / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx; if (warm[j] && !seen[j]) { seen[j] = 1; st.push(j); }
      }
    }
    if (px.length < 150) continue;
    const cnt = new Map(); for (const k of px) cnt.set(col[k], (cnt.get(col[k]) || 0) + 1);
    let per = 0;
    for (const k of px) { const x = k % w, y = (k / w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h || !warm[yy * w + xx]) per++; } }
    out.push({ n: px.length, top: Math.max(...cnt.values()) / px.length, rough: per / (4 * Math.sqrt(Math.PI * px.length)) });
  }
  return out;
}
const flat = (p) => p.top >= 0.5 || p.rough < 1.3;

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [];
  let passed = 0, failed = 0;
  const check = (name, ok, info) => { if (ok) passed++; else failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? '\n     ' + info : ''}`); };
  for (const [W, H, dpr, mobile] of [[1280, 720, 1, false], [390, 844, 2, true]]) {
    const tag = `${W}x${H}`;
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${SITE}/hollow-crown/?test&quality=low&seed=3`);
    await page.waitForFunction(() => window.__hc, null, { timeout: 90000 });
    await page.evaluate(async () => { await window.__hc.ready; });
    await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'sela', bot: true, lock: false, seed: 3 }));
    await page.evaluate(() => {
      const hc = window.__hc;
      hc.step(900); hc.command({ type: 'center', on: false });
      hc.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null });
      window.__hcApp.fx.weather('clear');
      hc.setMood('night'); hc.step(150);
    });
    const frame = (x, z, extra) => page.evaluate(({ x, z, extra }) => {
      const hc = window.__hc; hc.camera(x, z); hc.step(1); hc.render();
      const r = hc.readLowRes(), out = { w: r.w, h: r.h, data: Array.from(r.data) };
      if (extra) {
        const L = hc.readPass('lit'), N = hc.readPass('normal'), n = r.w * r.h;
        out.lit = new Array(n); out.id = new Array(n);
        for (let k = 0; k < n; k++) { out.lit[k] = L.data[k * 4 + 3]; out.id[k] = N.data[k * 4 + 3]; }
      }
      return out;
    }, { x, z, extra });

    // 1. night bands
    const rows = [];
    for (const [name, x, z] of SPOTS) {
      const f = await frame(x, z, false);
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `night-${name}-${tag}.png`) });
      rows.push({ name, ...worstBand(f) });
    }
    const worst = Math.max(...rows.map((r) => r.worst));
    check(`${tag}: no night band 25% tall is more than ${BAND_MAX}% near black`, worst <= BAND_MAX,
      rows.map((r) => `${r.name} ${r.worst.toFixed(1)}% at ${r.at}%`).join(', '));

    // 2. lamp pools (1280 only)
    if (W === 1280) {
      const out = []; let most = 0;
      for (const [name, x, z] of DISC_SPOTS) {
        const ps = pools(await frame(x, z, true)), nf = ps.filter(flat).length;
        most = Math.max(most, nf);
        out.push(`${name} ${nf} flat of ${ps.length} pools`);
      }
      check(`${tag}: at most ${DISC_MAX} flat lamp discs per view`, most <= DISC_MAX, out.join(', '));
    }

    // 3. rain
    const rain = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp;
      hc.camera(64, 64); hc.step(1);
      app.fx.weather('rain');
      for (let i = 0; i < 20; i++) hc.render();
      const a = hc.readLowRes(), A = Array.from(a.data);
      app.fx.weather('clear');
      hc.render(); hc.render();
      const b = hc.readLowRes().data;
      let n = 0;
      for (let k = 0; k < a.w * a.h; k++) { const i = k * 4; if (Math.abs(A[i] - b[i]) + Math.abs(A[i + 1] - b[i + 1]) + Math.abs(A[i + 2] - b[i + 2]) > 24) n++; }
      return { share: (100 * n) / (a.w * a.h), n, drops: app.fx.stats ? app.fx.stats() : null };
    });
    check(`${tag}: rain changes at most ${RAIN_MAX}% of the frame`, rain.share <= RAIN_MAX, `${rain.n} px, ${rain.share.toFixed(2)}%`);
    await page.close();
  }
  check('no page errors', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exitCode = 1;
}
