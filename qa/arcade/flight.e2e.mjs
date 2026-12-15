// Serve public/ and run NODE_PATH=qa/browser/node_modules node qa/arcade/flight.e2e.mjs
// ARCADE_URL points at a running arcade. CHROME or CHROMIUM_PATH selects Chromium.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = (process.env.ARCADE_URL || 'http://localhost:8765/').replace(/\/?$/, '/');
const cases = [
  { width: 1280, height: 800, touch: false, mode: '3d' },
  { width: 390, height: 844, touch: true, mode: '3d' },
  { width: 360, height: 740, touch: true, mode: 'fallback' },
];

// Observe contexts that the renderer creates. Calling getContext in a check
// could create a fresh WebGL context on a blank canvas and hide a failure.
function observeContexts(blockWebGL) {
  const get = HTMLCanvasElement.prototype.getContext;
  const contexts = new WeakMap();
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const gl = /^(experimental-)?webgl/.test(type);
    if (blockWebGL && gl) return null;
    const context = get.call(this, type, ...args);
    if (gl && context) contexts.set(this, context);
    return context;
  };
  window.hasFlightGL = (canvas) => {
    const gl = contexts.get(canvas);
    return !!gl && !gl.isContextLost() && gl.drawingBufferWidth > 0 && gl.drawingBufferHeight > 0;
  };
}

// Use real coordinates so an overlay blocking a control is a test failure.
async function press(page, selector, touch) {
  const rect = await page.locator(selector).boundingBox();
  assert.ok(rect?.width && rect.height, selector + ' is missing or hidden');
  const x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2;
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

async function swipe(page, direction) {
  const session = await page.context().newCDPSession(page);
  const { width, height } = page.viewportSize();
  const send = (type, y) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: width * 0.78, y: height * y, id: 1 }],
    });
  try {
    // A short swipe must commit one chapter, including the animated remainder.
    await send('touchStart', 0.56);
    for (let i = 1; i <= 7; i++) await send('touchMove', 0.56 - direction * i * 0.025);
    await send('touchEnd');
  } finally {
    await session.detach();
  }
}

// Sample rendered frames at actual scroll positions, independent of frame rate.
async function inFlight(page, mode, early = false) {
  const sample = await page.waitForFunction((early) => {
    const journey = document.querySelector('#journey');
    const progress = journey.scrollTop / journey.clientHeight;
    if (progress < (early ? 0.055 : 0.25) || progress > (early ? 0.42 : 0.75)) return false;
    const layer = document.querySelector('#flight');
    if (layer.hidden || !layer.dataset.mode) return false;
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      return (
        r.width > 0 &&
        r.height > 0 &&
        r.bottom > 0 &&
        r.top < innerHeight &&
        r.right > 0 &&
        r.left < innerWidth &&
        el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
      );
    };
    if (!visible(layer)) return false;
    const canvases = [...layer.querySelectorAll('canvas')];
    return {
      progress,
      mode: layer.dataset.mode,
      hasGL: canvases.some((canvas) => visible(canvas) && window.hasFlightGL(canvas)),
    };
  }, early);
  const frame = await sample.jsonValue();
  await sample.dispose();
  assert.equal(frame.mode, mode, 'wrong renderer at scroll offset ' + frame.progress);
  if (!early) assert.equal(frame.hasGL, mode === '3d', 'unexpected WebGL canvas state');
}

async function landed(page, index) {
  const id = index === 0 ? 'fish' : 'tidebreak';
  await page.waitForFunction(
    ({ index, id }) => {
      const journey = document.querySelector('#journey');
      const image = document.querySelector('#land img.current');
      return (
        journey?.clientHeight > 0 &&
        journey.scrollHeight > journey.clientHeight &&
        Math.abs(journey.scrollTop - index * journey.clientHeight) <= 1 &&
        document.body.dataset.id === id &&
        document.querySelector('#flight')?.hidden &&
        document.querySelector('#read')?.getAttribute('href') === '/' + id + '/' &&
        image?.naturalWidth > 0 &&
        image.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
      );
    },
    { index, id },
  );
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  assert.equal(await page.locator('#flight').isVisible(), false);
  assert.equal(await page.getAttribute('.rail [aria-pressed="true"]', 'data-id'), id);
  assert.ok(
    await page
      .locator('#journey')
      .evaluate((el, i) => Math.abs(el.scrollTop - i * el.clientHeight) <= 1, index),
    'scroll moved after landing',
  );
  if (index || new URL(page.url()).hash) assert.equal(new URL(page.url()).hash, '#game=' + id);
}

// Interrupt a drag with a second finger. A pinch should leave Play usable.
async function pinch(page) {
  const session = await page.context().newCDPSession(page);
  const { width, height } = page.viewportSize();
  const touch = (type, points) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const point = (x, y, id) => ({ x: x * width, y: y * height, id });
  try {
    await touch('touchStart', [point(0.68, 0.72, 1)]);
    await touch('touchMove', [point(0.68, 0.61, 1)]);
    await touch('touchMove', [point(0.68, 0.39, 1)]);
    await page.waitForSelector('#flight:not([hidden])');
    await touch('touchStart', [point(0.68, 0.39, 1), point(0.32, 0.61, 2)]);
    await touch('touchEnd', []);
    await landed(page, 0);
    assert.equal(await page.locator('#copy').evaluate((el) => el.inert), false);
  } finally {
    await session.detach();
  }
}

