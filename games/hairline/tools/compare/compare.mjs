// Reference compare. Playwright-driven. Prints a score and writes PNGs.
//   NODE_PATH=qa/browser/node_modules node games/hairline/tools/compare/compare.mjs \
//     --ref games/hairline/refs/locked/anchor.jpg --render some.png --out /tmp/cmp [--palette B1] [--align bbox|none] [--size 128]
//     [--crop-ref x,y,w,h] [--crop-render x,y,w,h]   (cut the hero out of a scene before the silhouette is made)
//   Or draw a rig first:  --rig public/hairline/engine/content/rigs/hero_side.json [--clip idle --frame 0] [--view side|top|3d] [--scene]
//     A rig is drawn bare (no floor, no backdrop) so only the body counts. --scene keeps the viewer scene.
// Output: <out>/side.png, overlay.png, diff.png, render.png, score.json. Last stdout line: "IOU <number>".
// With --min <n> the exit code is 1 if IoU is below n.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../serve.mjs';

const require = createRequire(new URL('../../../../qa/browser/', import.meta.url));

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); o[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; }
  return o;
}
const crop = (v) => (typeof v === 'string' ? v.split(',').map(Number) : null);
const mime = (f) => (/\.png$/i.test(f) ? 'image/png' : 'image/jpeg');
const dataUrl = (f) => `data:${mime(f)};base64,${fs.readFileSync(f).toString('base64')}`;

// CHROME sets a Chrome binary. Else /usr/bin/google-chrome if it exists, else the Playwright browser.
const exe = process.env.CHROME || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
export const LAUNCH = { executablePath: exe, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };

// Run the compare. Returns { score, files }.
export async function compare(opts) {
  const { chromium } = require('playwright');
  const srv = await startServer(0);
  const browser = await chromium.launch(LAUNCH);
  try {
    let renderUrl = opts.render ? dataUrl(opts.render) : null;
    if (opts.rig) {
      // Draw the rig in the viewer in test mode and take the 480x270 frame.
      const vp = await browser.newPage({ viewport: { width: 480, height: 270 } });
      const rigJson = JSON.parse(fs.readFileSync(opts.rig, 'utf8'));
      await vp.goto(`${srv.url}/tools/viewer/index.html?test&view=${opts.view || 'side'}&palette=${opts.palette || 'B1'}${opts.scene ? '' : '&bare'}`);
      await vp.evaluate(() => window.__viewer.ready);
      renderUrl = await vp.evaluate(async ([rig, clip, frame]) => {
        await window.__viewer.loadRig(rig);
        return window.__viewer.capture({ clip, frame });
      }, [rigJson, opts.clip || null, Number(opts.frame || 0)]);
      await vp.close();
    }
    if (!opts.ref || !renderUrl) throw new Error('need --ref and one of --render or --rig');
    const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
    page.on('pageerror', (e) => { throw e; });
    await page.goto(`${srv.url}/tools/compare/compare.html`);
    await page.waitForFunction(() => window.__compare && window.__compare.ready);
    const out = await page.evaluate((o) => window.__compare.run(o), {
      ref: dataUrl(opts.ref), render: renderUrl, palette: opts.palette || null, align: opts.align || 'bbox', size: Number(opts.size || 128),
      cropRef: crop(opts['crop-ref']), cropRender: crop(opts['crop-render']),
    });
    const files = [];
    if (opts.out) {
      fs.mkdirSync(opts.out, { recursive: true });
      for (const k of ['side', 'overlay', 'diff']) {
        const f = path.join(opts.out, k + '.png');
        fs.writeFileSync(f, Buffer.from(out.png[k].split(',')[1], 'base64'));
        files.push(f);
      }
      const rf = path.join(opts.out, 'render.png');
      fs.writeFileSync(rf, Buffer.from(renderUrl.split(',')[1], 'base64'));
      fs.writeFileSync(path.join(opts.out, 'score.json'), JSON.stringify(out.score, null, 2));
      files.push(rf);
    }
    return { score: out.score, files };
  } finally {
    await browser.close();
    await srv.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const o = args(process.argv.slice(2));
  try {
    const r = await compare(o);
    for (const f of r.files) console.log('wrote', f);
    console.log(`silhouette differs ${r.score.differPct}%`);
    console.log(`IOU ${r.score.iou}`);
    if (o.min !== undefined && r.score.iou < Number(o.min)) process.exit(1);
  } catch (e) { console.error(e.message); process.exit(2); }
}
