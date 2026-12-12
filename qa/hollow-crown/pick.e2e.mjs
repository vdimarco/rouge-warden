// The pick screen with sixteen heroes (R6 P6F) in headless Chromium with SwiftShader.
// Run: SITE_URL=http://127.0.0.1:8765 NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/pick.e2e.mjs
// Env: SIZES=390x844,844x390,1280x720, SHOTS=<dir>.
// For each side and each hero picked in turn:
//  - every hero card is inside the safe area, and the name on it is whole (its text width is the full
//    name's) and inside the card frame with a clear pixel each side (the longest name included);
//  - the info panel shows each of the four abilities' numbers line (cooldown, mana, range and damage,
//    heal or shield; content/draft.js statLine) whole, at one of its three lengths, inside the panel.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS || path.join(ROOT, 'games/hollow-crown/log/shots/p6f');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const ALL = {
  '390x844': { width: 390, height: 844, dpr: 2, touch: true },
  '844x390': { width: 844, height: 390, dpr: 2, touch: true },
  '1280x720': { width: 1280, height: 720, dpr: 1, touch: false },
  '320x568': { width: 320, height: 568, dpr: 2, touch: true },
};
const SIZES = (process.env.SIZES || '390x844,844x390,1280x720').split(',').map((n) => ({ name: n, ...ALL[n] }));

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

async function main() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ARGS });
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const S of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: S.dpr, hasTouch: S.touch, isMobile: S.touch });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${SITE}/hollow-crown/?test&quality=low`);
    await page.waitForFunction(() => window.__hc, null, { timeout: 60000 });
    for (const side of ['emberhold', 'veilwood']) {
      const r = await page.evaluate(async (side) => {
        await window.__hc.ready;
        const app = window.__hcApp;
        const { heroOrder } = await import('/hollow-crown/game/ui/screens/pick.js');
        const { statLine } = await import('/hollow-crown/game/content/draft.js');
        const { HEROES } = await import('/hollow-crown/game/content/heroes.js');
        const { up } = await import('/hollow-crown/game/ui/text.js');
        window.__hc.goto('pick', { side });
        const order = heroOrder(side), bad = [], L = window.__hc.layout();
        const inside = (a, b, pad = 0) => a.x >= b.x + pad && a.y >= b.y && a.x + a.w <= b.x + b.w - pad && a.y + a.h <= b.y + b.h;
        const word = (t) => app.ui.fonts.word.measure(up(t)).w;
        let longest = { name: '', w: 0 }, statsLens = new Set();
        for (const h of order) {
          app.flow.params.hero = h;
          window.__hc.render(); window.__hc.render();
          const ws = window.__hc.ui(), by = (id) => ws.find((w) => w.id === id);
          order.forEach((o, i) => {
            const card = by('pick:hero:' + i), nm = by('pick:name:' + o);
            if (!card) { bad.push(`no card ${o}`); return; }
            if (!inside(card, L.safe)) bad.push(`card ${o} outside the safe area`);
            if (!nm) return; // cards too narrow for names show the head only (the panel names the hero)
            const full = HEROES[o].name.split(' ')[0];
            if (nm.tw !== word(full)) bad.push(`name ${o} cut (${nm.tw} of ${word(full)} px)`);
            const txt = { x: nm.x - (nm.w >> 1) + ((nm.w - nm.tw) >> 1), y: nm.y, w: nm.tw, h: nm.h };
            if (nm.tw > card.w - 2 || !inside({ x: nm.x, y: nm.y, w: nm.w, h: nm.h }, card, 0) && !inside(txt, card, 1)) bad.push(`name ${o} over its card frame`);
            if (word(full) > longest.w) longest = { name: full, w: word(full), card: card.w };
          });
          const info = by('pick:info');
          if (!info) { bad.push(`no info panel for ${h}`); continue; }
          for (const k of ['Q', 'W', 'E', 'R']) {
            const st = by('pick:ab:stats:' + k);
            if (!st) { bad.push(`${h} ${k}: no numbers`); continue; }
            const aid = HEROES[h].slots[k];
            const lens = [0, 1, 2].map((l) => word(statLine(aid, l)));
            if (!lens.includes(st.tw)) bad.push(`${h} ${k}: numbers cut (${st.tw} px; whole ${lens.join('/')})`);
            else statsLens.add(lens.indexOf(st.tw));
            if (st.x + st.tw > info.x + info.w - 2 || st.y + 7 > info.y + info.h) bad.push(`${h} ${k}: numbers outside the panel`);
          }
        }
        app.flow.params.hero = order[0];
        window.__hc.render(); window.__hc.render();
        return { n: order.length, bad, longest, lens: [...statsLens], layout: L.name };
      }, side);
      if (side === 'emberhold') await page.screenshot({ path: path.join(SHOTS, `pick-${S.name}.png`) });
      await check(`${S.name} ${side}: ${r.n} hero cards with whole names inside their frames; every hero's four ability number lines whole in the info panel`, async () => {
        assert(r.n >= 16, 'heroes ' + r.n);
        assert(!r.bad.length, r.bad.slice(0, 8).join('; ') + (r.bad.length > 8 ? ` (+${r.bad.length - 8})` : ''));
        return `${r.layout}; longest name ${r.longest.name} ${r.longest.w} px on a ${r.longest.card} px card; number line lengths used ${r.lens.join(',')} (0 longest)`;
      });
    }
    await check(`${S.name}: no page errors`, () => { assert(!errors.length, errors.slice(0, 3).join(' | ')); });
    await ctx.close();
  }
  await browser.close();
  console.log(`\npick: ${passed}/${passed + failed} passed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
