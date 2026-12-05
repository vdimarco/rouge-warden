// core/pool.js: fixed-capacity pools over typed arrays. Lane B.
// Nothing here allocates after creation.

const TYPES = {
  f32: Float32Array, f64: Float64Array,
  u8: Uint8Array, u16: Uint16Array, u32: Uint32Array,
  i8: Int8Array, i16: Int16Array, i32: Int32Array,
};

const RESERVED = new Set(['count', 'capacity', 'fields', 'alloc', 'free', 'clear', 'copy', 'dropped']);

/**
 * Structure-of-arrays pool. Each field is a typed array of length `capacity`, available
 * as a property under its own name: `p.x[i]`, `p.life[i]`.
 * Live rows are always 0 .. count - 1 (dense), so update loops are `for (i = 0; i < p.count; i++)`.
 *
 *   alloc()  -> index of a zeroed row, or -1 when full (`dropped` counts those)
 *   free(i)  -> swap-remove: the last live row is copied into i. Returns the index that row
 *               had before the move (old count - 1), or -1 when i was itself the last row
 *               or was not live. To free while iterating, walk backward, or do not advance
 *               i after a free.
 *
 * Because rows move, an index is not a stable id. Store your own id field when something
 * outside the pool refers to a row.
 *
 * @param {number} capacity
 * @param {{[name:string]: 'f32'|'f64'|'u8'|'u16'|'u32'|'i8'|'i16'|'i32'}} fields
 */
export function createSoA(capacity, fields) {
  const names = Object.keys(fields);
  /** @type {any[]} */
  const arrays = [];
  /** @type {any} */
  const soa = { count: 0, capacity, fields: names, dropped: 0 };

  for (let f = 0; f < names.length; f++) {
    const name = names[f];
    const Ctor = TYPES[fields[name]];
    if (!Ctor) throw new Error(`createSoA: field "${name}" has unknown type "${fields[name]}"`);
    if (RESERVED.has(name)) throw new Error(`createSoA: field name "${name}" is reserved`);
    const arr = new Ctor(capacity);
    arrays.push(arr);
    soa[name] = arr;
  }
  const n = arrays.length;

  soa.alloc = function alloc() {
    const i = soa.count;
    if (i >= capacity) { soa.dropped++; return -1; }
    for (let f = 0; f < n; f++) arrays[f][i] = 0;
    soa.count = i + 1;
    return i;
  };

  soa.free = function free(i) {
    const last = soa.count - 1;
    if (i < 0 || i > last) return -1;
    soa.count = last;
    if (i === last) return -1;
    for (let f = 0; f < n; f++) { const a = arrays[f]; a[i] = a[last]; }
    return last;
  };

  /** Copy row `from` over row `to` (both must be live; not checked). */
  soa.copy = function copy(from, to) {
    for (let f = 0; f < n; f++) { const a = arrays[f]; a[to] = a[from]; }
  };

  soa.clear = function clear() { soa.count = 0; };

  return soa;
}

/**
 * Fixed-size FIFO of integer records (Int32Array, `stride` ints per record).
 * No allocation: push() and shift() return an offset into `ring.data`.
 *
 *   const o = ring.push();  if (o >= 0) { ring.data[o] = a; ring.data[o + 1] = b; }
 *   for (let o = ring.shift(); o >= 0; o = ring.shift()) use(ring.data[o], ring.data[o + 1]);
 *
 * push() returns -1 when full and counts the drop. The offset from shift() stays valid
 * until `capacity` more pushes have happened.
 *
 * @param {number} capacity   records
 * @param {number} stride     ints per record
 */
export function createRing(capacity, stride) {
  const data = new Int32Array(capacity * stride);
  const ring = {
    data, capacity, stride,
    count: 0,
    dropped: 0,
    head: 0,   // index of the oldest record

    /** Reserve the next record. Returns its offset in `data`, or -1 when full. */
    push() {
      if (ring.count >= capacity) { ring.dropped++; return -1; }
      let i = ring.head + ring.count;
      if (i >= capacity) i -= capacity;
      ring.count++;
      return i * stride;
    },

    /** push() plus up to four values. Returns false when full. */
    push4(a, b, c, d) {
      const o = ring.push();
      if (o < 0) return false;
      data[o] = a;
      if (stride > 1) data[o + 1] = b;
      if (stride > 2) data[o + 2] = c;
      if (stride > 3) data[o + 3] = d;
      return true;
    },

    /** Remove the oldest record. Returns its offset in `data`, or -1 when empty. */
    shift() {
      if (ring.count === 0) return -1;
      const o = ring.head * stride;
      ring.head = ring.head + 1 === capacity ? 0 : ring.head + 1;
      ring.count--;
      return o;
    },

    /** Offset of the k-th oldest record (0 = oldest) without removing it, or -1. */
    peek(k) {
      if (k < 0 || k >= ring.count) return -1;
      let i = ring.head + k;
      if (i >= capacity) i -= capacity;
      return i * stride;
    },

    clear() { ring.count = 0; ring.head = 0; },
  };
  return ring;
}
