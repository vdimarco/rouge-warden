// CR-perf R1: heap snapshot diff (by node type and name) between tick 1800 and tick 31800 of a headless match.
import fs from 'node:fs';
import v8 from 'node:v8';
const R = new URL('../../../../../../../../public/hollow-crown/', import.meta.url);
const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
const m = createHeadlessMatch({ level, seed: 2, difficulty: 'normal', size: 5 });
const agg = (file) => {
  const s = JSON.parse(fs.readFileSync(file, 'utf8'));
  const f = s.snapshot.meta.node_fields, N = f.length, types = s.snapshot.meta.node_types[0];
  const it = f.indexOf('type'), iname = f.indexOf('name'), isz = f.indexOf('self_size');
  const map = new Map();
  for (let i = 0; i < s.nodes.length; i += N) {
    const k = types[s.nodes[i + it]] + ':' + String(s.strings[s.nodes[i + iname]]).slice(0, 60);
    const e = map.get(k) || [0, 0]; e[0]++; e[1] += s.nodes[i + isz]; map.set(k, e);
  }
  return map;
};
const dir = process.env.TMPDIR || '/tmp';
m.step(1800); global.gc(); const f1 = v8.writeHeapSnapshot(dir + '/hc1.heapsnapshot');
m.step(30000); global.gc(); const f2 = v8.writeHeapSnapshot(dir + '/hc2.heapsnapshot');
const a = agg(f1), b = agg(f2);
const rows = [];
for (const [k, v] of b) { const u = a.get(k) || [0, 0]; rows.push([k, v[0] - u[0], v[1] - u[1]]); }
rows.sort((x, y) => y[2] - x[2]);
console.log(rows.slice(0, 20).map((r) => `${r[2]} B  +${r[1]}  ${r[0]}`).join('\n'));
fs.unlinkSync(f1); fs.unlinkSync(f2);
