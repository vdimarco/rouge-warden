// CR-perf R1: CPU profile from navigation to __hc.ready at 1280x720 (self time by file and by function, total time of chosen roots).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
await page.goto((process.env.SITE_URL || 'http://127.0.0.1:8765') + '/hollow-crown/?test');
await page.waitForFunction(() => window.__hc); const ready = await page.evaluate(async () => { await __hc.ready; return Math.round(performance.now()); });
const { profile } = await cdp.send('Profiler.stop');
const byId = new Map(profile.nodes.map((n) => [n.id, n])); const parent = new Map();
for (const n of profile.nodes) for (const ch of n.children || []) parent.set(ch, n.id);
const cnt = new Map(); profile.samples.forEach((id, i) => cnt.set(id, (cnt.get(id) || 0) + (profile.timeDeltas[i] || 0)));
const name = (n) => `${n.callFrame.functionName || '(anon)'} ${(n.callFrame.url.split('/hollow-crown/')[1] || n.callFrame.url || 'native')}:${n.callFrame.lineNumber + 1}`;
const self = new Map(), file = new Map(), incl = new Map();
for (const [id, us] of cnt) { const n = byId.get(id); const k = name(n); self.set(k, (self.get(k) || 0) + us);
  const f = n.callFrame.url.split('/hollow-crown/')[1] || (n.callFrame.functionName ? 'native ' + n.callFrame.functionName : '(vm)'); file.set(f, (file.get(f) || 0) + us);
  const seen = new Set(); let p = id; while (p !== undefined) { const kk = name(byId.get(p)); if (!seen.has(kk)) { seen.add(kk); incl.set(kk, (incl.get(kk) || 0) + us); } p = parent.get(p); } }
console.log('ready', ready, 'ms');
console.log('self by file:'); for (const [k, us] of [...file].sort((a, b) => b[1] - a[1]).slice(0, 18)) console.log((us / 1000).toFixed(0), k);
console.log('inclusive (game and engine functions):'); for (const [k, us] of [...incl].filter(([k]) => /game\/|engine\//.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log((us / 1000).toFixed(0), k);
await browser.close();
