// The screen runner (package G5): runs SCREENS and does what their actions say, so GI only handles
// the actions that touch the match. ARCHITECTURE 8 state machine:
// title -> side -> pick -> loading -> match -> result, plus pause, settings, howto.
//   createFlow({ settings, keys, start, onAction }) -> { screen, params, stack, draw(ui, L, dt, app), go(id, params), back(), log }
// keys: the live engine/input createActions object (keymap, remap, reset, save) for the Keys page.
// Without it the flow makes its own one on the same saved map ('hollow-crown:keys'), so a remap is
// kept, but a live actions object only sees it after a reload.
// - { go: id, params }: open id; the current screen goes on the back stack. 'title' clears the stack.
//   go 'match' (from loading) leaves the menus: flow.screen becomes 'match' and onAction gets it.
// - { back: true }: back to the screen before (nothing if the stack is empty).
// - { setting: { key, value } }: settings.set(key, value) (saved at once).
// - { start }: open 'loading' with the start choice as params; the stack is cleared.
// - { resume }, { surrender }: passed to onAction; resume returns to 'match'.
// - { quit }: open 'title'.
// Every action is also handed to onAction(action, flow) first; return true there to take it over.
import { SCREENS } from './list.js';
import { createActions } from '../../../engine/input/actions.js';

// A key map with no input attached: reads and saves the stored map only.
const NO_INPUT = { events: [], mouse: { x: 0, y: 0 } };

export function createFlow(opts = {}) {
  const settings = opts.settings || null;
  let keys = opts.keys || null;
  const keysFor = () => keys || (keys = createActions(NO_INPUT, null, {}));
  const st = { screen: opts.start || 'title', params: opts.params || {}, t: 0, stack: [], log: [] };
  let pendingFocusReset = true;
  const open = (id, params, keep) => {
    if (keep && st.screen !== 'match') st.stack.push({ screen: st.screen, params: st.params });
    if (!keep) st.stack.length = 0;
    st.screen = id; st.params = params || {}; st.t = 0; pendingFocusReset = true;
  };
  const flow = {
    get screen() { return st.screen; },
    get params() { return st.params; },
    get stack() { return st.stack.map((s) => s.screen); },
    get t() { return st.t; },
    log: st.log,
    go(id, params) { open(id, params, id !== 'title' && id !== 'match'); },
    // Open a screen over the match (pause) or at its end (result) without a back stack.
    open(id, params) { open(id, params, false); },
    back() {
      const prev = st.stack.pop();
      if (prev) { st.screen = prev.screen; st.params = prev.params; st.t = 0; pendingFocusReset = true; return true; }
      return false;
    },
    apply(a) {
      if (!a) return null;
      st.log.push({ screen: st.screen, action: a });
      if (st.log.length > 200) st.log.shift();
      if (opts.onAction && opts.onAction(a, flow) === true) return a;
      if (a.setting) { if (settings) settings.set(a.setting.key, a.setting.value); }
      else if (a.back) flow.back();
      else if (a.start) open('loading', { ...a.start }, false);
      else if (a.go) flow.go(a.go, a.params);
      else if (a.quit) open('title', {}, false);
      else if (a.resume) { st.screen = 'match'; st.stack.length = 0; pendingFocusReset = true; }
      return a;
    },
    // Draw the current screen and apply its action. app: extra facts for the screens (unlocked,
    // time, loaded ...); settings values are added. -> the action or null
    draw(ui, L, dt = 0, app = {}) {
      const scr = SCREENS[st.screen];
      if (!scr) return null;
      if (pendingFocusReset) { ui.setFocus(null); pendingFocusReset = false; }
      const s = { app: { ...app, settings: settings ? settings.all() : app.settings, keys: app.keys || keysFor() }, params: st.params, t: st.t };
      const a = scr.draw(ui, L, s);
      st.t += dt;
      return flow.apply(a);
    },
  };
  return flow;
}
