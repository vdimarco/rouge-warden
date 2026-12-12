// Compare model recipes with their locked references (ARCHITECTURE 4.3, 4.5).
// node games/hollow-crown/tools/model/compare.mjs <recipeId|proof|all> [--out dir]
//   proof: every recipe in tools/model/proof/index.json; all: proof + game/content/models/index.json.
// Opens the model viewer in headless Chromium (SwiftShader) under the dev server, renders every view,
// writes <id>-<view>.png (ours | reference | silhouettes), <id>-game.png and metrics.json.
// Exit 1 when a recipe is under its thresholds (IoU 0.85 structures, 0.80 others; palette fit 90%).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { start } from '../serve.mjs';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '../../../..');

function readIndex(file, base) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')).map((it) => ({ ...it, url: base + it.file })); } catch { return []; }
}

export async function compare(which = 'proof', { out = path.join(ROOT, 'games/hollow-crown/log/shots/e4'), log = console.log } = {}) {
  const proof = readIndex(path.join(here, 'proof/index.json'), '/_proof/');
  const game = readIndex(path.join(ROOT, 'public/hollow-crown/game/content/models/index.json'), '/hollow-crown/game/content/models/');
  const list = which === 'proof' ? proof : which === 'all' ? [...proof, ...game] : [...proof, ...game].filter((r) => r.id === which);
  if (!list.length) throw new Error(`no recipe "${which}"`);
  fs.mkdirSync(out, { recursive: true });
  const { server, url } = await start(0);
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const results = [];
  try {
    for (const item of list) {
      const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(`${url}/hollow-crown/tools/model.html?recipe=${encodeURIComponent(item.url)}`);
      await page.waitForFunction(() => window.__model && window.__model.ready, null, { timeout: 60000 });
      await page.evaluate(() => window.__model.ready);
      const r = await page.evaluate(() => window.__model.compare());
      const save = (name, dataUrl) => fs.writeFileSync(path.join(out, name), Buffer.from(dataUrl.split(',')[1], 'base64'));
      for (const [view, v] of Object.entries(r.views)) if (v.refCrop) save(`${r.id}-${view}.png`, v.png);
      save(`${r.id}-game.png`, r.game);
      const row = { id: r.id, kind: r.kind, tris: r.tris, pass: r.pass && !errors.length && !r.errors.length, iouPass: r.iouPass, fitPass: r.fitPass, screenHeight: r.screenHeight, screenHeightTarget: r.screenHeightTarget, errors: [...r.errors, ...errors], views: {} };
      for (const [view, v] of Object.entries(r.views)) if (v.metrics) row.views[view] = v.metrics;
      results.push(row);
      const tgt = r.screenHeightTarget, hOk = !tgt || (r.screenHeight >= tgt[0] && r.screenHeight <= tgt[1]);
      row.screenHeightPass = hOk;
      log(`${row.pass ? 'pass' : 'FAIL'} ${r.id} (${r.kind}, ${r.tris} tris, game height ${r.screenHeight} px${tgt ? ` target ${tgt.join('-')} ${hOk ? 'ok' : 'off'}` : ''})`);
      // pass/FAIL above is IoU and palette fit (BUILD_PLAN E4); signature (under 0.08) and height are shown as ok/off.
      for (const [view, m] of Object.entries(row.views)) log(`     ${view.padEnd(13)} IoU ${m.iou.toFixed(3)} (pass ${r.iouPass})  palette fit ${(m.paletteFit * 100).toFixed(1)}%  signature ${m.signature.toFixed(3)} ${m.signature < 0.08 ? 'ok' : 'off'}  outline ${(m.outline * 100).toFixed(1)}%  bands ${JSON.stringify(m.bands || {})}`);
      for (const e of row.errors) log('     error: ' + e);
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  fs.writeFileSync(path.join(out, 'metrics.json'), JSON.stringify({ date: new Date().toISOString(), results }, null, 1));
  log(`wrote ${path.relative(ROOT, out)}/ (${results.length} recipes)`);
  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const which = args.find((a) => !a.startsWith('--')) || 'proof';
  const out = args.includes('--out') ? path.resolve(args[args.indexOf('--out') + 1]) : undefined;
  compare(which, { out }).then((res) => process.exit(res.every((r) => r.pass) ? 0 : 1), (e) => { console.error(e); process.exit(1); });
}
