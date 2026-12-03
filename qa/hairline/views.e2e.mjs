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
// The jump starts on the dais (x 240), where nothing is overhead. Reason for the change: since the A2 jump numbers
// (68 px high) a jump at the spawn point lands on the one way platform 64 px above it, so y did not come back.
{
  const page = await open('side');
  const y0 = await page.evaluate(() => { window.__hl.goto('side', null, { x: 240, y: 208 }); window.__hl.step(30); return window.__hl.state().hero.y; });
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

// E3. Context loss pauses the game. Restore resumes in the same room with the same state.
{
  const page = await open('side');
  const before = await page.evaluate(() => { window.__hl.step(40, { right: true }); const hash = window.__hl.frame().hash; return { hash, s: window.__hl.state() }; });
  assert.equal(before.s.paused, false);
  const lost = await page.evaluate(async () => {
    const gl = window.__hl.renderer.gl, ext = gl.getExtension('WEBGL_lose_context');
    window.__ext = ext;
    ext.loseContext();
    await new Promise((r) => setTimeout(r, 100));
    const stepped = window.__hl.step(25, { right: true, jump: true });      // must do nothing
    window.__hl.frame();                                                     // must not throw
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));    // input is off
    window.__hl.core.input.poll();
    return { stepped, s: window.__hl.state(), right: window.__hl.core.input.down('right'), enabled: window.__hl.core.input.enabled, loop: window.__hl.core.loop.running, cls: document.body.classList.contains('lost') };
  });
  assert.equal(lost.stepped, 0, 'step does nothing while the context is lost');
  assert.equal(lost.s.paused, true);
  assert.equal(lost.right, false, 'a key press is ignored while lost');
  assert.equal(lost.enabled, false);
  assert.equal(lost.loop, false);
  assert.equal(lost.cls, true, 'the page shows the paused note');
  assert.deepEqual({ ...lost.s, paused: false }, before.s, 'the sim did not advance while lost');
  const after = await page.evaluate(async () => {
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }));
    window.__ext.restoreContext();
    await new Promise((r) => setTimeout(r, 1500));
    const s = window.__hl.state();
    return { s, hash: window.__hl.frame().hash, enabled: window.__hl.core.input.enabled, cls: document.body.classList.contains('lost') };
  });
  assert.deepEqual(after.s, before.s, 'state after the restore equals the state before the loss');
  assert.equal(after.hash, before.hash, 'same picture after the context comes back');
  assert.ok(after.enabled && !after.cls);
  const next = await page.evaluate(() => { const n = window.__hl.step(5, { right: true }); return { n, s: window.__hl.state() }; });
  assert.equal(next.n, 5); assert.equal(next.s.tick, before.s.tick + 5); assert.ok(next.s.hero.x > before.s.hero.x, 'the game runs again');
  ok('context lost: sim and input pause; restored: same room, same state, same frame, then it runs on');
  await page.close();
}

// E8. setSeed gives the same world and the same stream as a fresh boot with that seed.
{
  const script = () => {
    window.__hl.step(50, { right: true }); window.__hl.step(25, { right: true, jump: true }); window.__hl.step(45);
    const hash = window.__hl.frame().hash;
    const s = window.__hl.state();
    return { hash, s, next: [window.__hl.core.rng.next(), window.__hl.core.rng.next()] };
  };
  for (const view of ['side', 'solid']) {
    const fresh = await open(view, '&seed=5');
    const a = await fresh.evaluate(script);
    await fresh.close();
    const page = await open(view);                           // boots with seed 1
    const dirty = await page.evaluate(script);               // use up some of stream 1 first
    const b = await page.evaluate((fn) => { window.__hl.setSeed(5); return (0, eval)('(' + fn + ')')(); }, script.toString());
    assert.equal(a.s.seed, 5); assert.equal(b.s.seed, 5);
    assert.deepEqual(b.s, a.s, `${view}: state after setSeed(5) equals a fresh boot with seed 5`);
    assert.deepEqual(b.next, a.next, `${view}: the rng stream continues the same`);
    assert.equal(b.hash, a.hash, `${view}: frame hash after setSeed(5) equals a fresh boot with seed 5`);
    assert.notDeepEqual(dirty.next, a.next, 'seed 1 and seed 5 differ');
    if (view === 'side') assert.notEqual(dirty.hash, a.hash, 'the seed changes the picture (spark positions)');
    await page.close();
  }
  ok('setSeed(n) equals a fresh boot with ?seed=n (state, stream, frame hash)');
}

