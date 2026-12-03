// The tier change in the game: print ports, the ability gate, the descent and the save (AUDIT E4, A5, A6).
// Needs the site on 8765.
//   CHROME=/opt/pw-browsers/chromium NODE_PATH=qa/browser/node_modules node qa/hairline/descent.game.e2e.mjs
// Env: SITE_URL, CHROME, SHOTS (folder for the pictures). All time is stepped in sim ticks. No wall time.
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
const context = await browser.newContext({ viewport: { width: 1440, height: 810 } });
async function open(extra = '') {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${SITE}/hairline/?test&scale=3&view=side${extra}`);
  await page.evaluate(() => window.__hl.ready);
  return page;
}
const shot = async (page, name) => { await page.evaluate(() => window.__hl.frame()); await page.locator('#screen').screenshot({ path: `${SHOTS}/${name}.png` }); };
const state = (page) => page.evaluate(() => window.__hl.state());
const step = (page, k, inputs) => page.evaluate(([kk, ii]) => { window.__hl.step(kk, ii); return window.__hl.state(); }, [k, inputs || null]);
const hexOf = (px, i) => '#' + [px[i], px[i + 1], px[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
async function colours(page) {
  const px = await page.evaluate(() => { window.__hl.frame(); return Array.from(window.__hl.pixels(0, 0, 480, 270)); });
  const seen = new Map();
  for (let i = 0; i < px.length; i += 4) { const h = hexOf(px, i); seen.set(h, (seen.get(h) || 0) + 1); }
  return seen;
}

const page = await open();

// 1. A new save owns nothing. The port is locked and says what it needs. E does not start a descent.
{
  let s = await state(page);
  assert.deepEqual(s.save, { v: 1, abilities: { shrink_1: false, shrink_2: false }, hops: {}, ports: {} });
  assert.equal(s.port, null); assert.equal(s.mode, 'play');
  s = await page.evaluate(() => { window.__hl.goto('side', null, { x: 572, y: 224 }); window.__hl.step(25); return window.__hl.state(); });
  assert.deepEqual(s.port, { id: 'P1', state: 'locked' });
  await shot(page, 'port-side-locked');
  s = await step(page, 1, { interact: true });
  assert.equal(s.mode, 'play'); assert.equal(s.descent, null);
  assert.equal(s.message, 'LOCKED. NEEDS RETICLE STEP I');
  await shot(page, 'port-side-locked-message');
  s = await step(page, 148);
  assert.equal(s.message, 'LOCKED. NEEDS RETICLE STEP I', 'the message is still up after 2.4 s');
  s = await step(page, 2);
  assert.equal(s.message, null, 'the locked message is short (2.5 s)');
  assert.equal(s.view, 'side');
  ok('locked port: E shows "LOCKED. NEEDS RETICLE STEP I" for 2.5 s and does not change the tier');
}

// 2. The pattern cache gives the ability. The port opens.
{
  let s = await page.evaluate(() => { window.__hl.goto('side', null, { x: 178, y: 112 }); window.__hl.step(10); return window.__hl.state(); });
  assert.equal(s.save.abilities.shrink_1, false);
  await shot(page, 'cache-side');
  s = await step(page, 20, { right: true });
  assert.equal(s.save.abilities.shrink_1, true, 'walking into the cache gives shrink_1');
  assert.equal(s.message, 'RETICLE STEP I PATTERN LOADED');
  s = await page.evaluate(() => { window.__hl.goto('side', null, { x: 572, y: 224 }); window.__hl.step(25); return window.__hl.state(); });
  assert.deepEqual(s.port, { id: 'P1', state: 'open' });
  await shot(page, 'port-side-open');
  ok('pattern cache gives shrink_1 and the side port opens');
}

// 3. First descent: 264 ticks (1.4 s of hair lead-in, then the 3 s hop), through the renderer, with the ruler and the tier card. No key: it plays in full.
{
  let s = await step(page, 1, { interact: true });
  assert.equal(s.mode, 'descent');
  assert.deepEqual(s.descent, { hop: 'side-plan', kind: 'full', reverse: false, k: 0, ticks: 264, t: 0, skippable: false });
  assert.equal(s.transition, true, 'the room dissolves into the descent');
  const hero0 = s.hero;
  s = await step(page, 20, { right: true });
  assert.deepEqual(s.hero, hero0, 'the room does not run during the descent');
  assert.equal(s.descent.k, 20);
  // A key before 0.5 s does not skip.
  s = await step(page, 1, { jump: true });
  assert.equal(s.mode, 'descent'); assert.equal(s.descent.k, 21);
  // Frames: palette colours only, and the picture changes. Round 5: the plan room is biome B1, so tier B is drawn
  // in B1 too (round 4 drew it in B2, with magenta-free but foreign colours), and no frame has a banned colour.
  // Round 4: the first descent opens with the hair lead-in (A5). It has its own 84 ticks (1.4 s, to k 84),
  // then the hop runs its 180 ticks from k 84 to 264. The swap of the hop (u 0.56) is at k 185.
  const b1 = new Set(paletteFor('B1'));
  s = await step(page, 9);                                    // k 30: in the lead-in
  let seen = await colours(page);
  for (const [h, c] of seen) assert.ok(b1.has(h), `lead-in k 30: colour ${h} (${c} px) is not in B1`);
  assert.ok(seen.size >= 8, 'lead-in frame has ' + seen.size + ' colours');
  const hL = await page.evaluate(() => window.__hl.frame().hash);
  await shot(page, 'descent-1-k030-lead-in');
  s = await step(page, 54);                                   // k 84: the lead-in ends exactly where the hop starts
  assert.equal(s.descent.k, 84);
  s = await step(page, 6);                                    // k 90: the hop has begun
  seen = await colours(page);
  for (const [h, c] of seen) assert.ok(b1.has(h), `descent k 90: colour ${h} (${c} px) is not in B1`);
  assert.ok(seen.size >= 8, 'descent frame has ' + seen.size + ' colours');
  const hA = await page.evaluate(() => window.__hl.frame().hash);
  assert.notEqual(hL, hA);
  await shot(page, 'descent-1-k090');
  s = await step(page, 42);                                   // k 132, hop u 0.27
  await shot(page, 'descent-1-k132');
  s = await step(page, 37);                                   // k 169, hop u 0.47: before the swap, the window to tier B is open
  assert.equal(s.descent.k, 169);
  seen = await colours(page);
  for (const [h, c] of seen) assert.ok(b1.has(h), `descent k 169: colour ${h} (${c} px) is not in B1`);
  await shot(page, 'descent-1-k169-window');
  s = await step(page, 34);                                   // k 203, hop u 0.66: after the swap at 0.56, the card is up
  assert.equal(s.descent.k, 203);
  seen = await colours(page);
  for (const [h, c] of seen) assert.ok(b1.has(h), `descent k 203: colour ${h} (${c} px) is not in B1`);
  for (const [h] of seen) assert.ok(!['#6a1a6a', '#c03ab0', '#ff8ae8', '#ff8fb0'].includes(h), 'no magenta: ' + h);
  assert.ok(seen.has('#433c50') && seen.has('#a2501f'), 'tier B has the floor and the copper of the plan room');
  const hB = await page.evaluate(() => window.__hl.frame().hash);
  assert.notEqual(hA, hB);
  await shot(page, 'descent-1-k203-card');
  // The card and the ruler are in the frame: a dark panel with lit text on it (the text colour depends on the light).
  const inPanel = async (x, y, w, h) => {
    const px = await page.evaluate((r) => Array.from(window.__hl.pixels(...r)), [x, y, w, h]);
    let panel = 0, text = 0;
    for (let i = 0; i < px.length; i += 4) { if (hexOf(px, i) === '#0b0d14') panel++; else if (px[i] + px[i + 1] + px[i + 2] > 380) text++; }
    return { panel, text };
  };
  // Round 5: the ruler is one row at the top right (its bar ends at x 468).
  const card = await inPanel(170, 188, 140, 26), ruler = await inPanel(396, 7, 76, 14);
  assert.ok(card.panel > 2000 && card.text > 150, `tier card not found (${JSON.stringify(card)})`);
  // Round 6 (new rule, critic descent 5): the title and ruler panels are drawn only in the first and the last 40
  // ticks of a descent. At k 203 of 264 there is no ruler; at k 263 it is back. (Round 5: the ruler on every frame.)
  assert.ok(ruler.panel < 100, `the scale ruler is drawn in the middle of the descent (${JSON.stringify(ruler)})`);
  s = await step(page, 60);                                   // k 263
  assert.equal(s.mode, 'descent'); assert.equal(s.descent.k, 263); assert.equal(s.view, 'side');
  await shot(page, 'descent-1-k263-end');
  const rulerEnd = await inPanel(396, 7, 76, 14);
  assert.ok(rulerEnd.panel > 500 && rulerEnd.text > 40, `scale ruler not found in the last ticks (${JSON.stringify(rulerEnd)})`);
  s = await step(page, 1);                                    // k 264: done
  assert.equal(s.mode, 'play'); assert.equal(s.view, 'plan'); assert.equal(s.descent, null);
  assert.deepEqual([s.hero.x, s.hero.y], [96, 136], 'the hero stands on the plan end of port P1');
  assert.deepEqual(s.save.hops, { 'side-plan': true }); assert.deepEqual(s.save.ports, { P1: true });
  assert.equal(s.transition, true, 'the descent dissolves into the room');
  s = await step(page, 12);
  assert.equal(s.transition, false);
  seen = await colours(page);
  for (const [h, c] of seen) assert.ok(b1.has(h), `plan after the descent: colour ${h} (${c} px) is not in B1`);
  await shot(page, 'plan-arrived');
  ok('first descent: 264 ticks (84 lead-in + 180 hop), no skip before 0.5 s, palette frames, tier card and ruler, arrives on the plan port');
}

// 4. Going up through the used port: the quick reverse (36 ticks). No ability needed.
{
  let s = await step(page, 20);
  assert.deepEqual(s.port, { id: 'P1', state: 'open' });
  s = await step(page, 1, { interact: true });
  assert.deepEqual([s.descent.hop, s.descent.kind, s.descent.reverse, s.descent.ticks], ['side-plan', 'up', true, 36]);
  s = await step(page, 18);
  await shot(page, 'ascent-k018');
  s = await step(page, 17);
  assert.equal(s.mode, 'descent');
  s = await step(page, 1);
  assert.equal(s.mode, 'play'); assert.equal(s.view, 'side');
  assert.deepEqual([s.hero.x, s.hero.y], [572, 224], 'back on the side port');
  ok('going up: reverse descent in 36 ticks (0.6 s), back on the side port');
}

// 5. The same hop again is short (48 ticks, under 1 s).
{
  let s = await step(page, 25);
  s = await step(page, 1, { interact: true });
  assert.deepEqual([s.descent.kind, s.descent.ticks, s.descent.reverse], ['short', 48, false]);
  s = await step(page, 47);
  assert.equal(s.mode, 'descent');
  s = await step(page, 1);
  assert.equal(s.view, 'plan'); assert.equal(s.mode, 'play');
  ok('second descent of the same hop: 48 ticks (0.8 s)');
}

// 6. The next port needs shrink_2. Then the first plan to solid descent is full again, and a key skips it after 0.5 s.
{
  let s = await page.evaluate(() => { window.__hl.goto('plan', null, { x: 392, y: 204 }); window.__hl.step(25); return window.__hl.state(); });
  assert.deepEqual(s.port, { id: 'P2', state: 'locked' });
  await shot(page, 'port-plan-locked');
  s = await step(page, 1, { interact: true });
  assert.equal(s.message, 'LOCKED. NEEDS RETICLE STEP II'); assert.equal(s.mode, 'play');
  s = await page.evaluate(() => { window.__hl.goto('plan', null, { x: 100, y: 220 }); window.__hl.step(5); window.__hl.step(30, { right: true }); return window.__hl.state(); });
  assert.equal(s.save.abilities.shrink_2, true, 'the plan cache gives shrink_2');
  s = await page.evaluate(() => { window.__hl.goto('plan', null, { x: 392, y: 204 }); window.__hl.step(25); window.__hl.step(1, { interact: true }); return window.__hl.state(); });
  assert.deepEqual([s.descent.hop, s.descent.kind, s.descent.ticks], ['plan-solid', 'full', 180]);
  s = await step(page, 29, { attack: true });
  assert.equal(s.mode, 'descent', 'held from the start: no skip');
  s = await step(page, 10);
  await shot(page, 'descent-2-k039');
  // A real key press (any key, not only a game action) skips after 0.5 s.
  await page.keyboard.press('KeyQ');
  s = await step(page, 1);
  assert.equal(s.mode, 'play'); assert.equal(s.view, 'solid');
  assert.deepEqual(s.save.hops, { 'side-plan': true, 'plan-solid': true });
  s = await step(page, 30);
  assert.deepEqual(s.port, { id: 'P2', state: 'open' }, 'the hero stands on the solid end of port P2');
  await shot(page, 'solid-arrived');
  // And up again.
  s = await step(page, 1, { interact: true });
  assert.deepEqual([s.descent.kind, s.descent.reverse], ['up', true]);
  s = await step(page, 36);
  assert.equal(s.view, 'plan'); assert.deepEqual([s.hero.x, s.hero.y], [392, 204]);
  ok('plan port needs shrink_2; first plan to solid descent is full; any key skips after 0.5 s; way back up works');
}

// 7. Same inputs, same ticks: the same state and the same frame, also in the middle of a descent.
{
  const run = () => page.evaluate(() => {
    const h = window.__hl;
    h.goto('side', null, { x: 572, y: 224 }); h.setSeed(3);
    h.goto('side', null, { x: 572, y: 224 });
    h.step(25); h.step(1, { interact: true }); h.step(30);
    return { hash: h.frame().hash, s: h.state() };
  });
  const a = await run(), b = await run();
  assert.equal(a.s.mode, 'descent');
  assert.deepEqual(a.s, b.s); assert.equal(a.hash, b.hash);
  ok('the descent is exact in test mode: same ticks, same state, same frame hash');
}

// 8. Context loss in the middle of a descent: it pauses and goes on from the same tick.
{
  const r = await page.evaluate(async () => {
    const h = window.__hl;
    const before = h.state();
    const ext = h.renderer.gl.getExtension('WEBGL_lose_context');
    ext.loseContext();
    await new Promise((res) => setTimeout(res, 100));
    const stepped = h.step(40);
    const mid = h.state();
    ext.restoreContext();
    await new Promise((res) => setTimeout(res, 1500));
    const after = h.state();
    h.step(1);
    return { before, stepped, mid, after, next: h.state(), hash: h.frame().hash };
  });
  assert.equal(r.stepped, 0); assert.equal(r.mid.descent.k, r.before.descent.k);
  assert.deepEqual(r.after, r.before); assert.equal(r.next.descent.k, r.before.descent.k + 1);
  ok('context loss during a descent: no tick while lost, same tick after the restore');
}
await page.close();

// 9. The save. Test mode keeps it in memory unless ?save=1. With ?save=1 it is in localStorage under hairline.save.v1.
{
  const p1 = await open('&save=1&reset');
  let s = await p1.evaluate(() => { window.__hl.goto('side', null, { x: 178, y: 112 }); window.__hl.step(30, { right: true }); return { s: window.__hl.state(), raw: localStorage.getItem('hairline.save.v1') }; });
  assert.equal(s.s.save.abilities.shrink_1, true);
  assert.deepEqual(JSON.parse(s.raw), { v: 1, abilities: { shrink_1: true, shrink_2: false }, hops: {}, ports: {} });
  await p1.close();
  const p2 = await open('&save=1');
  s = await p2.evaluate(() => { window.__hl.goto('side', null, { x: 572, y: 224 }); window.__hl.step(25); return window.__hl.state(); });
  assert.equal(s.save.abilities.shrink_1, true, 'the ability is there after a reload');
  assert.deepEqual(s.port, { id: 'P1', state: 'open' });
  await p2.close();
  const p3 = await open();                                   // no ?save=1: memory only, a clean save
  s = await state(p3);
  assert.equal(s.save.abilities.shrink_1, false, 'test mode without ?save=1 does not read the stored save');
  await p3.close();
  const p4 = await open('&save=1&reset');
  s = await p4.evaluate(() => ({ s: window.__hl.state(), raw: localStorage.getItem('hairline.save.v1') }));
  assert.equal(s.s.save.abilities.shrink_1, false); assert.equal(JSON.parse(s.raw).abilities.shrink_1, false);
  await p4.close();
  ok('save: hairline.save.v1 in localStorage, survives a reload, ?reset empties it, plain ?test stays in memory');
}

await browser.close();
assert.equal(errors.length, 0, 'console errors:\n' + errors.join('\n'));
ok('no console errors or page errors');
console.log(`descent.game.e2e: ${n} checks passed`);
