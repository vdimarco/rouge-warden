// Light browser check. Needs the site served:
//   python3 -m http.server 8765 --directory public
//   NODE_PATH=qa/browser/node_modules node qa/hairline/light.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), CHROME_PATH (a Chromium binary), SHOTS (folder for PNGs).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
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
    lights: [{ x: 40, y: 224, z: 0, color: '#ffd08a', radius: 400, intensity: 1.3, shadow: true }] };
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

ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close();
console.log(`${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
