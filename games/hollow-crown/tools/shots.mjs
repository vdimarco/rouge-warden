// Screenshots of named check scenes at the three layouts, plus side-by-side compare shots next to
// the locked references (package EI; ARCHITECTURE 4.3).
// Run (site served on 8765): node games/hollow-crown/tools/shots.mjs [scene ...] [--out dir] [--steps n]
// Default scenes: lane-dusk clash-night day. Sizes: 1280x720 (DPR 1), 390x844 and 844x390 (DPR 2).
// Compare shots: lane-dusk next to refs/locked/style/A-01-battlefield.webp, clash-night next to
// B-05-creep-clash.webp, day next to C-01-battlefield.webp (references are read from disk, never
// copied into public/).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const GAME = path.resolve(HERE, '..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const SIZES = [
  { name: '1280x720', width: 1280, height: 720, dpr: 1 },
  { name: '390x844', width: 390, height: 844, dpr: 2 },
  { name: '844x390', width: 844, height: 390, dpr: 2 },
];
const REFS = { 'lane-dusk': 'A-01-battlefield.webp', 'clash-night': 'B-05-creep-clash.webp', day: 'C-01-battlefield.webp' };

function args() {
  const a = process.argv.slice(2), o = { scenes: [], out: path.join(GAME, 'log/shots/ei'), steps: 45 };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--out') o.out = path.resolve(a[++i]);
    else if (a[i] === '--steps') o.steps = Number(a[++i]);
    else o.scenes.push(a[i]);
  }
  if (!o.scenes.length) o.scenes = ['lane-dusk', 'clash-night', 'day'];
  return o;
}

async function main() {
  const o = args();
  fs.mkdirSync(o.out, { recursive: true });
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ARGS });
  const written = [];
  for (const S of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: S.dpr, hasTouch: S.dpr > 1, isMobile: S.dpr > 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${SITE}/hollow-crown/?test`);
    await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
    for (const scene of o.scenes) {
      await page.evaluate(async ({ scene, steps }) => { await window.__hc.ready; window.__hc.scene(scene); window.__hc.step(steps); }, { scene, steps: o.steps });
      const file = path.join(o.out, `shot-${scene}-${S.name}.png`);
      await page.screenshot({ path: file });
      written.push(file);
    }
    if (errors.length) console.log(`page errors at ${S.name}: ${errors.join('; ')}`);
    await ctx.close();
  }
  // Side-by-side compare shots at 1280x720.
  const page = await browser.newPage({ viewport: { width: 2560 + 24, height: 720 + 40 } });
  for (const scene of o.scenes) {
    const ref = REFS[scene];
    const ours = path.join(o.out, `shot-${scene}-1280x720.png`);
    if (!ref || !fs.existsSync(ours)) continue;
    const refFile = path.join(GAME, 'refs/locked/style', ref);
    const b64 = (f) => fs.readFileSync(f).toString('base64');
    await page.setContent(`<body style="margin:0;background:#141018;color:#f2ead8;font:14px system-ui">
      <div style="display:flex;gap:24px"><figure style="margin:0"><img src="data:image/png;base64,${b64(ours)}" width="1280" height="720" style="image-rendering:pixelated;display:block">
      <figcaption>${scene} (engine testbed, stand-ins)</figcaption></figure>
      <figure style="margin:0"><img src="data:image/webp;base64,${b64(refFile)}" width="1280" height="720" style="object-fit:cover;display:block">
      <figcaption>${ref} (locked reference)</figcaption></figure></div></body>`);
    // JPEG keeps the side-by-side under the repo's 1.5 MB file limit.
    const file = path.join(o.out, `compare-${scene}-vs-${ref.replace('.webp', '')}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 85 });
    written.push(file);
  }
  await browser.close();
  for (const f of written) console.log(path.relative(process.cwd(), f));
}

main().catch((e) => { console.error(e); process.exit(1); });
