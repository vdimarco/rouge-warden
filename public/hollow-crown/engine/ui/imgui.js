// Immediate-mode pixel UI (ARCHITECTURE 2.10). Call begin(frame), then widgets, then end().
// Widgets take UI pixel rects (see layout.js). Hot is the widget under the pointer, active is the
// one being pressed; a click is a release over the active widget. Focusable widgets (buttons,
// toggles, sliders, list rows, grid cells) form a focus ring: arrows (or pad D-pad `nav`
// commands) move focus to the nearest widget in that direction, Enter or Space (or pad
// `confirm`) activates it. Every widget drawn is recorded in `ui.widgets` with its rect, for
// layout and overlap checks.
import { createBatch, rgba, SWEEP_STEPS } from './batch.js';
import { fontWords, fontNumbers, fontTitle } from './font.js';
import { drawFrame, UI_COLORS } from './frames.js';

const NAV_KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const ACTIVATE_KEYS = new Set(['Enter', 'NumpadEnter', 'Space']);
// Menu cursor: a 6 x 5 arrow (title.webp), drawn as rects.
const CURSOR = ['...#..', '#####.', '######', '#####.', '...#..'];
const CURSOR_W = 6;
const col = (c, a = 1) => (typeof c === 'number' ? c : rgba(UI_COLORS[c] || c, a));
const NO_OPTS = Object.freeze({}); // shared empty options (no object per call; R2 GFX-perf)
// Row and cell ids 'id:i', made once (string concatenation per row per frame was UI garbage).
const subIds = new Map();
function subId(id, i) {
  let a = subIds.get(id);
  if (!a) { a = []; subIds.set(id, a); }
  return a[i] || (a[i] = id + ':' + i);
}

