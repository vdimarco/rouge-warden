// Browser check of the plan view, round 5: the lit floor, the long key shadows, the frame, the traces, the hero.
// Needs the site on 8765.
//   NODE_PATH=qa/browser/node_modules node qa/hairline/plan.e2e.mjs
// Env: SITE_URL, CHROME, SHOTS (folder for plan_r5.png at 3x). The node checks of the same items: plan.test.mjs.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';
import { paletteFor } from '../../public/hairline/engine/core/config.js';

const require = createRequire(new URL('../browser/', import.meta.url));
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || join(tmpdir(), 'hairline-shots');
mkdirSync(SHOTS, { recursive: true });
const exe = process.env.CHROME || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);

let n = 0;
const ok = (m) => { n++; console.log('ok', m); };
const errors = [];
const browser = await chromium.launch({
  executablePath: exe,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
async function open(quality) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${SITE}/hairline/?test&scale=3&view=plan&quality=${quality}`);
  await page.evaluate(() => window.__hl.ready);
  return page;
}
const lum = (h) => parseInt(h.slice(1, 3), 16) * 0.3 + parseInt(h.slice(3, 5), 16) * 0.59 + parseInt(h.slice(5, 7), 16) * 0.11;
const allowed = new Set(paletteFor('B1'));
const TEAL = new Set(['#1a4350', '#1f5a66', '#2b7b86']);
const OUT = '#2b2536', MID = '#433c50', CEN = '#4a555c', SHADOW = '#2b2536';
// The screen shows world y + 1 at row y (camera y 1): a world point (x, y) is the pixel (x, y - 1).
async function grab(page) {
  const px = await page.evaluate(() => { window.__hl.frame(); return Array.from(window.__hl.pixels(0, 0, 480, 270)); });
  const at = (x, y) => { const i = ((y - 1) * 480 + x) * 4; return '#' + [px[i], px[i + 1], px[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''); };
  const count = (x0, y0, x1, y1, f) => { let c = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (f(at(x, y))) c++; return c; };
  return { at, count };
}

const page = await open('high');
await page.evaluate(() => window.__hl.step(8));
const hero = await page.evaluate(() => window.__hl.state().hero);
const hx = Math.round(hero.x), hy = Math.round(hero.y);
const { at, count } = await grab(page);
await page.locator('#screen').screenshot({ path: `${SHOTS}/plan_r5.png` });
for (let y = 1; y < 270; y += 3) for (let x = 0; x < 480; x += 3) assert.ok(allowed.has(at(x, y)), `colour ${at(x, y)} at ${x},${y} is not in B1`);

// ---- 1. Three flat floor tones, lightest in the middle. Each 12 x 12 patch is one colour (a mote may drift through).
{
  const patch = (x0, y0) => { const mm = new Map(); for (let y = y0; y < y0 + 12; y++) for (let x = x0; x < x0 + 12; x++) mm.set(at(x, y), (mm.get(at(x, y)) || 0) + 1); return [...mm].sort((a, b) => b[1] - a[1])[0]; };
  const zones = [['along the frame', 26, 150, OUT], ['mid', 46, 150, MID], ['centre', 140, 104, CEN]];
  for (const [name, x, y, want] of zones) {
    const [hex, cnt] = patch(x, y);
    assert.equal(hex, want, `floor ${name}: ${hex}`);
    assert.ok(cnt >= 141, `floor ${name}: ${144 - cnt} px off the flat tone (a dither would give many)`);
  }
  assert.ok(lum(OUT) < lum(MID) && lum(MID) < lum(CEN));
  // The step between two tones is a hard line: one change along a row, no checker.
  const row = []; for (let x = 28; x < 50; x++) row.push(at(x, 160));
  let flips = 0; for (let i = 1; i < row.length; i++) if (row[i] !== row[i - 1]) flips++;
  assert.equal(flips, 1, `the edge between two floor tones flips ${flips} times`);
  ok(`floor: ${OUT} along the frame, ${MID} mid, ${CEN} centre, flat, hard edges`);
}

// ---- 2. Key shadows: 24 to 30 px, one flat step, to the lower left only.
{
  // Under the top wall at x 200 (no bay, no lamp): the floor is in shade from the ledge down.
  let depth = 0; while (depth < 60 && at(200, 24 + depth) === SHADOW) depth++;
  assert.ok(depth >= 22 && depth <= 30, `the top wall shades ${depth} px of floor`);
  assert.equal(at(200, 24 + depth + 4), MID, 'lit floor below the shadow');
  // Left of the right wall, the same.
  let wide = 0; while (wide < 60 && at(455 - wide, 180) === SHADOW) wide++;
  assert.ok(wide >= 22 && wide <= 30, `the right wall shades ${wide} px of floor`);
  // The bottom and left walls face the light: beyond the dark floor tone (14 px) the floor is lit.
  assert.equal(at(60, 150), MID); assert.equal(at(260, 228), MID);
  // The free block (x 352..384, y 112..144, in the lightest zone): a shadow along the diagonal from its lower left corner.
  let k = 0; while (k < 60 && at(351 - k, 144 + k) === SHADOW) k++;
  assert.ok(k >= 22 && k <= 30, `the block throws ${k} px left and ${k} px down`);
  assert.equal(at(388, 104), CEN, 'no shadow above right of the block');
  assert.equal(at(340, 100), CEN, 'no shadow above left of the block');
  const row = []; for (let x = 318; x < 350; x++) row.push(at(x, 132));   // up to the outline of the block
  assert.ok(new Set(row).size <= 2, `shadow row colours ${[...new Set(row)].join(' ')}`);
  let flips = 0; for (let i = 1; i < row.length; i++) if (row[i] !== row[i - 1]) flips++;
  assert.ok(flips <= 1, `the shadow edge flips ${flips} times`);
  ok(`shadows: top wall ${depth} px, right wall ${wide} px, block ${k} px, one flat step ${SHADOW}, down-left only`);
}

// ---- 3. A cyan wedge on the floor in front of each of the 8 lamps, and none between two lamps.
{
  const boxes = [[80, 24, 104, 46], [377, 24, 401, 46], [80, 226, 104, 248], [377, 226, 401, 248], [48, 48, 74, 74], [406, 48, 432, 74], [48, 198, 74, 224], [406, 198, 432, 224]];
  for (const [x0, y0, x1, y1] of boxes) {
    const teal = count(x0, y0, x1, y1, (c) => TEAL.has(c));
    assert.ok(teal >= 120, `lamp light near ${x0},${y0}: ${teal} teal px`);
  }
  assert.equal(count(190, 24, 214, 46, (c) => TEAL.has(c)), 0, 'no lamp light between two lamps');
  // Two steps: the core next to the lamp is the brighter teal. The wedge shows inside the wall shadow.
  assert.equal(at(92, 26), '#1f5a66'); assert.equal(at(92, 42), '#1a4350');
  assert.equal(at(107, 30), SHADOW, 'beside the wedge the floor is in the wall shadow');
  ok('lamp light: 8 teal wedges with a brighter core, visible in the wall shadow');
}

// ---- 4. The warm pool under the hero: two steps, a hard edge, radius 40 px.
{
  // A row 10 px below the pool centre, right of the hero: the inner step, the outer step, the floor.
  const row = []; for (let x = hx + 10; x <= hx + 42; x++) row.push(at(x, hy + 8));
  assert.deepEqual([...new Set(row)], ['#a2501f', '#6e5f52', CEN], `pool row ${[...new Set(row)].join(' ')}`);
  let flips = 0; for (let i = 1; i < row.length; i++) if (row[i] !== row[i - 1]) flips++;
  assert.equal(flips, 2, 'two hard steps, no checker');
  assert.equal(at(hx + 38, hy - 2), '#6e5f52'); assert.notEqual(at(hx + 42, hy - 2), '#6e5f52');
  ok('hero pool: #a2501f inside #6e5f52, hard edges, 40 px radius');
}

// ---- 5. The hero stands in it with weight: a shadow the size of the body to the lower left, none to the upper right.
{
  const dark = (c) => c === '#6b3216' || c === '#433c50' || c === '#3a1d10';
  const shadow = count(hx - 24, hy - 2, hx + 4, hy + 20, dark);
  assert.ok(shadow >= 200, `hero shadow: ${shadow} px (the body is 20 x 29)`);
  assert.equal(at(hx - 10, hy + 8), '#6b3216', 'the shadow on the inner pool step is the dark copper');
  assert.equal(count(hx + 11, hy + 1, hx + 18, hy + 10, dark), 0, 'no shadow to the right of the feet');
  let cyan = 0, cream = 0;
  for (let y = hy - 30; y <= hy; y++) for (let x = hx - 10; x < hx + 10; x++) { const c = at(x, y); if (c === '#5ff3ff' || c === '#e8ffff') cyan++; if (c === '#f2e6d0' || c === '#c9b79a') cream++; }
  assert.ok(cyan >= 20 && cream >= 150, `hero: ${cyan} visor px, ${cream} shell px`);
  // Cream legs on a brown sole (round 5): the feet rows hold cream, and the bottom row the shell dark.
  assert.ok(count(hx - 8, hy - 4, hx + 8, hy - 1, (c) => c === '#c9b79a' || c === '#f2e6d0') >= 8, 'cream legs');
  assert.ok(count(hx - 8, hy - 1, hx + 8, hy + 1, (c) => c === '#6e5f52') >= 3, 'brown soles');
  ok(`hero: shadow ${shadow} px to the lower left, cream legs on soles`);
}

// ---- 6. The frame: bevelled tiles, a lit ledge on the bottom wall, a shaded one on the top wall.
{
  // First tile of the top wall: x 25..50, y 2..18.
  assert.equal(at(36, 2), '#d9772c', 'light top edge'); assert.equal(at(49, 10), '#d9772c', 'light right edge');
  assert.equal(at(36, 10), '#a2501f', 'tile face');
  assert.equal(at(36, 17), '#3a1d10', 'dark bottom edge'); assert.equal(at(25, 10), '#3a1d10', 'dark left edge');
  assert.equal(at(51, 10), '#6b3216', 'the body between two tiles is the dark red copper');
  // The ledge is 4 px (y 20..23 on the top wall, 248..251 on the bottom wall).
  assert.ok(lum(at(280, 249)) > lum(at(280, 21)) + 15, `bottom ledge ${at(280, 249)} is lit, top ledge ${at(280, 21)} is in shade`);
  assert.ok(lum(at(280, 251)) > lum(at(280, 249)) + 40, `a light riser line over the lit ledge (${at(280, 251)})`);
  assert.ok(lum(at(280, 249)) < lum('#a2501f'), 'the ledge is a darker step than a tile face');
  const orange = count(0, 1, 480, 24, (c) => c === '#f2a24a' || c === '#ffd08a') + count(0, 248, 480, 270, (c) => c === '#f2a24a' || c === '#ffd08a');
  assert.ok(orange < 80, `${orange} bright orange px on the top and bottom walls`);
  ok('frame: bevelled tiles in #3a1d10 #6b3216 #a2501f #d9772c, 4 px ledge lit below and shaded above');
}

// ---- 7. Traces: 2 px of dark red copper, a 4 px pad.
{
  // The flat run from 200,196 to 330,196.
  let px2 = 0; for (let y = 190; y < 202; y++) if (at(262, y) === '#6b3216') px2++;
  assert.equal(px2, 2, `the trace is ${px2} px thick`);
  // The pad at 400,150 (the end of a run in the lit floor): 4 px wide.
  let padW = 0; for (let x = 394; x < 408; x++) if (['#a2501f', '#f2a24a', '#d9772c'].includes(at(x, 150))) padW++;
  assert.ok(padW >= 3 && padW <= 4, `the pad is ${padW} px wide`);
  ok('traces: 2 px in #6b3216, 4 px pads');
}
await page.close();

// ---- The shadows keep their length on Medium and Low (fewer samples, wider stride).
for (const q of ['medium', 'low']) {
  const p2 = await open(q);
  await p2.evaluate(() => window.__hl.step(8));
  const g = await grab(p2);
  let depth = 0; while (depth < 60 && g.at(200, 24 + depth) === SHADOW) depth++;
  assert.ok(depth >= 20 && depth <= 30, `${q}: the top wall shades ${depth} px`);
  ok(`${q}: top wall shadow ${depth} px`);
  await p2.close();
}

assert.deepEqual(errors, [], 'page errors');
await browser.close();
console.log(`plan.e2e: ${n} checks passed`);
