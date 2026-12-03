// Light browser check. Needs the site served:
//   python3 -m http.server 8765 --directory public
//   NODE_PATH=qa/browser/node_modules node qa/hairline/light.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), CHROME_PATH (a Chromium binary), SHOTS (folder for PNGs).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
import { keyGeom, keyShadowLevel, LUMA } from '../../public/hairline/engine/light/lightmath.js';
import { QUALITY } from '../../public/hairline/engine/light/quality.js';
const { chromium } = require('playwright');

const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || '';
let fails = 0, passes = 0;
const ok = (c, msg) => { if (c) { passes++; console.log('ok  ', msg); } else { fails++; console.log('FAIL', msg); } };

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try {
    for (const d of fs.readdirSync(base).sort().reverse()) {
      for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
        const p = path.join(base, d, sub);
        if (d.startsWith('chromium-') && fs.existsSync(p)) return p;
      }
    }
  } catch {}
  return undefined;
}

const args = ['--disable-gpu', '--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];
let browser;
try { browser = await chromium.launch({ args }); }
catch (e) {
  const exe = findChrome();
  if (!exe) throw e;
  browser = await chromium.launch({ executablePath: exe, args });
}
const page = await browser.newPage({ viewport: { width: 980, height: 600 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(SITE + '/hairline/engine/light/selftest.html');
await page.waitForFunction(() => window.__lt && document.getElementById('out').textContent === 'ok', null, { timeout: 60000 });

const R = (cfg) => page.evaluate((c) => window.__lt.render(c), cfg);
// Mean luma (0..255) of a patch.
const luma = async (x, y, w = 5, h = 5) => page.evaluate(([x, y, w, h]) => {
  const b = window.__lt.read(x, y, w, h); let s = 0;
  for (let i = 0; i < b.length; i += 4) s += 0.299 * b[i] + 0.587 * b[i + 1] + 0.114 * b[i + 2];
  return s / (b.length / 4);
}, [x, y, w, h]);
const shot = async (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.locator('#c').screenshot({ path: path.join(SHOTS, name + '.png') }); } };

// 1. Basic frame
{
  const a = await R({ scene: 'side', quality: 'high' });
  ok(a.w === 480 && a.h === 270, 'frame is 480x270');
  ok(await page.evaluate(() => window.__lt.offPalette()) === 0, 'every output pixel is a palette colour (side, high)');
  const b = await R({ scene: 'side', quality: 'high' });
  ok(a.hash === b.hash, 'same input gives same frame hash');
  await shot('side-high');
}

// 2. Lit side and shadow side
{
  await R({ scene: 'side', quality: 'high' });
  const lit = await luma(258, 98), dark = await luma(258, 198);
  ok(lit > dark + 8, `wall behind the pillar is in shadow (lit ${lit.toFixed(1)} > shadow ${dark.toFixed(1)})`);
  const left = await luma(137, 224, 4, 4), right = await luma(160, 224, 4, 4);
  ok(left > right + 8, `ball: side toward the lamp is lighter (left ${left.toFixed(1)} > right ${right.toFixed(1)})`);
  for (const q of ['low', 'medium']) {
    await R({ scene: 'side', quality: q });
    const l2 = await luma(258, 98), d2 = await luma(258, 198);
    ok(l2 > d2 + 8, `shadow holds on ${q}`);
    ok(await page.evaluate(() => window.__lt.offPalette()) === 0, `palette only on ${q}`);
  }
  await shot('side-low');
}

// 3. Hero (dynamic occluder) shadow
{
  const cfg = { scene: 'side', quality: 'high', opts: { ball: false, hero: true, pillar: false, lamp: false, heroX: 120 },
    lights: [{ x: 40, y: 224, z: 0, color: '#ffd08a', radius: 400, intensity: 2.2, shadow: true }] };
  await R(cfg);
  const behind = await luma(158, 222, 4, 4), beside = await luma(158, 200, 4, 4);
  ok(beside > behind + 6, `hero casts a shadow on the wall (clear ${beside.toFixed(1)} > shadow ${behind.toFixed(1)})`);
  await shot('side-hero');
}

// 4. Bloom keeps the pixel count and the palette
{
  const on = await R({ scene: 'side', quality: 'high', bloom: 1 });
  const bufOn = await page.evaluate(() => Array.from(window.__lt.read(0, 0, 480, 270)));
  const palOn = await page.evaluate(() => window.__lt.offPalette());
  const off = await R({ scene: 'side', quality: 'high', bloom: 0 });
  const bufOff = await page.evaluate(() => Array.from(window.__lt.read(0, 0, 480, 270)));
  const palOff = await page.evaluate(() => window.__lt.offPalette());
  ok(on.w === off.w && on.h === off.h && bufOn.length === bufOff.length && bufOn.length === 480 * 270 * 4, 'bloom does not change the pixel count (480x270 both ways)');
  ok(palOn === 0 && palOff === 0, 'bloom output stays in the palette');
  let near = 0, far = 0;
  for (let y = 0; y < 270; y++) for (let x = 0; x < 480; x++) {
    const i = (y * 480 + x) * 4;
    const diff = bufOn[i] !== bufOff[i] || bufOn[i + 1] !== bufOff[i + 1] || bufOn[i + 2] !== bufOff[i + 2];
    const dist = Math.hypot(x - 60, y - 120);
    if (diff) { if (dist < 40) near++; else if (dist > 90) far++; }
  }
  ok(near > 6, `bloom adds a halo near the lamp (${near} pixels changed)`);
  ok(far === 0, `bloom leaves far pixels alone (${far} changed beyond 90 px)`);
  await shot('side-bloom');
}

// 5. Lights: 16 total, 8 shadowed, extras dropped
{
  const many = [];
  for (let i = 0; i < 20; i++) many.push({ x: 30 + i * 22, y: 100 + (i % 3) * 20, z: 0, color: '#ffd08a', radius: 120, intensity: 0.4, shadow: i < 12 });
  await R({ scene: 'side', quality: 'medium', lights: many });
  const st = await page.evaluate(() => window.__lt.lighting.stats());
  ok(st.lights === 16 && st.shadowLights === 8, `16 lights, 8 shadowed (got ${st.lights}, ${st.shadowLights})`);
  ok(await page.evaluate(() => window.__lt.offPalette()) === 0, 'palette only with 16 lights');
}

// 6. Plan view: tall casts a long shadow, low casts a short one
{
  await R({ scene: 'plan', quality: 'high' });
  const tall = await luma(90, 124, 60, 22), low = await luma(330, 124, 60, 22);
  ok(low > tall + 6, `plan: tall block shadow is longer than the low block shadow (low-side ${low.toFixed(1)} > tall-side ${tall.toFixed(1)})`);
  ok(await page.evaluate(() => window.__lt.offPalette()) === 0, 'palette only in plan view');
  await shot('plan');
}

// 7. Solid view: one shadow map plus contact shadow
{
  await R({ scene: 'solid', quality: 'high' });
  const shadow = await luma(252, 130, 6, 6), lit = await luma(252, 190, 6, 6);
  ok(lit > shadow + 6, `solid: shadow map shades the floor behind the box (lit ${lit.toFixed(1)} > shadow ${shadow.toFixed(1)})`);
  ok(await page.evaluate(() => window.__lt.offPalette()) === 0, 'palette only in solid view');
  await shot('solid');
}

// 8. Quality ladder
{
  await page.evaluate(() => { window.__lt.events.length = 0; const l = window.__lt.lighting; l.setQuality('high'); l.setAuto(true); });
  const res = await page.evaluate(() => {
    const l = window.__lt.lighting; let dropAt = -1;
    for (let i = 0; i < 400; i++) { const r = l.frame(20, 0.02); if (r && dropAt < 0) dropAt = i; }
    return { dropAt, q: l.quality, ev: window.__lt.events.slice() };
  });
  ok(res.dropAt >= 99 && res.dropAt <= 135, `ladder drops after about 2 s of slow frames (frame ${res.dropAt})`);
  ok(res.ev.length >= 1 && res.ev[0].level === 'medium' && res.ev[0].reason === 'auto', 'quality event is emitted with the new level');
  const res2 = await page.evaluate(() => {
    const l = window.__lt.lighting; l.setQuality('low');
    for (let i = 0; i < 600; i++) l.frame(30, 0.03);
    return l.quality;
  });
  ok(res2 === 'low', 'player choice Low stays Low');
  const r3 = await R({ scene: 'side', quality: 'high' });
  ok(r3.quality === 'high', 'quality can be raised by the player');
}

// 9. Ambient floor never below 12 percent
{
  await page.evaluate(() => window.__lt.lighting.setAmbient(0, 0, 0, 0));
  const fl = await page.evaluate(() => window.__lt.lighting.state().floor);
  ok(fl >= 0.12, `ambient floor is clamped to 12 percent (got ${fl})`);
  await page.evaluate(() => window.__lt.lighting.setAmbient(0.1, 0.12, 0.18));
}

// 10. Dither rule (AUDIT A4): flat steps, Bayer only in a narrow band at a step boundary.
{
  // Share of the most common colour in a patch, and the share of 4x4 blocks that hold more than one colour.
  const patch = (x, y, w = 16, h = 16) => page.evaluate(([x, y, w, h]) => {
    const b = window.__lt.read(x, y, w, h); const m = new Map();
    for (let i = 0; i < b.length; i += 4) { const k = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2]; m.set(k, (m.get(k) || 0) + 1); }
    return Math.max(...m.values()) / (w * h);
  }, [x, y, w, h]);
  const mixed = (x, y, w, h) => page.evaluate(([x, y, w, h]) => {
    const b = window.__lt.read(x, y, w, h); let mix = 0, n = 0;
    for (let by = 0; by + 4 <= h; by += 4) for (let bx = 0; bx + 4 <= w; bx += 4) {
      const o0 = (by * w + bx) * 4; let same = true;
      for (let j = 0; j < 4 && same; j++) for (let i = 0; i < 4; i++) {
        const o = ((by + j) * w + bx + i) * 4;
        if (b[o] !== b[o0] || b[o + 1] !== b[o0 + 1] || b[o + 2] !== b[o0 + 2]) { same = false; break; }
      }
      n++; if (!same) mix++;
    }
    return mix / n;
  }, [x, y, w, h]);
  // A wall lit by ambient light only is far from a step boundary: one flat colour.
  const flatCfg = { scene: 'side', quality: 'high', bloom: 0, lights: [], ambient: [0.5, 0.5, 0.5], opts: { ball: false, pillar: false, lamp: false } };
  await R(flatCfg);
  let worst = 1;
  for (const [x, y] of [[40, 30], [200, 60], [300, 150], [420, 200]]) worst = Math.min(worst, await patch(x, y));
  ok(worst >= 0.9, `flat lit wall: a 16x16 patch is at least 90 percent one colour (worst ${(worst * 100).toFixed(0)} percent)`);
  // A wall with a light falloff: steps with thin dither bands, not a full-area checker.
  const gradCfg = { scene: 'side', quality: 'high', bloom: 0, opts: { ball: false, pillar: false, lamp: false },
    lights: [{ x: 60, y: 120, z: 0, color: '#ffffff', radius: 420, intensity: 2.2, shadow: false }] };
  await R(gradCfg);
  const mDef = await mixed(16, 16, 448, 224);
  await R({ ...gradCfg, dither: { band: 1 } });
  const mOld = await mixed(16, 16, 448, 224);
  await R({ ...gradCfg, dither: { band: 0 } });
  const mHard = await mixed(16, 16, 448, 224);
  ok(await page.evaluate(() => window.__lt.offPalette()) === 0, 'palette only with hard steps');
  ok(mDef < 0.45 && mDef > mHard, `light falloff: dither stays in bands (mixed 4x4 blocks: ${(mDef * 100).toFixed(0)} percent; hard steps ${(mHard * 100).toFixed(0)}, old full dither ${(mOld * 100).toFixed(0)})`);
  ok(mOld > 0.8 && mOld > mDef * 1.8, 'band 1 brings the old full-area dither back, so the band width is a real control');
  const st = await page.evaluate(() => window.__lt.lighting.state());
  ok(st.dither && st.dither.band === 0 && st.dither.spread === 0, 'the band width is exposed in state()');
  // Coloured light (second cause): an amber lamp on the teal wall still gives flat patches away from the bands.
  await R({ ...gradCfg, lights: [], ambient: [0.62, 0.45, 0.2] });
  const tinted = await patch(200, 60);
  ok(tinted >= 0.9, `coloured ambient light: the palette snap is flat (${(tinted * 100).toFixed(0)} percent one colour)`);
  await shot('dither-bands');
}

// 11. Halo keeps the hue of the lamp (AUDIT L4)
{
  const diffNear = async (cfg, cx, cy, rad) => {
    await R({ ...cfg, bloom: 1 });
    const on = await page.evaluate(() => Array.from(window.__lt.read(0, 0, 480, 270)));
    const pal = await page.evaluate(() => window.__lt.offPalette());
    await R({ ...cfg, bloom: 0 });
    const off = await page.evaluate(() => Array.from(window.__lt.read(0, 0, 480, 270)));
    let n = 0, cyan = 0, grey = 0;
    for (let y = 0; y < 270; y++) for (let x = 0; x < 480; x++) {
      const i = (y * 480 + x) * 4;
      if (on[i] === off[i] && on[i + 1] === off[i + 1] && on[i + 2] === off[i + 2]) continue;
      if (Math.hypot(x - cx, y - cy) > rad) continue;
      n++;
      const r = on[i], g = on[i + 1], b = on[i + 2];
      if (b > r + 30 && g > r + 20) cyan++;
      if (Math.max(r, g, b) - Math.min(r, g, b) < 28) grey++;
    }
    return { n, cyan, grey, pal };
  };
  // The mock lamp is cyan (#3fe0ff), 6 px wide, on the teal wall.
  const h1 = await diffNear({ scene: 'side', quality: 'high' }, 60, 120, 40);
  ok(h1.n >= 12 && h1.cyan === h1.n && h1.grey === 0, `cyan lamp: every halo pixel is cyan, none is grey (${h1.cyan} of ${h1.n}, grey ${h1.grey})`);
  ok(h1.pal === 0, 'halo is palette only');
  // The same lamp in front of the copper ball (a warm surface): the halo must not turn grey.
  const h2 = await diffNear({ scene: 'side', quality: 'high', opts: { lampPos: { x: 150, y: 226 } } }, 150, 226, 30);
  ok(h2.n >= 12 && h2.cyan >= h2.n * 0.95 && h2.grey === 0, `cyan lamp on a copper surface: halo stays cyan (${h2.cyan} of ${h2.n}, grey ${h2.grey})`);
  for (const q of ['low', 'medium']) {
    const h = await diffNear({ scene: 'side', quality: q }, 60, 120, 40);
    ok(h.n >= 8 && h.cyan === h.n, `halo on ${q}: ${h.n} pixels, all cyan`);
  }
  const big = await diffNear({ scene: 'side', quality: 'high', glow: { gain: 4 } }, 60, 120, 60);
  ok(big.n > h1.n, `setGlow gain widens the halo (${h1.n} to ${big.n} pixels)`);
  await R({ scene: 'side', quality: 'high' });
  await shot('halo');
}

// 12. Occluder map: sent only when the list or the origin changes (AUDIT E5)
{
  const heroCfg = (x) => ({ scene: 'side', quality: 'high', opts: { ball: false, hero: true, pillar: false, lamp: false, heroX: x },
    lights: [{ x: 40, y: 224, z: 0, color: '#ffd08a', radius: 400, intensity: 2.2, shadow: true }] });
  const ups = () => page.evaluate(() => window.__lt.lighting.stats().occUploads);
  const a = await R(heroCfg(120)); const u0 = await ups();
  for (let i = 0; i < 5; i++) await R(heroCfg(120));
  const u1 = await ups();
  ok(u1 === u0, `same occluders and origin: no new upload in 5 frames (${u1 - u0})`);
  const b = await R(heroCfg(200)); const u2 = await ups();
  ok(u2 === u1 + 1 && b.hash !== a.hash, 'a moved occluder sends the map once and moves the shadow');
  const a2 = await R(heroCfg(120)); const u3 = await ups();
  ok(u3 === u2 + 1 && a2.hash === a.hash, 'moved back: same frame as before (the old box was cleared)');
  // Same numbers in a new array and new objects: still no upload.
  await R(heroCfg(120));
  ok(await ups() === u3, 'a new list with the same numbers does not send the map');
  const st = await page.evaluate(() => window.__lt.lighting.stats());
  ok(st.drawCalls === 5 && st.passes === 5, `high quality: 5 draw calls in the module (halo seed, 3 spread, light), got ${st.drawCalls}`);
  await R({ scene: 'side', quality: 'low' });
  const stLow = await page.evaluate(() => window.__lt.lighting.stats());
  ok(stLow.drawCalls === 4, `low quality: 4 draw calls (halo seed, 2 spread, light), got ${stLow.drawCalls}`);
  await R({ scene: 'side', quality: 'high' });
}

// ---- Round 4 ----
// Pixels that differ between two frames, inside a box. Returns counts, the colours of the changed pixels (frame A),
// the box of the change, and the count of lone pixels (a changed pixel whose 4 neighbours all have another colour).
const diffOf = async (cfgA, cfgB, box = [0, 0, 480, 270]) => {
  await R(cfgA);
  const pal = await page.evaluate(() => window.__lt.offPalette());
  const A = await page.evaluate(() => Array.from(window.__lt.read(0, 0, 480, 270)));
  await R(cfgB);
  const B = await page.evaluate(() => Array.from(window.__lt.read(0, 0, 480, 270)));
  const key = (b, x, y) => { const i = (y * 480 + x) * 4; return (b[i] << 16) | (b[i + 1] << 8) | b[i + 2]; };
  const cols = new Map(); let n = 0, lone = 0, outside = 0, x0 = 480, y0 = 270, x1 = -1, y1 = -1;
  const mask = new Uint8Array(480 * 270);
  for (let y = 0; y < 270; y++) for (let x = 0; x < 480; x++) {
    if (key(A, x, y) === key(B, x, y)) continue;
    if (x < box[0] || y < box[1] || x >= box[2] || y >= box[3]) { outside++; continue; }
    mask[y * 480 + x] = 1; n++;
    const k = key(A, x, y); cols.set(k, (cols.get(k) || 0) + 1);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    let same = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const qx = x + dx, qy = y + dy; if (qx >= 0 && qy >= 0 && qx < 480 && qy < 270 && key(A, qx, qy) === k) same++; }
    if (!same) lone++;
  }
  const lum = (k) => 0.299 * (k >> 16) + 0.587 * ((k >> 8) & 255) + 0.114 * (k & 255);
  return { n, lone, outside, pal, cols: [...cols.entries()].sort((a, b) => lum(a[0]) - lum(b[0])), box: [x0, y0, x1, y1], mask, A, key, lum };
};

// 13. Halo: flat rings, no dither spray (round 4, finding 1)
{
  // A dim room, so both rings are lighter than the wall. On a bright wall the dim ring does not show.
  const base = { scene: 'side', quality: 'high', lights: [], ambient: [0.12, 0.12, 0.12] };
  const h = await diffOf({ ...base, bloom: 1 }, { ...base, bloom: 0 }, [20, 80, 100, 160]);
  ok(h.n >= 20 && h.cols.length === 2, `halo is two flat colours (${h.cols.length} colours in ${h.n} pixels)`);
  ok(h.lone === 0, `halo has no lone pixel, so no checker (${h.lone})`);
  ok(h.outside === 0 && h.pal === 0, 'halo stays near the lamp and in the palette');
  // The bright ring is inside the dim ring: its mean distance to the lamp is smaller.
  const dist = new Map();
  for (let y = 80; y < 160; y++) for (let x = 20; x < 100; x++) if (h.mask[y * 480 + x]) {
    const k = h.key(h.A, x, y), d = Math.hypot(x + 0.5 - 60, y + 0.5 - 120);
    const e = dist.get(k) || [0, 0, 0]; e[0] += d; e[1]++; e[2] = Math.max(e[2], d); dist.set(k, e);
  }
  const dim = dist.get(h.cols[0][0]), bright = dist.get(h.cols[1][0]);
  ok(bright[0] / bright[1] < dim[0] / dim[1] && bright[2] < dim[2], `bright ring is inside the dim ring (mean ${(bright[0] / bright[1]).toFixed(1)} px and ${(dim[0] / dim[1]).toFixed(1)} px)`);
  const one = await diffOf({ ...base, bloom: 1, glow: { steps: 1 } }, { ...base, bloom: 0 }, [20, 80, 100, 160]);
  ok(one.cols.length === 1 && one.lone === 0, `setGlow steps 1: one ring colour (${one.cols.length})`);
  const three = await diffOf({ ...base, bloom: 1, glow: { steps: 3 } }, { ...base, bloom: 0 }, [20, 80, 100, 160]);
  ok(three.cols.length <= 3 && three.cols.length >= 2 && three.lone === 0, `setGlow steps 3: at most three ring colours (${three.cols.length})`);
  const wide = await diffOf({ ...base, bloom: 1, glow: { radius: 20 } }, { ...base, bloom: 0 }, [0, 60, 140, 190]);
  ok(wide.n > h.n * 1.5 && wide.cols.length === 2, `setGlow radius widens the rings (${h.n} to ${wide.n} pixels)`);
  for (const q of ['low', 'medium']) {
    const hq = await diffOf({ ...base, quality: q, bloom: 1 }, { ...base, quality: q, bloom: 0 }, [20, 80, 100, 160]);
    ok(hq.cols.length === 2 && hq.lone === 0, `halo on ${q}: two flat colours, no lone pixel`);
  }
  const gs = await page.evaluate(() => window.__lt.lighting.state().glow);
  ok(gs && gs.band === 0 && gs.steps === 2, 'glow band 0 and 2 steps are the defaults in state()');
}

// 14. Lit colour stops at the top step of the material ramp (round 4, finding 2)
{
  const hex = (h) => { const v = parseInt(h.slice(1), 16); return 0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255); };
  const maxIn = (x, y, w, h) => page.evaluate(([x, y, w, h]) => {
    const b = window.__lt.read(x, y, w, h); let m = 0; const s = new Set();
    for (let i = 0; i < b.length; i += 4) { m = Math.max(m, 0.299 * b[i] + 0.587 * b[i + 1] + 0.114 * b[i + 2]); s.add((b[i] << 16) | (b[i + 1] << 8) | b[i + 2]); }
    return { m, n: s.size };
  }, [x, y, w, h]);
  for (const k of [2.2, 8, 30]) {
    await R({ scene: 'side', quality: 'high', bloom: 0, opts: { ball: true, hero: true, pillar: false, lamp: false, heroX: 100 },
      lights: [{ x: 110, y: 200, z: 30, color: '#ffffff', radius: 400, intensity: k, shadow: false }, { x: 150, y: 190, z: 40, color: '#ffffff', radius: 400, intensity: k, shadow: false }] });
    const hero = await maxIn(95, 216, 10, 16), ball = await maxIn(137, 213, 26, 26), wall = await maxIn(40, 40, 400, 150);
    ok(hero.m <= hex('#f2e6d0') + 0.5, `light ${k}: hero is never brighter than the top of its ramp (${hero.m.toFixed(1)} of ${hex('#f2e6d0').toFixed(1)})`);
    ok(ball.m <= hex('#ffd08a') + 0.5, `light ${k}: copper is never brighter than the top of its ramp (${ball.m.toFixed(1)} of ${hex('#ffd08a').toFixed(1)})`);
    ok(wall.m <= hex('#b6c2c6') + 0.5, `light ${k}: back wall is never brighter than the top of its ramp (${wall.m.toFixed(1)})`);
    if (k === 8) ok(ball.n >= 3, `light 8: the ball keeps its shading (${ball.n} colours)`);
    ok(await page.evaluate(() => window.__lt.offPalette()) === 0, `light ${k}: palette only`);
  }
  const ts = await page.evaluate(() => window.__lt.lighting.state().tone);
  ok(ts && ts.knee === 0.8, 'tone knee is exposed in state()');
}

