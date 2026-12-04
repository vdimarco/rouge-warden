// game/tutor.js: the tutorial's curriculum and its state. Lane TUTOR. Log: docs/log/TUTOR.md.
//
// One lesson at a time. Each time the hero enters a room he has not been in (this run), a lesson he can do
// there starts: the three core moves first (roll, charged strike, down slam: all offered in the first three
// new rooms, play-test 2), then a move just gained in the run, then a core move still not learned (every
// other new room, up to CORE_OFFERS offers), then the least offered, in curriculum order.
// A lesson is learned by doing the move: it counts the hero's own counters (game/player.js,
// game/loadout.js), 1 to 3 times. A move the player does unprompted (its card not up) counts too and is
// ticked off silently: no card, no reward, and the room's slot goes to another lesson.
// It never blocks, locks or pauses anything and it reads no RNG: the one thing it changes in a run is the
// small cells reward the caller pays.
//
// The record (meta.tutor, saved with the meta): what is learned and skipped, the pips and offers of each
// lesson, the active lesson, moves gained and waiting for a slot, the rooms of this run already entered, and
// the off switch.
//
// Merge with lane ITEMS2: what the hero carries closes some lessons. A parry shield in the ranged slot does not
// shoot, and its charged move is MELEE while it is held, so SHOOT and CHARGE SHOT wait for a gun (the card
// of the shield itself teaches the shield). A Shock Tether casts only on an enemy: its SKILL lesson waits for one.
//
// A replay lasts while the room can hold it. In a new room that cannot, it ends (FIX9: it never stalls the
// tutorial); if only the room lacked it (a ladder, a walkway) it comes back in the next room that has it.
//
// PARRY counts a hit really turned back. With no enemy about, a holographic shot flies at the hero on a beat
// (t.beat, drawn by ui/tutorcard.js) and a press timed to it counts the same.
//
//   const t = createTutor(meta, { enabled })
//   t.newRun()                       a new run: its rooms are all new (applied on the first tick, so the
//                                    backdrop run behind the title changes nothing)
//   t.resumeRun()                    a saved run goes on: the rooms it entered stay entered
//   t.enterRoom(key, info)           a room is up. info: { boss, ladder, walkway, wall, usable }
//   t.tick(h) -> id | ''             once per sim tick. h: { player, loot (loadout.state), uses, hostiles, quiet, hold, bossBar }
//                                    returns the id of a lesson learned by its card this tick (pay it)
//   t.skip() / t.replay(id) / t.setOff(bool)
//   t.coldOpen()                     wave 1C: this run starts with FIRST_STEPS, then HEAVY STRIKE (call after newRun)
//
// No allocation in tick() while nothing changes (a new room allocates its key).
//
// Wave 1B: the boss hint. The first time a boss with a break bar stands ready (h.bossBar: alive, past her
// intro), t.bossHint counts down BOSS_HINT_TICKS; ui/hud.js draws the melee slot with a ring that
// fills over and over under the break bar (hold to charge). A charged strike or her end stops it. It shows once
// per save (rec.bossHint), not while the tutorial is off, and it is not a lesson: no pips, no reward.

import { RUNE } from '../contracts.js';

export const TUTOR_REWARD = 2;                  // Neural Cells (in hand) for a lesson learned the first time
const QUIET_TICKS = 18;                         // the card waits this long after a line, a screen or a boss
export const FLASH_TICKS = 100;                 // the success card
export const BOSS_HINT_TICKS = 360;             // wave 1B: the boss hint (hold to charge), at most 6 s
const CORE = Object.freeze(['roll', 'heavy', 'slam']);
const CORE_OFFERS = 4;                          // an unlearned core move comes back early until it was offered this often
// the practice shot of PARRY: it leaves at beat 0 and lands at PARRY_BEAT.hit; a press in [hit - early, hit + late] turns it
export const PARRY_BEAT = Object.freeze({ period: 96, hit: 64, early: 20, late: 3 });

const L = (o) => Object.freeze(o);

