// ui/danger.js: readable danger (wave 1A, docs/research/APPEAL_PLAN.md section 3). Drawn in the HUD pass.
//
//   danger.hurt(wx, wy, camX, camY)  the hero was hit by something standing at world (wx, wy); camX, camY is
//                                    the view's top-left in world px. A source outside the view gets an arrow
//                                    on that edge of the screen, pointing at it, for ARROW_TICKS.
//   danger.update(hp, maxHp, alive)  once per tick. Under COMBAT.lowHpFraction of max health the heart beats
//                                    (faster the lower it is); returns true on the tick of a beat (main.js
//                                    plays the sound). level is 0..1 (0 = not low).
//   danger.draw(v)                   the red edge at low health (it swells on each beat) and the arrows.
//
// The edge is nested translucent bands of ui rects; an arrow is a pixel chevron of rects. No shader change.
// No allocation after create.

import { COMBAT, TICK_RATE, INTERNAL_W, INTERNAL_H } from '../config.js';

const ARROWS = 4;
const ARROW_TICKS = Math.round(0.9 * TICK_RATE);
const BEAT_SLOW = 1.05, BEAT_FAST = 0.55;     // s between beats at the threshold and near 0 health
const BANDS = 6;
const RED = 0xff2a3a;

/** @param {object} ui ui/draw.js ui */
export function createDanger(ui) {
  // per arrow: edge (0 left, 1 right, 2 top, 3 bottom), position along that edge 0..1, ticks left
  const edge = new Int8Array(ARROWS), along = new Float32Array(ARROWS), left = new Int16Array(ARROWS);
  let beatT = 0, pulse = 0;

  const d = {
    /** 0 = health above the threshold; 1 = at 0. */
    level: 0,
    /** Beats played and arrows shown since the page loaded (tests). */
    beats: 0, arrowsShown: 0,
    get arrows() { let n = 0; for (let i = 0; i < ARROWS; i++) if (left[i] > 0) n++; return n; },

    hurt(wx, wy, camX, camY) {
      const vx = wx - camX, vy = wy - camY, pad = 6;
      if (vx >= -pad && vx <= INTERNAL_W + pad && vy >= -pad && vy <= INTERNAL_H + pad) return false;
      // The edge the line from the view centre to the source leaves by.
      const cx = INTERNAL_W / 2, cy = INTERNAL_H / 2, dx = vx - cx, dy = vy - cy;
      let e, a;
      if (Math.abs(dx) * INTERNAL_H >= Math.abs(dy) * INTERNAL_W) { e = dx < 0 ? 0 : 1; a = 0.5 + (dy * (cx / Math.abs(dx))) / INTERNAL_H; }
      else { e = dy < 0 ? 2 : 3; a = 0.5 + (dx * (cy / Math.abs(dy))) / INTERNAL_W; }
      a = a < 0.08 ? 0.08 : a > 0.92 ? 0.92 : a;
      // Reuse an arrow on the same edge close by, else the oldest.
      let k = -1;
      for (let i = 0; i < ARROWS && k < 0; i++) if (left[i] > 0 && edge[i] === e && Math.abs(along[i] - a) < 0.12) k = i;
      if (k < 0) { k = 0; for (let i = 1; i < ARROWS; i++) if (left[i] < left[k]) k = i; }
      edge[k] = e; along[k] = a; left[k] = ARROW_TICKS;
      d.arrowsShown++;
      return true;
    },

    update(hp, maxHp, alive) {
      for (let i = 0; i < ARROWS; i++) if (left[i] > 0) left[i]--;
      if (pulse > 0) pulse = Math.max(0, pulse - 1 / (0.35 * TICK_RATE));
      const f = maxHp > 0 ? hp / maxHp : 1, th = COMBAT.lowHpFraction;
      d.level = alive && f < th ? Math.min(1, (th - f) / th + 0.25) : 0;
      if (d.level <= 0) { beatT = 0; return false; }
      beatT -= 1 / TICK_RATE;
      if (beatT > 0) return false;
      beatT = BEAT_SLOW + (BEAT_FAST - BEAT_SLOW) * Math.min(1, (th - f) / th);
      pulse = 1; d.beats++;
      return true;
    },

    /** Forget the arrows and the beat (room swap, restart). */
    reset() { left.fill(0); beatT = 0; pulse = 0; d.level = 0; },

    draw() {
      const L = ui.left, T = ui.top, R = ui.right, B = ui.bottom, u = ui.u;
      if (d.level > 0) {
        const w = R - L, h = B - T, step = Math.max(u, Math.round(Math.min(w, h) * 0.022));
        const a0 = (0.2 + 0.22 * d.level) * (0.7 + 0.45 * pulse);
        for (let k = 0; k < BANDS; k++) {
          const a = a0 * (1 - k / BANDS) * 0.55, o = k * step;
          ui.rect(L + o, T + o, w - 2 * o, step, 0, RED, a);              // top
          ui.rect(L + o, B - o - step, w - 2 * o, step, 0, RED, a);       // bottom
          ui.rect(L + o, T + o + step, step, h - 2 * o - 2 * step, 0, RED, a);       // left
          ui.rect(R - o - step, T + o + step, step, h - 2 * o - 2 * step, 0, RED, a); // right
        }
      }
      const s = Math.max(u, Math.round(Math.min(R - L, B - T) / 135));    // chevron pixel
      for (let i = 0; i < ARROWS; i++) {
        if (left[i] <= 0) continue;
        const t = left[i] / ARROW_TICKS, alpha = (t > 0.3 ? 1 : t / 0.3) * (((left[i] >> 3) & 1) ? 0.95 : 0.7);
        const horiz = edge[i] < 2, m = 3 * s;
        // The tip sits on the edge, the chevron opens inward: 5 columns (or rows), 1 to 9 pixels tall.
        const px = horiz ? (edge[i] === 0 ? L + m : R - m) : L + along[i] * (R - L);
        const py = horiz ? T + along[i] * (B - T) : (edge[i] === 2 ? T + m : B - m);
        const inward = edge[i] === 0 || edge[i] === 2 ? 1 : -1;
        for (let c = 0; c < 5; c++) {
          const len = (2 * c + 1) * s, off = c * s * inward;
          if (horiz) ui.rect(Math.round(px + off - (inward < 0 ? s : 0)), Math.round(py - len / 2), s, len, 0, RED, alpha);
          else ui.rect(Math.round(px - len / 2), Math.round(py + off - (inward < 0 ? s : 0)), len, s, 0, RED, alpha);
        }
      }
    },
  };
  return d;
}
