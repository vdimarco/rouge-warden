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
//
// Compact layout: on a touch device, or in a view narrower than 470 HUD units, the screens are
// drawn against the whole backbuffer in a 320x170 design at the largest whole scale, with large
// buttons. tap(fx, fy) (canvas fractions) presses them; it is applied by the next update().
// In a browser createMenus also makes the on-screen controls (ui/touch.js), so main.js needs no
// wiring; opts.touch === false leaves them out.

import { ACTION, QUALITY_NAMES } from '../contracts.js';
import { BINDINGS, TICK_RATE } from '../config.js';
import { ICON } from './icons.js';
import { cue } from '../audio/cues.js';
import { createTouch } from './touch.js';
import { PAL, panel as stylePanel, button as styleButton, title as styleTitle, menuUnit } from './style.js';
import { SPEAKERS } from './speech.js';
import { CODE_TAB } from './codex.js';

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
    ['JUMP / AIR+DOWN SLAM', [ACTION.JUMP]], ['ROLL', [ACTION.ROLL]], ['MELEE', [ACTION.MELEE]], ['RANGED', [ACTION.RANGED]],
    ['PARRY', [ACTION.PARRY]], ['SKILL 1', [ACTION.SKILL1]], ['SKILL 2', [ACTION.SKILL2]], ['OVERDRIVE', [ACTION.ULT]], ['MEDKIT', [ACTION.MEDKIT]],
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
  pause: ['RESUME', 'RESTART RUN', 'SETTINGS', 'QUIT TO TITLE', 'CODEX', 'LESSONS'],
  codex: ['BACK'],
  lessons: ['BACK'],                  // lane TUTOR: ui/lessons.js draws it and keeps its own cursor
  death: ['NEW RUN', 'TITLE'],
  options: ['VOLUME', 'QUALITY', 'BACK'],
  map: ['CLOSE'], collector: ['BACK'], shop: ['BACK'], scroll: ['BACK'],
};
const CODEX_KEYS = [[ACTION.LEFT, 'l'], [ACTION.RIGHT, 'r'], [ACTION.UP, 'u'], [ACTION.DOWN, 'd']];
const STUB_TITLE = { collector: 'COLLECTOR', shop: 'SHOP', scroll: 'STAT CHIP' };
const MAX_STACK = 4;
/** The compact layout: design size in units, and the view width (HUD units) under which it is used. */
const CW = 320, CH = 170, NARROW_W = 470;
const MAX_HITS = 32, HIT_VOL_DOWN = 10, HIT_VOL_UP = 11, HIT_HEAT_DOWN = 12, HIT_HEAT_UP = 13;
/** A click on volume bar k (0..9) sets the volume to k + 1 (or 0, on the first bar when it is the only one lit). */
const HIT_VOL_BAR = 40;
const HELP_TOUCH = ['LEFT THUMB: move.  Up climbs, down + JUMP drops.', 'RIGHT THUMB: jump, roll, saber, shot, parry.'];
const HELP_KEYS = ['A D move  SPACE jump  SHIFT roll  J saber', 'K shot  L parry  Q nade  R medkit  E use  ESC menu'];
// Wave 1C: the cold open's line, and the line under the logo (also the title's default sub line)
const COLD_KEYS = 'PRESS ANY KEY', COLD_TOUCH = 'TAP TO PLAY', TAGLINE = 'A CYBERPUNK ROGUELIKE.  THE CITY REMEMBERS YOU.';

/**
 * @param {object} font ui/font.js font
 * @param {object} input core/input.js input
 * @param {object|null} save core/save.js: the module (loadSave, writeSave) or a store (load, write); null keeps settings in memory
 * @param {object} ui ui/draw.js createUi(...)
 * @param {{onStart?:Function, onResume?:Function, onRestart?:Function, onTitle?:Function,
 *          onVolume?:(v:number)=>void, onQuality?:(name:string)=>void, bindings?:object,
 *          keyTarget?:object, pauseKey?:boolean, touch?:boolean,
 *          heat?:{max:()=>number, get:()=>number, set:(n:number)=>void}}} [opts]
 *        heat (jam build): once a heat is unlocked, the title's START RUN shows it and LEFT / RIGHT change it.
 * @returns {Menus}
 */
