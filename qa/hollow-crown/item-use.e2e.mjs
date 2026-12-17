// ITEMS (R7): using items without reading docs, headless Chromium with SwiftShader.
// Run (site served): SITE_URL=http://127.0.0.1:8765 NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/item-use.e2e.mjs
// Env: SHOTS=<dir> keeps pictures (default games/hollow-crown/log/shots/items); ONLY=desk,390x844,844x390.
// Desktop 1280x720 (mouse and keys):
// - every item slot shows its key 1-6 inside the slot; the draught (active) and a knife (passive) differ
// - the first usable item bought gets the one-time hint, which points at its slot, fits the screen and
//   closes on a click; a new page load does not show it again
// - hover on a slot: name, ACTIVE, "PRESS 1 ..."; key 1 drinks; a click on slot 1 uses slot 1 (it used
//   the item to its right before); a refused use (cooldown, empty slot) shows the line and flashes the slot
// - holding the key of a targeted item (Watcher Seed) shows the aim preview, like Q W E R
// Phones 390x844 and 844x390 (touch): item buttons at least 44 css px, inside the screen; the hint fits,
// is at least 44 css px tall and covers no control; a tap on the draught drinks it; a long press shows
// the tooltip ("TAP TO DRINK") and uses nothing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/items');
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const inside = (a, b) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
fs.mkdirSync(SHOTS, { recursive: true });

const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ARGS });

async function open(size, touch) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(`${SITE}/hollow-crown/?test&quality=low&seed=3`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await page.evaluate(() => window.__hc.ready);
  return { ctx, page, errors };
}
const H = (page) => ({
  step: (n = 1) => page.evaluate((n) => { window.__hc.step(n); window.__hc.render(); }, n),
  widget: (id) => page.evaluate((id) => window.__hc.ui().find((w) => w.id === id) || null, id),
  widgets: (re) => page.evaluate((s) => window.__hc.ui().filter((w) => w.id && new RegExp(s).test(w.id)), re),
  items: () => page.evaluate(() => window.__hcApp.st.hud.m.player.items.map((x) => (x ? { id: x.id, charges: x.charges, cd: x.cd, active: x.active, flash: x.flash } : null))),
  refused: () => page.evaluate(() => { const r = window.__hcApp.st.hud.m.refused; return r ? { text: r.text, item: r.item } : null; }),
  hint: () => page.evaluate(() => { const h = window.__hcApp.st.itemHint; return h ? { slot: h.slot, id: h.id } : null; }),
  // a fresh match with Brannoc at the fountain; no move hint (it is its own check), the item hint not seen
  start: (o = {}) => page.evaluate(async (o) => {
    if (o.clear !== false) localStorage.removeItem('hollow-crown:hint-item');
    localStorage.setItem('hollow-crown:hint-move', '1');
    await window.__hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'easy' });
    window.__hc.step(30); window.__hc.render();
  }, o),
  buy: (id) => page.evaluate((id) => { window.__hc.give(2000); const c = window.__hcApp.command({ type: 'buy', item: id, src: 'shop' }); window.__hc.step(8); window.__hc.render(); return c.did; }, id),
});

// The shop's how-to-use line (shop:use, "Active: press its slot key to drink") shows for the selected item, inside
// the panel and clear of the name, the effect, the Sell row, BUY and X (it used to draw only when there was room,
// which was never true at the shop). Desktop selects by hover, touch by tap.
async function shopUse(page, h, touch, tag) {
  await page.evaluate(() => { window.__hcApp.st.overlay = 'shop'; window.__hc.step(1); window.__hc.render(); });
  const out = [];
  for (const id of ['mending-draught', 'copper-knife']) {
    const t = (await h.widgets('^shop:(rec|item):' + id + '$')).find((w) => w.kind === 'button');
    assert(t, 'no tile ' + id);
    const x = t.css.x + t.css.w / 2, y = t.css.y + t.css.h / 2;
    if (touch) await page.touchscreen.tap(x, y); else await page.mouse.move(x, y);
    await h.step(2);
    const ws = await h.widgets('^shop(:(name|kind|desc|use|sell-label|inv:\\d|buy|close))?$');
    const get = (k) => ws.find((w) => w.id === k && (k !== 'shop' || w.kind === 'panel'));
    const use = get('shop:use'), panel = get('shop');
    assert(use, `${id}: no how-to-use line in the shop`);
    assert(inside(use.css, panel.css), `${id}: the line is outside the panel`);
    const hit = ws.filter((w) => w !== use && w !== panel && w.id !== 'shop' && overlap(use.css, w.css));
    assert(!hit.length, `${id}: the line covers ` + hit.map((w) => w.id).join(','));
    // the line is drawn whole: its width is one of the item's how-to lines, never a cut one ("...TO DRI.")
    const whole = await page.evaluate(async ({ id, touch, tw }) => {
      const { itemShopLines } = await import('/hollow-crown/game/ui/item-help.js');
      const { textW } = await import('/hollow-crown/game/ui/widgets.js');
      const lines = itemShopLines(id, touch), ui = window.__hcApp.ui;
      return lines.find((l) => textW(ui, l) === tw) || null;
    }, { id, touch, tw: use.tw });
    assert(whole, `${id}: the how-to line is cut (drawn ${use.tw} UI px wide)`);
    out.push(`${id} "${whole}" at ${Math.round(use.css.x)},${Math.round(use.css.y)}`);
    if (id === 'mending-draught') await page.screenshot({ path: path.join(SHOTS, `shop-use-${tag}.png`) });
  }
  if (!touch) await page.mouse.move(700, 300);
  await page.evaluate(() => { window.__hcApp.st.overlay = null; window.__hc.step(1); window.__hc.render(); });
  return out.join('; ');
}

