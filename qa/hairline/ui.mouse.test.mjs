// The mouse on the canvas menus (node, no libraries). Run: node qa/hairline/ui.mouse.test.mjs
// Covers engine/ui/pointer.js (a page point to frame px through the letterbox; a menu press never reaches the game's
// attack) and ui.pointer in engine/ui/screens.js (hover, click, right click, wheel on every screen).
import assert from 'node:assert/strict';
import { createInput } from '../../public/hairline/engine/core/input.js';
import { createUI, createSave, BIND_ACTIONS } from '../../public/hairline/engine/ui/index.js';
import { framePointIn, attachMenuPointer } from '../../public/hairline/engine/ui/pointer.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const memStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); } }; };
function makeUI(sc = 1) {
  const save = createSave({ storage: memStorage() });
  const ui = createUI({ save, showAll: true });
  ui.setScale(sc);
  return { ui, save };
}
const NONE = { pressed: {}, down: {} };
const tick = (ui, k = 3) => { for (let i = 0; i < k; i++) ui.step(NONE); };
const cmds = (ui) => { const out = []; for (let c = ui.take(); c; c = ui.take()) out.push(c.type + (c.id ? ':' + c.id : '')); return out; };
const box = (ui, kind, i, c = 0) => { const b = ui.hits().find((h) => h.kind === kind && h.i === i && h.c === c); assert.ok(b, `no ${kind} box ${i}/${c} in ${ui.mode}`); return b; };
const mid = (b) => [b.x + b.w / 2, b.y + b.h / 2];

t('framePointIn: a 16:9 window at scale 2 has no bars', () => {
  const p = framePointIn({ left: 0, top: 0, width: 960, height: 540 }, 960, 540, 480, 270);
  assert.deepEqual([p.x, p.y], [240, 135]);
});
t('framePointIn: 1280 x 800 is letterboxed top and bottom (scale 2, 130 px bars)', () => {
  const b = { left: 0, top: 0, width: 1280, height: 800 };
  // fitScale(1280, 800): scale 2, picture 960 x 540 at (160, 130).
  let p = framePointIn(b, 1280, 800, 160, 130); assert.deepEqual([p.x, p.y], [0, 0]);
  p = framePointIn(b, 1280, 800, 1120, 670); assert.deepEqual([p.x, p.y], [480, 270]);
  p = framePointIn(b, 1280, 800, 10, 10); assert.ok(p.x < 0 && p.y < 0, 'a point in the bar is outside the frame');
});
t('framePointIn: device pixel ratio 2 and a CSS-shrunk canvas', () => {
  // 390 x 844 CSS at ratio 2: canvas 780 x 1688 device px: scale 1, picture 480 x 270 at (150, 709).
  let p = framePointIn({ left: 0, top: 0, width: 390, height: 844 }, 780, 1688, (150 + 240) / 2, (709 + 135) / 2);
  assert.deepEqual([p.x, p.y], [240, 135]);
  // A phone canvas drawn one scale larger (960 x 540) and shrunk by CSS to 390 x 219, placed at (0, 312).
  p = framePointIn({ left: 0, top: 312, width: 390, height: 219 }, 960, 540, 195, 312 + 109.5);
  assert.deepEqual([p.x, p.y], [240, 135]);
});

t('title: hover selects a row, a click chooses it (CODEX opens the codex, not the highlighted START)', () => {
  const { ui } = makeUI();
  assert.equal(ui.selected, 'start');
  const codex = box(ui, 'item', 1);
  assert.equal(ui.pointer('move', ...mid(codex)), 'move');
  assert.equal(ui.selected, 'codex');
  assert.equal(ui.pointer('move', ...mid(codex)), '', 'the same row again is no change');
  assert.ok(ui.clickable(...mid(codex)));
  assert.ok(!ui.clickable(2, 2), 'no row in the corner');
  ui.open('title');
  assert.equal(ui.selected, 'start');
  assert.equal(ui.pointer('down', ...mid(box(ui, 'item', 1)), 0), 'ok');
  assert.equal(ui.mode, 'codex');
  assert.deepEqual(cmds(ui), []);
  assert.equal(ui.pointer('down', 240, 135, 2), 'back', 'a right click goes back');
  assert.equal(ui.mode, 'title');
  assert.equal(ui.pointer('down', 240, 135, 2), '', 'a right click on the title does nothing');
  assert.equal(ui.pointer('down', ...mid(box(ui, 'item', 0)), 0), 'ok');
  assert.equal(ui.mode, 'play');
  assert.deepEqual(cmds(ui), ['start']);
  assert.equal(ui.pointer('down', 240, 135, 0), '', 'in play the mouse is the game\'s');
  assert.deepEqual(ui.hits(), []);
});

