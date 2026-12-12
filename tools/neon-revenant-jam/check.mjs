// Checks the OpenGame Jam build of Neon Revenant (run build.mjs first):
//  - the ZIP has index.html at its root, and the page loads its scripts by relative paths only;
//  - nothing in the build talks to the network: no arcade analytics, no play-test recorder, no absolute addresses;
//  - the game's code is one bundle (src/main.js) with no imports left, and every module it was built from, its
//    worker and every data file that the game loads at boot are accounted for;
//  - the build stays inside its size budget (the jam scores performance, and a small download starts fast).
//
//   node tools/neon-revenant-jam/check.mjs
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { OUT, ZIP, GAME, KEEP_JS } from './build.mjs';

/** Budgets in bytes. The ZIP is what a player downloads; the folder is what the browser may fetch. */
const BUDGET = { zip: 1.5 * 1048576, folder: 3 * 1048576 };

const fails = [];
const ok = [];
const check = (cond, pass, fail) => (cond ? ok.push(pass) : fails.push(fail));

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

if (!existsSync(OUT) || !existsSync(ZIP)) {
  console.error('No jam build. Run: node tools/neon-revenant-jam/build.mjs');
  process.exit(1);
}
const files = walk(OUT);
const rel = (p) => relative(OUT, p);

// 1. The ZIP: index.html at the root, the same files as the folder.
const listing = execFileSync('unzip', ['-Z1', ZIP], { encoding: 'utf8' }).split('\n').filter((l) => l && !l.endsWith('/'));
check(listing.includes('index.html'), 'ZIP has index.html at its root', 'ZIP has no index.html at its root');
check(listing.length === files.length, `ZIP holds all ${files.length} files`, `ZIP holds ${listing.length} files, the folder ${files.length}`);

// 2. The page: relative script paths only, none of the arcade's pieces.
const html = readFileSync(join(OUT, 'index.html'), 'utf8');
const srcs = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
const absolute = srcs.filter((s) => !s.startsWith('./'));
check(absolute.length === 0, `page loads ${srcs.length} scripts by relative paths`, `page loads absolute paths: ${absolute.join(', ')}`);
for (const s of srcs) check(existsSync(join(OUT, s)), `page script ${s} is in the build`, `page script ${s} is missing`);
check(!/id="games"|data-switch|Cottage Arcade/.test(html), 'page has no arcade switcher or arcade title', 'page still has arcade pieces');

