// Layout checks for Hollow Crown (package EI; title checks updated by GI for the G5 title flow) in headless Chromium with SwiftShader.
// Run (site served on 8765): node qa/hollow-crown/layout.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS=<dir> (default games/hollow-crown/log/shots/gi).
// At 1280x720 (desktop), 390x844 and 844x390 (phones at DPR 2, touch):
//  - the canvas fills the window; the low-res target and high-detail pixel scale follow lowResSize;
//  - the title screen's widgets sit inside the safe area and do not overlap; touch buttons are at
//    least 44 css px on their shorter side (desktop mouse rows at least 24); both title words are whole;
//  - PLAY opens the side screen by mouse (desktop) or by a tap (phones); BACK returns;
//    on desktop the keyboard alone (Down, Down, Enter opens Settings; Escape returns) works too.
//  - R6 P6F: in a first match and in the practice, the hint or practice panel, a pinned unit card and a toast
//    do not overlap each other, the ally portraits or the score; the phone card is at most 12% of the
//    height and collapses to one row in a fight. Shots p6f-boxes-*.png.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/gi');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const SIZES = [
  { name: '1280x720', width: 1280, height: 720, dpr: 1, touch: false },
  { name: '390x844', width: 390, height: 844, dpr: 2, touch: true },
  { name: '844x390', width: 844, height: 390, dpr: 2, touch: true },
];

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

