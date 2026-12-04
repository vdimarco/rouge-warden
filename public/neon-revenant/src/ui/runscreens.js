// ui/runscreens.js: the safehouse between biomes and the "continue your run" prompt. R5-meta.
//
//   const screens = createRunScreens(input, font, ui, run, { onNewRun, onContinue(record), onBack, onBought, isTouch() })
//                                  isTouch: true while the on-screen controls are in use (taller rows for a finger)
//   screens.openSafehouse()        run.hooks.onSafehouse: buy permanent upgrades with banked Neural Cells,
//                                  then GO ON (run.leaveSafehouse())
//   screens.openResume(record)     instead of starting a run when a usable run save exists
//   screens.update()               once per tick before menus.update(), only while no menu is open;
//                                  true = the sim must not step. PAUSE is left for the menus.
//   screens.draw()                 in the 'hud' drawer after hud.draw, while no menu is open
//   screens.tap(fx, fy)            a touch, as fractions of the canvas
//   screens.close()                a new run starts
//
// Keys: UP / DOWN move, JUMP, MELEE, INTERACT or Enter confirm. Strings are made when a screen
// opens or something is bought; draw() makes none.

import { ACTION } from '../contracts.js';
import { TICK_RATE } from '../config.js';
import { BIOMES } from '../world/biomes.js';
import { UNLOCKS, BENCH } from '../game/meta.js';
import { RUNE_NAMES } from '../game/interact.js';
import { cue } from '../audio/cues.js';
import { ICON } from './icons.js';
import { AUGMENTS } from '../game/augments.js';
import { ITEM_INFO } from '../game/items.js';
import { PAL, panel as stylePanel, button as styleButton, title as styleTitle, menuUnit } from './style.js';

// Lane LOOT additions:
//   screens.openAugment(ids, thenSafehouse)   pick one of three augment cards (tap, click, keys).
//                                  o.onAugment(id) takes it; with thenSafehouse the safehouse opens after.
//   The safehouse lists the vendor's stock first (o.vendor(): [{id, price, sold}], o.onBuy(k) -> '' | why not,
//   o.bits() -> Bits held).
//   screens.drawLoadout(lo)        the carried weapons, skills, OVERDRIVE charge and augments, as icons in the
//                                  bands above and below the pause panel (main.js calls it while 'pause' is open).
// Keys on the augment screen: LEFT / RIGHT (or 1, 2, 3) choose, JUMP, MELEE, INTERACT or Enter take.

const COL = Object.freeze({
  void: 0x0c0806, panel: 0x17100b, ink: 0x10151f, line: 0x6a5038, text: 0xe8d8c4, dim: 0x9c8870, white: 0xffffff,
  amber: 0xffb45a, orange: 0xff7a1a, yellow: 0xffd75a, cyan: 0x35d6e8, green: 0x3dff8a, red: 0xff3340,
});
const SETTLE = 20;                 // ticks before a confirm is taken: the key that got here must not buy
const title = (id) => String((BIOMES[id] && BIOMES[id].title) || id || '').toUpperCase();

