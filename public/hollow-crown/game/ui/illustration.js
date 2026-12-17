// A single, restorable RGBA atlas. UI units are independent of sprite texels.
// Original icons occupy rows 0–95, small heads, fallback portraits and the
// minimap stay in the left 256 columns. Everything here is baked once at boot.
import { HEAD_IDS } from './art.js';

// The sheet order is art direction. Keep it independent of item prices, shop
// recommendations or the order that newer heroes enter the draft.
const GOODS = [
  'mending-draught', 'watcher-seed', 'glimmer-dust', 'copper-knife', 'quilted-vest',
  'wick-charm', 'bramble-band', 'roadwalker-boots', 'soot-vial', 'river-pearl',
  'iron-file', 'marrow-thorn', 'feather-cord', 'cinderedge', 'briarcoat',
  'moonlit-lens', 'gale-striders', 'heartwood-totem', 'ashen-brand', 'tidecall-locket',
  'rustbite-pick', 'mossweave-cloak', 'thirstthorn', 'skipstone-boots', 'kilnplate',
];
function skills(offset) {
  return HEAD_IDS.slice(offset, offset + 8).flatMap(id => ['q','w','e','r'].map(key => id + '.' + key));
}
function emblems(atlas, ctx, image, ids) {
  ctx.drawImage(image, 0, 0);
  const cols = image.width / 16;
  ids.forEach((id, i) => {
    const pixels = ctx.getImageData(i % cols * 16, Math.floor(i / cols) * 16, 16, 16).data;
    for (const dim of [false, true]) {
      const uv = atlas.uv((dim ? 'dim:' : '') + id);
      put(atlas, pixels, uv[0], uv[1], 16, 16, dim);
    }
  });
  atlas.emblems = (atlas.emblems || 0) + ids.length;
}

const W = 768, H = 432;
export const VALLEY = [0, 512, W, H];

