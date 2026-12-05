// Hairline, the playable slice in the browser (round 5 wiring). Needs the site at SITE_URL (default 127.0.0.1:8765).
//   NODE_PATH=qa/browser/node_modules node qa/hairline/play.e2e.mjs
//   ONLY=run,doors,keydeath,quests,turn,lens,tells,boss,touch,audio,plain,mouse   SHOTS=<dir> keeps the pictures (play_*.png, boss_*.png, touch_*.png, lens_*.png)
//   lens   (round 14, 16) the Keep Lens puzzle: P2's messages, the relic card and codex entry, the prompt by the frame
//          for keys, pad and touch, the HUD's kept view, a wrong lay, a cut, the hold that puts the wiring back, the
//          right lay and the descent.
// Checks:
//   run    a scripted run on /hairline/?test&play: the title, a real key starts it, a bot (engine/game/bot.js, through
//          the game's own input) kills an enemy in the side room, the plan room and the solid room, the print ports
//          carry the run, the hero takes damage, dies, the death band and the lot report show, and a new sample starts.
//   touch  the touch layout at 390x844, 320x568 and 844x390: every control is at least 44 px, inside the window,
//          none overlaps another, in portrait none lies over the picture; a touch on a button reaches the game.
//   audio  no AudioContext before a gesture; a key (desktop) and a tap (phone) start it; the room bed plays.
//   tells  (round 6) a bot plays the side and the plan room: every tell kind is drawn (danger pixels in its box) in the
//          wind-up, before the attack is live; a hit starts a spark and its sound on the same tick; a kill throws chips.
//   boss   (round 6) a bot at skill 0.9 beats Latch-up in the solid room through the page (BOSS_SEED, default 3), with
//          the same tell checks for the rings, the ring band and the latch, and the win screen (the lot report) opens.
//   mouse  the Esc menu by mouse in full play at 1280x800 and 390x844: hover, a click on CODEX, on RESUME, outside the
//          panel; no menu click swings; a left click in play aims through the letterbox.
//   plain  the plain test page (?test, no play) has no UI, no enemies and no sound, as the view tests expect.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire(new URL('../browser/', import.meta.url))('playwright')); }

const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const ONLY = (process.env.ONLY || 'plain,run,doors,quests,turn,lens,core,gate,keydeath,tells,boss,touch,audio,mouse').split(',');
// Round 14: the lens puzzle of the plan room, as a player solves it: take the Keep Lens, stand below the sealed bay
// facing north, keep the view; stand west of the gap facing east, lay it. Returns what the page saw.
const solveLens = (page) => page.evaluate(() => {
  const h = window.__hl, g = () => h.game.hero.ctrl, out = {};
  const put = (x, y, f) => { h.views.plan.spawnAt(x, y); g().spawn(x, y); if (f !== undefined) g().state.facing8 = f; h.step(2); };
  put(120, 216); h.step(20);
  out.relic = !!h.state().save.progress.relics.keep_lens;
  put(184, 108, 6); out.bay = h.state().lens.frame;
  h.step(1, { turn: true }); h.step(2); out.kept = h.state().lens.pic;
  put(348, 184, 0); out.gap = h.state().lens.frame;
  h.step(1, { turn: true }); h.step(2);
  out.contact = h.state().lens.contact;
  return out;
});
// Round 15: the core of the solid room. Lift it beside the arrival pad, walk north to 240 px under the stack's face,
// facing it, and let go: the core is 24 to 32 px there and fits the socket.
const solveCore = (page) => page.evaluate(() => {
  const h = window.__hl, g = () => h.game.hero.ctrl, out = {};
  const put = (x, y, f) => { h.views.solid.spawnAt(x - 50, 0, y - 220); g().spawn(x, y); if (f !== undefined) g().state.facing8 = f; h.step(2); };
  out.asleep = !h.state().core.awake && !h.state().foes.some((f) => f.type === 'latchup');
  put(40, 410, 6); h.step(1, { turn: true }); h.step(2);
  out.held = h.state().core.held;
  put(50, 244, 6); out.fit = h.state().core.fit;
  h.step(1, { turn: true }); h.step(3);
  out.awake = h.state().core.awake;
  return out;
});
// Round 15 c: the Gate Deck. Lift the big core from beside it, carry it in to 225 px (13 px from the gate's face),
// facing the gate, and let go: it is small enough for the slot, and the gate sinks. Then stand on the hatch past it.
const solveGate = (page) => page.evaluate(() => {
  const h = window.__hl, g = () => h.game.hero.ctrl, out = {};
  const put = (x, y, f) => { h.views.solid.spawnAt(x - 50, 0, y - 220); g().spawn(x, y); if (f !== undefined) g().state.facing8 = f; h.step(2); };
  const c0 = h.state().core; out.room = c0.room; out.shut = !c0.solved;
  put(30, 346, 6); h.step(1, { turn: true }); h.step(2);
  out.held = h.state().core.held;
  put(50, 225, 6); out.fit = h.state().core.fit;
  h.step(1, { turn: true }); h.step(3);
  out.open = h.state().core.gate;
  put(50, 60, 6); out.hatch = h.state().core.hatch;
  return out;
});
const SHOTS = process.env.SHOTS || '';
const { heroStats: QUEST_STATS } = await import('../../public/hairline/engine/game/quests.js');
const { hudLayout } = await import('../../public/hairline/engine/ui/hud.js');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const exe = process.env.CHROME || process.env.CHROMIUM_PATH || process.env.CHROME_PATH || undefined;
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

let passed = 0, failed = 0;
const errors = [];
function ok(cond, name, detail = '') {
  if (cond) { passed++; console.log('ok ' + name); } else { failed++; console.log('FAIL ' + name + (detail ? ': ' + detail : '')); }
}
async function open(query, opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 960, height: 540 }, hasTouch: !!opts.touch, isMobile: !!opts.touch, deviceScaleFactor: opts.dpr || 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(query + ': ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(query + ': ' + m.text()); });
  await page.goto(`${SITE}/hairline/?${query}`);
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1' && window.__hl, null, { timeout: 90000 });
  return { ctx, page };
}
const shot = async (page, name) => { if (SHOTS) { await page.evaluate(() => window.__hl.frame()); await page.locator('#screen').screenshot({ path: join(SHOTS, name + '.png') }); } };
const state = (page) => page.evaluate(() => window.__hl.state());

// ------------------------------------------------------------------ plain test page
if (ONLY.includes('plain')) {
  const { ctx, page } = await open('test&view=side&scale=2&quality=low');
  const r = await page.evaluate(() => {
    const h = window.__hl; h.step(30, { right: true });
    const s = h.state();
    return { full: h.full, ui: h.ui, game: h.game, keys: Object.keys(s), hero: s.hero, touch: !!document.getElementById('hl-touch'), save: s.save };
  });
  ok(r.full === false && r.ui === null && r.game === null, 'plain test page: no UI and no game');
  ok(!r.keys.includes('foes') && !r.touch, 'plain test page: no foes in the state, no touch controls');
  ok(r.hero.x > 88, 'plain test page: the view moves its own hero', JSON.stringify(r.hero));
  ok(r.save && r.save.settings === undefined, 'plain test page: the small core save');
  await ctx.close();
}

