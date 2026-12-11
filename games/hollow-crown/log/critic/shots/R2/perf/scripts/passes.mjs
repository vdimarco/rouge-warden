import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const ARGS = ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-precise-memory-info','--js-flags=--expose-gc'];
const configs = JSON.parse(process.argv[2]);
const browser = await chromium.launch({ args: ARGS });
for (const c of configs) {
  const page = await browser.newPage({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: c.dpr || 1 });
  if (c.fake) await page.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype;
    const fake = { TIME_ELAPSED_EXT: 0x88BF, GPU_DISJOINT_EXT: 0x8FBB, QUERY_COUNTER_BITS_EXT: 0x8864, TIMESTAMP_EXT: 0x8E28 };
    const gE = P.getExtension, bQ = P.beginQuery, eQ = P.endQuery, gQP = P.getQueryParameter, gP = P.getParameter, gSE = P.getSupportedExtensions;
    let cur = null; const px = new Uint8Array(4);
    const hard = (gl) => { const rf = gP.call(gl, gl.READ_FRAMEBUFFER_BINDING), pb = gP.call(gl, gl.PIXEL_PACK_BUFFER_BINDING); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); if (pb) gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rf); if (pb) gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pb); };
    P.getExtension = function (n) { return n === 'EXT_disjoint_timer_query_webgl2' ? fake : gE.call(this, n); };
    P.getSupportedExtensions = function () { return [...gSE.call(this), 'EXT_disjoint_timer_query_webgl2']; };
    P.beginQuery = function (t, q) { if (t === 0x88BF) { hard(this); q.__t0 = performance.now(); cur = q; return; } return bQ.call(this, t, q); };
    P.endQuery = function (t) { if (t === 0x88BF) { hard(this); cur.__ns = (performance.now() - cur.__t0) * 1e6; cur = null; return; } return eQ.call(this, t); };
    P.getQueryParameter = function (q, p) { if (q && q.__ns !== undefined) { if (p === this.QUERY_RESULT_AVAILABLE) return true; if (p === this.QUERY_RESULT) { const v = q.__ns; return v; } } return gQP.call(this, q, p); };
    P.getParameter = function (p) { if (p === 0x8FBB) return false; return gP.call(this, p); };
  });
  if (c.route) for (const [file, from, to] of c.route) {
    await page.route('**/hollow-crown/' + file, async (rt) => { const resp = await rt.fetch(); let body = await resp.text(); if (!body.includes(from)) console.error('ROUTE MISS', file, from.slice(0,40)); body = body.split(from).join(to); await rt.fulfill({ response: resp, body }); });
  }
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await page.goto(`${SITE}/hollow-crown/?test${c.scene ? '&scene=' + c.scene : '&seed=1'}&quality=${c.q}`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 120000 });
  const r = await page.evaluate(async ([n, DBG, C]) => {
    await window.__hc.ready;
    const hc = window.__hc; if (DBG) hc.debug(DBG); const _x=0, gl = document.getElementById('game').getContext('webgl2');
    const px = new Uint8Array(4); const sync = () => gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
    if (C.live) { hc.setQuality(C.q); await hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 5, bot: true, seed: 1 }); while (hc.state().time < C.live) hc.step(30); }
    else if (C.q) hc.setQuality(C.q);
    for (let i=0;i<30;i++){hc.step(1);sync();}
    const acc = {}, tot = [];
    for (let i=0;i<n;i++){
      sync(); const a=performance.now(); hc.step(1); sync(); tot.push(performance.now()-a);
      const g = hc.stats().gpuMs; for (const k in g) (acc[k] ||= []).push(g[k]);
    }
    const med = (arr)=>{const s=arr.slice().sort((x,y)=>x-y);return +s[Math.floor(s.length/2)].toFixed(2);};
    const out = {}; for (const k in acc) out[k] = med(acc[k]);
    const mean = {}; for (const k in acc) mean[k] = +(acc[k].reduce((a,b)=>a+b,0)/acc[k].length).toFixed(2);
    const st = hc.stats(); out.__mean = mean; out.__info = { draws: st.draws, tris: st.tris, lights: st.lights, units: st.units, quality: st.quality, cached: st.shadowCached };
    return { passes: out, sumPasses: +Object.entries(out).filter(([k])=>!k.startsWith('__')).reduce((a,[,b])=>a+b,0).toFixed(2), frame: med(tot), timerSupported: !!hc.limits().extensions?.includes?.('EXT_disjoint_timer_query_webgl2') };
  }, [c.n || 60, c.dbg || null, c]);
  console.log(JSON.stringify({ cfg: c, ...r, errs }));
  await page.close();
}
await browser.close();
