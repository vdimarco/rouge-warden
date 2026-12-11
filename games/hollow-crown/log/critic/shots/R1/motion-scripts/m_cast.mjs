// Casts, dashes, deaths in the match: which clip the caster plays from castStart to cast + 0.5 s, the
// unit's speed during dashes, and how many frames a killed unit is still drawn after its kill tick.
import { runMatch, PX } from './match_harness.mjs';
const fps = 30, from = +(process.argv[2] || 1800), secs = +(process.argv[3] || 90);
const castStart = new Map(), casts = [], dashes = [], kills = [], statuses = {}; const other = {};
const watch = []; // {simId, until, rec}
const lastSeen = new Map();
runMatch({ seed: 1, fps, seconds: secs, fromTick: from, seeAll: true,
  onSim(e, type, tick) {
    if (tick < from) return;
    if (type === 'castStart') castStart.set(e.unit, { tick, ability: e.ability, ticks: e.ticks });
    else if (type === 'cast') { const s = castStart.get(e.unit); const rec = { tick, ability: e.ability, unit: e.unit, cp: s && s.ability === e.ability ? tick - s.tick : null, clips: {}, startTick: s ? s.tick : tick }; casts.push(rec); watch.push({ id: e.unit, until: tick + 15, from: rec.startTick, rec }); }
    else if (type === 'dash' || type === 'blink') { const rec = { tick, type, unit: e.unit, clips: {}, speeds: [] }; dashes.push(rec); watch.push({ id: e.unit, until: tick + 20, from: tick, rec }); }
    else if (type === 'killed') kills.push({ tick, unit: e.target });
    else if (/stun|status|recall|channel/i.test(type)) other[type] = (other[type] || 0) + 1;
  },
  onFrame({ units, tick, mirror }) {
    for (const u of units) {
      lastSeen.set(u.simId, tick);
      for (const w of watch) if (w.id === u.simId && tick >= w.from && tick <= w.until) { w.rec.clips[u.a.clip] = (w.rec.clips[u.a.clip] || 0) + 1; if (w.rec.speeds) { const p = w.prev; if (p) w.rec.speeds.push(Math.hypot(u.x - p[0], u.z - p[1]) * fps); w.prev = [u.x, u.z]; } }
    }
  } });
const byAb = {};
for (const c of casts) { const b = byAb[c.ability] || (byAb[c.ability] = { n: 0, cp: new Set(), clips: {} }); b.n++; b.cp.add(c.cp); for (const k in c.clips) b.clips[k] = (b.clips[k] || 0) + c.clips[k]; }
console.log(`casts ${casts.length} in ${secs} s from tick ${from}`);
for (const [a, b] of Object.entries(byAb)) console.log(`  ${a.padEnd(12)} x${b.n} castStart->cast ticks ${[...b.cp].join('/')} | clips drawn castStart..cast+0.5s: ${JSON.stringify(b.clips)}`);
const dclips = {}; let vmax = 0; for (const d of dashes) { for (const k in d.clips) dclips[k] = (dclips[k] || 0) + d.clips[k]; for (const v of d.speeds) vmax = Math.max(vmax, v); }
console.log(`dash/blink events ${dashes.length}: clips during them ${JSON.stringify(dclips)}, peak drawn speed ${vmax.toFixed(1)} tiles/s (${(vmax / fps * PX).toFixed(1)} px per frame at ${fps} fps)`);
let gone = 0, after = []; for (const k of kills) { const l = lastSeen.get(k.unit); if (l == null) continue; after.push(l - k.tick); }
after.sort((a, b) => a - b);
console.log(`kills ${kills.length}; drawn ticks after the kill tick: min ${after[0]} median ${after[after.length >> 1]} max ${after[after.length - 1]}`);
console.log('other events', JSON.stringify(other));
