// Settings (BIBLE 16), package G5: volumes (master, music, effects), edge pan, quick cast, damage
// numbers, graphics level, shadows and reduced motion. Each change returns { setting: { key, value } };
// the screen runner stores it (game/ui/settings.js saves to localStorage at once).
// Desktop: sliders (left and right keys when focused) and check boxes. Touch: 44 css px - and +
// buttons and ON / OFF buttons. Landscape phones use two columns. s.app.settings holds the values.
// Actions: { setting }, { back: true }.
import { text, fit } from '../widgets.js';
import { SETTINGS, up } from '../text.js';
import { SETTINGS_DEFAULTS } from '../settings.js';
import { backButton, heading, isTouch, btnH, defaultFocus } from './common.js';

const CHOICES = ['low', 'medium', 'high'];

export const screen = {
  id: 'settings',
  draw(ui, L, s) {
    if (backButton(ui, L, 'settings:back') || ui.back) return { back: true };
    const top = heading(ui, L, 'Settings', { id: 'settings:heading' }) + 4;
    const v = { ...SETTINGS_DEFAULTS, ...((s.app && s.app.settings) || {}) };
    const S = L.safe, touch = isTouch(L), bh = btnH(L);
    const rh = touch ? bh + 3 : 13;
    const cols = (S.y + S.h - top) < SETTINGS.length * rh + 4 ? 2 : 1;
    const per = Math.ceil(SETTINGS.length / cols);
    const colW = Math.min(cols === 1 ? 220 : 180, Math.floor((S.w - 8 - (cols - 1) * 8) / cols));
    const x0 = S.x + Math.floor((S.w - (cols * colW + (cols - 1) * 8)) / 2);
    defaultFocus(ui, 'settings:' + SETTINGS[0].key + (touch ? ':minus' : ''));
    let act = null;
    const set = (key, value) => { if (!act && value !== v[key]) act = { setting: { key, value } }; };
    SETTINGS.forEach((row, i) => {
      const x = x0 + Math.floor(i / per) * (colW + 8), y = top + (i % per) * rh;
      const ctlW = touch ? Math.max(3 * bh + 4, 64) : 64;
      text(ui, fit(ui, row.label, colW - ctlW - 6), x, y + Math.floor((Math.min(rh, bh) - 7) / 2), { id: 'settings:label:' + row.key });
      const cx = x + colW - ctlW, id = 'settings:' + row.key;
      if (row.kind === 'slider') {
        const val = v[row.key];
        if (touch) {
          if (ui.button(id + ':minus', cx, y, bh, bh, '-')) set(row.key, Math.max(0, +(val - 0.1).toFixed(2)));
          const t = Math.round(val * 100) + '%';
          text(ui, t, cx + bh + Math.floor((ctlW - 2 * bh) / 2), y + Math.floor((bh - 7) / 2), { align: 'center', id: id + ':value' });
          if (ui.button(id + ':plus', cx + ctlW - bh, y, bh, bh, '+')) set(row.key, Math.min(1, +(val + 0.1).toFixed(2)));
        } else {
          const nv = ui.slider(id, cx, y + 1, ctlW - 22, val, { min: 0, max: 1, step: 0.1 });
          set(row.key, +nv.toFixed(2));
          ui.fonts.num.draw(ui.batch, String(Math.round(val * 100)), cx + ctlW - 16, y + 3, 0xbdb6a8ff, {});
        }
      } else if (row.kind === 'toggle') {
        if (touch) { if (ui.button(id, cx, y, ctlW, bh, v[row.key] ? 'ON' : 'OFF', { color: v[row.key] ? 'gold' : 'dim' })) set(row.key, !v[row.key]); }
        else set(row.key, ui.toggle(id, cx, y + 1, v[row.key], v[row.key] ? 'ON' : 'OFF'));
      } else {
        const cur = CHOICES.indexOf(v[row.key]);
        if (ui.button(id, cx, y, ctlW, touch ? bh : 11, up(v[row.key]), { color: 'gold' })) set(row.key, CHOICES[(cur + 1) % CHOICES.length]);
      }
    });
    return act;
  },
};
