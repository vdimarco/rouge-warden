// Browser checks for engine/ui. Needs the site on 8765.
//   NODE_PATH=qa/browser/node_modules node qa/hairline/ui.e2e.mjs
// Env: SITE_URL, CHROME, SHOTS (folder for the pictures; games/hairline/refs/round5 keeps them), ONLY (a list of
// parts: screens,hud,game,keys,save,pad,touch,mouse).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';
import { paletteFor, PALETTES } from '../../public/hairline/engine/core/config.js';

const require = createRequire(new URL('../browser/', import.meta.url));
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || join(tmpdir(), 'hairline-ui-shots');
mkdirSync(SHOTS, { recursive: true });
const exe = process.env.CHROME || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const part = (name) => !only || only.has(name);
const DEMO = `${SITE}/hairline/engine/ui/demo.html`;

let n = 0;
const ok = (m) => { n++; console.log('ok', m); };
const errors = [];
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const watch = (page, tag) => {
  page.on('pageerror', (e) => errors.push(`${tag}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}: ${m.text()}`); });
};
async function demo(query, ctxOpts = { viewport: { width: 1440, height: 810 } }) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  watch(page, query);
  await page.goto(`${DEMO}?${query}`);
  await page.waitForFunction(() => window.__ui);
  return page;
}
const hexOf = (px, i) => '#' + [px[i], px[i + 1], px[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
const B1 = new Set(paletteFor('B1')), SHARED = new Set(PALETTES.SHARED);
// Read the 480 x 270 frame. renderer.readPixels gives the top row first.
async function grab(page, hook = '__ui') {
  const px = await page.evaluate((h) => { window[h].frame(); return Array.from(window[h].pixels(0, 0, 480, 270)); }, hook);
  return { px, at: (x, y) => hexOf(px, (y * 480 + x) * 4) };
}
const colours = (px) => { const m = new Map(); for (let i = 0; i < px.length; i += 4) { const h = hexOf(px, i); m.set(h, (m.get(h) || 0) + 1); } return m; };

// ---------------------------------------------------------------- every screen, both scales
if (part('screens')) {
  const page = await demo('test&scale=3&all=1');
  const NAMES = { 1: '', 2: '_2x' };
  for (const ui of [1, 2]) for (const mode of ['title', 'play', 'pause', 'codex', 'controls', 'settings', 'death', 'recap']) {
    await page.evaluate(([m, s]) => { window.__ui.ui.setScale(s); window.__ui.show(m); window.__ui.step(40); }, [mode, ui]);
    const { px } = await grab(page);
    const seen = colours(px);
    const full = !['play', 'pause', 'death'].includes(mode);
    for (const [h, c] of seen) assert.ok((full ? SHARED : B1).has(h), `${mode} x${ui}: colour ${h} (${c} px) is not in the ${full ? 'SHARED' : 'B1'} palette`);
    assert.ok(seen.size >= 4, `${mode}: only ${seen.size} colours`);
    if (full) assert.ok((seen.get('#0b0d14') || 0) > 480 * 270 * 0.5, `${mode}: the panel covers the screen`);
    await page.locator('canvas').screenshot({ path: join(SHOTS, `ui_${mode}${NAMES[ui]}_3x.png`) });
  }
  ok('8 screens at UI scale 1 and 2: palette colours only, full screens cover the world');

  // The unverified entry: its page has red text and the word in the header.
  const info = await page.evaluate(() => {
    const u = window.__ui; u.ui.setScale(1); u.show('codex', { id: 'c_plasma' }); u.step(4);
    return { sel: u.ui.selected };
  });
  assert.equal(info.sel, 'c_plasma');
  let g = await grab(page);
  const redPlasma = colours(g.px).get('#ff4d4d') || 0;
  await page.locator('canvas').screenshot({ path: join(SHOTS, 'ui_codex_unverified_3x.png') });
  await page.evaluate(() => { const u = window.__ui; u.show('codex', { id: 'c_fin' }); u.step(4); });
  g = await grab(page);
  const redFin = (colours(g.px).get('#ff4d4d') || 0);
  // The list still shows the red U of the plasma entry if it is in view; the fin page itself has no red text.
  assert.ok(redPlasma > redFin + 300, `the unverified page is marked in red (${redPlasma} px against ${redFin})`);
  ok(`codex: the unverified entry is marked (${redPlasma} red px; a verified page has ${redFin})`);

  // Same state, same frame.
  const h = await page.evaluate(() => { const u = window.__ui; u.show('title'); u.step(3); const a = u.frame().hash; u.show('codex'); u.frame(); u.show('title'); u.step(3); return [a, u.frame().hash]; });
  assert.equal(h[0], h[1]);
  ok('the title frame hash is stable');
  await page.context().close();
}

// ---------------------------------------------------------------- HUD colours over a lit stand-in world
if (part('hud')) {
  for (const light of ['1', '0']) {
    const page = await demo(`test&scale=3&screen=play&light=${light}`);
    await page.evaluate(() => window.__ui.step(60));
    const { at } = await grab(page);
    // Scale 1 layout (ui/hud.js): health fill from x 6, y 6..10; frame at x 4; badge and numbers on row 2.
    assert.equal(at(10, 8), '#7bff9a', 'health fill');
    assert.equal(at(100, 8), '#1a1220', 'empty part of the bar');
    assert.equal(at(4, 4), '#6e5f52', 'bar frame');
    assert.equal(at(10, 21), '#7bff9a', 'full flask');
    assert.equal(at(17, 21), '#0b0d14', 'empty flask');
    assert.equal(at(5, 15), '#0b0d14', 'row 2 panel');
    const cells = await page.evaluate(() => window.__ui.ui.hud && 1);
    assert.equal(cells, 1);
    assert.equal(at(160, 260), '#ff4d4d', 'boss fill');
    assert.equal(at(330, 260), '#1a1220', 'boss empty part');
    ok(`HUD colours are exact under cyan, orange and pink lamps (${light === '1' ? 'lighting module' : 'built-in light pass'})`);
    if (light === '1') {
      // Damage: the red trail shows, then runs down.
      const trail = await page.evaluate(() => { const u = window.__ui; u.hudState.hp = 30; u.step(3); u.frame(); const p = u.pixels(60, 8, 1, 1); u.step(200); u.frame(); const q = u.pixels(60, 8, 1, 1); return [Array.from(p), Array.from(q)]; });
      assert.equal(hexOf(trail[0], 0), '#ff4d4d'); assert.equal(hexOf(trail[1], 0), '#1a1220');
      ok('the damage trail is red, then gone');
    }
    await page.context().close();
  }
}

// ---------------------------------------------------------------- round 6: gain meter, icons, flash, banner
if (part('hud6')) {
  const page = await demo('screen=play&test&scale=3&ui=1&gain=0.62');
  const res = await page.evaluate(() => {
    const u = window.__ui, px = (x, y) => Array.from(u.pixels(x, y, 1, 1));
    const out = {};
    u.step(2); u.frame();
    out.amber = px(150, 265); out.track = px(300, 265); out.edge0 = px(0, 135); out.icon0 = px(127, 4);
    u.hudState.boss.gain = 0.9; u.step(1); u.frame(); out.red = px(150, 265);
    u.hudState.stun = 40; u.hudState.slow = 60; u.step(1); u.frame(); out.stun = px(127, 4); out.slow = px(137, 4);
    u.hudState.hp -= 10; u.step(1); u.frame();
    out.flash = [px(0, 135), px(479, 135), px(240, 0), px(240, 269), px(1, 135), px(2, 135)];
    u.step(7); u.frame(); out.thin = [px(0, 135), px(1, 135)];
    u.step(6); u.frame(); out.after = px(0, 135);
    u.ui.banner('CODEX: NEW ENTRY', undefined, 'NEW CODEX', 60); u.step(10); u.frame();
    const row = Array.from(u.pixels(148, 4, 280, 1)); let cyan = 0;
    for (let i = 0; i < row.length; i += 4) if (row[i] === 0x3f && row[i + 1] === 0xe0 && row[i + 2] === 0xff) cyan++;
    out.cyan = cyan;
    u.step(60); u.frame();
    const row2 = Array.from(u.pixels(148, 4, 280, 1)); let c2 = 0;
    for (let i = 0; i < row2.length; i += 4) if (row2[i] === 0x3f && row2[i + 1] === 0xe0 && row2[i + 2] === 0xff) c2++;
    out.cyanAfter = c2;
    return out;
  });
  assert.equal(hexOf(res.amber, 0), '#ffb23d', 'gain 0.62 is amber'); assert.equal(hexOf(res.track, 0), '#1a1220');
  assert.equal(hexOf(res.red, 0), '#ff4d4d', 'gain 0.9 is red');
  assert.notEqual(hexOf(res.icon0, 0), '#ffb23d'); assert.equal(hexOf(res.stun, 0), '#ffb23d'); assert.equal(hexOf(res.slow, 0), '#3fe0ff');
  assert.notEqual(hexOf(res.edge0, 0), '#ff4d4d');
  for (let i = 0; i < 5; i++) assert.equal(hexOf(res.flash[i], 0), '#ff4d4d', 'flash px ' + i);
  assert.notEqual(hexOf(res.flash[5], 0), '#ff4d4d', 'the flash is 2 px');
  assert.equal(hexOf(res.thin[0], 0), '#ff4d4d'); assert.notEqual(hexOf(res.thin[1], 0), '#ff4d4d', 'then 1 px');
  assert.notEqual(hexOf(res.after, 0), '#ff4d4d', 'then gone');
  assert.ok(res.cyan >= 60, 'the banner frame is in the HUD row: ' + res.cyan); assert.equal(res.cyanAfter, 0);
  ok('round 6 HUD: gain meter amber then red, stun and slow icons, 2 px damage flash, banner in the HUD row');
  await page.context().close();
}

// ---------------------------------------------------------------- the HUD in the three real views
if (part('game')) {
  for (const view of ['side', 'plan', 'solid']) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 } });
    const page = await ctx.newPage();
    watch(page, 'game ' + view);
    await page.goto(`${SITE}/hairline/?test&scale=3&view=${view}&quality=high`);
    await page.evaluate(() => window.__hl.ready);
    // The wiring is not done yet (views/game.js is another scope), so the test puts the shapes into the frame
    // itself, the way the game will: between the view's begin() and end(), at the camera's whole px.
    await page.evaluate(async (v) => {
      const m = await import('/hairline/engine/ui/index.js');
      const hl = window.__hl, r = hl.renderer;
      const save = m.createSave({});
      const ui = m.createUI({ save });
      const st = m.hudStateFrom({ hp: 64, hpMax: 100, flasks: 1, flasksMax: 2, cells: 12, scrap: 340 }, v, { alive: true, hp: 410, hpMax: 600 });
      ui.setHud(st); ui.open('play');
      const shapes = [];
      const end = r.end.bind(r);
      r.end = () => { const cam = hl.views[v].camera; shapes.length = 0; ui.build(shapes, cam.x, cam.y); r.drawShape(shapes); end(); };
      window.__uiTest = { ui, st, frame: () => hl.frame(), pixels: hl.pixels };
    }, view);
    await page.evaluate(() => window.__hl.step(45, { right: true }));
    const { px, at } = await grab(page, '__uiTest');
    for (const [h, c] of colours(px)) assert.ok(B1.has(h), `${view}: colour ${h} (${c} px)`);
    assert.equal(at(10, 8), '#7bff9a', `${view}: health fill`);
    assert.equal(at(100, 8), '#1a1220', `${view}: empty part of the bar`);
    assert.equal(at(4, 4), '#6e5f52', `${view}: bar frame`);
    assert.equal(at(5, 15), '#0b0d14', `${view}: panel`);
    assert.equal(at(160, 260), '#ff4d4d', `${view}: boss fill`);
    assert.equal(at(474, 5), '#0b0d14', `${view}: cells panel`);
    await page.locator('canvas').screenshot({ path: join(SHOTS, `ui_hud_${view}_3x.png`) });
    // Pause and the death band over the view.
    await page.evaluate(() => { window.__uiTest.ui.open('pause'); });
    let g = await grab(page, '__uiTest');
    assert.equal(g.at(240, 100), '#0b0d14', `${view}: pause panel`);
    if (view === 'side') await page.locator('canvas').screenshot({ path: join(SHOTS, 'ui_pause_side_3x.png') });
    await page.evaluate(() => { window.__uiTest.ui.open('death', { run: { slot: 3 }, cause: 'via_void' }); });
    g = await grab(page, '__uiTest');
    assert.equal(g.at(2, 135), '#0b0d14', `${view}: death band`);
    assert.ok((colours(g.px).get('#ff4d4d') || 0) > 600, `${view}: red title`);
    if (view === 'plan') await page.locator('canvas').screenshot({ path: join(SHOTS, 'ui_death_plan_3x.png') });
    ok(`${view} view: HUD, pause panel and death band keep their colours in the real frame`);
    await ctx.close();
  }
}

