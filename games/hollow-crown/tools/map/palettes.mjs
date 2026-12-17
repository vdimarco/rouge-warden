// Writes game/content/palettes.js keyed by place id (package G1).
// node -B games/hollow-crown/tools/map/palettes.mjs
// The colors come from the BIBLE through the palette tool (tools/palette/build.mjs, owned by E4): its
// parseBible and trim, with the tool's ranks (ink 4 > place 3 > faction 2 > shared 1 > UI 0). Two
// changes for the map: the place's light and glow colors (LIGHT_COLORS, the flames, lamp glass and
// crystals its props and lights show) join at rank 2.5, and the four UI bar colors are kept like ink
// (rank 4), so a place never loses them. Without the first, Kilnreach had no flame orange and its
// brazier glow fell on the enemy-bar red. The tool's display names ("Old Causeway") become place ids.
// Ramps: the shared DEFAULT_RAMPS (engine/render/palette.js), with each color that the trim merged
// replaced by the color it was merged into, and colors not in the place dropped. Every other place
// color joins the ramp holding its nearest color in OKLab, so a place has about 10 ramps (the
// renderer allows 12). The UI bar colors (UI_ONLY) join no ramp: in a ramp, a lit pool could shade
// into the ally green or the mana blue. They get one ramp of their own ('ui', no ink tail).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBible, trim, INK, LIMIT } from '../palette/build.mjs';
import { DEFAULT_RAMPS } from '../../../../public/hollow-crown/engine/render/palette.js';
import { hex, toOklab, oklabDist } from '../../../../public/hollow-crown/engine/core/color.js';
import { PLACE_IDS, PLACES } from '../../../../public/hollow-crown/game/content/places.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../../../public/hollow-crown/game/content/palettes.js');
const BIBLE = path.resolve(here, '../../design/BIBLE.md');
// Glow colors of the props each place shows (game/content/models/props), on top of its light colors.
const LAMP = ['#ffd27a', '#ffb347'], FIRE = ['#ff6a1f', '#ffb02e'];
const PROP_GLOW = {
  kilnreach: [...LAMP, ...FIRE], mossvault: ['#7dffb0', '#b07aff'], 'old-causeway': LAMP, crownscar: [...LAMP, '#b07aff'], reedmarch: LAMP,
  silverrun: LAMP, crownfall: ['#b07aff', '#fff0c0'], 'ashfern-wood': FIRE, 'kilnmoor-ruins': FIRE, 'glowcap-hollow': ['#b07aff', '#ff7ad8', '#7dffb0'],
  shardfen: ['#5ff2e0', '#8aa8ff'], 'cinder-hollow': FIRE, 'wellstone-ford': LAMP,
};
export const LIGHT_COLORS = Object.fromEntries(PLACES.map((p) => [p.id, [...new Set([...p.lights.map((l) => l.color.toLowerCase()), ...(PROP_GLOW[p.id] || [])])]]));
export const UI_ONLY = ['#5fd85f', '#ff4b4b', '#ffe066', '#4a8aff'];
const slug = (name) => name.toLowerCase().replace(/^the /, '').replace(/\s+/g, '-');

