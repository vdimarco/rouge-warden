// Choose a hero (BIBLE 16 step 3), package G5. Six heroes, own faction first, as head cards (GI may
// draw the lit models on plinths behind them). The info panel shows the role, a one-line pitch, the
// four abilities with short text and a difficulty tag. Then the enemy bots' difficulty (Easy, Normal,
// Hard), the allied bots' difficulty (P4C), team size (3v3 default until there are 10 heroes, user
// decision D2; 5v5 has mirror heroes) and READY.
// Enter or a click on a card picks the hero and moves focus to READY.
// Actions: { start: { side, hero, difficulty, allies, size } }, { back: true }.
// The choices live on s.params (hero, difficulty, allies, size), so "Change hero" returns to them.
import { HERO_IDS, HEROES } from '../../content/heroes.js';
import { text, icon, fit, box, FIT } from '../widgets.js';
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
    if (!p.allies) p.allies = 'normal';
    if (!p.size) p.size = 3;
    if (backButton(ui, L, 'pick:back') || ui.back) return { back: true };
    const top = heading(ui, L, 'Choose a hero', { id: 'pick:heading' }) + 2;
    const S = L.safe, portrait = S.h > S.w, bh = btnH(L);
    defaultFocus(ui, 'pick:hero:' + order.indexOf(p.hero));
    let act = null;
    // Cards: one row of six, or two rows of three on a portrait phone.
    const cols = portrait ? 3 : 6;
    let gap = 3, cw = Math.min(64, Math.floor((S.w - 8 - (cols - 1) * gap) / cols));
    // Narrow screens (Mobile package): 2 px gaps and margins when the longest name would not fit.
    let nameW = 0;
    for (const h of order) nameW = Math.max(nameW, ui.fonts.word.measure(up(HEROES[h].name.split(' ')[0])).w);
    if (cw - 6 < nameW) { gap = 2; cw = Math.min(64, Math.floor((S.w - 4 - (cols - 1) * gap) / cols)); }
    const nameRoom = cw - 6 >= nameW ? cw - 6 : cw - 2;
    const big = cw >= 40 && !(!portrait && S.h < 200) && !(portrait && S.h < 300); // short portrait phones: small heads, room for the info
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
      text(ui, fit(ui, H.name.split(' ')[0], nameRoom), x + Math.floor(cw / 2), y + ch - 11, { align: 'center', color: on ? 'gold' : 'dim', id: 'pick:name:' + h });
      if (on) box(ui, x - 1, y - 1, cw + 2, ch + 2, 'gold');
    });
    const cardsBottom = top + Math.ceil(order.length / cols) * (ch + gap);
    // Controls column (right) or rows (portrait bottom).
    const H = HEROES[p.hero];
    // Wide enough for NORMAL on its button (Mobile package: it was cut on 640 and 568 px wide phones).
    const diffW = Math.max(...DIFFICULTY.map((d) => ui.fonts.word.measure(up(d)).w)) + 2;
    const ctlW = portrait ? S.w - 8 : Math.max(Math.min(120, Math.floor(S.w * 0.32)), 3 * diffW + 4);
    const dw = Math.floor((ctlW - 4) / 3);
    const rowH = bh + 4 + 10; // a labelled row of buttons
    const ctlH = 2 * bh + 4 + 19 + rowH; // enemy row, allied row, then size and READY share one row
    const cx = portrait ? S.x + 4 : S.x + S.w - 4 - ctlW;
    const cy = portrait ? S.y + S.h - 4 - ctlH : cardsBottom + 2;
    text(ui, 'Enemy bots', cx, cy, { color: 'dim', id: 'pick:bots' });
    DIFFICULTY.forEach((d, i) => {
      const id = 'pick:diff:' + d, on = p.difficulty === d;
      if (ui.button(id, cx + i * (dw + 2), cy + 10, dw, bh, up(d), { color: on ? 'gold' : 'dim' })) p.difficulty = d;
      if (on) box(ui, cx + i * (dw + 2), cy + 10, dw, bh, 'gold');
    });
    // P4C: the allied bots' tier (they used to be fixed at Normal)
    const ay = cy + rowH;
    text(ui, 'Allied bots', cx, ay, { color: 'dim', id: 'pick:allies' });
    DIFFICULTY.forEach((d, i) => {
      const id = 'pick:allies:' + d, on = p.allies === d;
      if (ui.button(id, cx + i * (dw + 2), ay + 10, dw, bh, up(d), { color: on ? 'gold' : 'dim' })) p.allies = d;
      if (on) box(ui, cx + i * (dw + 2), ay + 10, dw, bh, 'gold');
    });
    // Team size (3v3 is the default until there are 10 heroes) left of READY on the last row.
    const ry = ay + 10 + bh + 4;
    const sw = Math.max(ui.fonts.word.measure('5V5').w + 8, Math.floor((ctlW - 4) / 4));
    [3, 5].forEach((n, i) => {
      const id = 'pick:size:' + n, on = p.size === n;
      if (ui.button(id, cx + i * (sw + 2), ry, sw, bh, `${n}V${n}`, { color: on ? 'gold' : 'dim' })) p.size = n;
      if (on) box(ui, cx + i * (sw + 2), ry, sw, bh, 'gold');
    });
    const rx = cx + 2 * (sw + 2);
    if (ui.button('pick:ready', rx, ry, cx + ctlW - rx, bh, 'READY', { style: styleOf(side) })) act = { start: { side, hero: p.hero, difficulty: p.difficulty, allies: p.allies, size: p.size } };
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
      // Mobile package: the whole pitch, then the four abilities with their words where there is room
      // (20 px a row), else in one row of icons with the slot keys. No line is cut or dropped.
      const lines = wrap(ui, H.pitch || '', iw - 12), bottom = iy + ih - 3;
      const fullH = lines.length * 9 + 2 + 4 * 20, iconsH = lines.length * 9 + 2 + 20;
      const full = y + fullH <= bottom && iw - 34 >= 60;
      const icons = !full && y + iconsH <= bottom;
      for (const l of lines) {
        if (y + 7 > bottom) { FIT.cuts++; break; }
        text(ui, l, ix + 6, y, { color: 'dim', id: 'pick:info:pitch:' + y }); y += 9;
      }
      y += 2;
      if (full) {
        for (const key of ['Q', 'W', 'E', 'R']) {
          const aid = H.slots[key];
          ui.rect(ix + 5, y, 18, 18, 'ink');
          icon(ui, aid, ix + 6, y + 1, 16, 'pick:ab:' + key);
          text(ui, fit(ui, key + ' ' + abilityName(aid), iw - 34), ix + 27, y + 1, { id: 'pick:ab:name:' + key });
          text(ui, fit(ui, abilityLine(aid), iw - 34), ix + 27, y + 10, { color: 'dim', id: 'pick:ab:line:' + key });
          y += 20;
        }
      } else if (icons) {
        ['Q', 'W', 'E', 'R'].forEach((key, i) => {
          const ax = ix + 5 + i * 30;
          ui.rect(ax, y, 18, 18, 'ink');
          icon(ui, H.slots[key], ax + 1, y + 1, 16, 'pick:ab:' + key);
          text(ui, key, ax + 21, y + 6, { id: 'pick:ab:key:' + key });
        });
      } else FIT.cuts++;
    }
    return act;
  },
};
export { isTouch };
