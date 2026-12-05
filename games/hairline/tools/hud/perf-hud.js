// Perf HUD. Shows frame time, per-pass time where the renderer has it, draw calls, lights and particles.
// Toggle with the `hud` action (key H by default). It reads numbers only: it does not change game speed.
//
//   import { createPerfHud } from '../../../tools/hud/perf-hud.js'   (the game page; path by the integrator)
//   const hud = createPerfHud({ renderer, core, getCounts: () => ({ lights, particles }) });
//   hud.frame(frameMs);       // call once per rendered frame with the frame time in ms
//   hud.draw();               // call after renderer.end(); draws the text on a 2D overlay canvas
// It uses its own 2D canvas over the game canvas, so it never touches the palette or the G-buffer.

export function createPerfHud(opts = {}) {
  const { renderer, core, getCounts = () => ({}), parent = typeof document !== 'undefined' ? document.body : null, action = 'hud' } = opts;
  const N = opts.window || 60;
  const times = new Float32Array(N);
  let i = 0, filled = 0, visible = !!opts.visible, last = {};
  let overlay = null, g = null;

  function ensureOverlay() {
    if (overlay || typeof document === 'undefined') return;
    overlay = document.createElement('canvas');
    overlay.width = 200; overlay.height = 96;
    overlay.style.cssText = 'position:fixed;left:6px;top:6px;z-index:50;pointer-events:none;image-rendering:pixelated;';
    g = overlay.getContext('2d');
    if (parent) parent.appendChild(overlay);
  }

  // Add one frame time (ms).
  function frame(ms) {
    times[i] = ms; i = (i + 1) % N; if (filled < N) filled++;
    if (core && core.input && core.input.pressed && core.input.pressed(action)) toggle();
  }

  function stats() {
    let sum = 0, max = 0;
    for (let k = 0; k < filled; k++) { sum += times[k]; if (times[k] > max) max = times[k]; }
    const avg = filled ? sum / filled : 0;
    const r = renderer && renderer.stats ? renderer.stats() : {};
    const c = getCounts() || {};
    last = {
      frameMs: avg, maxMs: max, fps: avg ? 1000 / avg : 0,
      passMs: r.passMs || {}, drawCalls: r.drawCalls ?? 0, shapes: r.shapes ?? 0, quality: r.quality || '-',
      lights: c.lights ?? 0, particles: c.particles ?? 0,
    };
    return last;
  }

  // Text lines for the overlay and for tests.
  function lines() {
    const s = stats();
    const p = s.passMs;
    const pass = Object.keys(p).length ? Object.entries(p).map(([k, v]) => `${k} ${Number(v).toFixed(1)}`).join('  ') : 'n/a';
    return [
      `frame ${s.frameMs.toFixed(1)} ms (max ${s.maxMs.toFixed(1)})  ${s.fps.toFixed(0)} fps`,
      `passes ms: ${pass}`,
      `draw calls ${s.drawCalls}  shapes ${s.shapes}`,
      `lights ${s.lights}  particles ${s.particles}  q ${s.quality}`,
    ];
  }

  function draw() {
    if (!visible) { if (overlay) overlay.style.display = 'none'; return; }
    ensureOverlay();
    if (!g) return;
    overlay.style.display = 'block';
    g.clearRect(0, 0, overlay.width, overlay.height);
    g.fillStyle = 'rgba(11,13,20,0.8)'; g.fillRect(0, 0, overlay.width, overlay.height);
    g.font = '10px monospace'; g.fillStyle = '#7bff9a';
    lines().forEach((t, k) => g.fillText(t, 4, 12 + k * 12));
    // Frame time bars, 16.7 ms line.
    g.fillStyle = '#5ff3ff';
    for (let k = 0; k < filled; k++) { const v = times[(i + k) % N]; const hh = Math.min(30, v * 1.2); g.fillRect(4 + k * 3, 92 - hh, 2, hh); }
    g.fillStyle = '#ffb23d'; g.fillRect(4, 92 - 16.7 * 1.2, N * 3, 1);
  }

  function toggle(v) { visible = v === undefined ? !visible : !!v; if (!visible && overlay) overlay.style.display = 'none'; return visible; }
  function dispose() { if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay); overlay = null; g = null; }
  return { frame, draw, toggle, lines, stats, dispose, get visible() { return visible; } };
}
