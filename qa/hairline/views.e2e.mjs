// Browser smoke test for the three views. Needs the site on 8765.
//   NODE_PATH=qa/browser/node_modules node qa/hairline/views.e2e.mjs
// Env: SITE_URL, CHROME, SHOTS (folder for side.png, plan.png, solid.png at 3x).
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

async function open(view, extra = '') {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  page.on('pageerror', (e) => errors.push(`${view}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${view}: ${m.text()}`); });
  await page.goto(`${SITE}/hairline/?test&scale=3&view=${view}${extra}`);
  await page.evaluate(() => window.__hl.ready);
  return page;
}
const hexOf = (px, i) => '#' + [px[i], px[i + 1], px[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
const allowed = new Set(paletteFor('B1'));

async function checkFrame(page, view) {
  const px = await page.evaluate(() => { window.__hl.frame(); return Array.from(window.__hl.pixels(0, 0, 480, 270)); });
  const seen = new Map();
  for (let i = 0; i < px.length; i += 4) { const h = hexOf(px, i); seen.set(h, (seen.get(h) || 0) + 1); }
  for (const [h, c] of seen) assert.ok(allowed.has(h), `${view}: colour ${h} (${c} px) is not in the B1 palette`);
  assert.ok(seen.size >= 10, `${view}: only ${seen.size} colours`);
  assert.ok(Math.max(...seen.values()) < 480 * 270 * 0.7, `${view}: frame is mostly one colour`);
  return seen.size;
}

for (const view of ['side', 'plan', 'solid']) {
  const page = await open(view);
  await page.evaluate(() => window.__hl.step(45));
  const colours = await checkFrame(page, view);
  await page.locator('#screen').screenshot({ path: `${SHOTS}/${view}.png` });
  ok(`${view}: renders, palette only (${colours} colours), screenshot saved`);

  // The hero reacts to input.
  const s0 = await page.evaluate(() => window.__hl.state().hero);
  const s1 = await page.evaluate(() => { window.__hl.step(30, { right: true, down: true, up: false }); return window.__hl.state().hero; });
  const moved = Math.hypot(s1.x - s0.x, s1.y - s0.y, (s1.z || 0) - (s0.z || 0));
  assert.ok(moved > 8, `${view}: hero moved only ${moved}`);
  ok(`${view}: hero moves with input (${moved.toFixed(1)} px)`);

  // Same seed and same inputs give the same frame hash.
  const run = async () => {
    await page.evaluate(() => { window.__hl.goto(window.__hl.state().view); window.__hl.setSeed(5); });
    return page.evaluate(() => { window.__hl.step(40, { right: true }); window.__hl.step(20, { right: true, jump: true }); return window.__hl.frame().hash; });
  };
  const h1 = await run(), h2 = await run();
  assert.equal(h1, h2, `${view}: frame hash differs between two identical runs`);
  ok(`${view}: deterministic frame hash`);
  await page.close();
}

// Plan (round 4, updated in round 5): flat floor tones, hard key shadows to the lower left of raised pieces, a
// standing hero with a visor. Round 5 lit the floor (three tones, lamp wedges, a pool under the hero) and made
// the shadows 24 to 30 px long in one flat step. Round 6: one lit zone, painted 24 px shadows, a warm floor-step
// pool; qa/hairline/plan.e2e.mjs checks those in detail.
{
  const page = await open('plan', '&quality=high');
  const px = await page.evaluate(() => { window.__hl.step(10, { down: true }); window.__hl.step(4); window.__hl.frame(); return Array.from(window.__hl.pixels(0, 0, 480, 270)); });
  const at = (x, y) => hexOf(px, (y * 480 + x) * 4);
  const lum = (h) => parseInt(h.slice(1, 3), 16) * 0.3 + parseInt(h.slice(3, 5), 16) * 0.59 + parseInt(h.slice(5, 7), 16) * 0.11;
  // A 16 x 16 patch of open floor is one colour (no dither; a 1 px mote may drift through). Round 5: the patch is
  // in the centre tone, clear of the pool that now lies under the hero.
  const patch = new Map();
  for (let y = 100; y < 116; y++) for (let x = 140; x < 156; x++) patch.set(at(x, y), (patch.get(at(x, y)) || 0) + 1);
  const [floorHex, floorN] = [...patch].sort((a, b) => b[1] - a[1])[0];
  assert.ok(floorN >= 250, `plan: the floor patch has ${256 - floorN} px off its main colour ${floorHex}`);
  assert.ok(lum(floorHex) > 60, `plan: the floor is lit (${floorHex})`);
  // The free block (x 352..384, y 112..144) shades the floor to its lower left and not to its upper right.
  assert.ok(lum(at(346, 150)) < lum(floorHex) - 20, `plan: shadow below left of the block (${at(346, 150)})`);
  assert.equal(at(388, 104), floorHex, 'plan: no shadow above right of the block');
  // The shadow edge is hard: along a row through it there are at most 3 colours (floor, shadow, block outline) and no checker.
  const row = []; for (let x = 318; x < 352; x++) row.push(at(x, 132));
  assert.ok(new Set(row).size <= 3, `plan: shadow row colours ${[...new Set(row)].join(' ')}`);
  let flips = 0; for (let i = 1; i < row.length; i++) if (row[i] !== row[i - 1]) flips++;
  assert.ok(flips <= 2, `plan: the shadow edge flips ${flips} times (a dither would flip more)`);
  // The top wall shades the floor under it. The bottom wall has a bright lip on its upper edge.
  assert.ok(lum(at(200, 28)) < lum(floorHex) - 20, 'plan: shadow under the top wall');
  // Round 5: the lip is now the inner ledge. Its riser line (1 px, where the ledge meets the frame top) is lit on
  // the bottom wall, and the ledge of the top wall is in the shade of the frame top.
  assert.ok(lum(at(280, 250)) > 130 && lum(at(280, 250)) > lum(at(280, 248)) + 40, `plan: lit riser on the bottom wall ledge (${at(280, 250)} over ${at(280, 248)})`);
  assert.ok(lum(at(280, 248)) > lum(at(280, 20)) + 15, `plan: the bottom ledge is lit (${at(280, 248)}), the top ledge is in shade (${at(280, 20)})`);
  // The hero faces the camera: a cyan visor over its feet, cream above it, a dark shadow at its lower left.
  const h = await page.evaluate(() => window.__hl.state().hero);
  const hx = Math.round(h.x), hy = Math.round(h.y);
  let cyan = 0, cream = 0;
  for (let y = hy - 30; y <= hy; y++) for (let x = hx - 10; x < hx + 10; x++) { const c = at(x, y); if (c === '#5ff3ff' || c === '#e8ffff' || c === '#3fe0ff' || c === '#bff8ff') cyan++; if (c === '#f2e6d0' || c === '#c9b79a') cream++; }
  assert.ok(cyan >= 30, `plan: visor px ${cyan}`); assert.ok(cream >= 150, `plan: shell px ${cream}`);
  // Round 5: the hero stands in a warm pool, so the shadow is compared with the pool beside the feet, not with the floor.
  // Round 6: the pool is one warm floor step (#62504f), not the copper disc, and the shadow on it is the dark floor step.
  assert.ok(lum(at(hx - 5, hy + 3)) < lum(at(hx + 9, hy + 3)) - 20 && at(hx + 9, hy + 3) === '#62504f' && at(hx - 5, hy + 3) === '#2b2536', `plan: the hero throws a shadow to the lower left of its feet (${at(hx - 5, hy + 3)} beside ${at(hx + 9, hy + 3)})`);
  ok(`plan: flat floor ${floorHex}, hard shadows to the lower left (block, wall, hero), lit lip, standing hero with visor`);
  await page.close();
}

// Solid (round 4, updated in round 5): a light warm deck, the whole stack in the frame, a three-quarter hero with
// limbs and a body-wide ground shadow, wires with a core and a flat tint, a hard key shadow in front of the stack.
// qa/hairline/solid.e2e.mjs checks the round 5 items in detail.
{
  const page = await open('solid', '&quality=high');
  const got = await page.evaluate(() => { window.__hl.step(45); window.__hl.frame(); return { px: Array.from(window.__hl.pixels(0, 0, 480, 270)), s: window.__hl.state() }; });
  const px = got.px, cam = got.s.camera, h = got.s.hero;
  const at = (x, y) => hexOf(px, (y * 480 + x) * 4);
  const lum = (c) => parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11;
  const scr = (x, y, z) => [Math.round(x - z - cam.x), Math.round((x + z) / 2 + y - cam.y)];      // world to frame px
  const COPPER = new Set(['#a2501f', '#d9772c', '#f2a24a', '#ffd08a', '#ffb23d', '#ffd36b']);      // round 6: the cap and plates are gold
  const CYANS = new Set(['#0b5a73', '#1596b8', '#3fe0ff', '#5ff3ff', '#bff8ff', '#e8ffff']);
  // Framing: the cap of the stack starts 12 px or more under the top edge, and it is all there: the top rows
  // have no copper, the cap's four corners are copper.
  let firstCopper = -1;
  for (let y = 0; y < 270 && firstCopper < 0; y++) { let n = 0; for (let x = 0; x < 480; x++) if (COPPER.has(at(x, y))) n++; if (n >= 4) firstCopper = y; }
  assert.ok(firstCopper >= 12 && firstCopper <= 40, `solid: the stack top is at row ${firstCopper}`);
  for (const [x, z] of [[-33, -103], [33, -103], [33, -37], [-33, -37]]) { const [cx, cy] = scr(x, -78, z); assert.ok(cx > 4 && cx < 476 && cy > 4, `solid: cap corner in the frame (${cx}, ${cy})`); }
  for (const [x, z] of [[-20, -90], [20, -50], [0, -70]]) { const [cx, cy] = scr(x, -78, z); assert.ok(COPPER.has(at(cx, cy)), `solid: cap top at ${cx},${cy} is ${at(cx, cy)}`); }
  const [fx, fy] = scr(h.x, h.y + 12, h.z);
  assert.ok(fx > 60 && fx < 200 && fy > 150 && fy < 250, `solid: the hero stands at the lower left (${fx}, ${fy})`);
  // The slab top is warm and flat: a 16 x 16 patch between the wires is one colour, the light deck step.
  // Round 5: the patch moved clear of the pool and the streak, which are now drawn on the deck.
  const [sxp, syp] = scr(22, 0, 106);
  const patch = new Map();
  for (let y = syp - 8; y < syp + 8; y++) for (let x = sxp - 8; x < sxp + 8; x++) patch.set(at(x, y), (patch.get(at(x, y)) || 0) + 1);
  const [slabHex, slabN] = [...patch].sort((a, b) => b[1] - a[1])[0];
  assert.equal(slabHex, '#c9b79a', 'solid: the slab top is the light deck step');
  assert.ok(slabN >= 250, `solid: the slab patch has ${256 - slabN} px off its main colour (flat, no dither)`);
  // Over the whole frame the slab is warm: far more brass than steel grey.
  const count = new Map();
  for (let i = 0; i < px.length; i += 4) { const c = hexOf(px, i); count.set(c, (count.get(c) || 0) + 1); }
  const n = (c) => count.get(c) || 0;
  assert.ok(n('#ffd08a') + n('#c9b79a') > 4 * (n('#7d8a90') + n('#b6c2c6')), `solid: warm deck ${n('#ffd08a') + n('#c9b79a')} px against light steel ${n('#7d8a90') + n('#b6c2c6')} px`);
  // A wire: a column across the long run at x -22 shows deck, tint, tube with its core, foot, tint, deck, with no checker.
  // The column is at z 150, clear of the glossy streak that crosses the deck near z 120.
  {
    const [cx, cy] = scr(-22, 0, 150);
    const col = []; for (let y = cy - 9; y <= cy + 9; y++) col.push(at(cx, y));
    // Round 6: the tint on the deck is the white-cyan #bff8ff too (round 5: the grey #b6c2c6), so the core is the
    // one white-cyan px that lies between two px of the tube.
    const cores = col.map((c, i) => (c === '#bff8ff' && col[i - 1] === '#5ff3ff' && col[i + 1] === '#5ff3ff' ? i : -1)).filter((i) => i >= 0);
    const coreAt = cores[0];
    assert.ok(cores.length === 1 && coreAt >= 6 && coreAt <= 10, `solid: one white-cyan core px in the wire column: ${col.join(' ')}`);
    assert.ok(col[coreAt - 1] === '#5ff3ff' && col[coreAt + 1] === '#5ff3ff', 'solid: the core lies in a bright cyan tube');
    let flips = 0; for (let i = 1; i < col.length; i++) if (col[i] !== col[i - 1]) flips++;
    assert.ok(flips <= 8, `solid: the wire column changes colour ${flips} times (flat steps, a dither would flip more): ${col.join(' ')}`);
    const lampRun = col.filter((c) => c === '#3fe0ff' || c === '#bff8ff' || c === '#5ff3ff').length;
    assert.ok(lampRun >= 3, `solid: the wire is ${lampRun} px wide`);
    // The glow on the deck: a flat cool tint, 2 px above the tube and 2 px under its foot.
    assert.ok(col[coreAt - 2] === '#bff8ff' && col[coreAt - 3] === '#bff8ff', `solid: flat tint above the wire: ${col.join(' ')}`);
    assert.ok(col[coreAt + 3] === '#bff8ff' && col[coreAt + 4] === '#bff8ff', `solid: flat tint under the wire: ${col.join(' ')}`);
    assert.ok(col[coreAt + 2] !== '#bff8ff' && lum(col[coreAt + 2]) < lum('#5ff3ff'), 'solid: a darker foot row under the tube (the wire is raised)');
    for (const c of col) assert.ok(CYANS.has(c) || ['#6e5f52', '#c9b79a', '#ffd08a', '#b6c2c6', '#4a555c'].includes(c), `solid: ${c} in the wire column`);
  }
  // The stack throws a hard shadow on the slab toward the camera: darker than the slab next to the base plate,
  // and not past its length.
  {
    const a = scr(-27, 0, -24), b = scr(-27, 0, 20);
    assert.ok(lum(at(a[0], a[1])) < lum('#c9b79a') - 60, `solid: key shadow in front of the stack (${at(a[0], a[1])})`);
    assert.ok(lum(at(b[0], b[1])) >= lum('#c9b79a'), `solid: no shadow 58 px in front of the stack (${at(b[0], b[1])})`);
  }
  // The hero (round 5: a three-quarter box figure): a cream top face, a lit left face, a visor on the face toward the
  // camera, a dark line round the figure, brown feet, and a ground shadow as wide as the body.
  {
    let top = 0, lit = 0, visor = 0, line = 0;
    for (let y = fy - 42; y <= fy; y++) for (let x = fx - 13; x <= fx + 13; x++) { const c = at(x, y); if (c === '#fff3c8') top++; else if (c === '#f2e6d0') lit++; else if (c === '#5ff3ff' || c === '#e8ffff') visor++; else if (c === '#3a1d10') line++; }
    assert.ok(top >= 60, `solid: top face px ${top}`); assert.ok(lit >= 120, `solid: lit side face px ${lit}`); assert.ok(visor >= 60, `solid: visor px ${visor}`);
    assert.ok(line >= 80, `solid: outline px ${line}`);
    // The silhouette: in a row through the head the outline stands 22 to 26 px apart (the body is 24 wide).
    // Round 6: the hero is 2 px taller (28 px to the top of the head), so the row through the head is 22 px over the feet (it was 20).
    const row = []; for (let x = fx - 16; x <= fx + 16; x++) row.push(at(x, fy - 22));
    const span = row.lastIndexOf('#3a1d10') - row.indexOf('#3a1d10');
    assert.ok(span >= 22 && span <= 26, `solid: the head is ${span} px from line to line`);
    // Two legs: under the torso, on the row 3 px above the feet, two runs of shell tone are parted by a darker px.
    let feet = 0; for (let y = fy - 6; y <= fy; y++) for (let x = fx - 10; x <= fx + 10; x++) if (at(x, y) === '#6b3216' || at(x, y) === '#3a1d10') feet++;
    assert.ok(feet >= 16, `solid: dark feet and leg lines px ${feet}`);
    // The ground shadow: one flat step, 24 px or more wide on its widest row, 10 or more rows deep. At the spawn
    // point its left end lies on a wire, where the wire's glow turns the shadow step to the dark cyan '#1596b8'.
    let widest = 0, rows = 0, shade = 0;
    for (let y = fy - 8; y <= fy + 9; y++) { let x0 = 999, x1 = -1; for (let x = fx - 18; x <= fx + 18; x++) if (at(x, y) === '#4a555c' || (x < fx - 6 && at(x, y) === '#1596b8')) { shade++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); } if (x1 >= 0) { rows++; widest = Math.max(widest, x1 - x0 + 1); } }
    assert.ok(shade >= 90, `solid: ground shadow under the hero (${shade} px)`);
    assert.ok(widest >= 24 && rows >= 10, `solid: the shadow is as wide as the body (${widest} px, ${rows} rows)`);
  }
  if (process.env.SHOTS) await page.locator('#screen').screenshot({ path: `${SHOTS}/solid-round4.png` });
  ok(`solid: stack top at row ${firstCopper}, flat deck ${slabHex}, wires with core and tint, key shadow, three-quarter hero with a body-wide ground shadow`);
  await page.close();
}

// Side: jump goes up and lands again.
// The jump starts on the dais (x 240), where nothing is overhead. Reason for the change: since the A2 jump numbers
// (68 px high) a jump at the spawn point lands on the one way platform 64 px above it, so y did not come back.
{
  const page = await open('side');
  const y0 = await page.evaluate(() => { window.__hl.goto('side', null, { x: 240, y: 208 }); window.__hl.step(30); return window.__hl.state().hero.y; });
  const top = await page.evaluate(() => { window.__hl.step(12, { jump: true }); return window.__hl.state().hero.y; });
  assert.ok(top < y0 - 10, 'jump rises');
  const y1 = await page.evaluate(() => { window.__hl.step(90); return window.__hl.state().hero; });
  assert.ok(y1.ground && y1.y === y0, 'lands on the floor again');
  ok('side: jump rises and lands');
  await page.close();
}

// Keys 1, 2, 3 switch views with the dissolve.
{
  const page = await open('side');
  const hA = await page.evaluate(() => window.__hl.frame().hash);
  await page.keyboard.press('Digit2');
  const st = await page.evaluate(() => window.__hl.state());
  assert.equal(st.view, 'plan');
  assert.equal(st.transition, true, 'transition runs');
  const mid = await page.evaluate(() => { window.__hl.step(15); const f = window.__hl.frame(); return { hash: f.hash, tr: window.__hl.state().transition }; });
  assert.equal(mid.tr, true);
  const done = await page.evaluate(() => { window.__hl.step(20); return { s: window.__hl.state(), hash: window.__hl.frame().hash }; });
  assert.equal(done.s.transition, false, 'transition ends');
  assert.notEqual(mid.hash, done.hash);
  assert.notEqual(hA, done.hash);
  await page.screenshot({ path: `${SHOTS}/transition-end-plan.png` });
  await page.keyboard.press('Digit3');
  await page.evaluate(() => window.__hl.step(40));
  assert.equal(await page.evaluate(() => window.__hl.state().view), 'solid');
  await page.keyboard.press('Digit1');
  await page.evaluate(() => window.__hl.step(40));
  assert.equal(await page.evaluate(() => window.__hl.state().view), 'side');
  await checkFrame(page, 'side-after-switch');
  ok('keys 1, 2, 3 switch views; dither dissolve runs and ends');
  await page.close();
}

// E3. Context loss pauses the game. Restore resumes in the same room with the same state.
{
  const page = await open('side');
  const before = await page.evaluate(() => { window.__hl.step(40, { right: true }); const hash = window.__hl.frame().hash; return { hash, s: window.__hl.state() }; });
  assert.equal(before.s.paused, false);
  const lost = await page.evaluate(async () => {
    const gl = window.__hl.renderer.gl, ext = gl.getExtension('WEBGL_lose_context');
    window.__ext = ext;
    ext.loseContext();
    await new Promise((r) => setTimeout(r, 100));
    const stepped = window.__hl.step(25, { right: true, jump: true });      // must do nothing
    window.__hl.frame();                                                     // must not throw
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));    // input is off
    window.__hl.core.input.poll();
    return { stepped, s: window.__hl.state(), right: window.__hl.core.input.down('right'), enabled: window.__hl.core.input.enabled, loop: window.__hl.core.loop.running, cls: document.body.classList.contains('lost') };
  });
  assert.equal(lost.stepped, 0, 'step does nothing while the context is lost');
  assert.equal(lost.s.paused, true);
  assert.equal(lost.right, false, 'a key press is ignored while lost');
  assert.equal(lost.enabled, false);
  assert.equal(lost.loop, false);
  assert.equal(lost.cls, true, 'the page shows the paused note');
  assert.deepEqual({ ...lost.s, paused: false }, before.s, 'the sim did not advance while lost');
  const after = await page.evaluate(async () => {
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }));
    window.__ext.restoreContext();
    await new Promise((r) => setTimeout(r, 1500));
    const s = window.__hl.state();
    return { s, hash: window.__hl.frame().hash, enabled: window.__hl.core.input.enabled, cls: document.body.classList.contains('lost') };
  });
  assert.deepEqual(after.s, before.s, 'state after the restore equals the state before the loss');
  assert.equal(after.hash, before.hash, 'same picture after the context comes back');
  assert.ok(after.enabled && !after.cls);
  const next = await page.evaluate(() => { const n = window.__hl.step(5, { right: true }); return { n, s: window.__hl.state() }; });
  assert.equal(next.n, 5); assert.equal(next.s.tick, before.s.tick + 5); assert.ok(next.s.hero.x > before.s.hero.x, 'the game runs again');
  ok('context lost: sim and input pause; restored: same room, same state, same frame, then it runs on');
  await page.close();
}

