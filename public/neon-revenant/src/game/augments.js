// game/augments.js: passive abilities the hero picks, one of three, during a run. Lane LOOT.
//
// AUGMENTS[id] = { id, name, text, icon, stat(p)? }
//   name  the card title (upper case: the fonts have no lower case)
//   text  what it does, in four words or less (the card line)
//   icon  ui/icons.js ICON name
//   stat  sets fields on a freshly bound hero (game/player.js "lane LOOT" fields). Augments without
//         one act through game/loadout.js on hits, kills and damage taken (see the loadout header).
// rollOffer(seed, index, owned) -> three ids, the same for the same (seed, index, owned): an offer
// reopened after a reload shows the same cards.

import { hash2i } from '../contracts.js';

export const AUGMENTS = Object.freeze({
  twin_thrusters: { name: 'TWIN THRUSTERS', text: 'DOUBLE JUMP', icon: 'A_JUMP', stat(p) { p.doubleJump = true; } },
  phase_skates: { name: 'PHASE SKATES', text: 'AIR DASH X2, NO FALL', icon: 'A_DASH', stat(p) { p.airDash = true; p.airRollsMax = 2; } },
  leech_coil: { name: 'LEECH COIL', text: 'HITS HEAL YOU', icon: 'A_LEECH' },
  targeting_chip: { name: 'TARGETING CHIP', text: '+20% CRIT CHANCE', icon: 'A_CRIT' },
  arc_coupler: { name: 'ARC COUPLER', text: 'HITS ARC TO 2 MORE', icon: 'A_CHAIN' },
  volatile_core: { name: 'VOLATILE CORE', text: 'KILLS EXPLODE', icon: 'A_BOOM' },
  barbed_plating: { name: 'BARBED PLATING', text: 'MELEE HITS ON YOU HURT BACK', icon: 'A_THORNS' },
  mag_coil: { name: 'MAG COIL', text: 'PULLS LOOT, +25% BITS', icon: 'A_MAGNET' },
  fusion_cell: { name: 'FUSION CELL', text: 'ENERGY 2X FASTER', icon: 'A_ENERGY', stat(p) { p.energyRegenMul *= 2; } },
  servo_legs: { name: 'SERVO LEGS', text: '+20% RUN SPEED', icon: 'A_SPEED', stat(p) { p.speedMul *= 1.2; } },
  backup_heart: { name: 'BACKUP HEART', text: 'CHEAT DEATH ONCE', icon: 'A_SECOND' },
  shield_capacitor: { name: 'SHIELD CAPACITOR', text: '+30 SHIELD, FAST REFILL', icon: 'A_SHIELD', stat(p) { p.maxShield += 30; p.shield += 30; p.shieldDelayMul *= 0.6; } },
  coolant_loop: { name: 'COOLANT LOOP', text: 'GUNS RUN 40% COOLER', icon: 'A_COOL', stat(p) { p.heatMul *= 0.6; } },
  rage_driver: { name: 'RAGE DRIVER', text: 'UNDER HALF HP: +35% DMG', icon: 'A_BERSERK' },
  executioner: { name: 'EXECUTIONER', text: 'STUNNED FOES TAKE +50%', icon: 'A_EXEC' },
  quick_hands: { name: 'QUICK HANDS', text: 'SKILL COOLDOWNS -35%', icon: 'A_HASTE', stat(p) { p.cooldownMul *= 0.65; } },
  overclock: { name: 'OVERCLOCK', text: 'OVERDRIVE FILLS 60% FASTER', icon: 'A_CHARGE' },
});
export const AUGMENT_IDS = Object.freeze(Object.keys(AUGMENTS));

/** How many cards an offer shows. */
export const OFFER_SIZE = 3;

/**
 * Three augment ids the hero does not own, picked by hash of (seed, offer index). Fewer when
 * fewer are left.
 * @param {number} seed run seed @param {number} index offer number in this run @param {string[]} owned
 * @returns {string[]}
 */
export function rollOffer(seed, index, owned) {
  const left = AUGMENT_IDS.filter((id) => !owned.includes(id));
  const out = [];
  for (let k = 0; k < OFFER_SIZE && left.length > 0; k++) {
    const h = hash2i(hash2i(seed | 0, 0x5a17 + index) | 0, k) >>> 0;
    out.push(left.splice(h % left.length, 1)[0]);
  }
  return out;
}