// ------------------------------------------------------------------ the scripted run
if (ONLY.includes('run')) {
  const { ctx, page } = await open('test&play&scale=2&quality=low&seed=3');
  let s = await state(page);
  ok(s.ui === 'title' && s.view === null, 'run: the game opens on the title screen', s.ui);
  ok(s.audio.context === 'none', 'run: no AudioContext before a key', s.audio.context);
  await shot(page, 'play_title');
  // A real key: Enter is the accept key of a menu. It starts the sound and the run.
  await page.keyboard.down('Enter');
  await page.evaluate(() => window.__hl.step(2));
  await page.keyboard.up('Enter');
  await page.evaluate(() => window.__hl.step(40));
  s = await state(page);
  ok(s.ui === 'play' && s.view === 'side', 'run: Enter on START enters the side room', s.ui + ' ' + s.view);
  ok(s.audio.context === 'running', 'run: the key started the sound', s.audio.context);
  ok(s.room === 'side_a' && s.foes.length === 5 && s.run.hp === 100 && s.run.flasks === 2, 'run: the first side room, five simple foes, full Integrity, two flasks', JSON.stringify({ room: s.room, foes: s.foes.map((f) => f.type) }));
  ok(!s.save.abilities.shrink_1 && !s.save.abilities.shrink_2, 'run: a new run owns no print key (AUDIT A8)', JSON.stringify(s.save.abilities));

  // The hero's own moves through the real input: the needle, the roll.
  const moves = await page.evaluate(() => {
    const h = window.__hl, out = {};
    h.step(1, { attack: true }); h.step(2); out.attack = h.state().fighter.pose; out.clip = h.state().hero.clip;
    h.step(40);
    h.step(1, { roll: true, right: true }); h.step(3, { right: true }); out.roll = h.state().fighter.pose;
    h.step(40);
    out.swings = h.state().run.swings; out.rolls = h.state().run.rolls;
    return out;
  });
  ok(moves.attack === 'attack1' && moves.clip === 'attack1', 'run: J swings the needle and the rig plays attack1', JSON.stringify(moves));
  ok(moves.roll === 'roll' && moves.rolls === 1 && moves.swings >= 1, 'run: the roll', JSON.stringify(moves));

  // Each room: the bot fights until a kill (or the room is clear). The pictures are taken in the fight.
  async function fight(view, maxTicks) {
    const before = (await state(page)).run.kills;
    let t = 0, s2 = null, shotDone = false;
    while (t < maxTicks) {
      t += await page.evaluate(() => window.__hl.bot(120, 0.9));
      s2 = await state(page);
      if (!shotDone && t >= 240) { await shot(page, 'play_' + view); shotDone = true; }
      if (s2.run.kills > before || s2.run.status !== 'playing' || s2.ui !== 'play') break;
    }
    if (!shotDone) await shot(page, 'play_' + view);
    return { kills: s2.run.kills - before, ticks: t, s: s2 };
  }
  // The print port of a room: own the ability, stand on the pad, press E, wait for the descent.
  async function port(view, ability, x, y, z, to) {
    return page.evaluate(([v, a, px, py, pz, dest]) => {
      const h = window.__hl;
      h.grant(a);
      h.views[v].spawnAt(px, py, pz);
      // The game's hero is the body: put it on the pad too (side and plan: the same px; solid: the floor plane).
      const g = h.game; if (v !== 'solid') g.hero.ctrl.spawn(px, py);
      h.step(30);
      const near = h.state().port;
      h.step(1, { interact: true });
      let n = 0, sawDescent = false;
      while (n < 1200) { h.step(10); n += 10; const s = h.state(); if (s.mode === 'descent') sawDescent = true; if (s.view === dest && s.mode === 'play' && !s.transition) break; }
      const s = h.state();
      return { near, sawDescent, view: s.view, n, hp: s.run.hp, kills: s.run.kills, cells: s.run.cells, foes: s.foes.length, hero: s.hero };
    }, [view, ability, x, y, z, to]);
  }

  const a = await fight('side', 3600);
  ok(a.kills >= 1, 'run: side room, the bot kills an enemy', JSON.stringify({ kills: a.kills, ticks: a.ticks, hp: a.s.run.hp, ui: a.s.ui }));
  // AUDIT A8: the hatches lead through the side area to the guardian's room. The run is carried.
  async function hatch(x, to, y = 224) {
    return page.evaluate(([px, dest, py]) => {
      const h = window.__hl;
      h.views.side.spawnAt(px, py); h.step(30);
      const door = h.state().door;
      h.step(1, { interact: true }); h.step(30);
      const s2 = h.state();
      return { door, room: s2.room, kills: s2.run.kills, foes: s2.foes.length, guardian: s2.guardian, ok: s2.room === dest };
    }, [x, to, y]);
  }
  const ha = await hatch(584, 'side_b');
  // Round 10: side_b has four foes (it had five).
  ok(ha.door && ha.door.to === 'side_b' && ha.ok && ha.kills >= 1 && ha.foes === 4, 'run: the hatch leads to the second side room; the kills are kept', JSON.stringify(ha));
  // Round 10 (user: "combat is weird"): a left click on the picture swings toward the cursor. Click left of the hero
  // while it faces right, through the page's own mouse.
  {
    const at = await page.evaluate(() => {
      const h = window.__hl, g = h.game, c = document.getElementById('screen').getBoundingClientRect();
      h.views.side.spawnAt(330, 224); h.step(40); g.hero.ctrl.state.facing = 1; h.step(2);
      const cam = h.views.side.camera, k = c.width / 480;
      return { x: c.left + (g.hero.x - 70 - Math.floor(cam.x)) * k, y: c.top + (g.hero.cy - Math.floor(cam.y)) * k, facing: g.hero.facing };
    });
    // A quick click: down and up before the next tick. It still counts for that tick (core/input.js down).
    await page.mouse.click(at.x, at.y);
    const aim = await page.evaluate(() => { const h = window.__hl; h.step(1); return { facing: h.game.hero.facing, act: h.game.hero.act }; });
    ok(at.facing === 1 && aim.facing === -1 && aim.act === 'attack', 'combat: a left click left of the hero turns the swing to the left', JSON.stringify({ at, aim }));
    await page.evaluate(() => window.__hl.step(40));
  }
  await shot(page, 'play_side_b');
  // Round 13: the second hatch leads to the Parallax Hall. Its high hatch, on the gallery, leads to the guardian room.
  const ht = await hatch(584, 'side_t');
  ok(ht.ok && ht.foes === 0, 'run: the second hatch leads to the Parallax Hall, a room with no foes', JSON.stringify(ht));
  const hb = await hatch(288, 'demo_side', 64);
  ok(hb.ok && hb.guardian && hb.guardian.hpMax > 200, 'run: the high hatch of the hall leads to the guardian room', JSON.stringify(hb));
  // The port is locked and shows the look down; E says so.
  const lk = await page.evaluate(() => {
    const h = window.__hl;
    h.views.side.spawnAt(572, 224); h.step(30);
    const p = h.state().port;
    h.step(1, { interact: true }); h.step(2);
    return { port: p, msg: h.state().message, mode: h.state().mode };
  });
  ok(lk.port && lk.port.state === 'locked' && /LOCKED/.test(lk.msg || '') && lk.mode === 'play', 'run: the port P1 is locked before the key', JSON.stringify(lk));
  await shot(page, 'play_locked');
  // The guardian: wear it down to a few points, then the bot ends the fight in the game's own step. It drops the key.
  const gk = await page.evaluate(() => {
    const h = window.__hl, g = h.game, e = g.guardian;
    while (e.hp > 20) g.damage(e, 'hero_light1', 12, e.x - 10, e.y);
    let n = 0, key = null;
    while (n < 3600 && !(key = h.state().key)) { const k = h.bot(30, 0.9); n += k || 1; if (!k) h.step(1); if (h.state().mode === 'descent') break; }
    const s2 = h.state();
    return { n, key, mode: s2.mode, shed: e.shed, foes: s2.foes.length };
  });
  ok(gk.shed && (gk.key || gk.mode === 'descent'), 'run: the guardian sheds at half health and drops print key P1', JSON.stringify(gk));
  if (gk.key && !gk.key.taken) await shot(page, 'play_key');
  const pa = await page.evaluate(() => {
    const h = window.__hl, k = h.state().key;
    if (k && !k.taken) { h.views.side.spawnAt(k.x, k.y); }
    let n = 0, sawDescent = false, own = false;
    while (n < 1400) { h.step(10); n += 10; const s2 = h.state(); own = own || s2.save.abilities.shrink_1; if (s2.mode === 'descent') sawDescent = true; if (s2.view === 'plan' && s2.mode === 'play' && !s2.transition) break; }
    const s2 = h.state();
    return { sawDescent, own, view: s2.view, n, kills: s2.run.kills, foes: s2.foes.length };
  });
  ok(pa.own && pa.sawDescent && pa.view === 'plan', 'run: taking the key runs the descent through P1 to the plan room', JSON.stringify(pa));
  ok(pa.kills >= 1 && pa.foes === 3, 'run: the run is carried into the plan room (kills kept, three new foes)', JSON.stringify(pa));

  const b = await fight('plan', 3600);
  ok(b.kills >= 1, 'run: plan room, the bot kills an enemy', JSON.stringify({ kills: b.kills, ticks: b.ticks, hp: b.s.run.hp, ui: b.s.ui }));
  const lz = await solveLens(page);
  ok(lz.relic && lz.contact, 'run: the lens puzzle gives P2 power', JSON.stringify(lz));
  const pb = await port('plan', 'shrink_2', 392, 204, 0, 'solid');
  ok(pb.sawDescent && pb.view === 'solid', 'run: the print port P2 runs the descent to the solid room', JSON.stringify(pb));
  const gz = await solveGate(page);
  ok(gz.room === 'solid_gate' && gz.shut && gz.held && gz.fit === 'fits' && gz.open && gz.hatch === 'demo_solid', 'run: P2 lands on the Gate Deck; the big core, carried in close, shrinks to fit the slot, and the gate opens to the hatch', JSON.stringify(gz));
  await page.keyboard.press('KeyE');
  const down2 = await page.evaluate(() => { const h = window.__hl; for (let i = 0; i < 60; i++) { h.step(1); const c = h.state().core; if (c && c.room === 'demo_solid' && !h.state().transition) break; } return h.state().core.room; });
  ok(down2 === 'demo_solid', 'run: E on the hatch goes down to the Stack Deck', down2);
  const cz = await solveCore(page);
  ok(cz.asleep && cz.held && cz.fit === 'fits' && cz.awake, 'run: the stack sleeps; the core, lifted and carried back from the stack, fits and wakes it', JSON.stringify(cz));
  s = await state(page);
  ok(s.foes.some((f) => f.type === 'latchup') && s.run.bossPhase === 1, 'run: Latch-up is in the solid room', JSON.stringify(s.foes));
  const bossHp = s.foes.find((f) => f.type === 'latchup').hp;

  const c = await fight('solid', 4800);
  ok(c.kills >= 1, 'run: solid room, the bot kills an enemy', JSON.stringify({ kills: c.kills, ticks: c.ticks, hp: c.s.run.hp, ui: c.s.ui }));
  await page.evaluate(() => window.__hl.bot(600, 0.9));
  s = await state(page);
  const boss = s.foes.find((f) => f.type === 'latchup');
  ok(s.ui !== 'play' || (boss && boss.hp < bossHp), 'run: the needle hurts Latch-up at the foot of the stack', JSON.stringify(boss));
  await shot(page, 'play_solid_boss');
  ok(s.run.damageTaken > 0 || s.ui === 'death', 'run: the hero took damage in the fights', String(s.run.damageTaken));

  // Damage, death, the report, a new sample. (If the boss already won, the death band is up.)
  if (s.ui === 'play') {
    const d = await page.evaluate(() => {
      const h = window.__hl, hp0 = h.state().run.hp;
      const hp1 = h.hurt(5); h.step(2);
      const pose = h.state().fighter.pose;
      h.step(60);
      h.hurt(9999);
      let n = 0; while (h.state().ui === 'play' && n < 300) { h.step(5); n += 5; }
      return { hp0, hp1, pose, ui: h.state().ui, n };
    });
    ok(d.hp1 < d.hp0 && d.pose === 'hurt', 'run: a hit takes Integrity and plays the hurt pose', JSON.stringify(d));
    ok(d.ui === 'death', 'run: at 0 Integrity the death band opens', JSON.stringify(d));
  } else ok(s.ui === 'death', 'run: the boss killed the hero: the death band is open', s.ui);
  await page.evaluate(() => window.__hl.step(60));
  await shot(page, 'play_death');
  const rep = await page.evaluate(() => {
    const h = window.__hl;
    h.step(1, { jump: true }); h.step(5);
    const ui1 = h.state().ui;
    h.frame();
    return { ui1, stats: h.state().save.stats };
  });
  ok(rep.ui1 === 'recap', 'run: a press opens the lot report', rep.ui1);
  ok(rep.stats.runs === 1 && rep.stats.deaths === 1, 'run: the save counts the run', JSON.stringify(rep.stats));
  await shot(page, 'play_recap');
  const again = await page.evaluate(() => {
    const h = window.__hl;
    h.step(1, { jump: true }); h.step(30);
    const s2 = h.state();
    return { ui: s2.ui, view: s2.view, room: s2.room, hp: s2.run.hp, hpMax: s2.run.hpMax, progress: s2.save.progress, kills: s2.run.kills, slot: s2.slot, foes: s2.foes.length, hero: s2.hero, scrap: s2.run.scrap, abilities: s2.save.abilities };
  });
  // Round 12: the levels and relics of the last run are kept (game/quests.js); the new run starts at their full health.
  ok(again.ui === 'play' && again.view === 'side' && again.hp === again.hpMax && again.hpMax === QUEST_STATS(again.progress).hpMax && again.kills === 0 && again.foes === 5 && again.slot === 2, 'run: a new sample starts in the first side room', JSON.stringify(again));
  ok(again.abilities.shrink_1 === false && again.abilities.shrink_2 === false, 'run: a new sample owns no print key (AUDIT A8)', JSON.stringify(again.abilities));

  // Pause and the menu.
  const pause = await page.evaluate(() => {
    const h = window.__hl, t0 = h.state().runTicks;
    h.step(1, { pause: true }); h.step(20);
    const ui1 = h.state().ui, t1 = h.state().runTicks;
    h.frame();
    h.step(1, { pause: true }); h.step(5);
    return { ui1, frozen: t1 - t0 <= 1, ui2: h.state().ui };
  });
  ok(pause.ui1 === 'pause' && pause.frozen && pause.ui2 === 'play', 'run: Esc pauses the world and resumes it', JSON.stringify(pause));
  await ctx.close();
}

