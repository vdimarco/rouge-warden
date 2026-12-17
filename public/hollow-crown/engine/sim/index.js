// Public API of engine/sim (ARCHITECTURE 2.8): a generic battle-sim framework.
// Genre rules (waves, towers, boss) live in game/rules.
export { createSimContext, stepSim, spawnUnit, addKind, queueCommand } from './context.js';
export { createWorld, MASK, FLAG, DMG, kindOk } from './world.js';
export { createHash } from './hash.js';
export { stepMovement, MOVE } from './move.js';
export { issue, stepOrders, command, ORDER, orderName, targetable, acquireNearest } from './orders.js';
export { STATS, STAT, armorMult, setBase, getBase, recompute, stepStats } from './stats.js';
export { applyStatus, dispel, stepStatuses, hasFlag, statusCount, statusInfo } from './status.js';
export {
  loadAbilities, canCast, cast, runEffects, registerHook, scopeFor, setAbility, setRank, cooldownLeft, abilityAt, rankAt, OPS, SLOT_COUNT,
} from './ability.js';
export { spawnProjectile, stepProjectiles, PKIND, REL } from './projectile.js';
export { queueDamage, resolveDamage, stepAttacks, revive, kill, DTYPE } from './combat.js';
export { stepVision, canSee, visionDiscs, seenCell } from './vision.js';
export { stateHash } from './hash32.js';
export { createReplay, playReplay } from './replay.js';
