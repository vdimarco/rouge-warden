// The play HUD: health, flasks, cells and scrap, the tier with the carrier size, the stun and slow icons, the
// banner, the damage flash on the screen edge, and the boss bar with its loop-gain meter.
// It takes the state as plain data and draws with the UI pen. It reads no game object and no DOM.
//
//   const hud = createHud();
//   hud.step(state);              // once per sim tick: moves the damage trails
//   hud.draw(pen, state, sc);     // once per frame, between pen.begin() and renderer.drawShape()
//
//   state = { hp, hpMax, flasks, flasksMax, cells, scrap, tier: 'A'|'B'|'C'|'D',
//             stun, slow,                                    // ticks left of the hero's stun and slow (0: none)
//             boss: null | { name, hp, hpMax, pips,          // pips: bar parts (the Latch-up has 3 power cycles)
//                            gain, latched },                // gain: loop gain 0 to 1, or -1 for a boss with none
//             kept: '' | 16 wiring cells }                   // round 16: the view the Keep Lens holds (content/lens.js)
//
//   hud.banner(text, color, short, ticks)   a line in the HUD row, between the left and the right boxes
//   hud.flash                               ticks left of the screen-edge flash (set by a drop of state.hp)
//
// sc is the UI scale: 1, or 2 for a small screen. Carrier sizes come from descent/scale.js (SCALE.md section 3).
import { TIERS } from '../descent/scale.js';
import { C, textWidth, intWidth } from './draw.js';

export const SCREEN_W = 480, SCREEN_H = 270;

// 2000 -> '2.0 um', 100 -> '100 nm', 1.6 -> '1.6 nm'. One decimal under 10 of the unit, as SCALE.md writes them.
export function sizeLabel(nm) {
  const um = nm >= 1000, v = um ? nm / 1000 : nm;
  return (v < 10 ? v.toFixed(1) : String(Math.round(v))) + (um ? ' um' : ' nm');
}
const VIEW_NAME = { side: 'SIDE', plan: 'PLAN', solid: 'SOLID', lattice: 'LATTICE' };
// Tier facts for the HUD and the pause menu. size: the carrier's width. px: the real length of one game pixel.
export const TIER_INFO = Object.freeze(Object.fromEntries(Object.keys(TIERS).map((id) => [id, Object.freeze({
  id, view: TIERS[id].view, viewName: VIEW_NAME[TIERS[id].view], heroNm: TIERS[id].heroNm, nmPerPx: TIERS[id].nmPerPx,
  size: sizeLabel(TIERS[id].heroNm),
})])));
export const TIER_OF_VIEW = Object.freeze({ side: 'A', plan: 'B', solid: 'C', lattice: 'D' });

// Fill a HUD state from the run object of engine/game (game.run), the view id and the boss entity.
// bossName and pips are given by the caller (the content owner names the boss).
export function hudStateFrom(run, view, boss, out = {}, bossName = 'LATCH-UP', pips = 3) {
  out.hp = run ? run.hp : 0; out.hpMax = run ? run.hpMax : 1;
  out.flasks = run ? run.flasks : 0; out.flasksMax = run ? run.flasksMax : 0;
  out.cells = run ? run.cells : 0; out.scrap = run ? run.scrap : 0;
  out.tier = TIER_OF_VIEW[view] || 'A';
  out.stun = run && run.stunLeft > 0 ? run.stunLeft : 0; out.slow = run && run.slowLeft > 0 ? run.slowLeft : 0;
  if (boss && boss.alive !== false && boss.hpMax > 0) {
    const b = out.bossBox || (out.bossBox = { name: '', hp: 0, hpMax: 1, pips: 1, gain: -1, latched: false });
    b.name = bossName; b.hp = boss.hp; b.hpMax = boss.hpMax; b.pips = pips;
    b.gain = typeof boss.gain === 'number' ? boss.gain : -1; b.latched = boss.state === 'latched';
    out.boss = b;
  } else out.boss = null;
  return out;
}

