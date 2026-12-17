// Title and player record. Row ids stay stable across layouts and input devices.
import { drawOpening } from './opening.js';
import { text, textW, fit } from '../widgets.js';
import { TITLE_MENU, FACTIONS, clock } from '../text.js';
import { HEROES } from '../../content/heroes.js';
import { profile } from '../../meta/profile.js';
import { backButton, heading } from './common.js';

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

export const screen = {
  id: 'title',
  draw(ui, L, s) {
    const p = s.params || (s.params = {});
    if (p.page === 'profile') return profilePage(ui, L, s);
    const hit = drawOpening(ui, L, s, MENU);
    if (hit < 0) return null;
    const id = MENU[hit][0];
    if (id === 'profile') { p.page = 'profile'; ui.setFocus(null); return null; }
    if (id === 'practice') return practiceAction();
    return { go: id === 'play' ? 'side' : id };
  },
};
export { textW };
