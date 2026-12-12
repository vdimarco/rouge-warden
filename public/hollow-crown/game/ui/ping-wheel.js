// Touch ping wheel (R5 P5D, M-PINGS): hold a finger still on the world (or the minimap) for HOLD_S and a
// wheel of three flares opens over it: Gather in the middle, Danger to the left, On my way to the right.
// Slide to one and lift to drop it where the hold began; lift without sliding drops Gather; slide down
// past the finger to drop nothing. While the wheel is open, the touch controls never see that finger
// (filter() swaps its events for one pointercancel), so the hold neither moves the hero nor taps.
//   createPingWheel({ allowed(x, y) -> bool (css px), hold }) -> {
//     update(input, dt) -> { kind, x, y } (css px of the hold) when a flare is dropped, else null,
//     filter(events) -> events for the touch controls, draw(ui, L), open (bool), choice }
// Buttons are at least 44 css px on the shorter side (repo touch rule).
export const HOLD_S = 0.45; // s of a still finger before the wheel opens
const DEAD = 10; // css px a finger may drift during the hold
const PICK = 22; // css px from the hold point before a slide picks a side
const BTN = 48; // css px button size
export const WHEEL_KINDS = Object.freeze(['danger', 'gather', 'omw']);
const LABEL = { danger: 'DANGER', gather: 'GATHER', omw: 'ON MY WAY' };
const COLOR = { danger: 0xff4b4bff, gather: 0xffd27aff, omw: 0x5fd85fff }; // UI_COLORS enemy, gold, ally (the HUD palette)

export function createPingWheel(opts = {}) {
  const allowed = opts.allowed || (() => true);
  const hold = opts.hold ?? HOLD_S;
  let cand = null; // { id, x0, y0, x, y, t, open, cancelled }
  const owned = new Set(); // pointer ids the wheel took from the touch controls
  let cancelOut = -1; // a pointer id whose pointercancel the touch controls still need
  const filtered = [];
  const wheel = {
    get open() { return !!(cand && cand.open); },
    get choice() { return cand && cand.open ? pick(cand) : null; },
    update(input, dt) {
      let drop = null;
      for (const ev of input.events) {
        if (!ev.type.startsWith('pointer') || ev.ptype !== 'touch') continue;
        const kind = ev.type.slice(7);
        if (kind === 'down') {
          if (!cand && allowed(ev.x, ev.y)) cand = { id: ev.id, x0: ev.x, y0: ev.y, x: ev.x, y: ev.y, t: 0, open: false };
          continue;
        }
        if (!cand || ev.id !== cand.id) continue;
        cand.x = ev.x; cand.y = ev.y;
        if (kind === 'move') { if (!cand.open && Math.hypot(cand.x - cand.x0, cand.y - cand.y0) > DEAD) cand = null; continue; }
        // up or cancel
        if (cand.open && kind === 'up') { const k = pick(cand); if (k) drop = { kind: k, x: cand.x0, y: cand.y0 }; }
        cand = null;
      }
      if (cand && !cand.open) {
        cand.t += dt;
        if (cand.t >= hold) { cand.open = true; owned.add(cand.id); cancelOut = cand.id; }
      }
      return drop;
    },
    // The frame's raw events without the wheel's finger, plus one pointercancel for it when it opened.
    filter(events) {
      filtered.length = 0;
      for (const ev of events) {
        if (ev.type.startsWith('pointer') && ev.ptype === 'touch' && owned.has(ev.id)) {
          if (ev.type === 'pointerup' || ev.type === 'pointercancel') owned.delete(ev.id);
          continue;
        }
        filtered.push(ev);
      }
      if (cancelOut >= 0) { filtered.push({ type: 'pointercancel', id: cancelOut, ptype: 'touch', x: 0, y: 0, button: 0, buttons: 0, shift: false, ctrl: false }); cancelOut = -1; }
      return filtered;
    },
    // Three buttons over the hold point (UI px through L.toUi), the chosen one lit.
    draw(ui, L) {
      if (!cand || !cand.open || !L || !L.toUi) return;
      const ch = pick(cand);
      for (const k of WHEEL_KINDS) {
        const c = center(cand, k, L);
        const [x0, y0] = L.toUi(c[0] - BTN / 2, c[1] - BTN / 2), [x1, y1] = L.toUi(c[0] + BTN / 2, c[1] + BTN / 2);
        const x = Math.floor(x0), y = Math.floor(y0), w = Math.ceil(x1 - x0), h = Math.ceil(y1 - y0);
        ui.panel(x, y, w, h, { style: 'plain', id: 'ping:' + k });
        ui.rect(x + 2, y + 2, w - 4, 2, COLOR[k]);
        if (k === ch) { ui.rect(x, y, w, 1, COLOR[k]); ui.rect(x, y + h - 1, w, 1, COLOR[k]); ui.rect(x, y, 1, h, COLOR[k]); ui.rect(x + w - 1, y, 1, h, COLOR[k]); }
        ui.label(LABEL[k], x + Math.floor(w / 2), y + Math.floor(h / 2) - 3, { align: 'center', color: k === ch ? 'gold' : 'text', id: 'ping:label:' + k });
      }
    },
  };
  // Button centres in css px: kept on screen, above the finger.
  function center(c, k, L) {
    const dx = k === 'danger' ? -BTN - 8 : k === 'omw' ? BTN + 8 : 0, dy = k === 'gather' ? -BTN - 16 : -BTN + 4;
    const s = L.cssSafe || { x: 0, y: 0, w: 1e9, h: 1e9 };
    const x = Math.max(s.x + BTN / 2, Math.min(s.x + s.w - BTN / 2, c.x0 + dx));
    const y = Math.max(s.y + BTN / 2, Math.min(s.y + s.h - BTN / 2, c.y0 + dy));
    return [x, y];
  }
  function pick(c) {
    const dx = c.x - c.x0, dy = c.y - c.y0;
    if (Math.hypot(dx, dy) < PICK) return 'gather';
    if (dy > PICK && Math.abs(dy) > Math.abs(dx)) return null; // down: drop nothing
    if (Math.abs(dx) > Math.abs(dy) * 0.6) return dx < 0 ? 'danger' : 'omw';
    return 'gather';
  }
  return wheel;
}
