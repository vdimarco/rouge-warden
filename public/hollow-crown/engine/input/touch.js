// Touch controls (ARCHITECTURE 2.10, 7.2): a floating move stick on any free battlefield drag,
// an attack button, Q W E R with drag to aim (line, cone or circle preview), a cancel zone, tap
// for auto-target, item buttons, top buttons (Hold Fast, shop, pause) and minimap drag to look.
// All rects are css px { id, x, y, w, h }. Every control is at least 44 css px on its shorter side.
// Commands are the objects of actions.js, plus:
//   aim { slot, state:'start'|'move', dir:[dx,dz]|null, power 0..1, shape, cancel }  (preview only)
//   look { u, v } (minimap, 0..1)
//   itemInfo { slot, on } (an item slot held still for LONG_PRESS_MS: show its tooltip; on:false when let go)
//   tap { x, y } (css px): a short touch on the world with no drag, outside every control and in the
//   stick zone without a drag (Mobile package; the app turns it into move, attack or follow).
//   attack { auto:true } on a short tap of the attack button (the app attack-moves toward the nearest foe),
//   attack { auto:true, hero:true } once the button is held HOLD_TICKS (the app locks onto the nearest enemy hero).
//   levelUp { slot } from a level-up button (layout.levels, shown while opts.canLevel(slot) is true).
//   recall from the recall button (layout.buttons, like Hold Fast, shop and pause).
import { CONFIG } from '../core/config.js';
import { MIN_TOUCH_CSS } from '../ui/layout.js';

const SLOTS = ['Q', 'W', 'E', 'R'];
const DEAD = 10; // css px before a drag counts
const AHEAD = 2; // tiles: the stick's move order point (ARCHITECTURE 7.2)
export const LONG_PRESS_MS = 450; // an item slot held this long shows its tooltip (itemInfo) instead of a use
// The attack button held this many sim ticks (about 0.35 s) locks onto the nearest enemy hero. Ticks, not
// wall time, so a slow frame (software WebGL in the checks) does not turn a tap into a hold.
export const HOLD_TICKS = 11;
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// Screen direction -> world [dx, dz]. On the ground a screen pixel down covers 1 / sin(pitch) more
// depth than a pixel across, so the world direction is corrected before normalizing.
export function screenDirToWorld(sx, sy, pitchDeg = CONFIG.pitchDeg) {
  const k = 1 / Math.sin((pitchDeg * Math.PI) / 180);
  const x = sx, z = sy * k;
  const l = Math.hypot(x, z);
  return l ? [x / l, z / l] : [0, 0];
}

// Ground targets and unit selection use the stick's distance. A cone or line
// still projects to its full range even with a small thumb movement.
export function aimDistance(info, power) {
  const r = info.range || 0;
  return info.target === 'unit' || info.shape === 'circle' || (info.target === 'point' && !info.shape) ? r * power : r;
}

// Default touch layout for a computeLayout() result (css px). G5's game/ui/touch-layout.js may
// pass its own rects with the same fields.
export function touchLayout(L) {
  const s = L.cssSafe, m = 8, A = 52, T = 68, I = 44, B = 44;
  const right = s.x + s.w - m, bottom = s.y + s.h - m;
  const attack = { id: 'attack', x: right - T, y: bottom - T, w: T, h: T };
  const cx = attack.x + T / 2, cy = attack.y + T / 2;
  // Q W E R in an arc round the attack button (centres relative to it).
  const off = { Q: [-66, 8], W: [-70, -62], E: [-8, -66], R: [-130, 0] };
  const abilities = SLOTS.map((slot) => ({ id: slot, slot, x: cx + off[slot][0] - A / 2, y: cy + off[slot][1] - A / 2, w: A, h: A }));
  const top = Math.min(...abilities.map((a) => a.y));
  const items = [];
  const rowW = 6 * I + 5 * 4;
  for (let i = 0; i < 6; i++) items.push({ id: 'item' + (i + 1), slot: i + 1, x: right - rowW + i * (I + 4), y: top - 8 - I, w: I, h: I });
  const mm = L.name === 'desktop' ? 160 : L.name === 'landscape-phone' ? 120 : 104;
  const minimap = L.name === 'portrait-phone'
    ? { id: 'minimap', x: s.x + m, y: s.y + m, w: mm, h: mm }
    : { id: 'minimap', x: right - mm, y: s.y + m, w: mm, h: mm };
  // Top buttons stay clear of the score and clock at the top centre: a column at the right edge
  // on portrait, a row at the top-left otherwise.
  const portrait = L.name === 'portrait-phone';
  const buttons = [['holdFast', 'holdFast'], ['shop', 'shop'], ['pause', 'pause']].map(([id, cmd], i) => (portrait
    ? { id, cmd, x: right - B, y: s.y + m + i * (B + 8), w: B, h: B }
    : { id, cmd, x: s.x + m + i * (B + 8), y: s.y + m, w: B, h: B }));
  const cancel = L.name === 'portrait-phone'
    ? { id: 'cancel', x: s.x + Math.floor((s.w - 96) / 2), y: s.y + m + B + 8, w: 96, h: 48 }
    : { id: 'cancel', x: right - 96, y: minimap.y + mm + 8, w: 96, h: 48 };
  const zoneTop = L.name === 'portrait-phone' ? s.y + Math.floor(s.h * 0.45) : s.y + m + B + 8;
  const stickZone = { id: 'stick', x: s.x, y: zoneTop, w: Math.floor(s.w / 2), h: s.y + s.h - zoneTop };
  return { name: L.name, attack, abilities, items, buttons, minimap, cancel, stickZone, aimRadius: 80, stickRadius: 48 };
}

