// Model viewer checks (E4, BUILD_PLAN "done when"): node qa/hollow-crown/model-tool.e2e.mjs
// 1. Under games/hollow-crown/tools/serve.mjs, tools/model.html loads the Brannoc proof and shows the
//    model and the reference side by side in all four views (front, threeQuarter, side, back).
// 2. A recipe edit of a 6k-triangle model rebuilds and redraws within 200 ms (median of 5 edits).
// 3. The tools index links to the viewer; no page errors.
// 4. On a plain static server (public/ only) the viewer still runs and says "reference not served".
// Chromium runs headless on SwiftShader (software WebGL), so the timing is a worst case.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { start, resolvePath } from '../../games/hollow-crown/tools/serve.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = require('playwright');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const LIMIT_MS = 200, TRI_TARGET = [5600, 6000];

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) failed++; };

// Dev server mounts and path guard.
check(resolvePath('/_refs/locked/heroes-1/brannoc-sheet.webp') === path.join(ROOT, 'games/hollow-crown/refs/locked/heroes-1/brannoc-sheet.webp'), 'serve: /_refs/ maps to games/hollow-crown/refs');
check(resolvePath('/_proof/../../../../etc/passwd') === null || !resolvePath('/_proof/../../../../etc/passwd').startsWith('/etc'), 'serve: no escape from a mount');

const { server, url } = await start(0);
const browser = await chromium.launch({ args: ARGS });
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // 404s are expected: the viewer looks for game/content/ files first, then the dev mounts.
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });

  await page.goto(`${url}/hollow-crown/tools/`);
  check(await page.locator('a[href="model.html"], a[href="./model.html"]').count() > 0, 'tools index links to model.html');

  await page.goto(`${url}/hollow-crown/tools/model.html?recipe=/_proof/brannoc.js`);
  await page.waitForFunction(() => window.__model && window.__model.ready, null, { timeout: 60000 });
  await page.evaluate(() => window.__model.ready);
  const st = await page.evaluate(() => window.__model.state());
  check(st.id === 'proof-brannoc-body' && st.errors.length === 0, `Brannoc proof loads without recipe errors (${st.errors.join('; ') || 'none'})`);
  check(st.rig, 'rig heroes-1#brannoc found (bone names checked)');
  check(st.refStatus === 'ok', `reference sheet loaded from /_refs/ (${st.refStatus})`);

  const shown = await page.evaluate(() => window.__model.shown());
  for (const v of ['front', 'threeQuarter', 'side', 'back']) {
    const card = shown.find((c) => c.view === v);
    check(card && card.canvases >= 3, `${v}: model, reference and silhouette diff side by side (${card ? card.canvases : 0} canvases)`);
  }
  // The canvases really hold pixels: ours differs from the background, the reference has the sheet.
  const drawn = await page.evaluate(() => [...document.querySelectorAll('#views .card')].filter((c) => ['front', 'threeQuarter', 'side', 'back'].includes(c.dataset.view)).map((c) => {
    const cv = [...c.querySelectorAll('canvas')].slice(0, 2);
    return cv.map((k) => { const d = k.getContext('2d').getImageData(0, 0, k.width, k.height).data; const set = new Set(); for (let i = 0; i < d.length; i += 4 * 7) set.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); return set.size; });
  }));
  check(drawn.length === 4 && drawn.every((p) => p.length === 2 && p[0] > 4 && p[1] > 4), `every view draws both pictures (${drawn.map((p) => p.join('/')).join(', ')} colors)`);

  // 6k-triangle edit: grow the Brannoc recipe with finer kiln and head, then time edits.
  const timing = await page.evaluate(async ([lo, hi]) => {
    const base = JSON.parse(document.getElementById('json').value);
    const make = (seg, extra, nudge) => {
      const r = JSON.parse(JSON.stringify(base));
      const kiln = r.parts.find((p) => p.name === 'kiln'); kiln.seg = seg;
      for (const n of ['head', 'hair', 'beard', 'fistL']) r.parts.find((p) => p.name === n).level = 2;
      for (let i = 0; i < extra; i++) r.parts.push({ name: 'stud' + i, op: 'sphere', r: 0.03, level: 2, at: [0.3 * Math.cos(i), 0.6 + 0.05 * i, -0.42 + 0.3 * Math.sin(i)], bone: 'kiln', material: 'brass', color: '#b8862f' });
      r.parts.find((p) => p.name === 'buckle').at = [0, 0.535 + nudge, 0.38];
      return r;
    };
    const tris = (r) => { window.__model.editJson(JSON.stringify(r)); return window.__model.state().tris; };
    let seg = 12, extra = 0, t = tris(make(seg, extra, 0));
    while (t < lo && extra < 40) { extra++; t = tris(make(seg, extra, 0)); }
    while (t > hi && extra > 0) { extra--; t = tris(make(seg, extra, 0)); }
    while (t < lo && seg < 64) { seg += 2; t = tris(make(seg, extra, 0)); }
    const ms = [];
    for (let i = 1; i <= 5; i++) ms.push(window.__model.editJson(JSON.stringify(make(seg, extra, i * 0.001))));
    const s = window.__model.state();
    return { tris: s.tris, ms, errors: s.errors, buildMs: s.buildMs, renderMs: s.renderMs };
  }, TRI_TARGET);
  const med = timing.ms.slice().sort((a, b) => a - b)[2];
  check(timing.tris >= TRI_TARGET[0] && timing.tris <= TRI_TARGET[1], `edit model has ${timing.tris} triangles (target ${TRI_TARGET.join(' to ')})`);
  check(med <= LIMIT_MS, `rebuild on edit: median ${med.toFixed(1)} ms over 5 edits (${timing.ms.map((m) => m.toFixed(0)).join(', ')}; last build ${timing.buildMs.toFixed(1)} ms, render ${timing.renderMs.toFixed(1)} ms), limit ${LIMIT_MS} ms`);
  const after = await page.evaluate(() => window.__model.shown());
  check(after.filter((c) => c.canvases >= 3).length === 4, 'all four views still drawn after the edits');

  // A broken edit shows an error and keeps the page alive.
  const bad = await page.evaluate(() => { const r = window.__model.editJson('{"id": "x", '); return { r, errors: window.__model.state().errors, text: document.getElementById('errors').textContent }; });
  check(bad.r === null && /JSON/.test(bad.text), 'a broken JSON edit is reported in #errors');
  check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ') || 'none'})`);
  await page.close();
} finally {
  await browser.close();
  server.close();
}

