// Browser checks for the places of Ardenmere (package G1) in headless Chromium, through the map viewer
// (public/hollow-crown/tools/map.html) and the game renderer with its lighting.
// Run (site served on 8765): node qa/hollow-crown/places.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS (default games/hollow-crown/log/shots/g1).
// - a screenshot of each of the 13 places at its signature mood, and the four mood framings of A-01
//   (the Crownfall crossing at dawn, day, dusk and night), saved for the critic
// - colors: with the place's palette over the whole frame ("one palette"), the frame has at most 48
//   colors and every one is in that place's palette. The frame with the real place map is counted too
//   and printed (it mixes the palettes of the places in view, so it has no limit).
// - light pools are stepped: rays from each lamp's ground point, ground pixels only (object id 1),
//   outline pixels skipped, colors counted in runs of 2 px or more until the frame matches the
//   lights-off frame for 4 px (same method as qa/hollow-crown/light.e2e.mjs check 8 and the critic).
//   Over the dusk and night places: the median ray has 3 or 4 shades and at least 45% of rays do.
// - fly-over: under 150 draws at every camera spot on a 12-tile grid (the critic perf metric).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/g1');
fs.mkdirSync(SHOTS, { recursive: true });

let passed = 0, failed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).split('\n').join('\n     ')); }
}

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(SITE + '/hollow-crown/tools/map.html?test');
await page.waitForFunction(() => window.__map, null, { timeout: 60000 });
await page.evaluate(async () => { await window.__map.ready; });
const places = await page.evaluate(() => window.__map.places());
const moodShot = await page.evaluate(() => window.__map.moodShot());

// Render a view twice (lighting settles), return the low-res frame and frame info.
async function frame(place, mood, o = {}) {
  return page.evaluate(({ place, mood, o }) => {
    const m = window.__map;
    m.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null });
    m.show(place, mood, o); m.render();
    const f = m.readLowRes();
    return { w: f.w, h: f.h, data: f.data, info: m.info() };
  }, { place, mood, o });
}
const hexOf = (c) => '#' + c.toString(16).padStart(6, '0');
function colorsOf(f) {
  const set = new Set();
  // The 1-texel margin is not shown.
  for (let y = 1; y < f.h - 1; y++) for (let x = 1; x < f.w - 1; x++) {
    const i = (y * f.w + x) * 4;
    set.add((f.data[i] << 16) | (f.data[i + 1] << 8) | f.data[i + 2]);
  }
  return [...set].map(hexOf);
}
async function shot(name) { await page.screenshot({ path: path.join(SHOTS, name + '.png') }); }

// ---------- 1. shots ----------
await check('a screenshot of each of the 13 places at its signature mood, saved for the critic', async () => {
  assert.equal(places.length, 13);
  for (const p of places) {
    const f = await frame(p.id, p.mood, { isolate: false, zoom: 1 });
    await shot(`place-${p.id}-${p.mood}`);
    const n = colorsOf(f).length;
    console.log(`     ${p.id.padEnd(15)} ${p.mood.padEnd(5)} at ${p.view.join(',')}: ${f.info.drawn.props} props, ${f.info.drawn.lights} lights, ${n} colors with the place map`);
    assert.ok(f.info.drawn.chunks > 0 && f.info.drawn.props > 0, `${p.id} draws terrain and props`);
  }
  const files = fs.readdirSync(SHOTS).filter((f) => f.startsWith('place-'));
  assert.ok(files.length >= 13, 'files written');
});

await check('the four mood framings of A-01 (Crownfall crossing at dawn, day, dusk, night), saved for the critic', async () => {
  for (const mood of moodShot.moods) {
    const f = await frame('crownfall', mood, { at: moodShot.view, isolate: false, zoom: 1 });
    await shot(`mood-${mood}-A-01`);
    console.log(`     mood-${mood}: ${f.info.drawn.props} props, ${f.info.drawn.lights} lights, ${colorsOf(f).length} colors`);
  }
  for (const mood of moodShot.moods) assert.ok(fs.existsSync(path.join(SHOTS, `mood-${mood}-A-01.png`)));
});

// ---------- 2. colors ----------
await check('at most 48 colors per place, all from the place palette (place palette over the whole frame)', async () => {
  const bad = [];
  for (const p of places) {
    const f = await frame(p.id, p.mood, { isolate: true, zoom: 1 });
    const pal = new Set(await page.evaluate((id) => window.__map.palette(id), p.id));
    const cols = colorsOf(f), off = cols.filter((c) => !pal.has(c));
    console.log(`     ${p.id.padEnd(15)} ${String(cols.length).padStart(2)} colors (palette ${pal.size})${off.length ? ', not in palette: ' + off.slice(0, 6).join(' ') : ''}`);
    if (cols.length > 48) bad.push(`${p.id}: ${cols.length} colors`);
    if (off.length) bad.push(`${p.id}: ${off.length} colors not in its palette`);
  }
  assert.deepEqual(bad, []);
});

