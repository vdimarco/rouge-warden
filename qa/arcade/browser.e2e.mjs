// Serve public/ first, then NODE_PATH=qa/browser/node_modules node qa/arcade/browser.e2e.mjs
// ARCADE_URL overrides the site. Set SHOTS to save the shelf and the open index.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = (process.env.ARCADE_URL || 'http://localhost:8765/').replace(/\/?$/, '/');
const SIZES = [
  [1280, 800],
  [390, 844],
  [320, 568],
  [844, 390],
  [768, 1024],
  [1672, 941],
];
const SHOTS = process.env.SHOTS;
const active = '.rail button[aria-pressed="true"]';
const ids = (page, selector) =>
  page.locator(selector).evaluateAll((nodes) => nodes.map((n) => n.dataset.id));
const sorted = (games) => games.map((g) => g.id).sort();
const normalize = (text) => text.replace(/\s+/g, '').toLowerCase();

// A touch must move exactly one cover, even if it crosses much of the screen.
async function swipe(page, direction, vertical = false) {
  const session = await page.context().newCDPSession(page);
  const { width, height } = page.viewportSize();
  const send = (type, fraction) => {
    // Stay clear of the play action on the left and the chapter controls below.
    const x = (vertical ? 0.78 : fraction) * width;
    const y = (vertical ? fraction : 0.6) * height;
    return session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
    });
  };
  try {
    const distance = vertical ? 0.58 : 0.48;
    await send('touchStart', 0.5 + (direction * distance) / 2);
    for (let i = 1; i <= 8; i++) await send('touchMove', 0.5 + direction * distance * (0.5 - i / 8));
    // Release at rest so a Chromium fling does not consume the next button tap.
    await page.waitForTimeout(200);
    await send('touchEnd');
  } finally {
    await session.detach();
  }
}

// The caption may update partway through a scroll. Require a stable snap point
// and its matching launch link before sending the next input.
async function settledChapter(page, index, href) {
  await page.waitForFunction(
    ({ index, href }) => {
      const journey = document.querySelector('#journey');
      return (
        journey?.clientHeight > 0 &&
        journey.scrollHeight > journey.clientHeight &&
        Math.abs(journey.scrollTop - index * journey.clientHeight) <= 1 &&
        document.querySelector('#read')?.getAttribute('href') === href
      );
    },
    { index, href },
  );
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  assert.ok(
    await page
      .locator('#journey')
      .evaluate((el, i) => Math.abs(el.scrollTop - i * el.clientHeight) <= 1, index),
  );
}

// The previous image may remain until the new one loads.
async function selectCover(page, id, action) {
  const old = await page.$('#land img.current');
  try {
    await action();
    await page.waitForFunction(
      ({ id, old }) => {
        const image = document.querySelector('#land img.current');
        return document.body.dataset.id === id && image && image !== old && image.naturalWidth > 0;
      },
      { id, old },
    );
    assert.deepEqual(await ids(page, active), [id]);
    assert.equal(new URL(page.url()).hash, '#game=' + id);
  } finally {
    await old?.dispose();
  }
}

