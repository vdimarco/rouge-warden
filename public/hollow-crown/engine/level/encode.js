// Level object back to its JSON form (the inverse of parseLevel). Layers become 'rle:' strings.
import { rle } from './rle.js';
import { FORMAT, VERSION, LAYERS } from './load.js';

const LISTS = ['lanes', 'bases', 'entities', 'lights', 'props', 'zones'];
const OWN = new Set(['format', 'version', 'id', 'size', 'navCell', 'w', 'h', 'layers', 'palette', 'sun', ...LISTS]);
const clone = (v) => JSON.parse(JSON.stringify(v));

export function encodeLevel(level) {
  const json = { format: FORMAT, version: VERSION, id: level.id, size: [level.size[0], level.size[1]], navCell: level.navCell, layers: {} };
  for (const k of LAYERS) if (level.layers[k]) json.layers[k] = 'rle:' + rle(level.layers[k]);
  if (level.palette !== undefined) json.palette = level.palette;
  if (level.sun !== undefined) json.sun = clone(level.sun);
  for (const k of LISTS) json[k] = clone(level[k] ?? []);
  for (const k of Object.keys(level)) if (!OWN.has(k)) json[k] = clone(level[k]);
  return json;
}
