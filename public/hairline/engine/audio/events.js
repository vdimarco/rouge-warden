// The event table: which sound an event plays. Pure data. Runs in node.
// Keys are names on the core event bus. The game sends its events there as 'game:<type>' (game/index.js).
// An entry is one of:
//   { sfx: name }                                   always this effect
//   { by: 'amount' | 'kind' | 'src', map: {..}, else: name | null }   the record field chooses the effect
// and it may also carry an action for the engine:
//   music: song id | 'bed' (back to the bed of the view)      intensity: 'amount' | number
//   shrink: 'start' | 'stop'      bed: 'to' (the bed of the view in record.to)
//   hold: false (sound on again) | a reason: the sound stops when record.reason is that reason
// The record is the game's event record: { type, tick, x, y, id, src, target, amount, kind }.

export const EVENT_SFX = Object.freeze({
  // hero
  'step': { sfx: 'step' },                       // the view sends it on a foot plant (the game has no step event)
  'game:jump': { sfx: 'jump' },
  'game:land': { sfx: 'land' },
  'game:roll': { sfx: 'roll' },
  'game:swing': { by: 'amount', map: { 1: 'swing1', 2: 'swing2', 3: 'swing3' }, else: 'swing1' },
  'game:flask': { sfx: 'flask' },
  // combat
  'game:hit': { by: 'kind', map: { immune: 'block' }, else: 'hit' },
  'game:kill': { sfx: 'kill' },
  'game:hurt': { by: 'kind', map: { blocked: 'block' }, else: 'hurt' },
  'game:parry': { sfx: 'parry' },
  'game:block': { sfx: 'block' },
  'game:strike': { sfx: 'zap' },
  'game:shot': { by: 'kind', map: { carrier_shot: 'zap', bolt: 'swing1' }, else: null },   // round 11: the hero's bolt
  'game:hero:death': { sfx: 'death', intensity: 1 },
  // enemies and the boss: the tell of the one that winds up
  'game:telegraph': { by: 'src', map: {
    killer_particle: 'tell_killer_particle', via_void: 'tell_via_void', seu_strike: 'tell_seu_strike', hot_carrier: 'tell_hot_carrier',
    latchup: 'tell_latchup',
  }, else: null },
  'game:spawn': { by: 'src', map: {}, else: null, musicBySrc: { latchup: 'boss' } },
  'game:latch': { sfx: 'latch' },
  'game:powercycle': { sfx: 'powercycle' },
  'game:boss:phase': { sfx: 'boss_phase', intensity: 'amount' },
  'game:tap': { sfx: 'pickup_cell' },
  'game:reward': { sfx: 'ability', music: 'bed' },
  'game:run:end': { by: 'kind', map: {}, else: null, music: 'bed' },
  // world
  'game:pickup': { by: 'kind', map: { scrap: 'pickup', cell: 'pickup_cell' }, else: 'pickup' },
  'ability': { sfx: 'ability' },
  'port:locked': { sfx: 'deny' },
  // round 14: the lens of the plan room
  'lens:keep': { sfx: 'pickup_cell' },
  'lens:lay': { sfx: 'parry' },
  'lens:power': { sfx: 'ability' },
  'lens:reset': { sfx: 'port_charge' },   // round 16: the lens key held, the wiring goes back
  // Round 15: the core of the solid room. Lift, let go, and the fit that wakes the stack.
  'core:lift': { sfx: 'pickup_cell' },
  'core:drop': { sfx: 'parry' },
  'core:fit': { sfx: 'ability' },
  'descent:start': { sfx: 'port_charge', shrink: 'start' },
  'descent:end': { by: 'kind', map: {}, else: null, shrink: 'stop' },
  'view:change': { by: 'kind', map: {}, else: null, bed: 'to' },
  // A lost graphics context stops the sound. A pause menu does not: its own sounds must play.
  'pause': { by: 'kind', map: {}, else: null, hold: 'contextlost' },
  'resume': { by: 'kind', map: {}, else: null, hold: false },
  // menus: the shell sends these when the cursor moves and when a choice is made (ui.take() gives commands, not bus events)
  'ui:move': { sfx: 'ui_move' },
  'ui:ok': { sfx: 'ui_ok' },
});

// Game events that make no sound of their own, each with the reason. A test checks that every game event type is
// in EVENT_SFX or here.
export const SILENT = Object.freeze({
  'game:guardian:shed': 'each new particle sounds with its own spawn',
  'game:key': 'the guardian falls with the kill sound; the key sounds when the hero takes it (ability)',
  'game:aggro': 'the tell that follows is the warning',
  'game:attack': 'the tell ends on the attack; the hit or the hurt sounds',
  'game:guard': 'the parry or the block sounds when it works',
  'game:dodge': 'the roll already sounded',
  'game:reflect': 'it comes with the parry',
  'game:hitstop': 'a freeze, not a sound',
  'game:shake': 'the camera',
  'game:stun': 'it comes with the strike',
  'game:lodge': 'it comes with the hurt',
  'game:shake_off': 'it comes with the roll',
  'game:stick': 'the dash ends; no sound yet',
  'game:defect': 'no sound yet',
  'game:scar': 'no sound yet',
  'game:fizzle': 'nothing happens',
  'game:pit:open': 'the via void tell covers it',
  'game:pit:close': 'no sound yet',
  'game:impact': 'the hit or the hurt sounds',
  'game:drop': 'the pickup sounds',
});

// resolve(name, record) -> effect name or null.
export function resolve(name, rec) {
  const e = EVENT_SFX[name];
  if (!e) return null;
  if (e.sfx) return e.sfx;
  const v = rec ? rec[e.by] : undefined;
  const s = e.map[v];
  return s !== undefined ? s : e.else;
}

export const EVENT_NAMES = Object.freeze(Object.keys(EVENT_SFX));
