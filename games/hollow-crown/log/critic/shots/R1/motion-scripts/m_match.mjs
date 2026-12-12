// In-match motion measures (real sim, mirror, scene view, G2 models). Args: fps seconds fromTick seed
import { runMatch, jointWorld, A, PX, TABLES } from './match_harness.mjs';
const fps = +(process.argv[2] || 60), secs = +(process.argv[3] || 20), from = +(process.argv[4] || 5400), seed = +(process.argv[5] || 1);
const atk = new Map(); // simId -> [{tick, target, land:null}]
const land = []; const casts = []; const kills = [];
const per = new Map();
const P = new Float64Array(3);
let facing = [];
const seenAnim = new Set();
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const r = runMatch({ seed, fps, seconds: secs, fromTick: from, seeAll: true,
  onSim(e, type, tick) {
    if (tick < from) return;
    if (type === 'attack') { const l = atk.get(e.unit) || []; l.push({ tick, target: e.target, land: null }); atk.set(e.unit, l); }
    else if (type === 'damaged' && e.ability < 0) land.push({ tick, src: e.source });
    else if (type === 'projectile') land.push({ tick, src: e.owner });
    else if (type === 'cast' || type === 'castStart') casts.push({ tick, type, unit: e.unit, ability: e.ability });
    else if (type === 'killed') kills.push({ tick, unit: e.target });
  },
  onFrame({ n, units, tick, mirror, view, animEv }) {
    for (const u of units) {
      let s = per.get(u.simId);
      if (!s) { const legs = A.autoLegs(u.def); s = { unit: u.a.unit, kind: u.kind, legs, feet: legs.map(() => []), prev: null, rot: 0, bob: 0, bobPx: 0, frames: 0, clips: {}, spr: 0, sprAt: '', jrate: new Map(), idleMove: 0, idleMovePx: 0, lastXZ: null }; per.set(u.simId, s); }
      s.clips[u.a.clip] = (s.clips[u.a.clip] || 0) + 1;
      if (n < fps) { s.lastXZ = [u.x, u.z]; continue; }
      s.frames++;
      // body travel while the clip is idle (sliding idle)
      if (s.lastXZ) { const d = Math.hypot(u.x - s.lastXZ[0], u.z - s.lastXZ[1]) * PX; if (u.a.clip === 'idle' && d > 0.05) { s.idleMove++; s.idleMovePx += d; } }
      s.lastXZ = [u.x, u.z];
      s.legs.forEach((l, k) => { jointWorld(u, l.end, P); s.feet[k].push([P[0], P[1], P[2], u.a.clip, tick]); });
      const chest = u.def.index.chest ?? u.def.index.spine;
      if (s.prev) {
        let dr = 0; for (const q of [0, 1, 2, 4, 5, 6, 8, 9, 10]) dr = Math.max(dr, Math.abs(u.skin[chest * 12 + q] - s.prev[chest * 12 + q]));
        const R = u.rest, o = chest * 12;
        const pos = (S) => [S[o] * R[o + 3] + S[o + 1] * R[o + 7] + S[o + 2] * R[o + 11] + S[o + 3], S[o + 4] * R[o + 3] + S[o + 5] * R[o + 7] + S[o + 6] * R[o + 11] + S[o + 7], S[o + 8] * R[o + 3] + S[o + 9] * R[o + 7] + S[o + 10] * R[o + 11] + S[o + 11]];
        const a = pos(u.skin), b = pos(s.prev);
        const dp = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * u.scale * PX;
        if (dr > 1e-4) s.rot++; else if (dp > 1e-3) { s.bob++; if (dp > s.bobPx) s.bobPx = dp; }
        // per-joint change count
        for (let j = 0; j < u.def.jointCount; j++) { let ch = false; for (const q of [0, 1, 2, 4, 5, 6, 8, 9, 10]) if (Math.abs(u.skin[j * 12 + q] - s.prev[j * 12 + q]) > 1e-4) { ch = true; break; } if (ch) s.jrate.set(j, (s.jrate.get(j) || 0) + 1); }
      }
      s.prev = u.skin;
      for (const sp of u.a.springs) { const deg = Math.abs(sp.angle) * 180 / Math.PI; if (deg > s.spr) { s.spr = deg; s.sprAt = sp.joint + '@' + u.a.clip; } }
      // facing at attack frames: angle between drawn yaw and the target
      if (u.a.mode === 'attack' && u.a.target >= 0 && mirror.f.alive[u.a.target]) {
        const tx = mirror.f.x[u.a.target], tz = mirror.f.z[u.a.target];
        const d = Math.abs(wrap(Math.atan2(tx - u.x, tz - u.z) - u.yaw)) * 180 / Math.PI;
        facing.push({ unit: u.a.unit, d, t: u.a.time, clip: u.a.clip });
      }
    }
  } });
