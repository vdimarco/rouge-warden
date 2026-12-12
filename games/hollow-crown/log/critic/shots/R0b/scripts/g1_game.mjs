// In-game motion through the game's scene view: event timing, foot slide, pose stepping, springs.
import { runScene, jointWorld, A, PX, CONFIG, TABLES } from './game_harness.mjs';
const NAMES = {}; for (const id in TABLES) NAMES[id] = A.createRig(TABLES[id]).names;
const scene = process.argv[2] || 'clash-night';
const secs = +(process.argv[3] || 12);
for (const fps of [30, 60, 144]) {
  const per = new Map(); // unit id -> stats
  const P = new Float64Array(3);
  let last;
  const { world, view } = runScene(scene, {
    fps, seconds: secs,
    onFrame({ n, units, tick }) {
      last = tick;
      for (const u of units) {
        let s = per.get(u.i);
        if (!s) {
          const legs = A.autoLegs(u.def);
          s = { unit: u.a.unit, legs, feet: legs.map(() => ({ hist: [] })), prevSkin: null, changed: new Map(), frames: 0, clips: new Set(), springMax: 0, springName: '' };
          per.set(u.i, s);
        }
        s.clips.add(u.a.clip);
        if (n < fps) continue; // warm-up 1 s
        s.frames++;
        // feet in the world
        s.legs.forEach((l, k) => { jointWorld(u, l.end, P); s.feet[k].hist.push([P[0], P[1], P[2], u.a.clip]); });
        // which joints changed their model-space matrix since the last frame (pose stepping)
        if (s.prevSkin) {
          for (let j = 0; j < u.def.jointCount; j++) {
            let d = 0; for (let q = 0; q < 12; q++) d = Math.max(d, Math.abs(u.skin[j * 12 + q] - s.prevSkin[j * 12 + q]));
            if (d > 1e-4) s.changed.set(j, (s.changed.get(j) || 0) + 1);
          }
        }
        s.prevSkin = u.skin;
        for (const sp of u.a.springs) { const deg = Math.abs(sp.angle) * 180 / Math.PI; if (deg > s.springMax) { s.springMax = deg; s.springName = sp.joint + '@' + u.a.clip; } }
      }
    },
  });
  // event timing: world 'hit' tick vs anim hit/release event tick, per unit
  const wl = world.log(0), al = view.animEvents(0);
  const lag = [];
  for (const e of wl.filter((e) => e.type === 'hit')) {
    const m = al.filter((x) => x.id === e.id && (x.name === 'hit' || x.name === 'release')).map((x) => x.tick - e.tick).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    lag.push({ id: e.id, d: m });
  }
  const missing = lag.filter((l) => l.d == null || Math.abs(l.d) > 2).length;
  const worst = lag.filter((l) => l.d != null).reduce((m, l) => Math.max(m, Math.abs(l.d)), 0);
  console.log(`=== ${scene} @${fps} fps, ${secs} s: sim hits ${lag.length}, anim hit within 1 tick ${lag.filter((l) => l.d != null && Math.abs(l.d) <= 1).length}, worst ${worst} ticks, missing ${missing}; anim log entries ${al.length}`);
  for (const [i, s] of per) {
    // foot slide: contact = within 0.5 px of the foot's lowest height in the run; slide = max travel inside a contact span
    let slide = 0, slideAt = '';
    s.feet.forEach((ft, k) => {
      const h = ft.hist; if (!h.length) return;
      const lo = Math.min(...h.map((p) => p[1]));
      let start = null;
      for (const p of h) {
        if (p[1] <= lo + 0.5 / PX) {
          if (!start) start = p;
          const d = Math.hypot(p[0] - start[0], p[2] - start[2]) * PX;
          if (d > slide) { slide = d; slideAt = s.legs[k].name + ' ' + p[3]; }
        } else start = null;
      }
    });
    const def = TABLES[s.unit];
    const rate = (n) => { const j = def.index[n]; return j == null ? '-' : ((s.changed.get(j) || 0) / (s.frames / fps)).toFixed(1); };
    const springJ = [...s.changed.keys()].filter((j) => /^(wing|antenna|robe|coat|moss|apron|hat|mane|quills|halo|lantern|slingCord|smoke|tail|scarf)/.test(NAMES[s.unit][j]));
    console.log(`  #${String(i).padStart(3)} ${s.unit.padEnd(12)} clips ${[...s.clips].join(',').padEnd(18)} slide ${slide.toFixed(2)} px (${slideAt}) | changes/s chest ${rate('chest')} head ${rate('head')} footL ${rate('footL')} | spring joints changing/s " + springJ.map((j)=>NAMES[s.unit][j]+':'+((s.changed.get(j))/(s.frames/fps)).toFixed(0)).join(' ') + " | spring max ${s.springMax.toFixed(1)} deg ${s.springName}`);
  }
}
