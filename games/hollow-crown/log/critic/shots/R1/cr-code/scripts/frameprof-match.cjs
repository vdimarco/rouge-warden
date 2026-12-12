// CR-code R1: allocation per match frame in the page (1 sim step + 1 render per frame), sampling heap
// profiler over N frames after a warm-up; top self sizes by function.
const { chromium } = require('playwright');
const N = +(process.argv[2] || 300), Q = process.argv[3] || 'low';
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`http://127.0.0.1:8765/hollow-crown/?test&quality=${Q}&seed=3`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await page.evaluate(() => window.__hc.ready);
  await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', bot: true, seed: 3 }));
  await page.evaluate(() => { for (let k = 0; k < 24; k++) window.__hc.step(150); });
  await page.evaluate(() => { for (let k = 0; k < 200; k++) { window.__hc.step(1); window.__hc.render(); } }); // warm the frame path
  const s = await page.context().newCDPSession(page);
  await s.send('HeapProfiler.enable');
  await s.send('HeapProfiler.collectGarbage');
  await s.send('HeapProfiler.startSampling', { samplingInterval: 512, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  const t = await page.evaluate((N) => { const t0 = performance.now(); for (let k = 0; k < N; k++) { window.__hc.step(1); window.__hc.render(); } return performance.now() - t0; }, N);
  const { profile } = await s.send('HeapProfiler.stopSampling');
  const self = new Map(), byFile = new Map();
  (function walk(n, parent) {
    const cf = n.callFrame; const own = `${cf.functionName || '(anon)'} ${cf.url.replace(/.*hollow-crown\//, '')}:${cf.lineNumber + 1}`;
    const key = !cf.url && parent ? `${cf.functionName} <- ${parent}` : own;
    if (n.selfSize) { self.set(key, (self.get(key) || 0) + n.selfSize); const fl = (cf.url ? cf.url : (parent || '')).replace(/.*hollow-crown\//, '').split(':')[0].split(' ').pop(); byFile.set(fl, (byFile.get(fl) || 0) + n.selfSize); }
    for (const c of n.children) walk(c, cf.url ? own : parent);
  })(profile.head);
  const tot = [...self.values()].reduce((a, b) => a + b, 0);
  console.log(`${Q}: ${N} frames (step 1 + render), ${(t / N).toFixed(1)} ms each in SwiftShader; sampled ${(tot / N / 1024).toFixed(1)} KB per frame`);
  console.log('by file:'); for (const [k, v] of [...byFile].sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log(`${(v / N).toFixed(0).padStart(8)} B  ${k}`);
  console.log('by function:'); for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 22)) console.log(`${(v / N).toFixed(0).padStart(8)} B  ${k}`);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
