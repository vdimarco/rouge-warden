// Title screen (BIBLE 16 step 1; locked refs/ui-fx/title.webp), package G5. The world floats behind
// (GI's camera). "HOLLOW CROWN" in the 7 x 11 title font with the bevel outline, the broken brass
// ring sigil between the words, one riveted menu panel with an amber arrow cursor: Play, How to play,
// Settings. "Press any key" under the menu until the first key, click or tap (s.app.unlocked).
// On a narrow portrait screen the words stack, with the sigil between them.
// Actions: { go: 'side' }, { go: 'howto' }, { go: 'settings' }.
import { text, textW } from '../widgets.js';
import { drawRingSigil } from '../art.js';
import { TITLE_MENU, up } from '../text.js';
import { rowH, defaultFocus } from './common.js';

const W1 = 'HOLLOW', W2 = 'CROWN';

// The title with its sigil. -> bottom y
export function drawTitle(ui, L, y) {
  const f = ui.fonts.title, cx = L.safe.x + Math.floor(L.safe.w / 2);
  // the same track imgui label uses with a bevel: 2 x 3 rings minus the font's own spacing
  const pick = (scale) => {
    const track = 6 - scale * (f.spacing ?? 1);
    const a = f.measure(W1, scale, track).w, b = f.measure(W2, scale, track).w, r = Math.round(f.h * scale * 0.42);
    return { scale, a, b, r, gap: 2 * r + 8 * scale };
  };
  let o = pick(2), stacked = false;
  if (o.a + o.b + o.gap + 8 > L.safe.w) { stacked = true; if (Math.max(o.a, o.b) + 8 > L.safe.w) o = pick(1); }
  const h = f.h * o.scale;
  const sig = (sx, sy) => drawRingSigil((x, yy, w, hh, c) => ui.rect(x, yy, w, hh, c), sx, sy, o.r, { t: Math.max(2, Math.round(o.r / 3)) });
  if (!stacked) {
    const x0 = cx - Math.floor((o.a + o.b + o.gap) / 2);
    ui.label(W1, x0, y, { font: 'title', bevel: true, scale: o.scale, id: 'title:word1' });
    sig(x0 + o.a + Math.floor(o.gap / 2), y + Math.floor(h / 2));
    ui.label(W2, x0 + o.a + o.gap, y, { font: 'title', bevel: true, scale: o.scale, id: 'title:word2' });
    return y + h + 4;
  }
  ui.label(W1, cx, y, { font: 'title', bevel: true, scale: o.scale, align: 'center', id: 'title:word1' });
  sig(cx, y + h + 4 + o.r);
  ui.label(W2, cx, y + h + 8 + 2 * o.r, { font: 'title', bevel: true, scale: o.scale, align: 'center', id: 'title:word2' });
  return y + 2 * h + 12 + 2 * o.r;
}

export const screen = {
  id: 'title',
  draw(ui, L, s) {
    const top = L.safe.y + Math.max(6, Math.floor(L.safe.h * 0.08));
    const bottom = drawTitle(ui, L, top);
    const items = TITLE_MENU.map((m) => up(m[1]));
    const rh = rowH(L);
    const ms = ui.menuSize(items, { rowH: rh });
    // the menu sits in the lower middle, as in title.webp
    const my = Math.max(bottom + 8, L.safe.y + Math.floor(L.safe.h * 0.8) - Math.floor(ms.h / 2));
    const mx = L.safe.x + Math.floor((L.safe.w - ms.w) / 2);
    const y = Math.min(my, L.safe.y + L.safe.h - ms.h - 12);
    defaultFocus(ui, 'title:menu:0');
    const hit = ui.menu('title:menu', mx, y, items, { rowH: rh });
    if (!(s.app && s.app.unlocked)) {
      const blink = Math.floor((s.t || 0) * 2) % 2 === 0;
      if (blink || (s.app && s.app.reducedMotion)) text(ui, 'Press any key', L.safe.x + Math.floor(L.safe.w / 2), y + ms.h + 4, { align: 'center', outline: true, id: 'title:press' });
    }
    if (hit >= 0) return { go: TITLE_MENU[hit][0] === 'play' ? 'side' : TITLE_MENU[hit][0] };
    return null;
  },
};
export { textW };