t('pause: rows, a click outside the panel resumes, a click on the panel edge does nothing', () => {
  for (const sc of [1, 2]) {
    const { ui } = makeUI(sc);
    ui.open('pause'); cmds(ui);
    const panel = box(ui, 'panel', -1);
    assert.equal(ui.pointer('down', panel.x + 2, panel.y + 2, 0), '', 'the panel title is not a row');
    assert.equal(ui.mode, 'pause');
    assert.equal(ui.pointer('down', ...mid(box(ui, 'item', 1)), 0), 'ok');
    assert.equal(ui.mode, 'codex');
    ui.pointer('down', 0, 0, 2);
    assert.equal(ui.mode, 'pause');
    assert.equal(ui.selected, 'codex', 'back keeps the row');
    assert.equal(ui.pointer('down', panel.x - 4, panel.y + 4, 0), 'back');
    assert.equal(ui.mode, 'play');
    assert.deepEqual(cmds(ui), ['resume']);
    ui.open('pause'); cmds(ui);
    assert.equal(ui.pointer('down', ...mid(box(ui, 'item', 0)), 0), 'ok');
    assert.deepEqual([ui.mode, ...cmds(ui)], ['play', 'resume']);
    ui.open('pause'); cmds(ui);
    ui.pointer('down', 240, 135, 2);
    assert.deepEqual([ui.mode, ...cmds(ui)], ['play', 'resume'], 'a right click resumes');
    ui.open('pause'); cmds(ui);
    ui.pointer('down', ...mid(box(ui, 'item', 4)), 0);
    assert.deepEqual([ui.mode, ...cmds(ui)], ['title', 'quit']);
  }
});

t('settings: a click on a row or its value changes it; VOLUME steps down on the left half, up on the right', () => {
  const { ui, save } = makeUI();
  ui.open('settings'); tick(ui);
  const s = save.data.settings, shake = s.shake;
  ui.pointer('down', ...mid(box(ui, 'item', 0)), 0);
  assert.equal(s.shake, !shake);
  ui.pointer('down', ...mid(box(ui, 'value', 0)), 0);
  assert.equal(s.shake, shake);
  const vol = box(ui, 'value', 4), v0 = s.volume;
  ui.pointer('down', vol.x + 2, vol.y + 2, 0);
  assert.equal(s.volume, v0 - 1);
  assert.equal(ui.selected, 'volume');
  ui.pointer('down', vol.x + vol.w - 2, vol.y + 2, 0);
  ui.pointer('down', vol.x + vol.w - 2, vol.y + 2, 0);
  assert.equal(s.volume, Math.min(10, v0 + 1));
  assert.ok(cmds(ui).includes('setting:volume'));
  // ERASE keeps its two presses, and a move to another row disarms it.
  save.data.codex.c_fin = true;
  const erase = mid(box(ui, 'item', 5));
  ui.pointer('down', ...erase, 0);
  assert.ok(/AGAIN/.test(ui.note) && save.data.codex.c_fin === true, 'one click only arms');
  ui.pointer('move', ...mid(box(ui, 'item', 4)));
  ui.pointer('move', ...erase);
  ui.pointer('down', ...erase, 0);
  assert.ok(save.data.codex.c_fin === true, 'a move away disarms');
  ui.pointer('down', ...erase, 0);
  assert.ok(save.data.codex.c_fin !== true && cmds(ui).includes('erase'), 'the second click erases');
  ui.pointer('down', ...mid(box(ui, 'item', 6)), 0);
  assert.equal(ui.mode, 'title', 'BACK');
});

