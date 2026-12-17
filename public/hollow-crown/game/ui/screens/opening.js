// Ardenmere opening. The scarf and the broken crown share a vertical axis at
// 72% of the painting. Keep both on screen when composing a tall cover.
import { VALLEY, LOCKUP } from '../illustration.js';
import { artOf } from '../widgets.js';
import { defaultFocus } from './common.js';

const floor = Math.floor, min = Math.min, max = Math.max;
const ink = '#061927', gold = '#ffc35f', ivory = '#fff2c2', brass = '#b78345';
const motifs = [
  ['#......','###....','#####..','#######','#####..','###....','#......'],
  ['###.###','#..#..#','#..#..#','#..#..#','#..#..#','#######','...#...'],
  ['...#...','.#.#.#.','..###..','###.###','..###..','.#.#.#.','...#...'],
  ['#.....#','##...##','.##.##.','..###..','.#.#.#.','##...##','#.....#'],
  ['..###..','.#####.','.#####.','..###..','.......','.#####.','#######'],
  ['.#####.','##...##','#.#...#','#..#..#','#...#.#','##...##','.#####.'],
];
function symbol(ui, motif, x, y, color, scale) {
  for (let j = 0; j < motif.length; j++) for (let i = 0; i < motif[j].length; i++) {
    if (motif[j][i] === '#') ui.rect(x + i * scale, y + j * scale, scale, scale, color);
  }
}
function jewel(ui, x, y, c, r) {
  for (let i = -r; i <= r; i++) {
    const a = r - Math.abs(i);
    ui.rect(x - a, y + i, 1 + a * 2, 1, c);
  }
}
function background(ui, L, art, tall, logoY, t) {
  const w = L.devW / L.k, h = L.devH / L.k;
  if (art?.valley) {
    ui.rect(0, 0, w, h, ink);
    const [sx, sy, sw, sh] = VALLEY;
    if (tall) {
      const offset = max(0, L.safe.y - 3);
      const height = max(w * 0.64, logoY * 1.12 - offset);
      const crop = min(sw, w * sh / height);
      ui.picture(null, 0, offset, w, height, min(sw - crop, sw * 0.72 - crop / 2), sy, crop, sh);
      for (let i = 0; i < 32; i++) {
        const y = height * (0.71 + i * 0.0091);
        ui.rect(0, offset + y, w, height * 0.0091, ink, i / 31);
      }
    } else {
      const width = min(w, h * sw / sh);
      const crop = width * sh / h;
      const left = max(0, w - width);
      if (left) ui.picture(null, 0, 0, left, h, 0, sy, sw * 0.15, sh, 0x788b92ff);
      ui.picture(null, left, 0, width, h, sw - crop, sy, crop, sh);
      // Shade the tree trunk, leaving the waterfall and hero in full sun.
      for (let i = 0; i < 48; i++) {
        const shade = 1 - i / 48;
        ui.rect(i * w / 88, 0, w / 88, h, ink, (w / h < 1.5 ? 0.96 : 0.8) * shade ** 0.68);
      }
    }
  } else ui.rect(0, 0, w, h, ink, 0.63);
  // The illustration stays still. A handful of drifting sparks catch the light.
  for (let i = 1; i < 23; i++) {
    const x = floor(w * ((i * 0.618 + 0.017 * Math.sin(i + t * 0.43)) % 1));
    const y = floor(h * (1 - (i * 0.371 + t * (0.009 + i % 5 * 0.003)) % 1));
    const pulse = Math.cos(t * 1.7 + i * 117);
    if (pulse < -0.1) continue;
    if (pulse > 0.94) {
      ui.rect(x - 1, y, 3, 1, gold); ui.rect(x, y - 2, 1, 5, gold);
    }
    ui.rect(x, y, 1, 1, pulse > 0.8 ? ivory : gold);
  }
}
function button(ui, id, x, y, w, h, name) {
  const key = 'title:menu:' + id;
  const hit = ui.button(key, x, y, w, h, null, { frame: false });
  const play = id === 0, on = ui.focus === key || ui.hot === key;
  const edge = play ? '#c47628' : on ? gold : '#a98654';
  const fill = play ? on ? '#ffcc61' : '#f7b648' : on ? '#184652' : '#0b2331';
  const light = play ? '#fff2b1' : on ? '#ffd273' : '#cfaa6a';
  const mid = y + floor(h / 2);
  // Cut corners and a recessed lip keep adjacent touch areas distinct.
  for (let i = 0; i < 3; i++) {
    const c = i ? i === 1 ? edge : fill : '#03111d';
    ui.rect(x + 4, y + i, w - 8, h - i * 2, c);
    ui.rect(x + i, y + 4, w - i * 2, h - 8, c);
    ui.rect(x + i + 1, y + i + 1, w - i * 2 - 2, h - i * 2 - 2, c);
  }
  ui.rect(x + 4, y + 1, w - 8, 1, light);
  ui.rect(x + 4, y + 2, w - 8, 1, play ? '#ffe289' : '#28505b');
  ui.rect(x + 4, y + h - 3, w - 8, 1, play ? '#de8831' : '#051722');
  if (play) {
    ui.rect(x + 3, y + 3, w - 6, floor(h * 0.39), '#fff9c7', 0.21);
    for (const dx of [x + 10, x + w - 11]) {
      jewel(ui, dx, mid, '#bb702b', 4); jewel(ui, dx, mid, ivory, 2);
    }
  }
  const f = ui.fonts.word, scale = play && h >= 22 ? 2 : 1;
  const track = play ? 2 : 0;
  const tw = f.width(name, scale, track);
  const mark = w >= tw + (play ? 51 : 20) && (play || id === 4 || w >= 81) ? 11 * scale : 0;
  const start = x + floor((w - tw - mark) / 2), ty = y + floor((h - f.h * scale) / 2);
  if (mark) symbol(ui, motifs[id], start, ty, play ? '#55291e' : on ? '#78ebc8' : gold, scale);
  f.draw(ui.batch, name, start + mark, ty, play ? '#301d21' : ivory, { scale, track });
  return hit;
}