// 15. Key light: short hard shadows in plan view (round 4, finding 3)
{
  const base = { scene: 'plan', quality: 'high', bloom: 0, lights: [], ambient: [0.9, 0.9, 0.9], opts: { tallH: 24, lowH: 8 } };
  const key = { dir: 0, length: 0.5, maxLength: 16, steps: 2, tip: 2 };
  const d = await diffOf({ ...base, key }, base);
  ok(d.n > 150 && d.outside === 0 && d.pal === 0, `key light changes ${d.n} pixels, all in the palette`);
  // Light travels to +x. Tall block: x 152..167, y 127..142. Low block: x 312..327.
  const run = (y, xa) => { let n = 0; for (let x = xa; x < xa + 40; x++) if (d.mask[y * 480 + x]) n++; return n; };
  const tall = run(135, 168), low = run(135, 328);
  ok(tall >= 10 && tall <= 12, `24 px block throws a shadow near 11 px (${tall})`);
  ok(low >= 2 && low <= 4 && low < tall, `8 px block throws a shorter shadow (${low})`);
  let wrong = 0, rows = 0;
  for (let y = 0; y < 270; y++) { let any = 0; for (let x = 0; x < 300; x++) if (d.mask[y * 480 + x]) { any = 1; if (x < 168 || x > 180 || y < 127 || y > 142) wrong++; } rows += any; }
  ok(wrong === 0 && rows === 16, `hard edge: the shadow is as high as the block (${rows} rows) and falls only away from the light (${wrong} pixels elsewhere)`);
  ok(d.cols.length === 2 && d.lone === 0, `shadow is two flat colours, no dither (${d.cols.length} colours, ${d.lone} lone pixels)`);
  // Darker than the lit floor, and the tip is the lighter of the two.
  const floor = d.lum(d.key(d.A, 100, 60));
  ok(d.lum(d.cols[1][0]) < floor && d.lum(d.cols[0][0]) < d.lum(d.cols[1][0]), 'both shadow colours are darker than the lit floor');
  ok(d.key(d.A, 169, 135) === d.cols[0][0] && d.key(d.A, 167 + tall, 135) === d.cols[1][0], 'the core is two steps down, the tip one step down');
  const one = await diffOf({ ...base, key: { ...key, steps: 1 } }, base);
  ok(one.cols.length === 1 && one.cols[0][0] === d.cols[1][0], 'steps 1: one colour, one step down');
  const down = await diffOf({ ...base, key: { ...key, dir: Math.PI / 2 } }, base);
  ok(down.box[1] >= 143 && down.box[0] >= 152 && down.n > 150, `dir PI/2: the shadow falls below the blocks (from y ${down.box[1]})`);
  const lowQ = await diffOf({ ...base, quality: 'low', key }, { ...base, quality: 'low' });
  ok(Math.abs(lowQ.n - d.n) <= d.n * 0.25 && lowQ.cols.length <= 2, `low quality keeps the shadow (${lowQ.n} pixels)`);
  // A warm key with intensity lights the floor too; the shadow stays.
  await R({ ...base, key: { ...key, color: '#ffd08a', intensity: 0.6 } });
  const litFloor = await luma(100, 60), shade = await luma(170, 131, 4, 8);
  await R(base);
  ok(litFloor > await luma(100, 60) && shade < litFloor - 6, 'key intensity lights the floor and the shadow stays darker');
  await R({ ...base, key });
  const st = await page.evaluate(() => ({ s: window.__lt.lighting.stats(), k: window.__lt.lighting.state().key }));
  ok(st.s.key === true && st.s.drawCalls === 5 && st.k && st.k.dir === 0, 'the key light adds no draw call and shows in stats() and state()');
  await shot('plan-key');
  await R(base);
  ok((await page.evaluate(() => window.__lt.lighting.stats())).key === false, 'setKeyLight(null) turns it off');
}