/**
 * The curriculum, in teaching order. name: 1 to 3 words. text: one instruction, at most 6 words.
 * kb / pad: keycaps ('+' joins, '>' then, '/' or, 'HOLD' a word). touch: buttons (ui/touch.js ids) and
 * stick pushes ('s:side' | 's:up' | 's:down' | 's:wall'). btn / stick: what pulses on a phone. count: the
 * counter of snapshot() that a repetition raises. gate: the hero must have the move. need: the room must
 * hold it ('ladder' | 'walkway' | 'wall' | 'usable'). aid: 'melee' | 'shot' (a holographic target) |
 * 'ladder' | 'walkway' (a marker). gained: a move picked up in a run: it takes the next slot.
 */
export const LESSONS = L([
  L({ id: 'roll', name: 'DODGE ROLL', text: 'ROLL THROUGH DANGER', reps: 2, count: 'rolls',
    kb: ['SHIFT'], pad: ['B'], touch: ['roll'], btn: ['roll'], stick: '' }),
  L({ id: 'heavy', name: 'HEAVY STRIKE', text: 'HOLD ATTACK, THEN LET GO', reps: 2, count: 'heavy', aid: 'melee', gate: 'chargedMelee',
    kb: ['HOLD', 'J', '/', 'LMB'], pad: ['HOLD', 'X'], touch: ['HOLD', 'melee'], btn: ['melee'], stick: '' }),
  L({ id: 'slam', name: 'DOWN SLAM', text: 'JUMP, THEN PRESS DOWN', reps: 2, count: 'slams', aid: 'melee',
    kb: ['SPACE', '>', 'S'], pad: ['A', '>', 'DOWN'], touch: ['jump', '>', 's:down'], btn: ['jump'], stick: 'down' }),
  L({ id: 'move', name: 'RUN + JUMP', text: 'RUN, THEN JUMP', reps: 3, count: 'runJumps',
    kb: ['A', 'D', '+', 'SPACE'], pad: ['STICK', '+', 'A'], touch: ['s:side', '+', 'jump'], btn: ['jump'], stick: 'side' }),
  L({ id: 'drop', name: 'DROP DOWN', text: 'ON A WALKWAY: DOWN + JUMP', reps: 2, count: 'drops', need: 'walkway', aid: 'walkway',
    kb: ['S', '+', 'SPACE'], pad: ['DOWN', '+', 'A'], touch: ['s:down', '+', 'jump'], btn: ['jump'], stick: 'down', missing: 'FIND A WALKWAY' }),
  L({ id: 'ladder', name: 'LADDER', text: 'HOLD UP AT A LADDER', reps: 1, count: 'ladders', need: 'ladder', aid: 'ladder',
    kb: ['HOLD', 'W'], pad: ['HOLD', 'UP'], touch: ['HOLD', 's:up'], btn: [], stick: 'up', missing: 'FIND A LADDER' }),
  L({ id: 'combo', name: 'TRIPLE SLASH', text: 'ATTACK THREE TIMES FAST', reps: 2, count: 'combos', aid: 'melee', gate: 'combo',
    kb: ['J', 'J', 'J', '/', 'LMB'], pad: ['X', 'X', 'X'], touch: ['melee', 'melee', 'melee'], btn: ['melee'], stick: '', missing: 'NEEDS A COMBO WEAPON' }),
  L({ id: 'shot', name: 'SHOOT', text: 'TAP TO FIRE', reps: 3, count: 'shots', aid: 'shot', gate: 'gun',
    kb: ['K', '/', 'RMB'], pad: ['Y'], touch: ['ranged'], btn: ['ranged'], stick: '', missing: 'NEEDS A GUN' }),
  L({ id: 'charge', name: 'CHARGE SHOT', text: 'HOLD FIRE, THEN LET GO', reps: 2, count: 'charged', aid: 'shot', gate: 'chargedRanged',
    kb: ['HOLD', 'K', '/', 'RMB'], pad: ['HOLD', 'Y'], touch: ['HOLD', 'ranged'], btn: ['ranged'], stick: '', missing: 'NEEDS A GUN' }),
  L({ id: 'parry', name: 'PARRY', text: 'TAP JUST BEFORE A HIT', reps: 2, count: 'parried', aid: 'parry',
    kb: ['L', '/', 'CTRL'], pad: ['RT'], touch: ['parry'], btn: ['parry'], stick: '' }),
  L({ id: 'skill', name: 'SKILL', text: 'USE YOUR FIRST SKILL', reps: 1, count: 'skill1', gate: 'skill1',
    kb: ['Q'], pad: ['LB'], touch: ['grenade'], btn: ['grenade'], stick: '' }),
  L({ id: 'skill2', name: 'SECOND SKILL', text: 'USE YOUR NEW SKILL', reps: 1, count: 'skill2', gate: 'skill2', gained: true,
    kb: ['E'], pad: ['RB'], touch: ['skill2'], btn: ['skill2'], stick: '', missing: 'NEEDS A SECOND SKILL' }),
  L({ id: 'use', name: 'USE', text: 'STAND CLOSE, THEN USE', reps: 1, count: 'uses', need: 'usable',
    kb: ['E'], pad: ['UP'], touch: ['interact'], btn: ['interact'], stick: '', missing: 'FIND SOMETHING TO USE' }),
  L({ id: 'medkit', name: 'MEDKIT', text: 'HURT? STAND AND HEAL', reps: 1, count: 'heals', gate: 'medkit',
    kb: ['R'], pad: ['LT'], touch: ['medkit'], btn: ['medkit'], stick: '', missing: 'NEEDS DAMAGE AND A MEDKIT' }),
  L({ id: 'ult', name: 'OVERDRIVE', text: 'RING FULL: UNLEASH IT', reps: 1, count: 'ults', gate: 'ult', gained: true,
    kb: ['F'], pad: ['LS'], touch: ['ult'], btn: ['ult'], stick: '', missing: 'NEEDS A FULL RING' }),
  L({ id: 'airroll', name: 'AIR ROLL', text: 'JUMP, THEN ROLL IN AIR', reps: 2, count: 'airRolls', gate: 'airroll',
    kb: ['SPACE', '>', 'SHIFT'], pad: ['A', '>', 'B'], touch: ['jump', '>', 'roll'], btn: ['jump', 'roll'], stick: '', missing: 'AIR DASH REPLACES IT' }),
  L({ id: 'wall', name: 'WALL KICK', text: 'JUMP AT WALL, JUMP AGAIN', reps: 2, count: 'wallJumps', gate: 'wall', need: 'wall', gained: true,
    kb: ['A', 'D', '+', 'SPACE', '>', 'SPACE'], pad: ['STICK', '+', 'A', '>', 'A'], touch: ['s:wall', '+', 'jump', '>', 'jump'], btn: ['jump'], stick: 'side', missing: 'NEEDS THE MAG GRIPS' }),
  L({ id: 'double', name: 'DOUBLE JUMP', text: 'JUMP AGAIN IN MID-AIR', reps: 2, count: 'doubleJumps', gate: 'double', gained: true,
    kb: ['SPACE', '>', 'SPACE'], pad: ['A', '>', 'A'], touch: ['jump', '>', 'jump'], btn: ['jump'], stick: '', missing: 'NEEDS TWIN THRUSTERS' }),
  L({ id: 'airdash', name: 'AIR DASH', text: 'ROLL IN AIR TO DASH', reps: 2, count: 'airDashes', gate: 'airdash', gained: true,
    kb: ['SPACE', '>', 'SHIFT'], pad: ['A', '>', 'B'], touch: ['jump', '>', 'roll'], btn: ['jump', 'roll'], stick: '', missing: 'NEEDS THE AIR DASH' }),
]);

