// Title screen (BIBLE 16 step 1; locked refs/ui-fx/title.webp), package G5. The world floats behind
// (GI's camera). "HOLLOW CROWN" in the 7 x 11 title font with the bevel outline, the broken brass
// ring sigil between the words, one riveted menu panel with an amber arrow cursor: Play, How to play,
// Settings. "Press any key" under the menu until the first key, click or tap (s.app.unlocked).
// On a narrow portrait screen the words stack, with the sigil between them.
// Actions: { go: 'side' }, { go: 'howto' }, { go: 'settings' }.
// R5 P5F (M-ONBOARD, M-META): two more rows after the first three (checks press rows 0 to 2 by index):
// Practice and Profile. Practice -> { practice: { side, hero }, go: 'loading', params } (main.js starts the
// guided practice from `practice`; without that hook the flow opens a plain match on the practice tier).
// Profile opens a page on this screen (s.params.page === 'profile'): totals, practice done, hero records and
// the last matches from meta/profile.js. BACK or Escape returns to the menu.
import { text, textW, fit } from '../widgets.js';
import { drawRingSigil } from '../art.js';
import { TITLE_MENU, FACTIONS, up, clock } from '../text.js';
import { HEROES } from '../../content/heroes.js';
import { profile } from '../../meta/profile.js';
import { rowH, defaultFocus, backButton, heading } from './common.js';

// The title menu: text.js TITLE_MENU (Play, How to play, Settings), then Practice and Profile.
export const MENU = [...TITLE_MENU, ['practice', 'Practice'], ['profile', 'Profile']];
const PRACTICE_SIDE = 'emberhold';
const firstHero = (side) => Object.keys(HEROES).find((id) => HEROES[id].faction === side);
export function practiceAction() {
  const side = PRACTICE_SIDE, hero = firstHero(side);
  return { practice: { side, hero }, go: 'loading', params: { side, hero, difficulty: 'practice', allies: 'practice', size: 3, practice: true } };
}
const short = (id) => (HEROES[id] ? HEROES[id].name.split(/[\s,]+/)[0] : String(id));

// The profile page. -> action or null
function profilePage(ui, L, s) {
  const p = s.params;
  if (backButton(ui, L, 'profile:back') || ui.back) { p.page = null; ui.setFocus(null); return null; }
  const top = heading(ui, L, 'Profile', { id: 'profile:heading' }) + 2;
  const S = L.safe, pr = profile(), t = pr.totals();
  const w = Math.min(S.w - 8, 250), x = S.x + Math.floor((S.w - w) / 2);
  const h = S.y + S.h - top - 4;
  ui.panel(x, top, w, h, { id: 'profile:panel' });
  let y = top + 6;
  const line = (words, o = {}) => { if (y + 8 > top + h - 3) return; text(ui, fit(ui, words, w - 12), x + 6, y, { id: 'profile:line:' + y, ...o }); y += 10; };
  line(`Matches ${t.played}  Won ${t.won}  Lost ${t.lost}${t.drawn ? '  Draw ' + t.drawn : ''}`, { color: 'gold' });
  line(t.practiceDone ? 'Practice: done' : 'Practice: not yet', { color: t.practiceDone ? 'gold' : 'dim' });
  y += 3;
  const hs = pr.heroes().slice(0, 4);
  line('Heroes', { color: 'gold' });
  if (!hs.length) line('No matches yet.', { color: 'dim' });
  for (const [id, r] of hs) line(`${short(id)} ${r.won}-${r.played - r.won}  K ${r.kills} D ${r.deaths} A ${r.assists}  best ${r.best}`);
  y += 3;
  line('Last matches', { color: 'gold' });
  const ms = pr.recent(6);
  if (!ms.length) line('Play a match to start.', { color: 'dim' });
  for (const m of ms) line(`${m.draw ? 'DRAW' : m.won ? 'WIN ' : 'LOSS'} ${short(m.hero)} ${clock(m.time)} ${m.kills}/${m.deaths}/${m.assists}${m.practice ? ' practice' : ''}`,
    { color: m.draw ? 'dim' : m.won ? (FACTIONS[m.side] ? FACTIONS[m.side].color : 'gold') : undefined });
  return null;
}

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
    const p = s.params || (s.params = {});
    if (p.page === 'profile') return profilePage(ui, L, s);
    const top = L.safe.y + Math.max(6, Math.floor(L.safe.h * 0.08));
    const bottom = drawTitle(ui, L, top);
    const rh = rowH(L);
    // Short screens (R5 P5F): when five rows do not fit under the title, Play, How to play and Settings stay
    // in the menu and Practice and Profile stand as two buttons beside it (same ids as the menu rows).
    const all = ui.menuSize(MENU.map((m) => up(m[1])), { rowH: rh });
    const fits = bottom + 8 + all.h <= L.safe.y + L.safe.h - 12;
    const items = (fits ? MENU : MENU.slice(0, 3)).map((m) => up(m[1]));
    const ms = fits ? all : ui.menuSize(items, { rowH: rh });
    const sideW = fits ? 0 : ms.w + 6;
    // R6 P6F: the side column holds every row after the third (Practice, Profile and the mode rows that
    // modes/index.js adds); the block is as tall as the taller of the menu and that column.
    const nSide = fits ? 0 : MENU.length - 3, bh = Math.max(rh, 11), gap = 3;
    const colH = nSide ? nSide * bh + (nSide - 1) * gap : 0, blockH = Math.max(ms.h, colH);
    // the menu sits in the lower middle, as in title.webp
    const my = Math.max(bottom + 8, L.safe.y + Math.floor(L.safe.h * 0.8) - Math.floor(blockH / 2));
    const mx = L.safe.x + Math.floor((L.safe.w - ms.w - sideW) / 2);
    const by0 = Math.min(my, L.safe.y + L.safe.h - blockH - 12);
    const y = by0 + Math.max(0, (blockH - ms.h) >> 1);
    defaultFocus(ui, 'title:menu:0');
    let hit = ui.menu('title:menu', mx, y, items, { rowH: rh });
    if (!fits) {
      const bx = mx + ms.w + 6, bw = ms.w;
      const by = by0 + Math.max(0, (blockH - colH) >> 1);
      for (let k = 3; k < MENU.length; k++) if (ui.button('title:menu:' + k, bx, by + (k - 3) * (bh + gap), bw, bh, up(MENU[k][1]))) hit = k;
    }
    if (!(s.app && s.app.unlocked)) {
      const blink = Math.floor((s.t || 0) * 2) % 2 === 0;
      if (blink || (s.app && s.app.reducedMotion)) text(ui, 'Press any key', L.safe.x + Math.floor(L.safe.w / 2), by0 + blockH + 4, { align: 'center', outline: true, id: 'title:press' });
    }
    if (hit < 0) return null;
    const id = MENU[hit][0];
    if (id === 'profile') { p.page = 'profile'; ui.setFocus(null); return null; }
    if (id === 'practice') return practiceAction();
    return { go: id === 'play' ? 'side' : id };
  },
};
export { textW };
