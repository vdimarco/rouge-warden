// Pixel art for the UI drawn from code (package G5): ability, trait and item icons, hero heads for
// portraits, and the two faction sigils. Every color is a color of the shared palette
// (render/palette.js DEFAULT_PALETTE) or a reserved UI slot (ui/frames.js UI_RESERVED), so the UI adds
// no color to the frame (BIBLE 10, 48-color rule).
// One art pixel is one UI pixel, the world's pixel size (CR-style R1 19):
// - Icons are 8 x 8 silhouettes grown to 16 x 16 with Scale2x (Andrea Mazzoleni's EPX/AdvMAME2x rule,
//   scale2x.it), so edges step by 1 px, then a 1 px ink outline. Each has 2 or 3 colors and no
//   scattered dots (no checker fill).
// - Hero heads are painted from shapes (ellipses, rects, lines) at 16 x 16 for the head rows and at
//   32 x 32 for the hero panel portrait, lit from the top left in 3 ramp steps, with ink outlines.
// - Dimmed heads and icons (dead, unseen, no mana, not learned) are their own atlas entries in darker
//   palette colors, so no checker cover is needed.
// Until the integrator renders real 3D item models (icons.js addRecipe), these stand in.
import { createIconAtlas } from '../../engine/ui/index.js';

export const ICON = 16; // icon size in the atlas (UI px)
export const PORTRAIT = 32; // hero panel portrait (UI px)
// Named palette colors (all in DEFAULT_PALETTE).
export const P = {
  ink: '#0b0e24', navy: '#0d182c', night: '#111930', panel: '#192737', mid: '#232e43', slate: '#284157',
  plum: '#352f41', grey: '#48464c', stone: '#5d605c', tan: '#979779', bone: '#bdb6a8', pave: '#241c34',
  moss0: '#21372c', moss1: '#2d5837', moss2: '#406d48', moss3: '#4f8a48', grass: '#86b641', lime: '#d4e17d',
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
  star: S('...a.... ..aba... ..bcb... abcccba. ..bcb... ..aba... ...a.... ........'),
  dash: S('........ ..aaaab. ........ aaaaaab. ........ ..aaaab. ........ ........'),
  fan: S('.......c .....abc ...abbb. aabbbbbc ...abbb. .....abc .......c ........'),
  beam: S('........ .aa..... abba.... abbaccc. abbaccc. .aa..... ........ ........'),
  shield: S('.aaaaaa. abbbbbba abccccba abccccba .abccba. .abccba. ..abba.. ...aa...'),
  bead: S('...aa... ..abba.. .abccba. .abccba. ..abba.. ...aa... ........ ........'),
  dome: S('........ ..aaaa.. .abbcba. abbcbbba abcbbbca abbbbbba aaaaaaaa ........'),
  dust: S('........ ..aa.... .abba.a. abbbbaba abccbbba .abbbba. ..aaaa.. ........'),
  claw: S('.....aa. ....abb. ...abb.. ..abb.aa .abb.abb abb.abb. aa.abb.. ...aa...'),
  wing: S('aa....aa abba.abb abcbabcb abbbabbb .abbabb. ..aa.aa. ........ ........'),
  snuff: S('...aa... ..abba.. .abccba. .abccba. ..abba.. ...aa... ..cbbc.. .cccccc.'),
  root: S('.....aa. ....abba ...abba. ..abba.. .abba.aa abba.abb aba..ab. a....a..'),
  fist: S('..aaaa.. .abbbba. abbbbbba abcbcbba abbbbbba .abbbba. ..aaaa.. ........'),
  leaf: S('.....aa. ...aabba ..abbcba .abbcba. .abcba.. abba.... a....... ........'),
  grow: S('...a.... ..aba... .abbba.. ...b.... ..cbc... .ccbcc.. ccbbbcc. ...b....'),
  shard: S('......aa .....abb ....abca ...abca. ..abca.. .abca... .aaa.... ........'),
  rings: S('..aaaa.. .a....a. a..bb..a a.b..b.a a.b..b.a a..bb..a .a....a. ..aaaa..'),
  shell: S('...aa... ..abba.. .abccba. abccccba abccccba .abccba. ..abba.. ...aa...'),
  chord: S('a..a.... a..a.bb. a..a.... aaaa.ccc .aa..... .aa..bb. .aa..... aaaa....'),
  anvil: S('........ aaaaaaa. abbbbba. .abbba.. ..aaa... .aabaa.. aaaaaaa. ........'),
  candle: S('...c.... ..cb.... ...a.... ..aaa... ..aba... ..aba... .aaaaa.. aaaaaaa.'),
  breath: S('........ .aa..... abba.aa. ..abba.b ...aab.. .aa..... abba.... ........'),
  moon: S('..aaa... .ab..... ab...... ab...... ab...... .ab..... ..aaa... ........'),
  roots: S('...aa... ...ab... ...ab... ..aabb.. .a.ab.b. a..a.b.b ..a...b. ........'),
  note: S('....aaaa ....a..a ....a..a ....a..a .bba.bba bbbabbba .bb..bb. ........'),
  potion: S('...aa... ...bb... ..abba.. .acccca. .acbcca. .acccca. ..aaaa.. ........'),
  seed: S('....a... ...ab... ..abba.. .abccba. .abccba. ..abba.. ...aa... ........'),
  knife: S('.......a ......ab .....ab. ....ab.. .cca.... .cc..... cc...... c.......'),
  vest: S('.aa..aa. abbaabba abbbbbba .abbbba. .abccba. .abbbba. .abbbba. ..aaaa..'),
  charm: S('..aaaa.. .a....a. ..a..a.. ...aa... ..abba.. .abccba. ..abba.. ...aa...'),
  band: S('........ ..aaaa.. .abbbba. ab.cc.ba ab.cc.ba .abbbba. ..aaaa.. ........'),
  boot: S('........ ..aaa... ..aba... ..aba... ..abaa.. ..abbba. ..acccca ..aaaaaa'),
  sword: S('.......a ......ab .....ab. ..c.ab.. ...cb... ..ccc... .cc..c.. cc......'),
  coat: S('.aa..aa. abba.bba abbbbbba abcbbcba abbbbbba abcbbcba abbbbbba .aaaaaa.'),
  lens: S('..aaaa.. .abbbba. abccccba abcbbcba abcbbcba abccccba .abbbba. ..aaaa..'),
  boot2: S('...aaa.. ...aba.. cc.aba.. ...abaa. cc.abbba ...acccb ...aaaaa ........'),
  totem: S('..aaaa.. .abbbba. .acbcba. .abbbba. ..abba.. ..acca.. ..abba.. .aaaaaa.'),
  // P5B (R5): the new items
  sparkle: S('...cc... ..aaaa.. .abbbba. abbcbbba abcccbba abbcbbba .abbbba. ..aaaa..'),
  vial: S('...cc... ...aa... ...ab... ..abba.. .abbbba. .abccba. .abbbba. ..aaaa..'),
  pearl: S('........ ..aaaa.. .abbcca. .abbbca. .abbbba. ..abba.. ...aa... ........'),
  file: S('......aa .....abb ....abca ...abba. ..abca.. .cab.... cc...... c.......'),
  thorn: S('...a.... ...aa... ..aba... ..abb... .abbba.. .abcba.. abbbbba. .aaaaa..'),
  feather: S('......aa .....abb ....abba ...abba. ..abba.. .abba... .cc..... c.......'),
  brand: S('.......a ......ab .....ab. ..c.ab.. ...cb... ..ccc..b .cc..cb. cc....b.'),
  locket: S('..aaaa.. .a....a. ..a..a.. ..aaaa.. .abbbba. .abccba. .abbbba. ..aaaa..'),
  pick: S('.aaaaa.. abbbbba. a..c..a. ...c.... ...c.... ...c.... ...c.... ...c....'),
  cloak: S('..aaaa.. .abbbba. .abccba. abbbbbba abcbbcba abbbbbba abbbbbba aaaaaaaa'),
  fang: S('aaaaaaa. abbbbba. .abcba.. .abcba.. ..aba... ..aba... ...a.... ...a....'),
  boot3: S('....aaa. cc..aba. ....aba. .cc.abaa ....abba ...abccb ..aaaaaa ........'),
  plate: S('.aa..aa. abbaabba abccccba abbccbba abbbbbba .abbbba. .abccba. ..aaaa..'),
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
  // R5 wave 1 heroes (added at R5 integration; reuse of the shapes above in each hero's colours).
  'pell.q': ['dash', [P.grey, P.ink, P.orange], EMB_BG], 'pell.w': ['dust', [P.grey, P.ink, P.stone], EMB_BG],
  'pell.e': ['boot2', [P.bark1, P.grey, P.orange], EMB_BG], 'pell.r': ['drop', [P.ink, P.grey, P.lava1], EMB_BG],
  'pell.trait': ['brand', [P.grey, P.stone, P.orange], EMB_BG],
  'hesper.q': ['flame', [P.lava0, P.lava2, P.cream], EMB_BG], 'hesper.w': ['rings', [P.lava1, P.orange, P.gold], EMB_BG],
  'hesper.e': ['bolt', [P.clay1, P.lava1, P.gold], EMB_BG], 'hesper.r': ['dome', [P.lava0, P.lava1, P.lava2], EMB_BG],
  'hesper.trait': ['plate', [P.grey, P.clay1, P.lava1], EMB_BG],
  'fenna.q': ['feather', [P.bone, P.foam, P.teal], VEIL_BG], 'fenna.w': ['knife', [P.bone, P.foam, P.spore], VEIL_BG],
  'fenna.e': ['shell', [P.bone, P.foam, P.glow], VEIL_BG], 'fenna.r': ['cloak', [P.vio1, P.bone, P.teal], VEIL_BG],
  'fenna.trait': ['lens', [P.vio1, P.spore, P.glow], VEIL_BG],
  'ossery.q': ['seed', [P.bark1, P.moss3, P.lime], VEIL_BG], 'ossery.w': ['thorn', [P.moss1, P.moss3, P.lime], VEIL_BG],
  'ossery.e': ['roots', [P.bark1, P.moss3, P.teal], VEIL_BG], 'ossery.r': ['star', [P.moss2, P.grass, P.lime], VEIL_BG],
  'ossery.trait': ['grow', [P.moss3, P.bark1, P.lime], VEIL_BG],
  // R6 wave 2 heroes (added at R6 integration; shapes above in each hero's colours).
  'corran.q': ['fan', [P.grey, P.stone, P.gold], EMB_BG], 'corran.w': ['shield', [P.clay1, P.amber, P.gold], EMB_BG],
  'corran.e': ['dash', [P.clay1, P.amber, P.orange], EMB_BG], 'corran.r': ['rings', [P.clay2, P.amber, P.gold], EMB_BG],
  'corran.trait': ['anvil', [P.grey, P.stone, P.orange], EMB_BG],
  'ysolde.q': ['bolt', [P.crimson, P.lava1, P.cream], EMB_BG], 'ysolde.w': ['snuff', [P.crimson, P.grey, P.cream], EMB_BG],
  'ysolde.e': ['brand', [P.crimson, P.lava1, P.gold], EMB_BG], 'ysolde.r': ['file', [P.bone, P.lava1, P.lava2], EMB_BG],
  'ysolde.trait': ['feather', [P.bone, P.cream, P.lava1], EMB_BG],
  'dace.q': ['bead', [P.grey, P.clay2, P.gold], EMB_BG], 'dace.w': ['dust', [P.stone, P.bone, P.cream], EMB_BG],
  'dace.e': ['boot2', [P.grey, P.clay1, P.gold], EMB_BG], 'dace.r': ['drop', [P.grey, P.clay2, P.gold], EMB_BG],
  'dace.trait': ['coal', [P.grey, P.clay1, P.gold], EMB_BG],
  'hollin.q': ['root', [P.bark1, P.moss3, P.enemy], VEIL_BG], 'hollin.w': ['shell', [P.bark1, P.tan, P.lime], VEIL_BG],
  'hollin.e': ['chord', [P.moss2, P.tan, P.lime], VEIL_BG], 'hollin.r': ['roots', [P.bark1, P.moss3, P.lime], VEIL_BG],
  'hollin.trait': ['plate', [P.bark1, P.tan, P.moss3], VEIL_BG],
  'quill.q': ['fan', [P.moss1, P.moss3, P.grass], VEIL_BG], 'quill.w': ['star', [P.moss2, P.grass, P.lime], VEIL_BG],
  'quill.e': ['wing', [P.bark1, P.moss3, P.grass], VEIL_BG], 'quill.r': ['beam', [P.bark1, P.grass, P.lime], VEIL_BG],
  'quill.trait': ['thorn', [P.crimson, P.moss3, P.grass], VEIL_BG],
  'lisle.q': ['dust', [P.slate, P.water3, P.foam], VEIL_BG], 'lisle.w': ['rings', [P.water1, P.water3, P.ice], VEIL_BG],
  'lisle.e': ['feather', [P.slate, P.ice, P.foam], VEIL_BG], 'lisle.r': ['dome', [P.water0, P.water2, P.ice], VEIL_BG],
  'lisle.trait': ['cloak', [P.water0, P.slate, P.ice], VEIL_BG],
  'mending-draught': ['potion', [P.bone, P.foam, P.enemy], ITEM_BG], 'watcher-seed': ['seed', [P.moss2, P.grass, P.lime], ITEM_BG],
  'copper-knife': ['knife', [P.clay1, P.amber, P.bark1], ITEM_BG], 'quilted-vest': ['vest', [P.bark1, P.clay2, P.tan], ITEM_BG],
  'wick-charm': ['charm', [P.tan, P.mana, P.sky], ITEM_BG], 'bramble-band': ['band', [P.moss2, P.grass, P.enemy], ITEM_BG],
  'roadwalker-boots': ['boot', [P.bark1, P.clay2, P.tan], ITEM_BG], cinderedge: ['sword', [P.lava0, P.lava1, P.bark1], ITEM_BG],
  briarcoat: ['coat', [P.moss1, P.moss3, P.tan], ITEM_BG], 'moonlit-lens': ['lens', [P.tan, P.sky, P.spore], ITEM_BG],
  'gale-striders': ['boot2', [P.water1, P.ice, P.foam], ITEM_BG], 'heartwood-totem': ['totem', [P.bark1, P.clay2, P.teal], ITEM_BG],
  'glimmer-dust': ['sparkle', [P.vio1, P.ice, P.foam], ITEM_BG], 'soot-vial': ['vial', [P.grey, P.ink, P.stone], ITEM_BG],
  'river-pearl': ['pearl', [P.water1, P.ice, P.foam], ITEM_BG], 'iron-file': ['file', [P.grey, P.stone, P.bark1], ITEM_BG],
  'marrow-thorn': ['thorn', [P.crimson, P.bone, P.cream], ITEM_BG], 'feather-cord': ['feather', [P.tan, P.cream, P.bark1], ITEM_BG],
  'ashen-brand': ['brand', [P.grey, P.stone, P.lava1], ITEM_BG], 'tidecall-locket': ['locket', [P.tan, P.water2, P.ice], ITEM_BG],
  'rustbite-pick': ['pick', [P.clay1, P.clay2, P.bark1], ITEM_BG], 'mossweave-cloak': ['cloak', [P.moss1, P.moss3, P.water3], ITEM_BG],
  thirstthorn: ['fang', [P.crimson, P.enemy, P.cream], ITEM_BG], 'skipstone-boots': ['boot3', [P.slate, P.water3, P.foam], ITEM_BG],
  kilnplate: ['plate', [P.grey, P.clay2, P.amber], ITEM_BG],
};
export const ICON_IDS = Object.keys(ICONS);

