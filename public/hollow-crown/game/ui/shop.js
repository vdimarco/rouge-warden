// Shop panel (BIBLE 13, 14), package G5; P5B (R5, M-ITEMS) grew it for 25 items.
// The faction's shop frame, two recommended rows from the hero's build line ("Core": the line's 5 core items not
// yet held; "Next": the extras and counters to the enemy), every other item in a grid, the item under the cursor
// described at the bottom, the six inventory slots (click to sell) and a close button. Desktop: one click buys.
// Touch (P6C, R5 playtest problem 5): a tap on a tile only selects it; BUY buys the selected item once. Owned items
// that do not stack (held, or a part of a held item) are greyed in every row and cannot be bought again
// (ownedNoStack); BUY then reads OWNED and is off.
// Desktop tiles show the item name under the icon. The next pick (the first item of Core, else of Next) has a
// gold frame and a "BUY NEXT" tag when the hero can pay for it.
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
import { slot, text, fit, coin, textW, box, N } from './widgets.js';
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

// Name lines for a desktop cell: the words of the name, at most 2 lines, each cut to the cell width.
function nameLines(ui, name, w) {
  const words = name.split(' ');
  if (words.length === 1) return [fit(ui, name, w)];
  const a = words.slice(0, -1).join(' '), b = words[words.length - 1];
  if (textW(ui, a) <= w) return [a, fit(ui, b, w)];
  return [fit(ui, words[0], w), fit(ui, words.slice(1).join(' '), w)];
}