async function exercise(page, { touch, mode }) {
  const explore = () => press(page, '#explore', touch);
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#journey .stage');
  await landed(page, 0);
  await page.evaluate(() => document.fonts.ready);
  if (mode === '3d') await page.waitForSelector('#flight[data-ready="3d"]', { state: 'attached' });
  const route = () => page.locator('#flight').evaluate((el) => [el.dataset.route, el.dataset.seed]);
  const started = await page.evaluate(() => performance.now());
  await explore();
  await inFlight(page, mode);
  const outward = await route();
  assert.equal(outward[0].split('/').length, 5);
  assert.match(outward[0], /^lake>ruins\//);
  assert.match(outward[1], /^\d+$/);
  await landed(page, 1);
  // Allow a few frames for scroll rounding. The old two-second trip
  // rushed past the exchange. Slow browsers can take extra frames.
  const elapsed = (await page.evaluate(() => performance.now())) - started;
  assert.ok(elapsed >= 2250, 'full journey ended too early at ' + elapsed + 'ms');

  if (touch) {
    await swipe(page, -1);
    await inFlight(page, mode);
    assert.deepEqual(await route(), outward, 'reversing regenerated the crossing');
    await landed(page, 0);
    await pinch(page);
    await swipe(page, 1);
    await inFlight(page, mode);
    await landed(page, 1);
    // Turn back before the next cover has taken over. No skipped games.
    await explore();
    await page.waitForFunction(() => {
      const el = document.querySelector('#journey');
      return el.scrollTop / el.clientHeight > 1.1;
    });
    await swipe(page, -1);
    await landed(page, 1);
    await page.keyboard.press('PageUp');
  } else {
    const { width, height } = page.viewportSize();
    await page.mouse.move(width * 0.78, height * 0.6);
    await page.mouse.wheel(0, -120);
  }
  await inFlight(page, mode);
  const returning = await route();
  if (!touch) assert.deepEqual(returning, outward, 'the return lost its scenery');
  await landed(page, 0);

  // Reverse before the next chapter owns the caption. Never wrap to the end.
  await explore();
  await inFlight(page, mode, true);
  const fresh = await route();
  assert.notEqual(fresh[0], returning[0], 'reused the previous trip');
  assert.notEqual(fresh[1], returning[1], 'reused the previous seed');
  await page.keyboard.press('PageUp');
  await landed(page, 0);

  // Opening search must cancel the current trip and leave the dialog usable.
  await explore();
  await inFlight(page, mode, true);
  await page.keyboard.press('/');
  await page.waitForSelector('#library[open] #search:focus');
  await page.waitForFunction(() => document.querySelector('#flight').hidden);
  await page.fill('#search', 'Reel It In');
  await page.waitForSelector('#titles button[data-id="fish"]');
  await page.keyboard.press('Enter');
  await page.locator('#library').waitFor({ state: 'hidden' });
  await landed(page, 0);

  // An instant jump and a complete animation have the same final state.
  // Watch the hidden attribute to detect even a very brief flash of flight.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  await page.evaluate(() => {
    const layer = document.querySelector('#flight');
    const journey = document.querySelector('#journey');
    window.flightShown = false;
    window.fractionalStep = false;
    journey.addEventListener(
      'scroll',
      () => {
        if (journey.scrollTop > 1 && journey.scrollTop < journey.clientHeight - 1)
          window.fractionalStep = true;
      },
      { passive: true },
    );
    const observer = new MutationObserver((records) => {
      if (!layer.hidden || records.some((r) => r.oldValue === null)) window.flightShown = true;
    });
    observer.observe(layer, { attributeFilter: ['hidden'], attributeOldValue: true });
  });
  await explore();
  await landed(page, 1);
  assert.equal(
    await page.evaluate(() => window.flightShown),
    false,
    'reduced motion showed a flight',
  );
  assert.equal(
    await page.evaluate(() => window.fractionalStep),
    false,
    'reduced motion animated the scroll',
  );
}

const exe = process.env.CHROME || process.env.CHROMIUM_PATH;
const browser = await chromium.launch({
  ...(exe ? { executablePath: exe } : {}),
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
});
try {
  for (const test of cases) {
    const { width, height, touch, mode } = test;
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
      reducedMotion: 'no-preference',
    });
    await context.addInitScript(observeContexts, mode === 'fallback');
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.setDefaultNavigationTimeout(25000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
      await exercise(page, test);
      assert.deepEqual(errors, []);
      console.log('ok', width + 'x' + height, mode, 'travel, reversal, search and reduced motion');
    } catch (error) {
      const state = await page
        .evaluate(() => ({
          id: document.body.dataset.id,
          scroll: document.querySelector('#journey')?.scrollTop,
          mode: document.querySelector('#flight')?.dataset.mode,
          hidden: document.querySelector('#flight')?.hidden,
        }))
        .catch(() => null);
      console.error('FAIL', mode, page.url(), state, errors, error);
      process.exitCode = 1;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
