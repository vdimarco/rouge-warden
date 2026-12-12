// Helpers shared by the menu screens (package G5).
import { text, textW } from '../widgets.js';
import { up } from '../text.js';

// Touch layouts use 44 css px controls; desktop uses compact ones.
export const isTouch = (L) => L.name !== 'desktop';
export const btnH = (L) => (isTouch(L) ? Math.max(11, L.uiLen(44)) : Math.max(11, L.uiLen(30)));
// Desktop menu rows are at least 24 css px tall (R6 P6F: 22 at 1280x720 failed layout.e2e), at most 14 UI px.
export const rowH = (L) => (isTouch(L) ? Math.max(11, L.uiLen(44)) : Math.max(11, Math.min(14, Math.ceil(L.uiLen(24) - 1e-6))));

// A text button sized to its words (at least w). -> clicked
export function textButton(ui, L, id, x, y, words, o = {}) {
  const h = o.h || btnH(L), w = Math.max(o.w || 0, textW(ui, words) + 12, h);
  return ui.button(id, x, y, w, h, up(words), { style: o.style, disabled: o.disabled, color: o.color });
}
export const textButtonW = (ui, L, words, o = {}) => Math.max(o.w || 0, textW(ui, words) + 12, o.h || btnH(L));

// BACK in the top-left corner. -> clicked (Escape and pad B come through ui.back).
export function backButton(ui, L, id = 'back') {
  const h = btnH(L), w = Math.max(h, textW(ui, 'BACK') + 12);
  const a = L.anchor('top-left', w, h, { margin: 2 });
  return ui.button(id, a.x, a.y, w, h, 'BACK');
}

// Screen heading centred at the top. -> bottom y
export function heading(ui, L, words, o = {}) {
  const y = L.safe.y + (o.dy ?? 2) + Math.floor((btnH(L) - 7) / 2);
  text(ui, words, L.safe.x + Math.floor(L.safe.w / 2), y, { align: 'center', color: o.color || 'gold', outline: true, id: o.id || 'heading' });
  return L.safe.y + 2 + btnH(L);
}

// Set the default focus once a screen shows (keyboard and pad start somewhere useful).
export function defaultFocus(ui, id) { if (!ui.focus) ui.setFocus(id); }

// Lines of text wrapped to w UI px (word font). -> array of lines
export function wrap(ui, words, w) {
  const out = [];
  let line = '';
  for (const wd of up(words).split(/\s+/)) {
    const t = line ? line + ' ' + wd : wd;
    if (line && ui.fonts.word.measure(t).w > w) { out.push(line); line = wd; } else line = t;
  }
  if (line) out.push(line);
  return out;
}
