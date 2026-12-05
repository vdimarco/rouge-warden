// Round 12 (user: "add more story line so that in level 1 I can gain some abilities and items and get more powerful
// by completing some quests like a metroidvania, or castlevania"). The quests of the side area (level 1), the relics
// they give, and the levels that kills give. After the general traits of the genre only: a quest giver, gated
// places, relics that change the moves, and levels that raise the stats. Every name, line and place is our own.
//
// Pure. The progress object lives in the save (ui/save.js `progress`) and survives a death:
//   progress = { quests: { id: 'active' | 'done' }, relics: { id: true }, items: { id: true }, xp: n }
// The shell (views/game.js) calls talk() when the hero speaks to the Tender, take() when the hero takes an item,
// guardianDown() when the guardian of the area dies, and heroStats() when it builds a room's game.

import { HERO, DAMAGE } from './damage.js';

// XP for one kill. A guardian gives a lot, a simple foe of the first room a little.
export const XP = Object.freeze({ stray: 4, foe: 8, guardian: 30 });
// The XP at which each level starts. LEVELS[0] is level 1. The last entry is the top level.
export const LEVELS = Object.freeze([0, 20, 50, 100, 170, 260]);
// What one level above 1 gives: Integrity (max health) and bolt damage.
export const LEVEL_UP = Object.freeze({ hp: 10, shot: 1 });

export const RELICS = Object.freeze({
  gecko_pads: Object.freeze({ name: 'GECKO PADS', line: 'PUSH INTO A WALL TO CLING. JUMP TO KICK OFF IT.' }),
  arc_lens: Object.freeze({ name: 'ARC LENS', line: 'YOUR BOLTS HIT TWICE AS HARD.', shotMul: 2 }),
  // Round 13: the second view of a turn room (content/turn.js). Each relic with `angles` adds one view.
  prism: Object.freeze({ name: 'PARALLAX PRISM', line: 'PRESS {KEY} TO TURN THE VIEW.', angles: 1, use: 'turn', touch: 'TURN', view: 'side' }),
  core_plating: Object.freeze({ name: 'CORE PLATING', line: 'MAX INTEGRITY +25.', hp: 25 }),
  // Round 14: the way of seeing of the plan zone (content/lens.js). Keep the wiring under the frame, lay it down.
  // line: the card that shows when the relic is taken. '{KEY}' is the control of `use` for the input the player used
  // last (ui/input.js bindLabel; `touch` is the word on the touch button). The card stays until the first use, in
  // `view`. codex: the entry that opens with it (round 16, user: "How do I lay wire? It's not clear").
  keep_lens: Object.freeze({ name: 'KEEP LENS',
    line: '{KEY} KEEPS THE WIRING IN THE FRAME AHEAD OF YOU. {KEY} AGAIN LAYS IT DOWN THERE, TURNS AND ALL. HOLD {KEY} TO PUT THE WIRING BACK.',
    lens: true, use: 'turn', touch: 'LENS', view: 'plan', codex: 'c_keep_lens' }),
});

// The items that lie in the rooms. room: the side room (or, since round 14, the plan room). x, y: world px of the item's foot.
// The capacitor lies at the top of the shaft in the Test Keys, which only the Gecko Pads can climb.
// angle: the view of a turn room in which the item shows (content/turn.js). relic: the relic the item gives.
export const ITEMS = Object.freeze({
  capacitor: Object.freeze({ name: 'SPARE CAPACITOR', room: 'side_b', x: 592, y: 64 }),
  // Round 13: on the gallery of the Parallax Hall, which only a climb in both views reaches.
  arc_lens: Object.freeze({ name: 'ARC LENS', room: 'side_t', x: 250, y: 64, angle: 0, relic: 'arc_lens' }),
  // Round 14: on the floor of the plan room, by the bottom-left corner. room: a plan room here.
  keep_lens: Object.freeze({ name: 'KEEP LENS', room: 'demo_plan', x: 120, y: 216, relic: 'keep_lens' }),
});
// Round 14: the mark in progress.items that port P2 has power (the lens puzzle of the plan room is solved).
export const WIRED = 'wired_p2';
// Round 15: the mark of the solid room's core in progress.items: the core fits its socket and the stack is awake.
export const SIZED = 'sized_core';

// The Tender: an old repair drone of the fab. It stands in the first room. x, y: world px of its foot.
export const TENDER = Object.freeze({ room: 'side_a', x: 112, y: 224, name: 'TENDER' });

