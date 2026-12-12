// Pause (BIBLE 16 step 10), package G5: Resume, Settings, How to play, Surrender (from 8:00) and
// Quit to title, in one menu panel over the stopped match. Escape or pad B resumes.
// s.params.time (or s.app.time): match time in seconds, for the surrender rule.
// Actions: { resume: true }, { go: 'settings' }, { go: 'howto' }, { surrender: true }, { quit: true }.
// On touch devices with the Fullscreen API (s.app.fullscreen: 'enter' or 'leave'; Mobile package) a
// full-screen button (44 css px, four corner marks) sits in the top-right corner: { fullscreen: true }.
import { text, cn } from '../widgets.js';
import { clock } from '../text.js';
import { rowH, btnH, defaultFocus } from './common.js';
import { ECONOMY } from '../../content/economy.js';

export const SURRENDER_FROM = ECONOMY.surrenderFrom;

export const screen = {
  id: 'pause',
  draw(ui, L, s) {
    if (ui.back) return { resume: true };
    const time = (s.params && s.params.time) ?? (s.app && s.app.time) ?? 0;
    const canSurrender = time >= SURRENDER_FROM;
    const fs = s.app && s.app.fullscreen;
    const items = ['RESUME', 'SETTINGS', 'HOW TO PLAY', canSurrender ? 'SURRENDER' : 'SURRENDER AT ' + clock(SURRENDER_FROM), 'QUIT TO TITLE'];
    const rh = rowH(L), ms = ui.menuSize(items, { rowH: rh });
    const x = L.safe.x + Math.floor((L.safe.w - ms.w) / 2), y = L.safe.y + Math.floor((L.safe.h - ms.h) / 2) + 6;
    ui.label('PAUSED', L.safe.x + Math.floor(L.safe.w / 2), Math.max(L.safe.y + 2, y - 26), { font: 'title', bevel: true, align: 'center', id: 'pause:title' });
    defaultFocus(ui, 'pause:menu:0');
    const hit = ui.menu('pause:menu', x, y, items, { rowH: rh });
    if (time > 0) {
      // under the menu, or (short screens, Mobile package) in the top-left corner
      if (y + ms.h + 4 + 9 <= L.safe.y + L.safe.h) text(ui, clock(time), L.safe.x + Math.floor(L.safe.w / 2), y + ms.h + 4, { align: 'center', color: 'dim', outline: true, id: 'pause:time' });
      else text(ui, clock(time), L.safe.x + 4, L.safe.y + 4, { color: 'dim', outline: true, id: 'pause:time' });
    }
    if (fs) {
      const b = btnH(L), a = L.anchor('top-right', b, b, { margin: 2 });
      if (ui.button('pause:fullscreen', a.x, a.y, b, b, null)) return { fullscreen: true };
      const c = cn(fs === 'leave' ? 'gold' : 'text'), x0 = a.x + 5, y0 = a.y + 5, x1 = a.x + b - 8, y1 = a.y + b - 8;
      for (const [x, y, dx, dy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
        ui.rect(dx > 0 ? x : x - 1, y, 4, 1, c); ui.rect(dx > 0 ? x : x + 2, dy > 0 ? y : y - 2, 1, 3, c);
      }
    }
    switch (hit) {
      case 0: return { resume: true };
      case 1: return { go: 'settings' };
      case 2: return { go: 'howto' };
      case 3: return canSurrender ? { surrender: true } : null;
      case 4: return { quit: true };
      default: return null;
    }
  },
};
