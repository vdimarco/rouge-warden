// Input checks for Hollow Crown (package E9): raw input, desktop action map, remap save and load,
// touch drag-to-aim and cancel, gamepad mapping. Runs in node with fake event targets.
// Run: node qa/hollow-crown/input.test.mjs
import assert from 'node:assert/strict';
import { HOLD_TICKS } from '../../public/hollow-crown/engine/input/touch.js';

const I = await import('../../public/hollow-crown/engine/input/index.js');
const {
  createInput, createActions, DEFAULT_KEYMAP, KEYS_STORAGE, createPicker, createTouchControls, touchLayout,
  createPadControls, PAD,
} = I;
const { computeLayout } = await import('../../public/hollow-crown/engine/ui/layout.js');

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

// A fake DOM node: records listeners, fires plain event objects at them.
function fakeTarget(w = 1280, h = 720) {
  const ls = {};
  return {
    w, h,
    addEventListener(t, f) { (ls[t] ||= []).push(f); },
    removeEventListener(t, f) { ls[t] = (ls[t] || []).filter((g) => g !== f); },
    getBoundingClientRect() { return { left: 0, top: 0, width: this.w, height: this.h }; },
    fire(t, props = {}) {
      const ev = { type: t, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...props };
      for (const f of ls[t] || []) f(ev);
      return ev;
    },
    count(t) { return (ls[t] || []).length; },
  };
}
// Fake storage with the localStorage API.
function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}
// A fake picker: ground = px / 10; a unit sits at (500, 300) and an ally hero at (600, 300).
const pick = {
  ground: (px, py) => [px / 10, py / 10],
  unit: (px, py) => (Math.abs(px - 500) < 6 && Math.abs(py - 300) < 6 ? 77 : Math.abs(px - 600) < 6 && Math.abs(py - 300) < 6 ? 42 : null),
};
const relation = (id) => (id === 42 ? 'allyHero' : 'enemy');

function desk(opts = {}) {
  const canvas = fakeTarget();
  const win = fakeTarget();
  const input = createInput(canvas, { win, getPads: () => [] });
  const storage = opts.storage || fakeStorage();
  const actions = createActions(input, opts.keymap, { pick, relation, storage, abilityInfo: opts.abilityInfo, castMode: opts.castMode, edgePan: opts.edgePan ?? true, blocked: opts.blocked });
  let tick = 100;
  const frame = (dt = 1 / 60) => { input.poll(); const c = actions.update({ tick: tick++, dt }); input.consume(); return c; };
  const key = (code, down = true, mods = {}) => win.fire(down ? 'keydown' : 'keyup', { code, key: code, repeat: false, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods });
  // Mouse events as browsers send them: moves have button -1; buttons is the held bitmask.
  let held = 0;
  const mouse = (type, x, y, button = 0) => {
    const bit = 1 << [0, 2, 1][button];
    if (type === 'pointerdown') held |= bit;
    if (type === 'pointerup') held &= ~bit;
    return canvas.fire(type, { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y, button: type === 'pointermove' ? -1 : button, buttons: held });
  };
  return { canvas, win, input, actions, frame, key, mouse, storage, get tick() { return tick; } };
}
const types = (cmds) => cmds.map((c) => c.type);

// ---------- raw ----------
test('raw input: keys by code, edges, pointers in css px, wheel, blur releases keys', () => {
  const d = desk();
  d.key('KeyQ');
  assert.equal(d.input.isDown('KeyQ'), true);
  assert.equal(d.input.wasPressed('KeyQ'), true);
  d.input.consume();
  assert.equal(d.input.wasPressed('KeyQ'), false, 'edge cleared by consume');
  assert.equal(d.input.isDown('KeyQ'), true, 'still held');
  d.canvas.w = 800; // pointer coords are relative to the element rect
  d.mouse('pointermove', 120, 80);
  assert.deepEqual([d.input.mouse.x, d.input.mouse.y], [120, 80]);
  d.canvas.fire('wheel', { deltaY: 100, deltaMode: 0 });
  assert.equal(d.input.wheel.dy, 100);
  // Tab and Space are kept from the page.
  assert.equal(d.key('Tab').defaultPrevented, true);
  d.win.fire('blur');
  assert.equal(d.input.focused, false);
  assert.equal(d.input.isDown('KeyQ'), false, 'blur releases held keys');
  assert.ok(d.input.events.some((e) => e.type === 'keyup' && e.code === 'KeyQ'), 'blur queues a keyup so holds end');
  assert.equal(d.canvas.fire('contextmenu').defaultPrevented, true);
  d.input.destroy();
  assert.equal(d.canvas.count('pointerdown'), 0);
});

// ---------- desktop map ----------
test('desktop key map: every default binding gives its command, stamped with the tick', () => {
  const d = desk({ abilityInfo: (s) => ({ target: s === 'R' ? 'none' : 'point' }) });
  d.mouse('pointermove', 200, 100);
  d.frame();
  const t0 = d.tick;
  const want = [
    ['KeyS', { type: 'stop' }], ['KeyH', { type: 'hold' }], ['KeyF', { type: 'shop' }], ['KeyY', { type: 'cameraLock' }],
    ['KeyG', { type: 'holdFast' }], ['KeyB', { type: 'recall' }],
    ['KeyQ', { type: 'cast', slot: 'Q', x: 20, z: 10, target: null }],
    ['KeyR', { type: 'cast', slot: 'R' }],
    ['Digit3', { type: 'item', slot: 3, x: 20, z: 10, target: null }],
    ['Digit6', { type: 'item', slot: 6 }],
  ];
  let tick = t0;
  for (const [code, exp] of want) {
    d.key(code); const c = d.frame(); d.key(code, false); d.frame();
    assert.equal(c.length, 1, code + ' gives one command: ' + JSON.stringify(c));
    for (const k of Object.keys(exp)) assert.deepEqual(c[0][k], exp[k], code + '.' + k);
    assert.equal(c[0].tick, tick, code + ' tick stamp');
    assert.equal(c[0].src, 'key');
    tick += 2;
  }
  // Ctrl or Cmd + a key is the browser's: no game action (P3A M-LEVELKEYS).
  d.key('KeyW', true, { ctrlKey: true });
  assert.deepEqual(types(d.frame()), [], 'Ctrl+W does nothing in the game');
  d.key('KeyW', false); d.frame();
  d.key('KeyQ', true, { metaKey: true });
  assert.deepEqual(types(d.frame()), [], 'Cmd+Q does nothing in the game');
  d.key('KeyQ', false); d.frame();
  // Learn mode: U, then the ability key levels it (D9).
  d.key('KeyU'); assert.deepEqual(types(d.frame()), []);
  assert.equal(d.actions.mode, 'learn');
  d.key('KeyW');
  const c = d.frame();
  assert.deepEqual(c.map((x) => [x.type, x.slot]), [['levelUp', 'W']]);
  assert.equal(d.actions.mode, 'normal');
  d.key('KeyU', false); d.key('KeyW', false); d.frame();
  // Escape leaves learn mode without a pause; U twice leaves it too.
  d.key('KeyU'); d.frame(); d.key('Escape');
  assert.deepEqual(types(d.frame()), ['cancel']);
  d.key('KeyU', false); d.key('Escape', false); d.key('KeyU'); d.frame(); d.key('KeyU', false); d.key('KeyU'); d.frame();
  assert.equal(d.actions.mode, 'normal');
});

