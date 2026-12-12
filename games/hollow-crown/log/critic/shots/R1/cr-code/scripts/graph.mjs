// CR-code R1: import graph of public/hollow-crown: non-relative imports, missing targets, cycles.
import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(process.argv[2]);
const files = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } })(ROOT);
const g = new Map(); let ext = [], missing = [];
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '');
  const deps = [];
  for (const m of s.matchAll(/(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s*['"]([^'"]+)['"]/gm)) {
    const spec = m[1] || m[2] || m[3]; if (!spec) continue;
    if (!spec.startsWith('.')) { ext.push(`${path.relative(ROOT, f)} -> ${spec}`); continue; }
    const t = path.resolve(path.dirname(f), spec); if (!fs.existsSync(t)) missing.push(`${path.relative(ROOT, f)} -> ${spec}`); else deps.push(t);
  }
  g.set(f, deps);
}
const cycles = []; const state = new Map(); const stack = [];
function dfs(u) { state.set(u, 1); stack.push(u); for (const v of g.get(u) || []) { if (state.get(v) === 1) cycles.push(stack.slice(stack.indexOf(v)).concat(v).map((p) => path.relative(ROOT, p)).join(' -> ')); else if (!state.get(v)) dfs(v); } stack.pop(); state.set(u, 2); }
for (const f of files) if (!state.get(f)) dfs(f);
console.log(`${files.length} modules; non-relative imports ${ext.length}; missing targets ${missing.length}; cycles ${cycles.length}`);
for (const x of [...ext, ...missing, ...cycles].slice(0, 20)) console.log('  ' + x);
