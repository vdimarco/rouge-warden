// Hairline: can the player see what to find and use? (user: "I don't see the machine" ... "all"). Full play in test
// mode (?test&play&start=1). Needs the site at SITE_URL (default 127.0.0.1:8765).
//   NODE_PATH=qa/browser/node_modules node qa/hairline/see.e2e.mjs
//   ONLY=start,edge,hide,still,items,plan,solid   SHOTS=<dir> keeps the pictures (see_*.png)
// Checks:
//   start  at the start the objective marker (game/goal.js) is drawn over the Tender: yellow arrow pixels in the
//          frame where the state says, the Tender's amber rim, and the arrow over the Tender's place.
//   edge   the goal off screen in the same room: an arrow at the screen edge that points toward it (the Tender far
//          to the left, the capacitor up and to the right).
//   hide   no arrow in the pause menu, in a talk, or in the death frames.
//   still  the arrow bobs; with reduced motion it keeps still.
//   items  the capacitor and the print key show a name tag when the hero is near (text pixels over them).
//   plan   the plan room: the arrow is on the Keep Lens.
//   solid  the Gate Deck: the arrow is on the core; a hero behind the big core is drawn over it as an outlined
//          silhouette; a hero in front is not; the socket has its blinking lamps.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire(new URL('../browser/', import.meta.url))('playwright')); }

const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const ONLY = (process.env.ONLY || 'start,edge,hide,still,items,plan,solid').split(',');
const SHOTS = process.env.SHOTS || join(tmpdir(), 'hairline-see');
mkdirSync(SHOTS, { recursive: true });
const exe = process.env.CHROME || process.env.CHROMIUM_PATH || process.env.CHROME_PATH || undefined;
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

