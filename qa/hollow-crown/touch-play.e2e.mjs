// Phone controls played by touch (2026-12-14 fix: "make it auto attack and the spells + doesn't show").
// Run (site served): NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/touch-play.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SIZES=390x844,844x390 (default 390x844, 844x390, 360x640,
// 568x320), SHOTS=<dir> keeps a picture per size.
// A live match of game/main.js in headless Chromium (SwiftShader) with hasTouch and isMobile, driven only by
// real touch events through the DevTools protocol (Input.dispatchTouchEvent), never mouse or keyboard. Each size:
//  - the drawn touch controls (with the level-up buttons showing) are at least 44 css px and no two overlap;
//  - the level-up +: shown for each ability with a free point; a tap levels that ability (levelUp, rank 1) and
//    the + goes away with the point; with a new point, a tap on the hero strip levels one (autoLevel);
//  - auto attack: the stick moves the hero and lets go (stop); an enemy creep put in reach is attacked with no
//    attack tap (autoAttack start, the hero's attack order on it, its HP falls) and is marked (the red ring);
//  - the attack button: a tap attack-moves to a creep 5 tiles off and the hero hits it; a hold locks onto the
//    nearest enemy hero;
//  - a spell casts by touch (a tap on Q), and an item is used by touch (item slot 1);
//  - a tap on the minimap moves the camera to a finite map point (before: NaN and an error every frame), and the
//    pause button still opens the menu after it;
//  - with the shop open, a tap on its panel gives no world order;
//  - the recall button starts a recall;
//  - open ground right of and above the old stick zone supports held drags, turns and release without pinging;
//  - no page errors.
// Match start on each device of LAYOUTS (Playwright presets in both orientations, 320x568, 360x640 and their
// landscape; hasTouch, isMobile), with the first-match hint and the shop sign showing: no panel (hint, shop sign,
// HUD block, other control) covers a level-up + or another touch control, and the hint is off the hero's feet.
// Then on a desktop (1280x720 and a short 1100x480 window, mouse, no touch) the idle hero does not attack by
// itself (Auto attack TOUCH follows the input device, not the window size).
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const SIZES = (process.env.SIZES ?? '390x844,844x390,360x640,568x320').split(',').filter(Boolean).map((s) => { const [w, h] = s.split('x').map(Number); return { name: s, width: w, height: h }; });
const SHOTS = process.env.SHOTS || '';
const LAYOUTS = (process.env.LAYOUTS ?? 'iPhone 13,iPhone 13 landscape,iPhone SE,iPhone SE landscape,Pixel 7,Pixel 7 landscape,Galaxy S9+,Galaxy S9+ landscape,320x568,568x320,360x640,640x360').split(',').filter(Boolean);
const MIN = 44;

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2];
const short = (r) => Math.min(r.w, r.h);
const overlap = (a, b) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;
const cmdOf = (c) => c.command || c;

async function open(browser, S, touch = true) {
  const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(SITE + '/hollow-crown/?test&seed=1&quality=low');
  await page.waitForFunction(() => window.__hc && window.__hc.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.__hc.ready);
  await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', seed: 1 }));
  await page.evaluate(() => { window.__hc.step(30); window.__hc.render(); });
  return { ctx, page, errors };
}

// A lane creep kind of the match (mask CREEP, not HERO, NEUTRAL or STRUCTURE).
const KIND = () => {
  const m = window.__hcApp.match;
  const k = m.ctx.kindList.find((k) => k && (k.mask & 8) && !(k.mask & (4 | 16 | 32)));
  return k && k.name;
};

