// Input and match flow (package P3A, round R3), headless Chromium with SwiftShader, 1280x720.
// Run (site served): SITE_URL=http://127.0.0.1:8765 node qa/hollow-crown/flow.e2e.mjs
// Real Playwright keys and mouse in a live match, read back from __hc.commands() (`did`) and the sim:
// - A then Escape: did 'cancelled', the flow stays 'match'; a second Escape pauses.
// - A then right click: a move order, no pause.
// - Shift + right click x3: 3 queued orders in the sim.
// - Right click on the minimap: the hero walks more than 1 tile in 1 s.
// - B: the recall order.
// - An ability icon arms the aim; the next left click casts at the click, not at the hero's feet.
// - With an aim armed, a click on another icon casts nothing and arms that icon; the same icon again
//   disarms; a left click on the minimap casts nothing.
// - U then Q levels Q; Ctrl+W does nothing in the game.
// - Surrender at 9:00 reaches the result within 3 s of sim time; Play again starts a new match.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ARGS });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(`${SITE}/hollow-crown/?test&quality=low&seed=3`);
await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
await page.evaluate(() => window.__hc.ready);
await page.evaluate(async () => { await window.__hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'easy' }); window.__hc.step(20 * 30); });

const step = (n = 1) => page.evaluate((n) => window.__hc.step(n), n);
const tick = () => page.evaluate(() => window.__hc.state().tick);
const cmds = (t0, type) => page.evaluate(([t0, type]) => window.__hc.commands().filter((c) => c.tick >= t0 && (!type || c.type === type)).map((c) => ({ type: c.type, did: c.did, src: c.src, queue: c.queue, slot: c.slot })), [t0, type]);
const screen = () => page.evaluate(() => window.__hc.flow().screen);
// A UI button: move, press and let go in separate frames (the menus act on the release).
async function pressUi(w) {
  await page.mouse.move(w.css.x + w.css.w / 2, w.css.y + w.css.h / 2); await step(1);
  await page.mouse.down(); await step(1);
  await page.mouse.up();
}
const me = () => page.evaluate(() => { const h = window.__hc.heroScreen(); return h; });
async function groundNearHero(dx, dz) {
  const h = await me();
  await page.evaluate(([x, z]) => window.__hc.camera(x, z), [h.x, h.z]);
  await step(1);
  return page.evaluate(([x, z]) => window.__hc.toCss(x, z), [h.x + dx, h.z + dz]);
}

await check('A then Escape: cancelled, flow stays match; a second Escape pauses', async () => {
  const t0 = await tick();
  await page.keyboard.press('KeyA'); await step(1);
  await page.keyboard.press('Escape'); await step(2);
  const s1 = await screen();
  const c1 = await cmds(t0);
  assert(c1.some((c) => c.type === 'cancel' && c.did === 'cancelled'), 'no cancelled: ' + JSON.stringify(c1));
  assert(s1 === 'match', 'screen after A, Esc: ' + s1);
  await page.keyboard.press('Escape'); await step(2);
  const s2 = await screen();
  assert(s2 === 'pause', 'second Escape: ' + s2);
  await page.keyboard.press('Escape'); await step(2);
  const s3 = await screen();
  assert(s3 === 'match', 'Escape on pause resumes: ' + s3);
  return `screens ${s1} -> ${s2} -> ${s3}; did ${c1.map((c) => c.did).join(', ')}`;
});

await check('A then right click: a move order, no pause', async () => {
  const [x, y] = await groundNearHero(3, -2);
  const t0 = await tick();
  await page.keyboard.press('KeyA'); await step(1);
  await page.mouse.click(x, y, { button: 'right' }); await step(1);
  const c = await cmds(t0);
  const s = await screen();
  assert(c.some((k) => k.type === 'move' && k.did && k.did.type === 'move'), JSON.stringify(c));
  assert(!c.some((k) => k.type === 'pause' || k.type === 'cancel'), 'pause or cancel: ' + JSON.stringify(c));
  assert(s === 'match', 'screen ' + s);
  return c.map((k) => k.type).join(', ');
});

