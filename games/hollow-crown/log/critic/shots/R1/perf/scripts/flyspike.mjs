// CR-perf R1: renderer CPU spikes during a map fly-over; two passes over the same path, plus a long-task count.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const c = JSON.parse(process.argv[2] || '{}');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: c.w || 1280, height: c.h || 720 } });
await page.goto(`http://127.0.0.1:8765/hollow-crown/?test&quality=${c.q || 'high'}&seed=1`);
await page.waitForFunction(() => window.__hc);
const r = await page.evaluate(async (c) => {
  const hc = window.__hc; await hc.ready; hc.setQuality(c.q || 'high');
  await hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 5, bot: true, lock: false, seed: 1 });
  while (hc.state().time < 120) hc.step(30);
  const passes = [];
  for (let p = 0; p < 2; p++) {
    const spikes = []; let n = 0, sumWall = 0;
    for (const zoom of [0, 1, 2]) { hc.setZoom(zoom);
      for (let z = 4; z <= 124; z += 8) for (let x = 4; x <= 124; x += 8) {
        hc.camera(x, z); const a = performance.now(); hc.render(); const wall = performance.now() - a; const s = hc.stats(); n++; sumWall += wall;
        if (s.rendererCpuMs > 16 || wall > 200) spikes.push({ zoom, x, z, cpu: +s.rendererCpuMs.toFixed(1), anim: +s.animMs.toFixed(1), wall: +wall.toFixed(0) });
      } }
    passes.push({ pass: p + 1, frames: n, spikes: spikes.length, spikeCpuSum: Math.round(spikes.reduce((a, b) => a + b.cpu, 0)), worst: spikes.sort((a, b) => b.cpu - a.cpu).slice(0, 5) });
  }
  return passes;
}, c);
console.log(JSON.stringify(r, null, 1));
await browser.close();
