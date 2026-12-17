// Loading and intro (BIBLE 16 step 4), package G5; lineups by P5C (R5). The player's faction sigil, the
// hero's name, both lineups (your team left, the enemy right, a head and a name a hero) with the bans,
// a stepped progress bar and a tip at the bottom, while GI builds the map and flies the camera from the
// Crownfall to the fountain. s.params = { side, hero, difficulty, size, bans, draftSeed } (the start
// choice). The draft is content/draft.js matchDraft from draftSeed (a new one when it is missing); it is
// kept on the params (p.draft) and handed to createMatch (rememberDraft) as the screen leaves, so the
// match plays the lineups shown here.
// s.app.loaded (0..1, optional) drives the bar; otherwise it fills over s.app.loadSeconds (3.5 s).
// Action when done: { go: 'match', params } (GI starts the match).
import { HEROES } from '../../content/heroes.js';
import { matchDraft, rememberDraft } from '../../content/draft.js';
import { text, sigil, fit, icon, box } from '../widgets.js';
import { TIPS, FACTIONS, styleOf } from '../text.js';
import { wrap } from './common.js';

export const LOAD_SECONDS = 3.5;

// The draft of these params, made once.
export function draftOf(p) {
  if (!p.draft) {
    if (p.draftSeed === undefined) p.draftSeed = (Math.random() * 4294967296) >>> 0;
    p.draft = matchDraft({ seed: p.draftSeed, side: p.side || 'emberhold', hero: p.hero, size: p.size || 3, bans: p.bans || [] });
  }
  return p.draft;
}

export const screen = {
  id: 'loading',
  draw(ui, L, s) {
    const p = s.params || {}, app = s.app || {}, S = L.safe;
    const side = p.side || 'emberhold', f = FACTIONS[side];
    const secs = app.loadSeconds ?? LOAD_SECONDS;
    const frac = Math.max(0, Math.min(1, app.loaded ?? (s.t || 0) / secs));
    const d = draftOf(p);
    const n = Math.max(d.picks[0].length, d.picks[1].length);
    // Draw one stable tip per draft. The screen state has no seed of its own.
    const seed = p.tip ?? p.draftSeed ?? s.seed ?? 0;
    const tip = TIPS[((Math.floor(seed) % TIPS.length) + TIPS.length) % TIPS.length];
    const lines = wrap(ui, tip, S.w - 16);
    // On short screens put the sigil beside the heading and reserve enough
    // space for both teams, optional bans, the progress bar and the tip.
    const r = Math.max(8, Math.min(16, Math.floor(S.h / 14)));
    const cx = S.x + Math.floor(S.w / 2), cy = S.y + Math.max(r + 6, Math.floor(S.h * 0.14));
    const footer = (d.bans.length ? 11 : 0) + 7 + 16 + lines.length * 9 + 4;
    const compact = cy + r + 36 + 17 + n * 18 + footer > S.y + S.h;
    const ly = compact ? S.y + 30 : cy + r + 36;
    const rowH = ly + 17 + n * 18 + footer > S.y + S.h ? 11 : 18;
    const head = rowH === 18 ? 16 : 8;
    const titleY = compact ? S.y + 3 : cy + r + 6;
    if (compact) sigil(ui, side, cx - Math.ceil(ui.fonts.title.measure(f.name.toUpperCase()).w / 2) - 14, S.y + 11, 8);
    else sigil(ui, side, cx, cy, r);
    const hero = HEROES[p.hero];
    ui.label(f.name.toUpperCase(), cx, titleY, { font: 'title', bevel: true, align: 'center', id: 'loading:faction' });
    if (hero) text(ui, fit(ui, hero.name + ' ' + hero.title, S.w - 16), cx, titleY + 18, { align: 'center', color: 'gold', outline: true, id: 'loading:hero' });
    // Lineups: two panels side by side, the player's team on the left.
    const colW = Math.min(150, Math.floor((S.w - 12) / 2)), gap = 4;
    const lx = cx - colW - Math.floor(gap / 2);
    const teams = [d.team, 1 - d.team];
    const panelH = 15 + n * rowH + 2;
    teams.forEach((t, k) => {
      const x = lx + k * (colW + gap), fac = t === 0 ? 'emberhold' : 'veilwood';
      ui.panel(x, ly, colW, panelH, { style: styleOf(fac), id: 'loading:team:' + k });
      text(ui, fit(ui, k === 0 ? 'Your team' : 'Enemy bots', colW - 8), x + 5, ly + 5, { color: FACTIONS[fac].color, id: 'loading:team:' + k + ':label' });
      d.picks[t].forEach((h, i) => {
        const y = ly + 15 + i * rowH, H = HEROES[h];
        icon(ui, 'head:' + h, x + 3, y, head, 'loading:head:' + k + ':' + i);
        const me = k === 0 && h === p.hero;
        text(ui, fit(ui, H.name.split(' ')[0], colW - head - 10), x + head + 7, y + Math.floor((rowH - 7) / 2), { color: me ? 'gold' : 'text', id: 'loading:name:' + k + ':' + i });
        if (me) box(ui, x + 2, y - 1, colW - 4, rowH, 'gold');
      });
    });
    let by = ly + panelH + 4;
    if (d.bans.length) {
      const words = 'Banned: ' + d.bans.map((b) => HEROES[b].name.split(' ')[0]).join(', ');
      text(ui, fit(ui, words, S.w - 16), cx, by, { align: 'center', color: 'enemy', outline: true, id: 'loading:bans' });
      by += 11;
    }
    const bw = Math.min(160, S.w - 24);
    by += 3;
    // stepped bar: 16 steps, so it moves in whole pixel blocks
    ui.panel(cx - Math.floor(bw / 2) - 3, by - 3, bw + 6, 13, { style: styleOf(side), id: 'loading:barframe' });
    ui.bar(cx - Math.floor(bw / 2), by, bw, 7, Math.floor(frac * 16) / 16, 'gold', { id: 'loading:bar' });
    const tipTop = Math.max(by + 16, S.y + S.h - 6 - lines.length * 9);
    lines.forEach((l, i) => text(ui, l, cx, tipTop + i * 9, { align: 'center', color: 'dim', outline: true, id: 'loading:tip:' + i }));
    if (frac >= 1 && (app.loaded === undefined || app.loaded >= 1) && (s.t || 0) >= Math.min(secs, 0.5)) {
      rememberDraft(d);
      return { go: 'match', params: p };
    }
    return null;
  },
};
