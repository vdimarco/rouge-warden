// Input data for the UI layer: key and pad bindings (plain data, kept in the save), the gamepad reader and the
// feed that puts pad and touch state into the core input. Nothing here listens to the DOM. The game loop calls
// pad.poll() and feed.apply() once per tick, before core.input.poll().
import { DEFAULT_KEYS } from '../core/input.js';

// Actions a player can bind. `hud` (F3, the perf HUD) is a tool key and is not in the list.
export const BIND_ACTIONS = Object.freeze(['left', 'right', 'up', 'down', 'jump', 'attack', 'shoot', 'roll', 'skill1', 'skill2', 'interact', 'turn', 'pause']);
export const ACTION_LABEL = Object.freeze({
  left: 'LEFT', right: 'RIGHT', up: 'UP', down: 'DOWN', jump: 'JUMP', attack: 'ATTACK', shoot: 'SHOOT', roll: 'ROLL',
  skill1: 'PARRY', skill2: 'FLASK', interact: 'USE', turn: 'TURN', pause: 'PAUSE',
});
// Standard gamepad mapping (W3C): 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 back, 9 start, 12..15 d-pad.
export const DEFAULT_PAD = Object.freeze({
  left: [14], right: [15], up: [12], down: [13], jump: [0], roll: [1], attack: [2], interact: [3],
  skill1: [4], skill2: [5], pause: [9], shoot: [7], turn: [6],
});
const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'BACK', 'START', 'LS', 'RS', 'D-UP', 'D-DOWN', 'D-LEFT', 'D-RIGHT', 'HOME'];
export const SLOTS = 2;                 // codes per action
// Escape always pauses, so a player cannot lock the menu away.
export const FIXED_KEY = 'Escape';

export function defaultBindings() {
  const keys = {}, pad = {};
  for (const a of BIND_ACTIONS) { keys[a] = DEFAULT_KEYS[a].slice(0, SLOTS); pad[a] = DEFAULT_PAD[a].slice(0, SLOTS); }
  return { keys, pad };
}

const okKey = (c) => typeof c === 'string' && /^[A-Za-z0-9]{1,24}$/.test(c);
const okPad = (c) => Number.isInteger(c) && c >= 0 && c < 32;

// Make bindings safe: known actions only, valid codes only, one action per code, no action left with no code,
// Escape on pause. A broken value gives the defaults.
export function cleanBindings(raw) {
  const def = defaultBindings(), out = { keys: {}, pad: {} };
  for (const [dev, ok] of [['keys', okKey], ['pad', okPad]]) {
    const used = new Set(), src = raw && typeof raw === 'object' && raw[dev] && typeof raw[dev] === 'object' ? raw[dev] : {};
    for (const a of BIND_ACTIONS) {
      const list = [];
      for (const c of Array.isArray(src[a]) ? src[a] : []) {
        if (list.length >= SLOTS || !ok(c) || used.has(c)) continue;
        if (dev === 'keys' && c === FIXED_KEY && a !== 'pause') continue;
        list.push(c); used.add(c);
      }
      out[dev][a] = list;
    }
    // An action with no code takes its defaults that are still free.
    for (const a of BIND_ACTIONS) {
      if (out[dev][a].length) continue;
      for (const c of def[dev][a]) if (!used.has(c)) { out[dev][a].push(c); used.add(c); }
    }
    if (dev === 'keys' && !out.keys.pause.includes(FIXED_KEY)) out.keys.pause = [FIXED_KEY, ...out.keys.pause].slice(0, SLOTS);
  }
  return out;
}

