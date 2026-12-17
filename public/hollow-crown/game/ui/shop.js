// Shop panel (BIBLE 13, 14), package G5; P5B (R5, M-ITEMS) grew it for 25 items.
// The faction's shop frame, two recommended groups from the hero's build line ("Core": the line's 5 core items not
// yet held; "Next": the extras and counters to the enemy), every other item in a grid, the item under the cursor
// described at the bottom, the six inventory slots (click to sell) and a close button. Desktop: one click buys.
// Touch (P6C, R5 playtest problem 5): a tap on a tile only selects it; BUY buys the selected item once. Owned items
// that do not stack (held, or a part of a held item) are greyed in every row and cannot be bought again
// (ownedNoStack); BUY then reads OWNED and is off.
// Desktop tiles show the item name under the icon. The next pick (the first item of Core, else of Next) has a
// gold frame and a marker. The selected item shows the price after upgrades.
//   drawShop(ui, L, m) -> { buy: itemId } | { sell: slot (0-based bag index, as rules.onSell) } | { close: true } | { waystone: true } | null
// m.shop = { open, near (fountain, waystone open, or dead), items (ids for sale, default all), waystone ('ready' |
// 'channel' | 'open' | null, from rules.heroInfo), waystoneLeft }. m.player.build: the hero's buy list
// (rules.heroInfo(id).build; default: the hero's BUILDS line), m.player.buildCore: how many of it are core (5),
// m.enemies: [{ hero }] for the counter picks.
// Buying away from the shop is refused here with a line of text; the rules check again. When the hero stands by an
// allied outer tower, a WAYSTONE button starts the 3 s channel that opens the shop there ({ waystone: true }).
// shopGlow(m) -> true when the hero can pay for the next pick: the HUD's shop button glows then (drawShopGlow).
import { ITEM_IDS, ITEMS, BUILDS, buildFor } from '../content/items.js';
import { HEROES } from '../content/heroes.js';
import { slot, text, icon, fit, coin, textW, box, N } from './widgets.js';
import { styleOf, ITEM_TEXT, STATUS_TEXT } from './text.js';
import { isActiveItem, itemShopLines } from './item-help.js';
import { factionOf } from './hud.js';

// Bridge until text.js lists them (P5B request): short shop lines for the new items, and status chip words for the
// item counters (Ashen, Rust, the Tidecall shield, Bastion).
for (const id of ITEM_IDS) if (!(id in ITEM_TEXT) && ITEMS[id].short) ITEM_TEXT[id] = ITEMS[id].short;
for (const [id, label] of [['ashen', 'ASHEN'], ['rust', 'RUST'], ['tidecall-ward', 'WARD'], ['bastion', 'BASTION']]) if (!(id in STATUS_TEXT)) STATUS_TEXT[id] = label;

const sel = new WeakMap(); // last item shown in the detail line, per UI
// P6C (R5 playtest problem 5): the HUD model reads the rules every few ticks, so for a moment after a buy the bag and
// gold it shows are the old ones, and a second tap bought the same boots again. After a buy, no buy is offered until
// the bag or gold the shop sees has changed (or PENDING_DRAWS draws pass, for a buy the rules refused).
const pending = new WeakMap(); // ui -> { sig, draws }
const PENDING_DRAWS = 20;
const bagSig = (p) => {
  let s = String(p.gold | 0);
  for (const x of p.items || []) s += x ? '|' + x.id + ':' + (x.charges | 0) : '|';
  return s;
};
const CELL_DESK = 68; // desktop cell width (UI px): room for a name word of 11 letters

// Panel rect. Desktop: up to 9 named cells a row. Touch: as wide as the safe area allows.
export function shopRect(L, rows = 0) {
  const s = L.safe, touch = L.name !== 'desktop';
  const w = touch ? Math.min(s.w - 4, 420) : Math.min(s.w - 4, 9 * CELL_DESK + 14);
  const h = Math.min(s.h - 4, Math.max(176, rows));
  return { x: s.x + Math.floor((s.w - w) / 2), y: s.y + Math.floor((s.h - h) / 2), w, h };
}

