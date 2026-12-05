// Gloam Downs: walking with the blade in a real browser (public/lab/gloam-downs/?run&test&seed=7, openspec/changes/gloam-downs-walk-icons).
//   390x844 with touch: one finger holds the stick up, another holds Attack (real touches through CDP), and the lamplighter walks on
//     while the string plays: 60% or more of the distance the stick alone walks in the same time from the same spot;
//   1280x720 with keys: W and J held together, the same share of W alone;
//   at both, the string still plays (a cut shows while Attack is held) and nothing throws.
// The game is stepped with __gloam.tick(s, 'live'), which reads the real touches and keys on every step. Health is kept full.
// Needs this tree served:   python3 -m http.server 8765 --bind 127.0.0.1 --directory public
// Run: NODE_PATH=qa/browser/node_modules node qa/lab/gloam-downs-walk.e2e.mjs   (SITE_URL to point elsewhere, SHOTS=<dir>)
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
const { chromium } = createRequire(new URL('../browser/x.mjs', import.meta.url))('playwright');
const SITE = (process.env.SITE_URL || 'http://127.0.0.1:8765').replace(/\/$/, '');
const SHOTS = process.env.SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch({ executablePath, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let passed = 0;
const failed = [];
const check = (ok, name, data) => {
  const line = name + (data !== undefined ? ' ' + JSON.stringify(data) : '');
  if (ok) { passed++; console.log('PASS ' + line); } else { failed.push(line); console.log('FAIL ' + line); }
  return ok;
};
const G = (page, fn, arg) => page.evaluate(fn, arg);
const SAVE = { v: 4, seen: true, bank: 0 };
const SHARE = 0.6;

async function open(vp, touch) {
  const ctx = await browser.newContext({ viewport: vp, ...(touch ? { hasTouch: true, isMobile: true } : {}), deviceScaleFactor: 1 });
  await ctx.route('**/api/**', r => r.fulfill({ status: 204, body: '' }));
  await ctx.addInitScript(o => { try { localStorage.setItem('gloam-downs.run.v4', JSON.stringify(o)); localStorage.setItem('gloam-downs.touch-hint', '1'); } catch {} }, SAVE);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${SITE}/lab/gloam-downs/?run&test&seed=7`);
  await page.waitForFunction(() => window.__gloam?.ready() && window.__gloam.run()?.mode === 'lamp', null, { timeout: 240000 });
  if (touch) await page.tap('#bLampBegin'); else await page.click('#bLampBegin');
  await page.waitForFunction(() => window.__gloam.run().mode === 'play', null, { timeout: 240000 });
  await G(page, () => window.__gloam.tick(3.2, {}));
  const cdp = touch ? await ctx.newCDPSession(page) : null;
  const send = (type, pts = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id, radiusX: 6, radiusY: 6, force: 1 })) });
  return { ctx, page, errors, send };
}
/* a way from the spawn with 5 m of level ground: each of four facings is walked 1 s (stepped, not live) and the first with the feet
   kept within 0.3 m of their height is kept, so a stair or a drop does not spoil the measure. -> its yaw */
const levelWay = page => G(page, () => {
  const g = window.__gloam, p = g.points();
  for (const k of [0, 1, 2, 3]) {
    const yaw = p.spawn.yaw + (k * Math.PI) / 2;
    g.teleport(p.spawn.p[0], p.spawn.p[2], yaw); g.tick(0.3, {});
    const a = g.state();
    let dy = 0;
    for (let i = 0; i < 10; i++) { const s = g.tick(0.1, { mz: 1 }); dy = Math.max(dy, Math.abs(s.y - a.y)); }
    const b = g.state();
    if (dy < 0.3 && Math.hypot(b.x - a.x, b.z - a.z) > 4.5) return yaw;
  }
  return p.spawn.yaw;
});
// back to the spawn facing yaw, standing, health full
const home = (page, yaw) => G(page, yaw => {
  const g = window.__gloam, p = g.points();
  g.teleport(p.spawn.p[0], p.spawn.p[2], yaw);
  g.set?.({ hp: 9999, cool: [0, 0] });
  g.clearPosts?.();
  g.tick(0.5, {});
}, yaw);
// step 0.8 s with the real inputs, keeping health full; -> the distance walked, and whether a cut showed
const walkFor = page => G(page, () => {
  const a = window.__gloam.state();
  let cut = false;
  for (let i = 0; i < 8; i++) {
    window.__gloam.set?.({ hp: 9999 });
    const s = window.__gloam.tick(0.1, 'live');
    if (s.act && /^(cut|fin|hit)/.test(s.act.move)) cut = true;
  }
  const b = window.__gloam.state();
  return { d: +Math.hypot(b.x - a.x, b.z - a.z).toFixed(2), cut };
});

{ // 390x844, touch: the stick, then the stick and Attack
  const { ctx, page, errors, send } = await open({ width: 390, height: 844 }, true);
  const r = await G(page, () => { const R = id => { const b = document.querySelector(id).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }; return { stick: R('#stick'), attack: R('#bAttack') }; });
  const [sx, sy] = r.stick.map(Math.round), [ax, ay] = r.attack.map(Math.round);
  const yaw = await levelWay(page);
  const run = async withAttack => {
    await home(page, yaw);
    await send('touchStart', [[sx, sy, 1]]);
    await send('touchMove', [[sx, sy - 70, 1]]);
    if (withAttack) await send('touchStart', [[sx, sy - 70, 1], [ax, ay, 2]]);
    const w = await walkFor(page);
    if (withAttack) await send('touchEnd', [[ax, ay, 2]]);
    if (SHOTS && withAttack) await page.screenshot({ path: `${SHOTS}/walk-touch-390x844.png` });
    await send('touchEnd', [[sx, sy - 70, 1]]);
    return w;
  };
  const free = await run(false), cut = await run(true);
  check(free.d > 2, '390x844 touch: the stick alone walks', free);
  check(cut.cut, '390x844 touch: a cut plays while Attack is held', cut);
  check(cut.d >= SHARE * free.d, `390x844 touch: the stick with Attack held walks ${Math.round(SHARE * 100)}% or more of the stick alone`, { free: free.d, attack: cut.d, share: +(cut.d / free.d).toFixed(2) });
  check(!errors.length, '390x844 touch: no page errors', errors);
  await ctx.close();
}
{ // 1280x720, keys: W, then W and J
  const { ctx, page, errors } = await open({ width: 1280, height: 720 }, false);
  const yaw = await levelWay(page);
  const run = async withAttack => {
    await home(page, yaw);
    await page.keyboard.down('w');
    if (withAttack) await page.keyboard.down('j');
    const w = await walkFor(page);
    if (SHOTS && withAttack) await page.screenshot({ path: `${SHOTS}/walk-keys-1280x720.png` });
    if (withAttack) await page.keyboard.up('j');
    await page.keyboard.up('w');
    return w;
  };
  const free = await run(false), cut = await run(true);
  check(free.d > 2, '1280x720 keys: W alone walks', free);
  check(cut.cut, '1280x720 keys: a cut plays while J is held', cut);
  check(cut.d >= SHARE * free.d, `1280x720 keys: W and J walk ${Math.round(SHARE * 100)}% or more of W alone`, { free: free.d, attack: cut.d, share: +(cut.d / free.d).toFixed(2) });
  check(!errors.length, '1280x720 keys: no page errors', errors);
  await ctx.close();
}
await browser.close();
console.log(`\n${passed} passed, ${failed.length} failed`);
if (failed.length) { for (const f of failed) console.log('FAIL ' + f); process.exit(1); }
