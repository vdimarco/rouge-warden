// Creep, monster and boss model recipes (package G2b). One recipe per file (ARCHITECTURE 4.1);
// parts.js holds small shared part helpers. IDS: the recipe ids GI expects. RECIPES[id] = the recipe.
import kilnguard from './kilnguard.js';
import sparkslinger from './sparkslinger.js';
import bellowsRam from './bellows-ram.js';
import barkling from './barkling.js';
import sporecaster from './sporecaster.js';
import geodeBeetle from './geode-beetle.js';
import thornback from './thornback.js';
import lampmoth from './lampmoth.js';
import cairnback from './cairnback.js';
import pebbling from './pebbling.js';
import mirefin from './mirefin.js';
import cindermaw from './cindermaw.js';

export const IDS = Object.freeze(['kilnguard', 'sparkslinger', 'bellows-ram', 'barkling', 'sporecaster', 'geode-beetle', 'thornback', 'lampmoth', 'cairnback', 'pebbling', 'mirefin', 'cindermaw']);
export const RECIPES = { kilnguard, sparkslinger, 'bellows-ram': bellowsRam, barkling, sporecaster, 'geode-beetle': geodeBeetle, thornback, lampmoth, cairnback, pebbling, mirefin, cindermaw };
