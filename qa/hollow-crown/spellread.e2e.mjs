// P4B readable spells in a live bot match (finding M-SPELLREAD), browser part.
// Run (site served): NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/spellread.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS (default games/hollow-crown/log/shots/p4b),
//      FRAMES (default 8), SEED (default 3), VIEW (default 1280x720; R5 P5A: 390x844 for the phone),
//      ONLY (hero ids, comma separated: only their casts count, e.g. the R5 wave pell,hesper,fenna,ossery).
// A 5v5 bot match at VIEW (1280x720), Low quality. Every hero in HERO_IDS counts (R5: ten heroes). The sim runs tick by tick without drawing; when a hero
// starts a cast (castStart) in a fight (3+ heroes of both teams within 9 tiles, the caster seen by the
// player's team), the camera centres on the spell, one frame is drawn on the castStart tick and saved.
//  1. 8 teamfight frames with a castStart, each with the windup mark drawn in the same frame: the
//     expected side colour (ally teal, enemy red-orange) is present round the mark and outweighs the
//     other side's colour there. The PNGs are for the judge (name the shape and the team in each).
//  2. viewer relative: as Veilwood (main.js's own player.setViewer call), an Emberhold cast is
//     red-orange and a Veilwood cast teal
//  3. no page errors
//  4. R6 P6A: near-white spell art (luma over 230, a pixel effects changed) covers at most 3% of each frame;
//     nofx-*.png is the same frame with no effects, for the judge (spell area against the ground)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/p4b');
const FRAMES = +(process.env.FRAMES || 8);
const SEED = +(process.env.SEED || 3);
const [VW, VH] = (process.env.VIEW || '1280x720').split('x').map(Number);
const { HERO_IDS: ALL_HEROES } = await import(path.join(ROOT, 'public/hollow-crown/game/content/heroes.js'));
const HERO_IDS = process.env.ONLY ? process.env.ONLY.split(',') : ALL_HEROES;
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e && e.message).split('\n').join('\n     ')); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

function png(file, img, scale = 2) {
  const w = img.w * scale, h = img.h * scale;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    const sy = img.h - 1 - Math.floor(y / scale);
    for (let x = 0; x < w; x++) { const so = (sy * img.w + Math.floor(x / scale)) * 4, o = y * (w * 4 + 1) + 1 + x * 4; for (let c = 0; c < 4; c++) raw[o + c] = img.data[so + c]; raw[o + 3] = 255; }
  }
  const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = (b) => { let c = -1; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
const { chromium } = require('playwright');
fs.mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ args: ARGS });
const errors = [];

