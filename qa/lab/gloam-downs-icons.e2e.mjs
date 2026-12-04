// Gloam Downs' item icons in a real browser (public/lab/gloam-downs/?run&test), on software WebGL 2 (openspec/changes/gloam-downs-walk-icons,
// "Icons"). At 320x640, 390x844, 360x640 (reduced motion), 844x390, 800x600 and 1280x720:
//   the hall's quick list: every item row (blades, off-hands, the ability post, keys, wares, unlocks, the kiln's patterns) shows its own
//     icon (a <use> of its #ic-<kind>-<id> symbol) at 20 px or more, inside its row, over none of the row's words; each row with a
//     button is 44 px or more tall and its button too; the off-hand and ability rows say their key or button;
//   in a run: the HUD's gear row draws each held item's icon; the pause card's Gear list rows show their icons the same way, with the
//     off-hand's key ("V", or its button's word on touch); the beacon's wick cards show the wick's icon in the glass;
//   the HUD's pane tiles draw their pane's icon at 20 px or more (the gift inside the lead frame reads); the pause Gear list's trait and
//     tier icons are 20 px or more; the compare toast over a found Sling, with the Buckler held, keeps each colour's corner mark small
//     (9 px or less) and says the key or button to swap ("Hold V to swap", "Hold PARRY to swap"); the beacon's colour row keeps each
//     colour's icon, word and count on one line inside its pill;
//   the page throws no error, and with reduced motion the same holds.
// Screenshots go to SHOTS (a folder) when it is set.
// Needs this tree served:   python3 -m http.server 8765 --bind 127.0.0.1 --directory public
// Run: NODE_PATH=qa/browser/node_modules node qa/lab/gloam-downs-icons.e2e.mjs   (SITE_URL to point elsewhere, SHOTS=<dir>, SIZES=390x844,1280x720)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
const { chromium } = createRequire(new URL('../browser/x.mjs', import.meta.url))('playwright');
const SITE = (process.env.SITE_URL || 'http://127.0.0.1:8765').replace(/\/$/, '');
const SHOTS = process.env.SHOTS;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const ALL = [[320, 640], [390, 844], [360, 640], [844, 390], [800, 600], [1280, 720]];
const SIZES = process.env.SIZES ? process.env.SIZES.split(',').map(s => s.split('x').map(Number)) : ALL;
let n = 0;
const pass = (name, data) => { n++; console.log('PASS ' + name + (data ? ' ' + JSON.stringify(data) : '')); };
const browser = await chromium.launch({ executablePath, args: GL });
const G = (page, fn, arg) => page.evaluate(fn, arg);
const SAVE = { v: 4, seen: true, bank: 900, kindled: ['hook', 'twin', 'bell', 'sling', 'pot', 'flare', 'rime'], patterns: ['lash', 'cinder', 'chain'], unlocks: ['rising'], up: { panes: 1, mantle: 2 }, panes: ['thick', 'hot'], emberTop: 2, keys: ['leap'] };
async function open(w, h, url) {
  const touch = w < 700 || h < 500;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: w === 360 ? 'reduce' : 'no-preference', ...(touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  await ctx.route('**/api/**', r => r.fulfill({ status: 204, body: '' }));
  await ctx.addInitScript(o => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('gloam-downs.run.v4', JSON.stringify(o)); sessionStorage.setItem('seeded', '1'); } } catch {} }, SAVE);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${SITE}/lab/gloam-downs/${url}`);
  return { ctx, page, errors, touch };
}
const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null);

/* the rows under sel that hold an item icon: each icon's size, whether it is inside its row, how much of it lies over the row's words
   (the text's own boxes, from a Range on each text node), the row's and its button's heights, and the row's words */
const ROWS = sel => [...document.querySelectorAll(sel)].filter(r => r.getClientRects().length && r.querySelector('svg.ico use')).map(r => {
  const q = r.getBoundingClientRect(), ic = r.querySelector('svg.ico'), a = ic.getBoundingClientRect();
  const texts = [];
  const walk = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    if (!t.textContent.trim() || t.parentElement.closest('svg')) continue;
    const rg = document.createRange();
    rg.selectNodeContents(t);
    texts.push(...rg.getClientRects());
  }
  const over = Math.max(0, ...texts.map(b => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))));
  const btn = [...r.querySelectorAll('button')].filter(b => b.getClientRects().length).map(b => b.getBoundingClientRect().height);
  return { href: ic.querySelector('use').getAttribute('href'), w: a.width, h: a.height, inside: a.left >= q.left - 0.5 && a.right <= q.right + 0.5 && a.top >= q.top - 0.5 && a.bottom <= q.bottom + 0.5, over, rowH: q.height, btn, isBtn: r.tagName === 'BUTTON', text: r.textContent.replace(/\s+/g, ' ').trim().slice(0, 80), use: r.querySelector('.use, .gl-use kbd')?.textContent || null };
});
function checkRows(rows, where, o = {}) {
  assert(rows.length >= (o.min || 1), `${where}: ${rows.length} item rows`);
  for (const r of rows) {
    assert(r.w >= 20 && r.h >= 20, `${where}: ${r.href} is ${r.w}x${r.h} px (20 or more): ${r.text}`);
    assert(r.inside, `${where}: ${r.href} inside its row: ${r.text}`);
    assert(r.over <= 1, `${where}: ${r.href} lies over ${r.over.toFixed(1)} px² of the words: ${r.text}`);
    if (r.btn.length || r.isBtn) assert(r.rowH >= 44 && r.btn.every(h => h >= 44), `${where}: ${r.href}'s row ${r.rowH} px, buttons ${r.btn}: 44 px or more`);
  }
}

