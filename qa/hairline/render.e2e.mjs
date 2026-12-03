// Render browser check. Run (server on 8765):
//   NODE_PATH=qa/browser/node_modules node qa/hairline/render.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), CHROME (path to a Chrome binary if Playwright has none).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { PALETTES, paletteFor } from '../../public/hairline/engine/core/config.js';

const require = createRequire(new URL('../browser/', import.meta.url));
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const exe = process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);

let n = 0;
const ok = (name) => { n++; console.log('ok', name); };

const browser = await chromium.launch({
  executablePath: exe,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];

async function open(palette) {
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${SITE}/hairline/engine/render/selftest.html?test&palette=${palette}`);
  await page.evaluate(() => window.__selftest.ready);
  return page;
}

const hexOf = (px, i) => '#' + [px[i], px[i + 1], px[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');

for (const pal of ['B1', 'B2', 'B3', 'HUB']) {
  const page = await open(pal);
  const px = Array.from(await page.evaluate(() => Array.from(window.__selftest.renderer.readPixels(0, 0, 480, 270))));
  assert.equal(px.length, 480 * 270 * 4);
  // Non-empty.
  const seen = new Map();
  for (let i = 0; i < px.length; i += 4) { const h = hexOf(px, i); seen.set(h, (seen.get(h) || 0) + 1); }
  assert.ok(seen.size >= 6, `${pal}: only ${seen.size} colours`);
  const biggest = Math.max(...seen.values());
  assert.ok(biggest < 480 * 270 * 0.9, `${pal}: frame is nearly one colour`);
  // Palette only.
  const allowed = new Set(paletteFor(pal));
  for (const [h, c] of seen) assert.ok(allowed.has(h), `${pal}: colour ${h} (${c} px) is not in the palette`);
  // Alpha is opaque.
  for (let i = 3; i < px.length; i += 4) assert.equal(px[i], 255);
  ok(`${pal}: non-empty (${seen.size} colours) and palette only`);
  await page.close();
}

// Same frame twice gives the same hash. Sub-pixel camera moves nothing in test mode. One whole px moves the picture.
{
  const page = await open('B1');
  const h = await page.evaluate(() => {
    const s = window.__selftest, r = s.renderer, out = {};
    const hash = (cam) => { s.draw(0, { x: cam.x, y: cam.y, zoom: 1, view: 'side' }); return r.frameHash(); };
    out.a = hash({ x: 0, y: 0 }); out.b = hash({ x: 0, y: 0 });
    out.frac = hash({ x: 0.6, y: 0.4 }); out.one = hash({ x: 1, y: 0 });
    return out;
  });
  assert.equal(h.a, h.b); assert.equal(h.frac, h.a); assert.notEqual(h.one, h.a);
  ok('deterministic frame hash; camera snaps to whole px');
  await page.close();
}

// Grid: at scale 3 and with bars, every game pixel is a hard block.
for (const [cw, ch, scale] of [[1440, 810, 3], [1500, 900, 3], [960, 540, 2], [700, 400, 1]]) {
  const page = await open('B1');
  const res = await page.evaluate(([cw, ch]) => {
    const s = window.__selftest, r = s.renderer, gl = r.gl;
    r.resize(cw, ch, 1);
    s.draw(0);
    const low = r.readPixels(0, 0, 480, 270);
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    const big = new Uint8Array(W * H * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, big);
    // Return a flat check done in the page to avoid moving MBs.
    const sc = r.scale;
    const ox = Math.floor((W - 480 * sc) / 2), oy = Math.floor((H - 270 * sc) / 2); // oy from the top
    let bad = 0, bars = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = ((H - 1 - y) * W + x) * 4; // top-down
      const inside = x >= ox && x < ox + 480 * sc && y >= oy && y < oy + 270 * sc;
      if (!inside) { if (!(big[o] === 11 && big[o + 1] === 13 && big[o + 2] === 20)) bars++; continue; }
      const lx = Math.floor((x - ox) / sc), ly = Math.floor((y - oy) / sc), lo = (ly * 480 + lx) * 4;
      if (big[o] !== low[lo] || big[o + 1] !== low[lo + 1] || big[o + 2] !== low[lo + 2]) bad++;
    }
    return { sc, bad, bars, W, H };
  }, [cw, ch]);
  assert.equal(res.sc, scale, `scale for ${cw}x${ch}`);
  assert.equal(res.bad, 0, `${cw}x${ch}: ${res.bad} px are off the ${scale}x grid`);
  assert.equal(res.bars, 0, `${cw}x${ch}: ${res.bars} bar px have the wrong colour`);
  ok(`${cw}x${ch}: integer scale ${scale}, every pixel on the 480x270 grid, bars flat`);
  await page.close();
}

// Outline: a hero body has a 1 px outline pixel in its ramp dark colour just outside the body.
{
  const page = await open('B1');
  const info = await page.evaluate(() => {
    const s = window.__selftest, r = s.renderer;
    r.begin({ camera: { x: 0, y: 0, zoom: 1, view: 'side' }, ambient: [0.5, 0.5, 0.5], lights: [] });
    r.drawShape([{ type: 'rbox', x: 100, y: 100, w: 12, h: 12, r: 2, ramp: 'shell', z: 5, mask: 'outline' },
                 { type: 'rbox', x: 200, y: 100, w: 12, h: 12, r: 2, ramp: 'shell', z: 5 }]);
    r.end();
    const px = r.readPixels(0, 0, 480, 270);
    const at = (x, y) => { const o = (y * 480 + x) * 4; return [px[o], px[o + 1], px[o + 2]]; };
    return { outlined: at(93, 100), plain: at(193, 100), body: at(100, 100), clear: at(10, 10) };
  });
  assert.deepEqual(info.outlined, [0x1a, 0x12, 0x20], 'outline pixel is the ramp dark colour');
  assert.deepEqual(info.plain, info.clear, 'no outline without the mask');
  ok('1 px outline from depth jump, only with the outline mask');
  await page.close();
}

// Palette: strict mode throws on a colour that is not in the palette.
{
  const page = await open('B1');
  const msg = await page.evaluate(() => {
    const r = window.__selftest.renderer;
    r.begin({ camera: { x: 0, y: 0, zoom: 1, view: 'side' } });
    try { r.drawShape({ type: 'circle', x: 5, y: 5, w: 4, palette: '#123456', z: 0 }); } catch (e) { return e.message; }
    return '';
  });
  assert.match(msg, /not in palette/);
  ok('test mode rejects a colour outside the palette');
  await page.close();
}

// Dither is stable: same light and same frame, same pixels, in screen space. Solid view moves with the camera.
{
  const page = await open('B1');
  const r = await page.evaluate(() => {
    const s = window.__selftest, rr = s.renderer;
    const f = (view, x) => { s.draw(0, { x, y: 0, zoom: 1, view }); return rr.frameHash(); };
    return { side0: f('side', 0), side0b: f('side', 0), solid0: f('solid', 0), solid1: f('solid', 1) };
  });
  assert.equal(r.side0, r.side0b);
  assert.notEqual(r.solid0, r.solid1);
  ok('dither pattern is stable in side view and moves with the world in solid view');
  await page.close();
}

// Transition: t=0 is the snapshot, t=1 is the live frame, flash and zoom stay in the palette.
{
  const page = await open('B1');
  const r = await page.evaluate(() => {
    const s = window.__selftest, rr = s.renderer, out = {};
    s.draw(0); out.snap = rr.frameHash(); rr.transition.capture();
    const live = () => s.draw(1.3, { x: 40, y: 0, zoom: 1, view: 'side' });
    rr.transition.clear(); live(); out.live = rr.frameHash();
    rr.transition.set({ t: 0 }); live(); out.t0 = rr.frameHash();
    rr.transition.set({ t: 1 }); live(); out.t1 = rr.frameHash();
    rr.transition.set({ t: 0.5, zoomSnap: 2 }); live(); out.mid = rr.frameHash();
    rr.transition.set({ t: 0.5, zoomSnap: 2, flash: 0.6 }); live();
    out.flash = Array.from(rr.readPixels(0, 0, 480, 270));
    rr.transition.clear();
    return out;
  });
  assert.equal(r.t0, r.snap, 't=0 shows the snapshot');
  assert.equal(r.t1, r.live, 't=1 shows the live frame');
  assert.ok(r.mid !== r.snap && r.mid !== r.live, 'mid frame is a mix');
  const allowed = new Set(paletteFor('B1'));
  const bad = new Set();
  for (let i = 0; i < r.flash.length; i += 4) { const h = hexOf(r.flash, i); if (!allowed.has(h)) bad.add(h); }
  assert.equal(bad.size, 0, 'flash frame colours outside the palette: ' + [...bad].join(','));
  ok('transition: snapshot at 0, live at 1, mix between, flash stays in the palette');
  await page.close();
}

// Context loss and restore: renderer rebuilds and draws the same frame.
{
  const page = await open('B1');
  const r = await page.evaluate(async () => {
    const s = window.__selftest, rr = s.renderer, out = { events: [] };
    rr.on('contextlost', () => out.events.push('lost')); rr.on('contextrestored', () => out.events.push('restored'));
    s.draw(0); out.before = rr.frameHash();
    const ext = rr.gl.getExtension('WEBGL_lose_context');
    ext.loseContext();
    await new Promise((r) => setTimeout(r, 50));
    out.lostFlag = rr.lost;
    s.draw(0); // must not throw while lost
    ext.restoreContext();
    for (let i = 0; i < 100 && rr.lost; i++) await new Promise((r) => setTimeout(r, 50));
    out.lostAfter = rr.lost;
    s.draw(0); out.after = rr.frameHash();
    return out;
  });
  assert.deepEqual(r.events, ['lost', 'restored']);
  assert.equal(r.lostFlag, true); assert.equal(r.lostAfter, false);
  assert.equal(r.after, r.before, 'same frame after restore');
  ok('context lost and restored: renderer rebuilds and draws the same frame');
  await page.close();
}

// Quality ladder and stats.
{
  const page = await open('B1');
  const r = await page.evaluate(() => {
    const s = window.__selftest, rr = s.renderer, ev = [];
    rr.on('quality', (q) => ev.push(q));
    s.draw(0); const st = rr.stats();
    rr.setQuality('low'); s.draw(0);
    return { st, ev, q: rr.stats().quality };
  });
  assert.ok(r.st.shapes > 10 && r.st.drawCalls >= 4);
  assert.deepEqual(r.ev, ['low']); assert.equal(r.q, 'low');
  ok('stats and quality event');
  await page.close();
}

await browser.close();
assert.deepEqual(errors.filter((e) => !/GPU stall|Driver Message/.test(e)), [], 'page errors');
console.log(`render.e2e: ${n} checks passed`);
