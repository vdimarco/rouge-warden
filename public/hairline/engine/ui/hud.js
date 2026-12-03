// The play HUD: health, flasks, cells and scrap, the tier with the carrier size, and the boss bar.
// It takes the state as plain data and draws with the UI pen. It reads no game object and no DOM.
//
//   const hud = createHud();
//   hud.step(state);              // once per sim tick: moves the damage trails
//   hud.draw(pen, state, sc);     // once per frame, between pen.begin() and renderer.drawShape()
//
//   state = { hp, hpMax, flasks, flasksMax, cells, scrap, tier: 'A'|'B'|'C'|'D',
//             boss: null | { name, hp, hpMax, pips } }       // pips: bar parts (the Latch-up has 3 power cycles)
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
  if (boss && boss.alive !== false && boss.hpMax > 0) {
    const b = out.bossBox || (out.bossBox = { name: '', hp: 0, hpMax: 1, pips: 1 });
    b.name = bossName; b.hp = boss.hp; b.hpMax = boss.hpMax; b.pips = pips;
    out.boss = b;
  } else out.boss = null;
  return out;
}

const HP_W = 100, HOLD = 24;
const FLASK_SHOWN = 6;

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
  const bw = 200 * u, bx = Math.round((SCREEN_W - bw) / 2);
  out.boss = set(out.boss, bx, SCREEN_H - 4 * u - 9 * u, bw, 9 * u);
  out.bossName = set(out.bossName, bx, SCREEN_H - 4 * u - 9 * u - 8 * u, bw, 7 * u);
  return out;
}
function set(b, x, y, w, h) { b = b || {}; b.x = x; b.y = y; b.w = w; b.h = h; return b; }

export function createHud() {
  let trail = -1, hold = 0, lastHp = -1;
  let bTrail = -1, bHold = 0, bLast = -1, bName = '';
  const L = {};

  const hud = {
    // One sim tick. The red part of a bar (health just lost) waits 24 ticks and then runs down.
    step(state) {
      if (trail < 0 || state.hp > trail) trail = state.hp;
      if (state.hp < lastHp) hold = HOLD;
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
    reset() { trail = -1; hold = 0; lastHp = -1; bTrail = -1; bLast = -1; bName = ''; },
    get trail() { return trail; },
    get bossTrail() { return bTrail; },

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
      // ---- boss
      const boss = state.boss;
      if (boss) {
        const bb = L.boss, bn = L.bossName;
        const bMax = Math.max(1, boss.hpMax), bh = Math.max(0, Math.min(bMax, boss.hp));
        const nw = textWidth(boss.name, u) + 6 * u;
        pen.rect(Math.round(bn.x + bn.w / 2 - nw / 2), bn.y - u, nw, 8 * u, C.panel, 0);
        pen.textCentre(boss.name, bn.x + bn.w / 2, bn.y, C.text, u, 2);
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
