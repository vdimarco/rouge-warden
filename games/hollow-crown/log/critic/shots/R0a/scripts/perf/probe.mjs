import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = 'http://127.0.0.1:8765';
const ARGS = ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
const SHOTS = '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R0a/perf';
const configs = JSON.parse(process.argv[2] || '[]');
const browser = await chromium.launch({ args: ARGS });
for (const c of configs) {
  const page = await browser.newPage({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: c.dpr || 1 });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  const t0 = Date.now();
  await page.goto(`${SITE}/hollow-crown/?test&scene=${c.scene}&quality=${c.q}`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 120000 });
  await page.evaluate(() => window.__hc.ready);
  const readyMs = Date.now() - t0;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.enable');
  const r = await page.evaluate(async (n) => {
    const hc = window.__hc, gl = document.getElementById('game').getContext('webgl2');
    const px = new Uint8Array(4); const sync = () => gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
    for (let i=0;i<30;i++){hc.step(1);sync();}
    const frame=[], cpu=[], sim=[], syncMs=[];
    let lt = 0, longs = [];
    const po = new PerformanceObserver(l => { for (const e of l.getEntries()) longs.push(e.duration); });
    try { po.observe({ type: 'longtask', buffered: false }); } catch {}
    const h0 = performance.memory ? performance.memory.usedJSHeapSize : 0;
    for (let i=0;i<n;i++){
      const a=performance.now(); hc.step(1); const b=performance.now(); sync(); const c2=performance.now();
      const s=hc.stats(); frame.push(c2-a); cpu.push(s.cpuMs); sim.push(s.simMs); syncMs.push(c2-b);
    }
    const h1 = performance.memory ? performance.memory.usedJSHeapSize : 0;
    po.disconnect();
    const st = (arr)=>{const s=arr.slice().sort((x,y)=>x-y);const q=p=>s[Math.min(s.length-1,Math.floor(p*(s.length-1)+0.5))];return {med:+q(.5).toFixed(2),p95:+q(.95).toFixed(2),max:+s[s.length-1].toFixed(2),mean:+(arr.reduce((x,y)=>x+y,0)/arr.length).toFixed(2)};};
    const s = hc.stats();
    return { frame: st(frame), cpu: st(cpu), sim: st(sim), sync: st(syncMs), heapDeltaKB: (h1-h0)/1024, longs: longs.length, longMax: Math.max(0,...longs), stats: s, rep: hc.report() };
  }, c.n || 150);
  const shot = `${SHOTS}/${c.scene}-${c.q}-${c.w}x${c.h}.png`;
  await page.screenshot({ path: shot });
  console.log(JSON.stringify({ cfg: c, readyMs, ...r, errs }, null, 0));
  await page.close();
}
await browser.close();