test('losing focus cancels a release cast and active touches', () => {
  const d = desk({ castMode: 'release' });
  d.key('KeyQ'); d.frame();
  assert.equal(d.actions.aiming.slot, 'Q');
  d.canvas.fire('pointerdown', { pointerType: 'touch', pointerId: 12, clientX: 30, clientY: 30 });
  d.win.fire('blur');
  assert(d.input.events.some((e) => e.type === 'pointercancel' && e.id === 12));
  assert(!d.frame().some((c) => c.type === 'cast'));
  assert.equal(d.actions.aiming, null);
});

test('holds: Tab scoreboard, Space center, Alt ranges give on and off', () => {
  const d = desk();
  for (const [code, type] of [['Tab', 'scoreboard'], ['Space', 'center'], ['AltLeft', 'ranges'], ['AltRight', 'ranges']]) {
    d.key(code);
    let c = d.frame();
    assert.deepEqual(c.map((x) => [x.type, x.on]), [[type, true]], code);
    c = d.frame();
    assert.equal(c.length, 0, 'no repeat while held');
    d.key(code, false);
    c = d.frame();
    assert.deepEqual(c.map((x) => [x.type, x.on]), [[type, false]], code + ' up');
  }
  // Key repeat events do not fire again.
  d.key('KeyS'); d.key('KeyS', true, { repeat: true });
  assert.deepEqual(types(d.frame()), ['stop']);
});

test('mouse: right click moves, attacks a unit, follows an ally hero; A + left click attack-moves; Esc cancels then pauses', () => {
  const d = desk();
  d.mouse('pointerdown', 300, 200, 2); d.mouse('pointerup', 300, 200, 2);
  let c = d.frame();
  assert.deepEqual(c.map((x) => [x.type, x.x, x.z, x.src]), [['move', 30, 20, 'mouse']]);
  d.mouse('pointerdown', 500, 300, 2); d.mouse('pointerup', 500, 300, 2);
  c = d.frame();
  assert.deepEqual(c.map((x) => [x.type, x.target]), [['attack', 77]]);
  d.mouse('pointerdown', 600, 300, 2); d.mouse('pointerup', 600, 300, 2);
  assert.deepEqual(d.frame().map((x) => [x.type, x.target]), [['follow', 42]]);
  // A then left click, inside the same frame and across frames.
  d.key('KeyA'); d.mouse('pointerdown', 100, 50, 0); d.mouse('pointerup', 100, 50, 0);
  c = d.frame();
  assert.deepEqual(c.map((x) => [x.type, x.x, x.z]), [['attackMove', 10, 5]]);
  assert.equal(d.actions.mode, 'normal');
  d.key('KeyA', false); d.key('KeyA');
  d.frame();
  assert.equal(d.actions.mode, 'attackMove');
  d.key('Escape');
  c = d.frame();
  assert.deepEqual(types(c), ['cancel']);
  assert.equal(d.actions.mode, 'normal');
  d.key('Escape', false); d.key('Escape');
  assert.deepEqual(types(d.frame()), ['pause']);
  // A then right click (P3A M-CANCEL): attack-move is dropped and the click is a move order, no pause.
  d.key('KeyA', false); d.key('KeyA'); d.frame();
  d.mouse('pointerdown', 300, 200, 2); d.mouse('pointerup', 300, 200, 2);
  assert.deepEqual(d.frame().map((x) => [x.type, x.x, x.z]), [['move', 30, 20]]);
  assert.equal(d.actions.mode, 'normal');
});

test('own building: right click moves there; left click selects it, a second left click while it is selected moves', () => {
  // a gate of the player's own side at (400, 300), id 55
  const gpick = { ground: pick.ground, unit: (px, py) => (Math.abs(px - 400) < 6 && Math.abs(py - 300) < 6 ? 55 : pick.unit(px, py)) };
  let sel = -1;
  const canvas = fakeTarget(), win = fakeTarget();
  const input = createInput(canvas, { win, getPads: () => [] });
  const actions = createActions(input, null, { pick: gpick, relation: (id) => (id === 55 ? 'allyBuilding' : relation(id)), selected: () => sel, storage: fakeStorage() });
  let tick = 1, held = 0;
  const frame = () => { input.poll(); const c = actions.update({ tick: tick++, dt: 1 / 60 }); input.consume(); return c; };
  const click = (x, y, button) => {
    const bit = 1 << [0, 2, 1][button];
    held |= bit; canvas.fire('pointerdown', { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y, button, buttons: held });
    held &= ~bit; canvas.fire('pointerup', { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y, button, buttons: held });
    return frame();
  };
  assert.deepEqual(click(401, 299, 2).map((x) => [x.type, x.x, x.z]), [['move', 40.1, 29.9]], 'right click on the own gate is a move');
  assert.deepEqual(click(401, 299, 0).map((x) => [x.type, x.target]), [['select', 55]], 'the first left click selects it');
  sel = 55;
  assert.deepEqual(click(401, 299, 0).map((x) => [x.type, x.x, x.z, x.click]), [['move', 40.1, 29.9, 'left']], 'a left click on the selected own gate walks there');
  // an enemy unit is still attacked, an ally hero still followed by right click
  assert.deepEqual(click(500, 300, 2).map((x) => [x.type, x.target]), [['attack', 77]]);
  assert.deepEqual(click(600, 300, 2).map((x) => [x.type, x.target]), [['follow', 42]]);
});