// Materials for the hero heads: a ramp [dark, mid, light] (lit from the top left) or one glow color.
const M = {
  terra: [P.clay0, P.clay1, P.clay2], soot: [P.ink, P.bark0, P.bark1], leather: [P.bark0, P.bark1, P.clay1],
  iron: [P.mid, P.grey, P.stone], brass: [P.clay1, P.clay2, P.amber], skinWarm: [P.clay1, P.clay2, P.amber],
  skinPale: [P.tan, P.bone, P.cream], hat: [P.ink, P.plum, P.grey], coat: [P.crimson, P.clay1, P.clay2],
  cream: [P.tan, P.bone, P.cream], hood: [P.ink, P.vio0, P.vio1], fur: [P.tan, P.bone, P.foam],
  lilac: [P.vio0, P.vio1, P.spore], bark: [P.bark0, P.bark1, P.clay1], moss: [P.moss1, P.moss2, P.moss3],
  antler: [P.bark0, P.bark1, P.tan], robe: [P.ink, P.water0, P.slate], ice: [P.water3, P.ice, P.foam],
  trim: [P.vio0, P.vio1, P.spore],
  glow: [P.lava1], flame: [P.gold], amberGlass: [P.amber], teal: [P.teal], crystal: [P.glow], violet: [P.spore], eye: [P.ink],
};
const ell = (cx, cy, rx, ry, m) => ({ m, hit: (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 });
const ellUp = (cx, cy, rx, ry, yMax, m) => ({ m, hit: (x, y) => y < yMax && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 });
const box = (x0, y0, w, h, m) => ({ m, hit: (x, y) => x >= x0 && y >= y0 && x < x0 + w && y < y0 + h });
const line = (x0, y0, x1, y1, w, m) => ({ m, hit: (x, y) => {
  const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x0 - t * dx, y - y0 - t * dy) <= w / 2;
} });
const diamond = (cx, cy, r, m) => ({ m, hit: (x, y) => Math.abs(x - cx) + Math.abs(y - cy) <= r });

