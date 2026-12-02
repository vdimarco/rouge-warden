// game/boss.js (lane J): STUB. The Foreman is not built in this wave.
//
// Contract (docs/CONTRACTS.md, lane J):
//   createBoss(world, def: BossDef, arena: Rect): Boss
//   boss.update(dt, playerId): void          // phase table on HP thresholds
//
// What exists: the shape of the object, so callers can be written now. createBoss returns a
// boss that never spawns, never acts and reports `alive: false`; update() does nothing.
//
// Plan for the real one (not done):
//   - BossDef = an EnemyDef (game/enemies.js) plus `phases: [{ hpBelow, attacks: number[], speedMul }]`.
//   - The boss is one enemy in the shared FSM (game/ai.js): spawn it with ai.spawn(def, x, y, tier),
//     keep its slot, and each update pick the phase whose hpBelow the HP fraction has crossed.
//     On a phase change emit EVENT.BOSS_PHASE (bossId, phase, 0, 0) and give the AI the phase's
//     attack list. ai.js needs one addition for that: a per-slot attack mask read by pickAttack.
//   - The boss ignores the token pool (it is alone in its arena) but keeps every other fairness
//     rule: a wind-up with an emissive cue before each attack, no attack start off screen.
//   - `arena` clamps its movement and is the camera region while it lives.

/**
 * @param {object|null} world
 * @param {object|null} def BossDef
 * @param {{x:number, y:number, w:number, h:number}|null} arena
 * @returns {{id:number, alive:boolean, phase:number, hp:number, maxHp:number, stub:true, update:(dt:number, playerId:number) => void}}
 */
export function createBoss(world, def, arena) {
  void world; void def; void arena;
  return {
    id: -1,
    alive: false,
    phase: 0,
    hp: 0,
    maxHp: 0,
    stub: true,
    update(dt, playerId) { void dt; void playerId; },
  };
}
