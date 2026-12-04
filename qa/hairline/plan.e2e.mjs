// Browser check of the plan view, round 6: the calm floor, the painted shadows, the wedges, the pool, the frame, the hero.
// Needs the site on 8765.
//   NODE_PATH=qa/browser/node_modules node qa/hairline/plan.e2e.mjs
// Env: SITE_URL, CHROME, SHOTS (folder for plan_r6.png at 3x). The node checks of the same items: plan.test.mjs.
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
const TEAL = new Set(['#2b7b86']);
const FLOOR = '#433c50', LIT = '#524a60', SHADOW = '#2b2536', POOL = '#62504f';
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
await page.locator('#screen').screenshot({ path: `${SHOTS}/plan_r6.png` });
for (let y = 1; y < 270; y += 3) for (let x = 0; x < 480; x += 3) assert.ok(allowed.has(at(x, y)), `colour ${at(x, y)} at ${x},${y} is not in B1`);

// ---- 1. One floor tone and one lit zone a step lighter. Each 12 x 12 patch is one colour (a mote may drift through).
{
  const patch = (x0, y0) => { const mm = new Map(); for (let y = y0; y < y0 + 12; y++) for (let x = x0; x < x0 + 12; x++) mm.set(at(x, y), (mm.get(at(x, y)) || 0) + 1); return [...mm].sort((a, b) => b[1] - a[1])[0]; };
  const zones = [['floor', 44, 150, FLOOR], ['floor below the top wall shadow', 144, 48, FLOOR], ['lit zone', 140, 104, LIT]];
  for (const [name, x, y, want] of zones) {
    const [hex, cnt] = patch(x, y);
    assert.equal(hex, want, `${name}: ${hex}`);
    assert.ok(cnt >= 141, `${name}: ${144 - cnt} px off the flat tone (a dither would give many)`);
  }
  assert.ok(lum(LIT) - lum(FLOOR) >= 8 && lum(LIT) - lum(FLOOR) <= 25, 'one small step');
  // The step between the two tones is a hard line: one change along a row, no checker.
  const row = []; for (let x = 60; x < 84; x++) row.push(at(x, 160));
  let flips = 0; for (let i = 1; i < row.length; i++) if (row[i] !== row[i - 1]) flips++;
  assert.equal(flips, 1, `the edge between the two floor tones flips ${flips} times`);
  // Its 45 degree corner moves 1 px for each row.
  const first = (y) => { for (let x = 72; x < 130; x++) if (at(x, y) === LIT) return x; return -1; };
  for (let y = 80; y < 98; y++) assert.equal(first(y) - first(y + 1), 1, `lit zone corner at row ${y}: ${first(y)} then ${first(y + 1)}`);
  ok(`floor: ${FLOOR}, lit zone ${LIT}, flat, hard edges, 1 px diagonal steps`);
}

// ---- 2. Wall shadows: 24 px, one flat colour, to the lower left only, joined, 1 px diagonal steps.
{
  let depth = 0; while (depth < 60 && at(280, 24 + depth) === SHADOW) depth++;
  assert.equal(depth, 24, `the top wall shades ${depth} px of floor`);
  assert.equal(at(280, 24 + depth + 4), FLOOR, 'lit floor below the shadow');
  let wide = 0; while (wide < 60 && at(455 - wide, 180) === SHADOW) wide++;
  assert.equal(wide, 24, `the right wall shades ${wide} px of floor`);
  // The bottom and left walls face the light: no shadow along them.
  assert.equal(at(30, 150), FLOOR); assert.equal(at(260, 242), FLOOR);
  // The free block (x 352..384, y 112..144, in the lit zone): a shadow along the diagonal from its lower left corner.
  let k = 0; while (k < 60 && at(351 - k, 144 + k) === SHADOW) k++;
  assert.equal(k, 24, `the block throws ${k} px left and ${k} px down`);
  assert.equal(at(388, 104), LIT, 'no shadow above right of the block');
  assert.equal(at(340, 100), LIT, 'no shadow above left of the block');
  const row = []; for (let x = 318; x < 350; x++) row.push(at(x, 132));   // up to the outline of the block
  assert.ok(new Set(row).size <= 2, `shadow row colours ${[...new Set(row)].join(' ')}`);
  let flips = 0; for (let i = 1; i < row.length; i++) if (row[i] !== row[i - 1]) flips++;
  assert.ok(flips <= 1, `the shadow edge flips ${flips} times`);
  // The slanted edge of the block's shadow (from 384,144 to 360,168) moves 1 px for each row.
  const last = (y) => { let r = -1; for (let x = 330; x < 392; x++) if (at(x, y) === SHADOW) r = x; return r; };
  for (let y = 146; y < 166; y++) assert.equal(last(y) - last(y + 1), 1, `block shadow edge at row ${y}: ${last(y)} then ${last(y + 1)}`);
  // The wall shadow and the shadow of the first bay (x 112..144) are one shape: no lit px where they meet.
  for (let x = 90; x < 111; x++) assert.equal(at(x, 47), SHADOW, `joined shadow at ${x},47`);
  assert.equal(at(100, 60), SHADOW, 'the bay shadow continues below the wall shadow');
  assert.equal(count(88, 44, 112, 72, (c) => c === FLOOR), count(88, 60, 100, 72, (c) => c === FLOOR), 'no lit strip between the two shadows');
  ok(`shadows: top wall ${depth} px, right wall ${wide} px, block ${k} px, one flat colour ${SHADOW}, joined, 1 px steps`);
}

