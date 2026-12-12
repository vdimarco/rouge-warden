// Frame time statistics for the perf HUD and checks: a ring of the last n frame times (ms).
// No allocation per sample.
export function createFrameStats(n = 300) {
  const ring = new Float64Array(n), sorted = new Float64Array(n);
  let count = 0, head = 0;
  const pct = (q) => {
    if (!count) return 0;
    sorted.set(count < n ? ring.subarray(0, count) : ring);
    const s = sorted.subarray(0, count).sort();
    return s[Math.min(count - 1, Math.floor(q * (count - 1) + 0.5))];
  };
  return {
    add(ms) { ring[head] = ms; head = (head + 1) % n; if (count < n) count++; },
    get count() { return count; },
    median: () => pct(0.5),
    p95: () => pct(0.95),
    mean() { let s = 0; for (let i = 0; i < count; i++) s += ring[i]; return count ? s / count : 0; },
    fps() { const m = pct(0.5); return m > 0 ? 1000 / m : 0; },
    reset() { count = 0; head = 0; },
  };
}
