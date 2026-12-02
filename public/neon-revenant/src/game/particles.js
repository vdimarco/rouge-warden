// game/particles.js: pooled particles. Lane M. Spec: CONTRACTS section 3 "Lane M", SYNTHESIS G5.
//
// One structure-of-arrays pool (core/pool.js), dense rows 0 .. count - 1. Four kinds:
//   SPARK   1 px streak, gravity, bounces on tiles, cools from hot white to orange, then rests
//   EMBER   1 px dot that rises and wobbles (flame heads, torches, slag)
//   DEBRIS  2 px chunk, gravity, bounces, comes to rest and stays as a dim decal until its life ends
//   SMOKE   2 to 3 px dark puff that rises, slows and dithers out; not emissive
// Emitters are plain records in a table (EMITTER ids below). defineEmitter() replaces or adds one,
// so lane data can override the built-in set without touching this file.
//
// Deterministic: all randomness comes from one xorshift32 state seeded at creation (or from the
// stream passed in opts.stream). update() and emit() allocate nothing.

import { createSoA } from '../core/pool.js';
import { POOLS, TILE as TILE_PX } from '../config.js';
import { LAYER } from '../contracts.js';

export const PARTICLE = Object.freeze({ SPARK: 0, EMBER: 1, DEBRIS: 2, SMOKE: 3 });
/** Bits of the `flags` field. */
export const PFLAG = Object.freeze({ COLLIDE: 1, STREAK: 2, EMISSIVE: 4, RESTING: 8, WOBBLE: 16 });

/** Built-in emitter ids for particles.emit(). */
export const EMITTER = Object.freeze({
  HIT_SPARK: 0,        // saber or bullet hit: yellow-orange streaks in a cone
  SPARK_BURST: 1,      // explosion: sparks in every direction
  EMBER: 2,            // flame ember, rises
  DEBRIS_ORANGE: 3,    // hot scrap
  DEBRIS_GREEN: 4,     // the green debris of the reference's hit explosion
  SMOKE: 5,
  DUST: 6,             // landing and footsteps, low and short
  BLOOD_RED: 7,        // small red gibs / scrap
  CRYSTAL: 8,          // cyan pickup glints
  SPLASH: 9,           // water or coolant drops
});

/** Ramp names this module needs, with the scaffold.json ids as a fallback. */
const RAMP_FALLBACK = { flame: 13, neon_cyan: 14, neon_green: 15, danger_red: 18, steel: 1, concrete: 3, rust: 2, glass: 11 };

const D = (kind, ramp, o) => Object.assign({
  kind, ramp, lv0: 7, lv1: 3, speedMin: 60, speedMax: 180, spread: Math.PI, lifeMin: 0.25, lifeMax: 0.6,
  gravity: 520, drag: 0.6, bounce: 0.35, size: 1, flags: 0, layer: LAYER.PICKUP, restLife: 0,
}, o);
const C = PFLAG.COLLIDE, S = PFLAG.STREAK, E = PFLAG.EMISSIVE, W = PFLAG.WOBBLE;