for (const [w, h] of SIZES) {
  const tag = `${w}x${h}`;
  { // the hall's quick list
    const { ctx, page, errors, touch } = await open(w, h, '?run&test&hall');
    await page.waitForFunction(() => window.__gloam?.ready() && window.__gloam.state().place === 'lamproom', null, { timeout: 300000 });
    await G(page, () => window.__gloam.tick(2, {}));
    await G(page, () => window.__gloam.quick());
    await page.waitForFunction(() => !document.getElementById('lamp').hidden);
    await page.waitForTimeout(400);
    const rows = await G(page, ROWS, '#lamp li');
    checkRows(rows, `${tag} quick list`, { min: 20 });
    const kinds = new Set(rows.map(r => r.href.split('-')[1]));
    for (const k of ['blade', 'offhand', 'ability', 'key', 'ware', 'unlock']) assert(kinds.has(k), `${tag}: the quick list shows ${k} icons: ${[...kinds]}`);
    const buckler = rows.find(r => r.href === '#ic-offhand-buckler');
    assert.equal(buckler?.use?.split(' ')[0], touch ? 'PARRY' : 'V', `${tag}: the Buckler says its ${touch ? 'button' : 'key'}: ${buckler?.use}`);
    // the keys and a pad still walk the card: Tab moves the focus from one button to the next
    if (!touch) { await page.keyboard.press('Tab'); assert(await G(page, () => document.getElementById('lamp').contains(document.activeElement))); }
    await shot(page, `quick-${tag}`);
    assert.deepEqual(errors, [], `${tag}: page errors`);
    pass(`${tag}: the quick list's item rows show their icons, 20 px or more, inside the row and clear of the words`, { rows: rows.length, kinds: [...kinds] });
    await ctx.close();
  }
  { // a run: the HUD, the pause card's Gear list and the beacon's wick cards
    const { ctx, page, errors, touch } = await open(w, h, '?run&test&seed=7');
    await page.waitForFunction(() => window.__gloam?.ready() && window.__gloam.run().mode === 'lamp', null, { timeout: 300000 });
    await G(page, () => document.getElementById('bLampBegin').click());
    await page.waitForFunction(() => window.__gloam.run().mode === 'play', null, { timeout: 300000 });
    await G(page, () => window.__gloam.set({ abilities: [{ id: 'bomb', tier: 'bright', traits: ['quick'] }, { id: 'flare' }] }));
    await G(page, () => window.__gloam.gear({ blade: { id: 'hook', tier: 'bright', traits: ['smoulder'] }, offhand: { id: 'buckler' } }));
    await G(page, () => window.__gloam.tick(0.3, {}));
    const hud = await G(page, () => [...document.querySelectorAll('#gear > .gt')].slice(0, 4).map(t => { const s = t.querySelector('svg.ico'), r = s?.getBoundingClientRect(), q = t.getBoundingClientRect(); return { href: s?.querySelector('use').getAttribute('href'), w: r?.width, inside: r && r.left >= q.left && r.right <= q.right && r.top >= q.top && r.bottom <= q.bottom }; }));
    assert.deepEqual(hud.map(x => x.href), ['#ic-blade-hook', '#ic-offhand-buckler', '#ic-ability-bomb', '#ic-ability-flare'], `${tag}: the HUD's gear row`);
    assert(hud.every(x => x.inside && x.w >= 18), `${tag}: the HUD icons inside their tiles: ${hud.map(x => x.w)}`);
    // the pane tiles: the pane's own icon, 20 px or more, inside its tile
    const panes = await G(page, () => [...document.querySelectorAll('#gear .gpanes .gt:not(.empty)')].map(t => { const s = t.querySelector('svg.ico'), r = s?.getBoundingClientRect(), q = t.getBoundingClientRect(); return { href: s?.querySelector('use').getAttribute('href'), w: r?.width, inside: r && r.left >= q.left - 0.5 && r.right <= q.right + 0.5 && r.top >= q.top - 0.5 && r.bottom <= q.bottom + 0.5 }; }));
    assert(panes.length >= 1 && panes.every(x => x.href?.startsWith('#ic-pane-') && x.w >= 20 && x.inside), `${tag}: the HUD pane icons: ${JSON.stringify(panes)}`);
    // the compare toast over a found Sling with the Buckler held
    await G(page, () => { const g = window.__gloam; g.gear({ offhand: { id: 'buckler' }, lay: { kind: 'offhand', id: 'sling', tier: 'blazing', traits: ['char', 'dim'] } }); g.tick(0.1, {}); g.draw(); });
    await page.waitForFunction(() => !document.getElementById('compare').hidden, null, { timeout: 30000 });
    const cmp = await G(page, () => ({ how: document.querySelector('#compare .how')?.textContent, cs: [...document.querySelectorAll('#compare .gm .cs svg')].map(s => s.getBoundingClientRect().width), ico: [...document.querySelectorAll('#compare .gm svg.ico')].map(s => s.getBoundingClientRect().width) }));
    assert.equal(cmp.how, touch ? 'Hold PARRY to swap' : 'Hold V to swap', `${tag}: how to swap`);
    assert(cmp.cs.every(x => x <= 9) && cmp.ico.every(x => x >= 18), `${tag}: the compare marks: corners ${cmp.cs}, icons ${cmp.ico}`);
    await shot(page, `compare-${tag}`);
    if (touch) {
      const b = await G(page, () => ['bOff', 'bAb1', 'bAb2'].map(id => { const e = document.getElementById(id); return e.hidden ? null : { href: e.querySelector('svg.ic use').getAttribute('href'), h: e.getBoundingClientRect().height }; }));
      assert.deepEqual(b.map(x => x?.href), ['#ic-offhand-buckler', '#ic-ability-bomb', '#ic-ability-flare'], `${tag}: the touch buttons' icons`);
      assert(b.every(x => x.h >= 44), `${tag}: touch buttons 44 px or more`);
    }
    await shot(page, `hud-${tag}`);
    await page.keyboard.press('p');
    await page.waitForFunction(() => window.__gloam.run().mode === 'pause');
    if (touch) await page.tap('#bGear'); else await page.click('#bGear');
    await page.waitForTimeout(300);
    const gear = await G(page, ROWS, '#gearList .gearItem');
    checkRows(gear, `${tag} Gear list`, { min: 4 });
    assert.deepEqual(gear.map(r => r.href), ['#ic-blade-hook', '#ic-offhand-buckler', '#ic-ability-bomb', '#ic-ability-flare']);
    assert.equal(gear[1].use, touch ? 'PARRY' : 'V', `${tag}: the Buckler's key in the Gear list`);
    const small = await G(page, () => [...document.querySelectorAll('#gearList .gl-trait svg.ico, #gearList .gl-tier svg.ico')].filter(s => s.getClientRects().length).map(s => s.getBoundingClientRect().width));
    assert(small.length >= 3 && small.every(x => x >= 20), `${tag}: the Gear list's trait and tier icons: ${small}`);
    await shot(page, `gear-${tag}`);
    await G(page, () => document.getElementById('bGearBack').click());
    await G(page, () => document.getElementById('bResume').click());
    await G(page, () => { const g = window.__gloam; g.out('G5'); g.tick(1.2, {}); g.set({ carried: 40 }); g.light(); g.tick(1.6, {}); });
    await page.waitForFunction(() => document.querySelectorAll('#wicks button.lcard').length >= 2, null, { timeout: 60000 });
    await page.waitForTimeout(700);
    const wicks = await G(page, ROWS, '#wicks button.lcard');
    checkRows(wicks, `${tag} wick cards`, { min: 2 });
    assert(wicks.every(r => r.href.startsWith('#ic-wick-')), `${tag}: wick icons`);
    // the colour row, when it shows: each colour on one line, its icon inside its pill
    const cols = await G(page, () => { const row = document.getElementById('colourRow'); if (!row || row.hidden || !row.getClientRects().length) return null; return [...row.children].map(i => { const q = i.getBoundingClientRect(), s = i.querySelector('svg.ico').getBoundingClientRect(), lh = parseFloat(getComputedStyle(i).fontSize) * 1.25; return { h: q.height, lh, w: s.width, inside: s.left >= q.left - 0.5 && s.right <= q.right + 0.5 && s.top >= q.top - 4 && s.bottom <= q.bottom + 4, text: i.textContent }; }); });
    if (cols) assert(cols.every(c => c.h <= Math.max(c.lh, 20) + 8 && c.inside && c.w >= 20), `${tag}: the colour row: ${JSON.stringify(cols)}`);
    await shot(page, `wicks-${tag}`);
    assert.deepEqual(errors, [], `${tag}: page errors`);
    pass(`${tag}: the HUD, the Gear list and the wick cards show each item's icon${w === 360 ? ', with reduced motion' : ''}`, { gear: gear.length, wicks: wicks.length });
    await ctx.close();
  }
}
await browser.close();
console.log(`${n} passed`);
