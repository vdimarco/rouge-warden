// world/biomes.js: biome definitions. Lane K.
// One record per biome: look (palette, ambient, fog, weather, light colour script), sound (music
// set, reverb), build (default materials, concept graph numbers, template pool) and population
// (enemy roster, stat chip count, exits). Scaffold Row, Undercroft, Neon Bazaar and Foundry Deck
// are full biomes. The Foreman record (`stub: true`) has no generated rooms of its own: game/boss.js
// buildForemanLevel builds its one room from the arena template data/templates/foundry/boss_foreman_01.json.
//
// Colours are palette ramp names, never hex: a light's colour is that ramp's level 5 (the same
// rule render/decor.js uses). Enemy ids are the lane J def ids this lane expects; see ROSTER_IDS.
//
// Use:
//   const biome = getBiome('scaffold')
//   frameGraph.setBiome(biomeFrameParams(biome, quality, paletteDef))
//   WORLD_GRAPH.scaffold.exits -> [{ to:'foundry' }, { to:'foundry', rune:2, secret:true }]

import { BIOME_IDS, WORLD_GRAPH_DEF, MATERIAL, TILE } from '../contracts.js';
import { WORLDGEN } from '../config.js';

/** Enemy ids used in rosters: the same list as game/enemies.js ENEMY_IDS (lane J). There is no Shield Android def yet. */
export const ROSTER_IDS = Object.freeze(['brawler', 'trooper', 'drone', 'gunner', 'turret', 'rat', 'bruiser']);

/** The fixed world graph (contracts.WORLD_GRAPH_DEF) keyed by biome id. */
export const WORLD_GRAPH = WORLD_GRAPH_DEF;

const freeze = (o) => {
  if (o && typeof o === 'object' && !Object.isFrozen(o) && !ArrayBuffer.isView(o)) {
    for (const k of Object.keys(o)) freeze(o[k]);
    Object.freeze(o);
  }
  return o;
};

const DEFAULTS = {
  title: '', stub: false, palette: 'scaffold', paletteFallback: 'scaffold',
  templateBiome: '',          // '' = its own templates; a stub names the biome whose rooms it borrows
  final: false,               // true: the exit room's portal ends the run (exit.to = null)
  ambient: [0.045, 0.06, 0.09], ambientFloor: 0.3,
  fog: { color: [0.04, 0.12, 0.13], density: 0.08, falloff: 0.5, noiseScale: 1 / 64, scrollX: 0.12, scrollY: 0.03 },
  weather: { rain: 0, angle: 0.26, wetness: 0, wind: 0 },
  // style: render/parallax.js PARALLAX_STYLE; rain: streaks painted into the near group.
  parallax: { city: false, layers: 0, style: 'classic', rain: 0 },
  // Extra props per biome (world/dressing.js picks the set by this name); '' = none.
  dressing: '',
  reverb: 'room', music: 'scaffold',
  // Materials by role. Template `mat` letters override these per cell.
  materials: { solid: MATERIAL.PLATE_METAL, oneway: MATERIAL.PLATE_METAL, ladder: MATERIAL.PLATE_METAL, hazard: MATERIAL.PLATE_METAL },
  // Light colour script. mode 'zonesX': a light's colour is picked by which third of the room it
  // is in (bible: magenta left, teal centre, green right). mode 'authored': the template's colour.
  lightScript: { mode: 'authored', zones: [], accent: 'neon_purple', stripRadius: 96, stripIntensity: 1.0 },
  // Concept graph (G3): entrance, combatMin..combatMax combat rooms on the main path, one treasure
  // room and one terminal room on side branches, exit.
  graph: { combatMin: 4, combatMax: 6, treasure: 1, terminal: 1 },
  templatePool: [],
  // Roster: cost is what one costs from the room budget, cap the most per room, cls the spawn
  // point class it needs ('ground' | 'air'), minTier the first biome depth it appears at.
  enemyPool: [],
  elite: null,                // { id, chance, minCombatLength }
  enemyDamage: 1,             // wave 1A: the biome's enemies hit this much harder (on top of COMBAT.depthScale)
  scrolls: 0,
  // Decoration rule weights (decorate.js). 0 turns a rule off.
  // drape: hanging cable loops; pipes: wall and ceiling mains; lamps: hanging lamps instead of strip lights.
  decor: { railing: 1, cable: 0.75, drape: 0.5, crate: 0.5, barrel: 0.3, sign: 2, silhouette: true, truss: true, terminalGlow: 2, pipes: false, lamps: false },
};

