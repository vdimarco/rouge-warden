// Bitmap fonts defined in code (BIBLE 13, ARCHITECTURE 2.10): 5x7 words, 3x5 numbers (tabular),
// 7x11 titles. Glyphs are rows of '#' (ink) and '.' (empty); a glyph's width is its row length.
// The title font is made from the word font (see titleGlyph): rows stretched [2,1,1,2,2,1,2], stems
// and bars 3 px wide, lone diagonal pixels 2 px, so the letters are heavy with narrow counters
// like the locked title.webp lettering. A few letters are drawn by hand.
// Fonts pack their glyph masks into the batch atlas on first use. Each glyph also gets an outline
// mask (the glyph grown by one pixel in 8 directions) for the 1 px outline pass. The bevel outline
// (title.webp: cream letter, dark inner line, tan ring, dark outer line) is drawn by shifting the
// glyph mask, so it needs no extra atlas space.

const G = (s) => s.trim().split(/\s+/);

export const GLYPHS_5X7 = {
  A: G('.###. #...# #...# ##### #...# #...# #...#'),
  B: G('####. #...# #...# ####. #...# #...# ####.'),
  C: G('.###. #...# #.... #.... #.... #...# .###.'),
  D: G('####. #...# #...# #...# #...# #...# ####.'),
  E: G('##### #.... #.... ####. #.... #.... #####'),
  F: G('##### #.... #.... ####. #.... #.... #....'),
  G: G('.###. #...# #.... #.### #...# #...# .####'),
  H: G('#...# #...# #...# ##### #...# #...# #...#'),
  I: G('.###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.'),
  J: G('..### ...#. ...#. ...#. ...#. #..#. .##..'),
  K: G('#...# #..#. #.#.. ##... #.#.. #..#. #...#'),
  L: G('#.... #.... #.... #.... #.... #.... #####'),
  M: G('#...# ##.## #.#.# #.#.# #...# #...# #...#'),
  N: G('#...# #...# ##..# #.#.# #..## #...# #...#'),
  O: G('.###. #...# #...# #...# #...# #...# .###.'),
  P: G('####. #...# #...# ####. #.... #.... #....'),
  Q: G('.###. #...# #...# #...# #.#.# #..#. .##.#'),
  R: G('####. #...# #...# ####. #.#.. #..#. #...#'),
  S: G('.#### #.... #.... .###. ....# ....# ####.'),
  T: G('##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..'),
  U: G('#...# #...# #...# #...# #...# #...# .###.'),
  V: G('#...# #...# #...# #...# #...# .#.#. ..#..'),
  W: G('#...# #...# #...# #.#.# #.#.# #.#.# .#.#.'),
  X: G('#...# #...# .#.#. ..#.. .#.#. #...# #...#'),
  Y: G('#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..'),
  Z: G('##### ....# ...#. ..#.. .#... #.... #####'),
  0: G('.###. #...# #..## #.#.# ##..# #...# .###.'),
  1: G('..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.'),
  2: G('.###. #...# ....# ...#. ..#.. .#... #####'),
  3: G('##### ...#. ..#.. ...#. ....# #...# .###.'),
  4: G('...#. ..##. .#.#. #..#. ##### ...#. ...#.'),
  5: G('##### #.... ####. ....# ....# #...# .###.'),
  6: G('..##. .#... #.... ####. #...# #...# .###.'),
  7: G('##### ....# ...#. ..#.. .#... .#... .#...'),
  8: G('.###. #...# #...# .###. #...# #...# .###.'),
  9: G('.###. #...# #...# .#### ....# ...#. .##..'),
  ' ': G('... ... ... ... ... ... ...'),
  '.': G('. . . . . . #'),
  ',': G('.. .. .. .. .. .# #.'),
  ':': G('. . # . . # .'),
  ';': G('.. .. .# .. .. .# #.'),
  '!': G('# # # # # . #'),
  '?': G('.###. #...# ....# ...#. ..#.. ..... ..#..'),
  "'": G('# # . . . . .'),
  '"': G('#.# #.# ... ... ... ... ...'),
  '-': G('.... .... .... #### .... .... ....'),
  '+': G('..... ..#.. ..#.. ##### ..#.. ..#.. .....'),
  '=': G('.... .... #### .... #### .... ....'),
  '/': G('....# ...#. ...#. ..#.. .#... .#... #....'),
  '(': G('.# #. #. #. #. #. .#'),
  ')': G('#. .# .# .# .# .# #.'),
  '%': G('##..# ##..# ...#. ..#.. .#... #..## #..##'),
  '#': G('.#.#. .#.#. ##### .#.#. ##### .#.#. .#.#.'),
  '<': G('...# ..#. .#.. #... .#.. ..#. ...#'),
  '>': G('#... .#.. ..#. ...# ..#. .#.. #...'),
  '_': G('..... ..... ..... ..... ..... ..... #####'),
  '*': G('..... #.#.# .###. ##### .###. #.#.# .....'),
};

