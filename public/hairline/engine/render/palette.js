// Palette ramps. Pure code: runs in node.
// A ramp row has 8 steps. A step is one palette colour. No blending: colours are only picked.

import { paletteFor, hexToRgb } from '../core/config.js';

export const STEPS = 8;
export const ROWS = 128;   // rows are stored in 8 bits of the G-buffer, so 256 is the hard limit

const norm = (h) => String(h).toLowerCase();

// Default named ramps. Each is a list of hex, dark to light. Only used if the colour is in the palette.
const NAMED = {
  shell: ['#1a1220', '#6e5f52', '#c9b79a', '#f2e6d0'],
  visor: ['#1a1220', '#3fe0ff', '#5ff3ff', '#e8ffff'],
  antenna: ['#6e5f52', '#ffb23d', '#fff3c8'],
  copper: ['#3a1d10', '#6b3216', '#a2501f', '#d9772c', '#f2a24a', '#ffd08a'],
  cyan: ['#0b5a73', '#1596b8', '#3fe0ff', '#bff8ff'],
  steel: ['#2a3238', '#4a555c', '#7d8a90', '#b6c2c6'],
  teal: ['#08121a', '#0c1c26', '#12303a', '#1a4350', '#1f5a66', '#2b7b86'],
  slate: ['#1a2140', '#242d56', '#34406e', '#46568c', '#5f72a8', '#8497c4'],
  gold: ['#5c4310', '#a67a1e', '#e0b040', '#ffe08a'],
  violet: ['#2a1458', '#4a2a9a', '#7a52e0', '#b49cff'],
  fin: ['#2c3a70', '#4c64a8', '#7f9ad8', '#bcd0f5'],
  mint: ['#12404a', '#1d6a72', '#3aa6a6', '#6ff0e0'],
  hub: ['#14161d', '#2c323f', '#5f6b80', '#8793a8', '#b8c2d2'],
};

// Generic roles for every palette: bg, warm, cool, metal. Views use these names.
const ROLES = {
  B1: { bg: NAMED.teal, warm: NAMED.copper, cool: NAMED.cyan, metal: NAMED.steel },
  B2: { bg: ['#0a0d1c', '#11162b', '#1a2140', '#242d56'], warm: NAMED.gold, cool: NAMED.violet, metal: NAMED.slate },
  B3: { bg: ['#07071a', '#0d0f2a', '#151a44', '#1f2660'], warm: ['#ff7a2a', '#ffc46a', '#fff0c0'], cool: NAMED.mint, metal: NAMED.fin },
  HUB: { bg: NAMED.hub, warm: ['#3a2a1a', '#6a4a2a', '#a87a3e', '#e0b060', '#ffe0a0'], cool: ['#12303a', '#1f5a66', '#3fe0ff'], metal: NAMED.hub },
};

export function namedRamps(paletteId) {
  const pal = new Set(paletteFor(paletteId).map(norm));
  const out = {};
  for (const [id, list] of Object.entries({ ...NAMED, ...(ROLES[paletteId] || {}) })) {
    const kept = list.filter((h) => pal.has(h));
    if (kept.length >= 3) out[id] = kept;
  }
  return out;
}

// Resample a ramp of 3..6 colours to 8 steps by picking (no blend).
export function rampTo8(hexes) {
  const n = hexes.length;
  const out = [];
  for (let i = 0; i < STEPS; i++) out.push(hexes[Math.round((i * (n - 1)) / (STEPS - 1))]);
  return out;
}

