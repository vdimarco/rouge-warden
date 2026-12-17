#!/usr/bin/env node
// Dusk against night (R3 P3E, M-DUSK / GFX-4). Match with bots, seed 3, Low, 1280x720, fog of war on.
// After 30 s the camera is put on fixed spots; at each spot one screenshot at dusk and one at night
// (same spot, same frame size).
// Per frame, on the screenshot rows y 70 to 600 (under the top bar, over the HUD):
//   meanLuma   mean Rec.601 luma of the bytes
//   black      share of px with luma under 40
// Gates (ROADMAP P3E done-when):
//   mean dusk luma >= mean night luma + 5
//   mean dusk near-black share <= 45%
//   dot grid: gridDots().grid at most GRID_MAX on every low-res dusk frame (the Bayer dither on dark ground
//   made 0.25 to 0.48; with the dither off it is 0.1 to 0.2). The DFT spike of the darkest 64 x 64 window
//   (gridSpike) is printed as well; it is not a gate, because fog of war and shadow edges fill it.
//   lamp pools (dusk and night, see poolStats): rays with at least 3 shades >= POOL_RAYS_MIN %, and the
//   green halo share on warm pool edges <= HALO_MAX %.
// Usage: NODE_PATH=/opt/node22/lib/node_modules SITE_URL=http://127.0.0.1:8765 node qa/hollow-crown/dusk.e2e.mjs
//   SHOTS=<dir> keeps the screenshots. QUALITY=low|medium|high (default low).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const QUALITY = process.env.QUALITY || 'low';
const SHOTS = process.env.SHOTS || null;
const SPOTS = [['lane', 64, 64], ['crownscar-mid', 40, 88], ['river', 52, 76], ['base', 30, 98], ['crossing', 64, 66]];
const Y0 = 70, Y1 = 600;
export const DUSK_OVER_NIGHT = 5, DUSK_BLACK_MAX = 45, GRID_MAX = 0.3, POOL_RAYS_MIN = 80, HALO_MAX = 5;

function decodePng(buf) {
  let o = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), type = buf.toString('ascii', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; }
    else if (type === 'IDAT') idat.push(d);
    else if (type === 'IEND') break;
    o += 12 + len;
  }
  const ch = ct === 2 ? 3 : 4, stride = w * ch, raw = zlib.inflateSync(Buffer.concat(idat));
  const px = Buffer.alloc(h * stride), out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? px[row + x - ch] : 0, b = y > 0 ? px[row - stride + x] : 0, c = x >= ch && y > 0 ? px[row - stride + x - ch] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[row + x] = v & 255;
    }
  }
  for (let i = 0; i < w * h; i++) { out[i * 4] = px[i * ch]; out[i * 4 + 1] = px[i * ch + 1]; out[i * 4 + 2] = px[i * ch + 2]; out[i * 4 + 3] = 255; }
  return { w, h, data: out };
}
const luma = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

export function frameStats(img) {
  let n = 0, sum = 0, black = 0;
  for (let y = Y0; y < Math.min(Y1, img.h); y++) for (let x = 0; x < img.w; x++) {
    const l = luma(img.data, (y * img.w + x) * 4); n++; sum += l; if (l < 40) black++;
  }
  return { meanLuma: sum / n, black: 100 * black / n };
}

