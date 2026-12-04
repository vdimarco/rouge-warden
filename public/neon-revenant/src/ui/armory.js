// ui/armory.js: lane ITEMS2. The ARMORY tab of the codex (pause menu): every item, listed by type, with the
// preview card and its live demonstration for the one chosen. Items never met are dimmed but can be looked at.
//
// It is a page of its own (a DOM canvas over the whole view) so it reads on a portrait phone too. Mouse: hover
// or click an item. Keys: all four arrows choose (past the first or last item LEFT / RIGHT change the codex tab),
// PAUSE back. Touch: tap.
//
//   const armory = createArmory({ font, found(id), carried(slot) -> id, onCodex(), onBack(), paint(model, k) })
//   armory.show(true | false)  armory.key('u' | 'd')  armory.frame(demo)  armory.layout() (tests)

import { ITEM_INFO } from '../game/items.js';
import { ICON } from './icons.js';
import { createSurface, fill, frame, text, textWidth, bitmap, icon } from './raster.js';
import { armoryIds, typeOf, nameOf } from './iteminfo.js';
import { CARD, paintCard } from './card.js';

const BOX = 19;

export function createArmory(deps) {
  const ids = armoryIds();
  const types = [];
  for (const id of ids) { const t = typeOf(id); let row = types.find((r) => r.t === t); if (!row) types.push(row = { t, ids: [] }); row.ids.push(id); }
  let el = null, surface = null, cardSurf = null, sel = 0, shown = false, scale = 1, dirty = true, L = null, W = 0, H = 0;

  function build() {
    el = document.createElement('canvas');
    el.id = 'pv-armory';
    el.dataset.armory = '1';
    el.style.cssText = 'position:fixed;left:0;top:0;z-index:12;display:none;image-rendering:pixelated;touch-action:none;background:#05070d';
    document.body.appendChild(el);
    const at = (e) => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale]; };
    const hit = (x, y) => { if (!L) return null; for (const c of L.cells) if (x >= c.x && y >= c.y && x < c.x + c.w && y < c.y + c.h) return c; return null; };
    el.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const c = hit(...at(e)); if (c && c.id) select(ids.indexOf(c.id)); });
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      const c = hit(...at(e));
      if (!c) return;
      if (c.id) select(ids.indexOf(c.id)); else if (c.act === 'back') deps.onBack(); else deps.onCodex();
    });
    // The game binds the mouse buttons to attacks, and an attack confirms a menu: keep clicks on this page here.
    // Merge: the release is let through: this page can open under a button pressed on the codex's ARMORY tab, and
    // a swallowed release would leave MELEE held.
    for (const n of ['mousedown', 'click', 'contextmenu']) el.addEventListener(n, (e) => { e.stopPropagation(); e.preventDefault(); });
  }

  function select(i) { const n = ids.length; const v = ((i % n) + n) % n; if (v !== sel) { sel = v; dirty = true; } }

  /** Where everything goes, in page pixels (CSS px / scale). */
  function layout() {
    const vw = window.innerWidth, vh = window.innerHeight, portrait = vh > vw;
    scale = vw >= 1400 && vh >= 640 ? 2 : 1;
    if (portrait) scale = Math.min(1.25, vw / 390);
    W = Math.floor(vw / scale); H = Math.floor(vh / scale);
    const cells = [];
    const card = CARD.tall;
    let listW = portrait ? W : W - card.w - 20;
    const cols = 2, colW = Math.floor((listW - 8) / cols), per = Math.ceil(types.length / cols);
    const top = 30, room = (portrait ? H - card.h - 8 : H) - top - 4;
    const rowH = Math.max(13, Math.min(portrait ? 22 : 26, Math.floor(room / per)));
    const box = Math.min(BOX, rowH - 1);
    const rows = [];
    for (let i = 0; i < types.length; i++) {
      const c = Math.floor(i / per), r = i - c * per, x = 4 + c * colW, y = top + r * rowH;
      const lx = x + 62;
      rows.push({ t: types[i].t, x, y: y + ((rowH - 7) >> 1) });
      const gap = Math.min(box + 1, Math.floor((colW - 62) / Math.max(4, types[i].ids.length)));
      types[i].ids.forEach((id, k) => cells.push({ id, x: lx + k * gap, y, w: Math.min(gap, box + 1), h: rowH }));
    }
    cells.push({ act: 'codex', x: W - 112, y: 2, w: 54, h: 24 }, { act: 'back', x: W - 54, y: 2, w: 52, h: 24 });
    const cx = portrait ? (W - card.w) >> 1 : W - card.w - 10;
    const cy = portrait ? Math.min(H - card.h - 4, top + per * rowH + 6) : Math.max(top, Math.min(H - card.h - 4, (H - card.h) >> 1));
    L = { cells, rows, box, rowH, cx, cy, portrait };
    el.width = W; el.height = H;
    el.style.width = W * scale + 'px'; el.style.height = H * scale + 'px';
    surface = createSurface(W, H);
    cardSurf = createSurface(card.w, card.h);
    dirty = true;
  }

  function paintPage() {
    const s = surface, font = deps.font;
    fill(s, 0, 0, W, H, 0x070a12);
    text(s, 'ARMORY', 6, 6, 0xffb45a, 1);
    let n = 0; for (const id of ids) if (deps.found(id)) n++;
    text(s, n + '/' + ids.length + ' FOUND', 6, 17, 0x8a97a8);
    for (const c of L.cells) {
      if (c.act) {
        fill(s, c.x, c.y, c.w, c.h, 0x151d2c); frame(s, c.x, c.y, c.w, c.h, 0x4a5868);
        const t = c.act === 'back' ? 'BACK' : 'CODEX';
        text(s, t, c.x + ((c.w - textWidth(t)) >> 1), c.y + 9, 0xf4f7fa);
        continue;
      }
      const on = ids[sel] === c.id, have = deps.found(c.id), t = typeOf(c.id), b = L.box;
      const by = c.y + ((L.rowH - b) >> 1);
      fill(s, c.x, by, b, b, on ? 0x2a3a58 : 0x111827);
      frame(s, c.x, by, b, b, on ? 0xffd75a : have ? t.rgb : 0x2a3a52, on ? 1 : have ? 0.75 : 1);
      const ic = ICON[ITEM_INFO[c.id].icon], iw = font.icons[ic * 4 + 2], ih = font.icons[ic * 4 + 3];
      if (b >= 14) icon(s, font, ic, c.x + ((b - Math.min(iw, b)) >> 1), by + ((b - Math.min(ih, b)) >> 1), 1, have ? 1 : 0.62);
    }
    for (const r of L.rows) { bitmap(s, r.t.glyph, r.x, r.y, r.t.rgb); text(s, r.t.word.slice(0, 8), r.x + 11, r.y, r.t.rgb); }
  }

  return {
    ids,
    get shown() { return shown; },
    get selected() { return ids[sel]; },
    select(id) { const i = ids.indexOf(id); if (i >= 0) select(i); },
    show(on) {
      if (on === shown) { if (on && (Math.floor(window.innerWidth / scale) !== W || Math.floor(window.innerHeight / scale) !== H)) layout(); return; }
      shown = on;
      if (on) { if (!el) build(); el.style.display = 'block'; layout(); }
      else if (el) el.style.display = 'none';
    },
    /** An arrow: LEFT / RIGHT step through the items, UP / DOWN go a type row. False: past an end (the codex tab changes). */
    key(dir) {
      if (dir === 'l' || dir === 'r') {
        if (dir === 'l' ? sel === 0 : sel === ids.length - 1) return false;
        select(sel + (dir === 'l' ? -1 : 1));
        return true;
      }
      const r = types.findIndex((row) => row.ids.includes(ids[sel])), k = types[r].ids.indexOf(ids[sel]);
      const to = types[(r + (dir === 'u' ? types.length - 1 : 1)) % types.length];
      select(ids.indexOf(to.ids[Math.min(k, to.ids.length - 1)]));
      return true;
    },
    /** One frame: the page when something changed, the chosen item's card every time (its demo moves). */
    frame(demo) {
      if (!shown) return;
      const ctx = el.getContext('2d');
      if (dirty) { paintPage(); }
      const id = ids[sel], slot = ITEM_INFO[id].slot, held = deps.carried(slot);
      demo.set(id);
      paintCard(cardSurf, { id, layout: 'tall', vs: held ? [held] : [], keys: ['E'], mode: 'armory', found: deps.found(id), touch: false }, { font: deps.font, demo });
      if (dirty) { ctx.putImageData(new ImageData(surface.data, W, H), 0, 0); dirty = false; }
      ctx.putImageData(new ImageData(cardSurf.data, cardSurf.w, cardSurf.h), L.cx, L.cy);
    },
    refresh() { dirty = true; },
    /** Rectangles in CSS px (tests). */
    layout() {
      if (!shown || !L) return null;
      const css = (r) => ({ x: r.x * scale, y: r.y * scale, w: r.w * scale, h: r.h * scale });
      return { selected: ids[sel], scale, card: css({ x: L.cx, y: L.cy, w: CARD.tall.w, h: CARD.tall.h }), items: L.cells.filter((c) => c.id).map((c) => ({ id: c.id, found: deps.found(c.id), type: typeOf(c.id).word, name: nameOf(c.id), ...css(c) })), back: css(L.cells.find((c) => c.act === 'back')), codex: css(L.cells.find((c) => c.act === 'codex')) };
    },
  };
}
