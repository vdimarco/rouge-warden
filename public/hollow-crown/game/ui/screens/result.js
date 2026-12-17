// Victory or defeat (BIBLE 16 step 9), package G5. The word in the title font over the world (GI pans
// to the broken shard and sets endless day or night), a stats table per player: K/D/A, last hits,
// gold, damage to heroes, damage to buildings, healing; the match time and the MVP. Buttons: Play
// again (same hero), Change hero, Title.
// s.params = { won, side, hero, difficulty, size, time, mvp, rows: [{ hero, team, kills, deaths,
//   assists, lastHits, gold, heroDamage, buildingDamage, healing, self, mvp? }] }.
// GOLD is the gold earned in the match (P3C, M-GOLDSTAT: hud-model rows take match.goldEarned).
// Actions: { start: { side, hero, difficulty, size } }, { go: 'pick', params }, { go: 'title' }.
// R5 P5F (M-META): rows sit under a header per team (faction name, team kills; the player's team first)
// and show the hero's short name next to its head, so a row reads without the icon. The match goes
// into the profile (meta/profile.js) once; the time line adds the hero's win-loss record.
import { text, icon, box, fit, textW } from '../widgets.js';
import { clock, FACTIONS, FACTION_OF_TEAM, styleOf } from '../text.js';
import { HEROES } from '../../content/heroes.js';
import { profile } from '../../meta/profile.js';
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

// The short hero name for a row: the first word of the hero's name (Sela Quickwick -> SELA).
export const shortName = (id) => (HEROES[id] ? HEROES[id].name.split(/[\s,]+/)[0] : String(id || '?'));
export const TEAM_HEAD_H = 12;
export const RESULT_VEIL = 0x0c0e1c8c; // night ink at 55%

// R6 P6F (problem 6): why the match ended, in words. p.reason is the rules' endReason ('crownstone',
// 'surrender', 'time', 'draw'); p.winner the winning team; p.end (or p.rows.end, hud-model endState) has
// the kill count of the top bar and the K column, buildings standing and their health share. The line
// matters most when the winner is not the team with more kills (a Crownstone push beats a kill lead).
export function whyText(p = {}) {
  const end = p.end || (p.rows && p.rows.end) || null;
  const win = p.winner ?? (end ? end.winner : -1);
  const name = (t) => (FACTIONS[FACTION_OF_TEAM[t]] ? FACTIONS[FACTION_OF_TEAM[t]].name : 'A team');
  const reason = p.reason || (end && end.reason) || null;
  if (reason === 'draw' || p.draw) return 'Time: dead even';
  if (win !== 0 && win !== 1) return '';
  const lose = 1 - win;
  if (reason === 'crownstone') return `${name(lose)} Crownstone fell`;
  if (reason === 'surrender') return `${name(lose)} gave up`;
  if (reason === 'time' && end) {
    const s = end.standing || [0, 0], h = end.hp || [0, 0], k = end.kills || [0, 0];
    if (s[0] !== s[1]) return `Time: more buildings kept, ${s[win]} to ${s[lose]}`;
    if (h[0] !== h[1]) return 'Time: buildings held more health';
    // the rules break the last tie on their team score; name kills only when the hero kills (the K
    // column the player saw) agree with the winner, so the line never shows the winner with fewer kills
    if (k[win] > k[lose]) return `Time: more kills, ${k[win]} to ${k[lose]}`;
  }
  if (reason === 'time') return 'Time ran out';
  return '';
}

// Track H (2026-12-14): the lines under the title. In a touch match the old line read
// 'Time 9:30   BRANNOC 1-0' while Brannoc's row showed 0/2/0: '1-0' was the hero's win-loss record from
// the profile, and it read as a score. Now the player's numbers under the title come from the player's
// own row through the K/D/A column's own formatter (one source of truth: the rows), and the record is
// a separate line in words, never two numbers joined by a dash.
//   headerLines(p, rec) -> { time, kda, line, record }  (rec: profile().hero(p.hero) or null)
export const kdaOf = COLS[0][1];
export function headerLines(p = {}, rec = null) {
  const me = (p.rows || []).find((r) => r && r.self) || null;
  const time = `Time ${clock(p.time || 0)}`;
  const hero = (me && me.hero) || p.hero;
  const kda = me ? kdaOf(me) : '';
  const line = me ? `${time}   ${shortName(hero)} ${kda}` : time;
  let record = '';
  if (rec && rec.played) {
    const w = rec.won | 0, l = Math.max(0, (rec.played | 0) - w);
    record = `Record: ${w} ${w === 1 ? 'win' : 'wins'}, ${l} ${l === 1 ? 'loss' : 'losses'}`;
  }
  return { time, kda, line, record };
}

