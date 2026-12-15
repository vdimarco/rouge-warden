// Trial a single step under sustained load. Only carry proven levels into a new run.
const levels = [1, .85, .85 ** 2, .85 ** 3, .85 ** 4, .5];
export function createRenderScale() {
  let level = 0, proven = 0, reference = 0, last = null;
  let elapsed = 0, frames = 0, slow = 0, smooth = 0;
  let blockDown = false, blockUp = false;
  function clear() { last = null; elapsed = frames = slow = smooth = 0; }
  function beginRun() {
    clear();
    blockDown = blockUp = false;
    const changed = level !== proven;
    level = proven;
    return changed;
  }
  return {
    get scale() { return levels[level]; },
    beginRun,
    frame(time, active) {
      if (!active || !Number.isFinite(time)) { clear(); return false; }
      if (last === null) { last = time; return false; }
      const dt = time - last; last = time;
      if (dt <= 0) { clear(); return false; }
      elapsed += dt; frames++; if (dt > 25) slow++;
      if (elapsed < 3000) return false;
      const mean = elapsed / frames, sustained = slow * 2 > frames;
      const headroom = mean <= 18.5 && slow <= frames * .05;
      elapsed = frames = slow = 0;

      if (level !== proven) {
        const restoring = level < proven;
        const useful = restoring ? headroom && mean <= reference * 1.1 : mean <= reference * .9;
        if (!useful) {
          if (restoring) blockUp = true; else blockDown = true;
          level = proven;
          return true;
        }
        proven = level;
      }
      smooth = headroom ? smooth + 1 : 0;
      if (!blockDown && mean > 25 && sustained && level < levels.length - 1) {
        level++;
      } else if (!blockUp && smooth >= 4 && level > 0) {
        // Twelve smooth seconds justify trying more detail. A failed probe
        // waits until the next run so the buffer cannot oscillate.
        level--;
      } else return false;
      reference = mean;
      smooth = 0;
      return true;
    },
    reset() { proven = 0; beginRun(); },
  };
}