const animEv = r.animEv.filter((e) => e.tick >= from);
// attack timing
const hist = {}; let total = 0, within = 0, none = 0, worst = 0; const byUnit = {};
for (const [id, list] of atk) {
  const landT = land.filter((l) => l.src === id).map((l) => l.tick);
  const hits = animEv.filter((e) => e.id === id && (e.name === 'hit' || e.name === 'release') && /^attack/.test(e.clip)).map((e) => e.tick);
  for (let k = 0; k < list.length; k++) {
    const a = list[k], next = k + 1 < list.length ? list[k + 1].tick : 1e9;
    const L = landT.find((t) => t >= a.tick && t < next); if (L == null) continue; // cancelled windup
    const h = hits.find((t) => t >= a.tick && t < next + 2);
    total++;
    const unit = per.get(id)?.unit || '?';
    byUnit[unit] = byUnit[unit] || { n: 0, ok: 0, none: 0, d: {} };
    byUnit[unit].n++;
    if (h == null) { none++; byUnit[unit].none++; hist.none = (hist.none || 0) + 1; continue; }
    const d = h - L; hist[d] = (hist[d] || 0) + 1; if (Math.abs(d) <= 1) { within++; byUnit[unit].ok++; } worst = Math.max(worst, Math.abs(d)); byUnit[unit].d[d] = (byUnit[unit].d[d] || 0) + 1;
  }
}
console.log(`=== match seed ${seed} from tick ${from} (${(from / 1800).toFixed(1)} min), ${secs} s at ${fps} fps`);
console.log(`ATTACK TIMING: landed attacks ${total}; anim hit/release within 1 tick of the sim land ${within}; no anim event ${none}; worst ${worst}; histogram (anim - sim ticks) ${JSON.stringify(hist)}`);
for (const [u, b] of Object.entries(byUnit)) console.log(`   ${u.padEnd(13)} ${b.ok}/${b.n} within 1 tick, none ${b.none}, ${JSON.stringify(b.d)}`);
// facing
const fby = {}; for (const f of facing) { const b = fby[f.unit] || (fby[f.unit] = { n: 0, over: 0, max: 0 }); b.n++; if (f.d > 30) b.over++; b.max = Math.max(b.max, f.d); }
console.log('FACING during attack frames (deg off target): ' + Object.entries(fby).map(([u, b]) => `${u} max ${b.max.toFixed(0)} over30 ${b.over}/${b.n}`).join('; '));
// casts and deaths
const castClips = animEv.filter((e) => /^cast/.test(e.clip)).length;
const deathClips = animEv.filter((e) => /^death/.test(e.clip)).length;
const clipsPlayed = {}; for (const s of per.values()) for (const c in s.clips) clipsPlayed[c] = (clipsPlayed[c] || 0) + s.clips[c];
console.log(`CASTS: sim cast events ${casts.filter((c) => c.type === 'cast').length} (castStart ${casts.filter((c) => c.type === 'castStart').length}); anim events from cast clips ${castClips}; KILLS: ${kills.length}, anim events from death clips ${deathClips}`);
console.log('clip frames drawn: ' + JSON.stringify(clipsPlayed));
// per unit kind summary
const agg = {};
for (const [id, s] of per) {
  let skate = 0, at = '';
  s.feet.forEach((h, k) => {
    if (h.length < 3) return;
    const lo = Math.min(...h.map((p) => p[1]));
    let st = null;
    for (const p of h) { if (p[1] <= lo + 0.5 / PX) { if (!st) st = p; const d = Math.hypot(p[0] - st[0], p[2] - st[2]) * PX; if (d > skate) { skate = d; at = `${s.legs[k].name} ${p[3]} tick ${p[4]}`; } } else st = null; }
  });
  const sec = s.frames / fps; if (sec < 1) continue;
  let jmax = 0, jn = ''; for (const [j, c] of s.jrate) if (c / sec > jmax) { jmax = c / sec; jn = TABLES[s.unit].joints?.[j]?.name || A.createRig(TABLES[s.unit]).names[j]; }
  const a = agg[s.unit] || (agg[s.unit] = { n: 0, skMax: 0, skAt: '', over1: 0, bobMax: 0, bobRate: 0, jmax: 0, jn: '', spr: 0, sprAt: '', idle: 0, idlePx: 0, frames: 0 });
  a.n++; a.frames += s.frames; if (skate > 1) a.over1++; if (skate > a.skMax) { a.skMax = skate; a.skAt = at; }
  if (s.bobPx > a.bobMax) a.bobMax = s.bobPx; a.bobRate = Math.max(a.bobRate, s.bob / sec);
  if (jmax > a.jmax) { a.jmax = jmax; a.jn = jn; }
  if (s.spr > a.spr) { a.spr = s.spr; a.sprAt = s.sprAt; }
  a.idle += s.idleMove; a.idlePx = Math.max(a.idlePx, s.idleMovePx);
}
console.log('PER UNIT (units drawn >= 1 s): skate = worst foot travel while within 0.5 px of its lowest height');
for (const [u, a] of Object.entries(agg)) console.log(`   ${u.padEnd(13)} n ${String(a.n).padStart(2)} poseHz ${TABLES[u].poseHz} | skate max ${a.skMax.toFixed(2)} px (${a.skAt}), units over 1 px ${a.over1}/${a.n} | move-only chest ${a.bobRate.toFixed(1)}/s max ${a.bobMax.toFixed(2)} px | fastest joint ${a.jmax.toFixed(1)}/s ${a.jn} | spring ${a.spr.toFixed(1)} deg ${a.sprAt} | idle-clip frames with body travel ${a.idle} (${(a.idle / a.frames * 100).toFixed(1)}%), worst unit ${a.idlePx.toFixed(1)} px`);
