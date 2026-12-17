// game/vfx.js: high-level effect calls. Lane M. Spec: CONTRACTS section 3 "Lane M", SYNTHESIS G5.
//
// createVfx() returns one object that owns every short-lived effect that is not a particle:
// slash ribbons, beams, floating text, glitch dashes, flashes (star bursts and glows), telegraph
// arcs, this tick's flames, and the rain setting. render/fxdraw.js reads these pools and draws
// them; nothing here touches GL.
//
// Lights: an effect that should light the room calls opts.onLight(x, y, radius, r, g, b,
// intensity, ticks), which has the argument order of lights.flash() (lane D), so the wiring is
// `createVfx({ onLight: (x, y, rad, r, g, b, i, t) => lights.flash(x, y, rad, r, g, b, i, t) })`.
//
// Tick order: game code calls the effect functions, then vfx.update(dt) once per tick (it runs in
// the "particles / chains / water" slot of the tick, after combat). Lives are counted in ticks
// and scaled by dt, so a slowed FX time group slows the effects too. No call here allocates.

import { FX, TICK_RATE } from '../config.js';
import { FLOAT_TEXT, LAYER, hash2i, hashToFloat } from '../contracts.js';
import { EMITTER } from './particles.js';

/** Characters of the built-in combat font, in glyph-code order (render/fxdraw.js holds the bitmaps). */
export const FONT_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ!?+-.:%/' ";
const GLYPH_SPACE = FONT_CHARS.length - 1;
const CODE_TO_GLYPH = new Uint8Array(128).fill(GLYPH_SPACE);
for (let i = 0; i < FONT_CHARS.length; i++) {
  const c = FONT_CHARS.charCodeAt(i);
  CODE_TO_GLYPH[c] = i;
  if (c >= 65 && c <= 90) CODE_TO_GLYPH[c + 32] = i;       // lower case maps to upper
}
/** Glyph code of a character code; unknown characters become a space. */
export function glyphOf(charCode) { return charCode < 128 ? CODE_TO_GLYPH[charCode] : GLYPH_SPACE; }

export const FLASH = Object.freeze({ GLOW: 0, STAR: 1 });
export const FLAME_KIND = Object.freeze({ HERO: 0, TORCH: 1, CRATE: 2, SLAG: 3 });
/** Flame patch size by kind: width, height in px. Kind 0 is the G5 hero flame. */
export const FLAME_SIZE = Object.freeze([FX.flameW, FX.flameH, 8, 10, 16, 14, 28, 9]);

export const VFX_CAPS = Object.freeze({ trails: 12, trailSamples: 16, beams: 24, floats: 32, floatLen: 16, dashes: 160, flashes: 48, telegraphs: 16, flames: 32 });

const RAMP_FALLBACK = { flame: 13, neon_cyan: 14, neon_green: 15, neon_magenta: 16, neon_purple: 17, danger_red: 18, hud_blue: 19 };
/** Light colour per emissive ramp (linear-ish 0..1 rgb), from the scaffold palette's emissive seeds. */
const LIGHT_RGB = {
  flame: [1.0, 0.48, 0.10], neon_cyan: [0.21, 0.84, 0.91], neon_green: [0.24, 1.0, 0.54],
  neon_magenta: [1.0, 0.25, 0.82], neon_purple: [0.48, 0.24, 1.0], danger_red: [1.0, 0.2, 0.25], hud_blue: [0.16, 0.55, 1.0],
};
const R24 = 1 / 16777216;
/** The ribbon behind a saber cut (reference: long horizontal orange streak, white-hot core). */
const WAKE = Object.freeze({ gap: 5, len: 54, lenHeavy: 70, width: 6, widthHeavy: 8, drop: 4, rise: 5, ticks: 11, ticksHeavy: 14 });
/** Slash ribbon shape (round-2 style 8c and motion 2): a flat crescent in front of the body that ends on the blade. */
const SLASH = Object.freeze({ samples: 12, flat: 0.45, forward: 3, sweep: 1.6, sweepHeavy: 1.9, width: 9, widthHeavy: 11, ticks: 4, ticksHeavy: 5 });
/** Hero flame motion (round-2 motion 3 and 9): buoyancy in px/s that the head's own velocity leans against. */
const FLAME_BUOY = 150, FLAME_WIND = 0.6, FLAME_SMOOTH = 0.35, FLAME_TELEPORT = 24;
const WORDS = [null, 'CRIT ', 'PARRY!', 'DODGE', 'BLOCK', '', 'IMMUNE'];   // by FLOAT_TEXT id

