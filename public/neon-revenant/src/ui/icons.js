// ui/icons.js: HUD icons, painted by code into the font atlas. Lane O.
//
// Nothing here is a stored file: icons and the portrait are character maps in this file, the
// saber is drawn by arithmetic. paintIcons() fills the icon part of the atlas once and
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

/** Colours of the portrait map: flame 1 (edge) .. 5 (core), skull face, red armour, cyan eyes. */
const P = {
  '1': 0xb02a0c, '2': 0xf0560e, '3': 0xff8a1a, '4': 0xffc232, '5': 0xfff0a0,
  k: 0x08060a, D: 0x221e2a, d: 0x3a3442, g: 0x6a6470, G: 0xb4aab0,
  R: 0xc42a30, r: 0x8c1a28, m: 0x560f20, H: 0xff5a42, C: 0x35e6f8, c: 0xd8feff, t: 0x1a8aa8,
};
/** The flaming skull, facing right: red-armoured helmet over a dark skull, flame swept up and back. */
const SKULL_ART = [
  '..........1...............',
  '...1......11......1.......',
  '......1...121....11.......',
  '.....11...1231..121.......',
  '..1..121..12321.1231......',
  '.....12321.234212342......',
  '...1..1343234543234441....',
  '..12..1344345554344431....',
  '...12234545555555455421...',
  '..123345555kkkkkkkk5432...',
  '.1.12455kkkRHHHHRRRkk41...',
  '..12345kRRHHHRRRRRRRRk1...',
  '...1245kRRRRRRRRRrrrrrk...',
  '..12345kmrrkkkkkkkkkkkk...',
  '.1.1244kmHRkcCCkDDkcCCk...',
  '....123kmRrkttCkDDkttCk...',
  '.....12kmrrDkkkDddDkkkk...',
  '......1kmrDDDDDDkkDDddk...',
  '.......kkmDDddDDDDDDDk....',
  '........kkDkGkGkGkGkk.....',
  '.....kk..kkdgkgkgkgk......',
  '...kkRRkk.kkkkkkkkk.......',
  '..kRHHRRRkkmmmmkkkkk......',
  '.kRHRRRRRRRrkkkrRHHRkk....',
  'kRRRRrrrRRRRrrrRRRRRRRk...',
  'mrrrrrmmrrrrrrrrrrrrrmk...',
];
/** Loose sparks per flame frame, as x, y pairs. */
const SPARKS = [[2, 3, 21, 2, 1, 12], [4, 1, 19, 0, 0, 9], [1, 5, 23, 5, 3, 0], [6, 0, 16, 1, 0, 15]];

/**
 * The flaming skull portrait, 26 x 26, one of PORTRAIT_FRAMES flame frames. The skull is still;
 * the flame tongues sway a texel and shimmer between neighbouring heat colours.
 * @param {(x:number, y:number, rgb:number) => void} put
 */
export function paintPortrait(put, ox, oy, frame) {
  const N = PORTRAIT_SIZE;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) put(ox + x, oy + y, y < 17 ? 0x0c111c : 0x0a0d16);
  for (let y = 0; y < N; y++) {
    const sway = y < 8 ? Math.round(Math.sin(frame * Math.PI / 2 + y * 0.8)) : 0;
    for (let x = 0; x < N; x++) {
      let ch = SKULL_ART[y][x];
      if (ch === '.') continue;
      if (ch >= '2' && ch <= '4' && ((x * 7 + y * 13 + frame * 5) % 11) === 0) ch = String(+ch + 1);
      const tx = x + sway;
      if (tx >= 0 && tx < N) put(ox + tx, oy + y, P[ch]);
    }
  }
  const sp = SPARKS[frame % SPARKS.length];
  for (let i = 0; i < sp.length; i += 2) put(ox + sp[i], oy + sp[i + 1], i === 0 ? 0xff8a1a : 0xb02a0c);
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