export function drawShop(ui, L, m) {
  if (!m || !m.shop || m.shop.open === false) return null;
  const p = m.player || {}, gold = p.gold | 0, near = m.shop.near !== false;
  const touch = L.name !== 'desktop';
  const S = Math.max(18, touch ? L.uiLen(44) : 18);
  let cellW = touch ? S + 6 : CELL_DESK;
  let cellH = touch ? S + 8 : S + 23; // touch: icon and cost; desktop: icon, 2 name lines, cost
  const { core, next } = shopRows(m);
  const inRow = new Set([...core, ...next]);
  const ids = (m.shop.items || ITEM_IDS).filter((id) => ITEMS[id] && !inRow.has(id));
  // layout: the two recommended rows side by side when they fit, else one under the other
  const w0 = touch ? Math.min(L.safe.w - 4, 420) : Math.min(L.safe.w - 4, 9 * CELL_DESK + 14);
  let cols = Math.max(1, Math.floor((w0 - 14) / cellW));
  const sideBySide = core.length + next.length + 1 <= cols;
  const recRows = sideBySide ? 1 : (core.length ? 1 : 0) + (next.length ? 1 : 0);
  const gridRows = Math.ceil(ids.length / cols);
  const cb0 = Math.max(11, L.uiLen(44) > 18 ? L.uiLen(44) : 11);
  const need = 18 + Math.max(1, recRows) * (9 + cellH) + gridRows * cellH + 24 + 9 + 9 + Math.max(S, cb0) + 8; // + 9: the how-to-use line
  // A portrait shop needs the full bottom row for the six Sell buttons.
  // On short displays pack the recommended picks first, then the rest of
  // the catalogue, and place the item details beside the inventory.
  const sellW = 6 * (S + 2) - 2;
  const headerButtons = w0 < sellW + cb0 + textW(ui, 'OWNED') + 30 || need > L.safe.h - 4;
  const top = headerButtons ? cb0 + 7 : 18;
  const compact = need + top - 18 > L.safe.h - 4;
  let height = need + top - 18;
  if (compact) {
    cellH = S + 8;
    cols = Math.max(1, Math.floor((w0 - 12) / (S + 2)));
    cellW = Math.floor((w0 - 12) / cols);
    height = top + Math.ceil((ids.length + inRow.size) / cols) * cellH + S + 47;
  }
  const r = shopRect(L, height);
  ui.panel(r.x, r.y, r.w, r.h, { style: styleOf(factionOf(m)), strip: true, id: 'shop' });
  let act = null;
  text(ui, 'Shop', r.x + 7, r.y + 7, { color: 'gold', id: 'shop:title' });
  const goldX = headerButtons ? r.x + 37 : r.x + r.w - 50;
  coin(ui, goldX, r.y + 8);
  text(ui, String(gold), goldX + 7, r.y + 7, { color: 'gold', id: 'shop:gold' });
  const cb = cb0;
  const buttonY = headerButtons ? r.y + 4 : r.y + r.h - 6 - cb;
  if (ui.button('shop:close', r.x + r.w - 6 - cb, buttonY, cb, cb, 'X')) act = { close: true };
  if (ui.back) act = { close: true };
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
  if (touch && !(sel.get(ui) && ITEMS[sel.get(ui)])) sel.set(ui, pick || ITEM_IDS[0]);
  if (!touch && !(sel.get(ui) && ITEMS[sel.get(ui)]) && pick) sel.set(ui, pick);
  const cell = (id, cx, cy, sid) => {
    const chosen = touch && sel.get(ui) === id;
    const ox = touch ? cx : cx + Math.floor((cellW - S) / 2);
    const mine = owned(id);
    // desktop: an owned tile is off; touch: it can still be selected to read it, BUY stays off
    if (slot(ui, ox, cy, id, { id: sid, size: S, ready: buyable(id), disabled: mine && !touch, focus: chosen || (id === pick && gold >= priceFor(p, id)) })) {
      if (!touch && buyable(id)) act = act || { buy: id };
      sel.set(ui, id);
    }
    if (mine) ui.rect(cx + (touch ? 0 : Math.floor((cellW - S) / 2)) + 1, cy + S - 3, S - 2, 2, N.mid);
    if (!touch && (ui.hot === sid || ui.focus === sid)) sel.set(ui, id);
    let y = cy + S + 1;
    if (!touch && !compact) {
      for (const line of nameLines(ui, ITEMS[id].name, cellW - 2)) {
        text(ui, line, cx + Math.floor((cellW - textW(ui, line)) / 2), y, { color: id === pick ? 'gold' : 'text', id: sid + ':name' });
        y += 8;
      }
      if (!ITEMS[id].name.includes(' ')) y += 8;
    }
    const t = mine ? '-' : String(priceFor(p, id) < ITEMS[id].cost ? priceFor(p, id) : ITEMS[id].cost), f = ui.fonts.num;
    f.draw(ui.batch, t, (touch ? cx : cx) + Math.floor(((touch ? S : cellW) - f.measure(t).w) / 2), y, !mine && gold >= priceFor(p, id) ? 0xffd27aff : 0x8a8478ff, {});
  };
  let y = r.y + top;
  const rowAt = (list, x0, yy, prefix) => list.forEach((id, i) => cell(id, x0 + i * cellW, yy, prefix + id));
  if (compact) {
    const all = [...core, ...next, ...ids];
    all.forEach((id, i) => cell(id, r.x + 7 + (i % cols) * cellW, y + Math.floor(i / cols) * cellH, (inRow.has(id) ? 'shop:rec:' : 'shop:item:') + id));
    y += Math.ceil(all.length / cols) * cellH;
  } else if (sideBySide) {
    const xNext = r.x + 7 + (core.length + (core.length ? 1 : 0)) * cellW;
    if (core.length) text(ui, 'Core', r.x + 7, y, { color: 'dim', id: 'shop:rec-label' });
    if (next.length) text(ui, 'Next', xNext, y, { color: 'dim', id: 'shop:next-label' });
    y += 9;
    rowAt(core, r.x + 7, y, 'shop:rec:');
    rowAt(next, xNext, y, 'shop:rec:');
    y += cellH;
  } else {
    if (core.length) { text(ui, 'Core', r.x + 7, y, { color: 'dim', id: 'shop:rec-label' }); y += 9; rowAt(core, r.x + 7, y, 'shop:rec:'); y += cellH; }
    if (next.length) { text(ui, 'Next', r.x + 7, y, { color: 'dim', id: 'shop:next-label' }); y += 9; rowAt(next, r.x + 7, y, 'shop:rec:'); y += cellH; }
  }
  if (!headerButtons && pick && buyable(pick)) text(ui, 'Buy next', r.x + 40, r.y + 7, { color: 'ally', id: 'shop:pick' });
  if (!compact) {
    y += 2;
    ids.forEach((id, i) => cell(id, r.x + 7 + (i % cols) * cellW, y + Math.floor(i / cols) * cellH, 'shop:item:' + id));
    y += gridRows * cellH + 4;
  }
  // Detail line
  const cur = sel.get(ui);
  const split = compact && near && y + 26 > r.y + r.h - S - 16;
  const sellX = split ? r.x + r.w - 7 - sellW : r.x + 7;
  const lineW = r.w - 14 - (split ? sellW + 4 : headerButtons ? 0 : cb + 4);
  let buyW = 0;
  if (cur && ITEMS[cur] && touch && near) {
    // BUY for the selected item, as tall as the close button (44 css px on touch)
    // P6C: BUY buys the selected item once: an owned item that does not stack shows OWNED and is off
    const label = owned(cur) ? 'OWNED' : !fits(cur) ? 'FULL' : 'BUY';
    const bw = Math.max(cb, textW(ui, 'OWNED') + 10), bx = r.x + r.w - 6 - cb - 4 - bw;
    buyW = bw + 4;
    if (ui.button('shop:buy', bx, buttonY, bw, cb, label, { disabled: !buyable(cur) }) && buyable(cur)) act = act || { buy: cur };
  }
  let useLine = null; // the how-to-use line when it goes beside the Sell label (a short panel)
  if (cur && ITEMS[cur]) {
    // ITEMS (R7): the how-to-use line ("Active: press its slot key to drink", "Passive: always on") always shows:
    // under the effect when there is room above the sell row (or the far-from-shop line), else after the effect
    // when both fit on one line, else beside the Sell label (else under the effect, left of BUY). It says Active or Passive itself, so the ACTIVE or
    // PASSIVE tag on the name line shows only when the name and price fit beside it (no price cut to '.').
    const active = isActiveItem(cur), tag = active ? 'ACTIVE' : 'PASSIVE', tw = textW(ui, tag);
    const head = ITEMS[cur].name + '  ' + priceFor(p, cur), showTag = textW(ui, head) + tw + 6 <= lineW;
    text(ui, fit(ui, head, showTag ? lineW - tw - 6 : lineW), r.x + 7, y, { id: 'shop:name' });
    if (showTag) text(ui, tag, r.x + 7 + lineW - tw, y, { color: active ? 'gold' : 'dim', id: 'shop:kind' });
    const desc = fit(ui, ITEM_TEXT[cur] || ITEMS[cur].short || '', lineW), uses = itemShopLines(cur, touch);
    const use = uses[0];
    text(ui, desc, r.x + 7, y + 9, { color: 'dim', id: 'shop:desc' });
    const color = active ? 'gold' : 'dim';
    const room = near ? r.y + r.h - 6 - S - 9 - 2 : r.y + r.h - 12 - 2;
    const dw = textW(ui, desc) + 10;
    if (split || y + 18 + 8 <= room) text(ui, fitUse(ui, uses, lineW), r.x + 7, y + 18, { color, id: 'shop:use' });
    else if (dw + textW(ui, use) <= lineW) text(ui, use, r.x + 7 + dw, y + 9, { color, id: 'shop:use' });
    else if (near && r.y + r.h - 6 - S > y + 18) useLine = { uses, color };
    // a very short panel has no sell row: the line goes under the effect, left of BUY and X
    else if (near) text(ui, fitUse(ui, uses, lineW - buyW), r.x + 7, y + 18, { color, id: 'shop:use' });
  }
  if (act && act.buy) pending.set(ui, { sig, draws: 0 });
  if (!near) {
    const ws = m.shop.waystone;
    if (ws === 'ready') {
      const bw = Math.max(cb, textW(ui, 'WAYSTONE') + 10), bx = r.x + r.w - 6 - cb - 4 - bw;
      if (ui.button('shop:waystone', bx, buttonY, bw, cb, 'WAYSTONE')) act = act || { waystone: true };
      text(ui, fit(ui, 'Open a waystone here (3 s)', bx - r.x - 10), r.x + 7, r.y + r.h - 12, { color: 'gold', id: 'shop:far' });
    } else if (ws === 'channel') {
      text(ui, fit(ui, 'Waystone opens in ' + Math.ceil(m.shop.waystoneLeft || 0) + ' s', lineW), r.x + 7, r.y + r.h - 12, { color: 'gold', id: 'shop:far' });
    } else text(ui, fit(ui, 'Buy at your fountain or an outer tower', lineW), r.x + 7, r.y + r.h - 12, { color: 'enemy', id: 'shop:far' });
  } else {
    // Inventory row: click to sell
    const items = p.items || [];
    const iy = r.y + r.h - 6 - S;
    if (split || iy > y + 18) {
      text(ui, !touch && full ? 'Bag full - sell' : 'Sell', sellX, iy - 9, { color: 'dim', id: 'shop:sell-label' });
      if (useLine) { const ux = textW(ui, 'Sell') + 12; text(ui, fitUse(ui, useLine.uses, lineW - ux), r.x + 7 + ux, iy - 9, { color: useLine.color, id: 'shop:use' }); }
      for (let i = 0; i < 6; i++) {
        const it = items[i], sx = sellX + i * (S + 2);
        if (slot(ui, sx, iy, it ? it.id : null, { id: 'shop:inv:' + (i + 1), size: S, disabled: !it }) && it) act = act || { sell: i }; // P6C: the bag index rules.onSell reads (was i + 1: it sold the item to the right)
      }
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
