// Timed prizes off the lanes (P4D, R4; M-OBJECTIVES). Positions are data here, not in ardenmere.json.
// The rules (game/rules/index.js) run them; the bots read them through game/bots/objectives.js.
//
// Lantern wells: two wells on the river, lit at 2:00 and then every 2:00. A team that holds a lit well
// alone for `channel` seconds takes it: its heroes within `share` tiles get Wellglow, and the heroes inside
// share `gold`. A lit well that nobody takes stays lit. Both wells light at the same time.
// Beacon stones: two stones on the river near the side-lane corners, open from `first`. A team that holds
// a stone alone for `channel` seconds takes it: it sees `vision` tiles round the stone until the other
// team takes it back (not within `lock` seconds), and the heroes who took it share `gold`.
// `xp` (P4D fix): each hero inside when a well or stone is taken gets this XP, so a trip to it does not
// cost the levels a lane would give.
// Holding: heroes of one team inside `radius`, no enemy hero inside. Both teams inside: the count stops.
// Nobody inside: the count drains at `drain` times the fill rate. `contest`: the radius the checks and
// the bots use for "both teams came for it" (qa/hollow-crown/objectives.mjs).
// Points sit on the river line x = z and are mirrored through the map centre (content/structures.js
// mirror), so each team has the same walk to each pair. Checked open ground for a 2-tile disc
// (qa/hollow-crown/objectives.test.mjs).
import { ECONOMY } from './economy.js';

export const OBJECTIVES = Object.freeze({
  wells: Object.freeze([
    Object.freeze({ id: 'well-hollow', name: 'Hollow Well', at: Object.freeze([56, 56]) }),
    Object.freeze({ id: 'well-ford', name: 'Ford Well', at: Object.freeze([72, 72]) }),
  ]),
  beacons: Object.freeze([
    Object.freeze({ id: 'beacon-hollow', name: 'Hollow Beacon', at: Object.freeze([26, 26]) }),
    Object.freeze({ id: 'beacon-ford', name: 'Ford Beacon', at: Object.freeze([102, 102]) }),
  ]),
  well: Object.freeze({ first: 120, every: 120, warning: 10, focus: 30, radius: 2.5, channel: 8, drain: 2, contest: 8, share: 10, buff: 'wellglow', gold: 100, xp: 100 }),
  beacon: Object.freeze({ first: 60, radius: 3, channel: 8, drain: 2, contest: 8, vision: 10, kind: 'beacon-light', gold: 100, xp: 60, lock: 20 }),
});

// Both wells stay playable. A shared destination changes sides each wave of
// lanterns, including when a well remained lit through the previous round.
export function featuredWell(seconds, data = OBJECTIVES, stop = ECONOMY.hardStop) {
  const w = data.well;
  const round = Math.floor((seconds + w.warning - w.first) / w.every);
  const at = w.first + round * w.every;
  return round >= 0 && at < stop && seconds < at + w.focus ? round % data.wells.length : -1;
}

// Every objective as one flat list: { kind: 'well' | 'beacon', index, id, name, x, z }.
export const OBJECTIVE_LIST = Object.freeze([
  ...OBJECTIVES.wells.map((o, index) => Object.freeze({ kind: 'well', index, id: o.id, name: o.name, x: o.at[0], z: o.at[1] })),
  ...OBJECTIVES.beacons.map((o, index) => Object.freeze({ kind: 'beacon', index, id: o.id, name: o.name, x: o.at[0], z: o.at[1] })),
]);