// R1 fix (CR-style 7): a frame mixes the palettes of the places in view, and the mixed frame went
// over 48 colors (up to 68). Now every place uses one shared set of 48 colors (SHARED), so any frame
// with any places in view stays in 48. The set is picked by hand from the BIBLE 10.1 shared ramps
// (ink and night ground, stone, road paving, day grass, river, Crown ring light) and the place
// colors that carry a place (brick and bark, fire and lamp light, violet glass, teal crystal, pink
// caps). A greedy trim of the union lost the night darks into ink and the lamp yellow into the UI
// yellow, so it is not used. Every other BIBLE place color maps to its nearest SHARED color (merged).
export const SHARED = [
  '#0d182c', '#151c33', '#192737', '#241c34', '#284157',            // ink and night ground, road
  '#352f41', '#48464c', '#5d605c', '#979779', '#bdb6a8',            // stone and ruins
  '#3c2a5a', '#6a4a9a', '#7a7090', '#b07aff', '#fff0c0',            // violet glass, Crown light
  '#21372c', '#2d5837', '#406d48', '#4f8a48', '#86b641', '#9cca43', '#d4e17d', '#8f9a4e', // moss, pine, grass
  '#1f3a5a', '#2f6a8a', '#3d818c', '#5fa8c0', '#a8e0e8', '#e8fbff',  // river and foam
  '#2b1d1a', '#3a2a20', '#5a2e22', '#6a4a30', '#7a1f24', '#9c4a2f', '#c8703f', '#e8a15a', // brick, bark, clay
  '#ff6a1f', '#ffb347', '#ffd27a', '#fff1c9',                       // fire and lamp light
  '#5ff2e0', '#ff7ad8',                                             // teal crystal, pink caps
];
export function placePalettes() {
  const b = parseBible(fs.readFileSync(BIBLE, 'utf8'));
  const colors = [INK, ...UI_ONLY, ...SHARED];
  if (new Set(colors).size !== LIMIT) throw new Error(`shared palette has ${new Set(colors).size} colors, not ${LIMIT}`);
  const lab = (c) => toOklab(hex(c));
  const world = [INK, ...SHARED];
  const nearest = (c) => world.reduce((a, m) => (oklabDist(lab(c), lab(m)) < oklabDist(lab(c), lab(a)) ? m : a));
  const out = {};
  for (const [name, own] of Object.entries(b.places)) {
    const id = slug(name);
    if (!PLACE_IDS.includes(id)) throw new Error(`palette ${name}: no place ${id}`);
    const all = [...new Set([...own, ...(LIGHT_COLORS[id] || []), ...b.emberhold, ...b.veilwood, ...b.shared])];
    const merged = all.filter((c) => !colors.includes(c)).map((c) => ({ dropped: c, into: nearest(c), dist: +oklabDist(lab(c), lab(nearest(c))).toFixed(4) }));
    const p = { colors, merged };
    const into = new Map(p.merged.map((m) => [m.dropped, m.into]));
    const follow = (c) => (colors.includes(c) ? c : into.get(c) || nearest(c));
    const set = new Set(p.colors);
    const ramps = [];
    for (const r of DEFAULT_RAMPS) {
      // A ramp color with no close SHARED color is left out (no light blue in the ink ramp).
      const rc = [...new Set(r.colors.filter((c) => oklabDist(lab(c), lab(follow(c))) < 0.06).map(follow).filter((c) => set.has(c) && !UI_ONLY.includes(c)))];
      if (!rc.length) continue;
      const o = { name: r.name, colors: rc };
      if (r.tail === false) o.tail = false;
      if (r.water) o.water = true;
      ramps.push(o);
    }
    // Colors with a set home ramp: olive with the grass, dark brown under the bark, glass violet.
    // Dusk and night (CR-style 6): grass in dim light steps down into dusk violet and night navy
    // (#241c34, #151c33) instead of stopping at #21372c, so the dusk ground reads violet as in
    // mood-3-dusk and night ground can fall under #21372c (mood-4-night L 0.18). A third step
    // (#0d182c) and navy under the bark were tried and dropped: dusk violet fell 25.9 to 20.7%.
    for (const [c, name, first] of [['#8f9a4e', 'green'], ['#2b1d1a', 'bark', true], ['#7a7090', 'violet'], ['#ff7ad8', 'violet'], ['#241c34', 'green', true], ['#151c33', 'green', true]]) {
      const r = ramps.find((x) => x.name === name);
      if (r && !r.colors.includes(c)) first ? r.colors.unshift(c) : r.colors.push(c);
    }
    const used = new Set(ramps.flatMap((r) => r.colors));
    for (const c of p.colors) {
      if (used.has(c) || c === INK || UI_ONLY.includes(c)) continue;
      let best = null;
      for (const r of ramps) for (const m of r.colors) {
        const d = oklabDist(lab(c), lab(m));
        if (!best || d < best.d) best = { r, d };
      }
      best.r.colors.push(c);
      used.add(c);
    }
    const ui = UI_ONLY.filter((c) => set.has(c));
    if (ui.length) ramps.push({ name: 'ui', colors: ui, tail: false });
    out[id] = { colors: p.colors, merged: p.merged, ramps };
  }
  for (const id of PLACE_IDS) if (!out[id]) throw new Error('no palette for ' + id);
  return Object.fromEntries(PLACE_IDS.map((id) => [id, out[id]]));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const P = placePalettes();
  const body = '// Generated by games/hollow-crown/tools/map/palettes.mjs (colors from tools/palette/build.mjs and the BIBLE).\n' +
    '// Do not edit by hand. PALETTES[placeId] = { colors (at most 48), merged, ramps }.\n' +
    '// paletteSet() gives the renderer list in PLACE_IDS order: renderer.setPalette({ places: paletteSet(), placeMap }).\n' +
    "import { fieldColors } from './field-colors.js';\n" +
    "import { PLACE_IDS } from './places.js';\n" +
    'export const PALETTES = ' + JSON.stringify(P, null, 1) + ';\n' +
    'export function paletteSet() { return PLACE_IDS.map((id) => ({ id, colors: PALETTES[id].colors, display: fieldColors(PALETTES[id].colors), ramps: PALETTES[id].ramps })); }\n';
  fs.writeFileSync(OUT, body);
  for (const [id, p] of Object.entries(P)) console.log(`${id.padEnd(16)} ${p.colors.length} colors, ${p.ramps.length} ramps`);
  console.log('wrote ' + path.relative(process.cwd(), OUT) + ` (${body.length} bytes)`);
}
