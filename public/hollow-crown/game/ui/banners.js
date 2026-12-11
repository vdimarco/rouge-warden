// Event banners (BIBLE 13), package G5: centre-top notes for first blood, a tower falling, the boss
// slain, "Night falls", "Dawn breaks". One at a time, each for 2.5 s, the rest wait in a short queue.
//   createBanners() -> { push(kind, text, team), draw(ui, layout, dt, touch), current, clear() }
// kind: a key of text.js BANNER_TEXT ('first-blood', 'tower', 'boss', 'guardian', 'night', 'dawn',
// 'finishing', 'victory', 'defeat'); text overrides the default words; team (0 or 1) picks the trim.
import { hudLayout } from './hud-layout.js';
import { text, textW, sigil } from './widgets.js';
import { BANNER_TEXT, FACTION_OF_TEAM, styleOf } from './text.js';

export const BANNER_SECONDS = 2.5;
const QUEUE = 4;
const LAY_O = { touch: undefined };

export function createBanners() {
  const queue = [];
  let cur = null;
  return {
    get current() { return cur; },
    get queued() { return queue.length; },
    push(kind, words, team) {
      const t = BANNER_TEXT[kind] || words || String(kind); // one text per kind (CR-game R1 12)
      if (queue.length >= QUEUE) queue.shift();
      queue.push({ kind, text: t, team, t: 0 });
    },
    clear() { queue.length = 0; cur = null; },
    draw(ui, L, dt = 0, touch) {
      if (!cur && queue.length) cur = queue.shift();
      if (!cur) return null;
      cur.t += dt;
      if (cur.t > BANNER_SECONDS) { cur = queue.shift() || null; if (!cur) return null; }
      LAY_O.touch = touch; const r = hudLayout(L, LAY_O).ui.banner;
      const style = cur.team === 0 || cur.team === 1 ? styleOf(FACTION_OF_TEAM[cur.team]) : 'plain';
      ui.panel(r.x, r.y, r.w, r.h, { style, strip: true, id: 'banner' });
      const w = textW(ui, cur.text);
      const night = cur.kind === 'night';
      text(ui, cur.text, r.x + Math.floor(r.w / 2), r.y + Math.floor((r.h - 7) / 2) + 1, { align: 'center', color: night ? '#9fb8ff' : 'gold', id: 'banner:text' });
      if (r.w - w > 30 && (cur.team === 0 || cur.team === 1)) sigil(ui, FACTION_OF_TEAM[cur.team], r.x + 10, r.y + Math.floor(r.h / 2), 4);
      return r;
    },
  };
}
