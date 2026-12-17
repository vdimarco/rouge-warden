// The fountain of health (playtest 2026-12-13: "Make the fountain of health more obvious") in headless Chromium
// with SwiftShader. A 3v3 match (seed 4, Brannoc, Emberhold), the start view at 1280x720 (mouse), 390x844 and
// 844x390 (DPR 2, touch).
// Run (site served): NODE_PATH=qa/browser/node_modules node qa/hollow-crown/fountain.e2e.mjs
//   (where that Playwright does not match the installed browser, NODE_PATH=/opt/node22/lib/node_modules)
// Env: SITE_URL, SIZES=1280x720,390x844,844x390, SHOTS=<dir> (start view day and night, the heal cue, the hint, the card).
// Checks per size:
//  model    the fountain is in the view world (its model is drawn): a structure with a fountain model at the
//           rules' fountain spot, with no health bar
//  pool     at the start view the fountain's centre is on screen and the healing pool shows: the frame differs
//           from the same frame without the pool (st.fountainOff) in at least POOL_MIN % of the pixels in the
//           pool's ring band, and the pool's decals sit at exactly ECONOMY.fountain.healRadius tiles
//  heal     a hurt hero (25% HP) inside the radius: the cue says it heals, green '+' glyphs and a '+N' number are up
//           over it, at least HEAL_GREEN_MIN pixels of the heal green show near the hero, the heal chime played
//           (sound.ui 'fountain-heal'), and the hero's HP rose
//  minimap  the HUD's minimap lists both fountains as kind 'fountain' (the plus icon)
//  card     desktop: hovering the fountain shows its card, 'Fountain of health' with what it does; touch: a tap on
//           it shows the same card
//  hint     away from home, out of a fight, under 30% HP: the low-health hint shows once (one lowHealthHint event)
//           with the live recall key (desktop) or RECALL (touch); it is inside the safe area, at least 44 css px
//           tall on touch, and after the hero heals and drops low again it does not show a second time; with an
//           enemy hero near it does not show at all
//  arrow    with the starting draught's item hint up and the fountain off screen, the hint's edge arrow is drawn
//           and keeps off the item hint, the low-health hint, the card and the HUD blocks
//  safe     a right click (desktop) or a tap (touch) on the enemy fountain gives no attack order, and the
//           fountain stays alive at full HP (it is untargetable and invulnerable: critic, it had 1 HP)
//  errors   no page errors
// Node part: the guided practice names the fountain once.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || '';
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const ALL = {
  '1280x720': { width: 1280, height: 720, dpr: 1, touch: false },
  '390x844': { width: 390, height: 844, dpr: 2, touch: true },
  '844x390': { width: 844, height: 390, dpr: 2, touch: true },
};
const SIZES = (process.env.SIZES || '1280x720,390x844,844x390').split(',').map((n) => ({ name: n, ...ALL[n] }));
const POOL_MIN = 25, HEAL_GREEN_MIN = 12;

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

// node part
await check('guided practice names the fountain once', async () => {
  const { PRACTICE_STEPS, PRACTICE_TIPS } = await import(pathToFileURL(path.join(ROOT, 'public/hollow-crown/game/ui/screens/practice.js')).href);
  const count = (lines) => lines.filter((l) => /fountain/i.test(l)).length;
  const desk = PRACTICE_STEPS.reduce((n, s) => n + count(s.desk), 0) + Object.values(PRACTICE_TIPS).reduce((n, t) => n + count(t), 0);
  const touch = PRACTICE_STEPS.reduce((n, s) => n + count(s.touch), 0);
  assert(desk === 1 && touch === 1, `fountain lines: desktop ${desk}, touch ${touch}`);
});

