// ui/tutorcard.js: what the tutorial shows. Lane TUTOR. State and curriculum: game/tutor.js.
//
// The card is a small DOM canvas over the page, painted with the game's own pixel font and icons. It is DOM
// (not the HUD pass) so that on a phone held upright it can sit in the control deck under the picture, where
// there is room, and so its SKIP control is a real button. It holds: an animated pixel diagram of the move,
// the name, one instruction, the exact input (keycaps, pad names, or on touch the glyphs of the real
// buttons, which also pulse: ui/touch.js setHint), the repetition pips and SKIP (key X).
//
// Each frame the caller hands over what the card must not cover (HUD blocks, touch controls, the hero); the
// card takes the first free spot of a short list and keeps it while it stays free. With no free spot it is
// not shown.
//
// drawAid() draws, in the HUD pass, what the room lacks: a harmless holographic target for the attack
// lessons (it has no body: nothing in the simulation knows it) or a marker over a ladder or a walkway.

import { smallBit, bigBit } from './font.js';
import { PARRY_BEAT } from '../game/tutor.js';
import { ICON, paintIcons } from './icons.js';
import { TILE } from '../contracts.js';

export const CARD_W = 200, CARD_H = 46;           // texels
export const SKIP_CODE = 'KeyX';
export const SKIP_PAD = 11;                       // right stick click
const SKIP_SLOP = 24;                             // CSS px a finger may drift on SKIP
const DEMO = 38;
const C = Object.freeze({
  back: 'rgba(7,11,19,0.90)', edge: '#35d6e8', edgeDim: '#1f5e63', white: '#ffffff', text: '#cfd8e3', dim: '#8a97a8', ink: '#10151f',
  cap: '#e6ebf2', capLo: '#9aa7b8', cyan: '#35d6e8', yellow: '#ffd75a', orange: '#ff7a1a', green: '#3dff8a', red: '#ff3340', magenta: '#ff3fd0',
  steel: '#7d8da6', ground: '#4a5868',
});

const CSS = `
#pv-tutor { position: fixed; left: 0; top: 0; z-index: 11; display: none; pointer-events: none;
  -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
#pv-tutor canvas { position: absolute; left: 0; top: 0; width: 100%; height: 100%; image-rendering: pixelated; }
#pv-tutor button { position: absolute; right: 0; bottom: 0; pointer-events: auto; background: transparent; border: 0; padding: 0; margin: 0;
  cursor: pointer; -webkit-tap-highlight-color: rgba(53,214,232,0.35); outline: none; }
`;

/**
 * @param {{onSkip: () => void, window?: Window}} opts
 */
