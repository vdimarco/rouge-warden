// Desktop action map: raw keys and mouse -> command objects (ARCHITECTURE 2.10, 7.1; research/gameplay.md 4.14).
// Every command is a plain object { type, tick, src, ... }. Sim orders use the names of sim/orders:
//   move {x,z}  attack {target}  attackMove {x,z}  follow {target}  stop  hold  holdFast
//   cast {slot:'Q'|'W'|'E'|'R', x, z, target}  levelUp {slot}  item {slot:1..6, x, z, target}
// Client commands (camera and screens; the integrator handles them):
//   pan {dx,dz} (tiles)  zoom {step:+1 out|-1 in}  center {on}  cameraLock  ranges {on}  scoreboard {on}
//   shop  cancel  pause  select {target}
// The same objects come from touch.js and pad.js, and `__hc.command` takes them too.

export const KEYS_STORAGE = 'hollow-crown:keys';
export const SLOTS = ['Q', 'W', 'E', 'R'];
export const CAST_MODES = ['quick', 'confirm', 'release'];

// Action -> list of key codes (KeyboardEvent.code, so other keyboard layouts work).
export const DEFAULT_KEYMAP = Object.freeze({
  Q: ['KeyQ'], W: ['KeyW'], E: ['KeyE'], R: ['KeyR'],
  item1: ['Digit1'], item2: ['Digit2'], item3: ['Digit3'], item4: ['Digit4'], item5: ['Digit5'], item6: ['Digit6'],
  attackMove: ['KeyA'], stop: ['KeyS'], hold: ['KeyH'], shop: ['KeyB'], scoreboard: ['Tab'], center: ['Space'],
  cameraLock: ['KeyY'], holdFast: ['KeyG'], ranges: ['AltLeft', 'AltRight'], cancel: ['Escape'],
  panUp: ['ArrowUp'], panDown: ['ArrowDown'], panLeft: ['ArrowLeft'], panRight: ['ArrowRight'],
});
const RESERVED = new Set(['Escape']); // always cancel then pause
const HOLDS = { scoreboard: 1, center: 1, ranges: 1 };
const SIMPLE = { stop: 1, hold: 1, shop: 1, cameraLock: 1, holdFast: 1 };
const PAN = { panUp: [0, -1], panDown: [0, 1], panLeft: [-1, 0], panRight: [1, 0] };
export const PAN_SPEED = 32; // tiles per second: the map width (128) in 4 s (Controls package; was 28)
// Edge pan zone in css px (Controls package; was 8). Pan goes on while the cursor sits on or past the
// window edge: the last known spot counts after the pointer leaves, until it comes back or the
// window loses focus.
export const EDGE_PX = 24;

const copyMap = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, [...v]]));

