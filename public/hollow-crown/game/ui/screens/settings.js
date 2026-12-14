// Settings (BIBLE 16), package G5: volumes (master, music, effects), edge pan, quick cast, damage
// numbers, graphics level, pixel size, lights cap, shadows, reduced motion, the colorblind cue (R5 P5F)
// and a Keys page.
// Each change returns { setting: { key, value } }; the screen runner stores it (game/ui/settings.js
// saves to localStorage at once).
// Desktop: sliders (left and right keys when focused), check boxes and choice buttons. Touch: 44 css px
// - and + buttons, ON / OFF buttons and choice buttons. Landscape phones use two columns.
// s.app.settings holds the values. Actions: { setting }, { back: true }, { go: 'settings', params: { page: 'keys' } }.
//
// Keys page (s.params.page === 'keys'): one row per action of text.js KEY_ACTIONS with its key. Pick a
// row, then press the new key; Escape (or pad B) stops waiting. It uses the E9 remap API on s.app.keys
// (engine/input createActions: keymap, remap, reset, save), so the key is saved under
// 'hollow-crown:keys' at once. Actions: { keys: { action, code, swapped } }, { keys: { reset: true } }.
import { text, fit } from '../widgets.js';
import { SETTINGS, KEY_ACTIONS, keyName, up } from '../text.js';
import { SETTINGS_DEFAULTS, pixelSizeShown } from '../settings.js';
import { backButton, heading, isTouch, btnH, defaultFocus, textButton, textButtonW } from './common.js';

// 'auto' of Auto attack reads TOUCH: on for touch screens only.
const choiceWord = (v, key) => (key === 'autoAttack' && v === 'auto' ? 'TOUCH' : up(String(v)));

// Key capture while a row waits for a key. One window listener; it keeps the last code pressed.
const cap = { on: false, code: null, installed: false };
function installCapture() {
  if (cap.installed || typeof window === 'undefined' || !window.addEventListener) return;
  cap.installed = true;
  window.addEventListener('keydown', (e) => { if (cap.on && !cap.code) cap.code = e.code || e.key || null; }, true);
}