await check('Shift + right click x3: 3 queued orders in the sim', async () => {
  const far = await groundNearHero(6, -6);
  await page.mouse.click(far[0], far[1], { button: 'right' }); await step(1); // a current order to queue after
  const pts = [await groundNearHero(2, 3), await groundNearHero(-3, 2), await groundNearHero(-2, -3)];
  const t0 = await tick();
  await page.keyboard.down('Shift');
  for (const [x, y] of pts) await page.mouse.click(x, y, { button: 'right' });
  await page.keyboard.up('Shift');
  await page.evaluate(() => window.__hc.step(1));
  const q = await page.evaluate(() => { const a = window.__hcApp, m = a.match, i = m.ctx.world.idx(m.player.id); return (m.ctx.queues[i] || []).map((o) => o.type); });
  const c = await cmds(t0, 'move');
  assert(c.filter((k) => k.queue && k.did && k.did.queue).length === 3, 'queued commands: ' + JSON.stringify(c));
  assert(q.length === 3, 'sim queue ' + JSON.stringify(q));
  return `sim queue: ${q.join(', ')}`;
});

await check('right click on the minimap: the hero walks over 1 tile in 1 s', async () => {
  const r = await page.evaluate(() => window.__hc.hudRects().rects.find((k) => k.k === 'minimap'));
  assert(r, 'no minimap rect');
  const h0 = await me();
  // The map square sits in the middle of the panel; aim at the map centre (64, 64).
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const t0 = await tick();
  await page.mouse.click(cx, cy, { button: 'right' }); await step(1);
  const c = await cmds(t0, 'move');
  assert(c.some((k) => k.src === 'minimap' && k.did && k.did.type === 'move'), 'no minimap move: ' + JSON.stringify(c));
  for (let k = 0; k < 30; k++) await step(1);
  const h1 = await me();
  const d = Math.hypot(h1.x - h0.x, h1.z - h0.z);
  assert(d > 1, `moved ${d.toFixed(2)} tiles`);
  const mv = c.find((k) => k.src === 'minimap').did;
  return `order to ${mv.x.toFixed(1)},${mv.z.toFixed(1)}; walked ${d.toFixed(2)} tiles in 1 s`;
});

await check('B: recall order', async () => {
  const t0 = await tick();
  await page.keyboard.press('KeyB'); await step(1);
  const c = await cmds(t0, 'recall');
  assert(c.length && c[0].did && c[0].did.type === 'recall', JSON.stringify(c));
  return JSON.stringify(c[0].did);
});

await check('U then Q levels Q; Ctrl+W does nothing in the game', async () => {
  const t0 = await tick();
  await page.keyboard.press('Control+KeyW'); await step(1);
  const none = await cmds(t0);
  assert(!none.some((c) => c.type === 'cast' || c.type === 'levelUp'), 'Ctrl+W: ' + JSON.stringify(none));
  await page.keyboard.press('KeyU'); await step(1); await page.keyboard.press('KeyQ'); await step(1);
  const c = await cmds(t0, 'levelUp');
  assert(c.length === 1 && c[0].slot === 'Q' && c[0].did && c[0].did.ok, JSON.stringify(c));
  return JSON.stringify(c[0].did);
});

await check('ability icon arms the aim; the next left click casts there', async () => {
  const hud = await page.evaluate(() => window.__hc.ui().filter((w) => /^hud:ability:/.test(w.id)).map((w) => ({ id: w.id, css: w.css })));
  const q = hud.find((w) => /Q$/.test(w.id)) || hud[0];
  assert(q, 'no ability icon: ' + JSON.stringify(hud.map((w) => w.id)));
  const t0 = await tick();
  await page.mouse.click(q.css.x + q.css.w / 2, q.css.y + q.css.h / 2); await step(1);
  const aiming = await page.evaluate(() => window.__hcApp.actions.aiming);
  assert(aiming && aiming.slot === 'Q', 'not armed: ' + JSON.stringify(aiming));
  const casts0 = await cmds(t0, 'cast');
  assert(casts0.length === 0, 'the icon cast at once: ' + JSON.stringify(casts0));
  const h = await me();
  const [x, y] = await groundNearHero(3, 0);
  await page.mouse.click(x, y); await step(1);
  const c = await page.evaluate((t0) => window.__hc.commands().filter((k) => k.tick >= t0 && k.type === 'cast'), t0);
  assert(c.length === 1 && c[0].src === 'mouse', JSON.stringify(c));
  const off = Math.hypot(c[0].x - h.x, c[0].z - h.z);
  assert(off > 1.5, `cast ${off.toFixed(2)} tiles from the hero`);
  return `armed ${aiming.slot}; cast at ${off.toFixed(1)} tiles from the hero, did ${JSON.stringify(c[0].did).slice(0, 80)}`;
});

