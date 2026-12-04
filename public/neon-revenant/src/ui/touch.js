// ui/touch.js: on-screen controls for a phone or tablet. Lane R5-touch; restyled by lane UIBEAUTY after
// play-test 1 ("symbols instead of text", "show a button only when it does something").
//
// A DOM overlay over the canvas (crisp at any size, no HUD records, nothing on the GPU path):
//   left thumb    a floating stick: left, right, and up / down when the push is mostly vertical
//   right thumb   round glass buttons with pixel glyphs, no words: JUMP, melee and ranged (the carried
//                 weapons' icons; the ranged ring is the heat meter; lane ARSENAL: while a hold charges
//                 either one its ring fills cyan, then glows white when the charge is full), ROLL, PARRY, skill 1 and skill 2
//                 (the carried skills' icons with a cooldown sweep, dim when energy is short), MEDKIT
//                 (with the count), USE, and OVERDRIVE (a ring of its charge; it glows when ready).
//                 Skill 2, MEDKIT and USE appear only when they do something: a second skill carried,
//                 a medkit left, something in reach. A finger may slide between buttons.
//   top           MAP and PAUSE, left of the minimap (landscape) or under the picture (portrait)
// After a few seconds without a touch the buttons fade back. Every finger is tracked on its own
// (multi-touch). The controls feed core/input.js setVirtual(), so buffering, menus and replays see keys.
//
// main.js writes touch.hud (icons, cooldowns, heat, medkits, use, OVERDRIVE) each frame and calls
// touch.applyHud(); the DOM is touched only on a change. The HUD block rectangles (ui.hudBlocks) place
// the buttons clear of the HUD; the rectangle of the top buttons is given back as ui.touchTop.
//
// While a screen is open the controls hide and a tap goes to menus.tap(), or to a screen added
// with addScreen({ active, tap(fx, fy) }) (the safehouse and resume screens of ui/runscreens.js).
// On the run-complete screen a tap is a JUMP press (what main.js waits for).
//
// Shown on a coarse-pointer device from the start, elsewhere from the first touch; a key press
// hides the controls again until the next touch. ?touch=1 forces them on, ?touch=0 off.
// Audio: browsers only allow sound from a finished touch, so every touchend sends the window a
// 'pointerdown' event from inside that gesture, which is the unlock signal main.js listens for.
//
// frame(ui) is called once per rendered frame by menus.draw; it touches the DOM only on a change.

import { ACTION } from '../contracts.js';
import { ICON, paintIcons } from './icons.js';

const MODE_PLAY = 1, MODE_MENU = 2, MODE_WIN = 3;
const STICK_R = 54, DEAD_X = 0.28, DEAD_Y = 0.55, VERTICAL_BIAS = 0.7, UP_DEAD = 0.4, UP_BIAS = 0.5;
const TAP_SLOP = 24, GUARD_MS = 350;       // a death or win screen ignores taps this long: thumbs are still busy
const IDLE_MS = 4000;                      // buttons fade back after this long without a touch
const CLUSTER_W = 278, CLUSTER_H = 222;    // the right-thumb cluster's extent at scale 1, CSS px

// id, glyph (an ICON id, or the touch.hud field that holds one), actions, diameter, dx (centre left of
// the right edge), dy (centre above the cluster's floor). 'grenade' is skill slot 1 (the id predates loot).
const CLUSTER = [
  ['jump', ICON.JUMP, [ACTION.JUMP], 72, 54, 48],
  ['melee', 'melee', [ACTION.MELEE], 66, 132, 34],
  ['roll', ICON.ROLL, [ACTION.ROLL], 54, 40, 126],
  ['ranged', 'ranged', [ACTION.RANGED], 54, 116, 110],
  ['parry', ICON.PARRY, [ACTION.PARRY], 48, 200, 34],
  ['grenade', 'skill1', [ACTION.SKILL1], 48, 184, 100],
  ['skill2', 'skill2', [ACTION.SKILL2], 48, 254, 90],
  ['medkit', ICON.MEDKIT, [ACTION.MEDKIT], 40, 204, 164],
  ['interact', ICON.USE, [ACTION.INTERACT, ACTION.SKILL2], 50, 44, 198],   // E is both (G17)
  ['ult', ICON.ULT, [ACTION.ULT], 50, 122, 182],                           // lane LOOT: OVERDRIVE
];
const TOP = [
  ['pause', ICON.PAUSE, [ACTION.PAUSE], 34],
  ['map', ICON.MAP, [ACTION.MAP], 34],
];
const WARM = { jump: 1, melee: 1 };

