// ui/touch.js: on-screen controls for a phone or tablet. Lane R5-touch.
//
// A DOM overlay over the canvas (crisp at any size, no HUD records, nothing on the GPU path):
//   left thumb    a floating stick: left, right, and up / down when the push is mostly vertical
//   right thumb   JUMP, SABER, SHOT, ROLL, PARRY, NADE, MED, USE; a finger may slide between them
//   top           MAP and PAUSE, between the health block and the minimap
// Every finger is tracked on its own (multi-touch). The controls feed core/input.js setVirtual(),
// so jump buffering, menus and replays see them as keys.
//
// While a screen is open the controls hide and a tap goes to menus.tap(), or to a screen added
// with addScreen({ active, tap(fx, fy) }) (the safehouse and resume screens of ui/runscreens.js).
// On the run-complete
// screen a tap is a JUMP press (what main.js waits for). In portrait a "rotate your phone" panel
// covers the page and a running game is paused.
//
// Shown on a coarse-pointer device from the start, elsewhere from the first touch; a key press
// hides the controls again until the next touch. ?touch=1 forces them on, ?touch=0 off.
// Audio: browsers only allow sound from a finished touch, so every touchend sends the window a
// 'pointerdown' event from inside that gesture, which is the unlock signal main.js listens for.
//
// frame(ui) is called once per rendered frame by menus.draw; it touches the DOM only on a change.

import { ACTION } from '../contracts.js';

const MODE_PLAY = 1, MODE_MENU = 2, MODE_WIN = 3;
const STICK_R = 56, DEAD_X = 0.28, DEAD_Y = 0.55, VERTICAL_BIAS = 0.7;
const TAP_SLOP = 24, GUARD_MS = 350;       // a death or win screen ignores taps this long: thumbs are still busy

// id, label, actions, diameter, dx (centre left of the right edge), dy (centre above the cluster's floor)
const CLUSTER = [
  ['jump', 'JUMP', [ACTION.JUMP], 76, 58, 51],
  ['melee', 'SABER', [ACTION.MELEE], 70, 138, 35],
  ['roll', 'ROLL', [ACTION.ROLL], 58, 46, 133],
  ['ranged', 'SHOT', [ACTION.RANGED], 58, 122, 121],
  ['parry', 'PARRY', [ACTION.PARRY], 54, 208, 43],
  ['grenade', 'NADE', [ACTION.SKILL1], 48, 198, 121],
  ['medkit', 'MED', [ACTION.MEDKIT], 46, 214, 180],
  ['interact', 'USE', [ACTION.INTERACT, ACTION.SKILL2], 54, 46, 213],   // E is both (G17)
];
const TOP = [
  ['pause', 'II', [ACTION.PAUSE], 40],
  ['map', 'MAP', [ACTION.MAP], 40],
];