async function main() {
  const { lowResSize, canvasDpr } = await import(pathToFileURL(path.join(ROOT, 'public/hollow-crown/engine/render/size.js')).href);
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ARGS });
  fs.mkdirSync(SHOTS, { recursive: true });

  for (const S of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: S.dpr, hasTouch: S.touch, isMobile: S.touch });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(SITE + '/hollow-crown/?test&pixels=high&quality=medium');
    await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
    await page.evaluate(async () => { await window.__hc.ready; window.__hc.step(1); });

    await check(`${S.name}: canvas fills the window at the default player resolution`, async () => {
      const r = await page.evaluate(() => {
        const c = document.getElementById('game').getBoundingClientRect();
        const st = window.__hc.stats(), info = window.__hc.cameraInfo();
        return { c: { x: c.x, y: c.y, w: c.width, h: c.height }, low: st.low, scale: st.scale, info, dpr: devicePixelRatio };
      });
      assert(r.c.x === 0 && r.c.y === 0 && Math.round(r.c.w) === S.width && Math.round(r.c.h) === S.height, 'canvas rect ' + JSON.stringify(r.c));
      const dpr = canvasDpr(S.dpr, 'medium');
      const want = lowResSize(Math.round(S.width * dpr), Math.round(S.height * dpr), { pixelSize: 'high', quality: 'medium' });
      assert(r.low[0] === want.low[0] && r.low[1] === want.low[1] && r.scale === want.scale, `low ${r.low} x${r.scale}, want ${want.low} x${want.scale}`);
      assert(Number.isInteger(want.base) && r.scale >= 1 && Math.abs(r.scale * want.detail - want.base) < 1e-6, 'scale ' + r.scale);
      return `low ${r.low.join('x')} x${r.scale} (DPR ${r.dpr})`;
    });

    await check(`${S.name}: title widgets inside the safe area, no overlaps, touch buttons at least 44 css px`, async () => {
      const r = await page.evaluate(() => ({ w: window.__hc.ui(), L: window.__hc.layout() }));
      const { w, L } = r;
      const inside = (x) => x.x >= L.safe.x && x.y >= L.safe.y && x.x + x.w <= L.safe.x + L.safe.w && x.y + x.h <= L.safe.y + L.safe.h;
      const outside = w.filter((x) => !inside(x));
      assert(!outside.length, 'outside the safe area: ' + outside.map((x) => `${x.kind} ${x.id} ${JSON.stringify(x)}`).join('; '));
      // The G5 title: the two title words and one ui.menu panel with a row each for Play, How to play, Settings.
      const buttons = w.filter((x) => x.kind === 'button' || x.kind === 'row');
      assert(buttons.length >= 3, 'buttons ' + buttons.length);
      // The spec asks 44 css px of touch controls; desktop uses G5's compact mouse rows (common.js), 24 px at least.
      const MIN = S.touch ? 44 : 24;
      const small = buttons.filter((b) => Math.min(b.css.w, b.css.h) < MIN);
      assert(!small.length, 'small buttons: ' + small.map((b) => `${b.id} ${b.css.w.toFixed(1)}x${b.css.h.toFixed(1)}`).join(', '));
      const solid = w.filter((x) => x.kind === 'button' || x.kind === 'row' || x.kind === 'label');
      for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
        assert(!overlap(solid[i], solid[j]), `overlap: ${solid[i].kind} ${solid[i].id} and ${solid[j].kind} ${solid[j].id}`);
      }
      const w1 = w.find((x) => x.id === 'title:word1'), w2 = w.find((x) => x.id === 'title:word2');
      assert(w1 && w2, 'title words missing');
      await page.screenshot({ path: path.join(SHOTS, `gi-title-${S.name}.png`) });
      return `layout ${L.name}, UI ${L.uiW}x${L.uiH} k ${L.k}; ${buttons.length} buttons, smallest ${Math.min(...buttons.map((b) => Math.min(b.css.w, b.css.h))).toFixed(1)} css px`;
    });

    const screen = () => page.evaluate(() => window.__hc.flow().screen);
    await check(`${S.name}: PLAY opens the side screen by ${S.touch ? 'tap' : 'mouse'}, BACK returns`, async () => {
      const press = async (id) => {
        const b = await page.evaluate((i) => window.__hc.ui().find((x) => x.id === i), id);
        assert(b, 'no widget ' + id);
        const x = b.css.x + b.css.w / 2, y = b.css.y + b.css.h / 2;
        if (S.touch) await page.touchscreen.tap(x, y);
        else await page.mouse.click(x, y);
        // One frame reads the press and changes the screen, the next draws the new screen.
        await page.evaluate(() => { window.__hc.step(1); window.__hc.step(1); });
      };
      await press('title:menu:0'); // PLAY
      let s = await screen();
      assert(s === 'side', 'after PLAY: ' + s);
      const back = await page.evaluate(() => window.__hc.ui().find((x) => x.id === 'side:back'));
      assert(back && Math.min(back.css.w, back.css.h) >= (S.touch ? 44 : 24), 'BACK button ' + JSON.stringify(back && back.css));
      await page.screenshot({ path: path.join(SHOTS, `gi-side-${S.name}.png`) });
      await press('side:back');
      s = await screen();
      assert(s === 'title', 'after BACK: ' + s);
      return 'title -> side -> title';
    });

    if (!S.touch) {
      await check(`${S.name}: keyboard only: arrows move the menu, Enter opens, Escape returns`, async () => {
        await page.click('#game', { position: { x: 5, y: S.height - 5 } }).catch(() => {});
        await page.evaluate(() => window.__hc.step(1));
        assert((await screen()) === 'title', 'not on the title: ' + (await screen()));
        // down twice to SETTINGS, then Enter
        for (const k of ['ArrowDown', 'ArrowDown']) { await page.keyboard.press(k); await page.evaluate(() => window.__hc.step(1)); }
        await page.keyboard.press('Enter');
        await page.evaluate(() => { window.__hc.step(1); window.__hc.step(1); });
        const opened = await screen();
        assert(opened === 'settings', 'after Down, Down, Enter: ' + opened);
        await page.keyboard.press('Escape');
        await page.evaluate(() => { window.__hc.step(1); window.__hc.step(1); });
        const s = await screen();
        assert(s === 'title', 'after Escape: ' + s);
        return `opened ${opened}, back to title`;
      });
    }

    // R6 P6F (R5 playtest problem 7): the boxes the player must read never cover each other, the ally
    // portraits or the score. A first match (the hint), a practice match (the panel); in each a pinned
    // unit card and a toast in the toast row. On phones the pinned card is at most 12% of the height and
    // collapses to one row while the player fights.
    const boxesOf = () => page.evaluate(() => {
      const L = window.__hc.layout();
      const ws = window.__hc.ui().filter((w) => w.id && (w.id === 'hint:move' || w.id === 'practice:panel' || w.id === 'card' || w.id === 'hud:refused' || w.id === 'hud:tower' || w.id === 'hud:score' || /^hud:ally:\d+$/.test(w.id)))
        .map((w) => ({ id: w.id, x: w.x, y: w.y, w: w.w, h: w.h }));
      return { L, ws };
    });
    const pinAndToast = (fight) => page.evaluate((fight) => {
      const app = window.__hcApp, m = app.match;
      const ally = m.heroes.find((h) => h.team === m.player.team && h.id !== m.player.id);
      app.st.pinned = ally.id;
      app.st.hud.refuse(0, 'rank');
      if (fight) {
        const foe = m.heroes.find((h) => h.team !== m.player.team);
        m.ctx.events.emit('damaged', { source: m.player.id, target: foe.id, amount: 1 });
      }
      window.__hc.step(1); window.__hc.step(1);
      return { pinned: app.st.pinned, card: !!app.st.card };
    }, fight);
    const noOverlap = (ws) => {
      const box = ws.filter((w) => ['hint:move', 'practice:panel', 'card', 'hud:refused', 'hud:tower'].includes(w.id));
      const fixed = ws.filter((w) => w.id === 'hud:score' || w.id.startsWith('hud:ally:'));
      const bad = [];
      for (let i = 0; i < box.length; i++) {
        for (let j = i + 1; j < box.length; j++) if (overlap(box[i], box[j])) bad.push(`${box[i].id} x ${box[j].id}`);
        for (const f of fixed) if (overlap(box[i], f)) bad.push(`${box[i].id} x ${f.id}`);
      }
      return { bad, box };
    };
    await check(`${S.name}: first match: the hint, a pinned card and a toast do not overlap each other, the ally portraits or the score`, async () => {
      await page.evaluate(async () => {
        await window.__hc.start({ side: 'emberhold', difficulty: 'normal', size: 3, seed: 2 });
        window.__hcApp.st.hint = { t: 0, moved: -1 };
        window.__hc.step(30);
      });
      const pin = await pinAndToast(false);
      const { L, ws } = await boxesOf();
      await page.screenshot({ path: path.join(SHOTS, `p6f-boxes-match-${S.name}.png`) });
      const { bad, box } = noOverlap(ws);
      const ids = box.map((b) => b.id);
      assert(ids.includes('hint:move') && ids.includes('card') && ids.includes('hud:refused'), 'missing boxes: ' + ids.join(', ') + ' ' + JSON.stringify(pin));
      assert(!bad.length, 'overlap: ' + bad.join('; '));
      const card = box.find((b) => b.id === 'card');
      if (S.touch) assert(card.h <= 0.12 * L.uiH, `card ${card.h} of ${L.uiH} UI px (${(100 * card.h / L.uiH).toFixed(1)}%)`);
      return `${box.map((b) => `${b.id} ${b.x},${b.y} ${b.w}x${b.h}`).join('; ')}; card ${(100 * card.h / L.uiH).toFixed(1)}% of the height`;
    });
    if (S.touch) {
      await check(`${S.name}: the pinned card collapses to one row while the player fights`, async () => {
        await pinAndToast(true);
        const { L, ws } = await boxesOf();
        const card = ws.find((w) => w.id === 'card');
        assert(card && card.h <= 14, 'card in a fight ' + JSON.stringify(card));
        return `card ${card.h} UI px (${(100 * card.h / L.uiH).toFixed(1)}%) in a fight`;
      });
    }
    await check(`${S.name}: practice: the panel, a pinned card and a toast do not overlap each other, the ally portraits or the score; no hint`, async () => {
      await page.evaluate(async () => {
        const app = window.__hcApp;
        await app.practice.start({ side: 'emberhold', seed: 3 });
        app.st.hint = { t: 0, moved: -1 }; // main.js drops the hint in practice
        window.__hc.step(30);
      });
      await pinAndToast(false);
      const { ws } = await boxesOf();
      await page.screenshot({ path: path.join(SHOTS, `p6f-boxes-practice-${S.name}.png`) });
      const { bad, box } = noOverlap(ws);
      const ids = box.map((b) => b.id);
      assert(ids.includes('practice:panel') && ids.includes('card'), 'missing boxes: ' + ids.join(', '));
      assert(!ids.includes('hint:move'), 'the hint shows with the practice panel');
      assert(!bad.length, 'overlap: ' + bad.join('; '));
      return box.map((b) => `${b.id} ${b.x},${b.y} ${b.w}x${b.h}`).join('; ');
    });

    await check(`${S.name}: no page errors`, () => { assert(!errors.length, errors.slice(0, 5).join('\n     ')); });
    await ctx.close();
  }
  await browser.close();
  console.log(`\nscreenshots in ${path.relative(ROOT, SHOTS)}`);
  console.log(`${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
