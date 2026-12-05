// core/events.js: the event bus. Lane B.
// Events are queued by emit() and read later in the tick. Payloads are four numbers
// (docs/CONTRACTS.md 2.7). Storage is one Float64Array per type, so nothing is truncated
// and nothing allocates.
//
// Two ways to read:
//   drain(type, fn)  calls fn(a, b, c, d) for each queued event of that type, oldest first,
//                    and removes them. One consumer per type.
//   each(type, fn)   the same without removing. Use it when several systems read one type
//                    (feel, audio and HUD all read HIT); then the tick owner calls clear()
//                    once at the end of the tick.
// Events emitted from inside a drain or each callback are kept for the next read.

import { EVENT_COUNT } from '../contracts.js';

/**
 * @param {number} [typeCount]   number of type ids; valid types are 0 .. typeCount - 1
 * @param {number} [capacity]    queued events per type before drops
 */
export function createBus(typeCount = EVENT_COUNT + 31, capacity = 256) {
  /** @type {Float64Array[]} */
  const data = [];
  const counts = new Int32Array(typeCount);
  for (let t = 0; t < typeCount; t++) data.push(new Float64Array(capacity * 4));

  const bus = {
    typeCount, capacity,
    /** Events lost because a type's queue was full or the type id was out of range. */
    dropped: 0,

    emit(type, a, b, c, d) {
      if (type < 0 || type >= typeCount) { bus.dropped++; return; }
      const n = counts[type];
      if (n >= capacity) { bus.dropped++; return; }
      const q = data[type];
      const o = n * 4;
      q[o] = a; q[o + 1] = b; q[o + 2] = c; q[o + 3] = d;
      counts[type] = n + 1;
    },

    drain(type, fn) {
      if (type < 0 || type >= typeCount) return;
      const n = counts[type];
      if (n === 0) return;
      const q = data[type];
      for (let i = 0; i < n; i++) {
        const o = i * 4;
        fn(q[o], q[o + 1], q[o + 2], q[o + 3]);
      }
      // Keep what the callbacks emitted during the loop.
      const rest = counts[type] - n;
      if (rest > 0) q.copyWithin(0, n * 4, (n + rest) * 4);
      counts[type] = rest;
    },

    each(type, fn) {
      if (type < 0 || type >= typeCount) return;
      const n = counts[type];
      const q = data[type];
      for (let i = 0; i < n; i++) {
        const o = i * 4;
        fn(q[o], q[o + 1], q[o + 2], q[o + 3]);
      }
    },

    /** Queued events of one type. */
    count(type) { return type >= 0 && type < typeCount ? counts[type] : 0; },

    /** Remove queued events: one type, or all types when called with no argument. */
    clear(type) {
      if (type === undefined) counts.fill(0);
      else if (type >= 0 && type < typeCount) counts[type] = 0;
    },
  };
  return bus;
}