test('cast modes: quick, click to confirm, quick cast on release; unit targets', () => {
  const info = (s) => ({ target: s === 'E' ? 'unit' : 'point' });
  // Confirm: key arms, left click casts at the click, right click cancels.
  const d = desk({ castMode: 'confirm', abilityInfo: info });
  d.mouse('pointermove', 100, 100);
  d.key('KeyQ');
  let c = d.frame();
  assert.equal(c.length, 0);
  assert.equal(d.actions.mode, 'target');
  assert.deepEqual(d.actions.aiming, { slot: 'Q', target: 'point' });
  d.mouse('pointerdown', 250, 150, 0);
  c = d.frame();
  assert.deepEqual(c.map((x) => [x.type, x.slot, x.x, x.z]), [['cast', 'Q', 25, 15]]);
  assert.equal(d.actions.aiming, null);
  d.key('KeyQ', false); d.key('KeyQ'); d.frame();
  d.mouse('pointerdown', 250, 150, 2); d.mouse('pointerup', 250, 150, 2);
  assert.deepEqual(types(d.frame()), ['move'], 'right click drops the aim and moves');
  assert.equal(d.actions.aiming, null);
  // Unit-target ability on a unit gives its id.
  d.key('KeyE'); d.frame();
  d.mouse('pointerdown', 500, 300, 0);
  c = d.frame();
  assert.deepEqual(c.map((x) => [x.type, x.slot, x.target]), [['cast', 'E', 77]]);
  // Release mode: key down previews, key up casts at the cursor then.
  const r = desk({ castMode: 'release', abilityInfo: info });
  r.mouse('pointermove', 100, 100);
  r.key('KeyW'); assert.equal(r.frame().length, 0);
  assert.equal(r.actions.aiming.slot, 'W');
  r.mouse('pointermove', 400, 120);
  r.frame();
  r.key('KeyW', false);
  c = r.frame();
  assert.deepEqual(c.map((x) => [x.type, x.slot, x.x, x.z]), [['cast', 'W', 40, 12]]);
  // setCastMode switches at runtime and is saved.
  r.actions.setCastMode('quick');
  assert.equal(r.actions.castMode, 'quick');
});

test('quick and release casts use the cursor at the key event, even during a fast mouse flick', () => {
  for (const castMode of ['quick', 'release']) {
    const d = desk({ castMode, abilityInfo: () => ({ target: 'unit' }) });
    if (castMode === 'release') { d.key('KeyE'); d.frame(); }
    d.mouse('pointermove', 500, 300);
    d.key('KeyE', castMode === 'quick');
    d.mouse('pointermove', 600, 300); // over the other hero before the frame is drawn
    assert.deepEqual(d.frame().map((x) => [x.type, x.target, x.x, x.z]), [['cast', 77, 50, 30]], castMode);
  }
});

test('camera: arrows and edge pan at 32 tiles/s, middle drag pan, wheel zoom; edge pan off when unfocused', () => {
  const d = desk();
  d.mouse('pointermove', 640, 360);
  d.frame();
  d.key('ArrowRight');
  let c = d.frame(0.5);
  assert.deepEqual(c.map((x) => [x.type, +x.dx.toFixed(3), +x.dz.toFixed(3)]), [['pan', 16, 0]]);
  d.key('ArrowRight', false); d.frame();
  d.mouse('pointermove', 3, 360); // within 24 px of the left edge
  c = d.frame(0.1);
  assert.deepEqual(c.map((x) => [x.type, +x.dx.toFixed(3), x.dz]), [['pan', -3.2, 0]]);
  d.win.fire('blur');
  assert.equal(d.frame(0.1).filter((x) => x.type === 'pan').length, 0, 'no edge pan without focus');
  d.win.fire('focus');
  d.actions.setEdgePan(false);
  assert.equal(d.frame(0.1).length, 0, 'edge pan setting off');
  d.mouse('pointermove', 640, 360); d.frame();
  // Middle drag: the ground point under the cursor stays under it.
  d.mouse('pointerdown', 640, 360, 1); d.frame();
  d.mouse('pointermove', 600, 380);
  c = d.frame();
  assert.deepEqual(c.map((x) => [x.type, +x.dx.toFixed(3), +x.dz.toFixed(3)]), [['pan', 4, -2]]);
  d.mouse('pointerup', 600, 380, 1); d.frame();
  d.canvas.fire('wheel', { deltaY: 120 });
  c = d.frame();
  assert.deepEqual(c.map((x) => [x.type, x.step]), [['zoom', 1]]);
  d.canvas.fire('wheel', { deltaY: -3, deltaMode: 1 });
  assert.deepEqual(d.frame().map((x) => [x.type, x.step]), [['zoom', -1]]);
});

// ---------- remap ----------
test('remap saves and loads; a taken key swaps; bad data falls back to defaults', () => {
  const storage = fakeStorage();
  const d = desk({ storage });
  const r = d.actions.remap('Q', 'KeyZ');
  assert.equal(r.ok, true);
  d.key('KeyZ'); assert.deepEqual(d.frame().map((x) => [x.type, x.slot]), [['cast', 'Q']]);
  d.key('KeyZ', false); d.frame();
  d.key('KeyQ'); assert.equal(d.frame().length, 0, 'old key unbound');
  d.key('KeyQ', false);
  const s = d.actions.remap('stop', 'KeyH'); // H is hold: they swap
  assert.equal(s.swapped, 'hold');
  assert.equal(d.actions.keymap.hold[0], 'KeyS');
  d.actions.setCastMode('release');
  d.actions.save();
  const saved = JSON.parse(storage.getItem(KEYS_STORAGE));
  assert.equal(KEYS_STORAGE, 'hollow-crown:keys');
  assert.equal(saved.keys.Q[0], 'KeyZ');
  // A fresh action map loads the saved keys.
  const e = desk({ storage });
  assert.equal(e.actions.keymap.Q[0], 'KeyZ');
  assert.equal(e.actions.keymap.stop[0], 'KeyH');
  assert.equal(e.actions.castMode, 'release');
  e.key('KeyH'); assert.deepEqual(types(e.frame()), ['stop']);
  // Escape is reserved for cancel and cannot be taken.
  assert.equal(e.actions.remap('Q', 'Escape').ok, false);
  assert.equal(e.actions.remap('nope', 'KeyZ').ok, false);
  // Reset and bad data.
  e.actions.reset();
  assert.deepEqual(e.actions.keymap.Q, DEFAULT_KEYMAP.Q);
  storage.setItem(KEYS_STORAGE, '{not json');
  const f = desk({ storage });
  assert.deepEqual(f.actions.keymap.Q, DEFAULT_KEYMAP.Q);
  storage.setItem(KEYS_STORAGE, JSON.stringify({ v: 1, keys: { Q: ['KeyZ'], W: ['KeyZ'], bogus: ['KeyX'], shop: ['KeyB'] } }));
  const g = desk({ storage });
  assert.deepEqual(g.actions.keymap.Q, ['KeyZ']);
  assert.deepEqual(g.actions.keymap.W, DEFAULT_KEYMAP.W, 'a duplicate key in saved data is dropped');
  assert.equal(g.actions.keymap.bogus, undefined);
  assert.deepEqual(g.actions.keymap.shop, ['KeyF'], 'a v1 map with the old shop key moves it off recall');
  assert.deepEqual(g.actions.keymap.recall, ['KeyB']);
});

