// Tools browser check. Run: NODE_PATH=qa/browser/node_modules node qa/hairline/tools.e2e.mjs
// Starts its own server (games/hairline/tools/serve.mjs). Env: CHROME (path to a Chrome binary).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../../games/hairline/tools/serve.mjs';
import { compare, LAUNCH } from '../../games/hairline/tools/compare/compare.mjs';

const require = createRequire(new URL('../browser/', import.meta.url));
const { chromium } = require('playwright');
const ROOT = new URL('../..', import.meta.url).pathname;
const FIX = path.join(ROOT, 'qa/hairline/tools.rig.fixture.json');
const ANCHOR = path.join(ROOT, 'games/hairline/refs/locked/anchor.jpg');

let n = 0;
const ok = (name) => { n++; console.log('ok', name); };
const errors = [];

// 1. Compare script: a file against itself, then a rig render against the anchor.
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'hl-cmp-'));
{
  const same = await compare({ ref: ANCHOR, render: ANCHOR, out: path.join(out, 'same') });
  assert.equal(same.score.iou, 1);
  for (const f of ['side.png', 'overlay.png', 'diff.png', 'score.json']) assert.ok(fs.existsSync(path.join(out, 'same', f)), f);
  const png = fs.readFileSync(path.join(out, 'same', 'side.png'));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  ok('compare: a picture against itself scores 1 and writes side, overlay, diff');

  const rig = await compare({ ref: ANCHOR, rig: FIX, palette: 'B1', out: path.join(out, 'rig') });
  assert.ok(rig.score.iou >= 0 && rig.score.iou <= 1, String(rig.score.iou));
  assert.ok(rig.score.areaRender > 100, 'the rig drew pixels: ' + rig.score.areaRender);
  assert.ok(fs.existsSync(path.join(out, 'rig', 'render.png')));
  console.log('   rig vs anchor IoU', rig.score.iou, '(not a target; only checks the tool runs)');
  ok('compare: a rig drawn by the renderer is scored against the anchor');
}

// 2. Pages.
const srv = await startServer(0);
const browser = await chromium.launch(LAUNCH);
const open = async (url, vp = { width: 900, height: 700 }) => {
  const page = await browser.newPage({ viewport: vp });
  page.on('pageerror', (e) => errors.push(url + ' ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(url + ' ' + m.text()); });
  // The viewer asks for content/rigs/index.json, which may not exist yet. Any other 404 is an error.
  page.on('response', (r) => { if (r.status() === 404 && !/content\/rigs\/index\.json/.test(r.url())) errors.push(url + ' 404 ' + r.url()); });
  await page.goto(srv.url + url);
  return page;
};

try {
  // Viewer: the light moves the lit side.
  {
    const page = await open('/tools/viewer/index.html?test', { width: 480, height: 270 });
    await page.evaluate(() => window.__viewer.ready);
    const rig = JSON.parse(fs.readFileSync(FIX, 'utf8'));
    rig.clips = rig.clips.filter((c) => c.id === 'idle');
    await page.evaluate((r) => window.__viewer.loadRig(r), rig);
    const a = await page.evaluate(() => { window.__viewer.state.light = { x: 150, y: 120 }; return window.__viewer.capture({ clip: 'idle', frame: 0 }).length; });
    const hashA = await page.evaluate(() => { const px = window.__viewer.renderer.readPixels(0, 0, 480, 270); let h = 2166136261; for (let i = 0; i < px.length; i++) { h ^= px[i]; h = Math.imul(h, 16777619) >>> 0; } return h; });
    const hashB = await page.evaluate(() => { window.__viewer.state.light = { x: 330, y: 60 }; window.__viewer.capture({ clip: 'idle', frame: 0 }); const px = window.__viewer.renderer.readPixels(0, 0, 480, 270); let h = 2166136261; for (let i = 0; i < px.length; i++) { h ^= px[i]; h = Math.imul(h, 16777619) >>> 0; } return h; });
    assert.ok(a > 500);
    assert.notEqual(hashA, hashB, 'moving the light changes the picture');
    const views = {};
    for (const v of ['side', 'top', '3d']) views[v] = await page.evaluate((vv) => { window.__viewer.state.view = vv; window.__viewer.state.light = { x: 150, y: 120 }; return window.__viewer.capture({ clip: 'idle', frame: 0 }).length; }, v);
    assert.ok(Object.values(views).every((l) => l > 500), JSON.stringify(views));
    await page.close();
    ok('viewer: draws the rig, a moved light changes the lit picture, side/top/3d views draw');
  }
  // Clip viewer: reports the failing loop.
  {
    const page = await open('/tools/clips/clips.html');
    const rep = await page.evaluate((j) => window.__clips.load(j), JSON.parse(fs.readFileSync(FIX, 'utf8')));
    const bad = rep.clips.find((c) => c.id === 'bad_loop');
    assert.equal(bad.pass, false);
    await page.selectOption('#clip', 'bad_loop');
    const verdict = await page.textContent('#verdict');
    assert.match(verdict, /FAIL bad_loop/);
    assert.match(verdict, /3\.00 degrees/);
    await page.selectOption('#clip', 'idle');
    assert.match(await page.textContent('#verdict'), /PASS idle/);
    await page.evaluate(() => window.__clips.setFrame(6));
    const lit = await page.evaluate(() => { const c = document.getElementById('pose'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) k++; return k; });
    assert.ok(lit > 200, 'pose drawn with onion skins: ' + lit);
    await page.close();
    ok('clips: loop error shown, a 3 degree jump fails, onion skin pose draws');
  }
  // Room editor: a door off the edge is marked.
  {
    const page = await open('/tools/rooms/editor.html');
    const res = await page.evaluate(() => {
      const E = window.__editor;
      for (let x = 0; x < 30; x++) { E.setTile(x, 16, '#'); E.setTile(x, 0, '#'); }
      E.addDoor(0, 8, 'dEdge');
      E.addDoor(10, 8, 'dMid');
      return E.validate().issues.map((i) => ({ code: i.code, door: i.door }));
    });
    assert.ok(res.some((i) => i.code === 'door_off_edge' && i.door === 'dMid'), JSON.stringify(res));
    assert.ok(!res.some((i) => i.door === 'dEdge' && i.code !== 'door_no_graph'));
    assert.match(await page.textContent('#issues'), /dMid/);
    await page.close();
    ok('editor: a door placed away from the edge is marked and named');
  }
  // Compare page loads with its controls.
  {
    const page = await open('/tools/compare/compare.html');
    await page.waitForFunction(() => window.__compare && window.__compare.ready);
    await page.close();
    ok('compare page loads');
  }
  assert.deepEqual(errors, [], errors.join('\n'));
} finally {
  await browser.close();
  await srv.close();
}
console.log(`${n} passed`);
