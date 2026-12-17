// Menu screen checks for Hollow Crown (package G5) in headless Chromium with SwiftShader.
// Run (site served on 8765): node qa/hollow-crown/screens.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), ONLY=keyboard,mouse,touch,pad.
// The G5 preview page (game/ui/preview.html?test) runs the screens with the same flow GI will use.
// One route through every screen is walked four times: by keyboard only, by mouse, by touch and by a
// fake gamepad (navigator.getGamepads replaced). The route:
//   title -> how to play (next page) -> title -> settings -> title -> side -> pick (hero, bots) ->
//   loading -> match -> pause -> settings -> pause -> how to play -> pause -> resume -> match ->
//   pause -> surrender -> result -> change hero -> pick -> loading -> match -> pause -> surrender ->
//   result -> play again -> loading -> match -> pause -> quit -> title; then result -> title.
// Settings: a value changed on the settings screen (each input) is still there after a reload.
// Title shot: the title screen over the lane-dusk scene (?bg=world) at 1280x720 is saved next to the
// locked refs/locked/ui-fx/title.webp as one side-by-side picture in SHOTS (default log/shots/g5).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/g5');
const REF = path.join(ROOT, 'games/hollow-crown/refs/locked/ui-fx/title.webp');
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const URL = SITE + '/hollow-crown/game/ui/preview.html?test';

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

