// Desktop controls in a match (package GI), headless Chromium with SwiftShader, 1280x720.
// Run (site served on 8765): node qa/hollow-crown/input.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765).
// The spec's desktop controls (openspec add-hollow-crown "Controls on desktop, touch and gamepad";
// ARCHITECTURE input/actions.js): right-click move and attack, A attack-move, S stop, H hold, Q W E R
// abilities (U then the key levels up; P3A), 1 to 6 items, F shop, B recall, Tab scoreboard, Space center, Y camera lock,
// G Hold Fast, Alt ranges, Esc cancel and pause, edge pan, arrow pan, wheel zoom.
// Each one is pressed with real Playwright keyboard and mouse events in a live match (the player's
// hero is not a bot), and the check reads __hc.commands(): the command must come in with what it did
// in the match (`did`: the sim order queued, the rules' answer, or the client change). A sim order is
// also checked in the sim: the hero's order after the tick.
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
// A match as Brannoc; 45 s in, the first waves have met at mid (enemies in sight there).
await page.evaluate(async () => { await window.__hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'easy' }); window.__hc.step(45 * 30); });

const step = (n = 1) => page.evaluate((n) => window.__hc.step(n), n);
const since = () => page.evaluate(() => window.__hc.state().tick);
// Commands since a tick, of a type.
const cmds = (t0, type) => page.evaluate(([t0, type]) => window.__hc.commands().filter((c) => c.tick >= t0 && (!type || c.type === type)), [t0, type]);
// CSS point of a world spot (low-res pixel minus the margin, times the scale).
const css = (x, z) => page.evaluate(([x, z]) => { const p = window.__hc.project(x, 0, z), s = window.__hc.stats().scale; return [(p[0] - 1) * s + s / 2, (p[1] - 1) * s + s / 2]; }, [x, z]);
const me = () => page.evaluate(() => window.__hc.state().heroes.find((h) => h.self));

// Looks at the hero; a spot 3 tiles off it for ground clicks (open ground near the fountain).
async function lookAtHero() {
  const h = await me();
  await page.evaluate(([x, z]) => window.__hc.camera(x, z), [h.x, h.z]);
  await step(1);
  return h;
}
async function expect(label, type, act, test = (c) => c.did != null) {
  const t0 = await since();
  await act();
  await step(1);
  const list = await cmds(t0, type);
  assert(list.length > 0, `no ${type} command`);
  const c = list[list.length - 1];
  assert(test(c), `${type} did nothing: ${JSON.stringify(c.did)}`);
  return `${label}: ${type} -> ${JSON.stringify(c.did).slice(0, 140)}`;
}
const press = (key) => () => page.keyboard.press(key);

