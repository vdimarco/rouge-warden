// Browser check for the bog pools drawn as water (graphics round 5, track S; openspec design.md
// "Graphics round 5, track S: bog pools drawn as water").
// Run (site served): SITE_URL=http://127.0.0.1:8765 NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/pools.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), GAME (path under the site, default hollow-crown; point it at a
// copy of an older tree to measure that tree), SIZES (default 1920x1080x1,844x390x3), JSON (file for the raw figures).
// Method: a live bot match, seed 3, Medium graphics, pixels high, fog and bars off, 150 ticks into each mood (day,
// dusk, night). Three Shardfen spots: 100:50 and 105:40 (bog pools off the river) and 88:72 (pools and the river).
// - A pit pixel is terrain (G-buffer id 1) with the water material (normal.b & 127 = 10) and no water-pass alpha:
//   a pool cell drawn as bare ground, the square dip of the old map.
// - Standing water is a water-pass pixel or a pit pixel (what a player reads as water).
// Gates, in every frame:
// 1. Coverage: pits at most PIT % of the frame (43994ddf: 2.5 to 8.1%).
// 2. Shape: of the edge steps of the standing-water mask (a row or column neighbour pair that differs), at most
//    STRAIGHT % lie in straight runs of RUN texels or more (43994ddf: 30.5 to 38%).
// 3. No holes, at the two off-river spots: the share of standing-water pixels with luma under 40 in the final
//    low-res frame is at most the share of pit pixels under 40 on 43994ddf (BASE_DARK, per size, mood and spot).
// 4. By day the standing water at the off-river spots has at least 3 colours.
// 5. At the off-river spots the pools have a rim (band 0 in the water info): at least RIM % of their pixels.
// 6. Pan (day, time held): of the pixels that are water in both frames of a 2.5 x 1.5 tile camera move,
//    aligned by the projected shift, at most PAN_CHANGED % change colour (the pools hold still).
// 7. Fog of war (fix round, critic of 434d5989: pools drew unfogged, as bright teal blobs across fogged jungle).
//    Fog on, day and dusk, a friendly creep put down at the spot so part of the frame is seen and part fogged:
//    of the frame's unknown pixels (glow alpha 0) at most FOG_WET % are
//    drawn by the water pass (the river may cross 88:72, so only the off-river spots), and the seen part
//    still shows pool water. After that creep dies, explored water must stay visible in muted tones.
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const GAME = process.env.GAME || 'hollow-crown';
const SIZES = (process.env.SIZES || '1920x1080x1,844x390x3').split(',').map((s) => s.split('x').map(Number));
const PIT = 1.5, STRAIGHT = 20, RUN = 6, DARK_L = 40, PAN_CHANGED = 0.5, RIM = 3, FOG_WET = 0.05, SEEN_WET = 0.5;
const SPOTS = [[100, 50], [105, 40], [88, 72]];
// 43994ddf, pit pixels with luma under 40 (%), per size key, mood and spot.
const BASE_DARK = {
  '1920x1080': { day: { '100:50': 22.5, '105:40': 25.4 }, dusk: { '100:50': 44.1, '105:40': 45.5 }, night: { '100:50': 27.2, '105:40': 29.8 } },
  '844x390': { day: { '100:50': 19.0, '105:40': 22.4 }, dusk: { '100:50': 51.4, '105:40': 52.3 }, night: { '100:50': 31.1, '105:40': 31.9 } },
};