// Run a match as `side`; collect up to `want` teamfight castStart frames. -> [{ ability, team, viewer, img, at, ... }]
async function collect(side, want, seed) {
  const page = await browser.newPage({ viewport: { width: VW, height: VH } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(SITE + `/hollow-crown/?test&seed=${seed}&quality=low`);
  await page.waitForFunction(() => window.__hc && window.__hc.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.__hc.ready);
  const start = await page.evaluate(async (o) => {
    const r = await window.__hc.start({ side: o.side, hero: o.side === 'veilwood' ? 'mirrow' : 'brannoc', bot: true, seed: o.seed, size: 5 });
    const app = window.__hcApp;
    // no screen shake: a shaking camera moves each draw, and the check compares two draws
    app.camera.setReducedMotion(true);
    // the viewer is main.js's own setViewer call (P4E wired it when the match started): no override here
    if (app.fx.player.viewerTeam !== r.team) throw new Error('main.js did not set the fx viewer team');
    window.__cs = [];
    app.match.ctx.events.on('castStart', (e) => window.__cs.push({ unit: e.unit, ability: e.ability, x: e.x, z: e.z, target: e.target, ticks: e.ticks, tick: app.match.ctx.tick }));
    return r;
  }, { side, seed });
  const out = [];
  const used = new Map();
  for (let chunk = 0; chunk < 400 && out.length < want; chunk++) {
    const got = await page.evaluate(async (o) => {
      const hc = window.__hc, app = window.__hcApp, m = app.match, ctx = m.ctx, w = ctx.world, f = w.f;
      const HEROES = new Set(o.heroes);
      const SINK = window.__sink || (window.__sink = { lights: [], decals: [], shake() {} });
      const flush = () => { SINK.lights.length = 0; SINK.decals.length = 0; };
      for (let k = 0; k < 300; k++) {
        window.__cs.length = 0;
        app.frameInput(1 / 30); app.step(1);
        if (m.winner() >= 0) return { done: true, time: m.time() };
        let pick = null;
        for (const e of window.__cs) {
          const hero = e.ability.split('.')[0];
          if (!HEROES.has(hero) || e.ticks < 3 || !w.alive(e.unit)) continue;
          if ((o.used[e.ability] || 0) >= o.maxPer) continue;
          const i = w.idx(e.unit);
          if (!app.mirror.f.seen[i]) continue;
          const team = f.team[i], cx = f.x[i], cz = f.z[i];
          // a fight: 3+ living heroes within 9 tiles, both teams
          const near = [0, 0];
          for (const h of m.rules.state().heroes) {
            if (!h || !h.alive) continue;
            const j = w.idx(h.id);
            if (Math.hypot(f.x[j] - cx, f.z[j] - cz) <= 9) near[h.team]++;
          }
          if (near[0] + near[1] < 3 || !near[0] || !near[1]) continue;
          pick = { e, team, cx, cz, near };
          break;
        }
        // effects keep game time between drawn frames (so no stale marks pile up)
        if (!pick) { flush(); app.fx.update(1 / 30, SINK); continue; }
        {
          const { e, team, cx, cz, near } = pick;
          // centre between caster and point (the mark), draw the castStart tick, read it
          // (a dash or a blink may aim at a far point: the shape starts at the caster, so the camera
          // looks at most 6 tiles along the aim)
          const ax = e.x - cx, az = e.z - cz, al = Math.hypot(ax, az), ak = al > 6 ? 6 / al : 1;
          const mx = cx + ax * ak / 2, mz = cz + az * ak / 2;
          // a locked camera on the mark (a free camera stops at the map edge, and fights are often near it)
          app.camera.follow(() => [mx, mz]); app.camera.setLock(true);
          app.render(1, 1 / 30);
          app.render(1, 0); // a second draw at dt 0: what changes between draws is then only the mark
          const img = hc.readLowRes();
          // the same frame without the marks (stopped aim effects draw nothing at dt 0): the difference is the mark
          app.fx.player.stopWhere((I) => !!I.def.aim && I.src === e.unit);
          app.render(1, 0);
          const bare = hc.readLowRes();
          const diff = { teal: 0, red: 0, other: 0 };
          const mask = new Uint8Array(img.w * img.h);
          for (let q = 0; q < img.data.length; q += 4) {
            const r = img.data[q], g = img.data[q + 1], b = img.data[q + 2];
            if (Math.abs(r - bare.data[q]) + Math.abs(g - bare.data[q + 1]) + Math.abs(b - bare.data[q + 2]) < 24) continue;
            mask[q >> 2] = 1;
            if (g > r + 20 && b > r + 10) diff.teal++; else if (r > g + 30 && r > b + 40) diff.red++; else diff.other++;
          }
          // R6 P6A (R5 playtest problem 8): near-white spell ground. The same frame with no effect at all;
          // a pixel that changed and is near-white (luma over 230) in the frame is near-white spell art.
          app.fx.player.stopWhere(() => true);
          app.render(1, 0);
          const nofx = hc.readLowRes();
          let white = 0, whiteAll = 0, fxPx = 0;
          for (let q = 0; q < img.data.length; q += 4) {
            const r = img.data[q], g = img.data[q + 1], b = img.data[q + 2], l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            const changed = Math.abs(r - nofx.data[q]) + Math.abs(g - nofx.data[q + 1]) + Math.abs(b - nofx.data[q + 2]) >= 24;
            if (changed) fxPx++;
            if (l > 230) { whiteAll++; if (changed) white++; }
          }
          const fxs = app.fx.stats();
          const pc = hc.project(cx, app.map.heightAt(cx, cz), cz), pp = hc.project(e.x, app.map.heightAt(e.x, e.z), e.z);
          app.camera.setLock(false);
          app.camera.follow(() => { const j = w.idx(m.player.id); return w.alive(m.player.id) ? [f.x[j], f.z[j]] : null; });
          return { ability: e.ability, team, viewer: m.player.team, ticks: e.ticks, time: m.time(), near, img, white, whiteAll, fxPx, nofx, decals: fxs.decals, pc, pp, diff, mask: Array.from(mask) };
        }
      }
      return { time: m.time() };
    }, { used: Object.fromEntries(used), maxPer: side === 'emberhold' ? 1 : 2, heroes: HERO_IDS });
    if (got.done) break;
    if (!got.ability) continue;
    used.set(got.ability, (used.get(got.ability) || 0) + 1);
    out.push(got);
    console.log(`     ${side} ${got.ability} mark ${JSON.stringify(got.diff)}`);
    console.log(`     ${side} ${got.ability} (team ${got.team}, viewer ${got.viewer}) at ${got.time.toFixed(1)} s, ${got.near[0]}v${got.near[1]} heroes, windup ${got.ticks} ticks, ${got.decals} decals`);
  }
  await page.close();
  return out;
}

try {
  const t0 = Date.now();
  const ember = await collect('emberhold', FRAMES, SEED);
  // the mark alone: its pixels over the frame dimmed to a third (for the judge)
  const markPng = (file, g) => {
    const d = g.img.data.slice();
    for (let q = 0; q < d.length; q += 4) if (!g.mask[q >> 2]) { d[q] = d[q] / 3; d[q + 1] = d[q + 1] / 3; d[q + 2] = d[q + 2] / 3; }
    png(file, { w: g.img.w, h: g.img.h, data: d });
  };
  ember.forEach((g, k) => markPng(path.join(SHOTS, `mark-${k + 1}-${g.ability.replace('.', '-')}.png`), g));
  ember.forEach((g, k) => png(path.join(SHOTS, `fight-${k + 1}-${g.ability.replace('.', '-')}-${g.team === g.viewer ? 'ally' : 'enemy'}.png`), g.img));
  // the mark's pixels (frame with marks minus the same frame without): mostly the side colour
  const judgeOf = (g) => {
    const ally = g.team === g.viewer, d = g.diff, n = d.teal + d.red + d.other;
    return { ...g, ally, n, ok: n >= 40 && (ally ? d.teal > 2 * d.red && d.teal >= n * 0.5 : d.red > 2 * d.teal && d.red >= n * 0.5) };
  };
  const judge = ember.map(judgeOf);
  await check(`1 ${FRAMES} teamfight frames with a castStart show the windup mark in the side colour`, () => {
    assert(judge.length >= FRAMES, `only ${judge.length} teamfight castStart frames found`);
    const bad = judge.filter((j) => !j.ok);
    const rows = judge.map((j) => `${j.ability} ${j.ally ? 'ally' : 'enemy'}: mark ${j.n} px, teal ${j.diff.teal} red ${j.diff.red} other ${j.diff.other}`);
    assert(bad.length === 0, `${bad.length} frames without the side colour: ${bad.map((j) => j.ability).join(', ')}\n${rows.join('\n')}`);
    return rows.join('; ');
  });
  ember.forEach((g, k) => png(path.join(SHOTS, `nofx-${k + 1}-${g.ability.replace('.', '-')}.png`), g.nofx));
  await check('4 near-white spell ground (luma over 230, changed by effects) covers at most 3% of each fight frame (R6)', () => {
    const rows = ember.map((g) => { const n = g.img.w * g.img.h; return { ok: g.white <= n * 0.03, row: `${g.ability} ${(100 * g.white / n).toFixed(2)}% (all near-white ${(100 * g.whiteAll / n).toFixed(2)}%, effects ${(100 * g.fxPx / n).toFixed(1)}%)` }; });
    assert(rows.length > 0 && rows.every((r) => r.ok), rows.map((r) => r.row).join('; '));
    return rows.map((r) => r.row).join('; ');
  });
  const veil = await collect('veilwood', 4, SEED + 1);
  veil.forEach((g, k) => png(path.join(SHOTS, `veil-${k + 1}-${g.ability.replace('.', '-')}-${g.team === g.viewer ? 'ally' : 'enemy'}.png`), g.img));
  await check('2 viewer relative: as Veilwood, Emberhold casts are red-orange and Veilwood casts teal', () => {
    assert(veil.length >= 2, `only ${veil.length} frames`);
    const rows = veil.map((g) => { const j = judgeOf(g); return { ok: j.ok && j.ally === (g.team === 1), row: `${g.ability} team ${g.team}: mark ${j.n} px, teal ${g.diff.teal} red ${g.diff.red}` }; });
    assert(rows.every((r) => r.ok), rows.map((r) => r.row).join('; '));
    return rows.map((r) => r.row).join('; ');
  });
  await check('3 no page errors', () => { assert(errors.length === 0, errors.slice(0, 3).join(' | ')); });
  console.log(`     shots in ${path.relative(ROOT, SHOTS)}; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
} finally {
  await browser.close();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