// ---------------------------------------------------------------- real keys, the loop running
if (part('keys')) {
  const page = await demo('scale=2', { viewport: { width: 1280, height: 720 } });
  const mode = () => page.evaluate(() => window.__ui.ui.mode);
  const key = async (k, want, what = 'mode') => {
    await page.keyboard.down(k);
    await page.waitForTimeout(120);
    await page.keyboard.up(k);
    await page.waitForFunction(([w, f]) => (f === 'mode' ? window.__ui.ui.mode : window.__ui.ui.selected) === w, [want, what], { timeout: 20000 });
  };
  assert.equal(await mode(), 'title');
  await key('ArrowDown', 'codex', 'selected');
  await key('Space', 'codex');
  await key('ShiftLeft', 'title');
  await key('ArrowUp', 'start', 'selected');
  await key('KeyK', 'play');
  await key('Escape', 'pause');
  await key('Escape', 'play');
  ok('keys drive the menus with the loop running: title, codex, back, start, pause, resume');
  // Rebinding with a real key.
  await key('KeyP', 'pause');
  await key('ArrowDown', 'codex', 'selected'); await key('ArrowDown', 'controls', 'selected');
  await key('KeyJ', 'controls');
  await page.waitForTimeout(300);
  await key('Space', 'controls');
  await page.waitForFunction(() => window.__ui.ui.capturing === 'keys', null, { timeout: 20000 });
  await page.keyboard.press('KeyG');
  await page.waitForFunction(() => window.__ui.save.data.settings.bindings.keys.left[0] === 'KeyG', null, { timeout: 20000 });
  await page.keyboard.down('KeyG'); await page.waitForTimeout(150);
  const left = await page.evaluate(() => window.__ui.input.down('left'));
  await page.keyboard.up('KeyG');
  assert.equal(left, true, 'the new key moves left');
  ok('a key bound on the controls screen works at once');
  await page.context().close();
}

