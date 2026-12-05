// Checks a baked place against the spec: budget, palette, the start on the ground, the beacon and every wisp in reach by the
// controller's own rules, no trap in reach, and (from a CPU picture at the start) that the place is dark with bright fire in it. The
// download counts the place's JSON with its two files. Below, the rules for the combat run's figure files (lib/figures.mjs) and each
// place's pool.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { makeWalk, reachable, JUMP, PARAMS } from '../../../public/lab/gloam-downs/play.js';
import { readFigures } from '../../../public/lab/gloam-downs/pool.js';
import { walkCells } from './common.mjs';
import { byBeacon, controllerOut } from './traps.mjs';

export const BUDGET = { splats: 250000, gzBytes: 1.5e6, colors: 48, meanLuma: 0.32, meanMin: 0.05, brightLuma: 0.55, brightMin: 0.0005, brightMax: 0.12 };

export function lumaStats(frame) {
  const { rgb } = frame, n = rgb.length / 3;
  let sum = 0, bright = 0, white = 0;
  const lin = c => { c /= 255; return c; };
  for (let i = 0; i < n; i++) {
    const y = 0.2126 * lin(rgb[i * 3]) + 0.7152 * lin(rgb[i * 3 + 1]) + 0.0722 * lin(rgb[i * 3 + 2]);
    sum += y;
    if (y > BUDGET.brightLuma) bright++;
    if (y > 0.92) white++;
  }
  return { mean: sum / n, bright: bright / n, white: white / n };
}
/* the hall's floor in the start view: the mean luminance of a box of the picture (fractions of its width and height) that holds the
   flagstones between the lamplighter and the far stations, less the box of the lamplighter itself */
export const FLOOR_BOX = { x0: 0.25, x1: 0.75, y0: 0.36, y1: 0.78, figure: { x0: 0.4, x1: 0.6, y0: 0.38, y1: 0.72 } };
export function floorLuma(frame, box = FLOOR_BOX) {
  const { rgb, w, h } = frame, f = box.figure;
  let sum = 0, n = 0, max = 0, warm = 0;
  for (let y = Math.floor(box.y0 * h); y < box.y1 * h; y++) for (let x = Math.floor(box.x0 * w); x < box.x1 * w; x++) {
    if (x >= f.x0 * w && x < f.x1 * w && y >= f.y0 * h && y < f.y1 * h) continue;
    const i = (y * w + x) * 3, v = (0.2126 * rgb[i] + 0.7152 * rgb[i + 1] + 0.0722 * rgb[i + 2]) / 255;
    sum += v; n++; if (v > max) max = v;
    warm += (rgb[i] - rgb[i + 2]) / 255;
  }
  // warm: the mean of red less blue (0 to 1 of full scale): a grey floor is 0, a warm lamp-lit one well over it
  return { mean: sum / n, max, warm: warm / n };
}

/* the middle of the start view (gloam-downs-lamproom-middle): the band of the picture from 0.4 to 0.6 of its height, between 0.25 and 0.75
   of its width, less the lamplighter's box (FLOOR_BOX.figure): the floor the camera frames past the figure. Before that change it was the
   darkest part of the view (the CPU frame: 0.20 against a mean of 0.223) */
export const MID_BOX = { x0: 0.25, x1: 0.75, y0: 0.4, y1: 0.6, figure: FLOOR_BOX.figure };
export const midLuma = frame => floorLuma(frame, MID_BOX);

