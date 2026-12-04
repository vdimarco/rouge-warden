// Tiny pixel font, 5 px tall. Most glyphs are 3 px wide. M, W and m are 5 wide and N is 4 wide, so that W does not
// read as H and N does not read as a small n. Text becomes rbox shapes (one per run of lit pixels). No images.
const G = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001',
  '5': '111100111001111', '6': '111100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001111',
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '1000111011101011000110001', N: '10011101101110011001', O: '010101101101010', P: '110101110100100', Q: '010101101111011', R: '110101110101101',
  S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '1000110001101011010101010', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111',
  u: '000101101101111', m: '0000011110101011010110101', n: '000110101101101',
  '.': '000000000000010', ',': '000000000010100', ':': '000010000010000', '-': '000000111000000', '/': '001001010100100',
  '>': '100010001010100', '<': '001010100010001', '=': '000111000111000', '+': '000010111010000', '(': '010100100100010', ')': '010001001001010',
  ' ': '000000000000000', '%': '101001010100101',
  '!': '010010010000010', '?': '110001010000010', "'": '010010000000000',
};

export const GLYPH_W = 3, GLYPH_H = 5;
const glyph = (ch) => G[ch] ?? G[ch.toUpperCase()] ?? G[' '];
const widthOf = (g) => g.length / GLYPH_H;
// Width in px: each glyph, plus 1 px between glyphs.
export function textWidth(str, sc = 1) {
  let w = 0;
  for (let i = 0; i < str.length; i++) w += widthOf(glyph(str[i])) + 1;
  return Math.max(0, w - 1) * sc;
}

// Make shapes for a string at (x, y) top-left. color is a hex. Returns an array of rbox records.
export function textShapes(str, x, y, color, sc = 1) {
  const out = [];
  let gx = x;
  for (let ci = 0; ci < str.length; ci++) {
    const g = glyph(str[ci]);
    const gw = widthOf(g);
    for (let r = 0; r < GLYPH_H; r++) {
      let c = 0;
      while (c < gw) {
        if (g[r * gw + c] === '1') {
          let e = c; while (e < gw && g[r * gw + e] === '1') e++;
          const w = (e - c) * sc;
          out.push({ type: 'rbox', x: gx + c * sc + w / 2, y: y + r * sc + sc / 2, w, h: sc, r: 0, rot: 0, palette: color, ramp: [color, color, color],
            normalMode: 'flat', bevel: 0, emissive: null, z: 0, mask: 'none' });
          c = e;
        } else c++;
      }
    }
    gx += (gw + 1) * sc;
  }
  return out;
}

// The same, into `out` with records from an arena (project.js Arena). Makes no array.
export function textInto(arena, out, str, x, y, color, sc = 1) {
  let gx = x;
  for (let ci = 0; ci < str.length; ci++) {
    const g = glyph(str[ci]);
    const gw = widthOf(g);
    for (let r = 0; r < GLYPH_H; r++) {
      let c = 0;
      while (c < gw) {
        if (g[r * gw + c] === '1') {
          let e = c; while (e < gw && g[r * gw + e] === '1') e++;
          out.push(arena.rect(gx + c * sc, y + r * sc, (e - c) * sc, sc, color));
          c = e;
        } else c++;
      }
    }
    gx += (gw + 1) * sc;
  }
}
