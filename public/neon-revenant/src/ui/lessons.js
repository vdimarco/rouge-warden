// ui/lessons.js: the pause menu's LESSONS page. Lane TUTOR. Opened and driven by ui/menus.js.
//
// Every move of the game with its key (or, on a phone, its on-screen button) and a mark: learned (green
// tick), skipped (amber dash), the lesson that is up (orange arrow), not met yet (grey). Choosing a lesson
// plays it again at once. Below: the tutorial off or on, CONTROLS and BACK. Its own design size and whole
// scale, so the 19 rows are all on screen: two columns on a wide screen, one on a phone held upright.
//
// Wave 1C: CONTROLS turns the page into the controls list: every move with its key AND its touch button, on
// any device (a player once paused for 22 s looking for one). BACK or ESC there returns to the lessons.

import { ICON } from './icons.js';
import { PAL, panel as stylePanel, button as styleButton } from './style.js';

export const LESSON_TOGGLE = 100, LESSON_BACK = 101, LESSON_CONTROLS = 102;
const COL = { white: 0xffffff, text: 0xcfd8e3, dim: 0x8a97a8, faint: 0x4a5868, cyan: 0x35d6e8, yellow: 0xffd75a, orange: 0xff7a1a, green: 0x3dff8a, void: 0x05070d };
const TOUCH_ICON = { jump: ICON.JUMP, roll: ICON.ROLL, parry: ICON.PARRY, melee: ICON.SABER, ranged: ICON.BLASTER, grenade: ICON.GRENADE, skill2: ICON.CANISTER, medkit: ICON.MEDKIT, interact: ICON.USE, ult: ICON.ULT,
  map: ICON.MAP, pause: ICON.PAUSE };
// the stick pushes, drawn as arrows (FIX9: as text, 'v' read as a letter)
const STICK_DIRS = { 's:side': ['left', 'right'], 's:up': ['up'], 's:down': ['down'], 's:wall': ['left', 'right'] };
// the controls that are no lesson: map, pause, skip
const OTHER = { kb: ['MAP TAB   PAUSE ESC', 'SKIP A LESSON: X'], pad: ['MAP BACK   PAUSE START', 'SKIP A LESSON: RS'], touch: ['MAP, PAUSE: TOP BUTTONS', 'SKIP: ON THE CARD'] };

/**
 * Wave 1C: the CONTROLS list, every move once. name (at most 14 letters), kb (keycaps as in game/tutor.js
 * LESSONS: '+' together, '>' then, '/' or), touch (ui/touch.js button ids and stick pushes). 19 rows, as the
 * lessons, so the same grid holds them.
 */
export const CONTROL_ROWS = Object.freeze([
  { name: 'MOVE', kb: ['A', 'D'], touch: ['s:side'] },
  { name: 'JUMP', kb: ['SPACE'], touch: ['jump'] },
  { name: 'POP UP A FLOOR', kb: ['W', '+', 'SPACE'], touch: ['s:up', '+', 'jump'] },
  { name: 'DROP DOWN', kb: ['S', '+', 'SPACE'], touch: ['s:down', '+', 'jump'] },
  { name: 'CLIMB', kb: ['HOLD', 'W'], touch: ['HOLD', 's:up'] },
  { name: 'ATTACK', kb: ['J', '/', 'LMB'], touch: ['melee'] },
  { name: 'HEAVY STRIKE', kb: ['HOLD', 'J'], touch: ['HOLD', 'melee'] },
  { name: 'DOWN SLAM', kb: ['SPACE', '>', 'S'], touch: ['jump', '>', 's:down'] },
  { name: 'SHOOT', kb: ['K', '/', 'RMB'], touch: ['ranged'] },
  { name: 'CHARGE SHOT', kb: ['HOLD', 'K'], touch: ['HOLD', 'ranged'] },
  { name: 'ROLL', kb: ['SHIFT'], touch: ['roll'] },
  { name: 'PARRY', kb: ['L', '/', 'CTRL'], touch: ['parry'] },
  { name: 'SKILL 1', kb: ['Q'], touch: ['grenade'] },
  { name: 'SKILL 2', kb: ['E'], touch: ['skill2'] },
  { name: 'MEDKIT', kb: ['R'], touch: ['medkit'] },
  { name: 'USE', kb: ['E'], touch: ['interact'] },
  { name: 'OVERDRIVE', kb: ['F'], touch: ['ult'] },
  { name: 'MAP', kb: ['TAB'], touch: ['map'] },
  { name: 'PAUSE', kb: ['ESC'], touch: ['pause'] },
]);