// ---------- P3A: no Ctrl or Meta defaults, Escape and right click, shift queue, icon arm ----------
test('P3A: no default binding uses Ctrl, Meta, Shift or Alt as a modifier; learn is U, recall is B', () => {
  for (const [action, codes] of Object.entries(DEFAULT_KEYMAP)) {
    for (const c of codes) assert.ok(!/^(Control|Meta|OS)/.test(c), `${action} uses ${c}`);
  }
  assert.deepEqual(DEFAULT_KEYMAP.learn, ['KeyU']);
  assert.deepEqual(DEFAULT_KEYMAP.recall, ['KeyB']);
  // Every key is bound to one action only.
  const seen = new Map();
  for (const [a, codes] of Object.entries(DEFAULT_KEYMAP)) for (const c of codes) { assert.ok(!seen.has(c), `${c} on ${a} and ${seen.get(c)}`); seen.set(c, a); }
});

test('P3A: A then Escape cancels (no pause), a second Escape pauses; A then right click moves', () => {
  const d = desk();
  d.key('KeyA'); d.frame(); d.key('KeyA', false);
  d.key('Escape');
  assert.deepEqual(types(d.frame()), ['cancel']);
  d.key('Escape', false); d.key('Escape');
  assert.deepEqual(types(d.frame()), ['pause']);
  d.key('Escape', false);
  d.key('KeyA'); d.frame(); d.key('KeyA', false);
  d.mouse('pointerdown', 300, 200, 2); d.mouse('pointerup', 300, 200, 2);
  const c = d.frame();
  assert.deepEqual(types(c), ['move']);
  assert.ok(!c.some((x) => x.type === 'pause' || x.type === 'cancel'));
});

test('P3A: Shift + right click x3 gives 3 queued orders; Shift + key casts queue too', () => {
  const d = desk();
  const cmds = [];
  for (const [x, y] of [[100, 100], [200, 150], [500, 300]]) {
    d.canvas.fire('pointerdown', { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y, button: 2, buttons: 2, shiftKey: true });
    d.canvas.fire('pointerup', { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y, button: 2, buttons: 0, shiftKey: true });
    cmds.push(...d.frame());
  }
  assert.deepEqual(cmds.map((c) => [c.type, !!c.queue]), [['move', true], ['move', true], ['attack', true]]);
  assert.deepEqual([cmds[0].px, cmds[0].py], [100, 100], 'pointer commands carry the css point');
  d.mouse('pointerdown', 300, 200, 2); d.mouse('pointerup', 300, 200, 2);
  assert.equal(d.frame()[0].queue, undefined, 'no Shift: no queue');
  d.key('KeyQ', true, { shiftKey: true });
  const q = d.frame();
  assert.deepEqual(q.map((c) => [c.type, c.slot, c.queue]), [['cast', 'Q', true]]);
});

test('P3A: an ability icon arms the aim; the next left click casts there; right click drops it', () => {
  const info = (s) => ({ target: s === 'R' ? 'none' : 'point' });
  const d = desk({ abilityInfo: info });
  assert.equal(d.actions.arm('Q'), 'armed');
  assert.deepEqual(d.actions.aiming, { slot: 'Q', target: 'point', from: 'icon' });
  assert.equal(d.actions.mode, 'target');
  d.mouse('pointerdown', 250, 150, 0); d.mouse('pointerup', 250, 150, 0);
  assert.deepEqual(d.frame().map((x) => [x.type, x.slot, x.x, x.z]), [['cast', 'Q', 25, 15]]);
  assert.equal(d.actions.arm('R'), 'none', 'no-target abilities cast at once');
  d.actions.arm('W');
  d.mouse('pointerdown', 300, 200, 2); d.mouse('pointerup', 300, 200, 2);
  assert.deepEqual(types(d.frame()), ['move']);
  assert.equal(d.actions.aiming, null);
  d.actions.arm('W'); d.key('Escape');
  assert.deepEqual(types(d.frame()), ['cancel']);
});

test('P3A fix: a left click on the HUD keeps the aim (no cast); the same icon again disarms', () => {
  // The HUD is the bottom strip (y >= 600) in this fake.
  const d = desk({ blocked: (x, y) => y >= 600 });
  assert.equal(d.actions.arm('Q'), 'armed');
  d.mouse('pointerdown', 400, 650, 0); d.mouse('pointerup', 400, 650, 0);
  assert.deepEqual(d.frame(), [], 'a click on the HUD casts nothing');
  assert.equal(d.actions.aiming && d.actions.aiming.slot, 'Q', 'the aim stays armed');
  assert.equal(d.actions.arm('W'), 'armed', 'another icon re-arms');
  assert.equal(d.actions.aiming.slot, 'W');
  assert.equal(d.actions.arm('W'), 'off', 'the same icon again disarms');
  assert.equal(d.actions.aiming, null);
  assert.equal(d.actions.mode, 'normal');
  d.actions.arm('E');
  d.mouse('pointerdown', 250, 150, 0); d.mouse('pointerup', 250, 150, 0);
  assert.deepEqual(d.frame().map((x) => [x.type, x.slot]), [['cast', 'E']], 'a world click still casts');
});
test('A-click on the minimap cannot target an enemy underneath the HUD', () => {
  const d = desk({ blocked: (x, y) => x === 500 && y === 300 });
  d.key('KeyA');
  d.mouse('pointerdown', 500, 300);
  assert.deepEqual(d.frame().map((c) => [c.type, c.px, c.py]), [['attackMove', 500, 300]]);
});

test('P3A: the picker weights heroes 0.6: a click between a creep and a hero picks the hero', async () => {
  const { HERO_WEIGHT } = await import('../../public/hollow-crown/engine/input/pick.js');
  assert.equal(HERO_WEIGHT, 0.6);
  const camera = { worldToScreen: (x, y, z) => [x * 10, z * 10 - y * 10], screenToWorld: (lx, ly) => [lx / 10, 0, ly / 10] };
  // creep at x = 10 tiles (100 px), hero at x = 10.4 tiles (104 px); both 1 tile tall, thin.
  const units = [{ id: 1, x: 10, z: 10, y: 0, radius: 0.05, height: 1 }, { id: 2, x: 10.4, z: 10, y: 0, radius: 0.05, height: 1, hero: true }];
  const p = createPicker(camera, () => 0, units, { minPx: 8 });
  // Units 4 px apart: the midpoint and anything nearer the hero picks the hero.
  for (const px of [102, 103, 104]) assert.equal(p.unit(px, 95), 2, 'hero at px ' + px);
  assert.equal(p.unit(100, 95), 1, 'right on the creep picks the creep');
  // A weight function decides instead of u.hero when given.
  const q = createPicker(camera, () => 0, units, { minPx: 8, weight: () => 1 });
  assert.equal(q.unit(101.5, 95), 1);
});

