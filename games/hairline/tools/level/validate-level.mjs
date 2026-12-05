// Level validator: reachability (fixed point), orphan rooms, key behind its own lock, softlock, golden seed.
//   node games/hairline/tools/level/validate-level.mjs <level.json> [more.json ...]
//   node games/hairline/tools/level/validate-level.mjs --build <module.mjs> --lot <id> --slot <n>
//     The module exports build(lot, slot) -> level. The tool builds it twice (golden check), validates it, and
//     checks that the next slot gives a different level.
// Each room is also checked with the room validator. Exit code 1 on any error.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateLevel, checkGolden, levelHash } from '../lib/level.js';
import { validateRoom } from '../lib/room-validate.js';

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : undefined; };
let bad = 0;

function report(name, level) {
  const res = validateLevel(level);
  let errs = res.errors.length;
  const roomIssues = [];
  for (const r of level.rooms || []) {
    const rr = validateRoom(r);
    for (const i of rr.errors) { roomIssues.push(`room ${r.id}: ${i.code}: ${i.msg}`); errs++; }
  }
  console.log(`${errs ? 'FAIL' : 'OK  '} ${name}  rooms ${(level.rooms || []).length}, reached ${res.reached ? res.reached.length : 0}, abilities ${res.abilities ? res.abilities.join(',') : '-'}, hash ${levelHash(level)}`);
  for (const i of res.issues) console.log(`  ${i.severity === 'error' ? 'ERROR' : 'warn '} ${i.code}${i.room ? ' [room ' + i.room + (i.door ? ', door ' + i.door : '') + ']' : ''}: ${i.msg}`);
  for (const l of roomIssues) console.log('  ERROR ' + l);
  if (errs) bad++;
}

if (opt('build')) {
  const mod = await import(pathToFileURL(path.resolve(opt('build'))).href);
  const lot = opt('lot') || 'LOT-A', slot = Number(opt('slot') || 1);
  const gold = checkGolden(mod.build, lot, slot);
  console.log(`${gold.same ? 'OK  ' : 'FAIL'} golden seed ${lot} slot ${slot}: ${gold.hash} / ${gold.hash2}`);
  console.log(`${gold.slotDiffers ? 'OK  ' : 'FAIL'} slot ${slot + 1} differs: ${gold.hashNextSlot}`);
  if (!gold.same || !gold.slotDiffers) bad++;
  report(`${lot}#${slot}`, mod.build(lot, slot));
} else {
  const files = argv.filter((a) => !a.startsWith('--'));
  if (!files.length) { console.log('usage: validate-level.mjs <level.json> ... | --build <module> --lot <id> --slot <n>'); process.exit(2); }
  for (const f of files) report(f, JSON.parse(fs.readFileSync(f, 'utf8')));
}
process.exit(bad ? 1 : 0);
