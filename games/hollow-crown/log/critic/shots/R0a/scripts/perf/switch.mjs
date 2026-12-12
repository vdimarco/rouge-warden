import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const nav0 = Date.now();
await page.goto('http://127.0.0.1:8765/hollow-crown/?test&quality=low');
await page.waitForFunction(() => window.__hc); await page.evaluate(() => __hc.ready);
const nav = await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd, now: performance.now() }; });
console.log('cold start to title (test mode) ms', Date.now() - nav0, JSON.stringify(nav));
const r = await page.evaluate(() => { const gl = document.getElementById('game').getContext('webgl2'); const px = new Uint8Array(4); const out = [];
  for (const name of ['fight','clash-night','day','lane-dusk','fight','clash-night']) { const t = performance.now(); __hc.scene(name); gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px); out.push([name, +(performance.now()-t).toFixed(1)]); }
  return out; });
console.log('scene switch incl. first frame ms', JSON.stringify(r));
await browser.close();
