// Kill feed (BIBLE 13), package G5: kill notices at the right edge under the enemy portraits,
// killer's head, a small blade, victim's head, each for 8 s, newest at the top, at most 4.
//   createFeed() -> { push(e), draw(ui, layout, dt, touch), list, clear() }
// e: { killer: heroId | kind, victim: heroId | kind, killerTeam, victimTeam } (kind: 'tower', 'creep',
// 'cindermaw' ... draws a small mark in place of a head).
import { hudLayout, SIZES } from './hud-layout.js';
import { icon, idOf, N } from './widgets.js';
import { HERO_IDS } from '../content/heroes.js';

export const FEED_SECONDS = 8;
const LAY_O = { touch: undefined };
const TEAM_COLOR = [0xe8a15aff | 0, 0x5ff2e0ff | 0];

function mark(ui, who, team, x, y, id) {
  ui.rect(x - 1, y - 1, 10, 10, N.ink);
  if (HERO_IDS.includes(who)) icon(ui, idOf('head:', who), x, y, 8, id);
  else { ui.rect(x, y, 8, 8, TEAM_COLOR[team] || N.grey); ui.rect(x + 2, y + 2, 4, 4, N.ink); }
  ui.rect(x, y + 8, 8, 1, TEAM_COLOR[team] || N.dim);
}

export function createFeed() {
  const list = [];
  return {
    list,
    push(e) { list.unshift({ ...e, t: 0 }); if (list.length > SIZES.feed.lines) list.length = SIZES.feed.lines; },
    clear() { list.length = 0; },
    draw(ui, L, dt = 0, touch) {
      for (let i = 0; i < list.length; i++) list[i].t += dt;
      while (list.length && list[list.length - 1].t > FEED_SECONDS) list.pop();
      if (!list.length) return null;
      LAY_O.touch = touch; const r = hudLayout(L, LAY_O).ui.feed;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        const y = r.y + i * SIZES.feed.lineH, right = r.x + r.w;
        mark(ui, e.victim, e.victimTeam, right - 9, y + 1, idOf(idOf('feed:', i), ':victim'));
        // blade between the two
        ui.rect(right - 22, y + 4, 9, 2, N.ink); ui.rect(right - 21, y + 4, 7, 1, N.text); ui.rect(right - 23, y + 3, 2, 4, N.gold);
        mark(ui, e.killer, e.killerTeam, right - 34, y + 1, idOf(idOf('feed:', i), ':killer'));
      }
      return r;
    },
  };
}
