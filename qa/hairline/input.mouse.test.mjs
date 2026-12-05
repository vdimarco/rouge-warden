// Mouse buttons: left click attacks, right click parries, and a click on a page control does neither.
import assert from 'node:assert/strict';
import { createInput, DEFAULT_MOUSE } from '../../public/hairline/engine/core/input.js';

function fakeTarget() {
  const h = {};
  return {
    addEventListener: (t, f) => { h[t] = f; },
    removeEventListener: (t) => { delete h[t]; },
    fire: (t, e) => { let stopped = false; h[t] && h[t]({ pointerType: 'mouse', preventDefault: () => { stopped = true; }, ...e }); return stopped; },
    has: (t) => !!h[t],
  };
}
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

ok(DEFAULT_MOUSE[0] === 'attack' && DEFAULT_MOUSE[2] === 'skill1', 'left is attack, right is parry');
const input = createInput();
const t = fakeTarget();
const detach = input.attach(t);

t.fire('pointerdown', { button: 0 }); input.poll();
ok(input.pressed('attack') && input.down('attack'), 'left click presses attack');
t.fire('pointerup', { button: 0 }); input.poll();
ok(!input.down('attack') && input.released('attack'), 'left release lets attack go');
ok(input.buffered('attack'), 'a click stays in the input buffer like a key');

const stopped = t.fire('pointerdown', { button: 2 }); input.poll();
ok(input.pressed('skill1'), 'right click presses parry');
ok(stopped, 'right click does not start a browser action');
t.fire('pointerup', { button: 2 }); input.poll();
ok(!input.down('skill1'), 'right release lets parry go');
ok(t.fire('contextmenu', {}), 'the browser menu stays shut over the game');

const button = { closest: (sel) => (sel.includes('button') ? {} : null) };
t.fire('pointerdown', { button: 0, target: button }); input.poll();
ok(!input.down('attack'), 'a click on a page control is not an attack');
ok(!t.fire('contextmenu', { target: button }), 'the browser menu still opens on a page control');

t.fire('pointerdown', { button: 0, pointerType: 'touch' }); input.poll();
ok(!input.down('attack'), 'a touch is left to the touch controls');
t.fire('pointerdown', { button: 1 }); input.poll();
ok(!input.down('attack') && !input.down('skill1'), 'the middle button does nothing');

t.fire('pointerdown', { button: 0 }); t.fire('blur', {}); input.poll();
ok(!input.down('attack'), 'losing focus lets a held click go');

input.setEnabled(false); t.fire('pointerdown', { button: 0 }); input.poll();
ok(!input.down('attack'), 'a paused input ignores clicks');
input.setEnabled(true);

detach();
ok(!t.has('pointerdown') && !t.has('contextmenu'), 'detach removes the mouse listeners');
console.log(`input.mouse.test: ${n} passed`);
