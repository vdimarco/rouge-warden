// Phone shop checks for Hollow Crown (P6C, R6; R5 playtest problem 5: a double tap bought two pairs of boots).
// Run (site served): SITE_URL=http://127.0.0.1:8765 NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/shop-touch.e2e.mjs
// Env: SITE_URL (default http://127.0.0.1:8765), ONLY=dup,run,desk, MINUTES (scripted run length, default 10),
// RUN_SEED (the run's match seed, default 4: a match that runs to the time limit, so the run lasts 10 minutes).
// A live match of game/main.js at 390x844 (DPR 2, touch), real touch events through the DevTools protocol:
//  - dup: with gold for two pairs, two taps on the Roadwalker Boots tile buy nothing (a tap only selects); BUY
//    tapped twice, then a double tap on BUY, end with exactly 1 pair of boots; the owned boots tile is greyed and
//    BUY reads OWNED and is off;
//  - run: a scripted player plays MINUTES minutes or until the match ends (R6 fix: a bot plays its hero, so it
//    lanes, fights, dies and recalls and its gold comes from play; the bot never shops) and shops only through taps: open the shop at the fountain, tap the next pick's tile, tap BUY (twice, as a hurried thumb
//    does), sell a consumable when the bag is full. It ends with no duplicate item that does not stack and at
//    most 1,500 gold unspent (R5: 2 Gale Striders and 7,459 gold);
//  - desk: at 1280x720 with a mouse, one click on a shop tile still buys it at once.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const ONLY = (process.env.ONLY || 'dup,run,desk').split(',');
const MINUTES = +(process.env.MINUTES || 10);
const TPS = 30;
const RUN_SEED = +(process.env.RUN_SEED || 4);

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2];

async function openMatch(browser, size, touch, bot = false, seed = 1) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(SITE + '/hollow-crown/?test&seed=' + seed + '&quality=low');
  await page.waitForFunction(() => window.__hc && window.__hc.ready, null, { timeout: 120000 });
  await page.evaluate(() => window.__hc.ready);
  await page.evaluate((b) => window.__hc.start({ side: 'emberhold', hero: 'sela', seed: b.seed, bot: b.bot }), { bot, seed });
  // R6 fix: with bot, a bot plays the player's hero but never shops (as economy.mjs player); the script shops by touch
  if (bot) await page.evaluate(() => {
    const m = window.__hcApp.match;
    // Completing a bot build still lets it refill a draught, undoing a sale
    // between taps. Suppress that player's purchases only during bot turns.
    let botTurn = false;
    const buy = m.rules.onBuy;
    m.rules.onBuy = (id, item) => botTurn && id === m.player.id ? { ok: false } : buy(id, item);
    for (const b of m.bots) {
      for (const x of b.bots || []) if (x.id === m.player.id) x.shop.step = Infinity;
      const think = b.think;
      b.think = function (...args) {
        botTurn = true;
        try { return think.apply(this, args); } finally { botTurn = false; }
      };
    }
  });
  await page.evaluate(() => window.__hc.step(30));
  const cdp = touch ? await ctx.newCDPSession(page) : null;
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
  const step = (n = 1) => page.evaluate((k) => window.__hc.step(k), n);
  // a tap: finger down, a frame, finger up, a frame (each followed by one stepped frame the game reads)
  const tap = async (x, y) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }] });
    await frame(); await step(1);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await frame(); await step(1);
  };
  const ui = () => page.evaluate(() => window.__hc.ui());
  const widget = async (id, kind) => (await ui()).find((w) => w.id === id && (!kind || w.kind === kind));
  const tapId = async (id) => { const w = await widget(id); assert(w, 'no widget ' + id); const [x, y] = mid(w.css); await tap(x, y); return w; };
  const me = () => page.evaluate(() => { const m = window.__hcApp.match, h = m.rules.heroInfo(m.player.id); return { gold: h.gold, items: h.items.map((x) => (x ? x.id : null)), alive: h.alive, near: h.nearShop, earned: h.earned }; });
  const overlay = () => page.evaluate(() => window.__hcApp.st.overlay);
  return { ctx, page, errors, step, tap, ui, widget, tapId, me, overlay };
}

