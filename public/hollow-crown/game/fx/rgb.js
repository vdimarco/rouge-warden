// Effect colors as [r, g, b] arrays (0..1), package G6. Hot drawing code passes these arrays, so the
// held store writes them with no string lookup (CR-perf R1 finding 9). Strings still work: rgbOf
// turns a '#rrggbb' into its shared array once and keeps it.
const cache = new Map();

export function rgbOf(c) {
  if (typeof c !== 'string') return c;
  let v = cache.get(c);
  if (!v) {
    const n = parseInt(c.slice(1), 16);
    v = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    cache.set(c, v);
  }
  return v;
}

// A list of hex colors -> a list of shared arrays (done once, at module load).
export const rgbList = (list) => list.map(rgbOf);
