// Creeps, camp monsters, the river guardian and the boss (BIBLE 5, 6) as data. Package G3.
// UNITS[id] = { id, faction, role, kind: <sim kind def>, bounty: { gold, xp }, empowered, model, rig }.
// Both factions' creeps share numbers (BIBLE 5); only looks differ. Camp bounties split the whole-camp
// gold and XP of BIBLE 6 between the camp's monsters. EXTRA_KINDS holds sim kinds that are not units
// a player meets as such (the Watcher Seed sprout).
export const UNIT_IDS = Object.freeze(['kilnguard', 'sparkslinger', 'bellows-ram', 'barkling', 'sporecaster', 'geode-beetle',
  'thornback', 'lampmoth', 'cairnback', 'pebbling', 'mirefin', 'cindermaw']);

const CREEP = ['UNIT', 'CREEP', 'MOVER', 'VISION'];
const NEUTRAL = ['UNIT', 'NEUTRAL', 'MOVER', 'VISION'];
const EMPOWERED = Object.freeze({ hpPct: 40, dmgPct: 30, gold: 10 });

const CREEP_STATS = {
  melee: { hpMax: 420, damage: 20, atkInterval: 1.0, armor: 2, range: 1.2, speed: 4.5, vision: 8, turnRate: 12 },
  ranged: { hpMax: 300, damage: 24, atkInterval: 1.2, armor: 0, range: 5.5, speed: 4.5, vision: 8, turnRate: 12 },
  siege: { hpMax: 750, damage: 38, atkInterval: 2.5, armor: 0, range: 8, speed: 4.0, vision: 8, turnRate: 8 },
};
// P3F (D3, 10-minute match): creep gold x1.4 (was 30 / 36 / 60) so a core build is done by about 8:00.
// P4D (R4): x1.8 again (was 42 / 50 / 84) with passive gold cut to 4 a second (economy.js): gold follows the
// lanes (a last hit, or a share for the heroes near a creep that dies to creeps or towers).
// P6C (R5 playtest problem 2): gold x1.33 and XP x1.8 (was 75 / 90 / 150 gold, 20 / 25 / 40 XP), with passive
// gold and XP cut (economy.js), so levels and gold come from the lanes and an idle hero falls behind.
// P6C fix (R6 critic round): gold +10% (was 100 / 120 / 200): after the other R6 changes bot.mjs 10 normal 1 showed
// 4.45 of 5 core items by 8:00 (HEAD before this fix: 4.48), under the 4.5 gate.
const CREEP_BOUNTY = { melee: { gold: 110, xp: 36 }, ranged: { gold: 132, xp: 45 }, siege: { gold: 220, xp: 72 } };

function creep(id, faction, role, rig) {
  return {
    id, faction, role, rig,
    kind: { mask: CREEP, radius: role === 'siege' ? 0.6 : 0.4, mass: role === 'siege' ? 2 : 1, aggro: 6,
      projectile: role === 'melee' ? undefined : { speed: role === 'siege' ? 14 : 18 }, stats: { ...CREEP_STATS[role] } },
    bounty: CREEP_BOUNTY[role], empowered: EMPOWERED, model: id,
    buildingMult: role === 'siege' ? 2.5 : 1, // siege x2.5 against buildings (BIBLE 5)
  };
}

function neutral(id, role, o) {
  return {
    id, faction: null, role, rig: o.rig || null, model: id,
    kind: { mask: NEUTRAL, radius: o.radius, mass: o.mass === undefined ? 2 : o.mass, aggro: 0, projectile: o.ranged ? { speed: 16 } : undefined,
      abilities: o.abilities || [], stats: { turnRate: 8, vision: 6, speed: 4.5, ...o.stats } },
    bounty: o.bounty, empowered: null, camp: o.camp || null,
  };
}

