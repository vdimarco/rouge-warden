// Input. Keyboard and mouse buttons now, pad as a stub. Read once per tick with poll().
// A press stays in a 6 frame buffer, so a jump pressed a little early still counts.

import { CONFIG } from './config.js';

export const ACTIONS = Object.freeze([
  'left', 'right', 'up', 'down', 'jump', 'attack', 'roll', 'skill1', 'skill2',
  'interact', 'pause', 'hud', 'shoot', 'turn',
]);

export const DEFAULT_KEYS = Object.freeze({
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  jump: ['Space', 'KeyK'], attack: ['KeyJ', 'KeyZ'], roll: ['ShiftLeft', 'KeyL'],
  skill1: ['KeyU'], skill2: ['KeyI'], interact: ['KeyE'], pause: ['Escape', 'KeyP'],
  shoot: ['KeyX', 'KeyO'],
  turn: ['KeyQ', 'KeyR'],          // round 13: turn the view of a turn room (content/turn.js)
  hud: ['F3'],
});

// Mouse buttons: left click attacks, right click parries, the middle button shoots. Touch and pen go through the
// touch controls.
export const DEFAULT_MOUSE = Object.freeze({ 0: 'attack', 1: 'shoot', 2: 'skill1' });

export function createInput(keymap = DEFAULT_KEYS, bufferFrames = CONFIG.inputBuffer) {
  const byCode = new Map();
  // Replace the key map (the controls screen). Every held action is let go first, so no key stays down under its old action.
  function setKeymap(map) {
    if (byCode.size) for (const a of ACTIONS) setAction(a, false);
    byCode.clear();
    for (const a of ACTIONS) for (const c of (map && map[a]) || []) byCode.set(c, a);
  }
  const raw = Object.fromEntries(ACTIONS.map((a) => [a, false]));   // key state now
  const state = { ...raw };            // snapshot at last poll
  const pressed = { ...raw };          // went down this tick
  const released = { ...raw };         // went up this tick
  const age = Object.fromEntries(ACTIONS.map((a) => [a, 1e9])); // ticks since last press
  const pendingDown = new Set();       // presses seen since last poll
  const pendingUp = new Set();
  let padFn = null;                    // stub: () => ({ action: bool, ... }) or null
  let enabled = true;
  setKeymap(keymap);

  function setAction(a, down) {
    if (!enabled && down) return;      // a paused input takes releases only
    if (down && !raw[a]) pendingDown.add(a);
    if (!down && raw[a]) pendingUp.add(a);
    raw[a] = down;
  }
  function setKey(code, down) {
    const a = byCode.get(code);
    if (a) setAction(a, down);
    return !!a;
  }
  function attach(target) {
    const kd = (e) => { if (setKey(e.code, true) && e.code !== 'F3') e.preventDefault(); };
    const ku = (e) => { setKey(e.code, false); };
    const blur = () => { for (const a of ACTIONS) setAction(a, false); };
    // A click on a page control (the menu button, a link, a form field) is not an attack.
    const onControl = (e) => !!(e.target && e.target.closest && e.target.closest('button, a, input, select, textarea, label'));
    const md = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      const a = DEFAULT_MOUSE[e.button];
      if (!a || onControl(e)) return;
      setAction(a, true);
      if (e.button === 2 || e.button === 1) e.preventDefault();   // no browser menu, no middle-click scroll
    };
    const mu = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      const a = DEFAULT_MOUSE[e.button];
      if (a) setAction(a, false);
    };
    // The right button parries, so the browser menu stays shut over the game. It still opens on page controls.
    const cm = (e) => { if (!onControl(e)) e.preventDefault(); };
    target.addEventListener('pointerdown', md);
    target.addEventListener('pointerup', mu);
    target.addEventListener('pointercancel', mu);
    target.addEventListener('contextmenu', cm);
    target.addEventListener('keydown', kd);
    target.addEventListener('keyup', ku);
    target.addEventListener('blur', blur);
    return () => {
      target.removeEventListener('keydown', kd);
      target.removeEventListener('keyup', ku);
      target.removeEventListener('blur', blur);
      target.removeEventListener('pointerdown', md);
      target.removeEventListener('pointerup', mu);
      target.removeEventListener('pointercancel', mu);
      target.removeEventListener('contextmenu', cm);
    };
  }
  // Pad stub: give a function that returns an action map. Real pad code comes later.
  function setPad(fn) { padFn = fn; }

  // Call once at the start of each sim tick.
  function poll() {
    if (padFn && enabled) {
      const p = padFn();
      if (p) for (const a of ACTIONS) if (a in p) setAction(a, !!p[a]);
    }
    for (const a of ACTIONS) {
      pressed[a] = pendingDown.has(a);
      released[a] = pendingUp.has(a);
      state[a] = raw[a];
      age[a] = pressed[a] ? 0 : age[a] + 1;
    }
    pendingDown.clear();
    pendingUp.clear();
  }
  // Pause or resume input. Pausing lets go of every action, and presses are ignored until it is on again.
  function setEnabled(on) {
    if (!on) for (const a of ACTIONS) setAction(a, false);
    enabled = !!on;
  }
  return {
    attach, setKey, setAction, setPad, poll, setEnabled, setKeymap,
    get enabled() { return enabled; },
    // True if any action went down this tick.
    anyPressed: () => ACTIONS.some((a) => pressed[a]),
    down: (a) => state[a],
    pressed: (a) => pressed[a],
    released: (a) => released[a],
    // True if the action was pressed within the last n ticks (default: the buffer).
    buffered: (a, n = bufferFrames) => age[a] < n,
    // Use up a buffered press so it does not fire twice.
    consume: (a) => { const ok = age[a] < bufferFrames; age[a] = 1e9; return ok; },
    // Axis from two actions: -1, 0 or 1.
    axis: (neg, pos) => (state[pos] ? 1 : 0) - (state[neg] ? 1 : 0),
    snapshot: () => ({ ...state }),
  };
}
