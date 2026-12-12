// The ten heroes (BIBLE 4) as data. Package G3; heroes 7 to 10 (Pell, Hesper, Fenna, Ossery) by P5A (R5).
// HEROES[id] = { id, name, title, faction, role, kind: <sim kind def>, growth (per level after 1),
//   slots: { Q, W, E, R } (ability ids), trait (ability id), traitStatus, light, model, rig, pitch, difficulty }.
// Regen is not in the BIBLE: research/gameplay.md 5 gives HP 1.5 to 3 and mana 1 to 2 per s by role.
// turnRate 4 pi rad/s is 720 deg/s (EI's turn speed).
// New heroes go at the end: rules/hooks.js gives kit codes in this order (1..10).
export const HERO_IDS = Object.freeze(['brannoc', 'sela', 'oriel', 'mirrow', 'gorrum', 'wren', 'pell', 'hesper', 'fenna', 'ossery']);

const TURN = 4 * Math.PI;
function kind(id, s, ranged) {
  return {
    mask: ['UNIT', 'HERO', 'MOVER', 'VISION'], radius: 0.5, mass: 4, aggro: 8,
    projectile: ranged ? { speed: 18 } : undefined,
    abilities: [`${id}.q`, `${id}.w`, `${id}.e`, `${id}.r`],
    stats: { hpMax: s.hp, manaMax: s.mana, armor: s.armor, damage: s.dmg, atkInterval: s.interval, range: s.range, speed: s.move,
      vision: 13, turnRate: TURN, hpRegen: s.hpRegen, manaRegen: s.manaRegen },
  };
}
function hero(id, o) {
  return {
    id, name: o.name, title: o.title, faction: o.faction, role: o.role, pitch: o.pitch, difficulty: o.difficulty,
    kind: kind(id, o.stats, o.stats.range > 2),
    growth: o.growth,
    slots: { Q: `${id}.q`, W: `${id}.w`, E: `${id}.e`, R: `${id}.r` },
    trait: `${id}.trait`, traitStatus: o.traitStatus,
    light: o.light, colors: o.colors, model: id, rig: o.rig,
  };
}