/**
 * Wave 1C, the cold open: a first visit's run starts with these steps, in order, before the curriculum, then the
 * HEAVY STRIKE lesson (hold to charge). A step's card and pulsing button come up at once (no wait for a new room)
 * and one press does it. They are not lessons: the lessons page does not list them, nothing of them is saved.
 */
export const FIRST_STEPS = L([
  L({ id: 'jump', name: 'JUMP', text: 'PRESS TO JUMP', reps: 1, count: 'jumps', kb: ['SPACE'], pad: ['A'], touch: ['jump'], btn: ['jump'], stick: '' }),
  L({ id: 'attack', name: 'ATTACK', text: 'HIT THE WIRE RATS', reps: 1, count: 'hits', kb: ['J', '/', 'LMB'], pad: ['X'], touch: ['melee'], btn: ['melee'], stick: '' }),
]);

const BY_ID = {};
for (const l of LESSONS) BY_ID[l.id] = l;
export const lessonById = (id) => BY_ID[id] || null;

const COUNTERS = ['jumps', 'attacks', 'hits', 'runJumps', 'drops', 'ladders', 'combos', 'rolls', 'shots', 'slams', 'heavy', 'charged', 'parries', 'parried', 'skill1', 'skill2', 'uses', 'heals', 'ults', 'airRolls', 'wallJumps', 'doubleJumps', 'airDashes'];