// Plain static server (public/ only, like python -m http.server): the viewer still runs.
const plain = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(ROOT, 'public', p);
  if (!file.startsWith(path.join(ROOT, 'public'))) { res.writeHead(403); res.end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  fs.readFile(file, (e, d) => {
    if (e) { res.writeHead(404); res.end('not found'); return; }
    const ext = path.extname(file);
    res.writeHead(200, { 'content-type': ext === '.js' ? 'text/javascript' : ext === '.html' ? 'text/html' : ext === '.json' ? 'application/json' : 'application/octet-stream' });
    res.end(d);
  });
});
await new Promise((ok) => plain.listen(0, '127.0.0.1', ok));
const purl = `http://127.0.0.1:${plain.address().port}`;
const b2 = await chromium.launch({ args: ARGS });
try {
  const page = await b2.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // The recipe comes inline, since /_proof/ is not served here either.
  const recipe = { id: 'plain-box', kind: 'prop', ref: { file: 'structures/props-trees.webp', views: { front: [0, 0, 10, 10] } }, palette: ['#0b0e24', '#9c4a2f'], parts: [{ name: 'b', op: 'box', size: [1, 1, 1], at: [0, 0.5, 0], color: '#9c4a2f' }] };
  await page.goto(`${purl}/hollow-crown/tools/model.html`);
  await page.waitForFunction(() => window.__model && window.__model.ready, null, { timeout: 60000 });
  await page.evaluate(() => window.__model.ready);
  await page.evaluate((r) => window.__model.setRecipe(r), recipe);
  const st = await page.evaluate(() => window.__model.state());
  const note = await page.evaluate(() => document.body.textContent);
  check(/reference not served/.test(st.refStatus || '') || /reference not served/.test(note), `plain server: says "reference not served" (${st.refStatus})`);
  check(errors.length === 0, `plain server: no page errors (${errors.slice(0, 3).join(' | ') || 'none'})`);
} finally {
  await b2.close();
  plain.close();
}

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
