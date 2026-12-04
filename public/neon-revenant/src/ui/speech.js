// ui/speech.js: story text on screen. Lane STORY. Rules: docs/STORY_BIBLE.md section 0.
//
// One bubble at a time. Words always come from someone, so every bubble has its speaker's glyph (a kettle
// for Nona, a coin for Pim, a hexagon for the Lattice, an ember for Rui's memories, an hourglass for Moru,
// a ring for a boss) and is drawn in that speaker's colour. A line types out, stays 1.6 s plus 0.06 s a
// character, then the next queued line comes up. advance() (the use button near a person, or a tap on the
// bubble) finishes the typing, then skips to the next. Barks of the working dead are small grey floating
// lines, one at a time, at most one every 8 s.
//
// Anchors: 'world' over a speaker in the room (wx, wy in world px, or follow(out) each frame), 'top' (radio,
// PA, recordings: under the HUD's top row, clear of the boss bar and the banner), 'bottom' (memories, notes),
// 'center' (the opening's narration, inside the letterbox). Wave 1A: a 'top' line of owner 'boss' sits in a fixed
// band at the top (one row, three slots), clear of the boss and the hero (sp.keep).
//
// Text size follows the screen's density so a line is about 10 CSS px tall on a phone at devicePixelRatio 3
// and never wider than the view. update() runs once per tick; it touches nothing of the simulation.
// No allocation in update() or draw().

import { ICON } from './icons.js';
import { PAL } from './style.js';
import { TICK_RATE } from '../config.js';

export const SPEAKERS = Object.freeze({
  nona: Object.freeze({ icon: ICON.KETTLE, rgb: 0xffb45a }),
  pim: Object.freeze({ icon: ICON.COIN, rgb: 0xffd75a }),
  lattice: Object.freeze({ icon: ICON.HEXDOT, rgb: 0xcfe6ff }),
  rui: Object.freeze({ icon: ICON.EMBER, rgb: 0xff7a1a }),
  moru: Object.freeze({ icon: ICON.HOURGLASS, rgb: 0x9fe8b0 }),
  half: Object.freeze({ icon: ICON.EMBER_HOLLOW, rgb: 0xff9a4a }),
  lockkeeper: Object.freeze({ icon: ICON.RING, rgb: 0x8cff6a }),
  foreman: Object.freeze({ icon: ICON.RING, rgb: 0xffc83d }),
  seraph: Object.freeze({ icon: ICON.RING, rgb: 0xdff0ff }),
  chalk: Object.freeze({ icon: ICON.CHALK, rgb: 0xff9a3d }),
  rune: Object.freeze({ icon: ICON.CHALK, rgb: 0xff9a3d }),
  bark: Object.freeze({ icon: -1, rgb: 0x9aaecc }),
  none: Object.freeze({ icon: -1, rgb: 0xcfd8e3 }),
});

const QUEUE = 6, BARKS = 3;
const TYPE_TICKS = 1.15;                   // ticks per character typed (about 52 a second)
const BARK_TICKS = 60, BARK_GAP = 8 * TICK_RATE, BARK_RISE = 12;

/** Ticks a line stays up once typed (bible rule 5: 1.6 s + 0.06 s per character). */
export function holdTicks(lines) {
  let n = 0;
  for (let i = 0; i < lines.length; i++) n += lines[i].length;
  return Math.round((1.6 + 0.06 * n) * TICK_RATE);
}

/**
 * The text scale in backbuffer px per font texel: a line about `cssPx` CSS px tall, never under the HUD
 * unit, shrunk until `chars` characters (plus glyph and padding) fit in `availW`. Pure.
 */
export function textScale(density, u, availW, chars, cssPx) {
  let s = Math.max(u, Math.round((cssPx || 10.5) * (density > 0 ? density : 1) / 7));
  while (s > 1 && (chars * 6 + 26) * s > availW) s--;
  return s;
}

function hits(x, y, w, h, b) { return b && b[2] > 0 && x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]; }

/**
 * @param {object} ui ui/draw.js ui   @param {object} font ui/font.js font
 */
