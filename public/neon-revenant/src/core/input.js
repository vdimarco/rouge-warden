// core/input.js: keyboard, mouse, gamepad and touch (virtual buttons) as game actions. Lane B.
//
// Device events only set flags. All game-visible state changes inside sample(tick), which
// the fixed step calls once per tick, so the sim sees the same input on every machine for
// the same sequence of samples.
//   - A key pressed and released between two ticks still counts as one press (edge latch).
//   - Each press records its tick; buffered(action, seconds) is true while that press is
//     younger than the window and has not been consumed. sample() runs during hitstop too,
//     so input keeps buffering then (SYNTHESIS 1.6).
//   - One key may drive several actions (E is SKILL2 and INTERACT, G17). Each action has its
//     own pressed flag and buffer; consuming one leaves the other.
//   - setScripted(actions) replaces all devices with a fixed held set (harness, replays).
//   - setVirtual(action, held) is the on-screen controls (ui/touch.js): same latch and buffer as
//     a key. The mouse events a browser makes up after a touch are ignored (a tap is not MELEE).
//
// Gamepads: navigator.getGamepads() returns a new array on every call, so it is only polled while
// at least one pad is connected (counted from the gamepadconnected / gamepaddisconnected events).
// A source passed in opts.getGamepads (tests, replays) is polled on every sample.
//
// Bindings format: config.BINDINGS (docs/CONTRACTS.md section 1).

import { INPUT } from '../config.js';
import { ACTION, ACTION_COUNT } from '../contracts.js';

const NEVER = -0x40000000;
const MOUSE_CODES = ['Mouse0', 'Mouse1', 'Mouse2', 'Mouse3', 'Mouse4'];
const TOUCH_MOUSE_MS = 800;                 // mouse events this soon after a touch are emulated ones

/**
 * @param {{addEventListener:Function, removeEventListener?:Function}} target   normally `window`
 * @param {{kb:string[][], pad:number[][], padAxisX:number, padAxisY:number, preventDefault:string[]}} bindings
 * @param {{getGamepads?:() => (ArrayLike<any>|null)}} [opts]   override the gamepad source (tests)
 */
