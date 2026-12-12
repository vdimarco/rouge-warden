// The Drawn Lots screen (R6 P6E). Opened from the title menu row "Drawn Lots" (modes/index.js adds
// the row and this screen; main.js calls installModes once).
// Shows the drawn hero, both lineups, the enemy tier, the team size, REDRAW (once) and START.
// s.params: { seed?, size?, difficulty?, lot? } (the lot is drawn once and kept on the params).
// Actions: { go: 'loading', params: lotStart(lot) }, { back: true }.
// Ids for checks: 'lots:back', 'lots:diff:<tier>', 'lots:size:<n>', 'lots:redraw', 'lots:start'.
import { HEROES } from '../content/heroes.js';
import { text, fit, icon, box, artOf } from '../ui/widgets.js';
import { FACTIONS, ROLE_NAME, DIFFICULTY, styleOf, up } from '../ui/text.js';
import { btnH, backButton, heading, defaultFocus, wrap } from '../ui/screens/common.js';
import { drawLots, redrawLot, lotStart, MODE_NAME, MODE_LINE, SIZES } from './lots.js';

const newSeed = () => (Math.random() * 4294967296) >>> 0;
const first = (id) => HEROES[id].name.split(/[\s,]+/)[0];
const wordW = (ui, s) => ui.fonts.word.measure(up(s)).w;
// The longest of these words that fits w (the last one is cut to fit).
const pickFit = (ui, list, w) => list.find((s) => wordW(ui, s) <= w) || fit(ui, list[list.length - 1], w);
// A hero's head, or its first letter in a frame while the atlas has no head for it yet.
function head(ui, kind, h, x, y, size, wid) {
  const a = artOf(ui);
  if (a && a.has(kind + h)) { icon(ui, kind + h, x, y, size, wid); return; }
  icon(ui, '-', x, y, size);
  text(ui, first(h)[0], x + Math.floor(size / 2), y + Math.floor((size - 7) / 2), { align: 'center', color: FACTIONS[HEROES[h].faction] ? FACTIONS[HEROES[h].faction].color : 'gold', id: wid });
}

