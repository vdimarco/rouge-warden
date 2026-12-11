// Pause (BIBLE 16 step 10), package G5: Resume, Settings, How to play, Surrender (from 8:00) and
// Quit to title, in one menu panel over the stopped match. Escape or pad B resumes.
// s.params.time (or s.app.time): match time in seconds, for the surrender rule.
// Actions: { resume: true }, { go: 'settings' }, { go: 'howto' }, { surrender: true }, { quit: true }.
// On touch devices with the Fullscreen API (s.app.fullscreen: 'enter' or 'leave'; Mobile package) a
// FULL SCREEN row comes after Resume: { fullscreen: true }.
import { text } from '../widgets.js';
import { clock } from '../text.js';
import { rowH, defaultFocus } from './common.js';

export const SURRENDER_FROM = 8 * 60;

export const screen = {
  id: 'pause',
  draw(ui, L, s) {
    if (ui.back) return { resume: true };
    const time = (s.params && s.params.time) ?? (s.app && s.app.time) ?? 0;
    const canSurrender = time >= SURRENDER_FROM;
    const fs = s.app && s.app.fullscreen;
    const items = ['RESUME', 'SETTINGS', 'HOW TO PLAY', canSurrender ? 'SURRENDER' : 'SURRENDER AT ' + clock(SURRENDER_FROM), 'QUIT TO TITLE'];
    if (fs) items.splice(1, 0, fs === 'leave' ? 'LEAVE FULL SCREEN' : 'FULL SCREEN');
    const rh = rowH(L), ms = ui.menuSize(items, { rowH: rh });
    const x = L.safe.x + Math.floor((L.safe.w - ms.w) / 2), y = L.safe.y + Math.floor((L.safe.h - ms.h) / 2) + 6;
    ui.label('PAUSED', L.safe.x + Math.floor(L.safe.w / 2), Math.max(L.safe.y + 2, y - 26), { font: 'title', bevel: true, align: 'center', id: 'pause:title' });
    defaultFocus(ui, 'pause:menu:0');
    const hit = ui.menu('pause:menu', x, y, items, { rowH: rh });
    if (time > 0) text(ui, clock(time), L.safe.x + Math.floor(L.safe.w / 2), Math.min(L.safe.y + L.safe.h - 9, y + ms.h + 4), { align: 'center', color: 'dim', outline: true, id: 'pause:time' });
    if (fs && hit === 1) return { fullscreen: true };
    switch (fs && hit > 1 ? hit - 1 : hit) {
      case 0: return { resume: true };
      case 1: return { go: 'settings' };
      case 2: return { go: 'howto' };
      case 3: return canSurrender ? { surrender: true } : null;
      case 4: return { quit: true };
      default: return null;
    }
  },
};