export function drawOpening(ui, L, s, menu) {
  const S = L.safe, art = artOf(ui), tall = S.h > S.w * 1.08;
  const touch = L.name !== 'desktop', header = L.uiLen(50);
  const rh = max(L.uiLen(touch ? 44 : 36), min(25, floor(S.h * 0.064)));
  const gap = min(6, max(2, floor(S.h / 58)));
  const playH = max(22, rh + gap + 3), block = playH + 2 * (gap + rh);
  const cx = S.x + floor(tall ? S.w / 2 : max(76, S.w * (S.w < 375 ? 0.29 : 0.238)));
  const menuW = min(198, tall ? S.w - 12 : min(2 * (cx - S.x - 4), max(146, floor(S.w * 0.34))));
  const half = floor((menuW - gap) / 2), bx = cx - half - floor(gap / 2);
  const open = S.h - block - header;
  const lw = max(20, floor(min(tall ? S.w * 0.86 : S.w * 0.422, 274, (open - gap * 2) * 2.1, (cx - S.x - 2) * 2)));
  const h1 = floor(lw * 48 / 216), h2 = floor(lw / 4);
  const free = max(0, open - h1 - h2);
  const logoY = S.y + header + floor(free * (tall ? 0.82 : 0.28));
  const by = min(S.y + S.h - block - 2, logoY + h1 + h2 + floor(free * (tall ? 0.075 : 0.28)));
  background(ui, L, art, tall, logoY, s.app?.reducedMotion ? 0 : s.t || 0);
  if (art?.lettering) {
    const x = cx - floor(lw / 2);
    ui.picture('title:word1', x, logoY, lw, h1, ...LOCKUP[0]);
    ui.picture('title:word2', x, logoY + h1, lw, h2, ...LOCKUP[1]);
  } else {
    ui.label('HOLLOW', cx, logoY, { id: 'title:word1', font: 'title', align: 'center', outline: true });
    ui.label('CROWN', cx, logoY + h1, { id: 'title:word2', font: 'title', align: 'center', outline: true });
  }
  const center = floor((by + logoY + h1 + h2) * 0.5);
  if (by - (logoY + h1 + h2) >= 9) {
    const len = floor(menuW / 3);
    ui.rect(cx - len, center, len * 2, 1, brass);
    for (const sign of [1, -1]) {
      jewel(ui, cx + sign * len, center, gold, 1);
      jewel(ui, cx + sign * 8, center, gold, 1);
    }
    jewel(ui, cx, center, ink, 5); jewel(ui, cx, center, gold, 4);
    jewel(ui, cx, center, '#0c7975', 3); jewel(ui, cx, center - 1, '#94ffdf', 1);
  }
  defaultFocus(ui, 'title:menu:0');
  let hit = -1;
  const draw = (id, x, y, w, h) => {
    if (menu[id] && button(ui, id, x, y, w, h, menu[id][1].toUpperCase())) hit = id;
  };
  draw(0, bx, by, 2 * half + gap, playH);
  const mid = by + playH + gap;
  draw(3, bx, mid, half, rh);
  draw(5, bx + half + gap, mid, half, rh);
  draw(2, bx, mid + rh + gap, half, rh);
  draw(1, bx + half + gap, mid + rh + gap, half, rh);
  // Leave the crown's central gem visible on narrow phones.
  const profileW = S.w < 340 ? max(46, ui.fonts.word.width(menu[4][1].toUpperCase(), 1, 0) + 10) : 61;
  draw(4, S.x + S.w - profileW - 3, S.y + L.uiLen(4), profileW, max(16, L.uiLen(44)));
  return hit;
}
