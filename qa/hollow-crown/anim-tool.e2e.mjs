// Browser checks for the anim viewer (package E5) in headless Chromium.
// Run (site served on 8765): node qa/hollow-crown/anim-tool.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS (default games/hollow-crown/log/shots/e5).
// The viewer plays every clip of every unit with stick figures and the box-part stand-in, shows the foot
// slide table, and its numbers must match the node measure (engine/anim/measure.js).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/e5');
const A = await import('../../public/hollow-crown/engine/anim/index.js');

let passed = 0, failed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '\n     ', e.message); }
}

fs.mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error' && !/_refs\//.test(m.text()) && !/Failed to load resource/.test(m.text())) consoleErrors.push(m.text()); });
page.on('pageerror', (e) => consoleErrors.push(String(e)));
await page.goto(SITE + '/hollow-crown/tools/anim.html');
await page.waitForFunction(() => window.__anim && window.__anim.ready);
await page.evaluate(() => window.__anim.ready);

// node side: every table the game lists
const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/hollow-crown/game/content/anim/index.json'), 'utf8'));
const units = {};
for (const f of idx.files) Object.assign(units, A.loadPoseTables(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/hollow-crown/game/content/anim', f), 'utf8'))).units);
const clipCount = Object.values(units).reduce((n, u) => n + Object.keys(u.clips).length, 0);

await check('viewer lists every unit and clip of every synced table', async () => {
  const ids = await page.evaluate(() => window.__anim.units());
  assert.deepEqual(ids.sort(), Object.keys(units).sort());
  for (const id of ids) assert.deepEqual(await page.evaluate((u) => window.__anim.clips(u), id), Object.keys(units[id].clips));
});

let report;
await check('every clip of every unit plays with stick figures and the box stand-in, no errors', async () => {
  report = await page.evaluate(() => window.__anim.playAll());
  assert.equal(report.length, clipCount);
  const empty = report.filter((r) => !(r.minModelPixels > 20));
  assert.deepEqual(empty, [], 'model drawn in every frame');
  const errs = await page.evaluate(() => window.__anim.errors.slice());
  assert.deepEqual(errs, []);
  console.log(`  ${report.length} clips, ${report.reduce((n, r) => n + r.frames, 0)} frames drawn`);
});

await check('event marks and live events show while playing', async () => {
  const st = await page.evaluate(() => { window.__anim.select('barkling', 'attack'); for (let i = 0; i < 20; i++) document.getElementById('step').click(); return document.getElementById('info').textContent; });
  assert.ok(/hit/.test(st), 'hit event listed: ' + st);
});

await check('foot slide table in the viewer matches the node measure', async () => {
  const rows = await page.evaluate(() => window.__anim.slideTable());
  const lines = [];
  for (const r of rows) {
    const want = A.footSlide(units[r.unit], r.clip).maxPx;
    assert.ok(Math.abs(r.px - want) < 1e-6, `${r.unit}.${r.clip}: ${r.px} vs ${want}`);
    if (r.verdict !== 'n/a (glides)') assert.ok(r.px <= 1, `${r.unit}.${r.clip}: ${r.px} px over the 1 px budget`);
    lines.push(`${r.unit}.${r.clip} ${r.px.toFixed(2)} px ${r.verdict} (stance ${r.beta.toFixed(2)}, ${r.f.toFixed(2)} cycles/s)`);
  }
  console.log('  ' + lines.join('\n  '));
  const html = await page.locator('#slide').innerText();
  assert.ok(html.includes('mirrow.run'));
});

await check('screenshots of the viewer saved for the critic', async () => {
  for (const [u, c] of [['brannoc', 'run'], ['mirrow', 'attackA'], ['gorrum', 'run'], ['wren', 'castW'], ['barkling', 'walk'], ['cindermaw', 'attack']]) {
    await page.evaluate(([a, b]) => { window.__anim.select(a, b); for (let i = 0; i < 9; i++) document.getElementById('step').click(); }, [u, c]);
    await page.screenshot({ path: path.join(SHOTS, `anim-${u}-${c}.png`) });
  }
  assert.ok(fs.existsSync(path.join(SHOTS, 'anim-brannoc-run.png')));
});

await check('no console errors', async () => { assert.deepEqual(consoleErrors, []); });

await browser.close();
console.log(`\nanim-tool: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
