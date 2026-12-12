// R1 game-module contract in the browser (package GI): on the served game page, every game module named
// in BUILD_PLAN G1 to G7 loads with its agreed exports, the map file is served and parses, and the page
// logs no console errors. Headless Chromium with SwiftShader.
// Run (site served on 8765): node qa/hollow-crown/contracts.e2e.mjs   Env: SITE_URL.
import { createRequire } from 'node:module';
import { CONTRACT, MAP_FILE } from './contracts.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(SITE + '/hollow-crown/?test');
await page.waitForFunction(() => window.__hc && window.__hc.ready, null, { timeout: 60000 });
await page.evaluate(() => window.__hc.ready);

await check(`all ${Object.keys(CONTRACT).length} game modules load in the page with their exports`, async () => {
  const problems = await page.evaluate(async (contract) => {
    const out = [];
    for (const [file, want] of Object.entries(contract)) {
      let m;
      try { m = await import('/hollow-crown/game/' + file); } catch (e) { out.push(`${file}: ${e.message}`); continue; }
      for (const [name, type] of Object.entries(want)) {
        const v = m[name];
        if (v === undefined) out.push(`${file}: missing ${name}`);
        else if (type === 'f' && typeof v !== 'function') out.push(`${file}: ${name} not a function`);
        else if (type !== 'f' && (typeof v !== 'object' || v === null)) out.push(`${file}: ${name} not an object`);
      }
    }
    return out;
  }, CONTRACT);
  assert(problems.length === 0, problems.join('; '));
});

await check('the map file is served and parses as a valid level', async () => {
  const r = await page.evaluate(async (file) => {
    const { parseLevel, validate } = await import('/hollow-crown/engine/level/index.js');
    const json = await (await fetch('/hollow-crown/game/' + file)).json();
    return { id: json.id, errors: validate(parseLevel(json)) };
  }, MAP_FILE);
  assert(r.id === 'ardenmere' && r.errors.length === 0, JSON.stringify(r));
});

await check('the title still renders after the imports, no console errors', async () => {
  await page.evaluate(() => window.__hc.step(2));
  const s = await page.evaluate(() => window.__hc.state().screen);
  assert(s === 'title', 'screen ' + s);
  assert(errors.length === 0, errors.join(' | '));
  return 'screen title';
});

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
