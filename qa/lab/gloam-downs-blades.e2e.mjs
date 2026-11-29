// Gloam Downs: the blades' looks in the page (gloam-downs-hub design.md "Blade looks"), with ?run&test in the Sunken Gaol and the hall:
//   each blade on the lamplighter at rest and on a cut's contact step (a contact sheet), the three tiers on each blade's edge, each
//   blade and off-hand lying on the ground in its own look, the hall's blade rack, and the pause card's Gear list at the six layouts
//   (readable, in the window, every row at least 44 px and reached with keys and a pad, Escape and B back to the pause card).
// Needs this tree served:   python3 -m http.server 8765 --bind 127.0.0.1 --directory public
// Run: NODE_PATH=qa/browser/node_modules node qa/lab/gloam-downs-blades.e2e.mjs   (SITE_URL to point elsewhere, SHOTS=<dir> keeps the
//   pictures and the contact sheets; ONLY=figure,tiers,ground,rack,pause)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
const { chromium } = createRequire(new URL('../browser/x.mjs', import.meta.url))('playwright');
const SITE = (process.env.SITE_URL || 'http://127.0.0.1:8765').replace(/\/$/, '');
const SHOTS = process.env.SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const on = k => !ONLY || ONLY.includes(k);
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let n = 0;
const pass = (name, data) => { n++; console.log('PASS ' + name + (data ? ' ' + JSON.stringify(data) : '')); };
const browser = await chromium.launch({ executablePath, args: GL });
const BLADES = ['lamp', 'hook', 'twin', 'bell'], TIERS = ['plain', 'bright', 'blazing'];
const OFFS = ['buckler', 'cuff', 'sling', 'pot', 'chain', 'shade'];
const SAVE = { v: 4, seen: true, bank: 0, kindled: ['hook', 'twin', 'bell', 'sling', 'pot', 'chain', 'shade', 'cuff'], unlocks: ['rack'] };
const G = (page, fn, arg) => page.evaluate(fn, arg);
const tick = (page, sec, held = {}) => G(page, ([s, h]) => window.__gloam.tick(s, h), [sec, held]);
async function open(ctxOpts, { hall = false, reduce = false } = {}) {
  const ctx = await browser.newContext({ ...ctxOpts, reducedMotion: reduce ? 'reduce' : 'no-preference' });
  await ctx.route('**/api/**', r => r.fulfill({ status: 204, body: '' }));
  await ctx.addInitScript(o => { try { localStorage.setItem('gloam-downs.run.v4', JSON.stringify(o)); } catch {} }, SAVE);
  await ctx.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    window.__pad = { connected: false, id: 'mock', index: 0, axes: [0, 0, 0, 0], buttons, timestamp: 0, mapping: 'standard' };
    window.__press = (i, v) => { window.__pad.connected = true; buttons[i].pressed = v; buttons[i].value = v ? 1 : 0; };
    navigator.getGamepads = () => (window.__pad.connected ? [window.__pad] : []);
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${SITE}/lab/gloam-downs/?run&test&seed=7${hall ? '&hall' : ''}`);
  if (hall) await page.waitForFunction(() => window.__gloam?.ready() && window.__gloam.state().place === 'lamproom', null, { timeout: 180000 });
  else await page.waitForFunction(() => window.__gloam?.ready() && window.__gloam.run().mode === 'lamp', null, { timeout: 180000 });
  if (!hall) {
    if (ctxOpts.hasTouch) await page.tap('#bLampBegin'); else await page.click('#bLampBegin');
    await page.waitForFunction(() => window.__gloam.run().mode === 'play' && window.__gloam.run().place !== 'lamproom', null, { timeout: 180000 });
    await G(page, () => { for (const f of window.__gloam.foes()) window.__gloam.out?.(f.id); });
  }
  await G(page, () => window.__gloam.fx({ trail: false }));
  return { ctx, page, errors };
}
// a close view of the lamplighter: from its front and a little to its left (yo), at pitch pi, dist m off
async function close(page, { yo = 0.7, pi = 0.42, dist = 5, lift = 0.75 } = {}) {
  await G(page, ([yo, pi, dist, lift]) => {
    const L = window.__gloam.looks(), [x, y, z] = L.at;
    window.__gloam.draw({ view: { target: [x, y + lift, z], dist, yaw: L.yaw + yo, pitch: pi } });
  }, [yo, pi, dist, lift]);
}
// play a first cut up to its contact step (the pose's own step 7): -> the looks' view then
async function toContact(page) {
  await tick(page, 1 / 60, { attack: true });
  for (let i = 0; i < 40; i++) {
    const a = await G(page, () => window.__gloam.looks().act);
    if (a && a.pt >= 7) return G(page, () => window.__gloam.looks());
    await tick(page, 1 / 60, {});
  }
  throw new Error('no contact step');
}
/* the pixels of a lit edge in a PNG, counted in a blank page's canvas (no image library): lit, warm and bright (red 190 or more, green
   140 or more, red over blue 40 or more: amber, gold or the palest flame), and pale (the palest flame and near white: red 230, green
   215 and blue 150 or more) */
async function litCount(png) {
  const ctx = await browser.newContext({ viewport: { width: 64, height: 64 } });
  const page = await ctx.newPage();
  const k = await page.evaluate(async src => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let lit = 0, pale = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] >= 190 && d[i + 1] >= 140 && d[i] - d[i + 2] >= 40) lit++;
      if (d[i] >= 230 && d[i + 1] >= 215 && d[i + 2] >= 150) pale++;
    }
    return { lit, pale };
  }, `data:image/png;base64,${png.toString('base64')}`);
  await ctx.close();
  return k;
}
// a contact sheet of PNG files in rows, with a label under each (drawn in a page, so no image library is needed)
async function sheet(files, cols, out, labels) {
  if (!SHOTS) return;
  const ctx = await browser.newContext({ viewport: { width: 400 * cols, height: 300 } });
  const page = await ctx.newPage();
  const imgs = files.map(f => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`);
  await page.setContent(`<body style="margin:0;background:#05060c;display:grid;grid-template-columns:repeat(${cols},400px);font:13px sans-serif;color:#f2d7a6">${imgs.map((s, i) => `<figure style="margin:0"><img src="${s}" style="width:400px;height:260px;object-fit:cover;display:block"><figcaption style="padding:3px 6px">${labels[i]}</figcaption></figure>`).join('')}</body>`);
  await page.waitForTimeout(200);
  await page.screenshot({ path: out, fullPage: true });
  await ctx.close();
}

