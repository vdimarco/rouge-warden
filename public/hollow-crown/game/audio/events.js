// Hollow Crown event-to-sound map (package G7).
// SIM_SOUNDS[type]: a sound id, or a function (e, look) -> id | null, for engine/sim events
// (engine/sim/evpool.js records, delivered as (e, type)) and rule events (game/rules emit `type`).
// ANIM_SOUNDS[name]: a sound id for named animation cues (design/anim/README.md); the `sfx` cue
// carries its id in `data`. soundFor(e, type, look) -> id | null.
// `look` answers questions about units: { isHero(id), isStructure(id), team(id), kind(id), pos(id, out) }.
// Sim damage types (engine/sim/combat.js DTYPE): 0 steel, 1 arcane, 2 true, 3 heal.
// Damage flags (engine/sim/world.js DMG): 1 attack, 2 ability, 16 damage over time.
import { ECONOMY } from '../content/economy.js';

const DOT = 16;
const SUDDEN_STEP = 1 + Math.ceil((ECONOMY.finish.suddenFrom - ECONOMY.finish.from) / 60);
const HIT_BY_TYPE = ['hit-steel', 'hit-arcane', 'hit-true'];

// R5 (P5D, events.js owner): the four wave-1 heroes (P5A) have no patches of their own yet, so each spell
// borrows the patch of a first-six spell of the same shape (a dash, a ground blast, an ally save, a lob).
// Replace an entry when its own patch lands in sfx.js.
export const CAST_STANDIN = Object.freeze({
  'pell.q': 'sela.q', 'pell.w': 'gorrum.w', 'pell.e': 'mirrow.e', 'pell.r': 'mirrow.r',
  'hesper.q': 'brannoc.q', 'hesper.w': 'wren.e', 'hesper.e': 'gorrum.e', 'hesper.r': 'brannoc.r',
  'fenna.q': 'oriel.q', 'fenna.w': 'wren.w', 'fenna.e': 'oriel.e', 'fenna.r': 'oriel.r',
  'ossery.q': 'sela.w', 'ossery.w': 'wren.q', 'ossery.e': 'gorrum.q', 'ossery.r': 'sela.r',
  // R6 wave 2 (P6A heroes; added at R6 integration).
  'corran.q': 'brannoc.w', 'corran.w': 'oriel.w', 'corran.e': 'sela.e', 'corran.r': 'gorrum.w',
  'ysolde.q': 'wren.q', 'ysolde.w': 'wren.w', 'ysolde.e': 'mirrow.q', 'ysolde.r': 'brannoc.r',
  'dace.q': 'sela.w', 'dace.w': 'mirrow.q', 'dace.e': 'mirrow.e', 'dace.r': 'sela.r',
  'hollin.q': 'gorrum.q', 'hollin.w': 'wren.e', 'hollin.e': 'gorrum.w', 'hollin.r': 'gorrum.r',
  'quill.q': 'sela.r', 'quill.w': 'gorrum.e', 'quill.e': 'sela.e', 'quill.r': 'sela.q',
  'lisle.q': 'mirrow.q', 'lisle.w': 'wren.w', 'lisle.e': 'oriel.e', 'lisle.r': 'wren.r',
});
export const SIM_SOUNDS = {
  damaged: (e, look) => {
    if (e.type === 3 || (e.flags & DOT)) return null; // heals and ticks stay quiet
    if (look && look.isStructure(e.target)) return 'hit-stone';
    return HIT_BY_TYPE[e.type] || 'hit-steel';
  },
  // Only tower shots: hero and creep shots are heard through their anim cues (twang, sling-snap).
  projectile: (e, look) => (look && look.isStructure(e.owner) ? (look.team(e.owner) === 1 ? 'tower-veil' : 'tower-ember') : null),
  cast: (e) => (e.ability ? CAST_STANDIN[e.ability] || e.ability : null),
  blink: 'blink',
  dash: 'dash',
  leap: 'leap',
  land: 'land-heavy',
  // Rule events (game/rules) and kit hooks (game/rules/hooks.js).
  heatBurst: 'brannoc.e',
  resonance: 'wren.trait',
  structureDestroyed: (e) => e.structure === 'crownstone' ? 'crown-fall' : 'building-fall',
  heroKilled: 'hero-down',
  bossSpawned: 'boss-roar',
  telegraph: 'telegraph',
  wave: 'wave-horn',
  empowered: 'horn-low',
  holdFast: 'hold-fast',
  // The rules repeat this event every minute. Reserve calls for the two announced changes.
  finishing: (e) => e.step === SUDDEN_STEP ? 'last-stand' : e.step === 1 ? 'bell' : null,
};

export const ANIM_SOUNDS = {
  sfx: (e) => e.data || null,
  // heroes-1 named sound cues
  whoosh: 'whoosh', twang: 'twang', grunt: 'grunt', gasp: 'gasp', groan: 'groan',
  kilnFlare: 'kiln-flare', pump: 'bellows-pump', leapStart: 'leap', land: 'land-heavy', scrape: 'shovel-scrape',
  fuseLit: 'fuse-lit', strike: 'match-strike', dashStart: 'dash', candleOut: 'candle-out',
  staffTap: 'staff-tap', cough: 'cough', focusStart: 'focus', gogglesDown: 'goggles', gogglesUp: 'goggles',
  blow: 'blow', beadCrack: 'bead-crack', shatter: 'glass-crack', dropWeapon: 'drop-metal',
  // heroes-2 and units visual cues that also make a sound
  snuff: 'snuff-hit', crack: 'root-crack', mossGrow: 'moss-grow', blinkOut: 'flit',
  thud: 'body-thud', dissolve: 'dissolve', sink: 'sink', breakApart: 'crack-small',
  emberOut: 'fire-out', fireOut: 'fire-out',
  // footsteps (heroes only, see createGameAudio)
  footL: 'step', footR: 'step', footFL: 'step-heavy', footFR: 'step-heavy', footHL: 'step-heavy', footHR: 'step-heavy',
  footPairA: 'step-heavy', footPairB: 'step-heavy', footFront: 'step-heavy', footHind: 'step-heavy',
};

// HUD sounds by meaning (bus ui, played with createGameAudio().ui(id)). P3C: a refused cast plays
// 'ui-clink' when hud-model refuse() shows its line (so it shares the 0.6 s rate limit). The sim's
// castFailed is not in SIM_SOUNDS: bots get refused too, and only the player's refusals make a sound.
export const UI_SOUNDS = { refused: 'ui-clink', error: 'ui-error', confirm: 'ui-confirm' };

export const FOOTSTEPS = new Set(['footL', 'footR', 'footFL', 'footFR', 'footHL', 'footHR', 'footPairA', 'footPairB', 'footFront', 'footHind']);

// Sound id for one event, or null. type 'anim' reads ANIM_SOUNDS by e.name; any other type reads
// SIM_SOUNDS (type defaults to e.type for records that carry it).
export function soundFor(e, type, look) {
  if (!e) return null;
  if (type === 'anim') {
    const v = ANIM_SOUNDS[e.name];
    return typeof v === 'function' ? v(e) : v || null;
  }
  const v = SIM_SOUNDS[type || e.type];
  return typeof v === 'function' ? v(e, look) : v || null;
}

// Lantern flares (R5 P5D, M-PINGS): UI-bus sounds of the player's team's pings, by type (main.js plays
// them on the 'ping' event; the other team's pings are never heard).
export const PING_SOUNDS = Object.freeze({ gather: Object.freeze(['ui-ping']), danger: Object.freeze(['ui-ping', 'horn-low']), omw: Object.freeze(['chime']) });
