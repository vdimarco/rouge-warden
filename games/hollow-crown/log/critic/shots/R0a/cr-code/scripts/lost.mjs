import { createRequire } from 'node:module';
const require = createRequire('/opt/node-tools/node_modules/');
const { chromium } = require('playwright');
const OUT = '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R0a/cr-code';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); }); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
await p.goto('http://127.0.0.1:8765/hollow-crown/?test');
await p.waitForFunction(() => window.__hc); await p.evaluate(() => window.__hc.ready);
const snap = async (name) => { await p.evaluate(() => window.__hc.render()); const buf = await p.locator('canvas').screenshot({ path: `${OUT}/ctxloss-${name}.png` }); return buf; };
const title0 = await snap('title-before');
const r = await p.evaluate(async () => {
  const c = document.querySelector('canvas'); const gl = c.getContext('webgl2'); const ext = gl.getExtension('WEBGL_lose_context');
  ext.loseContext(); await new Promise((r) => setTimeout(r, 200));
  let duringErr = null; try { window.__hc.render(); window.__hc.step(3); } catch (e) { duringErr = String(e); }
  ext.restoreContext(); await new Promise((r) => setTimeout(r, 500));
  window.__hc.render(); const e1 = gl.getError();
  return { duringErr, glErrorAfter: e1, lost: gl.isContextLost() };
});
const title1 = await snap('title-after');
// pixel diff via page
const diff = await p.evaluate(async ([a, b]) => {
  const load = (u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + u; });
  const [ia, ib] = await Promise.all([load(a), load(b)]);
  const cv = new OffscreenCanvas(ia.width, ia.height); const x = cv.getContext('2d');
  x.drawImage(ia, 0, 0); const da = x.getImageData(0, 0, ia.width, ia.height).data;
  x.clearRect(0, 0, ia.width, ia.height); x.drawImage(ib, 0, 0); const db = x.getImageData(0, 0, ib.width, ib.height).data;
  let n = 0; for (let i = 0; i < da.length; i += 4) if (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2]) n++;
  return { changed: n, total: da.length / 4 };
}, [title0.toString('base64'), title1.toString('base64')]);
const ui = await p.evaluate(() => window.__hc.ui().length);
console.log(JSON.stringify({ ...r, diff, uiWidgets: ui, errs: errs.slice(0, 15), nErr: errs.length }, null, 1));
await b.close();
