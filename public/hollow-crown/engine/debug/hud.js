// Perf HUD drawn with engine/ui (top-left of the safe area): fps, frame ms (median, p95), CPU ms,
// sim ms, draws, triangles, lights, particles, quality and the low-res size.
export function drawPerfHud(ui, layout, s) {
  const lines = [
    `FPS ${s.fps.toFixed(0)}  FRAME ${s.frameMs.toFixed(1)} P95 ${s.p95.toFixed(1)}`,
    `CPU ${s.cpuMs.toFixed(1)}  SIM ${s.simMs.toFixed(2)}  GPU ${s.gpuTotal == null ? 'NA' : s.gpuTotal.toFixed(1)}`,
    `DRAWS ${s.draws}  TRIS ${s.tris}  LIGHTS ${s.lights}  PARTS ${s.particles}`,
    `${String(s.quality).toUpperCase()}  LOW ${s.low[0]}X${s.low[1]} X${s.scale}`,
  ];
  const w = 4 + Math.max(...lines.map((l) => l.length)) * 6, h = 4 + lines.length * 9;
  const r = layout.anchor('top-left', w, h, { margin: 2 });
  ui.panel(r.x, r.y, r.w, r.h, { fill: 'ink' });
  lines.forEach((l, i) => ui.label(l, r.x + 3, r.y + 3 + i * 9, { color: 'text' }));
  return r;
}
