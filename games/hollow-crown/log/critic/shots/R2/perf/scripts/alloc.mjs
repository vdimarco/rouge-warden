import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-precise-memory-info','--js-flags=--expose-gc'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto((process.env.SITE_URL || 'http://127.0.0.1:8765') + '/hollow-crown/?test&quality=low&seed=1');
await page.waitForFunction(() => window.__hc);
await page.evaluate(async () => { await __hc.ready; __hc.setQuality('low'); await __hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 5, bot: true, seed: 1 }); while (__hc.state().time < 430) __hc.step(30); for (let i=0;i<60;i++) __hc.step(1); });
const cdp = await page.context().newCDPSession(page);
await cdp.send('HeapProfiler.enable');
const N = 300;
// raw heap growth without GC
const g = await page.evaluate((N) => { gc(); const h0 = performance.memory.usedJSHeapSize; let minor=0, prev=h0, grow=0;
  for (let i=0;i<N;i++){ __hc.step(1); const h=performance.memory.usedJSHeapSize; if (h<prev) minor++; else grow += h-prev; prev=h; }
  gc(); const h1 = performance.memory.usedJSHeapSize; return { allocPerFrameKB: grow/N/1024, drops: minor, retainedKB: (h1-h0)/1024 }; }, N);
console.log('heap', JSON.stringify(g));
await cdp.send('HeapProfiler.startSampling', { samplingInterval: 256, includeObjectsCollectedByMinorGC: true, includeObjectsCollectedByMajorGC: true });
await page.evaluate((N) => { for (let i=0;i<N;i++) __hc.step(1); }, N);
const { profile } = await cdp.send('HeapProfiler.stopSampling');
const sites = new Map();
const walk = (n, stack) => { const f = n.callFrame; const name = `${f.functionName||'(anon)'} ${f.url.split('/hollow-crown/')[1]||f.url}:${f.lineNumber+1}`; const self = n.selfSize; if (self) sites.set(name, (sites.get(name)||0)+self); for (const c of n.children) walk(c, stack); };
walk(profile.head, []);
const tot = [...sites.values()].reduce((a,b)=>a+b,0);
console.log('total sampled KB per frame', (tot/N/1024).toFixed(1));
for (const [k,v] of [...sites].sort((a,b)=>b[1]-a[1]).slice(0,25)) console.log((v/N/1024).toFixed(2).padStart(7),'KB/frame', k);
await browser.close();
