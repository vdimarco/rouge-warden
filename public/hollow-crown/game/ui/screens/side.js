// Each landscape is also the hit target. The three champions are examples, not a roster lock.
import { text, textW, sigil, icon, box } from '../widgets.js';
import { FACTIONS } from '../text.js';
import { backButton, btnH, defaultFocus, wrap } from './common.js';

const CHAMPIONS = { emberhold: ['sela', 'brannoc', 'pell'], veilwood: ['wren', 'mirrow', 'gorrum'] };

function landscape(ui, id, x, y, w, h) {
  const warm = id === 'emberhold', cx = x + (w >> 1), bottom = y + h;
  const sky = warm ? ['#271b38','#41223c','#6a303b','#a84437','#cb6336','#e69a46']
    : ['#121b39','#172d47','#19415a','#19636a','#20877b','#53bd99'];
  for (let i = 0; i < sky.length; i++) {
    const start = Math.floor(h * i / sky.length);
    ui.rect(x, y + start, w, Math.ceil(h / sky.length), sky[i]);
  }
  const light = FACTIONS[id].color;
  for (let i = 0; i < w / 5; i++) {
    const sx = x + 2 + ((i * 73) % (w - 4)), sy = y + 2 + ((i * i * 17 + i * 3) % (h - 4));
    ui.rect(sx, sy, 1, 1, light);
    if (i % 6 === 3) { ui.rect(sx - 1, sy, 3, 1, light); ui.rect(sx, sy - 1, 1, 3, light); }
  }
  const size = Math.min(64, Math.floor(w / 3), Math.floor(h * 0.58));
  const r = Math.min(27, (h - size - 8) >> 1);
  if (r > 4) sigil(ui, id, cx, y + ((h - size) >> 1), r);
  // Two rows of foundry chimneys or conifers against a luminous horizon.
  for (let row = 0; row < 2; row++) {
    const pitch = Math.max(10, w >> 4);
    const tone = row ? 'ink' : warm ? '#502339' : '#103345';
    for (let i = 0; i < 16; i++) {
      const sx = x + Math.floor((i + 0.5) * w / 16), d = Math.min(i, 15 - i);
      const height = Math.floor(h * (0.28 + ((i * 13 + row * 7) % 5) / 15 + (7 - d) / 27 - 0.17 * row));
      const base = bottom - height;
      if (warm) {
        const bw = Math.min(pitch >> 1, w >> 5);
        ui.rect(sx - bw, base, 2 * bw, height, tone);
        ui.rect(sx - bw, base - 2, 2, 2, tone);
        ui.rect(sx + bw - 2, base - 2, 2, 2, tone);
        for (let j = 4; j < height - 3; j += 9) ui.rect(sx - 1, base + j, 2, 3, light);
      } else {
        ui.rect(sx - 1, base, 2, height, tone);
        for (let j = 0; j < 8; j++) {
          const rad = Math.min(1 + j * 2, sx - x, x + w - sx - 1);
          const ty = base + ((height * j) >> 3);
          ui.rect(sx - rad, ty, 2 * rad + 1, bottom - ty, tone);
        }
      }
    }
  }
  for (const i of [0, 2, 1]) {
    const n = i === 1 ? size : Math.floor(size * 0.78);
    const l = cx + (i - 1) * Math.floor(size * 0.91) - (n >> 1), t = bottom - n - 2;
    ui.rect(l - 2, t - 2, n + 4, n + 4, 'ink');
    box(ui, l - 1, t - 1, n + 2, n + 2, i === 1 ? 'gold' : light);
    icon(ui, 'portrait:' + CHAMPIONS[id][i], l, t, n, 'side:champion:' + id + i);
  }
}

export const screen = {
  id: 'side',
  draw(ui, L, s) {
    if (backButton(ui, L, 'side:back') || ui.back) return { back: true };
    defaultFocus(ui, 'side:' + (s.params?.side || 'emberhold'));
    const S = L.safe, stack = S.h > S.w, large = S.w >= 460 && S.h >= 290;
    const head = large ? 41 : Math.max(20, btnH(L) + 5), gap = large ? 12 : 5;
    const w = Math.min(254, stack ? S.w - 8 : (S.w - gap - 8) >> 1);
    const h = Math.min(286, stack ? (S.h - head - gap - 4) >> 1 : S.h - head - 4);
    const tx = S.x + (S.w >> 1), ty = S.y + head + ((S.h - head - (stack ? 2 * h + gap : h) - 4) >> 1);
    const font = textW(ui, 'Choose a side', 'title') + 80 < S.w ? 'title' : 'word', scale = large ? 2 : 1;
    text(ui, 'Choose a side', tx, S.y + ((head - (font === 'title' ? 11 : 7) * scale) >> 1),
      { id: 'side:heading', font, scale, bevel: S.w > 270, outline: true, color: 'gold', align: 'center' });
    let act = null;
    Object.keys(CHAMPIONS).forEach((id, i) => {
      const f = FACTIONS[id], key = 'side:' + id;
      const x = stack ? tx - (w >> 1) : tx - w - (gap >> 1) + i * (w + gap), y = stack ? ty + i * (h + gap) : ty;
      if (ui.button(key, x, y, w, h, null, { style: f.style })) act = { go: 'pick', params: { side: id } };
      if (ui.focus === key || ui.hot === key) box(ui, x + 1, y + 1, w - 2, h - 2, 'gold');
      const cx = x + (w >> 1), big = h >= 168 && w >= 161, lineH = big ? 12 : 10;
      const lines = f.line.flatMap(l => wrap(ui, l, w - 14));
      const lore = lines.length <= (big ? 4 : 2) ? lines : wrap(ui, f.line[0], w - 14);
      const foot = (big ? 48 : 29) + lore.length * lineH, top = y + h - foot;
      ui.rect(x + 3, y + 3, w - 6, h - 6, 'ink');
      landscape(ui, id, x + 4, y + 4, w - 8, h - foot - 6);
      ui.rect(x + 4, top, w - 8, 1, f.color);
      text(ui, f.name, cx, top + (big ? 9 : 6), { font: 'title', scale: big ? 2 : 1, color: f.color, align: 'center', id: 'side:name:' + id });
      lore.forEach((line, j) => text(ui, line, cx, top + (big ? 38 : 21) + j * lineH,
        { align: 'center', color: 'text', id: 'side:line:' + id + j }));
    });
    return act;
  },
};
