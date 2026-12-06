// Pixel art for the UI drawn from code (package G5): ability, trait and item icons, hero heads for
// portraits, and the two faction sigils. Every color is a color of the shared palette
// (render/palette.js DEFAULT_PALETTE) or a reserved UI slot (ui/frames.js UI_RESERVED), so the UI adds
// no color to the frame (BIBLE 10, 48-color rule).
// Icons are 8 x 8 shapes doubled to 16 x 16, with an ink outline grown around the shape.
// Until the integrator renders real 3D item models (icons.js addRecipe), these stand in.
import { createIconAtlas } from '../../engine/ui/index.js';

export const ICON = 16; // icon size in the atlas (UI px)

// Named palette colors (all in DEFAULT_PALETTE).
export const P = {
  ink: '#0b0e24', navy: '#0d182c', night: '#111930', panel: '#192737', mid: '#232e43', slate: '#284157',
  plum: '#352f41', grey: '#48464c', stone: '#5d605c', tan: '#979779', bone: '#bdb6a8', pave: '#241c34',
  moss0: '#20342a', moss1: '#2d5837', moss2: '#406d48', moss3: '#4f8a48', grass: '#86b641', lime: '#d4e17d',
  water0: '#1f3a5a', water1: '#2f6a8a', water2: '#3d818c', water3: '#5fa8c0', ice: '#a8e0e8', foam: '#e8fbff',
  clay0: '#5a2e22', clay1: '#9c4a2f', clay2: '#c8703f', amber: '#e8a15a', crimson: '#7a1f24', orange: '#ffb347',
  gold: '#ffd27a', cream: '#fff1c9', bark0: '#3a2a20', bark1: '#6a4a30', vio0: '#3c2a5a', vio1: '#6a4a9a',
  spore: '#b07aff', teal: '#5ff2e0', glow: '#c8fff4', lava0: '#a8301a', lava1: '#ff6a1f', lava2: '#ffb02e',
  crown: '#fff0c0', sky: '#9fb8ff',
  ally: '#5fd85f', enemy: '#ff4b4b', self: '#ffe066', mana: '#4a8aff', // reserved UI slots
};
export const ALLOWED = new Set(Object.values(P).concat(['#000000']));

