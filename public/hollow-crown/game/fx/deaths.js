// Deaths and building collapse, package G6 (BIBLE 5 to 7). Emberhold units break into clay shards and
// embers, Veilwood units into bark and spores, crystal things into shards. Buildings collapse into pixel
// debris and dust while their light dies (a bright flash, then a pool that fades out).
// deathFor(kind, faction) -> effect id for a unit or structure kind.
const EMBER_LIGHT = '#ff8a2a', TEAL = '#5ff2e0';

function death(id, o) {
  return {
    id,
    parts: [
      ...o.bursts.map(([spec, n, y, dir]) => ({ t: 0, emit: spec, n, at: 'point', y, spread: o.r ?? 0.4, dir: dir || null })),
      ...(o.late || []).map(([spec, n, y]) => ({ t: 0.25, emit: spec, n, at: 'point', y, spread: o.r ?? 0.4, dir: 'up' })),
      { t: 0, dur: o.lightT ?? 0.5, at: 'point', light: { color: o.light, radius: o.radius ?? 1.6, intensity: 1.1, steps: 3, y: 0.8 }, fade: 0.9 },
      ...(o.shake ? [{ t: 0, shake: o.shake }] : []),
    ],
  };
}

function collapse(id, o) {
  const big = o.big ? 1.6 : 1;
  return {
    id,
    parts: [
      { t: 0, dur: 0.08, at: 'point', draw: (pen, x, y, z) => pen.ring(x, y + 0.03, z, 2.6 * big, '#fff1c9', true) },
      { t: 0, emit: o.debris, n: Math.round(60 * big), at: 'point', y: 4 * big, ring: 0.8 * big, spread: 1.4 * big, dir: 'out', lift: 0.6 },
      { t: 0.1, emit: o.debris, n: Math.round(40 * big), at: 'point', y: 2 * big, ring: 1.2 * big, spread: 1, dir: 'up' },
      { t: 0, emit: o.glow, n: Math.round(30 * big), at: 'point', y: 3 * big, spread: 1.6 * big, dir: 'up' },
      { t: 0, emit: 'dust', n: Math.round(50 * big), at: 'point', y: 0.2, ring: 1.6 * big, spread: 1.6 * big, dir: 'out' },
      { t: 0.15, emit: 'smokeSquare', n: Math.round(16 * big), at: 'point', y: 1.5, ring: 1.2 * big, spread: 1.2, dir: 'up' },
      { t: 0.15, dur: 2.5, emit: 'smokeSquare', rate: 6 * big, at: 'point', y: 0.6, spread: 1.6 * big, dir: 'up' },
      { t: 0.15, dur: 2, emit: o.glow, rate: 8 * big, at: 'point', y: 0.4, spread: 1.6 * big, dir: 'up' },
      // the building's light dies: a flash, then the pool fades over 2.5 s
      { t: 0, dur: 0.3, at: 'point', light: { color: '#fff1c9', radius: 4 * big, intensity: 2, steps: 4, y: 3 }, fade: 0.8 },
      { t: 0.2, dur: 2.5, at: 'point', light: { color: o.light, radius: 4.5 * big, intensity: 1.4, steps: 4, y: 2, flicker: 0.1 }, fade: 0.9 },
      { t: 0, dur: 8, at: 'point', decal: { shape: 'scorch', r: 2.4 * big, color: '#2b1d1a', alpha: 0.5 } },
      { t: 0, shake: [2, 0.3] },
    ],
  };
}