// Heads in a 32 x 32 space (y down), drawn in order. BIBLE 4 looks: Brannoc's soot beard and the kiln
// on his back, Sela's stovepipe hat with a lit candle, Oriel's leather cap and amber goggles, Mirrow's
// moth hood with feathery antennae and teal eyes, Gorrum's bark head with a moss crown and antlers,
// Wren's midnight hood with three orbiting crystals.
const HEADS = {
  brannoc: { bg: P.bark0, ember: true, shapes: [
    box(25, 5, 3, 8, 'iron'), ell(24, 17, 7, 7, 'terra'), ell(24, 18, 2.6, 2.2, 'glow'),
    ell(15, 31, 13, 7, 'leather'), ell(14, 15, 8, 8, 'terra'),
    ell(14, 23, 8.5, 6.5, 'soot'), box(7, 17, 15, 4, 'soot'), box(11, 21, 6, 2, 'terra'),
    box(9, 12, 4, 2, 'soot'), box(16, 12, 4, 2, 'soot'), box(10, 14, 2, 2, 'eye'), box(17, 14, 2, 2, 'eye'),
  ] },
  sela: { bg: P.plum, ember: true, shapes: [
    ell(16, 31, 12, 7, 'coat'), box(11, 25, 10, 3, 'cream'), ell(16, 20, 6, 6.5, 'skinPale'),
    box(8, 14, 16, 2, 'hat'), box(10, 5, 12, 9, 'hat'), box(10, 11, 12, 2, 'coat'),
    box(15, 2, 2, 3, 'cream'), box(15, 0, 2, 2, 'flame'),
    box(13, 19, 2, 2, 'eye'), box(18, 19, 2, 2, 'eye'),
  ] },
  oriel: { bg: P.bark0, ember: true, shapes: [
    ell(16, 31, 12, 7, 'leather'), box(12, 25, 8, 7, 'soot'), ell(16, 18, 7, 7.5, 'skinWarm'),
    ellUp(16, 14, 9, 7, 14, 'leather'), box(7, 13, 18, 2, 'leather'),
    ell(12, 17, 3.2, 3.2, 'brass'), ell(20, 17, 3.2, 3.2, 'brass'), box(15, 16, 2, 2, 'brass'),
    ell(12, 17, 1.8, 1.8, 'amberGlass'), ell(20, 17, 1.8, 1.8, 'amberGlass'), box(14, 22, 4, 1, 'leather'),
  ] },
  mirrow: { bg: P.navy, ember: false, shapes: [
    line(12, 9, 7, 1, 2, 'lilac'), line(20, 9, 25, 1, 2, 'lilac'), line(9, 4, 5, 6, 1.6, 'lilac'), line(23, 4, 27, 6, 1.6, 'lilac'),
    ell(16, 31, 15, 8, 'hood'), ell(6, 28, 2.5, 2.5, 'teal'), ell(26, 28, 2.5, 2.5, 'teal'),
    ell(16, 17, 9, 10, 'hood'), ell(16, 19, 5.5, 6, 'fur'),
    box(12, 17, 3, 3, 'teal'), box(18, 17, 3, 3, 'teal'),
  ] },
  gorrum: { bg: P.vio0, ember: false, shapes: [
    line(12, 13, 7, 4, 2, 'antler'), line(9, 8, 4, 7, 1.6, 'antler'), line(20, 13, 25, 4, 2, 'antler'), line(23, 8, 28, 7, 1.6, 'antler'),
    ell(16, 31, 15, 8, 'bark'), line(8, 26, 11, 31, 1.4, 'teal'), line(24, 26, 21, 31, 1.4, 'teal'),
    ell(16, 19, 7, 7, 'bark'), ell(16, 13, 8, 3.5, 'moss'),
    box(12, 18, 3, 2, 'teal'), box(18, 18, 3, 2, 'teal'), box(14, 23, 4, 1, 'soot'),
  ] },
  wren: { bg: P.navy, ember: false, shapes: [
    ell(16, 31, 12, 8, 'robe'), box(11, 25, 10, 2, 'trim'), ell(16, 17, 8.5, 9.5, 'robe'), ell(16, 19, 5, 6, 'ice'),
    diamond(5, 10, 2.2, 'crystal'), diamond(16, 2.5, 2.2, 'crystal'), diamond(27, 10, 2.2, 'crystal'),
    box(13, 18, 2, 2, 'violet'), box(18, 18, 2, 2, 'violet'),
  ] },
  // R5 wave 1 heads (added at R5 integration). Pell: soot cap and scarf; Hesper: slag helm with a lit visor;
  // Fenna: pale silk hood with spinner eyes; Ossery: a seed-pod head with a leaf sprout.
  pell: { bg: P.bark0, ember: true, shapes: [
    ell(16, 31, 12, 7, 'soot'), box(9, 24, 14, 3, 'coat'), ell(16, 18, 6.5, 7, 'skinWarm'),
    ellUp(16, 13, 9, 6, 13, 'soot'), box(6, 12, 13, 2, 'soot'), box(10, 20, 12, 2, 'soot'),
    box(12, 16, 2, 2, 'eye'), box(18, 16, 2, 2, 'eye'),
  ] },
  hesper: { bg: P.clay0, ember: true, shapes: [
    ell(16, 31, 13, 7, 'leather'), ell(16, 17, 9, 9.5, 'iron'), box(8, 15, 16, 4, 'soot'),
    box(9, 16, 14, 2, 'glow'), box(14, 6, 4, 4, 'brass'), box(11, 22, 10, 2, 'brass'),
  ] },
  fenna: { bg: P.navy, ember: false, shapes: [
    ell(16, 31, 13, 8, 'cream'), ell(16, 17, 9, 10, 'cream'), ell(16, 19, 5.5, 6, 'skinPale'),
    line(6, 22, 3, 30, 1, 'ice'), line(26, 22, 29, 30, 1, 'ice'),
    box(12, 17, 2, 2, 'violet'), box(18, 17, 2, 2, 'violet'), box(15, 15, 2, 2, 'violet'),
  ] },
  ossery: { bg: P.vio0, ember: false, shapes: [
    ell(16, 31, 13, 7, 'bark'), ell(16, 19, 9, 8, 'moss'), ell(16, 21, 6, 4, 'bark'),
    line(16, 11, 16, 4, 1.6, 'antler'), ell(20, 4, 3.5, 2, 'moss'),
    box(12, 17, 3, 2, 'teal'), box(18, 17, 3, 2, 'teal'),
  ] },
  // R6 wave 2 heads (added at R6 integration). Corran: a bronze bell helm over a broad face; Ysolde: a pointed
  // charcoal hood with an ember nib; Dace: a leather cap with goggles and a boiler chimney behind; Hollin: a
  // low beast head under a log with holly and red berries; Quill: a hood with a red plume and a feather capelet;
  // Lisle: a very wide flat reed hat with a veil of cords.
  corran: { bg: P.bark0, ember: true, shapes: [
    ell(16, 31, 14, 7, 'leather'), ell(16, 20, 7, 6.5, 'skinWarm'), box(10, 22, 12, 3, 'soot'),
    ellUp(16, 15, 9, 10, 15, 'brass'), box(6, 13, 20, 3, 'brass'), box(15, 3, 2, 3, 'iron'),
    box(12, 18, 2, 2, 'eye'), box(18, 18, 2, 2, 'eye'),
  ] },
  ysolde: { bg: P.plum, ember: true, shapes: [
    ell(16, 31, 12, 7, 'coat'), box(11, 25, 10, 2, 'cream'),
    ell(16, 18, 8, 9, 'soot'), box(12, 6, 8, 6, 'soot'), box(14, 2, 4, 5, 'soot'),
    ell(16, 20, 5, 5.5, 'skinPale'), line(25, 30, 27, 6, 1.4, 'antler'), box(26, 3, 2, 3, 'glow'),
    box(13, 19, 2, 2, 'eye'), box(18, 19, 2, 2, 'eye'),
  ] },
  dace: { bg: P.clay0, ember: true, shapes: [
    box(23, 2, 4, 12, 'iron'), ell(16, 31, 14, 8, 'iron'), box(10, 24, 12, 3, 'terra'),
    ell(16, 19, 7, 7, 'skinWarm'), ellUp(16, 15, 8.5, 6, 15, 'leather'), box(7, 14, 18, 2, 'leather'),
    ell(12, 15, 2.6, 2.2, 'brass'), ell(20, 15, 2.6, 2.2, 'brass'), ell(12, 15, 1.4, 1.2, 'amberGlass'), ell(20, 15, 1.4, 1.2, 'amberGlass'),
    box(12, 20, 2, 2, 'eye'), box(18, 20, 2, 2, 'eye'), box(14, 24, 4, 1, 'soot'),
  ] },
  hollin: { bg: P.vio0, ember: false, shapes: [
    box(3, 6, 26, 7, 'antler'), ell(16, 5, 11, 4, 'moss'), box(8, 2, 2, 2, 'glow'), box(17, 1, 2, 2, 'glow'), box(23, 3, 2, 2, 'glow'),
    ell(16, 31, 15, 8, 'bark'), ell(16, 20, 8, 7, 'bark'), ell(16, 24, 4, 3, 'antler'),
    box(11, 18, 3, 2, 'teal'), box(18, 18, 3, 2, 'teal'), box(15, 23, 2, 1, 'soot'),
  ] },
  quill: { bg: P.navy, ember: false, shapes: [
    line(20, 8, 28, 1, 2, 'coat'), ell(16, 31, 15, 8, 'soot'), line(5, 25, 9, 31, 1.4, 'moss'), line(27, 25, 23, 31, 1.4, 'moss'),
    ell(16, 17, 8.5, 9, 'moss'), ell(16, 19, 5, 6, 'skinWarm'),
    box(13, 18, 2, 2, 'eye'), box(18, 18, 2, 2, 'eye'), box(4, 22, 2, 2, 'teal'),
  ] },
  lisle: { bg: P.navy, ember: false, shapes: [
    ell(16, 31, 12, 8, 'robe'), ell(16, 20, 5.5, 6.5, 'skinPale'),
    ell(16, 11, 15, 3, 'antler'), ell(16, 8, 6, 3, 'antler'),
    line(5, 13, 5, 22, 1, 'ice'), line(9, 13, 9, 19, 1, 'ice'), line(23, 13, 23, 19, 1, 'ice'), line(27, 13, 27, 22, 1, 'ice'),
    box(13, 19, 2, 2, 'eye'), box(18, 19, 2, 2, 'eye'), ell(16, 27, 1.6, 1.6, 'crystal'),
  ] },
};
export const HEAD_IDS = Object.keys(HEADS);