// ---- 3. A teal wedge on the floor in front of each of the 8 lamps: one step, 16 px, a dithered last row.
{
  const boxes = [[173, 24, 199, 40], [281, 24, 307, 40], [65, 232, 91, 248], [389, 232, 415, 248], [44, 54, 74, 84], [401, 49, 431, 79], [49, 193, 79, 223], [401, 193, 431, 223]];
  for (const [x0, y0, x1, y1] of boxes) {
    const teal = count(x0, y0, x1, y1, (c) => TEAL.has(c));
    assert.ok(teal >= 200 && teal <= 400, `lamp light near ${x0},${y0}: ${teal} teal px`);
  }
  assert.ok(count(150, 24, 170, 46, (c) => TEAL.has(c)) <= 1, 'no lamp light between two lamps');
  // One flat step over the wall shadow (it is drawn after the shadows): rows 24..38 are solid teal.
  for (let y = 24; y < 39; y++) assert.equal(at(186, y), '#2b7b86', `wedge row ${y}`);
  // The 16th row is dithered: every second px.
  const last = []; for (let x = 173; x < 199; x++) last.push(at(x, 39));
  const on = last.filter((c) => c === '#2b7b86').length;
  assert.ok(on >= 12 && on <= 14, `the last row has ${on} of 26 px`);
  for (let i = 1; i < last.length; i++) assert.notEqual(last[i], last[i - 1], 'the last row alternates');
  assert.equal(count(173, 40, 199, 44, (c) => TEAL.has(c)), 0, 'nothing past 16 px');
  assert.equal(at(205, 30), SHADOW, 'beside the wedge the floor is in the wall shadow');
  assert.ok(lum('#2b7b86') > lum(LIT), 'lighter than the lit floor');
  ok('lamp light: 8 teal wedges, one step, 15 solid rows and a dithered 16th, over the wall shadow');
}

// ---- 4. The warm pool under the hero: one step, a hard edge, radius 30 px, a warm floor tone.
{
  const row = []; for (let x = hx + 10; x <= hx + 36; x++) row.push(at(x, hy + 8));
  assert.deepEqual([...new Set(row)], [POOL, LIT], `pool row ${[...new Set(row)].join(' ')}`);
  let flips = 0; for (let i = 1; i < row.length; i++) if (row[i] !== row[i - 1]) flips++;
  assert.equal(flips, 1, 'one hard step, no checker');
  assert.equal(at(hx + 28, hy - 2), POOL); assert.notEqual(at(hx + 31, hy - 2), POOL);
  // No copper disc is left: the only copper near the hero is the trace pad (16 px) and its line.
  assert.ok(count(hx - 34, hy - 36, hx + 34, hy + 32, (c) => c === '#a2501f') <= 20, 'no copper pool');
  // The visor light: a 2 px teal bar on the floor ahead of the hero (it faces east at the start).
  assert.equal(hero.facing8, 0);
  assert.equal(count(hx + 12, hy - 10, hx + 22, hy + 4, (c) => TEAL.has(c)), 16, 'a 2 x 8 px visor bar ahead of the hero');
  ok(`hero pool: one disc ${POOL} of radius 30 px, hard edge; visor bar ahead`);
}

