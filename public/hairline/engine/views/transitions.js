// View change: dither dissolve with a short exposure flash. Steps in sim ticks, so ?test stays exact.
// Source for the dissolve idea: Bayer dither as a mask (renderer TRANS_FS). The swap of views is done here.

export const TRANSITION_TICKS = 30;

export function createTransitions(renderer) {
  let active = null;
  const T = {
    get active() { return !!active; },
    get progress() { return active ? active.k / TRANSITION_TICKS : 1; },
    // Capture the last frame, then run swap() once. The dissolve starts at once.
    start(swap) {
      const had = renderer.transition.capture();
      swap();
      if (!had) { active = null; return; }
      active = { k: 0 };
      apply();
    },
    // One sim tick.
    tick() {
      if (!active) return;
      active.k++;
      if (active.k >= TRANSITION_TICKS) { active = null; renderer.transition.clear(); return; }
      apply();
    },
    cancel() { active = null; renderer.transition.clear(); },
  };
  function apply() {
    const p = active.k / TRANSITION_TICKS;
    // Flash peaks in the middle (a quick exposure), zoom stays whole.
    const flash = Math.max(0, 1 - Math.abs(p - 0.5) * 4) * 0.6;
    renderer.transition.set({ t: p, zoomSnap: 1, zoomLive: 1, flash, flashColor: '#e8ffff' });
  }
  return T;
}