const CSS_TEXT = `
#pv-touch { position: fixed; inset: 0; pointer-events: none; z-index: 10; display: none;
  -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
#pv-touch .pv-b { position: absolute; box-sizing: border-box; border-radius: 50%;
  background: radial-gradient(circle at 50% 35%, rgba(28, 40, 62, 0.40), rgba(5, 8, 14, 0.26) 72%);
  border: 1.5px solid rgba(140, 210, 235, 0.38); box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.07);
  opacity: 0.92; transition: opacity 0.25s ease, transform 0.08s ease; }
#pv-touch .pv-b .ic { position: absolute; left: 22%; top: 22%; width: 56%; height: 56%; background: center / contain no-repeat;
  image-rendering: pixelated; filter: drop-shadow(0 1px 0 rgba(0, 0, 0, 0.85)); transition: opacity 0.15s; }
#pv-touch .pv-b::after { content: ''; position: absolute; inset: 0; border-radius: 50%; pointer-events: none;
  background: conic-gradient(rgba(3, 5, 10, 0.78) calc(var(--cd, 0) * 1turn), transparent 0); }
#pv-touch .pv-b::before { content: ''; position: absolute; inset: -4px; border-radius: 50%; pointer-events: none;
  background: conic-gradient(var(--rc, #ff3fd0) calc(var(--rf, 0) * 1turn), transparent 0);
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2.5px));
  mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2.5px)); }
#pv-touch .pv-b.warm { border-color: rgba(255, 150, 70, 0.48); }
#pv-touch .pv-b.on { transform: scale(0.9); opacity: 1; border-color: rgba(190, 245, 255, 0.95);
  background: radial-gradient(circle, rgba(53, 214, 232, 0.40), rgba(53, 214, 232, 0.10) 72%); box-shadow: 0 0 14px rgba(53, 214, 232, 0.55); }
#pv-touch .pv-b.warm.on { border-color: #ffd75a; background: radial-gradient(circle, rgba(255, 140, 50, 0.45), rgba(255, 122, 26, 0.10) 72%);
  box-shadow: 0 0 14px rgba(255, 122, 26, 0.6); }
#pv-touch .pv-b.dim .ic { opacity: 0.35; }
#pv-touch .pv-b .n { position: absolute; right: -4px; bottom: -4px; min-width: 15px; height: 15px; padding: 0 3px; box-sizing: border-box;
  border-radius: 8px; background: #0a0e16; border: 1px solid rgba(255, 215, 90, 0.65); color: #ffd75a;
  font: 700 9px/13px ui-monospace, Menlo, monospace; text-align: center; }
#pv-touch .pv-b.charged { box-shadow: 0 0 16px rgba(160, 240, 255, 0.85); animation: pv-charged 0.27s ease-in-out infinite alternate; }
@keyframes pv-charged { from { box-shadow: 0 0 6px rgba(160, 240, 255, 0.5); } to { box-shadow: 0 0 20px rgba(230, 250, 255, 1); } }
#pv-touch .pv-b.ult { opacity: 0.6; }
#pv-touch .pv-b.ult.ready { opacity: 1; border-color: #ff3fd0; animation: pv-pulse 1.1s ease-in-out infinite; }
#pv-touch .pv-b.ult.live { opacity: 1; background: radial-gradient(circle, rgba(255, 63, 208, 0.48), rgba(255, 63, 208, 0.10) 72%); }
#pv-touch .pv-b.top { opacity: 0.6; }
#pv-touch.idle .pv-b:not(.on):not(.ready):not(.live) { opacity: 0.6; }
#pv-touch .pv-b.off { opacity: 0 !important; transform: scale(0.6); }
@keyframes pv-pulse { 0%, 100% { box-shadow: 0 0 4px rgba(255, 63, 208, 0.5); } 50% { box-shadow: 0 0 18px rgba(255, 63, 208, 0.95); } }
#pv-touch .pv-stick { position: absolute; box-sizing: border-box; border-radius: 50%; border: 1.5px solid rgba(140, 210, 235, 0.24);
  background: radial-gradient(circle, rgba(10, 16, 26, 0.20), rgba(10, 16, 26, 0.04) 72%); opacity: 0.7; transition: opacity 0.25s; }
#pv-touch.idle .pv-stick:not(.on) { opacity: 0.4; }
#pv-touch .pv-stick.on { opacity: 1; }
#pv-touch .pv-stick i { position: absolute; width: 6px; height: 6px; border: solid rgba(200, 232, 245, 0.45); border-width: 2px 2px 0 0; }
#pv-touch .pv-stick i:nth-child(1) { left: calc(50% - 4px); top: 9px; transform: rotate(-45deg); }
#pv-touch .pv-stick i:nth-child(2) { left: calc(50% - 4px); bottom: 9px; transform: rotate(135deg); }
#pv-touch .pv-stick i:nth-child(3) { top: calc(50% - 4px); left: 10px; transform: rotate(-135deg); }
#pv-touch .pv-stick i:nth-child(4) { top: calc(50% - 4px); right: 10px; transform: rotate(45deg); }
#pv-touch .pv-knob { position: absolute; border-radius: 50%; box-sizing: border-box; border: 1.5px solid rgba(220, 245, 255, 0.65);
  background: radial-gradient(circle at 50% 38%, rgba(130, 232, 245, 0.55), rgba(53, 214, 232, 0.22)); box-shadow: 0 0 12px rgba(53, 214, 232, 0.35); }
#pv-touch .pv-deck { position: absolute; left: 0; right: 0; bottom: 0; display: none; border-top: 1px solid rgba(53, 214, 232, 0.28);
  background: linear-gradient(180deg, rgba(53, 214, 232, 0.10), transparent 4px), repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.02) 0 1px, transparent 1px 4px),
    radial-gradient(120% 55% at 50% 100%, #0c1628 0%, #05070d 72%); }
#pv-touch .pv-b.hint:not(.off) { opacity: 1 !important; border-color: #ffd75a; outline: 2.5px solid #ffd75a; outline-offset: 4px;
  animation: pv-hint 0.8s ease-in-out infinite; }
@keyframes pv-hint { 0%, 100% { outline-offset: 3px; outline-color: rgba(255, 215, 90, 0.45); } 50% { outline-offset: 7px; outline-color: #ffd75a; } }
#pv-touch .pv-b.hint.hold:not(.off) { animation: pv-hold 1.3s ease-in infinite; }
@keyframes pv-hold { 0% { outline-offset: 2px; outline-color: rgba(255, 215, 90, 0.35); } 85% { outline-offset: 11px; outline-color: #ffffff; } 100% { outline-offset: 2px; outline-color: #ffd75a; } }
#pv-touch .pv-stick[data-hint] { opacity: 1 !important; border-color: rgba(255, 215, 90, 0.85); }
#pv-touch .pv-stick[data-hint="up"] i:nth-child(1), #pv-touch .pv-stick[data-hint="down"] i:nth-child(2),
#pv-touch .pv-stick[data-hint="side"] i:nth-child(3), #pv-touch .pv-stick[data-hint="side"] i:nth-child(4) {
  width: 13px; height: 13px; margin: -3px 0 0 -3px; border-color: #ffd75a; border-width: 4px 4px 0 0; filter: drop-shadow(0 0 4px #ffd75a);
  animation: pv-blink 0.8s steps(2, jump-none) infinite; }
@keyframes pv-blink { from { opacity: 1; } to { opacity: 0.35; } }
#pv-safe { position: fixed; left: 0; top: 0; width: 0; height: 0; visibility: hidden;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
`;