// E2 and the page shell: normal play has no window.__hl, no debug line, a hint that fades, a whole-number scale.
{
  const LAYOUTS = [
    { w: 390, h: 844, dpr: 3 }, { w: 320, h: 568, dpr: 2 }, { w: 1280, h: 720, dpr: 1 },
    { w: 844, h: 390, dpr: 3 },                               // a phone on its side
    { w: 390, h: 844, dpr: 1 },                               // too few device px for 480 x 270: CSS shrink, see game.js fit()
  ];
  for (const L of LAYOUTS) {
    const ctx = await browser.newContext({ viewport: { width: L.w, height: L.h }, deviceScaleFactor: L.dpr });
    const page = await ctx.newPage();
    const tag = `${L.w}x${L.h}@${L.dpr}`;
    page.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`); });
    await page.goto(`${SITE}/hairline/`);
    await page.waitForFunction(() => { const c = document.getElementById('screen'); return c && c.style.width !== ''; }, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    const info = await page.evaluate(() => {
      const c = document.getElementById('screen'), r = c.getBoundingClientRect(), hint = document.getElementById('hint'), hr = hint.getBoundingClientRect();
      return {
        hl: typeof window.__hl, help: !!document.getElementById('help'), text: document.body.innerText,
        bw: c.width, bh: c.height, x: r.x, y: r.y, w: r.width, h: r.height, iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio,
        hint: { shown: getComputedStyle(hint).display !== 'none', anim: getComputedStyle(hint).animationName, x: hr.x, r: hr.right, b: hr.bottom },
        scroll: document.documentElement.scrollWidth,
      };
    });
    assert.equal(info.hl, 'undefined', `${tag}: window.__hl must not exist in normal play`);
    assert.equal(info.help, false, `${tag}: the debug help line is gone`);
    assert.ok(!/1 side|2 plan|3 3D/.test(info.text), `${tag}: no debug key list`);
    assert.ok(info.hint.shown && info.hint.anim === 'hint-fade', `${tag}: the controls hint shows and has its fade`);
    assert.ok(info.hint.x >= 0 && info.hint.r <= info.iw && info.hint.b <= info.ih, `${tag}: the hint is inside the window`);
    assert.ok(info.scroll <= info.iw, `${tag}: no sideways scroll`);
    assert.ok(info.x >= 0 && info.y >= 0 && info.x + info.w <= info.iw + 0.5 && info.y + info.h <= info.ih + 0.5, `${tag}: canvas inside the window`);
    if (info.iw * info.dpr >= 480 && info.ih * info.dpr >= 270) {
      // The canvas covers the window in device px. The renderer blits 480 x 270 at the largest whole scale, centred.
      assert.equal(info.bw, Math.round(info.iw * info.dpr)); assert.equal(info.bh, Math.round(info.ih * info.dpr));
      const scale = Math.floor(Math.min(info.bw / 480, info.bh / 270));
      assert.ok(scale >= 1, `${tag}: scale ${scale}`);
      // Find the picture in the page: the letterbox bars are one flat colour, the picture is not.
      await page.screenshot({ path: `${SHOTS}/layout-${L.w}x${L.h}@${L.dpr}.png` });      // with the hint, for the report
      await page.evaluate(() => { document.getElementById('hint').style.visibility = 'hidden'; });
      const shot = await page.screenshot();
      const box = await page.evaluate(async (b64) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
        const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
        const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, cv.width, cv.height).data;
        const bar = [d[0], d[1], d[2]];
        let x0 = cv.width, y0 = cv.height, x1 = -1, y1 = -1;
        for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
          const i = (y * cv.width + x) * 4;
          if (Math.abs(d[i] - bar[0]) + Math.abs(d[i + 1] - bar[1]) + Math.abs(d[i + 2] - bar[2]) > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        return { x0, y0, x1, y1, W: cv.width, H: cv.height };
      }, shot.toString('base64'));
      const pw = box.x1 - box.x0 + 1, ph = box.y1 - box.y0 + 1;
      assert.ok(pw <= 480 * scale && ph <= 270 * scale, `${tag}: picture ${pw}x${ph} is larger than ${480 * scale}x${270 * scale}`);
      assert.ok(pw > 480 * (scale - 1) * 1.0 && pw >= 480 * scale * 0.9, `${tag}: picture ${pw} px wide, expected about ${480 * scale} (scale ${scale})`);
      const mx = Math.floor((box.W - 480 * scale) / 2);
      assert.ok(box.x0 >= mx - 1 && box.x1 <= mx + 480 * scale, `${tag}: picture is centred (${box.x0}..${box.x1}, bars ${mx})`);
      ok(`${tag}: no __hl, hint shown, canvas ${info.bw}x${info.bh} device px, whole scale ${scale}, letterboxed and centred`);
    } else {
      assert.equal(info.bw, 480); assert.equal(info.bh, 270);
      assert.ok(info.w <= info.iw && info.h <= info.ih && Math.abs(info.w / info.h - 480 / 270) < 0.02, `${tag}: CSS fit keeps the shape`);
      ok(`${tag}: no __hl, hint shown, too few device px: canvas 480x270 shown at ${info.w}x${info.h} CSS px (not a whole scale)`);
    }
    if (info.bw === 480) await page.screenshot({ path: `${SHOTS}/layout-${L.w}x${L.h}@${L.dpr}.png` });
    // Keys 1, 2, 3 are test shortcuts only. In normal play they must not start a dissolve or throw.
    await page.keyboard.press('Digit2'); await page.keyboard.press('Digit3');
    await page.waitForTimeout(200);
    await ctx.close();
  }
}

await browser.close();
assert.equal(errors.length, 0, 'console errors:\n' + errors.join('\n'));
ok('no console errors or page errors');
console.log(`views.e2e: ${n} checks passed`);