// 16. Cone light: a beam in flat steps and a pool on the floor (round 4, finding 4)
{
  const base = { scene: 'side', quality: 'high', bloom: 0, lights: [], ambient: [0.3, 0.3, 0.3], opts: { ball: false, pillar: false, lamp: false } };
  const cone = { kind: 'cone', x: 240, y: 40, dir: Math.PI / 2, cone: 0.8, length: 200, z: 5, steps: 3, color: '#ffd08a', intensity: 1,
    ramp: ['#1a4350', '#1f5a66', '#2b7b86'], light: 0, pool: { color: '#ffd08a', radius: 70, depth: 24, intensity: 2.5 } };
  const d = await diffOf({ ...base, lights: [cone] }, base, [0, 16, 480, 240]);
  ok(d.n > 4000 && d.pal === 0, `cone beam draws on the back wall (${d.n} pixels), palette only`);
  ok(d.cols.length === 3, `beam is three flat steps (${d.cols.length} colours)`);
  ok(d.lone <= d.n * 0.002, `beam has no dither spray (${d.lone} lone pixels of ${d.n})`);
  const want = ['#1a4350', '#1f5a66', '#2b7b86'].map((h) => parseInt(h.slice(1), 16));
  ok(d.cols.every((c) => want.includes(c[0])), 'beam uses its own ramp colours');
  // Bright near the lamp, dimmer at the far end and at the edges.
  const at = (x, y) => d.lum(d.key(d.A, x, y));
  ok(at(240, 60) > at(240, 225), 'beam fades along its length');
  let edgeX = 240; while (d.mask[150 * 480 + edgeX + 1]) edgeX++;
  ok(at(240, 150) > at(edgeX, 150), `beam is dimmer at its edge (x ${edgeX})`);
  let in0 = 0; for (let x = 0; x < 480; x++) if (d.mask[30 * 480 + x]) in0++;
  ok(in0 === 0 && d.box[1] >= 40, 'no beam above the lamp');
  const two = await diffOf({ ...base, lights: [{ ...cone, steps: 2 }] }, base, [0, 16, 480, 240]);
  ok(two.cols.length === 2, `steps 2: two flat colours (${two.cols.length})`);
  // The pool: the floor under the beam is lighter than the floor away from it. The floor is in front of the beam.
  await R({ ...base, lights: [cone] });
  const pool = await luma(232, 241, 16, 3), away = await luma(60, 241, 16, 3);
  const st = await page.evaluate(() => window.__lt.lighting.stats());
  await R(base);
  const before = await luma(232, 241, 16, 3);
  ok(pool > away + 6 && pool > before + 6, `warm pool where the beam meets the floor (pool ${pool.toFixed(1)}, away ${away.toFixed(1)})`);
  ok(st.cones === 1 && st.lights === 0 && st.drawCalls === 5, 'a cone uses no point light slot and no draw call');
  // A beam plane behind the back wall draws nothing on it.
  const hidden = await diffOf({ ...base, lights: [{ ...cone, z: -50, pool: null }] }, base, [0, 16, 480, 240]);
  ok(hidden.n === 0, `a beam behind the wall is hidden (${hidden.n} pixels)`);
  await R({ ...base, lights: [cone] });
  await shot('side-cone');
}

