// Browser checks for the places of Ardenmere (package G1) in headless Chromium, through the map viewer
// (public/hollow-crown/tools/map.html) and the game renderer with its lighting.
// Run (site served on 8765): node qa/hollow-crown/places.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS (default games/hollow-crown/log/shots/g1).
// - a screenshot of each of the 13 places at its signature mood, and the four mood framings of A-01
//   (the Crownfall crossing at dawn, day, dusk and night), saved for the critic
// - colors (R1, CR-style 7): the real frame (the place map mixes the places in view) has at most 48
//   colors in every place shot and at every mood of the A-01 framing, all from the shared palette
// - ground grain (R1, CR-style 1): in the A-01 framing at dusk and day, the mean run of one color
//   along a row of ground pixels (object id 1, not water) is at most 3 px and at most 30% of ground
//   pixels lie in runs of 8 or more
// - river (R1, CR-style 2): under 10% of foam pixels sit in straight runs of 5 px or more (rows or
//   columns), A-01 framing by day and the Silverrun; the water shows at least 3 depth bands
// - A-01 layout (R1, CR-style 3 and 4): at least 12 lamp lights (torches) and 30 pines in the frame;
//   at dusk the Crown ring is lighter than the ground by 0.1 (OKLab L) and shows 30 cream crack px
// - palette fit (R1, CR-style 14): share of low-res pixels within OKLab 0.06 of the locked image cut
//   to 48 colors (median cut), at least 90% per place (the critic's method)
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
// The extra passes of the frame just drawn (object id in the normal pass alpha, water and foam).
async function passes() {
  return page.evaluate(() => {
    const m = window.__map, nor = m.readPass('normal'), wat = m.readPass('water'), sc = m.scene(), [w, h] = m.info().low;
    let pines = 0;
    for (const g of sc.props) if (g.recipe === 'pine' || g.recipe.startsWith('pine-')) for (const inst of g.instances) {
      const q = m.project(inst.at[0], sc.heightAt(inst.at[0], inst.at[1]), inst.at[1]);
      if (q[0] >= 0 && q[0] < w && q[1] >= 0 && q[1] < h) pines++;
    }
    const torches = m.lights().filter((l) => { const q = m.project(l.x, l.ground, l.z); return l.torch && q[0] >= 0 && q[0] < w && q[1] >= 0 && q[1] < h; }).length;
    const ring = (sc.props.find((g) => g.recipe === 'crown-ring') || {}).objectId;
    return { nor: nor.data, wat: wat.data, pines, torches, ring };
  });
}
const SHOT = {};
// OKLab from 8-bit sRGB.
function oklab(r, g, b) {
  const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const R = f(r), G = f(g), B = f(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B),
    s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
// Frame helpers: rows top-down, the 1-texel margin left out.
function grid(f, buf) {
  const { w, h } = f, W = w - 2, Hh = h - 2, out = new Int32Array(W * Hh);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const i = ((h - 2 - y) * w + x + 1) * 4;
    out[y * W + x] = buf === 'id' ? f.nor[i + 3] : buf === 'water' ? (f.wat[i + 3] > 127 ? 1 : 0) | (f.wat[i + 1] > 127 ? 2 : 0) : (f.data[i] << 16) | (f.data[i + 1] << 8) | f.data[i + 2];
  }
  return { W, H: Hh, a: out };
}

// ---------- 1. shots ----------
await check('a screenshot of each of the 13 places at its signature mood, saved for the critic', async () => {
  assert.equal(places.length, 13);
  for (const p of places) {
    const f = await frame(p.id, p.mood, { isolate: false, zoom: 1 });
    await shot(`place-${p.id}-${p.mood}`);
    SHOT[`place-${p.id}-${p.mood}`] = Object.assign(f, await passes(), { ref: p.id });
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
    SHOT[`mood-${mood}-A-01`] = Object.assign(f, await passes(), { ref: 'mood-' + mood });
    console.log(`     mood-${mood}: ${f.info.drawn.props} props, ${f.info.drawn.lights} lights, ${colorsOf(f).length} colors`);
  }
  for (const mood of moodShot.moods) assert.ok(fs.existsSync(path.join(SHOTS, `mood-${mood}-A-01.png`)));
});

// ---------- 2. colors ----------
await check('at most 48 colors in the real frame (places in view mixed), every place and every A-01 mood, all in the shared palette', async () => {
  const bad = [];
  const pal = new Set(await page.evaluate(() => window.__map.palette('crownfall')));
  for (const [name, f] of Object.entries(SHOT)) {
    const cols = colorsOf(f), off = cols.filter((c) => !pal.has(c));
    console.log(`     ${name.padEnd(28)} ${String(cols.length).padStart(2)} colors${off.length ? ', not in palette: ' + off.slice(0, 6).join(' ') : ''}`);
    if (cols.length > 48) bad.push(`${name}: ${cols.length} colors`);
    if (off.length) bad.push(`${name}: ${off.length} colors not in the palette`);
  }
  assert.deepEqual(bad, []);
});

