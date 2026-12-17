// How to play, package G5: short pages (text.js HOWTO) on the goal, mouse and keys, touch, gamepad
// and day and night, with PREV and NEXT buttons (DONE on the last page). Actions: { back: true }.
import { text } from '../widgets.js';
import { HOWTO } from '../text.js';
import { backButton, heading, textButton, textButtonW, defaultFocus, wrap, btnH } from './common.js';

export const screen = {
  id: 'howto',
  draw(ui, L, s) {
    const p = s.params || (s.params = {});
    p.page = Math.max(0, Math.min(HOWTO.length - 1, p.page | 0));
    if (backButton(ui, L, 'howto:back') || ui.back) return { back: true };
    const top = heading(ui, L, 'How to play', { id: 'howto:heading' }) + 4;
    // Lead with the relevant controls. All pages remain available.
    const index = L.name === 'desktop' ? p.page : ([0, 3, 1, 2][p.page] ?? p.page);
    const S = L.safe, page = HOWTO[index], bh = btnH(L);
    const w = Math.min(S.w - 8, 240), x = S.x + Math.floor((S.w - w) / 2);
    const h = Math.min(S.y + S.h - top - bh - 8, 120);
    ui.panel(x, top, w, h, { id: 'howto:panel' });
    text(ui, page.title, x + Math.floor(w / 2), top + 7, { align: 'center', color: 'gold', id: 'howto:title' });
    let y = top + 19;
    for (const line of page.lines) for (const l of wrap(ui, line, w - 14)) {
      if (y + 7 > top + h - 5) break;
      text(ui, l, x + 7, y, { id: 'howto:line:' + y }); y += 10;
    }
    const by = top + h + 4;
    defaultFocus(ui, 'howto:next');
    const last = p.page === HOWTO.length - 1, nextWord = last ? 'Done' : 'Next';
    const nw = textButtonW(ui, L, 'Next', { w: textButtonW(ui, L, 'Done') });
    let act = null;
    if (textButton(ui, L, 'howto:prev', x, by, 'Prev', { disabled: p.page === 0 })) p.page--;
    if (textButton(ui, L, 'howto:next', x + w - nw, by, nextWord, { w: nw })) { if (last) act = { back: true }; else p.page++; }
    ui.fonts.num.draw(ui.batch, `${p.page + 1}/${HOWTO.length}`, x + Math.floor(w / 2) - 6, by + Math.floor((bh - 5) / 2), 0xbdb6a8ff, {});
    return act;
  },
};