// 17. Dither band: at most a few pixels wide (round 4, finding 1)
{
  const cfg = { scene: 'side', quality: 'high', bloom: 0, opts: { ball: false, pillar: false, lamp: false },
    lights: [{ x: 60, y: 120, z: 0, color: '#ffffff', radius: 420, intensity: 2.2, shadow: false }] };
  // Longest run, along a row, of pixels that differ from both row neighbours: the width of a dither band.
  // Rows near the light row only (y 114 to 126), so the row crosses each band straight on.
  const widest = async (c) => { await R(c); return page.evaluate(() => {
    const b = window.__lt.read(16, 24, 448, 200); let best = 0;
    for (let y = 90; y <= 102; y += 2) { let run = 0;
      for (let x = 1; x < 447; x++) { const o = (y * 448 + x) * 4;
        const eq = (p) => b[o] === b[p] && b[o + 1] === b[p + 1] && b[o + 2] === b[p + 2];
        if (eq(o - 4) || eq(o + 4)) run = 0; else { run++; if (run > best) best = run; } } }
    return best; }); };
  const def = await widest(cfg), old = await widest({ ...cfg, dither: { band: 1 } }), hard = await widest({ ...cfg, dither: { band: 0 } });
  ok(def <= 6, `default: a dither band is at most a few pixels wide (longest alternating run ${def} px)`);
  ok(old > def * 2, `band 1 has no pixel limit (run ${old} px)`);
  ok(hard <= 1, `band 0: hard steps (run ${hard} px)`);
  const s = await page.evaluate(() => { window.__lt.lighting.setDither({ band: 0.25, px: 2 }); return window.__lt.lighting.state().dither; });
  ok(s.px === 2 && s.band === 0.25, 'the pixel limit is exposed in state()');
}

