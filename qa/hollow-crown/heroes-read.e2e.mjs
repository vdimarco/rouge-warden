// Hero readability (playtest 2026-12-13: "Make it easier for me to see who the heroes are") in headless
// Chromium with SwiftShader. A staged fight: a 5v5 bot match (seed 4, Brannoc, Emberhold) runs to 1:15, then
// every hero but one enemy is moved round the player's hero (allies on one side, enemies on the other, about
// 1.4 tiles apart; the last enemy stays where it is, mostly in fog), and the camera follows the player.
// Run (site served): NODE_PATH=qa/browser/node_modules node qa/hollow-crown/heroes-read.e2e.mjs
// Env: SITE_URL, SIZES=1280x720,390x844,844x390, SHOTS=<dir> (pictures of each size, day and night),
//   QUALITY (default medium, with the fine pixels a player gets).
// Checks per size (1280x720 mouse; 390x844 and 844x390 phones at DPR 2, touch):
//  labels   every hero on screen (feet in the view, its bar not above the top) has a name label (__hc.labels(),
//           worldui.js) with its first name, in its side's color (own hero gold, allies green, enemies red);
//           exactly one label is the player's own (gold frame and marker); no label for a hero in fog;
//           every label inside the screen; labels drawn whole (alpha 1) do not overlap; the letters are at least
//           10 css px tall (5 rows of a 7-row plate)
//  colors   with the Colorblind setting on, the same labels take the colorblind pair (blue allies, orange enemies)
//  cue      the team rings (team-cue.js) are drawn for every other seen hero and for no creep
//  size     heroes are drawn larger than lane creeps: the median hero display height (scene slots, with
//           the hero stage scale) is at least 1.3 times the median creep's
//  heads    mouse: hovering an enemy head shows that hero's card with its name and role; a click pins it.
//           touch: a tap on the heads opens the roster, its zone and every row at least 44 css px on the
//           short side; a tap on a row shows that hero's card (name and role) and closes the roster
//  errors   no page errors
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || '';
const QUALITY = process.env.QUALITY || 'medium';
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const ALL = {
  '1280x720': { width: 1280, height: 720, dpr: 1, touch: false },
  '390x844': { width: 390, height: 844, dpr: 2, touch: true },
  '844x390': { width: 844, height: 390, dpr: 2, touch: true },
};
const SIZES = (process.env.SIZES || '1280x720,390x844,844x390').split(',').map((n) => ({ name: n, ...ALL[n] }));

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2];

// Stage the fight and read what the frame shows. -> { heroes: [{ name, rel, seen, feet, onScreen }], labels, colors }
async function stage(page) {
  return page.evaluate(async () => {
    const hc = window.__hc, app = window.__hcApp;
    await hc.start({ hero: 'brannoc', side: 'emberhold', seed: 4, bot: true, size: 5 });
    app.camera.setReducedMotion(true);
    for (let k = 0; k < 30 * 75; k++) { app.frameInput(1 / 30); app.step(1); }
    const m = app.match, w = m.ctx.world, f = w.f, me = m.player.id;
    const px = f.x[me & 4095], pz = f.z[me & 4095];
    // the enemy left out: the one farthest from the player's hero
    const enemies = m.heroes.filter((h) => h.team !== m.player.team && w.alive(h.id));
    enemies.sort((a, b) => Math.hypot(f.x[b.id & 4095] - px, f.z[b.id & 4095] - pz) - Math.hypot(f.x[a.id & 4095] - px, f.z[a.id & 4095] - pz));
    const away = enemies[0] ? enemies[0].id : -1;
    const n = [0, 0];
    for (const h of m.heroes) {
      if (h.id === me || h.id === away || !w.alive(h.id)) continue;
      const i = h.id & 4095, a = h.team === m.player.team, k = n[a ? 0 : 1]++;
      const side = a ? -1 : 1;
      f.x[i] = px + side * 2.2 + (k - 1.5) * 1.4; f.z[i] = pz + side * 1.6 - (k - 1.5) * 1.4;
    }
    for (let k = 0; k < 4; k++) { app.frameInput(1 / 30); app.step(1); }
    app.st.hint = null;
    app.camera.setFollowing(true);
    for (let k = 0; k < 8; k++) hc.render();
    return { away };
  });
}

