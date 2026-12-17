// Hit feel (package P3B, finding M-HITFEEL): damage numbers, a white hit flash, hit-stop and the
// facts for screen shake. View only: the sim never waits for any of it.
//
// createHitFeel(opts) -> hf
//   hf.resize(cap)                  per-unit arrays for view indices 0..cap-1
//   hf.feed(batch, ctx)             hits of one frame. batch: the mirror's drainHits() record
//                                   { n, kind, src, tgt, gen, amt, type, flags, ult, big, hero } (typed
//                                   arrays) or an array of { kind: 'hit'|'kill', src, tgt, amount, type,
//                                   flags, ult, big, hero }. ctx: { numbers (bool), self (view index of the
//                                   player's hero, -1 none), onScreen(i) -> bool, gen(i) -> generation }.
//   hf.flash(i)                     flash 0..1 for unit i in this frame (0: none)
//   hf.takeStopMs(i)                hit-stop asked for unit i, whole ms (then cleared)
//   hf.endFrame(dt, n)              after the draw: flash frames count down (when dt > 0), numbers age
//   hf.place(posOf)                 numbers follow their unit: posOf(i, gen, out) -> bool fills
//                                   out [x, y, z] (y: the top of the unit's bar)
//   hf.numbers                      NUM_MAX entries in the worldui shape { x, y, z, text, color, dx, dy, scale }:
//                                   the first stats.numbers are live, the rest blank (text '')
//   hf.stats                        { numbers, spawned, merged, dropped, flashes, stops, stopMs }
//   hf.setReducedMotion(on)         softer flash (BIBLE 15: "slower flashes")
//
// Rules (BIBLE 10: 3 x 5 font, pop up 6 px, white for physical, violet for magic):
//   - A hit on a visible unit flashes it white for FLASH.length frames (3), whatever the setting.
//   - Numbers: at most NUM_MAX (6) at a time. The player's own hits and hits on the player's hero come
//     first, then hits that involve a hero or are big, then the rest (only while fewer than 2 numbers
//     show and at most one every LOW_GAP s, so a creep wave does not fill the screen). A hit from the
//     same source on the same target within MERGE_S adds to the number that is already up.
//   - Big hits (>= mirror BIG_HIT of max HP), ultimate hits and kills stop the pose of the hitter and the
//     hit unit for STOP_S (ultimates and kills STOP_BIG). The animator pays the lost time back later.
// Sources: Masahiro Sakurai on hitstop ("Hitstop", Masahiro Sakurai on Creating Games, 2022), Jan
// Willem Nijman "The art of screenshake" (Vlambeer, 2013), Martin Jonasson and Petri Purho "Juice it or
// lose it" (2012). No allocation per frame: numbers come from a pool.
export const FLASH = [0.85, 0.55, 0.3];
export const FLASH_SOFT = [0.5, 0.35, 0.2];
export const STOP_S = 0.06, STOP_BIG = 0.08;
export const NUM_MAX = 6;
export const NUM_LIFE = 0.8, NUM_LIFE_BIG = 1.0;
export const POP_PX = 6, POP_S = 0.2;
export const MERGE_S = 0.3, LOW_GAP = 0.4;
export const COLORS = { steel: '#f2ead8', arcane: '#c08cff', true: '#ffd27a', self: '#ff6b5a', bounty: '#ffe467' };
const BOUNTY = 3;
const TYPE_COLOR = [COLORS.steel, COLORS.arcane, COLORS.true];
const DX = [0, -5, 5];

