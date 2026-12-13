// The fountain of health, made obvious (playtest 2026-12-13: "Make the fountain of health more obvious").
// View only; the rules heal as before (rules/index.js stepFountains: ECONOMY.fountain.healPct of max HP and
// mana a second for the fountain's team inside healRadius tiles).
//
// Each frame, for both fountains:
//   pool     a soft glowing pool on the ground at exactly the healing radius, in the team's colours: a dithered
//            fill and an inner rim in the light end of the team ramp (POOL_COLORS), the edge ring in the team colour
//            on an ink ring, and a soft light that breathes slowly
//   ripples  two rings that run out from the basin to the edge and fade (the water moves)
//   jet      water drops thrown up out of the basin and falling back (particles)
// For each living hero of the fountain's team inside the radius with HP to gain (the heal cue):
//   motes    green motes rising off the hero
//   plus     green '+' glyphs (worldui 3x5 font) floating up beside the hero
//   number   for the player's hero, the HP it got back, '+N' in green, once a second
//   sound    for the player's hero, a soft chime when the healing starts and every CHIME_S while it goes on
//
// createFountainCue({ heightAt, particles, healRadius }) -> cue
//   cue.update(dt, mirror, fountains, viewerTeam, self, sink, o) -> cue.state
//     mirror: the view world (f.x, f.z, f.hp, f.hpMax, f.team, f.alive, f.kind, f.dying, count)
//     fountains: [[x, z] team 0, [x, z] team 1]; self: the player's hero index in the mirror (-1: none)
//     sink: { lights, decals } (pushed into); o: { reducedMotion }
//   cue.numbers: MORE_MAX entries in the worldui number shape (text '' is blank), to draw with the hit numbers
//   cue.state: { healing (the player's hero heals now), healed (HP it got back since it came in), heroes (healing
//     heroes this frame), chimes (count), pools (pools drawn) }
//   cue.onChime(fn): fn() when the chime should play
// Nothing is allocated per frame after the first (records, rings and numbers are reused).
import { hex } from '../../engine/core/index.js';

export const FOUNTAIN_COLORS = Object.freeze(['#e8a15a', '#5ff2e0']); // FACTIONS colours, by team
// The pool's fill and inner rim: the light end of each team's ramp, so the pool reads on its own base's ground
// (Emberhold's clay is the same orange as its team colour).
export const POOL_COLORS = Object.freeze(['#ffd27a', '#c8fff4']);
export const HEAL_GREEN = '#5fd85f'; // BIBLE 10 ally green (worldui C.ally)
export const MORE_MAX = 16;
export const CHIME_S = 3;
const PLUS_EVERY = 0.35, PLUS_LIFE = 1.0, PLUS_RISE = 9, PLUS_SIDE = 21; // s, s, base px, base px off the hero's middle
const NUM_EVERY = 1.0, NUM_LIFE = 0.9;
const RIPPLE_S = 2.4;
const MOTE = { size: [1, 1], life: 0.9, speed: 0.5, gravity: -1.6, drag: 1.2, colors: ['#e8ffd8', '#9cf08a', '#5fd85f', '#2f8a48'], blend: 'add' };
// the jet: drops thrown up out of the basin's middle that fall back into it
const SPRAY = { size: [1, 2], life: 0.75, speed: 3.4, gravity: 8, drag: 0.3, colors: ['#e8fbff', '#c8fff4', '#a8e0e8', '#5fa8c0'], blend: 'add' };
const JET_RATE = 26; // drops a second
const INK = hex('#0b0e24');
const UP = [0, 1, 0];

