// Write the built-in rigs as JSON for the tools (viewer reads rigs/index.json).
// Run: node public/hairline/engine/content/export-rigs.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { RIG_IDS, getRigData } from '../anim/index.js';

const dir = new URL('./rigs/', import.meta.url);
mkdirSync(dir, { recursive: true });
for (const id of RIG_IDS) writeFileSync(new URL(id + '.json', dir), JSON.stringify(getRigData(id)));
writeFileSync(new URL('index.json', dir), JSON.stringify(RIG_IDS));
console.log('rigs written:', RIG_IDS.join(' '));
