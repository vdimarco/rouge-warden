// Per-place scene palettes (ARCHITECTURE 3.4, BIBLE 10).
// node games/hollow-crown/tools/palette/build.mjs [--out <file.js>] [--json]
// Reads design/BIBLE.md, so the BIBLE stays the one source of the colors. For each place the scene
// palette is: place palette + both faction keys (BIBLE 3; units of both teams go everywhere) +
// shared ramps (BIBLE 10.1) + UI colors (BIBLE 10, without the translucent cooldown shade).
// Exact duplicates go first; then, while more than 48 remain, the closest OKLab pair is merged:
// the color of lower rank (ink 4 > place 3 > faction 2 > shared 1 > UI 0) is dropped and listed.
// Ink #0b0e24 is the outline color (LOCKED.md, ARCHITECTURE 3.3), so it is never merged away.
// Prints the count per place and every merge. Exit 1 if a place ends over 48.
// --out writes an ES module `export const PALETTES = { place: { colors, merged } }` (the game copy,
// game/content/palettes.js, is owned by G1; give it this path when it is time).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hex, toOklab, oklabDist } from '../../../../public/hollow-crown/engine/core/color.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const BIBLE = path.resolve(here, '../../design/BIBLE.md');
export const LIMIT = 48;
const HEX = /#[0-9a-fA-F]{6}\b/g;
export const INK = '#0b0e24';

export function parseBible(text) {
  const lines = text.split('\n');
  const section = (start, stop) => {
    const a = lines.findIndex((l) => l.startsWith(start));
    if (a < 0) throw new Error('BIBLE: section not found: ' + start);
    let b = lines.findIndex((l, i) => i > a && stop.test(l));
    if (b < 0) b = lines.length;
    return lines.slice(a + 1, b);
  };
  const factionKey = (title) => section(title, /^#{2,3} /).filter((l) => /^\| .+ \| `#/.test(l)).map((l) => l.match(HEX)[0].toLowerCase());
  const emberhold = factionKey('### 3.1 ');
  const veilwood = factionKey('### 3.2 ');
  const pal = section('## 10. Palettes', /^### /);
  const places = {};
  for (const l of pal) {
    const m = l.match(/^\| ([^|]+?) \| (`#.+)\|\s*$/);
    if (m) places[m[1].trim()] = m[2].match(HEX).map((c) => c.toLowerCase());
  }
  const uiLine = pal.find((l) => l.startsWith('UI colors:')) || '';
  const ui = uiLine.replace(/`#000000` at \d+%/, '').match(HEX).map((c) => c.toLowerCase());
  const shared = section('### 10.1 ', /^## /).filter((l) => l.startsWith('- ')).flatMap((l) => (l.match(HEX) || []).map((c) => c.toLowerCase()));
  return { emberhold, veilwood, places, ui, shared };
}

// list: [[hex, rank], ...] -> { colors, merged: [{ dropped, into, dist }] }
export function trim(list, limit = LIMIT) {
  const seen = new Map();
  for (const [c, r] of list) if (!seen.has(c) || seen.get(c) < r) seen.set(c, r);
  const items = [...seen].map(([c, r]) => ({ c, r, lab: toOklab(hex(c)) }));
  const merged = [];
  while (items.length > limit) {
    let best = null;
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const d = oklabDist(items[i].lab, items[j].lab);
      if (!best || d < best.d) best = { i, j, d };
    }
    const a = items[best.i], b = items[best.j];
    const drop = a.r < b.r ? best.i : b.r < a.r ? best.j : best.j; // equal rank: keep the first listed
    const keep = drop === best.i ? b : a;
    merged.push({ dropped: items[drop].c, into: keep.c, dist: +best.d.toFixed(4) });
    items.splice(drop, 1);
  }
  return { colors: items.map((x) => x.c), merged };
}

export function buildPalettes(text = fs.readFileSync(BIBLE, 'utf8')) {
  const b = parseBible(text), out = {};
  for (const [place, colors] of Object.entries(b.places)) {
    const list = [[INK, 4], ...colors.map((c) => [c, 3]), ...b.emberhold.map((c) => [c, 2]), ...b.veilwood.map((c) => [c, 2]), ...b.shared.map((c) => [c, 1]), ...b.ui.map((c) => [c, 0])];
    const unique = new Set(list.map((x) => x[0])).size;
    out[place] = { ...trim(list), union: unique };
  }
  return { palettes: out, sources: b };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const { palettes, sources } = buildPalettes();
  if (args.includes('--json')) console.log(JSON.stringify(palettes, null, 1));
  else {
    console.log(`sources: emberhold ${sources.emberhold.length}, veilwood ${sources.veilwood.length}, shared ramps ${new Set(sources.shared).size}, UI ${sources.ui.length}`);
    for (const [place, p] of Object.entries(palettes)) {
      console.log(`${place.padEnd(16)} ${String(p.colors.length).padStart(2)} colors (union ${p.union}, ${p.merged.length} merged)`);
      for (const m of p.merged) console.log(`    merged ${m.dropped} -> ${m.into} (OKLab ${m.dist})`);
    }
  }
  const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
  if (out) {
    const body = Object.fromEntries(Object.entries(palettes).map(([k, v]) => [k, { colors: v.colors, merged: v.merged }]));
    fs.writeFileSync(out, '// Generated by games/hollow-crown/tools/palette/build.mjs from design/BIBLE.md. Do not edit by hand.\nexport const PALETTES = ' + JSON.stringify(body, null, 1) + ';\n');
    console.log('wrote ' + out);
  }
  const over = Object.entries(palettes).filter(([, p]) => p.colors.length > LIMIT);
  if (over.length) { console.error('over 48: ' + over.map(([k]) => k).join(', ')); process.exit(1); }
  console.log(`all ${Object.keys(palettes).length} places at most ${LIMIT} colors`);
}
