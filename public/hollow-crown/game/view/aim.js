// Aim preview, Alt rings and the cursor (package P3C, M-AIM: preview, cursor and Alt-ring parts).
//   const aim = createAim(deps); then each match frame: aim.update(actions, hero, abilityInfo)
// deps: { selection (view/select.js), input (engine/input), pick: { ground(px, py) -> [x, z] },
//         pos(simId, out) -> bool (out[0] = x, out[2] = z), attackRange(simId) -> tiles,
//         rank(simId, slot) -> learned rank (optional), canvas (optional; gets data-cursor) }
// actions: engine/input/actions.js (mode, aiming, keymap). hero: { id (sim id), team, heroId }.
// abilityInfo(slot) -> content/abilities.js abilityInfo: { target, shape, range, radius, width, angle }; slot
// 'item1'..'item6' is that item's active (null for an empty or passive slot: no preview).
// What it does:
// - An armed aim (icon, confirm or release cast mode) or a held ability key shows that ability's
//   shape: a cone or a line from the hero toward the cursor, or a circle at the cursor kept inside the
//   cast range, plus a dotted ring of the cast range. selection.setPreview gets the decal list.
// - selection.setSelf gets the hero's attack range and one ring per learned ability range, which the
//   selection draws while Alt is held and nothing else is selected.
// - The canvas gets data-cursor="attack" in attack-move, "aim" while a cast waits for a click, and
//   "" otherwise (index.html maps these to cursors).
// No garbage per frame: the decal objects, rings and points are reused.
import { PREVIEW } from './select.js';
import { aimDistance } from '../../engine/input/touch.js';

const SLOTS = ['Q', 'W', 'E', 'R'];
const ITEM_SLOTS = ['item1', 'item2', 'item3', 'item4', 'item5', 'item6'];
const RAD = Math.PI / 180;
const KEYMAP_EVERY = 60; // frames between keymap reads (actions.keymap copies the map)

export function createAim(deps = {}) {
  const sel = deps.selection;
  const p3 = [0, 0, 0];
  const dir = [0, 1];
  const ringD = { shape: 'ring', x: 0, z: 0, r: 1, color: PREVIEW.ring, dotted: true, alpha: PREVIEW.ringAlpha };
  const shapeD = { shape: 'circle', x: 0, z: 0, r: 1, dir, spread: 0.5, width: 1, color: PREVIEW.fill, alpha: PREVIEW.alpha };
  const list = [];
  const rings = [0, 0, 0, 0];
  const self = { x: 0, z: 0, attack: 1, rings };
  const state = { slot: null, shape: null, cursor: '', from: null };
  let keymap = null, frames = 0;

  function setCursor(c) {
    if (state.cursor === c) return;
    state.cursor = c;
    const cv = deps.canvas;
    if (cv && cv.dataset) cv.dataset.cursor = c;
  }
  function heldSlot(actions) {
    const input = deps.input;
    if (!input || !input.isDown) return null;
    if (!keymap || ++frames >= KEYMAP_EVERY) { keymap = actions.keymap; frames = 0; }
    for (let s = 0; s < 4; s++) {
      const codes = keymap[SLOTS[s]];
      if (!codes) continue;
      for (let c = 0; c < codes.length; c++) if (input.isDown(codes[c])) return SLOTS[s];
    }
    // ITEMS (R7): a held item key (1-6) shows that item's shape the same way ('item1'..'item6')
    for (let s = 0; s < 6; s++) {
      const codes = keymap[ITEM_SLOTS[s]];
      if (!codes) continue;
      for (let c = 0; c < codes.length; c++) if (input.isDown(codes[c])) return ITEM_SLOTS[s];
    }
    return null;
  }
  function clear() {
    if (sel) { sel.setPreview(null); sel.setSelf(null); }
    setCursor('');
    state.slot = null; state.shape = null; state.from = null;
  }

  function update(actions, hero, abilityInfo, stick = null) {
    if (!actions || !hero || !sel) { clear(); setCursor(''); return state; }
    const mode = actions.mode;
    const aiming = stick || actions.aiming;
    setCursor(mode === 'attackMove' ? 'attack' : aiming ? 'aim' : '');
    if (!deps.pos || !deps.pos(hero.id, p3)) { clear(); return state; }
    const hx = p3[0], hz = p3[2];
    // Alt rings: attack range and the learned abilities' ranges.
    self.x = hx; self.z = hz;
    self.attack = deps.attackRange ? deps.attackRange(hero.id) || 1 : 1;
    for (let s = 0; s < 4; s++) {
      const info = abilityInfo ? abilityInfo(SLOTS[s]) : null;
      const learned = !deps.rank || deps.rank(hero.id, SLOTS[s]) > 0;
      rings[s] = info && learned && info.target !== 'passive' ? info.range || info.radius || 0 : 0;
    }
    sel.setSelf(self);
    // The previewed ability: an armed aim first, else a held ability key.
    const slot = aiming ? aiming.slot : mode === 'learn' ? null : heldSlot(actions);
    state.slot = slot; state.from = aiming ? aiming.from || 'key' : slot ? 'held' : null;
    if (!slot || !abilityInfo) { sel.setPreview(null); state.shape = null; return state; }
    const info = abilityInfo(slot);
    if (!info || info.target === 'passive') { sel.setPreview(null); state.shape = null; return state; }
    let cx = hx, cz = hz;
    const input = deps.input, pick = deps.pick;
    if (stick?.dir) {
      const d = aimDistance(info, stick.power);
      cx += stick.dir[0] * d; cz += stick.dir[1] * d;
    } else if (stick?.point) { cx = stick.point[0]; cz = stick.point[1]; }
    else if (!stick && input && pick && pick.ground) { const g = pick.ground(input.mouse.x, input.mouse.y); cx = g[0]; cz = g[1]; }
    let dx = cx - hx, dz = cz - hz;
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-4) { dx /= dist; dz /= dist; } else { dx = 0; dz = 1; }
    dir[0] = dx; dir[1] = dz;
    const range = info.range || 0;
    list.length = 0;
    if (range > 0 && info.target !== 'none') {
      ringD.x = hx; ringD.z = hz; ringD.r = range;
      list.push(ringD);
    }
    let shape = info.shape;
    if (!shape && (info.target === 'point' || info.target === 'unit')) shape = 'circle';
    shapeD.shape = shape || 'circle';
    if (shape === 'cone') {
      shapeD.x = hx; shapeD.z = hz; shapeD.r = range || info.radius || 3; shapeD.spread = (info.angle || 60) * 0.5 * RAD;
    } else if (shape === 'line') {
      shapeD.x = hx; shapeD.z = hz; shapeD.r = range || 6; shapeD.width = info.width || 1;
    } else if (shape === 'circle') {
      if (info.target === 'none') { shapeD.x = hx; shapeD.z = hz; }
      else { const d = Math.min(dist, range || dist); shapeD.x = hx + dx * d; shapeD.z = hz + dz * d; }
      shapeD.r = info.radius || 0.6;
    }
    if (shape) list.push(shapeD);
    state.shape = shape || (list.length ? 'ring' : null);
    sel.setPreview(list.length ? list : null);
    return state;
  }

  return { update, clear, get state() { return state; } };
}

// For main.js stubs that call the module directly: aim.update needs a created aim (createAim).
export default createAim;
