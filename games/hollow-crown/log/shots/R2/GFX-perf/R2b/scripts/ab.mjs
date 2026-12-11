// A/B probe: fight scene (or live match), per-pass wall times (debug.passTimes) and plain frame times.
// node ab.mjs '<json>' where json = { scene, q, w, h, n, rounds, live, variants: [{ name, dbg, route: [[file, from, to]] }] }
// Variants run interleaved, one fresh page each, `rounds` times; reports medians per variant.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const C = JSON.parse(process.argv[2]);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = {};
for (let r = 0; r < (C.rounds || 2); r++) {
  for (const v of C.variants) {
    const page = await browser.newPage({ viewport: { width: C.w || 640, height: C.h || 360 }, deviceScaleFactor: 1 });
    const byFile = new Map(); for (const e of v.route || []) { if (!byFile.has(e[0])) byFile.set(e[0], []); byFile.get(e[0]).push(e); }
    for (const [file, list] of byFile) {
      await page.route('**/hollow-crown/' + file, async (rt) => { if (list[0][2] === undefined) { const fs = await import('node:fs'); return rt.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(list[0][1], 'utf8') }); } const resp = await rt.fetch(); let body = await resp.text(); for (const [, from, to] of list) { if (!body.includes(from)) console.error('ROUTE MISS', file, from.slice(0, 50)); body = body.split(from).join(to); } await rt.fulfill({ response: resp, body }); });
    }
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(`${SITE}/hollow-crown/?test${C.scene ? '&scene=' + C.scene : '&seed=1'}&quality=${C.q || 'low'}`);
    await page.waitForFunction(() => window.__hc, null, { timeout: 120000 });
    const out = await page.evaluate(async ([C, v]) => {
      const hc = window.__hc; await hc.ready;
      const gl = document.getElementById('game').getContext('webgl2'), px = new Uint8Array(4);
      const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      hc.setQuality(C.q || 'low');
      if (C.live) { await hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 5, bot: true, seed: 1 }); while (hc.state().time < C.live) hc.step(30); }
      else hc.scene(C.scene);
      if (v.dbg) hc.debug(v.dbg);
      if (C.pan) hc.debug({});
      for (let i = 0; i < 40; i++) { hc.step(1); sync(); }
      const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))].toFixed(2); };
      const tm = []; let cached = 0, tris = 0;
      for (let i = 0; i < (C.n || 80); i++) { const a = performance.now(); hc.step(1); sync(); tm.push(performance.now() - a); const s = hc.stats(); if (s.shadowCached) cached++; tris = Math.max(tris, s.tris); }
      const acc = {}; hc.debug({ passTimes: true });
      for (let i = 0; i < (C.np || 40); i++) { hc.step(1); sync(); const p = hc.stats().passMs || {}; for (const k in p) (acc[k] ||= []).push(p[k]); }
      hc.debug({ passTimes: false });
      const pm = {}; for (const k in acc) pm[k] = q(acc[k], 0.5);
      return { median: q(tm, 0.5), p95: q(tm, 0.95), cached: +(cached / tm.length).toFixed(2), tris, pm };
    }, [C, v]);
    if (errs.length) out.errs = errs.slice(0, 3);
    (res[v.name] ||= []).push(out);
    console.log(v.name, JSON.stringify(out));
    await page.close();
  }
}
console.log('--- summary (median of rounds)');
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return +s[Math.floor(s.length / 2)].toFixed(2); };
for (const [k, arr] of Object.entries(res)) {
  const pm = {}; for (const key of Object.keys(arr[0].pm)) pm[key] = med(arr.map((x) => x.pm[key] ?? 0));
  const mn=(a)=>+Math.min(...a).toFixed(2); const pmin={}; for (const key of Object.keys(arr[0].pm)) pmin[key]=mn(arr.map((x)=>x.pm[key]??0));
  console.log(k.padEnd(14), 'MIN frame', mn(arr.map((x)=>x.median)), JSON.stringify(pmin));
  console.log(k.padEnd(14), 'frame', med(arr.map((x) => x.median)), 'p95', med(arr.map((x) => x.p95)), 'cached', med(arr.map((x) => x.cached)), JSON.stringify(pm));
}
await browser.close();
