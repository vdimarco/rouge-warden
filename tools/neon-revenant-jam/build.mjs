// Builds the OpenGame Jam copy of Neon Revenant: a folder and a ZIP with index.html at the root.
// The jam copy is the arcade game without the arcade: no game switcher, no arcade analytics and no
// play-test recorder (the jam bans tracking), and every path is relative, so the ZIP runs from any folder
// and with no network.
//
// Once: npm install in tools/neon-revenant-jam (esbuild, which bundles the game's modules into one file).
//
//   node tools/neon-revenant-jam/build.mjs          -> dist/neon-revenant-jam/ and dist/neon-revenant-jam.zip
//   node tools/neon-revenant-jam/build.mjs --no-zip -> the folder only
//
// Then check it: node tools/neon-revenant-jam/check.mjs
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { buildSync } from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const GAME = join(ROOT, 'public/neon-revenant');
const QUIET = join(ROOT, 'public/arcade/quiet.js');
export const OUT = join(ROOT, 'dist/neon-revenant-jam');
export const ZIP = join(ROOT, 'dist/neon-revenant-jam.zip');

/** Cut one piece out of the page. A piece that is not there means the arcade page changed: stop, do not ship a half-cleaned page. */
function cut(html, piece, what, replacement = '') {
  if (!html.includes(piece)) throw new Error(`jam build: the arcade page no longer has ${what}. Update build.mjs.`);
  return html.replace(piece, replacement);
}
function cutRe(html, re, what, replacement = '') {
  if (!re.test(html)) throw new Error(`jam build: the arcade page no longer has ${what}. Update build.mjs.`);
  return html.replace(re, replacement);
}