// ---------- picker ----------
test('picker: ground point through the camera, forgiving unit radius, id buffer fallback', () => {
  // Camera stand-in with the pixel camera's screen API: 10 css px per tile, no pitch.
  const camera = {
    worldToScreen: (x, y, z) => [x * 10, z * 10 - y * 10],
    screenToWorld: (px, py, h) => { const x = px / 10; let z = py / 10; const y = h ? h(x, z) : 0; z += y; return [x, y, z]; },
  };
  const units = [{ id: 5, x: 10, z: 10, radius: 0.5, height: 1 }, { id: 6, x: 11, z: 10, radius: 0.5, height: 1 }];
  const p = createPicker(camera, () => 0, units, { minPx: 6 });
  assert.deepEqual(p.ground(50, 70), [5, 7]);
  assert.equal(p.unit(100, 95), 5, 'near unit 5 body');
  assert.equal(p.unit(109, 95), 6, 'nearer to unit 6');
  assert.equal(p.unit(300, 300), null);
  const q = createPicker(camera, () => 0, () => [], { idAt: (x, y) => (x === 7 && y === 7 ? 99 : 0) });
  assert.equal(q.unit(7, 7), 99, 'id buffer as exact fallback');
});

// ---------- touch ----------
function touchRig(name, w, h, opts = {}) {
  const canvas = fakeTarget(w, h);
  const input = createInput(canvas, { win: fakeTarget(), getPads: () => [] });
  const layout = computeLayout({ w, h, dpr: 2, safe: { top: 0, right: 0, bottom: 0, left: 0 } });
  assert.equal(layout.name, name);
  const tl = touchLayout(layout);
  const tc = createTouchControls(tl, { abilityInfo: (s) => ({ shape: s === 'E' ? 'circle' : 'line', range: 8 }), hero: () => [50, 50], pitchDeg: 90, ...opts });
  let tick = 10;
  const frame = () => { const c = tc.update(input, { tick: tick++, dt: 1 / 30 }); input.consume(); return c; };
  const touch = (type, id, x, y) => canvas.fire(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 });
  const center = (r) => [r.x + r.w / 2, r.y + r.h / 2];
  return { input, tl, tc, frame, touch, center };
}

test('touch: drag from any open ground, keep the first steering finger and stop once', () => {
  for (const [name, w, h, x, y] of [['portrait-phone', 390, 844, 246, 219], ['landscape-phone', 844, 390, 525, 90]]) {
    const t = touchRig(name, w, h, { blocked: (x, y) => y < 32 });
    assert.equal(t.tc.hit(x, y), null, 'free ground outside the compass area');
    t.touch('pointerdown', 1, x, y);
    t.touch('pointermove', 1, x + 6, y + 8);
    assert.deepEqual(t.frame(), [], 'small drift can still be a tap or hold');
    t.touch('pointerup', 1, x + 6, y + 8);
    assert.deepEqual(types(t.frame()), ['tap']);
    t.touch('pointerdown', 1, x, y);
    t.touch('pointermove', 1, x - 40, y);
    assert.deepEqual(t.frame().find((c) => c.type === 'move')?.dir, [-1, 0]);
    assert.deepEqual(t.tc.stick, { x0: x, y0: y, x: x - 40, y });
    // A second world drag cannot steal steering or restart it after release.
    const [sx, sy] = t.center(t.tl.stickZone);
    t.touch('pointerdown', 2, sx, sy);
    t.touch('pointermove', 2, sx + 42, sy);
    assert.deepEqual(t.frame().map((c) => c.dir), [[-1, 0]]);
    t.touch('pointermove', 1, x, y + 50);
    assert.deepEqual(t.frame().map((c) => c.dir), [[0, 1]]);
    t.touch('pointerup', 1, x, y + 50);
    assert.deepEqual(types(t.frame()), ['stop']);
    assert.equal(t.tc.stick, null);
    t.touch('pointermove', 2, sx + 55, sy);
    t.touch('pointerup', 2, sx + 55, sy);
    assert.deepEqual(t.frame(), []);
    t.touch('pointerdown', 3, x, 20);
    t.touch('pointermove', 3, x, y);
    assert.deepEqual(t.frame(), [], 'a touch starting on the HUD cannot steer');
  }
});

test('touch: an interrupted stick stops once, without a ghost tap or cast', () => {
  const t = touchRig('landscape-phone', 844, 390);
  const [x, y] = t.center(t.tl.stickZone);
  t.touch('pointerdown', 7, x, y); t.touch('pointermove', 7, x + 52, y);
  t.touch('pointerdown', 8, ...t.center(t.tl.abilities[0]));
  assert(t.frame().some((e) => e.type === 'move'));
  t.touch('lostpointercapture', 7, x + 52, y);
  assert.deepEqual(types(t.frame()), ['stop']);
  assert(t.tc.aiming, 'second finger still aims');
  t.touch('touchcancel', 8, 0, 0);
  t.touch('pointerup', 7, x + 52, y);
  t.touch('pointerup', 8, ...t.center(t.tl.abilities[0]));
  assert.deepEqual(t.frame(), []);
  assert(!t.tc.aiming && !t.tc.stick);
});

test('touch: window release, hidden tab and lost capture disarm a touch', () => {
  const canvas = fakeTarget(), win = fakeTarget(), doc = fakeTarget();
  canvas.ownerDocument = doc;
  const input = createInput(canvas, { win });
  const ev = { pointerId: 4, pointerType: 'touch' };
  canvas.fire('pointerdown', ev);
  win.fire('pointerup', ev);
  assert.deepEqual(types(input.events), ['pointerdown', 'pointercancel']);
  input.consume();
  canvas.fire('pointerdown', ev);
  doc.hidden = true; doc.fire('visibilitychange');
  assert(!input.focused && !input.pointers.get(4).down);
  doc.hidden = false; doc.fire('visibilitychange');
  assert(input.focused);
  input.consume();
  canvas.fire('pointerdown', ev);
  canvas.fire('pointerup', ev); win.fire('pointerup', ev);
  canvas.fire('lostpointercapture', ev);
  assert.deepEqual(types(input.events), ['pointerdown', 'pointerup'], 'ordinary capture loss after a release is inert');
  input.destroy();
  assert(!win.count('pointerup') && !doc.count('visibilitychange'));
});