// ---- Round 6 ----
const frame = async (cfg) => { await R(cfg); return page.evaluate(() => Array.from(window.__lt.read(0, 0, 480, 270))); };
const colAt = (b, x, y) => { const i = (y * 480 + x) * 4; return (b[i] << 16) | (b[i + 1] << 8) | b[i + 2]; };
const PLAN6 = { scene: 'plan', bloom: 0, lights: [], ambient: [0.9, 0.9, 0.9], opts: { tallH: 24, lowH: 8 } };

// 18. Key march: 1 px edges for 40 px on High, for 24 px on Medium and Low (round 6, item b)
{
  const blocks = [{ x: 160, y: 135, w: 16, h: 16, height: 24 }, { x: 320, y: 135, w: 16, h: 16, height: 8 }];
  const heightAt = (x, y) => { let h = 0; for (const b of blocks) if (Math.abs(x + 0.5 - b.x) < b.w / 2 && Math.abs(y + 0.5 - b.y) < b.h / 2) h = Math.max(h, b.height); return h; };
  // The shadow mask of the shader against the plain 1-sample-a-pixel walk in lightmath.js.
  const check = async (q, key) => {
    const A = await frame({ ...PLAN6, quality: q, key });
    const st = await page.evaluate(() => window.__lt.lighting.stats());
    const B = await frame({ ...PLAN6, quality: q });
    const g = keyGeom(key, QUALITY[q].keySteps);
    let n = 0, bad = 0, run = 0;
    for (let y = 0; y < 270; y++) for (let x = 0; x < 480; x++) {
      const d = colAt(A, x, y) !== colAt(B, x, y) ? 1 : 0;
      const want = heightAt(x, y) > 0 ? 0 : (keyShadowLevel(heightAt, x, y, 0, g) > 0 ? 1 : 0);
      n += d; if (d !== want) bad++;
      if (y === 135 && x >= 168 && x < 230 && d) run++;
    }
    return { n, bad, run, st };
  };
  const long = { dir: 0, length: 1.74, maxLength: 40, steps: 2, tip: 2 };
  const hi = await check('high', long);
  ok(hi.run === 40 && hi.st.keyStride === 1 && hi.st.keySteps === 40, `High: a 24 px block throws 40 px in 1 px samples (${hi.run} px, stride ${hi.st.keyStride})`);
  ok(hi.bad === 0 && hi.n > 800, `High: every shadow pixel is where the 1 px walk puts it (${hi.bad} wrong of ${hi.n})`);
  // The edge moves one pixel at a time when the length grows.
  let prev = -1, jumps = 0, singles = 0;
  for (let len = 1.0; len <= 1.74; len += 0.04) {
    const r = await check('high', { ...long, length: len, steps: 1 });
    if (prev >= 0) { if (r.run - prev > 1 || r.run < prev) jumps++; if (r.run - prev === 1) singles++; }
    prev = r.run;
  }
  ok(jumps === 0 && singles >= 14, `High: the shadow end moves in 1 px steps up to 40 px (${singles} single steps, ${jumps} jumps)`);
  const diag = await check('high', { dir: 0.75 * Math.PI, length: 1.74, maxLength: 40, steps: 1 });
  ok(diag.bad === 0 && diag.st.keyStride === 1, `High: a diagonal 40 px shadow is exact too (${diag.bad} wrong of ${diag.n})`);
  for (const q of ['medium', 'low']) {
    const r = await check(q, { ...long, maxLength: 24 });
    ok(r.run === 24 && r.bad === 0 && r.st.keyStride === 1, `${q}: 24 px in 1 px samples (${r.run} px, stride ${r.st.keyStride}, ${r.bad} wrong)`);
    const s = await check(q, { dir: -2.2, length: 1.2, maxLength: 24, steps: 1 });
    ok(s.bad === 0 && s.st.keyStride === 1, `${q}: a slanted 24 px shadow is exact (${s.bad} wrong of ${s.n})`);
    const far = await check(q, long);
    ok(far.st.keyStride === 2 && far.bad === 0, `${q}: past 24 px the stride is 2 px and the mask still equals the walk (${far.bad} wrong)`);
  }
  ok(hi.st.drawCalls === 5, `the longer march adds no draw call (${hi.st.drawCalls})`);
  await R({ ...PLAN6, quality: 'high', key: long }); await shot('r6-key-40');
}

