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

const COL = Object.freeze({
  void: 0x0c0806, panel: 0x17100b, ink: 0x10151f, line: 0x6a5038, text: 0xe8d8c4, dim: 0x9c8870, white: 0xffffff,
  amber: 0xffb45a, orange: 0xff7a1a, yellow: 0xffd75a, cyan: 0x35d6e8, green: 0x3dff8a, red: 0xff3340,
});
const SETTLE = 20;                 // ticks before a confirm is taken: the key that got here must not buy
const title = (id) => String((BIOMES[id] && BIOMES[id].title) || id || '').toUpperCase();

export function createRunScreens(input, font, ui, run, opts) {
  const o = opts || {};
  let mode = '', cursor = 0, age = 0, items = [], sub = '', runeLine = '', record = null, note = '', noteCol = COL.dim, noteT = 0;
  let tapOn = false, tapX = 0, tapY = 0, enter = false;
  const hitY = new Int32Array(16), hitH = new Int32Array(16);
  let hitX = 0, hitW = 0;
  if (typeof window !== 'undefined') window.addEventListener('keydown', (e) => { if (mode && (e.code === 'Enter' || e.code === 'NumpadEnter')) enter = true; });

  function build() {
    const meta = run.meta;
    if (mode === 'safehouse') {
      items = BENCH.map((id) => {
        const u = UNLOCKS[id], owned = meta.has(id), blocked = !owned && u.needs && !meta.has(u.needs);
        return { id, label: u.name, right: owned ? 'OWNED' : blocked ? 'LOCKED' : u.cost + ' CELLS', owned, can: meta.canUnlock(id) };
      });
      const to = run.safehouse ? run.safehouse.to : '';
      items.push({ id: 'go', label: 'GO ON: ' + title(to) + (run.safehouse && run.safehouse.via === 'secret' ? ' (HIDDEN WAY)' : ''), right: '', owned: false, can: true });
      const held = Object.keys(RUNE_NAMES).filter((b) => meta.runes & b).map((b) => RUNE_NAMES[b]);
      runeLine = held.length ? 'RUNES KEPT: ' + held.join(', ') : 'NO RUNES YET. LOOK BEHIND THE ELITES.';
      sub = 'YOUR CELLS ARE BANKED. UPGRADES ARE KEPT FOR GOOD.';
    } else if (mode === 'resume') {
      const secs = Math.floor((record.timeTicks || 0) / TICK_RATE);
      sub = title(record.safehouse ? record.safehouse.to : record.biomeId) + (record.safehouse ? ' (AT THE SAFEHOUSE)' : '') +
        '   TIME ' + String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0') + '   KILLS ' + (record.kills || 0);
      runeLine = 'STARTING A NEW RUN DROPS THE SAVED ONE.';
      items = [{ id: 'continue', label: 'CONTINUE RUN', right: '', can: true }, { id: 'new', label: 'NEW RUN', right: '', can: true }, { id: 'back', label: 'BACK', right: '', can: true }];
    }
  }

  function open(m) { mode = m; cursor = 0; age = 0; noteT = 0; tapOn = false; enter = false; build(); }

  function say(text, col) { note = text; noteCol = col; noteT = 90; }

  function confirm() {
    const it = items[cursor];
    if (!it) return;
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

  const screens = {
    get active() { return mode; },
    get cursor() { return cursor; },
    openSafehouse() { open('safehouse'); cursor = items.length - 1; },
    openResume(rec) { record = rec; open('resume'); },
    close() { mode = ''; record = null; items = []; },
    tap(fx, fy) { if (!mode) return; tapOn = true; tapX = fx * ui.backW; tapY = fy * ui.backH; },
    /** Hit rows of the last draw, backbuffer px: [{ x, y, w, h }] (tests). */
    rows() { const o = []; for (let i = 0; i < items.length; i++) o.push({ x: hitX, y: hitY[i], w: hitW, h: hitH[i] }); return o; },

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
      if (input.pressed(ACTION.UP)) { cursor = (cursor + n - 1) % n; input.consume(ACTION.UP); cue.move(); }
      if (input.pressed(ACTION.DOWN)) { cursor = (cursor + 1) % n; input.consume(ACTION.DOWN); cue.move(); }
      let ok = enter; enter = false;
      for (const a of [ACTION.JUMP, ACTION.MELEE, ACTION.INTERACT]) if (input.pressed(a)) { ok = true; input.consume(a); }
      if (ok) input.consume(ACTION.SKILL2);
      if (tapOn) {
        tapOn = false;
        for (let i = 0; i < items.length; i++) if (tapX >= hitX && tapX < hitX + hitW && tapY >= hitY[i] && tapY < hitY[i] + hitH[i]) { cursor = i; ok = true; }
      }
      if (ok && age > SETTLE) confirm();
      return true;
    },

    draw() {
      if (!mode || !ui.layer) return;
      const L = ui.left, T = ui.top, R = ui.right, B = ui.bottom;
      const u = (R - L) >= 900 * ui.u ? 2 * ui.u : ui.u;
      const cx = (L + R) >> 1;
      ui.rect(0, 0, ui.backW, ui.backH, 0, COL.void, mode === 'safehouse' ? 1 : 0.94);
      const safe = mode === 'safehouse';
      // A finger needs taller rows than a cursor: on touch the rows take the height there is, up to 32 units.
      const touch = !!(o.isTouch && o.isTouch());
      const room = Math.floor((B - T - 8 * u - (safe ? 96 : 84) * u) / Math.max(1, items.length));
      const rowH = touch ? Math.max(safe ? 15 * u : 20 * u, Math.min(32 * u, room)) : safe ? 15 * u : 20 * u;
      const lift = (rowH - (safe ? 15 : 20) * u) >> 1;     // text stays centred in a taller row
      const w = Math.min(380 * u, R - L - 8 * u);
      const h = Math.min((safe ? 92 : 80) * u + items.length * rowH, B - T - 8 * u);
      const x = cx - (w >> 1), y = (T + B - h) >> 1;
      if (safe) {
        // warm tungsten: a lamp over the bench, its light falling off down the wall
        for (let i = 5; i >= 1; i--) ui.rect(cx - i * 44 * u, y - 30 * u, i * 88 * u, 26 * u + i * 22 * u, i * 20 * u, COL.orange, 0.025);
        ui.rect(cx - 30 * u, T, u, y - T - 8 * u, 0, COL.line, 1);
        ui.rect(cx - 52 * u, y - 10 * u, 46 * u, 6 * u, 3 * u, COL.amber, 1);
      }
      ui.rect(x, y, w, h, 6 * u, COL.panel, 0.95);
      ui.frame(x, y, w, h, 6 * u, 2 * u, COL.line, 1);
      ui.rect(x + 2 * u, y + 2 * u, w - 4 * u, 3 * u, 0, safe ? COL.amber : COL.cyan, 1);
      center(safe ? 'SAFEHOUSE' : 'RUN IN PROGRESS', cx, y + 12 * u, safe ? COL.amber : COL.cyan, 1, 2 * u);
      center(sub, cx, y + 36 * u, COL.dim, 0, u);
      let ry = y + 50 * u;
      if (safe) {
        const lw = font.width('NEURAL CELLS ', 0, u) + font.numberWidth(run.meta.cells, 0, u, 1);
        const tx = ui.text('NEURAL CELLS ', cx - (lw >> 1), ry, COL.cyan, 0, u);
        ui.number(run.meta.cells, tx, ry, COL.white, 0, u, 1);
        ry += 14 * u;
      }
      hitX = x + 10 * u; hitW = w - 20 * u;
      for (let i = 0; i < items.length; i++) {
        const it = items[i], sel = i === cursor, go = it.id === 'go';
        if (go) ry += 4 * u;
        hitY[i] = ry - 3 * u; hitH[i] = rowH;
        if (sel) {
          ui.rect(x + 10 * u, ry - 3 * u, w - 20 * u, rowH - u, 2 * u, COL.orange, 0.2);
          ui.rect(x + 10 * u, ry - 3 * u, 2 * u, rowH - u, 0, COL.orange, 1);
        }
        const col = go ? (sel ? COL.white : COL.amber) : it.owned ? COL.green : it.can ? (sel ? COL.white : COL.text) : COL.dim;
        ui.text(it.label, x + 18 * u, ry + u + lift, col, 0, u);
        if (it.right) ui.text(it.right, x + w - 18 * u - font.width(it.right, 0, u), ry + u + lift, it.owned ? COL.green : it.can ? COL.yellow : COL.dim, 0, u);
        ry += rowH;
      }
      center(noteT > 0 ? note : runeLine, cx, y + h - 13 * u, noteT > 0 ? noteCol : COL.dim, 0, u);
    },
  };
  return screens;
}
