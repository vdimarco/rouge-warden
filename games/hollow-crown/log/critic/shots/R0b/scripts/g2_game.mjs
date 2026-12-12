// In-game motion (the game's scene view in node, see game_harness.mjs), per unit:
//  - event timing: every sim 'hit' against the animator's hit/release event (ticks), events polled every frame
//  - foot skate: world travel of a foot while it is within 0.5 px of its lowest height (contiguous span)
//  - pose stepping: per second, frames where a body joint's rotation changes (pose steps) and frames where
//    only its position changes (bob between steps), with the largest between-step move in px
//  - springs: largest angle (deg) and px at the tip
import { runScene, jointWorld, A, PX, TABLES } from './game_harness.mjs';
const NAMES = {}; for (const id in TABLES) NAMES[id] = A.createRig(TABLES[id]).names;
const scene = process.argv[2] || 'clash-night';
const secs = +(process.argv[3] || 12);
const fpsList = (process.argv[4] || '30,60,144').split(',').map(Number);
const SPR = /^(wing|antenna|robe|coat|moss|apron|hat|mane|quills|halo|lantern|slingCord|smoke|tail|scarf)/;
for (const fps of fpsList) {
  const per = new Map();
  const P = new Float64Array(3), Q = new Float64Array(3);
  const seen = new Set(), animHits = [];
  let lastTick = 0;
  const { world } = runScene(scene, {
    fps, seconds: secs,
    onFrame({ n, units, tick, view, time }) {
      for (const e of view.animEvents(Math.max(0, lastTick - 2))) {
        const k = e.tick + ':' + e.id + ':' + e.name + ':' + e.t.toFixed(4);
        if (!seen.has(k)) { seen.add(k); if (e.name === 'hit' || e.name === 'release') animHits.push(e); }
      }
      lastTick = tick;
      for (const u of units) {
        let s = per.get(u.i);
        if (!s) {
          const legs = A.autoLegs(u.def);
          s = { unit: u.a.unit, legs, feet: legs.map(() => []), prev: null, prevPos: null, rot: 0, bob: 0, bobPx: 0, frames: 0, clips: new Set(), spr: 0, sprAt: '', yawFlips: 0, py: u.yaw };
          per.set(u.i, s);
        }
        if (Math.abs(u.yaw - s.py) > 0.5) s.yawFlips++;
        s.py = u.yaw;
        s.clips.add(u.a.clip);
        if (n < fps) continue;
        s.frames++;
        s.legs.forEach((l, k) => { jointWorld(u, l.end, P); s.feet[k].push([P[0], P[1], P[2], u.a.clip, time]); });
        const chest = u.def.index.chest ?? u.def.index.spine;
        if (s.prev) {
          let dr = 0; for (const q of [0, 1, 2, 4, 5, 6, 8, 9, 10]) dr = Math.max(dr, Math.abs(u.skin[chest * 12 + q] - s.prev[chest * 12 + q]));
          jointWorld(u, chest, P);
          // model-space move of the chest joint (remove travel): compare model-space positions
          const mp = [u.skin[chest * 12 + 3], u.skin[chest * 12 + 7], u.skin[chest * 12 + 11]];
          const R = u.rest, o = chest * 12;
          const pos = (S) => [S[o] * R[o + 3] + S[o + 1] * R[o + 7] + S[o + 2] * R[o + 11] + S[o + 3], S[o + 4] * R[o + 3] + S[o + 5] * R[o + 7] + S[o + 6] * R[o + 11] + S[o + 7], S[o + 8] * R[o + 3] + S[o + 9] * R[o + 7] + S[o + 10] * R[o + 11] + S[o + 11]];
          const a = pos(u.skin), b = pos(s.prev);
          const dp = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * u.scale * PX;
          if (dr > 1e-4) s.rot++;
          else if (dp > 1e-3) { s.bob++; if (dp > s.bobPx) s.bobPx = dp; }
        }
        s.prev = u.skin;
        for (const sp of u.a.springs) { const deg = Math.abs(sp.angle) * 180 / Math.PI; if (deg > s.spr) { s.spr = deg; s.sprAt = sp.joint + '@' + u.a.clip; } }
      }
    },
  });
  const wl = world.log(0).filter((e) => e.type === 'hit');
  const res = wl.map((e) => {
    const c = animHits.filter((x) => x.id === e.id).map((x) => x.tick - e.tick).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    return { id: e.id, d: c };
  });
  const within = res.filter((r) => r.d != null && Math.abs(r.d) <= 1).length;
  const worst = res.reduce((m, r) => (r.d == null ? m : Math.max(m, Math.abs(r.d))), 0);
  const hist = {}; for (const r of res) hist[r.d ?? 'none'] = (hist[r.d ?? 'none'] || 0) + 1;
  console.log(`=== ${scene} @${fps} fps, ${secs} s: sim hits ${res.length}; anim hit within 1 tick ${within}; worst ${worst} ticks; lag histogram (anim tick - sim tick) ${JSON.stringify(hist)}; anim hits ${animHits.length}`);
  for (const [i, s] of per) {
    let skate = 0, at = '';
    s.feet.forEach((h, k) => {
      if (!h.length) return;
      const lo = Math.min(...h.map((p) => p[1]));
      let st = null;
      for (const p of h) {
        if (p[1] <= lo + 0.5 / PX) { if (!st) st = p; const d = Math.hypot(p[0] - st[0], p[2] - st[2]) * PX; if (d > skate) { skate = d; at = `${s.legs[k].name} ${p[3]} t=${p[4].toFixed(2)}`; } }
        else st = null;
      }
    });
    const sec = s.frames / fps, ph = TABLES[s.unit].poseHz;
    console.log(`  #${String(i).padStart(3)} ${s.unit.padEnd(12)} poseHz ${ph} ${[...s.clips].join(',').padEnd(16)} skate ${skate.toFixed(2)} px (${at}) | chest rot changes ${(s.rot / sec).toFixed(1)}/s, move-only ${(s.bob / sec).toFixed(1)}/s (max ${s.bobPx.toFixed(2)} px) | spring max ${s.spr.toFixed(1)} deg ${s.sprAt} | yaw flips ${s.yawFlips}`);
  }
}
