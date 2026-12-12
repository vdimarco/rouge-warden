import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
for (const [q,w,h] of [['low',640,360],['high',1280,720]]) {
const page = await browser.newPage({ viewport: { width: w, height: h } });
await page.addInitScript(() => { window.__longs = []; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__longs.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); });
const t0 = Date.now();
await page.goto(`http://127.0.0.1:8765/hollow-crown/?scene=fight&quality=${q}`);
await page.waitForTimeout(500);
const r = await page.evaluate(() => new Promise(res => { const gaps = []; let last = 0; const start = performance.now();
  const f = (t) => { if (last) gaps.push(t - last); last = t; if (t - start < 10000) requestAnimationFrame(f); else res({ gaps, longs: window.__longs }); }; requestAnimationFrame(f); }));
const s = r.gaps.slice().sort((a,b)=>a-b); const q2 = p => s[Math.floor(p*(s.length-1))];
console.log(q, w+'x'+h, 'frames', r.gaps.length, 'median gap', q2(.5).toFixed(1), 'p95', q2(.95).toFixed(1), 'max', s[s.length-1].toFixed(1), 'longtasks', r.longs.length, 'first longs', JSON.stringify(r.longs.slice(0,6).map(x=>x.map(v=>+v.toFixed(0)))), 'max long', Math.max(0,...r.longs.map(x=>x[1])).toFixed(0));
await page.close();
}
await browser.close();