// 19. Receive: a noshadow shape still darkens inside a key shadow (round 6, item a)
{
  const key = { dir: 0, length: 1.74, maxLength: 40, steps: 2, tip: 2 };
  // One figure 12 px behind the tall block (inside its shadow), one on the open floor.
  const count = async (mask) => {
    const opts = { tallH: 24, lowH: 8, figs: [{ x: 180, y: 135, w: 10, h: 10, height: 6, mask }, { x: 240, y: 60, w: 10, h: 10, height: 6, mask }] };
    const A = await frame({ ...PLAN6, quality: 'high', key, opts }), B = await frame({ ...PLAN6, quality: 'high', opts });
    let inFig = 0, farFig = 0, cast = 0, darker = 0;
    const lum = (c) => 0.299 * (c >> 16) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255);
    for (let y = 0; y < 270; y++) for (let x = 0; x < 480; x++) if (colAt(A, x, y) !== colAt(B, x, y)) {
      if (x >= 175 && x < 185 && y >= 130 && y < 140) { inFig++; if (lum(colAt(A, x, y)) < lum(colAt(B, x, y))) darker++; }
      else if (x >= 235 && x < 245 && y >= 55 && y < 65) farFig++;
      else if (y < 100) cast++;
    }
    return { inFig, farFig, cast, darker };
  };
  const ns = await count(2), rc = await count(2 | 16), plain = await count(0);
  ok(ns.inFig === 0 && ns.cast === 0, `noshadow alone: the figure does not darken and casts nothing (${ns.inFig}, ${ns.cast})`);
  ok(rc.inFig === 100 && rc.darker === 100, `noshadow + receive: every pixel of the figure in the shadow is darker (${rc.darker} of 100)`);
  ok(rc.cast === 0 && rc.farFig === 0, `noshadow + receive: it still casts nothing, and is unchanged on open floor (${rc.cast}, ${rc.farFig})`);
  ok(plain.inFig === 100 && plain.cast > 0, `a plain shape receives and casts as before (${plain.inFig}, cast ${plain.cast})`);
  const opts = { tallH: 24, lowH: 8, figs: [{ x: 180, y: 135, w: 10, h: 10, height: 6, mask: 18 }] };
  await R({ ...PLAN6, quality: 'high', key, opts });
  ok(await page.evaluate(() => window.__lt.offPalette()) === 0, 'the darkened figure is in the palette');
  await shot('r6-receive');
}