/**
 * @param {{particles?: object, rampId?: (name:string) => number, seed?: number, stream?: {u32: () => number},
 *          onLight?: (x:number, y:number, radius:number, r:number, g:number, b:number, intensity:number, ticks:number) => void}} [opts]
 * @returns {Vfx}
 */
export function createVfx(opts) {
  const o = opts || {};
  const particles = o.particles || null;
  const onLight = o.onLight || null;
  const stream = o.stream || null;
  // The state lives in a typed array: a closure variable holding values above 2^31 would box a
  // new heap number on every draw.
  const rs = new Uint32Array(1);
  rs[0] = ((o.seed === undefined ? 0x51ed270b : o.seed) >>> 0) || 1;
  // Returns a 24 bit integer (a small integer, never a heap number); callers scale by R24 at
  // the use site. A function that returns a double and is not inlined allocates per call
  // (round-2 code finding 2).
  function r24() {
    if (stream) return stream.u32() >>> 8;
    rs[0] ^= rs[0] << 13; rs[0] ^= rs[0] >>> 17; rs[0] ^= rs[0] << 5;
    return rs[0] >>> 8;
  }
  const R = {};
  for (const name in RAMP_FALLBACK) {
    let id = -1;
    if (o.rampId) { try { id = o.rampId(name); } catch { id = -1; } }
    R[name] = id >= 0 ? id : RAMP_FALLBACK[name];
  }
  /** rgb triple by ramp id, 3 floats per id; ramps without an entry light as warm white. */
  const lightRgb = new Float32Array(256 * 3).fill(0.9);
  for (const name in LIGHT_RGB) lightRgb.set(LIGHT_RGB[name], R[name] * 3);
  function light(x, y, radius, ramp, intensity, ticks) {
    if (!onLight) return;
    const k = ramp * 3;
    onLight(x, y, radius > 128 ? 128 : radius, lightRgb[k], lightRgb[k + 1], lightRgb[k + 2], intensity, ticks);
  }
  // Hero flame state: last base x, y, smoothed velocity x, y, 1 when live. Scratch for slash().
  const hf = new Float32Array(5);
  const arc = new Float32Array(SLASH.samples * 4);

  const C = VFX_CAPS;
  const trails = {
    count: 0, samples: C.trailSamples,
    pts: new Float32Array(C.trails * C.trailSamples * 4),        // base x, y, tip x, y per sample, oldest first
    n: new Uint8Array(C.trails), ramp: new Uint8Array(C.trails),
    life: new Float32Array(C.trails), ticks: new Float32Array(C.trails),
  };
  const beams = {
    count: 0,
    x0: new Float32Array(C.beams), y0: new Float32Array(C.beams), x1: new Float32Array(C.beams), y1: new Float32Array(C.beams),
    ramp: new Uint8Array(C.beams), width: new Uint8Array(C.beams), life: new Float32Array(C.beams), ticks: new Float32Array(C.beams),
  };
  const floats = {
    count: 0, maxLen: C.floatLen,
    x: new Float32Array(C.floats), y: new Float32Array(C.floats), life: new Float32Array(C.floats), ticks: new Float32Array(C.floats),
    ramp: new Uint8Array(C.floats), len: new Uint8Array(C.floats), scale: new Uint8Array(C.floats),
    glyphs: new Uint8Array(C.floats * C.floatLen),
  };
  const dashes = {
    count: 0,
    x: new Float32Array(C.dashes), y: new Float32Array(C.dashes), len: new Float32Array(C.dashes),
    ramp: new Uint8Array(C.dashes), life: new Float32Array(C.dashes),
  };
  const flashes = {
    count: 0,
    x: new Float32Array(C.flashes), y: new Float32Array(C.flashes), radius: new Float32Array(C.flashes), phase: new Float32Array(C.flashes),
    ramp: new Uint8Array(C.flashes), kind: new Uint8Array(C.flashes), rays: new Uint8Array(C.flashes),
    life: new Float32Array(C.flashes), ticks: new Float32Array(C.flashes),
  };
  const telegraphs = {
    count: 0,
    x: new Float32Array(C.telegraphs), y: new Float32Array(C.telegraphs), radius: new Float32Array(C.telegraphs),
    a0: new Float32Array(C.telegraphs), a1: new Float32Array(C.telegraphs), life: new Float32Array(C.telegraphs), ticks: new Float32Array(C.telegraphs),
  };
  const flames = {
    count: 0, tick: -1,
    x: new Float32Array(C.flames), y: new Float32Array(C.flames), vx: new Float32Array(C.flames),
    // Unit direction the flame points (y down, so up is (0, -1)) and its length scale.
    dx: new Float32Array(C.flames), dy: new Float32Array(C.flames).fill(-1), len: new Float32Array(C.flames).fill(1),
    kind: new Uint8Array(C.flames), ramp: new Uint8Array(C.flames),
  };
  // version starts from the seed so two vfx objects rarely share a number; fxdraw also compares
  // the rain object itself before it skips the column upload (round-2 code finding 3).
  // clock: ticks the rain has fallen (-1: follow the frame tick). ice 0..1: frozen rain (game/frozenrain.js), the drops
  // hang where they are and turn bright. main.js moves the clock and sets ice.
  const rain = { amount: 0, heights: /** @type {Uint16Array|null} */ (null), version: (rs[0] & 0xffff) << 8, clock: -1, ice: 0 };
  const entityFlash = new Float32Array(256);     // ticks left, by entity id & 255
  let tick = 0, glitchPhase = 0;

  function addFlash(kind, x, y, radius, ramp, ticks, rays) {
    if (flashes.count >= C.flashes) return;
    const i = flashes.count++;
    flashes.kind[i] = kind; flashes.x[i] = x; flashes.y[i] = y; flashes.radius[i] = radius; flashes.ramp[i] = ramp;
    flashes.life[i] = ticks; flashes.ticks[i] = ticks; flashes.rays[i] = rays; flashes.phase[i] = r24() * R24;
  }

  function addFloat(x, y, ramp, scale) {
    if (floats.count >= C.floats) {
      // Full: recycle the oldest (least life left) so new numbers always show.
      let worst = 0;
      for (let k = 1; k < floats.count; k++) if (floats.life[k] < floats.life[worst]) worst = k;
      floats.x[worst] = x; floats.y[worst] = y; floats.ramp[worst] = ramp; floats.scale[worst] = scale;
      floats.life[worst] = FX.floatTicks; floats.ticks[worst] = FX.floatTicks; floats.len[worst] = 0;
      return worst;
    }
    const i = floats.count++;
    floats.x[i] = x; floats.y[i] = y; floats.ramp[i] = ramp; floats.scale[i] = scale;
    floats.life[i] = FX.floatTicks; floats.ticks[i] = FX.floatTicks; floats.len[i] = 0;
    return i;
  }
  function pushGlyph(i, g) {
    const n = floats.len[i];
    if (n >= C.floatLen) return;
    floats.glyphs[i * C.floatLen + n] = g;
    floats.len[i] = n + 1;
  }
  function pushString(i, s) { for (let k = 0; k < s.length; k++) pushGlyph(i, glyphOf(s.charCodeAt(k))); }
  function pushNumber(i, amount) {
    let v = Math.round(amount < 0 ? -amount : amount);
    if (v > 999999) v = 999999;
    let div = 1;
    while (div * 10 <= v) div *= 10;
    for (; div >= 1; div = Math.floor(div / 10)) { const d = Math.floor(v / div); pushGlyph(i, d); v -= d * div; }
  }
  function floatRamp(textId) {
    return textId === FLOAT_TEXT.CRIT ? R.danger_red : textId === FLOAT_TEXT.PARRY ? R.neon_green
      : textId === FLOAT_TEXT.DODGE ? R.neon_cyan : textId === FLOAT_TEXT.BLOCK || textId === FLOAT_TEXT.IMMUNE ? R.hud_blue : R.flame;
  }

  function age(pool, dtTicks, onFree) {
    for (let i = pool.count - 1; i >= 0; i--) {
      pool.life[i] -= dtTicks;
      if (pool.life[i] <= 0) onFree(i);
    }
  }
  const freeTrail = (i) => {
    const last = --trails.count;
    if (i === last) return;
    const S4 = C.trailSamples * 4;
    trails.pts.copyWithin(i * S4, last * S4, last * S4 + S4);
    trails.n[i] = trails.n[last]; trails.ramp[i] = trails.ramp[last]; trails.life[i] = trails.life[last]; trails.ticks[i] = trails.ticks[last];
  };
  const freeBeam = (i) => {
    const last = --beams.count;
    if (i === last) return;
    beams.x0[i] = beams.x0[last]; beams.y0[i] = beams.y0[last]; beams.x1[i] = beams.x1[last]; beams.y1[i] = beams.y1[last];
    beams.ramp[i] = beams.ramp[last]; beams.width[i] = beams.width[last]; beams.life[i] = beams.life[last]; beams.ticks[i] = beams.ticks[last];
  };
  const freeFloat = (i) => {
    const last = --floats.count;
    if (i === last) return;
    const L = C.floatLen;
    floats.glyphs.copyWithin(i * L, last * L, last * L + L);
    floats.x[i] = floats.x[last]; floats.y[i] = floats.y[last]; floats.life[i] = floats.life[last]; floats.ticks[i] = floats.ticks[last];
    floats.ramp[i] = floats.ramp[last]; floats.len[i] = floats.len[last]; floats.scale[i] = floats.scale[last];
  };
  const freeDash = (i) => {
    const last = --dashes.count;
    if (i === last) return;
    dashes.x[i] = dashes.x[last]; dashes.y[i] = dashes.y[last]; dashes.len[i] = dashes.len[last]; dashes.ramp[i] = dashes.ramp[last]; dashes.life[i] = dashes.life[last];
  };
  const freeFlash = (i) => {
    const last = --flashes.count;
    if (i === last) return;
    flashes.x[i] = flashes.x[last]; flashes.y[i] = flashes.y[last]; flashes.radius[i] = flashes.radius[last]; flashes.phase[i] = flashes.phase[last];
    flashes.ramp[i] = flashes.ramp[last]; flashes.kind[i] = flashes.kind[last]; flashes.rays[i] = flashes.rays[last];
    flashes.life[i] = flashes.life[last]; flashes.ticks[i] = flashes.ticks[last];
  };
  const freeTelegraph = (i) => {
    const last = --telegraphs.count;
    if (i === last) return;
    telegraphs.x[i] = telegraphs.x[last]; telegraphs.y[i] = telegraphs.y[last]; telegraphs.radius[i] = telegraphs.radius[last];
    telegraphs.a0[i] = telegraphs.a0[last]; telegraphs.a1[i] = telegraphs.a1[last]; telegraphs.life[i] = telegraphs.life[last]; telegraphs.ticks[i] = telegraphs.ticks[last];
  };

  const vfx = {
    trails, beams, floats, dashes, flashes, telegraphs, flames, rain,
    /** Ramp ids this module resolved at creation (flame, neon_*, danger_red, hud_blue). */
    ramps: R,

    /**
     * Sparks where a hit lands. (dirX, dirY) is the direction the sparks fly (away from the
     * attacker). power: 1 light hit, 2 heavy, 3 crit or kill.
     */
    hitSpark(x, y, dirX, dirY, power) {
      const p = power > 0 ? power : 1;
      // Round 4, finding 4: thin spark streaks around a small hot core, so both bodies stay readable.
      if (particles) particles.emit(EMITTER.HIT_SPARK, x, y, dirX, dirY, 6 + 4 * p);
      addFlash(FLASH.GLOW, x, y, 4 + 2 * p, R.flame, 3, 0);
      addFlash(FLASH.STAR, x, y, 2 + p, R.flame, 2 + (p > 2 ? 1 : 0), 4);
      for (let k = 0; k < 1 + p; k++) {                      // 1 px streaks fanned about the blow
        if (beams.count >= C.beams - 8) break;                // keep room for shots and aim lines
        const ang = Math.atan2(dirY, dirX) + (r24() * R24 - 0.5) * 2.2;
        const c = Math.cos(ang), s = Math.sin(ang);
        const r0 = 3 + r24() * R24 * 3, r1 = r0 + 4 + r24() * R24 * (3 + 2 * p);
        vfx.beam(x + c * r0, y + s * r0, x + c * r1, y + s * r1, R.flame, 1, 2 + (k & 1));
      }
      light(x, y, 28 + 6 * p, R.flame, 0.6 + 0.2 * p, 3);
    },

    /**
     * Saber ribbon. `boneHistory` holds 4 floats per tick sample, oldest first: blade base x, y
     * and blade tip x, y in world px (2 to 16 samples). The ribbon lasts `ticks` and thins from
     * its old end.
     */
    slashTrail(boneHistory, ramp, ticks) {
      let n = boneHistory.length >> 2;
      if (n < 2 || trails.count >= C.trails) return;
      let from = 0;
      if (n > C.trailSamples) { from = (n - C.trailSamples) * 4; n = C.trailSamples; }
      const i = trails.count++;
      const S4 = C.trailSamples * 4;
      for (let k = 0; k < n * 4; k++) trails.pts[i * S4 + k] = boneHistory[from + k];
      trails.n[i] = n; trails.ramp[i] = ramp || R.flame;
      trails.life[i] = ticks; trails.ticks[i] = ticks;
      light(boneHistory[from + n * 4 - 2], boneHistory[from + n * 4 - 1], 56, trails.ramp[i], 1.4, 4);
    },

    /** The reference's hit explosion: yellow-white star, radial sparks, green and orange debris, smoke. */
    explosion(x, y, radius) {
      const r = radius > 0 ? radius : 16;
      addFlash(FLASH.GLOW, x, y, r * 1.7, R.flame, 9, 0);
      addFlash(FLASH.STAR, x, y, r, R.flame, 7, 8);
      if (particles) {
        particles.emit(EMITTER.SPARK_BURST, x, y, 0, -1, 24 + (r | 0));
        particles.emit(EMITTER.DEBRIS_GREEN, x, y, 0, -1, 5);
        particles.emit(EMITTER.DEBRIS_ORANGE, x, y, 0, -1, 6);
        particles.emit(EMITTER.SMOKE, x, y, 0, -1, 6);
      }
      light(x, y, r * 4, R.flame, 2.5, 8);
    },

    /**
     * Floating combat text (G5). textId = contracts.FLOAT_TEXT; colour = ramp id, 0 picks the
     * colour code (yellow damage, red crit, green parry, cyan dodge, blue block). `amount` is
     * shown for DAMAGE and CRIT. Rises config.FX.floatRise px over config.FX.floatTicks.
     */
    floatText(x, y, textId, colour, amount) {
      const i = addFloat(x, y, colour || floatRamp(textId), 1);
      if (textId === FLOAT_TEXT.DAMAGE) pushNumber(i, amount || 0);
      else if (textId === FLOAT_TEXT.CRIT) { pushString(i, WORDS[1]); pushNumber(i, amount || 0); }
      else pushString(i, WORDS[textId] || '');
    },

    /** Yellow number, or red "CRIT n". */
    damageNumber(x, y, amount, crit) { vfx.floatText(x, y, crit ? FLOAT_TEXT.CRIT : FLOAT_TEXT.DAMAGE, 0, amount); },

    /** Any short string in the combat font (enemy barks, pickups). At most 16 characters. */
    floatString(x, y, text, colour) {
      const i = addFloat(x, y, colour || R.flame, 1);
      pushString(i, text);
    },

    /**
     * One flame for this tick (G5). Call every tick for every burning thing. (x, y) is the base
     * centre in world px, vx the carrier's speed (the flame leans away from it).
     * kind: 0 hero head, 1 torch, 2 crate, 3 slag. Sheds embers; kinds 1 to 3 ask for a light
     * whose 10% flicker changes at config.FX.flameHz, not every tick.
     *
     * Kind 0 (the hero's head): the carrier velocity is taken from how far the base moved since
     * the last call, so the flame follows the head through a roll, shortens on the way up a jump
     * and stretches on the way down; `vx` is not used. Pass `vy` for the other kinds if they
     * move vertically. The hero flame asks for no light unless vfx.heroFlameLight is true: the
     * game keeps one persistent light on the hero (round-2 code finding 5).
     */
    flame(x, y, vx, kind, vy) {
      if (flames.tick !== tick) { flames.tick = tick; flames.count = 0; }
      if (flames.count >= C.flames) return;
      const i = flames.count++;
      const k = kind | 0;
      let cvx = vx, cvy = vy === undefined ? 0 : vy;
      if (k === FLAME_KIND.HERO) {
        let mx = x - hf[0], my = y - hf[1];
        if (hf[4] === 0 || mx > FLAME_TELEPORT || mx < -FLAME_TELEPORT || my > FLAME_TELEPORT || my < -FLAME_TELEPORT) { mx = 0; my = 0; }
        hf[2] += (mx * TICK_RATE - hf[2]) * FLAME_SMOOTH; hf[3] += (my * TICK_RATE - hf[3]) * FLAME_SMOOTH;
        hf[0] = x; hf[1] = y; hf[4] = 1;
        cvx = hf[2]; cvy = hf[3];
      }
      // Direction: buoyancy straight up, pushed by the air the carrier moves through. It never
      // points below 12 degrees above the horizon, so a rising head does not swallow its flame.
      let dx = -cvx * FLAME_WIND, dy = -FLAME_BUOY - cvy * FLAME_WIND;
      let dl = Math.sqrt(dx * dx + dy * dy);
      if (dl < 1e-3) { dx = 0; dy = -1; dl = 1; }
      dx /= dl; dy /= dl;
      if (dy > -0.2) { dy = -0.2; dx = dx < 0 ? -0.98 : 0.98; }
      // Length: 0.7 while rising fast, 1.3 while falling fast, a little longer in the wind of a run.
      let len = 1 + cvy * (1 / 500);
      const ahx = cvx < 0 ? -cvx : cvx;
      len += ahx * (1 / 1000);
      if (len < 0.7) len = 0.7; else if (len > 1.35) len = 1.35;
      flames.x[i] = x; flames.y[i] = y; flames.vx[i] = cvx; flames.kind[i] = k; flames.ramp[i] = vfx.flameRamp || R.flame;
      flames.dx[i] = dx; flames.dy[i] = dy; flames.len[i] = len;
      const h = FLAME_SIZE[k * 2 + 1];
      if (k !== FLAME_KIND.HERO || vfx.heroFlameLight) {
        const fl = hashToFloat(hash2i(i, (tick * FX.flameHz / TICK_RATE) | 0));
        light(x, y - h * 0.4, k === FLAME_KIND.SLAG ? 64 : 48, flames.ramp[i], 1 + (fl - 0.5) * 0.2, 1);
      }
      const perTick = (FX.flameEmbersMin + FX.flameEmbersMax) * 0.5 / TICK_RATE * (k === FLAME_KIND.HERO ? vfx.heroEmberRate : 1);
      if (particles && r24() * R24 < perTick) {
        particles.emit(EMITTER.EMBER, x + dx * h * 0.6 + (r24() * R24 - 0.5) * FLAME_SIZE[k * 2] * 0.6, y + dy * h * 0.6, dx * 0.6, dy, 1);
      }
    },
    /** True: the hero flame also asks for a 1 tick light each tick (only when nothing else lights the hero). */
    heroFlameLight: false,
    /** Ember rate of the hero flame, as a multiple of config.FX.flameEmbersMin..Max (2 to 4 per s). The hero sheet has 5 to 9 loose embers. */
    heroEmberRate: 2,

    /**
     * Saber slash ribbon: a crescent in front of the attacker that ends exactly on the blade and
     * is gone 3 ticks after the contact tick. Call on the tick the contact pose shows. The arc
     * is part of an ellipse about the chest through the blade tip: half as tall as it is wide for
     * a level blade (a flat crescent in front of the body), rounder when the blade ends pointing
     * up or down, and a tall overhead arc for the finisher.
     *   (cx, cy)        chest, world px (rig attach 'chest')
     *   (bx, by)        blade base, (tx, ty) blade tip, world px, in the contact pose
     *   facing          1 or -1
     *   rising          true for an upward cut (clip event to < from), false for a downward one
     *   heavy           true for the finisher: wider sweep, one more tick
     * The ribbon is orange with a narrow hot core; its tail end erodes first.
     */
    slash(cx, cy, bx, by, tx, ty, facing, rising, heavy, ramp) {
      const rp = ramp || R.flame;   // lane LOOT: the weapon's colour (katana cyan, baton green)
      const f = facing < 0 ? -1 : 1, n = SLASH.samples;
      const ox = cx + f * SLASH.forward, oy = cy;
      // Blade tip about (ox, oy), mirrored so +x is forward. The ellipse (A wide, B tall) goes through it.
      const ex = (tx - ox) * f, ey = ty - oy;
      const rad = Math.sqrt(ex * ex + ey * ey) || 1, aey = ey < 0 ? -ey : ey;
      // The finisher is an overhead smash: a tall arc from above the head to the floor.
      let B = heavy ? rad * 0.92 : aey * 1.15;
      if (B < SLASH.flat * rad) B = SLASH.flat * rad;
      if (B < aey * 1.05) B = aey * 1.05;
      const q = 1 - (ey / B) * (ey / B);
      let A = (ex < 0 ? -ex : ex) / Math.sqrt(q > 0.02 ? q : 0.02);
      if (A < rad * 0.8) A = rad * 0.8; else if (A > rad * 1.5) A = rad * 1.5;
      const a1 = Math.atan2(ey / B, ex / A);
      const sweep = (heavy ? SLASH.sweepHeavy : SLASH.sweep) * (rising ? 1 : -1);
      const wMax = heavy ? SLASH.widthHeavy : SLASH.width;
      for (let k = 0; k < n; k++) {
        const t = k / (n - 1), ang = a1 + sweep * (1 - t);
        // Outer edge on the ellipse; the inner edge leaves it by a width that grows from a point
        // at the tail to the full width near the blade.
        // The width is in screen px (not scaled with the ellipse), so the flat top of a level
        // cut is as bold as its ends.
        const co = Math.cos(ang) * A, so = Math.sin(ang) * B;
        const d = Math.sqrt(co * co + so * so) || 1;
        let w = wMax * Math.pow(t, 0.7);
        if (w > d * 0.8) w = d * 0.8;
        const ki = 1 - w / d;
        arc[k * 4] = ox + co * f * ki; arc[k * 4 + 1] = oy + so * ki;
        arc[k * 4 + 2] = ox + co * f; arc[k * 4 + 3] = oy + so;
      }
      // The last sample is the blade itself, so the ribbon starts on it.
      arc[n * 4 - 4] = bx; arc[n * 4 - 3] = by; arc[n * 4 - 2] = tx; arc[n * 4 - 1] = ty;
      if (trails.count >= C.trails) return;
      const i = trails.count++, S4 = C.trailSamples * 4;
      for (let k = 0; k < n * 4; k++) trails.pts[i * S4 + k] = arc[k];
      trails.n[i] = n; trails.ramp[i] = rp;
      trails.life[i] = trails.ticks[i] = heavy ? SLASH.ticksHeavy : SLASH.ticks;
      addFlash(FLASH.GLOW, (tx + bx) * 0.5, (ty + by) * 0.5, heavy ? 11 : 8, rp, 2, 0);
      light(tx, ty, 48, rp, heavy ? 1.2 : 0.9, 3);
      vfx.wake(cx, cy, f, heavy, rp);
    },

    /**
     * Lane LOOT: a pulse of colour at (x, y): glow, star, a ring of dashes at `radius`, glints and a
     * room light. EMP, cryo blast, OVERDRIVE, augment pick.
     */
    burst(x, y, radius, ramp, ticks) {
      const rp = ramp || R.neon_cyan, t = ticks > 0 ? ticks : 10;
      addFlash(FLASH.GLOW, x, y, radius * 0.9, rp, t, 0);
      addFlash(FLASH.STAR, x, y, radius * 0.45, rp, t - 2 > 2 ? t - 2 : 2, 8);
      vfx.telegraphArc(x, y, radius, 0, Math.PI * 2 - 0.01, t);
      if (particles) { particles.emit(EMITTER.CRYSTAL, x, y, 0, -1, 10 + (radius >> 3)); particles.emit(EMITTER.SPARK_BURST, x, y, 0, -1, 10); }
      light(x, y, radius * 1.6, rp, 2.2, t);
    },

    /**
     * Lane ARSENAL: a glint of colour at (x, y): a soft glow, a small star (`rays` 0 for none) and a room
     * light, with no ring and no particles. Charge build-up, the ready cue, muzzle flashes.
     */
    glint(x, y, radius, ramp, ticks, rays) {
      const rp = ramp || R.neon_cyan, t = ticks > 0 ? ticks : 4;
      addFlash(FLASH.GLOW, x, y, radius, rp, t, 0);
      if (rays > 0) addFlash(FLASH.STAR, x, y, radius * 0.6, rp, t, rays);
      light(x, y, radius * 2, rp, 1.4, t);
    },

    /**
     * The long saber ribbon of the reference: a flat orange streak with a hot core that trails
     * behind the attacker at hip height and thins to a point. It stays behind the body (the
     * crescent covers the front), so the hero is never painted over. (cx, cy) = chest.
     */
    wake(cx, cy, facing, heavy, ramp) {
      if (trails.count >= C.trails) return;
      const rp = ramp || R.flame;
      const f = facing < 0 ? -1 : 1, n = C.trailSamples;
      const len = heavy ? WAKE.lenHeavy : WAKE.len, w = heavy ? WAKE.widthHeavy : WAKE.width;
      const i = trails.count++, base = i * n * 4;
      for (let k = 0; k < n; k++) {                            // k 0 = the far tail
        const t = k / (n - 1);
        const x = cx - f * (WAKE.gap + len * (1 - t));
        const y = cy + WAKE.drop - WAKE.rise * (1 - t) * (1 - t);   // the tail lifts a little
        const half = w * 0.5 * Math.sqrt(t) + 0.5;
        // base = lower edge, tip = upper edge: the shader's hot core sits just above the middle.
        trails.pts[base + k * 4] = x; trails.pts[base + k * 4 + 1] = y + half;
        trails.pts[base + k * 4 + 2] = x; trails.pts[base + k * 4 + 3] = y - half;
      }
      trails.n[i] = n; trails.ramp[i] = rp;
      trails.life[i] = trails.ticks[i] = heavy ? WAKE.ticksHeavy : WAKE.ticks;
      light(cx - f * (WAKE.gap + len * 0.35), cy + WAKE.drop, 44, rp, 0.7, 5);
    },
    /** Ramp for flames; 0 means the palette's `flame`. Foundry Deck sets a blue-white ramp (G18). */
    flameRamp: 0,

    /**
     * Glitch afterimage (G5). Call every config.FX.glitchEveryTicks during a roll or dash strike
     * with the entity's bounding rect (top-left x, y, size). Leaves 6 to 10 green and red dashes
     * at hashed rows of that rect.
     */
    glitchTrail(entityId, x, y, w, h) {
      const n = FX.glitchDashesMin + ((r24() * R24 * (FX.glitchDashesMax - FX.glitchDashesMin + 1)) | 0);
      glitchPhase++;
      for (let k = 0; k < n; k++) {
        if (dashes.count >= C.dashes) return;
        const i = dashes.count++;
        const len = FX.glitchLenMin + Math.floor(r24() * R24 * (FX.glitchLenMax - FX.glitchLenMin + 1));
        dashes.len[i] = len;
        dashes.x[i] = Math.round(x + r24() * R24 * w - len * 0.5);
        dashes.y[i] = Math.round(y + r24() * R24 * (h - 1));
        dashes.ramp[i] = ((k + glitchPhase + entityId) & 1) ? R.neon_green : R.danger_red;
        dashes.life[i] = FX.glitchLife * (0.6 + 0.4 * (r24() * R24));
      }
    },

    /**
     * Beam (G5). width 1 = dim aim line for the wind-up; width 2 or more = the shot: bright
     * beam, impact star burst and sparks at (x1, y1), and lights along the line.
     */
    beam(x0, y0, x1, y1, ramp, width, ticks) {
      if (beams.count >= C.beams) return;
      const i = beams.count++;
      const rp = ramp || R.danger_red;
      beams.x0[i] = x0; beams.y0[i] = y0; beams.x1[i] = x1; beams.y1[i] = y1;
      beams.ramp[i] = rp; beams.width[i] = width; beams.life[i] = ticks; beams.ticks[i] = ticks;
      if (width >= FX.beamWidth) {
        addFlash(FLASH.GLOW, x1, y1, 12, rp, ticks + 3, 0);
        addFlash(FLASH.STAR, x1, y1, 9, rp, ticks + 2, 6);
        if (particles) particles.emit(EMITTER.HIT_SPARK, x1, y1, x0 - x1, y0 - y1, 5);
        light(x1, y1, 48, rp, 1.6, ticks + 2);
        light((x0 + x1) * 0.5, (y0 + y1) * 0.5, 64, rp, 0.8, ticks);
        light(x0, y0, 32, rp, 1.0, ticks);
      }
    },

    /** Dashed warning arc from angle a0 to a1 (radians, 0 = +x, clockwise on screen). */
    telegraphArc(x, y, radius, a0, a1, ticks) {
      if (telegraphs.count >= C.telegraphs) return;
      const i = telegraphs.count++;
      telegraphs.x[i] = x; telegraphs.y[i] = y; telegraphs.radius[i] = radius;
      telegraphs.a0[i] = a0; telegraphs.a1[i] = a1; telegraphs.life[i] = ticks; telegraphs.ticks[i] = ticks;
    },

    /** Hit flash for a rig: entityFlash(id) returns an emissive byte for rigDraw.submit while it lasts. */
    flashEntity(id, ticks) { entityFlash[id & 255] = ticks; },
    entityFlash(id) { return entityFlash[id & 255] > 0 ? 255 : 0; },

    /**
     * Rain for the current room (G5). amount 0..1. columnHeights has one entry per tile column:
     * the world y in px where rain stops in that column (the first surface under open sky), or 0
     * for a roofed column. null turns rain off. The array is read at draw time, not copied.
     */
    setRain(amount, columnHeights) {
      rain.amount = columnHeights ? (amount < 0 ? 0 : amount > 1 ? 1 : amount) : 0;
      rain.heights = columnHeights;
      rain.version = (rain.version + 1) | 0;
    },

    /** Once per tick, after the game logic of the tick. */
    update(dt) {
      const dtTicks = dt === undefined ? 1 : dt * TICK_RATE;
      age(trails, dtTicks, freeTrail);
      age(beams, dtTicks, freeBeam);
      age(floats, dtTicks, freeFloat);
      age(dashes, dtTicks, freeDash);
      age(flashes, dtTicks, freeFlash);
      age(telegraphs, dtTicks, freeTelegraph);
      for (let i = 0; i < 256; i++) if (entityFlash[i] > 0) entityFlash[i] -= dtTicks;
      if (flames.tick !== tick) { flames.count = 0; hf[4] = 0; }   // nobody called flame() this tick
      tick++;
    },

    /** Drop every live effect (room change). Rain is kept. */
    clear() {
      trails.count = beams.count = floats.count = dashes.count = flashes.count = telegraphs.count = flames.count = 0;
      entityFlash.fill(0);
      hf[4] = 0;
    },
  };
  // Layer the forward pass uses for text; exported on the object so the integrator can change it.
  vfx.textLayer = LAYER.DECOR_FRONT;
  return vfx;
}