test('touch: a marked first rank learns on tap only, the next tap casts', () => {
  let canLearn = true;
  const t = touchRig('portrait-phone', 390, 844, { canLearn: () => canLearn });
  const [x, y] = t.center(t.tl.abilities[0]);
  t.touch('pointerdown', 7, x, y); t.frame();
  assert(t.tc.pressed('Q'));
  t.touch('pointermove', 7, x, y - 70); t.touch('pointerup', 7, x, y);
  assert.deepEqual(t.frame(), [], 'dragging cannot spend a point');
  t.touch('pointerdown', 8, x, y); t.touch('pointerup', 8, x, y);
  assert.deepEqual(types(t.frame()), ['levelUp']);
  canLearn = false;
  t.touch('pointerdown', 9, x, y); t.touch('pointerup', 9, x, y);
  assert.deepEqual(types(t.frame()), ['aim', 'cast']);
  assert(!t.tc.pressed('Q'));
});

test('touch: attack feedback tracks a held hero lock, with one order', () => {
  const t = touchRig('portrait-phone', 390, 844);
  const pos = t.center(t.tl.attack);
  t.touch('pointerdown', 4, ...pos); t.frame();
  assert.equal(t.tc.attackHold, 0);
  t.frame();
  assert(t.tc.attackHold > 0 && t.tc.attackHold < 1);
  const held = Array.from({ length: 15 }, () => t.frame()).flat();
  assert.equal(t.tc.attackHold, 1);
  assert.equal(held.length, 1); assert.equal(held[0].hero, true);
  t.touch('pointerup', 4, ...pos);
  assert.deepEqual(t.frame(), []);
  assert.equal(t.tc.attackHold, -1);
});

test('touch: release on the first hero-lock tick counts as a hold even between frames', () => {
  const t = touchRig('portrait-phone', 390, 844);
  const pos = t.center(t.tl.attack);
  t.touch('pointerdown', 4, ...pos); t.frame();
  for (let k = 1; k < HOLD_TICKS; k++) assert.deepEqual(t.frame(), []);
  t.touch('pointerup', 4, ...pos);
  assert.deepEqual(t.frame().map((x) => [x.type, x.hero]), [['attack', true]]);
  assert.deepEqual(t.frame(), []);
});

test('touch: drag to aim gives a direction, release casts, drag onto the cancel zone cancels, tap auto-casts', () => {
  for (const [name, w, h] of [['landscape-phone', 844, 390], ['portrait-phone', 390, 844]]) {
    const t = touchRig(name, w, h);
    const q = t.tl.abilities.find((a) => a.slot === 'Q');
    const [qx, qy] = t.center(q);
    assert.equal(t.tc.hit(qx, qy), 'Q');
    t.touch('pointerdown', 7, qx, qy);
    let c = t.frame();
    assert.deepEqual(c.map((x) => [x.type, x.slot, x.state]), [['aim', 'Q', 'start']]);
    t.touch('pointermove', 7, qx - 30, qy - 40); // up-left on screen = north-west in the world
    c = t.frame();
    const aim = c.find((x) => x.type === 'aim');
    assert.ok(aim, name + ' aim preview while dragging');
    assert.equal(aim.shape, 'line');
    assert.ok(Math.abs(aim.dir[0] + 0.6) < 1e-9 && Math.abs(aim.dir[1] + 0.8) < 1e-9, 'dir ' + aim.dir);
    assert.ok(aim.power > 0 && aim.power <= 1);
    assert.equal(aim.cancel, false);
    t.touch('pointerup', 7, qx - 30, qy - 40);
    c = t.frame();
    const cast = c.find((x) => x.type === 'cast');
    assert.equal(cast.slot, 'Q');
    assert.ok(Math.abs(cast.dir[0] + 0.6) < 1e-9 && Math.abs(cast.dir[1] + 0.8) < 1e-9);
    assert.ok(Math.abs(cast.x - (50 - 0.6 * 8)) < 1e-9 && Math.abs(cast.z - (50 - 0.8 * 8)) < 1e-9, 'line casts at full range from the hero');
    assert.equal(cast.src, 'touch');
    // Drag onto the cancel zone, then release: cancel, no cast.
    const [cx, cy] = t.center(t.tl.cancel);
    t.touch('pointerdown', 8, qx, qy); t.frame();
    t.touch('pointermove', 8, cx, cy);
    c = t.frame();
    assert.equal(c.find((x) => x.type === 'aim').cancel, true, 'preview shows cancel');
    t.touch('pointerup', 8, cx, cy);
    c = t.frame();
    assert.deepEqual(types(c), ['cancel']);
    // Circle ability: drag length scales the point.
    const e = t.tl.abilities.find((a) => a.slot === 'E');
    const [ex, ey] = t.center(e);
    t.touch('pointerdown', 9, ex, ey); t.frame();
    t.touch('pointermove', 9, ex + t.tl.aimRadius / 2, ey); t.frame();
    t.touch('pointerup', 9, ex + t.tl.aimRadius / 2, ey);
    const ce = t.frame().find((x) => x.type === 'cast');
    assert.ok(Math.abs(ce.x - 54) < 1e-9 && Math.abs(ce.z - 50) < 1e-9, 'circle at half range: ' + ce.x + ',' + ce.z);
    // Tap: auto-target.
    t.touch('pointerdown', 10, qx, qy); t.frame();
    t.touch('pointerup', 10, qx + 2, qy);
    c = t.frame();
    assert.deepEqual(c.filter((x) => x.type === 'cast').map((x) => [x.slot, x.auto]), [['Q', true]]);
  }
});

