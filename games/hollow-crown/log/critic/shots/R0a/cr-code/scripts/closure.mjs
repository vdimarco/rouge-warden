import fs from 'node:fs'; import path from 'node:path';
const start = process.argv.slice(2);
const seen = new Set();
function go(f) { if (seen.has(f)) return; seen.add(f); const s = fs.readFileSync(f, 'utf8'); for (const m of s.matchAll(/(?:import|export)\s[^;]*?from\s*['"](\.[^'"]+)['"]/g)) go(path.resolve(path.dirname(f), m[1])); }
for (const s of start) go(path.resolve(s));
const list = [...seen].map((f) => path.relative('/home/user/rouge-warden/public/hollow-crown', f));
console.log(list.length, 'modules;', list.filter((f) => /engine\/(gl|render|light)\//.test(f)).length, 'GPU-folder modules:', list.filter((f) => /engine\/(gl|render|light)\//.test(f)).join(' '));
