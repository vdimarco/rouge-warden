// Rebuild game/content/map/ardenmere.json from the generator and the nav patches, in order (R4 P4F).
// node games/hollow-crown/tools/map/rebuild.mjs [--check]
//   1 build-map.mjs buildMap()      layers, entities, lights, props
//   2 smooth.mjs smoothSpots()      the R3 playtest pockets (R4 P4F)
//   3 ../nav/pockets.mjs            strips between buildings and walls blocked (P3D)
//   4 ../nav/widen.mjs              the two narrow jungle ways widened (P3D fix)
// Without step 2 this gives the R3 layers bit for bit (checked when P4F made it).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMap } from './build-map.mjs';
import { smoothSpots, SPOTS } from './smooth.mjs';
import { fillPockets, radiusOfStructures } from '../nav/pockets.mjs';
import { widenWays, WAYS } from '../nav/widen.mjs';

const R = new URL('../../../../public/hollow-crown/', import.meta.url);
const { encodeLevel, parseLevel, validate } = await import(new URL('engine/level/index.js', R));
const C = await import(new URL('game/content/index.js', R));
const { MATERIALS } = await import(new URL('engine/light/ramps.js', R));
const OUT = fileURLToPath(new URL('game/content/map/ardenmere.json', R));

export function rebuild({ smooth = true } = {}) {
  const { level } = buildMap();
  const radiusOf = radiusOfStructures(C);
  const bodies = level.entities.map((e) => ({ at: e.at, r: radiusOf(e.prefab) })).filter((b) => b.r > 0);
  const opened = smooth ? smoothSpots(level, SPOTS, level.props, bodies, { water: MATERIALS.water }) : 0;
  const pockets = fillPockets(level, radiusOf);
  const widened = widenWays(level, WAYS, level.props);
  return { level, opened, pockets, widened };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const t = Date.now();
  const r = rebuild({ smooth: !process.argv.includes('--no-smooth') });
  const json = encodeLevel(r.level), text = JSON.stringify(json), errors = validate(parseLevel(json));
  console.log(`rebuilt in ${Date.now() - t} ms: ${text.length} bytes; smooth opened ${r.opened}, pockets blocked ${r.pockets}, ways opened ${r.widened}; ${r.level.props.length} props, ${r.level.lights.length} lights`);
  if (errors.length) { console.error('validate:\n  ' + errors.join('\n  ')); process.exit(1); }
  if (!process.argv.includes('--check')) { fs.writeFileSync(OUT, text); console.log('wrote ' + path.relative(process.cwd(), OUT)); }
}
