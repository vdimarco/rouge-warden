// UI pixel font, 5 px tall. The capitals, digits and marks are the glyphs of descent/font.js, so the HUD and the
// descent read as one font. This table adds the marks a menu needs and the small letters of units (um, nm, kHz,
// eV, mA, cm2, m/s, x). Every glyph is compiled once to runs of lit pixels: drawing text reads typed arrays and
// makes no object.
const G = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001',
  '5': '111100111001111', '6': '111100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001111',
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '1000111011101011000110001', N: '10011101101110011001', O: '010101101101010', P: '110101110100100', Q: '010101101111011', R: '110101110101101',
  S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '1000110001101011010101010', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111',
  u: '000101101101111', m: '0000011110101011010110101', n: '000110101101101',
  k: '100100101110101', e: '000011101110011', c: '000000011100011', s: '000011110011110', z: '000111010100111', x: '000000101010101',
  '.': '000000000000010', ',': '000000000010100', ':': '000010000010000', '-': '000000111000000', '/': '001001010100100',
  '>': '100010001010100', '<': '001010100010001', '=': '000111000111000', '+': '000010111010000', '(': '010100100100010', ')': '010001001001010',
  ' ': '000000000000000', '%': '101001010100101',
  '?': '110001010000010', '!': '010010010000010', "'": '010010000000000', '"': '101101000000000', '[': '110100100100110', ']': '011001001001011',
  '*': '000101010101000', '_': '000000000000111', ';': '000010000010100', '^': '010101000000000', '&': '010101010101011',
  '#': '0101011111010101111101010',
};

export const GLYPH_H = 5;
// Small letters that stay small. Every other small letter is drawn as its capital.
export const SMALL = 'umnkecszx';

// code point -> { w, n, runs: Uint8Array [row, col, len, ...] }
const TABLE = new Array(128).fill(null);
function compile(bits) {
  const w = bits.length / GLYPH_H, runs = [];
  for (let r = 0; r < GLYPH_H; r++) {
    let c = 0;
    while (c < w) {
      if (bits[r * w + c] === '1') { let e = c; while (e < w && bits[r * w + e] === '1') e++; runs.push(r, c, e - c); c = e; } else c++;
    }
  }
  return { w, n: runs.length / 3, runs: Uint8Array.from(runs) };
}
for (const ch of Object.keys(G)) TABLE[ch.charCodeAt(0)] = compile(G[ch]);
for (let c = 97; c <= 122; c++) if (!TABLE[c]) TABLE[c] = TABLE[c - 32];      // a..z without an own glyph: the capital
const BLANK = TABLE[32];

// The glyph of a char code. An unknown char is a blank.
export const glyphOf = (code) => (code < 128 && TABLE[code]) || BLANK;
export const hasGlyph = (ch) => ch.charCodeAt(0) < 128 && !!TABLE[ch.charCodeAt(0)];

// Width in px at scale sc: the glyphs, plus 1 px between glyphs.
export function textWidth(str, sc = 1) {
  let w = 0;
  for (let i = 0; i < str.length; i++) w += glyphOf(str.charCodeAt(i)).w + 1;
  return (w > 0 ? w - 1 : 0) * sc;
}

// Width in px of a whole number, with no string made.
export function intWidth(v, sc = 1) {
  v = Math.max(0, Math.floor(v));
  let w = 0;
  do { w += 4; v = Math.floor(v / 10); } while (v > 0);
  return (w - 1) * sc;
}

// Words that keep their small letters (units). Every other word goes to capitals.
const UNITS = new Set(['um', 'nm', 'mm', 'cm', 'cm2', 'nm3', 'eV', 'kHz', 'mA', 'm/s', 'mm/s', 'us', 'x', 'um2', 'mm2', 'W/cm2', 'nm/px', 'px']);
// Text for the font: capitals, with units left as they are. Call it when data is built, not per frame.
export function caps(str) {
  return String(str).split(' ').map((w) => {
    const m = /^([(\[]?)(.*?)([.,;:)\]]*)$/.exec(w);
    return UNITS.has(m[2]) ? w : w.toUpperCase();
  }).join(' ');
}

// Break text into lines no wider than maxW px at scale sc. Returns an array of strings. Call it when data is built.
export function wrapText(str, maxW, sc = 1) {
  const lines = [];
  for (const para of String(str).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (line && textWidth(next, sc) > maxW) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}