// Hand-cut serif capitals, on a 36-pixel cap grid. The two lines get their
// own cap heights so the five letters of CROWN carry the larger share.
const GLYPHS = {
  H: [34, 'M0 0H15L11 3V15L17 13L23 15V3L19 0H34L30 3V33L34 36H19L23 33V19L17 18L11 19V33L15 36H0L4 33V3Z'],
  O: [30, 'M15 0L26 4L30 11V25L26 32L15 36L4 32L0 25V11L4 4ZM15 3L9 7L8 13V23L10 30L15 33L21 29L22 22V13L20 6Z'],
  L: [26, 'M0 0H16L12 3V32H19L26 24L24 36H0L4 33V3Z'],
  W: [44, 'M0 0H15L11 3L17 25L22 11L19 3L16 0H31L27 3L33 25L39 3L35 0H44L42 4L33 35L30 38L23 17L16 35L13 38L4 4Z'],
  C: [28, 'M27 0V13L21 5L15 4L9 8L8 17L9 26L14 31L21 31L28 25L26 33L16 36L5 32L0 24V12L5 4L15 0L23 2Z'],
  R: [33, 'M0 0H21L28 4L29 11L25 17L20 19L28 31L33 36H23L12 18H16L21 14V7L17 4H11V33L15 36H0L4 33V3Z'],
  N: [34, 'M0 0H11L27 23V3L23 0H34L30 3V38L26 36L7 9V33L11 36H0L4 33V4Z'],
};
export const LOCKUP = [[256, 392, 216, 48], [256, 448, 216, 54]];
function engrave(atlas, ctx, line) {
  const [x, y, width, height] = LOCKUP[line];
  const letters = [...(line ? 'CROWN' : 'HOLLOW')];
  const span = letters.reduce((total, c) => total + GLYPHS[c][0] + 3, -3);
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(5, 3);
  ctx.scale((width - 10) / span, (height - 11) / 38);
  for (const c of letters) {
    const [advance, path] = GLYPHS[c];
    ctx.fill(new Path2D(path), 'evenodd');
    ctx.translate(advance + 3, 0);
  }
  ctx.restore();
  const mask = ctx.getImageData(0, 0, width, height).data;
  const solid = (i, j) => i >= 0 && j >= 0 && i < width && j < height && mask[(j * width + i) * 4 + 3] >= 128;
  const ramp = line ? [0xfff9c6, 0xffdf85, 0xffbc47, 0xe08a31] : [0xfffce5, 0xffefc7, 0xffde99, 0xf5b861];
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    let color = 0;
    if (solid(i, j)) {
      color = ramp[Math.min(3, Math.floor((j + i % 49 * 0.09) / height * 4))];
      if (!solid(i + 1, j) || !solid(i, j + 1)) color = line ? 0xc67333 : 0xdb9c53;
      if (!solid(i - 1, j) || !solid(i, j - 1)) color = 0xffffe2;
    } else if (solid(i, j - 2) || solid(i, j - 3)) color = 0x863d22;
    else outer: for (let dy = -6; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      if (solid(i + dx, j + dy)) { color = 0x081622; break outer; }
    }
    if (!color) continue;
    const k = ((y + j) * atlas.w + x + i) * 4;
    atlas.data[k] = color >> 16; atlas.data[k + 1] = color >> 8; atlas.data[k + 2] = color; atlas.data[k + 3] = 255;
  }
}
function put(a, src, x, y, n, h, dim) {
  for (let j = 0; j < h; j++) {
    const k = ((y + j) * a.w + x) * 4;
    const row = src.subarray(j * n * 4, (j + 1) * n * 4);
    a.data.set(row, k);
    if (dim) for (let i = k; i < k + row.length; i += 4) {
      const light = (a.data[i] + a.data[i + 1] * 2 + a.data[i + 2]) / 12;
      a.data[i] = light + 6; a.data[i + 1] = light + 15; a.data[i + 2] = light + 31;
    }
  }
}
function portraits(atlas, ctx, image) {
  ctx.imageSmoothingQuality = 'high';
  const cell = image.width / 4;
  HEAD_IDS.forEach((hero, i) => {
    for (const [key, n] of [['portrait:', 64], ['portrait:', 32], ['head:', 16], ['head12:', 12]]) {
      ctx.drawImage(image, i % 4 * cell, (i >> 2) * cell, cell, cell, 0, 0, n, n);
      const pixels = ctx.getImageData(0, 0, n, n).data;
      for (const dim of [false, true]) {
        const uv = atlas.uv((dim ? 'dim:' : '') + key + hero);
        if (n === 64) {
          uv.large = [ (dim ? 512 : 256) + i % 4 * n, 112 + (i >> 2) * n, n];
        }
        const cellUV = n === 64 ? uv.large : uv;
        put(atlas, pixels, cellUV[0], cellUV[1], n, n, dim);
      }
    }
  });
  atlas.portraits = true;
}
export function illuminate(atlas) {
  if (typeof document === 'undefined') return Promise.resolve();
  const paper = document.createElement('canvas');
  paper.width = W; paper.height = H;
  const ctx = paper.getContext('2d', { willReadFrequently: true });
  if (!ctx) return Promise.resolve();
  engrave(atlas, ctx, 0); engrave(atlas, ctx, 1); atlas.lettering = true;
  // Decode independently. A failed download keeps the live map or the original
  // pixel portraits, and must never prevent a player from entering a match.
  const load = async (name, paint) => {
    const image = new Image();
    image.src = new URL('../art/' + name + '.webp', import.meta.url).href;
    try {
      await image.decode();
      paint(image);
      atlas.rebuild();
    } catch (err) {
      console.warn('Hollow Crown: using fallback art for ' + name, err);
    }
  };
  return Promise.all([load('ardenmere', image => {
    ctx.drawImage(image, 0, 0, W, H);
    put(atlas, ctx.getImageData(0, 0, W, H).data, ...VALLEY);
    atlas.valley = true;
  }),
  load('heroes', image => portraits(atlas, ctx, image)),
  load('dawn', image => emblems(atlas, ctx, image, skills(0))),
  load('dusk', image => emblems(atlas, ctx, image, skills(8))),
  load('items', image => emblems(atlas, ctx, image, GOODS))]);
}