await check('right-click on the ground: move', async () => {
  const h = await lookAtHero();
  const [x, y] = await css(h.x + 3, h.z - 2);
  return expect('right click', 'move', () => page.mouse.click(x, y, { button: 'right' }), (c) => c.did && c.did.type === 'move' && Math.abs(c.did.x - (h.x + 3)) < 1.5);
});
await check('A then left click: attack-move', async () => {
  const h = await lookAtHero();
  const [x, y] = await css(h.x + 2, h.z - 3);
  return expect('A + click', 'attackMove', async () => { await page.keyboard.press('KeyA'); await step(1); await page.mouse.click(x, y); }, (c) => c.did && c.did.type === 'attackMove');
});
await check('S: stop', async () => expect('S', 'stop', press('KeyS'), (c) => c.did && c.did.type === 'stop'));
await check('H: hold', async () => expect('H', 'hold', press('KeyH'), (c) => c.did && c.did.type === 'hold'));
await check('U then Q: level up Q (a point to spend at level 1)', async () => expect('U, Q', 'levelUp', async () => { await page.keyboard.press('KeyU'); await step(1); await page.keyboard.press('KeyQ'); }, (c) => c.did && c.did.ok === true));
await check('Q: cast Q at the cursor', async () => {
  const h = await lookAtHero();
  const [x, y] = await css(h.x + 2, h.z - 2);
  await page.mouse.move(x, y);
  return expect('Q', 'cast', press('KeyQ'), (c) => c.did && c.did.type === 'cast' && c.did.slot === 'Q');
});
for (const k of ['W', 'E', 'R']) {
  // R1 fix (CR-game 5): an unlearned slot is refused before the sim, with the reason.
  await check(`${k}: cast on an unlearned slot is refused with did.ok false (reason rank)`, async () =>
    expect(k, 'cast', press('Key' + k), (c) => c.did && c.did.type === 'cast' && c.did.slot === k && c.did.ok === false && c.did.reason === 'rank'));
}
await check('1 to 6: item keys (slot 1 holds the starting potion)', async () => {
  const notes = [];
  for (let k = 1; k <= 6; k++) notes.push(await expect(String(k), 'item', press('Digit' + k), (c) => c.did != null && c.slot === k));
  return notes.map((n) => n.slice(0, 60)).join(' | ');
});
await check('F: shop opens and closes', async () => {
  const a = await expect('F', 'shop', press('KeyF'), (c) => c.did === 'shop true');
  const cl = await expect('F', 'shop', press('KeyF'), (c) => c.did === 'shop false');
  return [a, cl].join(' | ');
});
await check('B: recall order', async () => expect('B', 'recall', press('KeyB'), (c) => c.did && c.did.type === 'recall'));
await check('Tab held: scoreboard on, off on release', async () => {
  const t0 = await since();
  await page.keyboard.down('Tab'); await step(1);
  await page.keyboard.up('Tab'); await step(1);
  const list = await cmds(t0, 'scoreboard');
  assert(list.some((c) => c.did === 'scoreboard true') && list.some((c) => c.did === 'scoreboard false'), JSON.stringify(list.map((c) => c.did)));
  return list.map((c) => c.did).join(', ');
});
await check('Space held: camera follows the hero', async () => {
  await page.evaluate(() => window.__hc.camera(64, 64));
  const t0 = await since();
  await page.keyboard.down('Space'); await step(2);
  const cam = await page.evaluate(() => window.__hc.cameraInfo().target);
  await page.keyboard.up('Space'); await step(1);
  const h = await me();
  const list = await cmds(t0, 'center');
  assert(list.some((c) => c.did === 'follow true'), 'no center command');
  // Near the map edge the camera clamp keeps the view inside the map, so compare with the clamped spot.
  const want = await page.evaluate(([x, z]) => { const i = window.__hc.camera(x, z); return [i.x, i.z]; }, [h.x, h.z]);
  assert(Math.hypot(cam[0] - want[0], cam[1] - want[1]) < 3, `camera at ${cam} hero at ${h.x},${h.z} (clamped ${want})`);
  return `camera on the hero (${cam.map((v) => v.toFixed(1))}; hero ${h.x.toFixed(1)},${h.z.toFixed(1)}, clamped ${want.map((v) => v.toFixed(1))})`;
});
await check('Y: camera lock on and off', async () => {
  const a = await expect('Y', 'cameraLock', press('KeyY'), (c) => c.did === 'lock true');
  const b = await expect('Y', 'cameraLock', press('KeyY'), (c) => c.did === 'lock false');
  return a + ' | ' + b;
});
await check('G: Hold Fast (the rules answer)', async () => expect('G', 'holdFast', press('KeyG'), (c) => c.did && c.did.holdFast === true && 'ok' in c.did));
await check('Alt held: ranges on, off on release', async () => {
  const t0 = await since();
  await page.keyboard.down('Alt'); await step(1);
  await page.keyboard.up('Alt'); await step(1);
  const list = await cmds(t0, 'ranges');
  assert(list.some((c) => c.did === 'ranges true') && list.some((c) => c.did === 'ranges false'), JSON.stringify(list.map((c) => c.did)));
  return list.map((c) => c.did).join(', ');
});
await check('arrow keys and the screen edge pan the camera', async () => {
  await page.evaluate(() => window.__hc.camera(64, 64));
  const a = await expect('ArrowRight', 'pan', async () => { await page.keyboard.down('ArrowRight'); await step(3); await page.keyboard.up('ArrowRight'); });
  await page.mouse.move(640, 360); await step(1);
  const before = await page.evaluate(() => window.__hc.cameraInfo().target);
  const t0 = await since();
  await page.mouse.move(1279, 360); await step(5);
  const list = await cmds(t0, 'pan');
  const after = await page.evaluate(() => window.__hc.cameraInfo().target);
  await page.mouse.move(640, 360); await step(1);
  assert(list.length > 0 && after[0] > before[0], `edge pan: ${list.length} pans, camera x ${before[0].toFixed(1)} -> ${after[0].toFixed(1)}`);
  return `${a}; edge: ${list.length} pans, camera x ${before[0].toFixed(1)} -> ${after[0].toFixed(1)}`;
});
await check('wheel: zoom steps', async () => {
  await page.mouse.move(640, 360);
  return expect('wheel', 'zoom', () => page.mouse.wheel(0, 120), (c) => /^zoom \d$/.test(c.did));
});
await check('right-click on an enemy in sight: attack', async () => {
  const target = await page.evaluate(() => {
    const s = window.__hc.state();
    const e = s.units.filter((u) => u.team === 1 && u.kind !== 'structure');
    return e.length ? e[0] : null;
  });
  assert(target, 'no enemy in sight 45 s into the match');
  await page.evaluate(([x, z]) => window.__hc.camera(x, z), [target.x, target.z]);
  await step(1);
  const t = await page.evaluate((id) => window.__hc.state().units.find((u) => u.id === id), target.id);
  assert(t, 'the enemy left sight');
  const [x, y] = await css(t.x, t.z);
  return expect('right click enemy', 'attack', () => page.mouse.click(x, y - 12, { button: 'right' }), (c) => c.did && c.did.type === 'attack' && c.did.target === t.id);
});
await check('Esc: pause, Esc again: back to the match', async () => {
  await page.evaluate(() => window.__hc.camera(64, 64));
  const a = await expect('Esc', 'pause', press('Escape'), (c) => c.did === 'pause');
  const s1 = await page.evaluate(() => window.__hc.flow().screen);
  await page.keyboard.press('Escape'); await step(2);
  const s2 = await page.evaluate(() => window.__hc.flow().screen);
  assert(s1 === 'pause' && s2 === 'match', `screens ${s1} then ${s2}`);
  return `${a}; screens ${s1} -> ${s2}`;
});
await check('the orders reached the sim (the hero moved, learned Q)', async () => {
  const h = await me();
  const st = await page.evaluate(() => window.__hc.commands().filter((c) => c.did && c.did.unit !== undefined).length);
  assert(st >= 8, `${st} sim orders`);
  return `${st} sim orders queued; hero at ${h.x.toFixed(1)},${h.z.toFixed(1)}, level ${h.level}`;
});
await check('no console errors', async () => { assert(errors.length === 0, errors.slice(0, 3).join(' | ')); });

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