let passed = 0, failed = 0;
function check(name, ok, msg) { if (ok) passed++; else failed++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (msg ? '\n     ' + msg : '')); }

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const all = [];
for (const [vw, vh, dpr] of SIZES) {
  const key = `${vw}x${vh}`;
  const touch = vw < 1000;
  const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${SITE}/${GAME}/?test&quality=medium&seed=3&pixels=high`);
  await page.waitForFunction(() => window.__hc, null, { timeout: 90000 });
  await page.evaluate(async () => { await window.__hc.ready; });
  await page.evaluate(() => {
    const hc = window.__hc;
    hc.start({ side: 'emberhold', hero: 'sela', bot: true, lock: false, seed: 3 });
    hc.step(900); hc.command({ type: 'center', on: false }); hc.debug({ fog: false, bars: false });
  });
  for (const mood of ['day', 'dusk', 'night']) {
    await page.evaluate((m) => { const hc = window.__hc; hc.setMood(m); hc.step(150); }, mood);
    for (const [x, z] of SPOTS) {
      const r = await page.evaluate(([x, z, RUN, DARK_L]) => {
        const hc = window.__hc; hc.camera(x, z); hc.step(2); hc.render();
        const n = hc.readPass('normal'), wa = hc.readPass('water'), f = hc.readLowRes();
        const W = n.w, H = n.h, N = W * H;
        const any = new Uint8Array(N), pit = new Uint8Array(N);
        let pits = 0, wetN = 0, anyN = 0, dark = 0;
        const cols = new Set();
        for (let i = 0; i < N; i++) {
          const wet = wa.data[i * 4 + 3] > 127;
          const terrainWater = n.data[i * 4 + 3] === 1 && (n.data[i * 4 + 2] & 127) === 10;
          if (wet) wetN++;
          if (terrainWater && !wet) { pit[i] = 1; pits++; }
          if (wet || pit[i]) {
            any[i] = 1; anyN++;
            const R = f.data[i * 4], G = f.data[i * 4 + 1], B = f.data[i * 4 + 2];
            if (0.2126 * R + 0.7152 * G + 0.0722 * B < DARK_L) dark++;
            cols.add((R << 16) | (G << 8) | B);
          }
        }
        const straight = (m) => {
          let all = 0, inRun = 0;
          for (let x = 0; x < W - 1; x++) { let run = 0; for (let y = 0; y <= H; y++) { const e = y < H && m[y * W + x] !== m[y * W + x + 1]; if (e) { run++; all++; } else { if (run >= RUN) inRun += run; run = 0; } } }
          for (let y = 0; y < H - 1; y++) { let run = 0; for (let x = 0; x <= W; x++) { const e = x < W && m[y * W + x] !== m[(y + 1) * W + x]; if (e) { run++; all++; } else { if (run >= RUN) inRun += run; run = 0; } } }
          return all ? +(100 * inRun / all).toFixed(1) : 0;
        };
        // The pools' rim: water-pass pixels written as band 0 (a pool's body is band 1 to 3; off the river
        // only pools are water). rimRun5: share of rim pixels in row or column runs of 5 or more (the
        // places.e2e foam measure), reported.
        const rim = new Uint8Array(N); let rimN = 0;
        for (let i = 0; i < N; i++) if (wa.data[i * 4 + 3] > 127 && wa.data[i * 4] < 13) { rim[i] = 1; rimN++; }
        const hit = new Uint8Array(N);
        for (let y = 0; y < H; y++) for (let x = 0; x < W;) { if (!rim[y * W + x]) { x++; continue; } let e = x; while (e < W && rim[y * W + e]) e++; if (e - x >= 5) for (let k = x; k < e; k++) hit[y * W + k] = 1; x = e; }
        for (let x = 0; x < W; x++) for (let y = 0; y < H;) { if (!rim[y * W + x]) { y++; continue; } let e = y; while (e < H && rim[e * W + x]) e++; if (e - y >= 5) for (let k = y; k < e; k++) hit[k * W + x] = 1; y = e; }
        let rimRun = 0; for (let i = 0; i < N; i++) rimRun += hit[i];
        return { rimShare: wetN ? +(100 * rimN / wetN).toFixed(1) : 0, rimRun5: rimN ? +(100 * rimRun / rimN).toFixed(1) : 0, w: W, h: H, pitShare: +(100 * pits / N).toFixed(2), wetShare: +(100 * wetN / N).toFixed(2), waterShare: +(100 * anyN / N).toFixed(2), dark: anyN ? +(100 * dark / anyN).toFixed(1) : 0, colours: cols.size, straight: straight(any) };
      }, [x, z, RUN, DARK_L]);
      const spot = `${x}:${z}`;
      all.push({ size: key, dpr, mood, spot, ...r });
      const tag = `${key} ${mood} ${spot}`;
      check(`${tag} pits at most ${PIT}% of the frame`, r.pitShare <= PIT, `pits ${r.pitShare}%, water pass ${r.wetShare}%`);
      check(`${tag} standing-water edges in straight runs of ${RUN}+ at most ${STRAIGHT}%`, r.straight <= STRAIGHT, `${r.straight}%`);
      const base = BASE_DARK[key] && BASE_DARK[key][mood][spot];
      if (base !== undefined) check(`${tag} standing water under luma ${DARK_L} at most the base pits' ${base}%`, r.dark <= base, `${r.dark}% of ${r.waterShare}% of the frame`);
      if (base !== undefined && mood === 'day') check(`${tag} standing water has at least 3 colours by day`, r.colours >= 3, `${r.colours} colours`);
      if (base !== undefined) check(`${tag} the pools have a rim (at least ${RIM}% of their pixels)`, r.rimShare >= RIM, `rim ${r.rimShare}% of the water pass, ${r.rimRun5}% of it in row or column runs of 5+`);
    }
  }
  // Pan: the pools hold still. Day, time held (render only, no step): the frame at 100:50 and the frame
  // after the camera moved 2.5 tiles east and 1.5 south, aligned by the projected shift of a world point.
  // Of the pixels that are pool water in both frames, at most PAN_CHANGED % may change colour.
  const pan = await page.evaluate(([B]) => {
    const hc = window.__hc; hc.setMood('day'); hc.step(150);
    const grab = (x, z) => { hc.camera(x, z); hc.render(); const p = hc.project(100, 0, 50); return { p, f: hc.readLowRes(), wa: hc.readPass('water') }; };
    const A = grab(100, 50), C = grab(102.5, 51.5);
    const dx = Math.round(C.p[0] - A.p[0]), dy = Math.round(C.p[1] - A.p[1]), W = A.f.w, H = A.f.h;
    let both = 0, changed = 0, ground = 0, groundChanged = 0;
    for (let y = B; y < H - B; y++) for (let x = B; x < W - B; x++) {
      // readLowRes rows are bottom-up: a shift of dy rows from the top is -dy rows here
      const x2 = x + dx, y2 = y - dy;
      if (x2 < B || y2 < B || x2 >= W - B || y2 >= H - B) continue;
      const i = (y * W + x) * 4, j = (y2 * W + x2) * 4;
      const wa = A.wa.data[i + 3] > 127, wc = C.wa.data[j + 3] > 127;
      const diff = A.f.data[i] !== C.f.data[j] || A.f.data[i + 1] !== C.f.data[j + 1] || A.f.data[i + 2] !== C.f.data[j + 2];
      if (wa && wc) { both++; if (diff) changed++; } else if (!wa && !wc) { ground++; if (diff) groundChanged++; }
    }
    return { dx, dy, both, changed, ground, groundChanged };
  }, [12]);
  const panShare = pan.both ? 100 * pan.changed / pan.both : 100;
  check(`${key} pools hold still on a pan (at most ${PAN_CHANGED}% of pool pixels change)`, pan.both > 1000 && panShare <= PAN_CHANGED,
    `shift ${pan.dx},${pan.dy}: ${pan.changed} of ${pan.both} pool pixels changed (${panShare.toFixed(2)}%); other pixels ${pan.groundChanged} of ${pan.ground} (${(100 * pan.groundChanged / Math.max(1, pan.ground)).toFixed(2)}%)`);
  // Fog of war (gate 7).
  await page.evaluate(() => window.__hc.debug({ fog: true }));
  for (const mood of ['day', 'dusk']) {
    await page.evaluate((m) => { const hc = window.__hc; hc.setMood(m); hc.step(30); }, mood);
    for (const [x, z] of SPOTS.slice(0, 2)) {
      const r = await page.evaluate(([x, z]) => {
        const hc = window.__hc, a = window.__hcApp, m = a.match;
        const H = m.rules.state().heroes.filter(Boolean).map((h) => h.hero);
        const kind = m.ctx.kindList.map((k) => k && k.name).find((n) => n && !H.includes(n) && !/tower|crown|well|stone|fountain|maw/i.test(n));
        const id = hc.spawn(kind, m.player.team, x + 3, z);
        hc.camera(x, z); hc.step(6); hc.render();
        const g = hc.readPass('glow'), wa = hc.readPass('water'), N = g.w * g.h;
        const before = hc.readLowRes(), mark = hc.project(x, 0, z);
        let fog = 0, fogWet = 0, seenWet = 0;
        for (let i = 0; i < N; i++) {
          const wet = wa.data[i * 4 + 3] > 127;
          if (!g.data[i * 4 + 3]) { fog++; if (wet) fogWet++; } else if (wet && g.data[i * 4 + 3] >= 128) seenWet++;
        }
        hc.kill(id); hc.step(30); hc.render();
        // Even with follow off a last hit can shake the camera between samples.
        // Reproject low-res pixels (the frame buffer is bottom-up).
        const [dx, dy] = hc.project(x, 0, z).map((v, i) => Math.round(v - mark[i]));
        const seed = hc.readPass('glow'), water = hc.readPass('water'), after = hc.readLowRes();
        let explored = 0, retained = 0, oldL = 0, newL = 0;
        const luma = (f, j) => 0.2126 * f.data[j] + 0.7152 * f.data[j + 1] + 0.0722 * f.data[j + 2];
        for (let j = 0; j < N * 4; j += 4) {
          const u = (j / 4) % g.w + dx, v = Math.floor(j / (4 * g.w)) - dy;
          if (u < 0 || u >= g.w || v < 0 || v >= g.h) continue;
          const k = 4 * (v * g.w + u);
          if (g.data[j+3] < 128 || wa.data[j+3] <= 127 || seed.data[k+3] !== 1) continue;
          explored++;
          if (water.data[k+3] > 127) {
            retained++;
            oldL += luma(before, j);
            newL += luma(after, k);
          }
        }
        return { dx, dy, explored, retained, oldL, newL, fogShare: +(100 * fog / N).toFixed(1), fogWet: fog ? +(100 * fogWet / fog).toFixed(2) : 0, seenWet: +(100 * seenWet / N).toFixed(2) };
      }, [x, z]);
      const tag = `${key} fog ${mood} ${x}:${z}`;
      all.push({ size: key, dpr, mood, spot: `${x}:${z}`, fogOn: true, ...r });
      check(`${tag} no pool water in unexplored areas (at most ${FOG_WET}% of unknown pixels)`, r.fogWet <= FOG_WET && (mood !== "day" || r.fogShare > 5), `fog ${r.fogShare}% of the frame, water in it ${r.fogWet}%`);
      check(`${tag} explored pools stay shaded`, r.explored > 100 && r.retained >= 0.97 * r.explored && r.newL < r.oldL,
        `${r.retained} of ${r.explored} retained (${r.dx},${r.dy}), luma ${(r.oldL/r.retained).toFixed(1)} -> ${(r.newL/r.retained).toFixed(1)}`);
      check(`${tag} pools still show where seen (at least ${SEEN_WET}% of the frame)`, r.seenWet >= SEEN_WET, `seen water ${r.seenWet}% of the frame`);
    }
  }
  check(`${key} no page error`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();
}
await browser.close();
if (process.env.JSON) fs.writeFileSync(process.env.JSON, JSON.stringify(all, null, 1));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