export const HEROES = {
  brannoc: hero('brannoc', {
    name: 'Brannoc', title: 'the Kilnwarden', faction: 'emberhold', role: 'tank', difficulty: 'easy',
    pitch: 'A kiln on legs. Leap in, stun, and soak the hits.',
    stats: { hp: 650, mana: 220, armor: 4, dmg: 48, interval: 1.6, range: 1.6, move: 5.2, hpRegen: 3, manaRegen: 1.0 },
    growth: { hpMax: 95, manaMax: 25, armor: 0.6, damage: 3.0 },
    traitStatus: 'heavy-frame',
    light: { color: '#ff8a2a', radius: 3.5, flicker: true, pulse: 0 },
    colors: ['#9c4a2f', '#2b1d1a', '#b8862f', '#ff8a2a'], rig: 'heroes-1#brannoc',
  }),
  sela: hero('sela', {
    name: 'Sela Quickwick', title: 'the Lamplighter', faction: 'emberhold', role: 'carry', difficulty: 'normal',
    pitch: 'Fuse bolts and a flare: light the dark, then shoot what is in it.',
    stats: { hp: 500, mana: 240, armor: 2, dmg: 52, interval: 1.4, range: 6.5, move: 5.6, hpRegen: 1.5, manaRegen: 1.2 },
    growth: { hpMax: 75, manaMax: 28, armor: 0.4, damage: 4.2 },
    traitStatus: 'candlehat',
    light: { color: '#ffd36b', radius: 3, flicker: false, pulse: 0 },
    colors: ['#a3242e', '#f3dfb0', '#b8862f', '#ffd36b'], rig: 'heroes-1#sela',
  }),
  oriel: hero('oriel', {
    name: 'Oriel', title: 'the Glasswright', faction: 'emberhold', role: 'support', difficulty: 'normal',
    pitch: 'Beams that heal friends, glass that shields them, a dome that stops shots.',
    stats: { hp: 480, mana: 320, armor: 1, dmg: 42, interval: 1.5, range: 5.5, move: 5.3, hpRegen: 1.5, manaRegen: 2.0 },
    growth: { hpMax: 70, manaMax: 35, armor: 0.3, damage: 2.5 },
    traitStatus: 'warm-breath',
    light: { color: '#fff4d6', radius: 3, flicker: false, pulse: 0 },
    colors: ['#6b4a32', '#4a3a30', '#f2b45a', '#fff4d6', '#b8862f'], rig: 'heroes-1#oriel',
  }),
  mirrow: hero('mirrow', {
    name: 'Mirrow', title: 'the Duskmoth', faction: 'veilwood', role: 'assassin', difficulty: 'hard',
    pitch: 'A night hunter. Vanish in dust, flit in, snuff a hero\'s light.',
    stats: { hp: 520, mana: 230, armor: 3, dmg: 54, interval: 1.35, range: 1.6, move: 5.8, hpRegen: 1.8, manaRegen: 1.2 },
    growth: { hpMax: 80, manaMax: 26, armor: 0.4, damage: 4.0 },
    traitStatus: 'night-born',
    light: { color: '#4fe0d0', radius: 2, flicker: false, pulse: 0 },
    colors: ['#3c2a5a', '#8d74b8', '#4fe0d0', '#e8e0d0'], rig: 'heroes-2#mirrow',
  }),
  gorrum: hero('gorrum', {
    name: 'Gorrum', title: 'the Rootfist', faction: 'veilwood', role: 'bruiser', difficulty: 'easy',
    pitch: 'Snare a hero, drag him in, and grow into an elder tree.',
    stats: { hp: 620, mana: 200, armor: 3, dmg: 56, interval: 1.5, range: 1.6, move: 5.4, hpRegen: 2.5, manaRegen: 1.0 },
    growth: { hpMax: 92, manaMax: 24, armor: 0.5, damage: 3.8 },
    traitStatus: 'deep-roots',
    light: { color: '#5ff2e0', radius: 3, flicker: false, pulse: 0.25 },
    colors: ['#5a4433', '#4f8a48', '#8a8f96', '#5ff2e0'], rig: 'heroes-2#gorrum',
  }),
  wren: hero('wren', {
    name: 'Wren', title: 'Choir of Shards', faction: 'veilwood', role: 'mage', difficulty: 'normal',
    pitch: 'Mark foes with a shard, then ring the note that stuns them.',
    stats: { hp: 470, mana: 320, armor: 1, dmg: 44, interval: 1.5, range: 6, move: 5.3, hpRegen: 1.5, manaRegen: 2.0 },
    growth: { hpMax: 68, manaMax: 34, armor: 0.3, damage: 2.8 },
    traitStatus: 'resonance',
    light: { color: '#6fe6ff', radius: 1.5, flicker: false, pulse: 0, count: 3 },
    colors: ['#1f2a4a', '#e6f4ff', '#6fe6ff', '#b07aff'], rig: 'heroes-2#wren',
  }),

  // ----- Wave 1 (R5, P5A, M-ROSTER): one new hero per missing role, two per faction (BIBLE 4.8 to 4.11).
  pell: hero('pell', {
    name: 'Pell Sootstep', title: 'the Flue Runner', faction: 'emberhold', role: 'assassin', difficulty: 'hard',
    pitch: 'A chimney sweep who runs the rooftops. Dash in, soot them, drop from above.',
    stats: { hp: 520, mana: 230, armor: 3, dmg: 53, interval: 1.35, range: 1.6, move: 5.7, hpRegen: 1.8, manaRegen: 1.2 },
    growth: { hpMax: 80, manaMax: 26, armor: 0.4, damage: 4.0 },
    traitStatus: 'clean-sweep',
    light: { color: '#ff6a3a', radius: 2, flicker: true, pulse: 0 },
    colors: ['#2a2630', '#c8402a', '#b8862f', '#ff6a3a'], rig: 'heroes-3#pell',
  }),
  hesper: hero('hesper', {
    name: 'Hesper Slagwright', title: 'the Foundry Keeper', faction: 'emberhold', role: 'controller', difficulty: 'normal',
    pitch: 'Pour slag, ring the kiln, close the road. Nobody walks where she says no.',
    stats: { hp: 490, mana: 310, armor: 1, dmg: 43, interval: 1.5, range: 5.5, move: 5.3, hpRegen: 1.5, manaRegen: 2.0 },
    growth: { hpMax: 72, manaMax: 34, armor: 0.3, damage: 2.6 },
    traitStatus: 'slag-skin',
    light: { color: '#ffb02e', radius: 3, flicker: true, pulse: 0 },
    colors: ['#6a4a30', '#48464c', '#e8702a', '#ffb02e'], rig: 'heroes-3#hesper',
  }),
  fenna: hero('fenna', {
    name: 'Fenna', title: 'the Silk Mender', faction: 'veilwood', role: 'support', difficulty: 'normal',
    pitch: 'Stitch wounds shut, snare the hunter, wrap a friend in silk before the blow lands.',
    stats: { hp: 470, mana: 320, armor: 1, dmg: 40, interval: 1.5, range: 5.5, move: 5.4, hpRegen: 1.5, manaRegen: 2.0 },
    growth: { hpMax: 68, manaMax: 35, armor: 0.3, damage: 2.4 },
    traitStatus: 'silk-sense',
    light: { color: '#c8fff4', radius: 2.5, flicker: false, pulse: 0.2 },
    colors: ['#4f8a48', '#e8e6d8', '#6a4a9a', '#c8fff4'], rig: 'heroes-3#fenna',
  }),
  ossery: hero('ossery', {
    name: 'Ossery', title: 'the Seed Mortar', faction: 'veilwood', role: 'siege', difficulty: 'normal',
    pitch: 'A shelled walker with a mortar on its back. Dig in and shell them from far away.',
    stats: { hp: 540, mana: 260, armor: 2, dmg: 50, interval: 1.6, range: 7, move: 5.1, hpRegen: 2.0, manaRegen: 1.2 },
    growth: { hpMax: 78, manaMax: 28, armor: 0.4, damage: 3.8 },
    traitStatus: 'long-stalk',
    light: { color: '#7af2c0', radius: 2, flicker: false, pulse: 0.3 },
    colors: ['#5a4433', '#2f5a55', '#d8a040', '#7af2c0'], rig: 'heroes-3#ossery',
  }),
};