async function read(page) {
  return page.evaluate(async () => {
    const hc = window.__hc, app = window.__hcApp;
    const { LABEL_COLORS } = await import('/hollow-crown/game/ui/team-cue.js');
    const { HEROES } = await import('/hollow-crown/game/content/heroes.js');
    hc.render(); hc.render();
    const m = app.match, w = m.ctx.world, f = w.f, mf = app.mirror.f, me = m.player.id;
    const W = innerWidth, H = innerHeight;
    const heroes = m.heroes.filter((h) => w.alive(h.id)).map((h) => {
      const i = h.id & 4095, feet = hc.toCss(f.x[i], f.z[i]);
      const rel = h.id === me ? 'self' : h.team === m.player.team ? 'ally' : 'enemy';
      return { id: h.id, name: HEROES[h.heroId].name.split(' ')[0].toUpperCase(), rel, seen: mf.seen[i] === 1 && mf.alive[i] === 1, feet, onScreen: feet[0] >= 4 && feet[0] <= W - 4 && feet[1] >= 110 && feet[1] <= H - 4 };
    });
    // the team cue rings for this frame (team-cue.js as main.js calls it), matched to the units under them
    const sink = [];
    const { createTeamCue } = await import('/hollow-crown/game/ui/team-cue.js');
    const cue = createTeamCue(), sim = app.mirror.f.simId;
    let self = -1; for (let i = 0; i < app.mirror.count; i++) if (sim[i] === me) self = i;
    cue.decals(app.mirror, m.player.team, self, sink, false);
    const ringsAt = new Set();
    for (const d of sink) if (d.shape === 'ring' && d.r > 0.8 && d.r < 0.9) ringsAt.add(Math.round(d.x * 10) + ':' + Math.round(d.z * 10));
    let creepRings = 0, heroRings = 0;
    for (let i = 0; i < app.mirror.count; i++) {
      if (!mf.alive[i] || mf.seen[i] !== 1) continue;
      const key = Math.round(mf.x[i] * 10) + ':' + Math.round(mf.z[i] * 10);
      if (!ringsAt.has(key)) continue;
      if (mf.kind[i] === 'hero') heroRings++; else if (mf.kind[i] === 'creep') creepRings++;
    }
    const seenOthers = heroes.filter((h) => h.rel !== 'self' && h.seen).length;
    // hero and creep heights as the scene draws them (tiles; heroes with the stage scale)
    const hs = [], cs = [];
    for (let i = 0; i < app.mirror.count; i++) {
      if (!mf.alive[i] || mf.seen[i] !== 1 || mf.dying[i]) continue;
      const h = app.view.heightOf(i);
      if (!(h > 0)) continue;
      if (mf.kind[i] === 'hero') hs.push(h); else if (mf.kind[i] === 'creep') cs.push(h);
    }
    return { heroes, labels: hc.labels(), colors: LABEL_COLORS, W, H, heroRings, creepRings, seenOthers, hs, cs };
  });
}

