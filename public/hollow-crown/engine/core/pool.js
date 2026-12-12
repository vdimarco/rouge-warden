// Object pool: get() reuses a released object or makes a new one.
export function createPool(n, make) {
  const free = [];
  for (let i = 0; i < n; i++) free.push(make());
  const pool = {
    live: 0,
    get() { pool.live++; return free.length > 0 ? free.pop() : make(); },
    release(o) { pool.live--; free.push(o); },
  };
  return pool;
}

// Return a typed array of the same kind with length at least n, keeping the old values.
export function growTyped(arr, n) {
  if (arr.length >= n) return arr;
  let len = Math.max(arr.length, 16);
  while (len < n) len *= 2;
  const out = new arr.constructor(len);
  out.set(arr);
  return out;
}
