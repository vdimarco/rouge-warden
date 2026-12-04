// Hairline game numbers: hero frames, the damage table, enemy drops. Pure data.
// Frame counts follow games/hairline/docs/DEADCELLS.md section 4 (all [H], tuned by the bot test).

export const HERO = Object.freeze({
  hp: 100,
  flasks: 2, flaskHeal: 40, flaskFrames: 36, flaskAt: 24,
  // Probe Needle: a 3 hit combo. The last hit is heavier. reach is the side box, off and r the plan circle.
  // lunge: px/s held on the active frames (about 6 px for a light hit, 13 px for the heavy one).
  attacks: Object.freeze([
    Object.freeze({ id: 'hero_light1', windup: 4, active: 3, recover: 8, lunge: 160, reach: 28, off: 15, r: 15 }),
    Object.freeze({ id: 'hero_light2', windup: 4, active: 3, recover: 8, lunge: 160, reach: 28, off: 15, r: 15 }),
    Object.freeze({ id: 'hero_heavy3', windup: 6, active: 4, recover: 14, lunge: 240, reach: 34, off: 18, r: 18 }),
  ]),
  swingTop: 50,         // the side swing box reaches this far above the feet (it was 40), so low fliers are hit
  aimTicks: 8,          // a left click aims the attack that starts within this many ticks of it
  aimUpPx: 24,          // the cursor this far above the hero's middle (and more above than beside) swings up
  comboWindow: 10,      // ticks after the active frames in which the next press continues the combo
  chainFrom: 3,         // recovery tick from which the next hit can start
  rollCancelFrom: 2,    // recovery tick from which a roll or a parry can start
  jumpCancelFrom: 4,
  // Round 10 (user: "parry feels off"): the window is 16 ticks (it was 12), a missed parry recovers in 6 (it was 10),
  // a parry hurts the foe for at least parryMin times reflect, and the next swing within riposteTicks hits riposte
  // times as hard.
  parryWindow: 16, parryRecover: 6, parryIframes: 12,
  parryMin: 20, riposteTicks: 45, riposte: 2,
  blockTake: 0.3,       // a block takes 30 percent
  reflect: 0.7,         // Mo/Si mirror reflectivity at 13.5 nm
  // Round 10 (Cave Story level 1 feel): a hit is a short hop back and control returns soon (it was 12 ticks, 160 px/s).
  hurtStun: 8, stunFrames: 20, deathFrames: 60, knockX: 110, knockY: -110,
  hurtIframes: 40,      // ticks the hero cannot be hurt again after a hit (it was 30)
  lodgeSlow: 0.7, lodgeFrames: 90,
  statBonus: 0.15,      // per stat point
  pickup: 12, magnet: 48,
  // Round 10 (Cave Story level 1 feel): a killed foe may drop a repair heart (DROPS.heart) that gives heart Integrity.
  heart: 10, heartLife: 480,
  // Round 11 (user: "do all"): a ranged shot, the needle's charge sent as a bolt. It is free to use while the hero
  // moves or jumps. cool: ticks between two shots. max: bolts in the air at once. life: ticks (speed * life = range).
  shot: Object.freeze({ cool: 10, max: 3, speed: 330, life: 30, r: 3 }),
  // Round 11: the side controller moves with more momentum and a floatier jump (Cave Story level 1 feel). The phys
  // defaults (phys/side.js SIDE) stay; the hero passes these on. The jump keeps its height (about 70 px), the time up
  // grows from 0.34 s to 0.37 s, and the fall is slower.
  move: Object.freeze({ accel: 1200, stop: 1300, airMult: 0.65, gravUp: 1400, jump: 243, gravDownMul: 1.0, maxFall: 300 }),
});

// One row per damage source. Round 10 (user: "its too hard"): the enemy rows are about 30 percent lower. The boss rows stay: the boss is the skill check.
// amount: Integrity. stop and shake: kinds of the fx module. knock: px/s. stagger: ticks.
// parry: the mirror can parry or block it. roll: roll i-frames avoid it.
const row = (amount, stop, shake, knock, stagger, parry, roll) =>
  Object.freeze({ amount, stop, shake, knock, stagger, parry, roll });
export const DAMAGE = Object.freeze({
  hero_light1:   row(12, 'light', 'light', 70, 14, false, false),
  hero_light2:   row(12, 'light', 'light', 70, 14, false, false),
  hero_heavy3:   row(24, 'heavy', 'heavy', 170, 26, false, false),
  hero_shot:     row(5, 'light', 'light', 40, 0, false, false),      // round 11: the bolt; no stagger, so it is no melee
  stray_touch:   row(5, 'light', 'light', 120, 0, false, true),      // round 11: the first room's simple foes touch for 5
  reflect:       row(0, 'heavy', 'light', 120, 50, false, false),   // amount comes from the parried hit times 0.7
  particle_dash: row(9, 'light', 'light', 150, 0, true, true),
  carrier_dart:  row(10, 'light', 'light', 170, 0, true, true),
  seu_strike:    row(11, 'heavy', 'heavy', 0, 30, false, true),
  void_bead:     row(7, 'light', 'light', 110, 10, true, true),
  void_pit:      row(8, 'light', 'light', 0, 0, false, false),
  boss_ring:     row(8, 'light', 'light', 160, 0, true, true),
  boss_wave:     row(21, 'light', 'light', 160, 0, true, true),   // side view: a ring is a wave on the floor
  boss_sweep:    row(14, 'heavy', 'heavy', 200, 0, false, true),
  boss_volley:   row(10, 'light', 'light', 130, 10, true, true),
  boss_column:   row(20, 'heavy', 'heavy', 220, 0, false, false),
});

// Drops on death. scrap: [lowest, highest] pieces, each worth 1. cell: chance of one KGD cell. cells: fixed count.
export const DROPS = Object.freeze({
  killer_particle: Object.freeze({ scrap: [2, 4], cell: 0.25, cells: 0, heart: 0.5 }),
  via_void:        Object.freeze({ scrap: [3, 5], cell: 0.35, cells: 0, heart: 0.6 }),
  seu_strike:      Object.freeze({ scrap: [3, 6], cell: 0.4, cells: 0, heart: 0.6 }),
  hot_carrier:     Object.freeze({ scrap: [2, 3], cell: 0.25, cells: 0, heart: 0.5 }),
  latchup:         Object.freeze({ scrap: [20, 20], cell: 0, cells: 10, heart: 0 }),
});

// Damage of a hero hit with the stat bonus.
export function heroDamage(id, stats) {
  return DAMAGE[id].amount * (1 + HERO.statBonus * ((stats && stats.fabrication) || 0));
}
// Damage that a parried hit sends back.
export function reflectDamage(amount, stats) {
  return Math.max(amount, HERO.parryMin) * HERO.reflect * (1 + HERO.statBonus * ((stats && stats.tolerance) || 0));
}