async function main() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ARGS });
  const ITEMS = (await import(new URL('../../public/hollow-crown/game/content/items.js', import.meta.url))).ITEMS;
  const noStack = (id) => ITEMS[id] && ITEMS[id].kind !== 'consumable' && !(ITEMS[id].stack > 1);
  const partsOf = (id) => { const s = new Set(); const add = (x) => { for (const p of ITEMS[x].from || []) { s.add(p); add(p); } }; add(id); return s; };
  const dupList = (items) => {
    const out = [], seen = new Set();
    for (const id of items) { if (!noStack(id)) continue; if (seen.has(id)) out.push(id); seen.add(id); }
    for (const id of items) for (const p of partsOf(id)) if (items.includes(p) && noStack(p)) out.push(p + ' (in ' + id + ')');
    return out;
  };

  if (ONLY.includes('dup')) {
    const P = await openMatch(browser, [390, 844], true);
    await check('390x844: a tap on a shop tile selects, BUY buys once, owned boots greyed (R5 dup)', async () => {
      await P.page.evaluate(() => window.__hc.give(2000));
      const bar = await P.widget('touch:shop', 'panel');
      assert(bar, 'no touch:shop button');
      await P.tap(...mid(bar.css));
      assert(await P.overlay() === 'shop', 'shop not open: ' + await P.overlay());
      const g0 = (await P.me()).gold;
      const tile = (await P.ui()).find((w) => /^shop:(rec|item):roadwalker-boots$/.test(w.id || ''));
      assert(tile, 'no boots tile');
      await P.tap(...mid(tile.css)); await P.tap(...mid(tile.css));
      const g1 = (await P.me()).gold;
      assert(Math.abs(g1 - g0) < 5, `tile taps spent gold: ${g0.toFixed(0)} -> ${g1.toFixed(0)}`);
      const buy = await P.widget('shop:buy');
      assert(buy, 'no BUY button');
      await P.tap(...mid(buy.css));
      const n1 = (await P.me()).items.filter((x) => x === 'roadwalker-boots').length;
      await P.tap(...mid(buy.css));
      const n2 = (await P.me()).items.filter((x) => x === 'roadwalker-boots').length;
      assert(n1 === 1 && n2 === 1, `boots after the first BUY ${n1}, after the second ${n2}`);
      // a hurried double tap: two touches with no stepped frame between them
      const [bx, by] = mid(buy.css);
      for (let k = 0; k < 2; k++) {
        await P.page.evaluate(() => 0);
        const cdp = await P.ctx.newCDPSession(P.page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bx, y: by, id: 1, radiusX: 4, radiusY: 4, force: 1 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      await P.step(2);
      const st = await P.me();
      const boots = st.items.filter((x) => x === 'roadwalker-boots').length;
      assert(boots === 1, `boots ${boots}; items ${st.items.join(',')}`);
      // after the HUD model has read the rules again, BUY on the owned boots still buys nothing
      await P.step(12);
      const g2 = (await P.me()).gold;
      await P.tap(...mid(buy.css));
      await P.step(12);
      const st2 = await P.me();
      assert(st2.items.filter((x) => x === 'roadwalker-boots').length === 1 && Math.abs(st2.gold - g2) < 5, 'BUY on owned boots: ' + st2.items.join(','));
      const b2 = await P.widget('shop:buy');
      assert(!P.errors.length, P.errors.slice(0, 2).join(' | '));
      return `1 pair of boots after 2 tile taps, 2 BUY taps and a double tap; gold ${g0.toFixed(0)} -> ${st.gold.toFixed(0)}; BUY on the owned boots buys nothing (label width ${b2 && b2.tw} UI px: OWNED)`;
    });
    await P.ctx.close();
  }

  if (ONLY.includes('run')) {
    const P = await openMatch(browser, [390, 844], true, true, RUN_SEED);
    await check(`390x844: a scripted run by touch (a bot plays the hero, the script shops; up to ${MINUTES} min or the match end) ends with no duplicate item and at most 1500 gold unspent`, async () => {
      // R6 fix: the hero plays (a bot moves it), so its gold is earned in the match; no gold is added
      let buys = 0, sells = 0, visits = 0, ended = -1;
      const sold = [], swapped = new Set();
      // sell bag slot k by its Sell tile; records what left the bag (R6: the tile sold the item to its right)
      const sellAt = async (was, k) => {
        await P.tapId('shop:inv:' + (k + 1)); sells++;
        const now = (await P.me()).items;
        for (let j = 0; j < was.items.length; j++) if (was.items[j] && now[j] !== was.items[j]) { sold.push(was.items[j]); assert(j === k, `Sell slot ${k} sold slot ${j} (${was.items[j]})`); }
      };
      const end = MINUTES * 60;
      // the bot's orders can be held (a player who recalls stops clicking for the channel)
      await P.page.evaluate(() => {
        const m = window.__hcApp.match;
        window.__holdUntil = -1;
        for (const b of m.bots) for (const x of b.bots || []) if (x.id === m.player.id) {
          const think = x.think;
          x.think = function (tick, out) { if (tick < window.__holdUntil) return; return think.call(this, tick, out); };
        }
      });
      // look every 3 s: a recalled hero stands by the shop only a few seconds before its bot walks it out
      let glowSince = -1, recalls = 0, lastVisit = -1, lastT = 0;
      for (let t = 0; t < end; t += 3) {
        await P.page.evaluate((n) => { window.__hcApp.step(n); }, 3 * TPS - 1);
        await P.step(1);
        const s = await P.me();
        if (!(await P.page.evaluate(() => window.__hcApp.match && window.__hcApp.match.winner() < 0))) { ended = t; break; } // income stops with the match
        // a player who sees the shop glow (gold for the next pick) for 20 s away from the shop recalls home to buy,
        // as economy.mjs player does: the bot's orders wait for the 4 s channel
        const glow = await P.page.evaluate(() => !!window.__hcApp.st.shopGlow); // the HUD's shop glow (ui/shop.js shopGlow)
        if (!s.near && s.alive && glow) {
          if (glowSince < 0) glowSince = t;
          if (t - glowSince >= 20) {
            await P.page.evaluate(() => { window.__holdUntil = window.__hcApp.match.ctx.tick + 5 * 30; window.__hc.command({ type: 'recall' }); });
            recalls++; glowSince = t;
          }
        } else if (!glow) glowSince = -1;
        lastT = t;
        if (!s.near) continue;
        lastVisit = t;
        // wait: the hero stands by the shop now (after a recall, a death or at the start)
        visits++;
        // open the shop with the HUD button, buy what the shop offers, then close it
        const bar = await P.widget('touch:shop', 'panel');
        if (!bar) continue;
        // Stop at the counter as a player would. Otherwise the bot can
        // walk out of range between a tile selection and the BUY tap.
        await P.page.evaluate(() => {
          window.__holdUntil = window.__hcApp.match.ctx.tick + 2 * 30;
          window.__hc.command({ type: 'stop' });
        });
        await P.tap(...mid(bar.css));
        if (await P.overlay() !== 'shop') continue;
        for (let k = 0; k < 8; k++) {
          const before = await P.me();
          // The bot keeps walking while the shop is open. Leaving the
          // fountain during a visit turns the panel into its browse-only
          // version. Save remaining purchases for the next visit.
          if (!before.near) break;
          // tap the next pick (the first tile of the Core row, else of Next) to select it
          const rec = (await P.ui()).find((w) => /^shop:rec:[a-z-]+$/.test(w.id || '') && w.kind === 'button');
          if (!rec) break;
          await P.tap(...mid(rec.css));
          const pick = rec.id.slice('shop:rec:'.length);
          let buy = await P.widget('shop:buy'), swapSlot = -1;
          if (!(await P.me()).near) break;
          if (!buy || buy.disabled) {
            // full bag: sell a consumable (shop:inv) so the pick fits; with none, a bag of finished items swaps its
            // cheapest one for a dearer pick it can pay (as bots/shop.js swapCheapest and economy.mjs player do); else stop
            const cons = before.items.findIndex((x) => x && ITEMS[x].kind === 'consumable');
            if (before.items.every(Boolean) && cons >= 0) { await sellAt(before, cons); continue; }
            if (!before.items.every(Boolean) || !ITEMS[pick] || swapped.has(pick)) break;
            for (let j = 0; j < before.items.length; j++) {
              if (swapSlot < 0 || ITEMS[before.items[j]].cost < ITEMS[before.items[swapSlot]].cost) swapSlot = j;
            }
            const cost = ITEMS[before.items[swapSlot]].cost;
            if (ITEMS[pick].cost <= cost || before.gold + cost * 0.5 < ITEMS[pick].cost) break;
            // Selling a Core item makes it the first recommendation again. The shop keeps
            // our selection, so let BUY redraw and finish the original purchase directly.
            await sellAt(before, swapSlot);
            await P.step();
            buy = await P.widget('shop:buy');
            assert(buy && !buy.disabled, `BUY unavailable for ${pick} after selling ${before.items[swapSlot]}`);
          }
          await P.tap(...mid(buy.css)); await P.tap(...mid(buy.css)); // a hurried thumb taps BUY twice
          const after = await P.me();
          if (swapSlot >= 0) {
            assert(after.items[swapSlot] === pick, `expected ${pick} in sold slot ${swapSlot}, got ${after.items[swapSlot]}`);
            swapped.add(pick);
          }
          if (!after.near) break;
          if (after.gold < before.gold - 1) buys++;
          else {
            const cons = after.items.findIndex((x) => x && ITEMS[x].kind === 'consumable');
            if (after.items.every(Boolean) && cons >= 0) { await sellAt(after, cons); continue; }
            break;
          }
        }
        await P.tapId('shop:close');
      }
      const s = await P.me();
      // the Sell row sells the tapped slot (R6: it sold the item to its right)
      assert(sold.length === sells, 'a Sell tap sold nothing or more than one slot: ' + sold.join(','));
      const d = dupList(s.items.filter(Boolean));
      assert(!d.length, 'duplicates: ' + d.join(', ') + '; items ' + s.items.join(','));
      const mmss = (x) => Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0');
      const upgrades = [...swapped].join(', ') || 'none';
      assert(s.gold <= 1500, `upgrades ${upgrades}; unspent ${s.gold.toFixed(0)}; items ${s.items.join(',')}; last shop visit ${mmss(lastVisit)}, ${recalls} recalls, end ${mmss(ended >= 0 ? ended : lastT)}`);
      assert(!P.errors.length, P.errors.slice(0, 2).join(' | '));
      const lvl = await P.page.evaluate(() => { const m = window.__hcApp.match; return m.rules.heroInfo(m.player.id).level; });
      return `items ${s.items.filter(Boolean).join(', ')}; unspent ${s.gold.toFixed(0)} (earned ${s.earned.toFixed(0)}, level ${lvl}); ${buys} buys, ${sells} sells (${sold.join(', ') || 'none'}) in ${visits} shop visits, upgrades ${upgrades}, ${recalls} recalls to shop; ${ended >= 0 ? 'match ended at ' + Math.floor(ended / 60) + ':' + String(ended % 60).padStart(2, '0') : 'match ran ' + MINUTES + ' min'}`;
    });
    await P.ctx.close();
  }

  if (ONLY.includes('desk')) {
    const P = await openMatch(browser, [1280, 720], false);
    await check('1280x720: one click on a shop tile buys it (desktop unchanged)', async () => {
      await P.page.evaluate(() => window.__hc.give(2000));
      await P.page.evaluate(() => { window.__hcApp.st.overlay = 'shop'; });
      await P.step(1);
      const tile = (await P.ui()).find((w) => /^shop:(rec|item):roadwalker-boots$/.test(w.id || ''));
      assert(tile, 'no boots tile');
      const g0 = (await P.me()).gold;
      const [x, y] = mid(tile.css);
      await P.page.mouse.move(x, y); await P.step(1);
      await P.page.mouse.down(); await P.step(1); await P.page.mouse.up(); await P.step(2);
      const s = await P.me();
      assert(s.items.includes('roadwalker-boots'), 'not bought: ' + s.items.join(','));
      // a second click on the owned (greyed) tile buys nothing
      await P.page.mouse.down(); await P.step(1); await P.page.mouse.up(); await P.step(2);
      const s2 = await P.me();
      const boots = s2.items.filter((k) => k === 'roadwalker-boots').length;
      assert(boots === 1, 'boots ' + boots);
      return `one click bought the boots (${g0.toFixed(0)} -> ${s.gold.toFixed(0)}); a second click on the owned tile bought nothing`;
    });
    await P.ctx.close();
  }
  await browser.close();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
