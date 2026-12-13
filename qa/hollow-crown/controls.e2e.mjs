// Desktop mouse and camera checks for Hollow Crown (Controls package, 2026-12-11) in headless Chromium
// with SwiftShader. Run (site served on 8765): NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/controls.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SIZES (default 1280x720,1920x1080),
// SHOTS (default games/hollow-crown/log/shots/mobile/after).
// In a match (?test, quality low, Brannoc, Emberhold, seed 3), mouse, DPR 1, at each size:
//  - the first-match hint shows its three lines (move, cast, center);
//  - a left click on the ground gives a move order with the pulse marker at the order point, and the
//    hero walks toward it (closer by at least 1 tile within 2 s); a right click still moves;
//  - the camera follows the hero by default (within 0.5 tile after the walk);
//  - edge pan: the cursor in the 24 css px edge zone moves the camera at least 5 tiles in 1 s and
//    stops the follow; after the pointer leaves past the edge the pan goes on (at least 5 tiles in 1 s);
//  - Space centres the camera on the hero again (within 1 tile) and the follow is back;
//  - middle drag pans 1:1 (the grabbed ground point stays under the cursor, within 20%);
//  - the wheel changes the zoom step.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/mobile/after');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const SIZES = (process.env.SIZES || '1280x720,1920x1080').split(',').map((t) => { const [w, h] = t.split('x').map(Number); return { name: t, width: w, height: h }; });

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