// Executed in the page. Measure individual lines so the padding of a wide title
// doesn't count as a collision. The artwork and copy intentionally overlap.
function inspectCover() {
  const $ = (selector) => document.querySelector(selector);
  const boxes = [],
    problems = [];
  if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('horizontal overflow');
  for (const selector of [
    '#home',
    '#index',
    '#shuffle',
    '#copy h1 span',
    '#copy p',
    '#read',
    '.selector',
  ]) {
    const nodes = document.querySelectorAll(selector);
    if (!nodes.length) problems.push('missing ' + selector);
    for (const el of nodes) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden')
        problems.push('hidden ' + selector);
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
        problems.push(selector + ' outside the viewport');
      for (const [name, b] of boxes) {
        const overlap =
          Math.min(r.right, b.right) - Math.max(r.left, b.left) > 2 &&
          Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 2;
        if (selector !== name && overlap) problems.push(selector + ' overlaps ' + name);
      }
      boxes.push([selector, r]);
    }
  }
  const image = $('#land img.current');
  if (!image?.naturalWidth || !image.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
    problems.push('cover art unavailable');
  const target = $('#read'),
    r = target.getBoundingClientRect();
  if (!target.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
    problems.push('play obscured');
  return {
    title: $('#copy h1').innerText,
    caption: $('#copy p').innerText.trim(),
    href: target.getAttribute('href'),
    origin: new URL(target.href).origin,
    problems,
  };
}

async function exercise(page, touch, width) {
  // Hit-test the real control without waiting for decorative motion to stop.
  const press = async (selector) => {
    const { x, y } = await page.locator(selector).evaluate((el) => {
      el.scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    if (touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  };
  const screenshot = (name) =>
    SHOTS && page.screenshot({ path: path.join(SHOTS, width + '-' + name + '.png') });
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => window.GameSwitch?.GAMES?.length && document.querySelector('#land img.current')?.naturalWidth,
  );
  await page.evaluate(() => document.fonts.ready);
  const games = await page.evaluate(() =>
    window.GameSwitch.GAMES.map(({ id, name, url, labOnly }) => ({ id, name, url, labOnly })),
  );
  const regular = sorted(games.filter((g) => !g.labOnly));
  assert.deepEqual(await ids(page, active), ['fish']);
  assert.equal(await page.getAttribute('#read', 'href'), '/fish/');
  assert.deepEqual((await ids(page, '.rail button[data-id]')).sort(), regular);
  assert.equal(await page.getAttribute('#position', 'aria-expanded'), 'false');
  assert.equal(await page.locator('.rail').isVisible(), false);
  await settledChapter(page, 0, '/fish/');
  await screenshot('browser');

  await selectCover(page, 'tidebreak', async () => {
    if (touch) return swipe(page, 1, true);
    const { width, height } = page.viewportSize();
    await page.mouse.move(width * 0.78, height * 0.6);
    await page.mouse.wheel(0, Math.round(height * 0.65));
  });
  await settledChapter(page, 1, '/tidebreak/');
  await selectCover(page, 'fish', () => page.keyboard.press('PageUp'));
  await settledChapter(page, 0, '/fish/');
  await selectCover(page, 'tidebreak', () => press('#explore'));
  await settledChapter(page, 1, '/tidebreak/');
  await selectCover(page, 'fish', () => page.keyboard.press('PageUp'));
  await settledChapter(page, 0, '/fish/');

  await selectCover(page, 'tidebreak', () => press('#forward'));
  await selectCover(page, 'fish', () => press('#prev'));
  await press('#position');
  await page.locator('.rail').waitFor({ state: 'visible' });
  assert.equal(await page.getAttribute('#position', 'aria-expanded'), 'true');
  await screenshot('browser-rail');
  await selectCover(page, 'tidebreak', () => press('.rail button[data-id="tidebreak"]'));
  await page.locator('.rail').waitFor({ state: 'hidden' });
  assert.equal(await page.getAttribute('#position', 'aria-expanded'), 'false');
  await selectCover(page, 'fish', () => page.keyboard.press('ArrowLeft'));
  if (touch) {
    await selectCover(page, 'tidebreak', () => swipe(page, 1));
    await selectCover(page, 'fish', () => swipe(page, -1));
  }
  await settledChapter(page, 0, '/fish/');
  await press('#shuffle');
  await page.waitForFunction(() => document.body.dataset.id !== 'fish', null, { timeout: 3000 });
  assert.notEqual(await page.getAttribute(active, 'data-id'), 'fish');

  await press('#index');
  await page.waitForSelector('#library[open]');
  const entries = () => ids(page, '#titles button[data-id]:visible');
  assert.deepEqual((await entries()).sort(), sorted(games));
  assert.deepEqual(
    (await page.locator('#titles a').evaluateAll((links) => links.map((a) => a.pathname))).sort(),
    games.map((g) => g.url).sort(),
  );
  const rift = page.locator('#titles button[data-id="riftwalk"]');
  // Enter keyboard navigation before checking the :focus-visible caption.
  await page.keyboard.press('Tab');
  await rift.focus();
  assert.equal(await rift.evaluate((b) => getComputedStyle(b.nextElementSibling).opacity), '1');
  await page.fill('#search', 'Neon Rift');
  assert.deepEqual(await entries(), ['riftwalk']);
  await page.fill('#search', '');
  await screenshot('browser-index');
  const groups = await page
    .locator('#category option')
    .evaluateAll((opts) => opts.filter((o) => o.value).map((o) => o.label));
  assert.ok(groups.includes('Lab') && groups.includes('Cottage'));
  const grouped = [];
  for (const label of groups) {
    await page.selectOption('#category', { label });
    const matches = await entries();
    assert.ok(matches.length, label + ' is empty');
    if (label === 'Lab')
      assert.ok(
        games.filter((g) => g.labOnly).every((g) => matches.includes(g.id)),
        'missing Lab games',
      );
    if (label === 'Cottage') assert.ok(matches.includes('fish') && !matches.includes('stacko'));
    grouped.push(...matches);
  }
  assert.deepEqual(grouped.sort(), sorted(games), 'each game appears in one collection');
  await page.selectOption('#category', '');
  await page.fill('#search', 'stacko');
  assert.deepEqual(await entries(), ['stacko']);
  await press('#titles button[data-id="stacko"]');
  await page.waitForSelector('#library[open]', { state: 'hidden' });
  assert.equal(await page.getAttribute('#read', 'href'), '/stacko/');

  await page.keyboard.press('/');
  await page.waitForSelector('#search:focus');
  await page.fill('#search', 'Lighthouse Keeper');
  assert.deepEqual(await entries(), ['lighthouse-keeper']);
  await selectCover(page, 'lighthouse-keeper', () => page.keyboard.press('Enter'));
  assert.equal(await page.getAttribute('#read', 'href'), '/lighthouse-keeper/');
  await press('#index');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#library').isVisible(), false);

  // Include the Lab-only entries and ambiguous names such as #game=gta.
  const issues = [];
  for (const game of games) {
    if ((await page.getAttribute(active, 'data-id')) !== game.id) {
      await selectCover(page, game.id, () =>
        page.evaluate((id) => {
          location.hash = 'game=' + id;
        }, game.id),
      );
    }
    const cover = await page.evaluate(inspectCover);
    if (normalize(cover.title) !== normalize(game.name)) cover.problems.push('title ' + cover.title);
    if (!cover.caption) cover.problems.push('empty description');
    if (cover.href !== game.url || cover.origin !== new URL(BASE).origin)
      cover.problems.push('launch ' + cover.href);
    if (cover.problems.length) issues.push(game.id + ' — ' + cover.problems.join(', '));
  }
  assert.deepEqual(issues, [], 'cover errors\n' + issues.join('\n'));
  return games.length;
}

const exe = process.env.CHROME || process.env.CHROMIUM_PATH;
const browser = await chromium.launch(exe ? { executablePath: exe } : {});
let failures = 0;
try {
  for (const [width, height] of SIZES) {
    const touch = width < 1000;
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      const count = await exercise(page, touch, width);
      assert.deepEqual(errors, []);
      console.log(
        'ok',
        width + 'x' + height,
        count,
        'covers, links, scrolling, rail, search and collections',
      );
    } catch (error) {
      failures++;
      console.error('FAIL', width + 'x' + height, page.url(), error.message, errors);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
if (failures) process.exitCode = 1;
