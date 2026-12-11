// Victory or defeat (BIBLE 16 step 9), package G5. The word in the title font over the world (GI pans
// to the broken shard and sets endless day or night), a stats table per player: K/D/A, last hits,
// gold, damage to heroes, damage to buildings, healing; the match time and the MVP. Buttons: Play
// again (same hero), Change hero, Title.
// s.params = { won, side, hero, difficulty, size, time, mvp, rows: [{ hero, team, kills, deaths,
//   assists, lastHits, gold, heroDamage, buildingDamage, healing, self, mvp? }] }.
// GOLD is the gold earned in the match (P3C, M-GOLDSTAT: hud-model rows take match.goldEarned).
// Actions: { start: { side, hero, difficulty, size } }, { go: 'pick', params }, { go: 'title' }.
import { text, icon, box, fit, textW } from '../widgets.js';
import { clock, FACTIONS, FACTION_OF_TEAM, styleOf } from '../text.js';
import { textButton, textButtonW, btnH, defaultFocus, isTouch } from './common.js';

// Columns: header, value. Widths come from the widest of the header and the values plus a gap (R4 P4E:
// fixed widths let 'K/D/A', 'GOLD' and 'HERO' run together at 1280x720).
const COLS = [
  ['K/D/A', (r) => `${r.kills | 0}/${r.deaths | 0}/${r.assists | 0}`],
  ['LH', (r) => String(r.lastHits | 0)],
  ['GOLD', (r) => String(r.gold | 0)],
  ['HERO', (r) => String(Math.round(r.heroDamage || 0))],
  ['BLDG', (r) => String(Math.round(r.buildingDamage || 0))],
  ['HEAL', (r) => String(Math.round(r.healing || 0))],
];
export const COL_GAP = 8;
export function columnWidths(ui, rows, cols = COLS) {
  return cols.map((c) => [c[0], c[1], Math.max(textW(ui, c[0]), ...rows.map((r) => ui.fonts.num.measure(c[1](r)).w)) + COL_GAP]);
}

export const screen = {
  id: 'result',
  draw(ui, L, s) {
    const p = s.params || {}, S = L.safe, bh = btnH(L);
    const side = p.side || 'emberhold';
    const word = p.draw || p.reason === 'draw' ? 'DRAW' : p.won ? 'VICTORY' : 'DEFEAT';
    const scale = S.w >= 240 && S.h >= 220 ? 2 : 1;
    // The word sits TOP px under the safe top (R4 P4E: at 4 px the bevel touched the edge).
    const TOP = scale > 1 ? 12 : 6;
    ui.label(word, S.x + Math.floor(S.w / 2), S.y + TOP, { font: 'title', bevel: true, scale, align: 'center', id: 'result:word' });
    let y = S.y + TOP + 11 * scale + 6;
    text(ui, `Time ${clock(p.time || 0)}`, S.x + Math.floor(S.w / 2), y, { align: 'center', color: 'dim', outline: true, id: 'result:time' });
    y += 10;
    // table
    const rows = p.rows || [];
    const buttonsH = isTouch(L) && S.w < 260 ? 3 * (bh + 3) : bh + 4;
    const rowH = Math.max(9, Math.min(12, Math.floor((S.y + S.h - buttonsH - 4 - y - 22) / Math.max(1, rows.length))));
    let cols = columnWidths(ui, rows);
    const headW = 12;
    // room for the MVP word at the right end of a row (22 px)
    while (cols.length > 2 && headW + 12 + cols.reduce((a, c) => a + c[2], 0) + 26 > S.w - 8) cols = cols.slice(0, -1);
    const tw = Math.min(S.w - 4, headW + 12 + cols.reduce((a, c) => a + c[2], 0) + 26);
    const tx = S.x + Math.floor((S.w - tw) / 2);
    const th = 14 + rows.length * rowH + 4;
    ui.panel(tx, y, tw, th, { style: styleOf(side), strip: true, id: 'result:table' });
    let cx = tx + 6 + headW + 6;
    const nf = ui.fonts.num;
    for (const c of cols) { text(ui, c[0], cx + c[2] - 2, y + 5, { align: 'right', color: 'dim', id: 'result:col:' + c[0] }); cx += c[2]; }
    let ry = y + 14;
    rows.forEach((r, i) => {
      if (r.self) box(ui, tx + 3, ry - 1, tw - 6, rowH, 'gold');
      icon(ui, 'head:' + r.hero, tx + 6, ry + Math.floor((rowH - 8) / 2), 8, 'result:head:' + i);
      ui.rect(tx + 6 + 9, ry + Math.floor((rowH - 8) / 2), 2, 8, FACTIONS[FACTION_OF_TEAM[r.team | 0]].color);
      let x = tx + 6 + headW + 6;
      // MVP by unit id when the rows carry it (two copies of one hero in a mirror pick), else by hero.
      const mvp = r.mvp !== undefined ? !!r.mvp : r.hero === p.mvp;
      for (const c of cols) { const t = c[1](r); nf.draw(ui.batch, t, x + c[2] - 2 - nf.measure(t).w, ry + Math.floor((rowH - 5) / 2), mvp ? 0xffd27aff : 0xfff1c9ff, {}); x += c[2]; }
      if (mvp && x + 14 < tx + tw) text(ui, 'MVP', tx + tw - 5, ry + Math.floor((rowH - 7) / 2), { align: 'right', color: 'gold', id: 'result:mvp' });
      ry += rowH;
    });
    y += th + 4;
    // buttons
    const labels = [['again', 'Play again'], ['change', 'Change hero'], ['title', 'Title']];
    const widths = labels.map((l) => textButtonW(ui, L, l[1]));
    const total = widths.reduce((a, b) => a + b, 0) + 2 * 4;
    const stack = total > S.w - 8;
    defaultFocus(ui, 'result:again');
    let act = null;
    labels.forEach(([id, words], i) => {
      const w = stack ? Math.min(S.w - 8, Math.max(...widths)) : widths[i];
      const x = stack ? S.x + Math.floor((S.w - w) / 2) : S.x + Math.floor((S.w - total) / 2) + widths.slice(0, i).reduce((a, b) => a + b + 4, 0);
      const by = stack ? Math.min(y + i * (bh + 3), S.y + S.h - (3 - i) * (bh + 3)) : Math.min(y, S.y + S.h - bh - 2);
      if (textButton(ui, L, 'result:' + id, x, by, words, { w, style: id === 'again' ? styleOf(side) : undefined })) {
        const start = { side, hero: p.hero, difficulty: p.difficulty || 'normal', size: p.size || 3, allies: p.allies || 'normal' };
        act = id === 'again' ? { start } : id === 'change' ? { go: 'pick', params: { ...start } } : { go: 'title' };
      }
    });
    return act;
  },
};
export { fit };
