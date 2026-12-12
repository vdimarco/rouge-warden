// G2b R2b: the CR-style live fight (seed 3, Sela, Emberhold, bot), per unit height and colors by model.
// NODE_PATH=/opt/node22/lib/node_modules node fight.cjs <outDir> [quality] [tag]   (ORIG=1: HEAD unit recipes; SITE_URL for another server)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [OUT, Q = 'high', TAG = 'x'] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  // ORIG=1: serve the committed (HEAD) unit recipes, so the before run uses the same sim as the after run.
  if (process.env.ORIG) {
    const { execSync } = require('child_process');
    await page.route('**/game/content/models/units/*.js', (route) => {
      const f = route.request().url().split('/').pop().split('?')[0];
      const body = execSync(`git show HEAD:public/hollow-crown/game/content/models/units/${f}`, { cwd: path.resolve(__dirname, '../../../../../..') });
      route.fulfill({ status: 200, contentType: 'text/javascript', body });
    });
  }
  await page.goto(`${process.env.SITE_URL || 'http://127.0.0.1:8765'}/hollow-crown/?test&quality=${Q}&seed=3`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 90000 });
  await page.evaluate(async () => { await window.__hc.ready; });
  await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'sela', bot: true, lock: false, seed: 3 }));
  await page.evaluate(() => { const hc = window.__hc; hc.step(900); hc.command({ type: 'center', on: false }); hc.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: true, dither: true, pass: null, bars: true }); });
  const all = [];
  let best = null;
  const measure = async () => page.evaluate(() => {
    const hc = window.__hc; hc.render();
    const f = hc.readLowRes(), n = hc.readPass('normal'), W = f.w, H = f.h;
    const st = hc.state(), us = st.units;
    const obj = new Map();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4; if (!(n.data[o + 2] & 128)) continue;
      const id = n.data[o + 3]; if (id < 140) continue;
      let e = obj.get(id); if (!e) obj.set(id, e = { x0: x, x1: x, y0: y, y1: y, px: 0, cols: new Set() });
      e.x0 = Math.min(e.x0, x); e.x1 = Math.max(e.x1, x); e.y0 = Math.min(e.y0, y); e.y1 = Math.max(e.y1, y); e.px++;
      e.cols.add((f.data[o] << 16) | (f.data[o + 1] << 8) | f.data[o + 2]);
    }
    const proj = us.map((u) => ({ u, p: hc.project(u.x, 0, u.z) }));
    const out = [];
    for (const [id, e] of obj) {
      if (e.px < 15) continue;
      // rows are bottom-up in readLowRes: screen y = H - 1 - y
      const cx = (e.x0 + e.x1) / 2, fy = H - 1 - e.y0;
      let b = null, bd = 1e9;
      for (const q of proj) { const d = Math.hypot(q.p[0] - cx, q.p[1] - fy); if (d < bd) { bd = d; b = q.u; } }
      out.push({ id, model: b ? b.model : null, kind: b ? b.kind : null, d: +bd.toFixed(1), h: e.y1 - e.y0 + 1, w: e.x1 - e.x0 + 1, colors: e.cols.size, px: e.px });
    }
    return { time: st.time, mood: st.mood, out };
  });
  for (let k = 0; k < 24; k++) {
    const c = await page.evaluate(() => {
      const hc = window.__hc; hc.step(450);
      const s = hc.state(); const u = s.units || [];
      let b = null;
      for (const a of u) {
        let n0 = 0, n1 = 0, nh = 0;
        for (const o of u) if (Math.hypot(o.x - a.x, o.z - a.z) < 6) { if (o.team === 0) n0++; else if (o.team === 1) n1++; if (o.kind === 'hero') nh++; }
        const sc = Math.min(n0, n1) * 2 + nh;
        if (!b || sc > b.sc) b = { sc, x: a.x, z: a.z, n0, n1, nh };
      }
      return { b, time: s.time };
    });
    await page.evaluate(([x, z]) => { const hc = window.__hc; hc.command({ type: 'center', on: false }); hc.camera(x, z); }, [c.b.x, c.b.z]);
    const m = await measure(); m.sc = c.b.sc; all.push(m);
    if (!best || c.b.sc > best.sc) { best = m; await page.screenshot({ path: path.join(OUT, `fight-${TAG}-${Q}.png`) }); }
  }
  fs.writeFileSync(path.join(OUT, `fight-${TAG}-${Q}.json`), JSON.stringify({ best, all }, null, 0));
  // summary over every sampled frame: per model, heights and colors of non-hero units
  const per = {};
  for (const m of all) for (const o of m.out) { if (o.kind === 'hero' || o.d > 12) continue; const r = per[o.model] || (per[o.model] = { n: 0, h: [], c: [] }); r.n++; r.h.push(o.h); r.c.push(o.colors); }
  const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
  for (const [k, r] of Object.entries(per)) console.log(k, 'n', r.n, 'h min/med', Math.min(...r.h), med(r.h), 'under12', r.h.filter((v) => v < 12).length, 'colors min/med', Math.min(...r.c), med(r.c), 'under6', r.c.filter((v) => v < 6).length);
  const bo = best.out.filter((o) => o.kind !== 'hero');
  console.log('best', best.time, best.mood, 'sc', best.sc, 'units', best.out.length, 'non-hero', bo.length, 'under12', bo.filter((o) => o.h < 12).length, 'colors<=5', best.out.filter((o) => o.colors <= 5).length);
  console.log(JSON.stringify(best.out.map((o) => [o.model, o.h, o.colors, o.d])));
  console.log('errors', errors.length, errors.slice(0, 3));
  await browser.close();
})();
