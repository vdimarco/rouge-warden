// Palette LUTs (research/rendering.md 2.8, ARCHITECTURE 3.4), with ramps.
//
// Why ramps: picking the OKLab-nearest of all colors lets a dark green and a dark brown of the same
// lightness swap freely, so lit ground turns into a brown, green and grey plaid (CR-style R0a, 1).
// Pixel artists shade inside a material's ramp instead (a run of colors from dark to light, with a
// small hue shift). So each place palette is split into ramps ("families"). A pixel keeps to the
// ramp of its own material: the ramp is found from the G-buffer albedo, and the lit color is then
// matched to the nearest color inside that ramp only. Every ramp ends in the darkest color (ink),
// so outlines and deep shadow stay dark in every ramp.
// Sources: the ramp idea follows common pixel-art practice (Slynyrd, "Pixelblog 1: Color Palettes";
// Lospec ramp palettes); OKLab is Bjorn Ottosson, "A perceptual color space for image processing"
// (2020).
//
// LUT layout. A 32x32x32 RGB grid; one 256x128 RGBA8 tile holds one 32^3 table (32 slices of 32x32,
// 8 across and 4 down; slice b at ((b % 8) * 32, floor(b / 8) * 32), texel (r, g)).
// Per place there is one row of 8 tiles (2048 x 128) in the atlas:
//   tile 0, the base tile, for "free" pixels (water, effects, halos):
//     R = i1 | 128 when the cell holds more than one possible nearest color, G = i2, B = i3, A = i4.
//   tiles 1..6, two ramps per tile (RG = ramp 2k, BA = ramp 2k+1):
//     byte 0 = i1 | 128 when more than one ramp color may be nearest in the cell, byte 1 = i2.
//   tile 7, the home tile: R = home ramp of the nearest color (the ramp a G-buffer albedo of that
//     color shades in).
// i1 is the most likely nearest color of the cell; i2 to i4 are the other candidates, or the next
// nearest when the cell is clear (used as the dither partner). The shader only runs the OKLab
// distance test when the flag is set or when it dithers a gradient, so flat areas cost one fetch.
// Palette colors live in a 64x16 texture (sRGB) and a float twin (OKLab); column 63 of the float
// twin holds per-place info: (water ramp, ramp count, 0, 0).
import { hex, toOklab } from '../core/color.js';

export const LUT_N = 32;
export const MAX_COLORS = 64;
export const MAX_PLACES = 16;
export const MAX_RAMPS = 12;
export const HOME_TILE = 7;
export const TILE_W = 256, TILE_H = 128, TILES_PER_PLACE = 8, ATLAS_W = TILE_W * TILES_PER_PLACE;
export const INFO_COL = MAX_COLORS - 1;

// LOCKED.md "Palette" core list (BIBLE 10.1 shared ramps plus faction keys), duplicates removed.
export const DEFAULT_PALETTE = [
  '#0b0e24', '#0d182c', '#111930', '#192737', '#232e43', '#284157',
  '#352f41', '#48464c', '#5d605c', '#979779', '#bdb6a8',
  '#151c33', '#241c34',
  '#20342a', '#2d5837', '#406d48', '#4f8a48',
  '#86b641', '#9cca43', '#d4e17d',
  '#1f3a5a', '#2f6a8a', '#3d818c', '#5fa8c0', '#a8e0e8', '#e8fbff',
  '#5a2e22', '#9c4a2f', '#c8703f', '#e8a15a', '#7a1f24', '#ffb347', '#ffd27a', '#fff1c9',
  '#3a2a20', '#6a4a30', '#3c2a5a', '#6a4a9a', '#b07aff', '#5ff2e0', '#c8fff4',
  '#a8301a', '#ff6a1f', '#ffb02e',
  '#fff0c0', '#9fb8ff',
];

