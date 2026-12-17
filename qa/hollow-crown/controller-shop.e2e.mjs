// Live gamepad binding, channel completion, touch targeting and compact shop regressions.
// SITE_URL=http://127.0.0.1:8874 node qa/hollow-crown/controller-shop.e2e.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { PAD } from '../../public/hollow-crown/engine/input/pad.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const site = process.env.SITE_URL || 'http://127.0.0.1:8765';
async function open(touch) {
  const page = await browser.newPage({ viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(site + '/hollow-crown/?test&quality=low&seed=3');
  await page.waitForFunction(() => window.__hc, null, { timeout: 90000 });
  await page.evaluate(async () => {
    await window.__hc.ready;
    await window.__hc.start({ side: 'veilwood', hero: 'fenna', difficulty: 'easy' });
    window.__hc.step(5);
  });
  return page;
}
async function controller() {
  const p = await open(false);
  await p.evaluate(() => {
    window.pad = { connected: true, mapping: 'standard', index: 0, id: 'test' };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] });
  });
  const step = (buttons = [], axes = [0, 0, 0, 0], n = 1) => p.evaluate(({ buttons, axes, n }) => {
    window.pad.buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: buttons.includes(i) }));
    window.pad.axes = axes;
    const h = window.__hc, a = window.__hcApp, start = h.commands().length;
    h.step(n);
    return { screen: h.flow().screen, overlay: a.st.overlay, focus: a.ui.focus, aim: a.aim,
      mana: h.state().heroes.find((x) => x.self).mana, cmds: h.commands().slice(start).filter((x) => x.src === 'pad') };
  }, { buttons, axes, n });
  const learn = await step([PAD.LT, PAD.X]);
  assert.equal(learn.cmds.find((x) => x.type === 'levelUp')?.did.rank, 1);
  const walk = [-1, 0, -0.5, 0];
  const move = await step([], walk);
  assert(move.cmds.some((x) => x.type === 'move' && x.dir[0] === -1));
  const held = await step([PAD.X], walk);
  assert.equal(held.aim.slot, 'Q');
  assert.equal(held.aim.shape, 'circle');
  const fire = await step([], walk);
  const cast = fire.cmds.find((x) => x.type === 'cast');
  assert(cast?.did.target > 0, JSON.stringify(fire.cmds));
  assert(!fire.cmds.some((x) => x.type === 'move'));
  const done = await step([], walk, 12);
  assert(done.mana < held.mana - 50, 'left stick cancelled an aimed unit cast');
  await step();
  const use = await step([PAD.LB, PAD.X]);
  assert(use.cmds.some((x) => x.type === 'item' && x.slot === 1 && x.did.type === 'cast'));
  assert(!use.cmds.some((x) => x.type === 'cast'));
  await step();
  assert.equal((await step([PAD.UP])).overlay, 'shop');
  await step();
  assert.match((await step([PAD.RIGHT])).focus, /^shop:/);
  await step();
  assert.equal((await step([PAD.B])).overlay, null);
  await step();
  assert.equal((await step([PAD.START])).screen, 'pause');
  await step();
  assert.equal((await step([PAD.START])).screen, 'match');
  console.log('ok   live gamepad learning, simultaneous move and cast, item, shop, pause and resume');
  await p.close();
}
async function phone() {
  const p = await open(true);
  const result = await p.evaluate(() => {
    const h = window.__hc, a = window.__hcApp;
    h.command({ type: 'levelUp', slot: 'Q' });
    const q = a.st.tl.abilities.find((x) => x.id === 'Q');
    const finger = (type, dx) => {
      a.input.handle('pointer' + type, { pointerType: 'touch', pointerId: 8, clientX: q.x + q.w / 2 + dx, clientY: q.y + q.h / 2 });
      h.step(1);
    };
    finger('down', 0); finger('move', -36);
    const preview = { ...a.aim };
    finger('up', -36);
    return { preview, cast: h.commands().find((x) => x.type === 'cast' && x.src === 'touch') };
  });
  assert.equal(result.preview.slot, 'Q');
  assert.equal(result.preview.shape, 'circle');
  assert(result.cast?.did.target > 0, JSON.stringify(result));
  console.log('ok   touch drag previews an ally spell and resolves a living target');
  await p.evaluate(() => {
    const h = window.__hc;
    h.give(6000);
    for (const item of ['copper-knife', 'quilted-vest', 'wick-charm', 'bramble-band', 'roadwalker-boots', 'iron-file']) h.command({ type: 'buy', item });
    h.command({ type: 'shop' });
    h.step(8);
  });
  const step = () => p.evaluate(() => { window.__hc.step(3); });
  const bag = () => p.evaluate(() => window.__hc.state().heroes.find((x) => x.self).items);
  for (const [width, height] of [[390, 844], [844, 390], [320, 568], [568, 320]]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    await step();
    const cells = await p.evaluate(() => window.__hc.ui().filter((w) => w.kind === 'button' && w.id?.startsWith('shop:')));
    const tag = width + 'x' + height;
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/shop-six-' + tag + '.png', scale: 'css' });
    assert.equal(cells.filter((c) => /^shop:(rec|item):/.test(c.id)).length, 25, tag);
    assert.equal(cells.filter((c) => c.id.startsWith('shop:inv:')).length, 6, tag);
    for (let i = 0; i < cells.length; i++) {
      const r = cells[i].css;
      assert(r.x >= 0 && r.y >= 0 && r.w >= 44 && r.h >= 44 && r.x + r.w <= width && r.y + r.h <= height, tag + JSON.stringify(cells[i]));
      for (let j = 0; j < i; j++) {
        const s = cells[j].css;
        assert(!(r.x < s.x + s.w && s.x < r.x + r.w && r.y < s.y + s.h && s.y < r.y + r.h), tag + ' overlap ' + cells[i].id + ' ' + cells[j].id);
      }
    }
    const before = await bag();
    assert.equal(before.length, 6);
    const r = cells.find((c) => c.id === 'shop:inv:6').css;
    await p.touchscreen.tap(r.x + r.w / 2, r.y + r.h / 2);
    await step();
    assert.deepEqual(await bag(), before.slice(0, 5), tag);
    await p.evaluate((item) => { window.__hc.command({ type: 'buy', item }); window.__hc.step(3); }, before[5]);
    console.log('ok   ' + tag + ' all 25 items and 6 sale targets fit, sixth slot sells the right item');
  }
  for (const [width, height] of [[568, 320], [320, 568]]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const results = await p.evaluate(async () => {
      const { HOWTO } = await import('/hollow-crown/game/ui/text.js');
      const { wrap } = await import('/hollow-crown/game/ui/screens/common.js');
      const h = window.__hc, ui = window.__hcApp.ui;
      // Phones teach touch immediately after the objective. Still check every chapter.
      const [goal, mouse, keys, touch, ...rest] = HOWTO;
      return [goal, touch, mouse, keys, ...rest].map((page, i) => {
        h.goto('howto', { page: i });
        const widgets = ui.widgets;
        const panel = widgets.find((w) => w.id === 'howto:panel');
        const expected = page.lines.flatMap((line) => wrap(ui, line, panel.w - 14)).length;
        const lines = widgets.filter((w) => w.id?.startsWith('howto:line:'));
        return { page: page.title, expected, drawn: lines.length,
          clipped: lines.some((w) => w.x + w.w > panel.x + panel.w || w.y + w.h > panel.y + panel.h) };
      });
    });
    for (const r of results) assert(r.drawn === r.expected && !r.clipped, JSON.stringify(r));
    console.log('ok   ' + width + 'x' + height + ' all ' + results.length + ' guide pages fit');
    const clipped = await p.evaluate(async () => {
      const { TIPS } = await import('/hollow-crown/game/ui/text.js');
      const h = window.__hc, ui = window.__hcApp.ui, issues = [];
      for (const size of [3, 5]) for (let draftSeed = 0; draftSeed < TIPS.length; draftSeed++) {
        h.goto('loading', { hero: 'brannoc', side: 'emberhold', bans: ['oriel'], size, draftSeed });
        for (const w of ui.widgets) if (w.id?.startsWith('loading:') && !ui.layout.inside(w)) issues.push({ size, draftSeed, id: w.id });
      }
      return issues;
    });
    assert.deepEqual(clipped, []);
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/loading-' + width + 'x' + height + '.png', scale: 'css' });
    console.log('ok   ' + width + 'x' + height + ' 3v3 and 5v5 lineups and tips fit');
  }
  await p.close();
}
try {
  await controller();
  await phone();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
