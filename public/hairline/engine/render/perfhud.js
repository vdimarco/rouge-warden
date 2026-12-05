// Perf HUD of the renderer (round 6). A small text box over the page. Test pages only.
// The renderer mounts it when it is made with `test: true` and the URL has `hud` (for example
// /hairline/?test&hud&view=plan). It shows the numbers of renderer.perf(): draw calls, the CPU time to build
// the frame, the ramp rows in use, shapes and occluder uploads. It is a DOM element, not part of the
// picture: readPixels, frameHash and canvas screenshots do not see it.
// The text is built again every `every` frames (default 15), so the HUD itself makes little garbage.

// The lines of the HUD from a perf record (see renderer.perf). Pure: runs in node.
export function perfLines(p, out = []) {
  out.length = 0;
  out.push('draw calls ' + p.drawCalls + '  passes ' + p.passes);
  out.push('cpu build ' + p.buildMs.toFixed(2) + ' ms  (peak ' + p.buildPeakMs.toFixed(2) + ')');
  out.push('cpu frame ' + p.cpuMs.toFixed(2) + ' ms  (submit ' + p.endMs.toFixed(2) + ')');
  out.push('ramp rows ' + p.rampRows + ' of ' + p.rampMax);
  out.push('shapes ' + p.shapes + '  ' + p.quality + '  x' + p.scale);
  out.push('occluder uploads ' + p.occUploads + '  (' + p.occBytes + ' bytes)');
  return out;
}

export function createPerfHud(renderer, opts = {}) {
  const every = opts.every || 15;
  const doc = opts.document || (typeof document !== 'undefined' ? document : null);
  const rec = {}, lines = [];
  let el = null, n = 0, visible = opts.visible !== false;
  function mount() {
    if (el || !doc) return;
    el = doc.createElement('pre');
    el.id = 'hl-perf';
    // Colours from the biome palette of the renderer: its darkest colour behind, its lightest in front.
    const pal = (renderer.ramps && renderer.ramps.palette) || ['#1a1220', '#f2e6d0'];
    let lo = pal[0], hi = pal[0], loV = 1e9, hiV = -1;
    for (let i = 0; i < pal.length; i++) {
      const v = parseInt(pal[i].slice(1, 3), 16) * 0.299 + parseInt(pal[i].slice(3, 5), 16) * 0.587 + parseInt(pal[i].slice(5, 7), 16) * 0.114;
      if (v < loV) { loV = v; lo = pal[i]; }
      if (v > hiV) { hiV = v; hi = pal[i]; }
    }
    el.style.cssText = 'position:fixed;right:6px;top:6px;margin:0;padding:4px 6px;z-index:60;pointer-events:none;'
      + 'font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;color:' + hi + ';background:' + lo + ';border:1px solid ' + hi + ';';
    (opts.parent || doc.body).appendChild(el);
  }
  const hud = {
    get visible() { return visible; },
    // Call once per finished frame (the renderer does it at the end of end()).
    frame() {
      if (!visible) return;
      if (n++ % every !== 0) return;
      mount();
      if (el) el.textContent = perfLines(renderer.perf(rec), lines).join('\n');
    },
    lines() { return perfLines(renderer.perf(rec), lines).slice(); },
    toggle(v) { visible = v === undefined ? !visible : !!v; if (el) el.style.display = visible ? 'block' : 'none'; n = 0; return visible; },
    dispose() { if (el && el.parentNode) el.parentNode.removeChild(el); el = null; },
  };
  return hud;
}
