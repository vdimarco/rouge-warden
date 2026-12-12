// Pose tables for the wave-1 heroes (R5, P5A): writes games/hollow-crown/design/anim/heroes-3.json.
// No motion source exists (D5), so each new hero's table starts from the rig and clips of an existing
// hero with a similar body: Pell from Brannoc (melee swings, the leap), Hesper from Oriel (staff casts),
// Fenna from Wren (gliding robe, a channel loop), Ossery from Gorrum (a four-legged walker). The rig keeps
// the base joints and offsets (the model recipes in content/models/heroes/ are built on them); the
// clips are copied and renamed per ability slot, so the cast events land on the castPoint of each
// ability (kits.test checks it). P5E's animation pass can then re-key them per hero.
// Run: node games/hollow-crown/tools/heroes3/make_heroes_3.mjs, then node games/hollow-crown/tools/anim/sync.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.resolve(here, '../../design/anim');
const read = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const H1 = read('heroes-1.json'), H2 = read('heroes-2.json');

// clips: new name -> base clip name. Clips not listed are copied under their own name.
const HEROES = {
  pell: { from: [H1, 'brannoc'], role: 'Emberhold hero: mobile assassin, melee (BIBLE 4.8)', moveSpeed: 5.7,
    clips: { castQ: 'castW', castW: 'castQ', castE: 'castW', castR: 'castR' }, drop: ['attackHeat'],
    note: 'Brannoc rig and clips (stocky body, long two-hand pole). The weapon bone holds the flue brush; the kiln bone holds the soot sack.' },
  hesper: { from: [H1, 'oriel'], role: 'Emberhold hero: zone controller, ranged (BIBLE 4.9)', moveSpeed: 5.3,
    clips: { castQ: 'castE', castW: 'castW', castE: 'castQ', castR: 'castR' },
    note: 'Oriel rig and clips. The weapon bone holds the crucible ladle; the apron bone the leather apron.' },
  fenna: { from: [H2, 'wren'], role: 'Veilwood hero: support saver, ranged (BIBLE 4.10)', moveSpeed: 5.4,
    clips: {},
    note: 'Wren rig and clips (a robe that hides the feet; she glides). The weapon bone holds the spindle staff; the halo bone the ring of spools.' },
  ossery: { from: [H2, 'gorrum'], role: 'Veilwood hero: ranged siege (BIBLE 4.11)', moveSpeed: 5.1,
    clips: { castQ: 'castQ', castW: 'castE', castE: 'castW', castR: 'castR' }, drop: ['castQ_pull'],
    note: 'Gorrum rig and clips (a four-legged walker). The mossCap bone carries the seed mortar on the back.' },
};

const clone = (o) => JSON.parse(JSON.stringify(o));
const units = {};
for (const [id, h] of Object.entries(HEROES)) {
  const [table, baseId] = h.from;
  const base = table.units[baseId];
  const u = clone(base);
  u.role = h.role;
  u.moveSpeed = h.moveSpeed;
  u.basedOn = `${table.set}#${baseId}`;
  u.note = h.note + ' Provisional: copied clips, not keyed for this hero (D5, no motion source).';
  const clips = {};
  const renamed = new Set(Object.values(h.clips));
  for (const [name, c] of Object.entries(base.clips)) {
    if ((h.drop || []).includes(name)) continue;
    if (renamed.has(name) && !(name in h.clips)) continue; // moved to another slot name
    clips[name] = clone(c);
  }
  for (const [name, src] of Object.entries(h.clips)) clips[name] = { ...clone(base.clips[src]), notes: `from ${baseId} ${src}` };
  // R5 integration: a copied clip may name a dropped clip as next (ossery castQ -> castQ_pull). Drop that link.
  for (const c of Object.values(clips)) if (c.next && !(String(c.next).split(' ')[0] in clips)) delete c.next;
  u.clips = clips;
  units[id] = u;
}

const out = {
  version: 1, fps: 12, set: 'heroes-3', date: '2026-12-12',
  status: 'provisional: derived from heroes-1 and heroes-2 clips (no motion source, D5). See tools/heroes3/make_heroes_3.mjs.',
  conventions: H2.conventions,
  units,
};
fs.writeFileSync(path.join(DIR, 'heroes-3.json'), JSON.stringify(out, null, 1) + '\n');
console.log('wrote', path.relative(process.cwd(), path.join(DIR, 'heroes-3.json')), Object.keys(units).map((k) => `${k} (${Object.keys(units[k].clips).length} clips)`).join(', '));