// input: from createInput. keymap: optional start map (else saved or default).
// opts: { pick: { ground(px,py)->[x,z], unit(px,py)->id|null }, relation(id) -> 'enemy'|'ally'|'allyHero'|'self',
//         abilityInfo(slot) -> { target:'point'|'unit'|'none' }, castMode, edgePan, storage, size() -> [w,h] css,
//         noEdge(x, y) -> true where the edge pan stays off (HUD blocks) }
export function createActions(input, keymap, opts = {}) {
  const storage = opts.storage !== undefined ? opts.storage : (typeof localStorage !== 'undefined' ? localStorage : null);
  const info = opts.abilityInfo || (() => ({ target: 'point' }));
  const relation = opts.relation || (() => 'enemy');
  const pick = opts.pick || { ground: (x, y) => [x, y], unit: () => null };
  let map = copyMap(DEFAULT_KEYMAP);
  let byCode = new Map();
  let castMode = CAST_MODES.includes(opts.castMode) ? opts.castMode : 'quick';
  let edgePan = opts.edgePan !== false;
  let mode = 'normal'; // 'normal' | 'attackMove' | 'target'
  let aiming = null; // { slot, target } while a cast waits for a click or a key release
  let drag = null; // middle-button pan: last ground point
  const held = new Set();

  function index() {
    byCode = new Map();
    for (const [action, codes] of Object.entries(map)) for (const c of codes) byCode.set(c, action);
  }
  // Read a saved or given map. Unknown actions, cancel, and keys bound twice are dropped;
  // a key taken by a saved action leaves the action it had by default.
  function apply(src) {
    const next = copyMap(DEFAULT_KEYMAP);
    const claimed = new Map();
    const set = new Set();
    for (const [a, codes] of Object.entries(src || {})) {
      if (!(a in next) || a === 'cancel' || !Array.isArray(codes)) continue;
      const ok = codes.filter((c) => typeof c === 'string' && !RESERVED.has(c));
      if (!ok.length || ok.some((c) => claimed.has(c))) continue;
      for (const c of ok) claimed.set(c, a);
      next[a] = ok;
      set.add(a);
    }
    for (const a of Object.keys(next)) if (!set.has(a)) next[a] = next[a].filter((c) => !claimed.has(c));
    map = next;
    index();
  }

  const cursor = () => [input.mouse.x, input.mouse.y];
  const stamp = (out, tick, src, cmd) => { cmd.tick = tick; cmd.src = src; out.push(cmd); return cmd; };

  function castAt(out, tick, src, slot, px, py) {
    const t = info(slot).target || 'point';
    if (t === 'none') return stamp(out, tick, src, { type: 'cast', slot });
    const [x, z] = pick.ground(px, py);
    const target = pick.unit(px, py) ?? null;
    return stamp(out, tick, src, { type: 'cast', slot, x, z, target });
  }

  function keyDown(out, tick, ev) {
    const action = byCode.get(ev.code);
    if (!action) return;
    held.add(action);
    const [px, py] = cursor();
    if (SLOTS.includes(action)) {
      if (ev.ctrl) return stamp(out, tick, 'key', { type: 'levelUp', slot: action });
      const t = info(action).target || 'point';
      if (t === 'none' || castMode === 'quick') { mode = 'normal'; aiming = null; return castAt(out, tick, 'key', action, px, py); }
      aiming = { slot: action, target: t };
      mode = castMode === 'confirm' ? 'target' : 'normal';
      return;
    }
    if (action.startsWith('item')) {
      const slot = +action.slice(4);
      const [x, z] = pick.ground(px, py);
      return stamp(out, tick, 'key', { type: 'item', slot, x, z, target: pick.unit(px, py) ?? null });
    }
    if (action === 'attackMove') { mode = 'attackMove'; aiming = null; return; }
    if (action === 'cancel') {
      if (mode !== 'normal' || aiming) { mode = 'normal'; aiming = null; return stamp(out, tick, 'key', { type: 'cancel' }); }
      return stamp(out, tick, 'key', { type: 'pause' });
    }
    if (HOLDS[action]) return stamp(out, tick, 'key', { type: action, on: true });
    if (SIMPLE[action]) return stamp(out, tick, 'key', { type: action });
  }

  function keyUp(out, tick, ev) {
    const action = byCode.get(ev.code);
    if (!action) return;
    held.delete(action);
    if (HOLDS[action]) {
      // Two keys can share an action (both Alts): end the hold when the last one is up.
      if (!map[action].some((c) => input.isDown(c))) stamp(out, tick, 'key', { type: action, on: false });
      return;
    }
    if (castMode === 'release' && aiming && aiming.slot === action) {
      aiming = null;
      const [px, py] = cursor();
      castAt(out, tick, 'key', action, px, py);
    }
  }

  function pointerDown(out, tick, ev) {
    if (ev.ptype !== 'mouse') return;
    if (ev.button === 1) { drag = pick.ground(ev.x, ev.y); return; }
    if (ev.button === 2) {
      if (mode !== 'normal' || aiming) { mode = 'normal'; aiming = null; return stamp(out, tick, 'mouse', { type: 'cancel' }); }
      const id = pick.unit(ev.x, ev.y);
      if (id != null) {
        const rel = relation(id);
        if (rel === 'allyHero') return stamp(out, tick, 'mouse', { type: 'follow', target: id });
        if (rel !== 'self') return stamp(out, tick, 'mouse', { type: 'attack', target: id });
      }
      const [x, z] = pick.ground(ev.x, ev.y);
      return stamp(out, tick, 'mouse', { type: 'move', x, z });
    }
    if (ev.button !== 0) return;
    if (mode === 'attackMove') {
      mode = 'normal';
      const id = pick.unit(ev.x, ev.y);
      if (id != null && relation(id) === 'enemy') return stamp(out, tick, 'mouse', { type: 'attack', target: id });
      const [x, z] = pick.ground(ev.x, ev.y);
      return stamp(out, tick, 'mouse', { type: 'attackMove', x, z });
    }
    if (aiming) {
      const slot = aiming.slot;
      aiming = null; mode = 'normal';
      return castAt(out, tick, 'mouse', slot, ev.x, ev.y);
    }
    // Left click (Controls package): an enemy is attacked, an own or allied unit is selected, the
    // ground is a move order (right click still moves too).
    const id = pick.unit(ev.x, ev.y);
    if (id != null) {
      if (relation(id) === 'enemy') return stamp(out, tick, 'mouse', { type: 'attack', target: id, click: 'left' });
      return stamp(out, tick, 'mouse', { type: 'select', target: id });
    }
    const [x, z] = pick.ground(ev.x, ev.y);
    return stamp(out, tick, 'mouse', { type: 'move', x, z, click: 'left' });
  }

  const actions = {
    get mode() { return mode; },
    get aiming() { return aiming ? { ...aiming } : null; },
    get castMode() { return castMode; },
    get keymap() { return copyMap(map); },
    // frame: { tick, dt } -> commands for this frame.
    update(frame) {
      const tick = frame.tick | 0, dt = frame.dt || 0;
      const out = [];
      let pdx = 0, pdz = 0, dragTo = null;
      for (const ev of input.events) {
        if (ev.type === 'keydown') keyDown(out, tick, ev);
        else if (ev.type === 'keyup') keyUp(out, tick, ev);
        else if (ev.type === 'pointerdown') pointerDown(out, tick, ev);
        else if (ev.type === 'pointerup' && ev.ptype === 'mouse' && ev.button === 1) drag = null;
        else if (ev.type === 'pointermove' && drag && ev.ptype === 'mouse') dragTo = { x: ev.x, y: ev.y, from: drag };
        else if (ev.type === 'wheel' && ev.dy) stamp(out, tick, 'mouse', { type: 'zoom', step: ev.dy > 0 ? 1 : -1 });
      }
      // Middle drag: only the last move of the frame counts. Every move is picked against the same camera
      // (it moves after this frame), so a sum of several moves would pan too far (Controls package).
      if (dragTo) {
        const g = pick.ground(dragTo.x, dragTo.y);
        pdx += dragTo.from[0] - g[0]; pdz += dragTo.from[1] - g[1];
        // The camera moves by the same amount, so the grabbed point stays put on screen.
      }
      // Held arrow keys and the screen edge pan the camera.
      let kx = 0, kz = 0;
      for (const a of Object.keys(PAN)) if (map[a].some((c) => input.isDown(c))) { kx += PAN[a][0]; kz += PAN[a][1]; }
      const byKey = kx || kz;
      if (edgePan && input.focused && (input.mouse.inside || input.mouse.seen) && !drag) {
        const [w, h] = opts.size ? opts.size() : sizeOf(input);
        const { x, y } = input.mouse;
        // opts.noEdge(x, y): true over a HUD block (no pan while the cursor is on a button there).
        if (!(input.mouse.inside && opts.noEdge && opts.noEdge(x, y))) {
        if (x < EDGE_PX) kx -= 1; else if (x >= w - EDGE_PX) kx += 1;
        if (y < EDGE_PX) kz -= 1; else if (y >= h - EDGE_PX) kz += 1;
        }
      }
      if (kx || kz) {
        const l = Math.hypot(kx, kz);
        pdx += (kx / l) * PAN_SPEED * dt; pdz += (kz / l) * PAN_SPEED * dt;
      }
      if (pdx || pdz) stamp(out, tick, byKey ? 'key' : 'mouse', { type: 'pan', dx: pdx, dz: pdz });
      return out;
    },
    // Bind `action` to one key. A key used by another action swaps with it. -> { ok, swapped }
    remap(action, code) {
      if (!(action in map) || action === 'cancel' || RESERVED.has(code) || typeof code !== 'string') return { ok: false };
      const other = byCode.get(code);
      const old = map[action];
      map[action] = [code];
      let swapped = null;
      if (other && other !== action) { map[other] = map[other].filter((c) => c !== code); if (!map[other].length) map[other] = [old[0]]; swapped = other; }
      index();
      return { ok: true, swapped };
    },
    reset() { map = copyMap(DEFAULT_KEYMAP); index(); },
    setCastMode(m) { if (CAST_MODES.includes(m)) castMode = m; aiming = null; if (mode === 'target') mode = 'normal'; },
    setEdgePan(on) { edgePan = !!on; },
    save() {
      if (!storage) return false;
      try { storage.setItem(KEYS_STORAGE, JSON.stringify({ v: 1, keys: map, castMode })); return true; } catch { return false; }
    },
    load() {
      let data = null;
      try { data = storage ? JSON.parse(storage.getItem(KEYS_STORAGE) || 'null') : null; } catch { data = null; }
      apply(data && data.keys);
      if (data && CAST_MODES.includes(data.castMode)) castMode = data.castMode;
      return !!data;
    },
  };
  if (keymap) apply(keymap); else actions.load();
  return actions;
}

function sizeOf(input) {
  const r = input.target && input.target.getBoundingClientRect ? input.target.getBoundingClientRect() : null;
  return r ? [r.width, r.height] : [Infinity, Infinity];
}