// reach: the reach search of this walk map from the start, if the bake has it (closeTraps() ends with one)
export function checkPlace({ meta, walk, world, reach }, { gzBytes, frame, worlds } = {}) {
  const out = [];
  const ok = (cond, what) => out.push({ ok: !!cond, what });
  ok(meta.count <= BUDGET.splats, `splats ${meta.count} <= ${BUDGET.splats}`);
  if (gzBytes !== undefined) ok(gzBytes <= BUDGET.gzBytes, `download ${(gzBytes / 1e6).toFixed(3)} MB <= 1.5 MB (splats, walk map and JSON)`);
  ok(meta.pal.length <= BUDGET.colors, `palette ${meta.pal.length} <= 48`);
  const W = makeWalk(meta.walk, walkCells(walk));
  const sy = W.support(meta.spawn.p[0], meta.spawn.p[2], meta.spawn.p[1] + 1);
  ok(sy !== null && Math.abs(sy - meta.spawn.p[1]) < 0.6, `start stands on the ground (floor ${sy?.toFixed(2)}, start ${meta.spawn.p[1].toFixed(2)})`);
  const R = reach ?? reachable(W, meta.spawn, meta.bounds, PARAMS, { wide: true });
  ok(R.cells > 2000, `walkable area ${R.cells} cells`);
  const { traps } = R.trapped(byBeacon(meta.beacon), controllerOut(W, meta.bounds)), cells = new Set(traps.map(t => `${t.i},${t.j}`)).size;
  ok(!traps.length, `no trap: every reached cell can get back (${cells} trap cells left${walk.traps ? `, ${walk.traps.length} filled in the bake` : ''})`);
  ok(R.near(meta.beacon.p, meta.beacon.r * 0.9, -2.6, 2.6), `beacon at ${meta.beacon.p.map(v => v.toFixed(1))} can be reached`);
  meta.wisps.forEach((w, i) => ok(R.near(w.p), `wisp ${i + 1} at ${w.p.map(v => v.toFixed(1))} can be reached (jump lifts the feet ${JUMP.toFixed(2)})`));
  // the summit: the beacon should stand higher than the start, so it can be seen across the place
  ok(meta.beacon.p[1] > meta.spawn.p[1] + 2, `beacon (${meta.beacon.p[1].toFixed(1)}) stands above the start (${meta.spawn.p[1].toFixed(1)})`);
  if (frame) {
    const L = lumaStats(frame);
    ok(L.mean < BUDGET.meanLuma && L.mean > BUDGET.meanMin, `dark but not black: mean luminance ${L.mean.toFixed(3)} in ${BUDGET.meanMin}..${BUDGET.meanLuma}`);
    ok(L.bright >= BUDGET.brightMin && L.bright <= BUDGET.brightMax, `bright accents: ${(L.bright * 100).toFixed(2)}% of pixels over ${BUDGET.brightLuma}`);
  }
  if (meta.set === 'lattice') for (const r of latticeChecks(meta)) out.push(r);
  // with the foe files baked: this place with its pool, and with the foe files, against the run's budgets
  if (worlds) for (const r of placeChecks(worlds)) if (r.what.startsWith(`${meta.id}:`)) out.push(r);
  return out;
}
/* ---------------- the hall between runs (gloam-downs-hub design.md "Decision 2" and "Decision 3") ----------------
   No beacon, wisps or lattice colours. Its own budget, every station reached from the spawn, every station within 6 m of the walk from
   the spawn to the run door, every growth object of hub.js baked once, and a start view of a lit room (design.md "Hall light"): mean
   luminance 0.22 to 0.34 (the download limit is 0.42 MB since gloam-downs-lamproom-alive: the hall's light, design.md "Budget"), 0.3% to 8% bright pixels, 1% or fewer near white, the flagstones' mean luminance 0.18 or more, and the flagstones warm: red over blue 0.1 or more */
