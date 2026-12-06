import fs from 'node:fs'; import path from 'node:path';
const root = '/home/user/rouge-warden/public/hollow-crown';
const files = []; (function walk(d){ for (const e of fs.readdirSync(d,{withFileTypes:true})) { const p=path.join(d,e.name); if(e.isDirectory()) walk(p); else if(p.endsWith('.js')) files.push(p);} })(root+'/engine');
// unused local functions: declared with `function name` (not exported) and name appears once in file
for (const f of files) {
  const s = fs.readFileSync(f,'utf8');
  for (const m of s.matchAll(/^(?!export)\s*(?:async\s+)?function\s+([A-Za-z0-9_$]+)/gm)) {
    const n = m[1]; const c = (s.match(new RegExp('\\b'+n.replace('$','\\$')+'\\b','g'))||[]).length;
    if (c === 1) console.log('unused local fn', path.relative(root,f), n);
  }
  for (const m of s.matchAll(/^const\s+([A-Za-z0-9_$]+)\s*=/gm)) {
    const n = m[1]; const c = (s.match(new RegExp('\\b'+n.replace('$','\\$')+'\\b','g'))||[]).length;
    if (c === 1) console.log('unused local const', path.relative(root,f), n);
  }
}
// exported names never used outside their own file anywhere in public/hollow-crown, qa/hollow-crown, games/hollow-crown/tools
const all = []; for (const d of [root, '/home/user/rouge-warden/qa/hollow-crown', '/home/user/rouge-warden/games/hollow-crown/tools']) (function walk(d){ for (const e of fs.readdirSync(d,{withFileTypes:true})) { const p=path.join(d,e.name); if(e.isDirectory()) { if (e.name!=='node_modules') walk(p);} else if(/\.(m?js|html)$/.test(p)) all.push([p, fs.readFileSync(p,'utf8')]);} })(d);
let n=0;
for (const f of files) {
  if (f.endsWith('index.js')) continue;
  const s = fs.readFileSync(f,'utf8');
  for (const m of s.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|class)\s+([A-Za-z0-9_$]+)/gm)) {
    const name = m[1]; const re = new RegExp('\\b'+name+'\\b');
    const used = all.some(([p, src]) => p !== f && re.test(src.replace(/^export\s*\{[^}]*\}\s*from[^\n]*/gm, '')));
    const usedSelf = (s.match(new RegExp('\\b'+name+'\\b','g'))||[]).length > 1;
    if (!used && !usedSelf) { console.log('export used nowhere', path.relative(root,f), name); n++; }
  }
}
console.log('total unused exports', n);
