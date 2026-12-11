// Choose a hero (BIBLE 16 step 3), package G5. Six heroes, own faction first, as head cards (GI may
// draw the lit models on plinths behind them). The info panel shows the role, a one-line pitch, the
// four abilities with short text and a difficulty tag. Then the bot difficulty (Easy, Normal, Hard),
// team size (5v5 default, 3v3 for slow machines) and READY.
// Enter or a click on a card picks the hero and moves focus to READY.
// Actions: { start: { side, hero, difficulty, size } }, { back: true }.
// The choices live on s.params (hero, difficulty, size), so "Change hero" returns to them.
import { HERO_IDS, HEROES } from '../../content/heroes.js';
import { text, icon, fit, box } from '../widgets.js';
import { abilityName, abilityLine, ROLE_NAME, DIFFICULTY, FACTIONS, styleOf, up } from '../text.js';
import { backButton, heading, btnH, isTouch, defaultFocus, wrap } from './common.js';

export function heroOrder(side) {
  const own = HERO_IDS.filter((h) => HEROES[h].faction === side);
  return [...own, ...HERO_IDS.filter((h) => HEROES[h].faction !== side)];
}

export const screen = {
  id: 'pick',
  draw(ui, L, s) {
    const p = s.params || (s.params = {});
    const side = p.side || 'emberhold';
    const order = heroOrder(side);
    if (!p.hero) p.hero = order[0];
    if (!p.difficulty) p.difficulty = 'normal';
    if (!p.size) p.size = 5;
    if (backButton(ui, L, 'pick:back') || ui.back) return { back: true };
    const top = heading(ui, L, 'Choose a hero', { id: 'pick:heading' }) + 2;
    const S = L.safe, portrait = S.h > S.w, bh = btnH(L);
    defaultFocus(ui, 'pick:hero:' + order.indexOf(p.hero));
    let act = null;
    // Cards: one row of six, or two rows of three on a portrait phone.
    const cols = portrait ? 3 : 6, gap = 3;
    const cw = Math.min(64, Math.floor((S.w - 8 - (cols - 1) * gap) / cols));
    const big = cw >= 40 && !(!portrait && S.h < 200);
    const ch = (big ? 32 : 16) + 18;
    const gx = S.x + Math.floor((S.w - (cols * cw + (cols - 1) * gap)) / 2);
    order.forEach((h, i) => {
      const x = gx + (i % cols) * (cw + gap), y = top + Math.floor(i / cols) * (ch + gap);
      const id = 'pick:hero:' + i, H = HEROES[h];
      if (ui.button(id, x, y, cw, ch, null, { style: styleOf(H.faction) })) { p.hero = h; ui.setFocus('pick:ready'); }
      const on = p.hero === h;
      ui.panel(x, y, cw, ch, { style: styleOf(H.faction), strip: on, focus: ui.focus === id });
      const is = big ? 32 : 16;
      icon(ui, (big ? 'portrait:' : 'head:') + h, x + Math.floor((cw - is) / 2), y + 4, is, 'pick:head:' + h); // one art px per UI px
      text(ui, fit(ui, H.name.split(' ')[0], cw - 6), x + Math.floor(cw / 2), y + ch - 11, { align: 'center', color: on ? 'gold' : 'dim', id: 'pick:name:' + h });
      if (on) box(ui, x - 1, y - 1, cw + 2, ch + 2, 'gold');
    });
    const cardsBottom = top + Math.ceil(order.length / cols) * (ch + gap);
    // Controls column (right) or rows (portrait bottom).
    const H = HEROES[p.hero];
    const ctlW = portrait ? S.w - 8 : Math.min(120, Math.floor(S.w * 0.32));
    const dw = Math.floor((ctlW - 4) / 3), sw = Math.floor((ctlW - 2) / 2);
    const ctlH = 3 * bh + 2 * 4 + 18;
    const cx = portrait ? S.x + 4 : S.x + S.w - 4 - ctlW;
    const cy = portrait ? S.y + S.h - 4 - ctlH : cardsBottom + 2;
    text(ui, 'Bots', cx, cy, { color: 'dim', id: 'pick:bots' });
    DIFFICULTY.forEach((d, i) => {
      const id = 'pick:diff:' + d, on = p.difficulty === d;
      if (ui.button(id, cx + i * (dw + 2), cy + 9, dw, bh, up(d), { color: on ? 'gold' : 'dim' })) p.difficulty = d;
      if (on) box(ui, cx + i * (dw + 2), cy + 9, dw, bh, 'gold');
    });
    [5, 3].forEach((n, i) => {
      const id = 'pick:size:' + n, on = p.size === n, y = cy + 9 + bh + 4;
      if (ui.button(id, cx + i * (sw + 2), y, sw, bh, `${n}V${n}`, { color: on ? 'gold' : 'dim' })) p.size = n;
      if (on) box(ui, cx + i * (sw + 2), y, sw, bh, 'gold');
    });
    const ry = cy + 9 + 2 * (bh + 4);
    if (ui.button('pick:ready', cx, ry, ctlW, bh, 'READY', { style: styleOf(side) })) act = { start: { side, hero: p.hero, difficulty: p.difficulty, size: p.size } };
    // Info panel
    const ix = S.x + 4, iy = cardsBottom + 2;
    const iw = portrait ? S.w - 8 : cx - 4 - ix, ih = (portrait ? cy - 4 : S.y + S.h - 4) - iy;
    if (ih > 24) {
      ui.panel(ix, iy, iw, ih, { style: styleOf(H.faction), id: 'pick:info' });
      let y = iy + 6;
      text(ui, fit(ui, H.name, iw - 12), ix + 6, y, { color: 'gold', id: 'pick:info:name' });
      y += 9;
      const tag = `${ROLE_NAME[H.role] || H.role} - ${H.difficulty || 'normal'}`;
      text(ui, fit(ui, tag, iw - 12), ix + 6, y, { color: FACTIONS[H.faction].color, id: 'pick:info:role' });
      y += 10;
      for (const l of wrap(ui, H.pitch || '', iw - 12).slice(0, ih < 140 ? 1 : 2)) {
        if (y + 7 > iy + ih - 4) break;
        text(ui, l, ix + 6, y, { color: 'dim', id: 'pick:info:pitch:' + y }); y += 9;
      }
      y += 2;
      for (const key of ['Q', 'W', 'E', 'R']) {
        const aid = H.slots[key];
        if (y + 16 > iy + ih - 3) break;
        ui.rect(ix + 5, y, 18, 18, 'ink');
        icon(ui, aid, ix + 6, y + 1, 16, 'pick:ab:' + key);
        text(ui, fit(ui, key + ' ' + abilityName(aid), iw - 34), ix + 27, y + 1, { id: 'pick:ab:name:' + key });
        text(ui, fit(ui, abilityLine(aid), iw - 34), ix + 27, y + 10, { color: 'dim', id: 'pick:ab:line:' + key });
        y += 20;
      }
    }
    return act;
  },
};
export { isTouch };