export const HUB_BUDGET = { splats: 210000, scenery: 160000, grow: 46000, gzBytes: 0.42e6, walkBytes: 4096, path: 6, meanMin: 0.22, meanMax: 0.34, brightMin: 0.003, brightMax: 0.08, whiteLuma: 0.92, whiteMax: 0.01, floorMin: 0.18, floorWarm: 0.1, midOver: 1.0, bakeMs: 20000 };
export function checkHub({ meta, walk, reach, stats }, { gzBytes, walkBytes, frame, ms, growIds = [], toPath } = {}) {
  const out = [], H = HUB_BUDGET;
  const ok = (cond, what) => out.push({ ok: !!cond, what });
  ok(meta.count <= H.splats, `splats ${meta.count} <= ${H.splats}`);
  if (stats) {
    ok(stats.scenery <= H.scenery, `the hall's scenery ${stats.scenery} <= ${H.scenery} splats`);
    ok(stats.grow <= H.grow, `growth objects ${stats.grow} <= ${H.grow} splats`);
  }
  if (gzBytes !== undefined) ok(gzBytes <= H.gzBytes, `download ${(gzBytes / 1e6).toFixed(3)} MB <= ${(H.gzBytes / 1e6).toFixed(3)} MB (splats, walk map and JSON)`);
  if (walkBytes !== undefined) ok(walkBytes <= H.walkBytes, `walk file ${(walkBytes / 1024).toFixed(1)} KB <= 4 KB`);
  if (ms !== undefined) ok(ms <= H.bakeMs, `bake ${(ms / 1000).toFixed(1)} s <= 20 s`);
  ok(meta.pal.length <= BUDGET.colors, `palette ${meta.pal.length} <= 48`);
  const W = makeWalk(meta.walk, walkCells(walk));
  const sy = W.support(meta.spawn.p[0], meta.spawn.p[2], meta.spawn.p[1] + 1);
  ok(sy !== null && Math.abs(sy - meta.spawn.p[1]) < 0.6, `start stands on the ground (floor ${sy?.toFixed(2)}, start ${meta.spawn.p[1].toFixed(2)})`);
  const R = reach ?? reachable(W, meta.spawn, meta.bounds, PARAMS, { wide: true });
  ok(R.cells > 1000, `walkable area ${R.cells} cells`);
  const door = { p: meta.door.p, r: 1.6 };
  const { traps } = R.trapped(byBeacon(door), controllerOut(W, meta.bounds)), cells = new Set(traps.map(t => `${t.i},${t.j}`)).size;
  ok(!traps.length, `no trap: every reached cell can get back (${cells} trap cells left)`);
  ok(R.near(meta.door.p, 1.0, -1, 1), `the run door at ${meta.door.p.map(v => v.toFixed(1))} can be reached`);
  for (const s of meta.stations) {
    ok(R.near(s.at, 0.6, -1, 1), `station ${s.id} at ${s.at.map(v => v.toFixed(1))} can be reached`);
    if (toPath) { const d = toPath([s.at[0], s.at[2]]); ok(d <= H.path, `station ${s.id} is ${d.toFixed(1)} m from the walk to the door (<= ${H.path})`); }
  }
  const have = meta.grow.map(g => g.id), missing = growIds.filter(id => !have.includes(id)), extra = have.filter(id => !growIds.includes(id));
  ok(!missing.length && !extra.length && new Set(have).size === have.length, `growth objects: each of hub.js's ${growIds.length} baked once${missing.length ? `; missing ${missing.join(' ')}` : ''}${extra.length ? `; unknown ${extra.join(' ')}` : ''}`);
  ok(meta.grow.every(g => g.n > 0), `every growth object has splats (${meta.grow.filter(g => !g.n).map(g => g.id).join(' ') || 'all'})`);
  if (frame) {
    const L = lumaStats(frame);
    ok(L.mean >= H.meanMin && L.mean <= H.meanMax, `a lit room: mean luminance ${L.mean.toFixed(3)} in ${H.meanMin}..${H.meanMax}`);
    ok(L.bright >= H.brightMin && L.bright <= H.brightMax, `bright accents: ${(L.bright * 100).toFixed(2)}% of pixels over ${BUDGET.brightLuma} (${H.brightMin * 100}% to ${H.brightMax * 100}%)`);
    ok(L.white <= H.whiteMax, `nothing blown out: ${(L.white * 100).toFixed(2)}% of pixels over ${H.whiteLuma} (<= ${H.whiteMax * 100}%)`);
    const F = floorLuma(frame);
    ok(F.mean >= H.floorMin, `a floor you can read: mean luminance ${F.mean.toFixed(3)} on the flagstones (>= ${H.floorMin})`);
    ok(F.warm >= H.floorWarm, `a warm floor: red over blue ${F.warm.toFixed(3)} on the flagstones (>= ${H.floorWarm})`);
    const M = midLuma(frame);
    ok(M.mean >= H.midOver * L.mean, `no dark middle: the middle band ${M.mean.toFixed(3)} is at least ${H.midOver} times the frame's mean ${L.mean.toFixed(3)} (${(M.mean / L.mean).toFixed(2)})`);
  }
  return out;
}
/* ---------------- the Gilt Lattice ----------------
   Two more rules for a place with set: 'lattice' (its JSON is enough: meta.pal, and meta.digital, the slots of its grid or neon ramp):
   no own colour (slots 1..31) is within an RGB distance of 60 of the wisp colours (slots 39 and 40), so a wisp stays a wisp; and every
   colour of the digital ramp has a luminance under 0.55, so the grid lines do not pass the bright rule as fire does */