// 8 x 8 shapes. Letters pick colors from the icon's legend; '.' is the background.
const S = (s) => s.trim().split(/\s+/);
const SHAPES = {
  coal: S('........ .....aa. ....a.ab ...a.... .bba.... bccb.... .bb..... ........'),
  cone: S('........ .....a.. ...aa.b. aaab..b. aaab..b. ...aa.b. .....a.. ........'),
  flame: S('...a.... ...aa... ..aba... .abba.a. .abcba.. abccba.. .abba... ..aa....'),
  drop: S('...aa... ...aa... ...aa... .aaaaaa. ..aaaa.. ...aa... .b.cc.b. bcccccb.'),
  bolt: S('........ ......a. .....ab. aaaaabba .....ab. ......a. ........ ........'),
  star: S('...a.... .a.b.a.. ..bcb... abcccba. ..bcb... .a.b.a.. ...a.... ........'),
  dash: S('........ ...aaab. ........ .aaaaab. ........ ...aaab. ........ ........'),
  fan: S('.....a.. ...a.ab. .a.ab... abb..... ...ab... .....ab. .......a ........'),
  beam: S('........ .aa..... abba.... abbaccc. abbaccc. .aa..... ........ ........'),
  shield: S('.aaaaaa. abbbbbba abccccba abccccba .abccba. .abccba. ..abba.. ...aa...'),
  bead: S('...aa... ..abba.. .abccba. .abccba. ..abba.. ...aa... ........ .a.aa.a.'),
  dome: S('........ ..aaaa.. .abbcba. abbcbbba abcbbbca abbbbbba aaaaaaaa ........'),
  dust: S('.a...b.. ...a.... .b..a.b. a.b..... ...b.a.. .a...... ..b.a.b. a.......'),
  claw: S('......a. .....ab. ...aab.. ..ab.... .ab..a.. ab..ab.. ..aab... ........'),
  wing: S('aa....aa abba.abb abcbabcb abbbabbb .abbabb. ..aa.aa. ........ ........'),
  snuff: S('...aa... ..abba.. .abccba. .abccba. ..abba.. ...aa... ..cbbc.. .cccccc.'),
  root: S('........ ...a.... ..ab.... .ab..a.. ab..ab.. a..ab... ..ab.... .ab.....'),
  fist: S('..aaaa.. .abbbba. abbbbbba abcbcbba abbbbbba .abbbba. ..aaaa.. ........'),
  leaf: S('.....aa. ...aabba ..abbcba .abbcba. .abcba.. abba.... a....... ........'),
  grow: S('...a.... ..aba... .abbba.. ...b.... ..cbc... .ccbcc.. cc.b.cc. ...b....'),
  shard: S('......aa .....abb ....abca ...abca. ..abca.. .abca... .aaa.... ........'),
  rings: S('..aaaa.. .a....a. a..bb..a a.b..b.a a.b..b.a a..bb..a .a....a. ..aaaa..'),
  shell: S('...aa... ..abba.. .abccba. abccccba abccccba .abccba. ..abba.. ...aa...'),
  chord: S('a..a..a. .a..a..a ..b..b.. .b..b..b c..c..c. .c..c..c ........ ........'),
  anvil: S('........ aaaaaaa. abbbbba. .abbba.. ..aaa... .aabaa.. aaaaaaa. ........'),
  candle: S('...c.... ..cb.... ...a.... ..aaa... ..aba... ..aba... .aaaaa.. aaaaaaa.'),
  breath: S('........ .aa..... abba.aa. ..abba.b ...aab.. .aa..... abba.... ........'),
  moon: S('..aaa... .ab..... ab...... ab...... ab...... .ab..... ..aaa... ........'),
  roots: S('...aa... ...ab... ...ab... ..aabb.. .a.ab.b. a..a.b.b ..a...b. ........'),
  note: S('....aaaa ....a..a ....a..a ....a..a .bba.bba bbbabbba .bb..bb. ........'),
  potion: S('...aa... ...bb... ..abba.. .acccca. .acbcca. .acccca. ..aaaa.. ........'),
  seed: S('....a... ...ab... ..abba.. .abccba. .abccba. ..abba.. ...aa... ........'),
  knife: S('.......a ......ab .....ab. ....ab.. .cca.... ..cc.... .c.c.... c....... '),
  vest: S('.aa..aa. abbaabba abbbbbba .abbbba. .abccba. .abbbba. .abbbba. ..aaaa..'),
  charm: S('..aaaa.. .a....a. ..a..a.. ...aa... ..abba.. .abccba. ..abba.. ...aa...'),
  band: S('........ ..aaaa.. .abbbba. ab.cc.ba ab.cc.ba .abbbba. ..aaaa.. ........'),
  boot: S('........ ..aaa... ..aba... ..aba... ..abaa.. ..abbba. ..acccca ..aaaaaa'),
  sword: S('.......a ......ab .....ab. ....ab.. .c.ab... ..cb.... .cbc.... c....... '),
  coat: S('.aa..aa. abba.bba abbbbbba abcbbcba abbbbbba abcbbcba abbbbbba .aaaaaa.'),
  lens: S('..aaaa.. .abbbba. abccccba abcbbcba abcbbcba abccccba .abbbba. ..aaaa..'),
  boot2: S('...aaa.. .c.aba.. c..aba.. .c.abaa. ...abbba c..acccb .c.aaaaa ........'),
  totem: S('..aaaa.. .abbbba. .acbcba. .abbbba. ..abba.. ..acca.. ..abba.. .aaaaaa.'),
};

