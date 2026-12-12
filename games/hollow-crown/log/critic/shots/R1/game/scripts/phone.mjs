import { createRequire } from 'node:module';
const require = createRequire('/home/user/rouge-warden/qa/browser/package.json');
const { chromium } = require('playwright');
const SHOTS = '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R1/';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const [w, h] of [[390, 844], [844, 390]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://127.0.0.1:8765/hollow-crown/?test&quality=low&seed=2');
  await p.waitForFunction(() => window.__hc); await p.evaluate(() => window.__hc.ready);
  await p.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'oriel', seed: 2 }));
  await p.evaluate(() => { window.__hc.step(60); window.__hc.render(); });
  await p.screenshot({ path: SHOTS + `a-phone-${w}x${h}.png` });
  const ui = await p.evaluate(() => window.__hc.ui().filter((x) => /touch|stick|ability|minimap|score|clock/i.test(x.id || '')).map((x) => ({ id: x.id, css: x.css })));
  const me = await p.evaluate(() => { const s = window.__hc.state(); const m = s.heroes.find((x) => x.self); return { x: m.x, z: m.z, scr: window.__hc.project(m.x, 0.5, m.z) }; });
  console.log(w + 'x' + h, JSON.stringify({ me, n: ui.length, ids: ui.map((x) => x.id + '@' + Math.round(x.css.x) + ',' + Math.round(x.css.y) + ' ' + Math.round(x.css.w) + 'x' + Math.round(x.css.h)).slice(0, 30), errs }));
  // touch drag move stick: find stick
  await ctx.close();
}
await b.close();