// Paint a head at n x n (16 or 32) with set(x, y, '#hex').
export function paintHead(hero, n, set) {
  const h = HEADS[hero];
  if (!h) return false;
  const k = 32 / n, g = new Array(n * n).fill(null);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const px = (x + 0.5) * k, py = (y + 0.5) * k;
    for (const sh of h.shapes) if (sh.hit(px, py)) g[y * n + x] = sh.m;
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= n || y >= n ? null : g[y * n + x]);
  // bounding boxes per material, for the banded light
  const bb = {};
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const m = at(x, y); if (!m) continue;
    const b = bb[m] || (bb[m] = [x, y, x, y]);
    b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const m = at(x, y);
    if (!m) {
      const edge = at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1);
      set(x, y, edge ? P.ink : h.bg);
      continue;
    }
    const ramp = M[m];
    if (ramp.length === 1) { set(x, y, ramp[0]); continue; }
    const b = bb[m], cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, rx = Math.max(1, (b[2] - b[0]) / 2), ry = Math.max(1, (b[3] - b[1]) / 2);
    const t = ((x - cx) / rx) * 0.6 + (y - cy) / ry; // -: toward the light (top left)
    let step = t < -0.55 ? 2 : t > 0.5 ? 0 : 1;
    if (at(x - 1, y) !== m && at(x, y - 1) !== m) step = 2; // lit top-left rim
    else if (at(x + 1, y) !== m && at(x, y + 1) !== m) step = 0; // shaded bottom-right rim
    set(x, y, ramp[step]);
  }
  return true;
}