// Put `code` on slot `slot` of `action`. If another action has the code, the two swap: the other action takes
// the code this slot had. If this slot was empty, the other action gives the code up, unless it is its only one. Returns { ok, swapped: action | null, reason }. The bindings object is changed in place.
function rebind(b, dev, action, slot, code) {
  const map = b[dev];
  if (!BIND_ACTIONS.includes(action) || slot < 0 || slot >= SLOTS) return { ok: false, swapped: null, reason: 'unknown action or slot' };
  if (!(dev === 'keys' ? okKey(code) : okPad(code))) return { ok: false, swapped: null, reason: 'bad code' };
  if (dev === 'keys' && code === FIXED_KEY && action !== 'pause') return { ok: false, swapped: null, reason: 'Escape always pauses' };
  const old = map[action][slot];
  if (dev === 'keys' && old === FIXED_KEY) return { ok: false, swapped: null, reason: 'Escape always pauses' };
  if (old === code) return { ok: true, swapped: null, reason: '' };
  let other = null, at = -1;
  for (const a of BIND_ACTIONS) { const i = map[a].indexOf(code); if (i >= 0) { other = a; at = i; } }
  if (other === action) {                       // the code is on the other slot of this action: the slots swap
    if (old === undefined) return { ok: true, swapped: null, reason: '' };
    map[action][at] = old; map[action][slot] = code;
    return { ok: true, swapped: null, reason: '' };
  }
  if (other) {
    if (old !== undefined) map[other][at] = old;
    else if (map[other].length > 1) map[other].splice(at, 1);
    else return { ok: false, swapped: null, reason: ACTION_LABEL[other] + ' would have no button' };
  }
  if (old === undefined) map[action].push(code); else map[action][slot] = code;
  return { ok: true, swapped: other, reason: '' };
}
export const rebindKey = (b, action, slot, code) => rebind(b, 'keys', action, slot, code);
export const rebindPad = (b, action, slot, button) => rebind(b, 'pad', action, slot, button);

// The keymap for core createInput / createCore({ keymap }).
export function keymapOf(b) {
  const km = {};
  for (const a of BIND_ACTIONS) km[a] = b.keys[a].slice();
  km.hud = DEFAULT_KEYS.hud.slice();
  return km;
}

const KEY_NAMES = { Space: 'SPACE', Escape: 'ESC', Enter: 'ENTER', Tab: 'TAB', Backspace: 'BKSP', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', ArrowUp: 'UP', ArrowDown: 'DOWN',
  ShiftLeft: 'L SHIFT', ShiftRight: 'R SHIFT', ControlLeft: 'L CTRL', ControlRight: 'R CTRL', AltLeft: 'L ALT', AltRight: 'R ALT' };
const labelCache = new Map();
// A short name for a KeyboardEvent.code, in the UI font: KeyA -> A, Digit1 -> 1, ArrowLeft -> LEFT.
export function keyLabel(code) {
  let s = labelCache.get(code);
  if (s === undefined) {
    s = KEY_NAMES[code] || (/^Key[A-Z]$/.test(code) ? code[3] : /^Digit\d$/.test(code) ? code[5] : /^Numpad/.test(code) ? 'NUM ' + code.slice(6).toUpperCase() : String(code).toUpperCase()).slice(0, 9);
    labelCache.set(code, s);
  }
  return s;
}
export const padLabel = (i) => PAD_NAMES[i] || 'B' + i;

// The name of the control for an action, for a prompt on screen, by the input the player used last.
// device: 'keys' (every key bound to the action, as 'Q/R'), 'pad' (its first pad button, as 'LT') or 'touch' (the
// word on the touch button: touchWord, or the action's name). The same labels as the controls screen.
export const INPUT_DEVICES = Object.freeze(['keys', 'pad', 'touch']);
export function bindLabel(bindings, action, device = 'keys', touchWord = '') {
  if (device === 'touch') return touchWord || ACTION_LABEL[action] || String(action).toUpperCase();
  const b = bindings || defaultBindings();
  if (device === 'pad' && b.pad && b.pad[action] && b.pad[action].length) return padLabel(b.pad[action][0]);
  const keys = (b.keys && b.keys[action]) || [];
  return keys.length ? keys.map(keyLabel).join('/') : ACTION_LABEL[action] || String(action).toUpperCase();
}
// Put the control's name in a line of text: every '{KEY}' becomes the label.
export const withKey = (text, label) => String(text).split('{KEY}').join(label);