export function createSpeech(ui, font) {
  const q = new Array(QUEUE).fill(null);
  let qn = 0;
  const pos = new Float32Array(2);
  const bk = [];
  for (let i = 0; i < BARKS; i++) bk.push({ text: '', x: 0, y: 0, t: -1 });
  let barkWait = 0;
  // the last drawn bubble, backbuffer px (taps)
  const rect = new Float32Array(4);
  // HUD blocks a bubble keeps clear of: vitals, map, boss bar first (world bubbles use those 3), then banner, money
  let avoidOf = null, avoidList = null;
  function avoid(b) { if (b !== avoidOf) { avoidOf = b; avoidList = [b.vitals, b.map, b.boss, b.banner, b.money]; } return avoidList; }

  function item() { return { e: null, id: '', lines: null, speaker: 'none', anchor: 'top', wx: 0, wy: 0, follow: null, owner: '', t: 0, hold: 0, chars: 0, done: false, shown: false, slot: -1 }; }
  const pool = [];
  for (let i = 0; i < QUEUE + 2; i++) pool.push(item());

  // FIX8 (round 8, findings 3 and 4): a line counts as seen only once it has been on screen fully typed (or the
  // player moved it on). onQueue(e) when a line is queued, onShow(e) when it has been shown, onLose(e) when it
  // leaves the queue or the screen before that. The caller (main.js) wires them to game/story.js.
  function typedOut(c) { return c.t >= Math.ceil(c.chars * TYPE_TICKS); }
  function shown(c) { if (c.shown || !c.e) return; c.shown = true; sp.heard.push(c.id); if (sp.heard.length > 300) sp.heard.shift(); if (sp.onShow) sp.onShow(c.e); }
  function lose(c) { if (c && c.e && !c.shown && sp.onLose) sp.onLose(c.e); if (c) c.e = null; }
  /** Owners that may speak while the player fights (hold 1), while a run screen is open (hold 2), or in a boss
   *  fight (hold 3, FIX11 round 11 finding 2: only the boss; anyone else waits for the fight to end). */
  function allowed(owner, hold) { return hold === 1 ? owner === 'boss' || owner === 'term' || owner === 'nona' : hold === 2 ? owner === 'safe' : hold === 3 ? owner === 'boss' : true; }
  // A top bubble of w x h: under the HUD's top row, clear of the boss bar, the banner, the phone's top buttons and
  // (FIX8, finding 7) an open run screen's title. Writes place[0..1].
  const place = new Float32Array(2);
  function placeTop(w, h, m, blocks, title) { placeAt((ui.left + ui.right - w) >> 1, w, h, m, blocks, title); }
  /** Wave 1A: the x of a boss band slot: 0 centre, 1 right, 2 left. */
  function slotX(k, w, m) { return k === 0 ? (ui.left + ui.right - w) >> 1 : k === 1 ? ui.right - m - w : ui.left + m; }
  /** Wave 1A: the boss or the hero (sp.keep) is in band slot k at row y. */
  function slotTaken(k, y, w, h, m) { const kp = sp.keep, x = slotX(k, w, m); return !!kp && (hits(x, y, w, h, kp[0]) || hits(x, y, w, h, kp[1])); }
  function placeAt(x, w, h, m, blocks, title) {
    const T = ui.top, B = ui.bottom;
    let y = T + m + Math.round((B - T) * 0.12 * sp.cinema);
    for (let pass = 0; pass < 2; pass++) {
      if (blocks) for (let i = 0; i < 5; i++) { const b = avoid(blocks)[i]; if (hits(x, y, w, h, b)) y = b[1] + b[3] + m; }
      if (hits(x, y, w, h, ui.touchTop)) y = ui.touchTop[1] + ui.touchTop[3] + m;
      if (hits(x, y, w, h, title)) y = title[1] + title[3] + m;
    }
    place[0] = x; place[1] = y;
  }
  /** Put a line back at the head of the queue, to come up again from the start. */
  function requeue(c) {
    if (qn >= QUEUE) { lose(c); return; }
    for (let k = qn; k > 0; k--) q[k] = q[k - 1];
    q[0] = c; qn++; c.t = 0;
  }

  const sp = {
    onQueue: null, onShow: null, onLose: null,
    /** Lane TUTOR: [boss, hero] rectangles in backbuffer px a boss's line keeps clear of, or null. */
    keep: null,
    /** 0 lines flow; 1 a fight (only boss, terminal and Nona lines come up); 2 a run screen (only safehouse lines). */
    hold: 0,
    /** The bubble on screen, or null. */
    cur: null,
    /** 0..1: the opening's letterbox. Set by the caller. */
    cinema: 0,
    /** Lines queued since the page loaded (ids), for tests. FIX8: heard: lines that were on screen, fully typed. */
    heard: [],
    said: [],
    get busy() { return !!sp.cur || qn > 0; },
    get queued() { return qn; },

    /**
     * Queue a line. e: a script entry { id, lines, speaker }. opts: { anchor, wx, wy, follow(out) -> bool,
     * owner, now (replace what is up), front (next in line, behind lines of the same owner already in front),
     * defer (what is up goes back into the queue behind this line) }. Returns false when the queue is full.
     */
    say(e, opts) {
      if (!e || !e.lines) return false;
      const o = opts || {};
      if (o.now && sp.cur) { lose(sp.cur); sp.cur = null; }
      if (o.defer && sp.cur && sp.cur.owner !== (o.owner || '')) { const c = sp.cur; sp.cur = null; if (c.shown) c.e = null; else requeue(c); }
      if (qn >= QUEUE) return false;
      let it = null;
      for (const p of pool) { let used = p === sp.cur; for (let k = 0; k < qn && !used; k++) used = q[k] === p; if (!used) { it = p; break; } }
      if (!it) return false;
      it.e = e; it.id = e.id; it.lines = e.lines; it.speaker = o.speaker || e.speaker || 'none';
      it.anchor = o.anchor || 'top'; it.wx = o.wx || 0; it.wy = o.wy || 0; it.follow = o.follow || null; it.owner = o.owner || '';
      it.t = 0; it.chars = 0; it.done = false; it.shown = false; it.slot = -1;
      for (let i = 0; i < e.lines.length; i++) it.chars += e.lines[i].length;
      it.hold = o.hold || holdTicks(e.lines);
      if (o.now || o.front || o.defer) {
        let at = 0;
        if (!o.now) while (at < qn && q[at].owner === it.owner) at++;
        for (let k = qn; k > at; k--) q[k] = q[k - 1];
        q[at] = it; qn++;
      } else q[qn++] = it;
      sp.said.push(e.id); if (sp.said.length > 300) sp.said.shift();
      if (sp.onQueue) sp.onQueue(e);
      return true;
    },

    /** Drop queued and shown lines of an owner ('' drops everything). A line not yet fully shown is lost (not seen). */
    drop(owner) {
      let w = 0;
      for (let k = 0; k < qn; k++) if (owner && q[k].owner !== owner) q[w++] = q[k]; else lose(q[k]);
      for (let k = w; k < qn; k++) q[k] = null;
      qn = w;
      if (sp.cur && (!owner || sp.cur.owner === owner)) { lose(sp.cur); sp.cur = null; }
    },
    /** True when a line with this id is up or queued. */
    has(id) { if (sp.cur && sp.cur.id === id) return true; for (let k = 0; k < qn; k++) if (q[k].id === id) return true; return false; },
    /** The use button or a tap: finish the typing, or end the line. */
    advance() {
      const c = sp.cur;
      if (!c) return false;
      const typed = Math.floor(c.t / TYPE_TICKS);
      if (typed < c.chars) { c.t = Math.ceil(c.chars * TYPE_TICKS); shown(c); }
      else { shown(c); c.e = null; sp.cur = null; }
      return true;
    },

    /** A floating bark over an enemy (one every 8 s at most). Returns whether it was shown. */
    bark(text, wx, wy) {
      if (barkWait > 0 || !text) return false;
      for (const b of bk) if (b.t < 0) { b.text = text; b.x = wx; b.y = wy; b.t = 0; barkWait = BARK_GAP; return true; }
      return false;
    },

    /** One tick. */
    update() {
      if (barkWait > 0) barkWait--;
      for (const b of bk) if (b.t >= 0 && ++b.t > BARK_TICKS) b.t = -1;
      const hold = sp.hold | 0;
      // FIX8 (round 8, findings 5 and 7): in a fight or over a run screen, a line that may not speak there goes
      // back in the queue if it was not yet typed out, and a typed-out one leaves within a second.
      if (sp.cur && hold && !allowed(sp.cur.owner, hold)) {
        const c = sp.cur;
        if (!c.shown) { sp.cur = null; requeue(c); }
        else { const end = Math.ceil(c.chars * TYPE_TICKS) + c.hold; if (end - c.t > TICK_RATE) c.t = end - TICK_RATE; }
      }
      if (!sp.cur && qn > 0) {
        let at = 0;
        while (at < qn && !allowed(q[at].owner, hold)) at++;
        if (at < qn) {
          sp.cur = q[at];
          for (let k = at + 1; k < qn; k++) q[k - 1] = q[k];
          q[--qn] = null;
          sp.cur.t = 0;
        }
      }
      const c = sp.cur;
      if (!c) return;
      c.t++;
      if (!c.shown && typedOut(c)) shown(c);
      if (c.t >= Math.ceil(c.chars * TYPE_TICKS) + c.hold) { c.e = null; sp.cur = null; }
    },

    /** True when canvas fractions (fx, fy) land on the bubble on screen (a little margin for a finger). */
    hits(fx, fy) {
      if (!sp.cur || rect[2] <= 0) return false;
      const x = fx * ui.backW, y = fy * ui.backH, pad = 8 * ui.u;
      return !(x < rect[0] - pad || y < rect[1] - pad || x > rect[0] + rect[2] + pad || y > rect[1] + rect[3] + pad);
    },
    /** A tap at canvas fractions: advances the bubble when it lands on it. */
    tap(fx, fy) { return sp.hits(fx, fy) ? sp.advance() : false; },
    /** The last drawn bubble [x, y, w, h], backbuffer px (w 0 = none). */
    rect,

    /**
     * Push the bubble and the barks. v: the frame's view (camX, camY: view left/top in world px).
     * blocks: ui.hudBlocks (avoided by top bubbles), or null. title: an open run screen's title [x, y, w, h], or null.
     */
    draw(v, blocks, title) {
      rect[2] = 0;
      if (!ui.layer) return;
      const L = ui.left, T = ui.top, R = ui.right, B = ui.bottom, u = ui.u, layer = ui.layer;
      // the opening's letterbox
      if (sp.cinema > 0) {
        const bh = Math.round((B - T) * 0.12 * sp.cinema);
        ui.rect(L, T, R - L, bh, 0, 0x000000, 0.92);
        ui.rect(L, B - bh, R - L, bh, 0, 0x000000, 0.92);
      }
      // barks: small grey lines rising over the enemy
      const bs = Math.max(u, textScale(ui.density, u, R - L, 24, 8));
      for (const b of bk) {
        if (b.t < 0) continue;
        const k = b.t / BARK_TICKS, a = (k < 0.75 ? 1 : (1 - k) * 4) * 0.7;
        const w = font.width(b.text, 0, bs);
        const x = Math.round(layer.viewToBackX(b.x - v.camX) - w / 2), y = Math.round(layer.viewToBackY(b.y - v.camY - BARK_RISE * k)) - 9 * bs;
        if (x < L || x + w > R || y < T) continue;
        ui.rect(x - 2 * bs, y - 2 * bs, w + 4 * bs, 11 * bs, 2 * bs, PAL.void, 0.45 * a);
        ui.text(b.text, x, y, SPEAKERS.bark.rgb, 0, bs, a);
      }
      const c = sp.cur;
      if (!c) return;
      const spk = SPEAKERS[c.speaker] || SPEAKERS.none;
      const m = 6 * u;
      let maxLen = 0;
      for (let i = 0; i < c.lines.length; i++) if (c.lines[i].length > maxLen) maxLen = c.lines[i].length;
      const s = textScale(ui.density, u, R - L - 2 * m, Math.max(maxLen, 24), 10.5);
      const pad = 4 * s, lh = 9 * s, icon = spk.icon >= 0 ? 9 * s + 4 * s : 0;
      const tw = maxLen * 6 * s - s;
      const w = pad + icon + tw + pad, h = pad + c.lines.length * lh - 2 * s + pad;
      let x = 0, y = 0, tail = 0, dim = 1;
      if (c.anchor === 'world') {
        let wx = c.wx, wy = c.wy;
        if (c.follow && c.follow(pos)) { wx = pos[0]; wy = pos[1]; }
        const sx = layer.viewToBackX(wx - v.camX), sy = layer.viewToBackY(wy - v.camY);
        x = Math.round(sx - w / 2); y = Math.round(sy - h - 5 * s); tail = Math.round(sx);
        if (blocks && (hits(x, y, w, h, blocks.vitals) || hits(x, y, w, h, blocks.map) || hits(x, y, w, h, blocks.boss))) {
          let low = y;
          for (let i = 0; i < 3; i++) { const b = avoid(blocks)[i]; if (hits(x, y, w, h, b)) low = Math.max(low, b[1] + b[3] + m); }
          y = low; tail = 0;
        }
        // FIX8 (round 8, finding 6): on a phone a bubble that would lie under the thumb buttons goes up top instead.
        if (ui.touchActive && ui.touchCluster && (hits(x, y, w, h, ui.touchCluster) || hits(x, y, w, h, ui.touchStick))) { placeTop(w, h, m, blocks, title); x = place[0]; y = place[1]; tail = 0; }
      } else if (c.anchor === 'center') {
        x = (L + R - w) >> 1; y = ((T + B - h) >> 1);
      } else if (c.anchor === 'bottom') {
        x = (L + R - w) >> 1; y = B - h - Math.round((B - T) * (sp.cinema > 0 ? 0.14 : 0.2));
      } else if (c.owner === 'boss') {
        // Wave 1A (play-test 2: a boss line covered the boss): boss lines sit in one fixed band at the top, the
        // lowest row any of the three slots (centre, right, left) needs, so a line never hops up and down. The slot
        // changes only when the boss or the hero comes into it; with all three taken the line dims.
        let bandY = 0;
        for (let k = 0; k < 3; k++) { placeAt(slotX(k, w, m), w, h, m, blocks, title); if (place[1] > bandY) bandY = place[1]; }
        y = bandY;
        let k = c.slot >= 0 ? c.slot : 0;
        if (slotTaken(k, y, w, h, m)) { let j = 0; while (j < 3 && slotTaken(j, y, w, h, m)) j++; if (j < 3) k = j; else dim = 0.4; }
        c.slot = k; x = slotX(k, w, m);
      } else {
        placeTop(w, h, m, blocks, title); x = place[0]; y = place[1];
      }
      if (x < L + m) x = L + m;
      if (x + w > R - m) x = R - m - w;
      if (y < T + m) y = T + m;
      if (y + h > B - m) y = B - m - h;
      const typed = Math.floor(c.t / TYPE_TICKS);
      const fade = (c.t < 6 ? c.t / 6 : 1) * dim;
      // FIX8: over a run screen the bubble is solid, so the screen's own text under it does not show through.
      ui.rect(x, y, w, h, 3 * u, PAL.glass, (title ? 1 : 0.84) * fade);
      if (title) ui.rect(x, y, w, h, 3 * u, 0x05070d, 0.7 * fade);
      ui.frame(x, y, w, h, 3 * u, u, spk.rgb, 0.55 * fade);
      if (tail && tail > x + 4 * s && tail < x + w - 4 * s) {
        for (let k = 0; k < 3; k++) ui.rect(tail - (3 - k) * s, y + h + k * s, (3 - k) * 2 * s, s, 0, PAL.glass, 0.84 * fade);
      }
      if (spk.icon >= 0) ui.icon(spk.icon, x + pad, y + pad - s, s, spk.rgb, fade);
      let left = typed;
      for (let i = 0; i < c.lines.length; i++) {
        if (left <= 0) break;
        font.drawCount(ui.batcher, c.lines[i], left, x + pad + icon, y + pad + i * lh, spk.rgb, 0, s, fade);
        left -= c.lines[i].length;
      }
      rect[0] = x; rect[1] = y; rect[2] = w; rect[3] = h;
    },
  };
  return sp;
}