async function play(browser, S) {
  const { ctx, page, errors } = await open(browser, S);
  const cdp = await ctx.newCDPSession(page);
  const fingers = new Map();
  const pts = () => [...fingers].map(([id, [x, y]]) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 }));
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
  const send = async (type) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts() }); await frame(); };
  const tick = (n = 1) => page.evaluate((k) => { window.__hc.step(k); }, n);
  const down = async (id, x, y) => { fingers.set(id, [x, y]); await send('touchStart'); await tick(); };
  const move = async (id, x, y) => { fingers.set(id, [x, y]); await send('touchMove'); await tick(); };
  const up = async (id) => { fingers.delete(id); await send('touchEnd'); await tick(); };
  const tap = async (x, y) => { await down(7, x, y); await up(7); };
  const count = async () => page.evaluate(() => window.__hc.commands().length);
  const since = async (n) => (await page.evaluate(() => window.__hc.commands())).slice(n).map(cmdOf);
  const widgets = () => page.evaluate(() => window.__hc.ui());
  const panel = async (id) => (await widgets()).find((w) => w.id === id && w.kind === 'panel');
  const hero = () => page.evaluate(() => {
    const a = window.__hcApp, m = a.match, w = m.ctx.world, f = w.f, i = w.idx(m.player.id);
    return { id: m.player.id, x: f.x[i], z: f.z[i], order: f.order[i], ordTarget: f.ordTarget[i], atkTarget: f.atkTarget[i], hp: f.hp[i], hpMax: f.hpMax[i], level: m.rules.heroInfo(m.player.id).level };
  });
  const unit = (id) => page.evaluate((id) => { const w = window.__hcApp.match.ctx.world, f = w.f; if (!w.alive(id)) return null; const i = w.idx(id); return { hp: f.hp[i], hpMax: f.hpMax[i], dead: f.dead[i], x: f.x[i], z: f.z[i] }; }, id);
  // an enemy creep `d` tiles from the hero, toward the map centre, kept still; -> sim id
  const spawnCreep = (d) => page.evaluate(([d, src]) => {
    const kind = (0, eval)('(' + src + ')')();
    const a = window.__hcApp, m = a.match, w = m.ctx.world, f = w.f, i = w.idx(m.player.id);
    const dx = 50 - f.x[i], dz = 50 - f.z[i], l = Math.hypot(dx, dz) || 1;
    const id = window.__hc.spawn(kind, 1 - m.player.team, f.x[i] + (dx / l) * d, f.z[i] + (dz / l) * d);
    return id;
  }, [d, KIND.toString()]);
  const tag = S.name;
  const portrait = S.height > S.width;

  // Close the first-match hint and any overlay so taps reach the controls.
  await page.evaluate(() => { const a = window.__hcApp; a.st.overlay = null; a.st.hint = null; });
  await tick(2);

  await check(`${tag}: touch controls at least ${MIN} css px and none overlap (level-up buttons showing)`, async () => {
    const ws = (await widgets()).filter((w) => /^touch:[^:]+$/.test(w.id || '') && w.kind === 'panel' && w.id !== 'touch:knob' && w.id !== 'touch:cancel');
    const small = ws.filter((w) => short(w.css) < MIN - 1e-6);
    const hits = [];
    for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) if (overlap(ws[i].css, ws[j].css)) hits.push(ws[i].id + ' x ' + ws[j].id);
    const levels = ws.filter((w) => /^touch:level[QWER]$/.test(w.id));
    assert(levels.length >= 1, 'no level-up button at level 1 with a free point');
    assert(!small.length, 'small: ' + small.map((w) => `${w.id} ${w.css.w}x${w.css.h}`).join(', '));
    assert(!hits.length, hits.join('; '));
    assert(ws.some((w) => w.id === 'touch:recall'), 'no recall button');
    return `${ws.length} controls, ${levels.length} level-up (${levels.map((w) => w.id.slice(11)).join('')}); smallest ${Math.min(...ws.map((w) => short(w.css))).toFixed(0)} css px`;
  });

  await check(`${tag}: the level-up + levels the ability it is on, and goes with the point`, async () => {
    const lv = await panel('touch:levelQ');
    assert(lv, 'no + for Q');
    const n = await count();
    await tap(...mid(lv.css)); await tick(1);
    const c = (await since(n)).find((k) => k.type === 'levelUp');
    assert(c && c.slot === 'Q' && c.did && c.did.ok && c.did.rank === 1, 'levelUp ' + JSON.stringify(c));
    const left = (await widgets()).filter((w) => /^touch:level[QWER]$/.test(w.id || ''));
    assert(!left.length, 'a + still shows with no point left: ' + left.map((w) => w.id).join(','));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/touch-play-${tag}-levelled.png` });
    return 'Q rank 1 from its +; no + left';
  });

  await check(`${tag}: a tap on the hero strip levels an ability when a point is free`, async () => {
    const r = await page.evaluate(() => window.__hc.level(400));
    await tick(8); // the HUD reads the rules every 6 ticks
    const h = await hero();
    assert(h.level >= 2, 'level ' + JSON.stringify(r));
    assert((await widgets()).some((w) => /^touch:level[QWER]$/.test(w.id || '')), 'no + after the level up');
    const strip = (await widgets()).find((w) => w.id === 'hud:hero');
    assert(strip, 'no hero strip');
    const n = await count();
    await tap(strip.css.x + Math.min(20, strip.css.w / 4), strip.css.y + strip.css.h / 2); await tick(1);
    const c = (await since(n)).find((k) => k.type === 'autoLevel');
    assert(c && c.did && c.did.autoLevel === true, 'autoLevel ' + JSON.stringify(c));
    return `level ${h.level}: the strip tap learned a rank`;
  });

  let creep = -1;
  await check(`${tag}: auto attack: after a stick move the hero attacks a creep in reach with no attack tap`, async () => {
    const tl = await page.evaluate(() => window.__hcApp.st.tl);
    const sz = tl.stickZone, sx = sz.x + Math.min(60, sz.w / 3), sy = sz.y + sz.h * (portrait ? 0.5 : 0.6);
    let n = await count();
    await down(1, sx, sy); await move(1, sx + 20, sy - 10); await move(1, sx + 40, sy - 20); await tick(3); await up(1); await tick(2);
    const mv = await since(n);
    assert(mv.some((k) => k.type === 'move') && mv.some((k) => k.type === 'stop'), 'stick: ' + mv.map((k) => k.type).join(','));
    creep = await spawnCreep(1.4);
    assert(creep >= 0, 'no creep spawned');
    n = await count();
    const before = await unit(creep);
    let ev = null, h = null;
    for (let k = 0; k < 12 && !ev; k++) {
      await tick(5);
      ev = (await page.evaluate(() => window.__hc.events())).filter((e) => e.type === 'autoAttack' && e.state === 'start').pop() || null;
    }
    assert(ev && ev.target === creep, 'no auto attack on the creep: ' + JSON.stringify(ev));
    await tick(30);
    h = await hero();
    const after = await unit(creep);
    const taps = (await since(n)).filter((k) => /attack|tap/.test(k.type));
    assert(!taps.length, 'an attack or tap command was sent: ' + JSON.stringify(taps));
    assert(!after || after.dead || after.hp < before.hp, `creep HP ${before.hp} -> ${after && after.hp}`);
    const ring = await page.evaluate(() => window.__hcApp.st.ringId); // the unit under the red ring
    assert(!after || after.dead || ring === creep, 'target ring on ' + ring + ', not on the creep ' + creep);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/touch-play-${tag}-auto.png` });
    return `creep at 1.4 tiles: auto attack at tick ${ev.tick}; HP ${Math.round(before.hp)} -> ${after ? Math.round(after.hp) : 'dead'}; hero order ${h.order}`;
  });

  await check(`${tag}: a tap on Q casts by touch`, async () => {
    const live = creep >= 0 && await unit(creep);
    if (!live || live.dead) creep = await spawnCreep(1.4);
    await page.evaluate(() => { const a = window.__hcApp, m = a.match, w = m.ctx.world, i = w.idx(m.player.id); w.f.mana[i] = w.f.manaMax[i]; });
    const q = await panel('touch:Q');
    const n = await count();
    await tap(...mid(q.css)); await tick(2);
    const c = (await since(n)).find((k) => k.type === 'cast' && k.slot === 'Q');
    assert(c && c.did && c.did.ok !== false && c.did.type === 'cast', 'cast ' + JSON.stringify(c));
    await tick(20);
    const cast = (await page.evaluate(() => window.__hc.events())).some((e) => e.type === 'command' && e.command && e.command.type === 'cast');
    assert(cast, 'no cast in the log');
    return `Q cast at ${[c.did.x, c.did.z].map((v) => (v == null ? '-' : v.toFixed(1))).join(',')}`;
  });

  await check(`${tag}: an item is used by touch (slot 1)`, async () => {
    await page.evaluate(() => { const a = window.__hcApp, m = a.match, w = m.ctx.world, i = w.idx(m.player.id); w.f.hp[i] = w.f.hpMax[i] * 0.5; });
    const tl = await page.evaluate(() => window.__hcApp.st.tl);
    if (tl.itemsFolded && !tl.itemsOpen) { await tap(...mid(tl.bag)); await tick(1); }
    const it = await panel('touch:item1');
    assert(it, 'item slot 1 not shown');
    const n = await count();
    await tap(...mid(it.css)); await tick(2);
    const c = (await since(n)).find((k) => k.type === 'item');
    assert(c && c.did && c.did.ok !== false, 'item ' + JSON.stringify(c));
    return 'item 1: ' + JSON.stringify(c.did).slice(0, 80);
  });

  await check(`${tag}: the attack button attack-moves to a foe and hits it; a hold locks onto an enemy hero`, async () => {
    if (creep >= 0) await page.evaluate((id) => window.__hc.kill(id), creep);
    await tick(2);
    const far = await spawnCreep(5);
    const before = await unit(far);
    const at = await panel('touch:attack');
    let n = await count();
    await tap(...mid(at.css));
    const c = (await since(n)).find((k) => k.type === 'attack');
    assert(c && c.auto && !c.hero && c.did && c.did.type === 'attackMove', 'attack tap ' + JSON.stringify(c));
    let hit = false;
    for (let k = 0; k < 16 && !hit; k++) { await tick(6); const u = await unit(far); hit = !u || u.dead || u.hp < before.hp; }
    assert(hit, 'the creep 5 tiles off was not hit');
    // an enemy hero 3 tiles off (moved there), then a hold of the button
    const foe = await page.evaluate(() => {
      const a = window.__hcApp, m = a.match, w = m.ctx.world, f = w.f, i = w.idx(m.player.id);
      const e = m.rules.state().heroes.filter(Boolean).find((h) => h.team !== m.player.team && h.alive);
      const j = w.idx(e.id);
      f.x[j] = f.px[j] = f.x[i] + 2.5; f.z[j] = f.pz[j] = f.z[i] + 0.5;
      return e.id;
    });
    n = await count();
    const [ax, ay] = mid(at.css);
    await down(8, ax, ay); await tick(14); await tick(1); await up(8);
    const h = (await since(n)).filter((k) => k.type === 'attack');
    assert(h.length === 1 && h[0].hero && h[0].did && h[0].did.target === foe && h[0].did.lock, 'hold ' + JSON.stringify(h));
    await page.evaluate(() => window.__hc.command({ type: 'stop', src: 'touch' }));
    await tick(2);
    return `tap: attackMove and a hit; hold: locked on enemy hero ${foe}`;
  });

  await check(`${tag}: a minimap tap moves the camera to a map point; pause still opens`, async () => {
    const mm = await panel('touch:minimap') || (await widgets()).find((w) => w.id === 'hud:minimap');
    const tl = await page.evaluate(() => window.__hcApp.st.tl);
    const r = mm ? mm.css : tl.minimap;
    const n = await count();
    await tap(r.x + r.w * 0.7, r.y + r.h * 0.3); await tick(3);
    const c = (await since(n)).find((k) => k.type === 'look');
    const cam = await page.evaluate(() => window.__hc.cameraInfo().target);
    assert(c && c.did === 'camera' && cam.every(Number.isFinite), 'look ' + JSON.stringify(c) + ' camera ' + JSON.stringify(cam));
    const pause = await panel('touch:pause');
    await tap(...mid(pause.css)); await tick(2);
    const scr = await page.evaluate(() => window.__hc.flow().screen);
    assert(scr === 'pause', 'screen after pause: ' + scr);
    await page.evaluate(() => { window.__hcApp.flow.back ? window.__hcApp.flow.back() : window.__hc.goto('match'); });
    await tick(2);
    if ((await page.evaluate(() => window.__hc.flow().screen)) !== 'match') await page.evaluate(() => window.__hc.goto('match'));
    await page.evaluate(() => window.__hc.command({ type: 'center', on: true }));
    await tick(2);
    return `camera at ${cam.map((v) => v.toFixed(1)).join(', ')}`;
  });

  await check(`${tag}: with the shop open, a tap on its panel gives no world order`, async () => {
    const sb = await panel('touch:shop');
    await tap(...mid(sb.css)); await tick(2);
    assert((await page.evaluate(() => window.__hcApp.st.overlay)) === 'shop', 'shop did not open');
    const n = await count();
    const shop = (await widgets()).filter((w) => /^shop/.test(w.id || '') && w.kind === 'panel').sort((a, b) => b.css.w * b.css.h - a.css.w * a.css.h)[0];
    const r = shop ? shop.css : { x: S.width * 0.3, y: S.height * 0.3, w: S.width * 0.4, h: S.height * 0.4 };
    for (const [fx, fy] of [[0.3, 0.5], [0.5, 0.7], [0.7, 0.4]]) { await tap(r.x + r.w * fx, r.y + r.h * fy); }
    await tick(2);
    const leaked = (await since(n)).filter((k) => ['move', 'tap', 'attack', 'attackMove', 'cast', 'aim', 'item', 'levelUp', 'look'].includes(k.type) && k.src !== 'shop');
    assert(!leaked.length, 'leaked: ' + leaked.map((k) => k.type + ':' + k.src).join(', '));
    await page.evaluate(() => window.__hc.command({ type: 'shop' }));
    await tick(2);
    return `3 taps on the shop panel; no world order`;
  });

  await check(`${tag}: the recall button starts a recall`, async () => {
    const rc = await panel('touch:recall');
    const n = await count();
    await tap(...mid(rc.css)); await tick(2);
    const c = (await since(n)).find((k) => k.type === 'recall');
    assert(c && c.did && c.did.type === 'recall', 'recall ' + JSON.stringify(c));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/touch-play-${tag}-end.png` });
    return 'recall order';
  });

  await check(`${tag}: auto attack yields to a channel, a fresh stick move and a move away from a fleeing target`, async () => {
    // Put the hero by an allied Watch and sync the nearby creep into vision before the next auto check.
    await page.evaluate(() => {
      const a = window.__hcApp, m = a.match, me = m.player.id, w = m.ctx.world, f = w.f, i = w.idx(me);
      const tower = m.rules.structures.find((s) => s.team === m.player.team && s.type === 'watch');
      m.rules.cancelRecall(me);
      m.queue({ type: 'stop', unit: me });
      f.x[i] = f.px[i] = tower.x + 2.5; f.z[i] = f.pz[i] = tower.z;
      window.__hc.step(3 - a.st.tick % 3);
    });
    const target = await spawnCreep(1.4);
    const channel = await page.evaluate(() => {
      const h = window.__hc, a = window.__hcApp, m = a.match;
      const started = h.command({ type: 'waystone' }).did;
      h.step(4);
      const left = m.rules.waystoneLeft(m.player.id);
      m.rules.cancelWaystone(m.player.id);
      return { started, left, auto: a.st.autoAtk };
    });
    assert(channel.started.ok && channel.left > 0 && !channel.auto, 'waystone ' + JSON.stringify(channel));
    const tl = await page.evaluate(() => window.__hcApp.st.tl);
    const [x, y] = mid(tl.stickZone);
    // Move the stick on a tick divisible by 3; the old auto attack overwrote the move in the same batch.
    await down(1, x, y); await move(1, x + 35, y);
    const walking = await hero();
    assert(walking.order === 1, 'move overwritten: ' + JSON.stringify(walking));
    await up(1); await tick(3);
    assert((await hero()).ordTarget === target, 'no auto target after releasing the stick');
    const lock = await page.evaluate(() => {
      const result = window.__hc.command({ type: 'attack', auto: true, hero: true, src: 'touch' });
      return { failed: result.did?.ok === false, tracked: window.__hcApp.st.autoAtk?.target };
    });
    assert(lock.failed && lock.tracked === target, 'a failed hero lock lost the leash: ' + JSON.stringify(lock));
    await page.evaluate((id) => {
      const a = window.__hcApp, w = a.match.ctx.world, j = w.idx(id);
      w.f.x[j] += 10;
      window.__hc.command({ type: 'move', x: 48, z: 48, src: 'touch' });
    }, target);
    await tick();
    assert((await hero()).order === 1, 'the auto leash stop replaced a manual move');
  });

  // A fresh match leaves the preceding shop, enemies and channels out of the steering checks.
  await page.evaluate(async () => {
    await window.__hc.start({ side: 'emberhold', hero: 'brannoc', seed: 1 });
    window.__hcApp.st.hint = null;
    window.__hcApp.st.overlay = null;
  });
  for (const area of ['right', 'high']) await check(`${tag}: ${area} battlefield drag steers, survives a long hold and stops on release`, async () => {
    const origin = await page.evaluate((area) => {
      const a = window.__hcApp, m = a.match, w = m.ctx.world, f = w.f, i = w.idx(m.player.id);
      // Stage on the mid crossing, clear of the fountain and other units.
      f.x[i] = f.px[i] = 63.5; f.z[i] = f.pz[i] = 64.5;
      window.__hc.step(2);
      const { tc, tl } = a.st, z = tl.stickZone;
      if (area === 'right') {
        const x = Math.round(innerWidth * 0.65), y = Math.round(innerHeight * 0.45);
        if (x > z.x + z.w && !tc.hit(x, y)) return [x, y];
      } else {
        // Stay in the left half, but above the zone. The heads move on narrow phones.
        for (let y = Math.min(z.y - 8, 96); y >= 44; y -= 8) {
          for (let x = Math.round(z.w * 0.7); x >= 32; x -= 8) if (!tc.hit(x, y)) return [x, y];
        }
      }
    }, area);
    assert(origin, 'no open ground outside the original stick zone');
    const [x, y] = origin, n = await count(), start = await hero();
    await down(3, x, y);
    await move(3, x + 36, y); await tick(16); // beyond the ping wheel's 450 ms hold
    const east = await hero(), wheel = (await widgets()).some((w) => /^ping:(gather|danger|omw)$/.test(w.id));
    await move(3, x, y - 36); await tick(7);
    const north = await hero();
    await up(3); await tick(3);
    const end = await hero(), input = (await since(n)).filter((c) => c.src === 'touch');
    const path = [start, east, north, end].map((h) => [h.x.toFixed(2), h.z.toFixed(2)].join(',')).join(' -> ');
    assert(east.x > start.x + 0.5 && north.z < east.z - 0.3, `drag at ${origin}: ${path}`);
    assert(!wheel && !input.some((c) => c.type === 'ping' || c.type === 'tap'), 'drag became a wheel, ping or tap');
    assert(input.filter((c) => c.type === 'stop').length === 1 && end.order === 0, 'release: ' + input.map((c) => c.type));
    assert(Math.hypot(end.x - north.x, end.z - north.z) < 0.1, 'movement after release: ' + path);
    return `start ${origin}: ${path}`;
  });

  await check(`${tag}: no page errors`, async () => { assert(!errors.length, errors.slice(0, 3).join(' | ')); });
  await ctx.close();
}

// Match start on a device: nothing covers a level-up + or a touch control, with the hint and the shop sign up.
async function startLayout(browser, d) {
  const { devices } = require('playwright');
  const o = devices[d] ? { ...devices[d] } : (() => { const [w, h] = d.split('x').map(Number); return { viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }; })();
  const ctx = await browser.newContext(o);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(SITE + '/hollow-crown/?test&seed=4&quality=low');
  await page.waitForFunction(() => window.__hc && window.__hc.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.__hc.ready);
  await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'brannoc', seed: 4 }));
  await page.evaluate(() => { window.__hc.step(30); window.__hc.render(); });
  await check(`start ${d} (${o.viewport.width}x${o.viewport.height}): hint and shop sign up, nothing covers a + or a control`, async () => {
    const ps = (await page.evaluate(() => window.__hc.ui())).filter((w) => (w.kind === 'panel' || w.kind === 'button') && w.css && w.css.w > 0);
    const ctl = ps.filter((w) => /^touch:[^:]+$/.test(w.id || '') && w.kind === 'panel' && w.id !== 'touch:knob' && w.id !== 'touch:cancel');
    const levels = ctl.filter((w) => /^touch:level[QWER]$/.test(w.id));
    const hint = ps.find((w) => w.id === 'hint:move'), sign = ps.find((w) => w.id === 'shop:sign:panel');
    assert(levels.length >= 1, 'no level-up + with a free point at match start');
    assert(hint, 'the first-match hint is not up');
    const hits = [];
    for (const c of ctl) for (const w of ps) {
      if (w === c || !w.id || w.id === c.id || w.id.startsWith(c.id + ':')) continue;
      if (/^touch:/.test(w.id) && !ctl.includes(w)) continue; // a control's own parts
      if (overlap(c.css, w.css)) hits.push(c.id + ' x ' + w.id);
    }
    const h = await page.evaluate(() => window.__hc.heroScreen());
    const onHero = [hint, sign].filter((a) => a && h && h.feet && h.feet[0] > a.css.x && h.feet[0] < a.css.x + a.css.w && h.feet[1] > a.css.y && h.feet[1] < a.css.y + a.css.h);
    assert(!hits.length, [...new Set(hits)].join('; '));
    assert(!onHero.length, onHero.map((a) => a.id).join(', ') + ' over the hero');
    assert(!errors.length, errors.slice(0, 2).join(' | '));
    return `${levels.length} +, hint ${[hint.css.x, hint.css.y, hint.css.w, hint.css.h].map(Math.round)}` + (sign ? `, sign ${[sign.css.x, sign.css.y].map(Math.round)}` : '');
  });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/start-${d.replace(/\W+/g, '_')}.png` });
  await ctx.close();
}