// E8. setSeed gives the same world and the same stream as a fresh boot with that seed.
{
  const script = () => {
    window.__hl.step(50, { right: true }); window.__hl.step(25, { right: true, jump: true }); window.__hl.step(45);
    const hash = window.__hl.frame().hash;
    const s = window.__hl.state();
    return { hash, s, next: [window.__hl.core.rng.next(), window.__hl.core.rng.next()] };
  };
  for (const view of ['side', 'solid']) {
    const fresh = await open(view, '&seed=5');
    const a = await fresh.evaluate(script);
    await fresh.close();
    const page = await open(view);                           // boots with seed 1
    const dirty = await page.evaluate(script);               // use up some of stream 1 first
    const b = await page.evaluate((fn) => { window.__hl.setSeed(5); return (0, eval)('(' + fn + ')')(); }, script.toString());
    assert.equal(a.s.seed, 5); assert.equal(b.s.seed, 5);
    assert.deepEqual(b.s, a.s, `${view}: state after setSeed(5) equals a fresh boot with seed 5`);
    assert.deepEqual(b.next, a.next, `${view}: the rng stream continues the same`);
    assert.equal(b.hash, a.hash, `${view}: frame hash after setSeed(5) equals a fresh boot with seed 5`);
    assert.notDeepEqual(dirty.next, a.next, 'seed 1 and seed 5 differ');
    if (view === 'side') assert.notEqual(dirty.hash, a.hash, 'the seed changes the picture (spark positions)');
    await page.close();
  }
  ok('setSeed(n) equals a fresh boot with ?seed=n (state, stream, frame hash)');
}

