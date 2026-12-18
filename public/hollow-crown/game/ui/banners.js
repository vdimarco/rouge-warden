// Event banners (BIBLE 13), package G5: centre-top notes for first blood, a tower falling, the boss
// slain, "Night falls", "Dawn breaks". One at a time, each for 2.5 s, the rest wait in a short queue.
//   createBanners() -> { push(kind, text, team), draw(ui, layout, dt, touch, place), current, clear() }
// place(rect) -> rect (optional): where the banner goes this frame (main.js moves it off the player's hero).
// kind: a key of text.js BANNER_TEXT ('double', 'triple', 'quad', 'shutdown', 'wipe', 'first-blood', 'tower', 'boss', 'guardian', 'night', 'dawn',
// 'finishing', 'victory', 'defeat'); text overrides the default words; team (0 or 1) picks the trim.
import { STREAKS } from '../content/streaks.js';
import { hudLayout } from './hud-layout.js';
import { N, text, textW, sigil } from './widgets.js';
import { bezel } from './touch-art.js';
import { BANNER_TEXT, FACTION_OF_TEAM, styleOf } from './text.js';

export const BANNER_SECONDS = 2.5;
// Kill-moment kinds (R4 P4E, M-MOMENTS; words in text.js BANNER_TEXT).
export const MOMENTS = new Set(['double', 'triple', 'quad', 'shutdown', 'wipe', 'revenge', 'rival', 'streak3', 'streak5', 'streak7']);
const FEATURE = new Set(['revenge', ...Object.keys(STREAKS)]);
const WELL = new Set(['well-ready', 'well-focus', 'well-contest']);
const priority = (kind) => FEATURE.has(kind) ? 3 : MOMENTS.has(kind) ? 2 : WELL.has(kind) ? 1 : 0;
const QUEUE = 4;
const LAY_O = { touch: undefined };

export function createBanners() {
  const queue = [];
  const note = { x: 0, y: 0, w: 0, h: 0 };
  let cur = null;
  function dismiss(kind, objective) {
    if (cur?.kind === kind && cur.objective === objective) cur = null;
    for (let i = queue.length - 1; i >= 0; i--)
      if (queue[i].kind === kind && queue[i].objective === objective) queue.splice(i, 1);
  }
  return {
    dismiss,
    get current() { return cur; },
    get queued() { return queue.length; },
    // who: a hero name added after the words when it fits (kill moments). Kill moments (MOMENTS) go to
    // the front of the queue and cut a calm banner (night, dawn) short: they are about this second.
    push(kind, words, team, who, objective) {
      const t = BANNER_TEXT[kind] || words || String(kind); // one text per kind (CR-game R1 12)
      const b = { kind, text: t, team, objective, t: 0, who: who || null, full: who ? t + ' - ' + who : t };
      // A capture or clash supersedes the invitation to that specific well.
      if (objective) for (const old of WELL) dismiss(old, objective);
      const rank = priority(kind);
      if (cur && rank > priority(cur.kind)) cur = null;
      let at = 0;
      while (at < queue.length && priority(queue[at].kind) >= rank) at++;
      queue.splice(at, 0, b);
      if (queue.length > QUEUE) queue.pop();
    },
    clear() { queue.length = 0; cur = null; },
    draw(ui, L, dt = 0, touch, place, reducedMotion = false) {
      if (!cur && queue.length) cur = queue.shift();
      if (!cur) return null;
      cur.t += dt;
      if (cur.t > BANNER_SECONDS) { cur = queue.shift() || null; if (!cur) return null; }
      LAY_O.touch = touch; let r = hudLayout(L, LAY_O).ui.banner;
      let words = cur.text;
      if (cur.who && textW(ui, cur.full) <= r.w - 8) words = cur.full;
      const w = textW(ui, words);
      const night = cur.kind === 'night';
      const moment = MOMENTS.has(cur.kind);
      const faction = cur.team === 0 || cur.team === 1 ? FACTION_OF_TEAM[cur.team] : null;
      // Fit short notices to their words *before* placing them around the player.
      if (touch) {
        note.w = Math.min(r.w, w + (faction ? 34 : 28));
        note.x = r.x + ((r.w - note.w) >> 1);
        note.y = r.y; note.h = r.h;
        r = note;
      }
      if (place) r = place(r);
      if (touch) {
        const trim = night ? N.sky : cur.team === 1 ? N.teal : N.gold;
        bezel(ui, r, 'banner', false, trim, N.navy);
        if (r.w - w >= 26) {
          const y = r.y + (r.h >> 1) - 1;
          // A tiny crown with a bright jewel at each free end.
          for (let side = faction ? 1 : 0; side <= 1; side++) {
            const x = side ? r.x + r.w - 8 : r.x + 7;
            ui.rect(x - 3, y, 7, 2, trim);
            ui.rect(x - 3, y - 2, 1, 2, trim);
            ui.rect(x + 3, y - 2, 1, 2, trim);
            ui.rect(x, y - 3, 1, 3, trim);
            ui.rect(x, y, 1, 1, N.cream);
            ui.rect(x - 2, y + 3, 5, 1, N.brass);
          }
        }
      } else ui.panel(r.x, r.y, r.w, r.h, { style: faction ? styleOf(faction) : 'plain', strip: true, id: 'banner' });
      const run = STREAKS[cur.kind];
      if (run) {
        const lit = reducedMotion ? run.count : 1 + Math.floor(cur.t / run.step);
        const y = r.y + r.h - 4, mid = r.x + (r.w >> 1);
        for (let i = 0; i < run.count; i++) {
          const x = mid + (i - (run.count >> 1)) * 7;
          const c = i < lit ? cur.team === 1 ? N.teal : N.gold : N.brass;
          ui.rect(x - 1, y, 3, 1, c);
          ui.rect(x, y - 1, 1, 3, c);
          if (i < lit) ui.rect(x, y, 1, 1, N.cream);
        }
      } else if (moment) ui.rect(r.x + 3, r.y + r.h - 4, r.w - 6, 1, 0xffd27aff);
      text(ui, words, r.x + Math.floor(r.w / 2), r.y + Math.floor((r.h - 7) / 2) + (touch ? 0 : 1), { align: 'center', color: night ? '#9fb8ff' : moment ? 'text' : 'gold', id: 'banner:text' });
      if (r.w - w > 30 && (cur.team === 0 || cur.team === 1)) sigil(ui, FACTION_OF_TEAM[cur.team], r.x + 10, r.y + Math.floor(r.h / 2), 4);
      return r;
    },
  };
}