function builtinEmitters() {
  const t = [];
  t[EMITTER.HIT_SPARK] = D(PARTICLE.SPARK, 'flame', { speedMin: 90, speedMax: 300, spread: 0.75, lifeMin: 0.18, lifeMax: 0.5, gravity: 620, drag: 1.4, flags: C | S | E });
  t[EMITTER.SPARK_BURST] = D(PARTICLE.SPARK, 'flame', { speedMin: 70, speedMax: 340, spread: Math.PI, lifeMin: 0.3, lifeMax: 0.8, gravity: 560, drag: 1.1, flags: C | S | E });
  t[EMITTER.EMBER] = D(PARTICLE.EMBER, 'flame', { lv0: 5, lv1: 2, speedMin: 8, speedMax: 26, spread: 0.6, lifeMin: 0.5, lifeMax: 1.1, gravity: -38, drag: 0.9, bounce: 0, flags: E | W, layer: LAYER.PICKUP });
  t[EMITTER.DEBRIS_ORANGE] = D(PARTICLE.DEBRIS, 'flame', { lv0: 5, lv1: 2, speedMin: 60, speedMax: 210, spread: 1.3, lifeMin: 0.9, lifeMax: 1.6, gravity: 640, drag: 0.4, bounce: 0.4, size: 2, flags: C | E, restLife: 1.2 });
  t[EMITTER.DEBRIS_GREEN] = D(PARTICLE.DEBRIS, 'neon_green', { lv0: 6, lv1: 3, speedMin: 60, speedMax: 220, spread: 1.4, lifeMin: 0.9, lifeMax: 1.6, gravity: 640, drag: 0.4, bounce: 0.45, size: 2, flags: C | E, restLife: 1.2 });
  t[EMITTER.SMOKE] = D(PARTICLE.SMOKE, 'steel', { lv0: 4, lv1: 2, speedMin: 6, speedMax: 24, spread: 0.9, lifeMin: 0.6, lifeMax: 1.3, gravity: -22, drag: 1.6, bounce: 0, size: 3, flags: W, layer: LAYER.PICKUP });
  t[EMITTER.DUST] = D(PARTICLE.SMOKE, 'concrete', { lv0: 5, lv1: 3, speedMin: 10, speedMax: 40, spread: 0.5, lifeMin: 0.2, lifeMax: 0.45, gravity: -8, drag: 3.5, bounce: 0, size: 2, flags: 0, layer: LAYER.PICKUP });
  t[EMITTER.BLOOD_RED] = D(PARTICLE.DEBRIS, 'danger_red', { lv0: 5, lv1: 2, speedMin: 50, speedMax: 170, spread: 1.0, lifeMin: 0.8, lifeMax: 1.4, gravity: 640, drag: 0.5, bounce: 0.2, size: 1, flags: C, restLife: 2.0 });
  t[EMITTER.CRYSTAL] = D(PARTICLE.EMBER, 'neon_cyan', { lv0: 7, lv1: 4, speedMin: 10, speedMax: 50, spread: Math.PI, lifeMin: 0.25, lifeMax: 0.6, gravity: -20, drag: 2.0, bounce: 0, flags: E });
  t[EMITTER.SPLASH] = D(PARTICLE.SPARK, 'glass', { lv0: 6, lv1: 4, speedMin: 30, speedMax: 110, spread: 0.7, lifeMin: 0.15, lifeMax: 0.4, gravity: 600, drag: 0.5, bounce: 0, flags: C });
  return t;
}

const R24 = 1 / 16777216;

/**
 * @param {number} [capacity] default config.POOLS.particles (4096)
 * @param {{rampId?: (name:string) => number, seed?: number, stream?: {u32: () => number}}} [opts]
 *        rampId: palette.rampId. seed: start of the private xorshift state. stream: a core/rng.js
 *        stream (the 'fx' stream); when given, it is used instead of the private state.
 * @returns {Particles}
 */