const CSS_TEXT = `
#pv-touch, #pv-rotate { position: fixed; inset: 0; pointer-events: none; font: bold 11px/1 monospace; letter-spacing: 1px;
  -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
#pv-touch { z-index: 10; display: none; }
#pv-touch .pv-b { position: absolute; box-sizing: border-box; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  color: #e8f0fa; background: rgba(10, 14, 22, 0.24); border: 2px solid rgba(53, 214, 232, 0.55); text-shadow: 0 1px 2px #000; }
#pv-touch .pv-b.warm { border-color: rgba(255, 122, 26, 0.75); }
#pv-touch .pv-b.on { background: rgba(255, 122, 26, 0.55); border-color: #ffd75a; }
#pv-touch .pv-stick { position: absolute; box-sizing: border-box; border-radius: 50%; border: 2px solid rgba(53, 214, 232, 0.45);
  background: rgba(10, 14, 22, 0.28); opacity: 0.8; }
#pv-touch .pv-stick.on { opacity: 1; }
#pv-touch .pv-stick i { position: absolute; left: 50%; transform: translateX(-50%); font-style: normal; color: rgba(232, 240, 250, 0.65); }
#pv-touch .pv-stick i:nth-child(1) { top: 7px; } #pv-touch .pv-stick i:nth-child(2) { bottom: 7px; }
#pv-touch .pv-stick i:nth-child(3), #pv-touch .pv-stick i:nth-child(4) { top: 50%; transform: translateY(-50%); }
#pv-touch .pv-stick i:nth-child(3) { left: 9px; } #pv-touch .pv-stick i:nth-child(4) { left: auto; right: 9px; }
#pv-touch .pv-knob { position: absolute; border-radius: 50%; background: rgba(53, 214, 232, 0.42); border: 2px solid rgba(232, 240, 250, 0.7); box-sizing: border-box; }
#pv-rotate { z-index: 2; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 22px; padding: 24px;
  background: #05070d; color: #cfd8e3; text-align: center; font-size: 15px; line-height: 1.6; pointer-events: auto; }
#pv-rotate b { color: #35d6e8; font-size: 22px; letter-spacing: 2px; }
#pv-rotate .pv-phone { width: 46px; height: 82px; border: 3px solid #ff7a1a; border-radius: 9px; animation: pv-turn 2.2s ease-in-out infinite; }
@keyframes pv-turn { 0%, 20% { transform: rotate(0deg); } 60%, 100% { transform: rotate(-90deg); } }
#pv-safe { position: fixed; left: 0; top: 0; width: 0; height: 0; visibility: hidden;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
`;

/**
 * @param {{input: {setVirtual:Function}, menus: {active:string, winShown:boolean, tap:Function}}} opts
 * @returns {{active: boolean, frame: (ui: object) => void, addScreen: (s: object) => void, destroy: () => void, layout: () => object}}
 */