export function createHitFeel() {
  let cap = 0, flashN = new Uint8Array(0), stopReq = new Float64Array(0), soft = false;
  const pool = [];
  // (fractional fields start as fractions, so V8 keeps them as unboxed doubles in place)
  for (let k = 0; k < NUM_MAX; k++) pool.push({ x: 0.5, y: 0.5, z: 0.5, text: 0, color: COLORS.steel, dx: 0, dy: 0, scale: 1, live: false, idx: -1, gen: 0, src: -1, type: 0, age: 0.5, life: 0.5, prio: 0, lane: 0, amt: 0.5 });
  // numbers: always NUM_MAX entries, live ones first, then blanks (text '' draws nothing). A fixed
  // length, because `length = 0` then push() gave the array a new backing store every frame.
  const blank = { x: 0.5, y: 0.5, z: 0.5, text: '', color: COLORS.steel, dx: 0, dy: 0, scale: 1 };
  const numbers = new Array(NUM_MAX).fill(blank);
  const stats = { numbers: 0, spawned: 0, merged: 0, dropped: 0, flashes: 0, stops: 0, stopMs: 0 };
  let spawnN = 0;
  const T = new Float64Array(1); T[0] = 1e9; // seconds since the last low-priority number (a typed slot: a closure variable boxed each double)
  const P = new Float32Array(3);
  const scratch = { n: 1, kind: new Uint8Array(1), src: new Int32Array(1), tgt: new Int32Array(1), gen: new Uint32Array(1), amt: new Float64Array(1), type: new Uint8Array(1), flags: new Uint16Array(1), ult: new Uint8Array(1), big: new Uint8Array(1), hero: new Uint8Array(1) };

  function resize(n) {
    if (n <= cap) return;
    const f = new Uint8Array(n); f.set(flashN); flashN = f;
    const s = new Float64Array(n); s.set(stopReq); stopReq = s;
    cap = n;
  }
  function stop(i, sec) {
    if (i < 0 || i >= cap) return;
    if (stopReq[i] < sec) stopReq[i] = sec;
  }
  function liveCount() { let c = 0; for (let k = 0; k < NUM_MAX; k++) if (pool[k].live) c++; return c; }

  // amt is read from the batch here (a double passed to a call that is not inlined is boxed).
  function number(b, k, i, gen, src, type, prio, big, self) {
    const amt = b.amt[k];
    // merge: same source, same target, young
    for (let k = 0; k < NUM_MAX; k++) {
      const n = pool[k];
      if (type !== BOUNTY && n.live && n.idx === i && n.gen === gen && n.src === src && n.type === type && n.age < MERGE_S) {
        n.amt += amt; n.text = Math.round(n.amt) | 0; n.age = 0; if (prio > n.prio) n.prio = prio;
        if (big && n.scale !== 2) { n.scale = 2; n.life = NUM_LIFE_BIG; }
        stats.merged++;
        return;
      }
    }
    const live = liveCount();
    if (prio === 0 && (live >= 2 || T[0] < LOW_GAP)) { stats.dropped++; return; }
    let slot = null;
    for (let k = 0; k < NUM_MAX; k++) if (!pool[k].live) { slot = pool[k]; break; }
    if (!slot) {
      // full: replace the oldest number of a lower (or the same) priority
      for (let k = 0; k < NUM_MAX; k++) { const n = pool[k]; if (n.prio <= prio && (!slot || n.prio < slot.prio || (n.prio === slot.prio && n.age > slot.age))) slot = n; }
      if (!slot) { stats.dropped++; return; }
    }
    let lane = 0;
    for (let k = 0; k < NUM_MAX; k++) { const n = pool[k]; if (n !== slot && n.live && n.idx === i && n.gen === gen) lane++; }
    slot.live = true; slot.idx = i; slot.gen = gen; slot.src = src; slot.type = type; slot.amt = amt; slot.text = Math.max(1, Math.round(amt)) | 0;
    slot.age = 0; slot.prio = prio; slot.lane = lane % 3; slot.scale = big ? 2 : 1; slot.life = big ? NUM_LIFE_BIG : NUM_LIFE;
    if (type === BOUNTY) {
      slot.text = '+' + amt;
      slot.color = COLORS.bounty;
    } else slot.color = self ? COLORS.self : TYPE_COLOR[type] || COLORS.steel;
    slot.dx = DX[(spawnN++) % 3]; slot.dy = 4; slot.x = slot.y = slot.z = NaN;
    if (prio === 0) T[0] = 0;
    stats.spawned++;
  }

  // Hit k of a batch (fields read here, see number()).
  function one(b, k, ctx) {
    const kind = b.kind[k], src = b.src[k], tgt = b.tgt[k], gen = b.gen[k], type = b.type[k], ult = b.ult[k], big = b.big[k], hero = b.hero[k];
    if (tgt < 0 || tgt >= cap) return;
    const on = !ctx.onScreen || ctx.onScreen(tgt);
    if (kind === 2) { // kill: both poses stop a beat
      stop(tgt, STOP_BIG); stop(src, STOP_BIG);
      if (ctx.numbers && on && src >= 0 && src === ctx.self && b.amt[k] > 0)
        number(b, k, tgt, gen, src, BOUNTY, 3, true, false);
      return;
    }
    if (on) flashN[tgt] = (soft ? FLASH_SOFT : FLASH).length;
    if (ult) { stop(tgt, STOP_BIG); stop(src, STOP_BIG); }
    else if (big) { stop(tgt, STOP_S); stop(src, STOP_S); }
    if (!ctx.numbers || !on) return;
    const self = ctx.self ?? -1;
    const mine = self >= 0 && (src === self || tgt === self);
    const prio = mine ? 2 : (hero || big || ult) ? 1 : 0;
    number(b, k, tgt, gen, src, type > 2 ? 0 : type, prio, !!(big || ult), self >= 0 && tgt === self);
  }

  const hf = {
    numbers, stats, resize,
    setReducedMotion(on) { soft = !!on; },
    feed(b, ctx = {}) {
      if (!b) return;
      if (!Array.isArray(b)) { for (let k = 0; k < b.n; k++) one(b, k, ctx); return; }
      // an array of records: through a scratch batch
      const S = scratch;
      for (let k = 0; k < b.length; k++) {
        const e = b[k];
        S.kind[0] = e.kind === 'kill' || e.kind === 2 ? 2 : 1; S.src[0] = e.src ?? -1; S.tgt[0] = e.tgt;
        S.gen[0] = e.gen ?? (ctx.gen ? ctx.gen(e.tgt) : 0); S.amt[0] = S.kind[0] === 2 ? e.gold ?? 0 : e.amount ?? e.amt ?? 0; S.type[0] = e.type | 0;
        S.flags[0] = e.flags | 0; S.ult[0] = e.ult ? 1 : 0; S.big[0] = e.big ? 1 : 0; S.hero[0] = e.hero | 0;
        one(S, 0, ctx);
      }
    },
    flash(i) {
      const n = i >= 0 && i < cap ? flashN[i] : 0;
      if (!n) return 0;
      const T = soft ? FLASH_SOFT : FLASH;
      return T[T.length - n] ?? T[T.length - 1];
    },
    // Whole milliseconds (a small integer is not boxed on return).
    takeStopMs(i) {
      if (i < 0 || i >= cap) return 0;
      const ms = Math.round(stopReq[i] * 1000) | 0;
      if (ms) { stopReq[i] = 0; stats.stops++; stats.stopMs = ms; }
      return ms;
    },
    // Numbers follow their unit; a unit gone (or hidden) leaves its number where it was.
    place(posOf) {
      let c = 0;
      for (let k = 0; k < NUM_MAX; k++) {
        const n = pool[k];
        if (!n.live) continue;
        if (posOf(n.idx, n.gen, P)) { n.x = P[0]; n.y = P[1]; n.z = P[2]; }
        if (n.x !== n.x) { n.live = false; continue; } // never placed: its unit is not drawn
        const t = n.age / POP_S, e = t >= 1 ? 1 : 1 - (1 - t) * (1 - t);
        n.dy = (4 + n.lane * 6 + Math.round(e * POP_PX)) | 0;
        n.dx = DX[n.lane];
        numbers[c++] = n;
      }
      for (let k = c; k < NUM_MAX; k++) numbers[k] = blank;
      stats.numbers = c;
      return numbers;
    },
    // n: units in the view (flash counters of every index below n count down once a frame with time).
    endFrame(dt, n) {
      let fl = 0;
      if (dt > 0) {
        const m = n < cap ? n : cap;
        for (let i = 0; i < m; i++) if (flashN[i]) { flashN[i]--; }
        for (let k = 0; k < NUM_MAX; k++) { const p = pool[k]; if (p.live) { p.age += dt; if (p.age >= p.life) p.live = false; } }
        T[0] += dt;
      }
      for (let i = 0; i < cap && i < n; i++) if (flashN[i]) fl++;
      stats.flashes = fl;
    },
    // The setting went off: numbers that are up go at once.
    dropNumbers() { for (let k = 0; k < NUM_MAX; k++) pool[k].live = false; numbers.fill(blank); stats.numbers = 0; },
    clear() { flashN.fill(0); stopReq.fill(0); for (const p of pool) p.live = false; numbers.fill(blank); stats.numbers = 0; T[0] = 1e9; },
  };
  return hf;
}
