// Boot and testbed checks for Hollow Crown (package EI) in headless Chromium with SwiftShader.
// Run (site served on 8765): node qa/hollow-crown/boot.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), SHOTS=<dir> (default games/hollow-crown/log/shots/ei).
// Checks:
//  1. engine/API.md matches the built code: each `Exports:` line names exactly the static exports of
//     its file, every engine/*/index.js has a section (node, no browser).
//  2. /hollow-crown/?test reaches __hc.ready on the title screen with no console errors.
//  3. __hc.limits() lists the WebGL caps (every MAX_* of the limit rules, renderer, extensions).
//  4. The keys of window.__hc are exactly the `__hc keys:` line of API.md.
//  5. Testbed scenes lane-dusk and clash-night render stand-ins with lights, sun shadows, fog of war,
//     water, particles and debug overlays: each feature is on in the frame and turning it off changes
//     the image; every pass view can be read. Screenshots are saved for the critic next to A-01 and B-05.
//  6. clash-night: every unit has an animator, and each sim hit has a clip hit within one tick.
//  7. Losing and restoring the WebGL context (title and clash-night) leaves 0 changed pixels and
//     gl.getError() 0 (R0a CR-code 1).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUB = path.join(ROOT, 'public/hollow-crown');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/ei');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

// ---------- API.md vs code ----------
// Static export names of a module: export { a, b as c } [from], export function/const/let/class.
export function exportsOf(file) {
  const src = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const names = new Set();
  for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const part of m[1].split(',')) {
      const p = part.trim();
      if (p) { const as = p.split(/\s+as\s+/); names.add((as[1] || as[0]).trim()); }
    }
  }
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  return names;
}
const ticks = (line) => new Set([...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]));
// -> { sections: [{ file, names }], hcKeys: Set }
export function readApiDoc(file = path.join(PUB, 'engine/API.md')) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const sections = [];
  let cur = null, hcKeys = null;
  for (const l of lines) {
    const h = l.match(/^## (\S+\.js)\s*$/);
    if (h) { cur = { file: h[1], names: null }; sections.push(cur); continue; }
    if (l.startsWith('Exports:') && cur) cur.names = ticks(l);
    if (l.startsWith('__hc keys:')) hcKeys = ticks(l);
  }
  return { sections, hcKeys };
}
const diff = (a, b) => [...a].filter((x) => !b.has(x));