export const screen = {
  id: 'lots',
  draw(ui, L, s) {
    const p = s.params || (s.params = {});
    if (!p.difficulty) p.difficulty = 'normal';
    if (!SIZES.includes(p.size)) p.size = 3;
    if (!p.lot || p.lot.size !== p.size) p.lot = drawLots({ seed: p.seed ?? newSeed(), size: p.size });
    const lot = p.lot;
    if (backButton(ui, L, 'lots:back') || ui.back) return { back: true };
    const S = L.safe, bh = btnH(L), cx = S.x + Math.floor(S.w / 2);
    let y = heading(ui, L, MODE_NAME, { id: 'lots:heading' }) + 1;
    defaultFocus(ui, 'lots:start');
    // the rule in a line or two
    for (const l of wrap(ui, MODE_LINE, S.w - 16)) { text(ui, l, cx, y, { align: 'center', color: 'dim', outline: true, id: 'lots:line:' + y }); y += 9; }
    y += 2;
    // controls at the bottom: tier row, then size, redraw and start
    const ctlW = Math.min(S.w - 8, 220), gx = cx - Math.floor(ctlW / 2);
    const ctlTop = S.y + S.h - 4 - (2 * bh + 3);
    // the drawn hero: head, name and role, in its side's colour
    const H = HEROES[lot.hero], fac = FACTIONS[lot.side];
    const roomH = ctlTop - 4 - y;
    const big = roomH >= 32 + 6 + 2 * (15 + lot.size * 13);
    const is = big ? 32 : 16;
    const nameW = S.w - 16 - is - 6;
    const role = ROLE_NAME[H.role] || H.role;
    const words = [pickFit(ui, [H.name + (H.title ? ' ' + H.title : ''), H.name], nameW), pickFit(ui, [role + ' - ' + fac.name, role], nameW)];
    const tw = Math.max(ui.fonts.word.measure(up(words[0])).w, ui.fonts.word.measure(up(words[1])).w);
    const hx = cx - Math.floor((is + 6 + tw) / 2);
    head(ui, big ? 'portrait:' : 'head:', lot.hero, hx, y, is, 'lots:hero:head');
    box(ui, hx - 1, y - 1, is + 2, is + 2, 'gold');
    const ty = y + Math.floor((is - 17) / 2);
    text(ui, words[0], hx + is + 6, ty, { color: 'gold', outline: true, id: 'lots:hero:name' });
    text(ui, words[1], hx + is + 6, ty + 10, { color: fac.color, outline: true, id: 'lots:hero:role' });
    y += is + 5;
    // both lineups: side by side when there is room for names, else one column of heads each
    const colW = Math.min(150, Math.floor((S.w - 12) / 2)), gap = 4, lx = cx - colW - Math.floor(gap / 2);
    const left = ctlTop - 4 - y - 15;
    const rowH = Math.max(9, Math.min(18, Math.floor(left / lot.size)));
    const panelH = 15 + lot.size * rowH + 2;
    [lot.team, 1 - lot.team].forEach((t, k) => {
      const x = lx + k * (colW + gap), side = t === 0 ? 'emberhold' : 'veilwood';
      ui.panel(x, y, colW, panelH, { style: styleOf(side), id: 'lots:team:' + k });
      const who = k === 0 ? 'Your team' : 'Enemy';
      text(ui, pickFit(ui, [who + ' - ' + FACTIONS[side].name, who], colW - 8), x + 5, y + 5, { color: FACTIONS[side].color, id: 'lots:team:' + k + ':label' });
      lot.picks[t].forEach((h, i) => {
        const ry = y + 15 + i * rowH, hs = rowH >= 17 ? 16 : 0;
        if (hs) head(ui, 'head:', h, x + 3, ry, hs, 'lots:head:' + k + ':' + i);
        const me = k === 0 && h === lot.hero;
        text(ui, fit(ui, first(h), colW - (hs ? 26 : 10)), x + (hs ? 23 : 5), ry + Math.floor((rowH - 7) / 2), { color: me ? 'gold' : 'text', id: 'lots:name:' + k + ':' + i });
        if (me) box(ui, x + 2, ry - 1, colW - 4, rowH, 'gold');
      });
    });
    // tier row
    const dw = Math.floor((ctlW - 4) / 3);
    const bots = DIFFICULTY.every((d) => wordW(ui, 'Bots ' + d) <= dw - 6); // all three say BOTS, or none
    DIFFICULTY.forEach((d, i) => {
      const on = p.difficulty === d, x = gx + i * (dw + 2);
      if (ui.button('lots:diff:' + d, x, ctlTop, dw, bh, up(fit(ui, bots ? 'Bots ' + d : d, dw - 6)), { color: on ? 'gold' : 'dim' })) p.difficulty = d;
      if (on) box(ui, x, ctlTop, dw, bh, 'gold');
    });
    // size, redraw, start
    const ry = ctlTop + bh + 3;
    const sw = Math.max(ui.fonts.word.measure('5V5').w + 8, Math.floor((ctlW - 6) / 6));
    SIZES.forEach((n, i) => {
      const on = p.size === n, x = gx + i * (sw + 2);
      if (ui.button('lots:size:' + n, x, ry, sw, bh, `${n}V${n}`, { color: on ? 'gold' : 'dim' })) { if (!on) { p.size = n; p.lot = null; } }
      if (on) box(ui, x, ry, sw, bh, 'gold');
    });
    const rx = gx + 2 * (sw + 2), rest = gx + ctlW - rx - 2, rw = Math.floor(rest / 2);
    const canRedraw = lot.redraws > 0;
    if (ui.button('lots:redraw', rx, ry, rw, bh, fit(ui, canRedraw ? 'Redraw' : 'Drawn', rw - 6), { color: canRedraw ? 'gold' : 'dim', disabled: !canRedraw })) p.lot = redrawLot(lot);
    if (ui.button('lots:start', rx + rw + 2, ry, gx + ctlW - (rx + rw + 2), bh, 'START', { style: styleOf(lot.side) })) {
      return { go: 'loading', params: lotStart(p.lot, { difficulty: p.difficulty }) };
    }
    return null;
  },
};
