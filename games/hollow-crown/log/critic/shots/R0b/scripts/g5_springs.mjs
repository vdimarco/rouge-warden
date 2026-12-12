// Spring settle in game: after each attack start (kick) of an idle attacker, time until the spring tip
// stays within 0.5 px of rest (angle * bone length at display scale). Also the spring response to a
// stand-in turn-around (velocity flip) at 30, 60 and 144 fps.
import { runScene, A, PX, TABLES } from './game_harness.mjs';
const scene = process.argv[2] || 'clash-night';
for (const fps of [30, 60, 144]) {
  const tr = new Map();
  runScene(scene, { fps, seconds: 12, onFrame({ time, units, world }) {
    for (const u of units) {
      if (!u.a.springs.length) continue;
      let t = tr.get(u.i); if (!t) { t = { unit: u.a.unit, rig: u.rig, scale: u.scale, rows: [], seq: world.f.atkSeq[u.i], kicks: [], moving: !!(world.f.vx[u.i] || world.f.vz[u.i]) }; tr.set(u.i, t); }
      if (world.f.atkSeq[u.i] !== t.seq) { t.seq = world.f.atkSeq[u.i]; t.kicks.push(time); }
      t.rows.push([time, u.a.springs.map((s) => s.angle)]);
    }
  } });
  for (const [i, t] of tr) {
    const names = TABLES[t.unit] && A.createRig(TABLES[t.unit]).names;
    const sp = (t.rows[0][1] || []).map((_, k) => k);
    const r = A.createRig(TABLES[t.unit]);
    const springs = [];
    // spring joint names in order of the rig (scene.js pushes in rig order)
    r.names.forEach((n, j) => { if (/^(wing|antenna|robe|coat|moss|apron|hat|mane|quills|halo|lantern|slingCord|smoke|tail$)/.test(n)) springs.push({ n, len: Math.hypot(r.tip[j * 3], r.tip[j * 3 + 1], r.tip[j * 3 + 2]) * t.scale * PX }); });
    let worst = 0, worstAt = '', maxTipPx = 0;
    for (const k0 of t.kicks) {
      sp.forEach((k) => {
        if (/^wing/.test(springs[k].n)) return; // wings flap on a timer
        let last = null;
        for (const [tm, a] of t.rows) { if (tm < k0 || tm > k0 + 1.2) continue; const px = Math.abs(a[k]) * springs[k].len; maxTipPx = Math.max(maxTipPx, px); if (px > 0.5) last = tm; }
        if (last != null && last - k0 > worst) { worst = last - k0; worstAt = springs[k].n; }
      });
    }
    // moving units: largest tip offset over the run
    let mv = 0, mvAt = ''; sp.forEach((k) => { for (const [, a] of t.rows) { const px = Math.abs(a[k]) * springs[k].len; if (px > mv) { mv = px; mvAt = springs[k].n + ' ' + (Math.abs(a[k]) * 180 / Math.PI).toFixed(1) + ' deg'; } } });
    console.log(`@${fps} #${i} ${t.unit.padEnd(12)} springs ${springs.map((s) => s.n + ':' + s.len.toFixed(1) + 'px').join(' ')} | kicks ${t.kicks.length}, settle (tip within 0.5 px) worst ${worst.toFixed(2)} s (${worstAt}), peak tip ${maxTipPx.toFixed(2)} px | largest tip offset in run ${mv.toFixed(2)} px (${mvAt})`);
  }
}
