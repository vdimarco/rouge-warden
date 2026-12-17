// node qa/hollow-crown/field-colors.test.mjs
import assert from 'node:assert/strict';
import { paletteSet } from '../../public/hollow-crown/game/content/palettes.js';
import { buildPaletteAtlas } from '../../public/hollow-crown/engine/render/palette.js';
import { HIDDEN_LINE, TEAM_RIM, TEAM_RIM_DARK } from '../../public/hollow-crown/engine/render/unitmarks.js';

const places = paletteSet();
const marks = [HIDDEN_LINE, TEAM_RIM, TEAM_RIM_DARK].flatMap(Object.values).filter(Boolean);
for (const { id, colors, display } of places) {
  assert.equal(colors.length, 48, id);
  assert.equal(display.length, colors.length, id);
  assert.equal(new Set(display).size, colors.length, id);
  for (const color of marks) assert.equal(display[colors.indexOf(color)], color, id + ' ' + color);
}

// A display tint may reuse a paint atlas. Its output bytes and readback must
// change together, while material matching and the shared LUT stay identical.
const textures = {
  tex2D: (_, { data }) => data,
  dataTexture: (_, w, h, format, data) => data,
};
const [{ colors, ramps, display }] = places;
const original = buildPaletteAtlas(null, [{ colors, ramps }], textures);
const field = buildPaletteAtlas(null, [places[0]], textures);
assert.deepEqual(field.atlas, original.atlas);
assert.deepEqual(field.labTex, original.labTex);
assert.notDeepEqual(field.colorTex, original.colorTex);
const rgb = field.colors(0);
display.forEach((color, i) => {
  const painted = [...Buffer.from(color.slice(1), 'hex')];
  assert.deepEqual([...field.colorTex.slice(i * 4, i * 4 + 3)], painted);
  assert.deepEqual(rgb[i].map(c => Math.round(c * 255)), painted);
});
assert.throws(() => buildPaletteAtlas(null, [{ colors, ramps, display: [] }], textures), /size mismatch/);
console.log('Field colours, team marks and atlas readback passed for ' + places.length + ' regions.');
