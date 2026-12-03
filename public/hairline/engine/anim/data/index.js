// Rig data index. Merges each rig with its clips. Plain data, no logic beyond the merge.

import heroSide from './rig_hero_side.js';
import heroTop from './rig_hero_top.js';
import hero3d from './rig_hero_3d.js';
import killer from './rig_killer_particle.js';
import viaVoid from './rig_via_void.js';
import seu from './rig_seu_strike.js';
import hot from './rig_hot_carrier.js';
import latch from './rig_latchup.js';
import { HERO_SIDE_CLIPS, HERO_TOP_CLIPS, HERO_3D_CLIPS } from './clips_hero.js';
import { KILLER_PARTICLE_CLIPS, VIA_VOID_CLIPS, SEU_STRIKE_CLIPS, HOT_CARRIER_CLIPS, LATCHUP_CLIPS } from './clips_enemies.js';

const BASE = [
  [heroSide, HERO_SIDE_CLIPS], [heroTop, HERO_TOP_CLIPS], [hero3d, HERO_3D_CLIPS],
  [killer, KILLER_PARTICLE_CLIPS], [viaVoid, VIA_VOID_CLIPS], [seu, SEU_STRIKE_CLIPS],
  [hot, HOT_CLIPS()], [latch, LATCHUP_CLIPS],
];
function HOT_CLIPS() { return HOT_CARRIER_CLIPS; }

export const RIG_IDS = BASE.map(([r]) => r.id);

// A fresh copy of one rig's JSON with its clips. Safe to edit.
export function getRigData(id) {
  const e = BASE.find(([r]) => r.id === id);
  if (!e) throw new Error('no rig data ' + id);
  return { ...JSON.parse(JSON.stringify(e[0])), clips: JSON.parse(JSON.stringify(e[1])) };
}

// Which rig each game object uses, by view. The integrator reads this.
export const HERO_RIGS = { side: 'hero_side', top: 'hero_top', '3d': 'hero_3d' };
export const ENEMY_RIGS = { E1: 'killer_particle', E2: 'via_void', E3: 'seu_strike', E4: 'hot_carrier' };
export const BOSS_RIGS = { B3: 'latchup' };
