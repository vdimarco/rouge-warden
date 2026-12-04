// audio/bank.js: the sound bank. Lane N.
// A bank file (src/data/sfx/*.json) is the audio twin of the rig data: parameter sets, no samples.
//   { id, version, sounds: { [name]: SoundDef } }
//   SoundDef = { layers: Layer[1..3], variants?: 2..4, gain?, peak?, bus?: 'sfx'|'ui',
//                priority?: 0..3, tell?: boolean, duck?: [depth, holdSeconds], jitter?: 0..1, spatial?: boolean }
// Layers are described in sfxr.js. loadBank renders every variant once and hands the samples to
// the engine. Several files can be loaded; ids are stable for the life of the page.
//
// soundId(name) may be called before the bank is loaded (clip loaders map `ev.sound` names at
// load time): it reserves the id, and playing an id with no samples yet is a silent no-op.

import { AUDIO } from '../config.js';
import { renderSound } from './sfxr.js';

/** Every sound the game code may ask for. tools/tests/N checks that the bank files cover it. */
export const REQUIRED_SOUNDS = Object.freeze([
  'footstep', 'jump', 'land', 'roll',
  'saber_swing_1', 'saber_swing_2', 'saber_swing_3', 'saber_hit',
  'blaster_shot', 'parry', 'hurt', 'death',
  'enemy_alert', 'enemy_shot', 'drone_charge', 'drone_fire',
  'explosion', 'crate_break',
  'pickup_bit', 'pickup_cell', 'portal_enter',
  'ui_move', 'ui_select', 'medkit',
  // wave 1A (src/data/sfx/player.json): the hero's shield breaking, the low-health heartbeat
  'hero_shield_crack', 'heartbeat',
  // lane LOOT (src/data/sfx/loot.json)
  'katana_swing', 'baton_swing', 'baton_zap', 'scatter_shot', 'rail_shot', 'emp_pulse', 'sentry_fire', 'blink',
  'mine_arm', 'cryo_blast', 'flame_wave', 'overdrive', 'augment_pick', 'item_take', 'chain_zap',
  // lane ARSENAL (src/data/sfx/loot.json): new weapons, skills, and the charge cues
  'bow_shot', 'frost_hit', 'disc_throw', 'disc_hit', 'bolt_shot', 'bolt_beep', 'hose_burst', 'launcher_thump', 'lash_crack',
  'turret_fire', 'aegis_up', 'aegis_block', 'fan_throw', 'charge_ready', 'charge_release', 'charged_shot',
  // lane ITEMS2 (src/data/sfx/loot.json)
  'pike_thrust', 'maul_swing', 'maul_quake', 'fang_swing', 'fang_flurry', 'whip_swing', 'whip_crack',
  'shield_up', 'shield_block', 'shield_break', 'shield_parry', 'shield_pulse', 'hook_fire', 'hook_bite',
  'jaw_set', 'jaw_snap', 'well_throw', 'well_collapse', 'decoy_cast', 'decoy_hit', 'decoy_burst',
  'orbit_cast', 'orbit_cut', 'tether_cast', 'tether_zap', 'stasis_cast', 'siphon_set', 'siphon_pulse',
]);

/** Priority classes (research 06, 10.5). A voice is only stolen by an equal or higher class. */
export const PRIORITY = Object.freeze({ AMBIENT: 0, IMPACT: 1, PLAYER: 2, TELL: 3 });

/** Sample rate the bank is rendered at. The browser resamples an AudioBuffer of another rate. */
export const BANK_RATE = 44100;

let inUse = null;
/** The engine the last loadBank() registered with, or null. audio/cues.js plays through it. */
export function engineInUse() { return inUse; }

const ids = new Map();
const names = [];

/**
 * Stable numeric id for a sound name. Reserves a new id for a name not seen before.
 * @param {string} name
 * @returns {number}
 */
export function soundId(name) {
  let id = ids.get(name);
  if (id === undefined) { id = names.length; names.push(name); ids.set(name, id); }
  return id;
}

/** Name of an id, or undefined. */
export function soundName(id) { return names[id]; }
/** Number of ids reserved so far. */
export function soundCount() { return names.length; }

/** Variant count of a def, inside the config bounds. */
export function variantCount(def) {
  const v = typeof def.variants === 'number' ? def.variants | 0 : 3;
  return Math.min(AUDIO.variantsMax, Math.max(AUDIO.variantsMin, v));
}

/**
 * Render every variant of one sound.
 * @returns {Float32Array[]}
 */
export function renderVariants(def, sampleRate = BANK_RATE) {
  const n = variantCount(def);
  const out = new Array(n);
  for (let v = 0; v < n; v++) out[v] = renderSound(def, sampleRate, v);
  return out;
}

/** Problems in a bank file, as strings. Empty when it is well formed. */
export function validateBank(json) {
  const errs = [];
  if (!json || typeof json !== 'object' || !json.sounds || typeof json.sounds !== 'object') return ['bank has no "sounds" object'];
  for (const [name, def] of Object.entries(json.sounds)) {
    if (!def || !Array.isArray(def.layers) || def.layers.length < 1 || def.layers.length > 3) { errs.push(`${name}: needs 1 to 3 layers`); continue; }
    for (const [i, l] of def.layers.entries()) {
      if (l.kind && l.kind !== 'sfxr' && l.kind !== 'burst' && l.kind !== 'tone') errs.push(`${name}: layer ${i} has unknown kind "${l.kind}"`);
      for (const [k, v] of Object.entries(l)) if (typeof v === 'number' && !Number.isFinite(v)) errs.push(`${name}: layer ${i} ${k} is not finite`);
    }
    if (def.bus && def.bus !== 'sfx' && def.bus !== 'ui') errs.push(`${name}: bus must be sfx or ui`);
    if (def.duck && !(Array.isArray(def.duck) && def.duck.length === 2)) errs.push(`${name}: duck must be [depth, hold]`);
  }
  return errs;
}

/**
 * Render a bank file and register its sounds with the engine.
 * @param {object} json   a parsed bank file
 * @param {object} audio  the engine from createAudio(); needs audio.register(id, def, variants, sampleRate)
 * @returns {Promise<void>}
 */
export async function loadBank(json, audio) {
  const errs = validateBank(json);
  if (errs.length) throw new Error('loadBank: ' + errs.join('; '));
  for (const [name, def] of Object.entries(json.sounds)) {
    const id = soundId(name);
    audio.register(id, def, renderVariants(def, BANK_RATE), BANK_RATE);
  }
  inUse = audio;
}