// ---------------------------------------------------------------- gamepad
// createGamepad({ getPads, bindings, deadzone }) -> { state, poll(), setBindings(b) }
// getPads: () => the list from navigator.getGamepads() (given by the host, so tests run in node).
// state = { connected, id, actions: { left: bool, ... }, ax, ay, last }    last: the button that went down in the
// last poll (-1 if none), for the rebinding screen.
export function createGamepad(opts = {}) {
  const getPads = opts.getPads || (() => (typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null));
  const dead = opts.deadzone ?? 0.35;
  let pad = (opts.bindings || defaultBindings()).pad;
  const actions = {};
  for (const a of BIND_ACTIONS) actions[a] = false;
  const was = new Uint8Array(32);
  const state = { connected: false, id: '', actions, ax: 0, ay: 0, last: -1 };
  const isDown = (gp, i) => { const b = gp.buttons[i]; return !!b && (b.pressed || b.value > 0.5); };

  function poll() {
    let gp = null;
    const list = getPads();
    if (list) for (let i = 0; i < list.length; i++) { const g = list[i]; if (g && g.connected !== false && g.buttons) { if (!gp || (g.mapping === 'standard' && gp.mapping !== 'standard')) gp = g; } }
    state.last = -1;
    if (!gp) {
      if (state.connected) { state.connected = false; state.id = ''; state.ax = 0; state.ay = 0; was.fill(0); for (const a of BIND_ACTIONS) actions[a] = false; }
      return state;
    }
    state.connected = true; state.id = gp.id || '';
    const n = Math.min(32, gp.buttons.length);
    for (let i = 0; i < n; i++) { const d = isDown(gp, i) ? 1 : 0; if (d && !was[i] && state.last < 0) state.last = i; was[i] = d; }
    let ax = gp.axes && gp.axes.length > 1 ? gp.axes[0] : 0, ay = gp.axes && gp.axes.length > 1 ? gp.axes[1] : 0;
    if (Math.hypot(ax, ay) < dead) { ax = 0; ay = 0; }
    state.ax = ax; state.ay = ay;
    for (let k = 0; k < BIND_ACTIONS.length; k++) {
      const a = BIND_ACTIONS[k], codes = pad[a];
      let d = false;
      for (let j = 0; j < codes.length; j++) if (codes[j] < n && was[codes[j]]) d = true;
      actions[a] = d;
    }
    // The left stick moves too. 0.38 is the 8-way split: past it on one axis counts as that direction.
    if (ax < -0.38) actions.left = true; else if (ax > 0.38) actions.right = true;
    if (ay < -0.38) actions.up = true; else if (ay > 0.38) actions.down = true;
    return state;
  }
  return { state, poll, setBindings(b) { pad = b.pad; } };
}

// ---------------------------------------------------------------- feed
// Puts pad and touch actions into the core input. It calls input.setAction only when the joined state of an
// action changes, so a held key is not let go by an idle pad.
//   feed.apply(core.input, pad.state.actions, touch.state)      // either source may be null
export function createInputFeed() {
  const last = {};
  for (const a of BIND_ACTIONS) last[a] = false;
  return {
    apply(input, a, b) {
      for (let i = 0; i < BIND_ACTIONS.length; i++) {
        const id = BIND_ACTIONS[i];
        const v = !!((a && a[id]) || (b && b[id]));
        if (v !== last[id]) { last[id] = v; input.setAction(id, v); }
      }
    },
    // Let go of everything the feed holds (on pause, on blur).
    release(input) { for (const id of BIND_ACTIONS) if (last[id]) { last[id] = false; input.setAction(id, false); } },
  };
}

// Copy the core input into plain data for ui.step(): out.down[a] and out.pressed[a].
export function readInput(input, out = { down: {}, pressed: {} }) {
  for (let i = 0; i < BIND_ACTIONS.length; i++) {
    const a = BIND_ACTIONS[i];
    out.down[a] = input.down(a); out.pressed[a] = input.pressed(a);
  }
  return out;
}