// Held items and the parts they were built from (Gale Striders hold the boots), so a used part is not offered again.
export const owns = (p) => {
  const s = new Set();
  const add = (id) => { if (!id || s.has(id)) return; s.add(id); for (const x of (ITEMS[id] && ITEMS[id].from) || []) add(x); };
  for (const i of p.items || []) if (i) add(i.id);
  return s;
};
// The buy list: m.player.build (rules), else the line items.js picks against m.enemies, else BUILDS.
const lists = new Map();
function buildList(p, m) {
  if (p && Array.isArray(p.build) && p.build.length) return { list: p.build, nCore: p.buildCore || Math.min(5, p.build.length) };
  const en = ((m && m.enemies) || []).map((e) => e && e.hero).filter(Boolean);
  if (p && p.hero && en.length) {
    const key = p.hero + ':' + en.join(',');
    let b = lists.get(key);
    if (!b) { b = buildFor(p.hero, en, HEROES); lists.set(key, b); if (lists.size > 64) lists.delete(lists.keys().next().value); }
    return { list: b.list, nCore: b.core.length };
  }
  const l = (p && BUILDS[p.hero]) || [];
  return { list: l, nCore: l.length };
}
// A hero's recommended row: the build items in order, each once, without the ones in owned. build: an optional buy
// list (rules.heroInfo build); default the hero's BUILDS line.
export function recommended(hero, owned = new Set(), build = null) {
  return [...new Set(build || BUILDS[hero] || [])].filter((id) => ITEMS[id] && !owned.has(id));
}
// Counter picks against the enemy heroes: Glimmer Dust against a hero that hides, Ashen Brand against healers.
const HIDES = new Set(['mirrow']);
const HEALS = new Set(['oriel', 'gorrum']);
function counterPicks(m) {
  const out = [];
  const en = (m && m.enemies) || [];
  const ids = en.map((e) => (e && (e.hero || e.id)) || '');
  if (ids.some((h) => HIDES.has(h))) out.push('glimmer-dust');
  if (ids.some((h) => HEALS.has(h))) out.push('ashen-brand');
  return out;
}
// The two recommended rows: { core: [ids], next: [ids] }, none held, none twice.
export function shopRows(m) {
  const p = (m && m.player) || {}, held = owns(p), { list, nCore } = buildList(p, m);
  const core = recommended(p.hero, held, list.slice(0, nCore));
  const seen = new Set(core);
  const next = [];
  for (const id of [...list.slice(nCore), ...counterPicks(m)]) if (ITEMS[id] && !held.has(id) && !seen.has(id) && next.length < 4) { seen.add(id); next.push(id); }
  // A full bag of finished gear can upgrade only by trading out an item.
  // Do not keep prompting a recall for a purchase that cannot improve it.
  if (p.items?.length === 6 && p.items.every((x) => x && ITEMS[x.id]?.kind === 'finished')) {
    const lowest = Math.min(...p.items.map((x) => ITEMS[x.id].cost));
    const upgrade = (id) => ITEMS[id].cost > lowest;
    return { core: core.filter(upgrade), next: next.filter(upgrade) };
  }
  return { core, next };
}
// Gold still needed for an item: its cost less the parts of it already in the bag (as rules.onBuy counts them).
export function priceFor(p, id) {
  const it = ITEMS[id];
  if (!it) return Infinity;
  const bag = (p.items || []).map((x) => (x ? x.id : null));
  let price = it.cost;
  for (const part of it.from) { const k = bag.indexOf(part); if (k >= 0) { bag[k] = null; price -= ITEMS[part].cost; } }
  return price;
}
// P6C: an item the hero owns (held, or a part of a held item) that does not stack: greyed, not for sale again.
export function ownedNoStack(p, id, held = owns(p || {})) {
  const it = ITEMS[id];
  return !!it && it.kind !== 'consumable' && !(it.stack > 1) && held.has(id);
}
// The next pick: the first item of Core, else of Next.
export function nextPick(m) {
  const r = shopRows(m);
  return r.core[0] || r.next[0] || null;
}
// The unspent-gold reminder: the hero can pay for the next pick (anywhere; buying needs the shop).
export function shopGlow(m) {
  const p = (m && m.player) || {}, id = nextPick(m);
  return !!id && (p.gold | 0) >= priceFor(p, id);
}
// A pulsing gold frame round the HUD shop button rect r (UI px) while shopGlow(m); t: seconds (for the pulse).
export function drawShopGlow(ui, r, m, t = 0) {
  if (!r || !shopGlow(m)) return false;
  const on = Math.floor(t * 3) % 2 === 0;
  box(ui, r.x - 1, r.y - 1, r.w + 2, r.h + 2, on ? N.gold : N.cursor);
  box(ui, r.x - 2, r.y - 2, r.w + 4, r.h + 4, on ? N.cursor : N.gold);
  return true;
}