export function createRunScreens(input, font, ui, run, opts) {
  const o = opts || {};
  let mode = '', cursor = 0, age = 0, items = [], sub = '', runeLine = '', record = null, note = '', noteCol = COL.dim, noteT = 0;
  let armed = -1, subShort = '';   // FIX7: the sub line for a narrow panel
  // FIX7 (finding 7): on the augment screen a confirm key counts only after the cursor moved, or when it
  // follows a quiet spell (no confirm key for QUIET ticks) once the screen is AUG_SETTLE ticks old, so
  // mashing attack or jump through a fight never takes the first card.
  const AUG_SETTLE = 45, QUIET = 30;
  let augMoved = false, lastKey = -1000;
  /** The compare line of row i, or '' (built in build(), so draw makes no string). */
  const compareLine = (i) => (items[i] && items[i].compare && !items[i].owned ? items[i].compare : '');
  let tapOn = false, tapX = 0, tapY = 0, enter = false, digit = 0, thenSafe = false;
  const hitY = new Int32Array(16), hitH = new Int32Array(16);
  const hitX = new Int32Array(16), hitW = new Int32Array(16);
  // Augment cards: ids, wrapped text lines, and the card rectangles of the last draw (backbuffer px).
  let cards = [], cardLines = [];
  const cardX = new Int32Array(4), cardY = new Int32Array(4), cardW = new Int32Array(4), cardH = new Int32Array(4);
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', (e) => {
      if (!mode) return;
      if (e.code === 'Enter' || e.code === 'NumpadEnter') enter = true;
      const m = /^(?:Digit|Numpad)([1-3])$/.exec(e.code);
      if (m && mode === 'augment') digit = +m[1];
    });
    // A mouse click on the canvas is a tap (cards and rows).
    window.addEventListener('mousedown', (e) => {
      if (!mode || !e.target || e.target.id !== 'game') return;
      const r = e.target.getBoundingClientRect();
      screens.tap((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    });
  }

  /** Split `s` into lines of at most `n` characters, at spaces. */
  function wrap(s, n) {
    const out = [];
    let line = '';
    for (const w of String(s).split(' ')) {
      if (line && (line + ' ' + w).length > n) { out.push(line); line = w; } else line = line ? line + ' ' + w : w;
    }
    if (line) out.push(line);
    return out;
  }

  function build() {
    const meta = run.meta;
    if (mode === 'augment') {
      items = cards.map((id) => ({ id, label: AUGMENTS[id].name, right: '', can: true }));
      cardLines = cards.map((id) => wrap(AUGMENTS[id].text, 16));
      sub = ''; subShort = '';
      runeLine = '';
    } else if (mode === 'safehouse') {
      items = [];
      const stock = o.vendor ? o.vendor() : [];
      stock.forEach((s, k) => {
        const name = ITEM_INFO[s.id] ? (s.id.replace(/_/g, ' ').toUpperCase()) : s.id;
        // FIX7 (finding 11): what the item is and what it would replace, shown while its row is selected.
        const info = ITEM_INFO[s.id], held = o.carried ? o.carried() : null;
        const cur = !info || !held ? '' : info.slot === 'melee' ? held.melee : info.slot === 'ranged' ? held.ranged : held.skill1 && held.skill2 ? held.skill2 : '';
        const swap = cur && cur !== s.id ? cur.replace(/_/g, ' ').toUpperCase() : '';
        items.push({ id: 'buy:' + k, label: 'BUY ' + name, right: s.sold ? 'SOLD' : s.price + ' BITS', owned: s.sold, can: !s.sold && (!o.bits || o.bits() >= s.price), icon: info ? ICON[info.icon] : -1,
          swap, compare: info ? info.tag + (swap ? '. REPLACES ' + swap : '. GOES IN A FREE SLOT') : '' });
      });
      for (const id of BENCH) {
        const u = UNLOCKS[id], owned = meta.has(id), blocked = !owned && u.needs && !meta.has(u.needs);
        items.push({ id, label: u.name, right: owned ? 'OWNED' : blocked ? 'LOCKED' : u.cost + ' CELLS', owned, can: meta.canUnlock(id) });
      }
      const to = run.safehouse ? run.safehouse.to : '';
      items.push({ id: 'go', label: 'GO ON: ' + title(to) + (run.safehouse && run.safehouse.via === 'secret' ? ' (HIDDEN WAY)' : ''), right: '', owned: false, can: true });
      const held = Object.keys(RUNE_NAMES).filter((b) => meta.runes & b).map((b) => RUNE_NAMES[b]);
      runeLine = held.length ? 'RUNES KEPT: ' + held.join(', ') : 'NO RUNES YET. LOOK BEHIND THE ELITES.';
      sub = 'YOUR CELLS ARE BANKED. UPGRADES ARE KEPT FOR GOOD.';
      subShort = 'UPGRADES ARE KEPT FOR GOOD.';
    } else if (mode === 'resume') {
      const secs = Math.floor((record.timeTicks || 0) / TICK_RATE);
      sub = title(record.safehouse ? record.safehouse.to : record.biomeId) + (record.safehouse ? ' (AT THE SAFEHOUSE)' : '') +
        '   TIME ' + String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0') + '   KILLS ' + (record.kills || 0);
      subShort = title(record.safehouse ? record.safehouse.to : record.biomeId) + '   ' + String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0');
      runeLine = 'STARTING A NEW RUN DROPS THE SAVED ONE.';
      items = [{ id: 'continue', label: 'CONTINUE RUN', right: '', can: true }, { id: 'new', label: 'NEW RUN', right: '', can: true }, { id: 'back', label: 'BACK', right: '', can: true }];
    }
  }

  function open(m) { armed = -1; augMoved = false; lastKey = -1000; mode = m; cursor = 0; age = 0; noteT = 0; tapOn = false; enter = false; build(); }

  function say(text, col) { note = text; noteCol = col; noteT = 90; }

  function confirm() {
    const it = items[cursor];
    if (!it) return;
    if (mode === 'augment') {
      const id = it.id, safe = thenSafe;
      screens.close();
      if (o.onAugment) o.onAugment(id);
      if (safe) screens.openSafehouse();
      return;
    }
    if (it.id.startsWith('buy:')) {
      // A buy that throws away a carried item needs the row chosen first (a tap on another row only selects it).
      // Lane ITEMS2: on touch the first tap on any offer only selects it, so its preview card can be read before buying.
      const finger = !!(o.isTouch && o.isTouch());
      if ((it.swap || finger) && !it.owned && it.can && armed !== cursor) { armed = cursor; cue.move(); say(it.swap ? (finger ? 'TAP AGAIN' : 'AGAIN') + ' TO SWAP OUT ' + it.swap + '.' : 'TAP AGAIN TO BUY.', COL.amber); return; }
      armed = -1;
      const why = o.onBuy ? o.onBuy(+it.id.slice(4)) : 'CLOSED';
      if (why) { cue.denied(); say(why + '.', COL.red); } else { say('EQUIPPED.', COL.green); build(); }
      return;
    }
    if (it.id === 'go') { cue.select(); screens.close(); run.leaveSafehouse(); return; }
    if (it.id === 'continue') { cue.select(); const r = record; screens.close(); if (o.onContinue) o.onContinue(r); return; }
    if (it.id === 'new') { cue.select(); screens.close(); if (o.onNewRun) o.onNewRun(); return; }
    if (it.id === 'back') { cue.back(); screens.close(); if (o.onBack) o.onBack(); return; }
    if (run.meta.unlock(it.id)) {
      cue.chest(); run.refreshUpgrades(); run.autosave(); say('BOUGHT.', COL.green); build();
      if (o.onBought) o.onBought(it.id);
    } else { cue.denied(); say(it.owned ? 'ALREADY YOURS.' : it.right === 'LOCKED' ? 'BUY THE ONE ABOVE IT FIRST.' : 'NOT ENOUGH NEURAL CELLS.', COL.red); }
  }

  function center(s, cx, y, rgb, size, scale) { ui.text(s, Math.round(cx - font.width(s, size, scale) / 2), y, rgb, size, scale); }

  /** The augment offer: three cards side by side (stacked in a tall, narrow view). */
  function drawAugment() {
    const L = 0, T = 0, R = ui.backW, B = ui.backH;           // the whole page (portrait phones give screens all of it)
    const u = (R - L) >= 900 * ui.u ? 2 * ui.u : ui.u;
    const cx = (L + R) >> 1, n = cards.length;
    ui.rect(0, 0, ui.backW, ui.backH, 0, 0x05070d, 0.82);
    const touch = !!(o.isTouch && o.isTouch());
    styleTitle(ui, font, 'AUGMENT', cx, T + 14 * u, 1, 2 * u, u, COL.cyan, 1);
    titleBox[0] = L; titleBox[1] = T; titleBox[2] = R - L; titleBox[3] = 33 * u;          // FIX8: story bubbles keep clear
    const stack = (R - L) < (B - T) * 1.1;                     // portrait-ish: one card per row
    let w, h, gap = 8 * u;
    if (stack) { w = Math.min(240 * u, R - L - 16 * u); h = Math.min(58 * u, Math.floor((B - T - 70 * u - gap * (n - 1)) / Math.max(1, n))); }
    else { w = Math.min(118 * u, Math.floor((R - L - 24 * u - gap * (n - 1)) / Math.max(1, n))); h = Math.min(108 * u, B - T - 76 * u); }
    const total = stack ? n * h + (n - 1) * gap : n * w + (n - 1) * gap;
    const s = Math.max(2 * u, Math.min(4 * u, Math.floor(h / (stack ? 14 : 34)) * u));   // icon scale
    for (let i = 0; i < n; i++) {
      const a = AUGMENTS[cards[i]], sel = i === cursor;
      const x = stack ? cx - (w >> 1) : cx - (total >> 1) + i * (w + gap);
      const y = stack ? ((T + B - total) >> 1) + 8 * u + i * (h + gap) : ((T + B - h) >> 1) + 6 * u;
      cardX[i] = x; cardY[i] = y; cardW[i] = w; cardH[i] = h;
      if (sel) ui.rect(x - 3 * u, y - 3 * u, w + 6 * u, h + 6 * u, 6 * u, COL.orange, 0.18);
      stylePanel(ui, x, y, w, h, u, sel ? COL.orange : COL.cyan, 0.96);
      if (sel) ui.frame(x, y, w, h, 3 * u, u, COL.orange, 0.8);
      const icon = ICON[a.icon], iw = ui.iconW(icon) * s, ih = ui.iconH(icon) * s;
      const lines = cardLines[i] || [];
      if (stack) {
        ui.icon(icon, x + 10 * u, y + ((h - ih) >> 1), s, 0xffffff, 1);
        const tx = x + 18 * u + iw;
        ui.text(a.name, tx, y + 10 * u, sel ? COL.white : COL.text, 0, u);
        for (let k = 0; k < lines.length && k < 2; k++) ui.text(lines[k], tx, y + 24 * u + k * 10 * u, COL.cyan, 0, u);
        if (!touch) ui.text(String(i + 1), x + w - 12 * u, y + 6 * u, COL.dim, 0, u);
      } else {
        ui.icon(icon, x + ((w - iw) >> 1), y + 12 * u, s, 0xffffff, 1);
        const ty = y + 20 * u + ih;
        center(a.name, x + (w >> 1), ty, sel ? COL.white : COL.text, 0, u);
        for (let k = 0; k < lines.length && k < 3; k++) center(lines[k], x + (w >> 1), ty + 16 * u + k * 10 * u, COL.cyan, 0, u);
        if (!touch) center(String(i + 1), x + (w >> 1), y + h - 13 * u, COL.dim, 0, u);
      }
    }
    center(touch ? 'TAP ONE' : '< >  OR 1 2 3  CHOOSE     SPACE  TAKE', cx, B - 16 * u, COL.dim, 0, u);
  }

  /**
   * The loadout over the pause screen (lane LOOT): weapons, skills and the OVERDRIVE charge in the band
   * above the pause panel, augments in the band below it. Icons only.
   */
  function drawLoadout(lo) {
    if (!lo || !ui.layer) return;
    const S = lo.state, L = ui.left, T = ui.top, R = ui.right, B = ui.bottom;
    const compact = (o.isTouch && o.isTouch()) || R - L < 470 * ui.u;
    // The pause panel: menus.js compact layout (320 x 170 design units, panel 20..150) or its 170 unit panel.
    let top, bottom, k;
    if (compact) {
      const mu = Math.max(1, Math.floor(Math.min(ui.backW / 320, ui.backH / 170)));
      const oy = (ui.backH - 170 * mu) >> 1;
      top = oy + 20 * mu; bottom = oy + 150 * mu; k = mu;
    } else {
      k = menuUnit(ui); top = (T + B - 170 * k) >> 1; bottom = top + 170 * k;
    }
    const cx = (L + R) >> 1;
    const bandA = Math.max(T, top - 4 * k), bandB = Math.min(B, bottom + 4 * k);
    const ids = [S.melee, S.ranged, S.skill1, S.skill2];
    const box = Math.max(10, Math.min((compact ? 16 : 26) * k, bandA - T - 2 * k));
    const sc = Math.max(1, Math.floor(box / 14));
    const gap = 4 * k, n = ids.length + 1, total = n * box + (n - 1) * gap;
    let x = cx - (total >> 1);
    const y = bandA - box;
    for (let i = 0; i < ids.length; i++) {
      const info = ids[i] ? ITEM_INFO[ids[i]] : null;
      ui.rect(x, y, box, box, 3 * k, 0x0a0e16, 0.9);
      ui.frame(x, y, box, box, 3 * k, Math.max(1, k >> 1), info ? 0x9aa7b8 : 0x4a5868, 1);
      if (info) { const ic = ICON[info.icon]; ui.icon(ic, x + ((box - ui.iconW(ic) * sc) >> 1), y + ((box - ui.iconH(ic) * sc) >> 1), sc, 0xffffff, 1); }
      x += box + gap;
    }
    // OVERDRIVE: the ring fills with the charge
    ui.disc(x, y, box, 0x0a0e16, 0.9);
    ui.ring(x, y, box, Math.max(2, k), 1, 0x3a1030, 1);
    ui.ring(x, y, box, Math.max(2, k), lo.overdrive ? 1 : S.ult, 0xff3fd0, 1);
    const ui2 = ICON.ULT, us = Math.max(1, Math.floor((box - 4 * k) / 12));
    ui.icon(ui2, x + ((box - ui.iconW(ui2) * us) >> 1), y + ((box - ui.iconH(ui2) * us) >> 1), us, 0xffffff, S.ult >= 1 || lo.overdrive ? 1 : 0.45);
    // augments, below the panel
    const m = S.augments.length;
    if (m > 0) {
      const ab = Math.max(9, Math.min((compact ? 12 : 20) * k, B - bandB - 2 * k)), as = Math.max(1, Math.floor(ab / 10));
      const ag = 3 * k, at = m * ab + (m - 1) * ag;
      let ax = cx - (at >> 1);
      for (let i = 0; i < m; i++) {
        const a = AUGMENTS[S.augments[i]];
        if (!a) continue;
        const ic = ICON[a.icon];
        ui.rect(ax, bandB, ab, ab, 2 * k, 0x0a0e16, 0.9);
        ui.icon(ic, ax + ((ab - ui.iconW(ic) * as) >> 1), bandB + ((ab - ui.iconH(ic) * as) >> 1), as, 0xffffff, 1);
        ax += ab + ag;
      }
    }
  }

  /** FIX8 (round 8, finding 7): the open screen's title band of the last draw, backbuffer px, for story bubbles. */
  const titleBox = new Float32Array(4);
  /** Lane ITEMS2: the safehouse or resume panel of the last draw, backbuffer px. */
  const panelRect = new Float32Array(4);

  const screens = {
    titleBox, panelRect,
    get active() { return mode; },
    get cursor() { return cursor; },
    /** Lane ITEMS2 (round 10): the mouse moved onto safehouse row i: it is now the selected one (not armed). */
    select(i) { if (mode === 'safehouse' && i >= 0 && i < items.length) cursor = i; },
    openSafehouse() { open('safehouse'); cursor = items.length - 1; },
    openResume(rec) { record = rec; open('resume'); },
    drawLoadout,
    /** Lane LOOT: one of `ids` (augment ids) to pick; then the safehouse when `thenSafehouse`. */
    openAugment(ids, thenSafehouse) { cards = ids.slice(0, 3); thenSafe = !!thenSafehouse; open('augment'); cursor = 0; digit = 0; },
    /** The cards on offer while the augment screen is open, and their rectangles of the last draw (tests). */
    get cards() { return mode === 'augment' ? cards.slice() : []; },
    cardRects() { const r = []; for (let i = 0; i < cards.length; i++) r.push({ x: cardX[i], y: cardY[i], w: cardW[i], h: cardH[i] }); return r; },
    close() { mode = ''; record = null; items = []; thenSafe = false; },
    tap(fx, fy) { if (!mode) return; tapOn = true; tapX = fx * ui.backW; tapY = fy * ui.backH; },
    /** Hit rows of the last draw, backbuffer px: [{ x, y, w, h }] (tests). */
    rows() { const o = []; for (let i = 0; i < items.length; i++) o.push({ x: hitX[i], y: hitY[i], w: hitW[i], h: hitH[i] }); return o; },

    update() {
      if (!mode) return false;
      if (mode === 'safehouse' && !run.safehouse) { screens.close(); return false; }
      if (input.pressed(ACTION.PAUSE)) {
        if (mode === 'resume') { input.consume(ACTION.PAUSE); cue.back(); screens.close(); if (o.onBack) o.onBack(); return true; }
        return false;
      }
      age++;
      if (noteT > 0) noteT--;
      const n = items.length;
      const aug = mode === 'augment';
      if (input.pressed(aug ? ACTION.LEFT : ACTION.UP)) { cursor = (cursor + n - 1) % n; armed = cursor; augMoved = true; input.consume(ACTION.UP); input.consume(ACTION.LEFT); cue.move(); }
      if (input.pressed(aug ? ACTION.RIGHT : ACTION.DOWN)) { cursor = (cursor + 1) % n; armed = cursor; augMoved = true; input.consume(ACTION.DOWN); input.consume(ACTION.RIGHT); cue.move(); }
      let ok = enter; enter = false;
      if (aug && digit > 0) { if (digit <= n) { cursor = digit - 1; ok = true; } digit = 0; }
      let keyHit = false;
      for (const a of [ACTION.JUMP, ACTION.MELEE, ACTION.INTERACT]) if (input.pressed(a)) { keyHit = true; input.consume(a); }
      if (aug && keyHit) {
        const quiet = age - lastKey;
        lastKey = age;
        if (!augMoved && !(age > AUG_SETTLE && quiet >= QUIET)) keyHit = false;
      }
      if (keyHit) ok = true;
      if (ok) input.consume(ACTION.SKILL2);
      if (tapOn) {
        tapOn = false;
        if (aug) { for (let i = 0; i < cards.length; i++) if (tapX >= cardX[i] && tapX < cardX[i] + cardW[i] && tapY >= cardY[i] && tapY < cardY[i] + cardH[i]) { cursor = i; ok = true; } }
        else for (let i = 0; i < items.length; i++) if (tapX >= hitX[i] && tapX < hitX[i] + hitW[i] && tapY >= hitY[i] && tapY < hitY[i] + hitH[i]) { cursor = i; ok = true; }
      }
      if (ok && age > SETTLE) confirm();
      return true;
    },

    draw() {
      if (!mode || !ui.layer) return;
      if (mode === 'augment') { drawAugment(); return; }
      const safe = mode === 'safehouse';
      // Lane ITEMS2: the safehouse leaves a strip (right, or below on a tall view) for the offer's preview card.
      const keep = safe && o.reserve ? o.reserve() : null;
      const L = 0, T = 0, R = ui.backW - (keep ? keep.right : 0), B = ui.backH - (keep ? keep.bottom : 0);
      const cx = (L + R) >> 1;
      ui.rect(0, 0, ui.backW, ui.backH, 0, COL.void, mode === 'safehouse' ? 1 : 0.94);
      // A finger needs taller rows than a cursor: on touch the rows take the height there is, up to 32 units.
      const touch = !!(o.isTouch && o.isTouch());
      // FIX7 (finding 1): the layout is fitted to the height there is. Rows shrink to MIN_ROW, a wide screen
      // splits the list into two columns, and only then the unit itself drops. GO ON always fits on screen.
      const goAt = items.length - 1, hasGo = goAt >= 0 && items[goAt].id === 'go';
      const nList = hasGo ? items.length - 1 : items.length;
      // head: panel top to the first row (title, sub line, the money line); foot: last row to the panel bottom.
      const head = safe ? 61 : 47, foot = 16, goGap = hasGo ? 4 : 0, base = safe ? 15 : 20, MIN_ROW = 12;
      const extra = hasGo ? 1 : 0;
      let u = (R - L) >= 900 * ui.u ? 2 * ui.u : ui.u, cols = 1, per = nList, rowU = base;
      for (;;) {
        const free = Math.floor((B - T) / u) - 6 - head - foot - goGap;
        const per1 = nList, room1 = Math.floor(free / (per1 + extra));
        const per2 = Math.ceil(nList / 2), room2 = Math.floor(free / (per2 + extra));
        const two = safe && room1 < base && Math.floor((R - L) / u) >= 440;    // two columns only when one is cramped
        cols = two ? 2 : 1; per = two ? per2 : per1;
        const room = two ? room2 : room1;
        rowU = touch ? Math.min(32, room) : Math.min(base, room);
        if (rowU >= MIN_ROW) break;
        if (u <= 1) { rowU = Math.max(9, room); break; }
        u--;
      }
      const rowH = rowU * u;
      const lift = rowU > base ? (rowH - base * u) >> 1 : 0;   // text stays centred in a taller row
      const pad = Math.max(1, Math.min(4, (Math.min(rowU, base) - 7) >> 1)) * u;   // space above the text inside a row
      const w = Math.min((cols === 2 ? 620 : 380) * u, R - L - 8 * u);
      const h = Math.min((head + foot + goGap) * u + (per + extra) * rowH, B - T - 2 * u);
      const x = cx - (w >> 1), y = Math.max(T + u, (T + B - h) >> 1);
      if (safe) {
        // warm tungsten: a lamp over the bench, its light falling off down the wall
        for (let i = 5; i >= 1; i--) ui.rect(cx - i * 44 * u, y - 30 * u, i * 88 * u, 26 * u + i * 22 * u, i * 20 * u, COL.orange, 0.025);
        ui.rect(cx - 30 * u, T, u, y - T - 8 * u, 0, COL.line, 1);
        ui.rect(cx - 52 * u, y - 10 * u, 46 * u, 6 * u, 3 * u, COL.amber, 1);
      }
      panelRect[0] = x; panelRect[1] = y; panelRect[2] = w; panelRect[3] = h;
      stylePanel(ui, x, y, w, h, u, safe ? COL.amber : COL.cyan, 0.95);
      styleTitle(ui, font, safe ? 'SAFEHOUSE' : 'RUN IN PROGRESS', cx, y + 12 * u, 1, 2 * u, u, safe ? COL.amber : COL.cyan, 1);
      titleBox[0] = x; titleBox[1] = 0; titleBox[2] = w; titleBox[3] = y + 31 * u;           // FIX8: story bubbles keep clear
      center(font.width(sub, 0, u) <= w - 16 * u ? sub : subShort, cx, y + 36 * u, COL.dim, 0, u);
      let ry = y + 50 * u;
      if (safe) {
        const bits = o.bits ? o.bits() : 0;
        const lw = font.width('NEURAL CELLS ', 0, u) + font.numberWidth(run.meta.cells, 0, u, 1) + font.width('   BITS ', 0, u) + font.numberWidth(bits, 0, u, 1);
        let tx = ui.text('NEURAL CELLS ', cx - (lw >> 1), ry, COL.cyan, 0, u);
        tx = ui.number(run.meta.cells, tx, ry, COL.white, 0, u, 1);
        tx = ui.text('   BITS ', tx, ry, COL.yellow, 0, u);
        ui.number(bits, tx, ry, COL.white, 0, u, 1);
        ry += 14 * u;
      }
      const listTop = y + head * u, colGap = 8 * u, colW = cols === 2 ? (w - 20 * u - colGap) >> 1 : w - 20 * u;
      for (let i = 0; i < items.length; i++) {
        const it = items[i], sel = i === cursor, go = hasGo && i === goAt;
        const c = go || cols === 1 ? 0 : (i < per ? 0 : 1), r = go ? per : i - c * per;
        const rx = x + 10 * u + c * (colW + colGap), rw = go ? w - 20 * u : colW;
        const top = listTop + r * rowH + (go ? goGap * u : 0), ty = top + pad;
        hitX[i] = rx; hitW[i] = rw; hitY[i] = top; hitH[i] = rowH;
        if (sel) styleButton(ui, rx, top, rw, rowH - u, u, true, COL.orange);
        else if (r > 0 && !go) ui.rect(rx + 8 * u, top, rw - 16 * u, u, 0, PAL.line, 0.6);
        const col = go ? (sel ? COL.white : COL.amber) : it.owned ? COL.green : it.can ? (sel ? COL.white : COL.text) : COL.dim;
        if (it.icon >= 0 && it.icon !== undefined) ui.icon(it.icon, rx + rw - 8 * u - font.width(it.right, 0, u) - 20 * u, ty - 2 * u + lift, u, 0xffffff, it.owned ? 0.4 : 1);
        ui.text(it.label, rx + 8 * u, ty + lift, col, 0, u);
        if (it.right) ui.text(it.right, rx + rw - 8 * u - font.width(it.right, 0, u), ty + lift, it.owned ? COL.green : it.can ? COL.yellow : COL.dim, 0, u);
      }
      center(noteT > 0 ? note : (safe && compareLine(cursor)) || runeLine, cx, y + h - 13 * u, noteT > 0 ? noteCol : safe && compareLine(cursor) ? COL.cyan : COL.dim, 0, u);
    },
  };
  return screens;
}