async function desktop(browser) {
  for (const S of [{ name: '1280x720', width: 1280, height: 720 }, { name: '1100x480', width: 1100, height: 480 }]) await desktopAt(browser, S);
}
async function desktopAt(browser, S) {
  const { ctx, page, errors } = await open(browser, S, false);
  await check(`desktop ${S.name}: the idle hero does not attack by itself (Auto attack: touch only)`, async () => {
    const id = await page.evaluate((src) => {
      const kind = (0, eval)('(' + src + ')')();
      const a = window.__hcApp, m = a.match, w = m.ctx.world, f = w.f, i = w.idx(m.player.id);
      const dx = 50 - f.x[i], dz = 50 - f.z[i], l = Math.hypot(dx, dz) || 1;
      return window.__hc.spawn(kind, 1 - m.player.team, f.x[i] + (dx / l) * 1.4, f.z[i] + (dz / l) * 1.4);
    }, KIND.toString());
    await page.evaluate(() => window.__hc.step(40));
    const ev = (await page.evaluate(() => window.__hc.events())).filter((e) => e.type === 'autoAttack');
    assert(id >= 0 && !ev.length, 'auto attack on desktop: ' + JSON.stringify(ev));
    assert(!errors.length, errors.slice(0, 2).join(' | '));
    return 'no autoAttack event in 40 ticks with a creep at 1.4 tiles';
  });
  await ctx.close();
}

async function main() {
  const { chromium } = require('playwright');
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ args: ARGS });
  for (const S of SIZES) await play(browser, S);
  for (const d of LAYOUTS) await startLayout(browser, d);
  if (process.env.DESKTOP !== '0') await desktop(browser);
  await browser.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