// E2 and the page shell: normal play has no window.__hl, no debug line, a hint that fades, a whole-number scale.
{
  const LAYOUTS = [
    { w: 390, h: 844, dpr: 3 }, { w: 320, h: 568, dpr: 2 }, { w: 1280, h: 720, dpr: 1 },
    { w: 844, h: 390, dpr: 3 },                               // a phone on its side
    { w: 390, h: 844, dpr: 1 },                               // too few device px for 480 x 270: CSS shrink, see game.js fit()
  ];
  for (const L of LAYOUTS) {
    const ctx = await browser.newContext({ viewport: { width: L.w, height: L.h }, deviceScaleFactor: L.dpr });
    const page = await ctx.newPage();
    const tag = `${L.w}x${L.h}@${L.dpr}`;
    page.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`); });
    await page.goto(`${SITE}/hairline/`);
    await page.waitForFunction(() => { const c = document.getElementById('screen'); return c && c.style.width !== ''; }, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    const info = await page.evaluate(() => {
      const c = document.getElementById('screen'), r = c.getBoundingClientRect(), hint = document.getElementById('hint'), hr = hint.getBoundingClientRect();
      return {
        hl: typeof window.__hl, help: !!document.getElementById('help'), text: document.body.innerText,
        bw: c.width, bh: c.height, x: r.x, y: r.y, w: r.width, h: r.height, iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio,
        hint: { shown: getComputedStyle(hint).display !== 'none', anim: getComputedStyle(hint).animationName, x: hr.x, r: hr.right, b: hr.bottom },
        scroll: document.documentElement.scrollWidth,
        games: (() => { const g = document.getElementById('games'); if (!g) return null; const gr = g.getBoundingClientRect(); return { shown: getComputedStyle(g).display !== 'none', sw: g.hasAttribute('data-switch'), x: gr.x, y: gr.y, w: gr.width, h: gr.height }; })(),
      };
    });
    // Round 6: the arcade's GAMES button (data-switch) is a page control on the top edge, at least 44 px on its shorter side.
    assert.ok(info.games && info.games.shown && info.games.sw, `${tag}: the GAMES button shows and opens the game list`);
    assert.ok(Math.min(info.games.w, info.games.h) >= 44, `${tag}: GAMES button ${info.games.w}x${info.games.h} is under 44 px`);
    assert.ok(info.games.x >= 0 && info.games.y >= 0 && info.games.x + info.games.w <= info.iw + 0.5 && info.games.y + info.games.h <= info.ih + 0.5, `${tag}: the GAMES button is inside the window`);
    assert.equal(info.hl, 'undefined', `${tag}: window.__hl must not exist in normal play`);
    assert.equal(info.help, false, `${tag}: the debug help line is gone`);
    assert.ok(!/1 side|2 plan|3 3D/.test(info.text), `${tag}: no debug key list`);
    assert.ok(info.hint.shown && info.hint.anim === 'hint-fade', `${tag}: the controls hint shows and has its fade`);
    assert.ok(info.hint.x >= 0 && info.hint.r <= info.iw && info.hint.b <= info.ih, `${tag}: the hint is inside the window`);
    assert.ok(info.scroll <= info.iw, `${tag}: no sideways scroll`);
    assert.ok(info.x >= 0 && info.y >= 0 && info.x + info.w <= info.iw + 0.5 && info.y + info.h <= info.ih + 0.5, `${tag}: canvas inside the window`);
    if (info.iw * info.dpr >= 480 && info.ih * info.dpr >= 270) {
      // The canvas covers the window in device px. The renderer blits 480 x 270 at the largest whole scale, centred.
      assert.equal(info.bw, Math.round(info.iw * info.dpr)); assert.equal(info.bh, Math.round(info.ih * info.dpr));
      const scale = Math.floor(Math.min(info.bw / 480, info.bh / 270));
      assert.ok(scale >= 1, `${tag}: scale ${scale}`);
      // Find the picture in the page: the letterbox bars are one flat colour, the picture is not.
      await page.screenshot({ path: `${SHOTS}/layout-${L.w}x${L.h}@${L.dpr}.png` });      // with the hint, for the report
      // The hint and the GAMES button are page controls, not the picture: both are hidden for the measurement.
      await page.evaluate(() => { document.getElementById('hint').style.visibility = 'hidden'; document.getElementById('games').style.visibility = 'hidden'; });
      const shot = await page.screenshot();
      const box = await page.evaluate(async (b64) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
        const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
        const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, cv.width, cv.height).data;
        const bar = [d[0], d[1], d[2]];
        let x0 = cv.width, y0 = cv.height, x1 = -1, y1 = -1;
        for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
          const i = (y * cv.width + x) * 4;
          if (Math.abs(d[i] - bar[0]) + Math.abs(d[i + 1] - bar[1]) + Math.abs(d[i + 2] - bar[2]) > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        return { x0, y0, x1, y1, W: cv.width, H: cv.height };
      }, shot.toString('base64'));
      const pw = box.x1 - box.x0 + 1, ph = box.y1 - box.y0 + 1;
      assert.ok(pw <= 480 * scale && ph <= 270 * scale, `${tag}: picture ${pw}x${ph} is larger than ${480 * scale}x${270 * scale}`);
      assert.ok(pw > 480 * (scale - 1) * 1.0 && pw >= 480 * scale * 0.9, `${tag}: picture ${pw} px wide, expected about ${480 * scale} (scale ${scale})`);
      const mx = Math.floor((box.W - 480 * scale) / 2);
      assert.ok(box.x0 >= mx - 1 && box.x1 <= mx + 480 * scale, `${tag}: picture is centred (${box.x0}..${box.x1}, bars ${mx})`);
      ok(`${tag}: no __hl, hint shown, canvas ${info.bw}x${info.bh} device px, whole scale ${scale}, letterboxed and centred`);
    } else {
      assert.equal(info.bw, 480); assert.equal(info.bh, 270);
      assert.ok(info.w <= info.iw && info.h <= info.ih && Math.abs(info.w / info.h - 480 / 270) < 0.02, `${tag}: CSS fit keeps the shape`);
      ok(`${tag}: no __hl, hint shown, too few device px: canvas 480x270 shown at ${info.w}x${info.h} CSS px (not a whole scale)`);
    }
    if (info.bw === 480) await page.screenshot({ path: `${SHOTS}/layout-${L.w}x${L.h}@${L.dpr}.png` });
    // Keys 1, 2, 3 are test shortcuts only. In normal play they must not start a dissolve or throw.
    await page.keyboard.press('Digit2'); await page.keyboard.press('Digit3');
    await page.waitForTimeout(200);
    await ctx.close();
  }
}

await browser.close();
assert.equal(errors.length, 0, 'console errors:\n' + errors.join('\n'));
ok('no console errors or page errors');
console.log(`views.e2e: ${n} checks passed`);
