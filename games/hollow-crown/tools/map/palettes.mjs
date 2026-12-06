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

export function placePalettes() {
  const b = parseBible(fs.readFileSync(BIBLE, 'utf8')), palettes = {};
  for (const [name, colors] of Object.entries(b.places)) {
    const id = slug(name), glow = LIGHT_COLORS[id] || [];
    const list = [[INK, 4], ...UI_ONLY.map((c) => [c, 4]), ...colors.map((c) => [c, 3]), ...glow.map((c) => [c, 2.5]), ...b.emberhold.map((c) => [c, 2]),
      ...b.veilwood.map((c) => [c, 2]), ...b.shared.map((c) => [c, 1]), ...b.ui.map((c) => [c, 0])];
    palettes[name] = trim(list, LIMIT);
  }
  const out = {};
  for (const [name, p] of Object.entries(palettes)) {
    const id = slug(name);
    if (!PLACE_IDS.includes(id)) throw new Error(`palette ${name}: no place ${id}`);
    const into = new Map(p.merged.map((m) => [m.dropped, m.into]));
    const follow = (c) => { let k = c, guard = 0; while (into.has(k) && guard++ < 64) k = into.get(k); return k; };
    const set = new Set(p.colors);
    const ramps = [];
    for (const r of DEFAULT_RAMPS) {
      const colors = [...new Set(r.colors.map(follow).filter((c) => set.has(c)))];
      if (!colors.length) continue;
      const o = { name: r.name, colors };
      if (r.tail === false) o.tail = false;
      if (r.water) o.water = true;
      ramps.push(o);
    }
    // The darkest color is the ink tail; the renderer leaves it out of the ramps on its own.
    const used = new Set(ramps.flatMap((r) => r.colors));
    const lab = (c) => toOklab(hex(c));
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
    "import { PLACE_IDS } from './places.js';\n" +
    'export const PALETTES = ' + JSON.stringify(P, null, 1) + ';\n' +
    'export function paletteSet() { return PLACE_IDS.map((id) => ({ id, colors: PALETTES[id].colors, ramps: PALETTES[id].ramps })); }\n';
  fs.writeFileSync(OUT, body);
  for (const [id, p] of Object.entries(P)) console.log(`${id.padEnd(16)} ${p.colors.length} colors, ${p.ramps.length} ramps`);
  console.log('wrote ' + path.relative(process.cwd(), OUT) + ` (${body.length} bytes)`);
}