// Mean run of one color along rows of ground pixels (id 1, not water), and the share in runs of 8+.
function groundRuns(f) {
  const c = grid(f), id = grid(f, 'id'), wt = grid(f, 'water');
  let runs = 0, px = 0, long = 0;
  for (let y = 0; y < c.H; y++) {
    let x = 0;
    while (x < c.W) {
      const k = y * c.W + x;
      if (id.a[k] !== 1 || wt.a[k] & 1) { x++; continue; }
      let e = x + 1;
      while (e < c.W && id.a[y * c.W + e] === 1 && !(wt.a[y * c.W + e] & 1) && c.a[y * c.W + e] === c.a[k]) e++;
      runs++; px += e - x; if (e - x >= 8) long += e - x;
      x = e;
    }
  }
  return { mean: px / Math.max(runs, 1), long: long / Math.max(px, 1) };
}
await check('ground grain: A-01 framing at dusk and day, mean ground run at most 3 px, at most 30% in runs of 8 or more', async () => {
  for (const [name, f] of Object.entries(SHOT)) {
    const g = groundRuns(f);
    console.log(`     ${name.padEnd(28)} mean run ${g.mean.toFixed(2)} px, ${(g.long * 100).toFixed(1)}% in runs of 8+`);
  }
  for (const name of ['mood-dusk-A-01', 'mood-day-A-01']) {
    const g = groundRuns(SHOT[name]);
    assert.ok(g.mean <= 3 && g.long <= 0.3, `${name}: mean ${g.mean.toFixed(2)}, ${(g.long * 100).toFixed(1)}%`);
  }
});

// Share of foam pixels in straight runs of 5 px or more (rows or columns).
function foamStraight(f) {
  const wt = grid(f, 'water'), { W, H, a } = wt, hit = new Uint8Array(W * H);
  let n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W;) {
    if (!(a[y * W + x] & 2)) { x++; continue; }
    let e = x; while (e < W && a[y * W + e] & 2) e++;
    if (e - x >= 5) for (let i = x; i < e; i++) hit[y * W + i] = 1;
    x = e;
  }
  for (let x = 0; x < W; x++) for (let y = 0; y < H;) {
    if (!(a[y * W + x] & 2)) { y++; continue; }
    let e = y; while (e < H && a[e * W + x] & 2) e++;
    if (e - y >= 5) for (let i = y; i < e; i++) hit[i * W + x] = 1;
    y = e;
  }
  let s = 0;
  for (let i = 0; i < W * H; i++) if (a[i] & 2) { n++; s += hit[i]; }
  return { foam: n, straight: s / Math.max(n, 1) };
}
await check('river: under 10% of foam pixels in straight runs of 5 px or more (A-01 day, Silverrun), at least 3 depth bands', async () => {
  for (const name of ['mood-day-A-01', 'mood-dusk-A-01', 'place-silverrun-night']) {
    const r = foamStraight(SHOT[name]);
    console.log(`     ${name.padEnd(28)} foam ${r.foam} px, ${(r.straight * 100).toFixed(1)}% in straight runs`);
    if (name !== 'mood-dusk-A-01') assert.ok(r.foam > 50 && r.straight < 0.1, `${name}: ${(r.straight * 100).toFixed(1)}%`);
  }
  // Depth bands: the water pass writes band / 3 in r.
  const f = SHOT['mood-day-A-01'], bands = new Set();
  for (let i = 0; i < f.wat.length; i += 4) if (f.wat[i + 3] > 127 && f.wat[i + 1] < 128) bands.add(Math.round(f.wat[i] / 85));
  console.log(`     depth bands in the A-01 river: ${[...bands].sort().join(', ')}`);
  assert.ok(bands.size >= 3, `${bands.size} depth bands`);
});

