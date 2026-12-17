// Gamepad mapping (ARCHITECTURE 2.10, 7.3) for the W3C "standard" layout:
// left stick moves, right stick aims the held ability, A attacks (auto-target), X Y B RB are
// Q W E R (hold to aim, release to cast), LB held + X Y B A RB RT uses item 1..6, Start pauses, Back holds the
// scoreboard, D-pad moves menu focus. Commands are the objects of actions.js, plus
//   nav { dir:'up'|'down'|'left'|'right' }, confirm, back, itemWheel { on }, aim (see touch.js).
import { CONFIG } from '../core/config.js';
import { aimDistance, screenDirToWorld } from './touch.js';

export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const CAST = { [PAD.X]: 'Q', [PAD.Y]: 'W', [PAD.B]: 'E', [PAD.RB]: 'R' };
export const ITEM_BUTTONS = [PAD.X, PAD.Y, PAD.B, PAD.A, PAD.RB, PAD.RT]; // LB held: items 1..6
const NAV = { [PAD.UP]: 'up', [PAD.DOWN]: 'down', [PAD.LEFT]: 'left', [PAD.RIGHT]: 'right' };
export const PAD_DEAD = 0.25; // radial dead zone
const AHEAD = 2;

// Radial dead zone, rescaled so output starts at 0 just past it.
export function deadzone(x, y, dead = PAD_DEAD) {
  const l = Math.hypot(x, y);
  if (l <= dead) return null;
  const k = Math.min(1, (l - dead) / (1 - dead)) / l;
  return [x * k, y * k];
}

// opts: { hero() -> [x,z], abilityInfo(slot) -> { shape, range }, pitchDeg, menu (true: A confirms, B backs) }
export function createPadControls(opts = {}) {
  const info = opts.abilityInfo || (() => ({ shape: 'line', range: 6 }));
  const pitch = opts.pitchDeg ?? CONFIG.pitchDeg;
  let prev = [];
  let moving = false;
  let held = null; // { slot, button, dir }
  let menu = !!opts.menu;

  const down = (pad, i) => !!(pad && pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.5));
  return {
    get aiming() { return held ? { slot: held.slot, dir: held.dir, power: held.power } : null; },
    setMenu(on) { menu = !!on; if (menu) { held = null; moving = false; } },
    // pad: one gamepad state from input.pads (or null); frame: { tick } -> commands
    update(pad, frame) {
      const tick = frame.tick | 0;
      const out = [];
      const push = (c) => { c.tick = tick; c.src = 'pad'; out.push(c); };
      const now = [];
      for (let i = 0; i < 17; i++) now[i] = down(pad, i);
      const pressed = (i) => now[i] && !prev[i];
      const released = (i) => !now[i] && prev[i];
      if (!pad) held = null; // disconnecting is not releasing a cast

      for (const i of Object.keys(NAV)) if (pressed(+i)) push({ type: 'nav', dir: NAV[i] });
      if (pressed(PAD.START)) push({ type: 'pause' });
      if (pressed(PAD.BACK)) push({ type: 'scoreboard', on: true });
      if (released(PAD.BACK)) push({ type: 'scoreboard', on: false });
      if (menu) {
        if (pressed(PAD.A)) push({ type: 'confirm' });
        if (pressed(PAD.B)) push({ type: 'back' });
        prev = now;
        return out;
      }
      if (pressed(PAD.LB)) push({ type: 'itemWheel', on: true });
      if (released(PAD.LB)) push({ type: 'itemWheel', on: false });
      // ITEMS (R7): hold LB and press X Y B A RB RT to use item 1..6 (aimed for you, like a touch tap).
      // With LB held those buttons start no cast and no attack, so nothing collides; the sticks still work.
      const itemsHeld = now[PAD.LB];
      const learning = now[PAD.LT] && !itemsHeld;
      if (itemsHeld || learning) held = null;
      if (learning) for (const i of Object.keys(CAST)) if (pressed(+i)) push({ type: 'levelUp', slot: CAST[i] });
      if (itemsHeld) for (let k = 0; k < ITEM_BUTTONS.length; k++) if (pressed(ITEM_BUTTONS[k])) push({ type: 'item', slot: k + 1, auto: true });
      if (pressed(PAD.A) && !itemsHeld) push({ type: 'attack', auto: true });

      const axes = (pad && pad.axes) || [];
      const r = deadzone(axes[2] || 0, axes[3] || 0);
      const aimDir = r ? screenDirToWorld(r[0], r[1], pitch) : null;
      if (held && now[held.button]) {
        if (aimDir) { held.dir = aimDir; held.power = Math.min(1, Math.hypot(r[0], r[1])); }
        if (held.dir) push({ type: 'aim', slot: held.slot, state: 'move', dir: held.dir, power: held.power, shape: info(held.slot).shape, cancel: false });
      } else if (held) {
        if (aimDir) { held.dir = aimDir; held.power = Math.min(1, Math.hypot(r[0], r[1])); }
        const c = { type: 'cast', slot: held.slot };
        if (held.dir) {
          c.dir = held.dir; c.power = held.power;
          const ai = info(held.slot), hero = opts.hero && opts.hero();
          if (hero && ai.range) { const d = aimDistance(ai, held.power); c.x = hero[0] + held.dir[0] * d; c.z = hero[1] + held.dir[1] * d; }
        } else c.auto = true;
        push(c);
        held = null;
      }

      // X released and Y pressed can arrive together. Finish the old cast before arming the next.
      if (!held) {
        for (const i of Object.keys(CAST)) if (pressed(+i) && !itemsHeld && !learning) {
          held = { slot: CAST[i], button: +i, dir: aimDir, power: r ? Math.min(1, Math.hypot(...r)) : 0 };
          push({ type: 'aim', slot: held.slot, state: 'start', dir: held.dir, power: held.power, shape: info(held.slot).shape, cancel: false });
          break;
        }
      }

      const l = deadzone(axes[0] || 0, axes[1] || 0);
      if (l) {
        const dir = screenDirToWorld(l[0], l[1], pitch);
        const c = { type: 'move', dir, ahead: AHEAD };
        const hero = opts.hero && opts.hero();
        if (hero) { c.x = hero[0] + dir[0] * AHEAD; c.z = hero[1] + dir[1] * AHEAD; }
        push(c);
        moving = true;
      } else if (moving) { push({ type: 'stop' }); moving = false; }
      prev = now;
      return out;
    },
  };
}