export function createTouch({ input, menus }) {
  const doc = document, win = window;
  const force = new URLSearchParams(win.location.search).get('touch');
  const coarse = !!(win.matchMedia && win.matchMedia('(pointer: coarse)').matches) && (navigator.maxTouchPoints || 0) > 0;
  let root = null, rotate = null, safe = null, style = null, stickEl = null, knobEl = null;
  let enabled = false, hiddenByKey = false, mode = 0, screen = '', since = 0, portrait = false, pauseSent = false, dirty = true;
  let lastW = 0, lastH = 0;
  let uiRef = null;
  const extra = [];                                       // screens outside menus.js: { active, tap(fx, fy) }
  const buttons = [];                                     // { id, el, actions, x, y, r, held }
  const fingers = new Map();                              // touch identifier -> { kind, x0, y0, button, since }
  const stick = { x: 0, y: 0, r: STICK_R, restX: 0, restY: 0, id: -1, dx: 0, dy: 0 };
  const dirs = [false, false, false, false];              // left, right, up, down as sent
  const DIR_ACTIONS = [ACTION.LEFT, ACTION.RIGHT, ACTION.UP, ACTION.DOWN];

  function el(tag, cls, parent, text) {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  function build() {
    if (root) return;
    style = el('style', '', doc.head, CSS_TEXT);
    safe = el('div', '', doc.body); safe.id = 'pv-safe';
    root = el('div', '', doc.body); root.id = 'pv-touch';
    stickEl = el('div', 'pv-stick', root);
    for (const ch of ['▲', '▼', '◀', '▶']) el('i', '', stickEl, ch);
    knobEl = el('div', 'pv-knob', root);
    for (const [id, label, actions, d] of CLUSTER.concat(TOP)) {
      const e = el('div', 'pv-b' + (id === 'jump' || id === 'melee' ? ' warm' : ''), root, label);
      e.dataset.id = id;
      buttons.push({ id, el: e, actions, d, x: 0, y: 0, r: d / 2, held: 0 });
    }
    rotate = el('div', '', doc.body); rotate.id = 'pv-rotate';
    el('div', 'pv-phone', rotate);
    el('b', '', rotate, 'ROTATE YOUR PHONE');
    el('div', '', rotate, 'NEON REVENANT plays in landscape.');
    // No pinch or double-tap zoom, no rubber-band scroll, content under the notch (insets are read back).
    const meta = doc.querySelector('meta[name="viewport"]');
    if (meta) meta.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
    doc.documentElement.style.touchAction = 'none';
    doc.documentElement.style.overscrollBehavior = 'none';
  }

  function enable() {
    hiddenByKey = false;
    if (enabled) { dirty = true; return; }
    enabled = true; dirty = true;
    build();
    place();
    show();
  }

  // ---- layout: everything in CSS px, kept clear of the HUD corners (taken from the live HUD layout)
  function place() {
    if (!root) return;
    const W = win.innerWidth, H = win.innerHeight;
    portrait = H > W;
    const cs = getComputedStyle(safe);
    const sr = parseFloat(cs.paddingRight) || 0, sl = parseFloat(cs.paddingLeft) || 0, st = parseFloat(cs.paddingTop) || 0, sb = parseFloat(cs.paddingBottom) || 0;
    let s = Math.max(0.72, Math.min(1.35, Math.min(H / 390, W / 780)));
    // The HUD: view rectangle and unit in backbuffer px; k turns them into CSS px.
    let vl = 0, vt = 0, vr = W, vb = H, u = 0.67;
    if (uiRef && uiRef.backW > 0) {
      const k = W / uiRef.backW;
      vl = uiRef.left * k; vt = uiRef.top * k; vr = uiRef.right * k; vb = uiRef.bottom * k; u = uiRef.u * k;
    }
    const floor = Math.min(H - sb - 6, vb - 70 * u);       // above the weapon rings, bottom right
    // Shrink the cluster when the HUD is large in CSS px (low pixel ratio): its top stays under the money lines.
    s = Math.max(0.68, Math.min(s, (floor - vt - 123 * u) / 241));
    for (let i = 0; i < CLUSTER.length; i++) {
      const c = CLUSTER[i], b = buttons[i];
      b.r = c[3] * s / 2; b.x = W - sr - c[4] * s; b.y = floor - c[5] * s;
    }
    // MAP and PAUSE: right of the health block, left of the minimap.
    const mapLeft = Math.min(W - sr, vr) - 148 * u, ty = Math.max(vt, st) + 26;
    for (let i = 0; i < TOP.length; i++) {
      const b = buttons[CLUSTER.length + i];
      b.r = 20; b.x = mapLeft - 26 - i * 50; b.y = ty;
    }
    for (const b of buttons) {
      const st2 = b.el.style, d = b.r * 2;
      st2.width = st2.height = d + 'px'; st2.left = (b.x - b.r) + 'px'; st2.top = (b.y - b.r) + 'px';
      st2.fontSize = Math.max(9, Math.round(11 * s)) + 'px';
    }
    stick.r = STICK_R * s;
    stick.restX = sl + stick.r + 34 * s; stick.restY = H - sb - stick.r - 44 * s;
    if (stick.id < 0) { stick.x = stick.restX; stick.y = stick.restY; stick.dx = stick.dy = 0; }
    drawStick();
  }

  function drawStick() {
    const r = stick.r, k = r * 0.46, s = stickEl.style, n = knobEl.style;
    s.width = s.height = r * 2 + 'px'; s.left = (stick.x - r) + 'px'; s.top = (stick.y - r) + 'px';
    n.width = n.height = k * 2 + 'px'; n.left = (stick.x + stick.dx - k) + 'px'; n.top = (stick.y + stick.dy - k) + 'px';
    stickEl.classList.toggle('on', stick.id >= 0);
  }

  function show() {
    if (!root) return;
    const turn = enabled && !hiddenByKey && portrait;
    root.style.display = enabled && !hiddenByKey && !portrait && mode === MODE_PLAY ? 'block' : 'none';
    rotate.style.display = turn ? 'flex' : 'none';
  }

  // ---- holds
  function setDir(i, v) { if (dirs[i] !== v) { dirs[i] = v; input.setVirtual(DIR_ACTIONS[i], v); } }
  function stickRelease() {
    stick.id = -1; stick.dx = stick.dy = 0; stick.x = stick.restX; stick.y = stick.restY;
    for (let i = 0; i < 4; i++) setDir(i, false);
    if (stickEl) drawStick();
  }
  function stickMove(x, y) {
    let dx = x - stick.x, dy = y - stick.y;
    const m = Math.hypot(dx, dy), r = stick.r;
    if (m > r) {                                          // the base follows a long drag, so turning back is quick
      stick.x += dx * (m - r) / m; stick.y += dy * (m - r) / m;
      dx *= r / m; dy *= r / m;
    }
    stick.dx = dx; stick.dy = dy;
    const nx = dx / r, ny = dy / r, vertical = Math.abs(ny) > Math.abs(nx) * VERTICAL_BIAS;
    setDir(0, nx < -DEAD_X); setDir(1, nx > DEAD_X);
    setDir(2, vertical && ny < -DEAD_Y); setDir(3, vertical && ny > DEAD_Y);
    drawStick();
  }
  function hold(b, on) {
    const was = b.held;
    b.held = Math.max(0, was + (on ? 1 : -1));
    if (!!was === !!b.held) return;
    b.el.classList.toggle('on', !!b.held);
    for (const a of b.actions) input.setVirtual(a, !!b.held);
  }
  function releaseAll() {
    for (const f of fingers.values()) f.kind = 'dead';    // a finger from before the change does nothing more
    for (const b of buttons) { if (b.held) { b.held = 1; hold(b, false); } }
    stickRelease();
  }
  function buttonAt(x, y) {
    let best = null, bd = 1e9;
    for (const b of buttons) {
      const d = Math.hypot(x - b.x, y - b.y) - b.r;
      if (d < 12 && d < bd) { best = b; bd = d; }
    }
    return best;
  }

  /** The open screen outside menus.js, or null. */
  function extraScreen() { for (let i = 0; i < extra.length; i++) if (extra[i].active) return extra[i]; return null; }
  function screenName() { if (menus.active) return menus.active; const x = extraScreen(); return x ? x.active : ''; }
  function currentMode() { return menus.active || extraScreen() ? MODE_MENU : menus.winShown ? MODE_WIN : MODE_PLAY; }
  function sync() {
    const m = currentMode(), name = screenName();
    if (m === mode && name === screen) return;
    const changed = m !== mode;
    mode = m; screen = name; since = performance.now();
    if (changed) releaseAll();
    pauseSent = pauseSent && m === MODE_PLAY;
    show();
  }

  // ---- events
  // Touches on the host page's own controls (the arcade's GAMES button and switcher) keep their native click and scroll.
  const foreign = (e) => !!(e.target && e.target.closest && e.target.closest('[data-switch], .gsw'));

  function onStart(e) {
    if (force === '0' || foreign(e)) return;
    enable();
    if (e.cancelable) e.preventDefault();                 // no scroll, no zoom, no emulated mouse
    sync(); show();
    for (const t of e.changedTouches) {
      const x = t.clientX, y = t.clientY, f = { kind: 'dead', x0: x, y0: y, button: null };
      fingers.set(t.identifier, f);
      if (portrait) continue;
      if (mode !== MODE_PLAY) {
        const guarded = (mode === MODE_WIN || screen === 'death') && performance.now() - since < GUARD_MS;
        if (!guarded) f.kind = 'tap';
        continue;
      }
      const b = buttonAt(x, y);
      if (b) { f.kind = 'button'; f.button = b; hold(b, true); continue; }
      if (x < win.innerWidth * 0.45 && y > win.innerHeight * 0.2 && stick.id < 0) {
        f.kind = 'stick'; stick.id = t.identifier;
        const r = stick.r;
        stick.x = Math.max(r * 0.6, x); stick.y = Math.min(win.innerHeight - r * 0.6, y);
        stickMove(x, y);
      }
    }
  }

  function onMove(e) {
    if (!enabled || foreign(e)) return;
    if (e.cancelable) e.preventDefault();
    for (const t of e.changedTouches) {
      const f = fingers.get(t.identifier);
      if (!f) continue;
      if (f.kind === 'stick') stickMove(t.clientX, t.clientY);
      else if (f.kind === 'button') {
        const b = buttonAt(t.clientX, t.clientY);         // slide from one button to the next
        if (b && b !== f.button && b.id !== 'pause' && b.id !== 'map') { hold(f.button, false); f.button = b; hold(b, true); }
      }
    }
  }

  function onEnd(e) {
    if (!enabled || foreign(e)) return;
    if (e.cancelable) e.preventDefault();
    const cancelled = e.type === 'touchcancel';
    for (const t of e.changedTouches) {
      const f = fingers.get(t.identifier);
      if (!f) continue;
      fingers.delete(t.identifier);
      if (f.kind === 'stick') stickRelease();
      else if (f.kind === 'button') hold(f.button, false);
      else if (f.kind === 'tap' && !cancelled && Math.hypot(t.clientX - f.x0, t.clientY - f.y0) < TAP_SLOP) {
        sync();
        if (mode === MODE_MENU) {
          const c = doc.getElementById('game'), r = c.getBoundingClientRect();
          const target = menus.active ? menus : extraScreen();
          if (target) target.tap((t.clientX - r.left) / r.width, (t.clientY - r.top) / r.height);
        } else if (mode === MODE_WIN) { input.setVirtual(ACTION.JUMP, true); input.setVirtual(ACTION.JUMP, false); }
      }
    }
    if (!cancelled) win.dispatchEvent(new Event('pointerdown'));   // audio unlock, inside a real user activation
  }

  function onKey(e) {
    if (!enabled || force === '1' || !e.isTrusted) return;
    hiddenByKey = true; releaseAll(); show();
  }
  function onResize() { dirty = true; if (enabled) { releaseAll(); place(); show(); } }
  function onBlur() { releaseAll(); fingers.clear(); }
  function stop(e) { if (enabled && !foreign(e) && e.cancelable) e.preventDefault(); }

  const active = { passive: false };
  win.addEventListener('touchstart', onStart, active);
  win.addEventListener('touchmove', onMove, active);
  win.addEventListener('touchend', onEnd, active);
  win.addEventListener('touchcancel', onEnd, active);
  win.addEventListener('keydown', onKey);
  win.addEventListener('resize', onResize);
  win.addEventListener('blur', onBlur);
  doc.addEventListener('gesturestart', stop, active);     // iOS pinch
  doc.addEventListener('dblclick', stop, active);

  const touch = {
    /** True while the touch layout is in use (menus.js draws large buttons then). */
    get active() { return enabled && !hiddenByKey; },
    frame(ui) {
      uiRef = ui;
      if (!enabled) return;
      sync();
      if (dirty || ui.backW !== lastW || ui.backH !== lastH) { dirty = false; lastW = ui.backW; lastH = ui.backH; place(); show(); }
      // A game left running behind the rotate panel would kill the player: pause it once.
      if (!portrait) pauseSent = false;
      else if (mode === MODE_PLAY && !pauseSent && !hiddenByKey) {
        pauseSent = true; releaseAll();
        input.setVirtual(ACTION.PAUSE, true); input.setVirtual(ACTION.PAUSE, false);
      }
    },
    /** Route taps to another screen while its `active` is truthy and no menu is open. */
    addScreen(s) { if (s && extra.indexOf(s) < 0) extra.push(s); },
    /** Button and stick geometry in CSS px (tests). */
    layout() {
      return { portrait, mode, stick: { x: stick.restX, y: stick.restY, r: stick.r }, buttons: buttons.map((b) => ({ id: b.id, x: b.x, y: b.y, r: b.r })) };
    },
    destroy() {
      releaseAll();
      win.removeEventListener('touchstart', onStart, active); win.removeEventListener('touchmove', onMove, active);
      win.removeEventListener('touchend', onEnd, active); win.removeEventListener('touchcancel', onEnd, active);
      win.removeEventListener('keydown', onKey); win.removeEventListener('resize', onResize); win.removeEventListener('blur', onBlur);
      doc.removeEventListener('gesturestart', stop, active); doc.removeEventListener('dblclick', stop, active);
      for (const e of [root, rotate, safe, style]) if (e) e.remove();
    },
  };
  if (force === '1' || (coarse && force !== '0')) enable();
  return touch;
}