// ---------------------------------------------------------------- localStorage
if (part('save')) {
  const page = await demo('test&scale=2&store=1', { viewport: { width: 1280, height: 720 } });
  await page.evaluate(() => { localStorage.removeItem('hairline.ui.demo'); });
  await page.reload(); await page.waitForFunction(() => window.__ui);
  assert.equal(await page.evaluate(() => window.__ui.save.status), 'new');
  await page.evaluate(() => { const u = window.__ui; u.show('settings'); u.step(3); u.press(['jump'], 4); u.ui.unlock('c_fin'); });
  await page.reload(); await page.waitForFunction(() => window.__ui);
  let s = await page.evaluate(() => ({ st: window.__ui.save.status, shake: window.__ui.save.data.settings.shake, fin: window.__ui.save.data.codex.c_fin, v: JSON.parse(localStorage.getItem('hairline.ui.demo')).v }));
  assert.deepEqual(s, { st: 'loaded', shake: false, fin: true, v: 2 });
  await page.evaluate(() => { localStorage.setItem('hairline.ui.demo', '{"v":2,"abilities":'); });
  await page.reload(); await page.waitForFunction(() => window.__ui);
  s = await page.evaluate(() => ({ st: window.__ui.save.status, shake: window.__ui.save.data.settings.shake, bad: localStorage.getItem('hairline.ui.demo.bad'), mode: window.__ui.ui.mode, shapes: window.__ui.frame().shapes }));
  assert.equal(s.st, 'recovered'); assert.equal(s.shake, true); assert.equal(s.bad, '{"v":2,"abilities":'); assert.equal(s.mode, 'title'); assert.ok(s.shapes > 500);
  await page.evaluate(() => { localStorage.removeItem('hairline.ui.demo'); localStorage.removeItem('hairline.ui.demo.bad'); });
  ok('save: localStorage round trip with v 2; a cut-off save gives a clean one and the page still starts');
  await page.context().close();
}

