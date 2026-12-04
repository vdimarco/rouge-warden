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

// extra: more URL options, e.g. '&lit' to use the lighting module in place of the built-in light pass.
async function open(palette, extra = '') {
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${SITE}/hairline/engine/render/selftest.html?test&palette=${palette}${extra}`);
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

// ---- Round 3 ----

// Dither rule (AUDIT A4): flat ramp steps, Bayer only in a narrow band at a step boundary. Both light paths.
for (const [mode, extra] of [['built-in light', ''], ['lighting module', '&lit']]) {
  const page = await open('B1', extra);
  const r = await page.evaluate(() => {
    const s = window.__selftest, rr = s.renderer, out = {};
    const wall = [{ type: 'rbox', x: 240, y: 135, w: 480, h: 270, r: 0, ramp: 'metal', normalMode: 'flat', z: -50 }];
    const draw = (lights, ambient, view = 'side') => {
      rr.begin({ camera: { x: 0, y: 0, zoom: 1, view }, ambient, lights, time: 0 });
      rr.drawShape(wall); rr.end();
      return rr.readPixels(0, 0, 480, 270);
    };
    const top = (px, x, y) => {
      const m = new Map();
      for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const o = ((y + j) * 480 + x + i) * 4; const k = (px[o] << 16) | (px[o + 1] << 8) | px[o + 2]; m.set(k, (m.get(k) || 0) + 1); }
      return Math.max(...m.values()) / 256;
    };
    const mixed = (px) => {
      let mix = 0, n = 0;
      for (let by = 0; by < 268; by += 4) for (let bx = 0; bx < 480; bx += 4) {
        const o0 = (by * 480 + bx) * 4; let same = true;
        for (let j = 0; j < 4 && same; j++) for (let i = 0; i < 4; i++) { const o = ((by + j) * 480 + bx + i) * 4; if (px[o] !== px[o0] || px[o + 1] !== px[o0 + 1] || px[o + 2] !== px[o0 + 2]) { same = false; break; } }
        n++; if (!same) mix++;
      }
      return mix / n;
    };
    // Flat wall, far from a step boundary: three light levels, all three views.
    // 1/7, 3/7 and 5/7 sit in the middle of a ramp step in both light paths (a step is 1/7 or 2/7 of light).
    out.flat = 1;
    for (const view of ['side', 'plan', 'solid']) for (const a of [1 / 7, 3 / 7, 5 / 7]) {
      const px = draw([], [a, a, a], view);
      for (const [x, y] of [[20, 20], [232, 127], [440, 240]]) out.flat = Math.min(out.flat, top(px, x, y));
    }
    // Coloured light on the flat wall: the palette snap must be flat too.
    out.tint = top(draw([], [0.62, 0.45, 0.2]), 232, 127);
    const lamp = [{ x: 240, y: 135, z: 30, color: '#ffffff', radius: 260, intensity: 1.2 }];
    out.def = mixed(draw(lamp, [0.15, 0.15, 0.15]));
    out.set1 = rr.setDither({ band: 1 });
    out.old = mixed(draw(lamp, [0.15, 0.15, 0.15]));
    rr.setDither({ band: 0 });
    out.hard = mixed(draw(lamp, [0.15, 0.15, 0.15]));
    out.back = rr.setDither({ band: 0.25 });
    out.stat = rr.stats().dither;
    return out;
  });
  assert.ok(r.flat >= 0.9, `${mode}: flat lit wall patch is ${(r.flat * 100).toFixed(0)} percent one colour, need 90`);
  assert.ok(r.tint >= 0.9, `${mode}: coloured light patch is ${(r.tint * 100).toFixed(0)} percent one colour, need 90`);
  assert.ok(r.def < 0.45, `${mode}: light falloff has ${(r.def * 100).toFixed(0)} percent mixed 4x4 blocks, need under 45`);
  // Part of the wall is at the darkest step, where no dither can show, so the old look is not 100 percent.
  assert.ok(r.old > 0.5 && r.old > r.def * 1.8, `${mode}: band 1 is the old full-area dither (${(r.old * 100).toFixed(0)} percent, default ${(r.def * 100).toFixed(0)})`);
  assert.ok(r.hard < r.def, `${mode}: band 0 gives hard steps`);
  assert.deepEqual(r.set1, { band: 1 }); assert.deepEqual(r.back, { band: 0.25 }); assert.deepEqual(r.stat, { band: 0.25 });
  ok(`dither rule, ${mode}: flat patch ${(r.flat * 100).toFixed(0)}%, falloff mixed ${(r.def * 100).toFixed(0)}% (hard ${(r.hard * 100).toFixed(0)}%, old ${(r.old * 100).toFixed(0)}%)`);
  await page.close();
}

// Outline rule (AUDIT L5), in all three views and both light paths.
for (const [mode, extra] of [['built-in light', ''], ['lighting module', '&lit']]) {
  const page = await open('B1', extra);
  const res = await page.evaluate(() => {
    const r = window.__selftest.renderer, out = {};
    const DARK = [0x3a, 0x1d, 0x10]; // ramp[0] of 'warm' in B1
    const run = (name, view, zoom, extra, sh = {}) => {
      const draw = (mask) => {
        r.begin({ camera: { x: 0, y: 0, zoom, view }, ambient: [0.5, 0.5, 0.5], lights: [{ x: 240, y: 135, z: 30, color: '#ffffff', radius: 300, intensity: 1 }], time: 0, clear: '#04080c' });
        r.drawShape(extra);
        r.drawShape([{ type: 'rbox', x: 240, y: 135, w: 20, h: 14, r: 0, ramp: 'warm', z: 5, mask, ...sh }]);
        r.end();
        return r.readPixels(0, 0, 480, 270);
      };
      const a = draw('outline'), n = draw('none');
      // Count changed pixels outside the box. (Inside it the mask also turns on the rim light.)
      let ring = 0, dark = 0;
      const hw = 10 * zoom, hh = 7 * zoom;
      for (let y = 0; y < 270; y++) for (let x = 0; x < 480; x++) {
        if (x >= 240 - hw && x < 240 + hw && y >= 135 - hh && y < 135 + hh) continue;
        const i = (y * 480 + x) * 4;
        if (a[i] !== n[i] || a[i + 1] !== n[i + 1] || a[i + 2] !== n[i + 2]) { ring++; if (a[i] === DARK[0] && a[i + 1] === DARK[1] && a[i + 2] === DARK[2]) dark++; }
      }
      out[view + ': ' + name] = [ring, dark];
    };
    const bg = { type: 'rbox', x: 240, y: 135, w: 480, h: 270, ramp: 'bg', normalMode: 'flat', z: -50 };
    const slab = (z, more = {}) => ({ type: 'rbox', x: 240, y: 135, w: 200, h: 100, ramp: 'metal', normalMode: 'flat', z, mask: 'outline', ...more });
    for (const view of ['side', 'plan', 'solid']) {
      run('on the empty background', view, 1, []);
      run('on a plain farther shape', view, 1, [bg]);
      run('on an outlined farther shape', view, 1, [bg, slab(0)]);
      run('on an outlined shape 1 z behind', view, 1, [bg, slab(4)]);
      run('on an outlined shape half a z behind', view, 1, [bg, slab(4.5)]);
      run('on an emissive farther shape', view, 1, [bg, { ...slab(0), mask: 'none', ramp: 'cool', emissive: { color: '#3fe0ff', k: 0.9 } }]);
      run('when the shape itself glows', view, 1, [bg], { emissive: { color: '#ffb23d', k: 0.9 } });
      run('SAME z, same material', view, 1, [bg, slab(5)]);
      run('same z, higher material id', view, 1, [bg, slab(5)], { material: 3 });
      run('zoom 2', view, 2, [bg]);
    }
    return out;
  });
  for (const [name, [ring, dark]] of Object.entries(res)) {
    // A 20 x 14 box has a 68 px ring just outside it (2 * 20 + 2 * 14). At zoom 2 it is 136.
    const want = /SAME z/.test(name) ? 0 : (/zoom 2/.test(name) ? 136 : 68);
    assert.equal(ring, want, `${mode}, ${name}: ${ring} outline px, want ${want}`);
    assert.equal(dark, want, `${mode}, ${name}: ${dark} of ${ring} outline px have the ramp dark colour`);
  }
  ok(`outline rule, ${mode}: closed 1 px ring in ${Object.keys(res).length} cases (3 views; equal z merges unless the material id differs)`);
  await page.close();
}

// Halo (AUDIT L4): a lamp's halo keeps the lamp's hue on a warm wall, small lamps glow, noglow shapes stay clean.
{
  const page = await open('B1', '&lit');
  const r = await page.evaluate(() => {
    const s = window.__selftest, rr = s.renderer, lg = s.lighting, out = {};
    const scene = (lamp) => [
      { type: 'rbox', x: 240, y: 135, w: 480, h: 270, r: 0, ramp: 'warm', normalMode: 'flat', z: -50 },
      { type: 'rbox', x: 120, y: 135, w: lamp.w, h: lamp.h, r: 1, ramp: lamp.ramp, normalMode: 'flat', z: 4, emissive: { color: lamp.color, k: lamp.k } },
      { type: 'rbox', x: 120 + lamp.w / 2 + 3, y: 135, w: 4, h: 8, r: 0, ramp: 'warm', normalMode: 'flat', z: 6, mask: lamp.guard || 'none' },
    ];
    const draw = (lamp, bloom) => {
      lg.setBloom(bloom);
      rr.begin({ camera: { x: 0, y: 0, zoom: 1, view: 'side' }, ambient: [0.45, 0.45, 0.45], lights: [], time: 0 });
      rr.drawShape(scene(lamp)); rr.end();
      return rr.readPixels(0, 0, 480, 270);
    };
    const halo = (lamp) => {
      const on = draw(lamp, 1), off = draw(lamp, 0);
      const o = { n: 0, cyan: 0, warm: 0, grey: 0, guard: 0, far: 0 };
      for (let y = 0; y < 270; y++) for (let x = 0; x < 480; x++) {
        const i = (y * 480 + x) * 4;
        if (on[i] === off[i] && on[i + 1] === off[i + 1] && on[i + 2] === off[i + 2]) continue;
        if (Math.hypot(x - 120, y - 135) > 60) { o.far++; continue; }
        const gx = 120 + lamp.w / 2 + 3;
        if (Math.abs(x + 0.5 - gx) < 2 && Math.abs(y + 0.5 - 135) < 4) o.guard++;
        o.n++;
        const R = on[i], G = on[i + 1], B = on[i + 2];
        if (B > R + 30 && G > R + 20) o.cyan++;
        if (R > B + 30) o.warm++;
        if (Math.max(R, G, B) - Math.min(R, G, B) < 28) o.grey++;
      }
      return o;
    };
    out.big = halo({ w: 10, h: 34, ramp: 'cool', color: '#3fe0ff', k: 0.9 });
    out.small = halo({ w: 6, h: 14, ramp: 'cool', color: '#1596b8', k: 0.5 });
    out.dot = halo({ w: 2, h: 2, ramp: 'cool', color: '#3fe0ff', k: 0.8 });
    out.guard = halo({ w: 10, h: 34, ramp: 'cool', color: '#3fe0ff', k: 0.9, guard: 'noglow' });
    lg.setBloom(1);
    return out;
  });
  for (const k of ['big', 'small', 'dot']) {
    const h = r[k];
    assert.ok(h.n >= 8, `${k} lamp: only ${h.n} halo px`);
    assert.equal(h.cyan, h.n, `${k} lamp: ${h.n - h.cyan} of ${h.n} halo px are not cyan`);
    assert.equal(h.grey, 0, `${k} lamp: ${h.grey} grey halo px`);
    assert.equal(h.far, 0, `${k} lamp: halo reaches beyond 60 px`);
  }
  assert.ok(r.big.n > r.small.n && r.small.n > r.dot.n, `halo size follows the lamp: ${r.big.n}, ${r.small.n}, ${r.dot.n}`);
  assert.ok(r.big.guard > 0, 'a plain shape next to the lamp is covered by the halo');
  assert.equal(r.guard.guard, 0, 'a noglow shape next to the lamp is not covered');
  ok(`halo keeps the hue on a copper wall: big ${r.big.n} px, small ${r.small.n} px, 2 px dot ${r.dot.n} px, all cyan, none grey; noglow holds`);
  await page.close();
}

// Round 4: the frame's key light and cone lights reach the lighting module. The built-in pass ignores both.
{
  const page = await open('B1', '&lit');
  const r = await page.evaluate(() => {
    const s = window.__selftest, rr = s.renderer, lg = s.lighting, out = {};
    const cone = { kind: 'cone', x: 200, y: 40, length: 120, z: 2000, color: '#ffd08a' };
    const pts = []; for (let i = 0; i < 18; i++) pts.push({ x: 20 + i * 20, y: 100, z: 20, color: '#ffd08a', radius: 60, intensity: 0.4 });
    const draw = (view, extra) => {
      const cam = { x: 0, y: 0, zoom: 1, view };
      rr.begin({ camera: cam, time: 0, dt: 1 / 60, ambient: [0.3, 0.32, 0.34], lights: pts.concat([cone]), occluders: [], ...extra });
      rr.drawShape(s.scene(0, cam)); rr.end();
      return { st: lg.stats(), key: lg.state().key, rs: rr.stats() };
    };
    out.plan = draw('plan', { key: { dir: 0.75 * Math.PI, length: 0.5, maxLength: 14 } });
    out.next = draw('plan', {});
    out.side = draw('side', {});
    return out;
  });
  assert.equal(r.plan.st.key, true, 'frame.key turns the key light on');
  assert.ok(Math.abs(r.plan.key.dir - 0.75 * Math.PI) < 1e-9);
  assert.equal(r.next.st.key, false, 'a frame with no key turns it off');
  assert.equal(r.next.key, null);
  assert.equal(r.side.st.cones, 1, 'the cone light reaches the module after 18 point lights');
  assert.equal(r.side.st.lights, 16, 'point lights are still cut to 16');
  assert.equal(r.plan.rs.drawCalls, 8, 'key light and cone add no draw call');
  const page2 = await open('B1');
  const b = await page2.evaluate(() => {
    const s = window.__selftest, rr = s.renderer, cam = { x: 0, y: 0, zoom: 1, view: 'plan' };
    rr.begin({ camera: cam, time: 0, dt: 1 / 60, ambient: [0.3, 0.32, 0.34], key: { dir: 0 }, occluders: [],
      lights: [{ kind: 'cone', x: 200, y: 40, length: 120 }, { x: 100, y: 100, z: 20, color: '#ffd08a', radius: 60, intensity: 1 }] });
    rr.drawShape(s.scene(0, cam)); rr.end();
    return rr.stats();
  });
  assert.equal(b.drawCalls, 4, 'built-in pass: a key and a cone are ignored, no error');
  ok('frame.key and cone lights pass through the renderer to the lighting module; the built-in pass ignores them');
  await page.close(); await page2.close();
}

// Round 4 (integration): setPalette empties the ramp table. A refill to the same number of rows is a new table, and
// the lighting module must get it. Before the fix it kept the old rows when the count was equal (red HUD text in the game).
{
  const page = await open('B1', '&lit');
  const r = await page.evaluate(() => {
    const s = window.__selftest, rr = s.renderer, cam = { x: 0, y: 0, zoom: 1, view: 'side' };
    const hex = (p) => '#' + [p[0], p[1], p[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
    const draw = (c) => {
      rr.begin({ camera: cam, time: 0, dt: 1 / 60, ambient: [1, 1, 1], lights: [], occluders: [] });
      rr.drawShape([{ type: 'rbox', x: 240, y: 135, w: 480, h: 270, r: 0, palette: c, normalMode: 'flat', z: 0, mask: 'noglow' }]); rr.end();
      return { px: hex(rr.readPixels(240, 135, 1, 1)), rows: rr.ramps ? rr.ramps.count : null };
    };
    rr.setPalette('B1'); const a = draw('#ff5a2a');
    rr.setPalette('B1'); const b = draw('#3fe0ff');
    return { a, b };
  });
  assert.equal(r.a.px, '#ff5a2a');
  assert.equal(r.b.px, '#3fe0ff', 'after setPalette the lighting module draws with the new rows, not the old ones');
  ok('setPalette and a refill to the same row count: the lighting module gets the new ramp rows');
  await page.close();
}

// Per-frame work (AUDIT E5, E6) and stats.
{
  const page = await open('B1', '&lit');
  const r = await page.evaluate(() => {
    const s = window.__selftest, rr = s.renderer, lg = s.lighting, out = {};
    const occ = () => [{ type: 'rect', x: 120, y: 221, w: 12, h: 18 }];
    const draw = (cam = { x: 0, y: 0, zoom: 1, view: 'side' }, o = occ()) => {
      rr.begin({ camera: cam, time: 0, dt: 1 / 60, ambient: [0.3, 0.32, 0.34], lights: [{ x: 150, y: 190, z: 20, color: '#3fe0ff', radius: 130, intensity: 1.1, shadow: true }], occluders: o });
      rr.drawShape(s.scene(0, cam)); rr.end();
      const st = rr.stats(); out.cpuSum = (out.cpuSum || 0) + st.cpuMs; out.frames = (out.frames || 0) + 1;
      if (st.cpuMs < st.endMs || st.endMs < 0 || Math.abs(st.cpuMs - st.buildMs - st.endMs) > 1e-6) out.cpuBad = (out.cpuBad || 0) + 1;
    };
    draw(); draw();
    const c0 = rr.ramps.cacheStats(), rows0 = rr.ramps.count, u0 = lg.stats().occUploads;
    for (let i = 0; i < 5; i++) draw();
    const c1 = rr.ramps.cacheStats();
    out.misses = c1.misses - c0.misses; out.hits = c1.hits - c0.hits; out.rows = rr.ramps.count - rows0;
    out.sameUploads = lg.stats().occUploads - u0;
    draw({ x: 1, y: 0, zoom: 1, view: 'side' });
    out.camUploads = lg.stats().occUploads - u0;
    draw({ x: 1, y: 0, zoom: 1, view: 'side' }, [{ type: 'rect', x: 121, y: 221, w: 12, h: 18 }]);
    out.moveUploads = lg.stats().occUploads - u0;
    out.lit = rr.stats();
    return out;
  });
  assert.equal(r.misses, 0, 'ramp lookups miss the cache on a repeated frame');
  assert.ok(r.hits >= 5 * 20, 'ramp lookups hit the cache');
  assert.equal(r.rows, 0);
  assert.equal(r.sameUploads, 0, 'occluder map sent again with no change');
  assert.equal(r.camUploads, 1, 'a camera move of 1 px sends the occluder map once');
  assert.equal(r.moveUploads, 2, 'a moved occluder sends the map once');
  // 1 shape batch + 5 in the lighting module (halo seed, 3 spread, light) + resolve + blit.
  assert.equal(r.lit.drawCalls, 8); assert.equal(r.lit.passes, 8);
  // Round 6: was `endMs > 0`. The page clock moves in 0.1 ms steps and end() can take less than one step, so the
  // old line failed about one run in three. The rule is that cpuMs covers begin to end and holds endMs.
  // Integration, round 6: `cpuMs > 0` on the last frame alone failed too, for the same reason (a whole frame of this small
  // scene can fit inside one 0.1 ms clock step). The rule is now held on every frame of this block: cpuMs is buildMs + endMs
  // (no mark() here), never under endMs, and over the 9 frames the clock has moved.
  assert.ok(r.lit.cpuMs >= r.lit.endMs && r.lit.endMs >= 0, 'cpuMs covers begin to end');
  assert.equal(r.cpuBad || 0, 0, 'cpuMs is buildMs + endMs on every frame');
  assert.ok(r.frames === 9 && r.cpuSum > 0, `no CPU time measured over ${r.frames} frames`);
  assert.ok(r.lit.passMs.bloom >= 0 && r.lit.passMs.light >= 0);
  const page2 = await open('B1');
  const b = await page2.evaluate(() => { const s = window.__selftest; s.draw(0); return s.renderer.stats(); });
  assert.equal(b.drawCalls, 4); assert.equal(b.passes, 4); // shape batch, built-in light, resolve, blit
  // Context loss with the lighting module: both rebuild, the occluder map is sent again, the frame is the same.
  const page3 = await open('B1', '&lit');
  const c = await page3.evaluate(async () => {
    const s = window.__selftest, rr = s.renderer, out = {};
    const draw = () => {
      rr.begin({ camera: { x: 0, y: 0, zoom: 1, view: 'side' }, time: 0, ambient: [0.3, 0.32, 0.34], lights: [{ x: 150, y: 190, z: 20, color: '#3fe0ff', radius: 130, intensity: 1.1, shadow: true }], occluders: [{ type: 'rect', x: 120, y: 221, w: 12, h: 18 }] });
      rr.drawShape(s.scene(0, {})); rr.end(); return rr.frameHash();
    };
    out.before = draw();
    const ext = rr.gl.getExtension('WEBGL_lose_context');
    ext.loseContext();
    await new Promise((r) => setTimeout(r, 50));
    ext.restoreContext();
    for (let i = 0; i < 100 && rr.lost; i++) await new Promise((r) => setTimeout(r, 50));
    out.lost = rr.lost; out.after = draw(); out.again = draw();
    return out;
  });
  assert.equal(c.lost, false);
  assert.equal(c.after, c.before, 'lit frame after a context restore');
  assert.equal(c.again, c.before);
  await page3.close();
  ok(`no ramp cache miss and no occluder upload on a repeated frame; draw calls ${r.lit.drawCalls} with the lighting module, ${b.drawCalls} without`);
  await page.close(); await page2.close();
}

// ---- Round 6 ----
// Pixels a shape list covers: the frame with the shapes against the frame without them.
const cover = (page, shapes, cam = { x: 0, y: 0, zoom: 1, view: 'side' }) => page.evaluate(([shapes, cam]) => {
  const rr = window.__selftest.renderer;
  const bg = { type: 'rbox', x: 240, y: 135, w: 600, h: 400, r: 0, ramp: 'bg', normalMode: 'flat', z: -50 };
  const frame = (list) => { rr.begin({ camera: cam, time: 0, ambient: [0.6, 0.6, 0.6], lights: [] }); rr.drawShape([bg, ...list]); rr.end(); return rr.readPixels(0, 0, 480, 270); };
  const A = frame(shapes), B = frame([]);
  const px = []; let x0 = 480, y0 = 270, x1 = -1, y1 = -1;
  for (let y = 0; y < 270; y++) for (let x = 0; x < 480; x++) {
    const i = (y * 480 + x) * 4;
    if (A[i] !== B[i] || A[i + 1] !== B[i + 1] || A[i + 2] !== B[i + 2]) { px.push(x + ',' + y); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  return { n: px.length, px, box: [x0, y0, x1, y1] };
}, [shapes, cam]);
const flat = { ramp: 'warm', normalMode: 'flat', z: 5 };

// Poly snap (round 5 report from the solid view): a poly whose centre is a whole pixel covers the pixels its
// points say, whatever its size. Before, the centre moved half a pixel when the size was odd.
{
  const page = await open('B1');
  const cells = (x0, y0, w, h) => { const o = []; for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) o.push(x + ',' + y); return o; };
  const a = await cover(page, [{ ...flat, type: 'poly', x: 100, y: 50, pts: [0, 0, 3, 0, 3, 2, 0, 2] }]);
  assert.deepEqual(a.px, cells(100, 50, 3, 2), 'a 3 by 2 poly from a whole-pixel corner');
  const b = await cover(page, [{ ...flat, type: 'poly', x: 100, y: 50, pts: [-2, -2, 2, -2, 2, 2, -2, 2] }]);
  assert.deepEqual(b.px, cells(98, 48, 4, 4), 'an even poly about its centre, as before');
  const c = await cover(page, [{ ...flat, type: 'poly', x: 101.5, y: 51, pts: [-1.5, -1, 1.5, -1, 1.5, 1, -1.5, 1] }]);
  assert.deepEqual(c.px, cells(100, 50, 3, 2), 'an odd poly about a half-pixel centre');
  // Every size from 1 to 9 from the same corner: the left and top edges stay on the corner.
  for (let w = 1; w <= 9; w++) for (const h of [1, 2, 5]) {
    const r = await cover(page, [{ ...flat, type: 'poly', x: 60, y: 80, pts: [0, 0, w, 0, w, h, 0, h] }]);
    assert.deepEqual(r.box, [60, 80, 60 + w - 1, 80 + h - 1], `poly ${w} by ${h} from 60,80`);
    assert.equal(r.n, w * h);
  }
  // Two triangles that share an edge and one centre: the pair is the whole rectangle, with no hole on the edge.
  // (8 by 6: no pixel centre lies on the shared edge. A centre exactly on an edge belongs to neither poly; see API.md.)
  const pair = [{ ...flat, type: 'poly', x: 200, y: 100, pts: [0, 0, 8, 0, 0, 6] }, { ...flat, type: 'poly', x: 200, y: 100, pts: [8, 0, 8, 6, 0, 6] }];
  const p = await cover(page, pair);
  assert.deepEqual(p.px, cells(200, 100, 8, 6), 'two triangles with a shared edge');
  // Polys of different sizes that share an edge line up (a 5 px and a 4 px piece of one 9 px strip).
  const strip = await cover(page, [{ ...flat, type: 'poly', x: 300, y: 100, pts: [0, 0, 5, 0, 5, 3, 0, 3] }, { ...flat, type: 'poly', x: 305, y: 100, pts: [0, 0, 4, 0, 4, 3, 0, 3] }]);
  assert.deepEqual(strip.px, cells(300, 100, 9, 3), 'an odd and an even poly side by side');
  // A camera on a whole pixel moves them by that pixel.
  const moved = await cover(page, [{ ...flat, type: 'poly', x: 100, y: 50, pts: [0, 0, 3, 0, 3, 2, 0, 2] }], { x: 7, y: -3, zoom: 1, view: 'side' });
  assert.deepEqual(moved.px, cells(93, 53, 3, 2));
  ok('poly snap: a poly on a whole-pixel centre covers the pixels of its points (sizes 1 to 9, shared edges, camera)');
  await page.close();
}

// Tight quads (round 6): each shape is drawn in a box that fits it. Nothing may be cut off.
{
  const page = await open('B1');
  const near = (v, want, tol, msg) => assert.ok(Math.abs(v - want) <= tol, `${msg}: ${v}, want ${want} +-${tol}`);
  const size = (r) => [r.box[2] - r.box[0] + 1, r.box[3] - r.box[1] + 1];
  const D = Math.PI / 180;
  // A thin box turned 30 degrees: 40 by 6.
  let r = await cover(page, [{ ...flat, type: 'rbox', x: 120, y: 120, w: 40, h: 6, r: 0, rot: 30 * D }]);
  near(r.n, 240, 14, 'turned box area'); near(size(r)[0], 40 * Math.cos(30 * D) + 6 * Math.sin(30 * D), 1.5, 'turned box width'); near(size(r)[1], 40 * Math.sin(30 * D) + 6 * Math.cos(30 * D), 1.5, 'turned box height');
  // Upright and on its side.
  r = await cover(page, [{ ...flat, type: 'rbox', x: 120, y: 120, w: 40, h: 6, r: 0, rot: 90 * D }]);
  assert.deepEqual(size(r), [6, 40]); assert.equal(r.n, 240);
  r = await cover(page, [{ ...flat, type: 'rbox', x: 120, y: 120, w: 41, h: 7, r: 0 }]);
  assert.deepEqual(size(r), [41, 7]); assert.equal(r.n, 287);
  // A long capsule at 45 degrees: length 60 (end to end), thickness 8.
  r = await cover(page, [{ ...flat, type: 'capsule', x: 240, y: 120, w: 60, h: 8, rot: 45 * D }]);
  near(r.n, 52 * 8 + Math.PI * 16, 20, 'capsule area'); near(size(r)[0], 52 * Math.SQRT1_2 + 8, 1.5, 'capsule width'); near(size(r)[1], 52 * Math.SQRT1_2 + 8, 1.5, 'capsule height');
  // A capsule whose h is larger than its w, at three turns: the same count each time (a turn of 90 degrees).
  const tall = [];
  for (const rot of [0, 90, 180]) tall.push(await cover(page, [{ ...flat, type: 'capsule', x: 240, y: 120, w: 4, h: 10, rot: rot * D }]));
  assert.ok(tall[0].n > 0 && tall[0].n === tall[2].n && Math.abs(tall[1].n - tall[0].n) <= 2, `capsule with h over w is whole at each turn (${tall.map((t) => t.n)})`);
  assert.deepEqual(size(tall[1]), size(tall[0]).reverse());
  // Circle and ring keep their full size.
  r = await cover(page, [{ ...flat, type: 'circle', x: 360, y: 120, w: 18 }]);
  assert.deepEqual(size(r), [18, 18]); near(r.n, Math.PI * 81, 10, 'circle area');
  r = await cover(page, [{ ...flat, type: 'ring', x: 360, y: 120, w: 36, h: 7 }]);
  const ringSize = size(r);
  assert.ok(Math.abs(ringSize[0] - ringSize[1]) <= 1 && Math.min(...ringSize) >= 35, `ring is whole (${ringSize})`);
  // A thin slanted poly (a poly has no rot: its points are in screen axes). Its quad is the box of the points.
  r = await cover(page, [{ ...flat, type: 'poly', x: 120, y: 200, pts: [-10, -9, -8, -10, 10, 9, 8, 10] }]);
  near(size(r)[0], 20, 1, 'slanted poly width'); near(size(r)[1], 20, 1, 'slanted poly height'); near(r.n, 56, 8, 'slanted poly area');
  // A poly whose points are all on one side of its centre (the quad still reaches them).
  r = await cover(page, [{ ...flat, type: 'poly', x: 100, y: 230, pts: [20, 4, 30, 4, 30, 14, 20, 14] }]);
  assert.deepEqual(r.box, [120, 234, 129, 243]); assert.equal(r.n, 100);
  // An outline around a turned shape is whole: the outlined shape covers a ring of pixels more than the plain one.
  const plain = await cover(page, [{ ...flat, type: 'rbox', x: 240, y: 200, w: 30, h: 9, r: 2, rot: 15 * D }]);
  const lined = await cover(page, [{ ...flat, type: 'rbox', x: 240, y: 200, w: 30, h: 9, r: 2, rot: 15 * D, mask: 'outline' }]);
  assert.ok(lined.n >= plain.n && size(lined)[0] >= size(plain)[0], 'outline is not cut');
  // Zoom 2: the box grows with the zoom.
  r = await cover(page, [{ ...flat, type: 'rbox', x: 240, y: 135, w: 40, h: 6, r: 0, rot: 30 * D }], { x: 0, y: 0, zoom: 2, view: 'side' });
  near(r.n, 960, 40, 'turned box area at zoom 2');
  ok('tight quads: turned boxes, capsules, circles, rings and polys are whole');
  await page.close();
}

// Perf numbers (round 6): stats() fields, perf(), mark() and the HUD.
{
  const page = await open('B1', '&lit&hud');
  const r = await page.evaluate(async () => {
    const s = window.__selftest, rr = s.renderer, out = {};
    s.draw(0);
    out.stats = rr.stats();
    out.rows = rr.ramps.count;
    const rec = {};
    out.same = rr.perf(rec) === rec; out.perf = { ...rec };
    // mark(): buildMs then starts before the view's own work.
    const busy = () => { let a = 0; const t = performance.now(); while (performance.now() - t < 6) a += Math.sqrt(a + 1); return a; };
    rr.mark(); busy(); s.draw(0); out.marked = rr.stats().buildMs;
    busy(); s.draw(0); out.unmarked = rr.stats().buildMs;
    out.hud = !!rr.hud; out.lines = rr.hud ? rr.hud.lines() : [];
    for (let i = 0; i < 16; i++) s.draw(0);
    const el = document.getElementById('hl-perf');
    out.el = el ? el.textContent : ''; out.style = el ? el.style.color + '|' + el.style.backgroundColor : '';
    out.hashOn = rr.frameHash();
    rr.hud.toggle(false); s.draw(0); out.hidden = el.style.display; out.hashOff = rr.frameHash();
    out.pal = rr.ramps.palette.slice();
    return out;
  });
  assert.equal(r.stats.rampRows, r.rows); assert.equal(r.stats.rampMax, 128);
  assert.ok(r.stats.rampRows > 3 && r.stats.rampRows <= 128);
  assert.ok(r.stats.buildMs >= 0 && r.stats.buildMs <= r.stats.cpuMs + 1e-6, 'buildMs is part of cpuMs');
  assert.equal(r.same, true, 'perf(out) fills and returns out');
  for (const k of ['drawCalls', 'passes', 'shapes', 'buildMs', 'buildPeakMs', 'cpuMs', 'endMs', 'rampRows', 'rampMax', 'quality', 'scale', 'occUploads', 'occBytes']) assert.ok(k in r.perf, 'perf.' + k);
  assert.equal(r.perf.drawCalls, 8); assert.equal(r.perf.rampRows, r.rows); assert.ok(r.perf.buildPeakMs >= r.perf.buildMs);
  assert.ok(r.marked >= 5.5, `mark() starts buildMs before the view's work (${r.marked} ms)`);
  assert.ok(r.unmarked < 5, `without mark() buildMs starts at begin() (${r.unmarked} ms)`);
  assert.equal(r.hud, true, 'the HUD is on with ?test&hud');
  assert.equal(r.lines.length, 6);
  assert.match(r.el, /draw calls 8 {2}passes 8/); assert.match(r.el, /cpu build \d+\.\d\d ms/); assert.match(r.el, new RegExp(`ramp rows ${r.rows} of 128`));
  assert.equal(r.hidden, 'none'); assert.equal(r.hashOn, r.hashOff, 'the HUD is not in the picture');
  const toHex = (c) => '#' + c.match(/\d+/g).slice(0, 3).map((v) => (+v).toString(16).padStart(2, '0')).join('');
  for (const c of r.style.split('|')) assert.ok(r.pal.includes(toHex(c)), `HUD colour ${c} is a palette colour`);
  const page2 = await open('B1');
  const off = await page2.evaluate(() => { const rr = window.__selftest.renderer; return { hud: rr.hud, el: !!document.getElementById('hl-perf'), p: rr.perf() }; });
  assert.equal(off.hud, null, 'no HUD without `hud` in the URL'); assert.equal(off.el, false);
  assert.equal(off.p.occUploads, 0, 'perf() works without the lighting module');
  ok(`perf: stats().buildMs and rampRows (${r.rows} of 128), perf(), mark(), HUD with ?test&hud`);
  await page.close(); await page2.close();
}

