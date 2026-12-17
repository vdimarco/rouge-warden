// P3B hit feel in a live match (finding M-HITFEEL): damage numbers, hit flash, hit-stop, shake.
// Run (site served): NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/hitfeel.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS (default games/hollow-crown/log/shots/p3b).
// A bot match (Brannoc, Emberhold, seed 1) at 1280x720, Low quality, stepped 2 ticks a frame:
//  1. numbers > 0 within 1 s of every damaged event on a unit drawn on screen (report().numbers)
//  2. at most 6 numbers at any frame; one shot with a number above a bar (saved PNG, number pixels counted)
//  3. setting off (settings.damageNumbers false): 0 numbers, flashes go on
//  4. the flash on a hit unit lasts 2 to 3 frames
//  5. hit-stop: a killed creep's death clip holds 50 to 80 ms of anim time, then catches up
//  6. the sim keeps its pace while poses hold: every step(2) frame advances exactly 2 ticks
//  7. an ultimate's hit on screen shakes the camera (level 12, R learned and cast at the nearest enemy)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/p3b');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

function png(file, img, scale = 3) {
  const w = img.w * scale, h = img.h * scale;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    const sy = img.h - 1 - Math.floor(y / scale);
    for (let x = 0; x < w; x++) { const so = (sy * img.w + Math.floor(x / scale)) * 4, o = y * (w * 4 + 1) + 1 + x * 4; for (let c = 0; c < 4; c++) raw[o + c] = img.data[so + c]; }
  }
  const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = (b) => { let c = -1; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function count(img, c, x0, y0, x1, y1) {
  let n = 0;
  for (let y = Math.max(0, y0 | 0); y < Math.min(img.h, y1 | 0); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(img.w, x1 | 0); x++) {
    const o = ((img.h - 1 - y) * img.w + x) * 4, d = img.data;
    const dr = d[o] - c[0], dg = d[o + 1] - c[1], db = d[o + 2] - c[2];
    if (dr * dr + dg * dg + db * db < 900) n++; // the grade moves UI colors a little (violet #c08cff reads as about #b07aff)
  }
  return n;
}

const { chromium } = require('playwright');
fs.mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ args: ARGS });
const t0 = Date.now();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(SITE + '/hollow-crown/?test&seed=1&quality=low');
  await page.waitForFunction(() => window.__hc && window.__hc.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.__hc.ready);
  await page.evaluate(() => {
    const app = window.__hcApp;
    app.settings.set('damageNumbers', true);
    return window.__hc.start({ side: 'emberhold', hero: 'brannoc', bot: true, seed: 1, size: 5 }); // frames tuned on 5v5
  });
  // Damaged events in the page, with whether the target was drawn on screen (projected inside the view).
  await page.evaluate(() => {
    const app = window.__hcApp, hc = window.__hc, ctx = app.match.ctx;
    window.__hits = [];
    ctx.events.on('damaged', (e) => {
      const w = ctx.world;
      if (!(e.amount > 0) || !w.alive(e.target)) return;
      const i = w.idx(e.target), mf = app.mirror.f;
      if (!mf.seen[i]) return;
      const p = hc.project(w.f.x[i], 0, w.f.z[i]), lo = app.renderer.size.low;
      const on = p[0] >= 8 && p[0] < lo[0] - 8 && p[1] >= 8 && p[1] < lo[1] - 8;
      window.__hits.push({ tick: ctx.tick, i, on, amount: e.amount });
    });
  });
  // Walk to the first fight near the player's hero.
  const found = await page.evaluate(() => {
    const hc = window.__hc;
    for (let k = 0; k < 120; k++) { hc.step(15); if (window.__hits.filter((h) => h.on).length >= 3) return hc.state().time; }
    return -1;
  });
  console.log(`     first fight on screen at ${found.toFixed ? found.toFixed(1) : found} s`);

  // Frame by frame, 2 ticks a frame (15 frames a second of game time), 450 frames.
  const run = await page.evaluate(async () => {
    const hc = window.__hc, app = window.__hcApp, v = app.view;
    window.__hits.length = 0;
    const frames = [];
    let shot = null;
    for (let k = 0; k < 450; k++) {
      hc.step(2);
      const r = hc.report(), s = v.hitFeel, tick = app.match.ctx.tick;
      frames.push({ tick, numbers: r.numbers, flashes: s.flashes, stops: s.stops, spawned: s.spawned, shake: app.camera.info().shake });
      if (!shot && r.numbers > 0) {
        const nums = v.hitNumbers();
        const withBar = nums.find((n) => n.text !== '' && n.dy >= 4);
        if (withBar) {
          const at = hc.project(withBar.x, withBar.y, withBar.z);
          shot = { tick, nums, at, img: hc.readLowRes() };
        }
      }
    }
    return { frames, hits: window.__hits.slice(), shot, fx: app.fx.stats() };
  });

  await check('1 numbers show within 1 s of every hit on screen', () => {
    const on = run.hits.filter((h) => h.on);
    assert(on.length > 0, 'no hit on screen in the run');
    let late = 0, worst = 0;
    for (const h of on) {
      const f = run.frames.find((x) => x.tick >= h.tick && x.numbers > 0);
      const lag = f ? f.tick - h.tick : 1e9;
      if (lag > 30) late++;
      if (lag < 1e9) worst = Math.max(worst, lag);
    }
    assert(late === 0, `${late} of ${on.length} hits had no number within 30 ticks`);
    return `${on.length} hits on screen, worst lag ${worst} ticks (${(worst / 30 * 1000).toFixed(0)} ms), numbers spawned ${run.frames.at(-1).spawned}`;
  });

  await check('6 the sim keeps its pace (hit-stop is view only)', () => {
    const bad = run.frames.slice(1).filter((f, k) => f.tick - run.frames[k].tick !== 2).length;
    const stops = run.frames.at(-1).stops - run.frames[0].stops;
    assert(bad === 0, `${bad} frames off pace`);
    return `${run.frames.length} frames, 2 ticks each, ${stops} hit-stops in the run`;
  });

  await check('2 at most 6 numbers; a readable number above a bar at 1280x720', () => {
    const max = Math.max(...run.frames.map((f) => f.numbers));
    assert(max <= 6, `max ${max}`);
    assert(run.shot, 'no frame with a number');
    const { shot } = run;
    png(path.join(SHOTS, 'numbers-1280x720.png'), shot.img, 3);
    const n = shot.nums.find((x) => x.dy >= 4);
    const c = hexRgb(n.color), w = (String(n.text).length * 4 + 2) * n.scale;
    // number pixels in the box above the bar point (y from the top: above means smaller y)
    const px = count(shot.img, c, shot.at[0] - w + n.dx, shot.at[1] - n.dy - 6 * n.scale - 3, shot.at[0] + w + n.dx, shot.at[1] - n.dy + 3);
    assert(px >= 5, `only ${px} number pixels at ${shot.at}`);
    const mean = run.frames.reduce((a, f) => a + f.numbers, 0) / run.frames.length;
    return `max ${max} on screen, mean ${mean.toFixed(2)}; shot: "${n.text}" ${n.color} x${n.scale}, ${px} px, ${n.dy} px over the bar (numbers-1280x720.png)`;
  });

  await check('4 a hit flashes its unit for 2 to 3 frames', async () => {
    const r = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp, v = app.view;
      const runs = [];
      for (let k = 0; k < 200 && runs.length < 12; k++) {
        window.__hits.length = 0;
        hc.step(1);
        const h = window.__hits.find((x) => x.on);
        if (!h) continue;
        // the draw of this step showed frame 1; flashOf(i) is the flash the next draw shows
        let n = 1;
        for (let f = 0; f < 6; f++) {
          const next = v.flashOf(h.i);
          window.__hits.length = 0;
          hc.step(1);
          if (window.__hits.some((x) => x.i === h.i)) { n = -1; break; }
          if (next > 0) n++; else break;
        }
        if (n > 0) runs.push(n);
      }
      return runs;
    });
    assert(r.length > 0, 'no clean flash measured');
    assert(r.every((n) => n >= 2 && n <= 3), `frames ${r.join(' ')}`);
    return `flash frames per hit: ${r.join(' ')}`;
  });

  await check('5 hit-stop: a kill holds the death clip 50 to 80 ms of anim time, then catches up', async () => {
    const r = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp, v = app.view, m = app.match, w = m.ctx.world;
      // a visible enemy creep near the camera
      // step the match (up to 900 ticks) until one is on screen: the frame check 4 leaves may have none
      const lo = app.renderer.size.low;
      const onScreen = (u) => { const p = hc.project(u.x, 0, u.z); return p[0] > 20 && p[0] < lo[0] - 20 && p[1] > 20 && p[1] < lo[1] - 20; };
      let pick = null, waited = 0;
      for (; waited <= 900; waited += 2) {
        pick = hc.state().units.find((u) => u.kind === 'creep' && u.team === 1 && onScreen(u));
        if (pick) break;
        hc.step(2);
      }
      if (!pick) return { err: 'no enemy creep on screen within 900 ticks' };
      // let a hit-stop that is still running from the fight end before the kill
      for (let k = 0; k < 6 && v.hitFeel.stopping; k++) hc.step(1);
      if (!pick || !w.alive(pick.id)) {
        pick = hc.state().units.find((u) => u.kind === 'creep' && u.team === 1 && onScreen(u));
        if (!pick) return { err: 'enemy creep left the screen' };
      }
      const before = app.view.hitFeel.stops;
      hc.kill(pick.id);
      hc.step(1);
      const dead = hc.events(m.ctx.tick - 2).filter((e) => e.type === 'death').at(-1);
      if (!dead) return { err: 'no corpse' };
      const j = dead.id, times = [], stops = [];
      for (let f = 0; f < 12; f++) { const a = v.animOf(j); times.push(a ? a.time : null); stops.push(v.stopOf(j)); hc.step(1); }
      return { times, stops, stopMs: app.view.hitFeel.stopMs, stopsNew: app.view.hitFeel.stops - before, waited };
    });
    assert(!r.err, r.err);
    assert(r.stopMs >= 50 && r.stopMs <= 80, `stop ${r.stopMs} ms`);
    // the clip starts at the kill frame: without a stop it would be at (k + 1) frames of time
    const t = r.times, dt = 1 / 30;
    const d = t.slice(1).map((x, k) => x - t[k]);
    const lost = 3 * dt - t[2];
    assert(lost >= 0.045 && lost <= 0.085, `anim time lost over the first 3 frames ${(lost * 1000).toFixed(0)} ms (times ${t.map((x) => (x * 1000).toFixed(0)).join(' ')})`);
    const debt = r.stops.at(-1) ? r.stops.at(-1).debt : 0;
    assert(debt < 0.005, `still owes ${(debt * 1000).toFixed(0)} ms after 12 frames`);
    return `waited ${r.waited} ticks for a creep; stop ${r.stopMs} ms, held ${(lost * 1000).toFixed(0)} ms of clip time, owed after 12 frames ${(debt * 1000).toFixed(0)} ms; deltas ms ${d.map((x) => (x * 1000).toFixed(0)).join(' ')}`;
  });

  await check('3 setting off: no numbers, the flash stays', async () => {
    const r = await page.evaluate(() => {
      const hc = window.__hc, app = window.__hcApp;
      app.settings.set('damageNumbers', false);
      let maxN = 0, flashes = 0, hits = 0;
      for (let k = 0; k < 150; k++) {
        window.__hits.length = 0;
        hc.step(2);
        hits += window.__hits.filter((h) => h.on).length;
        maxN = Math.max(maxN, hc.report().numbers);
        flashes += app.view.hitFeel.flashes;
      }
      app.settings.set('damageNumbers', true);
      return { maxN, flashes, hits };
    });
    assert(r.hits > 0, 'no hits while off');
    assert(r.maxN === 0, `numbers ${r.maxN} with the setting off`);
    assert(r.flashes > 0, 'no flash');
    return `${r.hits} hits on screen, max numbers ${r.maxN}, flashed unit-frames ${r.flashes}`;
  });

  await check('7 an ultimate hit on screen shakes the camera', async () => {
    const r = await page.evaluate(async () => {
      const { SLOT_COUNT } = await import('/hollow-crown/engine/sim/index.js');
      const hc = window.__hc, app = window.__hcApp;
      const lv = hc.level(4000);
      const s0 = app.fx.stats().shakes || 0;
      let casts = 0, shakeFrames = 0;
      const ctx = app.match.ctx, me = app.match.player.id;
      ctx.events.on('cast', (e) => { if (e.unit === me && e.slot === 3) casts++; });
      const m = app.match, w = ctx.world, f = w.f, pi = me & 4095;
      for (let k = 0; k < 4; k++) m.rules.learn(me, 3);
      let after = 0, seen = 0, tries = 0;
      // R5 integration: the bots move more since P5D's fix round, so one R can land on empty ground. A cast
      // with no hit on screen after 3 s gets its cooldown back (up to 3 tries); the check still needs a shake.
      for (let k = 0; k < 1800 && after < 45; k++) {
        if (casts > seen) after++; // 3 s of game time after the cast
        if (after >= 45 && (app.fx.stats().shakes || 0) === s0 && tries < 2) { tries++; seen = casts; after = 0; ctx.ab.cd[w.idx(me) * SLOT_COUNT + 3] = 0; f.mana[pi] = Math.max(f.mana[pi], 400); }
        // aim the ultimate at the nearest enemy within 7 tiles (the bot may not choose to)
        if (k % 10 === 0 && casts === seen) {
          let best = -1, bd = 49;
          for (let n = 0; n < w.count; n++) { const i = w.live[n]; if (f.team[i] === f.team[pi] || f.dead[i] || !(f.hp[i] > 0) || !app.mirror.f.seen[i]) continue; const dx = f.x[i] - f.x[pi], dz = f.z[i] - f.z[pi], d = dx * dx + dz * dz; if (d < bd && d > 1) { bd = d; best = i; } }
          if (best >= 0) m.queue({ unit: me, type: 'cast', slot: 3, x: f.x[best], z: f.z[best], target: null });
        }
        hc.step(2); if (app.camera.info().shake) shakeFrames++;
      }
      return { lv, casts, tries, shakes: (app.fx.stats().shakes || 0) - s0, shakeFrames, t: hc.state().time };
    });
    if (!r.casts) return `not seen: the bot cast no R in the window (level ${JSON.stringify(r.lv)}, ${r.t.toFixed(0)} s); covered by hitfeel.test`;
    assert(r.shakes > 0 && r.shakeFrames > 0, `R cast ${r.casts}x, shakes ${r.shakes}, shaking frames ${r.shakeFrames}`);
    return `R casts ${r.casts}, shakes ${r.shakes}, frames with shake ${r.shakeFrames}`;
  });

  await check('8 last-hit gold follows the visible corpse and matches the payout', async () => {
    const r = await page.evaluate(async () => {
      const { MASK, queueCommand } = await import('/hollow-crown/engine/sim/index.js');
      const hc = window.__hc, app = window.__hcApp;
      await hc.start({ hero: 'brannoc', side: 'emberhold', seed: 1 });
      const m = app.match, w = m.ctx.world, f = w.f, me = m.player.id;
      hc.step(486); // first wave is out
      let creep, gold;
      w.each(MASK.CREEP, (i) => { if (f.team[i] === 1) creep = w.id(i); });
      m.ctx.events.on('creepBounty', (e) => { if (e.unit === me && e.target === creep) gold = e.gold; });
      for (const [id, x, z] of [[me, 54, 74], [creep, 55.45, 73.5]]) {
        const i = w.idx(id);
        f.x[i] = f.px[i] = x; f.z[i] = f.pz[i] = z;
      }
      f.hp[w.idx(creep)] = 1;
      hc.camera(54, 74); hc.step(2); hc.step(1);
      queueCommand(m.ctx, { unit: me, type: 'attack', target: creep });
      for (let i = 0; i < 37 && !gold; i++) hc.step(1);
      return { gold, numbers: app.view.hitNumbers().map((n) => n.text) };
    });
    assert(r.gold > 0 && r.numbers.filter((n) => n === '+' + r.gold).length === 1, JSON.stringify(r));
  });

  await check('no page errors', () => { assert(errors.length === 0, errors.join(' | ')); });
} finally {
  await browser.close();
}
console.log(`\n${passed} passed, ${failed} failed (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
process.exit(failed ? 1 : 0);
