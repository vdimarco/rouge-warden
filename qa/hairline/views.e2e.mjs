// Browser smoke test for the three views. Needs the site on 8765.
//   NODE_PATH=qa/browser/node_modules node qa/hairline/views.e2e.mjs
// Env: SITE_URL, CHROME, SHOTS (folder for side.png, plan.png, solid.png at 3x).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { paletteFor } from '../../public/hairline/engine/core/config.js';

const require = createRequire(new URL('../browser/', import.meta.url));
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user-rouge-warden/bccfd9fd-e619-554f-80f4-6c3e80e82df2/scratchpad/hl';
mkdirSync(SHOTS, { recursive: true });
const exe = process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);

let n = 0;
const ok = (m) => { n++; console.log('ok', m); };
const errors = [];
const browser = await chromium.launch({
  executablePath: exe,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

async function open(view, extra = '') {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  page.on('pageerror', (e) => errors.push(`${view}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${view}: ${m.text()}`); });
  await page.goto(`${SITE}/hairline/?test&scale=3&view=${view}${extra}`);
  await page.evaluate(() => window.__hl.ready);
  return page;
}
const hexOf = (px, i) => '#' + [px[i], px[i + 1], px[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
const allowed = new Set(paletteFor('B1'));

async function checkFrame(page, view) {
  const px = await page.evaluate(() => { window.__hl.frame(); return Array.from(window.__hl.pixels(0, 0, 480, 270)); });
  const seen = new Map();
  for (let i = 0; i < px.length; i += 4) { const h = hexOf(px, i); seen.set(h, (seen.get(h) || 0) + 1); }
  for (const [h, c] of seen) assert.ok(allowed.has(h), `${view}: colour ${h} (${c} px) is not in the B1 palette`);
  assert.ok(seen.size >= 10, `${view}: only ${seen.size} colours`);
  assert.ok(Math.max(...seen.values()) < 480 * 270 * 0.7, `${view}: frame is mostly one colour`);
  return seen.size;
}

for (const view of ['side', 'plan', 'solid']) {
  const page = await open(view);
  await page.evaluate(() => window.__hl.step(45));
  const colours = await checkFrame(page, view);
  await page.locator('#screen').screenshot({ path: `${SHOTS}/${view}.png` });
  ok(`${view}: renders, palette only (${colours} colours), screenshot saved`);

  // The hero reacts to input.
  const s0 = await page.evaluate(() => window.__hl.state().hero);
  const s1 = await page.evaluate(() => { window.__hl.step(30, { right: true, down: true, up: false }); return window.__hl.state().hero; });
  const moved = Math.hypot(s1.x - s0.x, s1.y - s0.y, (s1.z || 0) - (s0.z || 0));
  assert.ok(moved > 8, `${view}: hero moved only ${moved}`);
  ok(`${view}: hero moves with input (${moved.toFixed(1)} px)`);

  // Same seed and same inputs give the same frame hash.
  const run = async () => {
    await page.evaluate(() => { window.__hl.goto(window.__hl.state().view); window.__hl.setSeed(5); });
    return page.evaluate(() => { window.__hl.step(40, { right: true }); window.__hl.step(20, { right: true, jump: true }); return window.__hl.frame().hash; });
  };
  const h1 = await run(), h2 = await run();
  assert.equal(h1, h2, `${view}: frame hash differs between two identical runs`);
  ok(`${view}: deterministic frame hash`);
  await page.close();
}

// Side: jump goes up and lands again.
{
  const page = await open('side');
  const y0 = await page.evaluate(() => { window.__hl.step(30); return window.__hl.state().hero.y; });
  const top = await page.evaluate(() => { window.__hl.step(12, { jump: true }); return window.__hl.state().hero.y; });
  assert.ok(top < y0 - 10, 'jump rises');
  const y1 = await page.evaluate(() => { window.__hl.step(90); return window.__hl.state().hero; });
  assert.ok(y1.ground && y1.y === y0, 'lands on the floor again');
  ok('side: jump rises and lands');
  await page.close();
}

// Keys 1, 2, 3 switch views with the dissolve.
{
  const page = await open('side');
  const hA = await page.evaluate(() => window.__hl.frame().hash);
  await page.keyboard.press('Digit2');
  const st = await page.evaluate(() => window.__hl.state());
  assert.equal(st.view, 'plan');
  assert.equal(st.transition, true, 'transition runs');
  const mid = await page.evaluate(() => { window.__hl.step(15); const f = window.__hl.frame(); return { hash: f.hash, tr: window.__hl.state().transition }; });
  assert.equal(mid.tr, true);
  const done = await page.evaluate(() => { window.__hl.step(20); return { s: window.__hl.state(), hash: window.__hl.frame().hash }; });
  assert.equal(done.s.transition, false, 'transition ends');
  assert.notEqual(mid.hash, done.hash);
  assert.notEqual(hA, done.hash);
  await page.screenshot({ path: `${SHOTS}/transition-end-plan.png` });
  await page.keyboard.press('Digit3');
  await page.evaluate(() => window.__hl.step(40));
  assert.equal(await page.evaluate(() => window.__hl.state().view), 'solid');
  await page.keyboard.press('Digit1');
  await page.evaluate(() => window.__hl.step(40));
  assert.equal(await page.evaluate(() => window.__hl.state().view), 'side');
  await checkFrame(page, 'side-after-switch');
  ok('keys 1, 2, 3 switch views; dither dissolve runs and ends');
  await page.close();
}

// Context loss and restore keeps drawing (renderer and lighting rebuild).
{
  const page = await open('side');
  const hBefore = await page.evaluate(() => { window.__hl.step(10); return window.__hl.frame().hash; });
  await page.evaluate(async () => {
    const gl = window.__hl.renderer.gl, ext = gl.getExtension('WEBGL_lose_context');
    ext.loseContext();
    await new Promise((r) => setTimeout(r, 100));
    ext.restoreContext();
    await new Promise((r) => setTimeout(r, 1500));
  });
  const hAfter = await page.evaluate(() => window.__hl.frame().hash);
  assert.equal(hAfter, hBefore, 'same picture after the context comes back');
  ok('context lost and restored: same frame');
  await page.close();
}

await browser.close();
assert.equal(errors.length, 0, 'console errors:\n' + errors.join('\n'));
ok('no console errors or page errors');
console.log(`views.e2e: ${n} checks passed`);
