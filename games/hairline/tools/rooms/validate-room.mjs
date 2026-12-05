// Validate hairline.room/1 files. Names the door id on a door error.
//   node games/hairline/tools/rooms/validate-room.mjs <room.json> [more.json ...]
// A file may hold one room, or an array of rooms. Exit code 1 if any room has an error.
import fs from 'node:fs';
import { validateRoom, formatIssues } from '../lib/room-validate.js';

const files = process.argv.slice(2);
if (!files.length) { console.log('usage: validate-room.mjs <room.json> ...'); process.exit(2); }
let bad = 0;
for (const f of files) {
  let data;
  try { data = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { console.log(`${f}: cannot read: ${e.message}`); bad++; continue; }
  for (const room of Array.isArray(data) ? data : [data]) {
    const res = validateRoom(room);
    console.log(`${res.ok ? 'OK   ' : 'FAIL '} ${f} ${room && room.id ? room.id : ''}  (${res.errors.length} errors, ${res.warnings.length} warnings)`);
    for (const l of formatIssues(res)) console.log('  ' + l);
    if (!res.ok) bad++;
  }
}
process.exit(bad ? 1 : 0);