// Ramps of the default palette, dark to light (BIBLE 10.1). The darkest color (ink) is added to every
// ramp unless `tail: false`. Order matters: a color's home ramp (the ramp an albedo of that color shades in) is the
// first ramp that lists it.
// - green: moss and pine run on into day grass, so lamp-lit grass turns yellow-green (A-01), not brown.
//   No ink tail: every navy is more than 90 deg of hue from green, so dark grass stays #20342a
//   (A-01's dark ground is dark green, not navy). Outlines are ink by their own rule.
// - stone: ruins and night paving share one cool grey run.
// - brick: Emberhold brick and clay run up into lamp amber; lamp heads and the Watch use it.
export const DEFAULT_RAMPS = [
  { name: 'green', colors: ['#20342a', '#2d5837', '#406d48', '#4f8a48', '#86b641', '#9cca43', '#d4e17d'], tail: false },
  { name: 'stone', colors: ['#151c33', '#241c34', '#352f41', '#48464c', '#5d605c', '#979779', '#bdb6a8'] },
  { name: 'ink', colors: ['#0d182c', '#111930', '#192737', '#232e43', '#284157', '#9fb8ff'] },
  { name: 'river', colors: ['#0d182c', '#1f3a5a', '#2f6a8a', '#3d818c', '#5fa8c0', '#a8e0e8', '#e8fbff'], water: true },
  { name: 'brick', colors: ['#5a2e22', '#7a1f24', '#9c4a2f', '#c8703f', '#e8a15a', '#ffb347', '#ffd27a', '#fff1c9'] },
  { name: 'bark', colors: ['#3a2a20', '#6a4a30', '#9c4a2f', '#c8703f', '#e8a15a'] },
  { name: 'lava', colors: ['#5a2e22', '#a8301a', '#ff6a1f', '#ffb02e', '#ffb347', '#fff1c9'] },
  { name: 'violet', colors: ['#241c34', '#3c2a5a', '#6a4a9a', '#b07aff', '#fff0c0'] },
  { name: 'teal', colors: ['#20342a', '#3d818c', '#5ff2e0', '#c8fff4', '#e8fbff'] },
  { name: 'crown', colors: ['#6a4a9a', '#9fb8ff', '#fff0c0'] },
];