function merge(base, over) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const k of Object.keys(over || {})) {
    const b = base ? base[k] : undefined, o = over[k];
    out[k] = (o && typeof o === 'object' && !Array.isArray(o) && b && typeof b === 'object' && !Array.isArray(b)) ? merge(b, o) : o;
  }
  return out;
}

/**
 * Normalise one biome record: fill defaults, add index, depth and exits from the world graph.
 * @param {object} json  { id, ...fields of DEFAULTS }
 * @returns {Readonly<object>} BiomeDef
 */
export function loadBiome(json) {
  if (!json || typeof json.id !== 'string') throw new Error('loadBiome: a biome needs an id');
  const index = BIOME_IDS.indexOf(json.id);
  if (index < 0) throw new Error(`loadBiome: '${json.id}' is not in contracts.BIOME_IDS`);
  const node = WORLD_GRAPH_DEF[json.id];
  const b = merge(DEFAULTS, json);
  b.index = index;
  b.depth = node.depth;
  b.exits = node.exits.map((e) => ({ to: e.to, rune: e.rune || 0, secret: !!e.secret }));
  if (b.exits.length === 0) { b.final = true; b.exits = [{ to: null, rune: 0, secret: false }]; }   // run.takeExit: no `to` wins the run
  if (!json.scrolls && WORLDGEN.scrolls[json.id] !== undefined) b.scrolls = WORLDGEN.scrolls[json.id];
  for (const e of b.enemyPool) if (!ROSTER_IDS.includes(e.id)) throw new Error(`loadBiome: unknown enemy '${e.id}' in ${json.id}`);
  return freeze(b);
}

