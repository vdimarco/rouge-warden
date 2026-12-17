// Touch-only smoke test against the actual game. Uses Chromium's notch override
// and pointer cancellation. A physical phone is still needed for frame pacing.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.env.SITE_URL || 'http://127.0.0.1:8765';
const out = process.env.SHOTS;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
if (out) mkdirSync(out, { recursive: true });
const errors = [];
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (['warning', 'error'].includes(m.type()) && /fallback art|error/i.test(m.text())) errors.push(m.text()); });
  const c = await p.context().newCDPSession(p);
  const shot = name => out && p.screenshot({ path: join(out, name + '.png'), scale: 'css' });
  const step = (n = 2) => p.evaluate(n => window.__hc.step(n), n);
  const screen = () => p.evaluate(() => window.__hc.flow().screen);
  const widget = async id => {
    const box = await p.evaluate(id => window.__hc.ui().find(b => b.id === id)?.css, id);
    assert(box, 'no ' + id);
    return [box.x + box.w / 2, box.y + box.h / 2];
  };
  const tap = async id => { await p.touchscreen.tap(...await widget(id)); await step(1); await step(1); };
  const orient = async (width, height, insets) => {
    await c.send('Emulation.setSafeAreaInsetsOverride', { insets });
    await p.setViewportSize({ width, height });
    await p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    await step();
    const L = await p.evaluate(() => window.__hcApp.st.layout.cssSafe);
    assert.deepEqual(L, { x: insets.left || 0, y: insets.top || 0, w: width - (insets.left || 0) - (insets.right || 0),
      h: height - (insets.top || 0) - (insets.bottom || 0) });
    return L;
  };
  const inside = (r, s) => r.x >= s.x && r.y >= s.y && r.x + r.w <= s.x + s.w && r.y + r.h <= s.y + s.h;
  const check = (rows, safe) => {
    for (const r of rows) {
      assert(inside(r, safe), 'outside safe area ' + JSON.stringify([r, safe]));
      assert(Math.min(r.w, r.h) >= 44 - 0.01, 'small ' + JSON.stringify(r));
    }
  };
  await p.goto(base + '/hollow-crown/?test&seed=3&quality=medium');
  await p.waitForFunction(() => window.__hc);
  await p.evaluate(() => window.__hc.ready);
  const art = await p.evaluate(async () => {
    const { artOf } = await import('/hollow-crown/game/ui/widgets.js');
    const { HEAD_IDS } = await import('/hollow-crown/game/ui/art.js');
    const a = artOf(window.__hcApp.ui);
    const pics = new Set();
    for (const hero of HEAD_IDS) {
      const [x, y, n] = a.uv('portrait:' + hero).large;
      let hash = 0;
      for (let j = y; j < y + n; j++) for (let i = x; i < x + n; i++) {
        const off = 4 * (j * a.w + i);
        hash = Math.imul(hash ^ a.data[off], 16777619);
      }
      pics.add(hash);
    }
    return [a.valley, a.lettering, pics.size, a.emblems];
  });
  assert.deepEqual(art, [true, true, 16, 89]);
  console.log('ok   title, lettering, 16 distinct portraits and 89 ability / item emblems');

  const portrait = [390, 844, { top: 47, bottom: 34 }], landscape = [844, 390, { left: 47, right: 47, bottom: 21 }];
  const sizes = [[320, 568, {}], [568, 320, {}], [768, 1024, {}], [1024, 768, {}], landscape, portrait];
  for (const size of sizes) {
    const safe = await orient(...size);
    const ui = await p.evaluate(() => window.__hc.ui());
    const buttons = ui.filter(b => /^title:menu:/.test(b.id)).map(b => b.css);
    assert.equal(buttons.length, 6);
    check(buttons, safe);
    const words = ui.filter(b => /^title:word/.test(b.id));
    assert.equal(words.length, 2);
    for (const { css: box } of words) assert(inside(box, safe));
    await shot('cover-' + size[0]);
    console.log('ok   touch title', size[0], safe);
  }
  const [x, y] = await widget('title:menu:0');
  const touch = (type, touchPoints) => c.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', [{ x, y, id: 1 }]); await step();
  await touch('touchCancel', []); await step();
  assert.equal(await screen(), 'title', 'system cancellation chose Play');
  await tap('title:menu:4'); await tap('profile:back');
  await tap('title:menu:0'); assert.equal(await screen(), 'side');
  await shot('sides-phone');
  await tap('side:emberhold'); assert.equal(await screen(), 'pick');
  await shot('draft-phone');
  await tap('pick:ready');
  for (let i = 0; i < 12 && await screen() !== 'match'; i++) await step(15);
  assert.equal(await screen(), 'match');
  await step();
  assert.equal(await p.evaluate(() => window.__hcApp.st.overlay), null, 'touch starts on the field');
  const shop = await p.evaluate(() => window.__hcApp.st.tl.buttons.find(b => b.id === 'shop'));
  await p.touchscreen.tap(shop.x + shop.w / 2, shop.y + shop.h / 2);
  await step();
  assert.equal(await p.evaluate(() => window.__hcApp.st.overlay), 'shop');
  await shot('shop-phone');
  await tap('shop:close');
  assert.equal(await p.evaluate(() => window.__hcApp.st.overlay), null);
  console.log('ok   cancelled press, profile, team choice and touch draft');
  for (const size of [landscape, portrait, [768, 1024, {}], [1024, 768, {}], [320, 568, {}], [568, 320, {}]]) {
    const safe = await orient(...size);
    const r = await p.evaluate(() => {
      const h = window.__hc, { tl, touch } = window.__hcApp.st;
      return { touch, hero: h.heroScreen(), buttons: [...tl.abilities, ...tl.buttons, tl.attack, tl.minimap,
        ...(tl.itemsFolded ? [tl.bag] : tl.items)] };
    });
    assert(r.touch);
    check(r.buttons, safe);
    const [fx, fy] = r.hero.feet;
    assert(inside({ x: fx, y: fy, w: 1, h: 1 }, safe));
    const a = r.buttons.find(b => b.id === 'attack');
    const count = await p.evaluate(() => window.__hc.commands().length);
    await p.touchscreen.tap(a.x + a.w / 2, a.y + a.h / 2);
    await step(3);
    assert(await p.evaluate(n => window.__hc.commands().slice(n).some(x => x.type === 'attack' && x.src === 'touch'), count));
    assert.equal(await screen(), 'match');
    await shot('play-' + size[0]);
    console.log('ok   rotation, player visible, touch attack and 44px controls', size[0]);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