/** The hero's counters, read into `out`. practised: practice shots turned back. */
function snapshot(out, h, practised) {
  const p = h.player;
  out.runJumps = p.runJumps; out.drops = p.drops; out.ladders = p.ladders; out.combos = p.combos; out.rolls = p.rolls; out.shots = p.shots;
  out.slams = p.slams; out.heavy = p.chargedMelee; out.charged = p.chargedShots - p.shieldStrikes; out.parries = p.parries + p.shieldRaises; out.parried = p.parriesLanded + practised; out.skill1 = p.skill1Uses; out.skill2 = p.skill2Uses;
  out.jumps = p.jumps; out.attacks = p.attacks; out.hits = p.hitsDealt | 0;   // FIX11: the ATTACK step counts hits, not swings
  out.uses = h.uses; out.heals = p.heals; out.ults = h.loot.ultUses; out.airRolls = p.rollsInAir; out.wallJumps = p.wallJumps; out.doubleJumps = p.doubleJumps; out.airDashes = p.airDashes;
}

/** A skill that casts only on an enemy (game/gear.js refuses the cast without one). */
const NEEDS_ENEMY = 'shock_tether';
const castable = (id, h) => !!id && (id !== NEEDS_ENEMY || h.hostiles > 0);

/** Does the hero have the move now? */
function gateOpen(gate, h) {
  if (!gate) return true;
  if (!h || !h.player) return false;
  const p = h.player;                            // p.weapons makes an object: only the gates that need a def read it
  switch (gate) {
    case 'chargedMelee': return !!h.loot.melee;
    case 'combo': return p.comboLength >= 3;
    case 'gun': return !p.shieldCarried;
    case 'chargedRanged': { if (p.shieldCarried) return false; const r = p.weapons.ranged; return !!(r && r.charged); }
    case 'skill1': return castable(h.loot.skill1, h);
    case 'skill2': return castable(h.loot.skill2, h);
    case 'medkit': return p.medkits > 0 && p.hp < p.maxHp - 1;
    case 'ult': return h.loot.ult >= 1;
    case 'airroll': return !p.airDash;
    case 'wall': return (p.abilities & RUNE.MAG_GRIPS) !== 0;
    case 'double': return !!p.doubleJump;
    case 'airdash': return !!p.airDash;
    default: return false;
  }
}

const plain = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
function flags(v) { const out = {}; for (const k of Object.keys(plain(v))) if (BY_ID[k] && v[k]) out[k] = 1; return out; }
function counts(v, max) { const out = {}; for (const k of Object.keys(plain(v))) if (BY_ID[k] && v[k] > 0) out[k] = Math.min(max ? BY_ID[k].reps : 9999, v[k] | 0); return out; }

/** A saved record made whole (an old save has none). */
export function normalizeTutor(d) {
  const o = plain(d);
  return {
    done: flags(o.done), skip: flags(o.skip), had: flags(o.had), pips: counts(o.pips, true), offers: counts(o.offers, false),
    pri: Array.isArray(o.pri) ? o.pri.filter((id) => BY_ID[id]) : [],
    active: typeof o.active === 'string' && BY_ID[o.active] ? o.active : '',
    replay: !!o.replay, off: !!o.off, cored: !!o.cored,
    want: typeof o.want === 'string' && BY_ID[o.want] ? o.want : '',
    rooms: Array.isArray(o.rooms) ? o.rooms.filter((s) => typeof s === 'string').slice(-80) : [],
    bossHint: !!o.bossHint,                                   // wave 1B: the boss hint was shown
  };
}