// ------------------------------------------------------------------ tells, sparks and the win (round 6 wiring)
// A bot plays a room through the page, one tick at a time. For every tell kind (src:move) the page draws a frame the
// first time the wind-up is half done and the first time the shape is live, and counts the danger pixels (the red of
// views/actors.js DANGER, or white) inside the box that actors.js reports for that tell.
const WATCH = `window.__watch = (maxTicks, skill, stopAtKills) => {
  const h = window.__hl, seen = {}, order = [], counts = { hit: 0, kill: 0, hurt: 0 };
  const res = { ticks: 0, seen, order, counts, sparks: 0, sparkMax: 0, chips: 0, hitSound: null, shots: [] };
  const danger = (box) => {
    h.frame();
    const b = h.tells().find((t) => t.key === box);
    if (!b) return { px: 0, box: null };
    const x0 = Math.max(0, b.x - 2), y0 = Math.max(0, b.y - 2), x1 = Math.min(480, b.x + b.w + 2), y1 = Math.min(270, b.y + b.h + 2);
    if (x1 <= x0 || y1 <= y0) return { px: 0, box: b, off: true };
    const px = h.pixels(0, 0, 480, 270);
    let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * 480 + x) * 4; if ((px[i] === 255 && px[i + 1] === 77 && px[i + 2] === 77) || (px[i] === 255 && px[i + 1] === 255 && px[i + 2] === 255)) n++; }
    return { px: n, box: b };
  };
  const g0 = h.game;
  for (let t = 0; t < maxTicks; t++) {
    const before = res.hitSound ? null : JSON.stringify(h.audio.state().counts);
    if (skill < 0) h.step(1); else if (h.bot(1, skill) !== 1) break;      // skill -1: the hero stands still
    res.ticks++;
    const g = h.game;
    if (g !== g0) break;
    for (const e of g.events) {
      if (e.type in counts) counts[e.type]++;
      if (!res.hitSound && e.type === 'hit' && e.strength > 0) res.hitSound = { tick: g.tick, changed: JSON.stringify(h.audio.state().counts) !== before, sparks: h.actors.sparks };
      if (e.type === 'kill') res.chips = Math.max(res.chips, h.actors.fx.slice(0, h.actors.sparks).filter((f) => f.kind === 1).length);
    }
    res.sparkMax = Math.max(res.sparkMax, h.actors.sparks);
    for (const tl of g.tells) {
      const key = tl.src + ':' + tl.move;
      let r = seen[key];
      if (!r) { r = seen[key] = { wind: -1, windPx: -1, live: -1, livePx: -1, lastSeen: false, off: false }; order.push(key); }
      if (!tl.live) {
        if (r.wind < 0) r.wind = g.tick;
        if (tl.last) r.lastSeen = true;
        // A line under 24 px (the hero stands on the attacker) is hidden by the two bodies: wait for a longer one.
        if (r.windPx < 0 && tl.k >= 0.5 && (tl.shape !== 'line' || Math.hypot(tl.x2 - tl.x, tl.y2 - tl.y) >= 24)) { const d = danger(key); if (d.off) r.off = true; else r.windPx = d.px; }
      } else {
        if (r.live < 0) r.live = g.tick;
        if (r.livePx < 0 && (tl.shape !== 'ring' || tl.r > 40)) { const d = danger(key); if (d.off) r.off = true; else r.livePx = d.px; }
      }
    }
    if (g.run.status !== 'playing' || h.ui.mode !== 'play' || (stopAtKills && g.run.kills >= stopAtKills)) break;
  }
  res.status = h.game.run.status; res.ui = h.ui.mode; res.hp = h.game.run.hp; res.kills = h.game.run.kills;
  return res;
};`;
// A zone that is live from its first tick has its wind-up in the tell of the enemy that makes it.
const WIND_OF = { 'ring:ring': 'latchup:rings', 'column:column': 'latchup:latch', 'sweep:sweep': 'latchup:sweep', 'wave:wave': 'latchup:rings' };
function checkTells(tag, r, need) {
  for (const k of need) ok(!!r.seen[k], `${tag}: the tell ${k} came up`, r.order.join(' '));
  for (const key of r.order) {
    const t = r.seen[key], w = WIND_OF[key] ? r.seen[WIND_OF[key]] : t;
    if (t.live >= 0) {
      ok(w && w.wind >= 0 && w.wind < t.live, `${tag}: ${key} had a wind-up tell before it was live`, JSON.stringify({ t, w }));
      if (t.livePx >= 0) ok(t.livePx >= 12, `${tag}: ${key} is drawn while it is live (${t.livePx} danger px)`, JSON.stringify(t));
    }
    if (!WIND_OF[key] && t.windPx >= 0) ok(t.windPx >= 12, `${tag}: ${key} is on the screen in its wind-up (${t.windPx} danger px)`, JSON.stringify(t));
  }
}
// Round 11 (user: "I should be able to press up or e to enter a door"): real key presses at a hatch. Up (or W) on
// the floor, or E, anywhere in the hatch's 32 px frame. Up in the air does not enter.
if (ONLY.includes('doors')) {
  const { ctx, page } = await open('test&play&start=1&scale=3&quality=low');
  for (const [key, x, air, want] of [['ArrowUp', 584, false, 'side_b'], ['KeyW', 568, false, 'side_b'], ['KeyE', 600, false, 'side_b'],
    ['ArrowUp', 584, true, 'side_a'], ['ArrowUp', 520, false, 'side_a']]) {
    await page.evaluate((px) => { const h = window.__hl; h.goto('side', 'side_a'); h.views.side.spawnAt(px, 224); h.step(30); }, x);
    if (air) await page.evaluate(() => window.__hl.step(6, { jump: true }));
    const ground = await page.evaluate(() => window.__hl.state().hero.ground);
    await page.keyboard.press(key);
    await page.evaluate(() => window.__hl.step(30));
    const room = await page.evaluate(() => window.__hl.state().room);
    ok(room === want && ground === !air, `doors: ${key} at x ${x}${air ? ' in the air' : ''} ${want === 'side_b' ? 'enters' : 'does not enter'} the hatch`, JSON.stringify({ room, ground }));
  }
  await ctx.close();
}
// ------------------------------------------------------------------ round 12: the quests of level 1 (game/quests.js)
if (ONLY.includes('quests')) {
  const { ctx, page } = await open('test&play&start=1&scale=3&quality=low');
  const S = () => page.evaluate(() => { const s = window.__hl.state(); return { room: s.room, tender: s.tender, talk: s.talk, p: s.save.progress, hpMax: s.run.hpMax, foes: s.foes.length }; });
  // The Tender stands in the first room. E opens the talk; E and up go through its lines; then it closes.
  await page.evaluate(() => { const h = window.__hl; h.views.side.spawnAt(124, 224); h.step(10); });
  let s = await S();
  ok(s.room === 'side_a' && s.tender && !s.talk, 'quests: the Tender stands in the scribe line, and the hero is at it', JSON.stringify(s));
  await page.keyboard.press('KeyE'); await page.evaluate(() => window.__hl.step(2));
  s = await S();
  ok(s.talk && s.talk.i === 0 && s.p.quests.sweep === 'active', 'quests: E talks to the Tender and gives the first quest', JSON.stringify(s.talk));
  if (SHOTS) { await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/quest_talk.png` }); }
  for (let i = 0; i < 3; i++) { await page.keyboard.press(i % 2 ? 'KeyE' : 'ArrowUp'); await page.evaluate(() => window.__hl.step(2)); }
  s = await S();
  ok(!s.talk, 'quests: up and E go through the lines, and the talk closes after the last', JSON.stringify(s.talk));
  // The strays: the bot clears the room. Kills give XP, and 20 XP is level 2 (more Integrity).
  await page.evaluate(() => window.__hl.bot(3000, 0.9));
  s = await S();
  ok(s.foes === 0 && s.p.xp >= 20 && s.hpMax === 110, 'quests: the kills give XP, and level 2 raises Integrity to 110', JSON.stringify({ foes: s.foes, xp: s.p.xp, hpMax: s.hpMax }));
  await page.evaluate(() => { const h = window.__hl; h.views.side.spawnAt(124, 224); h.step(10); });
  await page.keyboard.press('ArrowUp'); await page.evaluate(() => window.__hl.step(2));
  s = await S();
  const cling = await page.evaluate(() => window.__hl.game.hero.ctrl.abilities.cling);
  ok(s.p.quests.sweep === 'done' && s.p.relics.gecko_pads && cling && s.p.quests.capacitor === 'active', 'quests: the Tender gives the Gecko Pads for the clear room, and the next quest', JSON.stringify(s.p));
  // The shaft of the Test Keys: no way up without the cling; with it, kick from wall to wall to the capacitor.
  const climb = (pads) => page.evaluate((pads) => {
    const h = window.__hl;
    h.setProgress({ quests: { sweep: 'done', capacitor: 'active' }, relics: pads ? { gecko_pads: true } : {}, xp: 20 });
    h.goto('side', 'side_b'); h.views.side.spawnAt(592, 224); h.step(5);
    const st = () => h.game.hero.ctrl.state;
    let dir = 1, held = 0, top = 999;
    for (let i = 0; i < 400 && !h.state().save.progress.items.capacitor; i++) {
      const inp = { [dir > 0 ? 'right' : 'left']: true };
      if (i < 24) inp.jump = true;
      else if (st().cling) { inp.jump = true; dir = -dir; held = 14; } else if (held > 0) { inp.jump = true; held--; } else if (!pads && st().ground) inp.jump = true;
      h.step(1, inp); top = Math.min(top, st().y);
    }
    return { got: !!h.state().save.progress.items.capacitor, top };
  }, pads);
  const without = await climb(false), withPads = await climb(true);
  ok(!without.got && without.top > 64, 'quests: the hero does not reach the capacitor without the Gecko Pads', JSON.stringify(without));
  ok(withPads.got, 'quests: the Gecko Pads climb the shaft to the capacitor', JSON.stringify(withPads));
  if (SHOTS) { await page.evaluate(() => { window.__hl.step(6); window.__hl.frame(); }); await page.screenshot({ path: `${SHOTS}/quest_capacitor.png` }); }
  // Back to the Tender with the capacitor: round 13, it gives the Parallax Prism (the second view).
  await page.evaluate(() => { const h = window.__hl; h.goto('side', 'side_a'); h.views.side.spawnAt(124, 224); h.step(10); });
  await page.keyboard.press('KeyE'); await page.evaluate(() => window.__hl.step(2));
  s = await S();
  const shot = await page.evaluate(() => window.__hl.game.hero.shotDef.amount);
  ok(s.p.quests.capacitor === 'done' && s.p.relics.prism && !s.p.relics.arc_lens && shot === 6 && s.p.quests.cluster === 'active', 'quests: the capacitor buys the Parallax Prism', JSON.stringify({ q: s.p.quests, relics: s.p.relics, shot }));
  await ctx.close();
}
if (ONLY.includes('turn')) {
  // Round 13: the Parallax Hall (content/turn.js). Q and R turn the view. A climb needs the front and the right view.
  const { ctx, page } = await open('test&play&start=1&scale=2&quality=low');
  const T = () => page.evaluate(() => { const s = window.__hl.state(); return { room: s.room, turn: s.turn, msg: s.message, hero: s.hero, p: s.save.progress, door: s.door, shot: window.__hl.game.hero.shotDef.amount }; });
  await page.evaluate(() => { const h = window.__hl; h.setProgress({ quests: { sweep: 'done', capacitor: 'active' }, relics: { gecko_pads: true }, xp: 20 }); h.goto('side', 'side_t'); h.step(20); });
  await page.keyboard.press('KeyQ'); await page.evaluate(() => window.__hl.step(2));
  let s = await T();
  ok(s.room === 'side_t' && s.turn.angle === 0 && s.turn.count === 1 && /WILL NOT TURN/.test(s.msg || ''), 'turn: with one view, Q does not turn and says so', JSON.stringify(s));
  await page.evaluate(() => { const h = window.__hl; h.setProgress({ quests: { sweep: 'done', capacitor: 'done', cluster: 'active' }, relics: { gecko_pads: true, prism: true }, items: { capacitor: true }, xp: 20 }); h.goto('side', 'side_t'); h.views.side.spawnAt(120, 224); h.step(20); });
  // Round 13 b: the turn is a rotation of half a second. Half way, the room is between the views and the hero moves
  // with it; then the right view.
  await page.keyboard.press('KeyQ');
  const mid = await page.evaluate(() => { const h = window.__hl, xs = []; for (let i = 0; i < 15; i++) { h.step(1); xs.push(h.state().hero.x); } return { spin: h.state().turn.spin, angle: h.state().turn.angle, xs }; });
  ok(mid.spin && mid.spin.to === 1 && mid.angle === 0 && new Set(mid.xs).size > 5, 'turn: Q starts a rotation; half way the hero moves round with the room', JSON.stringify(mid));
  if (SHOTS) { await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/turn_mid.png` }); }
  await page.evaluate(() => window.__hl.step(25));
  s = await T();
  ok(s.turn.angle === 1 && !s.turn.spin && s.turn.count === 2 && s.hero.ground && s.hero.y === 224, 'turn: with the prism, Q turns to the right view and the hero stays on the floor', JSON.stringify(s.turn));
  if (SHOTS) { await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/turn_right.png` }); }
  await page.keyboard.press('KeyR'); await page.evaluate(() => window.__hl.step(40));
  s = await T();
  ok(s.turn.angle === 0, 'turn: R turns again, back to the front view (two views)', JSON.stringify(s.turn));
  // The climb: the right view, the step, the shelf. Then the front view, and the jump to the gallery.
  const up = await page.evaluate(async () => {
    const h = window.__hl, st = () => h.game.hero.ctrl.state;
    h.step(1, { turn: true }); h.step(40);
    let jt = -1, on = false;
    for (let i = 0; i < 400 && !on; i++) {
      const k = i - jt, inp = { left: st().x > 132, right: st().x < 124 };
      if (jt < 0 && st().ground && Math.abs(st().x - 128) <= 6) { jt = i; inp.jump = true; }
      else if (jt >= 0) { inp.jump = k < 14 || (k >= 16 && k < 30); if (k > 30 && st().ground) jt = -1; }
      h.step(1, inp); on = st().ground && st().y === 64;
    }
    return { on, x: st().x, angle: h.state().turn.angle };
  });
  ok(up.on && up.angle === 1, 'turn: in the right view the step is under the shelf, and the hero climbs to it', JSON.stringify(up));
  await page.keyboard.press('KeyQ'); await page.evaluate(() => window.__hl.step(40));
  const across = await page.evaluate(() => {
    const h = window.__hl, st = () => h.game.hero.ctrl.state;
    const start = { x: st().x, y: st().y, angle: h.state().turn.angle };
    let jt = -1;
    for (let i = 0; i < 240 && !h.state().save.progress.relics.arc_lens; i++) {
      if (jt < 0 && st().x < 380) jt = i;
      h.step(1, { left: st().x > 250, jump: jt >= 0 && i - jt < 14 });
    }
    h.step(20);
    return { start, x: st().x, y: st().y, lens: !!h.state().save.progress.relics.arc_lens, shot: h.game.hero.shotDef.amount };
  });
  ok(across.start.angle === 0 && across.start.y === 64 && across.start.x >= 368, 'turn: back in the front view the hero stands on the shelf, near the gallery', JSON.stringify(across.start));
  ok(across.lens && across.y === 64 && across.shot === 11, 'turn: the jump to the gallery takes the Arc Lens (bolt 5 x 2, +1 for level 2)', JSON.stringify(across));
  if (SHOTS) { await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/turn_gallery.png` }); }
  await page.evaluate(() => { const h = window.__hl; h.views.side.spawnAt(288, 64); h.game.hero.ctrl.spawn(288, 64); h.step(10); });
  s = await T();
  ok(s.door && s.door.to === 'demo_side', 'turn: the high hatch on the gallery leads on to the Bond Pad', JSON.stringify(s.door));
  await page.keyboard.press('KeyQ'); await page.evaluate(() => window.__hl.step(40));
  s = await T();
  ok(s.turn.angle === 1 && !s.door, 'turn: the hatch shows in the front view only', JSON.stringify({ turn: s.turn, door: s.door }));
  const tb = await page.evaluate(() => { const h = window.__hl, a = h.state().touch.turn; h.goto('side', 'side_a'); h.step(5); return [a, h.state().touch.turn]; });
  ok(tb[0] === true && tb[1] === false, 'turn: the TURN touch button shows in the hall and not in the scribe line', JSON.stringify(tb));
  await ctx.close();
}
if (ONLY.includes('lens')) {
  // Round 14 (user: "build the viewfinder plan zone next"): the Keep Lens of the plan room (content/lens.js).
  const { ctx, page } = await open('test&play&start=1&scale=2&quality=low');
  const L = () => page.evaluate(() => { const s = window.__hl.state(); return { lens: s.lens, msg: s.message, lines: s.lines, port: s.port, mode: s.mode, view: s.view, p: s.save.progress, touch: s.touch, card: s.card, codex: s.save.codex, input: s.input }; });
  const put = (x, y, f) => page.evaluate(([px, py, pf]) => { const h = window.__hl, g = h.game.hero.ctrl; h.views.plan.spawnAt(px, py); g.spawn(px, py); if (pf !== null) g.state.facing8 = pf; h.step(20); }, [x, y, f === undefined ? null : f]);
  // Round 16: cyan pixels of the HUD's kept-view picture (ui/hud.js), in the frame.
  const keptPixels = () => page.evaluate(() => { const h = window.__hl; h.frame(); return { px: Array.from(h.pixels(0, 0, 480, 40)), sc: h.ui.scale }; })
    .then(({ px, sc }) => { const k = hudLayout(sc, { cells: 0, scrap: 0, kept: 'x' }).kept; let n = 0; for (let y = k.y; y < k.y + k.h; y++) for (let x = k.x + 2 * sc; x < k.x + 10 * sc; x++) { const i = (y * 480 + x) * 4; if (px[i] === 63 && px[i + 1] === 224 && px[i + 2] === 255) n++; } return n; });
  // Round 16 (user: "How do I lay wire? It's not clear"): before the lens and the key, P2 says both facts.
  await page.evaluate(() => { const h = window.__hl; h.goto('plan'); h.grant('shrink_2', false); h.step(5); });
  await put(392, 204);
  await page.keyboard.press('KeyE'); await page.evaluate(() => window.__hl.step(3));
  let s = await L();
  ok(s.port && s.port.state === 'locked' && JSON.stringify(s.lines) === JSON.stringify(['NO POWER AT P2', 'FIND THE KEEP LENS', 'LOCKED. NEEDS RETICLE STEP II']), 'lens: P2 locked and with no power says both, and to find the Keep Lens', JSON.stringify({ port: s.port, lines: s.lines }));
  await page.evaluate(() => { const h = window.__hl; h.goto('plan'); h.grant('shrink_2'); h.step(5); });
  s = await L();
  ok(s.lens && !s.lens.own && !s.lens.contact && s.lens.wires > 50 && s.touch.turn === false && s.lens.prompt === null, 'lens: the plan room has its wiring, P2 has no power, and no LENS button or prompt before the lens', JSON.stringify(s.lens));
  const startCells = s.lens.cells;
  await put(392, 204);
  s = await L();
  await page.keyboard.press('KeyE'); await page.evaluate(() => window.__hl.step(3));
  const after = await L();
  ok(s.port && s.port.state === 'dark' && after.mode === 'play' && /NO POWER/.test(after.msg || '') && after.lines[1] === 'FIND THE KEEP LENS', 'lens: at P2 with the key, E says NO POWER, find the Keep Lens, and no descent starts', JSON.stringify({ port: s.port, after: after.lines, mode: after.mode }));
  await page.keyboard.press('KeyQ'); await page.evaluate(() => window.__hl.step(2));
  s = await L();
  ok(!s.lens.held, 'lens: without the lens, Q keeps nothing', JSON.stringify(s.lens));
  if (SHOTS) { await put(160, 200); await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/lens_room.png` }); }
  await put(120, 216);
  s = await L();
  ok(s.p.relics.keep_lens && s.lens.own && s.touch.turn === true && s.touch.turnLabel === 'LENS', 'lens: the Keep Lens on the floor gives the relic, and the touch button shows as LENS', JSON.stringify({ relics: s.p.relics, touch: s.touch }));
  // Round 16: the relic's card with the bound key, a new codex entry, and the prompt by the frame, for each input.
  ok(s.card && s.card.id === 'keep_lens' && s.card.shown && s.card.text.startsWith('Q/R KEEPS THE WIRING') && /HOLD Q\/R TO PUT THE WIRING BACK/.test(s.card.text) && s.codex.c_keep_lens === true,
    'lens: taking it shows its card with the bound key (Q/R) and the reset, and opens the codex entry', JSON.stringify({ card: s.card, codex: s.codex.c_keep_lens }));
  ok(s.input === 'keys' && s.lens.prompt === 'Q/R  KEEP', 'lens: by the frame, the prompt says Q/R  KEEP', JSON.stringify({ input: s.input, prompt: s.lens.prompt }));
  const other = await page.evaluate(() => { const h = window.__hl, out = {}; for (const d of ['pad', 'touch']) { h.setInput(d); h.step(1); const t = h.state(); out[d] = { prompt: t.lens.prompt, card: t.card.text.split(' ')[0] }; } h.setInput('keys'); return out; });
  ok(other.pad.prompt === 'LT  KEEP' && other.pad.card === 'LT' && other.touch.prompt === 'LENS  KEEP' && other.touch.card === 'LENS', 'lens: with a pad the prompt names LT, with touch the LENS button', JSON.stringify(other));
  await put(392, 204);
  await page.keyboard.press('KeyE'); await page.evaluate(() => window.__hl.step(3));
  s = await L();
  ok(JSON.stringify(s.lines) === JSON.stringify(['NO POWER AT P2', 'KEEP A TURN OF WIRE WITH Q/R. LAY IT IN THE GAP']), 'lens: with the lens, P2 says to keep a turn of wire with Q/R and lay it in the gap', JSON.stringify(s.lines));
  if (SHOTS) { await put(330, 176, 0); await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/lens_prompt.png` }); }
  // A wrong lay first: the bay's piece one cell west of the gap does not reach the contact.
  await put(184, 108, 6);
  await page.keyboard.press('KeyR'); await page.evaluate(() => window.__hl.step(2));
  s = await L();
  ok(s.lens.held && s.lens.pic === '---+...|...|...|' && s.lens.frame.x === 21 && s.lens.frame.y === 7 && /KEPT/.test(s.msg || ''), 'lens: from below the sealed bay, facing north, R keeps the turn in the bay', JSON.stringify(s.lens));
  const keptPx = await keptPixels();
  ok(s.lens.prompt === 'Q/R  LAY' && s.lens.kept === s.lens.pic && keptPx >= 8 && s.card && s.card.shown, 'lens: with a view held, the prompt says Q/R  LAY, the HUD shows the view, and the card stays until the first lay', JSON.stringify({ prompt: s.lens.prompt, kept: s.lens.kept, keptPx, card: !!s.card }));
  if (SHOTS) { await put(348, 184, 0); await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/lens_held.png` }); }
  await put(340, 184, 0);
  await page.keyboard.press('KeyQ'); await page.evaluate(() => window.__hl.step(2));
  s = await L();
  ok(!s.lens.held && !s.lens.contact && s.lens.frame.x === 45 && !s.p.items.wired_p2, 'lens: laid one cell west of the gap, the turn misses the contact', JSON.stringify(s.lens));
  ok(s.msg === 'LAID. STILL NO POWER' && s.card === null && s.lens.kept === '' && s.lens.prompt === 'Q/R  KEEP', 'lens: a wrong lay says LAID. STILL NO POWER; the card goes; the HUD view goes', JSON.stringify({ msg: s.msg, card: s.card, kept: s.lens.kept }));
  // Round 16: hold the lens key about a second: the wiring goes back to its start (the press keeps a view first; the
  // reset drops it).
  await page.keyboard.down('KeyQ'); await page.evaluate(() => window.__hl.step(30));
  const holding = await L();
  await page.evaluate(() => window.__hl.step(40)); await page.keyboard.up('KeyQ'); await page.evaluate(() => window.__hl.step(2));
  s = await L();
  ok(holding.lens.prompt === 'PUT BACK' && holding.lens.hold > 20 && s.lens.cells === startCells && !s.lens.held && s.msg === 'WIRING PUT BACK' && s.lens.hold === 0,
    'lens: holding the lens key fills PUT BACK, then the wiring is as it started and the kept view is dropped', JSON.stringify({ prompt: holding.lens.prompt, hold: holding.lens.hold, same: s.lens.cells === startCells, held: s.lens.held, msg: s.msg }));
  // A lay of empty floor over the bus cuts it, and says so; the hold mends it.
  await put(200, 150, 0);
  await page.keyboard.press('KeyQ'); await page.evaluate(() => window.__hl.step(2));
  const emptyPic = (await L()).lens.pic;
  await put(200, 150, 2);
  await page.keyboard.press('KeyQ'); await page.evaluate(() => window.__hl.step(2));
  s = await L();
  ok(emptyPic === '................' && s.lens.frame.y === 21 && s.lens.cells !== startCells && JSON.stringify(s.lines) === JSON.stringify(['LAID. THE BUS IS CUT', 'HOLD Q/R TO PUT IT BACK']), 'lens: empty floor laid on the bus says the bus is cut and how to put it back', JSON.stringify({ emptyPic, frame: s.lens.frame, lines: s.lines }));
  if (SHOTS) { await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/lens_cut.png` }); }
  await page.keyboard.down('KeyQ'); await page.evaluate(() => window.__hl.step(70)); await page.keyboard.up('KeyQ'); await page.evaluate(() => window.__hl.step(2));
  s = await L();
  ok(s.lens.cells === startCells && !s.lens.held && !s.lens.contact, 'lens: the hold puts the cut bus back', JSON.stringify({ same: s.lens.cells === startCells, held: s.lens.held }));
  // The bay is sealed, so its piece is still there: keep it again and lay it on the gap.
  await put(184, 108, 6);
  await page.keyboard.press('KeyQ'); await page.evaluate(() => window.__hl.step(2));
  await put(348, 184, 0);
  await page.keyboard.press('KeyQ'); await page.evaluate(() => window.__hl.step(2));
  s = await L();
  ok(s.lens.contact && s.p.items.wired_p2 && s.lens.frame.x === 46 && s.lens.frame.y === 21 && s.msg === 'LAID. P2 HAS POWER', 'lens: kept again from the sealed bay and laid on the gap, the wire reaches P2', JSON.stringify({ lens: s.lens, msg: s.msg }));
  if (SHOTS) { await page.evaluate(() => window.__hl.step(10)); await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/lens_power.png` }); }
  await put(392, 204);
  s = await L();
  await page.keyboard.press('KeyE');
  const down = await page.evaluate(() => { const h = window.__hl; let n = 0, saw = false; while (n < 1200) { h.step(10); n += 10; const t = h.state(); if (t.mode === 'descent') saw = true; if (t.view === 'solid' && t.mode === 'play' && !t.transition) break; } return { saw, view: h.state().view }; });
  ok(s.port.state === 'open' && down.saw && down.view === 'solid', 'lens: P2 is open, and E runs the descent to the solid room', JSON.stringify({ port: s.port, down }));
  // Back in the plan room the wiring is new, and the solved mark lays the piece again.
  await page.evaluate(() => { const h = window.__hl; h.goto('plan'); h.step(5); });
  s = await L();
  ok(s.lens.contact && !s.lens.held, 'lens: a solved room keeps its power when the hero comes back', JSON.stringify(s.lens));
  await ctx.close();
}
if (ONLY.includes('core')) {
  // Round 15 (user: "build the superliminal solid zone next"): size by distance in the solid room (content/scale.js).
  const { ctx, page } = await open('test&play&start=1&view=solid&scale=2&quality=low');
  await page.evaluate(() => { const h = window.__hl; window.__coreEv = []; for (const n of ['core:lift', 'core:drop', 'core:fit']) h.core.events.on(n, (e) => window.__coreEv.push(n + ':' + (e.fit || ''))); h.step(2); });
  const C = () => page.evaluate(() => { const s = window.__hl.state(); return { core: s.core, msg: s.message, foes: s.foes.map((f) => f.type), p: s.save.progress, touch: s.touch, ev: window.__coreEv.slice() }; });
  const put = (x, y, f) => page.evaluate(([px, py, pf]) => { const h = window.__hl, g = h.game.hero.ctrl; h.views.solid.spawnAt(px - 50, 0, py - 220); g.spawn(px, py); if (pf !== null) g.state.facing8 = pf; h.step(2); }, [x, y, f === undefined ? null : f]);
  const press = async (k) => { await page.keyboard.press(k); await page.evaluate(() => window.__hl.step(2)); };
  // Bright cyan pixels in the frame (the lit glass of the stack, the wires, the pads), with the hero at one place.
  const cyan = async () => { await put(56, 300, 6); return page.evaluate(() => { const h = window.__hl; h.frame(); const p = h.pixels(0, 0, 480, 270); let n = 0; for (let i = 0; i < p.length; i += 4) if (p[i] < 150 && p[i + 1] > 180 && p[i + 2] > 200) n++; return n; }); };
  let s = await C();
  const cyanAsleep = await cyan();
  ok(s.core.dark, 'core: the sleeping stack has its dark look', JSON.stringify(s.core));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/core_dark.png` });
  ok(s.core && !s.core.awake && s.core.block && s.core.block.s === 8 && !s.foes.includes('latchup') && /SLEEPS/.test(s.msg || ''), 'core: on arrival the stack sleeps, Latch-up is not there, and a small loose core lies on the deck', JSON.stringify(s));
  ok(s.touch.turn === true && s.touch.turnLabel === 'LIFT', 'core: the touch button shows as LIFT', JSON.stringify(s.touch));
  await put(50, 300, 6); await press('KeyQ');
  s = await C();
  ok(!s.core.held && /NEAR THE CORE/.test(s.msg || ''), 'core: far from the core, Q lifts nothing', JSON.stringify(s.core));
  await put(40, 410, 6);
  s = await C();
  ok(s.core.near, 'core: beside the core, the hero can lift it', JSON.stringify(s.core));
  if (SHOTS) { await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/core_rest.png` }); }
  await press('KeyQ');
  s = await C();
  ok(s.core.held && s.touch.turnLabel === 'DROP' && s.ev.includes('core:lift:'), 'core: Q lifts it, and the button shows as DROP', JSON.stringify({ core: s.core, touch: s.touch, ev: s.ev }));
  // Size by distance: the sight ends at the stack's face, and the core keeps its angle.
  const sizes = {};
  for (const y of [220, 244, 300]) { await put(50, y, 6); sizes[y] = (await C()).core; }
  ok(sizes[220].block.s < sizes[244].block.s && sizes[244].block.s < sizes[300].block.s && sizes[220].fit === 'small' && sizes[244].fit === 'fits' && sizes[300].fit === 'big',
    'core: held against the stack, the core is small near it, fits at 56 px, and is too big far back', JSON.stringify(Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, [Math.round(v.block.s), v.fit]]))));
  const ratio = Object.entries(sizes).map(([y, c]) => c.block.s / Math.hypot(c.block.x - 50, c.block.y - Number(y)));
  ok(ratio.every((r) => Math.abs(r - ratio[0]) < 0.01), 'core: the core keeps its angle in the hero\'s sight', JSON.stringify(ratio));
  if (SHOTS) { await put(50, 300, 6); await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/core_big.png` }); }
  // Too big: let it go, it stays that size. Lift it again from beside it and carry it back in.
  await put(50, 300, 6); await press('KeyR');
  s = await C();
  ok(!s.core.held && s.core.block.s > 32 && !s.core.awake && /TOO BIG/.test(s.msg || '') && s.ev.includes('core:drop:big'), 'core: let go too big, it stays big and the stack sleeps', JSON.stringify({ core: s.core, msg: s.msg }));
  await put(50, 236, 6); await press('KeyQ');
  s = await C();
  ok(s.core.held, 'core: the big core can be lifted again', JSON.stringify(s.core));
  // Its angle is new: from 236 px it is big in the sight. Walk in until it fits.
  let fitAt = null;
  for (let y = 186; y <= 300 && fitAt === null; y += 2) { await put(50, y, 6); if ((await C()).core.fit === 'fits') fitAt = y; }
  ok(fitAt !== null, 'core: with its new angle there is a spot where it fits', String(fitAt));
  if (SHOTS) { await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/core_fits.png` }); }
  await press('KeyQ');
  await page.evaluate(() => window.__hl.step(20));
  s = await C();
  ok(s.core.awake && !s.core.block && s.foes.includes('latchup') && s.p.items.sized_core && s.ev.includes('core:fit:') && s.touch.turn === false, 'core: let go on the socket, it fits; the stack wakes, Latch-up comes out, and the mark is saved', JSON.stringify({ core: s.core, foes: s.foes, ev: s.ev }));
  if (SHOTS) { await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/core_awake.png` }); }
  const cyanAwake = await cyan();
  ok(!s.core.dark && cyanAwake > cyanAsleep * 1.3, 'core: the woken stack lights up: its glass glows cyan again', JSON.stringify({ asleep: cyanAsleep, awake: cyanAwake }));
  // A new arrival: the stack stays awake.
  await page.evaluate(() => { const h = window.__hl; h.goto('solid'); h.step(5); });
  s = await C();
  ok(s.core.awake && s.foes.includes('latchup'), 'core: a woken stack stays awake when the hero comes back', JSON.stringify(s.core));
  await ctx.close();
}
if (ONLY.includes('gate')) {
  // Round 15 c (user: "build a second size room where the core must shrink"): the Gate Deck.
  const { ctx, page } = await open('test&play&start=1&scale=2&quality=low');
  await page.evaluate(() => { const h = window.__hl; h.goto('solid', 'solid_gate', { x: 14, y: 0, z: 150 }); h.step(5); });
  const C = () => page.evaluate(() => { const s = window.__hl.state(); return { core: s.core, msg: s.message, foes: s.foes.map((f) => f.type), p: s.save.progress, touch: s.touch, port: s.port }; });
  const put = (x, y, f, n = 2) => page.evaluate(([px, py, pf, pn]) => { const h = window.__hl, g = h.game.hero.ctrl; h.views.solid.spawnAt(px - 50, 0, py - 220); g.spawn(px, py); if (pf !== null) g.state.facing8 = pf; h.step(pn); }, [x, y, f === undefined ? null : f, n]);
  const press = async (k) => { await page.keyboard.press(k); await page.evaluate(() => window.__hl.step(2)); };
  let s = await C();
  ok(s.core.room === 'solid_gate' && s.core.kind === 'gate' && !s.core.solved && s.core.block.s === 40 && /GATE IS SHUT/.test(s.msg || '') && !s.foes.includes('latchup'), 'gate: the Gate Deck has a shut gate and a big loose core, and no Latch-up', JSON.stringify(s));
  await put(64, 370, 6); s = await C();
  ok(s.port && s.port.id === 'P2', 'gate: port P2 stands on the Gate Deck', JSON.stringify(s.port));
  if (SHOTS) { await put(30, 362, 6, 20); await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/gate_shut.png` }); }
  await put(30, 346, 6); await press('KeyQ');
  s = await C();
  ok(s.core.held, 'gate: Q lifts the big core from beside it', JSON.stringify(s.core));
  const sizes = {};
  for (const y of [225, 260, 300]) { await put(50, y, 6); sizes[y] = (await C()).core; }
  ok(sizes[225].block.s < sizes[260].block.s && sizes[260].block.s < sizes[300].block.s && sizes[225].fit === 'fits' && sizes[300].fit !== 'fits',
    'gate: held against the gate, the core shrinks as the hero walks in, and fits only close to it', JSON.stringify(Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, [Math.round(v.block.s), v.fit]]))));
  if (SHOTS) { await put(50, 300, 6); await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/gate_held.png` }); }
  // Too big first: let go at 260 px. It keeps that size, and the gate stays shut.
  await put(50, 260, 6); await press('KeyR');
  s = await C();
  ok(!s.core.held && s.core.block.s > 14 && !s.core.solved && /TOO BIG/.test(s.msg || ''), 'gate: let go too far back, the core is too big and the gate stays shut', JSON.stringify({ core: s.core, msg: s.msg }));
  // Lift it again (a new angle) and walk in until it fits.
  const b = s.core.block;
  await put(b.x, b.y + b.s / 2 + 10, 6); await press('KeyQ');
  let fitAt = null;
  for (let y = 220; y <= 300 && fitAt === null; y += 1) { await put(50, y, 6); if ((await C()).core.fit === 'fits') fitAt = y; }
  ok((await C()).core.held && fitAt !== null, 'gate: lifted again, there is a spot close to the gate where it fits', String(fitAt));
  await press('KeyQ'); await page.evaluate(() => window.__hl.step(20));
  s = await C();
  ok(s.core.solved && s.core.gate && s.p.items.gate_core && !s.core.block && s.touch.turn === false, 'gate: let go on the slot, the core fits, the gate sinks, and the mark is saved', JSON.stringify({ core: s.core, items: s.p.items }));
  if (SHOTS) { await put(50, 240, 6, 20); await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: `${SHOTS}/gate_open.png` }); }
  await put(50, 60, 6, 5);
  s = await C();
  ok(s.core.hatch === 'demo_solid', 'gate: past the gate, the hatch to the Stack Deck', JSON.stringify(s.core));
  await page.keyboard.press('KeyE'); await page.evaluate(() => window.__hl.step(40));
  s = await C();
  ok(s.core.room === 'demo_solid' && s.core.kind === 'stack' && s.core.dark && s.core.hatch === 'solid_gate', 'gate: E on the hatch goes down to the sleeping Stack Deck, onto its own hatch', JSON.stringify(s.core));
  await page.keyboard.press('KeyE'); await page.evaluate(() => window.__hl.step(40));
  s = await C();
  ok(s.core.room === 'solid_gate' && s.core.solved && s.core.gate, 'gate: the way back up; the gate stays open', JSON.stringify(s.core));
  await ctx.close();
}
if (ONLY.includes('keydeath')) {
  // Review of round 15 c: a hero who dies just after taking a print key does not drop through its port.
  const { ctx, page } = await open('test&play&start=1&scale=2&quality=low');
  const r = await page.evaluate(() => {
    const h = window.__hl;
    h.goto('side', 'demo_side'); h.step(30);
    const g = h.game, e = g.guardian;
    if (!e) return { err: 'no guardian' };
    // A kill outside a tick loses its events (the tick clears them first), so the last blow lands inside one.
    for (let i = 0; i < 20 && e.hp > 20; i++) g.damage(e, 'hero_light1', Math.min(40, e.hp - 10), e.x - 10, e.y);
    const step0 = g.step;
    g.step = (inp) => { const ev = step0(inp); if (e.hp > 0) g.damage(e, 'hero_light1', e.hp + 1, e.x - 10, e.y); g.step = step0; return ev; };
    let n = 0;
    while (n < 60 && !h.state().key) { h.step(1); n++; }
    const k = h.state().key;
    if (!k) return { err: 'no key', n, hp: e.hp, room: h.state().room, foes: h.state().foes.length };
    h.views.side.spawnAt(k.x, k.y); h.step(2);
    const taken = h.state().key && h.state().key.taken;
    h.hurt(9999);
    let descent = false;
    for (let i = 0; i < 150; i++) { h.step(1); if (h.state().mode === 'descent') descent = true; }
    const s2 = h.state();
    return { taken, descent, view: s2.view, ui: s2.ui, alive: g.hero.alive, own: s2.save.abilities[k.ability] };
  });
  ok(r.taken && r.own && !r.descent && r.view === 'side', 'keydeath: a hero who dies after taking a print key keeps it and does not drop through the port', JSON.stringify(r));
  await ctx.close();
}
if (ONLY.includes('tells')) {
  const NEED = { side: ['seu_mark:strike'], plan: ['killer_particle:dash'] };
  const IDLE_NEED = { side: ['via_void:pit', 'hot_carrier:dart'], plan: ['seu_mark:strike', 'killer_particle:dash', 'hot_carrier:dart'] };
  for (const view of ['side', 'plan']) {
    const { ctx, page } = await open(`test&play&start=1&view=${view}&scale=2&quality=low&seed=3`);
    await page.keyboard.press('KeyK');                         // a gesture: the sound may start
    // Round 11: the first side room has simple foes with no wind-up, so the side tells are watched in side_b.
    if (view === 'side') await page.evaluate(() => window.__hl.goto('side', 'side_b'));
    await page.evaluate(WATCH);
    const r = await page.evaluate(() => window.__watch(3000, Number(new URLSearchParams(location.search).get('skill') || 0.5), 0));
    checkTells('tells ' + view, r, NEED[view]);
    ok(r.counts.hit >= 1 && r.sparkMax >= 1, `tells ${view}: a hit starts a spark`, JSON.stringify(r.counts) + ' ' + r.sparkMax);
    ok(r.hitSound && r.hitSound.changed && r.hitSound.sparks >= 1, `tells ${view}: the hit has its sound and its spark on the same tick`, JSON.stringify(r.hitSound));
    ok(r.counts.kill === 0 || r.chips >= 4, `tells ${view}: a kill throws chips`, String(r.chips));
    ok(Object.values(r.seen).some((t) => t.lastSeen), `tells ${view}: a wind-up reaches its white last ticks`);
    // The hero stands still (a new room): each enemy of the room gets its turn, so each kind of attack is seen.
    await page.evaluate((v) => window.__hl.goto(v, v === 'side' ? 'demo_side' : undefined), view);   // round 11: side_a has no wind-ups
    const idle = await page.evaluate(() => window.__watch(1500, -1, 0));
    checkTells('tells ' + view + ' (hero idle)', idle, IDLE_NEED[view]);
    ok(idle.counts.hurt >= 1 && idle.sparkMax >= 1, `tells ${view} (hero idle): a blow on the hero starts a spark`, JSON.stringify(idle.counts));
    await ctx.close();
  }
}