const HP_W = 100, HOLD = 24;
const FLASK_SHOWN = 6;
// The screen-edge flash: FLASH ticks after a drop in health. 2 px thick, then 1 px for the last FLASH_THIN ticks.
export const FLASH = 10, FLASH_THIN = 4;
// The gain meter turns red at this loop gain: the structure is close to latching.
export const GAIN_HOT = 0.8;
export const BANNER_TICKS = 150;
const KEPT_WORD = 'VIEW';
// The sides of a wiring cell (content/lens.js): east, south, west, north.
const KEPT_SIDES = { '-': [1, 0, 1, 0], '|': [0, 1, 0, 1], '+': [1, 1, 1, 1] };

// The boxes of the HUD at scale sc, for layout tests and for a host that wants to keep clear of them.
// The same numbers are used by draw().
export function hudLayout(sc = 1, state = null, out = {}) {
  const u = sc, x0 = 4 * u, y0 = 4 * u;
  const w1 = (HP_W + 4 + 3 + 11 + 3) * u;
  out.hp = set(out.hp, x0, y0, w1, 9 * u);
  out.row2 = set(out.row2, x0, y0 + 10 * u, w1, 11 * u);
  const cells = state ? state.cells : 999, scrap = state ? state.scrap : 999;
  const nw = Math.max(intWidth(cells, u), intWidth(scrap, u));
  const cw = nw + (2 + 5 + 3 + 2) * u;
  out.cells = set(out.cells, SCREEN_W - 4 * u - cw, y0, cw, 9 * u);
  out.scrap = set(out.scrap, SCREEN_W - 4 * u - cw, y0 + 10 * u, cw, 9 * u);
  // Round 12: the level badge and the quest tracker, right of the flasks row, inside the top band. Its width
  // follows the quest text, up to the scrap box. draw() uses 1 px text when the text does not fit at scale u.
  const qx = x0 + w1 + 2 * u, qmax = Math.max(24 * u, SCREEN_W - 4 * u - cw - 2 * u - qx);
  const qt = state && state.quest ? textWidth(state.quest, u) + 6 * u : 0;
  out.quest = set(out.quest, qx, y0 + 10 * u, Math.min(qmax, 24 * u + qt), 9 * u);
  // Stun and slow: two icons right of the health box. The banner has the rest of the row.
  out.status = set(out.status, x0 + w1 + 2 * u, y0, 19 * u, 9 * u);
  const nx = out.status.x + out.status.w + 2 * u;
  // Round 16: the view the Keep Lens holds, in the same row before the banner: a 4 x 4 picture of 2 px cells and the
  // word VIEW. With no view held it has no width, and the banner has the row.
  const kw = state && state.kept ? (10 + 2) * u + textWidth(KEPT_WORD, u) + 2 * u : 0;
  out.kept = set(out.kept, nx, y0, kw, 9 * u);
  const nb = kw ? nx + kw + 2 * u : nx;
  out.banner = set(out.banner, nb, y0, out.cells.x - 2 * u - nb, 9 * u);
  // The bottom edge, from below: 2 px free (the flash), the gain meter, the boss bar, the name row.
  const bw = 200 * u, bx = Math.round((SCREEN_W - bw) / 2);
  out.gain = set(out.gain, bx, SCREEN_H - 7 * u, bw, 5 * u);
  out.boss = set(out.boss, bx, SCREEN_H - 16 * u, bw, 9 * u);
  out.bossName = set(out.bossName, bx, SCREEN_H - 24 * u, bw, 7 * u);
  return out;
}
function set(b, x, y, w, h) { b = b || {}; b.x = x; b.y = y; b.w = w; b.h = h; return b; }