// ---- 5. The hero stands in it with weight: a dark floor shadow to the lower left, none to the upper right.
{
  const dark = (c) => c === SHADOW;
  const shadow = count(hx - 24, hy - 6, hx + 6, hy + 18, dark);
  assert.ok(shadow >= 120, `hero shadow: ${shadow} px in the dark floor step`);
  assert.equal(at(hx - 8, hy + 7), SHADOW, 'the shadow on the pool is the dark floor step');
  assert.equal(count(hx + 9, hy + 1, hx + 18, hy + 10, dark), 0, 'no shadow to the right of the feet');
  let cyan = 0, cream = 0, line = 0, black = 0;
  for (let y = hy - 32; y <= hy; y++) for (let x = hx - 12; x < hx + 12; x++) { const c = at(x, y); if (c === '#5ff3ff' || c === '#e8ffff') cyan++; if (c === '#f2e6d0' || c === '#c9b79a') cream++; if (c === '#3a1d10') line++; if (c === '#1a1220') black++; }
  assert.ok(cyan >= 20 && cream >= 150, `hero: ${cyan} visor px, ${cream} shell px`);
  // Round 6: the outline is the dark brown. The violet-black is left for the bezel, the slots and the gaps.
  assert.ok(line >= 60 && line > black, `hero outline: ${line} brown px, ${black} violet-black px`);
  assert.ok(count(hx - 8, hy - 4, hx + 8, hy - 1, (c) => c === '#c9b79a' || c === '#f2e6d0') >= 8, 'cream legs');
  assert.ok(count(hx - 8, hy - 2, hx + 8, hy + 2, (c) => c === '#6e5f52') >= 3, 'brown soles');
  ok(`hero: shadow ${shadow} px to the lower left in ${SHADOW}, brown outline (${line} px), cream legs on soles`);
}

// ---- 5b. The hero reads in all 8 facings: each is its own picture, and the visor bar leads.
{
  const dirs = [['right'], ['right', 'down'], ['down'], ['left', 'down'], ['left'], ['left', 'up'], ['up'], ['right', 'up']];
  const seen = new Set();
  for (let f = 0; f < 8; f++) {
    await page.evaluate(() => window.__hl.views.plan.spawnAt(244, 150));
    const held = {}; for (const d of dirs[f]) held[d] = true;
    await page.evaluate((h) => { window.__hl.step(9, h); window.__hl.step(30, {}); }, held);
    const st = await page.evaluate(() => window.__hl.state().hero);
    assert.equal(st.facing8, f);
    const g = await grab(page);
    const x = Math.round(st.x), y = Math.round(st.y);
    let sig = '', cream = 0, teal = 0;
    for (let yy = y - 32; yy <= y; yy++) for (let xx = x - 12; xx < x + 12; xx++) { const c = g.at(xx, yy); sig += c === '#5ff3ff' || c === '#e8ffff' ? 'v' : c === '#1a1220' ? 'd' : c === '#c9b79a' || c === '#f2e6d0' ? 'c' : '.'; if (c === '#c9b79a' || c === '#f2e6d0') cream++; }
    seen.add(sig);
    assert.ok(cream >= 150, `facing ${f}: ${cream} shell px`);
    // The bar lies on the side the hero looks to.
    const cx = Math.round(Math.cos(f * Math.PI / 4)), cy = Math.round(Math.sin(f * Math.PI / 4));
    const bx = cx > 0 ? [x + 10, x + 24] : cx < 0 ? [x - 24, x - 10] : [x - 6, x + 6];
    const by = cy > 0 ? [y + 1, y + 16] : cy < 0 ? [y - 40, y - 24] : [y - 10, y + 4];
    teal = g.count(bx[0], by[0], bx[1], by[1], (c) => TEAL.has(c));
    assert.ok(teal >= 12, `facing ${f}: ${teal} px of visor light ahead`);
  }
  assert.equal(seen.size, 8, 'eight different pictures');
  await page.evaluate(() => { window.__hl.views.plan.reset(); window.__hl.step(1, {}); });
  await grab(page);
  ok('hero: 8 facings are 8 pictures, each with the visor bar ahead');
}