export const screen = {
  id: 'result',
  draw(ui, L, s) {
    const p = s.params || {}, S = L.safe, bh = btnH(L);
    // R6 P6F: one even veil over the whole world behind the result (no half-black frame, no bright
    // patches under the words). RESULT_VEIL is RGBA; the world stays readable through it.
    ui.rect(0, 0, L.uiW || S.x + S.w + S.x, L.uiH || S.y + S.h + S.y, RESULT_VEIL);
    const side = p.side || 'emberhold';
    // R5 P5F (M-META): each finished match goes into the profile once (localStorage; survives a reload).
    if (!p.recorded && (p.rows || []).length) { p.recorded = true; try { profile().record(p); } catch { /* storage blocked */ } }
    const word = p.draw || p.reason === 'draw' ? 'DRAW' : p.won ? 'VICTORY' : 'DEFEAT';
    const scale = S.w >= 240 && S.h >= 220 ? 2 : 1;
    // The word sits TOP px under the safe top (R4 P4E: at 4 px the bevel touched the edge).
    const TOP = scale > 1 ? 12 : 6;
    ui.label(word, S.x + Math.floor(S.w / 2), S.y + TOP, { font: 'title', bevel: true, scale, align: 'center', id: 'result:word' });
    let y = S.y + TOP + 11 * scale + 6;
    const rows = p.rows || [];
    const meRow = rows.find((r) => r.self);
    const myTeam = meRow ? meRow.team | 0 : (FACTIONS[side] ? FACTIONS[side].team : 0);
    const blocks = [myTeam, 1 - myTeam].map((t) => rows.filter((r) => (r.team | 0) === t)).filter((b) => b.length);
    const buttonsH = isTouch(L) && S.w < 260 ? 3 * (bh + 3) : bh + 4;
    const headsH = blocks.length * TEAM_HEAD_H;
    const hd = headerLines(p, p.hero ? profile().hero(p.hero) : null);
    const why = whyText(p);
    // the id carries the words, so checks can read what the player reads (as result:name does)
    text(ui, fit(ui, hd.line, S.w - 8), S.x + Math.floor(S.w / 2), y, { align: 'center', color: 'dim', outline: true, id: 'result:time:' + hd.line });
    y += 10;
    // the record line only where the rows keep their full height with it (the title's Profile page has it too)
    if (hd.record && (S.y + S.h - buttonsH - 4 - y - (why ? 20 : 10) - 22 - headsH) / Math.max(1, rows.length) >= 12) {
      text(ui, fit(ui, hd.record, S.w - 8), S.x + Math.floor(S.w / 2), y, { align: 'center', color: 'dim', outline: true, id: 'result:record:' + hd.record });
      y += 10;
    }
    if (why) { text(ui, fit(ui, why, S.w - 8), S.x + Math.floor(S.w / 2), y, { align: 'center', outline: true, id: 'result:why' }); y += 10; }
    // table: the player's team first, each team under a header (R5 P5F: faction name and team kills),
    // each row the hero's head, a faction stripe and the hero's name, then the numbers.
    const rowH = Math.max(9, Math.min(12, Math.floor((S.y + S.h - buttonsH - 4 - y - 22 - headsH) / Math.max(1, rows.length))));
    let cols = columnWidths(ui, rows);
    const headW = 12;
    const nameW = Math.min(44, Math.max(textW(ui, 'HERO'), ...rows.map((r) => textW(ui, shortName(r.hero))))) + 6;
    const lead = 6 + headW + 2 + nameW;
    // room for the MVP word at the right end of a row (22 px); numbers drop from the right, never the name
    while (cols.length > 2 && lead + cols.reduce((a, c) => a + c[2], 0) + 26 > S.w - 8) cols = cols.slice(0, -1);
    const tw = Math.min(S.w - 4, lead + cols.reduce((a, c) => a + c[2], 0) + 26);
    const tx = S.x + Math.floor((S.w - tw) / 2);
    const th = 14 + headsH + rows.length * rowH + 4;
    ui.panel(tx, y, tw, th, { style: styleOf(side), strip: true, id: 'result:table' });
    let cx = tx + lead;
    const nf = ui.fonts.num;
    for (const c of cols) { text(ui, c[0], cx + c[2] - 2, y + 5, { align: 'right', color: 'dim', id: 'result:col:' + c[0] }); cx += c[2]; }
    let ry = y + 14, i = 0;
    for (const b of blocks) {
      const team = b[0].team | 0, fac = FACTIONS[FACTION_OF_TEAM[team]];
      const kills = b.reduce((a, r) => a + (r.kills | 0), 0);
      ui.rect(tx + 4, ry + TEAM_HEAD_H - 3, tw - 8, 1, fac.color);
      text(ui, fac.name + (team === myTeam ? ' (you)' : ''), tx + 6, ry + 1, { color: fac.color, id: 'result:team:' + team });
      text(ui, `${kills} kills`, tx + tw - 5, ry + 1, { align: 'right', color: 'dim', id: 'result:teamkills:' + team });
      ry += TEAM_HEAD_H;
      for (const r of b) {
        if (r.self) box(ui, tx + 3, ry - 1, tw - 6, rowH, 'gold');
        icon(ui, 'head:' + r.hero, tx + 6, ry + Math.floor((rowH - 8) / 2), 8, 'result:head:' + i);
        ui.rect(tx + 6 + 9, ry + Math.floor((rowH - 8) / 2), 2, 8, fac.color);
        // MVP by unit id when the rows carry it (two copies of one hero in a mirror pick), else by hero.
        const mvp = r.mvp !== undefined ? !!r.mvp : r.hero === p.mvp;
        const nm = fit(ui, shortName(r.hero), nameW - 4);
        text(ui, nm, tx + 6 + headW + 2, ry + Math.floor((rowH - 7) / 2), { color: r.self || mvp ? 'gold' : undefined, id: `result:name:${i}:${nm}` });
        let x = tx + lead;
        for (const c of cols) { const t = c[1](r); nf.draw(ui.batch, t, x + c[2] - 2 - nf.measure(t).w, ry + Math.floor((rowH - 5) / 2), mvp ? 0xffd27aff : 0xfff1c9ff, {}); x += c[2]; }
        if (mvp && x + 14 < tx + tw) text(ui, 'MVP', tx + tw - 5, ry + Math.floor((rowH - 7) / 2), { align: 'right', color: 'gold', id: 'result:mvp' });
        ry += rowH; i++;
      }
    }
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
