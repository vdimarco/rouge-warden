import fs from 'node:fs'; import path from 'node:path';
const root = process.argv[2];
const files = [];
(function walk(d){ for (const e of fs.readdirSync(d,{withFileTypes:true})) { const p=path.join(d,e.name); if(e.isDirectory()) walk(p); else if(p.endsWith('.js')) files.push(p);} })(root);
const g = new Map();
for (const f of files) {
  const src = fs.readFileSync(f,'utf8');
  const deps = [...src.matchAll(/(?:import|export)\s[^;]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)].map(m=>m[1]||m[2]);
  g.set(f, deps.map(d=> d.startsWith('.') ? path.resolve(path.dirname(f), d) : 'EXT:'+d));
}
const ext=[...g].flatMap(([f,ds])=>ds.filter(d=>d.startsWith('EXT:')).map(d=>f+' '+d)); console.log('external:', ext);
const missing=[...g].flatMap(([f,ds])=>ds.filter(d=>!d.startsWith('EXT:')&&!fs.existsSync(d)).map(d=>path.relative(root,f)+' -> '+path.relative(root,d))); console.log('missing targets:', missing);
// cycles
const color=new Map(); const cycles=[]; const stack=[];
function dfs(u){ color.set(u,1); stack.push(u); for(const v of g.get(u)||[]){ if(!g.has(v)) continue; if(color.get(v)===1){ cycles.push(stack.slice(stack.indexOf(v)).concat(v).map(x=>path.relative(root,x)).join(' -> ')); } else if(!color.get(v)) dfs(v);} stack.pop(); color.set(u,2);}
for(const f of g.keys()) if(!color.get(f)) dfs(f);
console.log('cycles:', cycles.length); cycles.slice(0,20).forEach(c=>console.log('  '+c));
// folder-level cycles
const fg=new Map(); const fold=f=>path.relative(root,f).split(path.sep).slice(0,2).join('/');
for(const [f,ds] of g) for(const d of ds){ if(d.startsWith('EXT:'))continue; const a=fold(f), b=fold(d); if(a!==b){ if(!fg.has(a)) fg.set(a,new Set()); fg.get(a).add(b);} }
for(const [a,bs] of fg) console.log('dep', a, '->', [...bs].join(', '));