// A fixed catalogue keeps the Buy and Sell targets in place as purchases move
// items from recommendations into the rest of the catalogue.
function shopLayout(L, count) {
  const touch = L.name !== 'desktop', portrait = L.safe.h > L.safe.w;
  const size = touch ? Math.max(22, L.uiLen(44)) : 20;
  const r = shopRect(L, portrait ? 397 : touch ? 250 : 310);
  const narrow = !portrait && r.w < 240;
  const cols = portrait ? 5 : narrow ? 8 : 9, rows = Math.max(1, Math.ceil(count / cols));
  const short = !portrait && r.h < 212;
  const tiny = short && (narrow || r.h < 155);
  const dense = portrait && r.h < 257;
  const headerBuy = portrait && r.h < 243;
  const named = (r.w - 8) / cols >= CELL_DESK && r.h >= 259;
  const slotSize = short || dense ? size : Math.max(size, Math.min(29, Math.floor((r.w - 8) / 6) - 2));
  const top = size + (narrow || headerBuy ? 4 : short || dense ? 6 : 10);
  const sell = slotSize + (portrait ? dense ? 14 : 18 : narrow ? 4 : 6);
  const buy = portrait && touch && !headerBuy ? size + 4 : 0;
  const details = narrow ? 16 : tiny ? 21 : short || dense ? 30 : portrait ? 41 : 53;
  const legend = !short && r.h - top - sell - buy - details >= rows * 29 + 16 ? 16 : 0;
  const gridY = r.y + top + legend;
  const step = Math.floor((r.h - top - legend - sell - buy - details) / rows);
  const sellY = r.y + r.h - 4 - slotSize;
  return { r, size, portrait, short, tiny, dense, named, headerBuy, narrow, cols, gridY, step, slotSize, sellY, legend,
    detailY: gridY + rows * step, buyY: buy ? r.y + r.h - sell - buy : r.y + 3 };
}

function catalogueTile(ui, spec) {
  const { x, y, w, h, id, sid, owned, chosen, recommended, cost, affordable, named, disabled } = spec;
  const tapped = ui.button(sid, x, y, w, h, null, { frame: false, disabled });
  const focus = ui.focus === sid || ui.hot === sid;
  const on = chosen || focus;
  const color = recommended || 'mid';
  ui.rect(x, y, w, h, on ? '#493629' : recommended ? '#102e3c' : 'ink');
  box(ui, x, y, w, h, on ? 'gold' : color);
  if (on) box(ui, x + 1, y + 1, w - 2, h - 2, focus ? 'text' : 'gold');
  if (recommended) ui.rect(x + 2, y + 2, 3, 3, recommended);
  const mid = x + (w >> 1);
  const words = named ? ITEMS[id].name.split(' ') : [];
  const room = h - 10 - (named ? 17 : 0);
  const n = Math.min(32, w - 4, room - 2);
  icon(ui, id, mid - (n >> 1), y + ((room - n) >> 1) + 1, n, sid + ':icon', owned);
  words.forEach((line, i) => text(ui, line, mid, y + room + 1 + i * 8, {
    align: 'center', color: owned ? 'dim' : 'text', id: sid + ':name:' + i,
  }));
  text(ui, owned ? (w >= 34 ? 'Owned' : '-') : String(cost), mid, y + h - 9,
    { color: owned ? 'ally' : affordable ? 'gold' : 'dim', align: 'center', id: sid + ':price' });
  return tapped;
}

