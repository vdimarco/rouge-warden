// Helpers shared by the three views. Pure code except where noted.
// Ramps here are lists of palette colours (B1 and SHARED), dark to light.

export const RAMP = Object.freeze({
  pillar: ['#04080c', '#08121a', '#0c1c26', '#12303a'],
  deepCopper: ['#3a1d10', '#6b3216', '#a2501f', '#d9772c'],
  gold: ['#a2501f', '#d9772c', '#f2a24a', '#ffd08a'],
  trace: ['#3a1d10', '#6b3216', '#a2501f', '#d9772c'],
  tealLine: ['#12303a', '#1a4350', '#1f5a66', '#2b7b86'],
  dielectric: ['#1a4350', '#1f5a66', '#2b7b86', '#3fe0ff'],
  floorPlan: ['#08121a', '#0c1c26', '#12303a', '#2a3238'],
  panel: ['#04080c', '#08121a', '#0c1c26', '#12303a'],
});

// Merge solid tiles into rectangles (greedy, row by row, then grow down). Returns [{x,y,w,h}] in tiles.
export function mergeRects(w, h, isSolid) {
  const used = new Uint8Array(w * h);
  const out = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (used[y * w + x] || !isSolid(x, y)) continue;
      let rw = 1;
      while (x + rw < w && !used[y * w + x + rw] && isSolid(x + rw, y)) rw++;
      let rh = 1;
      grow: while (y + rh < h) {
        for (let i = 0; i < rw; i++) if (used[(y + rh) * w + x + i] || !isSolid(x + i, y + rh)) break grow;
        rh++;
      }
      for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) used[(y + j) * w + x + i] = 1;
      out.push({ x, y, w: rw, h: rh });
    }
  }
  return out;
}

// Runs of one tile kind in each row. Returns [{x,y,w}] in tiles.
export function rowRuns(w, h, kindAt) {
  const out = [];
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      if (!kindAt(x, y)) { x++; continue; }
      let n = 1;
      while (x + n < w && kindAt(x + n, y)) n++;
      out.push({ x, y, w: n });
      x += n;
    }
  }
  return out;
}

// Solid tile mask (1 = solid) from a parsed room. Only full solid tiles block light.
export function solidMask(room) {
  const m = new Uint8Array(room.w * room.h);
  for (let i = 0; i < m.length; i++) m[i] = room.tiles[i] === 1 ? 1 : 0;
  return m;
}

// Palette hex of a light colour name. Keeps lights in the biome.
export const LIGHT = Object.freeze({ warm: '#ffd08a', amber: '#ffb23d', cyan: '#3fe0ff', teal: '#1596b8', pale: '#ffe0a0' });
