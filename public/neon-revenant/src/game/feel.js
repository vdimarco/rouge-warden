// game/feel.js: game feel in one place. Lane I. Hitstop, shake trauma, hit flash, zoom bump, and
// the calls into vfx, particles, lights and audio that go with a hit.
//
// Every dependency may be null (tests, headless): the call is skipped.
// Hitstop is clock.freezeEntity, which is max(existing, new) and capped (SYNTHESIS 1.6).
// No allocation after createFeel().

import { COMBAT, POOLS } from '../config.js';
import { TIMEGROUP } from '../contracts.js';

// kind -> [hitstop ticks, trauma, bump px, zoom bump, spark power, flash ticks, rumble ms]
const K = {
  light:      [COMBAT.hitstopLight, COMBAT.traumaLight, 1.5, 0,     1, COMBAT.flashTicks, 40],
  heavy:      [COMBAT.hitstopHeavy, COMBAT.traumaHeavy, 3,   0.015, 2, COMBAT.flashTicks, 80],
  crit:       [COMBAT.hitstopCrit,  COMBAT.traumaCrit,  4,   0.03,  3, COMBAT.flashTicks, 110],
  kill:       [COMBAT.hitstopKill,  COMBAT.traumaHeavy, 3,   0.02,  3, COMBAT.flashTicks, 90],
  eliteKill:  [COMBAT.eliteKillStop, 0.6,               5,   0.05,  3, COMBAT.flashTicks, 200],
  hurt:       [COMBAT.hitstopHurt,  COMBAT.traumaHurt,  4,   0,     2, COMBAT.flashTicks, 150],
  parry:      [COMBAT.hitstopParry, 0.3,                2,   0.04,  2, COMBAT.flashTicks, 100],
  projectile: [2,                   0.08,               1,   0,     1, COMBAT.flashTicks, 0],
  // Wave 1A: the hero's shield breaks. A short freeze, a jolt, glass shards; the sound is audio/cues.js shieldBreak.
  shieldBreak: [COMBAT.shieldBreakStop, 0.35,           3,   0.025, 2, COMBAT.flashTicks, 130],
};
// '' = no sound from here (the caller plays its own).
const SOUND = { light: 'saber_hit', heavy: 'saber_hit', crit: 'saber_hit', kill: 'saber_hit', eliteKill: 'explosion', hurt: 'hurt', parry: 'parry', projectile: 'saber_hit', shieldBreak: '' };
const GAIN = { light: 0.8, heavy: 1, crit: 1, kill: 1, eliteKill: 1, hurt: 1, parry: 1, projectile: 0.6, shieldBreak: 0 };

/**
 * @param {object|null} clock      core/time.js
 * @param {object|null} camera     game/camera.js
 * @param {object|null} lights     render/lights.js
 * @param {object|null} particles  game/particles.js
 * @param {object|null} audio      audio/engine.js
 * @param {object|null} input      core/input.js (rumble)
 * @param {{vfx?:object, soundId?:(name:string)=>number, emitters?:object}} [opts]
 *        vfx: game/vfx.js (sparks, flashes); soundId: audio/bank.js soundId; emitters: particles.js EMITTER
 */
