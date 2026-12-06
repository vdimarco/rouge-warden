// Layout checks for Hollow Crown (package EI) in headless Chromium with SwiftShader.
// Run (site served on 8765): node qa/hollow-crown/layout.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS=<dir> (default games/hollow-crown/log/shots/ei).
// At 1280x720 (desktop), 390x844 and 844x390 (phones at DPR 2, touch):
//  - the canvas fills the window; the low-res target and its whole-number scale follow lowResSize;
//  - the title screen's widgets sit inside the safe area and do not overlap; buttons are at least
//    44 css px on their shorter side; the title and subtitle are whole (not cut by the edges);
//  - a menu button opens its scene by mouse (desktop) or by a tap (phones); BACK returns;
//    on desktop the keyboard alone (arrows, Enter, Escape) does the same.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/ei');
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
  const { lowResSize } = await import(pathToFileURL(path.join(ROOT, 'public/hollow-crown/engine/render/size.js')).href);
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ARGS });
  fs.mkdirSync(SHOTS, { recursive: true });

  for (const S of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: S.dpr, hasTouch: S.touch, isMobile: S.touch });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(SITE + '/hollow-crown/?test');
    await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
    await page.evaluate(async () => { await window.__hc.ready; window.__hc.step(1); });

    await check(`${S.name}: canvas fills the window at a whole-number scale`, async () => {
      const r = await page.evaluate(() => {
        const c = document.getElementById('game').getBoundingClientRect();
        const st = window.__hc.stats(), info = window.__hc.cameraInfo();
        return { c: { x: c.x, y: c.y, w: c.width, h: c.height }, low: st.low, scale: st.scale, info, dpr: devicePixelRatio };
      });
      assert(r.c.x === 0 && r.c.y === 0 && Math.round(r.c.w) === S.width && Math.round(r.c.h) === S.height, 'canvas rect ' + JSON.stringify(r.c));
      const want = lowResSize(Math.round(S.width * Math.min(2, S.dpr)), Math.round(S.height * Math.min(2, S.dpr)), {});
      assert(r.low[0] === want.low[0] && r.low[1] === want.low[1] && r.scale === want.scale, `low ${r.low} x${r.scale}, want ${want.low} x${want.scale}`);
      assert(Number.isInteger(r.scale) && r.scale >= 1, 'scale ' + r.scale);
      return `low ${r.low.join('x')} x${r.scale} (DPR ${r.dpr})`;
    });

    await check(`${S.name}: title widgets inside the safe area, no overlaps, buttons at least 44 css px`, async () => {
      const r = await page.evaluate(() => ({ w: window.__hc.ui(), L: window.__hc.layout() }));
      const { w, L } = r;
      const inside = (x) => x.x >= L.safe.x && x.y >= L.safe.y && x.x + x.w <= L.safe.x + L.safe.w && x.y + x.h <= L.safe.y + L.safe.h;
      const outside = w.filter((x) => !inside(x));
      assert(!outside.length, 'outside the safe area: ' + outside.map((x) => `${x.kind} ${x.id} ${JSON.stringify(x)}`).join('; '));
      // The title menu is one ui.menu panel with a row per scene (R0b CR-style 15); rows count as buttons.
      const buttons = w.filter((x) => x.kind === 'button' || x.kind === 'row');
      assert(buttons.length >= 4, 'buttons ' + buttons.length);
      const small = buttons.filter((b) => Math.min(b.css.w, b.css.h) < 44);
      assert(!small.length, 'small buttons: ' + small.map((b) => `${b.id} ${b.css.w.toFixed(1)}x${b.css.h.toFixed(1)}`).join(', '));
      const solid = w.filter((x) => x.kind === 'button' || x.kind === 'row' || x.kind === 'label');
      for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
        assert(!overlap(solid[i], solid[j]), `overlap: ${solid[i].kind} ${solid[i].id} and ${solid[j].kind} ${solid[j].id}`);
      }
      const title = w.find((x) => x.id === 'title'), sub = w.find((x) => x.id === 'subtitle');
      assert(title && sub, 'title or subtitle missing');
      await page.screenshot({ path: path.join(SHOTS, `ei-title-${S.name}.png`) });
      return `layout ${L.name}, UI ${L.uiW}x${L.uiH} k ${L.k}; ${buttons.length} buttons, smallest ${Math.min(...buttons.map((b) => Math.min(b.css.w, b.css.h))).toFixed(1)} css px`;
    });

    await check(`${S.name}: a menu button opens its scene by ${S.touch ? 'tap' : 'mouse'}, BACK returns`, async () => {
      const press = async (id) => {
        const b = await page.evaluate((i) => window.__hc.ui().find((x) => x.id === i), id);
        assert(b, 'no widget ' + id);
        const x = b.css.x + b.css.w / 2, y = b.css.y + b.css.h / 2;
        if (S.touch) await page.touchscreen.tap(x, y);
        else await page.mouse.click(x, y);
        // One frame reads the press and changes the screen, the next draws the new screen.
        await page.evaluate(() => { window.__hc.step(1); window.__hc.step(1); });
      };
      await press('menu:1'); // CLASH AT NIGHT
      let st = await page.evaluate(() => window.__hc.state());
      assert(st.screen === 'scene' && st.scene === 'clash-night', `after the press: ${st.screen} ${st.scene}`);
      const back = await page.evaluate(() => window.__hc.ui().find((x) => x.id === 'back'));
      assert(back && Math.min(back.css.w, back.css.h) >= 44, 'BACK button ' + JSON.stringify(back && back.css));
      await page.screenshot({ path: path.join(SHOTS, `ei-clash-night-${S.name}.png`) });
      await press('back');
      st = await page.evaluate(() => window.__hc.state());
      assert(st.screen === 'title', 'after BACK: ' + st.screen);
      return 'title -> clash-night -> title';
    });

    if (!S.touch) {
      await check(`${S.name}: keyboard only: arrows and Enter open a scene, Escape returns`, async () => {
        await page.click('#game', { position: { x: 5, y: S.height - 5 } }).catch(() => {});
        await page.evaluate(() => window.__hc.step(1));
        for (const k of ['ArrowDown', 'ArrowDown']) { await page.keyboard.press(k); await page.evaluate(() => window.__hc.step(1)); }
        const focus = await page.evaluate(() => window.__hc.ui().length && document.activeElement && document.activeElement.id);
        await page.keyboard.press('Enter');
        await page.evaluate(() => { window.__hc.step(1); window.__hc.step(1); });
        let st = await page.evaluate(() => window.__hc.state());
        assert(st.screen === 'scene', `after Enter: ${st.screen} (focus element ${focus})`);
        const opened = st.scene;
        await page.keyboard.press('Escape');
        await page.evaluate(() => { window.__hc.step(1); window.__hc.step(1); });
        st = await page.evaluate(() => window.__hc.state());
        assert(st.screen === 'title', 'after Escape: ' + st.screen);
        return `opened ${opened}, back to title`;
      });
    }

    await check(`${S.name}: no page errors`, () => { assert(!errors.length, errors.slice(0, 5).join('\n     ')); });
    await ctx.close();
  }
  await browser.close();
  console.log(`\nscreenshots in ${path.relative(ROOT, SHOTS)}`);
  console.log(`${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
