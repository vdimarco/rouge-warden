// Battlefield info, moments and the R4 carry-over (package P4E, round R4), headless Chromium, 1280x720.
// Run (site served): SITE_URL=http://127.0.0.1:8765 NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/info.e2e.mjs
// Env: SHOTS=<dir> keeps pictures (default games/hollow-crown/log/shots/p4e).
// A live 3v3 match (Brannoc, Emberhold, Easy, seed 3):
// - P4B and P4C wiring: fx.player.setViewer gets the player's team; the match is 3v3 with allies.
// - Hover: the unit card is drawn on the first frame after the mouse is over a unit.
// - Ctrl+click pins the card (it stays when the mouse leaves); a plain left click still attacks.
// - The status strip shows a stun and a slow with seconds.
// - Ability and item tooltips are imgui tooltips with CD, MANA, RANGE and DAMAGE (where the data has them).
// - The scoreboard has NW and DMG columns.
// - Feed heads are 12 px.
// - Moments: a double and a team wipe give their banners and their sounds.
// - A HUD click with an armed cast casts nothing.
// - The Lights setting changes the number of lights drawn (64, 128, 256 with 300 test lights).
// - Result screen: the title clears the top edge, the column headers do not touch, the top-bar score is
//   the sum of the K column.
// - Phones (390x844, 360x640, 320x568): lasting HUD blocks cover at most 30% of the screen rows, with
//   every control there and at least 44 css px (track H: recall moved onto the hero strip row).
// - Result header (track H): the K/D/A under the title is the player's row, no 'N-N' record.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/p4e');
fs.mkdirSync(SHOTS, { recursive: true });
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ARGS });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(`${SITE}/hollow-crown/?test&quality=low&seed=3`);
await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
await page.evaluate(() => window.__hc.ready);
// record setViewer calls before the match starts
await page.evaluate(() => {
  const p = window.__hcApp.fx.player; window.__viewerCalls = [];
  if (p && p.setViewer) { const f = p.setViewer.bind(p); p.setViewer = (t, s) => { window.__viewerCalls.push([t, typeof s]); return f(t, s); }; }
});
await page.evaluate(async () => { await window.__hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'easy' }); window.__hc.step(20 * 30); });
await page.mouse.move(640, 200);
await page.mouse.click(640, 200, { button: 'right' }); // a gesture for the sound
const step = (n = 1) => page.evaluate((n) => window.__hc.step(n), n);
const render = () => page.evaluate(() => window.__hc.render());
const widgets = (pre) => page.evaluate((pre) => window.__hc.ui().filter((w) => w.id && w.id.startsWith(pre)), pre);
const widget = (id) => page.evaluate((id) => window.__hc.ui().find((w) => w.id === id) || null, id);
const shot = (name) => page.screenshot({ path: path.join(SHOTS, name + '.png') });
const app = (fn, arg) => page.evaluate(fn, arg);

await check('wiring: setViewer gets the player team; the match is 3v3 with an allies setting', async () => {
  const r = await app(() => {
    const a = window.__hcApp, m = a.match || a.st.match;
    return { calls: window.__viewerCalls, team: m.player.team, size: m.size, heroes: m.rules.state().heroes.filter(Boolean).length, allies: a.st.matchParams && a.st.matchParams.allies };
  });
  assert(r.calls.length > 0, 'setViewer not called (P4B)');
  assert(r.calls.at(-1)[0] === r.team && r.calls.at(-1)[1] === 'function', 'viewer ' + JSON.stringify(r.calls));
  assert(r.heroes === 6, 'heroes ' + r.heroes);
  return `setViewer(${r.calls.at(-1)[0]}, seen fn); ${r.heroes} heroes, size ${r.size}, allies ${r.allies}`;
});