// ---------- desktop ----------
if (!ONLY || ONLY.includes('desk')) {
  const { ctx, page, errors } = await open([1280, 720], false);
  const h = H(page);
  await h.start();
  await check('desktop: each item slot shows its key 1-6 inside the slot', async () => {
    const keys = await h.widgets('^hud:itemkey:\\d$'), slots = await h.widgets('^hud:item:\\d$');
    assert(keys.length === 6, 'key labels ' + keys.length);
    for (let n = 1; n <= 6; n++) {
      const k = keys.find((w) => w.id === 'hud:itemkey:' + n), s = slots.find((w) => w.id === 'hud:item:' + n && w.kind === 'button');
      assert(k && s && inside(k.css, s.css), `key ${n} not in its slot`);
    }
    const ks = await page.evaluate(() => window.__hcApp.st.hud.m.itemKeys.join(''));
    assert(ks === '123456', 'keys ' + ks);
    return 'keys ' + ks + ', label ' + Math.round(keys[0].css.h) + ' css px tall';
  });
  await check('desktop: first usable item bought -> one-time hint at its slot; a click closes it', async () => {
    const did = await h.buy('watcher-seed');
    assert(did && did.ok, 'buy ' + JSON.stringify(did));
    const hint = await h.hint();
    assert(hint && hint.id === 'watcher-seed' && hint.slot === 2, 'hint ' + JSON.stringify(hint));
    const panel = await h.widget('hint:item'), slot = await h.widget('hud:item:2');
    assert(panel && inside(panel.css, { x: 0, y: 0, w: 1280, h: 720 }), 'hint off screen ' + JSON.stringify(panel && panel.css));
    assert(panel.css.y + panel.css.h <= slot.css.y, 'the hint is not above its slot');
    assert(Math.abs(panel.css.x + panel.css.w / 2 - (slot.css.x + slot.css.w / 2)) < panel.css.w / 2 + 2, 'the hint does not point at its slot');
    const lines = await h.widgets('^hint:item:line:');
    await page.screenshot({ path: path.join(SHOTS, 'desk-hint.png') });
    // the hint does not cover a HUD block
    const rects = await page.evaluate(() => window.__hc.hudRects());
    const hit = (rects.rects || []).filter((r) => !/feed|banner|cancel|toast/.test(r.k) && overlap(r, panel.css));
    assert(!hit.length, 'covers ' + hit.map((r) => r.k).join(','));
    await page.mouse.click(panel.css.x + panel.css.w / 2, panel.css.y + panel.css.h / 2);
    await h.step(1);
    assert(!(await h.hint()), 'a click did not close it');
    const ev = await page.evaluate(() => window.__hc.events(0).filter((e) => e.type === 'itemHint').length);
    return `${lines.length} lines over slot 2, ${Math.round(panel.css.w)}x${Math.round(panel.css.h)} css; events ${ev}`;
  });
  await check('desktop: hover a slot -> name, ACTIVE and "Press 1"', async () => {
    const s = await h.widget('hud:item:1');
    await page.mouse.move(s.css.x + s.css.w / 2, s.css.y + s.css.h / 2);
    await h.step(1);
    const t = await page.evaluate(() => window.__hcApp.st.hudOut.tipText || '');
    assert(/MENDING DRAUGHT/.test(t) && /ACTIVE ITEM/.test(t) && /PRESS 1 OR CLICK TO DRINK/.test(t), 'tip ' + JSON.stringify(t));
    await page.mouse.move(700, 300); await h.step(1);
    return t.split('\n').join(' | ');
  });
  await check('desktop: key 1 drinks; a click on slot 1 uses slot 1; refused uses say why', async () => {
    const before = (await h.items())[0];
    await page.mouse.move(700, 300);
    await page.keyboard.press('Digit1'); await h.step(8);
    const afterKey = (await h.items())[0];
    assert(!afterKey || afterKey.charges < before.charges || afterKey.id !== 'mending-draught', 'key 1 did not drink: ' + JSON.stringify([before, afterKey]));
    // the next press inside the 1 s cooldown: either no draught left, or "Recharging"
    await h.buy('mending-draught'); await h.buy('mending-draught');
    const slot = (await h.items()).findIndex((x) => x && x.id === 'mending-draught') + 1;
    const s = await h.widget('hud:item:' + slot);
    await h.step(32); // past the draught's 1 s cooldown
    const c0 = (await h.items())[slot - 1].charges;
    await page.mouse.move(s.css.x + s.css.w / 2, s.css.y + s.css.h / 2); await h.step(1);
    await page.mouse.click(s.css.x + s.css.w / 2, s.css.y + s.css.h / 2); await h.step(1); await h.step(8); // the click is read in the render after the steps
    const c1 = (await h.items())[slot - 1];
    const cmds = await page.evaluate(() => { const a = window.__hcApp; return [JSON.stringify(a.commands.since(0).slice(-8).map((c) => [c.type, c.slot, c.tick, c.did && c.did.type])), JSON.stringify(a.match.rules.heroInfo(a.match.player.id).items.map((x) => x && x.id + x.charges)), (() => { const w = a.match.ctx.world, i = w.idx(a.match.player.id), f = w.f; return [f.order[i], f.ordState[i], f.castPhase[i], f.flags[i], f.dead[i], f.hp[i], f.hpMax[i]].join(','); })(), a.st.hud.m.refused && a.st.hud.m.refused.text]; });
    assert(!c1 || c1.charges === c0 - 1, `click on slot ${slot}: charges ${c0} -> ${c1 && c1.charges}; ${cmds.join(' ')}`);
    await page.mouse.move(700, 300);
    await page.keyboard.press('Digit' + slot); await h.step(1);
    const r = await h.refused(), it = (await h.items())[slot - 1];
    assert(r && /^Recharging \ds$/.test(r.text) && r.item === slot, 'refused ' + JSON.stringify(r));
    assert(it && it.flash, 'the slot does not flash');
    await h.step(30);
    await page.keyboard.press('Digit6'); await h.step(1);
    const e = await h.refused();
    assert(e && e.text === 'No item in that slot' && e.item === 6, 'empty ' + JSON.stringify(e));
    await page.screenshot({ path: path.join(SHOTS, 'desk-refused.png') });
    return `slot ${slot} ${c0} -> ${c1 ? c1.charges : 0}; "${r.text}"; "${e.text}"`;
  });
  await check('desktop: a held Watcher Seed key shows the aim preview, like an ability', async () => {
    const slot = (await h.items()).findIndex((x) => x && x.id === 'watcher-seed') + 1;
    assert(slot > 0, 'no seed');
    const k = 'Digit' + slot;
    await page.mouse.move(760, 320);
    await page.keyboard.down(k); await h.step(1);
    const a = await page.evaluate(() => window.__hcApp.aim);
    await page.keyboard.up(k); await h.step(1);
    assert(a.slot === 'item' + slot && a.shape === 'circle', 'aim ' + JSON.stringify(a));
    return `item${slot}: ${a.shape}`;
  });
  await check('desktop: a new page load shows the hint no more', async () => {
    await page.reload();
    await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
    await page.evaluate(() => window.__hc.ready);
    await h.start({ clear: false });
    await h.buy('glimmer-dust');
    assert(!(await h.hint()), 'shown twice');
    await h.step(30 * 10);
    assert(!(await h.hint()), 'the starting draught brought it back');
    return 'none';
  });
  await check('desktop: the shop says how to use the selected item (Active / Passive line)', () => shopUse(page, h, false, '1280x720'));
  await check('desktop: no page errors', async () => { assert(!errors.length, errors.slice(0, 3).join(' | ')); });
  await ctx.close();
}