export function drawShop(ui, L, m) {
  if (!m || !m.shop || m.shop.open === false) return null;
  const p = m.player || {}, gold = p.gold | 0, near = m.shop.near !== false;
  const touch = L.name !== 'desktop';
  const { core, next } = shopRows(m);
  const inRow = new Set([...core, ...next]);
  const ids = [...inRow, ...(m.shop.items || ITEM_IDS).filter(id => ITEMS[id] && !inRow.has(id))];
  const plan = shopLayout(L, ids.length);
  const { r, size, portrait, short, tiny, dense, headerBuy, narrow, cols, gridY, step, slotSize, sellY, legend, detailY, buyY } = plan;
  const style = styleOf(factionOf(m)), left = r.x + 4, right = r.x + r.w - 4, width = right - left;
  ui.panel(r.x, r.y, r.w, r.h, { style, id: 'shop' });
  const closeX = right - size, top = r.y + 3, mid = top + (size >> 1);
  let act = null;
  if (ui.button('shop:close', closeX, top, size, size, 'X') || ui.back) act = { close: true };
  text(ui, 'Shop', left + 2, headerBuy ? top + 1 : mid - 5, { font: 'title', color: 'gold', id: 'shop:title' });
  const gx = headerBuy ? left + 2 : left + 39, gy = headerBuy ? top + 13 : mid - 3;
  coin(ui, gx, gy + 1);
  text(ui, String(gold), gx + 8, gy, { color: 'gold', id: 'shop:gold' });
  if (legend || (short && width >= 267)) {
    const ly = legend ? gridY - 13 : mid - 3;
    const lx = legend ? left : left + 86;
    if (legend) ui.rect(left, ly - 2, width, 11, 'ink');
    if (core.length) {
      ui.rect(lx + 3, ly + 2, 3, 3, 'ally');
      text(ui, 'Core', lx + 9, ly, { color: 'ally', id: 'shop:rec-label' });
    }
    if (next.length) {
      ui.rect(lx + 43, ly + 2, 3, 3, 'gold');
      text(ui, 'Next', lx + 49, ly, { color: 'gold', id: 'shop:next-label' });
    }
    if (legend && width >= 165) text(ui, touch ? 'Tap to inspect' : 'Click to buy', right - 2, ly,
      { color: 'text', align: 'right', id: 'shop:hint' });
  }
  const pick = core[0] || next[0] || null;
  if (!ui.focus && m.pad && ui.setFocus) ui.setFocus(pick ? 'shop:rec:' + pick : 'shop:close');
  const held = owns(p);
  const owned = (id) => ownedNoStack(p, id, held);
  const sig = bagSig(p);
  let wait = pending.get(ui);
  if (wait && (wait.sig !== sig || ++wait.draws > PENDING_DRAWS)) { pending.delete(ui); wait = null; }
  const bag = p.items || [];
  const full = bag.length === 6 && bag.every(Boolean);
  // Combining components and topping up a stack need no free slot.
  const fits = (id) => !full || bag.some((x) => ITEMS[id].from.includes(x.id) ||
    (x.id === id && x.charges < ITEMS[id].stack));
  const buyable = (id) => near && !wait && !owned(id) && fits(id) && gold >= priceFor(p, id);
  // Touch (R4 P4E carry-over): a tap selects, so the name and effect show without hover. P6C (R5 playtest problem 5):
  // only BUY buys (a second tap on a tile used to buy, and a double tap bought two pairs of boots). The next pick
  // is selected when the shop opens.
  if (!ids.includes(sel.get(ui))) sel.set(ui, pick || ids[0]);
  let hovered, focused;
  ids.forEach((id, i) => {
    const c = i % cols, x = Math.floor(c * (width + 1) / cols);
    const sid = (inRow.has(id) ? 'shop:rec:' : 'shop:item:') + id;
    const cost = priceFor(p, id), mine = owned(id);
    if (catalogueTile(ui, {
      x: left + x, y: gridY + Math.floor(i / cols) * step,
      w: Math.floor((c + 1) * (width + 1) / cols) - x - 1, h: Math.max(size, step - 1),
      id, sid, owned: mine, chosen: sel.get(ui) === id, cost, affordable: gold >= cost,
      recommended: core.includes(id) ? 'ally' : next.includes(id) ? 'gold' : null,
      named: plan.named, disabled: mine && !touch,
    })) {
      if (!touch && buyable(id)) act = act || { buy: id };
      sel.set(ui, id);
    }
    if (ui.hot === sid) hovered = id;
    if (ui.focus === sid) focused = id;
  });
  // Keyboard focus can remain on a later tile when the pointer moves back
  // towards the beginning of the grid. Resolve the choice after drawing it.
  if (!touch && (hovered || focused)) sel.set(ui, m.pad && focused ? focused : hovered || focused);
  const cur = sel.get(ui);
  if (cur && ITEMS[cur]) {
    const cost = priceFor(p, cur), active = isActiveItem(cur);
    const header = narrow ? ITEMS[cur].name : ITEMS[cur].name + '  ' + cost;
    const inset = !short && width >= 265 ? 44 : 3;
    const tx = left + inset, lineW = right - tx - 2;
    const y = detailY + (narrow ? 0 : short || dense ? 2 : 5), dy = narrow ? 8 : short || dense ? 9 : 11;
    ui.rect(left, detailY + (narrow ? 0 : 1), width, narrow ? 16 : tiny ? 18 : short || dense ? 27 : portrait ? 37 : 43, 'ink');
    if (inset > 3) icon(ui, cur, left + 5, y + 1, 32, 'shop:selected');
    text(ui, header, tx, y, { color: 'gold', id: 'shop:name' });
    const long = ITEMS[cur].text;
    const desc = long && textW(ui, long) <= lineW ? long : ITEM_TEXT[cur] || ITEMS[cur].short || '';
    text(ui, desc, tx, y + dy, { color: 'text', id: 'shop:desc' });
    const useGap = tiny ? textW(ui, header) + (narrow ? 4 : 8) : 0;
    text(ui, fitUse(ui, itemShopLines(cur, touch), lineW - useGap), tx + useGap, tiny ? y : y + 2 * dy, {
      color: active ? 'ally' : 'dim', id: 'shop:use',
    });
    if (touch && near) {
      const label = owned(cur) ? 'OWNED' : !fits(cur) ? 'BAG FULL' : cost > gold ? 'NEED ' + (cost - gold) : 'BUY ' + cost;
      const bw = portrait && !headerBuy ? width : 67, bx = portrait && !headerBuy ? left : closeX - bw - 3;
      const enabled = buyable(cur);
      if (ui.button('shop:buy', bx, buyY, bw, size, label,
        { style, disabled: !enabled, color: 'gold', font: portrait && !headerBuy ? 'title' : 'word' }) && enabled) act = act || { buy: cur };
      if (enabled) box(ui, bx, buyY, bw, size, 'gold');
    }
  }
  if (act && act.buy) pending.set(ui, { sig, draws: 0 });
  if (!near) {
    const ws = m.shop.waystone, farY = sellY + ((slotSize - 7) >> 1);
    let notice = width < 220 ? 'Buy at base or tower' : 'Buy at your fountain or an outer tower';
    if (ws === 'ready') {
      const bw = touch && portrait && !headerBuy ? width : 56;
      if (ui.button('shop:waystone', touch && portrait && !headerBuy ? left : closeX - bw - 3, buyY, bw, size, 'WAYSTONE')) act = act || { waystone: true };
      notice = width < 160 ? 'Open waystone (3 s)' : 'Open a waystone here (3 s)';
    } else if (ws === 'channel') notice = 'Waystone opens in ' + Math.ceil(m.shop.waystoneLeft || 0) + ' s';
    text(ui, notice, left + (width >> 1), farY, { color: ws ? 'gold' : 'enemy', align: 'center', id: 'shop:far' });
  } else {
    const total = 6 * (slotSize + 2) - 2;
    const sellX = portrait ? left + ((width - total) >> 1) : right - total;
    const hint = touch ? 'Tap item to sell' : full ? 'Bag full - click item to sell' : 'Click item to sell';
    const label = !portrait && textW(ui, hint) + 9 > sellX - left ? 'Sell' : hint;
    text(ui, label, portrait ? sellX : sellX - textW(ui, label) - 9, portrait ? sellY - (dense ? 9 : 11) : sellY + ((slotSize - 7) >> 1),
      { color: 'text', id: 'shop:sell-label' });
    for (let i = 0; i < 6; i++) {
      const it = bag[i], sx = sellX + i * (slotSize + 2);
      const id = 'shop:inv:' + (i + 1);
      if (slot(ui, sx, sellY, it?.id, { id, size: slotSize, disabled: !it, charges: it?.charges }) && it) act = act || { sell: i };
      if (ui.focus !== id && ui.hot !== id) box(ui, sx, sellY, slotSize, slotSize, it ? 'cursor' : 'mid');
    }
  }
  return act;
}

// The longest how-to-use line that fits whole in w UI px (the shortest, cut, only when none does).
function fitUse(ui, uses, w) {
  for (let i = 0; i < uses.length; i++) if (textW(ui, uses[i]) <= w) return uses[i];
  return fit(ui, uses[uses.length - 1], w);
}

export { textW };