export const UNITS = {
  kilnguard: creep('kilnguard', 'emberhold', 'melee', 'units-2#kilnguard'),
  sparkslinger: creep('sparkslinger', 'emberhold', 'ranged', 'units#sparkslinger'),
  'bellows-ram': creep('bellows-ram', 'emberhold', 'siege', 'units#bellows-ram'),
  barkling: creep('barkling', 'veilwood', 'melee', 'units#barkling'),
  sporecaster: creep('sporecaster', 'veilwood', 'ranged', 'units-2#sporecaster'),
  'geode-beetle': creep('geode-beetle', 'veilwood', 'siege', 'units-2#geode-beetle'),
  // small camp: 3 Thornbacks, 40 gold / 60 XP for the camp
  thornback: neutral('thornback', 'camp', { radius: 0.5, camp: 'small', abilities: ['thornback.charge'],
    stats: { hpMax: 300, damage: 18, atkInterval: 1.1, armor: 1, range: 1.2 }, bounty: { gold: 40 / 3, xp: 20 } }),
  // medium camp: 2 Lampmoths, 65 / 90
  lampmoth: neutral('lampmoth', 'camp', { radius: 0.5, camp: 'medium', ranged: true,
    stats: { hpMax: 380, damage: 26, atkInterval: 1.4, armor: 0, range: 4.5 }, bounty: { gold: 32.5, xp: 45 } }),
  // large camp: Cairnback + 2 Pebblings, 95 / 140 (Cairnback 55 / 80, Pebbling 20 / 30 each)
  cairnback: neutral('cairnback', 'camp', { radius: 0.9, mass: 6, camp: 'large', abilities: ['cairnback.slam'],
    stats: { hpMax: 1100, damage: 55, atkInterval: 1.8, armor: 5, range: 1.4, speed: 4 }, bounty: { gold: 55, xp: 80 } }),
  pebbling: neutral('pebbling', 'camp', { radius: 0.4, camp: 'large',
    stats: { hpMax: 250, damage: 16, atkInterval: 1.0, armor: 1, range: 1.2 }, bounty: { gold: 20, xp: 30 } }),
  // river guardian at Wellstone Ford (BIBLE 6.1). No gold or XP is named; the reward is Swiftwater.
  mirefin: neutral('mirefin', 'river', { radius: 0.8, mass: 0, ranged: true,
    stats: { hpMax: 1400, damage: 45, atkInterval: 1.5, armor: 3, range: 4 }, bounty: { gold: 0, xp: 0 } }),
  // boss (BIBLE 6.2): about 5 x 4 tiles, so radius 2. Maul is its attack (a cone, see abilities.js).
  cindermaw: neutral('cindermaw', 'boss', { radius: 2, mass: 0, abilities: ['cindermaw.spit', 'cindermaw.quake'],
    // R1 CR-game 2: HP 4500 -> 3200 and armor 12 -> 8 (BIBLE 6.2 numbers, pending the lead's BIBLE edit).
    // P3F: HP 3200 -> 2600 and Maul every 2.6 s (was 2.0) for the 10-minute match: heroes meet it at 4:20 to
    // 7:00 at levels 7 to 9, and teams quit hurt at 45 to 70% boss health in bot runs.
    // P3F fix (critic R3): 2600 -> 2200 so Normal kills it clearly above the gate and Hard at least as often.
    stats: { hpMax: 2200, damage: 120, atkInterval: 2.6, armor: 8, mres: 0.25, range: 2.5, speed: 3.5, vision: 6 }, bounty: { gold: 0, xp: 0 } }),
};

// The creep ids each team's lanes send (team 0 is the Emberhold, team 1 the Veilwood).
export const CREEPS_BY_TEAM = Object.freeze([
  Object.freeze({ melee: 'kilnguard', ranged: 'sparkslinger', siege: 'bellows-ram' }),
  Object.freeze({ melee: 'barkling', ranged: 'sporecaster', siege: 'geode-beetle' }),
]);

// What each camp prefab holds (BIBLE 6), with offsets from the camp point in tiles.
export const CAMPS = Object.freeze({
  small: Object.freeze({ gold: 40, xp: 60, units: [['thornback', -1, 0], ['thornback', 1, 0], ['thornback', 0, 1.2]] }),
  medium: Object.freeze({ gold: 65, xp: 90, units: [['lampmoth', -0.9, 0], ['lampmoth', 0.9, 0]] }),
  large: Object.freeze({ gold: 95, xp: 140, units: [['cairnback', 0, 0], ['pebbling', -1.6, 0.8], ['pebbling', 1.6, 0.8]] }),
});

export const EXTRA_KINDS = {
  'watcher-sprout': { mask: ['VISION'], radius: 0.3, mass: 0, stats: { vision: 11 } },
  // P4D (R4): the light a team holds at a taken Beacon stone (content/objectives.js); sight only, no body.
  'beacon-light': { mask: ['VISION'], radius: 0.3, mass: 0, stats: { vision: 10 } },
};
