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
// twin holds per-place info: (water ramp, ramp count, violet ramp or 255, 0).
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
  '#21372c', '#2d5837', '#406d48', '#4f8a48',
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
//   No ink tail: every navy is more than 90 deg of hue from green, so dark grass stays #21372c
//   (A-01's dark ground is dark green, not navy). Outlines are ink by their own rule.
// - stone: ruins and night paving share one cool grey run.
// - brick: Emberhold brick and clay run up into lamp amber; lamp heads and the Watch use it.
export const DEFAULT_RAMPS = [
  { name: 'green', colors: ['#21372c', '#2d5837', '#406d48', '#4f8a48', '#86b641', '#9cca43', '#d4e17d'], tail: false },
  { name: 'stone', colors: ['#151c33', '#241c34', '#352f41', '#48464c', '#5d605c', '#979779', '#bdb6a8'] },
  { name: 'ink', colors: ['#0d182c', '#111930', '#192737', '#232e43', '#284157', '#9fb8ff'] },
  { name: 'river', colors: ['#0d182c', '#1f3a5a', '#2f6a8a', '#3d818c', '#5fa8c0', '#a8e0e8', '#e8fbff'], water: true },
  { name: 'brick', colors: ['#5a2e22', '#7a1f24', '#9c4a2f', '#c8703f', '#e8a15a', '#ffb347', '#ffd27a', '#fff1c9'] },
  { name: 'bark', colors: ['#3a2a20', '#6a4a30', '#9c4a2f', '#c8703f', '#e8a15a'] },
  { name: 'lava', colors: ['#5a2e22', '#a8301a', '#ff6a1f', '#ffb02e', '#ffb347', '#fff1c9'] },
  { name: 'violet', colors: ['#241c34', '#3c2a5a', '#6a4a9a', '#b07aff', '#fff0c0'] },
  { name: 'teal', colors: ['#21372c', '#3d818c', '#5ff2e0', '#c8fff4', '#e8fbff'] },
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
// The cell tables of buildPaletteLUT (a function of its own, so the engine optimizes the loop).
function fillCells(N, n, labF, home, mem, memAt, grid) {
  const { G, gridLab, centre, radius } = grid;
  const cellCount = N * N * N;
  // Per cell: squared distances from the centre to the colors that can matter (dist), then the
  // picks read from it. CR-perf R0b 4: typed arrays, no allocation per cell, and the cells go by
  // blocks of 4 x 4 x 4. For a block with centre B and reach R (largest distance from B to a cell
  // centre in it), a color can only be among a cell's 4 nearest, or inside its bound, or a ramp's 2
  // nearest, if its distance to B is at most the same figure at B plus 2 R (triangle inequality).
  // So each cell tests a short list (S0 for the base table, Sf per ramp) instead of all colors, in
  // the same order as before, which keeps ties and the result exactly the same.
  const dist = new Float64Array(n), cand = new Uint8Array(n), dB = new Float64Array(n);
  // Ramp members flat: ramp f is mem[memAt[f] .. memAt[f + 1]); its short list goes to the same
  // place in Sf, with SfN[f] entries (flat typed arrays keep the loops monomorphic).
  const F0 = memAt.length - 1;
  const S0 = new Uint8Array(n), Sf = new Uint8Array(mem.length), SfN = new Int32Array(F0), U = new Uint8Array(n), inU = new Uint8Array(n);
  let s0n = 0, un = 0;

  const cells = new Uint8Array(cellCount * 4), homeCells = new Uint8Array(cellCount);
  const F = F0;
  const famCells = new Uint8Array(F * cellCount * 2);
  const hits = new Int32Array(n), won = new Int32Array(27), wrank = new Int32Array(27), l = new Int32Array(4), base = new Int32Array(4);
  const near = grid.near.fill(-1);               // nearest color per grid point, reused between places
  let overflow = 0;
  const K = 4, NB = N / K;
  for (let blk = 0; blk < NB * NB * NB; blk++) {
    const bx = (blk % NB) * K, by = (((blk / NB) | 0) % NB) * K, bz = ((blk / (NB * NB)) | 0) * K;
    const cb = ((bz + (K >> 1)) * N + by + (K >> 1)) * N + bx + (K >> 1);
    const B0 = centre[cb * 3], B1 = centre[cb * 3 + 1], B2 = centre[cb * 3 + 2];
    let R2 = 0, radMax = 0;
    for (let z = bz; z < bz + K; z++) for (let y = by; y < by + K; y++) for (let x = bx; x < bx + K; x++) {
      const c = (z * N + y) * N + x, a = centre[c * 3] - B0, b = centre[c * 3 + 1] - B1, e = centre[c * 3 + 2] - B2;
      const q = a * a + b * b + e * e;
      if (q > R2) R2 = q;
      if (radius[c] > radMax) radMax = radius[c];
    }
    const R = Math.sqrt(R2) + 1e-9;
    let e0 = Infinity, e1 = Infinity, e2 = Infinity, e3 = Infinity;
    for (let i = 0; i < n; i++) {
      const a = B0 - labF[i * 3], b = B1 - labF[i * 3 + 1], e = B2 - labF[i * 3 + 2];
      const d = Math.sqrt(a * a + b * b + e * e);
      dB[i] = d;
      if (d < e0) { e3 = e2; e2 = e1; e1 = e0; e0 = d; } else if (d < e1) { e3 = e2; e2 = e1; e1 = d; } else if (d < e2) { e3 = e2; e2 = d; } else if (d < e3) e3 = d;
    }
    const t0 = Math.max(e3, e0 + 2 * radMax) + 2 * R + 1e-9;
    s0n = 0; un = 0; inU.fill(0);
    for (let i = 0; i < n; i++) if (dB[i] <= t0) { S0[s0n++] = i; inU[i] = 1; }
    for (let f = 0; f < F0; f++) {
      const m0 = memAt[f], m1 = memAt[f + 1];
      let a1 = Infinity, a2 = Infinity;
      for (let k = m0; k < m1; k++) { const d = dB[mem[k]]; if (d < a1) { a2 = a1; a1 = d; } else if (d < a2) a2 = d; }
      const tf = (a2 === Infinity ? a1 : a2) + 2 * R + 1e-9;
      let sn = m0;
      for (let k = m0; k < m1; k++) { const i = mem[k]; if (dB[i] <= tf) { Sf[sn++] = i; inU[i] = 1; } }
      SfN[f] = sn - m0;
    }
    for (let i = 0; i < n; i++) if (inU[i]) U[un++] = i;
  for (let z = bz; z < bz + K; z++) for (let y = by; y < by + K; y++) for (let x = bx; x < bx + K; x++) {
    const c = (z * N + y) * N + x;
    const r0 = x, g0 = y, b0 = z;
    const c0 = centre[c * 3], c1 = centre[c * 3 + 1], c2 = centre[c * 3 + 2], rad = radius[c];
    for (let k = 0; k < un; k++) {
      const i = U[k], dl = c0 - labF[i * 3], da = c1 - labF[i * 3 + 1], db = c2 - labF[i * 3 + 2];
      dist[i] = dl * dl + da * da + db * db;   // squared here; sqrt only for the few kept
    }
    // The 4 nearest in order (ties keep color order), in locals.
    let d0 = Infinity, d1 = Infinity, d2 = Infinity, d3 = Infinity, i0 = 0, i1 = 0, i2 = 0, i3 = 0;
    for (let k = 0; k < s0n; k++) {
      const i = S0[k], d = dist[i];
      if (d >= d3) continue;
      if (d < d1) {
        d3 = d2; i3 = i2; d2 = d1; i2 = i1;
        if (d < d0) { d1 = d0; i1 = i0; d0 = d; i0 = i; } else { d1 = d; i1 = i; }
      } else if (d < d2) { d3 = d2; i3 = i2; d2 = d; i2 = i; } else { d3 = d; i3 = i; }
    }
    d0 = Math.sqrt(d0); d1 = Math.sqrt(d1); d2 = Math.sqrt(d2); d3 = Math.sqrt(d3);
    const dmin = d0;
    // Base table: the colors that win at the most of the 27 points come first, then the others the
    // bound lets in (closest to the centre first).
    const baseN = n < 4 ? n : 4;
    base[0] = i0; base[1] = i1; base[2] = i2; base[3] = i3;
    const blim = d0 + 2 * rad + 1e-9;
    const count = 1 + (baseN > 1 && d1 <= blim ? 1 : 0) + (baseN > 2 && d2 <= blim ? 1 : 0) + (baseN > 3 && d3 <= blim ? 1 : 0);
    let nc = 0;
    const lim = dmin + 2 * rad + 1e-9;
    const lim2 = lim * lim * (1 + 1e-9);
    if (baseN < 2 || d1 > lim) cand[nc++] = i0;   // the usual case: only the nearest is in the bound
    else for (let k = 0; k < s0n; k++) { const i = S0[k]; if (dist[i] <= lim2 && Math.sqrt(dist[i]) <= lim) cand[nc++] = i; }
    let wn = 0;
    if (nc === 1) { won[wn++] = cand[0]; hits[cand[0]] = 27; } // one candidate: it wins at all 27 points
    else for (let dz = 0; dz < 3; dz++) for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
      // Nearest color at a grid point: the same over any candidate set that holds the global nearest
      // (every cell's set does, by the bound), so a point shared by up to 8 cells is done once.
      const q = ((2 * b0 + dz) * G + 2 * g0 + dy) * G + 2 * r0 + dx;
      let best = near[q];
      if (best < 0) {
        const o = q * 3, P0 = gridLab[o], P1 = gridLab[o + 1], P2 = gridLab[o + 2];
        let bd = Infinity;
        best = 0;
        for (let k = 0; k < nc; k++) {
          const i = cand[k], dl = P0 - labF[i * 3], da = P1 - labF[i * 3 + 1], db = P2 - labF[i * 3 + 2];
          const d = dl * dl + da * da + db * db;
          if (d < bd) { bd = d; best = i; }
        }
        near[q] = best;
      }
      if (!hits[best]) won[wn++] = best;
      hits[best]++;
    }
    // Sort the winners: most hits first, then their rank in the base list (insertion sort, stable).
    if (wn > 1) {
      for (let k = 0; k < wn; k++) { let rk = 99; for (let m = 0; m < baseN; m++) if (base[m] === won[k]) { rk = m; break; } wrank[k] = rk; }
      for (let a = 1; a < wn; a++) {
        const v = won[a], hv = hits[v], rv = wrank[a];
        let b = a - 1;
        while (b >= 0 && (hits[won[b]] < hv || (hits[won[b]] === hv && wrank[b] > rv))) { won[b + 1] = won[b]; wrank[b + 1] = wrank[b]; b--; }
        won[b + 1] = v; wrank[b + 1] = rv;
      }
    }
    let ln = 0;
    for (let k = 0; k < wn && ln < 4; k++) l[ln++] = won[k];
    for (let k = 0; k < baseN && ln < 4; k++) {
      const i = base[k];
      let has = false;
      for (let m = 0; m < ln; m++) if (l[m] === i) has = true;
      if (!has) l[ln++] = i;
    }
    for (let k = 0; k < wn; k++) hits[won[k]] = 0;
    if (Math.max(count, wn) > 4) overflow++;
    const many = count > 1 || wn > 1;
    cells[c * 4] = l[0] | (many ? 128 : 0);
    cells[c * 4 + 1] = l[Math.min(1, ln - 1)];
    cells[c * 4 + 2] = l[Math.min(2, ln - 1)];
    cells[c * 4 + 3] = l[Math.min(3, ln - 1)];
    homeCells[c] = home[l[0]];
    // Ramp tables: the 2 nearest members, flagged when the bound lets in more than one.
    for (let f = 0; f < F; f++) {
      const s0 = memAt[f], s1 = s0 + SfN[f];
      // The 2 nearest (ties keep member order); flagged when the second is within the bound too.
      let i1 = Sf[s0], d1 = dist[i1], i2 = -1, d2 = Infinity;
      for (let k = s0 + 1; k < s1; k++) {
        const i = Sf[k], d = dist[i];
        if (d < d1) { i2 = i1; d2 = d1; i1 = i; d1 = d; } else if (d < d2) { i2 = i; d2 = d; }
      }
      const o = (f * cellCount + c) * 2;
      famCells[o] = i1 | (i2 >= 0 && Math.sqrt(d2) <= Math.sqrt(d1) + 2 * rad + 1e-9 ? 128 : 0); // dist is squared
      famCells[o + 1] = i2 >= 0 ? i2 : i1;
    }
  }
  }
  return { cells, homeCells, famCells, overflow };
}

