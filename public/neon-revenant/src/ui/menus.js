// ui/menus.js: title, pause, death and settings screens. Lane O. Spec: CONTRACTS "Lane O", G17.
//
// Drawn through ui/draw.js into BATCH.HUD, after the HUD, at backbuffer resolution.
//   title    NEON REVENANT, START RUN / SETTINGS, and the full controls list built from
//            config.BINDINGS (keyboard and gamepad)
//   pause    RESUME / RESTART RUN / SETTINGS / QUIT TO TITLE
//   death    run stats (menus.stats) and NEW RUN / TITLE
//   options  VOLUME (0..10) and QUALITY (contracts.QUALITY_NAMES), kept in the 'settings' save
//   map      the room map (MAP key), painted by ui/hud.js through ui.mapOverlay; holds the sim
//   collector, shop, scroll: not built; they open a one-line stub so callers do not break.
//
// Keys: UP / DOWN move, LEFT / RIGHT change a value, JUMP, MELEE, INTERACT or Enter confirm,
// PAUSE goes back (and opens the pause screen when nothing is open), MAP opens and closes the
// map. Moving, confirming and going back make their own sounds (audio/cues.js). The run-complete
// screen is drawWin(ticks), for the caller that owns the win state. update() is called once
// per tick after input.sample(); it returns true while a screen is open (the sim should not
// step). All strings are made in createMenus; update and draw make none.

import { ACTION, QUALITY_NAMES } from '../contracts.js';
import { BINDINGS, TICK_RATE } from '../config.js';
import { ICON } from './icons.js';
import { cue } from '../audio/cues.js';

const COL = Object.freeze({
  void: 0x05070d, panel: 0x0a0e16, line: 0x4a5868, text: 0xcfd8e3, dim: 0x8a97a8, white: 0xffffff,
  cyan: 0x35d6e8, magenta: 0xff3fd0, orange: 0xff7a1a, yellow: 0xffd75a, red: 0xff3340, green: 0x3dff8a, purple: 0x7a3cff,
});

const KEY_NAMES = {
  Space: 'SPACE', ShiftLeft: 'L-SHIFT', ShiftRight: 'R-SHIFT', ControlLeft: 'L-CTRL', ControlRight: 'R-CTRL',
  Escape: 'ESC', Tab: 'TAB', Enter: 'ENTER', ArrowLeft: '<', ArrowRight: '>', ArrowUp: '^', ArrowDown: 'v',
  Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB',
};
const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'BACK', 'START', 'LS', 'RS', 'D-UP', 'D-DOWN', 'D-LEFT', 'D-RIGHT'];

/** Display name of a KeyboardEvent.code or mouse button name. */
export function keyName(code) {
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code.toUpperCase();
}

/**
 * The controls list: one row per verb, built from the bindings. Pure.
 * @returns {{label:string, kb:string, pad:string}[]}
 */
export function controlRows(bindings) {
  const b = bindings || BINDINGS;
  const groups = [
    ['MOVE', [ACTION.LEFT, ACTION.RIGHT], 'STICK or D-PAD'],
    ['CLIMB / DROP', [ACTION.UP, ACTION.DOWN], 'STICK or D-PAD'],
    ['JUMP', [ACTION.JUMP]], ['ROLL', [ACTION.ROLL]], ['MELEE', [ACTION.MELEE]], ['RANGED', [ACTION.RANGED]],
    ['PARRY', [ACTION.PARRY]], ['SKILL 1', [ACTION.SKILL1]], ['SKILL 2', [ACTION.SKILL2]], ['MEDKIT', [ACTION.MEDKIT]],
    ['INTERACT', [ACTION.INTERACT]], ['MAP', [ACTION.MAP]], ['PAUSE', [ACTION.PAUSE]],
  ];
  const rows = [];
  for (const [label, actions, padText] of groups) {
    let alts = 0;
    for (const a of actions) alts = Math.max(alts, b.kb[a].length);
    const parts = [];
    for (let j = 0; j < alts; j++) {
      const names = [];
      for (const a of actions) if (b.kb[a][j]) names.push(keyName(b.kb[a][j]));
      if (names.length) parts.push(names.join(' '));
    }
    let pad = padText;
    if (!pad) {
      const names = [];
      for (const a of actions) for (const i of b.pad[a]) names.push(PAD_NAMES[i] || 'B' + i);
      pad = names.join(' or ');
    }
    rows.push({ label, kb: parts.join(' or '), pad });
  }
  return rows;
}

