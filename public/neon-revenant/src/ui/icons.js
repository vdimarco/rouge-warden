// ui/icons.js: HUD icons, painted by code into the font atlas. Lane O.
//
// Nothing here is a stored sprite: small icons are character maps in this file, the portrait and
// the saber are drawn by arithmetic. paintIcons() fills the icon part of the atlas once and
// returns the rectangle table: 4 numbers per icon id (x, y, w, h in atlas texels).

export const ICON = Object.freeze({
  PORTRAIT0: 0, PORTRAIT1: 1, PORTRAIT2: 2, PORTRAIT3: 3,
  MEDKIT: 4, GRENADE: 5, CANISTER: 6, BOLT: 7, GEAR: 8, BIT: 9, SWAP: 10, SABER: 11, BLASTER: 12, SKULL: 13,
});
export const ICON_COUNT = 14;
export const PORTRAIT_SIZE = 26;
export const PORTRAIT_FRAMES = 4;

/** Colours of the character maps. The reference key palette (docs/REFERENCE_ANALYSIS.md). */
const C = {
  k: 0x10151f, K: 0x05070d, s: 0x8a97a8, S: 0xcfd8e3, w: 0xcfd8e3, W: 0xf4f7fa,
  r: 0xff3340, R: 0x9a1c2a, o: 0xff7a1a, O: 0xb8480c, y: 0xffd75a, Y: 0xfff3d0,
  g: 0x2e7d4f, G: 0x3dff8a, c: 0x1f8fa0, C: 0x35d6e8, m: 0xff3fd0, p: 0x7a3cff, b: 0x2a8cff,
};

const MAPS = {
  [ICON.MEDKIT]: [
    '............',
    '....ssss....',
    '...s....s...',
    '.kkkkkkkkkk.',
    '.kWWWrrWWWk.',
    '.kWWWrrWWWk.',
    '.kWrrrrrrWk.',
    '.kWrrrrrrWk.',
    '.kwwwrrwwwk.',
    '.kwwwrrwwwk.',
    '.kkkkkkkkkk.',
    '............'],
  [ICON.GRENADE]: [
    '............',
    '.....SS.sss.',
    '....kSSk..s.',
    '....kkkk..s.',
    '...kkkkkk.s.',
    '..kgGGgggk..',
    '..kgGgggGk..',
    '..kkkkkkkk..',
    '..kgGgggGk..',
    '..kgggggGk..',
    '...kkkkkk...',
    '............'],
  [ICON.CANISTER]: [
    '............',
    '....SSSS....',
    '....kssk....',
    '...kkkkkk...',
    '...kCCcck...',
    '...kCcccK...',
    '...kooooK...',
    '...kyyooK...',
    '...kCcccK...',
    '...kccccK...',
    '...kkkkkK...',
    '............'],
  [ICON.BOLT]: [
    '....yy.',
    '...yy..',
    '..yy...',
    '.yyyyy.',
    '...yy..',
    '..yy...',
    '.yy....',
    '.y.....',
    '.......'],
  [ICON.GEAR]: [
    '....C....',
    '.C.CCC.C.',
    '..CCCCC..',
    '.CC...CC.',
    'CCC...CCC',
    '.CC...CC.',
    '..CCCCC..',
    '.C.CCC.C.',
    '....C....'],
  [ICON.BIT]: [
    '.ooooo.',
    'oyyyyyo',
    'oyYooyo',
    'oyoyoyo',
    'oyooyyo',
    'oyyyyyo',
    '.ooooo.'],
  [ICON.SWAP]: [
    '..S....',
    '.SSSSSS',
    '..S....',
    '....S..',
    'SSSSSS.',
    '....S..',
    '.......'],
  [ICON.BLASTER]: [
    '................',
    '................',
    '................',
    '..........k...r.',
    '.kkkkkkkkkkkkkk.',
    '.ksSSSSSSSSsCsk.',
    '.kssssssssssssk.',
    '.kkksskkkkkkkkk.',
    '..kssk.kck......',
    '..kssk.kk.......',
    '.kssk...........',
    '.kssk...........',
    '.kssk...........',
    '.kkkk...........',
    '................',
    '................'],
  [ICON.SKULL]: [
    '..kkkkkkk..',
    '.kWWWWWWwk.',
    'kWWWWWWWwwk',
    'kWWWWWWWwwk',
    'kWkkWWkkwwk',
    'kWkkWWkkwwk',
    'kWWWWkWwwwk',
    '.kWWkWkwwk.',
    '..kWWWwwk..',
    '..kWkWkwk..',
    '..kkkkkkk..'],
};

