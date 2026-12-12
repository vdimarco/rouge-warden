// CR-perf R1: cold start to title (test mode, 3 runs per size) and long tasks during a real-mode load and title (no ?test).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
for (const [w, h] of [[1280, 720], [640, 360]]) for (let k = 0; k < 3; k++) {
  const browser = await chromium.launch({ args: ARGS });
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const t0 = Date.now();
  await page.goto((process.env.SITE_URL || 'http://127.0.0.1:8765') + '/hollow-crown/?test');
  await page.waitForFunction(() => window.__hc); const r = await page.evaluate(async () => { await __hc.ready; return { ready: Math.round(performance.now()), q: __hc.stats().quality, screen: __hc.state().screen }; });
  console.log(`test ${w}x${h} run ${k + 1}: ready ${r.ready} ms (wall ${Date.now() - t0}), quality ${r.q}, screen ${r.screen}`);
  await browser.close();
}
for (const [w, h] of [[1280, 720]]) for (let k = 0; k < 2; k++) {
  const browser = await chromium.launch({ args: ARGS });
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.addInitScript(() => { window.__longs = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__longs.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); });
  const msgs = []; page.on('console', (m) => msgs.push([Date.now(), m.text().slice(0, 80)]));
  const t0 = Date.now();
  await page.goto((process.env.SITE_URL || 'http://127.0.0.1:8765') + '/hollow-crown/');
  await page.waitForTimeout(8000);
  const r = await page.evaluate(() => new Promise((res) => { const gaps = []; let last = 0; const s = performance.now(); const f = (t) => { if (last) gaps.push(t - last); last = t; if (t - s < 5000) requestAnimationFrame(f); else res({ gaps, longs: window.__longs }); }; requestAnimationFrame(f); }));
  const g = r.gaps.slice().sort((a, b) => a - b);
  const longLoad = r.longs.filter((x) => x[0] < 8000);
  console.log(`real ${w}x${h} run ${k + 1}: long tasks in first 8 s ${longLoad.length}, last ends ${Math.max(...longLoad.map((x) => x[0] + x[1]))} ms, longest ${Math.max(...longLoad.map((x) => x[1]))} ms: ${JSON.stringify(longLoad.slice(0, 12))}; title rAF median ${g[g.length >> 1].toFixed(1)} p95 ${g[Math.floor(g.length * 0.95)].toFixed(1)} ms; logs ${JSON.stringify(msgs.slice(0, 6).map((m) => [m[0] - t0, m[1]]))}`);
  await page.screenshot({ path: '/tmp/claude-0/s/880271028283/scratchpad/crperf/title.png' });
  await browser.close();
}
