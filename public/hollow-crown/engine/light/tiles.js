// Tiled light lists on the CPU (Forward+ style: Harada, McKee, Yang, "Forward+", Eurographics 2012).
// Each 16 x 16 pixel tile keeps two lists (two "height bins", R0b CR-perf 5):
//   list 0, sphere: every light whose sphere of `radius` touches the tile. Used by walls, units and
//     floors outside FLOOR_MIN..FLOOR_MAX. On the low-res screen (orthographic camera) a sphere is a circle.
//   list 1, low floor: lights that reach a floor (normal up) between FLOOR_MIN and FLOOR_MAX. A floor ignores
//     the first POOL_DROP tiles of height between light and floor (lightpass.js), so the reach is a
//     ground disc of `radius`, for floor heights FLOOR_MIN to FLOOR_MAX. On screen that is the disc's ellipse
//     swept along a short vertical segment, much smaller than the old circle swept by +-POOL_DROP.
// Both are tested exactly against the tile rectangle. Each list keeps at most 32 lights, brightest first.
// Pure: runs in node. The GPU upload lives in lightpass.js.
//
// Light data (Float32Array, 8 floats = 2 RGBA32F texels per light):
//   texel 0: x, y, z, radius      texel 1: r * intensity, g * intensity, b * intensity, steps
// Tile data (Uint16Array): TILE_ROW = 36 values per list, 2 lists per tile, one RGBA16UI texture row of
// 9 texels per list: count, then light slots, then padding. List row = tile * 2 + list.
// Tile index = ty * tilesX + tx with ty counted from the bottom row (matches gl_FragCoord).
export const TILE_PX = 16;
// Floor pools ignore the first POOL_DROP tiles of height between light and floor (lightpass.js), so a
// lamp 1.5 tiles up still puts its brightest ring on the ground right under it.
export const POOL_DROP = 1.6;
// Floors with FLOOR_MIN <= y <= FLOOR_MAX use the low-floor list (lane, grass, paving, banks, low decks).
export const FLOOR_MIN = -1.0, FLOOR_MAX = 1.0;
// Floor pools end at POOL_FIT of a light's radius: the stepped rings take the inner part, so pools
// cover less ground (R0b CR-style 7: they covered 27% of the frame) and floor lists get shorter.
export const POOL_FIT = 0.8;
export const TILE_CAP = 32;
// One list row: count, then up to 32 slots, padded to 36 so it uploads as 9 RGBA16UI texels
// (the light pass reads 4 slots per fetch).
export const TILE_ROW = 36;
const ROW = TILE_ROW;

// Screen reach of a light for one list: an ellipse (half axes rx, ry) around a center that may slide
// along a box of half size (hx, hy). A point is reached when its gap to the box, in ellipse units, is
// under 1. Shared with the tests.
export function lightReach(m, l, lowW, lowH, list, out) {
  const W2 = lowW * 0.5, H2 = lowH * 0.5;
  if (list === 0) {
    out.cx = ((m[0] * l.x + m[4] * l.y + m[8] * l.z + m[12]) * 0.5 + 0.5) * lowW;
    out.cy = ((m[1] * l.x + m[5] * l.y + m[9] * l.z + m[13]) * 0.5 + 0.5) * lowH;
    out.rx = l.radius * Math.hypot(m[0], m[4], m[8]) * W2;
    out.ry = l.radius * Math.hypot(m[1], m[5], m[9]) * H2;
    out.hx = 0; out.hy = 0;
    return true;
  }
  // Floor heights the light reaches: |ly - h| < drop + radius, within FLOOR_MIN..FLOOR_MAX.
  const rf = l.radius * POOL_FIT;
  const h0 = Math.max(FLOOR_MIN, l.y - POOL_DROP - rf), h1 = Math.min(FLOOR_MAX, l.y + POOL_DROP + rf);
  if (h0 > h1) return false;
  const hm = (h0 + h1) * 0.5, hh = (h1 - h0) * 0.5;
  out.cx = ((m[0] * l.x + m[4] * hm + m[8] * l.z + m[12]) * 0.5 + 0.5) * lowW;
  out.cy = ((m[1] * l.x + m[5] * hm + m[9] * l.z + m[13]) * 0.5 + 0.5) * lowH;
  // A disc in the xz plane: exact ellipse when screen x takes only world x and screen y only world z
  // (camera without yaw). Otherwise its bounding box (still safe).
  const ex = rf * Math.hypot(m[0], m[8]) * W2, ey = rf * Math.hypot(m[1], m[9]) * H2;
  const aligned = Math.abs(m[8]) < 1e-6 * Math.abs(m[0]) && Math.abs(m[1]) < 1e-6 * Math.abs(m[9]);
  out.rx = ex; out.ry = ey;
  out.hx = Math.abs(m[4]) * hh * W2; out.hy = Math.abs(m[5]) * hh * H2;
  if (!aligned) { out.hx += ex * 0.5; out.hy += ey * 0.5; out.rx = ex * 0.75; out.ry = ey * 0.75; out.box = true; }
  else out.box = false;
  return true;
}