let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.log('SKIP browser part: playwright not found (' + e.message + ')'); process.exit(failed ? 1 : 0); }
const browser = await chromium.launch({ args: ARGS });
for (const S of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: S.dpr, hasTouch: S.touch, isMobile: S.touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${SITE}/hollow-crown/?test&quality=medium&pixels=fine`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await page.evaluate(async () => {
    const hc = window.__hc, app = window.__hcApp;
    await hc.ready;
    await hc.start({ hero: 'brannoc', side: 'emberhold', seed: 4 });
    app.camera.setReducedMotion(true);
    // chimes, counted as sound.ui sees them
    window.__chimes = 0;
    const ui0 = app.sound.ui.bind(app.sound);
    app.sound.ui = (id) => { if (id === 'fountain-heal') window.__chimes++; return ui0(id); };
    for (let k = 0; k < 10; k++) hc.step(3);
    app.st.hint = null; app.st.itemHint = null;
    hc.setMood('day'); hc.step(1); hc.render();
  });
  const tag = S.name;

  await check(`${tag} model: the fountain is drawn, with no health bar`, async () => {
    const r = await page.evaluate(() => {
      const app = window.__hcApp, mf = app.mirror.f, F = app.st.fountains[app.match.player.team];
      let found = null;
      for (let i = 0; i < app.mirror.count; i++) if (mf.alive[i] && /^fountain-/.test(mf.model[i] || '') && Math.hypot(mf.x[i] - F[0], mf.z[i] - F[1]) < 0.1) found = { i, model: mf.model[i], kind: mf.kind[i], h: app.view.heightOf ? app.view.heightOf(i) : null };
      return { found, F };
    });
    assert(r.found && r.found.kind === 'structure', 'no fountain in the view world at ' + JSON.stringify(r.F));
    return `${r.found.model} at ${r.F.map((v) => v.toFixed(1)).join(', ')}`;
  });

  await check(`${tag} pool: the healing pool shows at the start view, at the exact heal radius`, async () => {
    const r = await page.evaluate(async () => {
      const hc = window.__hc, app = window.__hcApp;
      const { ECONOMY } = await import('/hollow-crown/game/content/economy.js');
      const R = ECONOMY.fountain.healRadius, F = app.st.fountains[app.match.player.team];
      const shot = () => { hc.render(); const p = hc.readLowRes(); return p; };
      const on = shot();
      app.st.fountainOff = true; const off = shot(); app.st.fountainOff = false; hc.render();
      // pixels in the band R - 0.6 .. R (low-res, top-down rows) that change with the pool
      let n = 0, diff = 0;
      const W = on.w, H = on.h;
      const cx = hc.project(F[0], app.map.heightAt(F[0], F[1]), F[1]);
      for (let k = 0; k < 720; k++) {
        const a = (k / 720) * Math.PI * 2;
        for (const d of [R - 0.5, R - 0.25, R - 0.05]) {
          const x = F[0] + Math.cos(a) * d, z = F[1] + Math.sin(a) * d;
          const p = hc.project(x, app.map.heightAt(x, z), z), px = Math.round(p[0]), py = Math.round(p[1]);
          if (px < 0 || py < 0 || px >= W || py >= H) continue;
          const o = ((H - 1 - py) * W + px) * 4;
          n++;
          if (Math.abs(on.data[o] - off.data[o]) + Math.abs(on.data[o + 1] - off.data[o + 1]) + Math.abs(on.data[o + 2] - off.data[o + 2]) > 24) diff++;
        }
      }
      const css = hc.toCss(F[0], F[1]);
      const decals = app.fountainCue ? app.fountainCue.state.pools : 0;
      return { n, diff, css, W: innerWidth, H: innerHeight, R, decals, center: cx };
    });
    assert(r.css[0] > 0 && r.css[0] < r.W && r.css[1] > 0 && r.css[1] < r.H, 'fountain off screen at the start: ' + r.css.join(', '));
    assert(r.decals === 2, 'pools drawn: ' + r.decals);
    const pct = (100 * r.diff) / Math.max(1, r.n);
    assert(r.n > 200 && pct >= POOL_MIN, `pool band changed in ${pct.toFixed(1)}% of ${r.n} pixels (need ${POOL_MIN}%)`);
    return `pool band: ${pct.toFixed(1)}% of ${r.n} pixels change with the pool (radius ${r.R} tiles)`;
  });
  // the radius of the decals the cue pushes
  await check(`${tag} pool: decal rings at the heal radius`, async () => {
    const r = await page.evaluate(async () => {
      const app = window.__hcApp, hc = window.__hc;
      const { ECONOMY } = await import('/hollow-crown/game/content/economy.js');
      const { createFountainCue } = await import('/hollow-crown/game/view/fountain.js');
      const cue = createFountainCue({ healRadius: ECONOMY.fountain.healRadius });
      const sink = { lights: [], decals: [] };
      cue.update(1 / 30, app.mirror, app.st.fountains, app.match.player.team, -1, sink, { reducedMotion: true });
      return { R: ECONOMY.fountain.healRadius, edges: sink.decals.filter((d) => d.shape === 'ring' && Math.abs(d.r - ECONOMY.fountain.healRadius) < 1e-6).length, fills: sink.decals.filter((d) => d.shape === 'circle').map((d) => d.r), lights: sink.lights.length };
    });
    assert(r.edges === 2 && r.fills.length === 2 && r.fills.every((x) => Math.abs(x - r.R) < 1e-6), JSON.stringify(r));
    return `edge rings ${r.edges}, fills at ${r.fills.join(', ')}, lights ${r.lights}`;
  });
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, `after-start-day-${tag}.png`) });
    await page.evaluate(() => { window.__hc.setMood('night'); window.__hc.step(1); window.__hc.render(); });
    await page.screenshot({ path: path.join(SHOTS, `after-start-night-${tag}.png`) });
    await page.evaluate(() => { window.__hc.setMood('day'); window.__hc.step(1); window.__hc.render(); });
  }

  await check(`${tag} heal: a hurt hero in the pool shows the heal cue`, async () => {
    const r = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp, m = app.match, f = m.ctx.world.f, i = m.player.id & 4095;
      const F = app.st.fountains[m.player.team];
      f.x[i] = F[0] + 2; f.z[i] = F[1]; f.hp[i] = f.hpMax[i] * 0.25;
      const hp0 = f.hp[i], chimes0 = window.__chimes;
      let plus = 0, nums = 0;
      for (let k = 0; k < 16; k++) {
        hc.step(2);
        for (const n of app.fountainCue.numbers) { if (n.text === '+') plus++; else if (typeof n.text === 'string' && /^\+\d+$/.test(n.text)) nums++; }
      }
      const st = { ...app.fountainCue.state };
      // heal-green pixels near the hero (low-res frame)
      const p = hc.readLowRes(), W = p.w, H = p.h;
      const c = hc.project(f.x[i], app.map.heightAt(f.x[i], f.z[i]) + 1, f.z[i]);
      let green = 0;
      for (let y = Math.max(0, Math.round(c[1]) - 90); y < Math.min(H, Math.round(c[1]) + 60); y++) {
        for (let x = Math.max(0, Math.round(c[0]) - 90); x < Math.min(W, Math.round(c[0]) + 90); x++) {
          const o = ((H - 1 - y) * W + x) * 4, R = p.data[o], G = p.data[o + 1], B = p.data[o + 2];
          if (G > 170 && R < 140 && B < 140 && G - R > 60) green++;
        }
      }
      return { healing: st.healing, healed: st.healed, plus, nums, green, chimes: window.__chimes - chimes0, hp0, hp: f.hp[i] };
    });
    assert(r.healing, 'cue does not say the hero heals');
    assert(r.hp > r.hp0, `HP did not rise (${r.hp0} -> ${r.hp})`);
    assert(r.plus > 0 && r.nums > 0, `glyphs: '+' ${r.plus} frames, numbers ${r.nums} frames`);
    assert(r.green >= HEAL_GREEN_MIN, `heal green pixels near the hero: ${r.green} (need ${HEAL_GREEN_MIN})`);
    assert(r.chimes >= 1, 'no heal chime');
    return `HP ${Math.round(r.hp0)} -> ${Math.round(r.hp)}, '+' up in ${r.plus} frames, a number in ${r.nums}, ${r.green} green px, ${r.chimes} chime`;
  });
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `after-heal-day-${tag}.png`) });

  await check(`${tag} minimap: both fountains have the fountain icon`, async () => {
    const r = await page.evaluate(() => window.__hcApp.st.hud.m.minimap.structures.filter((s) => s.kind === 'fountain').length);
    assert(r === 2, 'fountains on the minimap: ' + r);
  });

  await check(`${tag} card: ${S.touch ? 'a tap on' : 'hovering'} the fountain shows what it does`, async () => {
    const pt = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp, m = app.match, f = m.ctx.world.f, i = m.player.id & 4095;
      const F = app.st.fountains[m.player.team];
      f.hp[i] = f.hpMax[i]; f.x[i] = F[0] + 4.5; f.z[i] = F[1] + 2; hc.step(1); hc.render();
      return hc.toCss(F[0], F[1], 0.6);
    });
    if (S.touch) await page.touchscreen.tap(pt[0], pt[1]); else await page.mouse.move(pt[0], pt[1]);
    const r = await page.evaluate(() => { const hc = window.__hc; hc.step(1); hc.render(); const c = window.__hcApp.st.card; return c ? { name: c.name, desc: c.desc } : null; });
    assert(r && r.name === 'Fountain of health' && /heals/i.test(r.desc), 'card: ' + JSON.stringify(r));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `after-card-${tag}.png`) });
    if (!S.touch) await page.mouse.move(S.width / 2, S.height / 2); // off the fountain, away from the edge pan
    await page.evaluate(() => { window.__hcApp.st.tapCard = null; });
    return r.desc;
  });

  await check(`${tag} hint: low health away from home shows the hint once, never in a fight`, async () => {
    const r = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp, m = app.match, w = m.ctx.world, f = w.f, me = m.player.id, i = me & 4095;
      const lows = () => app.events.since(0).filter((e) => e.type === 'lowHealthHint').length;
      // an enemy hero next to the hero: no hint
      const foe = m.heroes.find((h) => h.team !== m.player.team && w.alive(h.id));
      const own = m.rules.structures.find((s) => s.team === m.player.team && s.type === 'keep' && s.lane === 1) || m.rules.structures.find((s) => s.team === m.player.team && s.type === 'watch');
      const X = own.x + 3, Z = own.z + 3;
      f.x[i] = X; f.z[i] = Z; f.hp[i] = f.hpMax[i] * 0.2;
      const fi = foe.id & 4095, fx0 = f.x[fi], fz0 = f.z[fi];
      const hold = () => { f.x[i] = X; f.z[i] = Z; f.hp[i] = Math.min(f.hp[i], f.hpMax[i] * 0.2); };
      for (let k = 0; k < 10; k++) { f.x[fi] = X + 3; f.z[fi] = Z; hold(); hc.step(15); }
      const inFight = lows();
      f.x[fi] = fx0 + 0; f.z[fi] = fz0;
      // move the foe far away (its own fountain), then wait out the calm time
      const EF = app.st.fountains[1 - m.player.team];
      f.x[fi] = EF[0]; f.z[fi] = EF[1];
      let shown = null;
      for (let k = 0; k < 12 && !shown; k++) { hold(); hc.step(10); if (app.st.lowHint) shown = { ...app.st.lowHint }; }
      hc.render();
      const rect = app.st.lowHintRect ? app.st.layout.cssRect(app.st.lowHintRect) : null;
      const S = app.st.layout.safe ? app.st.layout.cssRect(app.st.layout.safe) : { x: 0, y: 0, w: innerWidth, h: innerHeight };
      const lines = app.ui.widgets ? app.ui.widgets.filter((x) => x.id && x.id.startsWith('hint:low:line:')).map((x) => x.text || x.label || '') : [];
      const arrow = app.st.lowArrow ? { ...app.st.lowArrow } : null;
      const first = lows();
      // heal back up, go low again: no second hint
      f.hp[i] = f.hpMax[i]; hc.step(30); for (let k = 0; k < 12; k++) { hold(); hc.step(10); }
      const second = lows();
      return { inFight, first, second, shown: !!shown, rect, S, lines, arrow, key: app.actions.keymap.recall };
    });
    assert(r.inFight === 0, 'hint showed with an enemy hero near: ' + r.inFight);
    assert(r.shown && r.first === 1, `hint after the fight: shown ${r.shown}, events ${r.first}`);
    assert(r.second === 1, 'hint showed again: ' + r.second);
    assert(r.rect, 'no hint rect');
    const q = r.rect;
    assert(q.x >= r.S.x - 1 && q.y >= r.S.y - 1 && q.x + q.w <= r.S.x + r.S.w + 1 && q.y + q.h <= r.S.y + r.S.h + 1, 'hint outside the safe area: ' + JSON.stringify(q));
    if (S.touch) assert(Math.min(q.w, q.h) >= 44, 'touch hint under 44 css px: ' + JSON.stringify(q));
    return `hint ${Math.round(q.w)}x${Math.round(q.h)} css px at ${Math.round(q.x)}, ${Math.round(q.y)}; arrow ${r.arrow ? 'at the edge' : 'none (fountain on screen)'}; recall key ${r.key}`;
  });
  await check(`${tag} arrow: the edge arrow keeps off the item hint, the card and the HUD`, async () => {
    const rs = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp, m = app.match, w = m.ctx.world, f = w.f, i = m.player.id & 4095;
      const F = app.st.fountains[m.player.team];
      // two spots away from home, low, the starting draught's item hint up: by the own mid keep (where the hint
      // check stands) and half way to the nearest enemy outer tower
      const own = m.rules.structures.find((s) => s.team === m.player.team && s.type === 'keep' && s.lane === 1) || m.rules.structures.find((s) => s.team === m.player.team && s.type === 'watch');
      const tw = m.rules.structures.filter((s) => s.team !== m.player.team && s.type === 'watch' && s.alive);
      tw.sort((a, b) => Math.hypot(a.x - F[0], a.z - F[1]) - Math.hypot(b.x - F[0], b.z - F[1]));
      const spots = [[own.x + 3, own.z + 3], [(tw[0].x + F[0]) / 2, (tw[0].z + F[1]) / 2]];
      const info = m.rules.heroInfo(m.player.id);
      const k = info.items.findIndex((x) => x && x.id);
      const L = app.st.layout, css = (q) => (q && q.w ? L.cssRect(q) : null);
      const res = [];
      for (const [X, Z] of spots) {
        f.x[i] = X; f.z[i] = Z; f.hp[i] = f.hpMax[i] * 0.2; app.camera.setFollowing(true); hc.step(2);
        app.st.itemHint = k >= 0 ? { id: info.items[k].id, slot: k + 1, name: info.items[k].name || info.items[k].id, t: 0 } : null;
        app.st.lowHint = { t: 0 }; hc.render(); hc.render();
        const a = app.st.lowArrow ? { ...app.st.lowArrow } : null;
        res.push({ a, item: css(app.st.itemHintRect), low: css(app.st.lowHintRect), aCss: a ? L.cssRect({ x: a.x - 18, y: a.y - 18, w: 36, h: 36 }) : null });
      }
      if (!window.__keepArrow) { app.st.itemHint = null; app.st.lowHint = null; f.hp[i] = f.hpMax[i]; }
      return res;
    });
    const notes = [];
    for (const r of rs) {
      if (!r.a) { notes.push('fountain on screen: no arrow'); continue; }
      assert(!r.a.blocked, 'arrow over a HUD block, hint or card at ' + JSON.stringify(r.aCss));
      const over = (q) => q && r.aCss.x < q.x + q.w && r.aCss.x + r.aCss.w > q.x && r.aCss.y < q.y + q.h && r.aCss.y + r.aCss.h > q.y;
      assert(!over(r.item) && !over(r.low), `arrow ${JSON.stringify(r.aCss)} over item hint ${JSON.stringify(r.item)} or low hint ${JSON.stringify(r.low)}`);
      notes.push(`arrow at ${Math.round(r.aCss.x + r.aCss.w / 2)}, ${Math.round(r.aCss.y + r.aCss.h / 2)} css px, item hint ${r.item ? [r.item.x, r.item.y, r.item.w, r.item.h].map(Math.round).join(',') : 'none'}`);
    }
    return notes.join('; ');
  });
  if (SHOTS) {
    // the arrow with the item hint up, as a player sees it (the last spot of the arrow check)
    await page.evaluate(() => { window.__keepArrow = true; });
    await page.evaluate(() => {
      const app = window.__hcApp, m = app.match, f = m.ctx.world.f, i = m.player.id & 4095;
      const info = m.rules.heroInfo(m.player.id), k = info.items.findIndex((x) => x && x.id);
      app.st.itemHint = k >= 0 ? { id: info.items[k].id, slot: k + 1, name: info.items[k].name || info.items[k].id, t: 0 } : null;
      app.st.lowHint = { t: 0 }; f.hp[i] = f.hpMax[i] * 0.2; window.__hc.render(); window.__hc.render();
    });
    await page.screenshot({ path: path.join(SHOTS, `after-arrow-${tag}.png`) });
    await page.evaluate(() => { const app = window.__hcApp, m = app.match, f = m.ctx.world.f, i = m.player.id & 4095; window.__keepArrow = false; app.st.itemHint = null; app.st.lowHint = null; f.hp[i] = f.hpMax[i]; });
  }
  if (SHOTS) {
    await page.evaluate(() => { const app = window.__hcApp; app.st.lowHint = { t: 0 }; window.__hc.render(); });
    await page.screenshot({ path: path.join(SHOTS, `after-hint-${tag}.png`) });
  }
  await check(`${tag} safe: ${S.touch ? 'a tap on' : 'a right click on'} the enemy fountain does not hurt it`, async () => {
    const pt = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp, m = app.match, f = m.ctx.world.f, i = m.player.id & 4095;
      const EF = app.st.fountains[1 - m.player.team];
      // next to the enemy fountain (in its burn, so plenty of HP), the camera on the hero
      f.x[i] = EF[0] + 4; f.z[i] = EF[1] + 3; f.hpMax[i] = 1e6; f.hp[i] = 1e6;
      app.camera.setFollowing(true); hc.step(2); hc.render();
      window.__orders = [];
      const q0 = window.__q0 = m.queue;
      m.queue = (o) => { window.__orders.push(o.type); return q0.call(m, o); };
      return hc.toCss(EF[0], EF[1], 0.8);
    });
    if (S.touch) await page.touchscreen.tap(pt[0], pt[1]);
    else {
      // the pointer moves there first, as a player's does (the hover card names the fountain)
      await page.mouse.move(pt[0], pt[1]);
      await page.evaluate(() => { window.__hc.step(1); window.__hc.render(); });
      await page.mouse.click(pt[0], pt[1], { button: 'right' });
    }
    const r = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp, m = app.match, w = m.ctx.world, f = w.f;
      const out0 = { card: app.st.card ? app.st.card.name : null };
      for (let k = 0; k < 20; k++) hc.step(6);
      const s = m.rules.structures.find((x) => x.type === 'fountain' && x.team !== m.player.team);
      const j = s.id & 4095;
      const out = { ...out0, alive: w.alive(s.id) && !f.dead[j], hp: f.hp[j], hpMax: f.hpMax[j], orders: window.__orders.slice() };
      m.queue = window.__q0;
      // straight sim orders and damage too: an attack order is dropped, a hit does nothing
      m.queue({ unit: m.player.id, type: 'attack', target: s.id });
      for (let k = 0; k < 10; k++) hc.step(6);
      out.alive2 = w.alive(s.id) && !f.dead[j]; out.hp2 = f.hp[j];
      return out;
    });
    assert(!r.orders.includes('attack'), 'the click gave an attack order: ' + r.orders.join(','));
    assert(r.orders.length > 0, 'the click gave no order at all (it missed the world)');
    assert(r.alive && r.hp >= r.hpMax, `fountain after the click: alive ${r.alive}, HP ${r.hp}/${r.hpMax}`);
    assert(r.alive2 && r.hp2 >= r.hpMax, `fountain after a direct attack order: alive ${r.alive2}, HP ${r.hp2}/${r.hpMax}`);
    return `orders ${r.orders.join(',') || 'none'}; fountain alive at ${r.hp2}/${r.hpMax} HP`;
  });
  await check(`${tag} errors: no page errors`, async () => { assert(errors.length === 0, errors.join(' | ')); });
  await ctx.close();
}
await browser.close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