let passed = 0, failed = 0;
const errors = [];
function ok(cond, name, detail = '') {
  if (cond) { passed++; console.log('ok ' + name); } else { failed++; console.log('FAIL ' + name + (detail ? ': ' + detail : '')); }
}
async function open(query, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1, reducedMotion: opts.reduce ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(query + ': ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(query + ': ' + m.text()); });
  await page.goto(`${SITE}/hairline/?${query}`);
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1' && window.__hl, null, { timeout: 90000 });
  return { ctx, page };
}
const PLAY = 'test&play&start=1&scale=2&quality=low';
const shot = (page, name) => page.locator('#screen').screenshot({ path: join(SHOTS, 'see_' + name + '.png') });
// Draw a frame, then count the pixels of a kind in a box of the frame (480 x 270 px). kind: 'mark' (the arrow's
// warm yellow #ffd36b), 'amber' (#ffb23d, the Tender's rim), 'text' (a tag's light text), 'cyan' (the x-ray line).
const look = (page, box) => page.evaluate((box) => {
  const h = window.__hl; h.frame();
  const s = h.state(), px = h.pixels(0, 0, 480, 270), n = { mark: 0, amber: 0, text: 0, cyan: 0 };
  const b = box === 'goal' ? { x: s.goal.x - 8, y: s.goal.y - 14, w: 17, h: 18 } : box;
  for (let y = Math.max(0, b.y); y < Math.min(270, b.y + b.h); y++) for (let x = Math.max(0, b.x); x < Math.min(480, b.x + b.w); x++) {
    const i = (y * 480 + x) * 4, r = px[i], g = px[i + 1], bl = px[i + 2];
    if (r > 235 && g > 190 && g < 235 && bl > 80 && bl < 140) n.mark++;
    if (r > 235 && g > 160 && g < 190 && bl < 90) n.amber++;
    if (r > 200 && g > 200 && bl > 190) n.text++;
    if (r < 120 && g > 200 && bl > 230) n.cyan++;
  }
  return { goal: s.goal, n, cam: s.camera, room: s.room, view: s.view, xray: s.xray, core: s.core };
}, box);

// ------------------------------------------------------------------ the start: the marker on the Tender
if (ONLY.includes('start')) {
  const { ctx, page } = await open(PLAY);
  await page.evaluate(() => window.__hl.step(20));
  const r = await look(page, 'goal');
  const T = { x: 112 - Math.floor(r.cam.x), y: 224 - Math.floor(r.cam.y) };
  ok(r.room === 'side_a' && r.goal.kind === 'tender' && r.goal.name === 'TENDER' && r.goal.drawn && r.goal.on, 'start: the goal is the Tender and its marker is drawn on screen', JSON.stringify(r.goal));
  ok(Math.abs(r.goal.x - T.x) <= 1 && r.goal.y < T.y - 60 && r.goal.y > T.y - 90, 'start: the arrow is over the Tender', JSON.stringify({ goal: r.goal, tender: T }));
  ok(r.n.mark >= 12, 'start: the arrow is drawn in the frame (warm yellow pixels where the state says)', JSON.stringify(r.n));
  const rim = await look(page, { x: T.x - 16, y: T.y - 46, w: 32, h: 34 });
  ok(rim.n.amber >= 12, 'start: the Tender has its amber rim', JSON.stringify(rim.n));
  const tag = await look(page, { x: T.x - 24, y: T.y - 64, w: 48, h: 11 });
  ok(tag.n.amber >= 10, 'start: the TENDER tag shows from the spawn point', JSON.stringify(tag.n));
  await shot(page, 'start');
  await ctx.close();
}

// ------------------------------------------------------------------ the goal off screen: the edge arrow
if (ONLY.includes('edge')) {
  const { ctx, page } = await open(PLAY);
  await page.evaluate(() => { const h = window.__hl; h.views.side.spawnAt(600, 224); h.step(90); });
  let r = await look(page, 'goal');
  ok(r.goal.kind === 'tender' && r.goal.drawn && !r.goal.on && r.goal.dir === 4 && r.goal.x <= 12, 'edge: the Tender off screen to the left: an arrow at the left edge points west', JSON.stringify({ goal: r.goal, cam: r.cam }));
  ok(r.n.mark >= 10, 'edge: the edge arrow is drawn in the frame', JSON.stringify(r.n));
  await shot(page, 'edge_tender');
  // The capacitor: at the top of the shaft in the Test Keys, far above and to the right of the hatch.
  r = await page.evaluate(() => {
    const h = window.__hl;
    h.setProgress({ quests: { sweep: 'done', capacitor: 'active' }, relics: { gecko_pads: true }, xp: 20 });
    h.goto('side', 'side_b'); h.views.side.spawnAt(72, 224); h.step(90); h.frame();
    return h.state().goal;
  });
  const r2 = await look(page, 'goal');
  ok(r.kind === 'item' && r.name === 'SPARE CAPACITOR' && r.drawn && !r.on && (r.dir === 7 || r.dir === 0 || r.dir === 6), 'edge: the capacitor off screen up and right: the arrow at the edge points to it', JSON.stringify(r));
  ok(r2.n.mark >= 10, 'edge: that arrow is drawn', JSON.stringify(r2.n));
  await shot(page, 'edge_capacitor');
  // Another room's goal: the hatch on to it.
  r = await page.evaluate(() => { const h = window.__hl; h.goto('side', 'side_a'); h.views.side.spawnAt(124, 224); h.step(20); h.frame(); return h.state().goal; });
  ok(r.kind === 'door' && r.now.x === 584, 'edge: in the scribe line the marker is on the hatch toward the Test Keys', JSON.stringify(r));
  await ctx.close();
}

// ------------------------------------------------------------------ hidden in menus, talks and the death frames
if (ONLY.includes('hide')) {
  const { ctx, page } = await open(PLAY);
  await page.evaluate(() => window.__hl.step(20));
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__hl.step(3));
  let r = await look(page, { x: 0, y: 0, w: 1, h: 1 });
  const mode = await page.evaluate(() => window.__hl.state().ui);
  ok(mode === 'pause' && !r.goal.drawn, 'hide: no marker under the pause menu', JSON.stringify({ mode, goal: r.goal }));
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__hl.step(30));
  r = await look(page, { x: 0, y: 0, w: 1, h: 1 });
  ok(r.goal.drawn, 'hide: the marker is back after the menu', JSON.stringify(r.goal));
  // At the Tender: the talk prompt takes the arrow's place; in the talk nothing shows.
  r = await page.evaluate(() => { const h = window.__hl; h.views.side.spawnAt(124, 224); h.step(10); h.frame(); return h.state(); });
  ok(r.tender && !r.goal.drawn, 'hide: at the Tender the talk prompt shows, not the arrow', JSON.stringify(r.goal));
  await page.keyboard.press('KeyE'); await page.evaluate(() => window.__hl.step(2));
  r = await page.evaluate(() => { const h = window.__hl; h.frame(); return h.state(); });
  ok(r.talk && !r.goal.drawn, 'hide: no marker in a talk', JSON.stringify(r.goal));
  await page.evaluate(() => { const h = window.__hl; h.views.side.spawnAt(300, 224); h.step(10); h.hurt(1000); h.step(5); });
  r = await look(page, { x: 0, y: 0, w: 1, h: 1 });
  const dead = await page.evaluate(() => { const s = window.__hl.state(); return s.fighter.act + ' ' + s.run.status; });
  ok(!r.goal.drawn, 'hide: no marker in the death frames', dead + ' ' + JSON.stringify(r.goal));
  await ctx.close();
}