// 3x5 numbers. Digits are all 3 wide (tabular). Same shapes as the world UI numbers.
export const GLYPHS_3X5 = {
  0: G('### #.# #.# #.# ###'), 1: G('.#. ##. .#. .#. ###'), 2: G('### ..# ### #.. ###'),
  3: G('### ..# .## ..# ###'), 4: G('#.# #.# ### ..# ..#'), 5: G('### #.. ### ..# ###'),
  6: G('### #.. ### #.# ###'), 7: G('### ..# .#. .#. .#.'), 8: G('### #.# ### #.# ###'),
  9: G('### #.# ### ..# ###'),
  ' ': G('.. .. .. .. ..'), '.': G('. . . . #'), ':': G('. # . # .'), '/': G('..# ..# .#. #.. #..'),
  '+': G('... .#. ### .#. ...'), '-': G('... ... ### ... ...'), '%': G('#.# ..# .#. #.. #.#'),
  x: G('... #.# .#. #.# ...'), '!': G('# # # . #'),
};

const TITLE_ROWS = [2, 1, 1, 2, 2, 1, 2];
// 5x7 -> 7x11 heavy. Each ink pixel of row r is copied TITLE_ROWS[r] times down and smeared right:
// 3 px when it touches another ink pixel (stems and bars), 2 px when it stands alone (diagonals).
// 5-wide glyphs become 7 wide with 3 px stems (stem / cap height 0.27; title.webp about 0.29).
export function titleGlyph(rows) {
  const w = rows[0].length, h = rows.length;
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && rows[y][x] === '#';
  const ow = w === 5 ? 7 : w + 1;
  const out = [];
  rows.forEach((r, y) => {
    const line = new Array(ow).fill('.');
    for (let x = 0; x < w; x++) {
      if (!on(x, y)) continue;
      const n = w === 5 && (on(x, y - 1) || on(x, y + 1) || on(x - 1, y) || on(x + 1, y)) ? 3 : 2;
      for (let i = 0; i < n && x + i < ow; i++) line[x + i] = '#';
    }
    for (let n = 0; n < TITLE_ROWS[y]; n++) out.push(line.join(''));
  });
  return out;
}
// Letters whose diagonals or legs merge in the smear are drawn by hand.
const TITLE_HAND = {
  M: G('##...## ###.### ####### ##.#.## ##.#.## ##...## ##...## ##...## ##...## ##...## ##...##'),
  N: G('##...## ###..## ###..## ####.## ##.#.## ##.#.## ##.#### ##..### ##..### ##...## ##...##'),
  W: G('##...## ##...## ##...## ##...## ##...## ##.#.## ##.#.## ####### ####### ###.### ##...##'),
  R: G('######. ######. ###.### ###.### ######. ######. ###.##. ###.##. ###.### ###.### ###.###'),
  K: G('###.### ###.### ###.##. #####.. #####.. ####... #####.. #####.. ###.##. ###.### ###.###'),
  Q: G('.#####. .#####. ###.### ###.### ###.### ###.### ###.### ###.### ###.##. .###.## .###.##'),
  X: G('###.### ###.### ###.### .#####. ..###.. ..###.. .#####. .#####. ###.### ###.### ###.###'),
  0: G('.#####. .#####. ###.### ###.### ###.### ###.### ###.### ###.### ###.### .#####. .#####.'),
};
export const GLYPHS_7X11 = Object.fromEntries(Object.entries(GLYPHS_5X7).map(([k, v]) => [k, TITLE_HAND[k] || titleGlyph(v)]));

// glyphs: { char: rows }. opts: { name, spacing (px between glyphs, default 1), fallback char }
// -> { name, h, glyphs, measure(text) -> { w, h }, draw(batch, text, x, y, color, opts) -> width }
// draw opts: { outline: color (1 px outline), scale: integer }
const NO_OPTS = Object.freeze({}); // default draw options (no object per call)

