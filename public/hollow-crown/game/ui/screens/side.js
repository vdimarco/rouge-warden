// Choose a side (BIBLE 16 step 2), package G5: two big panels, Emberhold (warm, left) and Veilwood
// (cool, right), each with its sigil and one line of story. Default focus: Emberhold. On a portrait
// phone the panels stack. Actions: { go: 'pick', params: { side } }, { back: true }.
import { text, sigil } from '../widgets.js';
import { FACTIONS } from '../text.js';
import { backButton, heading, defaultFocus, wrap } from './common.js';

const SIDES = ['emberhold', 'veilwood'];

export const screen = {
  id: 'side',
  draw(ui, L, s) {
    if (backButton(ui, L, 'side:back') || ui.back) return { back: true };
    const top = heading(ui, L, 'Choose a side', { id: 'side:heading' }) + 4;
    const S = L.safe, gap = 6, portrait = S.h > S.w;
    const avail = { x: S.x + 4, y: top, w: S.w - 8, h: S.y + S.h - 4 - top };
    const pw = portrait ? avail.w : Math.floor((avail.w - gap) / 2), ph = portrait ? Math.floor((avail.h - gap) / 2) : avail.h;
    defaultFocus(ui, 'side:' + ((s.params && s.params.side) || 'emberhold'));
    let act = null;
    SIDES.forEach((id, i) => {
      const f = FACTIONS[id];
      const x = portrait ? avail.x : avail.x + i * (pw + gap), y = portrait ? avail.y + i * (ph + gap) : avail.y;
      if (ui.button('side:' + id, x, y, pw, ph, null, { style: f.style })) act = { go: 'pick', params: { side: id } };
      const on = ui.focus === 'side:' + id;
      ui.panel(x, y, pw, ph, { style: f.style, strip: true, focus: on });
      const r = Math.max(6, Math.min(18, Math.floor(Math.min(pw, ph) / 6)));
      const cy = y + 8 + r + 2;
      sigil(ui, id, x + Math.floor(pw / 2), cy, r);
      const ty = cy + r + 8;
      ui.label(f.name.toUpperCase(), x + Math.floor(pw / 2), ty, { font: 'title', bevel: true, align: 'center', id: 'side:name:' + id });
      let ly = ty + 18;
      for (const line of f.line) for (const l of wrap(ui, line, pw - 12)) {
        if (ly + 7 > y + ph - 6) break;
        text(ui, l, x + Math.floor(pw / 2), ly, { align: 'center', color: on ? 'text' : 'dim', id: 'side:line:' + id + ':' + ly });
        ly += 9;
      }
    });
    return act;
  },
};
