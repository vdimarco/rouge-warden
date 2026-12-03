// Hairline: enemy sheet pictures, one per view (round 6). Needs the site at SITE_URL (default 127.0.0.1:8765).
//   NODE_PATH=qa/browser/node_modules node qa/hairline/enemies.sheet.mjs [side plan solid]
//   OUT=<dir> (default games/hairline/refs/round6)   SCALE=4
// Each picture is the real room at SCALE with thirteen enemies placed by hand through window.__hl.game: the four types
// in columns (killer particle, via void, SEU strike, hot carrier), and three rows: at rest, in the wind-up (tell 0.6), and hit (entity.flash 5: white and pushed 2 px; a fourth via void
// stands below at half hp with no flash, so its cracked rim shows). The solid picture also has Latch-up. The game is not stepped after the
// placing, only views/actors.js, so every enemy holds its pose. Files: enemies_<view>.png, and for the solid room
// boss_<state>.png (rest at gain 0.2, wind-up of the rings, phase 2 at gain 0.6, phase 3 latched, staggered, hit).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire(new URL('../browser/', import.meta.url))('playwright')); }

const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const OUT = process.env.OUT || new URL('../../games/hairline/refs/round6/', import.meta.url).pathname;
const SCALE = Number(process.env.SCALE || 4);
const VIEWS = process.argv.slice(2).length ? process.argv.slice(2) : ['side', 'plan', 'solid'];
mkdirSync(OUT, { recursive: true });
const exe = process.env.CHROME || process.env.CHROMIUM_PATH || process.env.CHROME_PATH || undefined;
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

// Where the grid goes in each room (game px): the place of the first enemy, the step between columns and rows.
const GRID = {
  side: { x: 150, y: 112, dx: 46, dy: 34, vx: 150, vdx: 46 },
  plan: { x: 150, y: 84, dx: 50, dy: 40 },
  solid: { x: 10, y: 222, dx: 27, dy: 36, rows: [222, 258, 348, 384] },
};
export const BOSS_STATES = [
  ['rest', { pose: 'idle', gain: 0.2, bossPhase: 1 }],
  ['windup', { pose: 'windup', move: 'rings', tell: 0.6, poseT: 14, gain: 0.45, bossPhase: 1 }],
  ['phase2', { pose: 'idle', gain: 0.6, bossPhase: 2 }],
  ['phase3_latched', { pose: 'latched', gain: 1, bossPhase: 3 }],
  ['stagger', { pose: 'stagger', gain: 0, bossPhase: 2 }],
  ['hit', { pose: 'idle', gain: 0.5, bossPhase: 2, flash: 5 }],
];

for (const view of VIEWS) {
  const ctx = await browser.newContext({ viewport: { width: 480 * SCALE, height: 270 * SCALE } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(view + ': ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(view + ': ' + m.text()); });
  await page.goto(`${SITE}/hairline/?test&play&start=1&view=${view}&scale=${SCALE}&quality=high&seed=3`);
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1' && window.__hl && window.__hl.game, null, { timeout: 90000 });
  const info = await page.evaluate(({ view, g }) => {
    const h = window.__hl, game = h.game;
    h.step(34);                 // past the spawn print of the room's own foes
    // The room's own foes leave the picture. The boss stays.
    for (const e of game.entities) if (e.kind === 'enemy') { e.x = -900; e.y = -900; e.px = e.x; e.py = e.y; }
    const types = ['killer_particle', 'via_void', 'seu_strike', 'hot_carrier'];
    const made = [];
    for (let row = 0; row < 3; row++) for (let c = 0; c < 4; c++) {
      const e = game.spawnEnemy(types[c], g.x + c * g.dx, g.rows ? g.rows[row] : g.y + row * g.dy);
      made.push(e);
      e.pose = row === 1 ? 'windup' : 'patrol'; e.state = e.pose; e.tell = row === 1 ? 0.6 : 0; e.poseT = 12; e.size = 0.8;
      e.tx = 0.8; e.ty = c === 3 ? -0.6 : 0.6; e.vx = 60; e.vy = c === 3 && row === 0 ? 40 : -20; e.px = e.x - e.vx / 60; e.py = e.y - e.vy / 60;
      // In the side room a via void sits on the floor under its spawn place: the three stand side by side there.
      if (view === 'side' && c === 1) { e.x = g.vx + row * g.vdx; e.px = e.x; }
      if (row === 2) { e.flash = 5; e.hp = Math.floor(e.hpMax * 0.45); }
    }
    // A fourth via void: at half hp and not flashing, so the cracked rim shows.
    const v = game.spawnEnemy('via_void', view === 'side' ? g.vx + 3 * g.vdx : g.x + g.dx, g.rows ? g.rows[3] : g.y + 3 * g.dy);
    v.pose = 'patrol'; v.state = v.pose; v.size = 1; v.hp = Math.floor(v.hpMax * 0.45); v.px = v.x; v.py = v.y;
    made.push(v);
    window.__sheet = made;
    for (let i = 0; i < 14; i++) h.actors.step(game, 1 / 60);
    h.frame();
    return { hero: { x: game.hero.x, y: game.hero.y }, n: made.length, boss: !!game.boss };
  }, { view, g: GRID[view] });
  await page.locator('#screen').screenshot({ path: join(OUT, `enemies_${view}.png`) });
  console.log('ok', view, JSON.stringify(info));
  if (view === 'solid' && info.boss) {
    for (const [name, st] of BOSS_STATES) {
      await page.evaluate((st) => {
        const h = window.__hl, game = h.game, b = game.boss.e;
        for (const e of window.__sheet) { e.x = -900; e.y = -900; e.px = e.x; e.py = e.y; }
        b.flash = 0; b.move = ''; b.tell = 0; b.poseT = 0;
        Object.assign(b, st); b.state = b.pose;
        for (let i = 0; i < 40; i++) h.actors.step(game, 1 / 60);
        h.frame();
      }, st);
      await page.locator('#screen').screenshot({ path: join(OUT, `boss_${name}.png`) });
      console.log('ok boss', name);
    }
  }
  await ctx.close();
}
await browser.close();
if (errors.length) { console.log('FAIL errors:\n' + errors.slice(0, 10).join('\n')); process.exit(1); }
console.log('enemy sheets written to ' + OUT);