// Scale2x (EPX): each source pixel E with neighbours B (up), D (left), F (right), H (down) becomes
// four pixels; a corner takes the neighbours' value where two equal neighbours meet.
function scale2x(rows) {
  const h = rows.length, w = rows[0].length, out = [];
  const c = (x, y) => rows[Math.max(0, Math.min(h - 1, y))][Math.max(0, Math.min(w - 1, x))];
  for (let y = 0; y < h; y++) {
    const r0 = [], r1 = [];
    for (let x = 0; x < w; x++) {
      const E = c(x, y), B = y > 0 ? c(x, y - 1) : '.', D = x > 0 ? c(x - 1, y) : '.', F = x < w - 1 ? c(x + 1, y) : '.', H = y < h - 1 ? c(x, y + 1) : '.';
      let e0 = E, e1 = E, e2 = E, e3 = E;
      if (B !== H && D !== F) {
        if (D === B) e0 = D;
        if (B === F) e1 = F;
        if (D === H) e2 = D;
        if (H === F) e3 = F;
      }
      r0.push(e0, e1); r1.push(e2, e3);
    }
    out.push(r0, r1);
  }
  return out;
}

// Paint an 8 x 8 shape as a 16 x 16 icon: Scale2x, then a 1 px ink outline on the background.
function paintShape(set, rows, legend, bg) {
  const big = scale2x(rows);
  const color = (ch) => (ch === 'a' ? legend[0] : ch === 'b' ? legend[1] : legend[2]);
  const on = (x, y) => x >= 0 && y >= 0 && x < ICON && y < ICON && big[y][x] !== '.';
  for (let y = 0; y < ICON; y++) for (let x = 0; x < ICON; x++) {
    if (on(x, y)) set(x, y, color(big[y][x]));
    else set(x, y, on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1) ? P.ink : bg);
  }
}

