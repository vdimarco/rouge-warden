import assert from 'node:assert/strict';
import { Vector3 } from '../../public/vr/lib/three.core.min.js';
import { createStroke, createMotion } from '../../public/vr/js/motion.js';

const point = new Vector3();
for (const hz of [30, 60, 120]) {
  const path = Array.from({ length: 18 }, () => new Vector3());
  const sample = createStroke(path);
  for (let i = 0; i <= hz; i++) sample(point.set(23.5*i/hz, 0, 0), i/hz);
  const length = path[0].distanceTo(path.at(-1));
  assert(length >= 5.12 - 1e-6 && length <= 5.44 + 1e-6, String(length));
  for (let i = 2; i < path.length; i++) assert(Math.abs(path[i].distanceTo(path[i-1]) - .32) < 1e-6);
  sample(point.set(80, 10, 40), 1 + 1/hz);
  assert(path.every(v => v.equals(point)));
  console.log('PASS stroke at', hz, 'Hz', length.toFixed(2), 'm and teleport reset');
}
// Exactly three knots per step is vulnerable to rounding at the boundary.
{
  const path = Array.from({ length: 18 }, () => new Vector3());
  const sample = createStroke(path);
  for (let i = 0; i <= 2; i++) sample(point.set(.96*i, 0, 0), i/30);
  for (let i = 2; i <= 6; i++) assert(Math.abs(path[i].distanceTo(path[i-1]) - .32) < 1e-6);
  console.log('PASS exact three-knot steps at 28.8 m/s');
}
const m = createMotion();
const input = { mode: 'full', time: 1, speed: 32, height: 1080, first: false,
  focus: 4, lines: true, threat: false, fighting: false, hurt: 0 };
for (const mode of ['calm', 'off']) {
  assert(m.strike(input.time, 'full'));
  assert(!m.strike(input.time + .1, 'full'));
  const frame = m.update(.01, input);
  assert(frame.impact > 0 && frame.rush > 0);
  m.update(.01, { ...input, mode });
  assert.equal(m.flash, 0);
  m.update(.01, { ...input, speed: 0 });
  assert.equal(frame.impact + frame.rush, 0);
  input.time++;
}
m.release();
assert.equal(m.update(.01, { ...input, lines: false }).rush, 0);
console.log('PASS comfort transitions, flash cooldown and speed-line setting');
