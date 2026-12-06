// Pooled event payloads, so the tick does not build a new object for each event.
// Each event type has a fixed record shape. An emit takes a record from the pool of its type,
// fills it and queues it on ctx.events. Two generations swap at each flush in stepSim: records of
// the generation being delivered are not reused until the flush after that, and events emitted by a
// listener during a flush go to the new generation.
// Listeners: a payload is valid during the call only. Copy the fields you want to keep.
// Source: Robert Nystrom, "Game Programming Patterns" (Object Pool, Event Queue).

// Number fields that can hold fractions start as fractions (0.5), so V8 gives the field a double
// representation at once and later stores write in place.
const MAKE = {
  attack: () => ({ unit: -1, target: -1 }),
  damaged: () => ({ source: -1, target: -1, amount: 0.5, type: 0, flags: 0, ability: -1 }),
  healed: () => ({ source: -1, target: -1, amount: 0.5, ability: -1 }),
  killed: () => ({ target: -1, source: -1, kind: 0, team: 0, deny: false }),
  revived: () => ({ target: -1 }),
  missed: () => ({ unit: -1, target: -1 }),
  projectile: () => ({ id: -1, kind: 0, owner: -1, x: 0.5, z: 0.5 }),
  projectileHit: () => ({ id: -1, target: -1, x: 0.5, z: 0.5 }),
  spawned: () => ({ id: -1, kind: '', team: 0 }),
  expired: () => ({ id: -1, kind: 0 }),
  stuck: () => ({ unit: -1, ticks: 0 }),
  castFailed: () => ({ unit: -1, slot: 0, reason: '' }),
  castStart: () => ({ unit: -1, slot: 0, ability: '', x: 0.5, z: 0.5, target: -1, ticks: 0 }),
  cast: () => ({ unit: -1, ability: '', slot: 0, x: 0.5, z: 0.5, target: -1, rank: 1 }),
  dash: () => ({ unit: -1 }),
  blink: () => ({ unit: -1, x: 0.5, z: 0.5 }),
  leap: () => ({ unit: -1, x: 0.5, z: 0.5, ticks: 0 }),
  zone: () => ({ id: -1, x: 0.5, z: 0.5, radius: 0.5, ticks: 0, blocks: false, ability: -1 }),
  light: () => ({ id: -1, x: 0.5, z: 0.5, radius: 0.5, color: '', ticks: 0, owner: -1 }),
  channelEnd: () => ({ unit: -1 }),
  land: () => ({ unit: -1 }),
};
const NAMES = Object.keys(MAKE);
const MAKERS = NAMES.map((n) => MAKE[n]);
const NT = NAMES.length;

// Event type ids, by name: EV.damaged and so on.
export const EV = Object.freeze(Object.fromEntries(NAMES.map((n, k) => [n, k])));
export const EV_NAMES = Object.freeze(NAMES.slice());

export function createEventPool() {
  const lists = [];
  for (let k = 0; k < 2 * NT; k++) lists.push([]);
  return { lists, used: new Int32Array(2 * NT), gen: 0 };
}

// A record for one event of type t (an EV id). Grows the pool on first use, then reuses.
export function takeEvent(pool, t) {
  const s = pool.gen * NT + t;
  const l = pool.lists[s];
  const k = pool.used[s]++;
  if (k === l.length) l.push(MAKERS[t]());
  return l[k];
}

// Call right before ctx.events.flush(): the other generation was delivered at the last flush.
export function swapEventPool(pool) {
  pool.gen ^= 1;
  const o = pool.gen * NT;
  for (let k = 0; k < NT; k++) pool.used[o + k] = 0;
}