const toRgb = (c) => (typeof c === 'string' ? hex(c) : [c[0], c[1], c[2]]);
const keyOf = (c) => (typeof c === 'string' ? c.toLowerCase() : '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join(''));
const hueOf = (L) => Math.atan2(L[2], L[1]);
const chromaOf = (L) => Math.hypot(L[1], L[2]);

// Ramps for a palette without given ramps: chromatic colors grouped by OKLab hue (a gap of more than
// 35 degrees starts a new ramp), grey colors in one ramp. Returns arrays of color indices.
export function autoRamps(lab) {
  const n = lab.length, grey = [], chrom = [];
  for (let i = 0; i < n; i++) (chromaOf(lab[i]) < 0.04 ? grey : chrom).push(i);
  chrom.sort((a, b) => hueOf(lab[a]) - hueOf(lab[b]));
  const groups = [];
  if (chrom.length) {
    // Start after the widest hue gap so a group never wraps around.
    let start = 0, widest = -1;
    for (let k = 0; k < chrom.length; k++) {
      const a = hueOf(lab[chrom[k]]), b = hueOf(lab[chrom[(k + 1) % chrom.length]]) + (k + 1 === chrom.length ? Math.PI * 2 : 0);
      if (b - a > widest) { widest = b - a; start = (k + 1) % chrom.length; }
    }
    let cur = [];
    for (let k = 0; k < chrom.length; k++) {
      const i = chrom[(start + k) % chrom.length];
      if (cur.length) {
        const prev = cur[cur.length - 1];
        let d = Math.abs(hueOf(lab[i]) - hueOf(lab[prev]));
        if (d > Math.PI) d = Math.PI * 2 - d;
        if (d > (35 * Math.PI) / 180) { groups.push(cur); cur = []; }
      }
      cur.push(i);
    }
    if (cur.length) groups.push(cur);
  }
  if (grey.length) groups.push(grey);
  // Too many groups: merge the smallest into its hue neighbour.
  while (groups.length > MAX_RAMPS) {
    groups.sort((a, b) => a.length - b.length);
    const g = groups.shift();
    groups[0].push(...g);
  }
  return groups;
}

// colors: hex strings or [r,g,b] 0..1. opts.ramps: [{ name, colors: [hex], water }] or [[hex]];
// default: DEFAULT_RAMPS for the default palette, autoRamps otherwise.
// -> { colors, lab, n, cells (base, N^3 * 4), ramps: [{ name, members, water }], home, famCells, water, distTo }
export function buildPaletteLUT(colors, opts = {}) {
  if (colors.length < 1 || colors.length > MAX_COLORS - 1) throw new Error(`palette needs 1 to ${MAX_COLORS - 1} colors, got ${colors.length}`);
  const rgb = colors.map(toRgb);
  const lab = rgb.map(toOklab);
  const n = colors.length, N = LUT_N;
  const index = new Map(colors.map((c, i) => [keyOf(c), i]));
  let ink = 0;
  for (let i = 1; i < n; i++) if (lab[i][0] < lab[ink][0]) ink = i;

  // Ramps as index lists, each with the ink tail, sorted dark to light.
  let rampDefs = opts.ramps;
  if (!rampDefs && colors.length === DEFAULT_PALETTE.length && colors.every((c, i) => keyOf(c) === DEFAULT_PALETTE[i])) rampDefs = DEFAULT_RAMPS;
  let ramps;
  if (rampDefs) {
    ramps = rampDefs.map((r) => {
      const list = Array.isArray(r) ? r : r.colors;
      const members = [...new Set(list.map((c) => index.get(keyOf(c))).filter((i) => i !== undefined))];
      return { name: r.name || '', members, water: !!r.water, tail: r.tail !== false };
    }).filter((r) => r.members.length);
    const used = new Set(ramps.flatMap((r) => r.members));
    const rest = [];
    for (let i = 0; i < n; i++) if (!used.has(i) && i !== ink) rest.push(i);
    if (rest.length) for (const g of autoRamps(rest.map((i) => lab[i]))) ramps.push({ name: 'rest', members: g.map((k) => rest[k]), water: false });
  } else {
    ramps = autoRamps(lab).map((g) => ({ name: '', members: g, water: false }));
  }
  if (ramps.length > MAX_RAMPS) throw new Error(`at most ${MAX_RAMPS} ramps, got ${ramps.length}`);
  const home = new Uint8Array(n).fill(255);
  ramps.forEach((r, f) => { for (const i of r.members) if (home[i] === 255) home[i] = f; });
  for (const r of ramps) {
    if (r.tail && !r.members.includes(ink)) r.members.push(ink);
    r.members.sort((a, b) => lab[a][0] - lab[b][0]);
  }
  for (let i = 0; i < n; i++) if (home[i] === 255) home[i] = Math.max(0, ramps.findIndex((r) => r.members.includes(i)));
  // Water ramp: a ramp marked water, else the chromatic ramp nearest a river blue (hue about 220 deg).
  let water = ramps.findIndex((r) => r.water);
  if (water < 0) {
    let best = Infinity;
    ramps.forEach((r, f) => {
      let a = 0, b = 0;
      for (const i of r.members) { a += lab[i][1]; b += lab[i][2]; }
      if (Math.hypot(a, b) < 1e-3) return;
      let d = Math.abs(Math.atan2(b, a) - (-140 * Math.PI) / 180);
      if (d > Math.PI) d = Math.PI * 2 - d;
      if (d < best) { best = d; water = f; }
    });
    if (water < 0) water = 0;
  }

  const labF = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) { labF[i * 3] = lab[i][0]; labF[i * 3 + 1] = lab[i][1]; labF[i * 3 + 2] = lab[i][2]; }
  const d2 = (L, i) => { const dl = L[0] - labF[i * 3], da = L[1] - labF[i * 3 + 1], db = L[2] - labF[i * 3 + 2]; return dl * dl + da * da + db * db; };

  // OKLab of the 27 half-step points of every cell, and each cell's radius in OKLab (largest
  // distance from the centre to one of its points). A color j can only be nearest somewhere in the
  // cell if dist(centre, j) - dist(centre, nearest) <= 2 * radius (triangle inequality).
  const G = 2 * N + 1;
  const gv = (i) => Math.min(1, Math.max(0, (i / 2 - 0.5) / (N - 1)));
  const gridLab = new Float64Array(G * G * G * 3);
  for (let b = 0; b < G; b++) for (let g = 0; g < G; g++) for (let r = 0; r < G; r++) {
    const L = toOklab([gv(r), gv(g), gv(b)]), o = ((b * G + g) * G + r) * 3;
    gridLab[o] = L[0]; gridLab[o + 1] = L[1]; gridLab[o + 2] = L[2];
  }
  const cellCount = N * N * N;
  const centre = new Float64Array(cellCount * 3), radius = new Float64Array(cellCount);
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    const c = (b * N + g) * N + r;
    const L = toOklab([r / (N - 1), g / (N - 1), b / (N - 1)]);
    centre[c * 3] = L[0]; centre[c * 3 + 1] = L[1]; centre[c * 3 + 2] = L[2];
    let rad = 0;
    for (let dz = 0; dz < 3; dz++) for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
      const o = (((2 * b + dz) * G + 2 * g + dy) * G + 2 * r + dx) * 3;
      rad = Math.max(rad, Math.hypot(gridLab[o] - L[0], gridLab[o + 1] - L[1], gridLab[o + 2] - L[2]));
    }
    radius[c] = rad;
  }

  // Candidates of one cell among `set`: sorted by distance to the centre; flag if more than one
  // can be nearest somewhere in the cell.
  const L = [0, 0, 0];
  function cellPick(c, set, k) {
    L[0] = centre[c * 3]; L[1] = centre[c * 3 + 1]; L[2] = centre[c * 3 + 2];
    const best = [];
    for (const i of set) {
      const d = Math.sqrt(d2(L, i));
      let q = best.length;
      while (q > 0 && best[q - 1][0] > d) q--;
      if (q < Math.max(k, 4)) { best.splice(q, 0, [d, i]); if (best.length > Math.max(k, 4)) best.pop(); }
    }
    const lim = best[0][0] + 2 * radius[c] + 1e-9;
    let m = 0;
    while (m < best.length && best[m][0] <= lim) m++;
    return { list: best.map((x) => x[1]), many: m > 1, count: m };
  }

  // Base table: nearest of all colors at the 27 points of each cell; the colors that win at the
  // most points come first, then the others the bound lets in (closest to the centre first).
  const all = Array.from({ length: n }, (_, i) => i);
  const gridNear = new Uint8Array(G * G * G);
  const P = [0, 0, 0];
  for (let q = 0; q < G * G * G; q++) {
    P[0] = gridLab[q * 3]; P[1] = gridLab[q * 3 + 1]; P[2] = gridLab[q * 3 + 2];
    let best = 0, bd = Infinity;
    for (let i = 0; i < n; i++) { const d = d2(P, i); if (d < bd) { bd = d; best = i; } }
    gridNear[q] = best;
  }
  const cells = new Uint8Array(cellCount * 4), homeCells = new Uint8Array(cellCount);
  const hits = new Int32Array(n);
  let overflow = 0;
  for (let c = 0; c < cellCount; c++) {
    const r0 = c % N, g0 = Math.floor(c / N) % N, b0 = Math.floor(c / (N * N));
    const p = cellPick(c, all, 4);
    const won = [];
    for (let dz = 0; dz < 3; dz++) for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
      const i = gridNear[((2 * b0 + dz) * G + 2 * g0 + dy) * G + 2 * r0 + dx];
      if (!hits[i]) won.push(i);
      hits[i]++;
    }
    const rank = (i) => p.list.indexOf(i) < 0 ? 99 : p.list.indexOf(i);
    won.sort((x, y) => hits[y] - hits[x] || rank(x) - rank(y));
    for (const i of won) hits[i] = 0;
    const l = won.slice();
    for (const i of p.list) if (l.length < 4 && !l.includes(i)) l.push(i);
    if (Math.max(p.count, won.length) > 4) overflow++;
    p.many = p.many || won.length > 1;
    cells[c * 4] = l[0] | (p.many ? 128 : 0);
    cells[c * 4 + 1] = l[Math.min(1, l.length - 1)];
    cells[c * 4 + 2] = l[Math.min(2, l.length - 1)];
    cells[c * 4 + 3] = l[Math.min(3, l.length - 1)];
    homeCells[c] = home[l[0]];
  }
  const F = ramps.length;
  const famCells = new Uint8Array(F * cellCount * 2);
  ramps.forEach((r, f) => {
    for (let c = 0; c < cellCount; c++) {
      const p = cellPick(c, r.members, 2);
      const l = p.list, o = (f * cellCount + c) * 2;
      famCells[o] = l[0] | (p.many ? 128 : 0);
      famCells[o + 1] = l[Math.min(1, l.length - 1)];
    }
  });
  return {
    colors: rgb, lab, cells, homeCells, n, ramps, home, famCells, water, ink, overflow,
    distTo(c, i) { const Q = toOklab(c); return Math.hypot(Q[0] - lab[i][0], Q[1] - lab[i][1], Q[2] - lab[i][2]); },
  };
}