export function createTutorCard(opts) {
  const win = (opts && opts.window) || window, doc = win.document;
  const style = doc.createElement('style'); style.textContent = CSS; doc.head.appendChild(style);
  const root = doc.createElement('div'); root.id = 'pv-tutor';
  const cv = doc.createElement('canvas'); root.appendChild(cv);
  const skip = doc.createElement('button'); skip.type = 'button'; skip.setAttribute('data-tutor', 'skip'); skip.setAttribute('aria-label', 'Skip lesson'); skip.tabIndex = -1;
  root.appendChild(skip);
  doc.body.appendChild(root);
  const g = cv.getContext('2d');

  // the icons of the game, as one canvas
  const atlas = new Uint8ClampedArray(256 * 256 * 4);
  const table = paintIcons(atlas, 256, 0);
  const sheet = doc.createElement('canvas'); sheet.width = 256; sheet.height = 256;
  { const img = sheet.getContext('2d').createImageData(256, 256); img.data.set(atlas); sheet.getContext('2d').putImageData(img, 0, 0); }

  let shown = false, spot = -1, better = 0, k = 1, cs = 0, lastKey = '', lastPos = '', padHeld = true;
  const rect = [0, 0, 0, 0];

  // ---- input: the skip button (its clicks and touches stay out of the game's input) and the skip key
  const eat = (e) => e.stopPropagation();
  for (const t of ['mousedown', 'mouseup', 'pointerdown']) skip.addEventListener(t, eat);
  skip.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (shown) opts.onSkip(); });
  // A second finger (the other thumb on the stick) makes no DOM click: SKIP is read from the touches themselves.
  const fingers = new Map();
  skip.addEventListener('touchstart', (e) => { for (const t of e.changedTouches) fingers.set(t.identifier, [t.clientX, t.clientY]); }, { passive: true });
  skip.addEventListener('touchcancel', (e) => { for (const t of e.changedTouches) fingers.delete(t.identifier); }, { passive: true });
  skip.addEventListener('touchend', (e) => {
    if (e.cancelable) e.preventDefault();                    // no emulated click after it
    for (const t of e.changedTouches) {
      const a = fingers.get(t.identifier);
      if (!a) continue;
      fingers.delete(t.identifier);
      if (shown && Math.hypot(t.clientX - a[0], t.clientY - a[1]) < SKIP_SLOP) opts.onSkip();
    }
  }, { passive: false });
  /** The right stick click of a pad, on its press. */
  function padSkip() {
    let held = false;
    const pads = win.navigator.getGamepads ? win.navigator.getGamepads() : null;
    if (pads) for (let i = 0; i < pads.length; i++) { const b = pads[i] && pads[i].buttons[SKIP_PAD]; if (b && b.pressed) held = true; }
    const hit = held && !padHeld;
    padHeld = held;
    return hit;
  }
  const typing = (t) => !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable === true);   // a note being written
  win.addEventListener('keydown', (e) => { if (shown && e.code === SKIP_CODE && !e.repeat && !typing(e.target)) opts.onSkip(); });

  // ---- painting (texel coordinates)
  function box(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  function frame(x, y, w, h, c) { box(x + 1, y, w - 2, 1, c); box(x + 1, y + h - 1, w - 2, 1, c); box(x, y + 1, 1, h - 2, c); box(x + w - 1, y + 1, 1, h - 2, c); }
  function text(s, x, y, c) {
    g.fillStyle = c;
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i) - 32;
      if (code > 0 && code < 95) for (let col = 0; col < 5; col++) for (let r = 0; r < 7; r++) if (smallBit(code, col, r)) g.fillRect(x + i * 6 + col, y + r, 1, 1);
    }
    return x + s.length * 6 - 1;
  }
  function big(s, x, y, c) {
    g.fillStyle = c;
    for (let i = 0; i < s.length; i++) for (let col = 0; col < 7; col++) for (let r = 0; r < 9; r++) if (s.charCodeAt(i) > 32 && bigBit(s.charCodeAt(i), col, r)) g.fillRect(x + i * 8 + col, y + r, 1, 1);
    return x + s.length * 8 - 1;
  }
  function icon(id, cx, cy) {
    if (id < 0) return;
    const x = table[id * 4], y = table[id * 4 + 1], w = table[id * 4 + 2], h = table[id * 4 + 3];
    g.drawImage(sheet, x, y, w, h, Math.round(cx - w / 2), Math.round(cy - h / 2), w, h);
  }
  function disc(cx, cy, r, c) { g.fillStyle = c; for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r + r * 0.8 - y * y)); g.fillRect(cx - w, cy + y, 2 * w + 1, 1); } }
  function ring(cx, cy, r, c, from, to) {
    g.fillStyle = c;
    const n = Math.max(8, Math.round(r * 7));
    for (let i = 0; i < n; i++) {
      const f = i / n;
      if (from !== undefined && (f < from || f > to)) continue;
      const a = f * Math.PI * 2 - Math.PI / 2;
      g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
    }
  }

  // ---- the inputs row
  function keycap(s, x, y) {
    const w = s.length * 6 + 3;
    box(x, y + 12, w, 2, C.capLo); box(x + 1, y + 1, w - 2, 11, C.cap); box(x, y + 2, w, 9, C.cap);
    text(s, x + 2, y + 3, C.ink);
    return x + w;
  }
  function arrow(cx, cy, dir, c) {
    for (let i = 0; i < 3; i++) {
      if (dir === 'up') box(cx - i, cy - 1 + i, 2 * i + 1, 1, c);
      else if (dir === 'down') box(cx - i, cy + 1 - i, 2 * i + 1, 1, c);
      else if (dir === 'left') box(cx - 1 + i, cy - i, 1, 2 * i + 1, c);
      else box(cx + 1 - i, cy - i, 1, 2 * i + 1, c);
    }
  }
  /** A touch button as the thumb sees it: a round glass button with the game's glyph. */
  function touchButton(id, x, y, icons, lit) {
    const cx = x + 8, cy = y + 7;
    disc(cx, cy, 7, lit ? 'rgba(255,215,90,0.35)' : 'rgba(53,214,232,0.16)');
    ring(cx, cy, 7, lit ? C.yellow : C.cyan);
    icon(icons[id], cx, cy);
    return x + 17;
  }
  function stickGlyph(dir, x, y, lit) {
    const cx = x + 8, cy = y + 7;
    ring(cx, cy, 7, C.steel);
    const c = lit ? C.yellow : C.white;
    if (dir === 'side' || dir === 'wall') { arrow(cx - 4, cy, 'left', c); arrow(cx + 4, cy, 'right', c); box(cx - 1, cy - 1, 3, 3, c); }
    else {                                                            // one bold arrow: the push
      const s = dir === 'up' ? -1 : 1;
      box(cx - 1, s > 0 ? cy - 5 : cy, 3, 6, c);
      for (let i = 0; i < 5; i++) box(cx - 4 + i, cy + s * (1 + i), 9 - 2 * i, 1, c);
    }
    return x + 17;
  }
  function inputs(l, mode, icons, x, y, beat) {
    const list = mode === 'touch' ? l.touch : mode === 'pad' ? l.pad : l.kb;
    let step = 0;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (s === '+' || s === '>' || s === '/') { x = text(s, x + 2, y + 3, C.dim) + 3; continue; }
      if (s === 'HOLD') { x = text(s, x, y + 3, C.yellow) + 4; continue; }
      const lit = beat === step++;
      if (mode === 'touch') x = s.startsWith('s:') ? stickGlyph(s.slice(2), x, y, lit) : touchButton(s, x, y, icons, lit);
      else x = keycap(s, x, y) + 2;
    }
    return x;
  }

  // ---- the demonstrations: a 38 x 38 pixel stage, floor at y 31
  const FLOOR = 31;
  /** The hero in a few pixels: feet at (x, y). */
  function man(x, y, face, pose) {
    x = Math.round(x); y = Math.round(y);
    if (pose === 'ball') { disc(x, y - 5, 4, C.steel); box(x - 1 + Math.round(Math.cos(beatT * 18) * 3), y - 6 + Math.round(Math.sin(beatT * 18) * 3), 2, 2, C.orange); return; }
    const crouch = pose === 'crouch' ? 2 : 0;
    box(x - 2, y - 14 + crouch, 4, 4, C.text);                              // head
    box(x - 1 - face, y - 17 + crouch + (((beatT * 10) | 0) & 1), 3, 3, C.orange);   // the flame
    box(x - 2, y - 10 + crouch, 5, 6, C.steel);                              // body
    box(x + (face > 0 ? 1 : -1), y - 13 + crouch, 1, 1, C.cyan);             // eye
    const step = pose === 'run' ? (((beatT * 12) | 0) & 1) : 0;
    if (pose === 'jump') { box(x - 2, y - 4, 2, 2, C.text); box(x + 1, y - 5, 2, 2, C.text); }
    else { box(x - 2 - step, y - 4 + crouch, 2, 4 - crouch, C.text); box(x + 1 + step, y - 4 + crouch, 2, 4 - crouch, C.text); }
  }
  let beatT = 0;
  const floor = () => { box(1, FLOOR, 36, 2, C.ground); box(1, FLOOR, 36, 1, C.steel); };
  const lerp = (a, b, t) => a + (b - a) * (t < 0 ? 0 : t > 1 ? 1 : t);
  const arc = (t) => 4 * t * (1 - t);
  function slash(x, y, face, r, c) { ring(x + face * 2, y, r, c, face > 0 ? 0.08 : 0.58, face > 0 ? 0.42 : 0.92); ring(x + face * 2, y, r - 1, C.white, face > 0 ? 0.15 : 0.65, face > 0 ? 0.35 : 0.85); }
  function dummy(x, y) { frame(x - 3, y - 13, 7, 13, C.red); box(x - 1, y - 10, 3, 2, C.red); }

  /** The motion of lesson id at phase p (0..1). */
  function demo(id, p) {
    const F = FLOOR;
    if (id === 'ladder') {
      box(14, 4, 1, 29, C.yellow); box(23, 4, 1, 29, C.yellow); for (let y = 6; y < 32; y += 4) box(15, y, 8, 1, C.yellow);
      floor(); man(19, lerp(F, 15, p * 1.15), 1, ((p * 8) | 0) & 1 ? 'run' : 'stand'); arrow(32, 12 - (((p * 6) | 0) & 1), 'up', C.cyan); return;
    }
    if (id === 'drop') {
      floor(); box(4, 18, 30, 2, C.cyan);
      if (p < 0.35) man(19, 18, 1, p < 0.15 ? 'stand' : 'crouch'); else man(19, lerp(18, F, (p - 0.35) / 0.35), 1, p < 0.7 ? 'jump' : 'stand');
      if (p > 0.2 && p < 0.65) arrow(31, 25, 'down', C.yellow); return;
    }
    floor();
    switch (id) {
      case 'roll': {
        const x = lerp(5, 33, p);
        if (p > 0.28 && p < 0.72) { man(x, F, 1, 'ball'); box(x - 10, F - 4, 4, 1, C.edgeDim); box(x - 12, F - 7, 5, 1, C.edgeDim); }
        else man(x, F, 1, 'run');
        box(lerp(36, 2, p), F - 14, 4, 2, C.red); break;
      }
      case 'heavy': {
        dummy(31, F);
        if (p < 0.6) { man(9, F, 1, 'stand'); ring(15, F - 8, 2 + 4 * (p / 0.6), p > 0.45 && (((p * 40) | 0) & 1) ? C.white : C.cyan); box(14, F - 9, 3, 3, C.yellow); }
        else { const x = lerp(9, 22, (p - 0.6) / 0.15); man(x, F, 1, 'run'); slash(x, F - 8, 1, 11, C.orange); box(3, F - 8, x - 8, 1, C.orange); }
        break;
      }
      case 'slam': {
        if (p < 0.4) man(lerp(8, 19, p / 0.4), F - Math.sin(p / 0.4 * Math.PI / 2) * 17, 1, 'jump');
        else if (p < 0.6) { const y = lerp(F - 17, F, (p - 0.4) / 0.16); man(19, y, 1, 'jump'); box(16, y - 24, 1, 8, C.orange); box(22, y - 22, 1, 8, C.orange); arrow(31, 14, 'down', C.yellow); }
        else { man(19, F, 1, 'crouch'); const r = (p - 0.6) / 0.4 * 16; box(19 - r, F - 3, 2, 3, C.orange); box(19 + r, F - 3, 2, 3, C.orange); box(19 - r * 0.6, F - 1, r * 1.2, 1, C.yellow); }
        break;
      }
      case 'jump': {                                         // wave 1C: the cold open's first step
        man(19, F - arc(Math.min(1, p / 0.7)) * 15, 1, p < 0.7 ? 'jump' : 'stand');
        if (p < 0.25) arrow(31, 14, 'up', C.yellow);
        break;
      }
      case 'attack': {                                       // wave 1C: the cold open's second step
        dummy(28, F); man(15, F, 1, 'stand');
        if (p > 0.3 && p < 0.65) slash(15, F - 8, 1, 10, C.yellow);
        break;
      }
      case 'move': {
        if (p < 0.45) man(lerp(4, 17, p / 0.45), F, 1, 'run'); else { const q = (p - 0.45) / 0.55; man(lerp(17, 34, q), F - arc(q) * 15, 1, q < 0.95 ? 'jump' : 'stand'); }
        break;
      }
      case 'combo': {
        dummy(28, F); man(15, F, 1, 'stand');
        const n = Math.min(2, (p * 3.6) | 0), q = p * 3.6 - n;
        if (q < 0.55) slash(15, F - 8 + (n === 1 ? 2 : n === 2 ? -2 : 0), 1, 8 + n * 2, n === 2 ? C.orange : C.yellow);
        for (let i = 0; i <= n; i++) box(8 + i * 5, 5, 3, 3, C.yellow);
        break;
      }
      case 'shot': {
        dummy(32, F); man(7, F, 1, 'stand'); box(11, F - 9, 4, 2, C.steel);
        for (let i = 0; i < 2; i++) { const q = (p * 2 + i * 0.5) % 1; if (q < 0.75) box(lerp(15, 29, q / 0.75), F - 9, 4, 1, C.cyan); else box(28, F - 11, 3, 5, C.white); }
        break;
      }
      case 'charge': {
        dummy(32, F); man(7, F, 1, 'stand'); box(11, F - 9, 4, 2, C.steel);
        if (p < 0.65) ring(17, F - 8, 1 + 4 * (p / 0.65), p > 0.5 && (((p * 40) | 0) & 1) ? C.white : C.cyan);
        else { box(15, F - 11, 21, 5, C.cyan); box(15, F - 10, 21, 3, C.white); }
        break;
      }
      case 'parry': {
        man(12, F, 1, 'stand');
        const hit = 0.55;
        if (p < hit) box(lerp(36, 18, p / hit), F - 9, 4, 2, C.red); else if (p < 0.85) box(lerp(18, 36, (p - hit) / 0.3), F - 9 - (p - hit) * 30, 4, 2, C.yellow);
        if (p > 0.4 && p < 0.75) { box(17, F - 15, 2, 13, C.cyan); box(19, F - 13, 1, 9, C.white); }
        break;
      }
      case 'skill': case 'skill2': {
        dummy(31, F); man(8, F, 1, 'stand');
        if (p < 0.65) { const q = p / 0.65; disc(Math.round(lerp(12, 30, q)), Math.round(F - 8 - arc(q) * 14), 2, C.green); }
        else { const r = Math.round(3 + (p - 0.65) * 24); ring(30, F - 6, r, C.orange); ring(30, F - 6, Math.max(1, r - 3), C.yellow); }
        break;
      }
      case 'use': {
        man(12, F, 1, 'stand'); frame(22, F - 9, 11, 9, C.yellow); box(23, F - (p > 0.55 ? 12 : 8), 9, 2, C.yellow);
        if (p < 0.55) arrow(27, F - 15 - (((p * 8) | 0) & 1), 'down', C.cyan); else { box(25, F - 16, 2, 2, C.white); box(30, F - 18, 2, 2, C.cyan); }
        break;
      }
      case 'medkit': {
        man(13, F, 1, p < 0.7 ? 'crouch' : 'stand');
        box(25, 12, 3, 9, C.green); box(22, 15, 9, 3, C.green);
        frame(5, 4, 28, 5, C.text); box(6, 5, Math.round(lerp(8, 26, p / 0.75)), 3, C.red);
        break;
      }
      case 'ult': {
        man(19, F, 1, 'stand');
        if (p < 0.4) ring(19, F - 8, 10, C.magenta, 0, p / 0.4);
        else { const r = Math.round(4 + (p - 0.4) * 26); ring(19, F - 8, Math.min(18, r), C.magenta); ring(19, F - 8, Math.min(15, Math.max(2, r - 4)), C.orange); }
        break;
      }
      case 'airroll': case 'airdash': {
        if (p < 0.35) { const q = p / 0.35; man(lerp(4, 12, q), F - Math.sin(q * Math.PI / 2) * 15, 1, 'jump'); }
        else if (p < 0.72) {
          const q = (p - 0.35) / 0.37, x = lerp(12, 31, q);
          man(x, id === 'airdash' ? F - 15 : F - 15 + q * 3, 1, 'ball');
          for (let i = 1; i < 4; i++) box(x - 5 - i * 4, F - 21 + (i & 1) * 3, 3, 1, id === 'airdash' ? C.cyan : C.edgeDim);
        } else { const q = (p - 0.72) / 0.28; man(31 + q * 2, lerp(F - 12, F, q), 1, 'jump'); }
        break;
      }
      case 'wall': {
        box(32, 3, 4, 28, C.steel);
        if (p < 0.3) man(lerp(14, 28, p / 0.3), F - p / 0.3 * 10, 1, 'jump');
        else if (p < 0.5) { man(29, F - 10 + (p - 0.3) * 10, 1, 'jump'); box(31, F - 5, 1, 4, C.yellow); }
        else { const q = (p - 0.5) / 0.5; man(lerp(29, 8, q), F - 8 - Math.sin(q * Math.PI / 2) * 9, -1, 'jump'); if (q < 0.3) { box(30, F - 2, 3, 1, C.white); box(29, F + 0, 2, 1, C.white); } }
        break;
      }
      case 'double': {
        if (p < 0.4) { const q = p / 0.4; man(lerp(6, 17, q), F - Math.sin(q * Math.PI / 2) * 10, 1, 'jump'); }
        else { const q = (p - 0.4) / 0.6; man(lerp(17, 32, q), F - 10 - Math.sin(q * Math.PI * 0.75) * 9 + q * q * 8, 1, 'jump'); if (q < 0.35) { box(11 - q * 10, F - 8, 4, 1, C.cyan); box(19 + q * 10, F - 8, 4, 1, C.cyan); } }
        break;
      }
      default: man(19, F, 1, 'stand');
    }
  }

  /** Paint the whole card. f: the frame record of frame(); tick: 12 per second. */
  function paint(f, tick) {
    const t = f.tutor, done = t.flash, l = done || t.lesson;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, CARD_W, CARD_H);
    const edge = done ? C.green : C.edge;
    box(1, 0, CARD_W - 2, CARD_H, C.back); box(0, 1, 1, CARD_H - 2, C.back); box(CARD_W - 1, 1, 1, CARD_H - 2, C.back);
    frame(0, 0, CARD_W, CARD_H, done && (tick & 2) ? C.white : edge);
    box(1, 1, 8, 1, C.yellow); box(1, 1, 1, 8, C.yellow);
    box(3, 4, DEMO, DEMO, '#05070d'); frame(3, 4, DEMO, DEMO, C.edgeDim);
    const x = 45;
    if (done) {
      disc(22, 23, 14, 'rgba(61,255,138,0.18)'); ring(22, 23, 14, C.green);
      for (let i = 0; i < 5; i++) box(14 + i, 22 + i, 3, 3, C.green);
      for (let i = 0; i < 10; i++) box(19 + i, 26 - i, 3, 3, C.green);
      big('LEARNED', x, 6, C.green);
      text(l.name, x, 20, C.white);
      if (t.flashFirst) { const e = text('+' + f.reward, x, 33, C.cyan); icon(ICON.GEAR, e + 9, 36); text('CELLS', e + 18, 33, C.cyan); }
      return;
    }
    g.save(); g.translate(3, 4); g.beginPath(); g.rect(1, 1, DEMO - 2, DEMO - 2); g.clip();
    beatT = tick / 12;
    demo(l.id, (tick % 22) / 22);
    g.restore();
    big(l.name, x, 5, C.white);
    for (let i = 0; i < l.reps; i++) { const px = CARD_W - 4 - (l.reps - i) * 8; box(px, 6, 6, 6, i < t.pips ? C.green : '#05070d'); frame(px, 6, 6, 6, i < t.pips ? C.green : C.steel); }
    const miss = t.missing;
    text(miss || l.text, x, 18, miss ? C.yellow : C.text);
    const count = (f.mode === 'touch' ? l.touch : f.mode === 'pad' ? l.pad : l.kb).filter((s) => s !== '+' && s !== '>' && s !== '/' && s !== 'HOLD').length;
    inputs(l, f.mode, f.icons, x, 29, Math.floor(tick / 5) % (count + 1));
    // SKIP, and its key
    const sx = CARD_W - 39;
    frame(sx, 30, 36, 13, C.steel);
    text('SKIP', sx + 3, 33, C.text);
    if (f.mode === 'kb') { box(sx + 28, 32, 7, 9, C.cap); text('X', sx + 29, 33, C.ink); }
    else if (f.mode === 'pad') { box(sx + 27, 32, 8, 9, C.cap); text('R', sx + 28, 33, C.ink); box(sx + 29, 42, 4, 1, C.cap); }   // R pushed in
    else arrow(sx + 31, 36, 'right', C.text);
  }

  // ---- placement
  function free(f, x, y, w, h) {
    if (x < 2 || y < 2 || x + w > f.vw - 2 || y + h > f.vh - 2) return false;
    for (let i = 0; i < f.n; i++) { const o = f.obstacles[i]; if (x < o[0] + o[2] && x + w > o[0] && y < o[1] + o[3] && y + h > o[1]) return false; }
    return true;
  }
  const cand = [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]];
  function candidates(f, w, h) {
    const c = f.view, cx = Math.round((f.vw - w) / 2);
    if (f.portrait) {                              // the deck under the picture
      const b = c[1] + c[3];
      cand[0][0] = cx; cand[0][1] = Math.round(b + 52);
      cand[1][0] = cx; cand[1][1] = Math.round(b + 104);
      cand[2][0] = 4; cand[2][1] = Math.round(b + 4);
      cand[3][0] = cx; cand[3][1] = Math.round(b + 160);
      return 4;
    }
    const top = Math.round(Math.max(2, c[1] + 4));
    cand[0][0] = cx; cand[0][1] = top;
    // under whatever lies across the top (a banner, the boss bar): only things of the top quarter push it down
    let y = top;
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < f.n; i++) { const o = f.obstacles[i]; if (o !== f.hero && o[1] < c[1] + c[3] * 0.25 && cx < o[0] + o[2] && cx + w > o[0] && y < o[1] + o[3] && y + h > o[1]) y = Math.round(o[1] + o[3] + 3); }
    cand[1][0] = cx; cand[1][1] = y < f.vh * 0.36 ? y : top;
    cand[2][0] = f.gap > 0 ? Math.round(f.gap - w / 2) : cx; cand[2][1] = Math.round(c[1] + c[3] - h - 4);
    cand[3][0] = Math.round(c[0] + 6); cand[3][1] = Math.round(c[1] + Math.max(40, c[3] * 0.14));
    cand[4][0] = Math.round(c[0] + c[2] - w - 6); cand[4][1] = Math.round(c[1] + Math.max(70, c[3] * 0.2));
    return 5;
  }

  function hide() {
    if (!shown) return;
    shown = false; root.style.display = 'none'; rect[2] = 0; rect[3] = 0;
  }

  const card = {
    root,
    /** The card on screen [x, y, w, h], CSS px of the viewport; w 0 = not shown. */
    rect,
    get shown() { return shown; },
    /**
     * One rendered frame. f: { show, tutor, mode: 'kb'|'pad'|'touch', icons: {id -> ICON}, reward, vw, vh, dpr,
     * view: [x, y, w, h] of the game picture, portrait, gap (centre x between stick and buttons, 0 = none),
     * obstacles: [[x, y, w, h]], n, hero (one of the obstacles), time (ms) }, all CSS px.
     */
    frame(f) {
      const t = f.tutor;
      if (!f.show || !(t.flash || t.lesson)) { hide(); padHeld = true; if (!t.flash && !t.lesson) spot = -1; return false; }
      if (f.mode !== 'pad') padHeld = true;
      else if (shown && !t.flash && padSkip()) { opts.onSkip(); return false; }
      // size: CSS px per card texel
      let want = f.mode !== 'touch' ? (f.vw >= 2200 && f.vh >= 1000 ? 3 : 2) : f.portrait ? 1.85 : 1.62;
      want = Math.min(want, (f.vw - 16) / CARD_W);
      let found = -1, x = 0, y = 0, w = 0, h = 0, size = want;
      for (let s = 0; s < 2 && found < 0; s++) {
        size = s === 0 ? want : want * 0.82;
        w = Math.round(CARD_W * size); h = Math.round(CARD_H * size);
        const n = candidates(f, w, h);
        let first = -1;
        for (let i = 0; i < n && first < 0; i++) if (free(f, cand[i][0], cand[i][1], w, h)) first = i;
        if (first < 0) continue;
        // keep the spot while it stays free; go back to a better one only after it has been free a while
        if (spot >= 0 && spot < n && spot !== first && free(f, cand[spot][0], cand[spot][1], w, h)) {
          better = first < spot ? better + 1 : 0;
          found = better > 90 ? first : spot;
        } else { found = first; better = 0; }
        x = cand[found][0]; y = cand[found][1];
      }
      if (found < 0) { hide(); return false; }
      spot = found;
      const dpr = f.dpr || 1, nk = Math.max(1, Math.ceil(size * dpr - 0.15));
      if (nk !== k || size !== cs || cv.width !== CARD_W * nk) { k = nk; cs = size; cv.width = CARD_W * k; cv.height = CARD_H * k; lastKey = ''; }
      const pos = x + ',' + y + ',' + w + ',' + h;
      if (pos !== lastPos) {
        lastPos = pos;
        root.style.transform = `translate(${x}px, ${y}px)`; root.style.width = w + 'px'; root.style.height = h + 'px';
        skip.style.width = Math.round(Math.max(54, 44 * size)) + 'px'; skip.style.height = Math.round(Math.max(34, 19 * size)) + 'px';
      }
      const tick = Math.floor(f.time / 83);
      const l = t.flash || t.lesson;
      const key = (t.flash ? 'F' : 'L') + l.id + ':' + t.pips + ':' + t.missing + ':' + f.mode + ':' + tick + ':' + f.icons.melee + ',' + f.icons.ranged + ',' + f.icons.grenade + ',' + f.icons.skill2;
      if (key !== lastKey) { lastKey = key; paint(f, tick); }
      skip.style.display = t.flash ? 'none' : 'block';
      if (!shown) { shown = true; root.style.display = 'block'; }
      rect[0] = x; rect[1] = y; rect[2] = w; rect[3] = h;
      return true;
    },
    hide,
    destroy() { root.remove(); style.remove(); },
  };
  return card;
}

