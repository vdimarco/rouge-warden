// audio/cues.js: short phrases for menu and game moments, built from bank sounds (pitch and time),
// so most need no bank entry of their own (wave 1A added hero_shield_crack and heartbeat). Plays through the engine the bank was loaded into; every call
// is a silent no-op before that and before the audio is unlocked.
//
//   cue.move(), cue.select(), cue.back()     menus (ui/menus.js calls these itself)
//   cue.roomClear(), cue.shieldBreak(), cue.heartbeat(), cue.denied(), cue.win(), cue.chest()     the game calls these

import { engineInUse, soundId } from './bank.js';

function note(name, rate, gain, delay) {
  const audio = engineInUse();
  if (!audio || !audio.ctx) return;
  audio.play(soundId(name), undefined, undefined, { rate, gain, when: delay ? audio.ctx.currentTime + delay : 0 });
}
/** Dip music and ambience under a phrase. */
function duck(depth, hold) { const audio = engineInUse(); if (audio) audio.duck(depth, hold); }

export const cue = Object.freeze({
  /** Cursor moved or a setting changed. */
  move() { note('ui_move', 1, 1, 0); },
  /** A menu item confirmed, a screen opened. */
  select() { note('ui_select', 1, 1, 0); },
  /** Back or close. */
  back() { note('ui_move', 0.7, 1.1, 0); },
  /** The last enemy of a room died and the portal opened: three rising notes and a shimmer. */
  roomClear() { duck(0.55, 0.6); note('ui_select', 0.75, 1.3, 0); note('ui_select', 1, 1.3, 0.1); note('pickup_cell', 1.12, 0.9, 0.2); },
  /** The shield broke: wave 1A's glass crack (its own preset), then a low glass ring. */
  shieldBreak() { duck(0.6, 0.3); note('hero_shield_crack', 1, 1, 0); note('pickup_cell', 0.42, 0.7, 0.07); },
  /** Wave 1A: one heartbeat at low health; `rate` above 1 is a faster, higher beat. */
  heartbeat(rate, gain) { note('heartbeat', rate, gain, 0); },
  /** E on something locked: two low buzzes. */
  denied() { note('ui_move', 0.42, 1.8, 0); note('ui_move', 0.34, 1.8, 0.1); },
  /** The run is won: a four note fanfare. */
  win() {
    duck(0.35, 1.4);
    note('ui_select', 0.75, 1.5, 0); note('ui_select', 0.945, 1.5, 0.15); note('ui_select', 1.125, 1.5, 0.3);
    note('ui_select', 1.5, 1.7, 0.5); note('pickup_cell', 1, 1.2, 0.5); note('portal_enter', 1.3, 0.7, 0.5);
  },
  /** Lane TUTOR: a repetition counted, and a lesson learned (a short rising pair). */
  lessonRep() { note('ui_select', 1.5, 0.8, 0); },
  lessonDone() { note('ui_select', 1.125, 1.2, 0); note('ui_select', 1.5, 1.3, 0.09); note('pickup_cell', 1.5, 0.8, 0.18); },
  /** A chest or crate opened. */
  chest() { note('crate_break', 1, 1, 0); note('pickup_cell', 1.25, 0.7, 0.12); },
});