export function jamPage(html) {
  html = cut(html, '<script src="/arcade/quiet.js"></script>', 'the quiet script', '<script src="./quiet.js"></script>');
  html = cut(html, '<title>NEON REVENANT · Cottage Arcade</title>', 'the arcade title', '<title>NEON REVENANT</title>');
  // Social cards point at the arcade's address. The jam page has its own listing, so drop them.
  html = cutRe(html, /\n<meta property="og:[^\n]*>(\n<meta (property="og:|name="twitter:)[^\n]*>)*/, 'the social card tags');
  html = cut(html, '<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml">\n', 'the arcade icon');
  // The arcade's game switcher: its styles, the address fix, the script, the button and the script that drives it.
  html = cutRe(html, /\n  \/\* The arcade's game switcher button:[\s\S]*?\n  \}\n(?=<\/style>)/, "the switcher's styles", '\n');
  html = cutRe(html, /<script>\n  \/\/ Give the address its trailing slash[\s\S]*?<\/script>\n/, 'the address fix');
  html = cut(html, '<script src="/arcade/switch.js"></script>\n', 'the switcher script');
  html = cut(html, '<button id="games" type="button" aria-label="Switch game" data-switch><span>GAMES</span></button>\n', 'the GAMES button');
  html = cutRe(html, /<script>\n  \(\(\) => \{\n    const button = document.getElementById\('games'\);[\s\S]*?<\/script>\n/, "the button's script");
  html = cutRe(html, /<!-- Absolute, so the game also loads[^\n]*\n<script type="module" src="\/neon-revenant\/src\/main.js"><\/script>/,
    'the game script', '<script src="./src/pack.js"></script>\n<script type="module" src="./src/main.js"></script>');
  // No tracking in the jam build.
  html = cut(html, '<script src="/arcade/analytics.js" data-game="neon-revenant"></script>\n', 'the analytics script');
  html = cutRe(html, /<!-- Records a run for review[^\n]*\n<script src="\/neon-revenant\/playtest.js" defer><\/script>\n/, 'the play-test recorder');
  return html;
}

export function build({ zip = true } = {}) {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  cpSync(join(GAME, 'src'), join(OUT, 'src'), { recursive: true });
  // The quiet script's own notes name its arcade path. Point them at the jam copy.
  writeFileSync(join(OUT, 'quiet.js'), readFileSync(QUIET, 'utf8').replaceAll('/arcade/quiet.js', './quiet.js'));
  writeFileSync(join(OUT, 'index.html'), jamPage(readFileSync(join(GAME, 'index.html'), 'utf8')));
  writeFileSync(join(OUT, 'src', 'pack.js'), dataPack(join(OUT, 'src')));
  bundle(join(OUT, 'src'));
  if (zip) {
    rmSync(ZIP, { force: true });
    // -X: no extra file attributes, -9: smallest. Run inside the folder so index.html sits at the ZIP's root.
    execFileSync('zip', ['-q', '-r', '-X', '-9', ZIP, '.'], { cwd: OUT });
  }
  return { files: countFiles(OUT), bytes: sizeOf(OUT), zipBytes: zip ? statSync(ZIP).size : 0 };
}

/**
 * Every data file in one classic script: globalThis.__NR_PACK = { 'data/x/y.json': '<minified JSON>' }. main.js
 * getJson reads it before it fetches, so the game makes one request for its data instead of one per file (about
 * 190). The files stay in the ZIP as well: a path the pack lacks is still fetched.
 */
export function dataPack(srcDir) {
  const pack = {};
  walk(join(srcDir, 'data'), (p) => {
    if (!p.endsWith('.json')) return;
    const key = p.slice(srcDir.length + 1).split('\\').join('/');
    pack[key] = JSON.stringify(JSON.parse(readFileSync(p, 'utf8')));
  });
  return '// Generated by tools/neon-revenant-jam/build.mjs: the game\'s data files, read by main.js getJson.\n' +
    'globalThis.__NR_PACK = ' + JSON.stringify(pack) + ';\n';
}

/** Files of src/ that stay beside the bundle: the data pack and the audio worker, which runs as its own script. */
export const KEEP_JS = Object.freeze(['main.js', 'pack.js', 'audio/scheduler.worker.js']);
const WORKER_SPEC = "'./scheduler.worker.js'";

/**
 * The game's ~118 modules as one file, src/main.js, in place of the module it starts from, so the page makes one
 * request for its code. It stays in src/, so main.js's data paths (relative to its own address) are unchanged.
 * The worker is found relative to audio/music.js in the source; in the bundle that address is src/, so its path
 * gets the audio/ folder. Every other .js in src/ is removed.
 */
export function bundle(srcDir) {
  const entry = join(srcDir, 'main.js');
  const r = buildSync({
    entryPoints: [entry], outfile: entry, allowOverwrite: true, bundle: true, format: 'esm', minify: true,
    target: 'es2020', legalComments: 'none', logLevel: 'silent', write: false,
  });
  let code = r.outputFiles[0].text;
  const n = code.split(WORKER_SPEC).length - 1 + code.split(WORKER_SPEC.replaceAll("'", '"')).length - 1;
  if (n !== 1) throw new Error(`jam build: expected the audio worker's path once in the bundle, found ${n}. Update build.mjs.`);
  code = code.replace(WORKER_SPEC, "'./audio/scheduler.worker.js'").replace(WORKER_SPEC.replaceAll("'", '"'), '"./audio/scheduler.worker.js"');
  writeFileSync(entry, code);
  walk(srcDir, (p) => {
    if (!p.endsWith('.js')) return;
    const r2 = p.slice(srcDir.length + 1).split('\\').join('/');
    if (!KEEP_JS.includes(r2)) rmSync(p);
  });
  // Folders left with nothing in them go too.
  const prune = (dir) => {
    for (const name of readdirSync(dir)) { const p = join(dir, name); if (statSync(p).isDirectory()) prune(p); }
    if (dir !== srcDir && readdirSync(dir).length === 0) rmSync(dir, { recursive: true });
  };
  prune(srcDir);
}

function walk(dir, fn) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, fn); else fn(p);
  }
}
function countFiles(dir) { let n = 0; walk(dir, () => n++); return n; }
function sizeOf(dir) { let n = 0; walk(dir, (p) => { n += statSync(p).size; }); return n; }

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!existsSync(GAME)) throw new Error('no public/neon-revenant');
  const r = build({ zip: !process.argv.includes('--no-zip') });
  const mb = (b) => (b / 1048576).toFixed(2) + ' MB';
  console.log(`jam build: ${r.files} files, ${mb(r.bytes)}${r.zipBytes ? `, ZIP ${mb(r.zipBytes)}` : ''}`);
  console.log(`  ${OUT}`);
  if (r.zipBytes) console.log(`  ${ZIP}`);
}
