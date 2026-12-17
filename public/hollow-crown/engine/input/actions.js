// Desktop action map: raw keys and mouse -> command objects (ARCHITECTURE 2.10, 7.1; research/gameplay.md 4.14).
// Every command is a plain object { type, tick, src, ... }. Sim orders use the names of sim/orders:
//   move {x,z}  attack {target}  attackMove {x,z}  follow {target}  stop  hold  holdFast
//   cast {slot:'Q'|'W'|'E'|'R', x, z, target}  levelUp {slot}  item {slot:1..6, x, z, target}  recall
// Orders made with Shift held carry queue:true (add after the current order). Pointer commands carry the
// css point in px, py. Learn mode (P3A, D9): U, then Q/W/E/R levels that ability. No default uses Ctrl or
// Meta (Ctrl/Cmd + Q/W close the browser or the tab).
// Client commands (camera and screens; the integrator handles them):
//   pan {dx,dz} (tiles)  zoom {step:+1 out|-1 in}  center {on}  cameraLock  ranges {on}  scoreboard {on}
//   shop  cancel  pause  select {target}  pin {target} (Ctrl/Cmd + left click: pin the unit card; R4 P4E)
//   ping {kind:'gather'|'danger'|'omw', x, z, target} (R5 P5D, M-PINGS): Alt + left click drops a gather flare
//   (on an enemy unit a danger flare), Alt + right click a danger flare, Alt + Shift + left click an
//   on-my-way flare. A ping is a client command: the app puts it on the team's signal bus.
// The same objects come from touch.js and pad.js, and `__hc.command` takes them too.

export const KEYS_STORAGE = 'hollow-crown:keys';
export const SLOTS = ['Q', 'W', 'E', 'R'];
export const CAST_MODES = ['quick', 'confirm', 'release'];

// Action -> list of key codes (KeyboardEvent.code, so other keyboard layouts work).
export const DEFAULT_KEYMAP = Object.freeze({
  Q: ['KeyQ'], W: ['KeyW'], E: ['KeyE'], R: ['KeyR'],
  item1: ['Digit1'], item2: ['Digit2'], item3: ['Digit3'], item4: ['Digit4'], item5: ['Digit5'], item6: ['Digit6'],
  attackMove: ['KeyA'], stop: ['KeyS'], hold: ['KeyH'], shop: ['KeyF'], recall: ['KeyB'], learn: ['KeyU'],
  scoreboard: ['Tab'], center: ['Space'],
  cameraLock: ['KeyY'], holdFast: ['KeyG'], ranges: ['AltLeft', 'AltRight'], cancel: ['Escape'],
  panUp: ['ArrowUp'], panDown: ['ArrowDown'], panLeft: ['ArrowLeft'], panRight: ['ArrowRight'],
});
const RESERVED = new Set(['Escape']); // always cancel then pause
const HOLDS = { scoreboard: 1, center: 1, ranges: 1 };
const SIMPLE = { stop: 1, hold: 1, shop: 1, cameraLock: 1, holdFast: 1, recall: 1 };
const PAN = { panUp: [0, -1], panDown: [0, 1], panLeft: [-1, 0], panRight: [1, 0] };
export const PAN_SPEED = 32; // tiles per second: the map width (128) in 4 s (Controls package; was 28)
// Edge pan zone in css px (Controls package; was 8). Pan goes on while the cursor sits on or past the
// window edge: the last known spot counts after the pointer leaves, until it comes back or the
// window loses focus.
export const EDGE_PX = 24;

const copyMap = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, [...v]]));