// renderer: a batch from createBatch, or a GL context (a batch is made). fonts: { word, num, title }.
export function createUI(renderer, fonts = {}, opts = {}) {
  const batch = renderer && renderer.begin ? renderer : createBatch(renderer, opts);
  const F = { word: fonts.word || fontWords(), num: fonts.num || fontNumbers(), title: fonts.title || fontTitle() };
  let icons = opts.icons || null;
  if (icons) batch.setIcons(icons);
  let layout = opts.layout || null;
  let focus = null, hot = null, active = null;
  // When drawing a modal over an active HUD, only controls whose ids begin
  // with its prefix can receive pointer input or keyboard/controller focus.
  let modal = '';
  const accepts = (id) => !modal || (typeof id === 'string' && id.startsWith(modal));
  let order = []; // focusables of the last frame: { id, x, y, w, h, kind }
  let cur = [];
  let widgets = [];
  let lastWidgets = [];
  // Widget records come from two pools that take turns by frame (R2 GFX-perf): the records of the last
  // frame (ui.widgets, the focus order) stay as they were while this frame fills the other pool.
  const pools = [[], []], curs = [[], []], wl = [[], []];
  let pi = 0, pn = 0;
  const navs = [];
  // press() result, reused (read at once by the widget that called it).
  const P = { hot: false, active: false, clicked: false };
  const ptr = { x: -1, y: -1, down: false, pressed: false, released: false, moved: false };
  let activate = false, back = false, lr = 0;

  const rect = (x, y, w, h, c, a) => batch.rect(x, y, w, h, col(c, a ?? 1));
  // drawFrame options, reused by the widgets that pass a state (no object per call).
  const FO = { style: undefined, state: 'normal', focus: false };
  const INK_OUTLINE = { outline: col('ink') };
  const LO = { outline: null, bevel: null, scale: 1, track: 0 }; // label draw options, reused
  const BEVEL = [col('inner'), col('brass'), col('ink')];
  const drawCursor = (cx, cy) => {
    CURSOR.forEach((row, j) => {
      const a = row.indexOf('#'), b = row.lastIndexOf('#');
      if (a >= 0) rect(cx + a, cy + j, b - a + 1, 1, 'cursor');
    });
  };
  const inside = (x, y, w, h) => ptr.x >= x && ptr.y >= y && ptr.x < x + w && ptr.y < y + h;
  // tw: width of the words drawn in the widget (labels, buttons and menu rows; 0 for none), so checks
  // can see words that do not fit their widget.
  const record = (id, kind, x, y, w, h, focusable, tw = 0) => {
    const pool = pools[pi];
    let r = pool[pn];
    if (!r) r = pool[pn] = { id, kind, x, y, w, h, tw };
    else { r.id = id; r.kind = kind; r.x = x; r.y = y; r.w = w; r.h = h; r.tw = tw; }
    pn++;
    widgets.push(r);
    r.disabled = kind === 'button' && !focusable;
    if (focusable && accepts(id)) cur.push(r);
    return r;
  };
  // Pointer logic shared by clickable widgets. -> { hot, active, clicked }
  function press(id, x, y, w, h, disabled) {
    if (disabled || !accepts(id)) { P.hot = false; P.active = false; P.clicked = false; return P; }
    const over = inside(x, y, w, h);
    if (over) hot = id;
    if (over && ptr.pressed) { active = id; focus = id; }
    let clicked = false;
    if (active === id && ptr.released) { clicked = over; active = null; }
    if (focus === id && activate) { clicked = true; activate = false; }
    P.hot = over; P.active = active === id && ptr.down; P.clicked = clicked;
    return P;
  }

  function moveFocus(dir) {
    if (!order.length) return;
    const from = order.find((w) => w.id === focus);
    if (!from) { focus = order[0].id; return; }
    const fx = from.x + from.w / 2, fy = from.y + from.h / 2;
    let best = null, bestS = Infinity;
    for (const w of order) {
      if (w === from) continue;
      const dx = w.x + w.w / 2 - fx, dy = w.y + w.h / 2 - fy;
      const along = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
      const across = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
      if (along <= 0) continue;
      const s = along + across * 2;
      if (s < bestS) { bestS = s; best = w; }
    }
    if (!best) { // wrap in list order
      const i = order.indexOf(from), step = dir === 'up' || dir === 'left' ? -1 : 1;
      best = order[(i + step + order.length) % order.length];
    }
    focus = best.id;
  }

  const ui = {
    batch, fonts: F, colors: UI_COLORS,
    get layout() { return layout; },
    get focus() { return focus; },
    get hot() { return hot; },
    get widgets() { return lastWidgets; },
    setFocus(id) { focus = id; },
    setIcons(i) { icons = i; batch.setIcons(i); },
    // frame: { layout, input (raw input), nav: ['up'|'down'|'left'|'right'|'confirm'|'back'] }
    begin(frame = {}) {
      if ((frame.modal || '') !== modal) {
        modal = frame.modal || '';
        active = focus = null;
        order = [];
      }
      if (frame.layout) layout = frame.layout;
      const L = layout;
      ptr.pressed = false; ptr.released = false; ptr.moved = false;
      activate = false; back = false; lr = 0;
      hot = null;
      navs.length = 0;
      if (frame.nav) for (let i = 0; i < frame.nav.length; i++) navs.push(frame.nav[i]);
      const input = frame.input;
      if (input && L) {
        for (const ev of input.events) {
          if (ev.type === 'keydown') {
            if (NAV_KEYS[ev.code]) navs.push(NAV_KEYS[ev.code]);
            else if (ACTIVATE_KEYS.has(ev.code)) navs.push('confirm');
            else if (ev.code === 'Escape') navs.push('back');
          } else if (ev.type.startsWith('pointer') && (ev.ptype === 'mouse' || ev.ptype === 'touch')) {
            const [x, y] = L.toUi(ev.x, ev.y);
            ptr.x = x; ptr.y = y;
            if (ev.type === 'pointerdown' && (ev.ptype === 'touch' || ev.button === 0)) { ptr.pressed = true; ptr.down = true; }
            // A system interruption ends the gesture without confirming a purchase or menu action.
            if (ev.type === 'pointercancel') { active = null; ptr.pressed = ptr.released = ptr.down = false; }
            if (ev.type === 'pointerup' && (ev.ptype === 'touch' || ev.button === 0)) { ptr.released = true; ptr.down = false; }
            if (ev.type === 'pointermove') ptr.moved = true;
          }
        }
      }
      let focused = null;
      for (let i = 0; i < order.length; i++) if (order[i].id === focus) { focused = order[i]; break; }
      for (let i = 0; i < navs.length; i++) {
        const n = navs[i];
        if (n === 'confirm') activate = true;
        else if (n === 'back') back = true;
        else if (focused && focused.kind === 'slider' && (n === 'left' || n === 'right')) lr += n === 'left' ? -1 : 1;
        else moveFocus(n);
      }
      pi ^= 1; pn = 0;
      cur = curs[pi]; widgets = wl[pi]; cur.length = 0; widgets.length = 0;
      batch.begin(L ? L.devW : frame.w, L ? L.devH : frame.h, L ? L.k : frame.k || 1);
    },
    // True once when Escape or pad `back` came this frame.
    get back() { return back; },
    end() {
      order = cur;
      lastWidgets = widgets;
      if (focus) {
        let found = false;
        for (let i = 0; i < order.length; i++) if (order[i].id === focus) { found = true; break; }
        if (!found) focus = null;
      }
      return batch.end();
    },
    rect,
    panel(x, y, w, h, o = NO_OPTS) {
      if (o.frame !== false) drawFrame(rect, x, y, w, h, o);
      record(o.id || null, 'panel', x, y, w, h, false);
    },
    // A rectangular illustration from the UI atlas. Optional id for measured artwork.
    picture(id, x, y, w, h, sx, sy, sw, sh, tint = 0xffffffff) {
      batch.icon(x, y, w, h, sx, sy, sw, sh, tint);
      if (id) record(id, 'icon', x, y, w, h, false);
    },
    // -> drawn width. o: { font: 'word'|'num'|'title', color, outline, align: 'left'|'center'|'right', scale,
    //   bevel: true (title.webp rings: inner line, brass-tan, ink) or [inner, ring, outer], track (UI px between glyphs) }
    // With bevel, track defaults to 2 x the ring count so neighbor letters keep their own rings.
    label(text, x, y, o = NO_OPTS) {
      const f = F[o.font || 'word'], s = o.scale || 1;
      const bevel = o.bevel === true ? BEVEL : o.bevel ? o.bevel.map((c) => col(c)) : null;
      const track = o.track ?? (bevel ? 2 * bevel.length - s * f.spacing : 0);
      const w = f.width(text, s, track);
      const lx = Math.round(o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x);
      LO.outline = o.outline ? col(o.outline === true ? 'ink' : o.outline) : null; LO.bevel = bevel; LO.scale = s; LO.track = track;
      f.draw(batch, text, lx, y, col(o.color || 'text'), LO);
      const pad = bevel ? bevel.length : o.outline ? s : 0;
      record(o.id || null, 'label', lx - pad, y - pad, w + 2 * pad, f.h * s + 2 * pad, false, w);
      return w;
    },
    // Size of a menu (see menu) in UI px. -> { w, h }
    menuSize(items, o = {}) {
      const rh = o.rowH || 11, padX = o.padX ?? 6, padY = o.padY ?? 5;
      const tw = Math.max(0, ...items.map((t) => F.word.measure(String(t)).w));
      return { w: 2 * (padX + CURSOR_W + 3) + tw, h: 2 * padY + items.length * rh }; // cursor room on both sides keeps the text centred
    },
    // Menu panel (title.webp): one plain frame holding rows of text, an arrow cursor beside the
    // focused row (or the row under the pointer). Rows are focusable. -> index clicked or activated, else -1.
    // o: { rowH (UI px per row, 11; give L.uiLen(44) on touch), padX, padY, style, align: 'center'|'left' }
    menu(id, x, y, items, o = {}) {
      const rh = o.rowH || 11, padX = o.padX ?? 6, padY = o.padY ?? 5;
      const { w, h } = ui.menuSize(items, o);
      drawFrame(rect, x, y, w, h, { style: o.style });
      record(id, 'panel', x, y, w, h, false);
      const tx0 = x + padX + CURSOR_W + 3, tw = w - 2 * (padX + CURSOR_W + 3);
      let hit = -1;
      items.forEach((it, i) => {
        const rid = subId(id, i), ry = y + padY + i * rh;
        const p = press(rid, x + 3, ry, w - 6, rh);
        const tww = F.word.measure(String(it)).w;
        const tx = o.align === 'left' ? tx0 : tx0 + Math.floor((tw - tww) / 2);
        const ty = ry + Math.floor((rh - F.word.h) / 2) + (p.active ? 1 : 0);
        if (p.hot && ptr.moved) focus = rid; // hover moves the cursor
        const on = focus === rid;
        if (on) drawCursor(tx - CURSOR_W - 3, ty + 1);
        F.word.draw(batch, String(it), tx, ty, col(on ? 'text' : 'dim'));
        record(rid, 'row', x + 3, ry, w - 6, rh, true, tww);
        if (p.clicked) hit = i;
      });
      return hit;
    },
    // -> true when clicked or activated
    button(id, x, y, w, h, text, o = NO_OPTS) {
      const p = press(id, x, y, w, h, o.disabled);
      const state = o.disabled ? 'disabled' : p.active ? 'active' : p.hot ? 'hot' : 'normal';
      const pActive = p.active, clicked = p.clicked;
      FO.style = o.style; FO.state = state; FO.focus = focus === id;
      if (o.frame !== false) drawFrame(rect, x, y, w, h, FO);
      let tw = 0;
      if (text) {
        const f = F[o.font || 'word'];
        const ty = y + Math.floor((h - f.h) / 2) + (pActive ? 1 : 0);
        tw = f.width(text);
        f.draw(batch, text, Math.round(x + (w - tw) / 2), ty, col(o.disabled ? 'dim' : o.color || 'text'));
      }
      record(id, 'button', x, y, w, h, !o.disabled, tw);
      return clicked;
    },
    // An invisible pointer area (no frame, not focusable): the caller draws it. -> { hot, active, clicked } (reused)
    zone(id, x, y, w, h) {
      const p = press(id, x, y, w, h, false);
      record(id, 'zone', x, y, w, h, false);
      return p;
    },
    // Bar: 1 px ink frame, empty part in panel mid, fill in `color`. value 0..1. o: { text, back }
    bar(x, y, w, h, value, color, o = NO_OPTS) {
      rect(x, y, w, h, 'ink');
      rect(x + 1, y + 1, w - 2, h - 2, o.back || 'mid');
      const fw = Math.max(0, Math.min(w - 2, Math.round((w - 2) * value)));
      if (fw) rect(x + 1, y + 1, fw, h - 2, color);
      if (fw && h > 4 && o.light) rect(x + 1, y + 1, fw, 1, o.light); // optional opaque top light
      if (o.text !== undefined) {
        const f = F[h >= 11 ? 'word' : 'num'], t = typeof o.text === 'string' ? o.text : String(o.text);
        f.draw(batch, t, Math.round(x + (w - f.width(t)) / 2), y + Math.floor((h - f.h) / 2), col('text'), INK_OUTLINE);
      }
      record(o.id || null, 'bar', x, y, w, h, false);
    },
    // Icon from the icon atlas (icons.js). o: { tint, size }
    icon(id, x, y, o = NO_OPTS) {
      if (!icons || !icons.has(id)) { rect(x, y, o.size || 24, o.size || 24, 'mid'); return; }
      const base = icons.uv(id);
      const uv = base.large && o.size > base[2] ? base.large : base;
      const u = uv[0], v = uv[1], s = uv[2];
      const d = o.size || s;
      batch.icon(x, y, d, d, u, v, s, s, col(o.tint || '#ffffff'));
      record(o.id || id, 'icon', x, y, d, d, false);
    },
    // Cooldown shade over a box: `remaining` 0..1 in 16 clockwise steps, plus whole seconds left.
    cooldown(x, y, w, h, remaining, o = NO_OPTS) {
      const steps = Math.ceil(Math.max(0, Math.min(1, remaining)) * SWEEP_STEPS - 1e-9);
      batch.sweep(x, y, w, h, steps, col(o.color || 'shade', o.alpha ?? 0.6));
      if (o.seconds !== undefined && remaining > 0) {
        const t = String(Math.ceil(o.seconds));
        const f = F.num;
        f.draw(batch, t, Math.round(x + (w - f.width(t)) / 2), y + Math.floor((h - f.h) / 2), col('text'), INK_OUTLINE);
      }
      record(o.id || null, 'cooldown', x, y, w, h, false);
      return steps;
    },
    // A small panel sized to its text, kept inside the safe area.
    tooltip(text, x, y, o = {}) {
      const lines = String(text).split('\n');
      const f = F.word, w = Math.max(...lines.map((l) => f.measure(l).w)) + 8, h = lines.length * (f.h + 2) + 6;
      let tx = x, ty = y;
      if (layout) { const s = layout.safe; tx = Math.max(s.x, Math.min(tx, s.x + s.w - w)); ty = Math.max(s.y, Math.min(ty, s.y + s.h - h)); }
      drawFrame(rect, tx, ty, w, h, { style: o.style });
      lines.forEach((l, i) => f.draw(batch, l, tx + 4, ty + 4 + i * (f.h + 2), col(o.color || 'text'), {}));
      record(o.id || null, 'tooltip', tx, ty, w, h, false);
    },
    // Vertical list of rows; -> index clicked or activated, else -1. o: { rowH, selected }
    list(id, x, y, w, items, o = {}) {
      const rh = o.rowH || 13;
      let hit = -1;
      items.forEach((it, i) => {
        const rid = subId(id, i), ry = y + i * rh;
        const p = press(rid, x, ry, w, rh - 1);
        const on = o.selected === i;
        if (p.hot || focus === rid || on) rect(x, ry, w, rh - 1, on ? 'mid' : 'dark');
        if (focus === rid) rect(x, ry, 1, rh - 1, 'gold');
        F.word.draw(batch, String(it), x + 3, ry + Math.floor((rh - 1 - F.word.h) / 2), col(on || focus === rid ? 'gold' : 'text'));
        record(rid, 'row', x, ry, w, rh - 1, true);
        if (p.clicked) hit = i;
      });
      return hit;
    },
    // Grid of cells; draw(i, x, y, w, h, state) paints each cell. -> index clicked or -1.
    grid(id, x, y, cols, cw, ch, count, draw, o = {}) {
      const gap = o.gap ?? 2;
      let hit = -1;
      for (let i = 0; i < count; i++) {
        const cid = subId(id, i), cx = x + (i % cols) * (cw + gap), cy = y + Math.floor(i / cols) * (ch + gap);
        const p = press(cid, cx, cy, cw, ch);
        const clicked = p.clicked; // p is shared: a widget in draw() may reuse it
        FO.style = o.style; FO.state = p.active ? 'active' : p.hot ? 'hot' : 'normal'; FO.focus = focus === cid;
        drawFrame(rect, cx, cy, cw, ch, FO);
        if (draw) draw(i, cx, cy, cw, ch, p);
        record(cid, 'cell', cx, cy, cw, ch, true);
        if (clicked) hit = i;
      }
      return hit;
    },
    // -> new value. Left and right change it when focused. o: { min, max, step }
    slider(id, x, y, w, value, o = {}) {
      const min = o.min ?? 0, max = o.max ?? 1, step = o.step ?? (max - min) / 10;
      const h = 9;
      const p = press(id, x, y, w, h);
      let v = value;
      if ((p.active || (active === id && ptr.down)) && w > 4) v = min + Math.round(((Math.max(0, Math.min(1, (ptr.x - x - 2) / (w - 4)))) * (max - min)) / step) * step;
      if (focus === id && lr) v += lr * step;
      v = Math.max(min, Math.min(max, +v.toFixed(6)));
      rect(x, y + 3, w, 3, 'ink');
      rect(x + 1, y + 4, w - 2, 1, 'edge');
      const kx = x + Math.round(((v - min) / (max - min || 1)) * (w - 5));
      drawFrame(rect, kx, y, 5, h, { state: p.active ? 'active' : p.hot ? 'hot' : 'normal' });
      if (focus === id) rect(kx + 1, y + h, 3, 1, 'gold');
      record(id, 'slider', x, y, w, h + 1, true);
      return v;
    },
    // Checkbox with a label. -> new state.
    toggle(id, x, y, on, text, o = {}) {
      const f = F.word, w = 9 + (text ? 4 + f.measure(text).w : 0), h = 9;
      const p = press(id, x, y, w, h);
      drawFrame(rect, x, y, 9, 9, { state: p.active ? 'active' : p.hot ? 'hot' : 'normal', focus: focus === id });
      if (on) rect(x + 3, y + 3, 3, 3, o.color || 'gold');
      if (text) f.draw(batch, text, x + 13, y + 1, col(focus === id ? 'gold' : 'text'));
      record(id, 'toggle', x, y, w, h, true);
      return p.clicked ? !on : on;
    },
    // A keycap: a small frame with the key's name. -> width
    keyHint(key, x, y, o = {}) {
      const f = F.word, t = String(key).toUpperCase(), w = f.measure(t).w + 6, h = f.h + 5;
      drawFrame(rect, x, y, w, h, { state: 'hot' });
      rect(x + 1, y + h - 2, w - 2, 1, 'ink');
      f.draw(batch, t, x + 3, y + 2, col(o.color || 'text'));
      record(o.id || null, 'key', x, y, w, h, false);
      return w;
    },
  };
  return ui;
}