// Paint one icon by id with a set(x, y, '#hex') function. 'head:<hero>' paints a 16 px head.
// -> true if known.
export function paintIcon(id, set) {
  const r = ICONS[id];
  if (r) { paintShape(set, SHAPES[r[0]], r[1], r[2]); return true; }
  return paintHead(id.replace(/^head:/, ''), ICON, set);
}

// The darker twin of a color for dimmed icons and heads: the palette color nearest to 45% of it,
// pulled toward the navy panel. Kept in the palette, so a dimmed icon adds no color.
const rgb = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const DIM_FROM = [...new Set(Object.values(P))].filter((c) => !['#5fd85f', '#ff4b4b', '#ffe066', '#4a8aff'].includes(c)).map((c) => [c, rgb(c)]);
const dimCache = new Map();
export function dimColor(c) {
  let d = dimCache.get(c);
  if (d) return d;
  const [r, g, b] = rgb(c), navy = rgb(P.navy);
  const t = [r * 0.42 + navy[0] * 0.3, g * 0.42 + navy[1] * 0.3, b * 0.42 + navy[2] * 0.3];
  let best = 1e9;
  for (const [hex, v] of DIM_FROM) {
    const e = (v[0] - t[0]) ** 2 + (v[1] - t[1]) ** 2 + (v[2] - t[2]) ** 2;
    if (e < best) { best = e; d = hex; }
  }
  dimCache.set(c, d);
  return d;
}
const dimmed = (set) => (x, y, c) => set(x, y, dimColor(c));

