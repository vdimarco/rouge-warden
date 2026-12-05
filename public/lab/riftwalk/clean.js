// Cleans a splat world as it loads. A world made from pictures carries mess the pictures never showed: faint haze,
// lone splats floating in the air, long thin streaks where the views ran out, and dark specks on flat walls. The page
// reads every splat once, then hides the mess (opacity 0) and paints each speck the colour of the splats round it.
// A room's screens.json turns it on with "clean": true, or sets any of the numbers in CLEAN below in an object.
// ?clean=0 shows the world as the file has it, for comparing.

export const CLEAN = {
  cell: 0.12,     // the side of a grid cell, in metres of the file, for finding a splat's neighbours (its own cell and the 26 round it)
  faint: 0.03,    // a splat fainter than this is haze
  lonely: 6,      // a small splat with fewer neighbours than this floats in the air ...
  lonelySize: 0.05, // ... when its long side is shorter than this (the far view through a window is big, sparse splats, and stays)
  streak: 14,     // a splat this many times longer than its middle width is a streak ...
  streakLong: 0.08, //   ... when its long side is longer than this
  speck: 0.25,    // a splat this much darker than the splats round it (0 to 1, by lightness) is a speck ...
  speckSize: 0.05, //  ... when its long side is shorter than this
};

const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

// The rule on plain arrays: P centres (x, y, z), S scales, A opacity, C colour (r, g, b, 0 to 1), n splats.
// Returns drop (1 for a splat to hide) and paint (the new colour of each speck, NaN where the colour stays).
export function judge({ P, S, A, C, n }, options = {}) {
  const o = { ...CLEAN, ...options }, inv = 1 / o.cell;
  const drop = new Uint8Array(n), paint = new Float32Array(n * 3).fill(NaN);
  // The grid: each splat's cell, then the splats sorted by cell, with each cell's count and its weighted colour.
  const key = new Map(), cellOf = new Int32Array(n); let cells = 0;
  const kx = [], ky = [], kz = [];
  for (let i = 0; i < n; i++) {
    const x = Math.floor(P[i * 3] * inv), y = Math.floor(P[i * 3 + 1] * inv), z = Math.floor(P[i * 3 + 2] * inv), k = x + ',' + y + ',' + z;
    let c = key.get(k); if (c === undefined) { c = cells++; key.set(k, c); kx.push(x); ky.push(y); kz.push(z); } cellOf[i] = c;
  }
  const count = new Int32Array(cells), sum = new Float64Array(cells * 4);   // r, g, b, weight
  for (let i = 0; i < n; i++) {
    const c = cellOf[i], w = A[i]; count[c]++;
    sum[c * 4] += C[i * 3] * w; sum[c * 4 + 1] += C[i * 3 + 1] * w; sum[c * 4 + 2] += C[i * 3 + 2] * w; sum[c * 4 + 3] += w;
  }
  // Each cell's neighbourhood: the 27 cells round it, added once per cell.
  const near = new Int32Array(cells), nearSum = new Float64Array(cells * 4);
  for (let c = 0; c < cells; c++) {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const d = key.get((kx[c] + dx) + ',' + (ky[c] + dy) + ',' + (kz[c] + dz)); if (d === undefined) continue;
      near[c] += count[d]; for (let j = 0; j < 4; j++) nearSum[c * 4 + j] += sum[d * 4 + j];
    }
  }
  const tally = { faint: 0, lonely: 0, streak: 0, speck: 0 };
  for (let i = 0; i < n; i++) {
    const c = cellOf[i], sx = S[i * 3], sy = S[i * 3 + 1], sz = S[i * 3 + 2];
    const big = Math.max(sx, sy, sz), small = Math.min(sx, sy, sz), mid = sx + sy + sz - big - small;
    if (A[i] < o.faint) { drop[i] = 1; tally.faint++; continue; }
    if (near[c] - 1 < o.lonely && big < o.lonelySize) { drop[i] = 1; tally.lonely++; continue; }
    if (big > o.streakLong && big > o.streak * Math.max(mid, 1e-4)) { drop[i] = 1; tally.streak++; continue; }
    if (big < o.speckSize) {
      // The colour round it, without the splat itself.
      const w = nearSum[c * 4 + 3] - A[i]; if (w <= 0) continue;
      const r = (nearSum[c * 4] - C[i * 3] * A[i]) / w, g = (nearSum[c * 4 + 1] - C[i * 3 + 1] * A[i]) / w, b = (nearSum[c * 4 + 2] - C[i * 3 + 2] * A[i]) / w;
      if (lum(r, g, b) - lum(C[i * 3], C[i * 3 + 1], C[i * 3 + 2]) > o.speck) { paint[i * 3] = r; paint[i * 3 + 1] = g; paint[i * 3 + 2] = b; tally.speck++; }
    }
  }
  return { drop, paint, tally };
}

// Cleans a loaded SplatMesh in place and returns what it changed.
export function cleanMesh(mesh, options = {}) {
  const splats = mesh.packedSplats; if (!splats?.numSplats) return null;
  const n = splats.numSplats, P = new Float32Array(n * 3), S = new Float32Array(n * 3), A = new Float32Array(n), C = new Float32Array(n * 3);
  splats.forEachSplat((i, p, s, q, a, c) => { P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z; S[i * 3] = s.x; S[i * 3 + 1] = s.y; S[i * 3 + 2] = s.z; A[i] = a; C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; });
  const { drop, paint, tally } = judge({ P, S, A, C, n }, options);
  splats.forEachSplat((i, p, s, q, a, c) => {
    if (drop[i]) splats.setSplat(i, p, s, q, 0, c);
    else if (!Number.isNaN(paint[i * 3])) { c.r = paint[i * 3]; c.g = paint[i * 3 + 1]; c.b = paint[i * 3 + 2]; splats.setSplat(i, p, s, q, a, c); }
  });
  // sh: how many bands of colour that changes with the angle to keep (0 to 3). A world made from few pictures guesses
  // those bands badly, and they show as dark smudges that move as the visitor turns; 0 keeps each splat's own colour.
  const sh = options.sh ?? CLEAN.sh; if (sh !== undefined && sh !== null) mesh.maxSh = sh;
  splats.needsUpdate = true; mesh.updateVersion?.();
  return { splats: n, sh: mesh.maxSh, ...tally };
}