export function createMenus(font, input, save, ui, opts) {
  const o = opts || {};
  const rows = controlRows(o.bindings);
  // Jam build: the heat the next run starts at, once one is open. Made once (draw makes no strings): the compact
  // START RUN button's label, and the wide title's two lines under its items (the heat, the rule it adds).
  const HEAT_LABELS = [], HEAT_LINES = [], HEAT_RULE = ['NO RULES', 'HEAVY HANDS', '+ IRON SKIN', '+ RUSHED BOSSES', '+ NO MEDKITS', '+ GLASS CORE'];
  for (let h = 0; h <= 5; h++) { HEAT_LABELS.push('START RUN  < HEAT ' + h + ' >'); HEAT_LINES.push('< HEAT ' + h + ' >'); }
  const heatOn = () => !!(o.heat && (o.heat.max() | 0) > 0);
  const heatNow = () => Math.max(0, Math.min(5, o.heat.get() | 0));
  const stack = new Array(MAX_STACK).fill('');
  const cursors = new Int8Array(MAX_STACK);
  let depth = 0, frame = 0, enterLatch = 0;
  let touch = null, tapOn = 0, tapX = 0, tapY = 0, winDrawn = false, winUp = false;
  const hits = new Int32Array(MAX_HITS * 5);   // x, y, w, h, code: the buttons of the last compact draw
  let hitCount = 0, hitScreen = '';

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

  // Lane TUTOR (FIX9): on the lessons page the mouse presses what it points at (as a tap does). The left button
  // is also MELEE, which would otherwise confirm the keyboard cursor. Merge: the pause menu and the codex too,
  // so that CODEX, its ARMORY tab and LESSONS can be reached by mouse (a click used to confirm the cursor).
  let clicked = false;
  // Play-test (2026-12-04): the settings, title and death screens take the mouse too.
  const MOUSE_PAGES = { pause: true, codex: true, lessons: true, options: true, title: true, death: true };
  const onMouse = (e) => {
    if (e.button !== 0 || depth === 0 || !MOUSE_PAGES[stack[depth - 1]]) return;
    const c = typeof document !== 'undefined' ? document.getElementById('game') : null, r = c ? c.getBoundingClientRect() : null;
    if (!r || !(r.width > 0)) return;
    menus.tap((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    clicked = true;
  };
  if (keyTarget && keyTarget.addEventListener) keyTarget.addEventListener('mousedown', onMouse);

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
      else if (item === 4) { if (o.codex) o.codex.open(); menus.open('codex'); }
      else if (item === 5) { if (o.lessons) { o.lessons.open(); menus.open('lessons'); } }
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

  /** Lane TUTOR: what a press on the lessons page asks for: 'close' back to the game, 'back', or '' (stay). */
  function lessonResult(r) {
    if (r === 'close') { cue.select(); depth = 0; call(o.onResume); }
    else if (r === 'back') back();
    else cue.move();
  }

  /** Apply a pending tap to the buttons of the screen as last drawn. */
  function applyTap() {
    tapOn = 0;
    const name = stack[depth - 1], d = depth - 1;
    if (name === 'map' || STUB_TITLE[name]) { enterLatch = 0; back(); return; }
    if (hitScreen !== name) return;
    for (let i = 0; i < hitCount; i++) {
      const o5 = i * 5;
      if (tapX < hits[o5] || tapY < hits[o5 + 1] || tapX >= hits[o5] + hits[o5 + 2] || tapY >= hits[o5 + 1] + hits[o5 + 3]) continue;
      const code = hits[o5 + 4];
      if (name === 'lessons') lessonResult(o.lessons.press(code));
      else if (code === HIT_VOL_DOWN || code === HIT_VOL_UP) { cursors[d] = 0; changeValue(0, code === HIT_VOL_UP ? 1 : -1); }
      else if ((code === HIT_HEAT_DOWN || code === HIT_HEAT_UP) && heatOn()) {
        const h = heatNow(), to = code === HIT_HEAT_UP ? Math.min(o.heat.max() | 0, h + 1) : Math.max(0, h - 1);
        cursors[d] = 0; if (to !== h) { o.heat.set(to); cue.move(); }
      }
      else if (name === 'options' && code >= HIT_VOL_BAR && code < HIT_VOL_BAR + 10) {
        const k = code - HIT_VOL_BAR, want = k === 0 && volume === 1 ? 0 : k + 1;
        cursors[d] = 0; changeValue(0, want - volume);
      }
      else if (name === 'codex' && code >= CODE_TAB) { if (o.codex) o.codex.tapCode(code); cue.move(); }
      else { cursors[d] = code; confirm(name, code); }
      return;
    }
  }

  // ---- drawing helpers
  const isTouch = () => !!(touch && touch.active);
  const isCompact = () => isTouch() || ui.right - ui.left < NARROW_W * ui.u;

  // ---- compact layout (touch and narrow views)
  let mu = 1, ox = 0, oy = 0;
  function compactBegin(alpha, rgb) {
    dim(alpha, rgb);
    mu = Math.max(1, Math.floor(Math.min(ui.backW / CW, ui.backH / CH)));
    ox = (ui.backW - CW * mu) >> 1; oy = (ui.backH - CH * mu) >> 1;
  }
  function cText(s, x, y, rgb, size, scale, alpha) { center(s, ox + x * mu, oy + y * mu, rgb, size, scale * mu, alpha); }
  function addHit(x, y, w, h, code) { addHitPx(ox + x * mu, oy + y * mu, w * mu, h * mu, code); }
  /** A hit rectangle in backbuffer px. */
  function addHitPx(x, y, w, h, code) {
    if (hitCount >= MAX_HITS) return;
    const o5 = hitCount++ * 5;
    hits[o5] = x; hits[o5 + 1] = y; hits[o5 + 2] = w; hits[o5 + 3] = h; hits[o5 + 4] = code;
  }
  /** A button in design units. `code` is the item it presses; `sel` highlights it. */
  function button(label, x, y, w, h, code, sel) {
    styleButton(ui, ox + x * mu, oy + y * mu, w * mu, h * mu, mu, sel, COL.orange);
    cText(label, x + w / 2, y + (h - 9) / 2, sel ? COL.white : COL.text, 1, 1);
    addHit(x, y, w, h, code);
  }
  function cPanel(title, titleCol, x, y, w, h) {
    stylePanel(ui, ox + x * mu, oy + y * mu, w * mu, h * mu, mu, titleCol, 0.94);
    styleTitle(ui, font, title, ox + (CW / 2) * mu, oy + (y + 8) * mu, 1, 2 * mu, mu, titleCol, 1);
  }
  function cStat(label, x, y, value, rgb, minDigits) {
    ui.text(label, ox + x * mu, oy + y * mu, COL.dim, 0, mu);
    ui.number(value, ox + (x + 136) * mu - font.numberWidth(value, 0, mu, minDigits), oy + y * mu, rgb, 0, mu, minDigits);
    ui.rect(ox + x * mu, oy + (y + 9) * mu, 136 * mu, mu, 0, COL.line, 0.6);
  }
  /** The six run numbers in two columns, from design row y. */
  function cStats(y) {
    const st = menus.stats, secs = Math.floor((st.timeTicks > 0 ? st.timeTicks : 0) / TICK_RATE), mm = Math.floor(secs / 60), ss = secs % 60;
    cStat('RUN TIME (SEC)', 18, y, mm * 60 + ss, COL.white, 1);
    cStat('KILLS', 18, y + 14, st.kills, COL.red, 1);
    cStat('ROOMS CLEARED', 18, y + 28, st.rooms, COL.white, 1);
    cStat('BITS', 166, y, st.bits, COL.yellow, 1);
    cStat('NEURAL CELLS BANKED', 166, y + 14, st.cells, COL.cyan, 1);
    if (st.heat > 0) cStat('HEAT', 166, y + 28, st.heat, COL.orange, 1); else cStat('SEED', 166, y + 28, st.seed, COL.dim, 1);
  }

  function compactTitle() {
    compactBegin(0.74);
    const ts = 2 * mu, tw = 13 * 8 * ts, tx = ox + ((CW * mu - tw) >> 1), ty = oy + 8 * mu;
    ui.text('NEON', tx + ts, ty + ts, COL.magenta, 1, ts, 0.55);
    ui.text('REVENANT', tx + 5 * 8 * ts + ts, ty + ts, COL.magenta, 1, ts, 0.55);
    ui.text('NEON', tx, ty, COL.cyan, 1, ts);
    ui.text('REVENANT', tx + 5 * 8 * ts, ty, COL.orange, 1, ts);
    ui.rect(tx, oy + 29 * mu, Math.round(tw * 0.36), mu, 0, COL.cyan, 1);
    ui.rect(tx + Math.round(tw * 0.36), oy + 29 * mu, tw - Math.round(tw * 0.36), mu, 0, COL.orange, 1);
    cText(menus.subline || 'A CYBERPUNK ROGUELIKE.  THE CITY REMEMBERS YOU.', CW / 2, 35, COL.dim, 0, 1);
    ui.icon(ICON.PORTRAIT0 + ((frame >> 3) & 3), ox + 18 * mu, oy + 62 * mu, 2 * mu, 0xffffff, 1);
    ui.frame(ox + 16 * mu, oy + 60 * mu, 56 * mu, 56 * mu, 4 * mu, mu, COL.line, 1);
    const cur = cursors[depth - 1];
    button(heatOn() ? HEAT_LABELS[heatNow()] : SCREENS.title[0], 86, 52, 148, 32, 0, cur === 0);
    button(SCREENS.title[1], 86, 90, 148, 32, 1, cur === 1);
    const help = isTouch() ? HELP_TOUCH : HELP_KEYS;
    cText(help[0], CW / 2, 136, COL.dim, 0, 1);
    cText(help[1], CW / 2, 147, COL.dim, 0, 1);
    if (!isTouch()) cText('^ v select   SPACE / ENTER confirm', CW / 2, 160, PAL.faint, 0, 1);
  }

  function compactScreen(name) {
    const cur = cursors[depth - 1];
    if (name === 'title') { compactTitle(); return; }
    if (name === 'lessons') { o.lessons.draw(ui, font, addHitPx); return; }     // lane TUTOR: its own design size
    if (name === 'pause') {
      compactBegin(0.6);
      cPanel('PAUSED', COL.cyan, 14, 20, 292, 130);
      const items = SCREENS.pause;
      for (let i = 0; i < 4; i++) button(items[i], 24 + (i & 1) * 138, 56 + (i >> 1) * 42, 134, 34, i, cur === i);
      // lane TUTOR: the lessons (every move and its key), in the other corner
      if (o.lessons) button('LESSONS', 20, 23, 58, 24, 5, cur === 5);
      // lane STORY: the codex, a book glyph in the panel's corner
      button('', 270, 23, 30, 24, 4, cur === 4);
      ui.icon(ICON.CODEX, ox + 276 * mu, oy + 27 * mu, 2 * mu, PAL.amber, 1);
    } else if (name === 'codex') {
      compactBegin(0.86);
      stylePanel(ui, ox + 8 * mu, oy + 4 * mu, 304 * mu, 162 * mu, mu, PAL.amber, 0.95);
      if (o.codex) o.codex.draw(ui, font, mu, ox, oy, addHit, button);
      button(SCREENS.codex[0], 110, 142, 100, 18, 0, true);
    } else if (name === 'death') {
      compactBegin(0.72, 0x12040a);
      cPanel('SIGNAL LOST', COL.red, 8, 8, 304, 154);
      cStats(40);
      if (menus.deathLine) for (let i = 0; i < menus.deathLine.length; i++) cText(menus.deathLine[i], CW / 2, 83 + i * 9, COL.dim, 0, 1);
      button(SCREENS.death[0], 24, 106, 134, 36, 0, cur === 0);
      button(SCREENS.death[1], 162, 106, 134, 36, 1, cur === 1);
    } else if (name === 'options') {
      compactBegin(stack[0] === 'title' ? 0.86 : 0.7);
      cPanel('SETTINGS', COL.cyan, 14, 8, 292, 154);
      if (cur === 0) ui.rect(ox + 22 * mu, oy + 36 * mu, 276 * mu, 36 * mu, 4 * mu, COL.orange, 0.16);
      ui.text('VOLUME', ox + 30 * mu, oy + 50 * mu, COL.white, 1, mu);
      button('-', 94, 39, 38, 30, HIT_VOL_DOWN, false);
      for (let k = 0; k < 10; k++) {
        ui.rect(ox + (140 + k * 10) * mu, oy + 46 * mu, 7 * mu, 16 * mu, mu, k < volume ? COL.cyan : COL.line, 1);
        addHit(138 + k * 10, 39, 10, 30, HIT_VOL_BAR + k);
      }
      button('+', 248, 39, 38, 30, HIT_VOL_UP, false);
      button('', 24, 80, 272, 30, 1, cur === 1);
      ui.text('QUALITY', ox + 38 * mu, oy + 91 * mu, cur === 1 ? COL.white : COL.text, 1, mu);
      ui.text(QUALITY_NAMES[quality], ox + 140 * mu, oy + 91 * mu, COL.cyan, 1, mu);
      button(SCREENS.options[2], 86, 120, 148, 32, 2, cur === 2);
    } else {
      compactBegin(0.7);
      cPanel(STUB_TITLE[name], COL.purple, 30, 40, 260, 90);
      cText('Not built in this wave.', CW / 2, 70, COL.dim, 0, 1);
      button('BACK', 86, 88, 148, 32, 0, true);
    }
  }

  function compactWin(ticks) {
    compactBegin(0.8);
    const nb = Math.min(3, menus.ending.length);
    cPanel('RUN COMPLETE', COL.cyan, 8, 3, 304, 165);
    cText(menus.winLine || 'THE FOREMAN IS DOWN.', CW / 2, 27, COL.dim, 0, 1);
    endingBeats(ticks, ox + 14 * mu, oy + 38 * mu, 292 * mu, mu, 20);
    cStats(nb ? 40 + nb * 20 : 56);
    const ready = ticks > 45;
    styleButton(ui, ox + 50 * mu, oy + 146 * mu, 220 * mu, 18 * mu, mu, ready, COL.orange);
    cText(isTouch() ? 'TAP: BACK TO THE TITLE' : 'SPACE: BACK TO THE TITLE', CW / 2, 151, ready ? COL.white : COL.dim, 0, 1);
  }

  /** The map has a keyboard footer; on touch a plate at the top says how to leave it. */
  function mapCloseHint() {
    const u = ui.u, cx = ui.backW >> 1, y = 4 * u;
    stylePanel(ui, cx - 62 * u, y, 124 * u, 19 * u, u, COL.orange, 0.95);
    center('TAP TO CLOSE', cx, y + 6 * u, COL.white, 0, u);
  }

  function center(s, cx, y, rgb, size, scale, alpha) { return ui.text(s, Math.round(cx - font.width(s, size, scale) / 2), y, rgb, size, scale, alpha); }
  function dim(alpha, rgb) { ui.rect(0, 0, ui.backW, ui.backH, 0, rgb === undefined ? COL.void : rgb, alpha); }

  function drawItems(name, x, y, u, s) {
    const items = SCREENS[name], cur = cursors[depth - 1];
    const lh = 16 * s;
    for (let i = 0; i < items.length; i++) {
      const iy = y + i * lh, sel = i === cur;
      if (sel) {
        styleButton(ui, x - 8 * s, iy - 4 * s, 154 * s, 16 * s, Math.max(1, s >> 1), true, COL.orange);
        if ((frame >> 4) & 1) ui.text('>', x + 136 * s, iy, COL.orange, 1, s);
      }
      ui.text(items[i], x, iy, sel ? COL.white : COL.dim, 1, s);
      if (name === 'options' && i === 0) {
        for (let k = 0; k < 10; k++) {
          ui.rect(x + (64 + k * 7) * s, iy + s, 5 * s, 7 * s, s, k < volume ? COL.cyan : COL.line, 1);
          addHitPx(x + (63 + k * 7) * s, iy - 4 * s, 7 * s, 16 * s, HIT_VOL_BAR + k);   // before the row, so a bar wins
        }
      } else if (name === 'options' && i === 1) {
        ui.text(QUALITY_NAMES[quality], x + 64 * s, iy, COL.cyan, 1, s);
      }
      hitScreen = name; addHitPx(x - 8 * s, iy - 4 * s, 154 * s, 16 * s, i);   // the mouse presses an item (every list screen)
    }
    return y + items.length * lh;
  }

  function drawControls(x, y, w, u) {
    const lh = 11 * u, h = (rows.length + 3) * lh + 8 * u;
    stylePanel(ui, x, y, w, h, u, COL.cyan, 0.88);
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
    ui.text('E: use or skill 2.   v + JUMP: drop through.', c0, ry + 3 * u, COL.dim, 0, u);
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
    center(menus.subline || TAGLINE, (L + R) / 2, ly + 8 * u, COL.dim, 0, u);
    const top = ly + 30 * u;
    const narrow = W < 560 * u;
    const mx = L + Math.round(W * (narrow ? 0.06 : 0.1));
    ui.icon(ICON.PORTRAIT0 + ((frame >> 3) & 3), mx - 6 * u, top, 2 * u, 0xffffff, 1);
    ui.frame(mx - 8 * u, top - 2 * u, 56 * u, 56 * u, 4 * u, 2 * u, COL.line, 1);
    const iy = drawItems('title', mx, top + 66 * u, u, narrow ? u : Math.max(2, u));   // the items stay left of the controls panel at any unit
    if (heatOn()) {                                // jam build: LEFT / RIGHT on START RUN change it
      const h = heatNow(), sel = cursors[depth - 1] === 0;
      ui.text(HEAT_LINES[h], mx, iy + 6 * u, sel ? COL.orange : COL.dim, 0, u);
      addHitPx(mx - 4 * u, iy + 2 * u, 16 * u, 14 * u, HIT_HEAT_DOWN);           // a click on < or > changes it too
      addHitPx(mx + 46 * u, iy + 2 * u, 18 * u, 14 * u, HIT_HEAT_UP);
      ui.text(HEAT_RULE[h], mx, iy + 16 * u, COL.dim, 0, u);
    }
    const cx = narrow ? L + Math.round(W * 0.42) : L + Math.round(W * 0.42);
    drawControls(cx, top - 2 * u, R - Math.round(W * 0.05) - cx, u);
    footer(u);
  }

  function drawPanel(title, titleCol, w, h, u, titleScale) {
    const x = (ui.left + ui.right - w) >> 1, y = (ui.top + ui.bottom - h) >> 1;
    stylePanel(ui, x, y, w, h, u, titleCol, 0.94);
    styleTitle(ui, font, title, (ui.left + ui.right) >> 1, y + 16 * u, 1, (titleScale || 3) * u, u, titleCol, 1);
    return y;
  }

  function statRow(label, x, y, w, u) {
    ui.text(label, x, y, COL.dim, 0, u);
    ui.rect(x, y + 9 * u, w, u, 0, COL.line, 0.6);
  }

  function drawDeath(u) {
    dim(0.72, 0x12040a);
    const dl = menus.deathLine, w = 300 * u, h = (dl ? 246 : 220) * u;
    const y = drawPanel('SIGNAL LOST', COL.red, w, h, u);
    const x = ((ui.left + ui.right - w) >> 1) + 24 * u, cw = w - 48 * u;
    let ry = drawStats(x, y + 58 * u, cw, u);
    if (dl) { for (let i = 0; i < dl.length; i++) center(dl[i], (ui.left + ui.right) / 2, ry + 18 * u + i * 10 * u, COL.dim, 0, u); ry += 26 * u; }
    drawItems('death', x + 30 * u, ry + 24 * u, u, u > 1 ? u : 1);
    footer(u);
  }

  /** The run-complete screen: the stats of the run (menus.stats) and the way out. */
  function drawWinScreen(ticks, u) {
    dim(0.8);
    const nb = Math.min(3, menus.ending.length), w = 300 * u, h = (192 + nb * 22) * u;
    const y = drawPanel('RUN COMPLETE', COL.cyan, w, h, u, 2);
    const x = ((ui.left + ui.right - w) >> 1) + 24 * u, cw = w - 48 * u;
    center(menus.winLine || 'THE FOREMAN IS DOWN.', (ui.left + ui.right) / 2, y + 45 * u, COL.dim, 0, u);
    endingBeats(ticks, x - 12 * u, y + 60 * u, cw + 24 * u, u);
    const ry = drawStats(x, y + (62 + nb * 22) * u, cw, u);
    const ready = ticks > 45, by = ry + 24 * u, bw = 210 * u, bx = (ui.left + ui.right - bw) >> 1;
    styleButton(ui, bx, by - 5 * u, bw, 19 * u, u, ready, COL.orange);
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
    ry += 14 * u;
    if (st.heat > 0) { statRow('HEAT', x, ry, cw, u); ui.number(st.heat, rx - font.numberWidth(st.heat, 0, u, 1), ry, COL.orange, 0, u, 1); }
    else { statRow('SEED', x, ry, cw, u); ui.number(st.seed, rx - font.numberWidth(st.seed, 0, u, 1), ry, COL.dim, 0, u, 1); }
    return ry;
  }

  /**
   * Lane STORY: the run-complete screen's ending, one beat after another (menus.ending: [{ lines, speaker }]),
   * each typed in after the one before, its speaker's glyph at the left. In a box of width w at (x, y).
   */
  function endingBeats(ticks, x, y, w, s, gap) {
    const list = menus.ending;
    for (let i = 0; i < list.length && i < 3; i++) {
      const b = list[i], t0 = i * 70, k = ticks - t0;
      if (k < 0) break;
      const sp = SPEAKERS[b.speaker] || SPEAKERS.none, by = y + i * (gap || 22) * s;
      const a = k < 12 ? k / 12 : 1;
      if (sp.icon >= 0) ui.icon(sp.icon, x + 2 * s, by + s, s, sp.rgb, a);
      let left = Math.floor(k * 1.2);
      for (let j = 0; j < b.lines.length && left > 0; j++) { font.drawCount(ui.batcher, b.lines[j], left, x + 16 * s, by + j * 9 * s, sp.rgb, 0, s, a); left -= b.lines[j].length; }
    }
  }

  const menus = {
    /** Lane STORY: the death screen's line ([l1, l2] or null), the title's sub line ('' = default), the ending beats. */
    deathLine: null, subline: '', ending: [],
    /** Jam build: the line under RUN COMPLETE ('' = THE FOREMAN IS DOWN.). */
    winLine: '',
    /** Numbers for the death screen. Set the fields; the object is never replaced. heat > 0 shows HEAT in place of SEED. */
    stats: { timeTicks: 0, kills: 0, rooms: 0, bits: 0, cells: 0, seed: 0, heat: 0 },
    /** Name of the open screen, '' when none. */
    get active() { return depth > 0 ? stack[depth - 1] : ''; },
    /** True while the title is up: the HUD should not be drawn under it. */
    get hidesHud() { return depth > 0 && stack[0] === 'title'; },
    get volume() { return volume / 10; },
    get quality() { return QUALITY_NAMES[quality]; },
    rows,
    /** The buttons of the page as last drawn, [x, y, w, h, code] in backbuffer px (tests; allocates). */
    get buttons() { const out = []; for (let i = 0; i < hitCount; i++) out.push(Array.from(hits.subarray ? hits.subarray(i * 5, i * 5 + 5) : hits.slice(i * 5, i * 5 + 5))); return out; },
    /** The on-screen controls (ui/touch.js), null outside a browser or with opts.touch === false. */
    get touch() { return touch; },
    /** True while the run-complete screen was drawn in the last frame. */
    get winShown() { return winUp; },
    /** A tap at (fx, fy), fractions of the canvas. Applied by the next update(). */
    tap(fx, fy) { if (depth === 0) return; tapOn = 1; tapX = fx * ui.backW; tapY = fy * ui.backH; },

    /** Open a screen on top of the current one. */
    open(name) {
      if (!SCREENS[name]) throw new Error(`menus: unknown screen '${name}'`);
      if (depth > 0 && stack[depth - 1] === name) return;
      if (depth >= MAX_STACK) depth = MAX_STACK - 1;
      stack[depth] = name; cursors[depth] = 0; depth++;
      enterLatch = 0; tapOn = 0;
    },
    /** Close every screen. */
    close() { depth = 0; enterLatch = 0; tapOn = 0; },

    /**
     * Wave 1C, the cold open (no title on a first visit). Both are drawn in the 'hud' drawer before draw().
     * drawColdPrompt(): while the run waits for the first key or tap, the logo and one pulsing line.
     * drawLogo(alpha): NEON REVENANT over play after the first kill, alpha 0..1 (the caller fades it).
     */
    drawColdPrompt() {
      if (!ui.layer) return;
      const u = menuUnit(ui), cx = (ui.left + ui.right) / 2, H = ui.bottom - ui.top;
      menus.drawLogo(1);
      const a = 0.6 + 0.4 * Math.sin(frame * 0.12);
      center(isTouch() ? COLD_TOUCH : COLD_KEYS, cx, ui.top + Math.round(H * 0.7), COL.yellow, 1, Math.max(1, u), a);
    },
    drawLogo(alpha) {
      if (!ui.layer || !(alpha > 0)) return;
      const u = menuUnit(ui), L = ui.left, R = ui.right, W = R - L, H = ui.bottom - ui.top;
      let ts = Math.floor(W * 0.5 / 104);
      if (ts > 5 * u) ts = 5 * u;
      if (ts < 1) ts = 1;
      const tw = 13 * 8 * ts, tx = Math.round((L + R - tw) / 2), ty = Math.max(ui.top + Math.round(H * 0.16), Math.round((menus.logoFloor || 0) + 4 * u)); // under the tutor card when it is up
      ui.text('NEON', tx + ts, ty + ts, COL.magenta, 1, ts, 0.55 * alpha);
      ui.text('REVENANT', tx + 5 * 8 * ts + ts, ty + ts, COL.magenta, 1, ts, 0.55 * alpha);
      ui.text('NEON', tx, ty, COL.cyan, 1, ts, alpha);
      ui.text('REVENANT', tx + 5 * 8 * ts, ty, COL.orange, 1, ts, alpha);
      const ly = ty + 11 * ts + 2 * u, cut = Math.round(tw * 0.36);
      ui.rect(tx, ly, cut, 2 * u, 0, COL.cyan, alpha);
      ui.rect(tx + cut, ly, tw - cut, 2 * u, 0, COL.orange, alpha);
      center(menus.subline || TAGLINE, (L + R) / 2, ly + 8 * u, COL.text, 0, u, alpha);
    },

    /** The run-complete screen, `ticks` since the win (the exit hint lights after 45). Same call site as draw(). */
    drawWin(ticks) {
      if (!ui.layer) return;
      winDrawn = true;
      if (isCompact()) compactWin(ticks); else drawWinScreen(ticks, menuUnit(ui));
    },

    /** Once per tick, after input.sample(). Returns true while a screen is open. */
    update() {
      if (depth === 0) {
        if (o.pauseKey !== false && input.pressed(ACTION.PAUSE)) { eat(ACTION.PAUSE); menus.open('pause'); cue.select(); return true; }
        if (o.mapKey !== false && input.pressed(ACTION.MAP)) { eat(ACTION.MAP); menus.open('map'); cue.select(); return true; }
        return false;
      }
      if (clicked) { clicked = false; eat(ACTION.MELEE); }          // the click is spent on what it pointed at
      if (tapOn) { applyTap(); return depth > 0; }
      const name = stack[depth - 1], n = SCREENS[name].length, d = depth - 1;
      if (name === 'codex' && o.codex) {
        for (const [a, k] of CODEX_KEYS) if (input.pressed(a)) { eat(a); o.codex.key(k); cue.move(); }
      }
      if (name === 'lessons') {                                   // lane TUTOR
        for (const [a, k] of CODEX_KEYS) if (input.pressed(a)) { eat(a); o.lessons.key(k); cue.move(); }
        let go = enterLatch === 1;
        enterLatch = 0;
        for (const a of [ACTION.JUMP, ACTION.MELEE, ACTION.INTERACT]) if (input.pressed(a)) { go = true; eat(a); }
        if (go) { eat(ACTION.SKILL2); lessonResult(o.lessons.confirm()); }
        else if (input.pressed(ACTION.PAUSE)) { eat(ACTION.PAUSE); if (o.lessons.escape && o.lessons.escape()) cue.back(); else back(); }   // wave 1C: CONTROLS goes back to the list first
        return depth > 0;
      }
      if (name !== 'codex' && input.pressed(ACTION.UP)) { cursors[d] = (cursors[d] + n - 1) % n; eat(ACTION.UP); if (n > 1) cue.move(); }
      if (name !== 'codex' && input.pressed(ACTION.DOWN)) { cursors[d] = (cursors[d] + 1) % n; eat(ACTION.DOWN); if (n > 1) cue.move(); }
      if (name === 'map' && input.pressed(ACTION.MAP)) { eat(ACTION.MAP); enterLatch = 0; back(); return depth > 0; }
      if (name === 'title' && cursors[d] === 0 && o.heat && (o.heat.max() | 0) > 0) {
        const h = o.heat.get() | 0, max = o.heat.max() | 0;
        if (input.pressed(ACTION.LEFT)) { eat(ACTION.LEFT); if (h > 0) { o.heat.set(h - 1); cue.move(); } }
        if (input.pressed(ACTION.RIGHT)) { eat(ACTION.RIGHT); if (h < max) { o.heat.set(h + 1); cue.move(); } }
      }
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
      winUp = winDrawn; winDrawn = false;
      if (touch) touch.frame(ui);
      hitCount = 0; hitScreen = '';
      if (depth === 0 || !ui.layer) return;
      const u = menuUnit(ui), name = stack[depth - 1];
      if (name !== 'map' && isCompact()) { hitScreen = name; compactScreen(name); }
      else if (name === 'title') drawTitle(u);
      else if (name === 'death') drawDeath(u);
      else if (name === 'map') { if (ui.mapOverlay) ui.mapOverlay(); if (isTouch()) mapCloseHint(); }
      else if (name === 'codex') { hitScreen = name; compactScreen(name); }
      else if (name === 'lessons') { hitScreen = name; compactScreen(name); }
      else if (name === 'pause') {
        dim(0.6);
        const w = 240 * u, h = 170 * u, y = drawPanel('PAUSED', COL.cyan, w, h, u);
        drawItems('pause', ((ui.left + ui.right - w) >> 1) + 40 * u, y + 57 * u, u, u > 1 ? u : 1);   // FIX9: clear of the title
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

    destroy() {
      if (keyTarget && keyTarget.removeEventListener) { keyTarget.removeEventListener('keydown', onKey); keyTarget.removeEventListener('mousedown', onMouse); }
      if (touch) { touch.destroy(); touch = null; }
    },
  };
  if (o.touch !== false && typeof window !== 'undefined' && keyTarget === window && input.setVirtual) touch = createTouch({ input, menus });
  return menus;
}
