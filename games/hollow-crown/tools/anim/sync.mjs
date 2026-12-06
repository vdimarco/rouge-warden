// Copies every pose table design/anim/*.json into the game (ARCHITECTURE 4.4): the browser cannot read design/.
// Writes public/hollow-crown/game/content/anim/index.json with the file list, removes copies whose source
// is gone, and runs check_anim.py on each table. Exit 1 when a check fails.
// Run: node games/hollow-crown/tools/anim/sync.mjs
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '../../../..');
const SRC = path.join(ROOT, 'games/hollow-crown/design/anim');
const DST = path.join(ROOT, 'public/hollow-crown/game/content/anim');
const CHECK = path.join(here, 'check_anim.py');

export function sync({ quiet = false } = {}) {
  const log = quiet ? () => {} : console.log;
  fs.mkdirSync(DST, { recursive: true });
  const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.json')).sort();
  let failed = 0;
  for (const f of files) {
    const src = path.join(SRC, f);
    JSON.parse(fs.readFileSync(src, 'utf8')); // fail early on broken JSON
    const r = spawnSync('python3', ['-I', CHECK, src], { encoding: 'utf8' });
    const out = (r.stdout + r.stderr).trim();
    if (r.status !== 0) { failed++; console.error(`check failed: ${f}\n${out}`); }
    else log(out.split('\n').pop());
    fs.copyFileSync(src, path.join(DST, f));
  }
  for (const f of fs.readdirSync(DST)) {
    if (f.endsWith('.json') && f !== 'index.json' && !files.includes(f)) { fs.unlinkSync(path.join(DST, f)); log('removed stale copy', f); }
  }
  const index = { note: 'Synced copies of games/hollow-crown/design/anim/*.json. Do not edit; run games/hollow-crown/tools/anim/sync.mjs.', files };
  fs.writeFileSync(path.join(DST, 'index.json'), JSON.stringify(index, null, 1) + '\n');
  log(`synced ${files.length} tables to ${path.relative(ROOT, DST)}: ${files.join(', ')}`);
  return { files, failed };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { failed } = sync();
  process.exit(failed ? 1 : 0);
}