// Icon recipes: shape and legend [a, b, c] and background.
const EMB_BG = P.clay0, VEIL_BG = P.vio0, ITEM_BG = P.mid;
const ICONS = {
  'brannoc.q': ['coal', [P.bark1, P.lava1, P.gold], EMB_BG], 'brannoc.w': ['cone', [P.bone, P.cream, P.gold], EMB_BG],
  'brannoc.e': ['flame', [P.lava0, P.lava1, P.gold], EMB_BG], 'brannoc.r': ['drop', [P.lava1, P.gold, P.orange], EMB_BG],
  'sela.q': ['bolt', [P.clay2, P.gold, P.cream], EMB_BG], 'sela.w': ['star', [P.amber, P.gold, P.cream], EMB_BG],
  'sela.e': ['dash', [P.clay2, P.cream, P.gold], EMB_BG], 'sela.r': ['fan', [P.amber, P.gold, P.cream], EMB_BG],
  'oriel.q': ['beam', [P.tan, P.cream, P.gold], EMB_BG], 'oriel.w': ['shield', [P.amber, P.gold, P.cream], EMB_BG],
  'oriel.e': ['bead', [P.lava0, P.orange, P.gold], EMB_BG], 'oriel.r': ['dome', [P.amber, P.gold, P.cream], EMB_BG],
  'mirrow.q': ['dust', [P.spore, P.teal, P.glow], VEIL_BG], 'mirrow.w': ['claw', [P.bone, P.foam, P.teal], VEIL_BG],
  'mirrow.e': ['wing', [P.vio1, P.spore, P.teal], VEIL_BG], 'mirrow.r': ['snuff', [P.vio1, P.spore, P.ink], VEIL_BG],
  'gorrum.q': ['root', [P.bark1, P.moss3, P.teal], VEIL_BG], 'gorrum.w': ['fist', [P.grey, P.tan, P.teal], VEIL_BG],
  'gorrum.e': ['leaf', [P.moss2, P.grass, P.lime], VEIL_BG], 'gorrum.r': ['grow', [P.moss3, P.bark1, P.teal], VEIL_BG],
  'wren.q': ['shard', [P.water2, P.teal, P.glow], VEIL_BG], 'wren.w': ['rings', [P.spore, P.teal, P.glow], VEIL_BG],
  'wren.e': ['shell', [P.water2, P.teal, P.glow], VEIL_BG], 'wren.r': ['chord', [P.teal, P.spore, P.glow], VEIL_BG],
  'brannoc.trait': ['anvil', [P.grey, P.tan, P.gold], EMB_BG], 'sela.trait': ['candle', [P.bone, P.cream, P.gold], EMB_BG],
  'oriel.trait': ['breath', [P.amber, P.cream, P.gold], EMB_BG], 'mirrow.trait': ['moon', [P.spore, P.glow, P.teal], VEIL_BG],
  'gorrum.trait': ['roots', [P.bark1, P.moss3, P.teal], VEIL_BG], 'wren.trait': ['note', [P.teal, P.glow, P.spore], VEIL_BG],
  'mending-draught': ['potion', [P.bone, P.foam, P.enemy], ITEM_BG], 'watcher-seed': ['seed', [P.moss2, P.grass, P.lime], ITEM_BG],
  'copper-knife': ['knife', [P.clay1, P.amber, P.bark1], ITEM_BG], 'quilted-vest': ['vest', [P.bark1, P.clay2, P.tan], ITEM_BG],
  'wick-charm': ['charm', [P.tan, P.mana, P.sky], ITEM_BG], 'bramble-band': ['band', [P.moss2, P.grass, P.enemy], ITEM_BG],
  'roadwalker-boots': ['boot', [P.bark1, P.clay2, P.tan], ITEM_BG], cinderedge: ['sword', [P.lava0, P.lava1, P.bark1], ITEM_BG],
  briarcoat: ['coat', [P.moss1, P.moss3, P.tan], ITEM_BG], 'moonlit-lens': ['lens', [P.tan, P.sky, P.spore], ITEM_BG],
  'gale-striders': ['boot2', [P.water1, P.ice, P.foam], ITEM_BG], 'heartwood-totem': ['totem', [P.bark1, P.clay2, P.teal], ITEM_BG],
};
export const ICON_IDS = Object.keys(ICONS);

// Hero heads for portraits (8 x 8 doubled): skin or face, hair or hat, accent. BIBLE 4 colors snapped
// to the palette.
const HEADS = {
  brannoc: [S('........ ..aaaa.. .abbbba. .bcbcb.. .bbbbb.. .abbba.. aaaaaaa. aaaaaaa.'), [P.clay1, P.clay2, P.ink], P.lava1],
  sela: [S('...cc... ..aaaa.. ..aaaa.. aaaaaaa. .bbbbb.. .bibib.. ..bbb... .ddddd..'), [P.ink, P.bone, P.gold], P.crimson, { i: P.ink, d: P.crimson }],
  oriel: [S('........ ..aaaa.. .cbccbc. .bbbbbb. .bbbbbb. .aaaaaa. .aaaaaa. ..aaaa..'), [P.bone, P.clay2, P.gold], P.bark1],
  mirrow: [S('a......a .a....a. .aaaaaa. aabbbbaa abcbbcba aabbbbaa aaaaaaaa .aa..aa.'), [P.vio1, P.vio0, P.teal], P.spore],
  gorrum: [S('a.a..a.a .aa..aa. ..aaaa.. .abbbba. .bcbcbb. .bbbbbb. aaaaaaaa abbbbbba'), [P.moss3, P.bark1, P.teal], P.grey],
  wren: [S('..c.c.c. ..aaaa.. .aabbaa. .abcbca. .abbbba. .aabbaa. aaaaaaaa aaaaaaaa'), [P.water0, P.foam, P.teal], P.spore],
};
export const HEAD_IDS = Object.keys(HEADS);
const EMBER_HEADS = new Set(['brannoc', 'sela', 'oriel']);

