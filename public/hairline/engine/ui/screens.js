// The UI: the play HUD and the screens (title, pause, settings, controls, codex, death, lot report).
// One state machine. It takes input as plain data, and gives back commands as plain data. It reads no DOM.
//
//   const ui = createUI({ save, entries?, lot? });
//   ui.step(inp)                     once per sim tick. inp = { pressed: { up, down, left, right, jump, attack, roll,
//                                    interact, pause }, down: { up, down } }   (ui/input.js readInput fills it)
//   ui.setHud(state)                 the HUD state of this tick (ui/hud.js)
//   ui.blocking                      true: the game must not step its simulation (every mode but 'play')
//   ui.fullscreen                    true: the screen covers the world; call ui.draw() and skip the view
//   ui.build(out, camX, camY)        add the UI shapes to a view's frame (HUD, pause panel, death band)
//   ui.draw(renderer)                draw a whole frame of the UI alone
//   ui.take()                        the next command, or null: { type, id, value }
//       start     the player chose START on the title        resume   the pause menu was closed
//       pause     the pause menu was opened                  quit     ABANDON SAMPLE in the pause menu
//       restart   the lot report was closed                  setting  a setting changed (id, value)
//       bindings  a key or a button was bound                erase    the save was erased
//   ui.open(mode, data)              'title' | 'play' | 'pause' | 'codex' | 'controls' | 'settings' | 'death' | 'recap'
//   ui.captureKey(code), ui.capturePad(button)   feed the next raw key or button while ui.capturing is set
//   ui.pointer(type, x, y, button)   the mouse, in frame px (ui/pointer.js maps a page point). type 'move': hover
//                                    selects the row under it. 'down': button 0 chooses the row (as confirm), 2 goes
//                                    back. 'wheel': button is the direction (1 down, -1 up); it scrolls the codex and
//                                    the controls list. Returns 'move', 'ok', 'back' or '' (nothing happened).
//   ui.clickable(x, y)               true over a row, a key cell or a value that a click acts on
//   ui.hits()                        the click boxes of the screen now: [{ kind, i, c, x, y, w, h }] in frame px
//
// Confirm is jump, attack or interact. Back is roll or pause. So keys, a pad and the touch buttons all work.
import { C, createPen, textWidth } from './draw.js';
import { createHud, TIER_INFO, SCREEN_W as W, SCREEN_H as H } from './hud.js';
import { CODEX, layoutEntry } from './codex.js';
import { caps } from './font.js';
import { BIND_ACTIONS, ACTION_LABEL, defaultBindings, rebindKey, rebindPad, keyLabel, padLabel, FIXED_KEY } from './input.js';
import { QUALITY_CHOICES, TOUCH_CHOICES, HUD_SCALE_CHOICES } from './save.js';

export const MODES = Object.freeze(['title', 'play', 'pause', 'codex', 'controls', 'settings', 'death', 'recap']);
const TITLE_ITEMS = Object.freeze(['start', 'codex', 'controls', 'settings']);
const PAUSE_ITEMS = Object.freeze(['resume', 'codex', 'controls', 'settings', 'quit']);
const SETTING_ITEMS = Object.freeze(['shake', 'quality', 'hudScale', 'touch', 'volume', 'erase', 'back']);
const ITEM_LABEL = Object.freeze({
  start: 'START SAMPLE', codex: 'CODEX', controls: 'CONTROLS', settings: 'SETTINGS', resume: 'RESUME', quit: 'ABANDON SAMPLE',
  shake: 'SCREEN SHAKE', quality: 'QUALITY', hudScale: 'HUD SIZE', touch: 'TOUCH CONTROLS', volume: 'VOLUME', erase: 'ERASE SAVE', back: 'BACK',
});
const CONTROL_ROWS = BIND_ACTIONS.length + 2;          // the actions, RESET, BACK
const NUM = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
const ENEMY_NAME = Object.freeze({ killer_particle: 'KILLER PARTICLE', via_void: 'VIA VOID', seu_strike: 'SEU STRIKE', hot_carrier: 'HOT CARRIER', latchup: 'LATCH-UP' });
const REPEAT_WAIT = 22, REPEAT_EVERY = 6;
const VALUE_W = 40;                                    // the click box of a setting's value, in UI px at scale 1
const FRAME = { camera: { x: 0, y: 0, zoom: 1, view: 'side' }, time: 0, dt: 0, ambient: [1, 1, 1], clear: C.panel, lights: [], occluders: [], key: null };
const LADDER = Object.freeze(['70 um', '2.0 um', '100 nm', '10 nm', '0.543 nm']);     // hair, carriers A, B, C, the silicon cell

