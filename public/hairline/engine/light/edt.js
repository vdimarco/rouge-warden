// Exact Euclidean distance transform and the room SDF. Pure. Runs in node.
// Method: Felzenszwalb and Huttenlocher, "Distance Transforms of Sampled Functions" (2012).
// Two passes of a 1D lower envelope of parabolas. Exact, O(n) per row.

const INF = 1e20;

// 1D pass. f: input costs, d: output, v and z: scratch.
function edt1d(f, n, d, v, z) {
  let k = 0;
  v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s;
    for (;;) {
      const p = v[k];
      s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p);
      if (s <= z[k] && k > 0) k--; else break;
    }
    if (s <= z[k]) { k = 0; v[0] = q; z[0] = -INF; z[1] = INF; continue; }
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const p = v[k];
    d[q] = (q - p) * (q - p) + f[p];
  }
}

// Squared distance from every cell to the nearest cell where mask[i] is 1.
// mask: Uint8Array w*h. Returns Float64Array of squared distances (cells). INF where mask has no 1.
export function edtSquared(mask, w, h) {
  const g = new Float64Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = mask[i] ? 0 : INF;
  const m = Math.max(w, h);
  const f = new Float64Array(m), d = new Float64Array(m);
  const v = new Int32Array(m), z = new Float64Array(m + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x];
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x];
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) g[y * w + x] = d[x];
  }
  return g;
}

// tiles: Uint8Array or array of strings. Solid when value is truthy (Uint8Array) or char in solidChars (strings).
// Returns { w, h, scale, data: Float32Array, wallHeight } where w,h are cells.
// Cell size is `scale` px (default 2). data is signed distance in px from the cell centre to the
// nearest solid edge: positive in air, negative inside solid.
export function buildRoomSDF(tiles, w, h, tileSize = 16, opts = {}) {
  const scale = opts.scale || 2;
  const solidChars = opts.solidChars || '#';
  const per = Math.max(1, Math.round(tileSize / scale)); // cells per tile side
  const cw = w * per, ch = h * per;
  const solid = new Uint8Array(cw * ch);
  const isSolid = (tx, ty) => {
    if (tx < 0 || ty < 0 || tx >= w || ty >= h) return opts.outsideSolid ? 1 : 0;
    if (typeof tiles[0] === 'string') return solidChars.includes(tiles[ty][tx]) ? 1 : 0;
    return tiles[ty * w + tx] ? 1 : 0;
  };
  for (let y = 0; y < ch; y++) {
    const ty = (y / per) | 0;
    for (let x = 0; x < cw; x++) solid[y * cw + x] = isSolid((x / per) | 0, ty);
  }
  const air = new Uint8Array(cw * ch);
  for (let i = 0; i < air.length; i++) air[i] = solid[i] ? 0 : 1;
  const dOut = edtSquared(solid, cw, ch); // to nearest solid cell
  const dIn = edtSquared(air, cw, ch);    // to nearest air cell
  const data = new Float32Array(cw * ch);
  const px = tileSize / per; // px per cell
  for (let i = 0; i < data.length; i++) {
    data[i] = solid[i]
      ? -(Math.sqrt(dIn[i]) - 0.5) * px   // inside: depth to the surface
      : (Math.sqrt(dOut[i]) - 0.5) * px;  // outside: distance to the surface
    if (!isFinite(data[i]) || Math.abs(data[i]) > 1e6) data[i] = (solid[i] ? -1 : 1) * 4096;
  }
  return { w: cw, h: ch, scale: px, data, wallHeight: opts.wallHeight || 1e6 };
}

// Sample the SDF in px at a world point (bilinear). Used by tests and CPU checks.
export function sampleSDF(sdf, x, y) {
  const fx = x / sdf.scale - 0.5, fy = y / sdf.scale - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const at = (cx, cy) => sdf.data[Math.min(sdf.h - 1, Math.max(0, cy)) * sdf.w + Math.min(sdf.w - 1, Math.max(0, cx))];
  const a = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
  const b = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
  return a * (1 - ty) + b * ty;
}