// ---------------------------------------------------------------- gamepad (a stand-in navigator.getGamepads)
if (part('pad')) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(() => {
    const pad = { connected: true, id: 'Stand-in pad', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__pad = pad;
    navigator.getGamepads = () => [pad];
  });
  const page = await ctx.newPage();
  watch(page, 'pad');
  await page.goto(`${DEMO}?test&scale=2`);
  await page.waitForFunction(() => window.__ui);
  const r = await page.evaluate(() => {
    const u = window.__ui, pad = window.__pad, log = [];
    const hold = (i, on) => { pad.buttons[i].pressed = on; pad.buttons[i].value = on ? 1 : 0; };
    u.step(3);
    hold(13, true); u.step(1); hold(13, false); u.step(3); log.push(u.ui.selected);          // d-pad down
    pad.axes[1] = 0.9; u.step(1); pad.axes[1] = 0; u.step(3); log.push(u.ui.selected);        // stick down
    pad.axes[1] = -0.9; u.step(1); pad.axes[1] = 0; u.step(3); hold(12, true); u.step(1); hold(12, false); u.step(3); log.push(u.ui.selected);
    hold(0, true); u.step(1); hold(0, false); u.step(3); log.push(u.ui.mode);                 // A: start
    hold(9, true); u.step(1); hold(9, false); u.step(3); log.push(u.ui.mode);                 // start: pause
    hold(1, true); u.step(1); hold(1, false); u.step(3); log.push(u.ui.mode);                 // B: back
    return { log, connected: u.pad.state.connected, id: u.pad.state.id };
  });
  assert.deepEqual(r.log, ['codex', 'controls', 'start', 'play', 'pause', 'play']);
  assert.equal(r.connected, true);
  ok('gamepad: d-pad, stick, A, start and B drive the menus (stand-in pad object)');
  await ctx.close();
}

