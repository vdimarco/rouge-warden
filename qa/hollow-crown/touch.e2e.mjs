// Touch control checks for Hollow Crown (package G5) in headless Chromium with SwiftShader.
// Run (site served on 8765): node qa/hollow-crown/touch.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765).
// On the G5 preview page (game/ui/preview.html?test&screen=match), phones at 390x844 and 844x390
// (DPR 2, touch), with synthetic touches sent through the DevTools protocol (real touch events, so
// the browser makes the pointer events the game reads):
//  - the move stick: a thumb down in the left half and dragged right gives move orders to the right;
//    lifting it gives a stop;
//  - attack: a tap gives an attack order (auto target);
//  - drag to aim: Q held and dragged up shows the aim (and the cancel zone) and casts up on release;
//    a quick tap casts with auto target;
//  - cancel: W dragged onto the cancel zone cancels, with no cast;
//  - the stick and an aim at once (two thumbs);
//  - the shop and pause buttons open the shop and the pause screen;
//  - every touch control, and every button of the menu screens, is at least 44 css px on its
//    shorter side.
// Then in a live match of game/main.js (CR-game R1 13): stick, attack and drag-to-aim give move,
// attack and cast commands, and the drawn touch controls are at least 44 css px.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const SIZES = [
  { name: '390x844', width: 390, height: 844 },
  { name: '844x390', width: 844, height: 390 },
];
const MIN = 44;

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2];
const short = (r) => Math.min(r.w, r.h);