// Dot grid (the 4 x 4 Bayer cell, 12.8 screen px at 3.2 screen px per world px, so 4 px on the low-res
// frame). On the low-res frame, the 64 x 64 window (step 8) with the most near-black px (luma under 40,
// shadow and fog of war) is taken, and its 2D DFT is read. spike = the strongest of the bins with a
// period of 4 px along x or y (u or v = 16 or 48) over the mean power of all non-DC bins. A regular dot
// grid puts its energy in those few bins (a pure grid gives about 250); ground texture gives 1 to 5.
export function darkWindow(img, S = 64) {
  let best = null;
  for (let y = 1; y + S < img.h; y += 8) for (let x = 1; x + S < img.w; x += 8) {
    let c = 0;
    for (let yy = y; yy < y + S; yy++) for (let xx = x; xx < x + S; xx++) if (luma(img.data, (yy * img.w + xx) * 4) < 40) c++;
    if (!best || c > best.c) best = { x, y, c };
  }
  return best;
}
export function gridSpike(img, x0, y0, S = 64) {
  const a = new Float64Array(S * S);
  let m = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = luma(img.data, ((y0 + y) * img.w + x0 + x) * 4); a[y * S + x] = v; m += v; }
  m /= S * S;
  for (let i = 0; i < a.length; i++) a[i] -= m;
  // Separable DFT: rows, then columns.
  const re = new Float64Array(S * S), im = new Float64Array(S * S), cs = Float64Array.from({ length: S }, (_, k) => Math.cos(2 * Math.PI * k / S)), sn = Float64Array.from({ length: S }, (_, k) => -Math.sin(2 * Math.PI * k / S));
  const r1 = new Float64Array(S * S), i1 = new Float64Array(S * S);
  for (let y = 0; y < S; y++) for (let u = 0; u < S; u++) { let r = 0, q = 0; for (let x = 0; x < S; x++) { const k = (u * x) % S, v = a[y * S + x]; r += v * cs[k]; q += v * sn[k]; } r1[y * S + u] = r; i1[y * S + u] = q; }
  for (let u = 0; u < S; u++) for (let v = 0; v < S; v++) { let r = 0, q = 0; for (let y = 0; y < S; y++) { const k = (v * y) % S, R = r1[y * S + u], I = i1[y * S + u]; r += R * cs[k] - I * sn[k]; q += R * sn[k] + I * cs[k]; } re[v * S + u] = r; im[v * S + u] = q; }
  let sum = 0, n = 0, peak = 0;
  const q = S / 4;
  for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) {
    if (!u && !v) continue;
    const p = re[v * S + u] ** 2 + im[v * S + u] ** 2;
    sum += p; n++;
    if ((u % q === 0 && u % (S / 2) !== 0 && v === 0) || (v % q === 0 && v % (S / 2) !== 0 && u === 0)) peak = Math.max(peak, p);
  }
  return sum > 0 ? peak / (sum / n) : 0;
}
// Dot grid count on the whole low-res frame: a dot is a dark px (luma under 60) whose 4 neighbours share one
// color that differs from it. A dither grid puts its dots on one (x mod 4, y mod 4) class; scattered
// lone px spread over all 16. grid = dots in the busiest class minus the 1/16 share a random scatter
// would put there, per 1000 near-black px.
export function gridDots(img) {
  const { w, h, data: d } = img, cls = new Array(16).fill(0);
  let dots = 0, dark = 0;
  const key = (i) => (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = (y * w + x) * 4, l = luma(d, i);
    if (l < 40) dark++;
    if (l >= 60) continue;
    const k = key(i - 4);
    if (k === key(i) || k !== key(i + 4) || k !== key(i - w * 4) || k !== key(i + w * 4)) continue;
    dots++; cls[(y & 3) * 4 + (x & 3)]++;
  }
  const top = Math.max(...cls);
  return { dots, dark, grid: dark ? 1000 * Math.max(0, top - dots / 16) / dark : 0 };
}
// Low-res frame (rows top-down) from __hc.readLowRes.
async function lowRes(page) {
  const r = await page.evaluate(() => { const f = window.__hc.readLowRes(); return { w: f.w, h: f.h, d: f.data }; });
  const out = new Uint8Array(r.w * r.h * 4), row = r.w * 4;
  for (let y = 0; y < r.h; y++) out.set(r.d.slice((r.h - 1 - y) * row, (r.h - y) * row), y * row);
  return { w: r.w, h: r.h, data: out };
}