const SCREENS = {
  title: ['START RUN', 'SETTINGS'],
  pause: ['RESUME', 'RESTART RUN', 'SETTINGS', 'QUIT TO TITLE'],
  death: ['NEW RUN', 'TITLE'],
  options: ['VOLUME', 'QUALITY', 'BACK'],
  map: ['CLOSE'], collector: ['BACK'], shop: ['BACK'], scroll: ['BACK'],
};
const STUB_TITLE = { collector: 'COLLECTOR', shop: 'SHOP', scroll: 'STAT CHIP' };
const MAX_STACK = 4;

/**
 * @param {object} font ui/font.js font
 * @param {object} input core/input.js input
 * @param {object|null} save core/save.js: the module (loadSave, writeSave) or a store (load, write); null keeps settings in memory
 * @param {object} ui ui/draw.js createUi(...)
 * @param {{onStart?:Function, onResume?:Function, onRestart?:Function, onTitle?:Function,
 *          onVolume?:(v:number)=>void, onQuality?:(name:string)=>void, bindings?:object,
 *          keyTarget?:object, pauseKey?:boolean}} [opts]
 * @returns {Menus}
 */
export function createMenus(font, input, save, ui, opts) {
  const o = opts || {};
  const rows = controlRows(o.bindings);
  const stack = new Array(MAX_STACK).fill('');
  const cursors = new Int8Array(MAX_STACK);
  let depth = 0, frame = 0, enterLatch = 0;

  const load = save ? (save.loadSave || save.load) : null;
  const write = save ? (save.writeSave || save.write) : null;
  const defaults = { volume: 0.8, quality: 'medium' };
  let settings = defaults;
  try { if (load) settings = load.call(save, 'settings', defaults) || defaults; } catch (_) { settings = defaults; }
  let volume = Math.max(0, Math.min(10, Math.round((settings.volume === undefined ? 0.8 : settings.volume) * 10)));
  let quality = Math.max(0, QUALITY_NAMES.indexOf(settings.quality));
  const stored = { volume: volume / 10, quality: QUALITY_NAMES[quality] };

  const keyTarget = o.keyTarget !== undefined ? o.keyTarget : (typeof window !== 'undefined' ? window : null);
  const onKey = (e) => { if (depth > 0 && (e.code === 'Enter' || e.code === 'NumpadEnter')) enterLatch = 1; };
  if (keyTarget && keyTarget.addEventListener) keyTarget.addEventListener('keydown', onKey);

  function persist() {
    stored.volume = volume / 10; stored.quality = QUALITY_NAMES[quality];
    try { if (write) write.call(save, 'settings', stored); } catch (_) { /* storage may be blocked */ }
  }
  function call(fn, a) { if (typeof fn === 'function') fn(a); }
  function eat(action) { if (input.consume) input.consume(action); }

  function changeValue(item, dir) {
    if (item === 0) {
      const v = Math.max(0, Math.min(10, volume + dir));
      if (v !== volume) { volume = v; persist(); call(o.onVolume, volume / 10); cue.move(); }
    } else if (item === 1) {
      quality = (quality + dir + QUALITY_NAMES.length) % QUALITY_NAMES.length;
      persist(); call(o.onQuality, QUALITY_NAMES[quality]); cue.move();
    }
  }

  function confirm(name, item) {
    if (name === 'options' && item !== 2) { changeValue(item, 1); return; }
    cue.select();
    if (name === 'title') {
      if (item === 0) { menus.close(); call(o.onStart); } else menus.open('options');
    } else if (name === 'pause') {
      if (item === 0) { menus.close(); call(o.onResume); }
      else if (item === 1) { menus.close(); call(o.onRestart); }
      else if (item === 2) menus.open('options');
      else { depth = 0; menus.open('title'); call(o.onTitle); }
    } else if (name === 'death') {
      if (item === 0) { menus.close(); call(o.onRestart); }
      else { depth = 0; menus.open('title'); call(o.onTitle); }
    } else if (name === 'options') back(true);
    else back(true);
  }

  function back(quiet) {
    const name = stack[depth - 1];
    if (name === 'title' || name === 'death') return;
    if (!quiet) cue.back();
    depth--;
    if (depth === 0 && name === 'pause') call(o.onResume);
  }

  // ---- drawing helpers
  function center(s, cx, y, rgb, size, scale, alpha) { return ui.text(s, Math.round(cx - font.width(s, size, scale) / 2), y, rgb, size, scale, alpha); }
  function dim(alpha, rgb) { ui.rect(0, 0, ui.backW, ui.backH, 0, rgb === undefined ? COL.void : rgb, alpha); }

  function drawItems(name, x, y, u, s) {
    const items = SCREENS[name], cur = cursors[depth - 1];
    const lh = 16 * s;
    for (let i = 0; i < items.length; i++) {
      const iy = y + i * lh, sel = i === cur;
      if (sel) {
        ui.rect(x - 6 * s, iy - 3 * s, 150 * s, 15 * s, 2 * s, COL.orange, 0.16);
        ui.rect(x - 6 * s, iy - 3 * s, 2 * s, 15 * s, 0, COL.orange, 1);
        if ((frame >> 4) & 1) ui.text('>', x + 136 * s, iy, COL.orange, 1, s);
      }
      ui.text(items[i], x, iy, sel ? COL.white : COL.dim, 1, s);
      if (name === 'options' && i === 0) {
        for (let k = 0; k < 10; k++) ui.rect(x + (64 + k * 7) * s, iy + s, 5 * s, 7 * s, s, k < volume ? COL.cyan : COL.line, 1);
      } else if (name === 'options' && i === 1) {
        ui.text(QUALITY_NAMES[quality], x + 64 * s, iy, COL.cyan, 1, s);
      }
    }
    return y + items.length * lh;
  }

  function drawControls(x, y, w, u) {
    const lh = 11 * u, h = (rows.length + 3) * lh + 8 * u;
    ui.rect(x, y, w, h, 5 * u, COL.panel, 0.88);
    ui.frame(x, y, w, h, 5 * u, u, COL.line, 1);
    const c0 = x + 10 * u, c1 = c0 + 86 * u, c2 = c1 + Math.max(120 * u, Math.round((w - 96 * u) * 0.52));
    let ry = y + 8 * u;
    ui.text('CONTROLS', c0, ry, COL.cyan, 0, u);
    ui.text('KEYBOARD', c1, ry, COL.dim, 0, u);
    ui.text('GAMEPAD', c2, ry, COL.dim, 0, u);
    ry += lh;
    ui.rect(c0, ry - 3 * u, w - 20 * u, u, 0, COL.line, 1);
    for (let i = 0; i < rows.length; i++) {
      ui.text(rows[i].label, c0, ry, COL.text, 0, u);
      ui.text(rows[i].kb, c1, ry, COL.yellow, 0, u);
      ui.text(rows[i].pad, c2, ry, COL.yellow, 0, u, 0.8);
      ry += lh;
    }
    ui.text('E: interact or skill 2.  ^ + JUMP climbs a ledge.  v + JUMP drops.', c0, ry + 3 * u, COL.dim, 0, u);
    return h;
  }

  function footer(u) {
    center('^ v select    SPACE / ENTER confirm    ESC back', (ui.left + ui.right) / 2, ui.bottom - 14 * u, COL.dim, 0, u);
  }

  function drawTitle(u) {
    const L = ui.left, R = ui.right, T = ui.top, B = ui.bottom, W = R - L, H = B - T;
    dim(0.74);
    let ts = Math.floor(W * 0.5 / 104);
    if (ts > 6 * u) ts = 6 * u;
    if (ts < 1) ts = 1;
    const tw = 13 * 8 * ts, tx = Math.round((L + R - tw) / 2), ty = T + Math.round(H * 0.09);
    ui.text('NEON', tx + ts, ty + ts, COL.magenta, 1, ts, 0.55);
    ui.text('REVENANT', tx + 5 * 8 * ts + ts, ty + ts, COL.magenta, 1, ts, 0.55);
    ui.text('NEON', tx, ty, COL.cyan, 1, ts);
    ui.text('REVENANT', tx + 5 * 8 * ts, ty, COL.orange, 1, ts);
    const ly = ty + 11 * ts + 2 * u;
    ui.rect(tx, ly, Math.round(tw * 0.36), 2 * u, 0, COL.cyan, 1);
    ui.rect(tx + Math.round(tw * 0.36), ly, tw - Math.round(tw * 0.36), 2 * u, 0, COL.orange, 1);
    center('A CYBERPUNK ROGUELIKE.  THE CITY REMEMBERS YOU.', (L + R) / 2, ly + 8 * u, COL.dim, 0, u);
    const top = ly + 30 * u;
    const narrow = W < 560 * u;
    const mx = L + Math.round(W * (narrow ? 0.06 : 0.1));
    ui.icon(ICON.PORTRAIT0 + ((frame >> 3) & 3), mx - 6 * u, top, 2 * u, 0xffffff, 1);
    ui.frame(mx - 8 * u, top - 2 * u, 56 * u, 56 * u, 4 * u, 2 * u, COL.line, 1);
    drawItems('title', mx, top + 66 * u, u, 2 * u > 1 && !narrow ? 2 * u : u);
    const cx = narrow ? L + Math.round(W * 0.42) : L + Math.round(W * 0.42);
    drawControls(cx, top - 2 * u, R - Math.round(W * 0.05) - cx, u);
    footer(u);
  }

  function drawPanel(title, titleCol, w, h, u, titleScale) {
    const x = (ui.left + ui.right - w) >> 1, y = (ui.top + ui.bottom - h) >> 1;
    ui.rect(x, y, w, h, 6 * u, COL.panel, 0.94);
    ui.frame(x, y, w, h, 6 * u, 2 * u, COL.line, 1);
    ui.rect(x + 2 * u, y + 2 * u, w - 4 * u, 3 * u, 0, titleCol, 1);
    center(title, (ui.left + ui.right) / 2, y + 16 * u, titleCol, 1, (titleScale || 3) * u);
    return y;
  }

  function statRow(label, x, y, w, u) {
    ui.text(label, x, y, COL.dim, 0, u);
    ui.rect(x, y + 9 * u, w, u, 0, COL.line, 0.6);
  }

  function drawDeath(u) {
    dim(0.72, 0x12040a);
    const w = 300 * u, h = 220 * u;
    const y = drawPanel('SIGNAL LOST', COL.red, w, h, u);
    const x = ((ui.left + ui.right - w) >> 1) + 24 * u, cw = w - 48 * u;
    const ry = drawStats(x, y + 58 * u, cw, u);
    drawItems('death', x + 30 * u, ry + 24 * u, u, u > 1 ? u : 1);
    footer(u);
  }

  /** The run-complete screen: the stats of the run (menus.stats) and the way out. */
  function drawWinScreen(ticks, u) {
    dim(0.8);
    const w = 300 * u, h = 192 * u;
    const y = drawPanel('RUN COMPLETE', COL.cyan, w, h, u, 2);
    const x = ((ui.left + ui.right - w) >> 1) + 24 * u, cw = w - 48 * u;
    center('SCAFFOLD ROW IS BEHIND YOU.', (ui.left + ui.right) / 2, y + 45 * u, COL.dim, 0, u);
    const ry = drawStats(x, y + 62 * u, cw, u);
    const ready = ticks > 45, by = ry + 24 * u, bw = 210 * u, bx = (ui.left + ui.right - bw) >> 1;
    ui.rect(bx, by - 5 * u, bw, 19 * u, 3 * u, COL.orange, ready ? 0.2 : 0.06);
    ui.frame(bx, by - 5 * u, bw, 19 * u, 3 * u, u, COL.orange, ready ? (((ticks >> 4) & 1) ? 1 : 0.65) : 0.3);
    center('SPACE: BACK TO THE TITLE', (ui.left + ui.right) / 2, by + u, ready ? COL.white : COL.dim, 0, u);
  }

  /** The six run numbers of the death and run-complete screens. Returns the y of the last row. */
  function drawStats(x, y, cw, u) {
    const rx = x + cw, st = menus.stats;
    let ry = y;
    const secs = Math.floor((st.timeTicks > 0 ? st.timeTicks : 0) / TICK_RATE), mm = Math.floor(secs / 60), ss = secs % 60;
    statRow('RUN TIME', x, ry, cw, u);
    let tx = rx - font.numberWidth(mm, 0, u, 2) - font.numberWidth(ss, 0, u, 2) - 3 * font.advance(0, u) + u;
    tx = ui.number(mm, tx, ry, COL.white, 0, u, 2); tx = ui.text(':', tx, ry, COL.white, 0, u); ui.number(ss, tx, ry, COL.white, 0, u, 2);
    ry += 14 * u; statRow('KILLS', x, ry, cw, u); ui.number(st.kills, rx - font.numberWidth(st.kills, 0, u, 1), ry, COL.red, 0, u, 1);
    ry += 14 * u; statRow('ROOMS CLEARED', x, ry, cw, u); ui.number(st.rooms, rx - font.numberWidth(st.rooms, 0, u, 1), ry, COL.white, 0, u, 1);
    ry += 14 * u; statRow('BITS', x, ry, cw, u); ui.number(st.bits, rx - font.numberWidth(st.bits, 0, u, 1), ry, COL.yellow, 0, u, 1);
    ry += 14 * u; statRow('NEURAL CELLS BANKED', x, ry, cw, u); ui.number(st.cells, rx - font.numberWidth(st.cells, 0, u, 1), ry, COL.cyan, 0, u, 1);
    ry += 14 * u; statRow('SEED', x, ry, cw, u); ui.number(st.seed, rx - font.numberWidth(st.seed, 0, u, 1), ry, COL.dim, 0, u, 1);
    return ry;
  }

  const menus = {
    /** Numbers for the death screen. Set the fields; the object is never replaced. */
    stats: { timeTicks: 0, kills: 0, rooms: 0, bits: 0, cells: 0, seed: 0 },
    /** Name of the open screen, '' when none. */
    get active() { return depth > 0 ? stack[depth - 1] : ''; },
    /** True while the title is up: the HUD should not be drawn under it. */
    get hidesHud() { return depth > 0 && stack[0] === 'title'; },
    get volume() { return volume / 10; },
    get quality() { return QUALITY_NAMES[quality]; },
    rows,

    /** Open a screen on top of the current one. */
    open(name) {
      if (!SCREENS[name]) throw new Error(`menus: unknown screen '${name}'`);
      if (depth > 0 && stack[depth - 1] === name) return;
      if (depth >= MAX_STACK) depth = MAX_STACK - 1;
      stack[depth] = name; cursors[depth] = 0; depth++;
      enterLatch = 0;
    },
    /** Close every screen. */
    close() { depth = 0; enterLatch = 0; },

    /** The run-complete screen, `ticks` since the win (the exit hint lights after 45). Same call site as draw(). */
    drawWin(ticks) { if (ui.layer) drawWinScreen(ticks, ui.u); },

    /** Once per tick, after input.sample(). Returns true while a screen is open. */
    update() {
      if (depth === 0) {
        if (o.pauseKey !== false && input.pressed(ACTION.PAUSE)) { eat(ACTION.PAUSE); menus.open('pause'); cue.select(); return true; }
        if (o.mapKey !== false && input.pressed(ACTION.MAP)) { eat(ACTION.MAP); menus.open('map'); cue.select(); return true; }
        return false;
      }
      const name = stack[depth - 1], n = SCREENS[name].length, d = depth - 1;
      if (input.pressed(ACTION.UP)) { cursors[d] = (cursors[d] + n - 1) % n; eat(ACTION.UP); if (n > 1) cue.move(); }
      if (input.pressed(ACTION.DOWN)) { cursors[d] = (cursors[d] + 1) % n; eat(ACTION.DOWN); if (n > 1) cue.move(); }
      if (name === 'map' && input.pressed(ACTION.MAP)) { eat(ACTION.MAP); enterLatch = 0; back(); return depth > 0; }
      if (name === 'options') {
        if (input.pressed(ACTION.LEFT)) { changeValue(cursors[d], -1); eat(ACTION.LEFT); }
        if (input.pressed(ACTION.RIGHT)) { changeValue(cursors[d], 1); eat(ACTION.RIGHT); }
      }
      let ok = enterLatch === 1;
      enterLatch = 0;
      if (input.pressed(ACTION.JUMP)) { ok = true; eat(ACTION.JUMP); }
      if (input.pressed(ACTION.MELEE)) { ok = true; eat(ACTION.MELEE); }
      if (input.pressed(ACTION.INTERACT)) { ok = true; eat(ACTION.INTERACT); eat(ACTION.SKILL2); }
      if (ok) confirm(name, cursors[d]);
      else if (input.pressed(ACTION.PAUSE)) { eat(ACTION.PAUSE); back(); }
      return depth > 0;
    },

    /** Push the open screen. Call inside the 'hud' drawer after hud.draw, before ui.flush. */
    draw(view) {
      frame++;
      if (depth === 0 || !ui.layer) return;
      const u = ui.u, name = stack[depth - 1];
      if (name === 'title') drawTitle(u);
      else if (name === 'death') drawDeath(u);
      else if (name === 'map') { if (ui.mapOverlay) ui.mapOverlay(); }
      else if (name === 'pause') {
        dim(0.6);
        const w = 240 * u, h = 170 * u, y = drawPanel('PAUSED', COL.cyan, w, h, u);
        drawItems('pause', ((ui.left + ui.right - w) >> 1) + 40 * u, y + 62 * u, u, u > 1 ? u : 1);
        footer(u);
      } else if (name === 'options') {
        dim(stack[0] === 'title' ? 0.86 : 0.7);
        const w = 300 * u, h = 150 * u, y = drawPanel('SETTINGS', COL.cyan, w, h, u);
        drawItems('options', ((ui.left + ui.right - w) >> 1) + 40 * u, y + 62 * u, u, u > 1 ? u : 1);
        center('< > change', (ui.left + ui.right) / 2, y + h - 16 * u, COL.dim, 0, u);
        footer(u);
      } else {
        dim(0.7);
        const w = 260 * u, h = 110 * u, y = drawPanel(STUB_TITLE[name], COL.purple, w, h, u);
        center('Not built in this wave.', (ui.left + ui.right) / 2, y + 52 * u, COL.dim, 0, u);
        drawItems(name, ((ui.left + ui.right - w) >> 1) + 40 * u, y + 74 * u, u, u > 1 ? u : 1);
      }
    },

    destroy() { if (keyTarget && keyTarget.removeEventListener) keyTarget.removeEventListener('keydown', onKey); },
  };
  return menus;
}