function keysPage(ui, L, s) {
  const p = s.params;
  const keys = s.app && s.app.keys;
  if (p.waiting && (ui.back || cap.code === 'Escape')) { p.waiting = null; cap.on = false; cap.code = null; return null; }
  if (backButton(ui, L, 'keys:back') || ui.back) { cap.on = false; return { back: true }; }
  const top = heading(ui, L, 'Keys', { id: 'keys:heading' }) + 2;
  const S = L.safe, touch = isTouch(L), bh = btnH(L);
  const rh = touch ? bh + 2 : 12;
  let act = null;
  // A key came while waiting: bind it, save, and skip clicks this frame (Enter may also activate).
  let skip = false;
  if (p.waiting && cap.code) {
    const code = cap.code;
    cap.code = null; cap.on = false;
    const res = keys ? keys.remap(p.waiting, code) : { ok: false };
    if (res.ok && keys.save) keys.save();
    act = { keys: { action: p.waiting, code, ok: !!res.ok, swapped: res.swapped || null } };
    ui.setFocus('keys:' + p.waiting);
    p.waiting = null; skip = true;
  }
  const map = keys ? keys.keymap : {};
  const footH = bh + 4;
  const cols = S.w >= 2 * 150 + 8 ? 2 : 1;
  const perCol = Math.max(1, Math.min(Math.ceil(KEY_ACTIONS.length / cols), Math.floor((S.y + S.h - top - footH - 10) / rh)));
  const per = perCol * cols, pages = Math.ceil(KEY_ACTIONS.length / per);
  p.keyPage = Math.max(0, Math.min(pages - 1, p.keyPage | 0));
  const colW = Math.min(180, Math.floor((S.w - 8 - (cols - 1) * 8) / cols));
  const x0 = S.x + Math.floor((S.w - (cols * colW + (cols - 1) * 8)) / 2);
  const first = p.keyPage * per;
  defaultFocus(ui, 'keys:' + KEY_ACTIONS[first][0]);
  for (let i = first; i < Math.min(KEY_ACTIONS.length, first + per); i++) {
    const [action, label] = KEY_ACTIONS[i], k = i - first;
    const x = x0 + Math.floor(k / perCol) * (colW + 8), y = top + (k % perCol) * rh;
    const ctlW = touch ? Math.max(64, 2 * bh) : 56;
    text(ui, fit(ui, label, colW - ctlW - 6), x, y + Math.floor((Math.min(rh, bh) - 7) / 2), { id: 'keys:label:' + action });
    const waiting = p.waiting === action;
    const word = waiting ? '...' : keyName((map[action] || [])[0]);
    const clicked = ui.button('keys:' + action, x + colW - ctlW, y, ctlW, touch ? bh : 11, fit(ui, word, ctlW - 4), { color: waiting ? 'enemy' : 'gold' });
    if (clicked && !skip && keys) { p.waiting = action; cap.on = true; cap.code = null; installCapture(); }
  }
  const by = S.y + S.h - bh - 2;
  if (pages > 1) {
    if (textButton(ui, L, 'keys:prev', x0, by, 'Prev', { disabled: p.keyPage === 0 }) && !skip) p.keyPage--;
    const nw = textButtonW(ui, L, 'Next');
    if (textButton(ui, L, 'keys:next', x0 + cols * colW + (cols - 1) * 8 - nw, by, 'Next', { disabled: p.keyPage >= pages - 1 }) && !skip) p.keyPage++;
  }
  const rw = textButtonW(ui, L, 'Reset');
  if (textButton(ui, L, 'keys:reset', S.x + Math.floor((S.w - rw) / 2), by, 'Reset') && !skip && keys) {
    keys.reset(); if (keys.save) keys.save(); act = { keys: { reset: true } };
  }
  if (p.waiting) text(ui, 'Press a key. Esc stops.', S.x + Math.floor(S.w / 2), by - 10, { align: 'center', color: 'dim', id: 'keys:hint' });
  else if (!keys) text(ui, 'Keys need a keyboard.', S.x + Math.floor(S.w / 2), by - 10, { align: 'center', color: 'dim', id: 'keys:hint' });
  return act;
}

// R5 P5F (M-META): the colorblind team cue (a toggle, ui/settings.js `colorblind`) is the last row, after the
// Keys page, so the rows before it keep their pages on short screens. text.js SETTINGS is shared; the row
// is added here so the settings contract keeps its list.
// Auto attack (phone controls, 2026-12-14) goes before it: TOUCH (default: on for touch screens, off with a
// mouse), ON or OFF.
export const ROWS = [...SETTINGS, { key: 'autoAttack', label: 'Auto attack', kind: 'choice', options: ['auto', 'on', 'off'] }, { key: 'colorblind', label: 'Colorblind cue', kind: 'toggle' }];