export function createFountainCue({ heightAt = () => 0, particles = null, healRadius = 6 } = {}) {
  const R = healRadius;
  const C = FOUNTAIN_COLORS.map(hex), PC = POOL_COLORS.map(hex);
  const marks = [0, 1].map((q) => ({
    fill: { shape: 'circle', x: 0, y: 0, z: 0, r: R, color: PC[q], alpha: 0.8 },
    ink: { shape: 'ring', x: 0, y: 0, z: 0, r: R + 0.14, color: INK, alpha: 0.9 },
    edge: { shape: 'ring', x: 0, y: 0, z: 0, r: R, color: C[q], alpha: 1 },
    rim: { shape: 'ring', x: 0, y: 0, z: 0, r: R - 0.1, color: PC[q], alpha: 1 },
    rip: [0, 1].map(() => ({ shape: 'ring', x: 0, y: 0, z: 0, r: 1, color: PC[q], alpha: 1 })),
    light: { x: 0, y: 0, z: 0, color: C[q], intensity: 0.5, radius: R + 1, steps: 3, flicker: 0, pulse: 0, torch: false, seed: 970 + q },
  }));
  const blank = { x: 0.5, y: 0.5, z: 0.5, text: '', color: HEAL_GREEN, dx: 0, dy: 0, scale: 1 };
  // live records: { x, y, z, text, color, dx, dy, scale, age, life, idx, ox, rise }
  const pool = [];
  for (let k = 0; k < MORE_MAX; k++) pool.push({ x: 0.5, y: 0.5, z: 0.5, text: '', color: HEAL_GREEN, dx: 0, dy: 0, scale: 1, age: 0.5, life: 0.5, idx: -1, ox: 0, rise: 0, live: false });
  const numbers = new Array(MORE_MAX).fill(blank);
  const J = new Float64Array(2); // jet drops owed, by fountain
  const T = new Float64Array(8); // 0 time, 1 plus timer, 2 number timer, 3 chime timer, 4 healed, 5 hp last, 6 healed shown
  const state = { healing: false, healed: 0, heroes: 0, chimes: 0, pools: 0, plus: 0 };
  const AT = [0, 0, 0];
  let chime = null, seed = 1, side = 1;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const texts = new Map();
  const plusText = (n) => { let t = texts.get(n); if (!t) { t = '+' + n; if (texts.size < 2000) texts.set(n, t); } return t; };

  function spawn(i, text, scale, life, ox, rise) {
    let s = null;
    for (let k = 0; k < MORE_MAX; k++) if (!pool[k].live) { s = pool[k]; break; }
    if (!s) { for (let k = 0; k < MORE_MAX; k++) if (!s || pool[k].age / pool[k].life > s.age / s.life) s = pool[k]; }
    s.live = true; s.idx = i; s.text = text; s.scale = scale; s.age = 0; s.life = life; s.ox = ox; s.rise = rise; s.color = HEAL_GREEN;
    return s;
  }

  const cue = {
    numbers, state,
    onChime(fn) { chime = fn; },
    clear() { for (const p of pool) p.live = false; numbers.fill(blank); state.healing = false; T.fill(0); },
    update(dt, mirror, fountains, viewerTeam, self, sink, o) {
      T[0] += dt;
      const t = T[0];
      state.pools = 0; state.heroes = 0;
      if (!fountains || !sink) return state;
      const rm = !!(o && o.reducedMotion);
      // the pools, the ripples, the spray
      for (let q = 0; q < 2; q++) {
        const F = fountains[q];
        if (!F) continue;
        const m = marks[q], x = F[0], z = F[1], y = heightAt(x, z);
        m.fill.x = m.ink.x = m.edge.x = m.rim.x = x; m.fill.z = m.ink.z = m.edge.z = m.rim.z = z; m.fill.y = m.ink.y = m.edge.y = m.rim.y = y;
        sink.decals.push(m.fill, m.ink, m.edge, m.rim);
        for (let k = 0; k < 2; k++) {
          const rp = m.rip[k], ph = rm ? 0.5 : ((t / RIPPLE_S) + k * 0.5) % 1;
          rp.x = x; rp.z = z; rp.y = y; rp.r = 2.6 + (R - 2.9) * ph; rp.alpha = rm ? 0.55 : 0.9 * (1 - ph);
          sink.decals.push(rp);
        }
        const L = m.light;
        L.x = x; L.z = z; L.y = y + 2.5; L.intensity = 0.5 + (rm ? 0 : 0.1 * Math.sin(t * 1.7 + q));
        sink.lights.push(L);
        if (particles && dt > 0 && !rm) {
          J[q] += dt * JET_RATE;
          const n = Math.min(4, Math.floor(J[q]));
          if (n > 0) { J[q] -= n; AT[0] = x + (rnd() - 0.5) * 0.3; AT[1] = y + 1.0; AT[2] = z + (rnd() - 0.5) * 0.3; particles.emit(SPRAY, n, AT, UP); }
        }
        state.pools++;
      }
      // the heal cue on heroes in their own pool
      let selfHeal = false;
      if (mirror) {
        const f = mirror.f, n = mirror.count;
        for (let i = 0; i < n; i++) {
          if (!f.alive[i] || f.kind[i] !== 'hero' || (f.dying && f.dying[i])) continue;
          const q = f.team[i];
          if (q > 1) continue;
          const F = fountains[q];
          if (!F) continue;
          const dx = f.x[i] - F[0], dz = f.z[i] - F[1];
          if (dx * dx + dz * dz > R * R) continue;
          if (!(f.hp[i] < f.hpMax[i] - 0.5)) continue;
          state.heroes++;
          if (i === self) selfHeal = true;
          if (particles && dt > 0 && rnd() < dt * (rm ? 4 : 10)) {
            AT[0] = f.x[i] + (rnd() - 0.5) * 0.9; AT[1] = heightAt(f.x[i], f.z[i]) + 0.4 + rnd() * 1.2; AT[2] = f.z[i] + (rnd() - 0.5) * 0.9;
            particles.emit(MOTE, 1, AT, UP);
          }
        }
        // '+' glyphs: one every PLUS_EVERY s, on the healing heroes in turn (the player's hero first)
        T[1] += dt;
        if (state.heroes && T[1] >= PLUS_EVERY) {
          T[1] = 0;
          let pick = selfHeal ? self : -1;
          if (pick < 0 || rnd() < 0.5) {
            let k = Math.floor(rnd() * state.heroes);
            for (let i = 0; i < n; i++) {
              if (!f.alive[i] || f.kind[i] !== 'hero' || f.team[i] > 1) continue;
              const F = fountains[f.team[i]];
              if (!F) continue;
              const dx = f.x[i] - F[0], dz = f.z[i] - F[1];
              if (dx * dx + dz * dz > R * R || !(f.hp[i] < f.hpMax[i] - 0.5)) continue;
              if (k-- === 0) { pick = i; break; }
            }
          }
          if (pick >= 0) { side = -side; spawn(pick, '+', 2, PLUS_LIFE, side * (PLUS_SIDE + Math.floor(rnd() * 5)), PLUS_RISE); state.plus++; }
        }
        // the player's hero: HP got back, shown once a second; a chime on the way in and every CHIME_S
        if (self >= 0 && self < n && f.alive[self]) {
          const hp = f.hp[self];
          if (selfHeal && !state.healing) { T[4] = 0; T[6] = 0; T[2] = NUM_EVERY * 0.5; T[3] = CHIME_S; T[5] = hp; }
          if (selfHeal) {
            if (hp > T[5]) T[4] += hp - T[5];
            T[2] += dt; T[3] += dt;
            if (T[2] >= NUM_EVERY && T[4] - T[6] >= 1) { const gain = Math.round(T[4] - T[6]); T[6] += gain; T[2] = 0; spawn(self, plusText(gain), 1, NUM_LIFE, 0, 10); }
            if (T[3] >= CHIME_S) { T[3] = 0; state.chimes++; if (chime) chime(); }
          }
          T[5] = hp;
        }
      }
      state.healing = selfHeal;
      state.healed = T[4];
      // place the live records over their heroes, rising as they age
      let c = 0;
      const f = mirror ? mirror.f : null;
      for (let k = 0; k < MORE_MAX; k++) {
        const s = pool[k];
        if (!s.live) continue;
        s.age += dt;
        if (s.age >= s.life || !f || s.idx < 0 || !f.alive[s.idx]) { s.live = false; continue; }
        const i = s.idx;
        // '+' glyphs beside the body (under the name plate), the number over the bar
        s.x = f.x[i]; s.z = f.z[i]; s.y = heightAt(s.x, s.z) + (s.scale === 2 ? 0.7 : 2.6);
        const a = s.age / s.life;
        s.dx = s.ox; s.dy = Math.round(a * s.rise);
        numbers[c++] = s;
      }
      for (let k = c; k < MORE_MAX; k++) numbers[k] = blank;
      state.live = c;
      return state;
    },
  };
  return cue;
}
