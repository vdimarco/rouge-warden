// Ability effects, package G6. ABILITY_FX[id] = effect data (ARCHITECTURE 4.6), one file per hero.
// Ids: `<hero>.q|w|e|r` (the sim `cast` ability id), plus helper effects named `<id>:<part>`
// (shots, hits, landings, windups).
import { BRANNOC_FX } from './brannoc.js';
import { SELA_FX } from './sela.js';
import { ORIEL_FX } from './oriel.js';
import { MIRROW_FX } from './mirrow.js';
import { GORRUM_FX } from './gorrum.js';
import { WREN_FX } from './wren.js';
import { PELL_FX } from './pell.js';
import { HESPER_FX } from './hesper.js';
import { FENNA_FX } from './fenna.js';
import { OSSERY_FX } from './ossery.js';
import { withAims } from './aim.js';

// withAims adds each active ability's windup ground mark (`<id>:windup`, P4B; see aim.js).
export const ABILITY_FX = withAims({ ...BRANNOC_FX, ...SELA_FX, ...ORIEL_FX, ...MIRROW_FX, ...GORRUM_FX, ...WREN_FX, ...PELL_FX, ...HESPER_FX, ...FENNA_FX, ...OSSERY_FX });