async function main() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ARGS });
  for (const S of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(SITE + '/hollow-crown/game/ui/preview.html?test&screen=match');
    await page.waitForFunction(() => window.__hc && window.__hc.flowLog, null, { timeout: 60000 });
    const cdp = await ctx.newCDPSession(page);
    const fingers = new Map(); // id -> [x, y]
    const pts = () => [...fingers].map(([id, [x, y]]) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 }));
    // The browser sends pointer moves with the next animation frame, so each touch waits for one.
    const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
    const send = async (type) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts() }); await frame(); };
    const down = async (id, x, y) => { fingers.set(id, [x, y]); await send('touchStart'); };
    const move = async (id, x, y) => { fingers.set(id, [x, y]); await send('touchMove'); };
    const up = async (id) => { fingers.delete(id); await send('touchEnd'); };
    const step = (n = 1) => page.evaluate((k) => window.__hc.step(k), n);
    const cmds = () => page.evaluate(() => window.__hc.commands());
    const clear = () => page.evaluate(() => window.__hc.clearCommands());
    await step(2);
    const tl = await page.evaluate(() => window.__hc.touch().layout);
    const ab = (slot) => tl.abilities.find((a) => a.slot === slot);

    await check(`${S.name}: every touch control at least ${MIN} css px`, async () => {
      const list = [tl.attack, ...tl.abilities, ...tl.items, ...tl.buttons, tl.minimap, tl.cancel, tl.stickZone];
      const small = list.filter((r) => short(r) < MIN);
      assert(!small.length, small.map((r) => `${r.id} ${r.w}x${r.h}`).join('; '));
      // as drawn: the panels are rounded outward, never smaller than the hit rects
      const drawn = (await page.evaluate(() => window.__hc.ui())).filter((w) => w.id && /^touch:[^:]+$/.test(w.id) && w.kind === 'panel');
      const smallDrawn = drawn.filter((w) => short(w.css) < MIN - 1e-6);
      assert(drawn.length >= 14 && !smallDrawn.length, `${drawn.length} drawn; small: ` + smallDrawn.map((w) => `${w.id} ${w.css.w}x${w.css.h}`).join('; '));
      return `${list.length} controls; smallest ${Math.min(...list.map(short))} css px (attack ${tl.attack.w}, Q ${ab('Q').w}, items ${tl.items[0].w}, buttons ${tl.buttons[0].w}, cancel ${tl.cancel.w}x${tl.cancel.h})`;
    });

    await check(`${S.name}: move stick moves and stops`, async () => {
      await clear();
      const z = tl.stickZone, x = z.x + Math.min(80, z.w / 2), y = z.y + z.h / 2;
      await down(1, x, y); await step(1);
      await move(1, x + 30, y); await move(1, x + 60, y); await step(2);
      const st = await page.evaluate(() => window.__hc.touch().stick);
      assert(st && Math.abs(st.x - st.x0 - 60) < 1, 'stick ' + JSON.stringify(st));
      const knob = (await page.evaluate(() => window.__hc.ui())).find((w) => w.id === 'touch:knob');
      await up(1); await step(1);
      const c = await cmds(), mv = c.filter((k) => k.type === 'move');
      assert(mv.length >= 2, 'move orders ' + mv.length);
      assert(mv.every((k) => k.dir[0] > 0.99), 'move dir ' + JSON.stringify(mv[0].dir));
      assert(c.some((k) => k.type === 'stop'), 'no stop after the thumb lifts');
      assert(knob, 'stick knob not drawn');
      const [kx, ky] = mid(knob.css);
      assert(Math.abs(kx - x - tl.stickRadius) <= 2 && Math.abs(ky - y) <= 2, 'stick knob escaped its ring');
      return `${mv.length} move orders dir ${mv[0].dir.map((v) => v.toFixed(2))}, then stop`;
    });

    await check(`${S.name}: attack button`, async () => {
      await clear();
      const [x, y] = mid(tl.attack);
      await down(2, x, y); await step(1); await up(2); await step(1);
      const c = await cmds();
      assert(c.some((k) => k.type === 'attack' && k.auto), 'commands ' + JSON.stringify(c));
      return 'attack (auto target)';
    });

    await check(`${S.name}: drag to aim casts where it points; a tap casts with auto target`, async () => {
      await clear();
      const [x, y] = mid(ab('Q'));
      await down(3, x, y); await step(1);
      await move(3, x, y - 30); await move(3, x - 1, y - 60); await step(1);
      const aim = await page.evaluate(() => window.__hc.touch().aiming);
      const ws = await page.evaluate(() => window.__hc.ui());
      assert(aim && aim.slot === 'Q' && aim.dir && aim.dir[1] < -0.9, 'aiming ' + JSON.stringify(aim));
      assert(ws.some((w) => w.id === 'touch:cancel'), 'cancel zone not shown while aiming');
      await up(3); await step(1);
      let c = await cmds();
      const cast = c.find((k) => k.type === 'cast' && k.slot === 'Q');
      assert(c.some((k) => k.type === 'aim' && k.state === 'move'), 'no aim preview');
      assert(cast && cast.dir && cast.dir[1] < -0.9 && !cast.auto, 'cast ' + JSON.stringify(cast));
      await clear();
      const [ex, ey] = mid(ab('E'));
      await down(4, ex, ey); await step(1); await up(4); await step(1);
      c = await cmds();
      const tap = c.find((k) => k.type === 'cast' && k.slot === 'E');
      assert(tap && tap.auto, 'tap cast ' + JSON.stringify(c));
      const gone = !(await page.evaluate(() => window.__hc.ui())).some((w) => w.id === 'touch:cancel');
      assert(gone, 'cancel zone still shown');
      return `Q cast dir ${cast.dir.map((v) => v.toFixed(2))} power ${cast.power.toFixed(2)}; E tap auto`;
    });

    await check(`${S.name}: dragging onto cancel cancels`, async () => {
      await clear();
      const [x, y] = mid(ab('W'));
      const [cx, cy] = mid(tl.cancel);
      await down(5, x, y); await step(1);
      await move(5, (x + cx) / 2, (y + cy) / 2); await move(5, cx, cy); await step(1);
      const aim = await page.evaluate(() => window.__hc.touch().aiming);
      assert(aim && aim.cancel, 'aim.cancel ' + JSON.stringify(aim));
      await up(5); await step(1);
      const c = await cmds();
      assert(c.some((k) => k.type === 'cancel' && k.slot === 'W'), 'no cancel command');
      assert(!c.some((k) => k.type === 'cast'), 'cast sent after cancel');
      return 'W cancelled, no cast';
    });

    await check(`${S.name}: stick and aim with two thumbs`, async () => {
      await clear();
      const z = tl.stickZone, sx = z.x + Math.min(80, z.w / 2), sy = z.y + z.h / 2;
      const [rx, ry] = mid(ab('R'));
      await down(6, sx, sy); await step(1);
      await move(6, sx, sy - 50); await step(1);
      await down(7, rx, ry); await step(1);
      await move(7, rx - 60, ry); await step(1);
      const c1 = await cmds();
      await up(7); await step(1); await up(6); await step(1);
      const c = await cmds();
      assert(c1.some((k) => k.type === 'move' && k.dir[1] < -0.9), 'no upward move while aiming');
      assert(c1.some((k) => k.type === 'aim' && k.slot === 'R' && k.dir && k.dir[0] < -0.9), 'no aim left');
      assert(c.some((k) => k.type === 'cast' && k.slot === 'R'), 'no R cast');
      assert(c.some((k) => k.type === 'stop'), 'no stop');
      return 'move up and aim left together';
    });

    await check(`${S.name}: shop and pause buttons`, async () => {
      const b = (id) => tl.buttons.find((x) => x.id === id);
      let [x, y] = mid(b('shop'));
      await down(8, x, y); await step(1); await up(8); await step(2);
      let s = await page.evaluate(() => window.__hc.state());
      assert(s.overlay === 'shop', 'overlay ' + s.overlay);
      const close = (await page.evaluate(() => window.__hc.ui())).find((w) => w.id === 'shop:close');
      assert(close && short(close.css) >= MIN, 'shop close ' + JSON.stringify(close && close.css));
      [x, y] = mid(close.css);
      await down(9, x, y); await step(1); await up(9); await step(2);
      s = await page.evaluate(() => window.__hc.state());
      assert(s.overlay === null, 'shop still open');
      [x, y] = mid(b('pause'));
      await down(10, x, y); await step(1); await up(10); await step(2);
      s = await page.evaluate(() => window.__hc.state());
      assert(s.screen === 'pause', 'screen ' + s.screen);
      return 'shop opened and closed by touch; pause opened';
    });

    await check(`${S.name}: menu screen buttons at least ${MIN} css px`, async () => {
      const small = [];
      let n = 0;
      for (const id of ['title', 'side', 'pick', 'pause', 'settings', 'howto', 'result']) {
        const ws = await page.evaluate((sid) => { window.__hc.go(sid, {}); window.__hc.step(1); return window.__hc.ui(); }, id);
        for (const w of ws) {
          if (!w.id || !(w.kind === 'button' || /:menu:\d+$/.test(w.id))) continue;
          n++;
          if (short(w.css) < MIN - 1e-6) small.push(`${w.id} ${w.css.w.toFixed(1)}x${w.css.h.toFixed(1)}`);
        }
      }
      assert(n > 20 && !small.length, `${n} buttons; small: ${small.slice(0, 6).join('; ')}`);
      return `${n} buttons and menu rows`;
    });
    await check(`${S.name}: no page errors`, async () => { assert(!errors.length, errors.slice(0, 3).join(' | ')); });
    await ctx.close();
  }
  if (process.env.LIVE !== '0') await liveMatch(browser);
  await browser.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