/**
 * @param {{input: {setVirtual:Function}, menus: {active:string, winShown:boolean, tap:Function}}} opts
 * @returns {{active: boolean, hud: object, applyHud: () => void, frame: (ui: object) => void, addScreen: (s: object) => void, destroy: () => void, layout: () => object}}
 */
export function createTouch({ input, menus }) {
  const doc = document, win = window;
  const force = new URLSearchParams(win.location.search).get('touch');
  const coarse = !!(win.matchMedia && win.matchMedia('(pointer: coarse)').matches) && (navigator.maxTouchPoints || 0) > 0;
  let root = null, safe = null, style = null, stickEl = null, knobEl = null, deckEl = null;
  let enabled = false, hiddenByKey = false, mode = 0, screen = '', since = 0, portrait = false, dirty = true;
  let lastW = 0, lastH = 0, lastSig = '', lastTouch = 0, idle = false;
  let uiRef = null;
  let hintKey = '|';                                      // lane TUTOR: what pulses now
  let hintIds = null, hintDir = '', hintHold = false, hintSet = false;   // FIX11: the last setHint args (no string per frame)
  const extra = [];                                       // screens outside menus.js: { active, tap(fx, fy) }
  const buttons = [];                                     // { id, el, ic, actions, x, y, r, held, off, glyph, v }
  const byId = {};
  const fingers = new Map();                              // touch identifier -> { kind, x0, y0, button, since }
  const stick = { x: 0, y: 0, r: STICK_R, restX: 0, restY: 0, id: -1, dx: 0, dy: 0 };
  const dirs = [false, false, false, false];              // left, right, up, down as sent
  const DIR_ACTIONS = [ACTION.LEFT, ACTION.RIGHT, ACTION.UP, ACTION.DOWN];
  // What main.js tells the buttons (icons are ui/icons.js ids, -1 = none).
  const hud = { melee: ICON.SABER, ranged: ICON.BLASTER, skill1: ICON.GRENADE, skill2: -1, cd1: 0, cd2: 0, short1: false, short2: false,
    heat: 0, hot: false, med: 1, use: false, ult: 0, live: 0, chargeM: 0, chargeR: 0, readyM: false, readyR: false };
  const urls = new Map();                                 // icon id -> data URL of its pixels
  let atlas = null, table = null;

  function el(tag, cls, parent, text) {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  /** The pixels of one icon as a PNG data URL, painted from ui/icons.js (the same art as the HUD). */
  function iconUrl(id) {
    if (id < 0) return '';
    let u = urls.get(id);
    if (u) return u;
    if (!atlas) { atlas = new Uint8ClampedArray(256 * 256 * 4); table = paintIcons(atlas, 256, 0); }
    const x = table[id * 4], y = table[id * 4 + 1], w = table[id * 4 + 2], h = table[id * 4 + 3];
    const c = doc.createElement('canvas');
    c.width = w; c.height = h;
    const img = c.getContext('2d').createImageData(w, h);
    for (let r = 0; r < h; r++) img.data.set(atlas.subarray(((y + r) * 256 + x) * 4, ((y + r) * 256 + x + w) * 4), r * w * 4);
    c.getContext('2d').putImageData(img, 0, 0);
    u = 'url("' + c.toDataURL() + '")';
    urls.set(id, u);
    return u;
  }

  function setGlyph(b, id) {
    if (b.glyph === id) return;
    b.glyph = id;
    b.ic.style.backgroundImage = iconUrl(id);
  }
  function setOff(b, off) {
    if (b.off === off) return;
    b.off = off;
    b.el.classList.toggle('off', off);
    if (off && b.held) { b.held = 1; hold(b, false); }
  }
  function setClass(b, cls, on) {
    const k = 'c_' + cls;
    if (b.v[k] === on) return;
    b.v[k] = on;
    b.el.classList.toggle(cls, on);
  }
  /** A CSS variable, rounded so a slow sweep is not a DOM write every frame. */
  function setVar(b, name, v) {
    const q = Math.round(v * 60) / 60;
    if (b.v[name] === q) return;
    b.v[name] = q;
    b.el.style.setProperty(name, String(q));
  }

  function build() {
    if (root) return;
    style = el('style', '', doc.head, CSS_TEXT);
    safe = el('div', '', doc.body); safe.id = 'pv-safe';
    root = el('div', '', doc.body); root.id = 'pv-touch';
    deckEl = el('div', 'pv-deck', root);                     // portrait: the console under the picture
    stickEl = el('div', 'pv-stick', root);
    for (let i = 0; i < 4; i++) el('i', '', stickEl);
    knobEl = el('div', 'pv-knob', root);
    for (const [id, glyph, actions, d] of CLUSTER.concat(TOP)) {
      const top = TOP.some((t) => t[0] === id);
      const e = el('div', 'pv-b' + (WARM[id] ? ' warm' : '') + (id === 'ult' ? ' ult' : '') + (top ? ' top' : ''), root);
      e.dataset.id = id;
      const ic = el('i', 'ic', e);
      const b = { id, el: e, ic, actions, d, x: 0, y: 0, r: d / 2, held: 0, off: false, glyph: -2, v: {}, n: null };
      if (id === 'medkit') b.n = el('b', 'n', e);
      if (id === 'ult') e.style.setProperty('--rc', '#ff3fd0');
      buttons.push(b); byId[id] = b;
      setGlyph(b, typeof glyph === 'number' ? glyph : hud[glyph]);
    }
    // No pinch or double-tap zoom, no rubber-band scroll, content under the notch (insets are read back).
    const meta = doc.querySelector('meta[name="viewport"]');
    if (meta) meta.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
    doc.documentElement.style.touchAction = 'none';
    doc.documentElement.style.overscrollBehavior = 'none';
    applyHud();
  }

  /** Bring the buttons in line with touch.hud. DOM writes only for what changed. */
  function applyHud() {
    if (!root) return;
    const h = hud;
    setGlyph(byId.melee, h.melee); setGlyph(byId.ranged, h.ranged);
    const s1 = byId.grenade, s2 = byId.skill2, med = byId.medkit, ult = byId.ult, rg = byId.ranged;
    setGlyph(s1, h.skill1); setOff(s1, h.skill1 < 0);
    setGlyph(s2, h.skill2); setOff(s2, h.skill2 < 0);
    setVar(s1, '--cd', h.cd1 > 0 ? h.cd1 : 0); setClass(s1, 'dim', !!h.short1);
    setVar(s2, '--cd', h.cd2 > 0 ? h.cd2 : 0); setClass(s2, 'dim', !!h.short2);
    const n = h.med | 0;
    setOff(med, n <= 0);
    if (med.v.count !== n) { med.v.count = n; med.n.textContent = String(n); }
    setOff(byId.interact, !h.use);
    // the ranged ring is the heat meter: yellow, orange, red; locked when overheated.
    // Lane ARSENAL: while a charge builds, the ring of the held button is the charge: cyan filling, white and
    // pulsing when full (melee and ranged alike).
    const me = byId.melee;
    setVar(me, '--rf', h.chargeM > 0 ? h.chargeM : 0);
    const mc = h.readyM ? '#f4f7fa' : '#35d6e8';
    if (me.v.rc !== mc) { me.v.rc = mc; me.el.style.setProperty('--rc', mc); }
    setClass(me, 'charged', !!h.readyM);
    const charging = h.chargeR > 0;
    setVar(rg, '--rf', charging ? h.chargeR : h.heat);
    const hc = charging ? (h.readyR ? '#f4f7fa' : '#35d6e8') : h.hot || h.heat >= 0.7 ? '#ff3340' : h.heat >= 0.45 ? '#ff7a1a' : '#ffd75a';
    if (rg.v.rc !== hc) { rg.v.rc = hc; rg.el.style.setProperty('--rc', hc); }
    setClass(rg, 'dim', !!h.hot);
    setClass(rg, 'charged', !!h.readyR);
    setVar(ult, '--rf', h.live > 0 ? h.live : h.ult);
    setClass(ult, 'ready', h.ult >= 1 && !(h.live > 0));
    setClass(ult, 'live', h.live > 0);
  }

  function enable() {
    hiddenByKey = false;
    if (enabled) { dirty = true; return; }
    enabled = true; dirty = true;
    build();
    place();
    show();
  }

  // ---- layout: everything in CSS px, kept clear of the HUD blocks (ui.hudBlocks of the last frame)
  function place() {
    if (!root) return;
    const W = win.innerWidth, H = win.innerHeight;
    portrait = H > W;
    const cs = getComputedStyle(safe);
    const sr = parseFloat(cs.paddingRight) || 0, sl = parseFloat(cs.paddingLeft) || 0, st = parseFloat(cs.paddingTop) || 0, sb = parseFloat(cs.paddingBottom) || 0;
    const view = fitCanvas(W, st);                       // portrait: the picture sits on top, thumbs below it
    let s = portrait ? Math.max(0.72, Math.min(1.15, W / 390)) : Math.max(0.72, Math.min(1.3, Math.min(H / 380, W / 760)));
    // The HUD's right column (minimap and money) in CSS px; before the first HUD frame, a fair guess.
    const k = uiRef && uiRef.backW > 0 ? W / uiRef.backW : 1;
    const B = uiRef && uiRef.hudBlocks;
    let colBottom = 70, mapLeft = W - sr - 90, mapTop = st + 6, mapH = 34;
    if (B && B.map[2] > 0) {
      colBottom = Math.max(B.map[1] + B.map[3], B.money[1] + B.money[3]) * k + 6;
      mapLeft = B.map[0] * k; mapTop = B.map[1] * k; mapH = B.map[3] * k;
    }
    const floor = portrait ? H - sb - 22 : H - sb - 6;
    s = Math.max(0.62, Math.min(s, portrait ? (floor - view - 64) / CLUSTER_H : (floor - colBottom) / CLUSTER_H));
    // The cluster and the stick share the width: neither may reach into the other (portrait, small phones).
    s = Math.max(0.62, Math.min(s, (W - sl - sr - (portrait ? 18 : 30) - 12) / (CLUSTER_W + 2 * STICK_R)));
    for (let i = 0; i < CLUSTER.length; i++) {
      const c = CLUSTER[i], b = buttons[i];
      b.r = c[3] * s / 2; b.x = W - sr - c[4] * s; b.y = floor - c[5] * s;
    }
    // MAP and PAUSE: left of the minimap (landscape), under the picture on the right (portrait).
    let tl = 1e9, tt = 1e9, tr = -1e9, tb = -1e9;
    for (let i = 0; i < TOP.length; i++) {
      const b = buttons[CLUSTER.length + i];
      b.r = TOP[i][3] / 2;
      if (portrait) { b.x = W - sr - 24 - i * 46; b.y = view + 28; }
      else { b.x = mapLeft - 8 - b.r - i * (2 * b.r + 8); b.y = Math.max(mapTop + mapH / 2, st + b.r + 4); }
      tl = Math.min(tl, b.x - b.r); tr = Math.max(tr, b.x + b.r); tt = Math.min(tt, b.y - b.r); tb = Math.max(tb, b.y + b.r);
    }
    if (uiRef) uiRef.touchTop = portrait ? null : [tl / k, tt / k, (tr - tl) / k, (tb - tt) / k];
    // FIX8 (round 8, finding 6): the thumb cluster and the stick over the picture, backbuffer px (landscape only),
    // so story bubbles keep clear of them.
    if (uiRef) {
      let cl = 1e9, ct = 1e9, cr = -1e9, cb = -1e9;
      for (let i = 0; i < CLUSTER.length; i++) { const b = buttons[i]; cl = Math.min(cl, b.x - b.r); cr = Math.max(cr, b.x + b.r); ct = Math.min(ct, b.y - b.r); cb = Math.max(cb, b.y + b.r); }
      const sr2 = STICK_R * s, sx = sl + sr2 + 30 * s, sy = H - sb - sr2 - 26 * s;
      uiRef.touchCluster = portrait ? null : [cl / k, ct / k, (cr - cl) / k, (cb - ct) / k];
      uiRef.touchStick = portrait ? null : [(sx - sr2) / k, (sy - sr2) / k, 2 * sr2 / k, 2 * sr2 / k];
    }
    for (const b of buttons) {
      const st2 = b.el.style, d = b.r * 2;
      st2.width = st2.height = d + 'px'; st2.left = (b.x - b.r) + 'px'; st2.top = (b.y - b.r) + 'px';
    }
    stick.r = STICK_R * s;
    stick.restX = sl + stick.r + (portrait ? 18 : 30 * s); stick.restY = H - sb - stick.r - (portrait ? 36 : 26 * s);
    if (stick.id < 0) { stick.x = stick.restX; stick.y = stick.restY; stick.dx = stick.dy = 0; }
    deckEl.style.display = portrait ? 'block' : 'none';
    if (portrait) deckEl.style.top = view + 'px';
    drawStick();
  }

  /** Size the canvas for the orientation. Returns the bottom of the picture in CSS px. */
  function fitCanvas(W, safeTop) {
    const c = doc.getElementById('game');
    if (!c || !c.style) return win.innerHeight;
    // Portrait: in play the picture sits on top and the thumbs below it; a screen (menu, safehouse, cards) gets the whole page.
    const pic = portrait && mode !== MODE_MENU && mode !== MODE_WIN;
    const top = pic ? Math.round(safeTop) : 0, h = pic ? Math.round(W * 9 / 16) : 0;
    const wantTop = pic ? top + 'px' : '0px', wantH = pic ? h + 'px' : '100dvh';
    if (c.style.top !== wantTop) c.style.top = wantTop;
    if (c.style.height !== wantH) c.style.height = wantH;
    return pic ? top + h : win.innerHeight;
  }

  function drawStick() {
    const r = stick.r, kn = r * 0.44, s = stickEl.style, n = knobEl.style;
    s.width = s.height = r * 2 + 'px'; s.left = (stick.x - r) + 'px'; s.top = (stick.y - r) + 'px';
    n.width = n.height = kn * 2 + 'px'; n.left = (stick.x + stick.dx - kn) + 'px'; n.top = (stick.y + stick.dy - kn) + 'px';
    stickEl.classList.toggle('on', stick.id >= 0);
  }

  function show() {
    if (!root) return;
    root.style.display = enabled && !hiddenByKey && mode === MODE_PLAY ? 'block' : 'none';
  }

  // ---- holds
  function setDir(i, v) { if (dirs[i] !== v) { dirs[i] = v; input.setVirtual(DIR_ACTIONS[i], v); } }
  function stickRelease() {
    stick.id = -1; stick.dx = stick.dy = 0; stick.x = stick.restX; stick.y = stick.restY;
    for (let i = 0; i < 4; i++) setDir(i, false);
    if (stickEl) drawStick();
  }
  function stickMove(x, y) {
    let dx = x - stick.x, dy = y - stick.y;
    const m = Math.hypot(dx, dy), r = stick.r;
    if (m > r) {                                          // the base follows a long drag, so turning back is quick
      stick.x += dx * (m - r) / m; stick.y += dy * (m - r) / m;
      dx *= r / m; dy *= r / m;
    }
    stick.dx = dx; stick.dy = dy;
    const nx = dx / r, ny = dy / r, vertical = Math.abs(ny) > Math.abs(nx) * VERTICAL_BIAS;
    setDir(0, nx < -DEAD_X); setDir(1, nx > DEAD_X);
    // Play-test 1: up-and-across counts as Up (ladders, slabs), from about 27 degrees above level.
    // Down stays strict: a stray Down would drop the hero through a slab or fast-fall him.
    setDir(2, ny < -UP_DEAD && -ny > Math.abs(nx) * UP_BIAS); setDir(3, vertical && ny > DEAD_Y);
    drawStick();
  }
  function hold(b, on) {
    const was = b.held;
    b.held = Math.max(0, was + (on ? 1 : -1));
    if (!!was === !!b.held) return;
    b.el.classList.toggle('on', !!b.held);
    for (const a of b.actions) input.setVirtual(a, !!b.held);
  }
  function releaseAll() {
    for (const f of fingers.values()) f.kind = 'dead';    // a finger from before the change does nothing more
    for (const b of buttons) { if (b.held) { b.held = 1; hold(b, false); } }
    stickRelease();
  }
  function buttonAt(x, y) {
    let best = null, bd = 1e9;
    for (const b of buttons) {
      if (b.off) continue;                                // a hidden button takes no touch
      const d = Math.hypot(x - b.x, y - b.y) - b.r;
      if (d < 12 && d < bd) { best = b; bd = d; }
    }
    return best;
  }

  /** The open screen outside menus.js, or null. */
  function extraScreen() { for (let i = 0; i < extra.length; i++) if (extra[i].active) return extra[i]; return null; }
  function screenName() { if (menus.active) return menus.active; const x = extraScreen(); return x ? x.active : ''; }
  function currentMode() { return menus.active || extraScreen() ? MODE_MENU : menus.winShown ? MODE_WIN : MODE_PLAY; }
  function sync() {
    const m = currentMode(), name = screenName();
    if (m === mode && name === screen) return;
    const changed = m !== mode;
    mode = m; screen = name; since = performance.now();
    if (changed) { releaseAll(); if (portrait) place(); }   // portrait: the canvas size depends on the mode
    show();
  }

  // ---- events
  // Touches on the host page's own controls (the arcade's GAMES button and switcher) keep their native click and scroll.
  const foreign = (e) => !!(e.target && e.target.closest && e.target.closest('[data-switch], .gsw, [data-pt], [data-tutor], [data-armory]'));   // lanes TUTOR, ITEMS2

  function onStart(e) {
    if (force === '0' || foreign(e)) return;
    enable();
    if (e.cancelable) e.preventDefault();                 // no scroll, no zoom, no emulated mouse
    lastTouch = performance.now();
    sync(); show();
    for (const t of e.changedTouches) {
      const x = t.clientX, y = t.clientY, f = { kind: 'dead', x0: x, y0: y, button: null };
      fingers.set(t.identifier, f);
      if (mode !== MODE_PLAY) {
        const guarded = (mode === MODE_WIN || screen === 'death') && performance.now() - since < GUARD_MS;
        if (!guarded) f.kind = 'tap';
        continue;
      }
      const b = buttonAt(x, y);
      if (b) { f.kind = 'button'; f.button = b; hold(b, true); continue; }
      // lane STORY: a tap on a story bubble advances it (touch.playTap: { hits(fx, fy), tap(fx, fy) })
      if (touch.playTap) {
        const c = doc.getElementById('game'), r = c ? c.getBoundingClientRect() : null;
        if (r && r.width > 0 && touch.playTap.hits((x - r.left) / r.width, (y - r.top) / r.height)) { f.kind = 'ptap'; continue; }
      }
      if (x < win.innerWidth * (portrait ? 0.4 : 0.45) && y > win.innerHeight * (portrait ? 0.42 : 0.2) && stick.id < 0) {
        f.kind = 'stick'; stick.id = t.identifier;
        const r = stick.r;
        stick.x = Math.max(r * 0.6, x); stick.y = Math.min(win.innerHeight - r * 0.6, y);
        stickMove(x, y);
      }
    }
  }

  function onMove(e) {
    if (!enabled || foreign(e)) return;
    if (e.cancelable) e.preventDefault();
    lastTouch = performance.now();
    for (const t of e.changedTouches) {
      const f = fingers.get(t.identifier);
      if (!f) continue;
      if (f.kind === 'stick') stickMove(t.clientX, t.clientY);
      else if (f.kind === 'button') {
        const b = buttonAt(t.clientX, t.clientY);         // slide from one button to the next
        if (b && b !== f.button && b.id !== 'pause' && b.id !== 'map') { hold(f.button, false); f.button = b; hold(b, true); }
      }
    }
  }

  function onEnd(e) {
    if (!enabled || foreign(e)) return;
    if (e.cancelable) e.preventDefault();
    lastTouch = performance.now();
    const cancelled = e.type === 'touchcancel';
    for (const t of e.changedTouches) {
      const f = fingers.get(t.identifier);
      if (!f) continue;
      fingers.delete(t.identifier);
      if (f.kind === 'stick') stickRelease();
      else if (f.kind === 'button') hold(f.button, false);
      else if (f.kind === 'tap' && !cancelled && Math.hypot(t.clientX - f.x0, t.clientY - f.y0) < TAP_SLOP) {
        sync();
        if (mode === MODE_MENU) {
          const c = doc.getElementById('game'), r = c.getBoundingClientRect();
          const target = menus.active ? menus : extraScreen();
          const fx = (t.clientX - r.left) / r.width, fy = (t.clientY - r.top) / r.height;
          // FIX8 (round 8, finding 7): over a run screen (safehouse) a tap on the story bubble moves it on.
          if (!menus.active && touch.playTap && touch.playTap.hits(fx, fy)) touch.playTap.tap(fx, fy);
          else if (target) target.tap(fx, fy);
        } else if (mode === MODE_WIN) { input.setVirtual(ACTION.JUMP, true); input.setVirtual(ACTION.JUMP, false); }
      } else if (f.kind === 'ptap' && !cancelled && Math.hypot(t.clientX - f.x0, t.clientY - f.y0) < TAP_SLOP && touch.playTap) {
        const c = doc.getElementById('game'), r = c.getBoundingClientRect();
        touch.playTap.tap((t.clientX - r.left) / r.width, (t.clientY - r.top) / r.height);
      }
    }
    if (!cancelled) win.dispatchEvent(new Event('pointerdown'));   // audio unlock, inside a real user activation
  }

  function onKey(e) {
    if (!enabled || force === '1' || !e.isTrusted) return;
    hiddenByKey = true; releaseAll(); show();
  }
  function onResize() { dirty = true; if (enabled) { releaseAll(); place(); show(); } }
  function onBlur() { releaseAll(); fingers.clear(); }
  function stop(e) { if (enabled && !foreign(e) && e.cancelable) e.preventDefault(); }

  const active = { passive: false };
  win.addEventListener('touchstart', onStart, active);
  win.addEventListener('touchmove', onMove, active);
  win.addEventListener('touchend', onEnd, active);
  win.addEventListener('touchcancel', onEnd, active);
  win.addEventListener('keydown', onKey);
  win.addEventListener('resize', onResize);
  win.addEventListener('blur', onBlur);
  doc.addEventListener('gesturestart', stop, active);     // iOS pinch
  doc.addEventListener('dblclick', stop, active);

  const touch = {
    /** True while the touch layout is in use (menus.js draws large buttons then). */
    get active() { return enabled && !hiddenByKey; },
    /** Lane STORY: { hits(fx, fy), tap(fx, fy) } for taps on a story bubble in play (canvas fractions), or null. */
    playTap: null,
    /** What the buttons show; main.js writes it, then calls applyHud(). */
    hud,
    applyHud,
    /**
     * Lane TUTOR: pulse the buttons `ids` and the stick push `dir` ('up' | 'down' | 'side' | ''). null clears.
     * Wave 1C: hold true pulses them as a hold (a ring that grows slowly and snaps back: press and keep the thumb on).
     */
    setHint(ids, dir, hold) {
      // FIX11 (round 11, finding 15): the same arrays and args as last time (every frame of a lesson): nothing to build.
      if (root && hintSet && ids === hintIds && (dir || '') === hintDir && !!hold === hintHold) return;
      hintSet = !!root; hintIds = ids; hintDir = dir || ''; hintHold = !!hold;
      const key =(ids ? ids.join(',') : '') + '|' + (dir || '') + (hold ? '|H' : '');
      if (!root || key === hintKey) return;
      hintKey = key;
      for (const b of buttons) { const on = !!ids && ids.indexOf(b.id) >= 0; b.el.classList.toggle('hint', on); b.el.classList.toggle('hold', on && !!hold); }
      if (dir) stickEl.setAttribute('data-hint', dir); else stickEl.removeAttribute('data-hint');
    },
    frame(ui) {
      uiRef = ui;
      if (!enabled) return;
      sync();
      // Re-place when the canvas size or the HUD's right column moves (a new view, a compact HUD).
      const B = ui.hudBlocks;
      const sig = B && B.map[2] > 0 ? (B.map[0] | 0) + ',' + ((B.money[1] + B.money[3]) | 0) : '';
      if (dirty || ui.backW !== lastW || ui.backH !== lastH || (sig && sig !== lastSig)) {
        dirty = false; lastW = ui.backW; lastH = ui.backH; if (sig) lastSig = sig; place(); show();
      }
      const isIdle = mode === MODE_PLAY && fingers.size === 0 && performance.now() - lastTouch > IDLE_MS;
      if (isIdle !== idle && root) { idle = isIdle; root.classList.toggle('idle', idle); }
    },
    /** Lane LOOT: OVERDRIVE ready (charged) and live (running), for callers that do not write touch.hud. */
    setUlt(ready, live) { hud.ult = ready ? 1 : Math.min(hud.ult, 0.99); hud.live = live ? Math.max(hud.live, 0.01) : 0; applyHud(); },
    /** Route taps to another screen while its `active` is truthy and no menu is open. */
    addScreen(s) { if (s && extra.indexOf(s) < 0) extra.push(s); },
    /** Button and stick geometry in CSS px (tests). `shown` is false for a button hidden as not useful now. */
    layout() {
      return { portrait, mode, stick: { x: stick.restX, y: stick.restY, r: stick.r }, buttons: buttons.map((b) => ({ id: b.id, x: b.x, y: b.y, r: b.r, shown: !b.off })) };
    },
    destroy() {
      releaseAll();
      win.removeEventListener('touchstart', onStart, active); win.removeEventListener('touchmove', onMove, active);
      win.removeEventListener('touchend', onEnd, active); win.removeEventListener('touchcancel', onEnd, active);
      win.removeEventListener('keydown', onKey); win.removeEventListener('resize', onResize); win.removeEventListener('blur', onBlur);
      doc.removeEventListener('gesturestart', stop, active); doc.removeEventListener('dblclick', stop, active);
      for (const e of [root, safe, style]) if (e) e.remove();
    },
  };
  if (force === '1' || (coarse && force !== '0')) enable();
  return touch;
}
