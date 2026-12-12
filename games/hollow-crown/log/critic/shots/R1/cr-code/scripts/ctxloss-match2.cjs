// CR-code R1: context loss in a live match, compared against a twin session with the same seed and the
// same number of step() and render() calls. Sessions: A and A' (control, no loss), B (loss + restore
// between two render calls, no steps while lost). Then B keeps playing 300 ticks.
// NODE_PATH=/opt/node-tools/node_modules node ctxloss-match2.cjs [quality]
const { chromium } = require('playwright');
const path = require('path');
const OUT = path.resolve(__dirname, '..');
const Q = process.argv[2] || 'low';
async function session(browser, lose, tag) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(`http://127.0.0.1:8765/hollow-crown/?test&quality=${Q}&seed=3`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await page.evaluate(() => window.__hc.ready);
  await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', bot: true, seed: 3 }));
  await page.evaluate(() => { for (let k = 0; k < 16; k++) window.__hc.step(150); window.__hc.render(); });
  const r = await page.evaluate(async (lose) => {
    const c = document.querySelector('canvas'), gl = c.getContext('webgl2'), ext = gl.getExtension('WEBGL_lose_context');
    const wait = (type) => new Promise((res) => { const f = () => { c.removeEventListener(type, f); setTimeout(res, 100); }; c.addEventListener(type, f); });
    if (lose) { const l = wait('webglcontextlost'); ext.loseContext(); await l; const b = wait('webglcontextrestored'); ext.restoreContext(); await b; }
    window.__hc.render();
    return { glError: gl.getError(), lost: gl.isContextLost(), tick: window.__hc.state().tick };
  }, lose);
  const shot = await page.screenshot({ path: path.join(OUT, `ctxloss-match-${Q}-${tag}.png`) });
  let after = null;
  if (lose) after = await page.evaluate(() => { window.__hc.step(300); window.__hc.render(); const s = window.__hc.state(); return { screen: s.screen, time: s.time }; });
  await page.close();
  return { r, shot, errors, after };
}
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const A = await session(browser, false, 'A'), A2 = await session(browser, false, 'A2'), B = await session(browser, true, 'B-lost');
  const p = await browser.newPage();
  const cmp = (a, b) => p.evaluate(async ([a, b]) => {
    const load = (u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + u; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const cv = new OffscreenCanvas(ia.width, ia.height), x = cv.getContext('2d');
    x.drawImage(ia, 0, 0); const da = x.getImageData(0, 0, ia.width, ia.height).data;
    x.clearRect(0, 0, ia.width, ia.height); x.drawImage(ib, 0, 0); const db = x.getImageData(0, 0, ib.width, ib.height).data;
    let n = 0, box = [1e9, 1e9, -1, -1];
    for (let i = 0; i < da.length; i += 4) if (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2]) { n++; const q = i / 4, X = q % ia.width, Y = (q / ia.width) | 0; box = [Math.min(box[0], X), Math.min(box[1], Y), Math.max(box[2], X), Math.max(box[3], Y)]; }
    return { n, box };
  }, [a.toString('base64'), b.toString('base64')]);
  console.log(JSON.stringify({ quality: Q, ticks: [A.r.tick, A2.r.tick, B.r.tick], control_A_vs_A2: await cmp(A.shot, A2.shot), lost_A_vs_B: await cmp(A.shot, B.shot), B: B.r, after: B.after, errors: [A.errors, A2.errors, B.errors] }));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