async function liveMatch(browser) {
  for (const S of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(SITE + '/hollow-crown/?test&seed=1&quality=low');
    await page.waitForFunction(() => window.__hc && window.__hc.ready, null, { timeout: 120000 });
    await page.evaluate(() => window.__hc.ready);
    await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', seed: 1 }));
    await page.evaluate(() => { window.__hc.step(30); window.__hc.render(); });
    const cdp = await ctx.newCDPSession(page);
    const fingers = new Map();
    const pts = () => [...fingers].map(([id, [x, y]]) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 }));
    const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
    const send = async (type) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts() }); await frame(); };
    const tick = () => page.evaluate(() => { window.__hc.step(1); window.__hc.render(); });
    const down = async (id, x, y) => { fingers.set(id, [x, y]); await send('touchStart'); await tick(); };
    const move = async (id, x, y) => { fingers.set(id, [x, y]); await send('touchMove'); await tick(); };
    const up = async (id) => { fingers.delete(id); await send('touchEnd'); await tick(); };
    const since = async (n) => (await page.evaluate(() => window.__hc.commands())).slice(n);
    const count = async () => (await page.evaluate(() => window.__hc.commands())).length;
    const w = await page.evaluate(() => window.__hc.ui());
    const panelOf = (id) => w.find((x) => x.id === id && x.kind === 'panel');
    await check(`live match ${S.name}: stick, attack and drag-to-aim give orders; controls at least ${MIN} css px`, async () => {
      const controls = w.filter((x) => /^touch:[^:]+$/.test(x.id || '') && x.kind === 'panel');
      const small = controls.filter((x) => short(x.css) < MIN - 1e-6);
      assert(controls.length >= 14 && !small.length, `${controls.length} controls; small ` + small.map((x) => x.id).join(','));
      let n = await count();
      const sx = S.width * 0.2, sy = S.height * 0.75;
      await down(1, sx, sy); await move(1, sx + 30, sy); await move(1, sx + 60, sy); await tick();
      await up(1);
      const moves = (await since(n)).filter((c) => (c.command || c).type === 'move' || (c.command || c).type === 'stop');
      assert(moves.length, 'no move or stop from the stick');
      n = await count();
      const [ax, ay] = mid(panelOf('touch:attack').css);
      await down(2, ax, ay); await up(2);
      const atk = (await since(n)).filter((c) => /attack/.test((c.command || c).type));
      assert(atk.length, 'no attack from the attack button');
      n = await count();
      const [qx, qy] = mid(panelOf('touch:Q').css);
      // A fresh match starts with a point and no spells. Tapping the marked
      // skill learns it. The next gesture can actually cast it.
      await down(3, qx, qy); await up(3);
      const learned = (await since(n)).map((c) => c.command || c);
      assert(learned.some((c) => c.type === 'levelUp' && c.slot === 'Q') && !learned.some((c) => c.type === 'cast'), 'first tap must only learn Q');
      n = await count();
      await down(3, qx, qy); await move(3, qx - 20, qy - 30); await move(3, qx - 40, qy - 60); await up(3);
      const casts = (await since(n)).filter((c) => (c.command || c).type === 'cast');
      assert(casts.length, 'no cast from drag-to-aim Q');
      assert(!errors.length, errors.slice(0, 2).join(' | '));
      return `${controls.length} controls; ${moves.length} move/stop, ${atk.length} attack, ${casts.length} cast commands`;
    });
    await ctx.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