function hash2(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/**
 * The flaming skull portrait, 26 x 26, one of PORTRAIT_FRAMES flame frames.
 * @param {(x:number, y:number, rgb:number) => void} put
 */
export function paintPortrait(put, ox, oy, frame) {
  const N = PORTRAIT_SIZE, cx = N / 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) put(ox + x, oy + y, y < 15 ? 0x0c111c : 0x0a0d16);
  // Flame: a teardrop of thresholded noise, wide at the skull and thin at the tip.
  const FH = 17;
  for (let y = 0; y < FH; y++) {
    const t = y / (FH - 1);
    const sway = Math.sin(frame * 1.571 + y * 0.55) * 1.3 * (1 - t);
    const hw = 1.6 + 6.6 * Math.pow(t, 0.8);
    for (let x = 0; x < N; x++) {
      const dx = Math.abs(x + 0.5 - cx - sway) / hw;
      if (dx >= 1) continue;
      const n = vnoise(x * 0.5 + frame * 7.3, y * 0.42 + frame * 1.9);
      const v = (0.42 + 0.95 * n) * (1 - dx * dx) * (0.3 + 0.7 * t);
      if (v > 0.66) put(ox + x, oy + y, 0xfff3d0);
      else if (v > 0.47) put(ox + x, oy + y, 0xffd75a);
      else if (v > 0.26) put(ox + x, oy + y, 0xff7a1a);
      else if (v > 0.16) put(ox + x, oy + y, 0x9a3210);
    }
  }
  // Skull mask: cranium ellipse and a narrower jaw.
  const mask = new Uint8Array(N * N);
  const sx = cx, sy = 16, rx = 6.6, ry = 6.2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const px = x + 0.5 - sx, py = y + 0.5 - sy;
    const cran = (px * px) / (rx * rx) + (py * py) / (ry * ry) < 1 && y <= 21;
    const jaw = y >= 20 && y <= 24 && Math.abs(px) < 4.6 - (y - 20) * 0.25;
    if (cran || jaw) mask[y * N + x] = 1;
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? 0 : mask[y * N + x]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!at(x, y)) {
      if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) put(ox + x, oy + y, 0x1a0b10);
      continue;
    }
    const px = x + 0.5 - sx, py = y + 0.5 - sy;
    const side = px * 0.62 + py * 0.45;
    let col = side > 2.6 ? 0x9c8f7a : side < -3.4 ? 0xf6efdc : 0xd9cfb4;
    if (y <= 11 && side < 0.5) col = 0xffe9b0;                 // flame light on the crown
    // visor: dark housing with a cyan strip
    if (y >= 14 && y <= 18 && Math.abs(px) < 6.2) col = 0x101822;
    if (y >= 15 && y <= 17 && Math.abs(px) < 5.2) col = y === 15 ? 0x9af0ff : y === 16 ? 0x35d6e8 : 0x1f8fa0;
    if (y === 15 && px > 1.5) col = 0x35d6e8;
    // nose
    if ((y === 19 && Math.abs(px) < 1) || (y === 20 && Math.abs(px) < 1.6)) col = 0x2a1a1c;
    // teeth
    if (y === 22 && Math.abs(px) < 4) col = 0x3a2a24;
    if (y >= 23 && y <= 24 && Math.abs(px) < 3.6) col = (x & 1) ? 0x3a2a24 : 0xe8e0c8;
    put(ox + x, oy + y, col);
  }
}

function line(put, x0, y0, x1, y1, rgb) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) put(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), rgb);
}

function paintSaber(put, ox, oy) {
  // glow edge, then the hot core, then hilt and guard
  line(put, ox + 5, oy + 11, ox + 14, oy + 2, 0xff7a1a);
  line(put, ox + 4, oy + 10, ox + 13, oy + 1, 0xff7a1a);
  line(put, ox + 6, oy + 11, ox + 15, oy + 2, 0xb8480c);
  line(put, ox + 5, oy + 10, ox + 14, oy + 1, 0xfff3d0);
  line(put, ox + 1, oy + 14, ox + 4, oy + 11, 0x8a97a8);
  line(put, ox + 2, oy + 14, ox + 4, oy + 12, 0x10151f);
  put(ox + 3, oy + 10, 0xcfd8e3); put(ox + 2, oy + 9, 0xcfd8e3);
  put(ox + 5, oy + 12, 0xcfd8e3); put(ox + 6, oy + 13, 0xcfd8e3);
}

/**
 * Paint every icon into an RGBA atlas, starting at row `y0`.
 * @param {Uint8Array} bytes RGBA, `atlasW` wide
 * @returns {Uint16Array} ICON_COUNT * 4: x, y, w, h
 */
export function paintIcons(bytes, atlasW, y0) {
  const table = new Uint16Array(ICON_COUNT * 4);
  const put = (x, y, rgb) => {
    const o = (y * atlasW + x) * 4;
    bytes[o] = rgb >> 16; bytes[o + 1] = (rgb >> 8) & 255; bytes[o + 2] = rgb & 255; bytes[o + 3] = 255;
  };
  const set = (id, x, y, w, h) => { table[id * 4] = x; table[id * 4 + 1] = y; table[id * 4 + 2] = w; table[id * 4 + 3] = h; };
  for (let f = 0; f < PORTRAIT_FRAMES; f++) {
    set(ICON.PORTRAIT0 + f, f * (PORTRAIT_SIZE + 2), y0, PORTRAIT_SIZE, PORTRAIT_SIZE);
    paintPortrait(put, f * (PORTRAIT_SIZE + 2), y0, f);
  }
  let x = 0;
  const y1 = y0 + PORTRAIT_SIZE + 2;
  for (const key of Object.keys(MAPS)) {
    const id = Number(key), rows = MAPS[id];
    const w = rows[0].length, h = rows.length;
    for (let r = 0; r < h; r++) {
      if (rows[r].length !== w) throw new Error(`icons: icon ${id} row ${r} is not ${w} wide`);
      for (let c = 0; c < w; c++) {
        const ch = rows[r][c];
        if (ch === '.') continue;
        if (C[ch] === undefined) throw new Error(`icons: icon ${id} uses unknown colour '${ch}'`);
        put(x + c, y1 + r, C[ch]);
      }
    }
    set(id, x, y1, w, h);
    x += w + 2;
  }
  set(ICON.SABER, x, y1, 16, 16);
  paintSaber(put, x, y1);
  return table;
}