// The quests in order. The Tender gives the next one when the last one is done.
// track: the line of the HUD tracker, by the state of the world. reward: the relic.
export const QUESTS = Object.freeze([
  Object.freeze({ id: 'sweep', name: 'CLEAR THE STRAYS', reward: 'gecko_pads' }),
  Object.freeze({ id: 'capacitor', name: 'FIND THE CAPACITOR', reward: 'prism' }),
  Object.freeze({ id: 'cluster', name: 'BREAK THE CLUSTER', reward: 'core_plating' }),
]);

const LINES = Object.freeze({
  hello: [
    'A NEW FIDUCIAL. GOOD. I AM THE TENDER. I MEND THIS LINE.',
    'STRAY CHARGE FILLS THE SCRIBE LINE. CLEAR THE STRAYS, THEN COME BACK.',
    'DO IT, AND I GIVE YOU MY GECKO PADS.',
  ],
  sweepWait: ['THE STRAYS ARE STILL HERE. CLEAR THE SCRIBE LINE, THEN COME BACK.'],
  sweepDone: [
    'THE LINE IS QUIET. THANK YOU. TAKE THE GECKO PADS.',
    'PUSH INTO A WALL TO CLING. JUMP TO KICK OFF IT.',
    'MY SPARE CAPACITOR FELL INTO THE SHAFT IN THE TEST KEYS, PAST THE HATCH.',
    'CLIMB THE SHAFT WITH THE PADS AND BRING THE CAPACITOR TO ME.',
  ],
  capWait: ['THE CAPACITOR IS AT THE TOP OF THE SHAFT IN THE TEST KEYS. KICK FROM WALL TO WALL.'],
  capDone: [
    'MY CAPACITOR! IT WAKES THIS OLD PRISM. TAKE IT.',
    'PRESS {KEY} TO TURN THE VIEW. IN THE NEXT VIEW A FAR LEDGE CAN BE NEAR.',
    'PAST THE TEST KEYS IS THE PARALLAX HALL. TURN, CLIMB, AND FIND THE HIGH HATCH.',
    'A CLUSTER OF PARTICLES GUARDS THE PRINT PORT PAST IT. BREAK IT. ITS CORE WILL HARDEN YOUR SHELL.',
  ],
  clusterWait: ['THE CLUSTER GUARDS THE PRINT PORT, PAST THE PARALLAX HALL. TURN THE VIEW TO CLIMB TO IT.'],
  end: ['YOU BROKE THE CLUSTER. GO DOWN, SMALL ONE. THE CHIP IS DEEP.'],
});

export function emptyProgress() { return { quests: {}, relics: {}, items: {}, xp: 0 }; }

const ID = /^[\w:.-]{1,40}$/;
// Keep only known shapes. A broken part takes its default.
export function cleanProgress(raw) {
  const out = emptyProgress();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  if (raw.quests && typeof raw.quests === 'object') {
    for (const k of Object.keys(raw.quests)) if (ID.test(k) && (raw.quests[k] === 'active' || raw.quests[k] === 'done')) out.quests[k] = raw.quests[k];
  }
  for (const part of ['relics', 'items']) {
    const src = raw[part];
    if (src && typeof src === 'object' && !Array.isArray(src)) for (const k of Object.keys(src)) if (src[k] === true && ID.test(k)) out[part][k] = true;
  }
  if (Number.isFinite(raw.xp) && raw.xp >= 0) out.xp = Math.min(Math.floor(raw.xp), 1e6);
  return out;
}

export function levelOf(xp) {
  let lv = 1;
  for (let i = 1; i < LEVELS.length; i++) if (xp >= LEVELS[i]) lv = i + 1;
  return lv;
}
// 0 to 1: the part of this level's XP that the hero has. 1 at the top level.
export function levelPart(xp) {
  const lv = levelOf(xp);
  if (lv >= LEVELS.length) return 1;
  const a = LEVELS[lv - 1], b = LEVELS[lv];
  return (xp - a) / (b - a);
}

// The XP of one kill event's foe. e: the foe entity.
export function xpOf(e) { return e.guardian ? XP.guardian : e.simple ? XP.stray : XP.foe; }