// Pooled shape lists (round 6): the picture from toShapes(pose, origin, opts, out) equals the old call.
// A rig is drawn in the first palette that holds its colours (test mode rejects any other colour).
{
  const done = new Set(), bad = [];
  let all = 0;
  for (const pal of ['B1', 'B2', 'B3', 'HUB']) {
    const page = await open(pal);
    const r = await page.evaluate(async (skip) => {
      const A = await import('/hairline/engine/anim/index.js');
      const s = window.__selftest, rr = s.renderer, out = { ids: [], bad: [], all: A.RIG_IDS.length };
      const cam = { x: 0, y: 0, zoom: 1, view: 'side' };
      const draw = (list) => { rr.begin({ camera: cam, time: 0, ambient: [0.5, 0.5, 0.5], lights: [] }); rr.drawShape(s.scene(0, cam)); rr.drawShape(list); rr.end(); return rr.frameHash(); };
      const pooled = [];
      for (const id of A.RIG_IDS) {
        if (skip.includes(id)) continue;
        const rig = A.loadBuiltinRig(id), a = A.createAnimator(rig);
        for (let i = 0; i < 7; i++) a.update(1 / 60);
        const org = { x: 240, y: 150 };
        let h0, h1, h2;
        try { h0 = draw([]); h1 = draw(a.toShapes(a.pose(), org, { facing: -1 })); } catch (e) { if (/not in palette/.test(e.message)) { try { rr.end(); } catch {} continue; } throw e; }
        h2 = draw(a.toShapes(a.pose(), org, { facing: -1 }, pooled));
        out.ids.push(id); if (h1 !== h2 || h1 === h0) out.bad.push(id);
      }
      return out;
    }, [...done]);
    for (const id of r.ids) done.add(id);
    bad.push(...r.bad); all = r.all;
    await page.close();
  }
  assert.deepEqual(bad, [], 'pooled records draw the same frame');
  assert.ok(done.size >= 3 && done.size >= all - 4, `rigs drawn: ${done.size} of ${all}`);
  ok(`pooled toShapes draws the same frame as the old call (${done.size} of ${all} rigs)`);
}