// ------------------------------------------------------------------ reduced motion
if (ONLY.includes('still')) {
  const ys = async (reduce) => {
    const { ctx, page } = await open(PLAY, { reduce });
    const out = await page.evaluate(() => { const h = window.__hl, a = []; h.step(5); for (let i = 0; i < 12; i++) { h.step(3); h.frame(); a.push(h.state().goal.y); } return a; });
    await ctx.close();
    return new Set(out).size;
  };
  const moving = await ys(false), still = await ys(true);
  ok(moving > 1, 'still: the arrow bobs', String(moving));
  ok(still === 1, 'still: with reduced motion the arrow keeps still', String(still));
}

// ------------------------------------------------------------------ name tags on things to take
if (ONLY.includes('items')) {
  const { ctx, page } = await open(PLAY);
  // The capacitor at the top of the shaft: hang the hero beside it (the game's hero, held in the air).
  const near = await page.evaluate(() => {
    const h = window.__hl;
    h.setProgress({ quests: { sweep: 'done', capacitor: 'active' }, relics: { gecko_pads: true }, xp: 20 });
    // Held in the air beside the ledge for a second and a half, so the camera comes up to it.
    h.goto('side', 'side_b');
    for (let i = 0; i < 90; i++) { h.views.side.spawnAt(556, 80); h.game.hero.ctrl.spawn(556, 80); h.step(1); }
    h.frame();
    const s = h.state();
    return { cam: s.camera, has: s.save.progress.items.capacitor === true, hero: s.fighter };
  });
  const cx = 592 - Math.floor(near.cam.x), cy = 64 - Math.floor(near.cam.y);
  // Over the capacitor, or under it when over it would run into the HUD rows.
  const up = cy - 54 >= 22, tag = await look(page, { x: cx - 50, y: up ? cy - 56 : cy + 2, w: 100, h: 14 });
  ok(!near.has && tag.n.cyan >= 10, 'items: the capacitor shows its name when the hero is near (under it, clear of the HUD rows, at the top of the shaft)', JSON.stringify({ n: tag.n, up, near }));
  await shot(page, 'item_capacitor');
  // The print key of the cluster on the floor of the Bond Pad.
  const k = await page.evaluate(() => {
    const h = window.__hl;
    h.setProgress({ quests: { sweep: 'done', capacitor: 'done', cluster: 'active' }, relics: { gecko_pads: true, prism: true }, items: { capacitor: true }, xp: 20 });
    h.goto('side', 'demo_side'); h.views.side.spawnAt(200, 224); h.step(5);
    const g = h.game.guardian; g.hp = 1; h.game.hero.ctrl.spawn(g.x - 14, 224); h.step(2);
    for (let i = 0; i < 200 && !h.state().key; i++) { h.game.guardian.hp = 0; h.step(1, { attack: i % 6 === 0 }); }
    const key = h.state().key;
    if (key) { h.views.side.spawnAt(key.x - 40, 224); h.game.hero.ctrl.spawn(key.x - 40, 224); h.step(2); }
    h.frame();
    const s = h.state();
    return { key, goal: s.goal, cam: s.camera };
  });
  ok(k.key && k.goal.kind === 'key', 'items: the dropped print key is the goal', JSON.stringify(k));
  if (k.key) {
    const t2 = await look(page, { x: k.key.x - Math.floor(k.cam.x) - 40, y: k.key.y - Math.floor(k.cam.y) - 56, w: 80, h: 14 });
    ok(t2.n.text + t2.n.cyan + t2.n.mark >= 6 || t2.n.text >= 1, 'items: the print key shows its name when the hero is near', JSON.stringify(t2.n));
    await shot(page, 'item_key');
  }
  await ctx.close();
}