// 20. Glowover: a lamp's halo shows on a noglow shape (round 6, item d)
{
  const dim = { ...PLAN6, ambient: [0.3, 0.3, 0.3], quality: 'high' };
  const halo = async (figMask, lampMask, q = 'high') => {
    const opts = { tallH: 24, lowH: 8, figs: [{ x: 240, y: 60, w: 30, h: 30, height: 6, mask: figMask }], lamps: [{ x: 240, y: 60, w: 2, h: 2, height: 6, color: [63, 224, 255], glow: 255, mask: lampMask }] };
    const A = await frame({ ...dim, quality: q, bloom: 1, opts }), B = await frame({ ...dim, quality: q, bloom: 0, opts });
    let on = 0, off = 0;
    for (let y = 0; y < 270; y++) for (let x = 0; x < 480; x++) if (colAt(A, x, y) !== colAt(B, x, y)) { if (Math.abs(x + 0.5 - 240) < 15 && Math.abs(y + 0.5 - 60) < 15) on++; else off++; }
    return { on, off, pal: await page.evaluate(() => window.__lt.offPalette()) };
  };
  const open = await halo(0, 0), hidden = await halo(8, 0), over = await halo(8, 32), both = await halo(8, 8 | 32);
  ok(open.on > 20, `a lamp on a plain shape has a halo (${open.on} px)`);
  ok(hidden.on === 0, `noglow hides it, as before (${hidden.on} px)`);
  ok(over.on === open.on && over.off === 0 && over.pal === 0, `a glowover lamp shows the same halo on the noglow shape (${over.on} px), in the palette`);
  ok(both.on === over.on, 'the lamp shape can be noglow itself');
  const low = await halo(8, 32, 'low');
  ok(low.on > 0, `glowover holds on Low (${low.on} px)`);
  // A second lamp without the flag, next to the noglow shape, stays hidden on it.
  const opts = { tallH: 24, lowH: 8, figs: [{ x: 240, y: 60, w: 30, h: 30, height: 6, mask: 8 }], lamps: [{ x: 258, y: 60, w: 2, h: 2, height: 6, color: [63, 224, 255], glow: 255, mask: 0 }] };
  const A = await frame({ ...dim, bloom: 1, opts }), B = await frame({ ...dim, bloom: 0, opts });
  let on = 0, off = 0;
  for (let y = 0; y < 270; y++) for (let x = 0; x < 480; x++) if (colAt(A, x, y) !== colAt(B, x, y)) { if (Math.abs(x + 0.5 - 240) < 15 && Math.abs(y + 0.5 - 60) < 15) on++; else off++; }
  ok(on === 0 && off > 10, `a lamp without the flag lights the floor beside the shape, not the shape (${on} on, ${off} beside)`);
  await R({ ...dim, bloom: 1, opts: { tallH: 24, lowH: 8, figs: [{ x: 240, y: 60, w: 30, h: 30, height: 6, mask: 8 }], lamps: [{ x: 240, y: 60, w: 2, h: 2, height: 6, color: [63, 224, 255], glow: 255, mask: 32 }] } });
  await shot('r6-glowover');
}

