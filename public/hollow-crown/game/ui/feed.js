// Kill feed (BIBLE 13), package G5: kill notices at the right edge under the enemy portraits,
// killer's 12 px head, a small blade, victim's head, each for 8 s, newest at the top, at most 4.
//   createFeed() -> { push(e), draw(ui, layout, dt, touch), list, clear() }
// e: { killer: heroId | kind, victim: heroId | kind, killerTeam, victimTeam } (kind: 'tower', 'creep',
// 'cindermaw' ... draws a small mark in place of a head).
import { hudLayout, SIZES } from './hud-layout.js';
import { icon, idOf, N, SMALL_HEAD } from './widgets.js';
import { HERO_IDS } from '../content/heroes.js';

export const FEED_SECONDS = 8;
const LAY_O = { touch: undefined };
const TEAM_COLOR = [0xe8a15aff | 0, 0x5ff2e0ff | 0];

// One side of a notice: the 12 px head of a hero (SMALL_HEAD, painted at that size) or a team mark
// for a tower, creep or monster, in a 1 px ink box with a team color line under it (R4 P4E: 12 px heads).
const H = SMALL_HEAD;
function mark(ui, who, team, x, y, id) {
  ui.rect(x - 1, y - 1, H + 2, H + 2, N.ink);
  if (HERO_IDS.includes(who)) icon(ui, idOf('head12:', who), x, y, H, id);
  else { ui.rect(x, y, H, H, TEAM_COLOR[team] || N.grey); ui.rect(x + 3, y + 3, H - 6, H - 6, N.ink); }
  ui.rect(x, y + H, H, 1, TEAM_COLOR[team] || N.dim);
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
        mark(ui, e.victim, e.victimTeam, right - H - 1, y + 1, idOf(idOf('feed:', i), ':victim'));
        // blade between the two
        const by = y + 1 + (H >> 1) - 1;
        ui.rect(right - H - 14, by, 9, 2, N.ink); ui.rect(right - H - 13, by, 7, 1, N.text); ui.rect(right - H - 15, by - 1, 2, 4, N.gold);
        mark(ui, e.killer, e.killerTeam, right - 2 * H - 18, y + 1, idOf(idOf('feed:', i), ':killer'));
      }
      return r;
    },
  };
}