export function createFont(glyphs, opts = {}) {
  const chars = Object.keys(glyphs);
  const h = glyphs[chars[0]].length;
  for (const c of chars) {
    const g = glyphs[c];
    if (g.length !== h || g.some((r) => r.length !== g[0].length || /[^#.]/.test(r))) throw new Error(`font ${opts.name}: glyph '${c}' is not a clean ${h}-row bitmap`);
  }
  const spacing = opts.spacing ?? 1;
  const hasLower = chars.some((c) => c !== c.toUpperCase());
  const fallback = opts.fallback || (glyphs['?'] ? '?' : ' ');
  const packed = new WeakMap(); // batch -> { char: { u, v, w, ou, ov } }
  const key = (ch) => (glyphs[ch] ? ch : !hasLower && glyphs[ch.toUpperCase()] ? ch.toUpperCase() : glyphs[ch.toLowerCase()] ? ch.toLowerCase() : fallback);

  function pack(batch) {
    let t = packed.get(batch);
    if (t) return t;
    t = {};
    for (const c of chars) {
      const g = glyphs[c], w = g[0].length;
      const m = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = g[y][x] === '#' ? 255 : 0;
      const ow = w + 2, oh = h + 2, o = new Uint8Array(ow * oh);
      for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
        let on = 0;
        for (let dy = -1; dy <= 1 && !on; dy++) for (let dx = -1; dx <= 1; dx++) {
          const gx = x - 1 + dx, gy = y - 1 + dy;
          if (gx >= 0 && gy >= 0 && gx < w && gy < h && m[gy * w + gx]) { on = 255; break; }
        }
        o[y * ow + x] = on;
      }
      const [u, v] = batch.atlas.add(w, h, m);
      const [ou, ov] = batch.atlas.add(ow, oh, o);
      t[c] = { u, v, w, ou, ov };
    }
    packed.set(batch, t);
    return t;
  }

  const font = {
    name: opts.name || 'font', h, glyphs, spacing,
    has: (ch) => key(ch) !== fallback || ch === fallback,
    glyph: (ch) => glyphs[key(ch)],
    // track: extra UI px between glyphs (the bevel needs room for its rings).
    measure(text, scale = 1, track = 0) {
      return { w: font.width(text, scale, track), h: h * scale };
    },
    // Width only (no result object: the UI calls this many times a frame).
    width(text, scale = 1, track = 0) {
      let w = 0;
      const s = typeof text === 'string' ? text : String(text);
      for (let i = 0; i < s.length; i++) w += glyphs[key(s[i])][0].length + (i < s.length - 1 ? spacing : 0);
      return w * scale + Math.max(0, s.length - 1) * track;
    },
    // (x, y) is the top-left of the text box, in UI px. Returns the drawn width.
    // o: { outline: color (1 glyph px ring), bevel: [inner, ring, outer] colors (three 1 UI px
    //   rings, title.webp style; wins over outline), scale, track (extra UI px between glyphs) }
    draw(batch, text, x, y, color, o = NO_OPTS) {
      const t = pack(batch);
      const s = typeof text === 'string' ? text : String(text), k = Math.max(1, o.scale | 0 || 1), tr = o.track | 0;
      x = Math.round(x); y = Math.round(y);
      const step = (g) => (g.w + spacing) * k + tr;
      if (o.bevel) {
        // Ring r (outer first) is the glyph shifted to every offset at Chebyshev distance r; the
        // next ring and the glyph cover the inside. 8r quads per ring.
        for (let r = o.bevel.length; r >= 1; r--) {
          const c = o.bevel[r - 1];
          let cx = x;
          for (let i = 0; i < s.length; i++) {
            const g = t[key(s[i])];
            if (s[i] !== ' ') for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
              if (Math.max(Math.abs(dx), Math.abs(dy)) === r) batch.mask(cx + dx, y + dy, g.w * k, h * k, g.u, g.v, g.w, h, c);
            }
            cx += step(g);
          }
        }
      } else if (o.outline !== undefined && o.outline !== null) {
        let cx = x;
        for (let i = 0; i < s.length; i++) {
          const g = t[key(s[i])];
          if (s[i] !== ' ') batch.mask(cx - k, y - k, (g.w + 2) * k, (h + 2) * k, g.ou, g.ov, g.w + 2, h + 2, o.outline);
          cx += step(g);
        }
      }
      let cx = x;
      for (let i = 0; i < s.length; i++) {
        const g = t[key(s[i])];
        if (s[i] !== ' ') batch.mask(cx, y, g.w * k, h * k, g.u, g.v, g.w, h, color);
        cx += step(g);
      }
      return cx - x - (s.length ? spacing * k + tr : 0);
    },
  };
  return font;
}

export const fontWords = () => createFont(GLYPHS_5X7, { name: '5x7' });
export const fontNumbers = () => createFont(GLYPHS_3X5, { name: '3x5', fallback: ' ' });
export const fontTitle = () => createFont(GLYPHS_7X11, { name: '7x11' });