async function run(browser, S) {
  const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(SITE + '/hollow-crown/?test&seed=3&quality=low');
  await page.waitForFunction(() => window.__hc && window.__hc.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.__hc.ready);
  await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', seed: 3 }));
  const step = (n) => page.evaluate((k) => window.__hc.step(k), n);
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
  const hero = () => page.evaluate(() => window.__hc.state().heroes.find((h) => h.self));
  const cam = () => page.evaluate(() => window.__hc.camera ? window.__hc.cameraInfo().target : null);
  const info = () => page.evaluate(() => ({ ...window.__hc.cameraInfo() }));
  await page.mouse.move(S.width / 2, S.height / 2);
  await step(10);
  const tag = S.name;

  await check(`${tag}: first-match hint shows move, cast and center`, async () => {
    const w = await page.evaluate(() => window.__hc.ui().filter((x) => /^hint:/.test(x.id || '')));
    const lines = w.filter((x) => x.kind === 'label');
    assert(w.some((x) => x.id === 'hint:move') && lines.length >= 3, `${lines.length} hint lines`);
    await page.screenshot({ path: path.join(SHOTS, `desktop-hint-${S.name}.png`) });
    return `${lines.length} lines`;
  });
  // The hero starts in a base corner, where the camera stops at the map edge. Walk it 16 tiles out first,
  // so the follow checks measure the follow, not the edge clamp.
  {
    const h = await hero();
    await page.evaluate(([x, z]) => window.__hc.command({ type: 'move', x, z }), [h.x + 16, h.z - 16]);
    for (let i = 0; i < 12; i++) { await step(60); const g = await hero(); if (Math.hypot(g.x - h.x - 16, g.z - h.z + 16) < 1) break; }
  }
  await check(`${tag}: left click on the ground moves the hero there, with the pulse; camera follows`, async () => {
    const h0 = await hero();
    const tx = h0.x + 5, tz = h0.z - 3;
    const [x, y] = await page.evaluate(([a, b]) => window.__hc.toCss(a, b), [tx, tz]);
    const n0 = await page.evaluate(() => window.__hc.commands().length);
    await page.mouse.click(x, y);
    await frame();
    await step(1);
    const r = await page.evaluate((n) => ({ cmds: window.__hc.commands().slice(n), pulse: window.__hc.pulse() }), n0);
    const mv = r.cmds.find((c) => c.type === 'move' && c.src === 'mouse');
    assert(mv && mv.did, 'no move order: ' + JSON.stringify(r.cmds.map((c) => [c.type, c.src])));
    assert(r.pulse && Math.hypot(r.pulse.x - mv.x, r.pulse.z - mv.z) < 0.01, 'no pulse at the order point');
    await page.screenshot({ path: path.join(SHOTS, `desktop-click-${S.name}.png`) });
    const d0 = Math.hypot(h0.x - mv.x, h0.z - mv.z);
    await step(60);
    const h1 = await hero();
    const d1 = Math.hypot(h1.x - mv.x, h1.z - mv.z);
    assert(d0 - d1 >= 1, `hero ${d0.toFixed(2)} -> ${d1.toFixed(2)} tiles from the click point in 2 s`);
    const c = await cam();
    const off = Math.hypot(c[0] - h1.x, c[1] - h1.z);
    assert(off <= 0.5, `camera ${off.toFixed(2)} tiles from the hero`);
    return `click ${mv.x.toFixed(1)}, ${mv.z.toFixed(1)}: hero ${d0.toFixed(2)} -> ${d1.toFixed(2)} tiles away in 2 s; camera ${off.toFixed(2)} tiles off the hero`;
  });
  await check(`${tag}: right click still moves`, async () => {
    const h0 = await hero();
    const [x, y] = await page.evaluate(([a, b]) => window.__hc.toCss(a, b), [h0.x - 2, h0.z + 1]);
    const n0 = await page.evaluate(() => window.__hc.commands().length);
    await page.mouse.click(x, y, { button: 'right' });
    await frame(); await step(1);
    const cmds = await page.evaluate((n) => window.__hc.commands().slice(n), n0);
    assert(cmds.some((c) => c.type === 'move' && c.did), 'no move: ' + JSON.stringify(cmds.map((c) => c.type)));
  });
  // Polish (2026-12-13): a right click on the player's own building always moves; a left click selects it,
  // and a left click on it while it is selected walks there. Both moves show the pulse marker.
  await check(`${tag}: own building under the cursor: right click moves; left click selects, a second left click moves; pulse shown`, async () => {
    const h0 = await hero();
    const sts = await page.evaluate(() => window.__hc.state().structures);
    const own = sts.filter((s) => s.team === h0.team && s.alive && !/fountain/i.test(s.type))
      .sort((a, b) => Math.hypot(a.x - h0.x, a.z - h0.z) - Math.hypot(b.x - h0.x, b.z - h0.z))[0];
    assert(own, 'no own building');
    await page.evaluate(([x, z]) => window.__hc.camera(x, z), [own.x, own.z]);
    await step(2);
    // a point on the building's model that picks it (the pick list, not the ground)
    const spot = await page.evaluate(([x, z]) => {
      const app = window.__hcApp, hc = window.__hc;
      for (const up of [1.5, 1, 2, 0.5, 2.5]) {
        const [px, py] = hc.toCss(x, z, up);
        const id = app.picker.unit(px, py);
        if (id != null && app.mirror.f.kind[id] === 'structure') return { px, py, id };
      }
      return null;
    }, [own.x, own.z]);
    assert(spot, `the ${own.type} at ${own.x.toFixed(1)}, ${own.z.toFixed(1)} is not under any probed point`);
    const clickAt = async (button) => {
      const n0 = await page.evaluate(() => window.__hc.commands().length);
      await page.mouse.click(spot.px, spot.py, { button });
      await frame(); await step(1);
      return page.evaluate((n) => ({ cmds: window.__hc.commands().slice(n), pulse: window.__hc.pulse(), sel: window.__hcApp.selection.selected }), n0);
    };
    const r1 = await clickAt('right');
    const m1 = r1.cmds.find((c) => c.type === 'move' && c.src === 'mouse');
    assert(m1 && m1.did && !r1.cmds.some((c) => c.type === 'attack'), 'right click: ' + JSON.stringify(r1.cmds.map((c) => [c.type, !!c.did])));
    assert(r1.pulse, 'right click: no pulse marker');
    await page.evaluate(() => window.__hcApp.selection.select(-1));
    const r2 = await clickAt('left');
    assert(r2.cmds.some((c) => c.type === 'select') && !r2.cmds.some((c) => c.type === 'move') && r2.sel === spot.id, 'first left click: ' + JSON.stringify(r2.cmds.map((c) => c.type)) + ' selected ' + r2.sel);
    const r3 = await clickAt('left');
    const m3 = r3.cmds.find((c) => c.type === 'move' && c.src === 'mouse');
    assert(m3 && m3.did, 'second left click: ' + JSON.stringify(r3.cmds.map((c) => [c.type, !!c.did])));
    assert(r3.pulse, 'second left click: no pulse marker');
    await page.evaluate(() => window.__hc.camera && window.__hcApp.camera.setFollowing(true));
    return `${own.type}: right click move, left click select, left click again move (to ${m3.did.x.toFixed(1)}, ${m3.did.z.toFixed(1)})`;
  });
  await check(`${tag}: edge pan moves the camera at least 5 tiles in 1 s, also after the pointer leaves past the edge`, async () => {
    await page.mouse.move(S.width - 10, S.height / 2); await frame();
    const c0 = await cam();
    await step(30);
    const c1 = await cam();
    const a = c1[0] - c0[0];
    // the pointer leaves the canvas at the edge: the pan goes on from the last spot
    await page.mouse.move(S.width - 1, S.height / 2 + 40); await frame();
    await page.evaluate(() => document.querySelector('canvas').dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse', bubbles: false })));
    await step(30);
    const c2 = await cam();
    const b = c2[0] - c1[0];
    assert(a >= 5, `edge pan ${a.toFixed(2)} tiles in 1 s`);
    assert(b >= 5, `after leaving: ${b.toFixed(2)} tiles in 1 s`);
    return `${a.toFixed(1)} tiles in 1 s at the edge, ${b.toFixed(1)} after the pointer left`;
  });
  await check(`${tag}: Space centres the camera on the hero and the follow comes back`, async () => {
    await page.mouse.move(S.width / 2, S.height / 2); await frame();
    await step(1);
    const h = await hero(), c0 = await cam();
    assert(Math.hypot(c0[0] - h.x, c0[1] - h.z) > 3, 'camera was not away from the hero');
    await page.keyboard.down('Space'); await frame(); await step(1);
    await page.keyboard.up('Space'); await frame();
    await step(30);
    const h1 = await hero(), c1 = await cam();
    const off = Math.hypot(c1[0] - h1.x, c1[1] - h1.z);
    assert(off <= 1, `camera ${off.toFixed(2)} tiles from the hero after Space`);
    // the hero walks; the camera stays on it
    const [x, y] = await page.evaluate(([a, b]) => window.__hc.toCss(a, b), [h1.x + 3, h1.z]);
    await page.mouse.click(x, y); await frame(); await step(45);
    const h2 = await hero(), c2 = await cam();
    const off2 = Math.hypot(c2[0] - h2.x, c2[1] - h2.z);
    assert(off2 <= 0.5, `follow: camera ${off2.toFixed(2)} tiles off after a walk`);
    return `camera ${off.toFixed(2)} tiles off after Space, ${off2.toFixed(2)} after a walk`;
  });
  await check(`${tag}: middle drag pans 1:1; the wheel zooms`, async () => {
    const i0 = await info();
    const c0 = await cam();
    // the ground point under the screen centre, before the drag
    const g = [c0[0], c0[1]];
    const p0 = await page.evaluate(([a, b]) => window.__hc.toCss(a, b), g);
    await page.mouse.move(p0[0], p0[1]); await frame();
    await page.mouse.down({ button: 'middle' }); await frame();
    await page.mouse.move(p0[0] - 120, p0[1] - 60, { steps: 4 }); await frame();
    await page.mouse.up({ button: 'middle' }); await frame();
    await step(1);
    const p1 = await page.evaluate(([a, b]) => window.__hc.toCss(a, b), g);
    const moved = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), want = Math.hypot(120, 60);
    const miss = Math.hypot(p1[0] - (p0[0] - 120), p1[1] - (p0[1] - 60));
    assert(miss <= 0.2 * want, `the grabbed point moved ${moved.toFixed(0)} css px, want ${want.toFixed(0)} (miss ${miss.toFixed(0)})`);
    const got = moved;
    const z0 = i0.zoom;
    await page.mouse.wheel(0, 120); await frame(); await step(1);
    const z1 = (await info()).zoom;
    assert(z1 !== z0, `zoom ${z0} -> ${z1}`);
    await page.mouse.wheel(0, -120); await frame(); await step(1);
    return `drag: the grabbed point moved ${got.toFixed(0)} css px of ${want.toFixed(0)}; wheel zoom ${z0} -> ${z1}`;
  });
  await check(`${tag}: no page errors`, async () => { assert(!errors.length, errors.slice(0, 3).join(' | ')); });
  await ctx.close();
}

async function main() {
  const { chromium } = require('playwright');
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ args: ARGS });
  for (const S of SIZES) await run(browser, S);
  await browser.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
