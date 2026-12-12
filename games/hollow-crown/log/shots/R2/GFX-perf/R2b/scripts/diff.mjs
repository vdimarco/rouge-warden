// Pixel diff of the final low-res frame between a control page and a variant page (same steps).
// node diff.mjs '{"q":"low","w":640,"h":360,"scenes":["match-fight","match-lane-dusk"],"live":[240,480],"route":[[file,from,to]],"dbg":{}}'
// Also runs control vs control to show the noise floor.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const C = JSON.parse(process.argv[2]);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function frames(route, dbg) {
  const page = await browser.newPage({ viewport: { width: C.w || 640, height: C.h || 360 }, deviceScaleFactor: 1 });
  const byFile = new Map(); for (const e of route || []) { if (!byFile.has(e[0])) byFile.set(e[0], []); byFile.get(e[0]).push(e); }
    for (const [file, list] of byFile) {
      await page.route('**/hollow-crown/' + file, async (rt) => { if (list[0][2] === undefined) { const fs = await import('node:fs'); return rt.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(list[0][1], 'utf8') }); } const resp = await rt.fetch(); let body = await resp.text(); for (const [, from, to] of list) { if (!body.includes(from)) console.error('ROUTE MISS', file, from.slice(0, 50)); body = body.split(from).join(to); } await rt.fulfill({ response: resp, body }); });
  }
  await page.goto(`${SITE}/hollow-crown/?test&seed=1&quality=${C.q || 'low'}`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 120000 });
  const out = await page.evaluate(async ([C, dbg]) => {
    const hc = window.__hc; await hc.ready; hc.setQuality(C.q || 'low');
    if (dbg) hc.debug(dbg);
    const res = [];
    for (const s of C.scenes || []) { hc.scene(s); for (let i = 0; i < (C.steps || 10); i++) hc.step(1); res.push({ name: s, f: hc.readLowRes() }); }
    if ((C.live || []).length) {
      await hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'normal', size: 5, bot: true, seed: 1 });
      for (const t of C.live) { while (hc.state().time < t) hc.step(30); hc.step(1); res.push({ name: 'live' + t, f: hc.readLowRes() }); res.push({ name: 'live' + t + 'id', f: hc.readPass('id') }); }
    }
    return res.map((r) => ({ name: r.name, w: r.f.w, h: r.f.h, data: r.f.data }));
  }, [C, dbg || null]);
  await page.close();
  return out;
}
const a = await frames(null, null), a2 = await frames(null, null), b = await frames(C.route, C.dbg);
for (let i = 0; i < a.length; i++) {
  const cnt = (x, y) => { let n = 0; for (let k = 0; k < x.data.length; k += 4) if (x.data[k] !== y.data[k] || x.data[k + 1] !== y.data[k + 1] || x.data[k + 2] !== y.data[k + 2]) n++; return n; };
  if (a[i].name.endsWith('id')) { const ids = {}; for (let k = 0; k < a[i].data.length; k += 4) if (a[i].data[k+3] !== b[i].data[k+3]) { const key = a[i].data[k+3] + '->' + b[i].data[k+3]; ids[key] = (ids[key]||0)+1; } console.log('id changes', JSON.stringify(ids)); }
  console.log(a[i].name, `${a[i].w}x${a[i].h}`, 'control vs control', cnt(a[i], a2[i]), 'px; control vs variant', cnt(a[i], b[i]), 'px');
}
if (C.dump) { const fs = await import('node:fs'); fs.writeFileSync(C.dump, JSON.stringify({ a: a.map(x=>({name:x.name,w:x.w,h:x.h,data:x.data})), b: b.map(x=>({name:x.name,w:x.w,h:x.h,data:x.data})) })); }
await browser.close();