// A fake standard gamepad driven by window.__pad.
const FAKE_PAD = () => {
  window.__pad = { buttons: new Array(17).fill(0), axes: [0, 0, 0, 0] };
  navigator.getGamepads = () => [{ id: 'fake pad', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(),
    axes: window.__pad.axes.slice(), buttons: window.__pad.buttons.map((v) => ({ pressed: v > 0.5, value: v })) }];
};
const PAD = { A: 0, B: 1, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

const METHODS = {
  keyboard: { size: { width: 1280, height: 720 }, dpr: 1, touch: false },
  mouse: { size: { width: 1280, height: 720 }, dpr: 1, touch: false },
  touch: { size: { width: 390, height: 844 }, dpr: 2, touch: true },
  pad: { size: { width: 844, height: 390 }, dpr: 2, touch: true },
};

function driver(page, method) {
  const st = () => page.evaluate(() => window.__hc.state());
  const step = (n = 1) => page.evaluate((k) => window.__hc.step(k), n);
  const widgets = () => page.evaluate(() => window.__hc.ui());
  const find = async (id) => { const w = (await widgets()).find((x) => x.id === id); assert(w, `no widget ${id} on ${(await st()).screen}`); return w; };
  const centre = (w) => [w.css.x + w.css.w / 2, w.css.y + w.css.h / 2];
  const padPress = async (b) => {
    await page.evaluate((i) => { window.__pad.buttons[i] = 1; }, b); await step(1);
    await page.evaluate((i) => { window.__pad.buttons[i] = 0; }, b); await step(1);
  };
  const KEY = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
  const PADDIR = { up: PAD.UP, down: PAD.DOWN, left: PAD.LEFT, right: PAD.RIGHT };
  const nav = async (dir) => { if (method === 'pad') await padPress(PADDIR[dir]); else { await page.keyboard.press(KEY[dir]); await step(1); } };
  const confirm = async () => { if (method === 'pad') await padPress(PAD.A); else { await page.keyboard.press('Enter'); await step(1); } };
  // Move the focus to a widget with arrows (or the D-pad), reading only where things are.
  async function focusTo(id) {
    const seen = new Map();
    for (let i = 0; i < 40; i++) {
      const s = await st();
      if (s.focus === id) return;
      const t = await find(id), all = await widgets();
      const f = all.find((w) => w.id === s.focus);
      let dir = 'down';
      if (f) {
        const dx = t.x + t.w / 2 - (f.x + f.w / 2), dy = t.y + t.h / 2 - (f.y + f.h / 2);
        const k = (seen.get(s.focus) || 0);
        const horiz = Math.abs(dx) > Math.abs(dy) ? k % 2 === 0 : k % 2 === 1;
        dir = horiz ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
        if ((horiz && Math.abs(dx) < 1) || (!horiz && Math.abs(dy) < 1)) dir = horiz ? (dy > 0 ? 'down' : 'up') : (dx > 0 ? 'right' : 'left');
        seen.set(s.focus, k + 1);
      }
      await nav(dir);
    }
    throw new Error(`could not move the focus to ${id} (at ${(await st()).focus})`);
  }
  return {
    st, step,
    async press(id) {
      await step(1);
      if (method === 'mouse') { const [x, y] = centre(await find(id)); await page.mouse.click(x, y); await step(1); }
      else if (method === 'touch') { const [x, y] = centre(await find(id)); await page.touchscreen.tap(x, y); await step(2); }
      else { await focusTo(id); await confirm(); }
      await step(1);
    },
    // Back out of a screen: Escape, the pad's B, or the BACK button by mouse and touch.
    async back(id) {
      if (method === 'keyboard') { await page.keyboard.press('Escape'); await step(2); }
      else if (method === 'pad') await padPress(PAD.B);
      else await this.press(id);
    },
    // Pause the match: Escape (keyboard and mouse: the desktop HUD has no pause button), the touch
    // pause button, the pad's Start.
    async pause() {
      if (method === 'pad') await padPress(PAD.START);
      else if (method === 'touch') await this.press('touch:pause');
      else { await page.keyboard.press('Escape'); await step(2); }
    },
    // Change a setting the way this input would: master volume down one step.
    async lowerMaster() {
      if (method === 'touch' || method === 'pad') { await this.press('settings:master:minus'); return; }
      if (method === 'mouse') { const w = await find('settings:master'); await page.mouse.move(w.css.x + w.css.w * 0.3, w.css.y + w.css.h / 2); await page.mouse.down(); await step(1); await page.mouse.up(); await step(2); return; }
      await focusTo('settings:master'); await nav('left');
    },
  };
}

async function walk(page, method) {
  const d = driver(page, method);
  const expect = async (screen, what) => { const s = await d.st(); assert(s.screen === screen, `${what}: on ${s.screen}, want ${screen} (stack ${s.stack.join('>')})`); return s; };
  const visited = new Set();
  const at = async (screen, what) => { const s = await expect(screen, what); visited.add(screen); return s; };
  await d.step(2);
  // unlock ("Press any key")
  if (method === 'pad') await d.st(); else if (method === 'keyboard') { await page.keyboard.press('Shift'); await d.step(1); }
  await at('title', 'start');
  await d.press('title:menu:1'); await at('howto', 'title > how to play');
  await d.press('howto:next'); let s = await d.st(); assert(s.params.page === 1, 'how to play page ' + s.params.page);
  await d.back('howto:back'); await at('title', 'how to play > back');
  await d.press('title:menu:2'); await at('settings', 'title > settings');
  await d.back('settings:back'); await at('title', 'settings > back');
  await d.press('title:menu:0'); await at('side', 'title > play');
  await d.back('side:back'); await at('title', 'side > back');
  await d.press('title:menu:0'); await at('side', 'title > play again');
  await d.press('side:veilwood'); s = await at('pick', 'side > veilwood');
  await d.press('pick:hero:1'); s = await d.st(); assert(s.params.hero, 'no hero picked');
  const hero = s.params.hero;
  await d.press('pick:diff:hard'); s = await d.st(); assert(s.params.difficulty === 'hard', 'difficulty ' + s.params.difficulty);
  await d.press('pick:ready'); await at('loading', 'pick > ready');
  s = await d.st(); assert(s.params.side === 'veilwood' && s.params.hero === hero && s.params.difficulty === 'hard', 'start params ' + JSON.stringify(s.params));
  await d.step(120); await at('match', 'loading > match');
  await d.pause(); await at('pause', 'match > pause');
  await d.press('pause:menu:1'); await at('settings', 'pause > settings');
  await d.back('settings:back'); await at('pause', 'settings > back to pause');
  await d.press('pause:menu:2'); await at('howto', 'pause > how to play');
  await d.back('howto:back'); await at('pause', 'how to play > back to pause');
  await d.press('pause:menu:0'); await at('match', 'pause > resume');
  await d.pause(); await d.press('pause:menu:3'); s = await at('result', 'pause > surrender');
  await d.press('result:change'); s = await at('pick', 'result > change hero');
  assert(s.params.hero === hero && s.params.side === 'veilwood', 'change hero keeps the choice ' + JSON.stringify(s.params));
  await d.press('pick:ready'); await at('loading', 'pick > ready (2)');
  await d.step(120); await at('match', 'loading > match (2)');
  await d.pause(); await d.press('pause:menu:3'); await at('result', 'surrender (2)');
  await d.press('result:again'); s = await at('loading', 'result > play again');
  assert(s.params.hero === hero, 'play again keeps the hero');
  await d.step(120); await at('match', 'loading > match (3)');
  await d.pause(); await d.press('pause:menu:4'); await at('title', 'pause > quit to title');
  await page.evaluate(() => window.__hc.go('result', { won: true })); await d.step(1); await at('result', 'result');
  await d.press('result:title'); await at('title', 'result > title');
  // settings persist after a reload
  await d.press('title:menu:2'); await at('settings', 'title > settings (persist)');
  const before = (await d.st()).settings.master;
  await d.lowerMaster();
  const after = (await d.st()).settings.master;
  assert(after < before, `master volume did not change (${before} -> ${after})`);
  // Pixel size and the lights cap (BIBLE 16; CR-game R1 10): one step each.
  const s0 = (await d.st()).settings;
  await d.press('settings:pixelSize'); await d.press('settings:lights');
  const s1 = (await d.st()).settings;
  assert(s1.pixelSize !== s0.pixelSize && s1.lights !== s0.lights, `pixel size ${s0.pixelSize} -> ${s1.pixelSize}, lights ${s0.lights} -> ${s1.lights}`);
  // Keys page (E9 remap API): with a keyboard, bind ability Q to Z.
  await d.press('settings:keys'); await at('settings', 'settings > keys');
  assert((await d.st()).params && (await d.st()).params.page === 'keys', 'keys page not open');
  let keyNote = 'keys page opened';
  if (method === 'keyboard' || method === 'mouse') {
    await d.press('keys:Q');
    await page.keyboard.press('KeyZ'); await d.step(2);
    const map = await page.evaluate(() => JSON.parse(localStorage.getItem('hollow-crown:keys') || 'null'));
    assert(map && map.keys && map.keys.Q && map.keys.Q[0] === 'KeyZ', 'Q not bound to KeyZ: ' + JSON.stringify(map && map.keys && map.keys.Q));
    keyNote = 'Q bound to KeyZ';
  }
  await d.back('keys:back'); await at('settings', 'keys > back to settings');
  assert(!((await d.st()).params || {}).page, 'still on the keys page');
  await page.reload();
  await page.waitForFunction(() => window.__hc && window.__hc.flowLog);
  const keptAll = await page.evaluate(() => ({ s: window.__hc.settings(), keys: JSON.parse(localStorage.getItem('hollow-crown:keys') || 'null') }));
  const kept = keptAll.s.master;
  assert(kept === after, `after a reload master is ${kept}, want ${after}`);
  assert(keptAll.s.pixelSize === s1.pixelSize && keptAll.s.lights === s1.lights, `after a reload pixel size ${keptAll.s.pixelSize}, lights ${keptAll.s.lights}`);
  if (keyNote === 'Q bound to KeyZ') assert(keptAll.keys && keptAll.keys.keys.Q[0] === 'KeyZ', 'key map lost after a reload');
  return `visited ${[...visited].join(', ')}; hero ${hero}; master ${before} -> ${after}, pixel size ${s1.pixelSize}, lights ${s1.lights}, ${keyNote}; all kept after reload`;
}

async function titleShot(browser) {
  await check('title screen screenshot next to title.webp', async () => {
    fs.mkdirSync(SHOTS, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(URL + '&bg=world');
    await page.waitForFunction(() => window.__hc && window.__hc.flowLog, null, { timeout: 120000 });
    await page.evaluate(() => window.__hc.step(2));
    const own = path.join(SHOTS, 'title-1280x720.png');
    await page.screenshot({ path: own });
    const ids = (await page.evaluate(() => window.__hc.ui())).map((w) => w.id);
    assert(['title:word1', 'title:menu:0', 'title:menu:2'].every((id) => ids.includes(id)), 'title widgets ' + ids.slice(0, 8).join(','));
    // side by side: the locked reference (scaled to 720 px tall) and ours
    const ref = 'data:image/webp;base64,' + fs.readFileSync(REF).toString('base64');
    const mine = 'data:image/png;base64,' + fs.readFileSync(own).toString('base64');
    const side = await browser.newPage({ viewport: { width: 1260 + 1280 + 8, height: 720 } });
    await side.setContent(`<body style="margin:0;background:#0b0e24;display:flex;gap:8px"><img src="${ref}" style="height:720px;image-rendering:pixelated"><img src="${mine}" style="height:720px"></body>`);
    await side.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth));
    const out = path.join(SHOTS, 'title-vs-ref.png');
    await side.screenshot({ path: out });
    await side.close(); await ctx.close();
    assert(!errors.length, errors.slice(0, 2).join(' | '));
    return path.relative(ROOT, own) + ', ' + path.relative(ROOT, out);
  });
}

async function main() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ARGS });
  for (const [method, M] of Object.entries(METHODS)) {
    if (ONLY && !ONLY.includes(method)) continue;
    const ctx = await browser.newContext({ viewport: M.size, deviceScaleFactor: M.dpr, hasTouch: M.touch, isMobile: M.touch });
    if (method === 'pad') await ctx.addInitScript(FAKE_PAD);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(URL);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => window.__hc && window.__hc.flowLog, null, { timeout: 60000 });
    await check(`${method} (${M.size.width}x${M.size.height}): every screen reaches the others; settings persist`, () => walk(page, method));
    await check(`${method}: no page errors`, async () => { assert(!errors.length, errors.slice(0, 3).join(' | ')); });
    await ctx.close();
  }
  if (!ONLY || ONLY.includes('shot')) await titleShot(browser);
  await browser.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