export function createFeel(clock, camera, lights, particles, audio, input, opts) {
  const o = opts || {};
  const vfx = o.vfx || null;
  const EM = o.emitters || null;
  const sounds = {};
  const playOpts = { gain: 1 };
  const flash = new Uint8Array(POOLS.entities);
  let flashing = 0;

  function sound(name, x, y, gain) {
    if (!audio || !o.soundId) return;
    let id = sounds[name];
    if (id === undefined) { id = o.soundId(name); sounds[name] = id === undefined ? -1 : id; }
    if (id === undefined || id < 0) return;
    playOpts.gain = gain;
    audio.play(id, x, y, playOpts);
  }

  const feel = {
    /** Ticks of white flash left per entity id (index = id % POOLS.entities). */
    flash,
    /** Counts of calls, for tests and the profiler. */
    stats: { hits: 0, lands: 0 },
    /** Master switches (options menu, accessibility). */
    shakeScale: 1, hitstopScale: 1,

    /**
     * A hit landed at (x, y). dirX: the way the blow travels. Freezes attacker and victim, shakes,
     * flashes the victim, kicks the camera, throws sparks, plays the sound.
     * @param {'light'|'heavy'|'crit'|'kill'|'eliteKill'|'hurt'|'parry'|'projectile'|'shieldBreak'} kind
     */
    hit(kind, x, y, dirX, attackerId, victimId) {
      const k = K[kind] || K.light;
      feel.stats.hits++;
      const stop = Math.round(k[0] * feel.hitstopScale);
      if (clock && stop > 0) {
        const uncapped = kind === 'eliteKill';
        if (attackerId >= 0) clock.freezeEntity(attackerId, stop, uncapped);
        if (victimId >= 0) clock.freezeEntity(victimId, stop, uncapped);
        if (kind === 'eliteKill') {
          clock.setScale(TIMEGROUP.WORLD, COMBAT.eliteKillSlowScale, COMBAT.eliteKillSlowTime, true);
          clock.setScale(TIMEGROUP.PLAYER, COMBAT.eliteKillSlowScale, COMBAT.eliteKillSlowTime, true);
          clock.setScale(TIMEGROUP.ENEMY, COMBAT.eliteKillSlowScale, COMBAT.eliteKillSlowTime, true);
        }
      }
      if (camera) {
        camera.shake(k[1] * feel.shakeScale);
        camera.bump(dirX * k[2] * feel.shakeScale, 0);
        if (k[3] > 0) camera.bumpZoom(k[3]);
      }
      if (victimId >= 0 && kind !== 'parry') { const i = victimId % flash.length; if (flash[i] === 0) flashing++; flash[i] = k[5]; if (vfx && vfx.flashEntity) vfx.flashEntity(victimId, k[5]); }
      if (vfx && vfx.hitSpark) vfx.hitSpark(x, y, dirX, -0.3, k[4]);
      else if (particles && EM) particles.emit(EM.HIT_SPARK, x, y, dirX, -0.3, 6 + 4 * k[4]);
      if (particles && EM) {
        if (kind === 'kill' || kind === 'eliteKill') { particles.emit(EM.DEBRIS_GREEN, x, y, dirX, -0.8, kind === 'kill' ? 8 : 18); particles.emit(EM.DEBRIS_ORANGE, x, y, dirX, -0.6, 6); }
        else if (kind === 'hurt') particles.emit(EM.BLOOD_RED, x, y, dirX, -0.5, 6);
        else if (kind === 'shieldBreak') { particles.emit(EM.CRYSTAL, x, y, 0, -1, 18); particles.emit(EM.SPARK_BURST, x, y, dirX, -0.4, 8); }
      }
      if (!vfx && lights) lights.flash(x, y, 40 + 10 * k[4], 1, 0.7, 0.3, 1.4, 4);
      const sn = SOUND[kind];
      if (sn !== '') sound(sn || 'saber_hit', x, y, GAIN[kind] || 1);
      if (audio && audio.duck && (kind === 'eliteKill' || kind === 'hurt')) audio.duck(0.5, 0.2);
      if (input && input.rumble && k[6] > 0) input.rumble(k[6], kind === 'light' ? 0.2 : 0.5, kind === 'light' ? 0 : 0.6);
    },

    /** The hero landed at (x, y) (feet) with fall speed `speed` px/s. */
    land(x, y, speed) {
      feel.stats.lands++;
      if (particles && EM) particles.emit(EM.DUST, x, y - 1, 0, -1, speed > 300 ? 9 : 5);
      if (camera && speed > 200) {
        camera.bump(0, speed > 330 ? 3 : 1.5);
        if (speed > 330) camera.shake(0.12 * feel.shakeScale);
      }
      if (input && input.rumble && speed > 330) input.rumble(60, 0.3, 0.2);
    },

    /** A sound by name through the bank (the controller's clip SFX events use this). */
    sound,

    /** True while entity `id` should be drawn flashed. */
    flashing(id) { return flash[id % flash.length] > 0; },

    /** Once per tick (slot 10, "feel timers"): counts the flashes down. */
    update() {
      if (flashing === 0) return;
      for (let i = 0; i < flash.length; i++) {
        if (flash[i] > 0 && --flash[i] === 0) flashing--;
      }
    },
  };
  return feel;
}
