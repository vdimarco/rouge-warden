import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
for (const [scene,q,w,h] of [['fight','low',640,360],['fight','high',1280,720],['lane-dusk','high',1280,720]]) {
const page = await browser.newPage({ viewport: { width: w, height: h } });
await page.addInitScript(() => {
  const P = WebGL2RenderingContext.prototype; const C = window.__glc = { calls: 0, bytes: {}, n: {} };
  const sz = (d, a, b) => { if (!d || typeof d !== 'object') return typeof d === 'number' ? 0 : 0; const n = d.byteLength || 0; return n; };
  for (const k of Object.getOwnPropertyNames(P)) { const d = Object.getOwnPropertyDescriptor(P, k); if (typeof d.value !== 'function') continue; const o = d.value;
    P[k] = function (...a) { C.calls++; C.n[k] = (C.n[k]||0)+1;
      if (k === 'bufferData' || k === 'bufferSubData') { const v = a[k==='bufferData'?1:2]; let b = (v && v.byteLength) || 0; if (k==='bufferSubData' && a.length>4 && a[4]) b = a[4]*(v.BYTES_PER_ELEMENT||1); C.bytes[k]=(C.bytes[k]||0)+b; }
      if (k === 'texSubImage2D' || k === 'texImage2D' || k === 'texSubImage3D') { const v = a[a.length-1]; const b = (v && v.byteLength) || 0; C.bytes[k]=(C.bytes[k]||0)+b; }
      return o.apply(this, a); }; }
});
await page.goto(`http://127.0.0.1:8765/hollow-crown/?test&scene=${scene}&quality=${q}`);
await page.waitForFunction(() => window.__hc); 
const r = await page.evaluate(async () => { await __hc.ready; for (let i=0;i<20;i++) __hc.step(1);
  const C = window.__glc; C.calls = 0; C.bytes = {}; C.n = {}; const N = 30; for (let i=0;i<N;i++) __hc.step(1);
  const per = {}; for (const k in C.bytes) per[k] = +(C.bytes[k]/N/1024).toFixed(1);
  const top = Object.entries(C.n).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([k,v])=>k+':'+(v/N).toFixed(0));
  return { callsPerFrame: C.calls/N, uploadKBPerFrame: per, top }; });
console.log(scene, q, w+'x'+h, JSON.stringify(r));
await page.close(); }
await browser.close();
