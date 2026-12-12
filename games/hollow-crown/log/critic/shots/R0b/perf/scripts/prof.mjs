import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [q, w, h, url] = [process.argv[2]||'low', +process.argv[3]||640, +process.argv[4]||360, process.argv[5] || ''];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
await page.addInitScript(() => { window.__longs = []; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__longs.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); });
await cdp.send('Profiler.start');
const T0 = Date.now();
await page.goto(`http://127.0.0.1:8765/hollow-crown/?scene=fight&quality=${q}${url}`);
const navStart = await page.evaluate(() => performance.timeOrigin);
await page.waitForTimeout(9000);
const { profile } = await cdp.send('Profiler.stop');
const longs = await page.evaluate(() => window.__longs);
await browser.close();
// attribute samples to time windows; time in profile is microseconds since some origin; first sample ~ start
const nodes = new Map(profile.nodes.map(n => [n.id, n]));
const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
let t = profile.startTime; const samples = [];
for (let i = 0; i < profile.samples.length; i++) { t += profile.timeDeltas[i]; samples.push([t, profile.samples[i]]); }
const origin = navStart * 1000; // us epoch-ish; profile times are monotonic, not epoch. Use longs relative to first sample instead
function summarize(t0, t1, label) {
  const self = new Map(); let tot = 0;
  for (let i = 1; i < samples.length; i++) { const [ts, id] = samples[i]; if (ts < t0 || ts > t1) continue; const dt = (samples[i][0] - samples[i-1][0]) / 1000; const n = nodes.get(id); const cf = n.callFrame; if (cf.functionName === '(idle)' || cf.functionName === '(program)') continue; const key = `${cf.functionName||'(anon)'} ${cf.url.replace(/.*hollow-crown\//,'')}:${cf.lineNumber+1}`; self.set(key, (self.get(key)||0) + dt); tot += dt; }
  console.log(`== ${label}: busy ${tot.toFixed(0)} ms`);
  for (const [k, v] of [...self].sort((a,b)=>b[1]-a[1]).slice(0, 14)) console.log(`  ${v.toFixed(1).padStart(7)} ms ${k}`);
}
console.log('longtasks', JSON.stringify(longs.map(x => x.map(v => +v.toFixed(0)))));
// map: page performance.now 0 ~= first navigation; approximate profile time of nav by first sample of a hollow-crown script
let navT = samples.find(([ts, id]) => /hollow-crown/.test(nodes.get(id).callFrame.url))?.[0] ?? samples[0][0];
summarize(navT - 200e3, navT + 2500e3, 'startup (first 2.5 s after first game script sample)');
summarize(navT + 3000e3, navT + 9000e3, 'play 3 to 9 s');