export function createInput(target, bindings, opts) {
  const injected = !!(opts && opts.getGamepads);
  const getGamepads = injected ? opts.getGamepads : (() => {
    const nav = globalThis.navigator;
    return nav && nav.getGamepads ? nav.getGamepads() : null;
  });
  let padCount = injected ? 1 : 0;      // connected pads; an injected source always counts as one
  const padHost = !injected && typeof globalThis.addEventListener === 'function' ? globalThis : null;
  const onPadOn = () => { padCount++; };
  const onPadOff = () => { if (padCount > 0) padCount--; };
  if (padHost) {
    padHost.addEventListener('gamepadconnected', onPadOn);
    padHost.addEventListener('gamepaddisconnected', onPadOff);
  }

  // Per action, as seen by the sim after the last sample().
  const down = new Uint8Array(ACTION_COUNT);
  const prev = new Uint8Array(ACTION_COUNT);
  const pressedNow = new Uint8Array(ACTION_COUNT);
  const releasedNow = new Uint8Array(ACTION_COUNT);
  const pressTick = new Int32Array(ACTION_COUNT).fill(NEVER);
  // Set by device events, cleared by sample().
  const pressLatch = new Uint8Array(ACTION_COUNT);
  const scriptedHeld = new Uint8Array(ACTION_COUNT);
  const virtualHeld = new Uint8Array(ACTION_COUNT);
  let lastTouch = -TOUCH_MOUSE_MS;
  // Stick-as-digital state with hysteresis: left, right, up, down.
  const stickDigital = new Uint8Array(4);

  /** @type {Map<string, number>} */
  let codeIndex = new Map();
  /** @type {number[][]} action lists per code index */
  let codeActions = [];
  let codeHeld = new Uint8Array(0);
  /** @type {number[][]} code indices per action */
  let actionCodes = [];
  /** @type {number[][]} */
  let padButtons = [];
  let padAxisX = 0;
  let padAxisY = 1;
  /** @type {Set<string>} */
  let prevent = new Set();
  let mouse2Bound = false;

  let scripted = false;
  let tickNow = 0;
  let axX = 0;
  let axY = 0;
  let device = 'kb';
  let padIndex = -1;
  let anyPress = false;

  function setBindings(b) {
    codeIndex = new Map();
    codeActions = [];
    actionCodes = [];
    padButtons = [];
    for (let a = 0; a < ACTION_COUNT; a++) {
      const codes = b.kb[a] || [];
      const list = [];
      for (let i = 0; i < codes.length; i++) {
        let ci = codeIndex.get(codes[i]);
        if (ci === undefined) {
          ci = codeActions.length;
          codeIndex.set(codes[i], ci);
          codeActions.push([]);
        }
        codeActions[ci].push(a);
        list.push(ci);
      }
      actionCodes.push(list);
      padButtons.push((b.pad[a] || []).slice());
    }
    codeHeld = new Uint8Array(codeActions.length);
    padAxisX = b.padAxisX | 0;
    padAxisY = b.padAxisY | 0;
    prevent = new Set(b.preventDefault || []);
    mouse2Bound = codeIndex.has('Mouse2');
    pressLatch.fill(0);
  }

  function codeDown(code) {
    const ci = codeIndex.get(code);
    if (ci === undefined) return;
    device = 'kb';
    if (codeHeld[ci]) return;            // key repeat
    codeHeld[ci] = 1;
    const acts = codeActions[ci];
    for (let i = 0; i < acts.length; i++) pressLatch[acts[i]] = 1;
  }

  function codeUp(code) {
    const ci = codeIndex.get(code);
    if (ci !== undefined) codeHeld[ci] = 0;
  }

  function typingTarget(e) {
    const t = e.target;
    if (!t || !t.tagName) return false;
    const tag = t.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable === true;
  }

  function onKeyDown(e) {
    if (typingTarget(e)) return;
    if (prevent.has(e.code) && e.preventDefault) e.preventDefault();
    codeDown(e.code);
  }
  function onKeyUp(e) { codeUp(e.code); }
  function now() { return globalThis.performance ? globalThis.performance.now() : Date.now(); }
  function onTouch() { lastTouch = now(); }
  function onMouseDown(e) {
    if (now() - lastTouch < TOUCH_MOUSE_MS) return;
    if (e.button >= 0 && e.button < MOUSE_CODES.length) codeDown(MOUSE_CODES[e.button]);
  }
  function onMouseUp(e) { if (e.button >= 0 && e.button < MOUSE_CODES.length) codeUp(MOUSE_CODES[e.button]); }
  function onContextMenu(e) { if (mouse2Bound && e.preventDefault) e.preventDefault(); }
  function onBlur() { codeHeld.fill(0); pressLatch.fill(0); virtualHeld.fill(0); }

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('mousedown', onMouseDown);
  target.addEventListener('mouseup', onMouseUp);
  target.addEventListener('contextmenu', onContextMenu);
  target.addEventListener('blur', onBlur);
  target.addEventListener('touchstart', onTouch, { capture: true, passive: true });
  target.addEventListener('touchend', onTouch, { capture: true, passive: true });

  function deadzone(v) {
    const dz = INPUT.stickDeadzone;
    const m = v < 0 ? -v : v;
    if (m <= dz) return 0;
    const s = (m - dz) / (1 - dz);
    return v < 0 ? -(s > 1 ? 1 : s) : (s > 1 ? 1 : s);
  }

  function hysteresis(slot, value, on, off) {
    if (stickDigital[slot]) { if (value < off) stickDigital[slot] = 0; }
    else if (value > on) stickDigital[slot] = 1;
    return stickDigital[slot];
  }

  /** First connected pad, preferring the standard mapping. Returns null when there is none. */
  function findPad() {
    if (padCount === 0) { padIndex = -1; return null; }
    let pads = null;
    try { pads = getGamepads(); } catch (_) { pads = null; }
    if (!pads) { padIndex = -1; return null; }
    let found = null;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (!p || p.connected === false) continue;
      if (p.mapping === 'standard') { padIndex = i; return p; }
      if (!found) { found = p; padIndex = i; }
    }
    if (!found) padIndex = -1;
    return found;
  }

  function padButtonDown(pad, action) {
    const list = padButtons[action];
    const buttons = pad.buttons;
    for (let i = 0; i < list.length; i++) {
      const b = buttons[list[i]];
      if (b && (b.pressed || b.value > INPUT.triggerThreshold)) return 1;
    }
    return 0;
  }

  const input = {
    /**
     * Once per fixed tick, before anything reads input. Polls the gamepad, turns the
     * latches into pressed/released for this tick and stamps the buffer.
     */
    sample(tick) {
      tickNow = tick;
      anyPress = false;
      let stickX = 0;
      let stickY = 0;
      const pad = scripted ? null : findPad();
      if (pad) {
        const axes = pad.axes;
        const rx = axes && axes.length > padAxisX ? axes[padAxisX] : 0;
        const ry = axes && axes.length > padAxisY ? axes[padAxisY] : 0;
        stickX = deadzone(rx);
        stickY = deadzone(ry);
        const vOff = INPUT.verticalThreshold - (INPUT.digitalOn - INPUT.digitalOff);
        hysteresis(0, -rx, INPUT.digitalOn, INPUT.digitalOff);
        hysteresis(1, rx, INPUT.digitalOn, INPUT.digitalOff);
        hysteresis(2, -ry, INPUT.verticalThreshold, vOff);
        hysteresis(3, ry, INPUT.verticalThreshold, vOff);
        if (stickX !== 0 || stickY !== 0) device = 'pad';
      } else {
        stickDigital.fill(0);
      }

      let digX = 0;
      let digY = 0;
      for (let a = 0; a < ACTION_COUNT; a++) {
        let d = 0;
        let latched = 0;
        if (scripted) {
          d = scriptedHeld[a];
        } else {
          const codes = actionCodes[a];
          for (let i = 0; i < codes.length; i++) if (codeHeld[codes[i]]) { d = 1; break; }
          latched = pressLatch[a];
          if (latched || virtualHeld[a]) d = 1;
          if (pad && padButtonDown(pad, a)) { d = 1; device = 'pad'; }
        }
        // Keys and d-pad give a full-strength axis; the stick alone gives its analog value.
        if (d) {
          if (a === ACTION.LEFT) digX -= 1;
          else if (a === ACTION.RIGHT) digX += 1;
          else if (a === ACTION.UP) digY -= 1;
          else if (a === ACTION.DOWN) digY += 1;
        }
        if (!d && pad) {
          if (a === ACTION.LEFT) d = stickDigital[0];
          else if (a === ACTION.RIGHT) d = stickDigital[1];
          else if (a === ACTION.UP) d = stickDigital[2];
          else if (a === ACTION.DOWN) d = stickDigital[3];
        }
        const was = down[a];
        prev[a] = was;
        const p = (latched || (d && !was)) ? 1 : 0;
        pressedNow[a] = p;
        releasedNow[a] = (!d && was) ? 1 : 0;
        down[a] = d;
        if (p) { pressTick[a] = tick; anyPress = true; }
        pressLatch[a] = 0;
      }
      axX = digX !== 0 ? digX : stickX;
      axY = digY !== 0 ? digY : stickY;
    },

    /** Held this tick. */
    down(action) { return down[action] === 1; },
    /** Went down this tick (or was tapped between this tick and the last). */
    pressed(action) { return pressedNow[action] === 1; },
    /** Went up this tick. */
    released(action) { return releasedNow[action] === 1; },

    /** True while the last press of the action is at most `seconds` old and not consumed. */
    buffered(action, seconds) {
      const age = tickNow - pressTick[action];
      return age >= 0 && age <= Math.round(seconds * 60);
    },

    /** Use up the action's press: buffered() and pressed() are false until the next press. */
    consume(action) { pressTick[action] = NEVER; pressedNow[action] = 0; },

    /** Horizontal axis in [-1, 1]: -1/0/1 from keys or d-pad, analog from the stick. Right is +. */
    axisX() { return axX; },
    /** Vertical axis in [-1, 1]. Down is + (world y is down). */
    axisY() { return axY; },

    /** @returns {'kb'|'pad'} the device that was used last; drives button glyphs. */
    lastDevice() { return /** @type {'kb'|'pad'} */ (device); },

    /** True if any action was pressed this tick ("press any key", audio unlock). */
    anyPressed() { return anyPress; },

    /** Dual-rumble on the active pad. Does nothing without a pad or without actuator support. */
    rumble(ms, weak, strong) {
      if (padIndex < 0) return;
      try {
        const pads = getGamepads();
        const pad = pads && pads[padIndex];
        const act = pad && pad.vibrationActuator;
        if (!act || !act.playEffect) return;
        const p = act.playEffect('dual-rumble', { startDelay: 0, duration: ms, weakMagnitude: weak, strongMagnitude: strong });
        if (p && p.catch) p.catch(() => {});
      } catch (_) { /* rumble is optional */ }
    },

    /** On-screen controls: hold or release one action. A press shorter than a tick still counts. */
    setVirtual(action, held) {
      if (!(action >= 0 && action < ACTION_COUNT)) return;
      if (held && !virtualHeld[action]) { pressLatch[action] = 1; device = 'kb'; }
      virtualHeld[action] = held ? 1 : 0;
    },

    /**
     * Replace all devices with a fixed held set, from the next sample() on.
     * Pass an array of contracts.ACTION ids, or null to go back to devices.
     */
    setScripted(actions) {
      scriptedHeld.fill(0);
      if (!actions) { scripted = false; return; }
      scripted = true;
      for (let i = 0; i < actions.length; i++) {
        const a = actions[i];
        if (a >= 0 && a < ACTION_COUNT) scriptedHeld[a] = 1;
      }
    },

    /** Rebuild the key and button maps (options menu). Held keys are forgotten. */
    setBindings,

    /** Forget all state: held keys, latches, buffers. Call on scene load or when the tick counter restarts. */
    reset() {
      down.fill(0); prev.fill(0); pressedNow.fill(0); releasedNow.fill(0);
      pressTick.fill(NEVER); pressLatch.fill(0); codeHeld.fill(0); virtualHeld.fill(0); stickDigital.fill(0);
      axX = 0; axY = 0; anyPress = false;
    },

    /** Remove the event listeners. */
    destroy() {
      if (padHost && padHost.removeEventListener) {
        padHost.removeEventListener('gamepadconnected', onPadOn);
        padHost.removeEventListener('gamepaddisconnected', onPadOff);
      }
      if (!target.removeEventListener) return;
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('mousedown', onMouseDown);
      target.removeEventListener('mouseup', onMouseUp);
      target.removeEventListener('contextmenu', onContextMenu);
      target.removeEventListener('blur', onBlur);
      target.removeEventListener('touchstart', onTouch, { capture: true });
      target.removeEventListener('touchend', onTouch, { capture: true });
    },
  };

  setBindings(bindings);
  return input;
}