export function createParticles(capacity = POOLS.particles, opts) {
  const o = opts || {};
  const soa = createSoA(capacity, {
    x: 'f32', y: 'f32', vx: 'f32', vy: 'f32',
    life: 'f32', maxLife: 'f32', grav: 'f32', drag: 'f32', bounce: 'f32', restLife: 'f32',
    kind: 'u8', ramp: 'u8', lv0: 'u8', lv1: 'u8', flags: 'u8', size: 'u8', layer: 'u8', seed: 'u8',
  });
  const stream = o.stream || null;
  // The state lives in a typed array: a closure variable holding values above 2^31 would box a
  // new heap number on every draw.
  const rs = new Uint32Array(1);
  rs[0] = ((o.seed === undefined ? 0x9e3779b9 : o.seed) >>> 0) || 1;
  // Returns a 24 bit integer (a small integer, never a heap number); callers scale by R24 at
  // the use site. A function that returns a double and is not inlined allocates per call
  // (round-2 code finding 2).
  function r24() {
    if (stream) return stream.u32() >>> 8;
    rs[0] ^= rs[0] << 13; rs[0] ^= rs[0] >>> 17; rs[0] ^= rs[0] << 5;
    return rs[0] >>> 8;
  }
  const rampOf = (name) => {
    if (typeof name === 'number') return name;
    let id = -1;
    if (o.rampId) { try { id = o.rampId(name); } catch { id = -1; } }
    return id >= 0 ? id : (RAMP_FALLBACK[name] === undefined ? 1 : RAMP_FALLBACK[name]);
  };
  /** Resolved emitter records (ramp is a number). */
  const emitters = [];
  function defineEmitter(id, def) {
    const d = D(def.kind === undefined ? PARTICLE.SPARK : def.kind, def.ramp === undefined ? 'flame' : def.ramp, def);
    d.ramp = rampOf(d.ramp);
    emitters[id] = d;
    return id;
  }
  const builtin = builtinEmitters();
  for (let i = 0; i < builtin.length; i++) defineEmitter(i, builtin[i]);

  const particles = {
    soa,
    capacity,
    emitters,
    /** Particles refused because the pool was full, since creation. */
    get dropped() { return soa.dropped; },

    defineEmitter,

    /**
     * Spawn `count` particles from an emitter. (dirX, dirY) is the centre of the cone (y down);
     * a zero direction means straight up. Speed, angle, life are drawn from the emitter's ranges.
     */
    emit(emitterId, x, y, dirX, dirY, count) {
      const e = emitters[emitterId];
      if (!e) return;
      const base = dirX === 0 && dirY === 0 ? -Math.PI / 2 : Math.atan2(dirY, dirX);
      for (let n = 0; n < count; n++) {
        const i = soa.alloc();
        if (i < 0) return;
        const a = base + (r24() * R24 * 2 - 1) * e.spread;
        // Squaring the roll puts most sparks near the low speed and a few far out, which reads
        // as a burst with long streaks rather than an even ring.
        const r = r24() * R24;
        const sp = e.speedMin + (e.speedMax - e.speedMin) * r * r;
        soa.x[i] = x; soa.y[i] = y;
        soa.vx[i] = Math.cos(a) * sp; soa.vy[i] = Math.sin(a) * sp;
        const life = e.lifeMin + (e.lifeMax - e.lifeMin) * (r24() * R24);
        soa.life[i] = life; soa.maxLife[i] = life;
        soa.grav[i] = e.gravity; soa.drag[i] = e.drag; soa.bounce[i] = e.bounce; soa.restLife[i] = e.restLife;
        soa.kind[i] = e.kind; soa.ramp[i] = e.ramp; soa.lv0[i] = e.lv0; soa.lv1[i] = e.lv1;
        soa.flags[i] = e.flags; soa.size[i] = e.size; soa.layer[i] = e.layer;
        soa.seed[i] = r24() & 255;
      }
    },

    /**
     * Advance every particle by dt seconds. `tiles` (physics/tiles.js) may be null: nothing collides.
     * Colliding particles bounce off solid cells and land on one-way tops; a slow landing puts
     * the particle to rest (PFLAG.RESTING) where it stays as a decal for its restLife.
     */
    update(dt, tiles) {
      if (dt <= 0) return;
      const x = soa.x, y = soa.y, vx = soa.vx, vy = soa.vy, life = soa.life, flags = soa.flags;
      for (let i = soa.count - 1; i >= 0; i--) {
        const l = life[i] - dt;
        if (l <= 0) { soa.free(i); continue; }
        life[i] = l;
        const f = flags[i];
        if (f & PFLAG.RESTING) continue;
        let vxi = vx[i], vyi = vy[i] + soa.grav[i] * dt;
        const k = 1 - soa.drag[i] * dt;
        vxi *= k > 0 ? k : 0;
        if (soa.grav[i] < 0) vyi *= k > 0 ? k : 0;         // rising things (embers, smoke) slow on both axes
        if (f & PFLAG.WOBBLE) vxi += (r24() * R24 - 0.5) * 90 * dt;
        let nx = x[i] + vxi * dt, ny = y[i] + vyi * dt;
        if ((f & PFLAG.COLLIDE) && tiles) {
          if (tiles.solidAt(nx, y[i])) { vxi = -vxi * soa.bounce[i]; nx = x[i]; }
          let hit = tiles.solidAt(nx, ny);
          if (!hit && vyi > 0) {
            // One-way top: only when the particle crosses the top edge of the cell this tick.
            const ty = Math.floor(ny / TILE_PX);
            if (y[i] < ty * TILE_PX && tiles.onewayCell(Math.floor(nx / TILE_PX), ty)) hit = true;
          }
          if (hit) {
            if (vyi > 0) {
              const top = Math.floor(ny / TILE_PX) * TILE_PX;
              ny = top - 0.5;
              vyi = -vyi * soa.bounce[i];
              vxi *= 0.6;
              if (vyi > -28) {
                vxi = 0; vyi = 0;
                flags[i] = f | PFLAG.RESTING;
                const rest = soa.restLife[i];
                life[i] = rest > 0 ? rest : (l < 0.12 ? l : 0.12);
                soa.maxLife[i] = life[i];
              }
            } else { vyi = -vyi * soa.bounce[i]; ny = y[i]; }
          }
        }
        x[i] = nx; y[i] = ny; vx[i] = vxi; vy[i] = vyi;
      }
    },

    /** Remove everything (room change). */
    clear() { soa.clear(); },
  };
  return particles;
}