export function createTileBuilder(maxLights = 256) {
  const lightData = new Float32Array(maxLights * 8);
  const intensity = new Float32Array(maxLights);
  // Candidate order (on-screen lights sorted by brightness) without allocation.
  let cand = new Int32Array(1024), candK = new Float32Array(1024);
  let tileData = new Uint16Array(0);
  const res = { lightData, tileData, intensity, count: 0, maxPerTile: 0, tilesX: 0, tilesY: 0, culled: 0 };

  // lights: [{ x, y, z, color, intensity, radius, steps }] (intensity already includes flicker)
  // camera: { viewProj } (column-major Float32Array). lowW, lowH: low-res size in pixels.
  function build(lights, camera, lowW, lowH) {
    const m = camera.viewProj;
    const tx = Math.ceil(lowW / TILE_PX), ty = Math.ceil(lowH / TILE_PX);
    if (tileData.length !== tx * ty * ROW * 2) { tileData = new Uint16Array(tx * ty * ROW * 2); res.tileData = tileData; }
    else tileData.fill(0);
    res.tilesX = tx; res.tilesY = ty;

    // 1. On-screen candidates.
    if (cand.length < lights.length) { cand = new Int32Array(lights.length * 2); candK = new Float32Array(lights.length * 2); }
    let nc = 0;
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      const k = l.intensity === undefined ? 1 : l.intensity;
      if (!(k > 0) || !(l.radius > 0)) continue;
      // On screen when its sphere is (the floor reach lies inside the sphere's screen circle swept
      // by the drop, so test that circle).
      lightReach(m, l, lowW, lowH, 0, R);
      const hy = Math.abs(m[5]) * POOL_DROP * lowH * 0.5, hx = Math.abs(m[4]) * POOL_DROP * lowW * 0.5;
      if (R.cx + R.rx + hx <= 0 || R.cx - R.rx - hx >= lowW || R.cy + R.ry + hy <= 0 || R.cy - R.ry - hy >= lowH) continue;
      // Insert sorted by brightness (descending); ties keep input order.
      let j = nc++;
      while (j > 0 && candK[j - 1] < k) { cand[j] = cand[j - 1]; candK[j] = candK[j - 1]; j--; }
      cand[j] = i; candK[j] = k;
    }
    const count = Math.min(nc, maxLights);
    res.culled = lights.length - count;

    // 2. Pack light data and fill tiles. Lights arrive brightest first, so a full tile is never beaten.
    let maxPer = 0;
    for (let s = 0; s < count; s++) {
      const l = lights[cand[s]], k = candK[s];
      const o = s * 8, c = l.color || ONE;
      lightData[o] = l.x; lightData[o + 1] = l.y; lightData[o + 2] = l.z; lightData[o + 3] = l.radius;
      lightData[o + 4] = c[0] * k; lightData[o + 5] = c[1] * k; lightData[o + 6] = c[2] * k; lightData[o + 7] = l.steps || 4;
      intensity[s] = k;
      for (let list = 0; list < 2; list++) {
        if (!lightReach(m, l, lowW, lowH, list, R)) continue;
        const { cx, cy, rx, ry, hx, hy } = R;
        const x0 = Math.max(0, Math.floor((cx - rx - hx) / TILE_PX)), x1 = Math.min(tx - 1, Math.floor((cx + rx + hx) / TILE_PX));
        const y0 = Math.max(0, Math.floor((cy - ry - hy) / TILE_PX)), y1 = Math.min(ty - 1, Math.floor((cy + ry + hy) / TILE_PX));
        for (let yy = y0; yy <= y1; yy++) {
          // Gap between the tile row and the center's span, in ellipse units.
          const by = yy * TILE_PX, gy = Math.max(0, by - (cy + hy), (cy - hy) - (by + TILE_PX));
          const dy = gy / ry, dy2 = dy * dy;
          if (dy2 >= 1) continue;
          for (let xx = x0; xx <= x1; xx++) {
            const bx = xx * TILE_PX, gx = Math.max(0, bx - (cx + hx), (cx - hx) - (bx + TILE_PX));
            const dx = gx / rx;
            if (dx * dx + dy2 >= 1) continue;
            const base = ((yy * tx + xx) * 2 + list) * ROW;
            const n = tileData[base];
            if (n >= TILE_CAP) continue; // brightest first: the list is already full of brighter lights
            tileData[base + 1 + n] = s;
            tileData[base] = n + 1;
            if (n + 1 > maxPer) maxPer = n + 1;
          }
        }
      }
    }
    res.count = count;
    res.maxPerTile = maxPer;
    return res;
  }

  return { build, maxLights, result: res };
}

const ONE = [1, 1, 1];
const R = { cx: 0, cy: 0, rx: 0, ry: 0, hx: 0, hy: 0, box: false };

// One-off build (allocates a builder). The engine keeps one builder instead.
export function buildTiles(lights, camera, lowW, lowH, maxLights = 256) {
  return createTileBuilder(maxLights).build(lights, camera, lowW, lowH);
}

