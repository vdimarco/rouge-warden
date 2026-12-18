// View-only checks for the river call. Run: node qa/hollow-crown/objective-marks.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { OBJECTIVES } from '../../public/hollow-crown/game/content/objectives.js';
import { createObjectiveMarks } from '../../public/hollow-crown/game/view/objective-marks.js';
import { packDecals } from '../../public/hollow-crown/engine/render/decals.js';
import { drawMinimap, minimapPoint } from '../../public/hollow-crown/game/ui/minimap.js';
import { N } from '../../public/hollow-crown/game/ui/widgets.js';

const [x, z] = OBJECTIVES.wells[0].at;
const well = { kind: 'well', x, z, lit: true, featured: true, fill: [0, 0] };

test('only the viewer’s capture progress is shown and reduced motion holds the light steady', () => {
  const marks = createObjectiveMarks();
  function draw(fill, viewer, t) {
    const sink = { lights: [], decals: [] };
    marks.update([{ ...well, fill }], t, sink, viewer, true);
    return { intensity: sink.lights[0].intensity, rings: sink.decals.map((d) => d.r) };
  }
  for (const team of [0, 1]) {
    const hidden = team ? [0.75, 0] : [0, 0.75];
    const empty = draw([0, 0], team, 0);
    assert.deepEqual(draw(hidden, team, 1), empty);
    const visible = draw(hidden, 1 - team, 1);
    assert.equal(visible.rings.length, empty.rings.length + 1);
    assert.equal(visible.rings.at(-1), OBJECTIVES.well.radius * 0.75);
  }
});

test('well marks follow the walking plane and beacons and ordinary effects keep the depth projection', () => {
  const marks = createObjectiveMarks(), sink = { lights: [], decals: [] };
  marks.update([well], 0, sink, 0);
  assert.equal(packDecals(sink.decals).data[14], 1);
  sink.decals.length = 0; // reuse the same record for a beacon
  marks.update([{ kind: 'beacon', x, z, open: true }], 0, sink, 0);
  assert.equal(packDecals(sink.decals).data[14], 0);
  assert.equal(packDecals([{ shape: 'circle', x, z, r: 3 }]).data[14], 0);
});

test('minimap signals stay distinct without moving the tap or covering a hero', () => {
  for (const width of [37, 60, 72]) {
    const rect = { x: 0, y: 0, w: width, h: width };
    const p = 4 + Math.floor(x * (width - 8) / 128);
    function draw(o, units = []) {
      const pixels = new Uint32Array(width * width);
      const ui = { panel() {}, rect(a, b, w, h, c) {
        for (let i = b; i < b + h; i++) pixels.fill(c, i * width + a, i * width + a + w);
      } };
      drawMinimap(ui, rect, { minimap: { objectives: [o], units } });
      return pixels;
    }
    const plain = draw({ ...well, featured: false }), point = minimapPoint(p, p);
    const warning = draw({ ...well, warning: true, lit: false });
    const lit = draw(well), contested = draw({ ...well, contestNow: true });
    assert.notDeepEqual(warning, plain);
    assert.notDeepEqual(lit, warning);
    assert.notDeepEqual(contested, lit);
    const occupied = draw({ ...well, contestNow: true }, [{ x, z, hero: true, self: true, team: 1 }]);
    assert.equal(occupied[p * width + p], N.teal >>> 0);
    assert.deepEqual(minimapPoint(p, p), point);
  }
});
