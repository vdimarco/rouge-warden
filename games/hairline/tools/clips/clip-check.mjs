// Clip check from the shell. Loop error per clip (RIG.md check 7), the max joint error, PASS or FAIL.
//   node games/hairline/tools/clips/clip-check.mjs <rig.json> [more.json ...]
// Exit code 1 when any clip fails.
import fs from 'node:fs';
import { clipReport } from '../lib/clipcheck-node.mjs';

let bad = 0;
for (const f of process.argv.slice(2)) {
  const rep = clipReport(JSON.parse(fs.readFileSync(f, 'utf8')));
  console.log(`rig ${rep.rig}  (${f})`);
  if (rep.fatal) { console.log(`  FAIL rig check ${rep.fatal.check}: ${rep.fatal.message}`); bad++; continue; }
  for (const c of rep.clips) {
    const tag = c.pass ? 'PASS' : 'FAIL';
    console.log(`  ${tag} ${c.id.padEnd(14)} ${c.loop ? 'loop ' : 'once '} ${String(c.frames).padStart(3)}f @${c.fps}  max joint error ${c.maxDeg.toFixed(2)} deg${c.worstBone ? ' (' + c.worstBone + ')' : ''}${c.reason ? '  ' + c.reason : ''}`);
    if (!c.pass) bad++;
  }
}
if (!process.argv[2]) { console.log('usage: clip-check.mjs <rig.json> ...'); process.exit(2); }
process.exit(bad ? 1 : 0);