/**
 * @param {{tutor: object, save: Function}} meta game/meta.js
 * @param {{enabled?: boolean}} [opts] enabled false: nothing starts, nothing is saved (harness pages)
 */
export function createTutor(meta, opts) {
  let enabled = !opts || opts.enabled !== false;
  const rec = meta.tutor;
  const now = {}, was = {};
  for (const k of COUNTERS) now[k] = was[k] = 0;
  let seenPlayer = null, lastH = null;
  let info = null;                       // the room that is up
  let roomKey = '', keyNew = false;      // a room was put up and the sim has not stepped in it yet
  let resetRooms = false;                // a new run: forget the rooms at its first tick
  let pending = false;                   // a new room is waiting for its lesson
  let quiet = 0, seen = false;
  let flashT = 0, flashId = '', flashFirst = false;
  let beat = 0, practised = 0;           // PARRY's practice shot: its clock, and the shots turned back
  let hintT = 0;                         // wave 1B: the boss hint's ticks left
  let step = -1;                         // wave 1C: the cold open's step that is up (FIRST_STEPS index), -1: none

  const save = () => { if (enabled) meta.save(); };
  const pipsOf = (id) => rec.pips[id] | 0;

  /** Can the room that is up hold this lesson? */
  function roomFits(l) {
    if (!info) return false;
    return !l.need || !!info[l.need];
  }
  function canDo(l, h) { return gateOpen(l.gate, h) && roomFits(l); }
  const open = (l) => !rec.done[l.id] && !rec.skip[l.id];

  function activate(id, replay) { rec.active = id; rec.replay = !!replay; seen = false; }

  /** A new room: which lesson it gets. */
  function pick(h) {
    const cur = BY_ID[rec.active] || null;
    if (cur && rec.replay) {
      if (canDo(cur, h)) return;                                    // a replay the player asked for stays while it can be done
      if (gateOpen(cur.gate, h)) rec.want = cur.id;                 // only the room lacks it: the next room that has it
      activate('');
      save();
    }
    if (rec.off) return;
    const wanted = BY_ID[rec.want];
    if (wanted && canDo(wanted, h)) { rec.want = ''; delete rec.pips[wanted.id]; activate(wanted.id, true); save(); return; }
    const ok = (l) => !!l && open(l) && canDo(l, h);
    let next = null;
    for (const id of CORE) if (!next && !rec.offers[id] && ok(BY_ID[id])) next = BY_ID[id];
    for (const id of rec.pri) if (!next && ok(BY_ID[id])) next = BY_ID[id];     // a move gained in the run
    if (!next && !rec.cored) {                                      // a core move walked past comes back soon
      let best = CORE_OFFERS;
      for (const id of CORE) { const l = BY_ID[id]; if (l !== cur && ok(l) && (rec.offers[id] | 0) < best) { next = l; best = rec.offers[id] | 0; } }
    }
    if (!next) {
      let best = 1e9;
      for (const l of LESSONS) if (l !== cur && ok(l) && (rec.offers[l.id] | 0) < best) { next = l; best = rec.offers[l.id] | 0; }
    }
    if (!next && ok(cur)) next = cur;                               // nothing else: it stays
    activate(next ? next.id : '');
    rec.cored = !!next && CORE.indexOf(next.id) >= 0;
    save();
  }

  function learn(l) {
    rec.done[l.id] = 1; delete rec.skip[l.id]; delete rec.pips[l.id];
    rec.pri = rec.pri.filter((id) => id !== l.id);
    if (rec.want === l.id) rec.want = '';
  }

  const t = {
    get enabled() { return enabled; },
    rec, lessons: LESSONS,
    /** The active lesson, or null. */
    get lesson() { return step >= 0 ? FIRST_STEPS[step] : BY_ID[rec.active] || null; },
    /** Wave 1C: the cold open's step that is up (FIRST_STEPS index), -1 when none. */
    get step() { return step; },
    /** Pips of the active lesson. */
    get pips() { return step < 0 && rec.active ? pipsOf(rec.active) : 0; },
    /** The success card: the lesson it is for, or null; and the ticks it has left. */
    get flash() { return flashT > 0 ? BY_ID[flashId] : null; },
    get flashTicks() { return flashT; },
    /** True when the success card is for a lesson learned the first time (it paid cells). */
    get flashFirst() { return flashFirst; },
    get off() { return rec.off; },
    /** Wave 1B: the boss hint (hold to charge): ticks left, 0 when it is not up. */
    get bossHint() { return hintT; },
    /** PARRY's practice shot: ticks since it left (0: none up). */
    get beat() { return beat; },
    /** True while the very first lesson of all waits for its card or is up: ambient story lines wait for it. */
    get opens() {
      if (!enabled || rec.off) return false;
      let n = 0;
      for (const k in rec.offers) if (rec.offers[k]) n++;
      if (n === 0) return !!rec.active || pending || keyNew;
      return n === 1 && (flashT > 0 || !!(rec.active && rec.offers[rec.active]));
    },
    /** True when a card should be up (the caller still checks menus and screens). */
    get visible() {
      if (!enabled || !info) return false;
      if (step >= 0) return true;                                     // wave 1C: the first steps stay up through the rat fight
      if (quiet < QUIET_TICKS) return false;
      if (flashT > 0) return true;
      const l = BY_ID[rec.active];
      if (!l) return false;
      if (rec.replay) return true;
      return !rec.off && roomFits(l) && gateOpen(l.gate, lastH);
    },
    /** For a replay the room or the hero cannot hold yet: what is missing, else ''. */
    get missing() {
      const l = BY_ID[rec.active];
      if (!l || !rec.replay || (roomFits(l) && gateOpen(l.gate, lastH))) return '';
      if ((l.id === 'skill' && lastH && lastH.loot.skill1 === NEEDS_ENEMY) || (l.id === 'skill2' && lastH && lastH.loot.skill2 === NEEDS_ENEMY)) return 'NEEDS AN ENEMY';
      return l.missing || '';
    },
    /** 'active' | 'done' | 'skip' | 'locked' | 'open', for the lessons page. */
    status(id) {
      const l = BY_ID[id];
      if (rec.active === id) return 'active';
      if (rec.done[id]) return 'done';
      if (rec.skip[id]) return 'skip';
      if (l.gained && !rec.had[id]) return 'locked';
      return 'open';
    },
    get learned() { return Object.keys(rec.done).length; },
    /** The room that is up (tests). */
    get info() { return info; },
    /** Repetitions counted by a card since the page loaded (the card's tick sound, tests). */
    reps: 0,
    /** Moves ticked off without a card since the page loaded (tests). */
    silent: 0,

    /** Harness pages switch the tutorial on and off between loads. */
    enable(on) { enabled = !!on; },

    newRun() { resetRooms = true; info = null; pending = false; quiet = 0; flashT = 0; seen = false; seenPlayer = null; hintT = 0; step = -1; },
    resumeRun() { resetRooms = false; info = null; pending = false; quiet = 0; flashT = 0; seen = false; seenPlayer = null; hintT = 0; step = -1; },
    /** Wave 1C: this run starts with the cold open's steps (after newRun). Not with the tutorial off. */
    coldOpen() { if (enabled && !rec.off) step = 0; },

    /** A room is up. key names it within the run; roomInfo says what it holds. */
    enterRoom(key, roomInfo) { info = roomInfo; roomKey = key; keyNew = true; quiet = 0; pending = false; },

    tick(h) {
      if (!enabled) return '';
      lastH = h;
      if (keyNew) {
        keyNew = false;
        if (resetRooms) { resetRooms = false; rec.rooms.length = 0; }
        if (rec.rooms.indexOf(roomKey) < 0) {
          rec.rooms.push(roomKey);
          if (rec.rooms.length > 80) rec.rooms.shift();
          pending = !info.boss;                                      // a boss room starts no lesson
          save();
        }
      }
      if (h.player !== seenPlayer) { seenPlayer = h.player; beat = 0; snapshot(was, h, practised); }   // a new hero: his counters start again
      quiet = h.quiet ? Math.min(quiet + 1, 1000) : 0;
      // the practice shot flies while PARRY's card is up and nothing real is about to hit
      if (rec.active === 'parry' && seen && !h.hostiles && t.visible) {
        if (h.player.parries + h.player.shieldRaises > was.parries && beat >= PARRY_BEAT.hit - PARRY_BEAT.early && beat <= PARRY_BEAT.hit + PARRY_BEAT.late) { practised++; beat = 0; }
        beat = (beat + 1) % PARRY_BEAT.period;
      } else beat = 0;
      snapshot(now, h, practised);
      // wave 1C: the cold open's steps, in order; after the last, HEAVY STRIKE is up (unless it is learned already)
      if (step >= 0 && now[FIRST_STEPS[step].count] > was[FIRST_STEPS[step].count]) {
        t.reps++;
        if (++step >= FIRST_STEPS.length) {
          step = -1; pending = false;
          if (open(BY_ID.heavy) && canDo(BY_ID.heavy, h)) { activate('heavy'); save(); } else pending = true;
        }
      }
      // moves gained in the run wait for the next slot
      for (let i = 0; i < LESSONS.length; i++) {
        const l = LESSONS[i];
        if (!l.gained || rec.had[l.id] || !gateOpen(l.gate, h)) continue;
        rec.had[l.id] = 1;
        if (open(l)) rec.pri.push(l.id);
        save();
      }
      if (flashT > 0 && h.quiet) flashT--;                            // the success card waits out a line too
      if (pending && step < 0 && !h.hold && flashT === 0) { pending = false; pick(h); }
      let learned = '';
      const cur = BY_ID[rec.active];
      if (cur && !seen && t.visible) {                                // the card is up: this is an offer
        seen = true;
        rec.offers[cur.id] = (rec.offers[cur.id] | 0) + 1;
        rec.pri = rec.pri.filter((id) => id !== cur.id);
        save();
      }
      for (let i = 0; i < LESSONS.length; i++) {
        const l = LESSONS[i], d = now[l.count] - was[l.count];
        if (d <= 0) continue;
        const prompted = l === cur && seen && (!rec.off || rec.replay);
        if (!prompted && !open(l)) continue;
        rec.pips[l.id] = Math.min(l.reps, pipsOf(l.id) + d);
        if (prompted) t.reps++;
        if (rec.pips[l.id] >= l.reps) {
          const first = !rec.done[l.id];
          learn(l);
          if (prompted) {
            flashId = l.id; flashT = FLASH_TICKS; flashFirst = first; activate('');
            if (first) learned = l.id;
          } else {
            t.silent++;
            if (l === cur && !rec.replay) { activate(''); pending = true; }     // the slot goes to another move
          }
        }
        save();
      }
      // wave 1B: the boss hint, once per save, while she stands ready; a charged strike ends it
      if (hintT > 0) hintT = !h.bossBar || now.heavy > was.heavy ? 0 : hintT - 1;
      else if (h.bossBar && !rec.bossHint && !rec.off) { hintT = BOSS_HINT_TICKS; rec.bossHint = true; save(); }
      for (let i = 0; i < COUNTERS.length; i++) was[COUNTERS[i]] = now[COUNTERS[i]];
      return learned;
    },

    /** The player does not want this one. It stays unlearned and can be replayed from the pause menu. */
    skip() {
      if (step >= 0) { step = -1; pending = true; return true; }      // wave 1C: SKIP ends the cold open's steps
      const l = BY_ID[rec.active];
      if (!l) { if (flashT > 0) { flashT = 0; return true; } return false; }
      if (!rec.done[l.id]) rec.skip[l.id] = 1;
      delete rec.pips[l.id];
      if (rec.want === l.id) rec.want = '';
      rec.pri = rec.pri.filter((id) => id !== l.id);
      activate('');
      save();
      return true;
    },

    /** Practise a lesson (again), now: from the pause menu. */
    replay(id) {
      if (!enabled || !BY_ID[id]) return false;
      delete rec.pips[id]; delete rec.skip[id];
      flashT = 0; pending = false; rec.want = ''; step = -1;
      activate(id, true);
      save();
      return true;
    },

    /** The whole tutorial off or on. Off drops the card; on, the next new room starts a lesson. */
    setOff(off) {
      rec.off = !!off;
      if (rec.off) { flashT = 0; pending = false; rec.want = ''; step = -1; activate(''); hintT = 0; }
      save();
    },
  };
  return t;
}