async function main() {
  const doc = readApiDoc();
  await check('engine/API.md names match the exports of the built code', () => {
    const problems = [];
    let names = 0;
    for (const s of doc.sections) {
      const file = path.join(PUB, s.file);
      if (!fs.existsSync(file)) { problems.push(`${s.file}: file missing`); continue; }
      if (!s.names) { problems.push(`${s.file}: no Exports line`); continue; }
      const real = exportsOf(file);
      const missing = diff(real, s.names), extra = diff(s.names, real);
      if (missing.length) problems.push(`${s.file}: not documented ${missing.join(', ')}`);
      if (extra.length) problems.push(`${s.file}: documented but not exported ${extra.join(', ')}`);
      names += real.size;
    }
    const engineDirs = fs.readdirSync(path.join(PUB, 'engine'), { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(path.join(PUB, 'engine', d.name, 'index.js')));
    for (const d of engineDirs) if (!doc.sections.some((s) => s.file === `engine/${d.name}/index.js`)) problems.push(`engine/${d.name}/index.js: no section`);
    assert(!problems.length, problems.join('\n     '));
    return `${doc.sections.length} modules, ${names} names, all ${engineDirs.length} engine folders covered`;
  });

  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ARGS });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('page: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await check('/hollow-crown/?test reaches __hc.ready with no console errors', async () => {
    const t0 = Date.now();
    await page.goto(SITE + '/hollow-crown/?test');
    await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
    const st = await page.evaluate(async () => { await window.__hc.ready; return window.__hc.state(); });
    assert(st.screen === 'title', 'screen is ' + st.screen);
    assert(!errors.length, errors.join('\n     '));
    return `ready in ${Date.now() - t0} ms on the ${st.screen} screen (mood ${st.mood})`;
  });

  await check('__hc.limits() lists the WebGL caps', async () => {
    const r = await page.evaluate(() => window.__hc.limits());
    const { LIMIT_RULES } = await import(path.join(PUB, 'engine/gl/context.js')).catch(() => ({ LIMIT_RULES: null }));
    const rules = LIMIT_RULES ? LIMIT_RULES.map((x) => x[0]) : ['MAX_TEXTURE_SIZE', 'MAX_DRAW_BUFFERS', 'MAX_VERTEX_ATTRIBS'];
    const maxKeys = Object.keys(r).filter((k) => k.startsWith('MAX_'));
    for (const k of rules) assert(k in r && r[k] !== undefined && r[k] !== null, 'missing ' + k);
    assert(maxKeys.length >= 20, 'only ' + maxKeys.length + ' MAX_ values');
    assert(typeof r.renderer === 'string' && r.renderer.length > 0, 'no renderer string');
    assert(Array.isArray(r.extensions), 'no extension list');
    return `${maxKeys.length} MAX_ values; MAX_TEXTURE_SIZE ${r.MAX_TEXTURE_SIZE}, MAX_DRAW_BUFFERS ${r.MAX_DRAW_BUFFERS}; ${r.extensions.length} extensions; below spec: ${r.low.join(', ') || 'none'}`;
  });

  await check('window.__hc keys match the `__hc keys:` line of API.md', async () => {
    assert(doc.hcKeys, 'API.md has no __hc keys line');
    const keys = new Set(await page.evaluate(() => Object.keys(window.__hc)));
    const missing = diff(keys, doc.hcKeys), extra = diff(doc.hcKeys, keys);
    assert(!missing.length && !extra.length, `not documented: ${missing.join(', ') || '-'}; documented but missing: ${extra.join(', ') || '-'}`);
    return `${keys.size} keys`;
  });

  fs.mkdirSync(SHOTS, { recursive: true });
  for (const scene of ['lane-dusk', 'clash-night']) {
    await check(`scene ${scene}: stand-ins with lights, shadows, fog, water, particles and debug overlays`, async () => {
      const r = await page.evaluate((name) => {
        const hc = window.__hc;
        hc.scene(name);
        hc.step(45); // particles build up, fog eases in
        const changed = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };
        const frame = () => hc.readLowRes().data;
        const base = frame();
        const rep = hc.report();
        const toggled = {};
        for (const [flag, on, off] of [['shadows', true, false], ['fog', true, false], ['lights', true, false], ['outlines', true, false]]) {
          hc.debug({ [flag]: off }); hc.render(); toggled[flag] = changed(base, frame()); hc.debug({ [flag]: on }); hc.render();
        }
        hc.debug({ lightRadii: true, units: true, hash: true }); hc.render();
        toggled.overlays = changed(base, frame());
        hc.debug({ lightRadii: false, units: false, hash: false }); hc.render();
        // Water: the water pass target has pixels where the river is.
        const w = hc.readPass('water').data;
        let water = 0; for (let i = 0; i < w.length; i += 4) if (w[i] || w[i + 1] || w[i + 2] || w[i + 3]) water++;
        const passes = {};
        for (const p of hc.passes()) { const d = hc.readPass(p); passes[p] = d.data.length === d.w * d.h * 4; }
        const after = changed(base, frame());
        return { rep, toggled, water, passes, after, st: hc.stats(), units: hc.state().units.length };
      }, scene);
      await page.screenshot({ path: path.join(SHOTS, `ei-${scene}-1280x720.png`) });
      const t = r.toggled;
      assert(r.units >= 7, 'units ' + r.units);
      assert(r.rep.lights >= 8 && r.st.lights >= 8, `lights given ${r.rep.lights}, drawn ${r.st.lights}`);
      assert(r.rep.particles > 0, 'no particles');
      assert(t.shadows > 0, 'shadows off changes nothing');
      assert(t.fog > 0, 'fog off changes nothing');
      assert(t.lights > 0, 'lights off changes nothing');
      assert(t.outlines > 0, 'outlines off changes nothing');
      assert(t.overlays > 0, 'debug overlays draw nothing');
      assert(r.water > 0, 'no water pixels');
      const bad = Object.keys(r.passes).filter((k) => !r.passes[k]);
      assert(!bad.length, 'pass views not readable: ' + bad.join(', '));
      assert(r.st.draws < 150, 'draws ' + r.st.draws);
      return `${r.units} units, ${r.rep.statics} statics, lights ${r.st.lights}, particles ${r.rep.particles}, draws ${r.st.draws}, tris ${r.st.tris}; ` +
        `pixels changed by off: shadows ${t.shadows}, fog ${t.fog}, lights ${t.lights}, outlines ${t.outlines}; overlays ${t.overlays}; water ${r.water} px; ${Object.keys(r.passes).length} pass views`;
    });
  }
  await check('no console errors after the scenes', () => { assert(!errors.length, errors.join('\n     ')); });

  // Each unit has its own animator; the clip's hit (or release) lands within a tick of the sim hit.
  await check('clash-night: every unit animated, clip hits land on the sim hits (__hc.anim, animEvents)', async () => {
    const r = await page.evaluate(() => {
      const hc = window.__hc; hc.scene('clash-night'); const t0 = hc.state().tick;
      for (let k = 0; k < 120; k++) hc.step(1);
      const hits = hc.events(t0).filter((e) => e.type === 'hit');
      const ah = hc.animEvents(t0).filter((e) => e.name === 'hit' || e.name === 'release');
      let matched = 0, worst = 0;
      for (const h of hits) {
        let best = 1e9;
        for (const e of ah) if (e.id === h.id) best = Math.min(best, Math.abs(e.tick - h.tick));
        if (best <= 1) matched++;
        if (best < 1e9) worst = Math.max(worst, best);
      }
      const a = hits.length ? hc.anim(hits[0].id) : null;
      return { rigs: hc.report().rigs, units: hc.state().units.length, hits: hits.length, matched, worst, a };
    });
    assert(r.rigs === r.units, `rigs ${r.rigs} of ${r.units} units`);
    assert(r.hits >= 10, 'sim hits ' + r.hits);
    assert(r.matched === r.hits, `${r.matched} of ${r.hits} hits matched`);
    assert(r.a && typeof r.a.clip === 'string' && typeof r.a.time === 'number', 'anim() gave ' + JSON.stringify(r.a));
    return `${r.rigs} rigs; ${r.matched} of ${r.hits} sim hits have a clip hit within ${r.worst} tick`;
  });

  // R0b CR-motion 2 and 7: at each attack start the target is within 30 deg of the facing, and the
  // hit lands 0.35 x the interval later (BIBLE windup), within one tick. Yaw 0 faces +z.
  await check('clash-night: attackers face their target at attack start, hit at 0.35 x interval', async () => {
    const r = await page.evaluate(() => {
      const hc = window.__hc; hc.scene('clash-night');
      const dt = 1 / 30, starts = new Map(), out = { attacks: 0, worstDeg: 0, faced: 0, hits: 0, onTime: 0, worstTick: 0 };
      for (let k = 0; k < 150; k++) {
        hc.step(1);
        const st = hc.state(), byId = new Map(st.units.map((u) => [u.id, u]));
        for (const e of hc.events(st.tick)) {
          const u = byId.get(e.id); if (!u) continue;
          if (e.type === 'attack') {
            const t = byId.get(u.target); if (!t) continue;
            const want = Math.atan2(t.x - u.x, t.z - u.z);
            let d = Math.abs(want - u.yaw) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d;
            const deg = d * 180 / Math.PI;
            out.attacks++; if (deg <= 30) out.faced++; out.worstDeg = Math.max(out.worstDeg, deg);
            starts.set(e.id, { tick: e.tick, every: u.attack });
          } else if (e.type === 'hit' && starts.has(e.id)) {
            const s = starts.get(e.id), off = Math.abs(e.tick - s.tick - 0.35 * s.every / dt);
            out.hits++; if (off <= 1) out.onTime++; out.worstTick = Math.max(out.worstTick, off);
            starts.delete(e.id);
          }
        }
      }
      return out;
    });
    assert(r.attacks >= 10, 'attack starts ' + r.attacks);
    assert(r.faced === r.attacks, `${r.faced} of ${r.attacks} attack starts face the target within 30 deg (worst ${r.worstDeg.toFixed(1)})`);
    assert(r.hits >= 10 && r.onTime === r.hits, `${r.onTime} of ${r.hits} hits at attack + 0.35 x interval (worst ${r.worstTick.toFixed(2)} ticks)`);
    return `${r.faced}/${r.attacks} faced (worst ${r.worstDeg.toFixed(1)} deg); ${r.onTime}/${r.hits} hits on time (worst ${r.worstTick.toFixed(2)} ticks)`;
  });

  // Lose the WebGL context and get it back: the frame (scene and UI) must come back the same.
  // No sim steps in between, so any changed pixel is a lost resource.
  const canvasDiff = (a, b) => page.evaluate(async ([a, b]) => {
    const load = (u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + u; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const cv = new OffscreenCanvas(ia.width, ia.height), x = cv.getContext('2d');
    x.drawImage(ia, 0, 0); const da = x.getImageData(0, 0, ia.width, ia.height).data;
    x.clearRect(0, 0, ia.width, ia.height); x.drawImage(ib, 0, 0); const db = x.getImageData(0, 0, ib.width, ib.height).data;
    let n = 0; for (let i = 0; i < da.length; i += 4) if (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2]) n++;
    return n;
  }, [a.toString('base64'), b.toString('base64')]);
  for (const screen of ['title', 'clash-night']) {
    await check(`context lost and restored on ${screen}: same pixels, no GL error`, async () => {
      await page.evaluate((s) => { if (s === 'title') window.__hc.title(); else { window.__hc.scene(s); window.__hc.step(10); } window.__hc.render(); }, screen);
      const before = await page.locator('canvas').screenshot();
      const r = await page.evaluate(async () => {
        const gl = document.querySelector('canvas').getContext('webgl2'), ext = gl.getExtension('WEBGL_lose_context');
        const wait = (type) => new Promise((res) => { const c = document.querySelector('canvas'); const f = () => { c.removeEventListener(type, f); setTimeout(res, 100); }; c.addEventListener(type, f); });
        const lost = wait('webglcontextlost'); ext.loseContext(); await lost;
        const back = wait('webglcontextrestored'); ext.restoreContext(); await back;
        window.__hc.render();
        return { glError: gl.getError(), lost: gl.isContextLost(), widgets: window.__hc.ui().length };
      });
      const after = await page.locator('canvas').screenshot();
      const changed = await canvasDiff(before, after);
      assert(!r.lost, 'context still lost');
      assert(r.glError === 0, 'gl.getError() ' + r.glError);
      assert(changed === 0, changed + ' pixels changed');
      assert(!errors.length, errors.join('\n     '));
      return `0 pixels changed, gl.getError() 0, ${r.widgets} UI widgets`;
    });
  }

  // R1 fix (CR-code 5): a map that does not load shows a note with a way back, and loading stays shut.
  await check('map 404: the page shows a note with Try again and Back to the arcade, loading is refused', async () => {
    const p2 = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await p2.route('**/content/map/ardenmere.json', (r) => r.fulfill({ status: 404, body: 'not found' }));
    await p2.goto(SITE + '/hollow-crown/?test');
    await p2.waitForFunction(() => window.__hc, null, { timeout: 60000 });
    await p2.evaluate(async () => { await window.__hc.ready; });
    const note = await p2.evaluate(() => { const el = document.getElementById('fail'); return { shown: !el.hidden, text: el.textContent, links: [...el.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href')]) }; });
    for (let k = 0; k < 6; k++) { await p2.keyboard.press('Enter'); await p2.evaluate(() => window.__hc.step(6)); }
    const r = await p2.evaluate(() => ({ screen: window.__hc.flow().screen, blocked: window.__hc.events(0).filter((e) => e.type === 'blocked' || e.type === 'mapError').length }));
    await p2.close();
    assert(note.shown, 'note hidden');
    assert(note.links.some(([t, h]) => /arcade/i.test(t) && h === '/'), 'no arcade link: ' + JSON.stringify(note.links));
    assert(note.links.some(([t]) => /try again/i.test(t)), 'no retry link');
    assert(r.screen !== 'loading' && r.screen !== 'match', 'screen ' + r.screen);
    assert(r.blocked > 0, 'no mapError or blocked event');
    return `"${note.text.trim()}"; screen ${r.screen}; ${r.blocked} mapError/blocked events`;
  });

  await browser.close();
  console.log(`\nscreenshots in ${path.relative(ROOT, SHOTS)}`);
  console.log(`${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
