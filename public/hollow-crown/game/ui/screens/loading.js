// Loading and intro (BIBLE 16 step 4), package G5: the player's faction sigil, the hero's name, a
// stepped progress bar and a tip at the bottom, while GI builds the map and flies the camera from
// the Crownfall to the fountain. s.params = { side, hero, difficulty, size } (the start choice).
// s.app.loaded (0..1, optional) drives the bar; otherwise it fills over s.app.loadSeconds (3.5 s).
// Action when done: { go: 'match', params } (GI starts the match).
import { HEROES } from '../../content/heroes.js';
import { text, sigil, fit } from '../widgets.js';
import { TIPS, FACTIONS, styleOf } from '../text.js';
import { wrap } from './common.js';

export const LOAD_SECONDS = 3.5;

export const screen = {
  id: 'loading',
  draw(ui, L, s) {
    const p = s.params || {}, app = s.app || {}, S = L.safe;
    const side = p.side || 'emberhold', f = FACTIONS[side];
    const secs = app.loadSeconds ?? LOAD_SECONDS;
    const frac = Math.max(0, Math.min(1, app.loaded ?? (s.t || 0) / secs));
    const cx = S.x + Math.floor(S.w / 2), cy = S.y + Math.floor(S.h * 0.32);
    const r = Math.max(8, Math.min(20, Math.floor(S.h / 10)));
    sigil(ui, side, cx, cy, r);
    const hero = HEROES[p.hero];
    ui.label(f.name.toUpperCase(), cx, cy + r + 8, { font: 'title', bevel: true, align: 'center', id: 'loading:faction' });
    if (hero) text(ui, fit(ui, hero.name + ' ' + hero.title, S.w - 16), cx, cy + r + 26, { align: 'center', color: 'gold', outline: true, id: 'loading:hero' });
    const bw = Math.min(160, S.w - 24), by = cy + r + 40;
    // stepped bar: 16 steps, so it moves in whole pixel blocks
    ui.panel(cx - Math.floor(bw / 2) - 3, by - 3, bw + 6, 13, { style: styleOf(side), id: 'loading:barframe' });
    ui.bar(cx - Math.floor(bw / 2), by, bw, 7, Math.floor(frac * 16) / 16, 'gold', { id: 'loading:bar' });
    const tip = TIPS[((p.tip ?? Math.floor((s.seed || 0))) % TIPS.length + TIPS.length) % TIPS.length];
    const lines = wrap(ui, tip, S.w - 16);
    lines.forEach((l, i) => text(ui, l, cx, S.y + S.h - 6 - (lines.length - i) * 9, { align: 'center', color: 'dim', outline: true, id: 'loading:tip:' + i }));
    if (frac >= 1 && (app.loaded === undefined || app.loaded >= 1) && (s.t || 0) >= Math.min(secs, 0.5)) return { go: 'match', params: p };
    return null;
  },
};