async function main() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ARGS });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  for (const S of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: S.dpr, hasTouch: S.touch, isMobile: S.touch });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
    await page.goto(`${SITE}/hollow-crown/?test&quality=${QUALITY}&pixels=fine`);
    await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
    await page.evaluate(() => window.__hc.ready);
    const { away } = await stage(page);
    const g = await read(page);
    if (SHOTS) {
      await page.screenshot({ path: path.join(SHOTS, `fight-day-${S.name}.png`) });
      await page.evaluate(() => { window.__hc.setMood('night'); window.__hc.render(); window.__hc.render(); });
      await page.screenshot({ path: path.join(SHOTS, `fight-night-${S.name}.png`) });
      await page.evaluate(() => { window.__hc.setMood('day'); window.__hc.render(); window.__hc.render(); });
    }
    const want = (rel, c) => (rel === 'self' ? c.self : rel === 'ally' ? c.ally : c.enemy);

    await check(`${S.name}: every hero on screen has a name label in its side's color`, async () => {
      const shown = g.heroes.filter((h) => h.seen && h.onScreen);
      assert(shown.length >= 6, `only ${shown.length} heroes on screen: ${JSON.stringify(g.heroes.map((h) => [h.name, h.seen, h.feet.map(Math.round)]))}`);
      const bad = [];
      for (const h of shown) {
        const l = g.labels.find((x) => x.text === h.name);
        if (!l) { bad.push(`${h.name} (${h.rel}) no label`); continue; }
        if (l.color !== want(h.rel, g.colors.normal)) bad.push(`${h.name} color ${l.color}, want ${want(h.rel, g.colors.normal)}`);
        if (!h.name.startsWith(l.shown) || l.shown.length < 3) bad.push(`${h.name} shows "${l.shown}"`);
      }
      assert(!bad.length, bad.join('; '));
      const short = g.labels.filter((l) => l.shown !== l.text).length, faded = g.labels.filter((l) => l.alpha < 1).length;
      return `${shown.length} heroes on screen, ${g.labels.length} labels (${short} short, ${faded} faded): ${g.labels.map((l) => l.shown + (l.alpha < 1 ? '~' : '')).join(' ')}`;
    });
    await check(`${S.name}: the player's own hero is marked (one gold label)`, async () => {
      const self = g.labels.filter((l) => l.self);
      assert(self.length === 1 && self[0].text === 'BRANNOC' && self[0].alpha === 1 && self[0].shown === 'BRANNOC', JSON.stringify(self));
      return `${self[0].shown} at ${self[0].css.x.toFixed(0)},${self[0].css.y.toFixed(0)}`;
    });
    await check(`${S.name}: no label for a hero in fog`, async () => {
      const fog = g.heroes.filter((h) => !h.seen);
      const leak = fog.filter((h) => g.labels.some((l) => l.text === h.name));
      assert(!leak.length, 'labels for heroes in fog: ' + leak.map((h) => h.name).join(', '));
      const a = g.heroes.find((h) => h.id === away);
      return `${fog.length} heroes in fog (${fog.map((h) => h.name).join(', ') || 'none'}); the enemy left away: ${a ? a.name + (a.seen ? ' (seen)' : ' (in fog)') : 'none'}`;
    });
    await check(`${S.name}: labels inside the screen, whole labels apart, letters at least 10 css px`, async () => {
      const out = g.labels.filter((l) => l.css.x < 0 || l.css.y < 0 || l.css.x + l.css.w > g.W + 0.5 || l.css.y + l.css.h > g.H + 0.5);
      assert(!out.length, 'outside: ' + out.map((l) => `${l.shown} ${JSON.stringify(l.css)}`).join('; '));
      const whole = g.labels.filter((l) => l.alpha === 1), hits = [];
      for (let i = 0; i < whole.length; i++) for (let j = i + 1; j < whole.length; j++) if (overlap(whole[i].css, whole[j].css)) hits.push(whole[i].shown + ' x ' + whole[j].shown);
      assert(!hits.length, 'overlap: ' + hits.join(', '));
      const letter = Math.min(...g.labels.map((l) => (l.css.h * 5) / 7));
      assert(letter >= 10 - 0.01, `letters ${letter.toFixed(1)} css px tall`);
      return `letters ${letter.toFixed(1)} css px tall, plates ${g.labels.map((l) => Math.round(l.css.w) + 'x' + Math.round(l.css.h)).join(' ')}`;
    });
    await check(`${S.name}: with Colorblind on, the labels take the colorblind pair`, async () => {
      const cb = await page.evaluate(() => { const app = window.__hcApp; app.settings.set('colorblind', true); window.__hc.render(); window.__hc.render(); const l = window.__hc.labels(); app.settings.set('colorblind', false); window.__hc.render(); return l; });
      const bad = [];
      for (const l of cb) {
        const h = g.heroes.find((x) => x.name === l.text);
        if (h && l.color !== want(h.rel, g.colors.colorblind)) bad.push(`${l.text} ${l.color}`);
      }
      assert(cb.length && !bad.length, bad.join('; ') || 'no labels');
      return `${cb.length} labels: allies ${g.colors.colorblind.ally}, enemies ${g.colors.colorblind.enemy}`;
    });
    await check(`${S.name}: team rings under every other seen hero, none under creeps`, async () => {
      assert(g.heroRings === g.seenOthers && g.creepRings === 0, `rings: heroes ${g.heroRings} of ${g.seenOthers}, creeps ${g.creepRings}`);
      return `${g.heroRings} hero rings, ${g.creepRings} creep rings`;
    });
    await check(`${S.name}: heroes drawn clearly larger than creeps`, async () => {
      const med = (a) => { const s = a.slice().sort((p, q) => p - q); return s[Math.floor(s.length / 2)]; };
      const hh = med(g.hs), ch = med(g.cs);
      assert(g.hs.length && g.cs.length && hh >= 1.3 * ch, `hero ${hh} tiles, creep ${ch} tiles (${g.hs.length} heroes, ${g.cs.length} creeps)`);
      return `median drawn height: heroes ${hh.toFixed(2)} tiles, creeps ${ch.toFixed(2)} tiles (x${(hh / ch).toFixed(2)})`;
    });

    if (!S.touch) {
      await check(`${S.name}: hovering an enemy head shows its card with name and role; a click pins it`, async () => {
        const head = (await page.evaluate(() => window.__hc.ui())).find((x) => x.id === 'heads:enemy:0' && x.kind === 'zone');
        assert(head, 'no enemy head zone');
        const [x, y] = mid(head.css);
        await page.mouse.move(x, y);
        await page.evaluate(() => { window.__hc.step(1); window.__hc.step(1); });
        const card = await page.evaluate(() => { const c = window.__hcApp.st.card; return c && { name: c.name, role: c.role, note: c.note }; });
        const want0 = await page.evaluate(() => { const vm = window.__hcApp.st.hud.m; return vm.enemies[0].name; });
        assert(card && card.name === want0 && card.role, `card ${JSON.stringify(card)}, want ${want0}`);
        await page.mouse.down(); await page.evaluate(() => window.__hc.step(1)); await page.mouse.up(); await page.evaluate(() => window.__hc.step(1));
        await page.mouse.move(S.width / 2, S.height / 2);
        await page.evaluate(() => { window.__hc.step(1); window.__hc.step(1); });
        const pinned = await page.evaluate(() => { const c = window.__hcApp.st.card; return c && c.name; });
        assert(pinned === want0, `after the click and moving away: card ${pinned}`);
        return `card ${card.name}, ${card.role}${card.note ? ', ' + card.note : ''}; pinned`;
      });
    } else {
      await check(`${S.name}: a tap on the heads opens the roster (44 css px targets); a tap on a row shows that hero's card`, async () => {
        const cdp = await ctx.newCDPSession(page);
        const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
        const tap = async (x, y) => {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }] });
          await frame(); await page.evaluate(() => window.__hc.step(1));
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await frame(); await page.evaluate(() => window.__hc.step(1));
        };
        const zones = (await page.evaluate(() => window.__hc.ui())).filter((x) => /^heads:roster:\d$/.test(x.id || ''));
        assert(zones.length, 'no roster zone');
        const small = zones.filter((z) => Math.min(z.css.w, z.css.h) < 44 - 0.01);
        assert(!small.length, 'small zones: ' + small.map((z) => `${z.id} ${z.css.w}x${z.css.h}`).join(', '));
        const [x, y] = mid(zones[0].css);
        await tap(x, y);
        assert(await page.evaluate(() => window.__hcApp.st.overlay) === 'roster', 'the roster did not open');
        const rows = (await page.evaluate(() => window.__hc.ui())).filter((x) => /^roster:(ally|enemy):\d$/.test(x.id || '') && x.kind === 'zone');
        const want = await page.evaluate(() => 1 + window.__hcApp.st.hud.m.allies.length + window.__hcApp.st.hud.m.enemies.length);
        assert(rows.length === want, `${rows.length} rows, want ${want}`);
        const smallRows = rows.filter((r) => Math.min(r.css.w, r.css.h) < 44 - 0.01);
        assert(!smallRows.length, 'small rows: ' + smallRows.map((r) => `${r.id} ${r.css.w.toFixed(0)}x${r.css.h.toFixed(0)}`).join(', '));
        const inside = rows.every((r) => r.css.x >= 0 && r.css.y >= 0 && r.css.x + r.css.w <= S.width && r.css.y + r.css.h <= S.height);
        assert(inside, 'a row is off the screen');
        if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `roster-${S.name}.png`) });
        const row = rows.find((r) => r.id === 'roster:enemy:1');
        await tap(...mid(row.css));
        const res = await page.evaluate(() => { const st = window.__hcApp.st, c = st.card; return { overlay: st.overlay, card: c && { name: c.name, role: c.role, note: c.note }, want: st.hud.m.enemies[1].name }; });
        assert(res.overlay === null && res.card && res.card.name === res.want && res.card.role, JSON.stringify(res));
        await tap(S.width / 2, S.height / 2); // a tap on the ground: the hero moves, the pin stays until another pick
        return `zones ${zones.map((z) => Math.round(z.css.w) + 'x' + Math.round(z.css.h)).join(', ')}; ${rows.length} rows ${Math.round(rows[0].css.w)}x${Math.round(rows[0].css.h)}; card ${res.card.name}, ${res.card.role}${res.card.note ? ', ' + res.card.note : ''}`;
      });
    }
    await check(`${S.name}: no page errors`, async () => { assert(!errors.length, errors.slice(0, 3).join(' | ')); });
    await ctx.close();
  }
  await browser.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
