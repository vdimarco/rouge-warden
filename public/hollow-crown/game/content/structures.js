// Structures (BIBLE 7) as data. Package G3. Ids are the level prefab names.
// STRUCTURE_IDS lists them; STRUCTURES[id] = { id, kind: <sim kind def>, tier, backdoor, gold, models: { emberhold, veilwood } }.
// LAYOUT holds the BIBLE 8.2 positions (Emberhold side; Veilwood is (128 - x, 128 - y)). game/rules uses a
// level entity when the level has one, and LAYOUT for anything the level lacks.
export const STRUCTURE_IDS = Object.freeze(['watch', 'keep', 'gate', 'spire', 'crownstone', 'fountain', 'shop']);

const BUILDING = ['UNIT', 'STRUCTURE', 'VISION'];
function building(id, o) {
  return {
    id, tier: o.tier, backdoor: o.backdoor, gold: o.gold || null, attacks: !!o.damage,
    kind: { mask: o.mask || BUILDING, radius: o.radius, mass: 0, projectile: o.damage ? { speed: 18 } : undefined,
      stats: { hpMax: o.hp || 1, armor: o.armor || 0, damage: o.damage || 0, atkInterval: o.interval || 1, range: o.range || 0, vision: 10, turnRate: 0 } },
    models: { emberhold: `${id}-emberhold`, veilwood: `${id}-veilwood` },
  };
}

export const STRUCTURES = {
  watch: building('watch', { tier: 1, backdoor: false, hp: 1600, armor: 10, damage: 110, interval: 1.0, range: 7.5, radius: 1.5, gold: { team: 100, last: 50 } }),
  keep: building('keep', { tier: 2, backdoor: true, hp: 2000, armor: 12, damage: 130, interval: 1.0, range: 7.5, radius: 1.5, gold: { team: 100, last: 50 } }),
  // Gate radius 1.75: with the walker's radius it reaches the model's side walls (4.4 wide). At 2 the body
  // filled the diagonal Crownscar lane: the gaps beside the two middle gates were under the move router's
  // margin (engine/nav/stand.js), so a hero sent past one walked about 87 tiles round by another lane.
  gate: building('gate', { tier: 3, backdoor: true, hp: 1800, armor: 10, radius: 1.75, gold: { team: 150, last: 0 } }),
  // Spire gold is not in the BIBLE; it pays like a Gate.
  spire: building('spire', { tier: 4, backdoor: true, hp: 2200, armor: 14, damage: 150, interval: 1.0, range: 8, radius: 1.5, gold: { team: 150, last: 0 } }),
  crownstone: building('crownstone', { tier: 5, backdoor: true, hp: 5000, armor: 15, radius: 3 }),
  // Fountain: heals own units 8% a second and hits enemy heroes for 200 a second (game/rules does both).
  fountain: building('fountain', { tier: 0, backdoor: false, mask: ['FOUNTAIN', 'VISION'], radius: 3 }),
  shop: building('shop', { tier: 0, backdoor: false, mask: ['SHOP'], radius: 1.5 }),
};

// BIBLE 8.2, Emberhold side. Lanes are named in level order (causeway, crownscar, reedmarch).
export const LAYOUT = Object.freeze({
  crownstone: [14, 114],
  spires: [[19, 107], [22, 112]],
  fountain: [4, 124],
  shop: [10, 124],
  towers: {
    causeway: { watch: [9, 60], keep: [9, 84], gate: [12, 98] },
    crownscar: { watch: [48, 80], keep: [37, 91], gate: [27, 101] },
    reedmarch: { watch: [68, 119], keep: [44, 119], gate: [30, 116] },
  },
  camps: { small: [[24, 48], [80, 104]], medium: [[58, 98]], large: [[34, 72]] },
  lair: { at: [36, 36], radius: 5 }, // shared, not mirrored
  ford: { at: [92, 92], radius: 4 }, // shared, not mirrored
  lanes: [
    { id: 'causeway', width: 8, points: [[12, 104], [9, 64], [9, 9], [64, 9], [104, 12]] },
    { id: 'crownscar', width: 8, points: [[22, 106], [64, 64], [106, 22]] },
    { id: 'reedmarch', width: 8, points: [[24, 116], [64, 119], [119, 119], [119, 64], [116, 24]] },
  ],
});

export const mirror = (p) => [128 - p[0], 128 - p[1]];