const RAW = [
  {
    id: 'scaffold', title: 'Scaffold Row',
    palette: 'scaffold',
    ambient: [0.045, 0.06, 0.09], ambientFloor: 0.3,
    fog: { color: [0.04, 0.12, 0.13], density: 0.08, falloff: 0.5, noiseScale: 1 / 64, scrollX: 0.12, scrollY: 0.03 },
    weather: { rain: 1, angle: 0.26, wetness: 0.85, wind: 0 },
    parallax: { city: true, layers: 3, style: 'skyline', rain: 1 },
    dressing: 'scaffold',
    reverb: 'street', music: 'scaffold',
    materials: { solid: MATERIAL.PLATE_METAL, oneway: MATERIAL.PLATE_METAL, ladder: MATERIAL.PLATE_METAL, hazard: MATERIAL.PLATE_METAL },
    lightScript: { mode: 'zonesX', zones: ['neon_magenta', 'neon_cyan', 'neon_green'], accent: 'neon_purple', stripRadius: 96, stripIntensity: 1.0 },
    graph: { combatMin: 4, combatMax: 6, treasure: 1, terminal: 1 },
    templatePool: ['sc_entrance_01', 'sc_combat_01', 'sc_combat_02', 'sc_combat_03', 'sc_combat_04', 'sc_combat_05',
      'sc_treasure_01', 'sc_terminal_01', 'sc_exit_01'],
    enemyPool: [
      { id: 'brawler', cost: 1, cap: 4, cls: 'ground', minTier: 0, weight: 3 },
      { id: 'trooper', cost: 2, cap: 3, cls: 'ground', minTier: 0, weight: 3 },
      { id: 'drone', cost: 2, cap: 3, cls: 'air', minTier: 0, weight: 2 },
      { id: 'turret', cost: 2, cap: 2, cls: 'ground', minTier: 0, weight: 1 },
      { id: 'gunner', cost: 3, cap: 1, cls: 'ground', minTier: 1, weight: 1 },
    ],
    elite: { id: 'bruiser', chance: 0.25, minCombatLength: 40 },
    enemyDamage: 1.15,        // wave 1A (danger pass)
    decor: { railing: 1, cable: 0.9, drape: 0.8, crate: 0.7, barrel: 0.35, sign: 3, silhouette: true, truss: true, terminalGlow: 3 },
  },
  {
    // Bible: sick green with amber work lamps. Amber is inside the 20 degree orange guard (G18)
    // and there is no undercroft palette file yet, so the second hue is the dim teal.
    id: 'undercroft', title: 'Undercroft',
    palette: 'undercroft', paletteFallback: 'scaffold',
    ambient: [0.04, 0.065, 0.045], ambientFloor: 0.28,
    fog: { color: [0.02, 0.07, 0.07], density: 0.14, falloff: 0.35, noiseScale: 1 / 48, scrollX: 0.05, scrollY: 0.01 },
    weather: { rain: 0, angle: 0, wetness: 0.5, wind: 0 },
    parallax: { city: false, layers: 0 },
    dressing: 'undercroft',
    reverb: 'sewer', music: 'undercroft',
    materials: { solid: MATERIAL.BRICK, oneway: MATERIAL.GRATING, ladder: MATERIAL.PLATE_METAL, hazard: MATERIAL.PIPEWORK },
    lightScript: { mode: 'authored', zones: ['neon_green', 'neon_cyan'], accent: 'neon_cyan', stripRadius: 88, stripIntensity: 0.9 },
    graph: { combatMin: 4, combatMax: 5, treasure: 1, terminal: 1 },
    templatePool: ['uc_entrance_01', 'uc_combat_01', 'uc_combat_02', 'uc_treasure_01', 'uc_terminal_01', 'uc_exit_01'],
    enemyPool: [
      { id: 'rat', cost: 1, cap: 5, cls: 'ground', minTier: 0, weight: 4 },
      { id: 'brawler', cost: 1, cap: 4, cls: 'ground', minTier: 0, weight: 3 },
      { id: 'trooper', cost: 2, cap: 2, cls: 'ground', minTier: 0, weight: 1 },
      { id: 'drone', cost: 2, cap: 2, cls: 'air', minTier: 0, weight: 1 },
    ],
    elite: null,
    enemyDamage: 1.15,        // wave 1A (danger pass): the first biome hit for almost nothing
    decor: { railing: 0.9, cable: 0.7, drape: 0.35, crate: 0.35, barrel: 0.45, sign: 0, silhouette: true, truss: false, terminalGlow: 1, pipes: true, lamps: true },
  },
  {
    // Full biome with its own rooms (data/templates/bazaar). templateBiome is only the fallback
    // for a library without them (generate.js prefers a biome's own rooms).
    id: 'bazaar', title: 'Neon Bazaar', templateBiome: 'scaffold',
    palette: 'bazaar', paletteFallback: 'scaffold',
    ambient: [0.07, 0.045, 0.1], ambientFloor: 0.36,
    fog: { color: [0.07, 0.03, 0.12], density: 0.07, falloff: 0.5, noiseScale: 1 / 64, scrollX: 0.08, scrollY: 0.02 },
    weather: { rain: 0.25, angle: 0.2, wetness: 0.7, wind: 0 },
    parallax: { city: true, layers: 3, style: 'bazaar', rain: 0.25, zones: ['neon_magenta', 'hazard', 'neon_cyan'] },
    dressing: 'bazaar',
    graph: { combatMin: 4, combatMax: 6, treasure: 1, terminal: 1 },
    decor: { railing: 0.8, cable: 0.4, drape: 0.5, crate: 0.7, barrel: 0.35, sign: 3, silhouette: true, truss: false, terminalGlow: 2 },
    reverb: 'street', music: 'scaffold',
    materials: { solid: MATERIAL.CONCRETE, oneway: MATERIAL.WOOD, ladder: MATERIAL.PLATE_METAL, hazard: MATERIAL.PLATE_METAL },
    lightScript: { mode: 'zonesX', zones: ['neon_magenta', 'neon_purple', 'neon_cyan'], accent: 'hazard', stripRadius: 96, stripIntensity: 1.1 },
    enemyPool: [
      { id: 'brawler', cost: 1, cap: 4, cls: 'ground', minTier: 0, weight: 2 },
      { id: 'trooper', cost: 2, cap: 3, cls: 'ground', minTier: 0, weight: 3 },
      { id: 'drone', cost: 2, cap: 4, cls: 'air', minTier: 0, weight: 3 },
      { id: 'turret', cost: 2, cap: 2, cls: 'ground', minTier: 0, weight: 1 },
    ],
    elite: { id: 'bruiser', chance: 0.3, minCombatLength: 40 },
  },
  {
    id: 'foundry', title: 'Foundry Deck', templateBiome: 'scaffold',
    palette: 'foundry', paletteFallback: 'scaffold',
    ambient: [0.085, 0.045, 0.04], ambientFloor: 0.34,
    fog: { color: [0.11, 0.035, 0.015], density: 0.08, falloff: 0.7, noiseScale: 1 / 56, scrollX: 0.04, scrollY: -0.06 },
    weather: { rain: 0, angle: 0, wetness: 0, wind: 0 },
    parallax: { city: true, layers: 3, style: 'foundry', rain: 0, zones: ['flame', 'flame', 'flame'] },
    dressing: 'foundry',
    // G18: the hero's flame burns blue-white here (main.js sets vfx.flameRamp from this).
    heroFlame: 'hud_blue',
    reverb: 'hall', music: 'scaffold',
    graph: { combatMin: 4, combatMax: 6, treasure: 1, terminal: 1 },
    materials: { solid: MATERIAL.DIRT, oneway: MATERIAL.GRATING, ladder: MATERIAL.PLATE_METAL, hazard: MATERIAL.PIPEWORK },
    decor: { railing: 1, cable: 0.35, drape: 0.2, crate: 0.3, barrel: 0.5, sign: 0, silhouette: true, truss: false, terminalGlow: 1 },
    // Deep orange and red are allowed here: the hero flame shifts to blue-white (G18).
    lightScript: { mode: 'zonesX', zones: ['flame', 'danger_red', 'flame'], accent: 'hud_blue', stripRadius: 96, stripIntensity: 1.0 },
    enemyPool: [
      { id: 'trooper', cost: 2, cap: 3, cls: 'ground', minTier: 0, weight: 2 },
      { id: 'gunner', cost: 3, cap: 2, cls: 'ground', minTier: 0, weight: 2 },
      { id: 'brawler', cost: 1, cap: 3, cls: 'ground', minTier: 0, weight: 2 },
      { id: 'turret', cost: 2, cap: 3, cls: 'ground', minTier: 0, weight: 2 },
      { id: 'drone', cost: 2, cap: 3, cls: 'air', minTier: 0, weight: 2 },
    ],
    elite: { id: 'bruiser', chance: 0.4, minCombatLength: 40 },
  },
  {
    // The played arena comes from game/boss.js buildForemanLevel (template foundry/boss_foreman_01), which
    // keeps this record's id, title, sound and flags. The graph, roster and elite below are not used in a run.
    id: 'foreman', title: 'The Foreman', stub: true, templateBiome: 'scaffold', final: true,
    palette: 'foundry', paletteFallback: 'scaffold',
    ambient: [0.08, 0.04, 0.035], ambientFloor: 0.3,
    weather: { rain: 0, angle: 0, wetness: 0, wind: 0 },
    reverb: 'hall', music: 'scaffold',
    lightScript: { mode: 'zonesX', zones: ['danger_red', 'flame', 'danger_red'], accent: 'hud_blue', stripRadius: 96, stripIntensity: 1.0 },
    graph: { combatMin: 1, combatMax: 1, treasure: 0, terminal: 0 },
    enemyPool: [
      { id: 'trooper', cost: 2, cap: 3, cls: 'ground', minTier: 0, weight: 2 },
      { id: 'gunner', cost: 3, cap: 2, cls: 'ground', minTier: 0, weight: 2 },
      { id: 'drone', cost: 2, cap: 2, cls: 'air', minTier: 0, weight: 1 },
    ],
    elite: { id: 'bruiser', chance: 1, minCombatLength: 0 },
  },
];