// The game page itself: no view may be a full-area checker (AUDIT L2). Before round 3, 70 to 78 percent of the
// 16x16 patches were checker patches. This reads other owners' scenes, so the limit is loose: 10 percent.
for (const view of ['side', 'plan', 'solid']) {
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${SITE}/hairline/?test&scale=1&view=${view}&quality=high`);
  await page.waitForFunction(() => window.__hl && window.__hl.ready, null, { timeout: 60000 });
  const r = await page.evaluate(async () => {
    await window.__hl.ready;
    window.__hl.step(30, {}); window.__hl.frame();
    const px = window.__hl.pixels(0, 0, 480, 270);
    let chk = 0, flat = 0, n = 0;
    for (let by = 0; by + 16 <= 270; by += 16) for (let bx = 0; bx < 480; bx += 16) {
      let alt = 0; const m = new Map();
      for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
        const o = ((by + j) * 480 + bx + i) * 4; const k = (px[o] << 16) | (px[o + 1] << 8) | px[o + 2];
        m.set(k, (m.get(k) || 0) + 1);
        if (i < 15 && (px[o] !== px[o + 4] || px[o + 1] !== px[o + 5] || px[o + 2] !== px[o + 6])) alt++;
      }
      n++; if (alt >= 120) chk++; if (Math.max(...m.values()) >= 0.9 * 256) flat++;
    }
    return { chk, flat, n, stats: window.__hl.renderer.stats() };
  });
  assert.ok(r.chk <= r.n * 0.1, `game ${view}: ${r.chk} of ${r.n} patches are checker patches`);
  assert.equal(r.stats.drawCalls, 8, `game ${view}: draw calls`);
  ok(`game ${view}: ${r.chk} of ${r.n} patches are checker (${r.flat} are 90% one colour); ${r.stats.shapes} shapes, ${r.stats.drawCalls} draw calls, ${r.stats.passes} passes`);
  await page.close();
}

await browser.close();
assert.deepEqual(errors.filter((e) => !/GPU stall|Driver Message/.test(e)), [], 'page errors');
console.log(`render.e2e: ${n} checks passed`);