test('touch: move stick, attack button, items, top buttons, minimap look; two thumbs at once', () => {
  const t = touchRig('landscape-phone', 844, 390);
  const z = t.tl.stickZone;
  const sx = z.x + 60, sy = z.y + z.h - 80;
  assert.equal(t.tc.hit(sx, sy), 'stick');
  t.touch('pointerdown', 1, sx, sy);
  assert.equal(t.frame().length, 0, 'no move inside the dead zone');
  t.touch('pointermove', 1, sx + 40, sy);
  let c = t.frame();
  const mv = c.find((x) => x.type === 'move');
  assert.deepEqual([mv.dir, mv.x, mv.z], [[1, 0], 52, 50], 'move order 2 tiles ahead');
  // The stick keeps sending each tick while held; the attack button works with a second thumb.
  const [ax, ay] = t.center(t.tl.attack);
  t.touch('pointerdown', 2, ax, ay);
  t.touch('pointerup', 2, ax, ay);
  c = t.frame();
  assert.deepEqual(types(c).sort(), ['attack', 'move']);
  assert.equal(c.find((x) => x.type === 'attack').auto, true);
  t.touch('pointerup', 1, sx + 40, sy);
  assert.deepEqual(types(t.frame()), ['stop'], 'lifting the stick stops');
  const it = t.tl.items[2];
  t.touch('pointerdown', 3, ...t.center(it)); t.touch('pointerup', 3, ...t.center(it));
  assert.deepEqual(t.frame().map((x) => [x.type, x.slot]), [['item', 3]]);
  for (const b of t.tl.buttons) {
    t.touch('pointerdown', 4, ...t.center(b)); t.touch('pointerup', 4, ...t.center(b));
    assert.deepEqual(types(t.frame()), [b.cmd], b.id);
  }
  const m = t.tl.minimap;
  t.touch('pointerdown', 5, m.x + m.w / 4, m.y + m.h / 2);
  c = t.frame();
  assert.deepEqual(c.map((x) => [x.type, x.u, x.v]), [['look', 0.25, 0.5]]);
  t.touch('pointerup', 5, m.x + m.w / 4, m.y + m.h / 2); t.frame();
  // A touch that starts on nothing does nothing.
  assert.equal(t.tc.hit(-5, -5), null);
});

test('touch layouts: every control at least 44 css px, inside the safe area, no overlaps', () => {
  for (const [w, h, safe] of [[844, 390, { left: 47, right: 47, top: 0, bottom: 21 }], [390, 844, { top: 47, bottom: 34, left: 0, right: 0 }], [1280, 720, {}]]) {
    const layout = computeLayout({ w, h, dpr: 2, safe });
    const tl = touchLayout(layout);
    const s = layout.cssSafe;
    const all = [tl.attack, ...tl.abilities, ...tl.items, ...tl.buttons, tl.minimap, tl.cancel];
    for (const r of all) {
      assert.ok(Math.min(r.w, r.h) >= 44, `${layout.name} ${r.id} ${r.w}x${r.h}`);
      assert.ok(r.x >= s.x && r.y >= s.y && r.x + r.w <= s.x + s.w && r.y + r.h <= s.y + s.h, `${layout.name} ${r.id} outside safe area`);
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (a === tl.cancel || b === tl.cancel) continue; // the cancel zone only shows while aiming
      const ov = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      assert.ok(!ov, `${layout.name}: ${a.id} overlaps ${b.id}`);
    }
  }
});

test('match HUD: 3v3 and 5v5 controls stay distinct on narrow phones and tablets', async () => {
  const { hudLayout, toUiRect } = await import('../../public/hollow-crown/game/ui/hud-layout.js');
  const shapes = [[320, 568], [360, 640], [390, 844], [430, 932], [768, 1024], [1024, 1366]];
  for (const [short, long] of shapes) for (const portrait of [true, false]) for (const size of [3, 5]) {
    const w = portrait ? short : long, h = portrait ? long : short;
    const safe = short !== 390 ? {} : portrait ? { top: 47, bottom: 34 } : { left: 47, right: 47, bottom: 21 };
    const L = computeLayout({ w, h, dpr: 2, touch: true, safe });
    const { tl: t, ui } = hudLayout(L, { touch: true, allies: size - 1, enemies: size });
    const controls = [t.attack, ...t.abilities, ...t.items, ...t.buttons, ...t.levels, t.minimap, t.cancel];
    if (t.bag) controls.push(t.bag);
    assert(t.levelRow && t.levels.length === 4, 'all the skills share a strip');
    for (const c of controls) assert(c.w >= 44 && c.h >= 44, c.id);
    const rects = controls.map((c) => ({ id: c.id, ...toUiRect(L, c) }));
    for (const id of ['hero', 'enemies', 'allies', 'score']) rects.push({ id, ...ui[id] });
    for (const r of rects) {
      assert(L.inside(r), `${w}x${h} ${r.id} outside`);
      for (const b of rects) if (r !== b) {
        const hit = r.x < b.x + b.w && r.x + r.w > b.x && r.y < b.y + b.h && r.y + r.h > b.y;
        assert(!hit, `${w}x${h} ${size}v${size}: ${r.id} over ${b.id}`);
      }
    }
    const tc = createTouchControls(t, { canLevel: () => true });
    const p = t.compass;
    assert.equal(tc.hit(p.x + p.w / 2, p.y + p.h / 2), 'stick');
  }
});

test('touch: screen directions are corrected for the camera pitch', () => {
  const { screenDirToWorld } = I;
  assert.deepEqual(screenDirToWorld(1, 0), [1, 0]);
  const d = screenDirToWorld(1, 1, 50);
  const k = 1 / Math.sin((50 * Math.PI) / 180);
  assert.ok(Math.abs(d[1] / d[0] - k) < 1e-12, 'a screen diagonal is deeper on the ground');
  assert.ok(Math.abs(Math.hypot(d[0], d[1]) - 1) < 1e-12);
});

// ---------- gamepad ----------
function fakePad(o = {}) {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  for (const i of o.down || []) buttons[i] = { pressed: true, value: 1 };
  return { id: 'fake', connected: true, mapping: 'standard', axes: o.axes || [0, 0, 0, 0], buttons };
}