// ---------- phones ----------
for (const size of [[390, 844], [844, 390]]) {
  const tag = size.join('x');
  if (ONLY && !ONLY.includes(tag)) continue;
  const { ctx, page, errors } = await open(size, true);
  const h = H(page);
  const cdp = await ctx.newCDPSession(page);
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
  const touch = async (type, pts) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts }); await frame(); };
  await h.start();
  const screen = { x: 0, y: 0, w: size[0], h: size[1] };
  await check(`${tag}: item buttons at least 44 css px and on screen; active and passive look apart`, async () => {
    await h.buy('copper-knife');
    await page.evaluate(() => { window.__hcApp.st.itemHint = null; });
    const tl = await page.evaluate(() => window.__hcApp.st.tl.items.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h })));
    for (const r of tl) { assert(Math.min(r.w, r.h) >= 44, 'small ' + JSON.stringify(r)); assert(inside(r, screen), 'off screen ' + JSON.stringify(r)); }
    const its = await h.items();
    assert(its[0] && its[0].active && its[1] && !its[1].active, 'items ' + JSON.stringify(its));
    await page.screenshot({ path: path.join(SHOTS, `touch-${tag}-slots.png`) });
    return `${tl[0].w}x${tl[0].h} css; draught active, knife passive`;
  });
  await check(`${tag}: the hint fits, is a 44 css px tap target and covers no control`, async () => {
    await page.evaluate(() => localStorage.removeItem('hollow-crown:hint-item'));
    await h.start();
    const did = await h.buy('watcher-seed');
    assert(did && did.ok, 'buy ' + JSON.stringify(did));
    const hint = await h.hint(), panel = await h.widget('hint:item');
    assert(hint && panel, 'no hint');
    assert(inside(panel.css, screen), 'off screen ' + JSON.stringify(panel.css));
    assert(Math.min(panel.css.w, panel.css.h) >= 44, 'small ' + JSON.stringify(panel.css));
    const ctl = await page.evaluate(() => { const t = window.__hcApp.st.tl; return [...t.items, ...t.abilities, t.attack, ...t.buttons, t.minimap].map((r) => ({ id: r.id, x: r.x, y: r.y, w: r.w, h: r.h })); });
    const hit = ctl.filter((r) => overlap(r, panel.css));
    assert(!hit.length, 'covers ' + hit.map((r) => r.id).join(','));
    await page.screenshot({ path: path.join(SHOTS, `touch-${tag}-hint.png`) });
    const p = { x: panel.css.x + panel.css.w / 2, y: panel.css.y + panel.css.h / 2 };
    await touch('touchStart', [{ x: p.x, y: p.y, id: 1, radiusX: 4, radiusY: 4, force: 1 }]); await touch('touchEnd', []); await h.step(1);
    assert(!(await h.hint()), 'a tap did not close it');
    return `${Math.round(panel.css.w)}x${Math.round(panel.css.h)} css at ${Math.round(panel.css.x)},${Math.round(panel.css.y)}`;
  });
  await check(`${tag}: a tap on the draught drinks it; a long press shows the tooltip and uses nothing`, async () => {
    await h.buy('mending-draught');
    const its = await h.items(), slot = its.findIndex((x) => x && x.id === 'mending-draught') + 1;
    const r = await page.evaluate((n) => { const t = window.__hcApp.st.tl.items[n - 1]; return { x: t.x + t.w / 2, y: t.y + t.h / 2 }; }, slot);
    const c0 = its[slot - 1].charges;
    await touch('touchStart', [{ x: r.x, y: r.y, id: 2, radiusX: 4, radiusY: 4, force: 1 }]); await h.step(1);
    await page.waitForTimeout(650); await h.step(1);
    const tip = await page.evaluate(() => window.__hcApp.st.hudOut.tipText || '');
    await page.screenshot({ path: path.join(SHOTS, `touch-${tag}-longpress.png`) });
    await touch('touchEnd', []); await h.step(3);
    const c1 = (await h.items())[slot - 1].charges;
    assert(/TAP TO DRINK/.test(tip), 'tip ' + JSON.stringify(tip));
    assert(c1 === c0, `a long press used it: ${c0} -> ${c1}`);
    await touch('touchStart', [{ x: r.x, y: r.y, id: 3, radiusX: 4, radiusY: 4, force: 1 }]); await touch('touchEnd', []); await h.step(3);
    const c2 = (await h.items())[slot - 1];
    assert(!c2 || c2.charges === c0 - 1, `a tap did not drink: ${c0} -> ${c2 && c2.charges}`);
    return `slot ${slot}: long press "${tip.split('\n').slice(-1)[0]}", tap ${c0} -> ${c2 ? c2.charges : 0}`;
  });
  await check(`${tag}: the shop says how to use the selected item (Active / Passive line)`, () => shopUse(page, h, true, tag));
  await check(`${tag}: no page errors`, async () => { assert(!errors.length, errors.slice(0, 3).join(' | ')); });
  await ctx.close();
}

await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