// OKLab L and a of an sRGB byte triple.
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
function oklabLA(r, g, b) {
  r = lin(r); g = lin(g); b = lin(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s];
}
// Lamp pools on the low-res frame. lights: [{ warm, c: [x, y], rays: [[x, y] x 8] }] (rays end at 0.8 of the
// radius, as look.mjs). on / off: frames with point lights on and off; terrain: 1 where the object id is terrain.
//   rays3:  share of rays with at least 3 distinct colors on terrain px (rays under 60% terrain are skipped)
//   rays34: share with 3 or 4 (the R2 critic's form)
//   halo:   on the outer part of warm pools (0.55 to 1 of the ray), share of terrain px that the light turns
//           (warm: red at least green and over blue: lamps, torches, fire bowls) into a lighter green (OKLab a under -0.02 and L up by over 0.03 against lights off): the lime ring
export function poolStats(on, off, terrain, lights) {
  const { w, h } = on;
  let rays = 0, r3 = 0, r34 = 0, edge = 0, green = 0, fringe = 0;
  for (const l of lights) for (const [ex, ey] of l.rays) {
    const len = Math.hypot(ex - l.c[0], ey - l.c[1]), n = Math.max(2, Math.ceil(len));
    const cols = new Set(); let t = 0, all = 0;
    for (let k = 0; k <= n; k++) {
      const x = Math.round(l.c[0] + (ex - l.c[0]) * k / n), y = Math.round(l.c[1] + (ey - l.c[1]) * k / n);
      if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
      all++; const i = y * w + x;
      if (!terrain[i]) continue;
      t++; const d = on.data; cols.add((d[i * 4] << 16) | (d[i * 4 + 1] << 8) | d[i * 4 + 2]);
      if (l.warm && k >= 0.55 * n) {
        edge++;
        const [L1, a1] = oklabLA(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]), [L0, a0] = oklabLA(off.data[i * 4], off.data[i * 4 + 1], off.data[i * 4 + 2]);
        if (a1 < -0.02 && L1 > L0 + 0.03) { fringe++; if (a0 < -0.02) green++; }
      }
    }
    if (all < 3 || t < 0.6 * all) continue;
    rays++; if (cols.size >= 3) r3++; if (cols.size === 3 || cols.size === 4) r34++;
  }
  return { rays, rays3: rays ? 100 * r3 / rays : null, rays34: rays ? 100 * r34 / rays : null, edge, halo: edge ? 100 * green / edge : null, fringe: edge ? 100 * fringe / edge : null };
}
async function poolFrames(page) {
  const L = await page.evaluate(() => {
    const hc = window.__hc, app = window.__hcApp, out = [];
    for (const l of app.view.lights) {
      const y = app.map ? app.map.heightAt(l.x, l.z) : 0, c = hc.project(l.x, y, l.z), rr = l.radius * 0.8;
      const rays = [];
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; rays.push(hc.project(l.x + Math.cos(a) * rr, y, l.z + Math.sin(a) * rr)); }
      const col = l.color || [1, 1, 1];
      out.push({ warm: col[0] >= col[1] && col[0] > col[2], c, rays });
    }
    return out;
  });
  const on = await lowRes(page);
  const nrm = await page.evaluate(() => { const f = window.__hc.readPass('normal'); return { w: f.w, h: f.h, d: f.data }; });
  await page.evaluate(() => { const hc = window.__hc; hc.debug({ lights: false }); hc.render(); });
  const off = await lowRes(page);
  await page.evaluate(() => { const hc = window.__hc; hc.debug({ lights: true }); hc.render(); });
  const terrain = new Uint8Array(on.w * on.h);
  for (let y = 0; y < on.h; y++) for (let x = 0; x < on.w; x++) terrain[y * on.w + x] = nrm.d[((on.h - 1 - y) * on.w + x) * 4 + 3] === 1 ? 1 : 0;
  const inFrame = L.filter((l) => l.c[0] >= 0 && l.c[1] >= 0 && l.c[0] < on.w && l.c[1] < on.h);
  return { low: on, pools: poolStats(on, off, terrain, inFrame) };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  await page.goto(`${SITE}/hollow-crown/?test&quality=${QUALITY}&seed=3${process.env.PIXELS ? '&pixels=' + process.env.PIXELS : ''}`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 90000 });
  await page.evaluate(async () => { await window.__hc.ready; });
  await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'sela', bot: true, lock: false, seed: 3, size: 5 }));
  await page.evaluate(() => {
    const hc = window.__hc;
    hc.step(900); hc.command({ type: 'center', on: false });
    hc.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null });
  });
  const shot = async (name) => { const b = await page.screenshot(); if (SHOTS) fs.writeFileSync(path.join(SHOTS, name), b); return decodePng(b); };
  const rows = [];
  for (const mood of ['dusk', 'night']) {
    await page.evaluate((m) => { const hc = window.__hc; hc.setMood(m); hc.step(150); }, mood);
    for (const [name, x, z] of SPOTS) {
      const md = await page.evaluate(([x, z]) => { const hc = window.__hc; hc.camera(x, z); hc.step(1); hc.render(); return hc.state().mood; }, [x, z]);
      const on = await shot(`${mood}-${name}-${QUALITY}.png`);
      const r = { mood, shown: md, spot: name, ...frameStats(on) };
      const pf = await poolFrames(page), low = pf.low, win = darkWindow(low);
      r.pools = pf.pools;
      r.window = win; r.spike = win && win.c > 400 ? gridSpike(low, win.x, win.y) : null;
      Object.assign(r, gridDots(low));
      rows.push(r);
    }
  }
  await browser.close();
  const mean = (m, k) => { const a = rows.filter((r) => r.mood === m && r[k] != null).map((r) => r[k]); return a.reduce((s, v) => s + v, 0) / (a.length || 1); };
  for (const r of rows) console.log(`  ${r.mood.padEnd(5)} ${r.spot.padEnd(14)} shown ${r.shown}: luma ${r.meanLuma.toFixed(1)}, under 40 ${r.black.toFixed(1)}%${r.spike != null ? `, grid spike ${r.spike.toFixed(1)} at ${r.window.x},${r.window.y} (${r.window.c} dark px)` : ''}, dots ${r.dots}, grid ${r.grid.toFixed(2)}; pool rays >=3 ${r.pools.rays3?.toFixed(1)}%, 3-4 ${r.pools.rays34?.toFixed(1)}% (${r.pools.rays}), green halo ${r.pools.halo?.toFixed(1)}% (fringe ${r.pools.fringe?.toFixed(1)}%) of ${r.pools.edge}`);
  const dL = mean('dusk', 'meanLuma'), nL = mean('night', 'meanLuma'), dB = mean('dusk', 'black'), maxSpike = Math.max(0, ...rows.filter((r) => r.mood === 'dusk' && r.spike != null).map((r) => r.spike)), maxGrid = Math.max(...rows.filter((r) => r.mood === 'dusk').map((r) => r.grid));
  console.log(`  mean luma dusk ${dL.toFixed(1)}, night ${nL.toFixed(1)} (dusk - night ${(dL - nL).toFixed(1)}, gate >= ${DUSK_OVER_NIGHT})`);
  console.log(`  dusk near black ${dB.toFixed(1)}% (gate <= ${DUSK_BLACK_MAX}); worst dot grid ${maxGrid.toFixed(2)} (gate <= ${GRID_MAX}), worst DFT spike ${maxSpike.toFixed(1)} (reported)`);
  const poolMean = (m, k) => { const a = rows.filter((r) => r.mood === m && r.pools[k] != null); const n = a.reduce((s, r) => s + (k === 'halo' || k === 'fringe' ? r.pools.edge : r.pools.rays), 0); return a.reduce((s, r) => s + r.pools[k] * (k === 'halo' || k === 'fringe' ? r.pools.edge : r.pools.rays), 0) / (n || 1); };
  const pr = {}; for (const m of ['dusk', 'night']) pr[m] = { rays3: poolMean(m, 'rays3'), rays34: poolMean(m, 'rays34'), halo: poolMean(m, 'halo'), fringe: poolMean(m, 'fringe') };
  for (const m of ['dusk', 'night']) console.log(`  ${m} pools: rays with >= 3 shades ${pr[m].rays3.toFixed(1)}% (gate >= ${POOL_RAYS_MIN}), 3 or 4 shades ${pr[m].rays34.toFixed(1)}% (reported), green halo ${pr[m].halo.toFixed(1)}% (gate <= ${HALO_MAX}), green fringe ${pr[m].fringe.toFixed(1)}% (reported)`);
  let failed = 0;
  const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) failed++; };
  check(rows.every((r) => r.shown === r.mood), 'every frame shows its mood');
  check(dL >= nL + DUSK_OVER_NIGHT, `dusk luma at least night + ${DUSK_OVER_NIGHT}`);
  check(dB <= DUSK_BLACK_MAX, `dusk near black at most ${DUSK_BLACK_MAX}%`);
  check(maxGrid <= GRID_MAX, `no dot grid in the dusk frames (grid at most ${GRID_MAX} per 1000 near-black px)`);
  for (const m of ['dusk', 'night']) check(pr[m].rays3 >= POOL_RAYS_MIN, `${m}: lamp pool rays with at least 3 shades at least ${POOL_RAYS_MIN}%`);
  for (const m of ['dusk', 'night']) check(pr[m].halo <= HALO_MAX, `${m}: no green halo on warm pool edges (at most ${HALO_MAX}%)`);
  check(errors.length === 0, `no page errors ${errors.slice(0, 3).join(' | ')}`);
  console.log(`\n${9 - failed} passed, ${failed} failed`);
  if (failed) process.exitCode = 1;
}
