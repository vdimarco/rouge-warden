// R5 P5D fix: the title's Practice row starts the guided practice (P5F practice.js) at 1280x720 and 390x844.
// SITE_URL=http://127.0.0.1:<port> node qa/hollow-crown/practice-title.e2e.mjs (Playwright from /opt/node22/lib/node_modules).
import { createRequire } from 'node:module'; const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
for (const S of [{ w: 1280, h: 720, t: false }, { w: 390, h: 844, t: true }]) {
  const ctx = await b.newContext({ viewport: { width: S.w, height: S.h }, hasTouch: S.t, isMobile: S.t, deviceScaleFactor: S.t ? 2 : 1 });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(SITE + '/hollow-crown/?test&seed=3&quality=low');
  await page.waitForFunction(() => window.__hc && window.__hc.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.__hc.title()); await page.evaluate(() => window.__hc.render());
  const w = await page.evaluate(() => window.__hc.ui());
  const row = w.find((x) => x.id === 'title:menu:3') || w.find((x) => /practice/i.test(x.id || ''));
  if (S.t) await page.touchscreen.tap(row.css.x + row.css.w / 2, row.css.y + row.css.h / 2); else await page.mouse.click(row.css.x + row.css.w / 2, row.css.y + row.css.h / 2);
  let ok = false, info = null;
  for (let k = 0; k < 120 && !ok; k++) {
    await page.waitForTimeout(300); await page.evaluate(() => { try { window.__hc.step && window.__hc.step(15); window.__hc.render(); } catch (e) {} });
    info = await page.evaluate(() => { const a = window.__hcApp; const st = a && a.st; return { screen: window.__hc.screen ? window.__hc.screen() : null, practice: !!(st && st.practice && st.practice.guide), step: st && st.practice && st.practice.guide ? st.practice.guide.stepId : null, diff: st && st.match ? st.match.difficulty : null }; });
    ok = info.practice;
    if (!ok && k % 6 === 5) { // the loading card may need a press
      const u = await page.evaluate(() => window.__hc.ui());
      const go = u.find((x) => /loading:(start|go|play)/.test(x.id || ''));
      if (go) await page.mouse.click(go.css.x + go.css.w / 2, go.css.y + go.css.h / 2);
    }
  }
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${S.w}x${S.h} title Practice starts the guided practice: ${JSON.stringify(info)} errors ${errors.length} ${errors.slice(0, 2).join(' | ')}`);
  await ctx.close();
}
await b.close();