t('controls: a click on a key cell starts the same rebind; a name only selects; right click cancels; wheel scrolls', () => {
  const { ui } = makeUI(2);
  ui.open('controls'); tick(ui);
  const name = box(ui, 'item', 2);
  assert.equal(ui.pointer('down', name.x + 4, name.y + 4, 0), 'move');
  assert.ok(!ui.capturing, 'the action name does not start a rebind');
  assert.equal(ui.pointer('down', ...mid(box(ui, 'cell', 3, 2)), 0), 'ok');
  assert.equal(ui.capturing, 'pad');
  assert.equal(ui.selected, BIND_ACTIONS[3]);
  assert.equal(ui.pointer('move', ...mid(box(ui, 'cell', 1, 0))), '', 'no hover while a rebind waits');
  assert.equal(ui.pointer('down', 10, 10, 2), 'back');
  assert.ok(!ui.capturing && ui.note === 'NO CHANGE');
  ui.pointer('down', ...mid(box(ui, 'cell', 0, 1)), 0);
  assert.equal(ui.capturing, 'keys');
  assert.ok(ui.captureKey('KeyG'));
  // The list at scale 2 does not fit: the wheel moves it a row at a time and pulls the selection along.
  const first = () => Math.min(...ui.hits().filter((h) => h.kind === 'item').map((h) => h.i));
  assert.equal(first(), 0);
  for (let i = 0; i < 6; i++) ui.pointer('wheel', 240, 100, 1);
  assert.ok(first() > 0, 'the list scrolled');
  assert.ok(ui.hits().some((h) => h.kind === 'item' && h.i === BIND_ACTIONS.length + 1), 'BACK came into view');
  ui.pointer('down', ...mid(box(ui, 'item', BIND_ACTIONS.length + 1)), 0);
  assert.equal(ui.mode, 'title');
});

t('codex: hover and wheel move the list, a click opens a page at scale 2, the wheel scrolls the page', () => {
  const { ui } = makeUI(2);
  ui.open('codex'); tick(ui);
  const e3 = box(ui, 'item', 3);
  ui.pointer('move', ...mid(e3));
  assert.equal(ui.selected, ui.entries[3].id);
  const top = () => Math.min(...ui.hits().filter((h) => h.kind === 'item').map((h) => h.i));
  ui.pointer('wheel', 100, 100, 1); ui.pointer('wheel', 100, 100, 1);
  assert.equal(top(), 2, 'two notches move the list two rows');
  ui.pointer('wheel', 100, 100, -1);
  assert.equal(top(), 1);
  ui.pointer('down', ...mid(box(ui, 'item', 4)), 0);
  assert.ok(ui.hits().some((h) => h.kind === 'detail'), 'the page is open');
  assert.equal(ui.selected, ui.entries[4].id);
  ui.pointer('down', 240, 135, 2);
  assert.ok(ui.hits().some((h) => h.kind === 'item'), 'right click: back to the list');
  ui.pointer('down', 240, 135, 2);
  assert.equal(ui.mode, 'title');
  // Scale 1: the page is beside the list; a click selects it, and the wheel over the page is the page's (every page
  // fits at scale 1 now, so it leaves the list and the selection alone).
  const one = makeUI(1).ui;
  one.open('codex'); tick(one);
  assert.equal(one.pointer('down', ...mid(box(one, 'item', 5)), 0), 'move');
  assert.equal(one.mode, 'codex');
  assert.equal(one.selected, one.entries[5].id);
  one.pointer('wheel', ...mid(box(one, 'detail', -1)), 1);
  assert.equal(one.selected, one.entries[5].id);
  assert.equal(one.pointer('wheel', 40, 40, 1), 'move');
  assert.equal(Math.min(...one.hits().filter((h) => h.kind === 'item').map((h) => h.i)), 1, 'the wheel over the list moves it a row');
});