// 21. Light tint (round 6, item c)
{
  const L = { x: 240, y: 135, z: 40, color: '#ffb23d', radius: 300, intensity: 2.4, shadow: true };
  const lum = LUMA[0] * 1 + LUMA[1] * (0xb2 / 255) + LUMA[2] * (0x3d / 255);
  const h = async (l, extra = {}) => (await R({ scene: 'plan', quality: 'high', lights: [l], ...extra })).hash;
  const plain = await h(L), one = await h({ ...L, tint: 1 }), zero = await h({ ...L, tint: 0 }), grey = await h({ ...L, color: [lum, lum, lum] });
  ok(plain === one, 'tint 1 and no tint field give the same frame');
  ok(zero !== plain, 'tint 0 changes the frame');
  ok(zero === grey, 'tint 0 equals a grey light of the same brightness');
  ok(await page.evaluate(() => window.__lt.offPalette()) === 0, 'a tinted light keeps the palette');
  const cone = { kind: 'cone', x: 240, y: 40, dir: Math.PI / 2, cone: 0.8, length: 200, z: 5, steps: 3, color: '#ffb23d', intensity: 1,
    ramp: ['#1a4350', '#1f5a66', '#2b7b86'], light: 1, pool: { color: '#ffb23d', radius: 70, depth: 24, intensity: 2.5 } };
  const side = { scene: 'side', bloom: 0, ambient: [0.3, 0.3, 0.3] };
  const c1 = await h(cone, side), c0 = await h({ ...cone, tint: 0 }, side), c1b = await h({ ...cone, tint: 1 }, side);
  ok(c1 === c1b && await page.evaluate(() => window.__lt.offPalette()) === 0, 'cone light: tint 1 is the same frame, palette only');
  ok(c0 !== c1, 'cone light: tint 0 changes the lit faces and the pool');
  await shot('r6-tint');
}

// 22. Occluders: only the changed box is sent (round 6, item g)
{
  const occ = (hx) => [{ type: 'rect', x: 160, y: 135, w: 16, h: 16, height: 24 }, { type: 'rect', x: 320, y: 135, w: 16, h: 16, height: 8 }, { type: 'rect', x: hx, y: 200, w: 12, h: 4, height: 14 }];
  const cfg = (hx) => ({ ...PLAN6, quality: 'high', key: { dir: 0, length: 1, maxLength: 24 }, occluders: occ(hx) });
  const stats = () => page.evaluate(() => { const s = window.__lt.lighting.occStats(); return { uploads: s.uploads, bytes: s.bytes }; });
  await R({ ...PLAN6, quality: 'high', occluders: [] });           // clear
  const s0 = await stats();
  const a = await R(cfg(100)); const s1 = await stats();
  for (let i = 0; i < 4; i++) await R(cfg(100));
  const s2 = await stats();
  ok(s2.uploads === s1.uploads && s2.bytes === s1.bytes, 'no change: nothing is sent');
  await R(cfg(100.3)); const s2b = await stats();
  ok(s2b.uploads === s2.uploads, 'a move under a pixel that covers the same pixels sends nothing');
  const b = await R(cfg(103)); const s3 = await stats();
  const first = s1.bytes - s0.bytes, step = s3.bytes - s2b.bytes;
  ok(s3.uploads === s2b.uploads + 1 && step > 0 && step <= 20 * 8 * 2, `a hero step sends its own box: ${step} bytes (the first list sent ${first})`);
  ok(step * 20 < first, 'that is under a twentieth of the first upload');
  ok(a.hash !== b.hash, 'the shadow moved with it');
  const a2 = await R(cfg(100)); ok(a2.hash === a.hash, 'moved back: the same frame as before');
  const st = await page.evaluate(() => window.__lt.lighting.stats());
  ok(st.occBytes === (await stats()).bytes && st.occUploads === (await stats()).uploads, 'stats() carries occUploads and occBytes');
}

ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(`${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
