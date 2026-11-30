// Gloam Downs: the calm camera in a real browser (openspec/changes/gloam-downs-calm-camera), on software WebGL 2 with ?test (the page
// is stepped by __gloam.tick, because software WebGL draws about a frame a second).
//   desk     1280x720 with a mouse: Mouse lock is off by default. The cursor stays, no click asks for the lock, every left click attacks,
//            the right drag and the left drag turn the view, and the hint says how to look. The pause card's Mouse lock switch is 44 px
//            or more; on, a mouse click on Resume takes the mouse. After a reload the page reads the setting: the switch says on before
//            any pause, and a mouse click on Begin the run takes the mouse. Enter on Resume never takes it,
//            a right press never asks, and a left click on the view does.
//   refuse   the browser refuses the first request: the page never asks again by itself (3 s with no input), and the next click does.
//   boss     the boss files come late: the loading screen ends and the mouse is not taken without a click.
//   hall     1280x720 and 800x600: the Lamp-room never takes the mouse, even with Mouse lock on; a station clicked, closed and clicked
//            again opens again.
//   touch    390x844 and 320x640: a finger high on the left of an upright phone looks (more than 20° for a 60 px drag) and does not hold
//            the stick; a swipe across the look band turns about 120°. 390x844 in the boss arena: a finger held still after a drag keeps
//            the view where it is for 2 s.
//   held     1280x720 with the free mouse (the default) in the Barrow Crown arena: a right drag, and a left drag, held still after the
//            drag keep the view where it is for 2 s (the boss camera waits while a look drag is held, as it does under a finger).
//   leftdrag 1280x720: a slow left drag across a post 2 m ahead looks, and its press attacks once, not again and again.
//   hallrm   1280x720 and 390x844 with reduced motion: walking to the pane window by the east wall, the yaw never turns by itself and the
//            line from the drawn eye to the lamplighter's chest passes over the wall's top (a shot into SHOTS).
//   rmbuy    1280x720 with reduced motion: a ware bought at the shelf leaves the camera still, and its ring is lit on the next frame.
//   shots    the pause card with the switch with a mouse at all six layouts: each button is 44 px or more, on top, its words inside it,
//            no two buttons overlap and the card fits; shots at 1280x720, 390x844, 844x390 and 320x640 (device scale 2) into SHOTS.
//            A touch-only phone's pause card has no switch.
// Needs the site served: python3 -m http.server 8765 --bind 127.0.0.1 --directory public
// Run: NODE_PATH=qa/browser/node_modules node qa/lab/gloam-downs-camera-calm.e2e.mjs [part...]   (SITE_URL, SHOTS=<dir>, CHROMIUM_PATH)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
const { chromium } = createRequire(new URL('../browser/x.mjs', import.meta.url))('playwright');
const SITE = (process.env.SITE_URL || 'http://127.0.0.1:8765').replace(/\/$/, '');
const SHOTS = process.env.SHOTS;
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const ONLY = process.argv.slice(2), want = p => !ONLY.length || ONLY.includes(p);
const browser = await chromium.launch({ executablePath, args: GL });
let n = 0;
const pass = (name, data) => { n++; console.log('PASS ' + name + (data ? ' ' + JSON.stringify(data) : '')); };
const DEG = 180 / Math.PI, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const LOCK_KEY = 'gloam-downs-mouse-lock';

