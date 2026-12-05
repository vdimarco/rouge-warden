// The mouse on the canvas menus (title, pause, codex, controls, settings, death, lot report).
//
//   framePoint(canvas, clientX, clientY, out?)   a page point to frame px (0..480, 0..270), through the letterbox
//   framePointIn(box, cw, ch, clientX, clientY, out?)   the same, pure: box is the canvas's client rect, cw x ch its
//                                                device px. Node tests use this one.
//   attachMenuPointer({ canvas, ui, target?, onMove?, onOk?, enabled? })   hover, click, right click and wheel
//                                                drive ui.pointer while a menu is open. Returns { sync, detach }.
//
// The renderer draws the 480 x 270 frame at the largest whole scale that fits the canvas's device px and centres it
// (render/target.js fitScale). CSS may scale the canvas box as well. So a page point is first made device px of the
// canvas, then the letterbox offset is taken away and the result is divided by the scale.
//
// While a menu is open, a mouse press on the page is the menu's. It is stopped in the capture phase on the window, so
// the game's own mouse listener (core/input.js: left click = attack) and the canvas aim never see it. The sound's
// gesture listener is on the window too, so it still hears the press. A release is never stopped: a button held
// down in play and let go in a menu must still be let go. Touch and pen go through the touch controls, as before.
import { fitScale } from '../render/target.js';
import { SCREEN_W as W, SCREEN_H as H } from './hud.js';

export function framePointIn(box, cw, ch, clientX, clientY, out = { x: 0, y: 0 }) {
  const dx = (clientX - box.left) * cw / box.width, dy = (clientY - box.top) * ch / box.height;
  const f = fitScale(cw, ch, W, H);
  out.x = (dx - f.x) / f.scale; out.y = (dy - f.y) / f.scale;
  return out;
}

export function framePoint(canvas, clientX, clientY, out = { x: 0, y: 0 }) {
  const b = canvas.getBoundingClientRect();
  if (!b.width || !b.height || !canvas.width || !canvas.height) return null;
  return framePointIn(b, canvas.width, canvas.height, clientX, clientY, out);
}

const isMouse = (e) => !e.pointerType || e.pointerType === 'mouse';
// A press on a page control (the arcade menu button, a link, a form field, a touch button) is not the menu's.
const onControl = (e) => !!(e.target && e.target.closest && e.target.closest('button, a, input, select, textarea, label, #hl-touch'));

export function attachMenuPointer(opts) {
  const { canvas, ui } = opts;
  const target = opts.target || window;
  const onMove = opts.onMove || (() => {}), onOk = opts.onOk || (() => {});
  const enabled = opts.enabled || (() => true);
  const at = { x: 0, y: 0 };
  let seen = false, lastMode = '', cursor = '';

  const setCursor = (c) => { if (c !== cursor) { cursor = c; canvas.style.cursor = c; } };
  const point = (e) => (framePoint(canvas, e.clientX, e.clientY, at) ? at : null);
  const report = (r) => { if (r === 'move') onMove(); else if (r) onOk(r); };
  // The pointer shape: a hand over a row that a click would choose, while a menu is open. The normal one in play.
  function refresh() {
    lastMode = ui.mode;
    if (!ui.blocking || !seen) { setCursor(''); return; }
    setCursor(ui.clickable(at.x, at.y) ? 'pointer' : '');
  }

  const move = (e) => {
    if (!isMouse(e) || !enabled()) return;
    const p = point(e);
    if (!p) return;
    seen = true;
    if (ui.blocking) report(ui.pointer('move', p.x, p.y));
    refresh();
  };
  const down = (e) => {
    if (!isMouse(e) || !enabled() || !ui.blocking || onControl(e)) return;
    const p = point(e);
    if (!p) return;
    seen = true;
    e.stopPropagation();
    if (e.button === 1 || e.button === 2) e.preventDefault();
    report(ui.pointer('down', p.x, p.y, e.button));
    refresh();
  };
  const wheel = (e) => {
    if (!enabled() || !ui.blocking) return;
    const p = point(e);
    if (!p || !e.deltaY) return;
    e.preventDefault();
    report(ui.pointer('wheel', p.x, p.y, e.deltaY > 0 ? 1 : -1));
    refresh();
  };
  target.addEventListener('pointermove', move, true);
  target.addEventListener('pointerdown', down, true);
  target.addEventListener('wheel', wheel, { capture: true, passive: false });
  return {
    // Once per tick: when the screen changed under a still mouse (a key opened a menu or closed it), fix the cursor.
    sync() { if (ui.mode !== lastMode) refresh(); },
    detach() {
      target.removeEventListener('pointermove', move, true);
      target.removeEventListener('pointerdown', down, true);
      target.removeEventListener('wheel', wheel, { capture: true });
      setCursor('');
    },
  };
}