await check('armed Q, then a click on the W icon: no cast, W armed; W again disarms; minimap click casts nothing', async () => {
  const hud = await page.evaluate(() => window.__hc.ui().filter((w) => /^hud:ability:/.test(w.id)).map((w) => ({ id: w.id, css: w.css })));
  const q = hud.find((w) => /Q$/.test(w.id)), wi = hud.find((w) => /W$/.test(w.id));
  assert(q && wi, 'no Q or W icon: ' + JSON.stringify(hud.map((w) => w.id)));
  const mid = (w) => [w.css.x + w.css.w / 2, w.css.y + w.css.h / 2];
  const aim = () => page.evaluate(() => window.__hcApp.actions.aiming);
  // P3C: a rank-0 or recharging icon refuses to arm, so learn W and let Q recharge first (R3 integration).
  await page.evaluate(() => window.__hc.level(400));
  await page.keyboard.press('KeyU'); await step(1); await page.keyboard.press('KeyW'); await step(450);
  const t0 = await tick();
  await page.mouse.click(...mid(q)); await step(1);
  assert((await aim())?.slot === 'Q', 'Q not armed');
  await page.mouse.click(...mid(wi)); await step(1);
  const a1 = await aim();
  assert(a1 && a1.slot === 'W', 'W not armed: ' + JSON.stringify(a1));
  await page.mouse.click(...mid(wi)); await step(1);
  const a2 = await aim();
  assert(a2 === null, 'the same icon did not disarm: ' + JSON.stringify(a2));
  await page.mouse.click(...mid(q)); await step(1);
  const mm = await page.evaluate(() => window.__hc.hudRects().rects.find((k) => k.k === 'minimap'));
  assert(mm, 'no minimap rect');
  await page.mouse.click(mm.x + mm.w / 2, mm.y + mm.h / 2); await step(1);
  const a3 = await aim();
  assert(a3 && a3.slot === 'Q', 'a minimap click dropped the aim: ' + JSON.stringify(a3));
  const mmNote = 'minimap left click: Q still armed';
  const c = await cmds(t0, 'cast');
  assert(c.length === 0, 'a HUD click cast: ' + JSON.stringify(c));
  await page.keyboard.press('Escape'); await step(1);
  return `Q then W icon: W armed, no cast; W again: off; ${mmNote}`;
});

await check('surrender at 9:00 reaches the result within 3 s of sim time; Play again starts a new match', async () => {
  await page.evaluate(() => { window.__hc.setTime(540); window.__hcApp.actions.disarm(); });
  await page.keyboard.press('Escape'); await step(2);
  assert((await screen()) === 'pause', 'no pause');
  await step(1);
  const w = await page.evaluate(() => window.__hc.ui().find((k) => k.id === 'pause:menu:3'));
  assert(w, 'no surrender row: ' + JSON.stringify(await page.evaluate(() => window.__hc.ui().map((k) => k.id))));
  await pressUi(w);
  const how = 'mouse on SURRENDER';
  const t0 = await page.evaluate(() => window.__hc.state().match.ticks);
  let n = 0;
  while ((await screen()) !== 'result' && n < 300) { await step(1); n++; }
  const t1 = await page.evaluate(() => window.__hc.state().match ? window.__hc.state().match.ticks : -1);
  const s = await page.evaluate(() => window.__hc.state());
  assert(s.screen === 'result', `screen ${s.screen} after ${n} frames`);
  assert(n <= 90, `${n} ticks to the result (3 s = 90)`);
  assert(s.result && s.result.reason === 'surrender' && s.result.won === false, JSON.stringify(s.result).slice(0, 200));
  // Play again
  const again = await page.evaluate(() => window.__hc.ui().find((k) => k.id === 'result:again'));
  assert(again, 'no Play again button');
  await pressUi(again);
  let k = 0;
  while ((await screen()) !== 'match' && k < 600) { await step(1); k++; }
  const s2 = await page.evaluate(() => window.__hc.state());
  assert(s2.screen === 'match' && s2.winner === null && s2.time < 30, `after Play again: ${s2.screen}, winner ${s2.winner}, time ${s2.time}`);
  await step(30);
  const s3 = await page.evaluate(() => window.__hc.state());
  assert(s3.time > s2.time, 'the new match runs');
  return `${how}; result after ${n} ticks (${(n / 30).toFixed(2)} s, sim ticks ${t0}->${t1}), reason ${s.result.reason}; new match at ${s2.time.toFixed(1)} s, runs to ${s3.time.toFixed(1)} s`;
});

await check('no console errors', async () => { assert(errors.length === 0, errors.slice(0, 3).join(' | ')); });
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
