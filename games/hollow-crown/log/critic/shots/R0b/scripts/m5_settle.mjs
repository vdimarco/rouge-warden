import { A, CONFIG } from './common.mjs';
const PX = CONFIG.pxPerTile;
// chain: 4 points, 0.15 tile segments (a coat/robe at game scale). Anchor runs at 5.2 tiles/s for 1 s, then stops.
// settle time = time after the stop until every point stays within 0.5 low-res px of its final position.
for (const fps of [30, 60, 144]) {
  const ch = A.createChain(4, 0.15), dt = 1 / fps, anc = [0, 1, 0], hist = [];
  let t = 0;
  for (; t < 1; t += dt) { anc[2] += 5.2 * dt; ch.update(dt, anc); }
  for (let s = 0; s < 4; s += dt) { ch.update(dt, anc); hist.push([s, Float32Array.from(ch.points)]); }
  const fin = hist[hist.length - 1][1];
  let settle = 0; for (const [s, p] of hist) { let m = 0; for (let i = 0; i < p.length; i++) m = Math.max(m, Math.abs(p[i] - fin[i])); if (m * PX > 0.5) settle = s; }
  // trailing lag while running (tip behind anchor in z, px) vs rest shape
  const ch2 = A.createChain(4, 0.15), a2 = [0, 1, 0]; for (let s = 0; s < 1; s += dt) { a2[2] += 5.2 * dt; ch2.update(dt, a2); }
  const lag = (a2[2] - ch2.points[11]) * PX;
  // gravity sag at rest: tip below rest shape
  const sag = ((1 - 0.45) - fin[10]) * PX;
  console.log(`chain @${fps}fps: settle ${(settle).toFixed(2)} s; running trail of tip ${lag.toFixed(2)} px; resting tip off rest shape ${sag.toFixed(2)} px`);
}
// spring(k=120, d=14) defaults: kick to 1 tile offset, settle within 0.5 px (= 0.5/14 tile) and within 5%
for (const [k, d] of [[120, 14]]) for (const fps of [30, 60]) {
  const s = A.spring(k, d); s.x = 1; let t5 = 0, tpx = 0, over = 0;
  for (let t = 0; t < 3; t += 1 / fps) { const x = s.update(1 / fps); if (Math.abs(x) > 0.05) t5 = t; if (Math.abs(x) * PX > 0.5) tpx = t; over = Math.min(over, x); }
  console.log(`spring k${k} d${d} @${fps}fps: zeta ${(d / (2 * Math.sqrt(k))).toFixed(2)}, 5% settle ${t5.toFixed(2)} s, 0.5 px settle (1 tile kick) ${tpx.toFixed(2)} s, overshoot ${(-over * 100).toFixed(0)}%`);
}
