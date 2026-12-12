// Node checks for readable fighters (R4 P4A, M-SIZE): character scale by zoom, team and hero flags in
// the instance data, team colors from the place palettes, the night and light-band constants.
// Run: node qa/hollow-crown/fighters.test.mjs
import assert from 'node:assert/strict';
import { charScaleAt, FLAG_ALLY, FLAG_ENEMY, FLAG_SELF, FLAG_HERO, FLAG_SCALED, TEAM_RIM, HIDDEN_LINE } from '../../public/hollow-crown/engine/render/index.js';
import { writeInstance, INSTANCE_FLOATS, FLAG_UNIT } from '../../public/hollow-crown/engine/render/draw.js';
import { CONFIG } from '../../public/hollow-crown/engine/core/config.js';
import { NIGHT_TOE, NIGHT_SHOULDER, LIGHT_EDGE0, LIGHT_EDGE1 } from '../../public/hollow-crown/engine/render/shaders/composite.glsl.js';

let passed = 0, failed = 0;
const check = (name, fn) => {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.message)); }
};

check('character scale: 1.4 at the default zoom and closer, 1.3 to 1.4 x a boost up to 1.25 on phone zooms (D4)', () => {
  assert.equal(CONFIG.charScale, 1.4);
  assert.equal(charScaleAt(CONFIG.zoomPxPerTile), 1.4);
  assert.equal(charScaleAt(16), 1.4);
  const p8 = charScaleAt(8), p7 = charScaleAt(7);
  assert.ok(p8 > 1.4 && p8 < 1.4 * 1.25 + 1e-9, `8 px/tile: ${p8}`);
  assert.ok(p7 >= p8 && p7 <= 1.4 * 1.25 + 1e-9, `7 px/tile: ${p7}`);
  assert.equal(charScaleAt(2), 1.4 * CONFIG.charPptMax);
});

check('a hero 1.65 tiles tall at 11 px/tile and scale 1.4 is at least 21 px; on the phone (8 px/tile) at least 14 css px', () => {
  assert.ok(1.65 * 11 * charScaleAt(11) * 0.85 >= 21, 'about 85% of the display height shows in the pose');
  assert.ok(1.65 * 8 * charScaleAt(8) * 0.85 * 2 >= 14, 'phone: 2 css px per low-res px or more');
});

check('draw opts team and hero set the flags; flag bits do not clash', () => {
  const bits = [FLAG_UNIT, FLAG_ALLY, FLAG_ENEMY, FLAG_SELF, FLAG_HERO, FLAG_SCALED];
  assert.equal(new Set(bits).size, bits.length);
  for (const b of bits) assert.equal(b & (b - 1), 0, `flag ${b} is one bit`);
  const buf = new Float32Array(INSTANCE_FLOATS * 3);
  const xf = new Float32Array(16); xf[0] = xf[5] = xf[10] = xf[15] = 1;
  writeInstance(buf, 0, xf, { outline: 'unit', team: 'enemy', hero: true }, -1);
  writeInstance(buf, 1, xf, { outline: 'unit', team: 'self' }, -1);
  writeInstance(buf, 2, xf, { outline: 'unit' }, -1);
  const f = (i) => buf[i * INSTANCE_FLOATS + 17];
  assert.ok(f(0) & FLAG_ENEMY && f(0) & FLAG_HERO && f(0) & FLAG_UNIT);
  assert.ok(f(1) & FLAG_SELF && !(f(1) & FLAG_HERO));
  assert.equal(f(2) & (FLAG_ALLY | FLAG_ENEMY | FLAG_SELF | FLAG_HERO), 0);
});

check('team rim and hidden-hero colors are distinct and the self rim stays the ring color', () => {
  assert.notEqual(TEAM_RIM.ally, TEAM_RIM.enemy);
  assert.equal(TEAM_RIM.self, null);
  assert.equal(new Set(Object.values(HIDDEN_LINE)).size, 4);
});

check('night toe and light band constants are in range', () => {
  assert.ok(NIGHT_TOE > 0 && NIGHT_TOE <= 1.5 && NIGHT_SHOULDER >= 0 && NIGHT_SHOULDER <= 0.4);
  assert.ok(LIGHT_EDGE0 >= 0 && LIGHT_EDGE1 > LIGHT_EDGE0 && LIGHT_EDGE1 < 1);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