// Role names of the wave-1 roles for screens that do not list them yet (ui/text.js ROLE_NAME has the first six).
export const ROLE_TEXT = { controller: 'Zone control', siege: 'Ranged siege' };

// Bot team picks for 5v5 (BIBLE 4.7): three own heroes plus two of the other faction, no repeats,
// the player's hero taken from the player's team pool first. Returns [team0 ids, team1 ids].
export function pickTeams({ playerHero = null, playerTeam = 0, size = 5, rng = Math.random } = {}) {
  const own = (team) => HERO_IDS.filter((id) => HEROES[id].faction === (team === 0 ? 'emberhold' : 'veilwood'));
  const other = (team) => HERO_IDS.filter((id) => HEROES[id].faction !== (team === 0 ? 'emberhold' : 'veilwood'));
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return [0, 1].map((team) => {
    const picks = [];
    if (playerHero && team === playerTeam) picks.push(playerHero);
    for (const id of shuffle(own(team))) if (picks.length < Math.min(3, size) && !picks.includes(id)) picks.push(id);
    for (const id of shuffle(other(team))) if (picks.length < size && !picks.includes(id)) picks.push(id);
    for (const id of shuffle(own(team))) if (picks.length < size && !picks.includes(id)) picks.push(id);
    return picks;
  });
}