/** The key list of a lesson as one string. */
export function keyText(list) {
  let out = '', sep = true;
  for (const s of list) {
    if (s === '+' || s === '>' || s === '/') { out += s; sep = true; continue; }
    out += (sep || !out ? '' : ' ') + s;
    sep = false;
  }
  return out;
}

/** @param {{tutor: () => object, isTouch: () => boolean, device?: () => string}} o */
export function createLessonsPage(o) {
  let cursor = 0, texts = null, view = 'lessons';
  const ctrlTexts = CONTROL_ROWS.map((r) => keyText(r.kb));
  // backbuffer px of the last draw (tests). controls: the CONTROLS button; ctrlRows: the rows of the controls list.
  const layout = { rows: [], toggle: null, back: null, controls: null, ctrlRows: [], view: 'lessons' };

  function build() {
    if (!texts) texts = o.tutor().lessons.map((l) => ({ kb: keyText(l.kb) }));
  }

  /** The touch buttons and stick pushes of `list`, right-aligned to rx (design units). Returns the left edge. */
  function drawTouch(ui, text, rect, ox, oy, mu, list, rx, y, rh, cy) {
    for (let k = list.length - 1; k >= 0; k--) {
      const s = list[k];
      if (TOUCH_ICON[s] !== undefined) {
        const id = TOUCH_ICON[s];
        rx -= 13;
        ui.disc(ox + rx * mu, oy + y * mu + (((rh - 1 - 13) * mu) >> 1), 13 * mu, 0x1c4a5e, 0.9);
        ui.icon(id, ox + rx * mu + ((13 * mu - ui.iconW(id) * mu) >> 1), oy + y * mu + (((rh - 1) * mu - ui.iconH(id) * mu) >> 1), mu, 0xffffff, 1);
        rx -= 1;
      } else {
        const dirs = STICK_DIRS[s];
        if (dirs) {                                                  // the stick: a pad with arrows
          const w = dirs.length * 8 + 3, mid = cy + 3;
          rx -= w + 1;
          rect(rx - 1, y + 1, w, rh - 3, 3, 0x1c4a5e, 0.9);
          for (let d = 0; d < dirs.length; d++) {
            const ax = rx + 4 + d * 8, dir = dirs[d];
            for (let j = 0; j < 4; j++) {
              if (dir === 'left') rect(ax - 2 + j, mid - j, 1, 2 * j + 1, 0, COL.white, 1);
              else if (dir === 'right') rect(ax + 1 - j, mid - j, 1, 2 * j + 1, 0, COL.white, 1);
              else if (dir === 'up') rect(ax - j, mid - 2 + j, 2 * j + 1, 1, 0, COL.white, 1);
              else rect(ax - j, mid + 2 - j, 2 * j + 1, 1, 0, COL.white, 1);
            }
            if (dir === 'up') rect(ax - 1, mid + 2, 3, 2, 0, COL.white, 1);
            else if (dir === 'down') rect(ax - 1, mid - 3, 3, 2, 0, COL.white, 1);
          }
        } else {
          rx -= s.length * 6 + 1;
          text(s, rx, cy, s === 'HOLD' ? COL.yellow : COL.dim);
        }
        rx -= 1;
      }
    }
    return rx;
  }

  const page = {
    layout,
    get cursor() { return cursor; },
    /** 'lessons' | 'controls' (wave 1C). */
    get view() { return view; },
    open() { cursor = 0; view = 'lessons'; build(); },
    /** 'u' | 'd' | 'l' | 'r'. Cursor order: the lessons, then CONTROLS, TUTORIAL and BACK. */
    key(k) {
      if (view === 'controls') return;                         // one button there: BACK
      const n = o.tutor().lessons.length, total = n + 3;
      if (k === 'u') cursor = (cursor + total - 1) % total;
      else if (k === 'd') cursor = (cursor + 1) % total;
      else if (cursor >= n) cursor = n + (cursor - n + (k === 'r' ? 1 : 2)) % 3;
      else cursor = (cursor + 10) % 20 < n ? (cursor + 10) % 20 : n - 1;
    },
    /** Press the item under the cursor. Returns 'close' (back to the game), 'back' or ''. */
    confirm() {
      const n = o.tutor().lessons.length;
      if (view === 'controls') return page.press(LESSON_BACK);
      return page.press(cursor < n ? cursor : cursor === n ? LESSON_CONTROLS : cursor === n + 1 ? LESSON_TOGGLE : LESSON_BACK);
    },
    /** Wave 1C: ESC on the controls list goes back to the lessons (true); on the lessons it is the menu's (false). */
    escape() {
      if (view !== 'controls') return false;
      view = 'lessons'; cursor = o.tutor().lessons.length;
      return true;
    },
    press(code) {
      const t = o.tutor(), n = t.lessons.length;
      if (view === 'controls') { if (code === LESSON_BACK) page.escape(); return ''; }
      if (code === LESSON_BACK) return 'back';
      if (code === LESSON_CONTROLS) { view = 'controls'; cursor = n; return ''; }
      if (code === LESSON_TOGGLE) { cursor = n + 1; t.setOff(!t.off); return ''; }
      const l = t.lessons[code];
      if (!l) return '';
      cursor = code;
      return t.replay(l.id) ? 'close' : '';
    },
    /** addHit(x, y, w, h, code), backbuffer px. */
    draw(ui, font, addHit) {
      build();
      const t = o.tutor(), n = t.lessons.length, touch = o.isTouch(), tall = ui.backH > ui.backW;
      const W = tall ? 194 : 420, H = tall ? 362 : 194;
      const mu = Math.max(1, Math.floor(Math.min(ui.backW / W, ui.backH / H)));
      const ox = (ui.backW - W * mu) >> 1, oy = (ui.backH - H * mu) >> 1;
      const text = (s, x, y, rgb, size, a) => ui.text(s, ox + x * mu, oy + y * mu, rgb, size || 0, mu, a);
      const rect = (x, y, w, h, r, rgb, a) => ui.rect(ox + x * mu, oy + y * mu, w * mu, h * mu, r * mu, rgb, a);
      ui.rect(0, 0, ui.backW, ui.backH, 0, COL.void, 0.9);
      stylePanel(ui, ox + mu, oy + mu, (W - 2) * mu, (H - 2) * mu, mu, COL.cyan, 0.96);
      layout.view = view;
      const rh = tall ? 15 : 13, rw = tall ? 188 : 202;
      const by = tall ? 21 + n * rh + 4 : 21 + 10 * rh + 8;
      const btn = (label, x, w, sel, code, rgb) => {
        const bx = ox + x * mu, byy = oy + by * mu, bw = w * mu, bh = (tall ? 26 : 22) * mu;
        styleButton(ui, bx, byy, bw, bh, mu, sel, COL.orange);
        ui.text(label, bx + ((bw - font.width(label, 0, mu)) >> 1), byy + ((bh - 7 * mu) >> 1), rgb, 0, mu);
        addHit(bx, byy, bw, bh, code);
        return [bx, byy, bw, bh];
      };
      if (view === 'controls') {
        // ---- wave 1C: every move, its key and its touch button
        text('CONTROLS', 8, 7, COL.cyan, 1);
        const head = 'KEY   TOUCH';
        text(head, W - 8 - head.length * 6, 8, COL.dim, 0);
        const m = CONTROL_ROWS.length;
        layout.ctrlRows.length = m;
        for (let i = 0; i < m; i++) {
          const r = CONTROL_ROWS[i], col = tall ? 0 : (i / 10) | 0, row = tall ? i : i % 10;
          const x = tall ? 3 : 6 + col * 206, y = 21 + row * rh;
          rect(x, y, rw, rh - 1, 2, 0x101a2a, (row & 1) ? 0.65 : 0.35);
          const cy = y + ((rh - 1 - 7) >> 1);
          text(r.name, x + 4, cy, COL.white);
          text(ctrlTexts[i], x + 90, cy, COL.yellow);
          drawTouch(ui, text, rect, ox, oy, mu, r.touch, x + rw - 3, y, rh, cy);
          layout.ctrlRows[i] = [ox + x * mu, oy + y * mu, rw * mu, rh * mu];
        }
        layout.back = btn('BACK', tall ? 124 : 144, tall ? 64 : 86, !touch, LESSON_BACK, COL.white);
        if (!tall) text(touch ? 'TAP BACK FOR THE LESSONS' : 'ESC: BACK TO THE LESSONS', 244, by + 8, COL.dim, 0);
        return;
      }
      text('LESSONS', 8, 7, COL.cyan, 1);
      const count = t.learned + '/' + n + ' LEARNED';
      text(count, W - 8 - count.length * 6, 8, COL.dim, 0);
      layout.rows.length = n;
      for (let i = 0; i < n; i++) {
        const l = t.lessons[i], col = tall ? 0 : (i / 10) | 0, row = tall ? i : i % 10;
        const x = tall ? 3 : 6 + col * 206, y = 21 + row * rh, sel = i === cursor && !touch;
        const st = t.status(l.id);
        rect(x, y, rw, rh - 1, 2, sel ? COL.orange : 0x101a2a, sel ? 0.28 : (row & 1) ? 0.65 : 0.35);
        const cy = y + ((rh - 1 - 7) >> 1);
        // the mark
        ui.frame(ox + (x + 2) * mu, oy + (cy - 1) * mu, 9 * mu, 9 * mu, mu, mu, st === 'done' ? COL.green : st === 'skip' ? COL.yellow : st === 'active' ? COL.orange : COL.faint, 1);
        if (st === 'done') { rect(x + 3, cy, 7, 7, 1, COL.green, 1); rect(x + 4, cy + 3, 2, 2, 0, COL.void, 1); rect(x + 5, cy + 4, 2, 2, 0, COL.void, 1); rect(x + 6, cy + 3, 2, 2, 0, COL.void, 1); rect(x + 7, cy + 2, 2, 2, 0, COL.void, 1); rect(x + 8, cy + 1, 1, 2, 0, COL.void, 1); }
        else if (st === 'skip') rect(x + 4, cy + 3, 5, 1, 0, COL.yellow, 1);
        else if (st === 'active') text('>', x + 4, cy, COL.orange);
        text(l.name, x + 15, cy, st === 'locked' ? COL.dim : st === 'done' ? COL.text : COL.white);
        // the key, or the buttons
        if (!touch) {
          const s = texts[i].kb;
          text(s, x + rw - 4 - (s.length * 6 - 1), cy, st === 'locked' ? COL.dim : COL.yellow);
        } else drawTouch(ui, text, rect, ox, oy, mu, l.touch, x + rw - 3, y, rh, cy);
        const hx = ox + x * mu, hy = oy + y * mu, hw = rw * mu, hh = rh * mu;
        layout.rows[i] = [hx, hy, hw, hh];
        addHit(hx, hy, hw, hh, i);
      }
      // wave 1C: CONTROLS between the switch and BACK (the switch reads TUTOR on a phone held upright, for room)
      const on = t.off ? (tall ? 'TUTOR: OFF' : 'TUTORIAL: OFF') : (tall ? 'TUTOR: ON' : 'TUTORIAL: ON');
      layout.toggle = btn(on, tall ? 3 : 6, tall ? 68 : 106, cursor === n + 1 && !touch, LESSON_TOGGLE, t.off ? COL.yellow : COL.green);
      layout.controls = btn('CONTROLS', tall ? 74 : 116, tall ? 64 : 78, cursor === n && !touch, LESSON_CONTROLS, COL.cyan);
      layout.back = btn('BACK', tall ? 141 : 198, tall ? 50 : 52, cursor === n + 2 && !touch, LESSON_BACK, COL.white);
      const other = OTHER[touch ? 'touch' : o.device && o.device() === 'pad' ? 'pad' : 'kb'];
      layout.other = other;
      if (tall) { text(other[0], 6, by + 30, COL.dim, 0); text(other[1], 6, by + 40, COL.dim, 0); }
      else { text(other[0], 256, by + 3, COL.text, 0); text(other[1], 256, by + 13, COL.yellow, 0); }
      const hint = touch ? 'TAP A LESSON TO PLAY IT' : 'SPACE: PLAY IT   ESC: BACK';
      if (!tall) text(hint, 96, 8, PAL.faint, 0);
    },
  };
  return page;
}
