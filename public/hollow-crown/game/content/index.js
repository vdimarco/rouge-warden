// All game content in one place (ARCHITECTURE 8, 8.1). Package G3.
// simContent() gives createSimContext its { abilities, statuses, kinds }: kinds by id from HEROES, UNITS,
// STRUCTURES (their .kind fields) and EXTRA_KINDS.
export * from './heroes.js';
export * from './abilities.js';
export * from './items.js';
export * from './units.js';
export * from './structures.js';
export * from './economy.js';
export * from './scale.js';
export * from './places.js';
export * from './moods.js';
export * from './weather.js';
export * from './palettes.js';
import { HEROES } from './heroes.js';
import { ABILITIES, STATUSES } from './abilities.js';
import { UNITS, EXTRA_KINDS } from './units.js';
import { STRUCTURES } from './structures.js';

export function simContent() {
  const kinds = {};
  for (const t of [HEROES, UNITS, STRUCTURES]) for (const id in t) if (t[id].kind) kinds[id] = t[id].kind;
  for (const id in EXTRA_KINDS) kinds[id] = EXTRA_KINDS[id];
  return { abilities: ABILITIES, statuses: STATUSES, kinds };
}