// ------------------------------------------------------------------ the plan room
if (ONLY.includes('plan')) {
  const { ctx, page } = await open(PLAY);
  await page.evaluate(() => { const h = window.__hl; h.goto('plan'); h.step(20); });
  const r = await look(page, 'goal');
  ok(r.view === 'plan' && r.goal.kind === 'item' && r.goal.name === 'KEEP LENS' && r.goal.drawn && r.goal.on, 'plan: the arrow is on the Keep Lens', JSON.stringify(r.goal));
  ok(Math.abs(r.goal.x - 120) <= 1 && r.goal.y < 216 - 1 - 20, 'plan: over the lens on the floor', JSON.stringify(r.goal));
  ok(r.n.mark >= 12, 'plan: the arrow is drawn', JSON.stringify(r.n));
  await shot(page, 'plan');
  await ctx.close();
}

// ------------------------------------------------------------------ the Gate Deck: core, socket, the hero behind the core
if (ONLY.includes('solid')) {
  const { ctx, page } = await open(PLAY);
  const put = (x, y) => page.evaluate(([x, y]) => { const h = window.__hl; h.views.solid.spawnAt(x - 50, 0, y - 220); h.game.hero.ctrl.spawn(x, y); h.step(2); h.frame(); return h.state(); }, [x, y]);
  await page.evaluate(() => { const h = window.__hl; h.goto('solid', 'solid_gate', { x: 14, y: 0, z: 150 }); h.step(20); });
  // Beside the pad the core is in reach and its LIFT prompt takes the arrow's place; a step away, the arrow shows.
  let s = await page.evaluate(() => { const h = window.__hl; h.frame(); return h.state(); });
  ok(s.core.near && !s.goal.drawn, 'solid: in reach of the core the lift prompt shows, not the arrow', JSON.stringify({ near: s.core.near, goal: s.goal }));
  await put(80, 420);
  let r = await look(page, 'goal');
  ok(r.goal.kind === 'core' && r.goal.drawn, 'solid: the arrow is on the Gate Deck\'s core', JSON.stringify(r.goal));
  ok(r.n.mark >= 10, 'solid: the arrow is drawn', JSON.stringify(r.n));
  await shot(page, 'gate_core');
  // Behind the big core (smaller x + z than the core, on its screen box): the x-ray silhouette.
  s = await put(5, 290);
  ok(s.xray === true, 'solid: a hero behind the big core is drawn over it as a silhouette', JSON.stringify({ xray: s.xray, hero: s.hero }));
  const o = await page.evaluate(() => { const v = window.__hl.views.solid, c = v.camera; return { x: v.heroOrigin().x - Math.floor(c.x), y: v.heroOrigin().y - Math.floor(c.y) }; });
  r = await look(page, { x: o.x - 12, y: o.y - 34, w: 24, h: 36 });
  ok(r.n.cyan >= 8, 'solid: the silhouette has its cyan line in the frame', JSON.stringify({ n: r.n, o }));
  await shot(page, 'gate_xray');
  s = await put(30, 370);
  ok(s.xray === false, 'solid: a hero in front of the core is drawn as always', JSON.stringify({ xray: s.xray, hero: s.hero }));
  // Lift the core: the goal is the socket, and its lamps blink.
  s = await page.evaluate(() => { const h = window.__hl; h.views.solid.spawnAt(30 - 50, 0, 346 - 220); h.game.hero.ctrl.spawn(30, 346); h.game.hero.ctrl.state.facing8 = 6; h.step(2); h.step(1, { turn: true }); h.step(3); h.frame(); return h.state(); });
  ok(s.core.held && s.goal.kind === 'socket' && s.goal.drawn, 'solid: with the core held the arrow is on the socket', JSON.stringify({ core: s.core, goal: s.goal }));
  const lamps = await page.evaluate(() => { const out = []; window.__hl.views.solid.socketLamps(out, 0, -3, 14, 0); return out.length; });
  ok(lamps === 4, 'solid: the socket has four corner lamps', String(lamps));
  await shot(page, 'gate_socket');
  await ctx.close();
}

await browser.close();
if (errors.length) { failed++; console.log('FAIL page errors:\n  ' + errors.slice(0, 10).join('\n  ')); }
console.log(`see.e2e: ${passed} passed, ${failed} failed (pictures in ${SHOTS})`);
process.exit(failed ? 1 : 0);