// 3. No tracking and no network. The words the arcade's trackers use must not appear in any shipped file.
const BANNED = [/(^|[^\w.])\/arcade\//m, /analytics\.js/, /playtest\.js/, /posthog/i, /\bphc_[A-Za-z0-9]/, /navigator\.sendBeacon/, /new WebSocket/, /new EventSource/, /XMLHttpRequest/];
for (const f of files) {
  if (!/\.(js|html|json)$/.test(f)) continue;
  const text = readFileSync(f, 'utf8');
  for (const re of BANNED) if (re.test(text)) fails.push(`${rel(f)} contains ${re}`);
  // fetch() only of relative data: an absolute address in a fetch would need the network.
  for (const m of text.matchAll(/fetch\(\s*(['"`])(https?:|\/)/g)) fails.push(`${rel(f)} fetches an absolute address (${m[2]}...)`);
}
ok.push(`no tracking or network calls in ${files.length} files`);

// 4. The modules the bundle was built from: follow the source's imports from main.js, so a missing file fails here
// and not in a player's browser. Then the bundle itself: no import or export left, and its worker in the build.
const IMPORT_RE = /(?:^|[;\n}])\s*(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|(?:^|[;\n])\s*import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)/g;
const seen = new Set();
const missing = [];
const SRC = join(GAME, 'src');
const stack = [join(SRC, 'main.js')];
while (stack.length) {
  const f = stack.pop();
  if (seen.has(f)) continue;
  seen.add(f);
  const text = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const m of text.matchAll(IMPORT_RE)) {
    const spec = m[1] || m[2] || m[3] || m[4];
    if (!spec.startsWith('.')) { missing.push(`${relative(SRC, f)} imports a bare or absolute module "${spec}"`); continue; }
    const target = resolve(dirname(f), spec);
    if (!existsSync(target)) missing.push(`${relative(SRC, f)} imports ${spec}, which is not there`);
    else if (target.endsWith('.js')) stack.push(target);
  }
}
check(missing.length === 0, `all ${seen.size} source modules reached from main.js are there`, missing.join('\n  '));
const bundleText = readFileSync(join(OUT, 'src/main.js'), 'utf8');
const leftImports = [...bundleText.matchAll(/(?:^|[;}\n])\s*(?:import\s*(?:[\w{*][^;]*?from\s*)?["'][^"']+["']|export\s*[{*][^;]*?from\s*["'][^"']+["'])/g)];
check(leftImports.length === 0, 'the bundle has no imports left', `the bundle still imports: ${leftImports.slice(0, 3).map((m) => m[0].trim()).join(' | ')}`);
const urls = [...bundleText.matchAll(/new URL\(\s*["']([^"']+)["']\s*,\s*import\.meta\.url\s*\)/g)].map((m) => m[1]);
const badUrls = urls.filter((u) => !existsSync(resolve(OUT, 'src', u)));
check(urls.length > 0 && badUrls.length === 0, `the bundle's ${urls.length} file address(es) (the audio worker) are in the build`, 'the bundle points at missing files: ' + badUrls.join(', '));
const strayJs = files.filter((p) => p.endsWith('.js') && rel(p).startsWith('src/') && !KEEP_JS.includes(rel(p).slice(4)));
check(strayJs.length === 0, 'src/ holds only the bundle, the data pack and the worker', 'unbundled modules left in src/: ' + strayJs.slice(0, 5).map(rel).join(', '));

// Data files: every literal ./data path, and the lists the boot code fills in.
const main = readFileSync(join(SRC, 'main.js'), 'utf8');
const items = readFileSync(join(SRC, 'game/items.js'), 'utf8');
const listOf = (text, re) => { const m = text.match(re); return m ? [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]) : null; };
const dataMissing = [];
const want = (p) => { if (!existsSync(join(OUT, 'src', p))) dataMissing.push(p); };
for (const m of main.matchAll(/getJson\('(\.\/data\/[^']+)'\)/g)) want(m[1]);
const itemFiles = listOf(items, /ITEM_FILES = Object\.freeze\(\[([\s\S]*?)\]\)/);
const heroClips = listOf(main, /const HERO_CLIPS = \[([^\]]*)\]/);
check(!!itemFiles && !!heroClips, 'found the item and clip lists', 'could not read ITEM_FILES or HERO_CLIPS: update check.mjs');
for (const n of itemFiles || []) want(`./data/weapons/${n}.json`);
for (const n of heroClips || []) want(`./data/clips/hero/${n.toLowerCase()}.json`);
for (const m of main.matchAll(/\[([^\]]*)\]\.map\(\(n\) => getJson\(`\.\/data\/(\w+)\/\$\{n\}\.json`\)\)/g)) {
  for (const n of [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1])) want(`./data/${m[2]}/${n}.json`);
}
for (const m of main.matchAll(/for \(const f of \[([^\]]*)\]\) await loadBank\(await getJson\(`\.\/data\/(\w+)\/\$\{f\}\.json`\)/g)) {
  for (const n of [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1])) want(`./data/${m[2]}/${n}.json`);
}
check(dataMissing.length === 0, 'every data file the boot code loads is in the build', 'missing data: ' + dataMissing.join(', '));

// The data pack: one script before the game's, holding every data file exactly as the file reads.
const packSrc = existsSync(join(OUT, 'src/pack.js')) ? readFileSync(join(OUT, 'src/pack.js'), 'utf8') : '';
const packG = {};
try { new Function('globalThis', packSrc)(packG); } catch (e) { fails.push('src/pack.js does not run: ' + e.message); }
const pack = packG.__NR_PACK || {};
const dataFiles = files.filter((p) => p.endsWith('.json') && rel(p).startsWith('src/data/'));
const packBad = dataFiles.filter((p) => {
  const k = rel(p).slice(4);
  try { return typeof pack[k] !== 'string' || JSON.stringify(JSON.parse(pack[k])) !== JSON.stringify(JSON.parse(readFileSync(p, 'utf8'))); } catch (_) { return true; }
});
check(dataFiles.length > 0 && packBad.length === 0, `the data pack holds all ${dataFiles.length} data files`, 'data pack is missing or differs: ' + packBad.slice(0, 5).map(rel).join(', '));
check(html.indexOf('./src/pack.js') >= 0 && html.indexOf('./src/pack.js') < html.indexOf('./src/main.js'), 'the page loads the data pack before the game', 'the page does not load src/pack.js before src/main.js');
for (const f of files.filter((p) => p.endsWith('.json'))) {
  try { JSON.parse(readFileSync(f, 'utf8')); } catch (e) { fails.push(`${rel(f)} is not valid JSON: ${e.message}`); }
}

// 5. Size.
const zipBytes = statSync(ZIP).size;
const folderBytes = files.reduce((n, f) => n + statSync(f).size, 0);
const mb = (b) => (b / 1048576).toFixed(2) + ' MB';
check(zipBytes <= BUDGET.zip, `ZIP ${mb(zipBytes)} (budget ${mb(BUDGET.zip)})`, `ZIP ${mb(zipBytes)} is over its ${mb(BUDGET.zip)} budget`);
check(folderBytes <= BUDGET.folder, `folder ${mb(folderBytes)} (budget ${mb(BUDGET.folder)})`, `folder ${mb(folderBytes)} is over its ${mb(BUDGET.folder)} budget`);

for (const line of ok) console.log('ok   ' + line);
for (const line of fails) console.log('FAIL ' + line);
console.log(fails.length ? `\n${fails.length} failed` : '\njam build checks passed');
process.exit(fails.length ? 1 : 0);
