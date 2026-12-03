// Quality ladder. Pure. Runs in node.
// Rule (engine-lighting spec): the 30-frame average stays over 12 ms for 2 s -> drop one level.
export const LEVELS = ['low', 'medium', 'high'];

// keySteps: samples of the key light march (round 6: 24, 32, 40; they were 8, 12, 16). See keyGeom in lightmath.js.
export const QUALITY = Object.freeze({
  low:    { steps: 8,  aoTaps: 0, soft: false, haloStrides: [2, 1], keySteps: 24 },
  medium: { steps: 16, aoTaps: 4, soft: false, haloStrides: [4, 2, 1], keySteps: 32 },
  high:   { steps: 24, aoTaps: 6, soft: true,  haloStrides: [4, 2, 1], keySteps: 40 },
});

export function createQualityLadder({ level = 'high', limitMs = 12, window = 30, holdSec = 2, auto = true, onChange = () => {} } = {}) {
  let cur = level, pinned = !auto;
  const ring = new Float64Array(window);
  let n = 0, i = 0, sum = 0, over = 0;
  const api = {
    get level() { return cur; },
    get pinned() { return pinned; },
    get settings() { return QUALITY[cur]; },
    // Player choice. Pins the level: no auto drop until setAuto(true).
    set(q) {
      if (!QUALITY[q]) throw new Error('unknown quality ' + q);
      const from = cur; cur = q; pinned = true; over = 0;
      if (from !== q) onChange({ level: q, from, reason: 'user' });
    },
    setAuto(on) { pinned = !on; over = 0; },
    // Feed one frame time in ms and its real time in seconds. Returns the new level on a drop, else null.
    push(frameMs, dtSec = frameMs / 1000) {
      sum += frameMs - ring[i]; ring[i] = frameMs; i = (i + 1) % window; if (n < window) n++;
      if (pinned) return null;
      const avg = sum / n;
      if (n === window && avg > limitMs) over += dtSec; else over = 0;
      if (over >= holdSec) {
        over = 0;
        const k = LEVELS.indexOf(cur);
        if (k > 0) {
          const from = cur; cur = LEVELS[k - 1];
          ring.fill(0); n = 0; i = 0; sum = 0; // new level starts a clean window
          onChange({ level: cur, from, reason: 'auto' });
          return cur;
        }
      }
      return null;
    },
  };
  return api;
}