/** Every first-build biome by id (frozen). */
export const BIOMES = Object.freeze(Object.fromEntries(RAW.map((r) => [r.id, loadBiome(r)])));

/** @param {string} id @returns {Readonly<object>} BiomeDef; throws on an unknown id. */
export function getBiome(id) {
  const b = BIOMES[id];
  if (!b) throw new Error(`getBiome: unknown biome '${id}'`);
  return b;
}

/**
 * The record frameGraph.setBiome wants (same shape main.js builds by hand in wave 2).
 * @param {object} biome BiomeDef
 * @param {{rain:boolean, wet:boolean}} quality
 * @param {object} paletteDef the loaded palette JSON
 */
export function biomeFrameParams(biome, quality, paletteDef) {
  const w = biome.weather;
  const out = {
    palette: paletteDef,
    ambient: biome.ambient.slice(), ambientFloor: biome.ambientFloor,
    fog: { ...biome.fog, color: biome.fog.color.slice() },
    weather: { rain: quality && quality.rain ? w.rain : 0, angle: w.angle, wetness: quality && quality.wet ? w.wetness : 0, wind: w.wind },
  };
  // The picture behind the play layer (render/parallax.js setBiome). A biome without one keeps the
  // field absent; main.js then switches the groups off.
  const p = biome.parallax;
  if (p.city) out.parallax = { style: p.style, groups: p.layers, rain: quality && quality.rain ? p.rain : 0, ...(p.zones ? { zones: p.zones.slice() } : {}) };
  return out;
}