// ------------------------------------------------------------------ the boss: a bot beats Latch-up, the win screen
if (ONLY.includes('boss')) {
  const { ctx, page } = await open('test&play&start=1&view=solid&scale=2&quality=low&seed=' + (process.env.BOSS_SEED || 3));
  // Round 15: the stack is awake (the core fits) in this save, so Latch-up is there.
  await page.evaluate(() => { const h = window.__hl; h.setProgress({ items: { sized_core: true } }); h.goto('solid'); });
  await page.keyboard.press('KeyK');
  await page.evaluate(WATCH);
  let s = await state(page);
  ok(s.view === 'solid' && s.foes.some((f) => f.type === 'latchup'), 'boss: the solid room with Latch-up', JSON.stringify(s.foes));
  // The fight in parts, so a picture can be taken at each part (SHOTS).
  const all = { seen: {}, order: [], counts: { hit: 0, kill: 0, hurt: 0 }, sparkMax: 0, chips: 0, hitSound: null };
  let ticks = 0, r = null, part = 0;
  const wantShot = ['latchup:rings', 'ring:ring', 'latchup:latch', 'column:column'];
  while (ticks < 30000) {
    r = await page.evaluate(() => window.__watch(120, 0.9, 0));
    ticks += r.ticks;
    for (const k of r.order) { if (!all.seen[k]) { all.seen[k] = r.seen[k]; all.order.push(k); if (wantShot.includes(k)) await shot(page, `boss_${String(++part).padStart(2, '0')}_${k.replace(':', '_')}`); } else { const a = all.seen[k], b = r.seen[k]; for (const f of ['wind', 'windPx', 'live', 'livePx']) if (a[f] < 0) a[f] = b[f]; a.lastSeen = a.lastSeen || b.lastSeen; } }
    for (const k of Object.keys(all.counts)) all.counts[k] += r.counts[k];
    all.sparkMax = Math.max(all.sparkMax, r.sparkMax); all.chips = Math.max(all.chips, r.chips); all.hitSound = all.hitSound || r.hitSound;
    if (r.status !== 'playing' || r.ui !== 'play' || r.ticks === 0) break;
  }
  checkTells('boss', all, ['latchup:rings', 'ring:ring']);
  ok(all.hitSound && all.hitSound.changed, 'boss: a hit on a foe has its sound on the same tick', JSON.stringify(all.hitSound));
  ok(r.status === 'won', 'boss: the bot beats Latch-up', JSON.stringify({ status: r.status, ui: r.ui, hp: r.hp, ticks, kills: r.kills }));
  ok(all.chips >= 4, 'boss: a kill throws chips', String(all.chips));
  await shot(page, 'boss_90_down');
  // The lot report comes after the hold.
  const win = await page.evaluate(() => { const h = window.__hl; let n = 0; while (h.ui.mode === 'play' && n < 400) { h.step(5); n += 5; } h.step(30); h.frame(); const st = h.state(); return { ui: st.ui, n, stats: st.save.stats, cleared: st.cleared, codex: st.save.codex }; });
  ok(win.ui === 'recap', 'boss: the win screen (the lot report) opens', JSON.stringify(win));
  ok(win.stats && win.stats.runs === 1 && win.stats.deaths === 0, 'boss: the save counts a cleared run', JSON.stringify(win.stats));
  await shot(page, 'boss_99_win');
  await ctx.close();
}