export const DEATH_FX = {
  'death.ember': death('death.ember', { bursts: [['brick', 12, 0.8, 'up'], ['ember', 14, 0.8, 'up'], ['hotFlash', 2, 0.9]], late: [['smallSmoke', 3, 0.6]], light: EMBER_LIGHT }),
  'death.spore': death('death.spore', { bursts: [['bark', 8, 0.6, 'up'], ['sporeSquare', 18, 0.8], ['moteViolet', 8, 0.9, 'up']], late: [['sporeDrift', 6, 0.6]], light: '#b07aff' }),
  'death.shard': death('death.shard', { bursts: [['shardTeal', 22, 1.0, 'up'], ['mote', 10, 1.0], ['sparkViolet', 6, 1.0]], light: TEAL, radius: 2 }),
  // Heroes: a bigger burst in their faction's matter.
  'death.hero.ember': death('death.hero.ember', { bursts: [['brick', 18, 1.0, 'up'], ['ember', 30, 1.0, 'up'], ['hotFlash', 4, 1.2], ['coalBit', 10, 1, 'up']], late: [['smokeSquare', 5, 0.8]], light: EMBER_LIGHT, radius: 2.4, lightT: 0.9, shake: [1, 0.15] }),
  'death.hero.veil': death('death.hero.veil', { bursts: [['bark', 12, 1.0, 'up'], ['sporeSquare', 30, 1.0], ['moteViolet', 16, 1.2, 'up'], ['shardTeal', 10, 1.2, 'up']], late: [['sporeDrift', 10, 0.8]], light: TEAL, radius: 2.4, lightT: 0.9, shake: [1, 0.15] }),
  // Camp monsters.
  'death.beast': death('death.beast', { bursts: [['dust', 14, 0.3, 'up'], ['shardStone', 10, 0.8, 'up'], ['leafGreen', 6, 1.0]], light: '#bdb6a8', radius: 1.2, r: 0.7 }),
  'death.moth': death('death.moth', { bursts: [['dustLilac', 24, 1.6], ['moteViolet', 10, 1.6, 'up'], ['gold', 6, 1.4, 'up']], light: '#e6e0ff', radius: 2, lightT: 0.8 }),
  'death.mirefin': death('death.mirefin', { bursts: [['splash', 30, 0.3, 'up'], ['scale', 16, 0.8, 'up'], ['water', 12, 0.3, 'up']], light: '#a8e0e8', radius: 2, r: 1.2 }),
  // Cindermaw: black glass shards, lava, embers; the Crown shard flashes cream and violet.
  'death.cindermaw': {
    id: 'death.cindermaw',
    parts: [
      { t: 0, emit: 'shardGlass', n: 60, at: 'point', y: 1.6, spread: 2, dir: 'up' },
      { t: 0, emit: 'lava', n: 40, at: 'point', y: 1.2, spread: 2, dir: 'up' },
      { t: 0, emit: 'ember', n: 40, at: 'point', y: 1.5, spread: 2.2, dir: 'up' },
      { t: 0, emit: 'sparkViolet', n: 20, at: 'point', y: 3, spread: 0.6, dir: 'up' },
      { t: 0.3, emit: 'smokeSquare', n: 20, at: 'point', y: 1, spread: 2.2, dir: 'up' },
      { t: 0.3, dur: 3, emit: 'ember', rate: 12, at: 'point', y: 0.4, spread: 2.2, dir: 'up' },
      { t: 0, dur: 0.12, at: 'point', draw: (pen, x, y, z) => { pen.ring(x, y + 0.03, z, 3, '#fff1c9', true); pen.ring(x, y + 0.03, z, 2.6, '#b07aff', true); } },
      { t: 0, dur: 0.4, at: 'point', light: { color: '#fff0c0', radius: 6, intensity: 2, steps: 4, y: 3 }, fade: 0.8 },
      { t: 0.2, dur: 3, at: 'point', light: { color: '#ff6a1f', radius: 5, intensity: 1.4, steps: 4, flicker: 0.12 }, fade: 0.9 },
      { t: 0, dur: 10, at: 'point', decal: { shape: 'scorch', r: 3, color: '#2b1d1a', alpha: 0.55 } },
      { t: 0, shake: [2, 0.35] },
    ],
  },
  // Buildings.
  'collapse.ember': collapse('collapse.ember', { debris: 'brick', glow: 'ember', light: EMBER_LIGHT }),
  'collapse.veil': collapse('collapse.veil', { debris: 'bark', glow: 'shardTeal', light: TEAL }),
  'collapse.crownstone.ember': collapse('collapse.crownstone.ember', { debris: 'shardAmber', glow: 'ember', light: '#ffd27a', big: true }),
  'collapse.crownstone.veil': collapse('collapse.crownstone.veil', { debris: 'shardTeal', glow: 'sporeSquare', light: TEAL, big: true }),
};

const BEASTS = { thornback: 'death.beast', cairnback: 'death.beast', pebbling: 'death.beast', lampmoth: 'death.moth', mirefin: 'death.mirefin', cindermaw: 'death.cindermaw' };
const CRYSTAL = { 'geode-beetle': true, wren: true };
const STRUCT = { watch: 1, keep: 1, gate: 1, spire: 1, crownstone: 1, fountain: 1, shop: 1 };

// The death effect for a kind id. faction: 'emberhold' | 'veilwood' (team 0 | 1 for structures); hero: bool.
export function deathFor(kind, faction, hero = false) {
  if (BEASTS[kind]) return BEASTS[kind];
  const veil = faction === 'veilwood' || faction === 1;
  if (STRUCT[kind]) return kind === 'crownstone' ? (veil ? 'collapse.crownstone.veil' : 'collapse.crownstone.ember') : veil ? 'collapse.veil' : 'collapse.ember';
  if (CRYSTAL[kind]) return 'death.shard';
  if (hero) return veil ? 'death.hero.veil' : 'death.hero.ember';
  return veil ? 'death.spore' : 'death.ember';
}
