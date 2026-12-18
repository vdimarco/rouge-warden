// Simulated deaths and respawns through the real event stream in desktop and phone layouts.
// SITE_URL=http://127.0.0.1:8797 node qa/hollow-crown/rivals.e2e.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const site = process.env.SITE_URL || 'http://127.0.0.1:8765';
const shots = process.env.SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function run(width, height, touch, side) {
  const p = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, deviceScaleFactor: touch ? 2 : 1 });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(site + '/hollow-crown/?test&seed=1&quality=medium&pixels=high');
  await p.waitForFunction(() => window.__hc?.ready, null, { timeout: 60000 });
  await p.evaluate(() => window.__hc.ready);
  await p.keyboard.press('Shift');
  await p.evaluate(async (side) => {
    const app = window.__hcApp, hc = window.__hc;
    const sim = await import('/hollow-crown/engine/sim/index.js');
    const options = { side, hero: side === 'emberhold' ? 'brannoc' : 'wren', seed: 1 };
    await hc.start(options);
    const m = app.match, w = m.ctx.world, f = w.f, me = m.player.id;
    const home = [f.x[w.idx(me)], f.z[w.idx(me)]];
    const opponent = m.heroes.find((h) => h.team !== m.player.team).id;
    const away = [f.x[w.idx(opponent)], f.z[w.idx(opponent)]];
    const put = (id, x, z) => {
      const i = w.idx(id);
      f.x[i] = f.px[i] = x; f.z[i] = f.pz[i] = z;
      sim.issue(m.ctx, id, { type: 'stop' });
    };
    const sounds = [], play = app.audio.play.bind(app.audio);
    app.audio.play = (id, opts) => {
      const yes = play(id, opts);
      if (yes) sounds.push(id);
      return yes;
    };
    const step = (ticks) => { hc.step(ticks); hc.render(); };
    const view = () => ({
      kind: app.banners.current?.kind,
      name: app.banners.current?.who,
      marked: hc.labels().filter((x) => x.shown.startsWith('!')).length,
      bounds: hc.ui().find((u) => u.id === 'banner:text')?.css,
      sounds: sounds.filter((id) => /^(rival|revenge|streak[357]|well-contest)$/.test(id)),
    });
    const kill = (id, source) => { sim.kill(m.ctx, w.idx(id), source); step(2); };
    const returnToLane = () => {
      const wait = Math.ceil(m.rules.heroInfo(me).respawnIn * 30);
      if (wait) step(wait + 3);
      put(me, 61, 67);
      hc.camera(63, 65);
    };
    window.duel = { hc, options, me, opponent, step, kill, returnToLane, view, put, home, away };
    app.st.hint = null;
    step(30);
    kill(me, opponent);
    returnToLane();
    put(opponent, ...away);
    step(5);
  }, side);

  const check = async (kind, marked) => {
    const r = await p.evaluate(() => window.duel.view());
    if (shots) await p.screenshot({ path: path.join(shots, width + '-' + kind + '.png') });
    assert.equal(r.marked, marked, JSON.stringify(r));
    if (kind === 'hidden') { assert.ok(!r.sounds.includes('rival')); return; }
    assert.equal(r.kind, kind, JSON.stringify(r));
    assert.ok(r.name, 'missing opponent or hero name');
    const box = r.bounds;
    assert.ok(box && box.w > 0 && box.x >= 0 && box.y >= 0 && box.x + box.w <= width && box.y + box.h <= height, JSON.stringify(r));
    assert.equal(r.sounds.filter((s) => s === kind).length, 1, JSON.stringify(r));
  };
  await check('hidden', 0);
  await p.evaluate(() => { const d = window.duel; d.put(d.opponent, 65, 63); d.step(5); });
  await check('rival', 1);
  await p.evaluate(() => {
    const d = window.duel;
    d.put(d.opponent, ...d.away); d.step(5);
    if (d.view().marked || d.view().kind === 'rival') throw new Error('stale rival in fog');
    d.put(d.opponent, 65, 63); d.step(5);
    if (d.view().sounds.filter((s) => s === 'rival').length !== 1) throw new Error('duplicate reunion');
    d.kill(d.opponent, d.me);
  });
  await check('revenge', 0);

  // Use repeated fights separated by more than the rapid chain window.
  for (let count = 2; count <= 7; count++) {
    await p.evaluate(() => {
      const d = window.duel, m = window.__hcApp.match;
      // Keep the hero out of the minion wave while the other hero revives.
      d.put(d.me, ...d.home);
      const wait = Math.ceil(m.rules.heroInfo(d.opponent).respawnIn * 30);
      d.step(Math.max(wait + 3, 331));
      d.returnToLane(); d.put(d.opponent, 65, 63); d.step(3);
      d.kill(d.opponent, d.me);
    });
    if (count % 2) await check('streak' + count, 0);
  }
  const fresh = await p.evaluate(async () => {
    const d = window.duel;
    d.kill(d.me, d.opponent);
    await d.hc.start(d.options);
    d.step(3);
    return d.view();
  });
  assert.equal(fresh.marked, 0);
  assert.equal(fresh.kind, undefined);
  // Approach an unclaimed well, then put the two heroes in its circle.
  const stages = await p.evaluate(() => {
    const h = window.__hc, a = window.__hcApp, m = a.match;
    const d = window.duel, w = m.ctx.world, f = w.f;
    const well = m.rules.objectiveInfo(0);
    const place = (id, dx, dz) => {
      const i = w.idx(id);
      f.x[i] = f.px[i] = well.x + dx; f.z[i] = f.pz[i] = well.z + dz;
    };
    a.st.hint = null; a.st.itemHint = null;
    m.rules.autoLearn(m.player.id);
    place(m.player.id, -4, 4);
    h.camera(well.x, well.z);
    m.rules.setTime(109); d.step(32);
    const warning = d.view().kind;
    m.rules.setTime(119); d.step(32);
    const active = d.view().kind;
    place(m.player.id, -1.6, 0.8);
    place(m.heroes.find((e) => e.team !== m.player.team).id, 1.6, 0.8);
    for (let i = 0; i < 3; i++) d.step(3);
    return [warning, active, d.view().kind, d.view().sounds.filter((id) => id === 'well-contest').length];
  });
  if (shots) await p.screenshot({ path: path.join(shots, width + '-well.png') });
  assert.deepEqual(stages, ['well-ready', 'well-focus', 'well-contest', 1]);
  assert.deepEqual(errors, []);
  console.log('PASS', width, height, side, 'fog, meeting, revenge, 3/5/7 calls, restart and well contest');
  await p.close();
}
try {
  await run(1280, 720, false, 'emberhold');
  await run(390, 844, true, 'veilwood');
  await run(844, 390, true, 'emberhold');
} finally { await browser.close(); }