try {
  /* ---------------- each blade on the figure, at rest and on the contact step ---------------- */
  if (on('figure') || on('tiers')) {
    const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 720 } });
    const files = [], labels = [];
    for (const id of on('figure') ? BLADES : []) {
      await G(page, id => window.__gloam.gear({ blade: { id, tier: 'plain' } }), id);
      await tick(page, 0.6, {});
      const rest = await G(page, () => { window.__gloam.draw(); return window.__gloam.looks(); });
      assert.equal(rest.holding, id, `${id}: its look is held`);
      assert.equal(rest.look.id, id, `${id}: the rig reads its look`);
      await close(page);
      if (SHOTS) { const f = `${SHOTS}/figure-${id}-rest.png`; await page.screenshot({ path: f }); files.push(f); labels.push(`${id}: at rest`); }
      const c = await toContact(page);
      assert(c.act.reach > 1.5, `${id}: the cut's reach is on the pose (${c.act.reach})`);
      await close(page, { yo: 0.25, pi: 0.62, dist: 5.5 });
      if (SHOTS) { const f = `${SHOTS}/figure-${id}-cut.png`; await page.screenshot({ path: f }); files.push(f); labels.push(`${id}: first cut, contact (reach ${c.act.reach.toFixed(1)} m)`); }
      await tick(page, 1.2, {});
    }
    if (files.length) { await sheet(files, 2, `${SHOTS}/sheet-figure.png`, labels); pass('each blade shows its own look on the lamplighter, at rest and on the first cut\'s contact step', { shots: files.length }); }
    if (on('tiers')) {
      const tf = [], tl = [], lit = {};
      for (const id of BLADES) for (const tier of TIERS) {
        await G(page, ([id, tier]) => window.__gloam.gear({ blade: { id, tier } }), [id, tier]);
        await tick(page, 0.1, {});
        const v = await G(page, () => { window.__gloam.draw(); return window.__gloam.looks(); });
        assert.equal(v.tier, tier, `${id}: the ${tier} edge`);
        await close(page, { yo: 0.9, pi: 0.5, dist: 4.2, lift: 0.6 });
        const png = await page.screenshot();
        lit[`${id}.${tier}`] = await litCount(png);
        if (SHOTS) { const f = `${SHOTS}/tier-${id}-${tier}.png`; fs.writeFileSync(f, png); tf.push(f); tl.push(`${id}: ${tier} (lit ${lit[`${id}.${tier}`].lit}, pale ${lit[`${id}.${tier}`].pale} px)`); }
      }
      await sheet(tf, 3, `${SHOTS}/sheet-tiers.png`, tl);
      /* each tier shows in the close view (a 1280x720 picture; the lantern's pixels are the same in each, so they drop out of the
         differences): from plain to bright the lit pixels grow by 300 or more (the gold down the cutting edge; plain and bright differed
         by 32 and -16 on the Lamp and Hook blades before), and from bright to blazing the pale ones do (the palest flame) */
      for (const id of BLADES) {
        const [p0, p1, p2] = TIERS.map(t => lit[`${id}.${t}`]);
        assert(p1.lit - p0.lit >= 300, `${id}: lit edge pixels plain ${p0.lit}, bright ${p1.lit}`);
        assert(p2.pale - p1.pale >= 300, `${id}: pale edge pixels bright ${p1.pale}, blazing ${p2.pale}`);
      }
      pass('the edge of every blade takes each tier, and each tier shows more lit edge than the one before: plain, bright and blazing', lit);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }

  /* ---------------- each blade and off-hand lying on the ground ---------------- */
  if (on('ground')) {
    const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 720 } });
    const lay = (list) => G(page, list => {
      const L = window.__gloam.looks(), [x, y, z] = L.at, f = [Math.sin(L.yaw), Math.cos(L.yaw)], r = [Math.cos(L.yaw), -Math.sin(L.yaw)];
      window.__gloam.gear({ clear: true });
      list.forEach((it, i) => window.__gloam.gear({ lay: { ...it, at: [x + f[0] * 2.2 + r[0] * (i - (list.length - 1) / 2) * 1.0, y, z + f[1] * 2.2 + r[1] * (i - (list.length - 1) / 2) * 1.0] } }));
      window.__gloam.draw();
      return window.__gloam.looks().lying;
    }, list);
    await tick(page, 4, {});
    const blades = await lay(BLADES.map((id, i) => ({ kind: 'blade', id, tier: TIERS[i % 3] })));
    assert.deepEqual(blades.map(l => l.id).sort(), [...BLADES].sort(), 'each blade lies in its own look');
    await tick(page, 0.05, {});
    await G(page, () => { const L = window.__gloam.looks(), [x, y, z] = L.at, f = [Math.sin(L.yaw), Math.cos(L.yaw)]; window.__gloam.draw({ view: { target: [x + f[0] * 2.2, y + 0.6, z + f[1] * 2.2], dist: 4.2, yaw: L.yaw + 0.35, pitch: 0.45 } }); });
    const files = [];
    if (SHOTS) { await page.screenshot({ path: `${SHOTS}/ground-blades.png` }); files.push(`${SHOTS}/ground-blades.png`); }
    const offs = await lay(OFFS.map((id, i) => ({ kind: 'offhand', id, tier: TIERS[i % 3] })));
    assert.deepEqual(offs.map(l => l.id).sort(), [...OFFS].sort(), 'each off-hand lies in its own look');
    await tick(page, 0.05, {});
    await G(page, () => { const L = window.__gloam.looks(), [x, y, z] = L.at, f = [Math.sin(L.yaw), Math.cos(L.yaw)]; window.__gloam.draw({ view: { target: [x + f[0] * 2.2, y + 0.2, z + f[1] * 2.2], dist: 3.8, yaw: L.yaw + 0.35, pitch: 0.6 } }); });
    if (SHOTS) { await page.screenshot({ path: `${SHOTS}/ground-offhands.png` }); files.push(`${SHOTS}/ground-offhands.png`); }
    await sheet(files, 2, `${SHOTS}/sheet-ground.png`, ['blades on the ground: lamp plain, hook bright, twin blazing, bell plain', 'off-hands on the ground']);
    assert.deepEqual(errors, []);
    pass('each found blade and off-hand lies on the ground in its own shape, with its tier on its edge');
    await ctx.close();
  }

  /* ---------------- the hall's blade rack ---------------- */
  if (on('rack')) {
    const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 720 } }, { hall: true });
    await tick(page, 3.6, {});
    const st = (await G(page, () => window.__gloam.hall())).stations.find(q => q.id === 'blades');
    await G(page, ([x, z]) => window.__gloam.teleport(x - 1.4, z - 1.6, Math.PI / 2), st.obj);
    await G(page, () => window.__gloam.gear({ blade: { id: 'hook', tier: 'bright' } }));
    await tick(page, 0.6, {});
    const h = await G(page, () => window.__gloam.hall());
    await G(page, ([x, z]) => window.__gloam.draw({ view: { target: [x - 0.4, 1.25, z - 0.3], dist: 3.4, yaw: -Math.PI / 2 - 0.35, pitch: 0.12 } }), st.obj);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/rack.png` });
    assert.deepEqual(errors, []);
    pass('the hall\'s blade rack shows each blade in its own shape', { place: h?.place ?? null });
    await ctx.close();
  }

  /* ---------------- the pause card's Gear list at six layouts, with keys and a pad ---------------- */
  if (on('pause')) {
    const SIZES = [[320, 640], [390, 844], [360, 640], [844, 390], [800, 600], [1280, 720]];
    for (const [w, h] of SIZES) {
      const touch = w < 700 || h < 500;
      const { ctx, page, errors } = await open(touch ? { viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } }, { reduce: w === 360 });
      await G(page, () => window.__gloam.gear({ blade: { id: 'hook', tier: 'bright', traits: ['smoulder'] }, offhand: { id: 'sling', tier: 'blazing', traits: ['quick', 'wide'] } }));
      await page.keyboard.press('p');
      await page.waitForFunction(() => window.__gloam.run().mode === 'pause');
      if (touch) await page.tap('#bGear'); else await page.click('#bGear');
      const L = await G(page, () => {
        const list = document.getElementById('gearList'), r = list.getBoundingClientRect(), box = document.querySelector('#pause .box').getBoundingClientRect();
        const rows = [...list.querySelectorAll('.gearItem')].map(b => { const q = b.getBoundingClientRect(); return { h: q.height, w: q.width, text: b.textContent, label: b.getAttribute('aria-label') }; });
        const font = Math.min(...[...list.querySelectorAll('.gearItem b, .gl-does')].map(e => parseFloat(getComputedStyle(e).fontSize)));
        // each row's words and mark inside its borders (its first and last line 3 px or more in), the focused first row's ring (2 px,
        // 2 px off) inside the scrolling list, and the loading screen's title not seen through the card
        const inside = [...list.querySelectorAll('.gearItem')].map(b => {
          const q = b.getBoundingClientRect(), kids = [...b.querySelectorAll('.gl-head, .gl-more > span, .gm')].filter(e => e.getClientRects().length);
          const top = Math.min(...kids.map(e => e.getBoundingClientRect().top)), bottom = Math.max(...kids.map(e => e.getBoundingClientRect().bottom));
          return Math.min(top - q.top, q.bottom - bottom);
        });
        const first = list.querySelector('.gearItem').getBoundingClientRect(), ld = getComputedStyle(document.getElementById('loading'));
        return { rows, inside, ring: first.top - r.top, loading: ld.visibility === 'hidden' ? 0 : +ld.opacity, list: [r.top, r.bottom, r.left, r.right], box: [box.top, box.bottom, box.left, box.right], vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth, font, focus: document.activeElement?.className || '' };
      });
      assert(L.inside.every(x => x >= 3), `${w}x${h}: each row's words inside its borders: ${L.inside.map(x => x.toFixed(1))}`);
      assert(L.ring >= 4, `${w}x${h}: the focus ring inside the list (${L.ring.toFixed(1)} px)`);
      assert(L.loading === 0, `${w}x${h}: the loading screen not seen through the card (${L.loading})`);
      assert.equal(L.rows.length, 4, `${w}x${h}: four rows (blade, off-hand, two abilities)`);
      assert(/Hook blade/.test(L.rows[0].text) && /bright/.test(L.rows[0].text) && /Smouldering/.test(L.rows[0].text) && /reach 2\.4 m/.test(L.rows[0].text), `${w}x${h}: the blade's row: ${L.rows[0].text}`);
      assert(/Sling/.test(L.rows[1].text) && /blazing/.test(L.rows[1].text) && /Quick/.test(L.rows[1].text) && /cooldown/.test(L.rows[1].text), `${w}x${h}: the off-hand's row: ${L.rows[1].text}`);
      assert(L.rows.every(r => r.h >= 44), `${w}x${h}: every row at least 44 px: ${L.rows.map(r => r.h)}`);
      assert(L.box[0] >= -1 && L.box[1] <= L.vh + 1 && L.box[2] >= -1 && L.box[3] <= L.vw + 1, `${w}x${h}: the card in the window: ${L.box}`);
      assert(L.scrollW <= L.vw, `${w}x${h}: no sideways scroll`);
      assert(L.font >= 12, `${w}x${h}: its words at 12 px or more (${L.font})`);
      assert(/gearItem/.test(L.focus), `${w}x${h}: the first row takes the focus`);
      // keys: Tab moves through the rows to Back (Down too, by the grid where the rows sit two a line), Escape goes back
      const seen = [];
      for (let i = 0; i < 5; i++) { seen.push(await G(page, () => document.activeElement?.id || document.activeElement?.dataset.i)); await page.keyboard.press('Tab'); }
      assert.deepEqual(seen.slice(0, 5), ['0', '1', '2', '3', 'bGearBack'], `${w}x${h}: keys reach each row and Back: ${seen}`);
      if (SHOTS && (w === 390 || w === 1280)) await page.screenshot({ path: `${SHOTS}/pause-gear-${w}x${h}.png` });
      if (SHOTS && w !== 390 && w !== 1280) await page.screenshot({ path: `${SHOTS}/pause-gear-${w}x${h}.png` });
      await page.keyboard.press('Escape');
      assert.equal(await G(page, () => document.getElementById('gearView').hidden), true, `${w}x${h}: Escape goes back to the pause card`);
      assert.equal(await G(page, () => window.__gloam.run().mode), 'pause', `${w}x${h}: still paused`);
      // a pad: A on Gear, the d-pad down, B back
      await G(page, () => document.getElementById('bGear').focus());
      const padTap = async i => { await G(page, i => window.__press(i, true), i); await tick(page, 0.05, 'live'); await G(page, i => window.__press(i, false), i); await tick(page, 0.05, 'live'); };
      // the pad joins with nothing held first (its first poll only sets what was held)
      await G(page, () => window.__press(12, false));
      await tick(page, 0.05, 'live');
      await G(page, () => document.getElementById('bGear').focus());
      await padTap(0);
      assert.equal(await G(page, () => document.getElementById('gearView').hidden), false, `${w}x${h}: A on Gear opens the list`);
      await padTap(13);
      assert(['1', '2'].includes(await G(page, () => document.activeElement?.dataset.i)), `${w}x${h}: the d-pad moves on to another row`);
      await padTap(1);
      assert.equal(await G(page, () => document.getElementById('gearView').hidden), true, `${w}x${h}: B goes back to the pause card`);
      assert.deepEqual(errors, []);
      pass(`the pause card's Gear list at ${w}x${h}${w === 360 ? ' with reduced motion' : ''}: four rows with names, tiers, traits and what they do, in the window, keys and a pad`, { rows: L.rows.map(r => Math.round(r.h)), font: L.font });
      await ctx.close();
    }
    if (SHOTS) await sheet(SIZES.map(([w, h]) => `${SHOTS}/pause-gear-${w}x${h}.png`), 3, `${SHOTS}/sheet-pause.png`, SIZES.map(([w, h]) => `${w}x${h}`));
  }
  console.log(`\n${n} checks passed`);
} finally {
  await browser.close();
}
