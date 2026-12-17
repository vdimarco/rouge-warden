// Replays: a match is the seed plus the command log [tick, player, order].
// Playing the log into a fresh context with the same seed gives the same stateHash.
// Source: Terrano and Bettner, "1500 Archers on a 28.8" (GDC 2001).
//
// const r = createReplay(seed);          r.record(tick, player, order) while playing.
// const p = createReplay(seed, r.log);   p.play(tick, fn) each tick calls fn(order, player)
//                                        for that tick's commands, in recorded order.

export function createReplay(seed = 0, log = []) {
  let cursor = null;
  const r = {
    seed, log, keep: true,
    record(tick, player, order) {
      if (r.keep) r.log.push([tick, player, { ...order }]);
    },
    // Plays the log in tick order; ticks must not go back.
    play(tick, fn) {
      if (!cursor) cursor = playReplay(r.log);
      cursor.each(tick, fn);
    },
    get done() { return cursor ? cursor.done : r.log.length === 0; },
  };
  return r;
}

// A cursor over a log in tick order: each(tick, fn) calls fn(order, player) for that tick's commands.
export function playReplay(log) {
  let k = 0;
  return {
    each(tick, fn) {
      while (k < log.length && log[k][0] < tick) k++;
      while (k < log.length && log[k][0] === tick) { fn(log[k][2], log[k][1]); k++; }
    },
    get done() { return k >= log.length; },
  };
}