// ---------------------------------------------------------------- touch controls
if (part('touch')) {
  const rectsOf = (page) => page.evaluate(() => {
    const box = document.getElementById('hl-touch'), cv = document.querySelector('canvas').getBoundingClientRect();
    const list = [...box.querySelectorAll('[data-control]')].map((el) => { const r = el.getBoundingClientRect(); return { id: el.dataset.control, x: r.left, y: r.top, w: r.width, h: r.height }; });
    // The picture is the 480 x 270 frame at the renderer's whole scale, in the middle of the canvas.
    const el = document.querySelector('canvas'), sc = window.__ui.renderer.scale || 1;
    const pw = Math.min(el.width, 480 * sc) / el.width * cv.width, ph = Math.min(el.height, 270 * sc) / el.height * cv.height;
    const pic = { x: cv.left + (cv.width - pw) / 2, y: cv.top + (cv.height - ph) / 2, w: pw, h: ph };
    return { shown: getComputedStyle(box).display !== 'none', list, canvas: pic, vw: innerWidth, vh: innerHeight, scale: window.__ui.ui.scale };
  });
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const SIZES = [[390, 844, 'ui_touch_390.png'], [320, 568, 'ui_touch_320.png'], [844, 390, 'ui_touch_landscape.png'], [568, 320, 'ui_touch_landscape_568.png']];
  for (const extra of ['0', '1']) for (const [w, h, shot] of SIZES) {
    const page = await demo(`screen=play&extra=${extra}`, { viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const r = await rectsOf(page);
    assert.equal(r.shown, true, `${w}x${h}: the controls show on a touch device`);
    const ids = r.list.map((c) => c.id);
    for (const id of ['stick', 'jump', 'attack', 'roll', 'interact', 'pause']) assert.ok(ids.includes(id), `${w}x${h}: ${id}`);
    assert.equal(r.list.length, extra === '1' ? 10 : 7);   // round 11: SHOOT is the third extra; round 13: TURN
    for (const c of r.list) {
      assert.ok(c.w >= 44 && c.h >= 44, `${w}x${h}: ${c.id} is ${c.w} x ${c.h} CSS px`);
      assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= r.vw + 0.5 && c.y + c.h <= r.vh + 0.5, `${w}x${h}: ${c.id} is outside the window`);
    }
    for (let i = 0; i < r.list.length; i++) for (let j = i + 1; j < r.list.length; j++) {
      const a = r.list[i], b = r.list[j];
      const round = !['pause', 'turn'].includes(a.id) && !['pause', 'turn'].includes(b.id);   // round 13: TURN is square
      if (round) assert.ok(Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2) >= a.w / 2 + b.w / 2 + 3, `${w}x${h}: ${a.id} and ${b.id} are too close`);
      else assert.ok(!hit(a, b), `${w}x${h}: ${a.id} and ${b.id} overlap`);
    }
    if (h > w) {
      for (const c of r.list) {
        // Pause and TURN (round 13) sit over the picture, at the top of the window; they may not touch it.
        if (c.id === 'pause' || c.id === 'turn') assert.ok(!hit(c, r.canvas), `${w}x${h}: ${c.id} covers the picture`);
        else assert.ok(c.y >= r.canvas.y + r.canvas.h - 0.5, `${w}x${h}: ${c.id} covers the picture`);
      }
      assert.ok(r.canvas.w >= 200 && r.canvas.w <= w + 1, `${w}x${h}: the picture is ${r.canvas.w} px wide`);
      assert.equal(r.scale, 2, 'a small window gets the 2 x HUD');
    }
    if (extra === (w === 390 ? '0' : '1') || w === 320) await page.screenshot({ path: join(SHOTS, shot) });
    await page.context().close();
  }
  ok('touch: stick, 4 buttons and pause at 390x844, 320x568, 844x390 and 568x320: 44 px or more, in the window, apart, clear of the picture in portrait (also with flask and parry)');

  // Not a touch device: hidden. The setting can force them on.
  {
    const page = await demo('screen=play', { viewport: { width: 1280, height: 720 } });
    let r = await rectsOf(page);
    assert.equal(r.shown, false, 'no controls on a desktop');
    await page.evaluate(() => window.__ui.touch.setMode('on'));
    r = await rectsOf(page);
    assert.equal(r.shown, true);
    for (const c of r.list) assert.ok(c.w >= 44 && c.h >= 44);
    await page.evaluate(() => window.__ui.touch.setMode('off'));
    assert.equal((await rectsOf(page)).shown, false);
    await page.screenshot({ path: join(SHOTS, 'ui_hud_1280.png') });
    ok('touch: hidden with no touch screen; the setting turns them on and off');
    await page.context().close();
  }

  // Real touches (CDP): buttons hold, the stick gives 8 directions, two fingers work together.
  {
    const page = await demo('test&screen=title', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const cdp = await page.context().newCDPSession(page);
    const r = await rectsOf(page);
    const mid = (id) => { const c = r.list.find((x) => x.id === id); return { x: c.x + c.w / 2, y: c.y + c.h / 2, r: c.w / 2 }; };
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i })) });
    const state = () => page.evaluate(() => ({ ...window.__ui.touch.state }));
    const j = mid('jump'), s = mid('stick'), a = mid('attack');
    // Chrome hands touch moves to the page with the next frame, so each check waits for the state.
    const until = (what, fn) => page.waitForFunction(fn, null, { timeout: 20000 }).catch(async () => { throw new Error(`${what}: ${JSON.stringify(await state())}`); });
    await touch('touchStart', [{ ...s, id: 1 }]);
    await touch('touchMove', [{ x: s.x + s.r * 0.8, y: s.y, id: 1 }]);
    await until('stick right', () => { const t = window.__ui.touch.state; return t.right && !t.left && !t.up && !t.down && t.ax > 0.6; });
    await touch('touchMove', [{ x: s.x - s.r * 0.6, y: s.y - s.r * 0.6, id: 1 }]);
    await until('stick up-left', () => { const t = window.__ui.touch.state; return t.left && t.up && !t.right && !t.down; });
    await touch('touchMove', [{ x: s.x + 4, y: s.y + 4, id: 1 }]);
    await until('stick dead zone', () => { const t = window.__ui.touch.state; return !t.left && !t.right && !t.up && !t.down && t.ax === 0; });
    await touch('touchMove', [{ x: s.x, y: s.y + s.r * 3, id: 1 }]);
    await until('the stick is clamped to its ring', () => { const t = window.__ui.touch.state; return t.down && Math.abs(t.ay - 1) < 0.01; });
    // A second finger on a button while the stick is held.
    await touch('touchStart', [{ x: s.x, y: s.y + s.r * 3, id: 1 }, { ...a, id: 2 }]);
    await until('two fingers', () => { const t = window.__ui.touch.state; return t.down && t.attack && !t.jump; });
    await touch('touchEnd', [{ ...a, id: 2 }]);                 // CDP: a touchEnd names the fingers that go up
    await until('one finger up', () => { const t = window.__ui.touch.state; return t.down && !t.attack; });
    await touch('touchEnd', [{ x: s.x, y: s.y + s.r * 3, id: 1 }]);
    await until('all up', () => { const t = window.__ui.touch.state; return !t.down && t.ax === 0; });
    // The jump button chooses START on the title: touch state -> feed -> core input -> ui.step.
    assert.equal(await page.evaluate(() => { window.__ui.step(4); return window.__ui.ui.mode; }), 'title');
    await touch('touchStart', [{ ...j, id: 3 }]);
    await until('jump down', () => window.__ui.touch.state.jump);
    await page.evaluate(() => window.__ui.step(2));
    await touch('touchEnd', [{ ...j, id: 3 }]);
    await until('jump up', () => !window.__ui.touch.state.jump);
    assert.equal(await page.evaluate(() => { window.__ui.step(3); return window.__ui.ui.mode; }), 'play');
    const p = mid('pause');
    await touch('touchStart', [{ ...p, id: 4 }]); await until('pause down', () => window.__ui.touch.state.pause); await page.evaluate(() => window.__ui.step(2)); await touch('touchEnd', [{ ...p, id: 4 }]);
    await until('pause up', () => !window.__ui.touch.state.pause);
    assert.equal(await page.evaluate(() => { window.__ui.step(3); return window.__ui.ui.mode; }), 'pause');
    ok('touch: real touch events hold buttons, move the stick in 8 directions, and drive the menus');
    await page.context().close();
  }
}