t('death and the lot report: a click goes on, but not in the first ticks of the band', () => {
  const { ui } = makeUI();
  ui.open('death', { run: {}, cause: 'via_void' });
  assert.equal(ui.pointer('down', 240, 135, 0), '', 'a click still held from the fight does not skip the band');
  tick(ui, 50);
  assert.ok(ui.clickable(240, 135));
  assert.equal(ui.pointer('down', 240, 135, 0), 'ok');
  assert.equal(ui.mode, 'recap');
  ui.pointer('down', 240, 135, 0);
  assert.deepEqual([ui.mode, ...cmds(ui)], ['play', 'restart']);
});

// ---------------------------------------------------------------- the DOM binding, with a fake window
function fakeWindow() {
  const h = { true: {}, false: {} };
  const add = (type, f, o) => { const c = o === true || (o && o.capture) ? 'true' : 'false'; (h[c][type] ||= []).push(f); };
  const rm = (type, f, o) => { const c = o === true || (o && o.capture) ? 'true' : 'false'; h[c][type] = (h[c][type] || []).filter((g) => g !== f); };
  // Dispatch as a browser does for a target under the window: the window's capture listeners, then (unless stopped)
  // its bubble listeners.
  const fire = (type, e) => {
    let stopped = false, prevented = false;
    const ev = { pointerType: 'mouse', button: 0, target: null, ...e, stopPropagation: () => { stopped = true; }, preventDefault: () => { prevented = true; } };
    for (const f of h.true[type] || []) f(ev);
    if (!stopped) for (const f of h.false[type] || []) f(ev);
    return { stopped, prevented };
  };
  return { addEventListener: add, removeEventListener: rm, fire };
}
t('attachMenuPointer: a menu click chooses the row under it and never reaches the game as an attack', () => {
  const { ui } = makeUI(2);
  const win = fakeWindow();
  const canvas = { width: 1280, height: 800, style: { cursor: '' }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }) };
  const input = createInput();
  input.attach(win);
  const oks = [];
  const m = attachMenuPointer({ canvas, ui, target: win, onOk: (r) => oks.push(r) });
  // Frame px to page px at 1280 x 800: scale 2, bars of 160 and 130.
  const page = (b) => ({ clientX: 160 + (b.x + b.w / 2) * 2, clientY: 130 + (b.y + b.h / 2) * 2 });
  ui.open('pause'); cmds(ui);
  const codex = page(box(ui, 'item', 1));
  win.fire('pointermove', codex);
  assert.equal(ui.selected, 'codex');
  assert.equal(canvas.style.cursor, 'pointer');
  const r = win.fire('pointerdown', codex);
  input.poll();
  assert.ok(r.stopped, 'the press is stopped on its way down');
  assert.ok(!input.pressed('attack') && !input.down('attack'), 'no attack');
  assert.equal(ui.mode, 'codex');
  assert.deepEqual(oks, ['ok']);
  win.fire('pointerup', codex);
  // Back in play the cursor is the normal one, and a click attacks as before.
  ui.open('play'); m.sync();
  assert.equal(canvas.style.cursor, '');
  const r2 = win.fire('pointerdown', { clientX: 640, clientY: 400 });
  input.poll();
  assert.ok(!r2.stopped && input.pressed('attack'), 'in play a left click is the attack');
  win.fire('pointerup', { clientX: 640, clientY: 400 });
  // A touch is never the menu's mouse; a press on a page control is left alone.
  ui.open('pause');
  assert.ok(!win.fire('pointerdown', { ...codex, pointerType: 'touch' }).stopped);
  assert.ok(!win.fire('pointerdown', { ...codex, target: { closest: () => ({}) } }).stopped);
  assert.equal(ui.mode, 'pause');
  // A click in the bar above the picture is outside the panel: resume.
  win.fire('pointerdown', { clientX: 640, clientY: 20 });
  assert.equal(ui.mode, 'play');
  assert.deepEqual(cmds(ui).slice(-1), ['resume']);
  m.detach();
});

console.log(`${n} passed`);
