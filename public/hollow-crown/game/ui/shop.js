// Shop panel (BIBLE 13, 14), package G5. The faction's shop frame, a "Recommended" row from the
// hero's build, all twelve items in a grid with their cost, the item under the cursor described at
// the bottom, the six inventory slots (click to sell) and a close button. One click buys.
//   drawShop(ui, L, m) -> { buy: itemId } | { sell: slot } | { close: true } | null
// m.shop = { open, near (within 14 tiles of the own fountain), items (ids for sale, default all) }.
// Buying away from the fountain is refused here with a line of text; the rules check again.
import { ITEM_IDS, ITEMS, BUILDS } from '../content/items.js';
import { slot, text, fit, coin, textW } from './widgets.js';
import { styleOf, ITEM_TEXT } from './text.js';
import { factionOf } from './hud.js';

const sel = new WeakMap(); // last item shown in the detail line, per UI

export function shopRect(L) {
  const s = L.safe, w = Math.min(s.w - 4, 236), h = Math.min(s.h - 4, 176);
  return { x: s.x + Math.floor((s.w - w) / 2), y: s.y + Math.floor((s.h - h) / 2), w, h };
}

// A hero's recommended row: the build items in order, each once, without the ones in owned.
export function recommended(hero, owned = new Set()) {
  return [...new Set(BUILDS[hero] || [])].filter((id) => ITEMS[id] && !owned.has(id));
}

export function drawShop(ui, L, m) {
  if (!m || !m.shop || m.shop.open === false) return null;
  const p = m.player || {}, r = shopRect(L), gold = p.gold | 0, near = m.shop.near !== false;
  const touchSize = L.name !== 'desktop' ? L.uiLen(44) : 18;
  const S = Math.max(18, touchSize);
  ui.panel(r.x, r.y, r.w, r.h, { style: styleOf(factionOf(m)), strip: true, id: 'shop' });
  let act = null;
  text(ui, 'Shop', r.x + 7, r.y + 7, { color: 'gold', id: 'shop:title' });
  coin(ui, r.x + r.w - 50, r.y + 8);
  text(ui, String(gold), r.x + r.w - 43, r.y + 7, { color: 'gold', id: 'shop:gold' });
  const cb = Math.max(11, L.uiLen(44) > 18 ? L.uiLen(44) : 11);
  if (ui.button('shop:close', r.x + r.w - 6 - cb + (cb > 11 ? 0 : 0), r.y + r.h - 6 - cb, cb, cb, 'X')) act = { close: true };
  if (ui.back) act = { close: true };
  // Recommended row (R4 P4E carry-over): each build item once, none the hero already holds. The grid
  // below lists only the other items, so no item shows twice in the shop.
  const owned = new Set((p.items || []).filter(Boolean).map((i) => i.id));
  const build = recommended(p.hero, owned);
  const touch = L.name !== 'desktop';
  let y = r.y + 18;
  text(ui, 'Recommended', r.x + 7, y, { color: 'dim', id: 'shop:rec-label' });
  y += 9;
  const cellW = S + 6;
  const buyable = (id) => near && gold >= ITEMS[id].cost;
  // Touch (R4 P4E carry-over): a tap selects, so the name and effect show without hover. BUY, or a
  // second tap on the same item, buys. The first recommended item is selected when the shop opens.
  if (touch && !(sel.get(ui) && ITEMS[sel.get(ui)])) sel.set(ui, build[0] || ITEM_IDS[0]);
  const cell = (id, cx, cy, sid) => {
    const chosen = touch && sel.get(ui) === id;
    if (slot(ui, cx, cy, id, { id: sid, size: S, ready: buyable(id), focus: chosen })) {
      if (!touch || chosen) act = act || { buy: id };
      sel.set(ui, id);
    }
    if (!touch && (ui.hot === sid || ui.focus === sid)) sel.set(ui, id);
    const t = String(ITEMS[id].cost), f = ui.fonts.num;
    f.draw(ui.batch, t, cx + Math.floor((S - f.measure(t).w) / 2), cy + S + 1, gold >= ITEMS[id].cost ? 0xffd27aff : 0xbdb6a8ff, {});
  };
  build.forEach((id, i) => cell(id, r.x + 7 + i * cellW, y, 'shop:rec:' + id));
  y += S + 8;
  // All items
  const inRow = new Set(build);
  const ids = (m.shop.items || ITEM_IDS).filter((id) => ITEMS[id] && !inRow.has(id));
  const cols = Math.max(1, Math.min(6, Math.floor((r.w - 14) / cellW)));
  ids.forEach((id, i) => cell(id, r.x + 7 + (i % cols) * cellW, y + Math.floor(i / cols) * (S + 8), 'shop:item:' + id));
  y += Math.ceil(ids.length / cols) * (S + 8);
  // Detail line
  const cur = sel.get(ui);
  const lineW = r.w - 14 - cb - 4;
  let buyW = 0;
  if (cur && ITEMS[cur] && touch && near) {
    // BUY for the selected item, as tall as the close button (44 css px on touch)
    const bw = Math.max(cb, textW(ui, 'BUY') + 10), bx = r.x + r.w - 6 - cb - 4 - bw;
    buyW = bw + 4;
    if (ui.button('shop:buy', bx, r.y + r.h - 6 - cb, bw, cb, 'BUY', { disabled: !buyable(cur) })) act = act || { buy: cur };
  }
  if (cur && ITEMS[cur]) {
    text(ui, fit(ui, ITEMS[cur].name, lineW), r.x + 7, y, { id: 'shop:name' });
    text(ui, fit(ui, ITEM_TEXT[cur] || '', lineW), r.x + 7, y + 9, { color: 'dim', id: 'shop:desc' });
  }
  if (!near) text(ui, fit(ui, 'Go to your fountain to buy', lineW), r.x + 7, r.y + r.h - 12, { color: 'enemy', id: 'shop:far' });
  else {
    // Inventory row: click to sell
    const items = p.items || [];
    const iy = r.y + r.h - 6 - S;
    if (iy > y + 18) {
      text(ui, 'Sell', r.x + 7, iy - 9, { color: 'dim', id: 'shop:sell-label' });
      for (let i = 0; i < 6; i++) {
        const it = items[i], sx = r.x + 7 + i * (S + 2);
        if (sx + S > r.x + r.w - 8 - cb - buyW) break;
        if (slot(ui, sx, iy, it ? it.id : null, { id: 'shop:inv:' + (i + 1), size: S, disabled: !it }) && it) act = act || { sell: i + 1 };
      }
    }
  }
  return act;
}

export { textW };