// ---------------------------------------------------------------- the mouse on the menus, the loop running
// Real mouse moves, clicks, right clicks and the wheel through Playwright, in windows that are not 16:9 (so the
// picture has bars). A page point is found from the UI's click boxes (ui.hits, frame px) with the renderer's own fit:
// the largest whole scale of the canvas's device px, centred.
if (part('mouse')) {
  const pageOf = (page, kind, i, c = 0, fx = 0.5) => page.evaluate(([k, ii, cc, f]) => {
    const u = window.__ui.ui, b = u.hits().find((h) => h.kind === k && h.i === ii && h.c === cc);
    if (!b) return null;
    const el = document.querySelector('canvas'), r = el.getBoundingClientRect();
    const s = Math.max(1, Math.floor(Math.min(el.width / 480, el.height / 270))), ox = Math.floor((el.width - 480 * s) / 2), oy = Math.floor((el.height - 270 * s) / 2);
    return { x: r.left + (ox + (b.x + b.w * f) * s) * r.width / el.width, y: r.top + (oy + (b.y + b.h / 2) * s) * r.height / el.height };
  }, [kind, i, c, fx]);
  const until = (page, fn, arg, what) => page.waitForFunction(fn, arg, { timeout: 20000 }).catch(async () => {
    throw new Error(`${what}: ${JSON.stringify(await page.evaluate(() => ({ mode: window.__ui.ui.mode, sel: window.__ui.ui.selected, log: window.__ui.log.slice(-6) })))}`);
  });
  const modeIs = (page, m) => until(page, (w) => window.__ui.ui.mode === w, m, `mode ${m}`);
  const selIs = (page, m) => until(page, (w) => window.__ui.ui.selected === w, m, `selected ${m}`);
  const at = async (page, kind, i, c, fx) => { const p = await pageOf(page, kind, i, c, fx); assert.ok(p, `${kind} ${i} is on screen`); return p; };
  const click = async (page, p, button = 'left') => { await page.mouse.move(p.x, p.y); await page.mouse.click(p.x, p.y, { button }); };
  const noAttack = (page, what) => page.evaluate(() => ({ downs: window.__ui.mouseDowns, attack: window.__ui.input.down('attack') })).then((r) => assert.deepEqual(r, { downs: 0, attack: false }, `${what}: a menu click reached the game`));

  for (const [w, h, dpr] of [[1280, 800, 1], [390, 844, 2]]) {
    const page = await demo('', { viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    const tag = `${w}x${h}`;
    await modeIs(page, 'title');
    // Title: hover highlights, the hand shows; a click on CODEX opens the codex, not the highlighted START.
    const codex = await at(page, 'item', 1);
    await page.mouse.move(codex.x, codex.y);
    await selIs(page, 'codex');
    assert.equal(await page.evaluate(() => document.querySelector('canvas').style.cursor), 'pointer', `${tag}: the hand over a row`);
    await page.mouse.move(4, 4);
    assert.equal(await page.evaluate(() => document.querySelector('canvas').style.cursor), '', `${tag}: no hand off the rows`);
    await page.keyboard.press('ArrowUp');
    await selIs(page, 'start');
    await click(page, codex);
    await modeIs(page, 'codex');
    await noAttack(page, tag);
    // The codex: the wheel moves the list a row a notch (it does not fit at either scale), a right click goes back.
    const firstRow = () => page.evaluate(() => Math.min(...window.__ui.ui.hits().filter((b) => b.kind === 'item').map((b) => b.i)));
    const row2 = await at(page, 'item', 2);
    await page.mouse.move(row2.x, row2.y);
    await selIs(page, (await page.evaluate(() => window.__ui.ui.entries[2].id)));
    await page.mouse.wheel(0, 100);
    await until(page, () => Math.min(...window.__ui.ui.hits().filter((b) => b.kind === 'item').map((b) => b.i)) >= 1, null, 'the wheel scrolls the codex');
    assert.ok((await firstRow()) >= 1);
    await click(page, codex, 'right');
    await modeIs(page, 'title');
    assert.equal(await page.evaluate(() => window.__ui.ui.selected), 'codex', `${tag}: back keeps the row`);
    // START, then Esc: the pause menu. CODEX by mouse, back with a right click, then a click outside the panel resumes.
    await click(page, await at(page, 'item', 0));
    await modeIs(page, 'play');
    await page.keyboard.press('Escape');
    await modeIs(page, 'pause');
    await click(page, await at(page, 'item', 1));
    await modeIs(page, 'codex');
    await click(page, { x: w / 2, y: h / 2 }, 'right');
    await modeIs(page, 'pause');
    await click(page, { x: 3, y: 3 });
    await modeIs(page, 'play');
    assert.ok((await page.evaluate(() => window.__ui.log.slice(-3))).includes('resume'), `${tag}: the click outside the panel resumed`);
    await noAttack(page, tag);
    // Settings from the pause menu: VOLUME's value steps down on its left half and up on its right half.
    await page.keyboard.press('Escape');
    await modeIs(page, 'pause');
    await click(page, await at(page, 'item', 3));
    await modeIs(page, 'settings');
    const v0 = await page.evaluate(() => window.__ui.save.data.settings.volume);
    await click(page, await at(page, 'value', 4, 0, 0.15));
    await until(page, (v) => window.__ui.save.data.settings.volume === v - 1, v0, 'volume down');
    await click(page, await at(page, 'value', 4, 0, 0.85));
    await until(page, (v) => window.__ui.save.data.settings.volume === v, v0, 'volume up');
    assert.equal(await page.evaluate(() => window.__ui.ui.selected), 'volume');
    const shake = await page.evaluate(() => window.__ui.save.data.settings.shake);
    await click(page, await at(page, 'item', 0, 0, 0.2));
    await until(page, (s) => window.__ui.save.data.settings.shake === !s, shake, 'screen shake by a click');
    // ERASE SAVE needs two clicks.
    await page.evaluate(() => window.__ui.ui.unlock('c_fin'));
    const erase = await at(page, 'item', 5);
    await click(page, erase);
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => window.__ui.save.data.codex.c_fin), true, `${tag}: one click does not erase`);
    await click(page, erase);
    await until(page, () => window.__ui.save.data.codex.c_fin !== true, null, 'the second click erases');
    await click(page, await at(page, 'item', 6));
    await modeIs(page, 'pause');
    await noAttack(page, tag);
    // In play the mouse is the game's again: a left click is the attack.
    await click(page, await at(page, 'item', 0));
    await modeIs(page, 'play');
    assert.equal(await page.evaluate(() => document.querySelector('canvas').style.cursor), '', `${tag}: the normal cursor in play`);
    await page.mouse.click(w / 2, h / 2);
    await until(page, () => window.__ui.mouseDowns === 1, null, 'a click in play reaches the input');
    await page.screenshot({ path: join(SHOTS, `ui_mouse_${w}.png`) });
    await page.context().close();
  }
  ok('mouse: hover and click rows on the title, pause, codex and settings; wheel, right click and a click outside the panel; no menu click reaches the game (1280x800 and 390x844)');
}

await browser.close();
assert.deepEqual(errors, [], 'page errors');
console.log(`\nui e2e: ${n} checks passed. Pictures in ${SHOTS}`);