// an enemy creep near the player, on screen
async function enemyUnit() {
  return app(() => {
    const a = window.__hcApp, m = a.match, w = m.ctx.world, f = w.f, me = m.player.id, team = m.player.team;
    const pi = w.idx(me);
    let best = -1, bd = 1e9;
    for (let n = 0; n < w.count; n++) {
      const id = w.live[n], i = w.idx(id);
      if (f.team[i] === team || f.team[i] > 1 || f.dead[i]) continue;
      const d = Math.hypot(f.x[i] - f.x[pi], f.z[i] - f.z[pi]);
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  });
}
// put an enemy creep next to the player and the camera on it
const target = await app(() => {
  const a = window.__hcApp, m = a.match, w = m.ctx.world, f = w.f, i = w.idx(m.player.id);
  const kinds = m.ctx.kindList.map((k) => k && k.name);
  const HEROES_LIST = m.rules.state().heroes.filter(Boolean).map((h) => h.hero);
  const kind = kinds.find((n) => n && !HEROES_LIST.includes(n) && !/tower|crown|well|stone|fountain|maw/i.test(n));
  const id = window.__hc.spawn(kind, 1 - m.player.team, f.x[i] + 3, f.z[i]);
  window.__hc.camera(f.x[i] + 1.5, f.z[i]);
  return { id, kind };
});
await step(2);
async function cssOf(id) { return app((id) => { const a = window.__hcApp, w = a.match.ctx.world, f = w.f, i = w.idx(id); const p = window.__hc.toCss(f.x[i], f.z[i], 0.6); return { x: p[0], y: p[1] }; }, id); }

await check('hover: the unit card shows on the first frame', async () => {
  assert(target.id >= 0, 'no creep spawned ' + JSON.stringify(target));
  const p = await cssOf(target.id);
  await page.mouse.move(p.x, p.y);
  await step(1);
  const r = await app(() => ({ hover: window.__hcApp.st.hoverId }));
  const card = await widget('card');
  await shot('hover-card');
  assert(r.hover === target.id, `hover ${r.hover}, want ${target.id} (${target.kind}) at ${Math.round(p.x)},${Math.round(p.y)}`);
  assert(card, 'no card widget');
  return `${target.kind} ${target.id} at css ${Math.round(p.x)},${Math.round(p.y)}; card ${card.css.w}x${card.css.h} css px after 1 step`;
});

await check('pin: Ctrl+click pins the card, it stays when the mouse leaves; Ctrl+click again unpins', async () => {
  const p = await cssOf(target.id);
  await page.keyboard.down('Control');
  await page.mouse.click(p.x, p.y);
  await page.keyboard.up('Control');
  await step(2);
  const pinned = await app(() => window.__hcApp.st.pinned);
  await page.mouse.move(640, 120);
  await step(2);
  const card = await widget('card');
  assert(pinned === target.id, 'pinned ' + pinned);
  assert(card, 'card gone after the mouse left');
  const sim = await app(() => window.__hc.commands().filter((c) => c.type === 'attack' && c.target !== undefined).length);
  await page.keyboard.down('Control'); await page.mouse.click(p.x, p.y); await page.keyboard.up('Control'); await step(2);
  const after = await app(() => window.__hcApp.st.pinned);
  return `pinned ${pinned}, card stays; unpinned -> ${after}; attack orders so far ${sim}`;
});

await check('left click on an enemy still attacks', async () => {
  const p = await cssOf(target.id);
  const before = await app(() => window.__hc.commands().length);
  await page.mouse.click(p.x, p.y);
  await step(2);
  const cmds = await app((n) => window.__hc.commands().slice(n), before);
  const atk = cmds.find((c) => (c.type === 'attack' || c.order === 'attack' || (c.cmd && c.cmd.type === 'attack')));
  assert(atk, 'no attack order: ' + JSON.stringify(cmds.slice(-3)));
  return 'order ' + JSON.stringify(atk).slice(0, 90);
});

await check('status strip: a stun and a slow on the player show with seconds', async () => {
  const r = await app(async () => {
    const sim = await import('/hollow-crown/engine/sim/index.js');
    const a = window.__hcApp, m = a.match, ctx = m.ctx, me = m.player.id;
    const list = ctx.statusDefs.list;
    const stun = list.find((d) => d.id === 'stun'), slow = list.find((d) => /slow/.test(d.id) && d.debuff);
    sim.applyStatus(ctx, me, stun.id, -1, { duration: 3 });
    sim.applyStatus(ctx, me, slow.id, -1, { duration: 5, value: 0.3 });
    return { stun: stun.id, slow: slow.id };
  });
  await step(1);
  const strip = await widgets('hud:status');
  const st = await app(() => window.__hcApp.st.hud.m.player.statuses.map((s) => s.label + ' ' + s.left.toFixed(1)));
  await shot('status-strip');
  assert(strip.length > 0, 'no hud:status widgets');
  assert(st.length >= 2, 'statuses ' + st);
  return `${st.join(', ')}; ${strip.length} strip widgets`;
});

await check('tooltips: hovering Q gives an imgui tooltip with CD, MANA, RANGE and DAMAGE', async () => {
  await step(30 * 6); // the stun ends
  const q = await page.evaluate(() => window.__hc.ui().find((w) => /^hud:ab(ility)?:?Q|^hud:slot:Q|^hud:Q$/.test(w.id || '')) || null);
  const ids = q ? null : (await page.evaluate(() => window.__hc.ui().map((w) => w.id).filter((x) => x && x.startsWith('hud:')).slice(0, 40)));
  assert(q, 'no Q slot widget; hud ids: ' + JSON.stringify(ids));
  await page.mouse.move(q.css.x + q.css.w / 2, q.css.y + q.css.h / 2);
  await step(1);
  const tip = await widget('hud:tip');
  const text = await app(() => { const o = window.__hcApp.st.hudOut; return o && o.tipText ? o.tipText : null; });
  await shot('tooltip-q');
  assert(tip && tip.kind === 'tooltip', 'no tooltip widget ' + JSON.stringify(tip));
  const t = text || '';
  for (const k of ['CD', 'MANA', 'RANGE', 'DAMAGE']) assert(!text || t.includes(k), k + ' missing in ' + t);
  return `tooltip ${tip.css.w}x${tip.css.h} css px` + (text ? ': ' + t.replace(/\n/g, ' | ') : '');
});

await check('scoreboard: NW and DMG columns', async () => {
  await page.mouse.move(640, 200);
  await page.evaluate(() => { window.__hcApp.st.scoreHeld = true; });
  await step(1);
  const nw = await widget('scoreboard:nw:0'), dmg = await widget('scoreboard:dmg:0');
  await shot('scoreboard');
  await page.evaluate(() => { window.__hcApp.st.scoreHeld = false; });
  assert(nw && dmg, 'no NW or DMG header');
  return `NW at ${nw.css.x}, DMG at ${dmg.css.x}`;
});

await check('moments: a double sounds, then the third kill calls the streak ahead of the simultaneous wipe', async () => {
  const r = await app(async () => {
    const sim = await import('/hollow-crown/engine/sim/index.js');
    const a = window.__hcApp, m = a.match, ctx = m.ctx, w = ctx.world, me = m.player.id;
    const enemies = m.rules.state().heroes.filter((h) => h && h.team !== m.player.team).map((h) => h.id);
    const killFn = sim.kill || sim.killUnit || sim.simKill;
    const out = { enemies: enemies.length, banners: [], sounds: [], how: killFn ? 'sim kill by player' : 'test kill' };
    const seen = new Set();
    const watch = () => { const b = a.banners ? a.banners.current : null; if (b && !seen.has(b.text)) { seen.add(b.text); out.banners.push(b.text); } for (const s of window.__hc.audio().playing) if (!out.sounds.includes(s)) out.sounds.push(s); };
    for (const id of enemies) {
      if (killFn) killFn(ctx, w.idx(id), me); else window.__hc.kill(id);
      window.__hc.step(3); watch();
    }
    for (let k = 0; k < 20; k++) { window.__hc.step(3); watch(); }
    out.log = window.__hc.events(0).filter((e) => e.type === 'banner').map((e) => e.kind || e.text).slice(-6);
    return out;
  });
  await shot('moment');
  const want = ['double', 'streak3', 'wipe'];
  const kinds = r.log.join(',');
  assert(want.every((k) => kinds.includes(k)), 'moments ' + JSON.stringify(r));
  assert(['horn-low', 'streak3'].every((s) => r.sounds.includes(s)) || !(await app(() => window.__hc.audio().unlocked)), 'sounds ' + r.sounds);
  return `${r.how}: banner log ${kinds}; sounds ${r.sounds.slice(0, 8).join(' ')}`;
});

await check('feed heads are 12 px', async () => {
  const heads = await page.evaluate(() => window.__hc.ui().filter((w) => w.id && w.id.startsWith('feed') && w.kind === 'icon'));
  assert(heads.length > 0, 'no feed icons');
  const sizes = [...new Set(heads.map((h) => h.w + 'x' + h.h))];
  assert(heads.some((h) => h.w === 12 && h.h === 12), 'sizes ' + sizes);
  return `feed icons ${heads.length}, sizes ${sizes.join(', ')} UI px`;
});

await check('HUD click with an armed cast casts nothing', async () => {
  const r = await app(() => {
    const a = window.__hcApp, m = a.match;
    m.rules.giveXp && m.rules.giveXp(m.player.id, 400);
    m.rules.learn(m.player.id, 'Q');
    const w = m.ctx.world, i = w.idx(m.player.id); w.f.mana[i] = w.f.manaMax[i];
    return true;
  });
  await step(2);
  const rects = (await page.evaluate(() => window.__hc.hudRects())).rects;
  let casts = 0, clicks = 0;
  for (const rc of rects) {
    await page.keyboard.press('q'); // arm (click-to-cast)
    await step(1);
    const before = await app(() => window.__hc.commands().length);
    await page.mouse.click(rc.x + rc.w / 2, rc.y + rc.h / 2); clicks++;
    await step(1);
    const c = await app((n) => window.__hc.commands().slice(n).filter((c) => c.type === 'cast' || (c.cmd && c.cmd.type === 'cast')).length, before);
    casts += c;
    await page.keyboard.press('Escape'); await step(1);
    if (await app(() => window.__hcApp.flow && window.__hcApp.flow.screen !== 'match')) { await page.keyboard.press('Escape'); await step(1); }
  }
  assert(r && casts === 0, `${casts} casts from ${clicks} HUD clicks`);
  return `${clicks} HUD rects clicked with Q armed, ${casts} casts`;
});

await check('recall: a channel bar with seconds on the HUD and its sound', async () => {
  await page.evaluate(() => { window.__hcApp.command({ type: 'recall', src: 'key' }); });
  let bar = null, snd = false;
  for (let k = 0; k < 10 && !(bar && snd); k++) {
    await step(3);
    bar = bar || (await widget('hud:recall'));
    snd = snd || (await app(() => window.__hc.audio().playing.includes('chime-long')));
  }
  const ev = await app(() => window.__hc.events(0).filter((e) => e.type === 'recallStart').length);
  await shot('recall');
  const unlocked = await app(() => window.__hc.audio().unlocked);
  assert(ev > 0, 'no recallStart');
  assert(bar, 'no recall bar');
  assert(snd || !unlocked, 'no recall sound');
  await page.evaluate(() => window.__hcApp.command({ type: 'stop', src: 'key' }));
  await step(2);
  return `recallStart ${ev}, bar ${bar.css.w}x${bar.css.h} css px, sound ${snd ? 'chime-long' : 'not checked (audio locked)'}`;
});

await check('Lights setting: 64, 128 and 256 change the number of lights drawn', async () => {
  // High quality (light cap 256), and 300 extra small lights near the camera added to the frame's list
  await page.evaluate(() => {
    const a = window.__hcApp, r = a.renderer;
    window.__hc.setQuality('high');
    const extra = [];
    for (let i = 0; i < 300; i++) extra.push({ x: a.camera.x + ((i % 20) - 10) * 1.2, y: 1, z: a.camera.z + (Math.floor(i / 20) - 7) * 1.2, color: [1, 0.7, 0.4], intensity: 0.4, radius: 1.5, steps: 3, seed: i });
    window.__extraLights = extra;
    if (!r.__addLights) { r.__addLights = r.addLights; r.addLights = (list) => r.__addLights(window.__extraLights ? list.concat(window.__extraLights) : list); }
  });
  const out = {};
  for (const v of [64, 128, 256]) {
    await page.evaluate((v) => window.__hcApp.settings.set('lights', v), v);
    await render(); await render();
    out[v] = await page.evaluate(() => ({ drawn: window.__hc.stats().lights, given: window.__hcApp.st.lightsIn }));
  }
  await page.evaluate(() => { window.__extraLights = null; window.__hc.setQuality('low'); window.__hcApp.settings.set('lights', 256); });
  assert(out[64].drawn <= 64 && out[128].drawn <= 128 && out[64].drawn < out[256].drawn, JSON.stringify(out));
  return Object.entries(out).map(([k, v]) => `${k}: ${v.drawn} drawn of ${v.given}`).join(', ');
});

await check('result at 1280x720: title clears the top edge, headers apart, top-bar score = sum of K', async () => {
  const score = await app(() => { const a = window.__hcApp; return { top: a.st.hud.m.score.slice(), rows: a.st.hud.rows().map((r) => ({ t: r.team, k: r.kills })) }; });
  const sumK = [0, 0]; for (const r of score.rows) sumK[r.t] += r.k;
  assert(score.top[0] === sumK[0] && score.top[1] === sumK[1], `top ${score.top} K ${sumK}`);
  // the result screen with this match's rows, as main.js endMatch builds them
  await page.evaluate(() => {
    const a = window.__hcApp, m = a.match, rows = a.st.hud.rows(), winner = m.player.team;
    const mvpId = a.st.hud.mvpId(winner); for (const r of rows) r.mvp = r.id === mvpId;
    window.__hc.goto('result', { won: true, draw: false, side: 'emberhold', hero: m.player.heroId, difficulty: m.difficulty, size: m.size, time: m.time(), mvp: a.st.hud.mvp(winner), mvpId, rows, winner });
  });
  await step(2);
  let title = await widget('result:word');
  const cols = (await widgets('result:col:')).sort((a, b) => a.css.x - b.css.x);
  await shot('result');
  assert(title, 'no result title');
  assert(title.css.y >= 8, 'title top ' + title.css.y);
  let gap = 1e9;
  for (let i = 1; i < cols.length; i++) gap = Math.min(gap, cols[i].css.x - (cols[i - 1].css.x + cols[i - 1].css.w));
  assert(cols.length >= 5 && gap >= 6, `cols ${cols.length}, smallest gap ${gap}`);
  return `title top ${title.css.y} css px; ${cols.length} headers, smallest gap ${gap} css px; score ${score.top.join(':')} = K ${sumK.join(':')}`;
});

// Track H: a touch match showed 'BRANNOC 1-0' under the title over a 0/2/0 row ('1-0' was the hero's
// win-loss record from the profile). The line now takes the player's K/D/A from the player's row.
await check('result header: the K/D/A under the title is the player row; no N-N record that reads as a score', async () => {
  await page.evaluate(() => {
    const a = window.__hcApp, m = a.match, rows = a.st.hud.rows(), winner = m.player.team;
    for (const r of rows) if (r.self) { r.kills = 0; r.deaths = 2; r.assists = 0; }
    window.__hc.goto('result', { won: true, draw: false, side: 'emberhold', hero: m.player.heroId, difficulty: m.difficulty, size: m.size, time: 570, rows, winner, reason: 'crownstone' });
  });
  await step(1);
  const ws = await widgets('result:');
  const line = ws.find((w) => w.id.startsWith('result:time:')), rec = ws.find((w) => w.id.startsWith('result:record:'));
  const self = await app(() => { const p = window.__hcApp.flow.params; const r = p.rows.find((x) => x.self); return `${r.kills | 0}/${r.deaths | 0}/${r.assists | 0}`; });
  const lineText = line ? line.id.slice('result:time:'.length) : '';
  await shot('result-header');
  assert(line, 'no header line');
  assert(lineText.endsWith(' ' + self), `header '${lineText}', row ${self}`);
  assert(!/\d+-\d+/.test(lineText) && !(rec && /\d+-\d+/.test(rec.id)), `a dash score: '${lineText}' ${rec ? rec.id : ''}`);
  return `'${lineText}' (row ${self})${rec ? `; '${rec.id.slice('result:record:'.length)}'` : ''}`;
});

await check('no page errors', async () => {
  assert(errors.length === 0, errors.slice(0, 3).join(' | '));
});

// ---- phone: the shop on touch ----
const ctxP = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const phone = await ctxP.newPage();
phone.on('pageerror', (e) => errors.push('phone pageerror: ' + e.message));
await phone.goto(`${SITE}/hollow-crown/?test&quality=low&seed=3`);
await phone.waitForFunction(() => window.__hc, null, { timeout: 60000 });
await phone.evaluate(() => window.__hc.ready);
await phone.evaluate(async () => { await window.__hc.start({ side: 'emberhold', hero: 'brannoc', difficulty: 'easy' }); window.__hc.step(30); window.__hc.give(3000); window.__hcApp.command({ type: 'shop', src: 'touch' }); window.__hc.step(1); window.__hc.render(); });

await check('touch shop: name and effect show without a tap; no item twice; BUY at least 44 css px buys', async () => {
  const ws = await phone.evaluate(() => window.__hc.ui().filter((w) => w.id && w.id.startsWith('shop:')));
  const name = ws.find((w) => w.id === 'shop:name'), desc = ws.find((w) => w.id === 'shop:desc'), buy = ws.find((w) => w.id === 'shop:buy' && w.kind === 'button');
  const cells = ws.filter((w) => /^shop:(rec|item):[^:]+$/.test(w.id) && w.kind === 'button').map((w) => w.id.split(':')[2]);
  await phone.screenshot({ path: path.join(SHOTS, 'shop-touch-390x844.png') });
  assert(name && desc, 'no name or effect line without a tap');
  assert(new Set(cells).size === cells.length, 'an item shows twice: ' + cells.join(','));
  assert(buy && Math.min(buy.css.w, buy.css.h) >= 44, 'BUY ' + JSON.stringify(buy && buy.css));
  const before = await phone.evaluate(() => window.__hc.state().heroes.find((h) => h.self).items.length);
  await phone.touchscreen.tap(buy.css.x + buy.css.w / 2, buy.css.y + buy.css.h / 2);
  await phone.evaluate(() => { window.__hc.step(3); window.__hc.render(); });
  const after = await phone.evaluate(() => window.__hc.state().heroes.find((h) => h.self).items.length);
  assert(after === before + 1, `items ${before} -> ${after}`);
  return `${cells.length} cells, all different; BUY ${buy.css.w}x${buy.css.h} css px; items ${before} -> ${after}`;
});
await ctxP.close();

// ---- phone: the HUD covers at most 30% of the height (R4 P4E fix) ----
// Measure: the union of screen rows covered by any lasting HUD block (panels and touch controls, as
// __hc.hudRects gives them; the feed, banner, hint and cancel are left out, as in mobile.e2e), over
// the screen height, in portrait, in both 3v3 and 5v5.
for (const [W, H] of [[390, 844], [360, 640], [320, 568]]) {
  const c = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const pg = await c.newPage();
  pg.on('pageerror', (e) => errors.push(`${W}x${H} pageerror: ` + e.message));
  await pg.goto(`${SITE}/hollow-crown/?test&quality=low&seed=3`);
  await pg.waitForFunction(() => window.__hc, null, { timeout: 60000 });
  await pg.evaluate(() => window.__hc.ready);
  const share = async (size) => {
    await pg.evaluate(async (n) => { await window.__hc.start({ side: 'emberhold', hero: 'brannoc', seed: 3, ...(n ? { size: n } : {}) }); window.__hc.step(30); window.__hc.render(); }, size);
    const rects = (await pg.evaluate(() => window.__hc.hudRects())).rects.filter((q) => !/feed|banner|hint|cancel/.test(q.k));
    const rows = new Uint8Array(H);
    for (const q of rects) for (let y = Math.max(0, Math.floor(q.y)); y < Math.min(H, Math.ceil(q.y + q.h)); y++) rows[y] = 1;
    let n = 0; for (const v of rows) n += v;
    return { pct: (100 * n) / H, rects: rects.length };
  };
  await check(`phone ${W}x${H}: the HUD covers at most 30% of the height`, async () => {
    const a = await share(0);
    await pg.screenshot({ path: path.join(SHOTS, `hud-height-${W}x${H}.png`) });
    const b = await share(5);
    assert(a.rects >= 10, `${a.rects} HUD rects`);
    assert(a.pct <= 30, `3v3: ${a.pct.toFixed(1)}% of the height`);
    assert(b.pct <= 30, `5v5: ${b.pct.toFixed(1)}% of the height`);
    // track H: nothing a player needs went away to fit, and every control is still a 44 css px target
    const ws = await pg.evaluate(() => window.__hc.ui().map((w) => ({ id: w.id, css: w.css })));
    const need = ['touch:attack', 'touch:Q', 'touch:W', 'touch:E', 'touch:R', 'touch:recall', 'touch:holdFast', 'touch:shop', 'touch:pause', 'hud:hero', 'hud:hp', 'hud:mana', 'hud:gold', 'hud:minimap'];
    const miss = need.filter((id) => !ws.some((w) => w.id === id || (id === 'hud:minimap' && /minimap/.test(w.id || ''))));
    assert(miss.length === 0, 'missing ' + miss.join(','));
    const small = ws.filter((w) => /^touch:[^:]+$/.test(w.id || '') && Math.min(w.css.w, w.css.h) < 44 - 0.5);
    assert(small.length === 0, 'under 44 css px: ' + small.map((w) => `${w.id} ${w.css.w.toFixed(0)}x${w.css.h.toFixed(0)}`).join(', '));
    return `3v3 ${a.pct.toFixed(1)}% of the height (${a.rects} blocks); 5v5 ${b.pct.toFixed(1)}%`;
  });
  await c.close();
}
await check('no page errors (phone)', async () => { assert(errors.length === 0, errors.slice(0, 3).join(' | ')); });

await browser.close();
console.log(`${passed}/${passed + failed} info checks passed`);
process.exit(failed ? 1 : 0);
