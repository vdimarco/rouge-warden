// P5C (R5 carry-over): the Lantern wells and Beacon stones stand in the world, at the spots the minimap
// marks, big enough to read, and their state shows in colour.
// Run (site served): NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/objectives-world.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS=<dir> keeps the pictures.
//  1. each of the 2 wells and 2 beacon stones is a prop at its objective's spot (within 0.5 tiles)
//  2. at 1280x720, 390x844 and 844x390, default zoom, each one's object id covers at least 12 low-res px across
//  3. a lit well and a dark well differ in colour around the well; a taken, an open and a closed stone
//     differ too (at least 60 low-res px near the objective move by more than 40 RGB units)
//  4. one river well is called, lights, then shows a contest in both the world and the minimap.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const MIN_PX = 12, MIN_CHANGED = 60;

let pass = 0, fail = 0;
async function check(name, fn) {
  try { const r = await fn(); pass++; console.log('ok   ' + name + (r ? '\n     ' + r : '')); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + e.message.split('\n')[0]); }
}

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const [W, H, dpr, mobile] of [[1280, 720, 1, false], [390, 844, 2, true], [844, 390, 2, true]]) {
  const tag = `${W}x${H}`;
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${SITE}/hollow-crown/?test&seed=3`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 90000 });
  await page.evaluate(async () => { await window.__hc.ready; });
  await page.evaluate(() => window.__hc.start({ side: 'emberhold', hero: 'sela', bot: false, lock: false, seed: 3 }));
  // Override the input to the real draw for the isolated colour comparisons.
  // A second draw layered on top would brighten the rings and hide wiring errors.
  await page.evaluate(() => {
    const rules = window.__hcApp.match.rules, info = rules.objectiveInfo;
    window.__objOver = {};
    rules.objectiveInfo = (k) => Object.assign(info(k), window.__objOver[k]);
    const hc = window.__hc;
    hc.command({ type: 'center', on: false });
    hc.step(2);
  });
  const objs = await page.evaluate(() => {
    const app = window.__hcApp, sc = app.st.map.scene;
    const props = sc.props.filter((g) => g.objective).map((g) => ({ recipe: g.recipe, id: g.objectId, at: g.instances.map((i) => i.at) }));
    return { list: app.match.rules.state().objectives.map((o) => ({ kind: o.kind, x: o.x, z: o.z })), props };
  });

  if (W === 1280) await check('each well and beacon stone is a prop at its objective spot', async () => {
    const out = [];
    for (const o of objs.list) {
      const recipe = o.kind === 'well' ? 'lantern-well' : 'beacon-stone';
      const g = objs.props.find((p) => p.recipe === recipe);
      assert.ok(g, `no ${recipe} prop group`);
      const d = Math.min(...g.at.map((a) => Math.hypot(a[0] - o.x, a[1] - o.z)));
      assert.ok(d <= 0.5, `${o.kind} at ${o.x},${o.z}: nearest prop ${d.toFixed(2)} tiles away`);
      out.push(`${o.kind} ${o.x},${o.z}`);
    }
    assert.equal(objs.list.filter((o) => o.kind === 'well').length, 2);
    assert.equal(objs.list.filter((o) => o.kind === 'beacon').length, 2);
    return out.join('; ');
  });

  // Look at each objective, read the object id (normal pass alpha) and the frame.
  const look = async (k, over) => page.evaluate(({ k, over, objs }) => {
    const hc = window.__hc, o = objs.list[k];
    window.__objOver = over ? { [k]: over } : {};
    hc.camera(o.x, o.z); hc.step(1); hc.render(); hc.render();
    const recipe = o.kind === 'well' ? 'lantern-well' : 'beacon-stone', id = objs.props.find((p) => p.recipe === recipe).id;
    const nor = hc.readPass('normal'), f = hc.readLowRes(), { w, h } = f;
    const app = window.__hcApp, y = app.st.map.heightAt(o.x, o.z);
    const c = hc.project(o.x, y, o.z).map(Math.round), cy = h - 1 - c[1]; // rows bottom-up
    // id extent in a 60 px box around the spot
    let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1, n = 0;
    for (let yy = Math.max(0, cy - 60); yy < Math.min(h, cy + 60); yy++) for (let xx = Math.max(0, c[0] - 60); xx < Math.min(w, c[0] + 60); xx++) {
      if (nor.data[(yy * w + xx) * 4 + 3] !== id) continue;
      n++; x0 = Math.min(x0, xx); x1 = Math.max(x1, xx); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy);
    }
    // the frame in a box around the spot (the capture ring and its light), for state comparisons; the ring
    // lies on whatever the depth holds (on the river: the bed), so the box reaches below the spot
    const R = o.kind === 'well' ? 2.5 : 3, e = hc.project(o.x + R + 1.5, y, o.z), rx = Math.round(Math.abs(e[0] - c[0]));
    const bx0 = Math.max(0, c[0] - rx), bx1 = Math.min(w, c[0] + rx), by0 = Math.max(0, cy - rx), by1 = Math.min(h, cy + rx);
    const box = [];
    for (let yy = by0; yy < by1; yy++) for (let xx = bx0; xx < bx1; xx++) {
      const i = (yy * w + xx) * 4;
      box.push(nor.data[i + 3] === id ? -1 : (f.data[i] << 16) | (f.data[i + 1] << 8) | f.data[i + 2]);
    }
    return { w: n ? x1 - x0 + 1 : 0, hgt: n ? y1 - y0 + 1 : 0, n, box, low: [w, h] };
  }, { k, over, objs });

  await check(`${tag}: each well and stone is at least ${MIN_PX} low-res px across at the default zoom`, async () => {
    const out = [];
    for (let k = 0; k < objs.list.length; k++) {
      const r = await look(k, null);
      out.push(`${objs.list[k].kind} ${r.w}x${r.hgt} px`);
      assert.ok(r.w >= MIN_PX, `${objs.list[k].kind} ${k}: ${r.w} px across (low ${r.low.join('x')})`);
    }
    return out.join(', ');
  });

  await check(`${tag}: a lit well differs in colour from a dark one; a taken, an open and a closed stone differ`, async () => {
    // pixels around the objective whose colour moves by more than 40 RGB units between two states, and
    // the mean colour of those pixels in each state
    const cmp = (A, B) => {
      let n = 0; const ma = [0, 0, 0], mb = [0, 0, 0];
      for (let i = 0; i < A.box.length; i++) {
        const a = A.box[i], b = B.box[i];
        if (a < 0 || b < 0) continue;
        const ca = [a >> 16, (a >> 8) & 255, a & 255], cb = [b >> 16, (b >> 8) & 255, b & 255];
        if (Math.hypot(ca[0] - cb[0], ca[1] - cb[1], ca[2] - cb[2]) <= 40) continue;
        n++; for (let k = 0; k < 3; k++) { ma[k] += ca[k]; mb[k] += cb[k]; }
      }
      return { n, a: ma.map((v) => (n ? v / n : 0).toFixed(0)).join(','), b: mb.map((v) => (n ? v / n : 0).toFixed(0)).join(',') };
    };
    const out = [], bad = [];
    const kw = objs.list.findIndex((o) => o.kind === 'well'), kb = objs.list.findIndex((o) => o.kind === 'beacon');
    const dark = await look(kw, { lit: false }), lit = await look(kw, { lit: true });
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `objective-well-lit-${tag}.png`) });
    const closed = await look(kb, { open: false, owner: -1 }), open = await look(kb, { open: true, owner: -1 }), own = await look(kb, { open: true, owner: 1 });
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `objective-stone-owned-${tag}.png`) });
    for (const [name, A, B] of [['well dark/lit', dark, lit], ['stone closed/open', closed, open], ['stone open/taken', open, own], ['stone closed/taken', closed, own]]) {
      const r = cmp(A, B);
      out.push(`${name}: ${r.n} px change (${r.a} -> ${r.b})`);
      if (r.n < MIN_CHANGED) bad.push(name);
    }
    assert.ok(!bad.length, `under ${MIN_CHANGED} px change: ${bad.join(', ')}; ${out.join('; ')}`);
    return out.join('; ');
  });
  await check(`${tag}: warning, lit lantern and contested blades reach the world and minimap`, async () => {
    const phases = [];
    for (const stage of ['warning', 'active', 'contest']) {
      const result = await page.evaluate((stage) => {
        const app = window.__hcApp, hc = window.__hc, m = app.match, w = m.ctx.world, f = w.f;
        window.__objOver = {};
        // Jump across the actual alert ticks. The first-use hints would
        // have expired long before this in a match played at normal speed.
        app.st.hint = app.st.itemHint = null;
        hc.setTime(stage === 'warning' ? 109.9 : stage === 'active' ? 119.9 : 120.4);
        const o = m.rules.state().objectives.find((v) => v.kind === 'well');
        const contest = stage === 'contest';
        function place(id, dx, dz) {
          const i = w.idx(id);
          f.x[i] = f.px[i] = o.x + dx;
          f.z[i] = f.pz[i] = o.z + dz;
        }
        place(m.player.id, contest ? -1.6 : -4, contest ? 0.8 : 5);
        if (contest) place(m.heroes.find((h) => h.team !== m.player.team).id, 1.6, 0.8);
        hc.camera(o.x, o.z); hc.step(9); app.st.hud.refresh();
        // A newly opened card reports its size for placement on the next draw.
        hc.render(); hc.render();
        const mark = app.st.hud.m.minimap.objectives.find((v) => v.kind === 'well');
        // Compare the area over the beam with and without the signal at
        // the same simulation tick. Exclude the changing ring and light.
        const shown = hc.readLowRes(), pixels = shown.data.slice();
        const blockers = hc.labels().map((l) => l.css);
        if (app.st.cardRect) blockers.push(app.st.layout.cssRect(app.st.cardRect));
        const sz = app.renderer.size, css = sz.scale * sz.css[0] / sz.device[0];
        window.__objOver = { 0: { featured: false, warning: false, contestNow: false } };
        hc.render();
        const bare = hc.readLowRes().data;
        window.__objOver = {}; hc.render();
        // The contested icon sits above the nameplates. Ignore the name
        // pixels that can move lower down when the HUD repositions a card.
        const [cx, bottom] = hc.project(o.x, contest ? 8 : 3.5, o.z), top = hc.project(o.x, contest ? 11.5 : 6.5, o.z)[1];
        let changed = 0, covered = 0;
        for (let y = Math.max(0, Math.floor(top)); y < bottom && y < shown.h; y++) {
          for (let x = Math.round(cx) - 30; x <= Math.round(cx) + 30; x++) {
            const k = ((shown.h - 1 - y) * shown.w + x) * 4;
            if (pixels[k] === bare[k] && pixels[k + 1] === bare[k + 1] && pixels[k + 2] === bare[k + 2]) continue;
            changed++;
            const u = (x - 1) * css, v = (y - 1 - sz.view[1]) * css + sz.css[1];
            if (blockers.some((r) => u >= r.x && u < r.x + r.w && v >= r.y && v < r.y + r.h)) covered++;
          }
        }
        return { mark, changed, covered };
      }, stage);
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `well-${stage}-${tag}.png`) });
      assert.equal(result.mark.featured, true, stage);
      assert.equal(result.mark.warning, stage === 'warning', stage);
      assert.equal(result.mark.contestNow, stage === 'contest', stage);
      assert.equal(result.mark.lit, stage !== 'warning', stage);
      assert.ok(result.changed >= 35, stage + ': only ' + result.changed + ' pixels above the beam changed');
      assert.ok(result.covered < result.changed * 0.05, stage + ': a name or card covers ' + result.covered + '/' + result.changed + ' signal pixels');
      phases.push(stage + ' ' + result.changed + ' px');
    }
    return phases.join(', ');
  });

  await check(`${tag}: no page errors`, async () => { assert.ok(!errors.length, errors.slice(0, 3).join(' | ')); });
  await page.close();
}
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