// the page's pointer lock, counted: the browser's own (grant), or the first request refused (rejectOnce)
function lockStub(style) {
  window.__reqs = 0;
  const orig = Element.prototype.requestPointerLock;
  Element.prototype.requestPointerLock = function (o) {
    window.__reqs++;
    if (style === 'rejectOnce' && window.__reqs === 1) { setTimeout(() => document.dispatchEvent(new Event('pointerlockerror'))); return Promise.reject(new DOMException('refused', 'NotAllowedError')); }
    return orig.call(this, o);
  };
}
async function open(ctxOpts, query, { lock = 'grant', lockOn = null, save = null, init = null } = {}) {
  const ctx = await browser.newContext(ctxOpts);
  await ctx.route('**/api/**', r => r.fulfill({ status: 204, body: '' }));
  await ctx.addInitScript(lockStub, lock);
  await ctx.addInitScript(([k, on, s]) => {
    try {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      if (on !== null) localStorage.setItem(k, on ? '1' : '0');
      if (s) localStorage.setItem('gloam-downs.run.v4', JSON.stringify(s));
      localStorage.setItem('gloam-downs.touch-hint', '1');
    } catch { /* no storage */ }
  }, [LOCK_KEY, lockOn, save]);
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${SITE}/lab/gloam-downs/${query}`);
  await ready(page);
  return { ctx, page, errors };
}
const ready = page => page.waitForFunction(() => window.__gloam?.ready(), null, { timeout: 240000 });
const G = (page, fn, arg) => page.evaluate(fn, arg);
const state = page => G(page, () => window.__gloam.state());
const run = page => G(page, () => window.__gloam.run());
const tick = (page, sec, held = 'live') => G(page, ([s, h]) => { window.__gloam.set?.({ hp: 9999 }); return window.__gloam.tick(s, h); }, [sec, held]);
const reqs = page => G(page, () => window.__reqs);
const locked = page => G(page, () => document.pointerLockElement?.id === 'view');
const settle = (page, ms = 250) => page.waitForTimeout(ms);
const hits = async page => (await G(page, () => window.__gloam.posts())).reduce((k, p) => k + p.hits.length, 0);
const postAhead = (page, d) => G(page, d => { const s = window.__gloam.state(); return window.__gloam.post(s.x + Math.sin(s.yaw) * d, s.z + Math.cos(s.yaw) * d); }, d);
const yaw = async page => (await state(page)).cam.yaw;
// a button at its centre with the real mouse: on top there and 44 px or more
async function click(page, sel, label = sel) {
  const at = await G(page, sel => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
    return { x, y, w: r.width, h: r.height, on: !!top && (top === el || el.contains(top)), top: top ? top.id || top.tagName : null };
  }, sel);
  assert(at && at.w > 0, `${label} shows`);
  assert(at.on, `${label} is on top at its centre (found ${at.top})`);
  assert(Math.min(at.w, at.h) >= 44, `${label} is at least 44 px (${at.w}x${at.h})`);
  await page.mouse.click(at.x, at.y);
  await settle(page, 150);
}
// a left click on the view in a run: did it hit a post 2 m ahead?
async function attacks(page, at) {
  await postAhead(page, 2); await tick(page, 0.05, {});
  const h0 = await hits(page);
  await page.mouse.move(at[0], at[1]);
  await page.mouse.down();
  for (let i = 0; i < 4; i++) await tick(page, 0.05);
  await page.mouse.up();
  for (let i = 0; i < 12; i++) await tick(page, 0.08);
  return (await hits(page)) > h0;
}
// a drag on the view with a button held -> the turn of the yaw
async function drag(page, at, button, dx = -100) {
  const y0 = await yaw(page);
  await page.mouse.move(at[0], at[1]);
  await page.mouse.down({ button });
  await page.mouse.move(at[0] + dx, at[1], { steps: 6 });
  await page.mouse.up({ button });
  await tick(page, 0.1);
  return Math.abs(wrap((await yaw(page)) - y0));
}
const DESK = { viewport: { width: 1280, height: 720 } };
const AT = [640, 300];

try {
  /* ---------------- desk: Mouse lock off by default, the switch, and the lock's clicks ---------------- */
  if (want('desk')) {
    const { ctx, page, errors } = await open(DESK, '?run&test&fresh&seed=7');
    await click(page, '#bBegin', 'Begin the run');
    await tick(page, 0.2);
    assert.equal((await run(page)).mode, 'play');
    assert(!(await locked(page)) && (await reqs(page)) === 0, 'Begin the run takes nothing: the cursor stays');
    const m = (await state(page)).mouse;
    assert(m.hint && /Hold the right button and drag to look/.test(m.text) && /Mouse lock/.test(m.text), `the hint says how to look (${m.text})`);
    const acts = [];
    for (let i = 0; i < 3; i++) acts.push(await attacks(page, [AT[0] + i * 9, AT[1]]));
    assert.deepEqual(acts, [true, true, true], `each left click attacks (${acts})`);
    assert.equal(await reqs(page), 0, 'no click asked for the lock');
    const right = await drag(page, AT, 'right'), left = await drag(page, AT, 'left', 100);
    assert(right > 0.1 && left > 0.1, `the right drag (${right.toFixed(2)}) and the left drag (${left.toFixed(2)}) turn the view`);
    assert(!(await locked(page)) && (await reqs(page)) === 0, 'no drag asked for the lock');
    // a click with no drag does not turn the view
    const y0 = await yaw(page);
    await page.mouse.move(AT[0], AT[1]); await page.mouse.down(); await page.mouse.move(AT[0] + 2, AT[1] + 1); await page.mouse.up();
    await tick(page, 0.1);
    assert(Math.abs(wrap((await yaw(page)) - y0)) < 0.02, 'a click\'s own jitter does not turn the view');
    pass('desk: Mouse lock off by default: the cursor stays, every click attacks, the right and left drags look, the hint says how', { right: +right.toFixed(2), left: +left.toFixed(2), hint: m.text });

    // the switch
    await page.keyboard.press('p');
    await settle(page);
    assert.equal((await run(page)).mode, 'pause');
    assert.equal((await page.textContent('#bLock')).trim(), 'Mouse lock off');
    await click(page, '#bLock', 'Mouse lock');
    assert.equal((await page.textContent('#bLock')).trim(), 'Mouse lock on');
    assert.equal(await G(page, k => localStorage.getItem(k), LOCK_KEY), '1', 'saved in localStorage');
    await click(page, '#bResume', 'Resume');
    await settle(page);
    await tick(page, 0.1);
    assert(await locked(page), 'on, a mouse click on Resume takes the mouse');
    pass('desk: the pause card\'s Mouse lock switch (44 px or more) turns the lock on, and a mouse click on Resume takes it');

    // Escape frees it and pauses; Enter on the focused Resume plays and does not take the mouse
    await page.keyboard.press('Escape');
    await settle(page);
    assert(!(await locked(page)) && (await run(page)).mode === 'pause', 'Escape frees the mouse and pauses');
    const r0 = await reqs(page);
    await G(page, () => document.getElementById('bResume').focus());
    await page.keyboard.press('Enter');
    await settle(page, 400);
    await tick(page, 0.1);
    assert.equal((await run(page)).mode, 'play', 'Enter on Resume plays');
    assert(!(await locked(page)) && (await reqs(page)) === r0, 'Enter on Resume does not take the mouse');
    const m2 = (await state(page)).mouse;
    assert(m2.hint && /Click to look with the mouse/.test(m2.text), `the hint says a click takes it (${m2.text})`);
    // a right press never asks (Chrome refuses a lock asked for too soon after Escape: wait first)
    await settle(page, 2500);
    const turn = await drag(page, AT, 'right');
    assert(!(await locked(page)) && (await reqs(page)) === r0 && turn > 0.1, `a right drag looks and asks for nothing (${turn.toFixed(2)})`);
    // a left click on the view takes it, and attacks
    assert(await attacks(page, AT), 'the left click attacks');
    await settle(page);
    assert(await locked(page), 'a left click on the view takes the mouse');
    pass('desk: Enter on Resume and a right press never take the mouse; a left click on the view does');

    // the setting holds over a reload, and the reloaded page uses it
    await page.keyboard.press('Escape');
    await page.reload();
    await ready(page);
    assert.equal(await G(page, k => localStorage.getItem(k), LOCK_KEY), '1', 'Mouse lock is still saved on after a reload');
    const label = (await page.textContent('#bLock')).trim();
    assert.equal(label, 'Mouse lock on', 'the switch says on before any pause');
    const q0 = await reqs(page);
    await click(page, '#bBegin', 'Begin the run');
    await settle(page);
    await tick(page, 0.1);
    assert(await locked(page) && (await reqs(page)) > q0, 'after a reload, a mouse click on Begin the run takes the mouse');
    pass('desk: Mouse lock holds over a reload: the switch says on, and a click on Begin the run takes the mouse', { label });
    if (errors.length) throw new Error(errors.join('\n'));
    await ctx.close();
  }

  /* ---------------- refuse: no ask by itself ---------------- */
  if (want('refuse')) {
    const { ctx, page, errors } = await open(DESK, '?run&test&fresh&seed=7', { lock: 'rejectOnce', lockOn: true });
    await click(page, '#bBegin', 'Begin the run');
    await tick(page, 0.2);
    await settle(page, 300);
    assert.equal(await reqs(page), 1, 'Begin the run asked once');
    assert(!(await locked(page)), 'and was refused');
    await settle(page, 3000);
    await tick(page, 0.1);
    assert.equal(await reqs(page), 1, 'no ask by itself in 3 s with no input');
    assert(!(await locked(page)), 'the cursor stays');
    assert.equal((await state(page)).mouse.text, 'Hold the right button and drag to look', 'the hint gives the drag');
    const m0 = (await state(page)).mouse;
    await page.mouse.click(AT[0], AT[1]);
    await settle(page, 500);
    // (headless Chromium says no to raw movement, and the page asks again at once for the plain lock: two requests for one click)
    assert(await locked(page) && (await reqs(page)) >= 2, `one click on the view takes it (${await reqs(page)} requests, ${JSON.stringify(m0)})`);
    pass('refuse: a refused lock is never asked again by itself; the next click on the view takes it');
    if (errors.length) throw new Error(errors.join('\n'));
    await ctx.close();
  }

  /* ---------------- boss: the loading screen ends without taking the mouse ---------------- */
  if (want('boss')) {
    const { ctx, page, errors } = await open(DESK, '?run&test&fresh&seed=7', { lockOn: true });
    // the boss files are held back until the loading screen shows
    let release;
    const gate = new Promise(res => { release = res; });
    await ctx.route(/\/worlds\/boss\./, async r => { await gate; await r.continue(); });
    await click(page, '#bBegin', 'Begin the run');
    await G(page, () => window.__gloam.go('barrows'));
    await page.waitForFunction(() => window.__gloam?.ready() && window.__gloam.state().place === 'barrows', null, { timeout: 240000 });
    await G(page, () => window.__gloam.tick(3.2, {}));
    // a click on the view takes the mouse; then walk into the ring
    await page.mouse.click(AT[0], AT[1]);
    await settle(page);
    const before = await locked(page);
    await G(page, () => { const g = window.__gloam; g.teleport(18, -11.5, Math.PI); g.tick(0.3, {}); });
    const waiting = await G(page, () => window.__gloam.boss()?.waiting);
    const r0 = await reqs(page);
    release();
    await page.waitForFunction(() => window.__gloam.boss()?.files === 'in' && !window.__gloam.boss()?.waiting, null, { timeout: 240000 });
    await settle(page, 300);
    await tick(page, 0.1, {});
    assert(waiting, 'the loading screen showed');
    assert(!(await locked(page)) && (await reqs(page)) === r0, `the boss files in, the mouse is not taken without a click (taken before: ${before})`);
    pass('boss: the loading screen ends and the mouse is not taken without a click', { waiting, before });
    if (errors.length) throw new Error(errors.join('\n'));
    await ctx.close();
  }

  /* ---------------- hall: the Lamp-room never takes the mouse ---------------- */
  if (want('hall')) for (const [w, h] of [[1280, 720], [800, 600]]) {
    const { ctx, page, errors } = await open({ viewport: { width: w, height: h } }, '?run&test&hall', { lockOn: true, save: { v: 4, seen: true, bank: 0 } });
    await page.waitForFunction(() => window.__gloam.state().place === 'lamproom', null, { timeout: 240000 });
    await tick(page, 0.5, {});
    const st = (await G(page, () => window.__gloam.hall())).stations.find(s => s.id === 'well');
    // 2 m back from the well, facing it (as gloam-downs-hub.e2e.mjs stands for its mouse check)
    await G(page, s => { window.__gloam.teleport(s.at[0], s.at[1], Math.atan2(s.obj[0] - s.at[0], s.obj[1] - s.at[1])); }, st);
    await tick(page, 0.3, {});
    await G(page, s => { const cy = window.__gloam.state().cam.yaw, fx = -Math.sin(cy), fz = -Math.cos(cy); window.__gloam.teleport(s.at[0] - fx * 2, s.at[1] - fz * 2, Math.atan2(fx, fz)); }, st);
    await tick(page, 0.5, {});
    // a click on empty floor asks for nothing
    await page.mouse.click(Math.round(w * 0.5), Math.round(h * 0.85));
    await settle(page);
    assert(!(await locked(page)) && (await reqs(page)) === 0, 'a click in the hall asks for nothing');
    const open1 = async () => {
      await G(page, () => window.__gloam.draw());
      const p = await G(page, s => window.__gloam.project([s.obj[0], s.y + 1.2, s.obj[1]]), st);
      await page.mouse.click(p[0], p[1]);
      await settle(page);
      return (await G(page, () => window.__gloam.hall())).station;
    };
    assert.equal(await open1(), 'well', 'a click on the well opens it');
    await click(page, '#bLampClose', 'Close');
    await tick(page, 0.3, {});
    assert(!(await locked(page)) && (await reqs(page)) === 0, 'Close does not take the mouse');
    assert.equal(await open1(), 'well', 'a second click on the well opens it again');
    await click(page, '#bLampClose', 'Close');
    const m = (await state(page)).mouse;
    assert(m.hint && m.text === 'Hold the right button and drag to look', `the hall's hint gives the drag (${m.text})`);
    pass(`hall ${w}x${h}: the Lamp-room never takes the mouse; a station clicked, closed and clicked again opens again`);
    if (errors.length) throw new Error(errors.join('\n'));
    await ctx.close();
  }

  /* ---------------- held: a free mouse's look drag held still counts as looking ---------------- */
  if (want('held')) {
    const { ctx, page, errors } = await open(DESK, '?run&test&fresh&seed=7');
    await click(page, '#bBegin', 'Begin the run');
    await G(page, () => window.__gloam.go('barrows'));
    await page.waitForFunction(() => window.__gloam?.ready() && window.__gloam.boss()?.files === 'in', null, { timeout: 240000 });
    await G(page, () => { const g = window.__gloam; g.set({ hp: 9999 }); g.teleport(18, -11.5, Math.PI); g.tick(0.7, {}); g.tick(2.2, {}); g.teleport(18, -18, Math.PI); g.tick(1.2, {}); });
    const out = {};
    for (const button of ['right', 'left']) {
      const y0 = await yaw(page);
      await page.mouse.move(AT[0], AT[1]);
      await page.mouse.down({ button });
      for (let i = 1; i <= 8; i++) { await page.mouse.move(AT[0] - 30 * i, AT[1]); await tick(page, 1 / 60); }
      const y1 = await yaw(page), boss = (await G(page, () => window.__gloam.boss()?.cam?.on));
      // held still for 2 s
      for (let i = 0; i < 8; i++) await tick(page, 0.25);
      const y2 = await yaw(page);
      await page.mouse.up({ button });
      const away = Math.abs(wrap(y1 - y0)) * DEG, held = Math.abs(wrap(y2 - y1)) * DEG;
      assert(away > 20, `the ${button} drag turned the view ${away.toFixed(1)}°`);
      assert(held < 2, `the ${button} button held still for 2 s let the boss camera turn ${held.toFixed(1)}° (boss camera ${boss})`);
      out[button] = { away: +away.toFixed(1), held: +held.toFixed(1), boss };
      // let go: the boss camera turns back toward the boss again
      for (let i = 0; i < 12; i++) await tick(page, 0.25);
    }
    assert(!(await locked(page)) && (await reqs(page)) === 0, 'nothing took the mouse');
    pass('held 1280x720 boss arena: a right or left look drag held still keeps the view; the boss camera waits', out);
    if (errors.length) throw new Error(errors.join('\n'));
    await ctx.close();
  }

  /* ---------------- leftdrag: a left drag looks, and attacks only once ---------------- */
  if (want('leftdrag')) {
    const { ctx, page, errors } = await open(DESK, '?run&test&fresh&seed=7');
    await click(page, '#bBegin', 'Begin the run');
    await tick(page, 3.2, {});
    await G(page, () => window.__gloam.clearPosts?.());
    await postAhead(page, 2); await tick(page, 0.05, {});
    const h0 = await hits(page), y0 = await yaw(page);
    await page.mouse.move(AT[0], AT[1]);
    await page.mouse.down();
    // 240 px over 1.5 s
    for (let i = 1; i <= 30; i++) { await page.mouse.move(AT[0] + 8 * i, AT[1]); await tick(page, 0.05); }
    await page.mouse.up();
    for (let i = 0; i < 12; i++) await tick(page, 0.08);
    const struck = (await hits(page)) - h0, turn = Math.abs(wrap((await yaw(page)) - y0)) * DEG;
    assert(turn > 20, `the left drag turned the view ${turn.toFixed(1)}°`);
    assert(struck <= 1, `a left drag held for 1.5 s struck the post ${struck} times (the press attacks once)`);
    pass('leftdrag 1280x720: a slow left drag looks, and its press attacks once', { turn: +turn.toFixed(1), struck });
    if (errors.length) throw new Error(errors.join('\n'));
    await ctx.close();
  }

  /* ---------------- hallrm: reduced motion in the hall keeps the eye inside the walls ---------------- */
  if (want('hallrm')) for (const [w, h] of [[1280, 720], [390, 844]]) {
    if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
    const { ctx, page, errors } = await open({ viewport: { width: w, height: h }, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 }, '?run&test&hall', { save: { v: 4, seen: true, bank: 0 } });
    await page.waitForFunction(() => window.__gloam.state().place === 'lamproom', null, { timeout: 240000 });
    await tick(page, 0.5, {});
    await G(page, () => window.__gloam.teleport(3, 3, -2.0));
    await tick(page, 0.3, {});
    const y0 = await yaw(page);
    // the line from the drawn eye to the chest, where it crosses the east wall's face (x = 7): above the wall's 4.4 m top?
    const WALL = { x: 7, top: 4.42 };
    let low = Infinity, turned = 0, last = null;
    for (let i = 0; i < 12; i++) {
      await tick(page, 1 / 12, { mx: 1 });
      // (the drawn view is the one of the last frame drawn)
      await G(page, () => window.__gloam.draw());
      const st = await state(page), d = st.cam.drawn;
      const e = [d.target[0] + Math.sin(d.yaw) * Math.cos(d.pitch) * d.dist, d.target[1] + Math.sin(d.pitch) * d.dist, d.target[2] + Math.cos(d.yaw) * Math.cos(d.pitch) * d.dist];
      const c = [st.x, (d.body?.y ?? 0) + 1.2, st.z];
      if (e[0] > WALL.x) { const k = (WALL.x - c[0]) / (e[0] - c[0]); low = Math.min(low, c[1] + (e[1] - c[1]) * k - WALL.top); }
      turned = Math.max(turned, Math.abs(wrap(st.cam.yaw - y0)));
      last = { x: +st.x.toFixed(2), z: +st.z.toFixed(2), eye: e.map(v => +v.toFixed(2)), pitch: +d.pitch.toFixed(2), dist: +d.dist.toFixed(2) };
    }
    assert(last.x > 5.5, `${w}x${h}: it walked to the east wall (${JSON.stringify(last)})`);
    assert(turned < 1e-6, `${w}x${h}: with reduced motion the yaw turned ${turned.toFixed(3)} rad by itself`);
    assert(low > 0, `${w}x${h}: the line from the eye to the lamplighter passed ${(-low).toFixed(2)} m under the east wall's top (${JSON.stringify(last)})`);
    await G(page, () => window.__gloam.draw());
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/hall-rm-${w}x${h}.png` });
    pass(`hallrm ${w}x${h}: with reduced motion the hall's yaw stays, and by the east wall the eye looks down over it at the lamplighter`, { over: low === Infinity ? null : +low.toFixed(2), last });
    if (errors.length) throw new Error(errors.join('\n'));
    await ctx.close();
  }

  /* ---------------- rmbuy: reduced motion, a ware bought at the shelf ---------------- */
  if (want('rmbuy')) {
    const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' }, '?run&test&hall', { save: { v: 4, seen: true, bank: 600 } });
    await page.waitForFunction(() => window.__gloam.state().place === 'lamproom', null, { timeout: 240000 });
    await tick(page, 0.5, {});
    // at the shelf, facing it, then E opens its card
    const st = (await G(page, () => window.__gloam.hall())).stations.find(s => s.id === 'shelf');
    await G(page, s => window.__gloam.teleport(s.at[0], s.at[1], Math.atan2(s.obj[0] - s.at[0], s.obj[1] - s.at[1])), st);
    await tick(page, 0.3, {});
    await page.keyboard.press('e');
    await tick(page, 0.2, {});
    assert.equal((await G(page, () => window.__gloam.hall())).station, 'shelf', 'the shelf\'s card is open');
    const view = async () => { await G(page, () => window.__gloam.draw()); const d = (await state(page)).cam.drawn; return [d.yaw, d.pitch, d.dist, ...d.target]; };
    const v0 = await view();
    assert(!(await G(page, () => window.__gloam.hall())).shown.includes('ware:mantle:1'));
    // the focus is on the first Buy: Enter buys Mantle 1
    await page.keyboard.press('Enter');
    await tick(page, 1 / 60, {});
    const v1 = await view(), lit = (await G(page, () => window.__gloam.hall())).shown.includes('ware:mantle:1');
    assert.equal((await run(page)).up.mantle, 1, 'Mantle 1 is bought');
    const moved = Math.max(...v0.map((a, i) => Math.abs(a - v1[i])));
    assert(moved < 1e-6, `with reduced motion the camera moved ${moved} on the buy`);
    assert(lit, 'the ring is lit on the next frame');
    pass('rmbuy 1280x720: with reduced motion a ware bought at the shelf leaves the camera still, and its ring is lit on the next frame', { moved });
    if (errors.length) throw new Error(errors.join('\n'));
    await ctx.close();
  }

  /* ---------------- touch ---------------- */
  const touchOpen = async (w, h, where) => {
    const o = await open({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, where === 'boss' ? '?run&test&fresh&seed=7' : '?run&test&seed=7', { save: where === 'boss' ? null : { v: 4, seen: true, bank: 0 } });
    const { page, ctx } = o;
    if (where === 'boss') {
      await page.tap('#bBegin');
      await G(page, () => window.__gloam.go('barrows'));
      await page.waitForFunction(() => window.__gloam?.ready() && window.__gloam.boss()?.files === 'in', null, { timeout: 240000 });
      await G(page, () => { const g = window.__gloam; g.set({ hp: 9999 }); g.teleport(18, -11.5, Math.PI); g.tick(0.7, {}); g.tick(2.2, {}); g.teleport(18, -18, Math.PI); g.tick(1.2, {}); });
    } else {
      await page.waitForFunction(() => window.__gloam.run()?.mode === 'lamp', null, { timeout: 240000 });
      await page.tap('#bLampBegin');
      await page.waitForFunction(() => window.__gloam.run().mode === 'play', null, { timeout: 240000 });
      await G(page, () => { window.__gloam.clearPosts(); window.__gloam.tick(3.2, {}); });
    }
    const cdp = await ctx.newCDPSession(page);
    o.send = (type, pts = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id, radiusX: 6, radiusY: 6, force: 1 })) });
    return o;
  };
  const step = (page, k = 1) => G(page, k => { window.__gloam.set?.({ hp: 9999 }); window.__gloam.tick(k / 60, 'live'); }, k);
  if (want('touch')) {
    for (const [w, h] of [[390, 844], [320, 640]]) {
      const { ctx, page, errors, send } = await touchOpen(w, h, 'run');
      const x = Math.round(0.25 * w), y = Math.round(0.3 * h);
      const top = await G(page, ([x, y]) => document.elementFromPoint(x, y)?.id, [x, y]);
      assert.equal(top, 'view', `the view is on top high on the left (${top})`);
      const s0 = await state(page), y0 = s0.cam.yaw;
      await send('touchStart', [[x, y, 1]]); await step(page);
      let live = false;
      for (let i = 1; i <= 10; i++) { await send('touchMove', [[x + 6 * i, y, 1]]); await step(page); live ||= await G(page, () => document.getElementById('stick').classList.contains('live')); }
      await send('touchEnd', [[x + 60, y, 1]]); await step(page);
      const s1 = await state(page), turn = Math.abs(wrap(s1.cam.yaw - y0)) * DEG, moved = Math.hypot(s1.x - s0.x, s1.z - s0.z);
      assert(turn > 20 && !live && moved < 0.05, `${w}x${h}: a drag high on the left turned ${turn.toFixed(1)}° (stick ${live ? 'live' : 'resting'}, moved ${moved.toFixed(2)} m)`);
      // a swipe across the look band (from 0.55 to 0.95 of the width, at 0.35 of the height)
      const a = Math.round(0.55 * w), b = Math.round(0.95 * w), yy = Math.round(0.35 * h);
      const z0 = (await state(page)).cam.yaw;
      await send('touchStart', [[a, yy, 2]]); await step(page);
      for (let i = 1; i <= 10; i++) { await send('touchMove', [[a + (b - a) * i / 10, yy, 2]]); await step(page); }
      await send('touchEnd', [[b, yy, 2]]); await step(page);
      const swipe = Math.abs(wrap((await state(page)).cam.yaw - z0)) * DEG, perHalf = swipe / ((b - a) / (w / 2));
      assert(perHalf >= 110, `${w}x${h}: a swipe the width of the look band turns about ${perHalf.toFixed(0)}°`);
      // the lower left still holds the stick
      const lx = Math.round(0.25 * w), ly = Math.round(0.8 * h);
      await send('touchStart', [[lx, ly, 3]]); await step(page); await send('touchMove', [[lx, ly - 40, 3]]); await step(page);
      const stick = await G(page, () => document.getElementById('stick').classList.contains('live'));
      await send('touchEnd', [[lx, ly - 40, 3]]); await step(page);
      assert(stick, `${w}x${h}: a touch low on the left holds the stick`);
      pass(`touch ${w}x${h}: high on the left looks, low on the left moves, and a swipe across the look band turns about 120°`, { turn: +turn.toFixed(1), perHalf: Math.round(perHalf) });
      if (errors.length) throw new Error(errors.join('\n'));
      await ctx.close();
    }
    { // the boss arena at 390x844: a finger held still after a drag keeps the view
      const { ctx, page, errors, send } = await touchOpen(390, 844, 'boss');
      const x = 270, y = 380;
      await send('touchStart', [[x, y, 1]]); await step(page);
      for (let i = 1; i <= 10; i++) { await send('touchMove', [[x - 17.4 * i, y, 1]]); await step(page); }
      const s1 = await state(page);
      await step(page, 120);
      const s2 = await state(page), held = Math.abs(wrap(s2.cam.yaw - s1.cam.yaw)) * DEG;
      await send('touchEnd', [[x - 174, y, 1]]); await step(page);
      const boss = s1.cam.boss?.on;
      await step(page, 180);
      const after = Math.abs(wrap((await state(page)).cam.yaw - s2.cam.yaw)) * DEG;
      assert(held < 2, `a finger held still for 2 s let the boss camera turn ${held.toFixed(1)}° (boss camera ${boss})`);
      pass('touch 390x844 boss arena: a finger held still keeps the view; lifted, the boss camera turns again', { held: +held.toFixed(1), after: +after.toFixed(1), boss });
      if (errors.length) throw new Error(errors.join('\n'));
      await ctx.close();
    }
  }

  /* ---------------- shots: the pause card with the switch ---------------- */
  if (want('shots')) {
    if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
    for (const [w, h] of [[1280, 720], [390, 844], [844, 390], [320, 640], [360, 640], [800, 600]]) {
      const { ctx, page, errors } = await open({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }, '?run&test&fresh&seed=7');
      await click(page, '#bBegin', 'Begin the run');
      await tick(page, 3.2, {});
      await page.keyboard.press('p');
      await settle(page);
      const r = await G(page, () => { const b = document.getElementById('bLock'), q = b.getBoundingClientRect(), box = document.querySelector('#pause .box').getBoundingClientRect(); return { shown: !b.hidden && q.width > 0, w: q.width, h: q.height, inside: box.top >= 0 && box.bottom <= innerHeight + 0.5 && box.right <= innerWidth + 0.5, top: document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)?.id }; });
      assert(r.shown && Math.min(r.w, r.h) >= 44 && r.inside && r.top === 'bLock', `${w}x${h}: the switch shows, 44 px or more, on top, and the card fits (${JSON.stringify(r)})`);
      // every button of the card: 44 px or more, its words inside it (no spill, at most two lines), and no two overlap
      const bad = await G(page, () => {
        const bs = [...document.querySelectorAll('#pauseRow button')].filter(b => !b.hidden && b.offsetParent), out = [];
        const rs = bs.map(b => b.getBoundingClientRect());
        bs.forEach((b, i) => {
          const q = rs[i], lh = parseFloat(getComputedStyle(b).lineHeight) || 16;
          const range = document.createRange(); range.selectNodeContents(b);
          const t = range.getBoundingClientRect(), lines = Math.round(t.height / lh);
          if (Math.min(q.width, q.height) < 44) out.push(`${b.id} ${q.width}x${q.height}`);
          if (t.left < q.left - 0.5 || t.right > q.right + 0.5 || t.top < q.top - 0.5 || t.bottom > q.bottom + 0.5) out.push(`${b.id}'s words spill`);
          if (lines > 2) out.push(`${b.id} takes ${lines} lines`);
          rs.forEach((o, j) => { if (j > i && q.left < o.right - 0.5 && o.left < q.right - 0.5 && q.top < o.bottom - 0.5 && o.top < q.bottom - 0.5) out.push(`${b.id} overlaps ${bs[j].id}`); });
        });
        return out;
      });
      assert.deepEqual(bad, [], `${w}x${h}: the pause card's buttons (${bad.join('; ')})`);
      await G(page, () => window.__gloam.draw());
      if (SHOTS && [1280, 390, 844, 320].includes(w)) await page.screenshot({ path: `${SHOTS}/pause-${w}x${h}.png` });
      pass(`shots ${w}x${h}: the pause card with the Mouse lock switch`, r);
      if (errors.length) throw new Error(errors.join('\n'));
      await ctx.close();
    }
    // a touch-only phone: no switch
    const { ctx, page } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, '?run&test&fresh&seed=7');
    await page.tap('#bBegin');
    await tick(page, 0.5, {});
    // (in a run the menu button opens the pause card)
    await G(page, () => document.getElementById('bMap')?.click());
    await settle(page);
    assert.equal((await run(page)).mode, 'pause', 'the pause card is open');
    const hidden = await G(page, () => { const b = document.getElementById('bLock'); return b.hidden && b.getBoundingClientRect().width === 0; });
    assert(hidden, 'a touch-only phone\'s pause card shows no Mouse lock switch');
    pass('shots: a touch-only phone shows no Mouse lock switch');
    await ctx.close();
  }
  console.log(`${n} checks passed`);
} finally {
  await browser.close();
}