/**
 * Look theme of a room from its tiles, by the material of most of its solid cells: brick = 1
 * (sewer), concrete = 2 (bazaar containers), dirt = 3 (foundry iron), anything else 0 (street).
 * The numbers are materials.glsl.js MAT_THEME. render/terrain.js calls it per room.
 */
export function roomTheme(collision, material, n) {
  let solid = 0, brick = 0, concrete = 0, iron = 0;
  for (let i = 0; i < n; i++) {
    if (collision[i] !== TILE.SOLID) continue;
    solid++;
    const m = material[i];
    if (m === MATERIAL.BRICK) brick++;
    else if (m === MATERIAL.CONCRETE) concrete++;
    else if (m === MATERIAL.DIRT) iron++;
  }
  if (brick * 2 > solid) return 1;
  if (concrete * 2 > solid) return 2;
  return iron * 2 > solid ? 3 : 0;
}

/** Ramp name for a light at room x (px) under the biome's light script; `authored` is the template's colour. */
export function lightColourAt(biome, xPx, roomWpx, authored) {
  const s = biome.lightScript;
  if (s.mode !== 'zonesX' || s.zones.length === 0) return authored || s.zones[0] || 'neon_cyan';
  if (authored === s.accent) return authored;                 // accents (vault, terminal glow) keep their colour
  const t = xPx / Math.max(roomWpx, 1);
  const n = s.zones.length;
  return s.zones[Math.min(n - 1, Math.max(0, Math.floor(t * n + (t < 0.5 ? 0.02 : -0.02))))];
}