// ---------------------------------------------------------------------------
// The aids in the room, drawn in the HUD pass.
// ---------------------------------------------------------------------------
export function createTutorAid() {
  const holo = { on: false, x: 0, y: 0, key: '', hit: 0 };
  const mark = { on: false, x: 0, y: 0, key: '', age: 0 };
  let frames = 0, lastPips = 0, shotAt = 0, hx = 0, hy = 0, face = 1;

  function standable(t, x, y) {
    return !t.solidAt(x, y - 8) && !t.solidAt(x, y - 20) && (t.solidAt(x, y + 2) || t.atPx(x, y + 2) === TILE.ONEWAY);
  }
  function placeHolo(t, pl, dist) {
    for (const d of [dist, dist - 14, dist + 20, -dist, -(dist - 14), -(dist + 20)]) {
      const x = Math.round(pl.x + pl.facing * d), y = Math.round(pl.y);
      let clear = true;
      for (let s = 12; s < Math.abs(d) && clear; s += 12) if (t.solidAt(pl.x + Math.sign(pl.facing * d) * s, y - 14)) clear = false;
      if (clear && standable(t, x - 5, y) && standable(t, x + 5, y)) { holo.x = x; holo.y = y; return true; }
    }
    return false;
  }
  /** The nearest ladder top or walkway cell to the hero, in view px reach. */
  function find(t, pl, kind) {
    const tx0 = Math.floor(pl.x / 16), ty0 = Math.floor((pl.y - 8) / 16);
    let best = 1e9;
    mark.on = false;
    for (let dy = -9; dy <= 9; dy++) for (let dx = -18; dx <= 18; dx++) {
      const tx = tx0 + dx, ty = ty0 + dy;
      if (tx < 1 || ty < 1 || tx >= t.w - 1 || ty >= t.h - 1) continue;
      const v = t.at(tx, ty);
      if (kind === 'ladder' ? v !== TILE.LADDER || t.at(tx, ty - 1) === TILE.LADDER : v !== TILE.ONEWAY || t.at(tx, ty - 1) !== TILE.EMPTY) continue;
      const d = Math.abs(dx) + Math.abs(dy) * 1.5;
      if (d < best) { best = d; mark.on = true; mark.x = tx * 16 + 8; mark.y = ty * 16; }
    }
  }

  const aid = {
    holo, mark,
    /**
     * s: { show, tutor, room (key), tiles, player, hostiles }. Updates what is up (once per rendered frame).
     */
    update(s) {
      frames++;
      const t = s.tutor, l = t.lesson, kind = s.show && l && !t.flash ? l.aid || '' : '';
      const key = kind ? s.room + ':' + l.id : '';
      const wantHolo = (kind === 'melee' || kind === 'shot' || kind === 'parry') && s.hostiles === 0;
      shotAt = kind === 'parry' && s.hostiles === 0 ? t.beat : 0;
      hx = s.player ? s.player.x : 0; hy = s.player ? s.player.y : 0; face = s.player ? s.player.facing : 1;
      if (!wantHolo) { holo.on = false; holo.key = ''; }
      else {
        // placed once per lesson and room; placed again when the hero has left it far behind
        const far = holo.on && (Math.abs(holo.x - s.player.x) > 190 || Math.abs(holo.y - s.player.y) > 70);
        if (holo.key !== key || !holo.on || far) {
          if (s.player.grounded) { holo.on = placeHolo(s.tiles, s.player, kind === 'shot' ? 92 : kind === 'parry' ? 74 : 40); holo.key = key; }
          else if (holo.key !== key || far) holo.on = false;
        }
        if (holo.on) {
          if (t.pips > lastPips || (s.player.hitActive && Math.abs(holo.x - s.player.x) < 62 && Math.abs(holo.y - s.player.y) < 30)) holo.hit = 14;
          else if (holo.hit > 0) holo.hit--;
        }
      }
      lastPips = t.pips;
      if (kind !== 'ladder' && kind !== 'walkway') { mark.on = false; mark.key = ''; }
      else if (mark.key !== key || ++mark.age > 20) { mark.key = key; mark.age = 0; find(s.tiles, s.player, kind); }
    },

    /** Push the aids. v: the frame's view (camX, camY: view left/top, world px). */
    draw(ui, v) {
      if (!ui.layer) return;
      const L = ui.layer, s = L.scale;
      const rect = (wx, wy, w, h, rgb, a) => ui.rect(Math.round(L.viewToBackX(wx - v.camX)), Math.round(L.viewToBackY(wy - v.camY)), Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)), 0, rgb, a);
      if (holo.on) {
        const x = holo.x, y = holo.y, hot = holo.hit > 0, c = hot ? 0xffffff : 0x35d6e8, a = (hot ? 0.85 : 0.5) + (((frames >> 3) & 1) ? 0.08 : 0);
        const jx = hot ? ((frames & 1) ? 2 : -2) : 0;
        rect(x - 10, y - 1, 20, 1, 0x35d6e8, 0.9); rect(x - 7, y - 3, 14, 1, 0x35d6e8, 0.45);
        rect(x - 4 + jx, y - 28, 8, 7, c, a);                                // head
        rect(x - 6 + jx, y - 20, 12, 12, c, a * 0.75);                       // body
        rect(x - 5 + jx, y - 8, 3, 5, c, a * 0.75); rect(x + 2 + jx, y - 8, 3, 5, c, a * 0.75);
        for (let yy = y - 28 + ((frames >> 2) % 5); yy < y - 3; yy += 5) rect(x - 7 + jx, yy, 14, 1, 0x05070d, 0.6);
        rect(x - 2 + jx, y - 17, 4, 4, 0xff3fd0, 0.9);                       // the bull's eye
        rect(x - 11, y - 31, 4, 1, c, 0.9); rect(x - 11, y - 31, 1, 4, c, 0.9); rect(x + 7, y - 31, 4, 1, c, 0.9); rect(x + 10, y - 31, 1, 4, c, 0.9);
      }
      if (shotAt > 0 && shotAt <= PARRY_BEAT.hit + PARRY_BEAT.late) {
        // the holographic shot, from the target to the hero; yellow while a press would turn it back
        const q = Math.min(1, shotAt / PARRY_BEAT.hit), from = holo.on ? holo.x : hx + face * 74;
        const to = hx + (from < hx ? -9 : 9), x = from + (to - from) * q, hot = shotAt >= PARRY_BEAT.hit - PARRY_BEAT.early, c = hot ? 0xffd75a : 0xff3340;
        rect(x - 3, hy - 18, 6, 3, c, 0.95); rect(x - 1 + (from < hx ? -8 : 4), hy - 17, 6, 1, c, 0.55);
        if (hot) { rect(to - 1, hy - 28, 2, 22, 0x35d6e8, 0.8); }
      }
      if (mark.on) {
        const bob = (frames >> 3) & 3, y = mark.y - 18 - (bob === 3 ? 1 : bob);
        for (let i = 0; i < 4; i++) { rect(mark.x - 4 + i, y + i * 1.5, 8 - 2 * i, 2, 0xffd75a, 0.95); rect(mark.x - 4 + i, y - 6 + i * 1.5, 8 - 2 * i, 1, 0x35d6e8, 0.7); }
      }
    },
    clear() { holo.on = false; mark.on = false; holo.key = ''; mark.key = ''; shotAt = 0; },
  };
  return aid;
}
