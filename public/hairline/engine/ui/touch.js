// Touch controls: a left stick, four buttons (jump, attack, roll, use) and a pause button. Three more buttons
// (flask, parry, shoot) are an option. The controls are DOM elements over the page, sized in CSS px, so a button is
// 44 CSS px or more on any canvas scale. They show on touch devices only.
//
// The game does not read the DOM: controls.state is plain data ({ left, right, up, down, jump, attack, roll,
// interact, skill1, skill2, pause, ax, ay }) and the game loop feeds it to the core input (ui/input.js feed).
//
//   touchLayout(w, h, opts) -> layout          pure, runs in node: the places for a window of w x h CSS px
//   createTouchControls({ root, win, mode, extra }) -> controls
import { glyphOf, textWidth } from './font.js';

export const MIN_TARGET = 44;
export const TOUCH_BUTTONS = Object.freeze(['jump', 'attack', 'roll', 'interact']);
export const TOUCH_EXTRA = Object.freeze(['skill2', 'skill1', 'shoot']);
const LABEL = { jump: 'JUMP', attack: 'HIT', roll: 'ROLL', interact: 'USE', skill1: 'PARRY', skill2: 'FLASK', shoot: 'SHOOT', pause: 'II', turn: 'TURN' };

// Places in CSS px for a window of w x h (the safe area already taken off). Circles are { x, y, r } by centre,
// the pause button is a square { x, y, w, h } by its top-left.
//   portrait (h > w): the canvas is a band across the middle; the controls are in the free space under it.
//   landscape: the controls lie over the lower corners of the picture.
// opts.extra: also place the flask, parry and shoot buttons (48 px): a row over the four in landscape, a column between
// the stick and the four in portrait.
export function touchLayout(w, h, opts = {}) {
  const portrait = h > w, short = Math.min(w, h);
  const m = 12, gap = 8;
  const d = short >= 380 ? 60 : 52;                  // button diameter
  const sr = short >= 380 ? 60 : 50;                 // stick radius
  const s = Math.ceil((d + gap) / Math.SQRT2);       // offset of a button from the middle of the diamond
  const cx = w - m - d / 2 - s, cy = h - m - d / 2 - s;
  const r = d / 2;
  const out = {
    mode: portrait ? 'portrait' : 'landscape', w, h,
    stick: { x: m + sr, y: portrait ? cy : h - m - sr, r: sr },
    buttons: {
      jump: { x: cx, y: cy + s, r }, interact: { x: cx, y: cy - s, r },
      attack: { x: cx - s, y: cy, r }, roll: { x: cx + s, y: cy, r },
    },
    pause: { x: w - m - MIN_TARGET, y: m, w: MIN_TARGET, h: MIN_TARGET },
    // Round 13: turn the view (content/turn.js), wide enough for its label. Portrait: beside the pause button, over
    // the picture. Landscape: under the pause button, so it is clear of the HUD counters.
    turn: portrait ? { x: w - m - MIN_TARGET - gap - 64, y: m, w: 64, h: MIN_TARGET } : { x: w - m - 64, y: m + MIN_TARGET + gap, w: 64, h: MIN_TARGET },
  };
  if (opts.extra) {
    const er = 24;
    if (portrait) {
      // Portrait has no room over the four buttons (the picture is there): the two go between the stick and the four.
      const ex = Math.round((m + 2 * sr + cx - s - r) / 2);
      out.buttons.skill2 = { x: ex, y: cy - 2 * er - gap, r: er };
      out.buttons.skill1 = { x: ex, y: cy, r: er };
      out.buttons.shoot = { x: ex, y: cy + 2 * er + gap, r: er };
    } else {
      const ey = cy - s - r - gap - er;
      out.buttons.skill2 = { x: w - m - er, y: ey, r: er };
      out.buttons.skill1 = { x: w - m - er - 2 * er - gap, y: ey, r: er };
      out.buttons.shoot = { x: w - m - er - 4 * er - 2 * gap, y: ey, r: er };
    }
  }
  return out;
}

// True on a device with a touch screen as its main pointer, or with any touch points.
export function isTouchDevice(win) {
  if (!win) return false;
  try {
    if (win.navigator && win.navigator.maxTouchPoints > 0) return true;
    if (win.matchMedia && win.matchMedia('(pointer: coarse)').matches) return true;
  } catch { /* an old browser: fall through */ }
  return 'ontouchstart' in win;
}