// input: from createInput. keymap: optional start map (else saved or default).
// opts: { pick: { ground(px,py)->[x,z], unit(px,py)->id|null }, relation(id) -> 'enemy'|'ally'|'allyHero'|'allyBuilding'|'self'|'ground' (a click on it is a ground click),
//         selected() -> the selected unit id or -1 (a left click on an own building that is already selected walks there),
//         abilityInfo(slot) -> { target:'point'|'unit'|'none' }, itemInfo(n) -> { target } | null (item slot 1..6), castMode, edgePan, storage, size() -> [w,h] css,
//         noEdge(x, y) -> true where the edge pan stays off (HUD blocks),
//         blocked(x, y) -> true where a left click belongs to the HUD or the shop (an armed aim waits) }
export function createActions(input, keymap, opts = {}) {
  const storage = opts.storage !== undefined ? opts.storage : (typeof localStorage !== 'undefined' ? localStorage : null);
  const info = opts.abilityInfo || (() => ({ target: 'point' }));
  const relation = opts.relation || (() => 'enemy');
  const selected = opts.selected || (() => -1);
  const pick = opts.pick || { ground: (x, y) => [x, y], unit: () => null };
  let map = copyMap(DEFAULT_KEYMAP);
  let byCode = new Map();
  let castMode = CAST_MODES.includes(opts.castMode) ? opts.castMode : 'quick';
  let edgePan = opts.edgePan !== false;
  let mode = 'normal'; // 'normal' | 'attackMove' | 'target' | 'learn'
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

  const cursor = (ev) => [ev.px ?? input.mouse.x, ev.py ?? input.mouse.y];
  const stamp = (out, tick, src, cmd) => { cmd.tick = tick; cmd.src = src; out.push(cmd); return cmd; };

  function castAt(out, tick, src, slot, px, py, queue = false) {
    const t = info(slot).target || 'point';
    const c = t === 'none' ? { type: 'cast', slot } : { type: 'cast', slot, x: 0, z: 0, target: null };
    if (t !== 'none') { const g = pick.ground(px, py); c.x = g[0]; c.z = g[1]; c.target = pick.unit(px, py) ?? null; }
    if (queue) c.queue = true;
    return stamp(out, tick, src, c);
  }
  const reset = () => { mode = 'normal'; aiming = null; };
  // ITEMS (R7): item slot n (1..6) used at a css point: the ground point and the unit there.
  const itemTarget = (n) => { const i = opts.itemInfo ? opts.itemInfo(n) : null; return i ? i.target : null; };
  function itemAt(out, tick, src, n, px, py) {
    const [x, z] = pick.ground(px, py);
    return stamp(out, tick, src, { type: 'item', slot: n, x, z, target: pick.unit(px, py) ?? null });
  }
  // A pending aim fired at a css point: a cast, or an item use.
  const fire = (out, tick, src, a, px, py, queue) => (a.item ? itemAt(out, tick, src, a.item, px, py) : castAt(out, tick, src, a.slot, px, py, queue));

  function keyDown(out, tick, ev, shop) {
    const action = byCode.get(ev.code);
    if (!action) return;
    // Filter before a shortcut can silently arm an aim or order behind the shop.
    // Key releases still pass through so an existing hold can end.
    if (shop && action !== 'shop' && action !== 'cancel' && action !== 'scoreboard') return;
    // Ctrl or Meta held: the browser's own shortcut, never a game action (M-LEVELKEYS).
    if (ev.ctrl) return;
    held.add(action);
    const [px, py] = cursor(ev);
    if (action === 'learn') { if (mode === 'learn') reset(); else { aiming = null; mode = 'learn'; } return; }
    if (mode === 'learn') {
      reset();
      if (SLOTS.includes(action)) return stamp(out, tick, 'key', { type: 'levelUp', slot: action });
      if (action === 'cancel') return stamp(out, tick, 'key', { type: 'cancel' });
    }
    if (SLOTS.includes(action)) {
      const t = info(action).target || 'point';
      if (t === 'none' || castMode === 'quick') { reset(); return castAt(out, tick, 'key', action, px, py, ev.shift); }
      aiming = { slot: action, target: t };
      mode = castMode === 'confirm' ? 'target' : 'normal';
      return;
    }
    if (action.startsWith('item')) {
      const slot = +action.slice(4);
      // ITEMS (R7): an item that aims follows the cast mode like Q W E R (quick: at the cursor now;
      // confirm and release: armed, with the same aim preview); a no-target item is used at once.
      const t = itemTarget(slot);
      if (t && t !== 'none' && castMode !== 'quick') { aiming = { slot: action, item: slot, target: t }; mode = castMode === 'confirm' ? 'target' : 'normal'; return; }
      return itemAt(out, tick, 'key', slot, px, py);
    }
    if (action === 'attackMove') { mode = 'attackMove'; aiming = null; return; }
    // Escape: a pending aim, attack-move or learn mode is cancelled first; only a second Escape pauses.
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
    if (ev.cancelled) reset(); // focus loss cancels a release cast
    if (HOLDS[action]) {
      // Two keys can share an action (both Alts): end the hold when the last one is up.
      if (!map[action].some((c) => input.isDown(c))) stamp(out, tick, 'key', { type: action, on: false });
      return;
    }
    if (castMode === 'release' && aiming && aiming.slot === action) {
      const a = aiming;
      aiming = null;
      const [px, py] = cursor(ev);
      fire(out, tick, 'key', a, px, py, ev.shift);
    }
  }
  // A pointer command with the css point (main.js checks the HUD and the minimap at that point).
  const at = (cmd, ev) => { cmd.px = ev.x; cmd.py = ev.y; if (ev.shift) cmd.queue = true; return cmd; };

  // Alt as the events of the frame left it (an Alt let go later in the same frame still counts for a
  // click before it; raw isDown only knows the end of the frame).
  const alts = new Set();
  const altDown = () => alts.size > 0;
  // A ping at the css point (P5D): the ground point and the unit there, with the css point for the HUD
  // and minimap test in the app. Alt + Shift is on my way, so the Shift here is no queue flag.
  function ping(out, tick, ev, kind) {
    const [x, z] = pick.ground(ev.x, ev.y);
    const target = pick.unit(ev.x, ev.y) ?? null;
    if (kind === 'gather' && target != null && relation(target) === 'enemy') kind = 'danger';
    return stamp(out, tick, 'mouse', { type: 'ping', kind, x, z, target, px: ev.x, py: ev.y });
  }

  function pointerDown(out, tick, ev) {
    if (ev.ptype !== 'mouse') return;
    if (ev.button === 1) { drag = pick.ground(ev.x, ev.y); return; }
    // Alt + click pings (P5D, M-PINGS); a pending aim, attack-move or learn mode stays as it was.
    if (altDown() && !ev.ctrl && (ev.button === 0 || ev.button === 2)) return ping(out, tick, ev, ev.button === 2 ? 'danger' : ev.shift ? 'omw' : 'gather');
    if (ev.button === 2) {
      // Right click drops a pending aim, attack-move or learn mode and is still an order (M-CANCEL):
      // it never pauses the game.
      reset();
      const id = pick.unit(ev.x, ev.y);
      if (id != null) {
        const rel = relation(id);
        if (rel === 'allyHero') return stamp(out, tick, 'mouse', at({ type: 'follow', target: id }, ev));
        // An own gate, tower or other building is no attack target: the right click is a move (playtest
        // polish: right click on the player's own gate always walks there).
        if (rel !== 'self' && rel !== 'ground' && rel !== 'allyBuilding') return stamp(out, tick, 'mouse', at({ type: 'attack', target: id }, ev));
      }
      const [x, z] = pick.ground(ev.x, ev.y);
      return stamp(out, tick, 'mouse', at({ type: 'move', x, z }, ev));
    }
    if (ev.button !== 0) return;
    if (mode === 'learn') reset();
    if (mode === 'attackMove') {
      // Shift keeps attack-move armed, so Shift+A-clicks chain.
      if (!ev.shift) mode = 'normal';
      // main.js maps an A-click on the minimap to its own coordinates.
      const id = opts.blocked?.(ev.x, ev.y) ? null : pick.unit(ev.x, ev.y);
      if (id != null && relation(id) === 'enemy') return stamp(out, tick, 'mouse', at({ type: 'attack', target: id }, ev));
      const [x, z] = pick.ground(ev.x, ev.y);
      return stamp(out, tick, 'mouse', at({ type: 'attackMove', x, z }, ev));
    }
    if (aiming) {
      // A click on the HUD, the minimap or the open shop is not a target: the aim stays armed and the
      // HUD handles the click (another icon re-arms, the same icon disarms). (P3A fix, PLAY-4)
      if (opts.blocked && opts.blocked(ev.x, ev.y)) return;
      const a = aiming;
      aiming = null; mode = 'normal';
      return at(fire(out, tick, 'mouse', a, ev.x, ev.y, ev.shift), ev);
    }
    // Left click (Controls package): an enemy is attacked, an own or allied unit is selected, the
    // ground is a move order (right click still moves too).
    const id = pick.unit(ev.x, ev.y);
    // Ctrl (Cmd) + left click pins the unit card (R4 P4E, M-INFO); on the ground it unpins. (Alt + click
    // pinned too before R5; Alt + click is the ping now.) No order goes to the hero, so a pin never walks
    // into a fight.
    if (ev.ctrl) return stamp(out, tick, 'mouse', at({ type: 'pin', target: id ?? -1 }, ev));
    if (id != null) {
      const rel = relation(id);
      if (rel === 'enemy') return stamp(out, tick, 'mouse', at({ type: 'attack', target: id, click: 'left' }, ev));
      // A left click on an own building selects it; a second left click on it, while it is selected, is a
      // move there (the player clearly wants to walk to the gate or tower under the cursor).
      if (rel !== 'allyBuilding' || selected() !== id) return stamp(out, tick, 'mouse', at({ type: 'select', target: id }, ev));
    }
    const [x, z] = pick.ground(ev.x, ev.y);
    return stamp(out, tick, 'mouse', at({ type: 'move', x, z, click: 'left' }, ev));
  }

  const actions = {
    get mode() { return mode; },
    get aiming() { return aiming ? { ...aiming } : null; },
    get castMode() { return castMode; },
    get keymap() { return copyMap(map); },
    // frame: { tick, dt, shop? } -> commands for this frame.
    update(frame) {
      const tick = frame.tick | 0, dt = frame.dt || 0;
      const out = [];
      let pdx = 0, pdz = 0, dragTo = null;
      for (const ev of input.events) {
        if ((ev.type === 'keydown' || ev.type === 'keyup') && (ev.code === 'AltLeft' || ev.code === 'AltRight')) { if (ev.type === 'keydown') alts.add(ev.code); else alts.delete(ev.code); }
        if (ev.type === 'keydown') keyDown(out, tick, ev, frame.shop);
        else if (ev.type === 'keyup') keyUp(out, tick, ev);
        else if (ev.type === 'pointerdown') pointerDown(out, tick, ev);
        else if (ev.type === 'pointercancel' || (ev.type === 'pointerup' && ev.ptype === 'mouse' && ev.button === 1)) drag = null;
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
      // Holding Center wins over both the screen edge and the arrow keys.
      if ((pdx || pdz) && !map.center.some((code) => input.isDown(code))) stamp(out, tick, byKey ? 'key' : 'mouse', { type: 'pan', dx: pdx, dz: pdz });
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
    // Arm an ability from its HUD icon (PLAY-4): the next left click casts it there; right click or
    // Escape drops it. -> 'none' when the ability has no target (cast it now), else 'armed'.
    // The same slot again drops the aim -> 'off'.
    // ITEMS (R7): an item slot arms the same way: arm('item3') or arm(3).
    arm(slot) {
      if (typeof slot === 'number' || /^item[1-6]$/.test(slot)) {
        const n = typeof slot === 'number' ? slot : +slot.slice(4), id = 'item' + n;
        if (!(n >= 1 && n <= 6)) return null;
        if (aiming && aiming.slot === id) { reset(); return 'off'; }
        const t = itemTarget(n);
        if (!t || t === 'none') { reset(); return 'none'; }
        aiming = { slot: id, item: n, target: t, from: 'icon' }; mode = 'target';
        return 'armed';
      }
      if (!SLOTS.includes(slot)) return null;
      if (aiming && aiming.slot === slot) { reset(); return 'off'; }
      const t = info(slot).target || 'point';
      if (t === 'none') { reset(); return 'none'; }
      aiming = { slot, target: t, from: 'icon' }; mode = 'target';
      return 'armed';
    },
    // Drop any pending aim, attack-move or learn mode (no command).
    disarm() { reset(); },
    setCastMode(m) { if (CAST_MODES.includes(m)) castMode = m; aiming = null; if (mode === 'target') mode = 'normal'; },
    setEdgePan(on) { edgePan = !!on; },
    save() {
      if (!storage) return false;
      try { storage.setItem(KEYS_STORAGE, JSON.stringify({ v: 2, keys: map, castMode })); return true; } catch { return false; }
    },
    load() {
      let data = null;
      try { data = storage ? JSON.parse(storage.getItem(KEYS_STORAGE) || 'null') : null; } catch { data = null; }
      // v1 maps (before P3A) had the shop on B, which is now recall: an unchanged shop key moves to F.
      if (data && data.keys && (data.v | 0) < 2 && Array.isArray(data.keys.shop) && data.keys.shop.join() === 'KeyB') delete data.keys.shop;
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