export function createHud() {
  let trail = -1, hold = 0, lastHp = -1;
  let bTrail = -1, bHold = 0, bLast = -1, bName = '';
  let flash = 0, tick = 0, stunMax = 1, slowMax = 1;
  let banText = '', banShort = '', banColor = C.cyan, banT = 0, banLen = BANNER_TICKS;
  const L = {};

  // One status icon: a 9 px box, a 5 px sign, and a bar of the time left on the bottom row.
  function icon(pen, x, y, u, color, k, slow) {
    pen.frame(x, y, 9 * u, 9 * u, C.panel, color, u, 0);
    if (slow) {                                   // an hourglass
      pen.rect(x + 2 * u, y + u, 5 * u, u, color, 1); pen.rect(x + 3 * u, y + 2 * u, 3 * u, u, color, 1);
      pen.rect(x + 4 * u, y + 3 * u, u, u, color, 1);
      pen.rect(x + 3 * u, y + 4 * u, 3 * u, u, color, 1); pen.rect(x + 2 * u, y + 5 * u, 5 * u, u, color, 1);
    } else {                                      // a bolt
      pen.rect(x + 5 * u, y + u, 2 * u, u, color, 1); pen.rect(x + 4 * u, y + 2 * u, 2 * u, u, color, 1);
      pen.rect(x + 2 * u, y + 3 * u, 5 * u, u, color, 1);
      pen.rect(x + 3 * u, y + 4 * u, 2 * u, u, color, 1); pen.rect(x + 2 * u, y + 5 * u, 2 * u, u, color, 1);
    }
    pen.rect(x + u, y + 7 * u, Math.max(u, Math.round(7 * (k > 1 ? 1 : k)) * u), u, C.text, 1);
  }

  const hud = {
    // One sim tick. The red part of a bar (health just lost) waits 24 ticks and then runs down.
    step(state) {
      tick++;
      if (flash > 0) flash--;
      if (banT > 0) banT--;
      const stun = state.stun || 0, slow = state.slow || 0;
      if (stun <= 0) stunMax = 1; else if (stun > stunMax) stunMax = stun;
      if (slow <= 0) slowMax = 1; else if (slow > slowMax) slowMax = slow;
      if (trail < 0 || state.hp > trail) trail = state.hp;
      if (lastHp >= 0 && state.hp < lastHp) { hold = HOLD; flash = FLASH; }
      lastHp = state.hp;
      if (hold > 0) hold--; else if (trail > state.hp) trail = Math.max(state.hp, trail - Math.max(0.5, (trail - state.hp) * 0.08));
      const b = state.boss;
      if (!b) { bTrail = -1; bLast = -1; bName = ''; return; }
      if (b.name !== bName) { bName = b.name; bTrail = b.hp; bLast = b.hp; bHold = 0; }
      if (bTrail < 0 || b.hp > bTrail) bTrail = b.hp;
      if (b.hp < bLast) bHold = HOLD;
      bLast = b.hp;
      if (bHold > 0) bHold--; else if (bTrail > b.hp) bTrail = Math.max(b.hp, bTrail - Math.max(0.5, (bTrail - b.hp) * 0.08));
    },
    reset() { trail = -1; hold = 0; lastHp = -1; bTrail = -1; bLast = -1; bName = ''; flash = 0; banT = 0; stunMax = 1; slowMax = 1; },
    get trail() { return trail; },
    get bossTrail() { return bTrail; },
    // Ticks left of the screen-edge flash. A drop of state.hp between two steps starts it.
    get flash() { return flash; },
    get bannerText() { return banT > 0 ? banText : ''; },
    get bannerLeft() { return banT; },
    // Show a line in the HUD row for `ticks` sim ticks. `short` is drawn when `text` does not fit (scale 2).
    // A new banner takes the place of the one on show. An empty text clears it.
    banner(text, color = C.cyan, short = '', ticks = BANNER_TICKS) {
      banText = text || ''; banShort = short || ''; banColor = color || C.cyan;
      banLen = ticks > 0 ? ticks : BANNER_TICKS; banT = banText ? banLen : 0;
    },

    draw(pen, state, sc = 1) {
      const u = sc;
      hudLayout(sc, state, L);
      // ---- health
      const hpMax = Math.max(1, state.hpMax), hp = Math.max(0, Math.min(hpMax, state.hp));
      const low = hp <= hpMax * 0.25;
      const b = L.hp, barW = (HP_W + 4) * u;
      pen.rect(b.x, b.y, b.w, b.h, C.panel, 0);
      pen.frame(b.x, b.y, barW, 9 * u, C.ink, low ? C.red : C.mute, u, 0);
      const inner = HP_W * u, fx = b.x + 2 * u, fy = b.y + 2 * u, fh = 5 * u;
      const fill = hp > 0 ? Math.max(u, Math.round(inner * hp / hpMax)) : 0;
      const tr = Math.round(inner * Math.max(hp, Math.min(hpMax, trail)) / hpMax);
      if (tr > fill) pen.rect(fx + fill, fy, tr - fill, fh, C.red, 1);
      pen.rect(fx, fy, fill, fh, low ? C.amber : C.green, 1);
      if (fill > 2 * u) pen.rect(fx, fy, fill, u, low ? C.cream : C.core, 1);   // a 1 px light top edge
      pen.intRight(Math.ceil(hp), b.x + b.w - 2 * u, b.y + 2 * u, low ? C.red : C.text, u, 2);
      // ---- flasks, then the tier badge and the carrier size
      const r2 = L.row2;
      pen.rect(r2.x, r2.y, r2.w, r2.h, C.panel, 0);
      const shown = Math.min(FLASK_SHOWN, Math.max(state.flasksMax | 0, state.flasks | 0));
      for (let i = 0; i < shown; i++) {
        const x = r2.x + 2 * u + i * 8 * u, y = r2.y + u, full = i < state.flasks;
        pen.rect(x + 2 * u, y, 3 * u, 2 * u, full ? C.dim : C.mute, 1);                 // neck
        pen.frame(x, y + 2 * u, 7 * u, 7 * u, full ? C.green : C.panel, full ? C.dim : C.mute, u, 1);
        if (full) pen.rect(x + 2 * u, y + 4 * u, u, 2 * u, C.core, 2);                // glint
      }
      const info = TIER_INFO[state.tier] || TIER_INFO.A;
      const sw = textWidth(info.size, u);
      const sx = r2.x + r2.w - 2 * u - sw;
      pen.text(info.size, sx, r2.y + 3 * u, C.text, u, 2);
      pen.rect(sx - 10 * u, r2.y + u, 7 * u, 9 * u, C.cyan, 1);
      pen.text(info.id, sx - 8 * u, r2.y + 3 * u, C.ink, u, 2);
      // ---- round 12: the level (LV and a 1 px XP bar) and the quest tracker
      if (state.level > 0) {
        const qb = L.quest;
        pen.rect(qb.x, qb.y, qb.w, qb.h, C.panel, 0);
        pen.text('LV' + state.level, qb.x + 2 * u, qb.y + 2 * u, C.amber, u, 2);
        pen.rect(qb.x + 2 * u, qb.y + 8 * u, 20 * u, u, C.mute, 1);
        const xk = Math.max(0, Math.min(1, state.xpPart || 0));
        if (xk > 0) pen.rect(qb.x + 2 * u, qb.y + 8 * u, Math.max(u, Math.round(20 * xk) * u), u, C.amber, 2);
        if (state.quest) {
          pen.rect(qb.x + 24 * u, qb.y + 2 * u, u, 5 * u, C.mute, 1);
          const ts = textWidth(state.quest, u) + 30 * u <= qb.w ? u : 1;
          pen.text(state.quest, qb.x + 27 * u, qb.y + ((9 * u - 5 * ts) >> 1), C.cream, ts, 2);
        }
      }
      // ---- cells (kept) and scrap (lost with the carrier)
      const c = L.cells, s = L.scrap;
      pen.rect(c.x, c.y, c.w, c.h, C.panel, 0);
      pen.rect(c.x + 4 * u, c.y + 2 * u, u, 5 * u, C.cyan, 1); pen.rect(c.x + 2 * u, c.y + 4 * u, 5 * u, u, C.cyan, 1);
      pen.rect(c.x + 3 * u, c.y + 3 * u, 3 * u, 3 * u, C.cyan, 1); pen.rect(c.x + 4 * u, c.y + 4 * u, u, u, C.white, 2);
      pen.intRight(state.cells, c.x + c.w - 2 * u, c.y + 2 * u, C.text, u, 2);
      pen.rect(s.x, s.y, s.w, s.h, C.panel, 0);
      pen.rect(s.x + 2 * u, s.y + 2 * u, 5 * u, 5 * u, C.copper, 1); pen.rect(s.x + 4 * u, s.y + 2 * u, 3 * u, 2 * u, C.panel, 2);
      pen.rect(s.x + 2 * u, s.y + 6 * u, 5 * u, u, C.mute, 2);
      pen.intRight(state.scrap, s.x + s.w - 2 * u, s.y + 2 * u, C.dim, u, 2);
      // ---- stun and slow, right of the health box. Stun is first; slow takes the first place when alone.
      const stun = state.stun || 0, slow = state.slow || 0;
      if (stun > 0 || slow > 0) {
        const sb = L.status;
        if (stun > 0) icon(pen, sb.x, sb.y, u, C.amber, stun / stunMax, false);
        if (slow > 0) icon(pen, sb.x + (stun > 0 ? 10 * u : 0), sb.y, u, C.cyan, slow / slowMax, true);
      }
      // ---- round 16: the view the Keep Lens holds. A cell is 2 px: an east-west wire is its top row, a north-south
      // wire its left column, so a run and its turn join up. A cyan edge on the left marks the picture.
      if (state.kept && L.kept.w > 0) {
        const kb = L.kept;
        pen.rect(kb.x, kb.y, kb.w, kb.h, C.panel, 0);
        pen.rect(kb.x, kb.y, u, kb.h, C.cyan, 1);
        for (let i = 0; i < 16 && i < state.kept.length; i++) {
          const sd = KEPT_SIDES[state.kept[i]];
          if (!sd) continue;
          const px = kb.x + 2 * u + (i & 3) * 2 * u, py = kb.y + u + (i >> 2) * 2 * u;
          if (sd[0] || sd[2]) pen.rect(px, py, 2 * u, u, C.cyan, 2);
          if (sd[1] || sd[3]) pen.rect(px, py, u, 2 * u, C.cyan, 2);
        }
        pen.text(KEPT_WORD, kb.x + 12 * u, kb.y + 2 * u, C.cyan, u, 2);
      }
      // ---- the banner, in the same row. It opens as a flat bar for 6 ticks, then shows its text.
      if (banT > 0) {
        const nb = L.banner, age = banLen - banT;
        let str = banText, tw = textWidth(str, u);
        if (tw + 8 * u > nb.w && banShort) { str = banShort; tw = textWidth(str, u); }
        const ts = tw + 8 * u > nb.w ? 1 : u;          // the last way out: 1 px text
        if (ts !== u) tw = textWidth(str, ts);
        const w = Math.min(nb.w, tw + 8 * u), x = nb.x + ((nb.w - w) >> 1);
        if (age < 6) pen.rect(x, nb.y, w, nb.h, banColor, 0);
        else {
          pen.frame(x, nb.y, w, nb.h, C.panel, banColor, u, 0);
          pen.text(str, x + ((w - tw) >> 1), nb.y + ((nb.h - 5 * ts) >> 1), banColor, ts, 2);
        }
      }
      // ---- the damage flash: the four screen edges, 2 px and then 1 px
      if (flash > 0) {
        const t = (flash > FLASH_THIN ? 2 : 1) * u;
        pen.rect(0, 0, SCREEN_W, t, C.red, 3); pen.rect(0, SCREEN_H - t, SCREEN_W, t, C.red, 3);
        pen.rect(0, t, t, SCREEN_H - 2 * t, C.red, 3); pen.rect(SCREEN_W - t, t, t, SCREEN_H - 2 * t, C.red, 3);
      }
      // ---- boss
      const boss = state.boss;
      if (boss) {
        const bb = L.boss, bn = L.bossName;
        const bMax = Math.max(1, boss.hpMax), bh = Math.max(0, Math.min(bMax, boss.hp));
        const hasGain = typeof boss.gain === 'number' && boss.gain >= 0;
        const latched = !!boss.latched, g = hasGain ? Math.min(1, boss.gain) : 0;
        const hot = latched || g >= GAIN_HOT, gc = hot ? C.red : C.amber;
        const blink = latched && (tick & 8) !== 0;
        if (hasGain) {
          // The name row holds the name on the left and the gain figure on the right.
          pen.rect(bn.x, bn.y - u, bn.w, 8 * u, C.panel, 0);
          pen.text(boss.name, bn.x + 2 * u, bn.y + u, latched ? C.red : C.text, u, 2);
          const rx = bn.x + bn.w - 2 * u;
          if (latched) pen.textRight('LATCHED', rx, bn.y + u, blink ? C.cream : C.red, u, 2);
          else {
            pen.text('%', rx - 5 * u, bn.y + u, gc, u, 2);
            const pw = intWidth(Math.round(g * 100), u);
            pen.intRight(Math.round(g * 100), rx - 7 * u, bn.y + u, gc, u, 2);
            pen.textRight('GAIN', rx - 10 * u - pw, bn.y + u, hot ? C.red : C.dim, u, 2);
          }
          // The meter: a 3 px fill in a 5 px track that sits on the boss bar, with a mark at GAIN_HOT.
          const gb = L.gain, gw = gb.w - 2 * u;
          pen.frame(gb.x, gb.y, gb.w, gb.h, C.ink, C.mute, u, 0);
          const gf = latched ? gw : Math.round(gw * g);
          if (gf > 0) pen.rect(gb.x + u, gb.y + u, gf, 3 * u, blink ? C.cream : gc, 1);
          if (!latched) pen.rect(gb.x + u + Math.round(gw * GAIN_HOT), gb.y + u, u, 3 * u, g >= GAIN_HOT ? C.cream : C.text, 2);
        } else {
          const nw = textWidth(boss.name, u) + 6 * u;
          pen.rect(Math.round(bn.x + bn.w / 2 - nw / 2), bn.y - u, nw, 8 * u, C.panel, 0);
          pen.textCentre(boss.name, bn.x + bn.w / 2, bn.y, C.text, u, 2);
        }
        pen.frame(bb.x, bb.y, bb.w, bb.h, C.ink, C.mute, u, 0);
        const iw = bb.w - 4 * u, ix = bb.x + 2 * u, iy = bb.y + 2 * u;
        const bf = bh > 0 ? Math.max(u, Math.round(iw * bh / bMax)) : 0;
        const bt = Math.round(iw * Math.max(bh, Math.min(bMax, bTrail)) / bMax);
        if (bt > bf) pen.rect(ix + bf, iy, bt - bf, 5 * u, C.cream, 1);
        pen.rect(ix, iy, bf, 5 * u, C.red, 1);
        const pips = Math.max(1, boss.pips | 0);
        for (let i = 1; i < pips; i++) pen.rect(ix + Math.round(iw * i / pips), iy, u, 5 * u, C.ink, 2);
      }
    },
  };
  return hud;
}