export const LATTICE_RULES = { wisps: [0x8cf0cc, 0xeefff6], wispDist: 60, digitalLuma: 0.55 };
const rgbDist = (a, b) => Math.hypot(((a >> 16) & 255) - ((b >> 16) & 255), ((a >> 8) & 255) - ((b >> 8) & 255), (a & 255) - (b & 255));
export function latticeChecks(meta) {
  const out = [], pal = meta.pal, R = LATTICE_RULES;
  const near = [];
  for (let i = 1; i < 32; i++) for (const w of R.wisps) { const d = rgbDist(pal[i], w); if (d < R.wispDist) near.push(`${i}:${pal[i].toString(16).padStart(6, '0')} (${d.toFixed(0)})`); }
  out.push({ ok: !near.length, what: `own colours (slots 1..31) ${R.wispDist} or more from the wisp colours${near.length ? `: ${[...new Set(near)].join(' ')}` : ''}` });
  const dig = Array.isArray(meta.digital) ? meta.digital : [];
  const hot = dig.filter(i => luma(pal[i]) >= R.digitalLuma).map(i => `${i}:${luma(pal[i]).toFixed(2)}`);
  out.push({ ok: dig.length > 0 && !hot.length, what: dig.length ? `digital ramp (slots ${dig.join(',')}) under luminance ${R.digitalLuma}${hot.length ? `: ${hot.join(' ')}` : ''}` : 'the place names a grid or neon ramp' });
  return out;
}
/* ---------------- the checks of the figure files ---------------- */
export const FIGURE_BUDGET = { foes: 200 * 1024, boss: 140 * 1024, place: 275000, placeBytes: 1.5e6, beforePlay: 1.7e6, luma: 0.42 };
const PLACES = ['gaol', 'ramparts', 'fen', 'bells', 'barrows'];
export const luma = c => (0.2126 * ((c >> 16) & 255) + 0.7152 * ((c >> 8) & 255) + 0.0722 * (c & 255)) / 255;
// the resolve's own nearest colour: weighted squares, (0.30, 0.55, 0.15) on R, G and B
export function snap(c, pal) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < pal.length; i++) {
    const p = pal[i], dr = ((c >> 16) & 255) - ((p >> 16) & 255), dg = ((c >> 8) & 255) - ((p >> 8) & 255), db = (c & 255) - (p & 255);
    const d = 0.3 * dr * dr + 0.55 * dg * dg + 0.15 * db * db;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
// the packed colours a figure file uses (r in the low byte, as the renderer reads them), as 0xRRGGBB
export function coloursOf(data, first, end) {
  const set = new Set();
  for (let i = first; i < end; i++) { const v = data[i * 16 + 7]; set.add(((v & 255) << 16) | (((v >> 8) & 255) << 8) | ((v >> 16) & 255)); }
  return [...set];
}
/* Every figure colour, snapped to each place's palette, lands under 0.42 luminance, or on slots 32..39 or 44..47 (fire, wisp, iron,
   lamp); none lands on slot 40 (the brightest wisp), and no body colour lands on the lamplighter's cloak slots 41..43 */
export function colourChecks(data, types, worlds) {
  const out = [];
  for (const id of PLACES) {
    const pal = JSON.parse(fs.readFileSync(path.join(worlds, `${id}.json`), 'utf8')).pal;
    for (const T of Object.values(types)) {
      const bad = [], cloak = [];
      for (const c of coloursOf(data, T.first, T.end)) {
        const i = snap(c, pal);
        if (i === 40 || (luma(pal[i]) >= FIGURE_BUDGET.luma && !((i >= 32 && i <= 39) || (i >= 44 && i <= 47)))) bad.push(`${c.toString(16).padStart(6, '0')}->${i}`);
        if (i >= 41 && i <= 43) cloak.push(`${c.toString(16).padStart(6, '0')}->${i}`);
      }
      out.push({ ok: !bad.length, what: `${T.title} colours in ${id}: under ${FIGURE_BUDGET.luma}, or fire, wisp, iron or lamp, never slot 40${bad.length ? ` (${bad.join(' ')})` : ''}` });
      out.push({ ok: !cloak.length, what: `${T.title} colours in ${id}: none on the lamplighter's cloak slots${cloak.length ? ` (${cloak.join(' ')})` : ''}` });
    }
  }
  return out;
}
const fsize = f => (fs.existsSync(f) ? fs.statSync(f).size : null);
// the foe files (foes.bin.gz and foes.json.gz) at most 200 KB together, the boss files at most 140 KB; which: 'foes' or 'boss'
export function fileChecks(worlds, which = ['foes', 'boss']) {
  const out = [];
  for (const w of [].concat(which)) {
    const a = fsize(path.join(worlds, `${w}.bin.gz`)), b = fsize(path.join(worlds, `${w}.json.gz`));
    if (a === null || b === null) { out.push({ ok: false, what: `${w}: the files are not baked` }); continue; }
    out.push({ ok: a + b <= FIGURE_BUDGET[w], what: `${w} files ${((a + b) / 1024).toFixed(1)} KB <= ${FIGURE_BUDGET[w] / 1024} KB` });
  }
  return out;
}
/* a place's three files, the foe files and its pool, against the budgets. The figure files come from worlds, the place files from
   places (a bake of the figures into a folder of its own checks them against the committed places); a place whose files are not
   there says so */
export function placeChecks(worlds, places = worlds) {
  const out = [], foes = path.join(worlds, 'foes.json.gz');
  if (!fs.existsSync(foes)) return [{ ok: true, what: `the places with their pools: not checked (no foe files in ${worlds})` }];
  const F = readFigures(JSON.parse(zlib.gunzipSync(fs.readFileSync(foes)).toString()));
  const bf = path.join(worlds, 'boss.json.gz'), boss = fs.existsSync(bf) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(bf)).toString()) : null;
  const foeBytes = fsize(path.join(worlds, 'foes.bin.gz')) + fsize(foes);
  for (const id of PLACES) {
    const files = ['.bin.gz', '.walk.bin.gz', '.json'].map(e => fsize(path.join(places, id + e)));
    if (files.includes(null)) { out.push({ ok: true, what: `${id}: with its pool: not checked (no place files in ${places})` }); continue; }
    const bytes = files.reduce((a, b) => a + b, 0), meta = JSON.parse(fs.readFileSync(path.join(places, `${id}.json`), 'utf8'));
    let pool = 0;
    for (const code of F.pools[id]) {
      const inBoss = code === 'B' || code === 'C', T = inBoss ? boss?.types[code] : F.types[code];
      if (T) pool += T.end - T.first;
      else out.push({ ok: inBoss && !boss, what: `${id}: pool slot ${code} has a figure${inBoss ? ' (the boss files are not baked yet)' : ''}` });
    }
    out.push({ ok: bytes <= FIGURE_BUDGET.placeBytes, what: `${id}: its three files ${(bytes / 1e6).toFixed(3)} MB <= 1.5 MB` });
    out.push({ ok: bytes + foeBytes <= FIGURE_BUDGET.beforePlay, what: `${id}: with the foe files ${((bytes + foeBytes) / 1e6).toFixed(3)} MB <= 1.7 MB` });
    out.push({ ok: meta.count + pool <= FIGURE_BUDGET.place, what: `${id}: ${meta.count} + pool ${pool} = ${meta.count + pool} splats <= ${FIGURE_BUDGET.place}` });
  }
  return out;
}

export { PARAMS };