// ------------------------------------------------------------------ touch layout
if (ONLY.includes('touch')) {
  for (const [w, h] of [[390, 844], [320, 568], [844, 390]]) {
    const { ctx, page } = await open('test&play&start=1&fit=1&quality=low', { viewport: { width: w, height: h }, touch: true, dpr: 2 });
    const r = await page.evaluate(() => {
      const box = document.getElementById('hl-touch');
      // The picture, not the canvas: the canvas can cover the window, with the 480 x 270 picture at a whole scale in its centre.
      const el = document.getElementById('screen'), cb = el.getBoundingClientRect();
      const sc = Math.max(1, Math.floor(Math.min(el.width / 480, el.height / 270))), k = cb.width / el.width;
      const pw = Math.min(el.width, 480 * sc) * k, ph = Math.min(el.height, 270 * sc) * k;
      const cv = { left: cb.left + (cb.width - pw) / 2, top: cb.top + (cb.height - ph) / 2, width: pw, height: ph };
      const list = [...box.querySelectorAll('[data-control]')].map((el) => { const b = el.getBoundingClientRect(); return { id: el.dataset.control, x: b.left, y: b.top, w: b.width, h: b.height }; });
      return { shown: getComputedStyle(box).display !== 'none', list, cv: { x: cv.left, y: cv.top, w: cv.width, h: cv.height }, mode: window.__hl.touch.rects().mode };
    });
    const tag = `touch ${w}x${h}`;
    ok(r.shown && r.list.length === 10, `${tag}: the stick, seven buttons, turn (round 13) and pause are shown`, r.list.map((c) => c.id).join(' '));
    const small = r.list.filter((c) => c.w < 44 || c.h < 44);
    ok(small.length === 0, `${tag}: every control is at least 44 px`, JSON.stringify(small));
    const outside = r.list.filter((c) => c.x < 0 || c.y < 0 || c.x + c.w > w + 0.5 || c.y + c.h > h + 0.5);
    ok(outside.length === 0, `${tag}: every control is inside the window`, JSON.stringify(outside));
    const hit = (p, q2) => p.x < q2.x + q2.w && q2.x < p.x + p.w && p.y < q2.y + q2.h && q2.y < p.y + p.h;
    // Round buttons: the boxes of two neighbours on the diamond may touch at a corner, so circles are tested by centre distance.
    const over = [];
    for (let i = 0; i < r.list.length; i++) for (let j = i + 1; j < r.list.length; j++) {
      const p = r.list[i], q2 = r.list[j];
      const round = p.id !== 'pause' && q2.id !== 'pause';
      const d = Math.hypot(p.x + p.w / 2 - q2.x - q2.w / 2, p.y + p.h / 2 - q2.y - q2.h / 2);
      if (round ? d < (p.w + q2.w) / 2 - 0.5 : hit(p, q2)) over.push(p.id + '/' + q2.id);
    }
    ok(over.length === 0, `${tag}: no control lies over another`, over.join(' '));
    ok(r.cv.w <= w + 0.5 && r.cv.h <= h + 0.5 && r.cv.w >= Math.min(w, h * 16 / 9) * 0.7, `${tag}: the picture fits and uses the width`, JSON.stringify(r.cv));
    if (h > w) {
      const onPic = r.list.filter((c) => c.id !== 'pause' && hit(c, r.cv));
      ok(onPic.length === 0, `${tag}: in portrait no play control lies over the picture`, JSON.stringify(onPic));
    }
    // A touch on the attack button reaches the game: the needle swings. A touch on the stick moves the hero.
    const t = await page.evaluate(() => {
      const hl = window.__hl, box = document.getElementById('hl-touch');
      const el = (id) => box.querySelector(`[data-control="${id}"]`);
      const ev = (node, type, id, x, y) => node.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', bubbles: true, cancelable: true, clientX: x, clientY: y }));
      const ctxBefore = hl.state().audio.context;
      const a = el('attack').getBoundingClientRect();
      ev(el('attack'), 'pointerdown', 11, a.left + a.width / 2, a.top + a.height / 2);
      hl.step(4);
      const pose = hl.state().fighter.pose;
      ev(el('attack'), 'pointerup', 11, a.left + a.width / 2, a.top + a.height / 2);
      hl.step(40);
      const x0 = hl.state().fighter.x;
      const st = el('stick').getBoundingClientRect();
      ev(el('stick'), 'pointerdown', 12, st.right - 4, st.top + st.height / 2);
      hl.step(30);
      const x1 = hl.state().fighter.x;
      ev(el('stick'), 'pointerup', 12, st.right - 4, st.top + st.height / 2);
      hl.step(4);
      return { pose, moved: x1 - x0, ctxBefore };
    });
    ok(t.pose === 'attack1', `${tag}: a touch on ATTACK swings the needle`, JSON.stringify(t));
    ok(t.moved > 20, `${tag}: the stick moves the hero`, JSON.stringify(t));
    if (SHOTS) { await page.evaluate(() => window.__hl.frame()); await page.screenshot({ path: join(SHOTS, `touch_${w}x${h}.png`) }); }
    await ctx.close();
  }
}