test('gamepad: sticks, abilities aimed with the right stick, attack, menus, item wheel, scoreboard', () => {
  const p = createPadControls({ hero: () => [10, 10], abilityInfo: () => ({ range: 6 }) });
  let tick = 0;
  const f = (pad) => p.update(pad, { tick: tick++, dt: 1 / 60 });
  assert.equal(f(fakePad()).length, 0);
  // Left stick past the dead zone moves.
  let c = f(fakePad({ axes: [0.9, 0, 0, 0] }));
  assert.deepEqual(c.map((x) => [x.type, x.dir, x.x, x.z, x.src]), [['move', [1, 0], 12, 10, 'pad']]);
  assert.equal(f(fakePad({ axes: [0.1, 0.1, 0, 0] })).map((x) => x.type)[0], 'stop', 'stick back to the centre stops');
  assert.equal(f(fakePad({ axes: [0.1, 0.1, 0, 0] })).length, 0);
  // A attacks (auto-target), on press only.
  assert.deepEqual(types(f(fakePad({ down: [PAD.A] }))), ['attack']);
  assert.equal(f(fakePad({ down: [PAD.A] })).length, 0);
  f(fakePad());
  // X held aims Q with the right stick; release casts along it.
  c = f(fakePad({ down: [PAD.X] }));
  assert.deepEqual(c.map((x) => [x.type, x.slot]), [['aim', 'Q']]);
  c = f(fakePad({ down: [PAD.X], axes: [0, 0, 0, -1] }));
  const aim = c.find((x) => x.type === 'aim');
  assert.deepEqual(aim.dir, [0, -1]);
  c = f(fakePad({ axes: [0, 0, 0, -1] }));
  assert.deepEqual(c.map((x) => [x.type, x.slot, x.dir, x.x, x.z]), [['cast', 'Q', [0, -1], 10, 4]]);
  // Without a stick push, the cast auto-targets.
  f(fakePad({ down: [PAD.RB] }));
  c = f(fakePad());
  assert.deepEqual(c.map((x) => [x.type, x.slot, x.auto]), [['cast', 'R', true]]);
  // Y and B map to W and E.
  f(fakePad({ down: [PAD.Y] })); assert.equal(f(fakePad()).find((x) => x.type === 'cast').slot, 'W');
  f(fakePad({ down: [PAD.B] })); assert.equal(f(fakePad()).find((x) => x.type === 'cast').slot, 'E');
  // Start pauses, Back holds the scoreboard, LB holds the item wheel, D-pad moves menu focus.
  assert.deepEqual(types(f(fakePad({ down: [PAD.START] }))), ['pause']);
  c = f(fakePad({ down: [PAD.BACK] }));
  assert.deepEqual(c.map((x) => [x.type, x.on]), [['scoreboard', true]]);
  assert.deepEqual(f(fakePad()).map((x) => [x.type, x.on]), [['scoreboard', false]]);
  assert.deepEqual(f(fakePad({ down: [PAD.LB] })).map((x) => [x.type, x.on]), [['itemWheel', true]]);
  f(fakePad());
  assert.deepEqual(f(fakePad({ down: [PAD.UP] })).map((x) => [x.type, x.dir]), [['nav', 'up']]);
  assert.deepEqual(f(fakePad({ down: [PAD.RIGHT] })).map((x) => [x.type, x.dir]), [['nav', 'right']]);
  // Ticks are stamped.
  const last = f(fakePad({ down: [PAD.START] }));
  assert.equal(last[0].tick, tick - 1);
  // In menus A confirms and B goes back; nothing is cast.
  f(fakePad());
  p.setMenu(true);
  assert.deepEqual(types(f(fakePad({ down: [PAD.A] }))), ['confirm']);
  assert.deepEqual(types(f(fakePad({ down: [PAD.B] }))), ['back']);
  assert.deepEqual(types(f(fakePad({ down: [PAD.B, PAD.DOWN] }))), ['nav']);
});

test('gamepad: releasing one spell and pressing the next in one poll keeps both edges', () => {
  const p = createPadControls();
  const f = (tick, ...down) => p.update(fakePad({ down }), { tick }).map((x) => [x.type, x.slot]);
  assert.deepEqual(f(1, PAD.X), [['aim', 'Q']]);
  assert.deepEqual(f(2, PAD.Y), [['cast', 'Q'], ['aim', 'W']]);
  assert.deepEqual(f(3), [['cast', 'W']]);
});

test('gamepad: raw input polls the Gamepad API and keeps a copy', () => {
  const canvas = fakeTarget();
  let pads = [null, fakePad({ down: [PAD.A], axes: [0.5, 0, 0, 0] })];
  const input = createInput(canvas, { win: fakeTarget(), getPads: () => pads });
  input.poll();
  assert.equal(input.pads.length, 1);
  assert.equal(input.pads[0].buttons[PAD.A].pressed, true);
  assert.equal(input.pads[0].axes[0], 0.5);
  pads = [];
  input.poll();
  assert.equal(input.pads.length, 0);
});

// engine/ui pure parts (R0a CR-code 12 and CR-style 19).
const { createIconAtlas, ICON_SIZE } = await import('../../public/hollow-crown/engine/ui/icons.js');
const { UI_COLORS, UI_RESERVED } = await import('../../public/hollow-crown/engine/ui/frames.js');
const { DEFAULT_PALETTE } = await import('../../public/hollow-crown/engine/render/palette.js');

test('icon atlas: add pixels or a painter, uv and has, recipes through the given renderer, full atlas', () => {
  const at = createIconAtlas(null, { cols: 2, rows: 1 });
  assert.equal(at.size, ICON_SIZE);
  assert.deepEqual([at.w, at.h], [48, 24]);
  const px = new Uint8Array(24 * 24 * 4).fill(200);
  assert.deepEqual(at.add('a', px), [0, 0, 24]);
  assert.ok(at.has('a') && !at.has('b'));
  assert.deepEqual(at.uv('a'), [0, 0, 24]);
  assert.equal(at.data[(5 * 48 + 5) * 4], 200, 'pixels copied into the first slot');
  // A painter: set(x, y, '#rrggbb'); out-of-box pixels are ignored.
  at.add('b', (set) => { set(1, 2, '#ff8000'); set(-1, 0, '#ffffff'); set(30, 0, '#ffffff'); });
  assert.deepEqual(at.uv('b'), [24, 0, 24]);
  assert.deepEqual([...at.data.subarray((2 * 48 + 25) * 4, (2 * 48 + 25) * 4 + 4)], [255, 128, 0, 255]);
  assert.equal(at.data[(0 * 48 + 24) * 4 + 3], 0, 'empty pixels stay clear');
  // Re-adding an id reuses its slot.
  assert.deepEqual(at.add('a', new Uint8Array(24 * 24 * 4)), [0, 0, 24]);
  assert.throws(() => at.add('c', px), /full/);
  // Recipes need the integrator's renderer; with one, it gets (recipe, size).
  assert.throws(() => at.addRecipe('b', { parts: [] }), /no renderer/);
  const calls = [];
  const r = createIconAtlas(null, { cols: 1, rows: 1, render: (recipe, size) => { calls.push([recipe.name, size]); return new Uint8Array(size * size * 4).fill(9); } });
  assert.deepEqual(r.addRecipe('fire', { name: 'fire' }), [0, 0, 24]);
  assert.deepEqual(calls, [['fire', 24]]);
  assert.equal(r.data[100], 9);
});

test('UI colors come from the shared palette (reserved bar slots listed)', () => {
  const pal = new Set(DEFAULT_PALETTE);
  const off = Object.entries(UI_COLORS).filter(([k, c]) => !pal.has(c) && !UI_RESERVED.includes(k));
  assert.deepEqual(off, []);
  for (const k of UI_RESERVED) assert.ok(UI_COLORS[k], k);
  assert.deepEqual(UI_RESERVED.filter((k) => pal.has(UI_COLORS[k])), [], 'reserved slots are the ones missing from the palette');
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n     ' + (e.stack || e).toString().split('\n').slice(0, 4).join('\n     ')); }
}
console.log(`\n${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
