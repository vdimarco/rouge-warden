// Event banners (BIBLE 13), package G5: centre-top notes for first blood, a tower falling, the boss
// slain, "Night falls", "Dawn breaks". One at a time, each for 2.5 s, the rest wait in a short queue.
//   createBanners() -> { push(kind, text, team), draw(ui, layout, dt, touch, place), current, clear() }
// place(rect) -> rect (optional): where the banner goes this frame (main.js moves it off the player's hero).
// kind: a key of text.js BANNER_TEXT ('double', 'triple', 'quad', 'shutdown', 'wipe', 'first-blood', 'tower', 'boss', 'guardian', 'night', 'dawn',
// 'finishing', 'victory', 'defeat'); text overrides the default words; team (0 or 1) picks the trim.
import { hudLayout } from './hud-layout.js';
import { text, textW, sigil } from './widgets.js';
import { BANNER_TEXT, FACTION_OF_TEAM, styleOf } from './text.js';

export const BANNER_SECONDS = 2.5;
// Kill-moment kinds (R4 P4E, M-MOMENTS; words in text.js BANNER_TEXT).
export const MOMENTS = new Set(['double', 'triple', 'quad', 'shutdown', 'wipe']);
const QUEUE = 4;
const LAY_O = { touch: undefined };

export function createBanners() {
  const queue = [];
  let cur = null;
  return {
    get current() { return cur; },
    get queued() { return queue.length; },
    // who: a hero name added after the words when it fits (kill moments). Kill moments (MOMENTS) go to
    // the front of the queue and cut a calm banner (night, dawn) short: they are about this second.
    push(kind, words, team, who) {
      const t = BANNER_TEXT[kind] || words || String(kind); // one text per kind (CR-game R1 12)
      const b = { kind, text: t, team, t: 0, who: who || null, full: who ? t + ' - ' + who : t };
      if (MOMENTS.has(kind)) {
        if (cur && !MOMENTS.has(cur.kind)) { queue.unshift(cur); cur = null; }
        let at = 0;
        while (at < queue.length && MOMENTS.has(queue[at].kind)) at++;
        queue.splice(at, 0, b);
        if (queue.length > QUEUE) queue.pop();
        return;
      }
      if (queue.length >= QUEUE) queue.shift();
      queue.push(b);
    },
    clear() { queue.length = 0; cur = null; },
    draw(ui, L, dt = 0, touch, place) {
      if (!cur && queue.length) cur = queue.shift();
      if (!cur) return null;
      cur.t += dt;
      if (cur.t > BANNER_SECONDS) { cur = queue.shift() || null; if (!cur) return null; }
      LAY_O.touch = touch; let r = hudLayout(L, LAY_O).ui.banner;
      if (place) r = place(r);
      const style = cur.team === 0 || cur.team === 1 ? styleOf(FACTION_OF_TEAM[cur.team]) : 'plain';
      ui.panel(r.x, r.y, r.w, r.h, { style, strip: true, id: 'banner' });
      let words = cur.text;
      if (cur.who && textW(ui, cur.full) <= r.w - 8) words = cur.full;
      const w = textW(ui, words);
      const night = cur.kind === 'night';
      const moment = MOMENTS.has(cur.kind);
      if (moment) { ui.rect(r.x + 3, r.y + r.h - 4, r.w - 6, 1, 0xffd27aff); }
      text(ui, words, r.x + Math.floor(r.w / 2), r.y + Math.floor((r.h - 7) / 2) + 1, { align: 'center', color: night ? '#9fb8ff' : moment ? 'text' : 'gold', id: 'banner:text' });
      if (r.w - w > 30 && (cur.team === 0 || cur.team === 1)) sigil(ui, FACTION_OF_TEAM[cur.team], r.x + 10, r.y + Math.floor(r.h / 2), 4);
      return r;
    },
  };
}