// ------------------------------------------------------------------ sound starts on a gesture
// ------------------------------------------------------------------ the mouse on the Esc menu (full play)
// The player: "I should also be able to use the mouse on the esc menu". In full play with the real fit (?fit) in
// windows that are not 16:9: Esc, a click on CODEX opens the codex (it used to resume, the click being the attack);
// Esc back, a click on RESUME resumes; no menu click swings the needle. A left click in play still aims through the
// letterbox. A page point comes from the UI's click boxes and the renderer's own fit (the largest whole scale of the
// canvas's device px, centred).
if (ONLY.includes('mouse')) {
  for (const [w, hh, dpr] of [[1280, 800, 1], [390, 844, 2]]) {
    const { ctx, page } = await open('test&play&fit&quality=low&seed=3&start=1', { viewport: { width: w, height: hh }, dpr });
    const tag = `mouse ${w}x${hh}`;
    const toPage = (fx, fy) => page.evaluate(([x, y]) => {
      const el = document.getElementById('screen'), r = el.getBoundingClientRect();
      const s = Math.max(1, Math.floor(Math.min(el.width / 480, el.height / 270))), ox = Math.floor((el.width - 480 * s) / 2), oy = Math.floor((el.height - 270 * s) / 2);
      return { x: r.left + (ox + x * s) * r.width / el.width, y: r.top + (oy + y * s) * r.height / el.height };
    }, [fx, fy]);
    const rowAt = async (i) => { const b = await page.evaluate((k) => window.__hl.ui.hits().find((h) => h.kind === 'item' && h.i === k), i); return toPage(b.x + b.w / 2, b.y + b.h / 2); };
    const look = () => page.evaluate(() => { const h = window.__hl, s = h.state(); return { ui: s.ui, swings: s.run.swings, act: h.game.hero.act, attack: h.core.input.down('attack'), cursor: document.getElementById('screen').style.cursor }; });
    await page.evaluate(() => window.__hl.step(20));
    const s0 = await look();
    ok(s0.ui === 'play', `${tag}: the run is on`, JSON.stringify(s0));
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.__hl.step(3));
    const codex = await rowAt(1);
    await page.mouse.move(codex.x, codex.y);
    const hov = await page.evaluate(() => ({ ui: window.__hl.ui.mode, sel: window.__hl.ui.selected, cursor: document.getElementById('screen').style.cursor }));
    ok(hov.ui === 'pause' && hov.sel === 'codex' && hov.cursor === 'pointer', `${tag}: Esc pauses; the mouse over CODEX highlights it and shows the hand`, JSON.stringify(hov));
    await page.mouse.click(codex.x, codex.y);
    await page.evaluate(() => window.__hl.step(3));
    const s1 = await look();
    ok(s1.ui === 'codex' && s1.swings === s0.swings && !s1.attack, `${tag}: a click on CODEX opens the codex, and no swing`, JSON.stringify({ s0, s1 }));
    await shot(page, `mouse_codex_${w}`);
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.__hl.step(3));
    const back = await page.evaluate(() => ({ ui: window.__hl.ui.mode, sel: window.__hl.ui.selected }));
    ok(back.ui === 'pause' && back.sel === 'codex', `${tag}: Esc goes back to the pause menu on CODEX`, JSON.stringify(back));
    const resume = await rowAt(0);
    await page.mouse.click(resume.x, resume.y);
    await page.evaluate(() => window.__hl.step(4));
    const s2 = await look();
    ok(s2.ui === 'play' && s2.swings === s0.swings && s2.act !== 'attack' && !s2.attack && s2.cursor === '', `${tag}: a click on RESUME resumes; no swing; the normal cursor`, JSON.stringify(s2));
    // Esc, then a click in the bar outside the panel resumes as well.
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.__hl.step(3));
    const bar = await toPage(240, 6);
    await page.mouse.click(bar.x, bar.y);
    await page.evaluate(() => window.__hl.step(3));
    const s3 = await look();
    ok(s3.ui === 'play' && s3.swings === s0.swings, `${tag}: a click outside the pause panel resumes`, JSON.stringify(s3));
    // A left click in play aims the swing through the letterbox: left of a hero that faces right.
    const aim = await page.evaluate(() => {
      const h = window.__hl, g = h.game;
      h.views.side.spawnAt(330, 224); h.step(40); g.hero.ctrl.state.facing = 1; h.step(2);
      const cam = h.views.side.camera;
      return { fx: g.hero.x - 70 - Math.floor(cam.x), fy: g.hero.cy - Math.floor(cam.y), facing: g.hero.facing };
    });
    const ap = await toPage(aim.fx, aim.fy);
    await page.mouse.click(ap.x, ap.y);
    const aimed = await page.evaluate(() => { const h = window.__hl; h.step(1); return { facing: h.game.hero.facing, act: h.game.hero.act }; });
    ok(aim.facing === 1 && aimed.facing === -1 && aimed.act === 'attack', `${tag}: in play a left click left of the hero swings left (the aim maps through the letterbox)`, JSON.stringify({ aim, aimed }));
    await ctx.close();
  }
}