export const screen = {
  id: 'settings',
  draw(ui, L, s) {
    if (s.params && s.params.page === 'keys') return keysPage(ui, L, s);
    if (backButton(ui, L, 'settings:back') || ui.back) return { back: true };
    const top = heading(ui, L, 'Settings', { id: 'settings:heading' }) + 4;
    const v = { ...SETTINGS_DEFAULTS, ...((s.app && s.app.settings) || {}) };
    const S = L.safe, touch = isTouch(L), bh = btnH(L);
    let rh = touch ? bh + 3 : 13;
    // Columns and pages (Mobile package): two columns only where a label and its control fit in one;
    // rows that do not fit the height go to pages with Prev and Next, so no label is cut.
    const ctlW = touch ? Math.max(3 * bh + 4, 64) : 64;
    let labelW = 0;
    for (const row of ROWS) labelW = Math.max(labelW, ui.fonts.word.measure(up(row.label)).w);
    const needW = labelW + 6 + ctlW;
    const room = S.y + S.h - top;
    const two = 2 * needW + 8 <= S.w - 8;
    // R5 P5F: with the colorblind row, tighten the gap between touch rows (down to 1 UI px; the buttons keep
    // their 44 css px) when that keeps every row on one page.
    if (touch) for (const g of [2, 1]) { const c = two ? 2 : 1; if (Math.ceil(ROWS.length / c) * rh + 4 <= room) break; if (Math.ceil(ROWS.length / c) * (bh + g) + 4 <= room) { rh = bh + g; break; } }
    let cols = room < ROWS.length * rh + 4 && two ? 2 : 1;
    let per = Math.ceil(ROWS.length / cols), pages = 1;
    if (per * rh + 4 > room) { per = Math.max(1, Math.floor((room - bh - 6) / rh)); pages = Math.ceil(ROWS.length / (per * cols)); }
    const p = s.params || (s.params = {});
    p.setPage = Math.max(0, Math.min(pages - 1, p.setPage | 0));
    const first = p.setPage * per * cols, list = ROWS.slice(first, first + per * cols);
    const colW = Math.min(cols === 1 ? 220 : 180, Math.max(needW, Math.floor((S.w - 8 - (cols - 1) * 8) / cols)));
    const x0 = S.x + Math.floor((S.w - (cols * colW + (cols - 1) * 8)) / 2);
    defaultFocus(ui, 'settings:' + list[0].key + (touch && list[0].kind === 'slider' ? ':minus' : ''));
    let act = null, note = null;
    const set = (key, value) => { if (!act && value !== v[key]) act = { setting: { key, value } }; };
    if (pages > 1) {
      const by = S.y + S.h - bh - 2, tw = textButtonW(ui, L, 'Next');
      if (textButton(ui, L, 'settings:prev', x0, by, 'Prev', { disabled: p.setPage === 0 })) p.setPage--;
      if (textButton(ui, L, 'settings:next', x0 + cols * colW + (cols - 1) * 8 - tw, by, 'Next', { disabled: p.setPage >= pages - 1 })) p.setPage++;
      text(ui, `${p.setPage + 1}/${pages}`, S.x + Math.floor(S.w / 2), by + Math.floor((bh - 7) / 2), { align: 'center', color: 'dim', id: 'settings:page' });
    }
    list.forEach((row, i) => {
      const x = x0 + Math.floor(i / per) * (colW + 8), y = top + (i % per) * rh;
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
      } else if (row.kind === 'page') {
        if (ui.button(id, cx, y, ctlW, touch ? bh : 11, 'OPEN', { color: 'gold' }) && !act) act = { go: 'settings', params: { page: row.key } };
      } else {
        const opts = row.options, cur = opts.indexOf(v[row.key]);
        // Pixel size on Low graphics: the word is what the frame draws (Low keeps the classic grid, so a
        // 'fine' choice draws 'medium'), dim, with a note below the rows; a click still steps the saved choice.
        const px = row.key === 'pixelSize' ? pixelSizeShown(v.graphics, v[row.key]) : null;
        if (px && px.note) note = px.note;
        const word = choiceWord(px ? px.shown : v[row.key], row.key);
        if (ui.button(id, cx, y, ctlW, touch ? bh : 11, word, { color: px && px.note ? 'dim' : 'gold' })) set(row.key, opts[(cur + 1) % opts.length]);
      }
    });
    if (note) {
      // Under the last row when there is room above the page buttons, else beside the heading row's end.
      const rowsEnd = top + per * rh + 2, ny = pages > 1 ? S.y + S.h - bh - 12 : Math.min(rowsEnd, S.y + S.h - 9);
      if (ny >= rowsEnd - 2) text(ui, fit(ui, note, S.w - 8), S.x + Math.floor(S.w / 2), ny, { align: 'center', color: 'dim', id: 'settings:note' });
    }
    return act;
  },
};