// Paint an 8 x 8 shape into a 16 x 16 icon with an ink outline.
function paintShape(set, rows, legend, bg, extra = {}) {
  const color = (ch) => (ch === 'a' ? legend[0] : ch === 'b' ? legend[1] : ch === 'c' ? legend[2] : extra[ch] || null);
  const on = (x, y) => x >= 0 && y >= 0 && x < 8 && y < 8 && rows[y][x] !== '.';
  // background, then ink outline cells, then shape
  for (let y = 0; y < ICON; y++) for (let x = 0; x < ICON; x++) set(x, y, bg);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    if (on(x, y)) continue;
    if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) set(x * 2 + i, y * 2 + j, P.ink);
  }
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    if (!on(x, y)) continue;
    const c = color(rows[y][x]);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) set(x * 2 + i, y * 2 + j, c);
  }
}

// Paint one icon by id with a set(x, y, '#hex') function. -> true if known.
export function paintIcon(id, set) {
  const r = ICONS[id];
  if (r) { paintShape(set, SHAPES[r[0]], r[1], r[2]); return true; }
  const head = HEADS[id.replace(/^head:/, '')];
  // Head backgrounds: warm clay for Emberhold heroes, violet for Veilwood heroes.
  if (head) { paintShape(set, head[0], head[1], EMBER_HEADS.has(id.replace(/^head:/, '')) ? P.clay0 : P.vio0, head[3]); return true; }
  return false;
}

// Small trait marks: the same shapes drawn at 8 x 8 (each 2 x 2 block of the 16 px icon is one color,
// so a half-size draw samples them exactly).
export function createUiIcons(gl) {
  const atlas = createIconAtlas(gl, { size: ICON, cols: 16, rows: 8 });
  for (const id of ICON_IDS) atlas.add(id, (set) => paintIcon(id, set));
  for (const id of HEAD_IDS) atlas.add('head:' + id, (set) => paintIcon(id, set));
  return atlas;
}

// The broken-ring sigil (title.webp: a brass ring with one gap and a lit notch) as rects of a
// (2r+1) square: ring of thickness t, a gap at the top right. draw(rect) with rect(x, y, w, h, color).
export function drawRingSigil(rect, cx, cy, r, o = {}) {
  const t = o.t || 2, ring = o.color || P.clay2, edge = o.edge || P.ink, core = o.core || P.gold;
  const inRing = (x, y, rr, tt) => { const d = Math.hypot(x, y); return d <= rr + 0.5 && d > rr - tt + 0.5; };
  const gap = (x, y) => { const a = Math.atan2(y, x); return a > -1.35 && a < -0.75; }; // a notch up and right
  for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
    if (gap(x, y)) continue;
    if (inRing(x, y, r, t)) rect(cx + x, cy + y, 1, 1, ring);
    else if (inRing(x, y, r + 1, 1) || inRing(x, y, r - t + 1, 1)) rect(cx + x, cy + y, 1, 1, edge);
  }
  // the flame or spark in the middle (Emberhold banner: an open circle with a flame in it)
  if (o.flame !== false) { rect(cx, cy - 1, 1, 3, core); rect(cx - 1, cy, 3, 1, core); }
}

// The Veilwood crescent holding a seed (BIBLE 3.2).
export function drawCrescentSigil(rect, cx, cy, r, o = {}) {
  const c = o.color || P.teal, edge = o.edge || P.ink, seed = o.core || P.spore;
  for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
    const a = Math.hypot(x, y) <= r + 0.3, b = Math.hypot(x - r * 0.55, y - r * 0.35) <= r * 0.85 + 0.3;
    const a1 = Math.hypot(x, y) <= r + 1.3, b1 = Math.hypot(x - r * 0.55, y - r * 0.35) <= r * 0.85 - 0.7;
    if (a && !b) rect(cx + x, cy + y, 1, 1, c);
    else if (a1 && !b1 && !(a && !b) && !(Math.hypot(x, y) <= r + 0.3)) rect(cx + x, cy + y, 1, 1, edge);
  }
  rect(cx + Math.round(r * 0.35) - 1, cy + Math.round(r * 0.1) - 1, 2, 2, seed);
}
