// Rig data index. Merges each rig with its clips. Plain data, no logic beyond the merge.

import heroSide from './rig_hero_side.js';
import heroTop from './rig_hero_top.js';
import hero3d from './rig_hero_3d.js';
import killer, { KILLER_PARTICLE_TOP, KILLER_PARTICLE_TQ } from './rig_killer_particle.js';
import viaVoid, { VIA_VOID_TOP, VIA_VOID_TQ } from './rig_via_void.js';
import seu, { SEU_STRIKE_SIDE } from './rig_seu_strike.js';
import hot from './rig_hot_carrier.js';
import latch from './rig_latchup.js';
import latchTq from './rig_latchup_tq.js';
import { HERO_SIDE_CLIPS, HERO_TOP_CLIPS, HERO_3D_CLIPS } from './clips_hero.js';
import { KILLER_PARTICLE_CLIPS, VIA_VOID_CLIPS, SEU_STRIKE_CLIPS, HOT_CARRIER_CLIPS, LATCHUP_CLIPS, LATCHUP_TQ_CLIPS } from './clips_enemies.js';

const BASE = [
  [heroSide, HERO_SIDE_CLIPS], [heroTop, HERO_TOP_CLIPS], [hero3d, HERO_3D_CLIPS],
  [killer, KILLER_PARTICLE_CLIPS], [viaVoid, VIA_VOID_CLIPS], [seu, SEU_STRIKE_CLIPS],
  [hot, HOT_CARRIER_CLIPS], [latch, LATCHUP_CLIPS],
  // Round 6: the entries of an enemy for the other views. They share the clips of the type.
  [KILLER_PARTICLE_TOP, KILLER_PARTICLE_CLIPS], [KILLER_PARTICLE_TQ, KILLER_PARTICLE_CLIPS],
  [VIA_VOID_TOP, VIA_VOID_CLIPS], [VIA_VOID_TQ, VIA_VOID_CLIPS], [SEU_STRIKE_SIDE, SEU_STRIKE_CLIPS],
  [latchTq, LATCHUP_TQ_CLIPS],
];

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
// Round 6: the rig of each enemy type in each view ('side', 'plan', 'solid'). views/actors.js reads this.
// The hot carrier is one flat drawing that actors.js turns to its motion in each view's projection. The SEU strike is a
// disc of light that faces the camera: one drawing in two view maths.
export const VIEW_RIGS = Object.freeze({
  killer_particle: Object.freeze({ side: 'killer_particle', plan: 'killer_particle_top', solid: 'killer_particle_tq' }),
  via_void: Object.freeze({ side: 'via_void', plan: 'via_void_top', solid: 'via_void_tq' }),
  seu_strike: Object.freeze({ side: 'seu_strike_side', plan: 'seu_strike', solid: 'seu_strike_side' }),
  hot_carrier: Object.freeze({ side: 'hot_carrier', plan: 'hot_carrier', solid: 'hot_carrier' }),
  latchup: Object.freeze({ side: 'latchup', plan: 'latchup', solid: 'latchup_tq' }),
});