// The hero's numbers for a room's game, from the progress.
// hpMax: Integrity. shot: the bolt's damage row. cling: the wall cling of the Gecko Pads.
// angles: how many views of a turn room the hero can use (1 to 4).
export function heroStats(p) {
  const lv = levelOf(p.xp);
  let hp = HERO.hp + (lv - 1) * LEVEL_UP.hp;
  if (p.relics.core_plating) hp += RELICS.core_plating.hp;
  const base = DAMAGE.hero_shot.amount;
  const amount = base * (p.relics.arc_lens ? RELICS.arc_lens.shotMul : 1) + (lv - 1) * LEVEL_UP.shot;
  const shot = amount === base ? DAMAGE.hero_shot : Object.freeze({ ...DAMAGE.hero_shot, amount });
  let angles = 1;
  for (const id of Object.keys(RELICS)) if (RELICS[id].angles && p.relics[id]) angles += RELICS[id].angles;
  return { level: lv, hpMax: hp, shot, cling: !!p.relics.gecko_pads, angles: Math.min(4, angles), lens: !!p.relics.keep_lens };
}

// The quest the Tender works on now: the first one that is not done. null when all are done.
export function currentQuest(p) { return QUESTS.find((q) => p.quests[q.id] !== 'done') || null; }

// Is the goal of an active quest met? world: { swept } (the scribe line has no foes in this run).
function ready(p, id, world) {
  if (id === 'sweep') return !!world.swept;
  if (id === 'capacitor') return !!p.items.capacitor;
  return false;                                           // the cluster: done by guardianDown()
}

function give(p, id, out) {
  const q = QUESTS.find((x) => x.id === id);
  p.quests[id] = 'done';
  p.relics[q.reward] = true;
  out.relics.push(q.reward);
  out.done.push(id);
}

// The hero speaks to the Tender. Changes the progress and returns what to show and what changed:
//   { lines: [...], relics: [ids given], done: [quest ids done], started: [quest ids given] }
export function talk(p, world = {}) {
  const out = { lines: [], relics: [], done: [], started: [] };
  const start = (id) => { if (!p.quests[id]) { p.quests[id] = 'active'; out.started.push(id); } };
  const q = currentQuest(p);
  if (!q) { out.lines.push(...LINES.end); return out; }
  if (q.id === 'sweep') {
    if (!p.quests.sweep) {
      start('sweep');
      if (!ready(p, 'sweep', world)) { out.lines.push(...LINES.hello); return out; }
      out.lines.push(LINES.hello[0]);                       // the strays are gone already: no task to give
    }
    if (!ready(p, 'sweep', world)) { out.lines.push(...LINES.sweepWait); return out; }
    give(p, 'sweep', out); start('capacitor');
    out.lines.push(...LINES.sweepDone);
    return out;
  }
  if (q.id === 'capacitor') {
    start('capacitor');
    if (!ready(p, 'capacitor', world)) { out.lines.push(...LINES.capWait); return out; }
    give(p, 'capacitor', out); start('cluster');
    out.lines.push(...LINES.capDone);
    return out;
  }
  start('cluster');
  out.lines.push(...LINES.clusterWait);
  return out;
}

// The hero takes an item from the floor. Returns true when it is new.
export function take(p, id) {
  if (!ITEMS[id] || p.items[id]) return false;
  p.items[id] = true;
  if (ITEMS[id].relic) p.relics[ITEMS[id].relic] = true;
  return true;
}

// The guardian of the side area is down: the last quest is done, and its relic is given.
// Returns the relic id, or '' when it was given before.
export function guardianDown(p) {
  if (p.quests.cluster === 'done') return '';
  p.quests.cluster = 'done';
  p.relics.core_plating = true;
  return 'core_plating';
}

// Has the Tender something new to say? (the "!" over its head)
export function tenderNews(p, world = {}) {
  const q = currentQuest(p);
  if (!q) return false;
  if (!p.quests[q.id]) return true;
  return q.id !== 'cluster' && ready(p, q.id, world);
}

// The line of the HUD tracker: short, so it fits beside the flasks (the Tender says where). world: { swept, strays (foes left in the scribe line, -1 when not known) }.
export function trackLine(p, world = {}) {
  const q = currentQuest(p);
  if (!q) return '';
  if (!p.quests[q.id]) return 'TALK TO THE TENDER';
  if (q.id === 'sweep') {
    if (world.swept) return 'RETURN TO THE TENDER';
    return world.strays > 0 ? 'CLEAR STRAYS: ' + world.strays + ' LEFT' : 'CLEAR THE STRAYS';
  }
  if (q.id === 'capacitor') return p.items.capacitor ? 'BRING IT TO THE TENDER' : 'FIND THE CAPACITOR';
  return 'BREAK THE CLUSTER';
}