await check('A-01 layout: at least 12 lamp lights and 30 pines in frame; at dusk the ring is 0.1 lighter than the ground with 30 cream crack px', async () => {
  const d = SHOT['mood-dusk-A-01'];
  const c = grid(d), id = grid(d, 'id');
  let rl = 0, rn = 0, gl = 0, gn = 0, cream = 0;
  for (let i = 0; i < c.a.length; i++) {
    const v = c.a[i], lab = oklab(v >> 16, (v >> 8) & 255, v & 255);
    if (id.a[i] === d.ring) { rl += lab[0]; rn++; if (lab[0] > 0.88 && lab[2] > 0.02) cream++; }
    else if (id.a[i] === 1) { gl += lab[0]; gn++; }
  }
  const ringL = rl / Math.max(rn, 1), groundL = gl / Math.max(gn, 1);
  console.log(`     ${d.torches} lamp lights, ${d.pines} pines; ring ${rn} px, L ${ringL.toFixed(3)} against ground ${groundL.toFixed(3)}, ${cream} cream px`);
  assert.ok(d.torches >= 12, `${d.torches} lamps`);
  assert.ok(d.pines >= 30, `${d.pines} pines`);
  assert.ok(cream >= 30, `${cream} cream px`);
  assert.ok(ringL >= groundL + 0.1, `ring L ${ringL.toFixed(3)}, ground ${groundL.toFixed(3)}`);
});

// Palette fit to the locked image (critic method): the image boxed to 427 x 240 and cut to 48 colors
// by median cut; share of our low-res pixels within OKLab 0.06 of one of them.
const REF = {
  kilnreach: 'locked/places/base-kilnreach-night.webp', mossvault: 'locked/places/base-mossvault-night.webp', 'old-causeway': 'locked/places/lane-causeway-day.webp',
  crownscar: 'locked/places/lane-crownscar-dusk.webp', reedmarch: 'locked/places/lane-reedmarch-night.webp', silverrun: 'locked/places/river-silverrun-moonlit.webp',
  crownfall: 'locked/places/mood-3-dusk.webp', 'ashfern-wood': 'locked/places/jungle-ashfern-day.webp', 'kilnmoor-ruins': 'locked/places/jungle-kilnmoor-day.webp',
  'glowcap-hollow': 'locked/places/jungle-glowcap-night.webp', shardfen: 'locked/places/jungle-shardfen-night.webp', 'cinder-hollow': 'locked/places/lair-cinder-hollow.webp',
  'wellstone-ford': 'places/river-wellstone-ford-dawn.webp', 'mood-dawn': 'locked/places/mood-1-dawn.webp', 'mood-day': 'locked/places/mood-2-day.webp',
  'mood-dusk': 'locked/places/mood-3-dusk.webp', 'mood-night': 'locked/places/mood-4-night.webp',
};
const UNLOCKED = new Set(['wellstone-ford']);
function medianCut(px, n) {
  let boxes = [px];
  while (boxes.length < n) {
    let bi = -1, bw = -1, bc = 0;
    boxes.forEach((b, i) => {
      if (b.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let lo = 255, hi = 0;
        for (const p of b) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; }
        if (hi - lo > bw) { bw = hi - lo; bi = i; bc = c; }
      }
    });
    if (bi < 0 || bw <= 0) break;
    const b = boxes[bi].sort((p, q) => p[bc] - q[bc]), m = b.length >> 1;
    boxes.splice(bi, 1, b.slice(0, m), b.slice(m));
  }
  return boxes.map((b) => [0, 1, 2].map((c) => b.reduce((s, p) => s + p[c], 0) / b.length));
}
await check('palette fit to the locked image at least 90% per locked place (critic method; Wellstone Ford is unlocked, printed only)', async () => {
  const bad = [];
  for (const [name, f] of Object.entries(SHOT)) {
    const file = path.join(ROOT, 'games/hollow-crown/refs', REF[f.ref]);
    const ref = await page.evaluate(async (b64) => {
      const blob = await (await fetch('data:image/webp;base64,' + b64)).blob(), bmp = await createImageBitmap(blob);
      const c = new OffscreenCanvas(427, 240), g = c.getContext('2d');
      g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, 427, 240);
      return Array.from(g.getImageData(0, 0, 427, 240).data);
    }, fs.readFileSync(file).toString('base64'));
    const px = [];
    for (let i = 0; i < ref.length; i += 4) px.push([ref[i], ref[i + 1], ref[i + 2]]);
    const pal = medianCut(px, 48).map((c) => oklab(...c));
    const cache = new Map(), c = grid(f);
    let ok = 0;
    for (const v of c.a) {
      let hit = cache.get(v);
      if (hit === undefined) {
        const L = oklab(v >> 16, (v >> 8) & 255, v & 255);
        hit = pal.some((p) => Math.hypot(p[0] - L[0], p[1] - L[1], p[2] - L[2]) < 0.06) ? 1 : 0;
        cache.set(v, hit);
      }
      ok += hit;
    }
    const fit = ok / c.a.length;
    console.log(`     ${name.padEnd(28)} fit ${(fit * 100).toFixed(1)}% to ${REF[f.ref]}`);
    if (fit < 0.9 && !UNLOCKED.has(f.ref)) bad.push(`${name} ${(fit * 100).toFixed(1)}%`);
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