// ---- 6. The frame: bevelled tiles, every third one wide, a lit ledge on the bottom wall, a shaded one on the top wall.
{
  // Third tile of the top wall: x 106..131, y 2..18.
  assert.equal(at(117, 2), '#d9772c', 'light top edge'); assert.equal(at(130, 10), '#d9772c', 'light right edge');
  assert.equal(at(117, 10), '#a2501f', 'tile face');
  assert.equal(at(117, 17), '#3a1d10', 'dark bottom edge'); assert.equal(at(106, 10), '#3a1d10', 'dark left edge');
  assert.equal(at(132, 10), '#6b3216', 'the body between two tiles is the dark red copper');
  // The second tile is a wide one: x 52..104, one face with no body line in it.
  assert.equal(count(53, 5, 103, 6, (c) => c === '#a2501f'), 50, 'a wide tile: 52 px in one piece');
  assert.equal(at(52, 5), '#3a1d10'); assert.equal(at(103, 5), '#d9772c');
  // The ledge is 4 px (y 20..23 on the top wall, 248..251 on the bottom wall).
  assert.equal(at(280, 21), '#3a1d10', 'the top ledge is in shade'); assert.equal(at(280, 249), '#6b3216', 'the bottom ledge is lit');
  assert.ok(lum(at(280, 251)) > lum(at(280, 249)) + 40, `a light riser line over the lit ledge (${at(280, 251)})`);
  assert.ok(lum(at(280, 249)) < lum('#a2501f'), 'the ledge is a darker step than a tile face');
  const orange = count(0, 1, 480, 24, (c) => c === '#f2a24a' || c === '#ffd08a') + count(0, 248, 480, 270, (c) => c === '#f2a24a' || c === '#ffd08a');
  assert.ok(orange < 80, `${orange} bright orange px on the top and bottom walls`);
  // No lamp under the HUD panel (0..146 by 0..26 px): no cyan there.
  assert.equal(count(0, 1, 147, 27, (c) => c === '#3fe0ff' || c === '#bff8ff' || c === '#1596b8'), 0, 'no lamp under the HUD panel');
  ok('frame: bevelled tiles in #3a1d10 #6b3216 #a2501f #d9772c, every third wide, 4 px ledge lit below and shaded above, lamps clear of the HUD');
}

// ---- 7. Traces: 2 px of dark red copper, a 4 px pad.
{
  // The flat run from 200,196 to 330,196.
  const col = []; for (let y = 190; y < 202; y++) col.push(at(262, y));
  // A lit run may carry a 1 px glint on its upper row.
  const px2 = col.filter((c) => c === '#6b3216' || c === '#a2501f' || c === '#d9772c').length;
  assert.equal(px2, 2, `the trace is ${px2} px thick (${col.join(' ')})`);
  assert.ok(col.includes('#6b3216'), 'the trace body is the dark red copper');
  // The pad at 400,150 (the end of a run in the lit floor): 4 px wide.
  let padW = 0; for (let x = 394; x < 408; x++) if (['#a2501f', '#f2a24a', '#d9772c'].includes(at(x, 150))) padW++;
  assert.ok(padW >= 3 && padW <= 4, `the pad is ${padW} px wide`);
  ok('traces: 2 px in #6b3216, 4 px pads');
}
await page.close();

// ---- The wall shadows are painted, so Medium and Low show the same 24 px.
for (const q of ['medium', 'low']) {
  const p2 = await open(q);
  await p2.evaluate(() => window.__hl.step(8));
  const g = await grab(p2);
  let depth = 0; while (depth < 60 && g.at(280, 24 + depth) === SHADOW) depth++;
  assert.equal(depth, 24, `${q}: the top wall shades ${depth} px`);
  ok(`${q}: top wall shadow ${depth} px`);
  await p2.close();
}

assert.deepEqual(errors, [], 'page errors');
await browser.close();
console.log(`plan.e2e: ${n} checks passed`);