const mmss = (ticks) => { const s = Math.floor(ticks / 60); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

export function createUI(opts = {}) {
  const save = opts.save;
  const data = save.data;
  const entries = opts.entries || CODEX;
  const lot = opts.lot || 'HL-0925';
  const drawPen = createPen(), hitPen = createPen(), hud = createHud(), shapes = [], scratch = [];
  let pen = drawPen;                    // hitPen: a build that only lays out the click boxes (refreshHits)
  // The click boxes of the last build, in frame px, from a pool. Later boxes lie over earlier ones.
  const hitPool = [];
  let hitN = 0, hitOnly = false;
  function hit(kind, i, x, y, w, h, c = 0) {
    let b = hitPool[hitN];
    if (!b) { b = { kind: '', i: 0, c: 0, x: 0, y: 0, w: 0, h: 0 }; hitPool.push(b); }
    hitN++;
    b.kind = kind; b.i = i; b.c = c; b.x = x; b.y = y; b.w = w; b.h = h;
  }
  const cmdPool = [];
  for (let i = 0; i < 16; i++) cmdPool.push({ type: '', id: '', value: 0 });
  let cmdN = 0, cmdR = 0;

  let mode = 'title', parent = 'title', sc = 1, tick = 0;
  let sel = 0, top = 0;                 // the menu cursor and the first row shown
  let ctlCol = 0, capture = null;       // controls: column 0, 1 (keys) or 2 (pad). capture: 'keys' | 'pad' | null
  let cdSel = 0, cdTop = 0, cdLine = 0, cdDetail = false;
  let eraseArmed = false, note = '', noteT = 0, mute = 0;
  let hudState = null, showAll = !!opts.showAll, touchHint = false;
  let holdUp = 0, holdDown = 0;
  let hint = '', recap = [], recapTitle = '', deathLines = ['', '', ''], codexCount = '';
  const labLine = `FAILURE ANALYSIS LAB   LOT ${lot}`;
  const tierLine = Object.fromEntries(Object.keys(TIER_INFO).map((k) => [k, `TIER ${k}  ${TIER_INFO[k].size}`]));
  const UPPER = { auto: 'AUTO', low: 'LOW', medium: 'MEDIUM', high: 'HIGH', on: 'ON', off: 'OFF' };
  const laid = new Map();               // entry layouts by scale
  const menuSel = { title: 0, pause: 0 };

  const push = (type, id = '', value = 0) => {
    if (cmdN - cmdR >= cmdPool.length) cmdR++;                 // full: the oldest command is dropped
    const c = cmdPool[cmdN % cmdPool.length]; c.type = type; c.id = id; c.value = value; cmdN++;
  };
  const say = (text) => { note = text; noteT = 150; };
  const found = (e) => showAll || data.codex[e.id] === true;
  const foundCount = () => { let n = 0; for (let i = 0; i < entries.length; i++) if (data.codex[entries[i].id] === true) n++; return n; };

  function layoutOf(i) {
    const colW = sc === 1 ? 304 : 460;
    const k = sc * 1000 + i;
    let l = laid.get(k);
    if (!l) { l = layoutEntry(entries[i], colW, sc); laid.set(k, l); }
    return l;
  }
  function makeHint() {
    deathLines[2] = touchHint ? 'JUMP: LOT REPORT' : `${keyLabel(data.settings.bindings.keys.jump[0] || 'Space')}: LOT REPORT`;
    if (touchHint) { hint = modeHint('JUMP', 'ROLL'); return; }
    const k = data.settings.bindings.keys;
    const j = keyLabel(k.jump[0] || 'Space'), r = keyLabel(k.roll[0] || 'ShiftLeft');
    hint = modeHint(j, r);
  }
  function modeHint(j, r) {
    if (mode === 'recap') return `${j} NEXT SAMPLE`;
    if (mode === 'title') return `${j} SELECT`;
    if (mode === 'codex') return sc === 1 ? `UP DOWN LIST   LEFT RIGHT TEXT   ${r} BACK` : `${j} OPEN   UP DOWN MOVE   ${r} BACK`;
    if (mode === 'settings') return `${j} CHANGE   ${r} BACK`;
    if (mode === 'controls') return `${j} BIND   LEFT RIGHT COLUMN   ${r} BACK`;
    return `${j} SELECT   ${r} BACK`;
  }
  const count = () => { codexCount = `${foundCount()} OF ${entries.length} FOUND`; };
  const itemsOf = (m) => (m === 'title' ? TITLE_ITEMS : m === 'pause' ? PAUSE_ITEMS : SETTING_ITEMS);

  function open(m, info = null) {
    if (!MODES.includes(m)) throw new Error('unknown ui mode ' + m);
    if (m === 'codex' || m === 'controls' || m === 'settings') { if (mode === 'title' || mode === 'pause') { parent = mode; menuSel[mode] = sel; } }
    mode = m; capture = null; eraseArmed = false; holdUp = holdDown = 0; mute = 2;
    if (m === 'title' || m === 'pause') sel = info && info.keep ? menuSel[m] : 0; else sel = 0;
    top = 0; ctlCol = 0; cdLine = 0; cdDetail = false;
    if (m === 'codex' && info && info.id) { const i = entries.findIndex((e) => e.id === info.id); if (i >= 0) { cdSel = i; cdDetail = true; } }
    if (m === 'death') {
      const r = (info && info.run) || {};
      deathLines[0] = info && info.cause ? 'BY ' + caps(ENEMY_NAME[info.cause] || String(info.cause).replace(/_/g, ' ')) : 'THE CARRIER IS LOST';
      deathLines[1] = `SAMPLE DIE ${r.slot ?? 1} OF 25   LOT ${lot}`;
      recapFrom(info || {});
      mute = 45;                                   // a player who is still hitting the attack key does not skip the band
    }
    if (m === 'recap' && info) recapFrom(info);
    makeHint(); count();
    return ui;
  }

  // The lines of the lot report, made once when the run ends.
  function recapFrom(info) {
    const r = info.run || {}, cleared = !!info.cleared;
    const t = TIER_INFO[info.tier || (hudState && hudState.tier) || 'A'] || TIER_INFO.A;
    recapTitle = cleared ? 'SAMPLE CLEARED' : 'CARRIER SCRAPPED';
    recap = [];
    const row = (label, value, color = C.text) => recap.push({ label, value: String(value), color });
    row('LOT', lot); row('SAMPLE DIE', `${r.slot ?? 1} OF 25`);
    row('TIME', mmss(r.tick || 0));
    row('TIER REACHED', `${t.id}   CARRIER ${t.size}`, C.cyan);
    row('KILLS', r.kills || 0);
    for (const k of Object.keys(ENEMY_NAME)) if (r.killsBy && r.killsBy[k] > 0) row('  ' + ENEMY_NAME[k], r.killsBy[k], C.dim);
    row('DAMAGE DEALT', Math.round(r.damageDealt || 0)); row('DAMAGE TAKEN', Math.round(r.damageTaken || 0));
    row('PARRIES', r.parries || 0);
    row('CELLS KEPT', r.cells || 0, C.cyan);
    row(cleared ? 'SCRAP' : 'SCRAP LOST', cleared ? (r.scrap || 0) : (r.scrapLost || r.scrap || 0), cleared ? C.copper : C.red);
    row('CODEX', `${foundCount()} OF ${entries.length}` + (info.codexNew ? `   +${info.codexNew} NEW` : ''));
  }

  // ---------------------------------------------------------------- step
  function changeSetting(id, dir) {
    const s = data.settings;
    const cyc = (list, v) => list[(list.indexOf(v) + dir + list.length) % list.length];
    if (id === 'shake') s.shake = !s.shake;
    else if (id === 'quality') s.quality = cyc(QUALITY_CHOICES, s.quality);
    else if (id === 'hudScale') s.hudScale = cyc(HUD_SCALE_CHOICES, s.hudScale);
    else if (id === 'touch') s.touch = cyc(TOUCH_CHOICES, s.touch);
    else if (id === 'volume') { const v = Math.max(0, Math.min(10, s.volume + dir)); if (v === s.volume) return; s.volume = v; }
    else return;
    save.write();
    push('setting', id, typeof s[id] === 'boolean' ? (s[id] ? 1 : 0) : s[id]);
  }
  const back = () => {
    if (mode === 'codex' && cdDetail && sc !== 1) { cdDetail = false; cdLine = 0; return; }
    if (mode === 'pause') { mode = 'play'; push('resume'); return; }
    if (mode === 'codex' || mode === 'controls' || mode === 'settings') open(parent, { keep: true });
  };
  function confirm() {
    if (mode === 'title' || mode === 'pause') {
      const id = itemsOf(mode)[sel];
      if (id === 'start') { mode = 'play'; hud.reset(); push('start'); }
      else if (id === 'resume') { mode = 'play'; push('resume'); }
      else if (id === 'quit') { open('title'); push('quit'); }
      else open(id);
    } else if (mode === 'settings') {
      const id = SETTING_ITEMS[sel];
      if (id === 'back') back();
      else if (id === 'erase') {
        if (!eraseArmed) { eraseArmed = true; say('PRESS AGAIN TO ERASE THE SAVE'); }
        else { eraseArmed = false; save.reset(true); count(); push('erase'); say('SAVE ERASED. SETTINGS KEPT'); }
      } else changeSetting(id, 1);
    } else if (mode === 'controls') {
      if (sel === BIND_ACTIONS.length) { data.settings.bindings = defaultBindings(); save.write(); push('bindings'); say('DEFAULTS SET'); makeHint(); }
      else if (sel === BIND_ACTIONS.length + 1) back();
      else if (ctlCol < 2 && data.settings.bindings.keys[BIND_ACTIONS[sel]][ctlCol] === FIXED_KEY) say('ESC ALWAYS PAUSES');
      else { capture = ctlCol < 2 ? 'keys' : 'pad'; say(capture === 'keys' ? 'PRESS A KEY. ESC CANCELS' : 'PRESS A PAD BUTTON. ESC CANCELS'); noteT = 1e9; }
    } else if (mode === 'codex') { if (sc !== 1 && !cdDetail) { cdDetail = true; cdLine = 0; } }
    else if (mode === 'death') open('recap');
    else if (mode === 'recap') { mode = 'play'; hud.reset(); push('restart'); }
  }
  function move(d, rows) { sel = (sel + d + rows) % rows; eraseArmed = false; }
  function nav(dy, dx) {
    if (mode === 'title' || mode === 'pause') { if (dy) move(dy, itemsOf(mode).length); }
    else if (mode === 'settings') { if (dy) move(dy, SETTING_ITEMS.length); if (dx && sel < 5) changeSetting(SETTING_ITEMS[sel], dx); }
    else if (mode === 'controls') { if (dy) move(dy, CONTROL_ROWS); if (dx) ctlCol = (ctlCol + dx + 3) % 3; }
    else if (mode === 'codex') {
      const big = sc !== 1 && cdDetail;
      if (dy && !big) { cdSel = (cdSel + dy + entries.length) % entries.length; cdLine = 0; }
      const scroll = big ? dy : dx;
      if (scroll) {
        const lines = found(entries[cdSel]) ? layoutOf(cdSel).lines.length : 0;
        cdLine = Math.max(0, Math.min(Math.max(0, lines - detailRows()), cdLine + scroll * 3));
      }
    }
  }
  const ctlRows = () => Math.floor((H - 26 * sc) / (9 * sc));
  const cdRows = () => Math.floor((H - 26 * sc) / (8 * sc));
  const detailRows = () => Math.floor((H - (sc === 1 ? 44 : 60)) / (7 * sc));

  function step(inp) {
    tick++;
    if (noteT > 0 && --noteT === 0) note = '';
    if (hudState) hud.step(hudState);
    const p = inp && inp.pressed, d = inp && inp.down;
    if (!p) return;
    if (capture) return;                           // the next raw key or button comes through captureKey / capturePad
    if (mute > 0) { mute--; return; }              // the press that opened a screen does not act in it
    if (mode === 'play') { if (p.pause) { open('pause'); push('pause'); } return; }
    if (mode === 'death') { if (p.jump || p.attack || p.interact) confirm(); return; }
    let dy = (p.down ? 1 : 0) - (p.up ? 1 : 0);
    const dx = (p.right ? 1 : 0) - (p.left ? 1 : 0);
    // A held direction repeats.
    holdUp = d && d.up ? holdUp + 1 : 0; holdDown = d && d.down ? holdDown + 1 : 0;
    if (!dy && holdDown > REPEAT_WAIT && (holdDown - REPEAT_WAIT) % REPEAT_EVERY === 0) dy = 1;
    if (!dy && holdUp > REPEAT_WAIT && (holdUp - REPEAT_WAIT) % REPEAT_EVERY === 0) dy = -1;
    if (dy || dx) nav(dy, dx);
    if (p.jump || p.attack || p.interact) confirm();
    else if (p.roll || p.pause) { if (mode !== 'title' && mode !== 'recap') back(); }
  }

  function captured(dev, code) {
    if (!capture || capture !== dev) return false;
    capture = null; mute = 2;
    if (dev === 'keys' && code === FIXED_KEY) { say('NO CHANGE'); return true; }
    const b = data.settings.bindings, a = BIND_ACTIONS[sel];
    const res = dev === 'keys' ? rebindKey(b, a, Math.min(ctlCol, b.keys[a].length), code) : rebindPad(b, a, 0, code);
    if (!res.ok) { say(caps(res.reason)); return true; }
    save.write(); push('bindings', a, 0); makeHint();
    say(res.swapped ? `${ACTION_LABEL[a]} SET. SWAPPED WITH ${ACTION_LABEL[res.swapped]}` : `${ACTION_LABEL[a]} SET`);
    return true;
  }

  // ---------------------------------------------------------------- draw
  function row(x, y, w, label, value, on, color = C.text) {
    const s = sc, h = 9 * s;
    if (on) pen.rect(x, y, w, h, C.cyan, 1);
    pen.text(label, x + 4 * s, y + 2 * s, on ? C.ink : color, s, 2);
    if (value) pen.textRight(value, x + w - 4 * s, y + 2 * s, on ? C.ink : C.cyan, s, 2);
  }
  function footer() {
    const s = sc;
    pen.rect(0, H - 10 * s, W, 10 * s, C.ink, 1);
    if (note) pen.text(note, 6 * s, H - 8 * s, C.amber, s, 2);
    else pen.text(hint, 6 * s, H - 8 * s, C.dim, s, 2);
  }
  function header(title, right) {
    const s = sc;
    pen.rect(0, 0, W, H, C.panel, 0);
    pen.rect(0, 0, W, 12 * s, C.ink, 1);
    pen.text(title, 6 * s, 3 * s, C.cream, s, 2);
    if (right) pen.textRight(right, W - 6 * s, 3 * s, C.dim, s, 2);
    pen.rect(0, 12 * s, W, 1, C.cyan, 1);                       // the hairline: 1 px at every scale
  }
  // Keep `at` inside a window of `rows` rows that starts at `first`.
  const windowTop = (first, at, rows, n) => Math.max(0, Math.min(Math.max(0, n - rows), at < first ? at : at >= first + rows ? at - rows + 1 : first));

  function drawTitle() {
    const s = sc;
    pen.rect(0, 0, W, H, C.panel, 0);
    // The name, then the hairline: a 1 px rule with one tick per size on the way down.
    const big = 6, tw = textWidth('HAIRLINE', big);
    const tx = Math.round((W - tw) / 2), ty = s === 1 ? 46 : 30;
    pen.text('HAIRLINE', tx + 2, ty + 2, C.ink, big, 1);
    pen.text('HAIRLINE', tx, ty, C.cream, big, 2);
    const ry = ty + 5 * big + 8;
    pen.rect(24, ry, W - 48, 1, C.cyan, 1);
    for (let i = 0; i < LADDER.length; i++) {
      const x = 40 + Math.round(i * (W - 80) / (LADDER.length - 1));
      pen.rect(x, ry - 3, 1, 7, C.cyan, 1);
      pen.rect(x - 1, ry - 1, 3, 3, i === 0 ? C.copper : i === LADDER.length - 1 ? C.violet : C.visor, 2);
      pen.textCentre(LADDER[i], x, ry + 7, C.dim, 1, 2);
    }
    pen.textCentre(labLine, W / 2, ry + 18, C.mute, 1, 2);
    const mw = 120 * s, mx = Math.round((W - mw) / 2), my = ry + 32;
    for (let i = 0; i < TITLE_ITEMS.length; i++) { row(mx, my + i * 11 * s, mw, ITEM_LABEL[TITLE_ITEMS[i]], '', i === sel); hit('item', i, mx, my + i * 11 * s, mw, 9 * s); }
    footer();
    const st = save.status === 'memory' ? 'SAVE: MEMORY ONLY' : save.status === 'recovered' ? 'SAVE WAS BROKEN. A NEW ONE WAS MADE' : save.status === 'newer' ? 'SAVE IS FROM A NEWER VERSION. NOT WRITTEN' : '';
    if (st) pen.textRight(st, W - 6 * s, H - 8 * s, C.amber, s, 2);
  }

  function drawPause() {
    const s = sc, n = PAUSE_ITEMS.length;
    const pw = 150 * s, ph = (30 + n * 11) * s, px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2);
    pen.frame(px, py, pw, ph, C.panel, C.mute, s, 3);
    hit('panel', -1, px, py, pw, ph);
    pen.text('PAUSED', px + 6 * s, py + 5 * s, C.cream, s, 5);
    const t = TIER_INFO[(hudState && hudState.tier) || 'A'];
    pen.textRight(tierLine[t.id], px + pw - 6 * s, py + 5 * s, C.cyan, s, 5);
    pen.rect(px + s, py + 13 * s, pw - 2 * s, 1, C.cyan, 4);
    // row() draws on layers 1 and 2; the pause panel is above the HUD, so its rows are drawn here.
    for (let i = 0; i < n; i++) {
      const y = py + (17 + i * 11) * s, on = i === sel, x = px + 6 * s, w = pw - 12 * s;
      hit('item', i, x, y, w, 9 * s);
      if (on) pen.rect(x, y, w, 9 * s, C.cyan, 4);
      pen.text(ITEM_LABEL[PAUSE_ITEMS[i]], x + 4 * s, y + 2 * s, on ? C.ink : C.text, s, 5);
    }
  }

  function settingValue(id) {
    const st = data.settings;
    if (id === 'shake') return st.shake ? 'ON' : 'OFF';
    if (id === 'quality') return UPPER[st.quality];
    if (id === 'hudScale') return st.hudScale === 0 ? 'AUTO' : st.hudScale === 1 ? '1 x' : '2 x';
    if (id === 'touch') return UPPER[st.touch];
    if (id === 'volume') return NUM[st.volume];
    return '';
  }
  function drawSettings() {
    const s = sc;
    header('SETTINGS', '');
    const w = Math.min(W - 12 * s, 260 * s), x = Math.round((W - w) / 2), y0 = 20 * s;
    for (let i = 0; i < SETTING_ITEMS.length; i++) {
      const id = SETTING_ITEMS[i];
      row(x, y0 + i * 11 * s, w, ITEM_LABEL[id], settingValue(id), i === sel, id === 'erase' ? C.red : C.text);
      hit('item', i, x, y0 + i * 11 * s, w, 9 * s);
      // The value end of the row. VOLUME: its left half steps down, its right half steps up.
      if (i < 5) hit('value', i, x + w - VALUE_W * s, y0 + i * 11 * s, VALUE_W * s, 9 * s);
    }
    footer();
  }

  function drawControls() {
    const s = sc, b = data.settings.bindings;
    header('CONTROLS', '');
    const rows = ctlRows();
    top = windowTop(top, sel, rows, CONTROL_ROWS);
    const x = 6 * s, w = W - 12 * s, cw = (s === 1 ? 62 : 50) * s, c0 = W - 6 * s - 3 * cw;
    pen.text('KEY 1', c0 + 3 * s, 3 * s, C.dim, s, 2); pen.text('KEY 2', c0 + cw + 3 * s, 3 * s, C.dim, s, 2); pen.text('PAD', c0 + 2 * cw + 3 * s, 3 * s, C.dim, s, 2);
    for (let i = top; i < Math.min(CONTROL_ROWS, top + rows); i++) {
      const y = 15 * s + (i - top) * 9 * s;
      hit('item', i, x, y, w, 9 * s);
      if (i >= BIND_ACTIONS.length) { row(x, y, w, i === BIND_ACTIONS.length ? 'RESET TO DEFAULTS' : 'BACK', '', i === sel); continue; }
      const a = BIND_ACTIONS[i];
      pen.text(ACTION_LABEL[a], x + 4 * s, y + 2 * s, i === sel ? C.cream : C.text, s, 2);
      for (let c = 0; c < 3; c++) {
        const on = i === sel && c === ctlCol, cx = c0 + c * cw;
        const lab = c < 2 ? (b.keys[a][c] !== undefined ? keyLabel(b.keys[a][c]) : '-') : (b.pad[a][0] !== undefined ? padLabel(b.pad[a][0]) : '-');
        hit('cell', i, cx, y, cw - 2 * s, 9 * s, c);
        if (on) pen.rect(cx, y, cw - 2 * s, 9 * s, capture ? C.amber : C.cyan, 1);
        pen.text(on && capture ? '...' : lab, cx + 3 * s, y + 2 * s, on ? C.ink : C.cyan, s, 2);
      }
    }
    footer();
  }

  function mark(status, x, y) {
    const s = sc;
    const col = status === 'unverified' ? C.red : status === 'partial' ? C.amber : status === 'license' ? C.violet : null;
    if (!col) return;
    pen.rect(x, y, 5 * s, 7 * s, col, 2);
    pen.text(status === 'unverified' ? 'U' : status === 'partial' ? '!' : 'L', x + s, y + s, C.ink, s, 3);
  }
  function drawDetail(x, y, rows) {
    const s = sc, e = entries[cdSel];
    if (!found(e)) {
      pen.text('NOT FOUND YET', x, y, C.dim, s, 2);
      pen.text('SCAN IT IN THE WORLD: HOLD USE NEAR IT.', x, y + 9 * s, C.mute, s, 2);
      return;
    }
    const l = layoutOf(cdSel);
    pen.text(l.title, x, y, C.cream, s, 2);
    const tx = x + textWidth(l.title, s) + 5 * s;
    mark(l.status, tx, y - s);
    if (l.status === 'unverified') pen.text('UNVERIFIED', tx + 8 * s, y, C.red, s, 2);
    const y0 = y + 10 * s;
    for (let i = cdLine; i < Math.min(l.lines.length, cdLine + rows); i++) {
      const ln = l.lines[i];
      if (ln.text) pen.text(ln.text, x + ln.indent, y0 + (i - cdLine) * 7 * s, ln.color, s, 2);
    }
    if (cdLine + rows < l.lines.length) pen.textRight('MORE >', W - 6 * s, H - 18 * s, C.amber, s, 2);
  }
  function drawCodex() {
    const s = sc;
    header('CODEX', codexCount);
    if (s !== 1 && cdDetail) { hit('detail', -1, 0, 13 * s, W, H - 23 * s); drawDetail(8 * s, 18 * s, detailRows()); footer(); return; }
    const lw = s === 1 ? 156 : W - 16, rows = cdRows();
    cdTop = windowTop(cdTop, cdSel, rows, entries.length);
    for (let i = cdTop; i < Math.min(entries.length, cdTop + rows); i++) {
      const e = entries[i], y = 15 * s + (i - cdTop) * 8 * s, on = i === cdSel, f = found(e);
      hit('item', i, 6, y, lw, 8 * s);
      if (on) pen.rect(6, y, lw, 8 * s, C.cyan, 1);
      pen.text(f ? layoutOf(i).title : '- - -', 6 + 3 * s, y + 2 * s, on ? C.ink : f ? C.text : C.mute, s, 2);
      if (f) mark(layoutOf(i).status, 6 + lw - 7 * s, y + (s === 1 ? 1 : 0));
    }
    // Scroll bar: where the shown rows are in the list.
    const trackH = rows * 8 * s, th = Math.max(4, Math.round(trackH * rows / entries.length));
    pen.rect(6 + lw + 1, 15 * s + Math.round((trackH - th) * cdTop / Math.max(1, entries.length - rows)), 2, th, C.dim, 1);
    if (s === 1) { hit('detail', -1, 6 + lw + 5, 13, W - lw - 11, H - 23); pen.rect(6 + lw + 5, 15, 1, H - 28, C.ink, 1); drawDetail(6 + lw + 10, 18, detailRows()); }
    footer();
  }

  function drawDeath() {
    const s = sc, bh = 62 * s, by = Math.round((H - bh) / 2);
    pen.rect(0, by, W, bh, C.panel, 3);
    pen.rect(0, by, W, s, C.red, 4); pen.rect(0, by + bh - s, W, s, C.red, 4);
    pen.textCentre('CARRIER SCRAPPED', W / 2, by + 8 * s, C.red, 2 * s, 5);
    pen.textCentre(deathLines[0], W / 2, by + 26 * s, C.text, s, 5);
    pen.textCentre(deathLines[1], W / 2, by + 36 * s, C.dim, s, 5);
    if (mute === 0 && !((tick >> 5) & 1)) pen.textCentre(deathLines[2], W / 2, by + 49 * s, C.amber, s, 5);
  }

  function drawRecap() {
    const s = sc;
    header('LOT REPORT', recapTitle);
    const rows = Math.floor((H - 26 * s) / (8 * s));
    const w = Math.min(W - 12 * s, 280 * s), x = Math.round((W - w) / 2);
    for (let i = 0; i < Math.min(rows, recap.length); i++) {
      const r = recap[i], y = 17 * s + i * 8 * s;
      pen.text(r.label, x, y, C.dim, s, 2);
      pen.textRight(r.value, x + w, y, r.color, s, 2);
      pen.rect(x, y + 6 * s, w, 1, C.ink, 1);
    }
    footer();
  }

  function build(out, camX = 0, camY = 0) {
    pen.begin(out, camX, camY);
    hitN = 0;
    if (mode === 'title') drawTitle();
    else if (mode === 'settings') drawSettings();
    else if (mode === 'controls') drawControls();
    else if (mode === 'codex') drawCodex();
    else if (mode === 'recap') { hit('any', -1, 0, 0, W, H); drawRecap(); }
    else {
      if (hudState && !hitOnly) hud.draw(pen, hudState, sc);
      if (mode === 'pause') drawPause(); else if (mode === 'death') { hit('any', -1, 0, 0, W, H); drawDeath(); }
    }
    return out;
  }

  // ---------------------------------------------------------------- the mouse
  // Lay out the screen as it is now, with a pen of its own, so the boxes match the state even between frames.
  function refreshHits() {
    pen = hitPen; hitOnly = true;
    build(scratch, 0, 0);
    pen = drawPen; hitOnly = false; scratch.length = 0;
  }
  function hitAt(x, y) {
    if (mode === 'play') return null;
    refreshHits();
    for (let k = hitN - 1; k >= 0; k--) { const b = hitPool[k]; if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return b; }
    return null;
  }
  // Point at a box: select its row. True if the selection moved.
  function hover(b) {
    if (b.kind === 'item' || b.kind === 'value') {
      if (mode === 'codex') { if (cdSel === b.i) return false; cdSel = b.i; cdLine = 0; return true; }
      if (sel === b.i) return false;
      sel = b.i; eraseArmed = false; return true;
    }
    if (b.kind === 'cell') { if (sel === b.i && ctlCol === b.c) return false; sel = b.i; ctlCol = b.c; return true; }
    return false;
  }
  // The wheel: the list moves one row under a still selection, which is pulled along when it would leave the view.
  // A list that fits moves its selection instead.
  function wheel(dir, b) {
    if (mode === 'controls') {
      const rows = ctlRows(), max = Math.max(0, CONTROL_ROWS - rows), t = Math.max(0, Math.min(max, top + dir));
      if (t !== top) { top = t; sel = Math.max(top, Math.min(top + rows - 1, sel)); return true; }
      const s0 = sel; sel = Math.max(0, Math.min(CONTROL_ROWS - 1, sel + dir)); return sel !== s0;
    }
    if (mode !== 'codex') return false;
    if ((sc !== 1 && cdDetail) || (b && b.kind === 'detail')) {
      const l0 = cdLine; nav(sc !== 1 ? dir : 0, sc !== 1 ? 0 : dir); return cdLine !== l0;
    }
    const rows = cdRows(), n = entries.length, max = Math.max(0, n - rows), t = Math.max(0, Math.min(max, cdTop + dir));
    const s0 = cdSel, t0 = cdTop;
    if (t !== cdTop) { cdTop = t; cdSel = Math.max(cdTop, Math.min(cdTop + rows - 1, cdSel)); }
    else cdSel = Math.max(0, Math.min(n - 1, cdSel + dir));
    if (cdSel !== s0) cdLine = 0;
    return cdSel !== s0 || cdTop !== t0;
  }
  // A row whose click only selects it: a codex entry at scale 1 (its page is beside the list already) and the name of
  // an action on the controls screen (its key cells are the click boxes that bind).
  const selectOnly = (b) => b.kind === 'item' && ((mode === 'codex' && sc === 1) || (mode === 'controls' && b.i < BIND_ACTIONS.length));
  const chooses = (b) => b.kind !== 'panel' && b.kind !== 'detail' && !selectOnly(b);
  function pointer(type, x, y, button = 0) {
    if (mode === 'play') return '';
    const b = hitAt(x, y);
    if (type === 'move') return !capture && b && hover(b) ? 'move' : '';
    if (type === 'wheel') return !capture && wheel(button > 0 ? 1 : -1, b) ? 'move' : '';
    if (type !== 'down') return '';
    if (capture) { if (button === 2) { capture = null; say('NO CHANGE'); return 'back'; } return ''; }
    if (mute > 0 && mode === 'death') return '';            // a player still clicking at the death does not skip the band
    if (button === 2) {
      if (mode === 'title' || mode === 'recap' || mode === 'death') return '';
      back(); return 'back';
    }
    if (button !== 0) return '';
    if (!b) { if (mode === 'pause') { back(); return 'back'; } return ''; }   // outside the pause panel: resume
    if (b.kind === 'any') { confirm(); return 'ok'; }
    if (b.kind === 'item') {
      const moved = hover(b);
      if (!chooses(b)) return moved ? 'move' : '';
      confirm(); return 'ok';
    }
    if (b.kind === 'cell') { hover(b); confirm(); return 'ok'; }
    if (b.kind === 'value') {
      hover(b);
      const id = SETTING_ITEMS[b.i];
      changeSetting(id, id === 'volume' && x < b.x + b.w / 2 ? -1 : 1);
      return 'ok';
    }
    return '';
  }

  const ui = {
    hud, pen: drawPen, entries,
    get mode() { return mode; },
    get blocking() { return mode !== 'play'; },
    get fullscreen() { return mode === 'title' || mode === 'settings' || mode === 'controls' || mode === 'codex' || mode === 'recap'; },
    get capturing() { return capture; },
    get scale() { return sc; },
    get note() { return note; },
    get selected() { return mode === 'codex' ? entries[cdSel].id : mode === 'controls' ? (BIND_ACTIONS[sel] || (sel === BIND_ACTIONS.length ? 'reset' : 'back')) : (mode === 'title' || mode === 'pause' || mode === 'settings') ? itemsOf(mode)[sel] : ''; },
    // 1, or 2 for a small screen. The layouts of the codex are made again for the new scale when they are used.
    setScale(n) { sc = n === 2 ? 2 : 1; top = 0; cdTop = 0; cdLine = 0; makeHint(); },
    setHud(state) { hudState = state; },
    setTouchHint(on) { touchHint = !!on; makeHint(); },
    setShowAll(on) { showAll = !!on; },
    get hint() { return hint; },
    open, step, build, pointer,
    clickable(x, y) { const b = hitAt(x, y); return !!b && b.kind !== 'panel' && b.kind !== 'detail'; },
    hits() { if (mode === 'play') return []; refreshHits(); return hitPool.slice(0, hitN).map((b) => ({ ...b })); },
    captureKey: (code) => captured('keys', code),
    capturePad: (button) => captured('pad', button),
    cancelCapture() { if (capture) { capture = null; say('NO CHANGE'); } },
    take() { if (cmdR >= cmdN) return null; return cmdPool[cmdR++ % cmdPool.length]; },
    // Mark a codex entry as found and save. Returns true if it is new.
    unlock(id) {
      if (data.codex[id] === true || !entries.some((e) => e.id === id)) return false;
      data.codex[id] = true; save.write(); count();
      hud.banner('CODEX: NEW ENTRY', C.cyan, 'NEW CODEX');
      return true;
    },
    // A line in the HUD row, between the health box and the cells. short: the text for a narrow row (scale 2).
    banner(text, color, short, ticks) { hud.banner(text, color, short, ticks); },
    // Draw a frame that holds only the UI (title, menus, codex, lot report). The light is flat white.
    draw(renderer, time = 0) {
      shapes.length = 0;
      build(shapes, 0, 0);
      FRAME.time = time;
      renderer.begin(FRAME);
      renderer.drawShape(shapes);
      renderer.end();
      return shapes.length;
    },
  };
  makeHint(); count();
  return ui;
}
