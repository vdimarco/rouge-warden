// CR-perf R1: which containers grow during a headless match (arrays, Maps, Sets by path).
import fs from 'node:fs';
const R = new URL('../../../../../../../../public/hollow-crown/', import.meta.url);
const { createHeadlessMatch } = await import(new URL('game/bots/headless.js', R));
const level = JSON.parse(fs.readFileSync(new URL('game/content/map/ardenmere.json', R), 'utf8'));
const m = createHeadlessMatch({ level, seed: 2, difficulty: 'normal', size: 5 });
function sizes(root) {
  const out = new Map(), seen = new WeakSet();
  const walk = (o, p, d) => {
    if (!o || typeof o !== 'object' || seen.has(o) || d > 7) return;
    seen.add(o);
    if (ArrayBuffer.isView(o)) return;
    if (Array.isArray(o)) { out.set(p, o.length); for (let i = 0; i < Math.min(o.length, 3); i++) walk(o[i], p + '[]', d + 1); return; }
    if (o instanceof Map || o instanceof Set) { out.set(p, o.size); let i = 0; for (const v of o.values()) { if (i++ > 2) break; walk(v, p + '{}', d + 1); } return; }
    for (const k of Object.keys(o)) walk(o[k], p + '.' + k, d + 1);
  };
  walk(root, 'm', 0);
  return out;
}
m.step(1800); const a = sizes(m);
m.step(30000); const b = sizes(m);
const rows = [];
for (const [k, v] of b) { const u = a.get(k) ?? 0; if (v - u > 200) rows.push([k, u, v]); }
rows.sort((x, y) => (y[2] - y[1]) - (x[2] - x[1]));
console.log(rows.slice(0, 25).map((r) => r.join('  ')).join('\n'));