// Atlas layout (P5B, R5: 16 x 32 cells; R6 integration: 16 x 40 cells, 256 x 640 texels, for 16 heroes):
// rows 0 to 17 (y 0 to 287) hold the icons, the 16 px heads and their dimmed twins, up to ICON_ROOM; y 288 to 319
// is the 12 px heads' band (SMALL_HEAD_Y, widgets.js); the 32 px portraits sit at y 320 and 352 (lit, 8 a row)
// and y 384 and 416 (dimmed); the minimap picture at MINIMAP_ORIGIN (64 x 64).
export const ICON_ROOM = 18 * 16;
export const SMALL_HEAD_Y = 288;
export const MINIMAP_ORIGIN = [0, 448];
const BIG_Y = 320, BIG_DIM_Y = 384, BIG_PER_ROW = 8;
export function createUiIcons(gl) {
  const atlas = createIconAtlas(gl, { size: ICON, cols: 16, rows: 40 });
  const cells = 2 * (ICON_IDS.length + HEAD_IDS.length);
  if (cells > ICON_ROOM) throw new Error(`icon atlas: ${cells} icon cells, room for ${ICON_ROOM}`);
  for (const id of ICON_IDS) atlas.add(id, (set) => paintIcon(id, set));
  for (const id of HEAD_IDS) atlas.add('head:' + id, (set) => paintIcon('head:' + id, set));
  for (const id of ICON_IDS) atlas.add('dim:' + id, (set) => paintIcon(id, dimmed(set)));
  for (const id of HEAD_IDS) atlas.add('dim:head:' + id, (set) => paintIcon('head:' + id, dimmed(set)));
  // 32 px portraits written straight into the atlas, and made known to has() and uv().
  const big = new Map();
  const W = atlas.w, d = atlas.data;
  HEAD_IDS.forEach((hero, i) => {
    for (const [yb, pre, f] of [[BIG_Y, 'portrait:', (s) => s], [BIG_DIM_Y, 'dim:portrait:', dimmed]]) {
      const x0 = (i % BIG_PER_ROW) * PORTRAIT, y0 = yb + Math.floor(i / BIG_PER_ROW) * PORTRAIT;
      paintHead(hero, PORTRAIT, f((x, y, c) => {
        const k = ((y0 + y) * W + x0 + x) * 4, v = rgb(c);
        d[k] = v[0]; d[k + 1] = v[1]; d[k + 2] = v[2]; d[k + 3] = 255;
      }));
      big.set(pre + hero, [x0, y0, PORTRAIT]);
    }
  });
  const has0 = atlas.has, uv0 = atlas.uv;
  atlas.has = (id) => big.has(id) || has0(id);
  atlas.uv = (id) => big.get(id) || uv0(id);
  atlas.rebuild();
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
