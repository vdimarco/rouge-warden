// CR-perf R1: CPU profile of a live bot match (Low, 640x360, one tick per frame), self time by file and by top function.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const c = JSON.parse(process.argv[2] || '{}');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: c.w || 640, height: c.h || 360 } });
await page.goto(`${process.env.SITE_URL || 'http://127.0.0.1:8765'}/hollow-crown/?test&quality=${c.q || 'low'}&seed=1`);
await page.waitForFunction(() => window.__hc);
await page.evaluate(async (c) => { const hc = window.__hc; await hc.ready; hc.setQuality(c.q || 'low');
  await hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 5, bot: true, seed: 1 });
  while (hc.state().time < (c.at || 430)) hc.step(30); }, c);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 100 }); await cdp.send('Profiler.start');
const frames = c.frames || 600;
const r = await page.evaluate((frames) => { const hc = window.__hc, gl = document.getElementById('game').getContext('webgl2'), px = new Uint8Array(4);
  const a = performance.now(); for (let i = 0; i < frames; i++) { hc.step(1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
  return { ms: performance.now() - a, t: hc.state().time }; }, frames);
const { profile } = await cdp.send('Profiler.stop');
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const cnt = new Map(); profile.samples.forEach((id, i) => cnt.set(id, (cnt.get(id) || 0) + (profile.timeDeltas[i] || 0)));
const file = new Map(), fn = new Map();
for (const [id, us] of cnt) { const n = byId.get(id); const u = n.callFrame.url.split('/hollow-crown/')[1] || (n.callFrame.functionName ? `native ${n.callFrame.functionName}` : n.callFrame.url || '(vm)');
  const f = u.replace(/\.js$/, ''); file.set(f, (file.get(f) || 0) + us);
  const k = `${n.callFrame.functionName || '(anon)'} ${u}:${n.callFrame.lineNumber + 1}`; fn.set(k, (fn.get(k) || 0) + us); }
const per = (us) => (us / 1000 / frames).toFixed(3);
console.log(JSON.stringify(r));
console.log('per frame ms by file:'); for (const [k, us] of [...file].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(per(us), k);
console.log('top functions:'); for (const [k, us] of [...fn].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(per(us), k);
await browser.close();