const inRect = (r, x, y) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

// layout: from touchLayout or G5. opts: { abilityInfo(slot) -> { shape, range }, hero() -> [x,z],
//   blocked(x, y) -> true over a HUD block of the app (css px),
//   canLevel(slot) -> show the + button, canLearn(slot) -> a tap on the unlearned skill buys rank 1,
//   pitchDeg, mouse (also take mouse pointers, for desktop tests) }
export function createTouchControls(layout, opts = {}) {
  const info = opts.abilityInfo || (() => ({ shape: 'line', range: 6 }));
  const pitch = opts.pitchDeg ?? CONFIG.pitchDeg;
  const held = new Map(); // pointer id -> { role, ... }
  let L = layout;
  let stick = null, stickMoved = false;
  let currentTick = 0;

  // Level-up buttons are over everything else while they show (they never cover a control in the layout).
  const levelShown = (lv) => !!(opts.canLevel && opts.canLevel(lv.slot));
  function hit(px, py, aimingNow = false) {
    if (L.levels && !aimingNow) for (const lv of L.levels) if (inRect(lv, px, py) && levelShown(lv)) return lv.id;
    for (const a of L.abilities) if (inRect(a, px, py)) return a.slot;
    if (inRect(L.attack, px, py)) return 'attack';
    if (!L.itemsFolded || L.itemsOpen) for (const it of L.items) if (inRect(it, px, py)) return it.id;
    if (L.bag && inRect(L.bag, px, py)) return 'bag'; // folded items (portrait phones)
    for (const b of L.buttons) if (inRect(b, px, py)) return b.id;
    if (inRect(L.minimap, px, py)) return 'minimap';
    if (aimingNow && inRect(L.cancel, px, py)) return 'cancel';
    if (opts.blocked && opts.blocked(px, py)) return 'hud'; // a HUD block the app draws (no tap, no stick)
    if (inRect(L.stickZone, px, py)) return 'stick';
    return null;
  }
  const aiming = () => { for (const h of held.values()) if (h.role === 'ability') return h; return null; };

  function aimState(h) {
    const dx = h.x - h.x0, dy = h.y - h.y0;
    const len = Math.hypot(dx, dy);
    const dir = len > 0 ? screenDirToWorld(dx, dy, pitch) : null;
    return { dir, power: Math.min(1, len / L.aimRadius), cancel: inRect(L.cancel, h.x, h.y) };
  }

  function castCmd(h, tick) {
    const st = aimState(h);
    const ai = info(h.slot);
    const cmd = { type: 'cast', slot: h.slot, tick, src: 'touch' };
    if (!h.dragged || !st.dir) { cmd.auto = true; return cmd; }
    cmd.dir = st.dir; cmd.power = st.power;
    const hero = opts.hero && opts.hero();
    if (hero && ai.range) {
      const r = aimDistance(ai, st.power);
      cmd.x = hero[0] + st.dir[0] * r; cmd.z = hero[1] + st.dir[1] * r;
    }
    return cmd;
  }

  function attackCmd(h, tick) {
    const cmd = { type: 'attack', auto: true, tick, src: 'touch' };
    if (tick - h.tick0 >= HOLD_TICKS) cmd.hero = true;
    return cmd;
  }

  const look = (x, y, tick) => ({ type: 'look', u: Math.max(0, Math.min(1, (x - L.minimap.x) / L.minimap.w)), v: Math.max(0, Math.min(1, (y - L.minimap.y) / L.minimap.h)), tick, src: 'touch' });

  return {
    get layout() { return L; },
    setLayout(next) { L = next; held.clear(); stick = null; },
    reset() { held.clear(); stick = null; stickMoved = false; },
    get aiming() { const h = aiming(); return h ? { slot: h.slot, ...aimState(h), shape: info(h.slot).shape } : null; },
    get stick() { return stick && { x0: stick.x0, y0: stick.y0, x: stick.x, y: stick.y }; },
    pressed(id) {
      for (const h of held.values()) if (h.id === id) {
        if (h.role === 'button') return inRect(h.button, h.x, h.y);
        if (h.role === 'level') return inRect(h.level, h.x, h.y);
        return h.role !== 'stick' && (h.role !== 'item' || !h.dragged);
      }
      return false;
    },
    // -1 at rest, 0..1 as the attack hold progresses to a hero lock.
    get attackHold() {
      for (const h of held.values()) if (h.role === 'attack') return Math.min(1, (currentTick - h.tick0) / HOLD_TICKS);
      return -1;
    },
    hit: (px, py) => hit(px, py, !!aiming()),
    // input: from createInput; frame: { tick } -> commands
    update(input, frame) {
      const tick = frame.tick | 0;
      currentTick = tick;
      const out = [];
      for (const ev of input.events) {
        if (!ev.type.startsWith('pointer') || (ev.ptype !== 'touch' && !opts.mouse)) continue;
        const kind = ev.type.slice(7);
        if (kind === 'down') {
          const id = hit(ev.x, ev.y, !!aiming()) || 'tap';
          if (id === 'cancel' || id === 'hud') continue;
          const h = { id, role: id, x0: ev.x, y0: ev.y, x: ev.x, y: ev.y, dragged: false };
          // Open ground on either side starts as a tap. Claim the stick only
          // once the finger moves far enough to rule out a tap or a ping.
          if (id === 'stick' || id === 'tap') h.role = 'tap';
          else if (SLOTS.includes(id)) {
            // Don't turn a cast into a purchase if a level is gained mid-gesture.
            if (opts.canLearn?.(id)) {
              h.role = 'learn'; h.slot = id;
              held.set(ev.id, h);
              continue;
            }
            h.role = 'ability'; h.slot = id;
            out.push({ type: 'aim', slot: id, state: 'start', dir: null, power: 0, shape: info(id).shape, cancel: false, tick, src: 'touch' });
          } else if (id === 'attack') { h.role = 'attack'; h.tick0 = tick; }
          else if (id.startsWith('level')) { h.role = 'level'; h.level = L.levels.find((lv) => lv.id === id); }
          else if (id === 'minimap') out.push(look(ev.x, ev.y, tick));
          else if (id.startsWith('item')) { h.role = 'item'; h.slot = +id.slice(4); h.t0 = clock(); } else { h.role = 'button'; h.button = id === 'bag' ? L.bag : L.buttons.find((b) => b.id === id); }
          held.set(ev.id, h);
        } else {
          const h = held.get(ev.id);
          if (!h) continue;
          h.x = ev.x; h.y = ev.y;
          if (Math.hypot(h.x - h.x0, h.y - h.y0) > DEAD) h.dragged = true;
          // A separate + tap can learn the spell between finger-down and the
          // first move (the HUD catches up on the next sim step). Honor that drag.
          if (h.role === 'learn' && h.dragged && !opts.canLearn(h.slot)) h.role = 'ability';
          // Keep the existing drag-through on a + over the compass area.
          // The first steering finger owns movement even as it crosses buttons.
          if (kind === 'move' && h.dragged && (h.role === 'tap' ||
              (h.role === 'level' && inRect(L.stickZone, h.x0, h.y0)))) {
            if (stick) { held.delete(ev.id); continue; }
            h.role = 'stick';
            stick = h;
          }
          if (kind === 'move') { if (h.role === 'minimap') out.push(look(ev.x, ev.y, tick)); continue; }
          held.delete(ev.id);
          if (stick === h) stick = null;
          if (kind === 'cancel') {
            if (h.info) out.push({ type: 'itemInfo', slot: h.slot, on: false, tick, src: 'touch' });
            continue;
          }
          if (h.role === 'learn') {
            if (!h.dragged && opts.canLearn(h.slot) && hit(h.x, h.y) === h.slot) out.push({ type: 'levelUp', slot: h.slot, tick, src: 'touch' });
          } else if (h.role === 'ability') {
            if (h.dragged && inRect(L.cancel, h.x, h.y)) out.push({ type: 'cancel', slot: h.slot, tick, src: 'touch' });
            else out.push(castCmd(h, tick));
          } else if (h.role === 'attack') {
            // Release can be the first frame on or past the hold threshold.
            if (!h.locked) out.push(attackCmd(h, tick));
          }
          else if (h.role === 'level' && h.level && inRect(h.level, h.x, h.y)) out.push({ type: 'levelUp', slot: h.level.slot, tick, src: 'touch' });
          else if (h.role === 'item' && h.info) out.push({ type: 'itemInfo', slot: h.slot, on: false, tick, src: 'touch' });
          else if (h.role === 'item' && !h.dragged) out.push({ type: 'item', slot: h.slot, auto: true, tick, src: 'touch' });
          else if (h.role === 'button' && h.button && inRect(h.button, h.x, h.y)) out.push({ type: h.button.cmd, tick, src: 'touch' });
          else if (h.role === 'tap' && !h.dragged) {
            // Resting on the docked stick mustn't order a move into the HUD.
            if (L.compass?.dock && inRect(L.compass, h.x0, h.y0)) continue;
            out.push({ type: 'tap', x: h.x0, y: h.y0, tick, src: 'touch' });
          }
        }
      }
      // Held controls send each frame: the stick's move order and the aim preview.
      for (const h of held.values()) {
        // ITEMS (R7): a finger held still on an item slot shows what it does; letting go then uses nothing.
        if (h.role === 'attack' && !h.locked && tick - h.tick0 >= HOLD_TICKS) { h.locked = true; out.push(attackCmd(h, tick)); }
        if (h.role === 'item' && !h.info && !h.dragged && clock() - h.t0 >= LONG_PRESS_MS) { h.info = true; out.push({ type: 'itemInfo', slot: h.slot, on: true, tick, src: 'touch' }); }
        if (h.role === 'ability' && h.dragged) {
          const st = aimState(h);
          out.push({ type: 'aim', slot: h.slot, state: 'move', dir: st.dir, power: st.power, shape: info(h.slot).shape, cancel: st.cancel, tick, src: 'touch' });
        }
      }
      const sdx = stick ? stick.x - stick.x0 : 0, sdy = stick ? stick.y - stick.y0 : 0;
      if (stick && Math.hypot(sdx, sdy) > DEAD) {
        const dir = screenDirToWorld(sdx, sdy, pitch);
        const cmd = { type: 'move', dir, ahead: AHEAD, tick, src: 'touch' };
        const hero = opts.hero && opts.hero();
        if (hero) { cmd.x = hero[0] + dir[0] * AHEAD; cmd.z = hero[1] + dir[1] * AHEAD; }
        out.push(cmd);
        stickMoved = true;
      } else if (stickMoved) {
        out.push({ type: 'stop', tick, src: 'touch' });
        stickMoved = false;
      }
      return out;
    },
    // Draw the controls with an engine/ui instance (UI px from css px through ui.layout).
    draw(ui) {
      const Lo = ui.layout;
      // Rounded outward to whole UI pixels, so a drawn button is never smaller than its hit rect.
      const r = (c) => {
        const [x, y] = Lo.toUi(c.x, c.y), [x2, y2] = Lo.toUi(c.x + c.w, c.y + c.h);
        const X = Math.floor(x + 1e-6), Y = Math.floor(y + 1e-6);
        return { x: X, y: Y, w: Math.ceil(x2 - 1e-6) - X, h: Math.ceil(y2 - 1e-6) - Y };
      };
      const a = aiming();
      const btn = (c, text, on) => { const q = r(c); ui.panel(q.x, q.y, q.w, q.h, { style: on ? 'hot' : 'plain' }); ui.label(text, q.x + q.w / 2, q.y + Math.floor(q.h / 2) - 3, { align: 'center' }); };
      for (const ab of L.abilities) btn(ab, ab.slot, a && a.slot === ab.slot);
      btn(L.attack, 'ATK', false);
      for (const it of L.items) btn(it, String(it.slot), false);
      for (const b of L.buttons) btn(b, b.id === 'holdFast' ? 'G' : b.id === 'shop' ? 'B' : 'II', false);
      if (a) { const st = aimState(a); btn(L.cancel, 'CANCEL', st.cancel); }
      for (const h of held.values()) if (h.role === 'stick') {
        const n = r({ x: h.x0 - L.stickRadius, y: h.y0 - L.stickRadius, w: L.stickRadius * 2, h: L.stickRadius * 2 });
        ui.panel(n.x, n.y, n.w, n.h, { style: 'plain', alpha: 0.5 });
        const k = r({ x: h.x - 12, y: h.y - 12, w: 24, h: 24 });
        ui.panel(k.x, k.y, k.w, k.h, { style: 'hot' });
      }
    },
  };
}

export { MIN_TOUCH_CSS };