if (ONLY.includes('audio')) {
  {
    const { ctx, page } = await open('test&play&scale=2&quality=low');
    await page.evaluate(() => window.__hl.step(120));
    ok((await state(page)).audio.context === 'none', 'audio: 2 s on the title with no key: no AudioContext');
    await page.keyboard.press('Space');
    await page.evaluate(() => window.__hl.step(1, { jump: true }));
    await page.evaluate(() => window.__hl.step(30));
    await page.waitForTimeout(700);
    const a = await page.evaluate(() => { const st = window.__hl.audio.state(); const m = window.__hl.audio.meter('out', {}); return { ctx: st.context, bed: st.bed, song: st.song, wanted: st.wanted, peak: m.peak, ui: window.__hl.state().ui }; });
    ok(a.ctx === 'running', 'audio: the first key starts the context', JSON.stringify(a));
    ok(a.ui === 'play' && (a.song === 'package' || a.wanted === 'package' || a.bed === 'package'), 'audio: the side room bed is on', JSON.stringify(a));
    ok(a.peak > 0.001 && a.peak <= 0.98, 'audio: sound comes out and does not clip', String(a.peak));
    // A swing is heard as an effect: the play count goes up.
    const n = await page.evaluate(() => { const h = window.__hl, c0 = h.audio.state().counts; h.step(1, { attack: true }); h.step(8); const c1 = h.audio.state().counts; return { c0, c1 }; });
    ok(JSON.stringify(n.c0) !== JSON.stringify(n.c1), 'audio: a needle swing plays an effect', JSON.stringify(n.c1));
    await ctx.close();
  }
  {
    const { ctx, page } = await open('test&play&fit=1&quality=low', { viewport: { width: 390, height: 844 }, touch: true, dpr: 2 });
    ok((await state(page)).audio.context === 'none', 'audio (phone): no AudioContext before a tap');
    await page.touchscreen.tap(195, 300);
    await page.waitForTimeout(200);
    ok((await state(page)).audio.context === 'running', 'audio (phone): the first tap starts the context', (await state(page)).audio.context);
    await ctx.close();
  }
}

await browser.close();
if (errors.length) { failed++; console.log('FAIL page errors:\n  ' + [...new Set(errors)].slice(0, 8).join('\n  ')); } else { passed++; console.log('ok no page errors'); }
console.log(`play.e2e: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