export function cellIndex(c) {
  const q = (v) => Math.min(LUT_N - 1, Math.max(0, Math.floor(v * (LUT_N - 1) + 0.5)));
  return (q(c[2]) * LUT_N + q(c[1])) * LUT_N + q(c[0]);
}

// CPU copy of the shader lookup. ramp < 0: free pick (nearest of all colors); else the nearest
// color of that ramp. -> palette index
export function lookupPalette(lut, c, ramp = -1) {
  const cell = cellIndex(c);
  let cand, many;
  if (ramp < 0) {
    const o = cell * 4;
    many = lut.cells[o] >= 128;
    cand = [lut.cells[o] & 127, lut.cells[o + 1], lut.cells[o + 2], lut.cells[o + 3]];
  } else {
    const o = (ramp * LUT_N ** 3 + cell) * 2;
    many = lut.famCells[o] >= 128;
    cand = [lut.famCells[o] & 127, lut.famCells[o + 1]];
  }
  if (!many) return cand[0];
  const Q = toOklab(c);
  let best = cand[0], bd = Infinity;
  for (const i of cand) {
    const P = lut.lab[i];
    const d = (Q[0] - P[0]) ** 2 + (Q[1] - P[1]) ** 2 + (Q[2] - P[2]) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

// Home ramp of a material from its albedo color (what the shader reads from the home tile).
export function rampOf(lut, albedo) { return lut.homeCells[cellIndex(albedo)]; }

// Brute force reference: { index, dist }. ramp >= 0 limits the search to that ramp.
export function nearestPalette(lut, c, ramp = -1) {
  const L = toOklab(c);
  let best = 0, bd = Infinity;
  const set = ramp < 0 ? null : lut.ramps[ramp].members;
  const count = set ? set.length : lut.n;
  for (let k = 0; k < count; k++) {
    const i = set ? set[k] : k, P = lut.lab[i];
    const d = Math.hypot(L[0] - P[0], L[1] - P[1], L[2] - P[2]);
    if (d < bd) { bd = d; best = i; }
  }
  return { index: best, dist: bd };
}

// Pack one 32^3 table (stride bytes per cell, `bytes` of them copied to channel ch0..) into a tile.
function packInto(tile, src, srcOff, stride, bytes, ch0) {
  const N = LUT_N;
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    const x = (b % 8) * N + r, y = Math.floor(b / 8) * N + g;
    const s = srcOff + ((b * N + g) * N + r) * stride, d = (y * TILE_W + x) * 4 + ch0;
    for (let k = 0; k < bytes; k++) tile[d + k] = src[s + k];
  }
}

// One place's base tile (256x128 RGBA8): slice b at ((b % 8) * 32, floor(b / 8) * 32), texel (r, g).
export function packAtlasTile(lut) {
  const out = new Uint8Array(TILE_W * TILE_H * 4);
  packInto(out, lut.cells, 0, 4, 4, 0);
  return out;
}

// Home tile of a place: R = home ramp per cell.
export function packHomeTile(lut) {
  const out = new Uint8Array(TILE_W * TILE_H * 4);
  packInto(out, lut.homeCells, 0, 1, 1, 0);
  return out;
}

// Tile t (1..6) of a place: ramps 2(t-1) in RG and 2(t-1)+1 in BA.
export function packRampTile(lut, t) {
  const out = new Uint8Array(TILE_W * TILE_H * 4), cellCount = LUT_N ** 3;
  for (let k = 0; k < 2; k++) {
    const f = 2 * (t - 1) + k;
    if (f < lut.ramps.length) packInto(out, lut.famCells, f * cellCount * 2, 2, 2, k * 2);
  }
  return out;
}

const lutCache = new Map();
function cachedLut(p) {
  const colors = Array.isArray(p) ? p : p.colors;
  const ramps = Array.isArray(p) ? undefined : p.ramps;
  const key = colors.map(keyOf).join('|') + (ramps ? JSON.stringify(ramps) : '');
  let l = lutCache.get(key);
  if (!l) { l = buildPaletteLUT(colors, { ramps }); lutCache.set(key, l); }
  return l;
}

// places: [ ['#hex', ...] | { id, colors: [...], ramps: [...] } ] (index = place id, at most 16).
// -> { atlas, colorTex, labTex, count(place), colors(place), ramps(place), luts }
// The textures are made with the given texture factory (engine/gl tex2D / dataTexture).
export function buildPaletteAtlas(gl, places, { tex2D, dataTexture }) {
  if (!places.length || places.length > MAX_PLACES) throw new Error(`1 to ${MAX_PLACES} place palettes`);
  const luts = places.map(cachedLut);
  const atlasH = TILE_H * places.length;
  const atlasData = new Uint8Array(ATLAS_W * atlasH * 4);
  const colData = new Uint8Array(MAX_COLORS * MAX_PLACES * 4);
  const labData = new Float32Array(MAX_COLORS * MAX_PLACES * 4);
  const put = (tile, p, t) => {
    const ox = t * TILE_W, oy = p * TILE_H;
    for (let y = 0; y < TILE_H; y++) atlasData.set(tile.subarray(y * TILE_W * 4, (y + 1) * TILE_W * 4), ((oy + y) * ATLAS_W + ox) * 4);
  };
  luts.forEach((lut, p) => {
    put(packAtlasTile(lut), p, 0);
    for (let t = 1; t <= Math.ceil(lut.ramps.length / 2); t++) put(packRampTile(lut, t), p, t);
    put(packHomeTile(lut), p, HOME_TILE);
    for (let i = 0; i < INFO_COL; i++) {
      const k = Math.min(i, lut.n - 1), o = (p * MAX_COLORS + i) * 4;
      colData[o] = Math.round(lut.colors[k][0] * 255); colData[o + 1] = Math.round(lut.colors[k][1] * 255); colData[o + 2] = Math.round(lut.colors[k][2] * 255); colData[o + 3] = 255;
      // OKLab of the stored 8-bit color, so the shader compares like with like.
      const L = toOklab([colData[o] / 255, colData[o + 1] / 255, colData[o + 2] / 255]);
      labData[o] = L[0]; labData[o + 1] = L[1]; labData[o + 2] = L[2]; labData[o + 3] = 0;
    }
    const o = (p * MAX_COLORS + INFO_COL) * 4;
    labData[o] = lut.water; labData[o + 1] = lut.ramps.length;
  });
  const atlas = tex2D(gl, { w: ATLAS_W, h: atlasH, format: 'rgba8', data: atlasData, filter: 'nearest', wrap: 'clamp' });
  const colorTex = dataTexture(gl, MAX_COLORS, MAX_PLACES, 'rgba8', colData);
  const labTex = dataTexture(gl, MAX_COLORS, MAX_PLACES, 'rgba32f', labData);
  return {
    atlas, colorTex, labTex, luts,
    count: (p) => (luts[p] ? luts[p].n : 0),
    colors: (p) => (luts[p] ? luts[p].colors.map((c) => c.slice()) : []),
    ramps: (p) => (luts[p] ? luts[p].ramps.map((r) => ({ name: r.name, members: r.members.slice(), water: r.water, tail: r.tail })) : []),
  };
}