// An SVG of pixel text from the UI font. Made once per label.
function pixelLabel(doc, str, px) {
  const NS = 'http://www.w3.org/2000/svg';
  const w = textWidth(str, 1), svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} 5`); svg.setAttribute('width', w * px); svg.setAttribute('height', 5 * px);
  svg.setAttribute('shape-rendering', 'crispEdges'); svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'display:block;pointer-events:none';
  let gx = 0;
  for (let i = 0; i < str.length; i++) {
    const g = glyphOf(str.charCodeAt(i));
    for (let k = 0; k < g.runs.length; k += 3) {
      const rc = doc.createElementNS(NS, 'rect');
      rc.setAttribute('x', gx + g.runs[k + 1]); rc.setAttribute('y', g.runs[k]); rc.setAttribute('width', g.runs[k + 2]); rc.setAttribute('height', 1);
      rc.setAttribute('fill', 'currentColor');
      svg.appendChild(rc);
    }
    gx += g.w + 1;
  }
  return svg;
}

const BASE = 'position:absolute;box-sizing:border-box;display:flex;align-items:center;justify-content:center;pointer-events:auto;touch-action:none;'
  + 'border:2px solid #c9b79a;background:rgba(11,13,20,0.55);color:#e8e4dc;-webkit-tap-highlight-color:transparent;';
const ON = ['#3fe0ff', 'rgba(63,224,255,0.28)'], OFF = ['#c9b79a', 'rgba(11,13,20,0.55)'];

// createTouchControls({ root, win, mode: 'auto'|'on'|'off', extra: false, onChange }) -> controls
//   controls.state            the action data (see the top of the file). pause is true while the pause button is held.
//   controls.visible          true when the controls are on the page
//   controls.setMode(mode)    'auto': touch devices only. 'on': always. 'off': never.
//   controls.layout()         place the controls again (it also runs on resize)
//   controls.rects()          the layout in use
//   controls.dispose()
export function createTouchControls(opts = {}) {
  const win = opts.win || window, doc = win.document, root = opts.root || doc.body;
  const state = { left: false, right: false, up: false, down: false, jump: false, attack: false, roll: false, interact: false, skill1: false, skill2: false, shoot: false, pause: false, turn: false, ax: 0, ay: 0 };
  let mode = opts.mode || 'auto', visible = false, lay = null, sawTouch = isTouchDevice(win);
  let turnOn = false, turnLabel = 'TURN';                                // round 13: the TURN button shows in a turn room only
  const names = opts.extra ? TOUCH_BUTTONS.concat(TOUCH_EXTRA) : TOUCH_BUTTONS;

  const box = doc.createElement('div');
  box.id = 'hl-touch';
  box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Touch controls');
  // The box is the window less the safe area (notch, home bar), so the layout needs no inset numbers.
  box.style.cssText = 'position:fixed;left:env(safe-area-inset-left,0px);right:env(safe-area-inset-right,0px);top:env(safe-area-inset-top,0px);'
    + 'bottom:env(safe-area-inset-bottom,0px);z-index:20;pointer-events:none;touch-action:none;user-select:none;-webkit-user-select:none;display:none;';
  const stick = doc.createElement('div'), knob = doc.createElement('div');
  stick.dataset.control = 'stick'; stick.setAttribute('aria-label', 'Move');
  stick.style.cssText = BASE + 'border-radius:50%;';
  knob.style.cssText = 'position:absolute;box-sizing:border-box;border-radius:50%;background:#c9b79a;border:2px solid #0b0d14;pointer-events:none;';
  stick.appendChild(knob); box.appendChild(stick);
  const els = {};
  for (const a of names.concat(['pause', 'turn'])) {
    const b = doc.createElement('div');
    b.dataset.control = a; b.setAttribute('role', 'button'); b.setAttribute('aria-label', a === 'pause' ? 'Pause' : LABEL[a].toLowerCase());
    b.style.cssText = BASE + (a === 'pause' || a === 'turn' ? '' : 'border-radius:50%;');
    b.appendChild(pixelLabel(doc, LABEL[a], 2));
    box.appendChild(b); els[a] = b;
  }
  root.appendChild(box);

  const paint = (el, on) => { el.style.borderColor = (on ? ON : OFF)[0]; el.style.background = (on ? ON : OFF)[1]; };
  const changed = () => { if (opts.onChange) opts.onChange(state); };
  const offs = [];
  const on = (el, ev, fn) => { el.addEventListener(ev, fn, { passive: false }); offs.push(() => el.removeEventListener(ev, fn)); };

  // Buttons. A pointer that goes down on a button holds it until that pointer goes up.
  for (const a of Object.keys(els)) {
    const el = els[a];
    let pid = -1;
    const up = (e) => { if (e.pointerId !== pid) return; pid = -1; state[a] = false; paint(el, false); changed(); };
    on(el, 'pointerdown', (e) => { e.preventDefault(); if (pid >= 0) return; pid = e.pointerId; try { el.setPointerCapture(pid); } catch { /* a synthetic pointer */ } state[a] = true; paint(el, true); changed(); });
    on(el, 'pointerup', up); on(el, 'pointercancel', up); on(el, 'lostpointercapture', up);
    on(el, 'contextmenu', (e) => e.preventDefault());
  }
  // Stick. The knob follows the finger inside the ring. Past 30 percent of the radius it counts, in 8 directions.
  let sid = -1;
  function stickTo(e) {
    const rc = stick.getBoundingClientRect(), r = rc.width / 2;
    let dx = (e.clientX - rc.left - r) / r, dy = (e.clientY - rc.top - r) / r;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    setStick(len < 0.3 ? 0 : dx, len < 0.3 ? 0 : dy, dx, dy);
  }
  function setStick(ax, ay, kx = ax, ky = ay) {
    state.ax = ax; state.ay = ay;
    state.left = ax < -0.38; state.right = ax > 0.38; state.up = ay < -0.38; state.down = ay > 0.38;
    const r = lay ? lay.stick.r : 50, kr = r * 0.42;
    knob.style.width = knob.style.height = kr * 2 + 'px';
    knob.style.left = r - 2 + kx * (r - kr) - kr + 'px'; knob.style.top = r - 2 + ky * (r - kr) - kr + 'px';
    paint(stick, ax !== 0 || ay !== 0);
    changed();
  }
  const stickUp = (e) => { if (e.pointerId !== sid) return; sid = -1; setStick(0, 0); };
  on(stick, 'pointerdown', (e) => { e.preventDefault(); if (sid >= 0) return; sid = e.pointerId; try { stick.setPointerCapture(sid); } catch { /* a synthetic pointer */ } stickTo(e); });
  on(stick, 'pointermove', (e) => { if (e.pointerId === sid) { e.preventDefault(); stickTo(e); } });
  on(stick, 'pointerup', stickUp); on(stick, 'pointercancel', stickUp); on(stick, 'lostpointercapture', stickUp);
  on(stick, 'contextmenu', (e) => e.preventDefault());

  function place(el, c) {
    if (c.r !== undefined) { el.style.left = c.x - c.r + 'px'; el.style.top = c.y - c.r + 'px'; el.style.width = el.style.height = c.r * 2 + 'px'; }
    else { el.style.left = c.x + 'px'; el.style.top = c.y + 'px'; el.style.width = c.w + 'px'; el.style.height = c.h + 'px'; }
  }
  function release() {
    let any = false;
    for (const k of Object.keys(state)) { if (state[k]) any = true; state[k] = typeof state[k] === 'number' ? 0 : false; }
    sid = -1;
    for (const a of Object.keys(els)) paint(els[a], false);
    if (lay) setStick(0, 0); else if (any) changed();
  }
  function layout() {
    const want = mode === 'on' || (mode === 'auto' && sawTouch);
    if (want !== visible) { visible = want; box.style.display = want ? 'block' : 'none'; if (!want) release(); }
    if (!visible) return null;
    const w = box.clientWidth || win.innerWidth, h = box.clientHeight || win.innerHeight;
    lay = touchLayout(w, h, { extra: !!opts.extra });
    // Over the picture (landscape) the controls are lighter, so the game shows through.
    box.style.opacity = lay.mode === 'landscape' ? '0.72' : '1';
    place(stick, lay.stick);
    for (const a of names) place(els[a], lay.buttons[a]);
    place(els.pause, lay.pause);
    place(els.turn, lay.turn);
    els.turn.style.visibility = turnOn ? 'visible' : 'hidden';
    setStick(state.ax, state.ay);
    return lay;
  }
  on(win, 'resize', layout);
  on(win, 'orientationchange', layout);
  on(win, 'blur', release);
  // A device that says it has no touch screen, and then gets a touch: show the controls (mode auto).
  on(win, 'pointerdown', (e) => { if (!sawTouch && e.pointerType === 'touch') { sawTouch = true; layout(); } });
  layout();

  return {
    state, el: box,
    // Round 13: show or hide the TURN button (the shell calls it when the hero enters a room).
    // Round 14: label: 'TURN' in a turn room, 'LENS' in the plan room. The button sends the turn action either way.
    setTurn(on, label) {
      turnOn = !!on; els.turn.style.visibility = turnOn ? 'visible' : 'hidden';
      if (label && label !== turnLabel) { turnLabel = label; els.turn.replaceChildren(pixelLabel(doc, label, 2)); els.turn.setAttribute('aria-label', label.toLowerCase()); }
      if (!turnOn && state.turn) { state.turn = false; paint(els.turn, false); changed(); }
    },
    get turnShown() { return turnOn; },
    get turnLabel() { return turnLabel; },
    get visible() { return visible; },
    get mode() { return mode; },
    setMode(mo) { mode = mo === 'on' || mo === 'off' ? mo : 'auto'; layout(); },
    layout, release,
    rects: () => lay,
    dispose() { for (const f of offs) f(); offs.length = 0; box.remove(); },
  };
}