// Row table. Holds up to 128 rows of 8 colours. Hex in, row index out.
export function createRampTable(paletteId, opts = {}) {
  const strict = !!opts.strict; // strict: throw if a hex is not in the palette
  let pal = paletteFor(paletteId).map(norm);
  let palRgb = pal.map(hexToRgb);
  let id = paletteId;
  const keys = new Map();
  const rows = [];            // each: array of 8 hex
  const named = new Map();
  let dirty = true;
  // Lookup caches. A hit builds no array and no string. Cleared when the palette or a named ramp changes.
  const END = {};                 // key of the row number inside a trie node
  let trie = new Map();           // raw colour -> Map -> ... -> END -> row
  const flat = new Map();         // raw colour -> row (flat row)
  const namedRow = new Map();     // ramp name -> row
  let hits = 0, misses = 0;

  const nearest = (hex) => {
    const c = hexToRgb(hex);
    let best = 0, bd = Infinity;
    for (let i = 0; i < palRgb.length; i++) {
      const p = palRgb[i];
      const d = 0.3 * (c[0] - p[0]) ** 2 + 0.59 * (c[1] - p[1]) ** 2 + 0.11 * (c[2] - p[2]) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return pal[best];
  };
  const fix = (hex) => {
    const h = norm(hex);
    if (pal.includes(h)) return h;
    if (strict) throw new Error('colour ' + h + ' is not in palette ' + id);
    return nearest(h);
  };

  function rowFor(hexes) {
    const list = hexes.map(fix);
    const key = list.join(',');
    let r = keys.get(key);
    if (r !== undefined) return r;
    if (rows.length >= ROWS) throw new Error('ramp table full (' + ROWS + ' rows)');
    r = rows.length;
    rows.push(list.length === 1 ? new Array(STEPS).fill(list[0]) : rampTo8(list));
    keys.set(key, r);
    dirty = true;
    return r;
  }

  const api = {
    get paletteId() { return id; },
    get palette() { return pal; },
    get count() { return rows.length; },
    get dirty() { return dirty; },
    nearest,
    rowFor,
    // Resolve a ShapeRecord to a row. palette may be a row number or a hex. ramp may be an array or a name.
    resolve(rec) {
      if (typeof rec.palette === 'number' && !rec.ramp) {
        if (rec.palette >= rows.length) throw new Error('unknown palette row ' + rec.palette);
        return rec.palette;
      }
      const ramp = rec.ramp;
      if (typeof ramp === 'string') {
        let r = namedRow.get(ramp);
        if (r !== undefined) { hits++; return r; }
        const list = named.get(ramp);
        if (!list) throw new Error('unknown ramp ' + rec.ramp);
        misses++;
        r = rowFor(list); namedRow.set(ramp, r);
        return r;
      }
      if (Array.isArray(ramp)) {
        const n = ramp.length;
        if (n < 3 || n > 6) throw new Error('a ramp needs 3 to 6 colours');
        // Walk the trie by the colours as given. The array may be a new one each frame.
        let node = trie;
        for (let i = 0; i < n && node; i++) node = node.get(ramp[i]);
        let r = node ? node.get(END) : undefined;
        if (r !== undefined) { hits++; return r; }
        misses++;
        r = rowFor(ramp);
        node = trie;
        for (let i = 0; i < n; i++) { let nx = node.get(ramp[i]); if (!nx) { nx = new Map(); node.set(ramp[i], nx); } node = nx; }
        node.set(END, r);
        return r;
      }
      if (typeof rec.palette === 'string') {
        let r = flat.get(rec.palette);
        if (r !== undefined) { hits++; return r; }
        misses++;
        r = rowFor([rec.palette]); flat.set(rec.palette, r);
        return r;
      }
      throw new Error('shape has no palette or ramp');
    },
    // Cache counters for tests: { hits, misses }.
    cacheStats() { return { hits, misses }; },
    registerRamp(name, hexes) { named.set(name, hexes.map(norm)); namedRow.delete(name); return rowFor(hexes); },
    rampNames() { return [...named.keys()]; },
    // Switch palette. Clears all rows. Registers the default named ramps.
    setPalette(newId) {
      id = newId; pal = paletteFor(newId).map(norm); palRgb = pal.map(hexToRgb);
      keys.clear(); rows.length = 0; named.clear(); dirty = true;
      trie = new Map(); flat.clear(); namedRow.clear();
      rowFor([pal[0]]);       // row 0: flat outline colour
      for (const [n, l] of Object.entries(namedRamps(newId))) { named.set(n, l); rowFor(l); }
    },
    // Rows as hex arrays (8 steps each). The lighting module builds its own ramp texture from them.
    rowsHex() { return rows.map((r) => r.slice()); },
    // RGBA8 data for the ramp texture: 8 wide, ROWS tall.
    rampData() {
      const d = new Uint8Array(STEPS * ROWS * 4);
      for (let r = 0; r < rows.length; r++) {
        for (let s = 0; s < STEPS; s++) {
          const c = hexToRgb(rows[r][s]); const o = (r * STEPS + s) * 4;
          d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
        }
      }
      dirty = false;
      return d;
    },
    // RGBA8 data for the palette strip texture: width 64, height 1.
    paletteData() {
      const d = new Uint8Array(64 * 4);
      pal.forEach((h, i) => { const c = hexToRgb(h); d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; });
      return d;
    },
    markClean() { dirty = false; },
    markDirty() { dirty = true; },
  };
  api.setPalette(paletteId);
  return api;
}