// Palette-free grid data for buildPaletteLUT, built once per N (CR-perf R0b 4). Same math as
// core/color.js toOklab, with the sRGB to linear step taken from a table of the G grid values.
const gridCache = new Map();
function gridData(N) {
  if (gridCache.has(N)) return gridCache.get(N);
  const G = 2 * N + 1;
  const lin = new Float64Array(G);
  for (let i = 0; i < G; i++) {
    const v = Math.min(1, Math.max(0, (i / 2 - 0.5) / (N - 1)));
    lin[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }
  const gridLab = new Float64Array(G * G * G * 3);
  let o = 0;
  for (let bi = 0; bi < G; bi++) for (let gi = 0; gi < G; gi++) for (let ri = 0; ri < G; ri++, o += 3) {
    const r = lin[ri], g = lin[gi], b = lin[bi];
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    gridLab[o] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
    gridLab[o + 1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    gridLab[o + 2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  }
  const cellCount = N * N * N;
  const centre = new Float64Array(cellCount * 3), radius = new Float64Array(cellCount);
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    const c = (b * N + g) * N + r;
    // A cell's centre is the grid point (2r + 1, 2g + 1, 2b + 1): gv(2i + 1) = i / (N - 1).
    const oc = (((2 * b + 1) * G + 2 * g + 1) * G + 2 * r + 1) * 3;
    centre[c * 3] = gridLab[oc]; centre[c * 3 + 1] = gridLab[oc + 1]; centre[c * 3 + 2] = gridLab[oc + 2];
    const L0 = centre[c * 3], L1 = centre[c * 3 + 1], L2 = centre[c * 3 + 2];
    let r2 = 0;
    for (let dz = 0; dz < 3; dz++) for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
      const o = (((2 * b + dz) * G + 2 * g + dy) * G + 2 * r + dx) * 3;
      const x = gridLab[o] - L0, y = gridLab[o + 1] - L1, z = gridLab[o + 2] - L2, q = x * x + y * y + z * z;
      if (q > r2) r2 = q;
    }
    radius[c] = Math.sqrt(r2);
  }
  const d = { G, gridLab, centre, radius, near: new Int8Array(G * G * G) };
  gridCache.set(N, d);
  return d;
}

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

  // Palette-free grid data (cached): OKLab of the 27 half-step points of every cell, each cell's
  // centre and radius in OKLab (largest distance from the centre to one of its points). A color j
  // can only be nearest somewhere in the cell if dist(centre, j) - dist(centre, nearest) <= 2 * radius
  // (triangle inequality).
  const memAt = new Int32Array(ramps.length + 1);
  ramps.forEach((r, f) => { memAt[f + 1] = memAt[f] + r.members.length; });
  const mem = new Uint8Array(memAt[ramps.length]);
  ramps.forEach((r, f) => mem.set(r.members, memAt[f]));
  const { cells, homeCells, famCells, overflow } = fillCells(N, n, labF, home, mem, memAt, gridData(N));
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

// places: [ ['#hex', ...] | { id, colors: [...], ramps: [...], display?: [...] } ] (index = place id, at most 16).
// -> { atlas, colorTex, labTex, count(place), colors(place), ramps(place), luts }
// The textures are made with the given texture factory (engine/gl tex2D / dataTexture).
export function buildPaletteAtlas(gl, places, { tex2D, dataTexture }) {
  if (!places.length || places.length > MAX_PLACES) throw new Error(`1 to ${MAX_PLACES} place palettes`);
  const luts = places.map(cachedLut);
  // An optional display palette re-inks the slots after quantisation. Lighting
  // and material lookups continue to use the original (paint) colour space.
  const display = places.map((place, i) => {
    if (!place.display) return luts[i].colors;
    if (place.display.length !== luts[i].n) throw new Error('palette output size mismatch');
    return place.display.map(toRgb);
  });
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
      colData[o] = Math.round(display[p][k][0] * 255); colData[o + 1] = Math.round(display[p][k][1] * 255); colData[o + 2] = Math.round(display[p][k][2] * 255); colData[o + 3] = 255;
      // Use the original 8-bit paint for matching, including custom float palettes.
      const L = toOklab(lut.colors[k].map(c => Math.round(c * 255) / 255));
      labData[o] = L[0]; labData[o + 1] = L[1]; labData[o + 2] = L[2]; labData[o + 3] = 0;
    }
    const o = (p * MAX_COLORS + INFO_COL) * 4;
    labData[o] = lut.water; labData[o + 1] = lut.ramps.length;
    // R2b GFX-light: the dusk shadow ramp (composite dusk pick); 255 when the place has no violet ramp.
    const v = lut.ramps.findIndex((r) => r.name === 'violet');
    labData[o + 2] = v < 0 ? 255 : v;
  });
  const atlas = tex2D(gl, { w: ATLAS_W, h: atlasH, format: 'rgba8', data: atlasData, filter: 'nearest', wrap: 'clamp' });
  const colorTex = dataTexture(gl, MAX_COLORS, MAX_PLACES, 'rgba8', colData);
  const labTex = dataTexture(gl, MAX_COLORS, MAX_PLACES, 'rgba32f', labData);
  return {
    atlas, colorTex, labTex, luts,
    count: (p) => (luts[p] ? luts[p].n : 0),
    colors: (p) => (luts[p] ? display[p].map((c) => c.slice()) : []),
    ramps: (p) => (luts[p] ? luts[p].ramps.map((r) => ({ name: r.name, members: r.members.slice(), water: r.water, tail: r.tail })) : []),
  };
}
