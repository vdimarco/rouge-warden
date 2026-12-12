// CR-perf R1: CPU profile of a High fly-over (after a match warm-up); top self-time functions, and spikes with a GPU sync before each frame.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`http://127.0.0.1:8765/hollow-crown/?test&quality=high&seed=1`);
await page.waitForFunction(() => window.__hc);
await page.evaluate(async () => { const hc = window.__hc; await hc.ready; hc.setQuality('high');
  await hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 5, bot: true, lock: false, seed: 1 });
  while (hc.state().time < 120) hc.step(30); });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
const r = await page.evaluate(() => {
  const hc = window.__hc, gl = document.getElementById('game').getContext('webgl2'), px = new Uint8Array(4);
  const spikes = []; let n = 0;
  for (const zoom of [2]) { hc.setZoom(zoom);
    for (let z = 4; z <= 124; z += 8) for (let x = 4; x <= 124; x += 8) {
      hc.camera(x, z); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const a = performance.now(); hc.render(); const cpu = performance.now() - a; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const wall = performance.now() - a; n++;
      const s = hc.stats();
      if (cpu > 50) spikes.push({ x, z, cpu: +cpu.toFixed(0), wall: +wall.toFixed(0), draws: s.draws, lights: s.lights });
    } }
  return { n, spikes: spikes.length, worst: spikes.sort((a, b) => b.cpu - a.cpu).slice(0, 8) };
});
const { profile } = await cdp.send('Profiler.stop');
const self = new Map(); const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const dt = profile.timeDeltas; const counts = new Map();
profile.samples.forEach((id, i) => counts.set(id, (counts.get(id) || 0) + (dt[i] || 0)));
for (const [id, us] of counts) { const n = byId.get(id); const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/hollow-crown/')[1] || n.callFrame.url}:${n.callFrame.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + us); }
const top = [...self].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, us]) => `${(us / 1000).toFixed(0)} ms  ${k}`);
console.log(JSON.stringify(r, null, 1)); console.log(top.join('\n'));
await browser.close();