// ---------- 3. light pools ----------
await check('light pools are stepped: lamp rays show 3 or 4 shades (dusk and night places)', async () => {
  const shades = [], per = {};
  for (const p of places.filter((q) => q.mood === 'night' || q.mood === 'dusk')) {
    const g = await page.evaluate(({ id, mood }) => {
      const m = window.__map;
      m.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null });
      m.show(id, mood, { isolate: false, zoom: 1 }); m.render();
      const fin = m.readLowRes(), nor = m.readPass('normal'), edg = m.readPass('edges');
      const lamps = m.lights().filter((l) => l.steps >= 3 && l.radius >= 2).map((l) => m.project(l.x, l.ground, l.z));
      m.debug({ lights: false }); m.render();
      const off = m.readLowRes();
      m.debug({ lights: true }); m.render();
      return { w: fin.w, h: fin.h, fin: fin.data, off: off.data, nor: nor.data, edg: edg.data, lamps };
    }, { id: p.id, mood: p.mood });
    const { w, h } = g;
    const at = (buf, x, y, c) => buf[((h - 1 - y) * w + x) * 4 + c]; // y from the top
    const col = (buf, x, y) => (at(buf, x, y, 0) << 16) | (at(buf, x, y, 1) << 8) | at(buf, x, y, 2);
    const mine = [];
    for (const [sx, sy] of g.lamps) {
      if (!(sx > 25 && sx < w - 25 && sy > 25 && sy < h - 25)) continue;
      for (let ang = 0; ang < 360; ang += 30) {
        const du = Math.cos((ang * Math.PI) / 180), dv = Math.sin((ang * Math.PI) / 180);
        const seq = [];
        let same = 0, lit = 0;
        for (let k = 3; k < 70; k++) {
          const x = Math.round(sx + du * k), y = Math.round(sy + dv * k);
          if (x < 0 || y < 0 || x >= w || y >= h) break;
          if (at(g.nor, x, y, 3) !== 1 || at(g.edg, x, y, 0) > 0) { seq.push(null); continue; }
          const c = col(g.fin, x, y), unlit = c === col(g.off, x, y);
          same = unlit ? same + 1 : 0;
          if (same >= 4) break;
          seq.push(unlit ? null : c);
          if (!unlit) lit++;
        }
        if (lit < 6) continue;
        const runs = new Set();
        for (let i = 0; i < seq.length;) { let j = i; while (j < seq.length && seq[j] === seq[i]) j++; if (seq[i] !== null && j - i >= 2) runs.add(seq[i]); i = j; }
        mine.push(runs.size);
      }
    }
    per[p.id] = mine.length ? `${mine.length} rays, median ${mine.slice().sort((a, b) => a - b)[mine.length >> 1]}` : 'no rays';
    shades.push(...mine);
  }
  shades.sort((a, b) => a - b);
  const good = shades.filter((n) => n >= 3 && n <= 4).length / shades.length;
  const median = shades[Math.floor(shades.length / 2)];
  const hist = {}; for (const n of shades) hist[n] = (hist[n] || 0) + 1;
  for (const [k, v] of Object.entries(per)) console.log(`     ${k.padEnd(15)} ${v}`);
  console.log(`     all: rays ${shades.length}, 3 or 4 shades ${(good * 100).toFixed(0)}%, median ${median}, shades per ray ${JSON.stringify(hist)}`);
  assert.ok(shades.length >= 30, 'enough lamp rays on screen');
  assert.ok(median >= 3 && median <= 4, 'median ray has 3 or 4 shades');
  assert.ok(good >= 0.45, 'at least 45% of rays have 3 or 4 shades');
});

// ---------- 4. draws (critic perf metric, measured here as a guard) ----------
await check('fly-over: under 150 draws at every camera spot (grid every 12 tiles, dusk)', async () => {
  const r = await page.evaluate(() => {
    const m = window.__map, out = [];
    for (let z = 8; z <= 120; z += 12) for (let x = 8; x <= 120; x += 12) {
      const s = m.show('crownfall', 'dusk', { at: [x, z], isolate: false });
      out.push({ x, z, draws: s.draws, tris: s.tris });
    }
    return out;
  });
  const worst = r.reduce((a, b) => (b.draws > a.draws ? b : a));
  const tris = Math.max(...r.map((s) => s.tris));
  console.log(`     ${r.length} spots: worst ${worst.draws} draws at ${worst.x},${worst.z}; most triangles ${tris}`);
  assert.ok(worst.draws < 150, `${worst.draws} draws`);
});

await check('no page errors', async () => {
  const real = errors.filter((e) => !/GL Driver Message|GPU stall/.test(e));
  assert.deepEqual(real, []);
});

await browser.close();
console.log(`\n${passed} passed, ${failed} failed (shots in ${path.relative(ROOT, SHOTS)})`);
if (failed) process.exit(1);
