// Side view (tier A). Hero on a B1 hall: copper deck and stage, teal dielectric, cyan sparks.
// Look target: games/hairline/refs/locked/anchor.jpg. Views only fill the G-buffer and the light list.
//
// Layers, back to front (the parallax factor is how much of the camera move a layer follows):
//   back wall (1.0), wall traces (0.3), far machines and ducts (0.45), mid pipes and tanks (0.7),
//   level (1.0), hero and particles, near silhouettes (1.25).
// Depth by colour (round 5): each back layer is tinted toward the wall teal and has less contrast, so only
// the play layer is full copper. The far layer is flat grey-teal (about 70 % wall colour) with no outline and
// no lamp light (palette fog). The mid layer is dark copper (about 40 % wall colour), lit, with no outline.
// Level pieces have a 1 px outline in one colour (OUTLINE).
// The back wall (round 6) has one vertical band of light under the lamp: the wall, the band and its core are
// three flat teal steps, and each step edge is a 2 px checker. The ceiling band and the skirting are darker.
// The stage lamp is a cone light (API.md, round 4): one cone in three flat steps from the lamp down, on the
// back wall, behind every other layer. Its last step ends on the inner disc of the stage.
// The stage (round 6) is a round drum: a top face 14 px high with three rings, a lip, and a side that turns
// away from the lamp in flat steps. Its colours are fixed (one colour per ramp), so no point light draws
// circles on it.
// The level art is built once per room (buildStatic). A frame only moves the parallax layers and adds
// the hero, the particles and the shell extras.

import { parseRoom, createTileWorld, createSideController, createParticles, renderPos, TILE } from '../phys/index.js';
import { loadBuiltinRig, createAnimator } from '../anim/index.js';
import { ROOMS, LOOK } from '../content/index.js';
import { mergeRects, rowRuns } from './common.js';

const T = 16;
const W = 480, H = 270;
// The side camera (followCamera). DEADZONE: half the width of the box the hero moves in without moving the camera
// (120 px, a quarter of the screen). LOOK_AHEAD: px of the room shown ahead once the hero pushes past the box edge.
export const DEADZONE = 60, LOOK_AHEAD = 64;
const B = (i) => i * 32 + 16;            // ramp entry (0..7) to the step field
const HERO_MASK = Object.freeze(['outline', 'noglow']);
const HERO_MASK_OCC = Object.freeze(['outline', 'occluder', 'noglow']);
const HERO_NOGLOW = Object.freeze(['noglow']);
const TIP_MASK = Object.freeze(['noglow', 'glowover']);
// The visor core keeps its colour here but throws no halo: at k 1 its halo left stray pixels in front of the face.
const CORE_EM = Object.freeze({ color: '#e8ffff', k: 0.3 });
const CYAN = '#3fe0ff';
// Every outlined level piece starts its ramp with this colour, so all level outlines are the same.
export const OUTLINE = '#1a1220';
// Gold for outlined pieces (LOOK.gold starts with a brown, which gave a brown outline).
const GOLD = Object.freeze([OUTLINE, '#a2501f', '#d9772c', '#f2a24a', '#ffd08a', '#ffd08a']);
// The stage lamp hangs over the centre of the stage. The beam plane is just in front of the back wall.
export const LAMP = Object.freeze({ x: 320, y: 63, beamZ: -90 });
// The back wall, dark to light. 0: the ceiling band, the skirting and the plate seams. 1: the wall.
// 2: the band of light under the lamp. 3: the core of the band (also the last step of the lamp cone).
// Round 8 (anchor.jpg): the wall is a glowing teal, not navy. The band under the lamp is wide and the core is the
// first step of the lamp cone.
export const WALL = Object.freeze(['#0c1c26', '#12303a', '#1a4350', '#1f5a66']);
// The band of light on the back wall: one vertical band under the lamp, from the ceiling band to the skirting.
// w: the band. core: its brighter middle. Each of the four step edges is a checker 2 px wide (DITHER).
// Round 9: the light is in whole wall panels (PANEL px): panels whose middle is within core / 2 of the lamp are
// step 3, within w / 2 step 2. y0 to y1 is the panelled part of the wall.
export const BAND = Object.freeze({ x: LAMP.x, w: 220, core: 100, y0: 12, y1: 197, dither: 0 });
export const PANEL = 32;
// Far layer colours: copper seen through a lot of fluid, so it is close to the wall. Dark to light.
// `band` is the one warm tone: a dark copper for the collars. All four are darker than the mid layer body.
// Round 8 (anchor.jpg): the far machines are round copper columns in shade, darker and warmer than the teal wall.
// body: the column. lit: the lit stripe left of the axis. shade: the turned-away side. band: the collars; bandLit
// the top edge of a collar. spill: the teal light round a far window.
export const FAR = Object.freeze({ shade: '#1a1220', body: '#2b2536', lit: '#3a1d10', band: '#3a1d10', bandLit: '#6b3216', spill: '#1f5a66' });
export const FAR_COLUMNS = Object.freeze([40, 148, 404, 540]);
// Mid layer ramp: dark copper. Its body is one tone under the level copper and its top tone is the level's
// body tone, so the mid layer never reaches the value of the play layer. No outline.
export const MID = Object.freeze(['#04080c', '#2b2536', '#3a1d10', '#6b3216', '#6b3216', '#a2501f']);
// Under the deck: the two darkest copper steps on a dark void. Flat colours, so no lamp changes them.
export const UNDER = Object.freeze({ void: '#04080c', dark: '#3a1d10', lit: '#6b3216' });
// The deck slab is this thick. Under it the camera sees the under-deck layer.
export const SLAB = 18;
// Ramp steps (0..7 of LOOK.copper). The deck face is step 5. Round 6: the towers at the frame edge are one step
// darker, and the top highlight of a platform is one step lower than the lip of the deck (7).
export const TOWER = Object.freeze({ base: 4 });
export const DECK_BASE = 5, PLATFORM_LIP = 6;
export const PLATE = 12;   // round 10: platform thickness in px (it was 7)
// Glow clusters (round 6): round lights piled behind the deck edge, a pile of four on each side of the stage
// and a pile of three farther out (anchor.jpg). [x, y, diameter, tone]. An orb is two flat discs (a rim and a
// lighter body set up and to the left) and a lighter pixel pair at its top left. Three tones, so a pile is
// not one blue.
export const ORBS = Object.freeze([
  [172, 217, 14, 0], [186, 215, 16, 1], [200, 218, 12, 2], [195, 208, 10, 0],
  [440, 218, 12, 2], [453, 215, 16, 0], [467, 217, 14, 1], [445, 208, 10, 1],
  [52, 218, 12, 0], [63, 217, 10, 2], [58, 208, 10, 1],
  [556, 218, 12, 1], [568, 217, 10, 0], [562, 208, 10, 2],
]);
export const ORB_TONES = Object.freeze([
  Object.freeze({ rim: '#0b5a73', body: '#1596b8', glint: '#bff8ff' }),
  Object.freeze({ rim: '#1596b8', body: '#3fe0ff', glint: '#e8ffff' }),
  Object.freeze({ rim: '#1f5a66', body: '#2b7b86', glint: '#bff8ff' }),
]);

// Round 8: each side room has its own set (AUDIT A8 follow-up, redone against anchor.jpg). The three rooms share the
// teal wall, the round copper far columns, the deck and the pillars, so the area reads as one place. Each has a lit
// centre piece under its lamp at LAMP.x: BOND PAD the stage drum, SCRIBE LINE a wafer chuck under a scribe head on a
// gantry, TEST KEYS a probe station (a test pad and a probe card on rods). The pieces round it change too: wafer
// cassettes in SCRIBE LINE, copper tanks in TEST KEYS.
// A set: centre, traces (wall polylines), columns (far columns), ducts [x0, x1, y, boxX], pipes [[pts], th], joints
// and clamps (pipe blocks), valves, tanks [cx, top, w, h], orbs, plates (seam x) and extra (named mid pieces).
export const SETS = Object.freeze({
  demo_side: Object.freeze({
    traces: [
      [[30, 40], [30, 96], [78, 96]], [[150, 0], [150, 58], [182, 90], [182, 150]], [[262, 20], [262, 120]],
      [[392, 0], [392, 70], [420, 98], [420, 170]], [[470, 60], [520, 60], [520, 130]], [[560, 0], [560, 44]],
      [[96, 150], [96, 200]], [[330, 90], [330, 140]], [[226, 30], [226, 84], [246, 104], [246, 168]],
      [[300, 150], [276, 174], [276, 196]], [[352, 24], [352, 50], [372, 70], [372, 128]], [[596, 70], [596, 150], [570, 176]],
      [[8, 170], [40, 170], [58, 188]], [[196, 0], [196, 26], [214, 44]],
    ],
    columns: FAR_COLUMNS,
    ducts: [[62, 126, 22, 94], [426, 518, 30, 472]],
    pipes: [
      [[[-20, 30], [34, 30], [34, 0]]], [[[-20, 104], [22, 104], [22, 150], [-20, 150]]], [[[176, 0], [176, 72]]],
      [[[450, 0], [450, 36], [478, 36], [478, 150], [462, 150], [462, 216]]], [[[620, 60], [580, 60], [580, 0]]],
      [[[52, 240], [52, 184], [206, 184], [206, 240]], 4], [[[540, 240], [540, 176], [640, 176]], 4],
    ],
    joints: [[176, 72], [462, 204]],
    clamps: [[478, 60], [478, 128], [22, 126], [100, 184], [160, 184], [590, 176]],
    valves: [[478, 96]],
    tanks: [[132, 108, 30, 58], [596, 92, 26, 50]],
    orbs: ORBS,
    plates: [72, 176, 464, 568],
    extra: [],
    centre: 'stage',
  }),
  side_a: Object.freeze({
    centre: 'chuck',
    traces: [
      [[30, 40], [30, 90], [70, 90]], [[130, 0], [130, 50], [160, 80], [160, 150]], [[420, 0], [420, 64], [446, 90], [446, 160]],
      [[510, 40], [560, 40], [560, 120]], [[100, 150], [100, 196]], [[600, 90], [600, 150], [576, 174]], [[8, 160], [40, 160], [56, 176]],
    ],
    columns: [52, 176, 464, 588],
    ducts: [[76, 152, 60, 114]],
    pipes: [
      [[[-20, 128], [26, 128], [26, 240]], 8], [[[614, 240], [614, 140], [660, 140]], 8],
      [[[220, 0], [220, 48], [196, 48], [196, 150]], 6], [[[420, 0], [420, 30], [452, 30], [452, 110]], 6],
      [[[64, 240], [64, 190], [210, 190], [210, 240]], 4], [[[430, 240], [430, 190], [576, 190], [576, 240]], 4],
    ],
    joints: [[196, 150], [452, 110]],
    clamps: [[26, 170], [614, 190], [120, 190], [520, 190]],
    valves: [[26, 206]],
    tanks: [],
    orbs: [
      [206, 218, 14, 0], [220, 216, 16, 1], [233, 218, 12, 2], [214, 207, 10, 1],
      [410, 218, 12, 2], [423, 216, 16, 0], [437, 218, 14, 1], [416, 207, 10, 0],
      [76, 218, 12, 1], [88, 216, 10, 2], [566, 218, 12, 0], [554, 216, 10, 2],
    ],
    plates: [72, 176, 464, 568],
    extra: [['cassette', 132], ['cassette', 508]],
  }),
  side_b: Object.freeze({
    centre: 'prober',
    traces: [
      [[40, 30], [40, 80], [84, 80]], [[150, 0], [150, 40], [176, 66], [176, 140]], [[466, 0], [466, 50], [494, 78], [494, 150]],
      [[560, 20], [596, 20], [596, 100]], [[90, 150], [90, 196]], [[548, 150], [548, 196]], [[6, 120], [36, 120], [52, 136]],
    ],
    columns: [44, 196, 444, 596],
    ducts: [[480, 560, 64, 520]],
    pipes: [
      [[[-20, 96], [30, 96], [30, 240]], 8], [[[610, 240], [610, 180], [660, 180]], 8],
      [[[120, 0], [120, 40]], 6], [[[560, 0], [560, 40]], 6],
      [[[60, 240], [60, 184], [226, 184], [226, 240]], 4], [[[414, 240], [414, 184], [580, 184], [580, 240]], 4],
    ],
    joints: [[120, 40], [560, 40]],
    clamps: [[30, 150], [610, 210], [150, 184], [490, 184]],
    valves: [[30, 196]],
    tanks: [[120, 96, 30, 60], [560, 96, 30, 60]],
    orbs: [
      [216, 218, 12, 1], [229, 216, 16, 0], [242, 218, 14, 2], [223, 207, 10, 2],
      [398, 218, 14, 0], [411, 216, 16, 1], [425, 218, 12, 2], [418, 207, 10, 1],
      [84, 218, 10, 0], [94, 217, 12, 1], [530, 218, 12, 2], [541, 217, 10, 0],
    ],
    plates: [72, 176, 464, 568],
    extra: [],
  }),
  // Round 13: the Parallax Hall (content/turn.js), 480 px wide. No centre piece: the platforms are the picture, and
  // the same back wall stands in every view. Only cool pipes and traces, so the turn reads as the platforms moving.
  side_t: Object.freeze({
    centre: '',
    traces: [
      [[30, 30], [30, 80], [70, 80]], [[150, 0], [150, 46], [176, 72], [176, 130]], [[330, 0], [330, 50], [356, 76], [356, 150]],
      [[440, 30], [440, 120]], [[100, 150], [100, 196]], [[400, 150], [400, 196]],
    ],
    columns: [44, 196, 300, 436],
    ducts: [],
    pipes: [
      [[[-20, 110], [24, 110], [24, 240]], 8], [[[456, 240], [456, 150], [500, 150]], 8],
      [[[64, 240], [64, 190], [200, 190], [200, 240]], 4], [[[290, 240], [290, 190], [420, 190], [420, 240]], 4],
    ],
    joints: [], clamps: [[24, 170], [456, 200]], valves: [], tanks: [],
    orbs: [[120, 218, 12, 1], [132, 216, 14, 0], [350, 218, 12, 2], [362, 216, 14, 1]],
    plates: [72, 176, 304, 408],
    extra: [],
  }),
});
// Motes: this many are alive on average over the whole room. Round 6: a mote is a point or a plus with 1 px arms
// (3 px or 5 px across). No mote has a halo: `k` is under the ring threshold of the lighting module (0.45).
export const MOTES = Object.freeze({ every: 3, life: Object.freeze([3, 6.5]), warm: 420, k: 0.35 });
const MOTE_EM = Object.freeze({ color: CYAN, k: MOTES.k });
const MOTE_EM_WARM = Object.freeze({ color: '#ffb23d', k: MOTES.k });
// Mote colours: [centre, arms]. The arms of a plus are one step dimmer than its centre.
const MOTE_COOL = Object.freeze(['#bff8ff', CYAN]), MOTE_DIM = Object.freeze([CYAN, '#1596b8']), MOTE_WARM = Object.freeze(['#ffd36b', '#ffb23d']);
// The hero's trim in this view (hero_sheet.jpg: warm brown shade and trim). The rig keeps a shared colour in its
// BROWN slot, because it is also drawn in palettes with no brown. Round 6: the outline (slot LINE) is not
// swapped any more. It is the rig's own #6e5f52, a shared colour that every biome palette has.
export const HERO_WARM = Object.freeze({ BROWN: '#6b3216' });
export const HERO_LINE = '#6e5f52';
// The ramps of the rig's parts with the warm colours in those two slots. Part id -> ramp. Built once per rig.
// It follows the ramp rule of anim/shapes.js (the outline slot goes first; 2 colours are doubled; at most 6).
export function heroRamps(rig) {
  const out = new Map();
  const hex = (s) => (HERO_WARM[s] || rig.palette[s] || s).toLowerCase();
  for (const part of rig.parts) {
    const outline = part.outline || 'inherit';
    const pre = outline === 'none' ? null : outline === 'inherit' ? (rig.outlinePrepend ? 'OUT' : null) : outline;
    const slots = part.mat.ramp;
    if (!slots.includes('BROWN')) continue;
    let list = slots.map(hex);
    if (pre) list = list.length === 1 ? [hex(pre), list[0], list[0], list[0]] : [hex(pre), ...list];
    if (list.length === 1) continue;
    if (list.length === 2) list = [list[0], list[0], list[1], list[1]];
    out.set(part.id, Object.freeze(list.slice(0, 6)));
  }
  return out;
}
// Warm rim on the hero inside the lamp cone: 1 px on the top of the head and on the side toward the lamp.
const RIM = Object.freeze([HERO_LINE, '#ffd08a', '#ffd08a', '#ffd08a', '#ffd08a', '#ffd08a']);
// A ramp of one colour with the level outline first: an outlined piece that no light changes.
const fixedRamps = new Map();
const fixed = (hex) => { let r = fixedRamps.get(hex); if (!r) fixedRamps.set(hex, r = Object.freeze([OUTLINE, hex, hex, hex, hex, hex])); return r; };
// The stage drum (round 6), in px. Its colours are the copper steps, lit to dark.
//   face: the top face, an ellipse (8 points) `w` wide and `h` high round the walk line. Three rings: the rim
//         ring, the mid ring and the inner disc, with a 1 px groove (2 px at the sides) between them.
//   lip:  the edge of the top plate under the face. side: the drum side under it, `w` wide, down to `bottom`
//         at the ends and `belly` px lower in the middle (a round drum seen from a little above).
//   bands: the side in flat steps by distance from the axis. The first band is the part inside the lamp cone:
//         one step above the lit face of the deck.
export const STAGE = Object.freeze({
  x: 320, y: 208, w: 192, face: 14, lip: 3,
  rings: Object.freeze([
    Object.freeze({ id: 'rim', hw: 96, hh: 7, color: '#d9772c' }),
    Object.freeze({ id: 'grooveA', hw: 81, hh: 5, color: '#a2501f' }),
    Object.freeze({ id: 'mid', hw: 79, hh: 4, color: '#f2a24a' }),
    Object.freeze({ id: 'grooveB', hw: 65, hh: 3, color: '#a2501f' }),
    Object.freeze({ id: 'inner', hw: 63, hh: 2, color: '#ffd08a' }),
  ]),
  side: Object.freeze({ hw: 94, bottom: 242, belly: 4, under: 4 }),
  bands: Object.freeze([[44, '#f2a24a'], [70, '#d9772c'], [86, '#a2501f'], [94, '#6b3216']]),
  deck: '#d9772c',
});
// Half height of a flat ellipse drawn with 8 points, at dx from its centre: flat over the middle 55 %, then a
// straight edge down to 30 % at the end.
export const ovalAt = (hw, hh, dx) => { const a = Math.round(hw * 0.55), d = Math.abs(dx); return d <= a ? hh : d >= hw ? hh * 0.3 : hh * 0.3 + (hw - d) / (hw - a) * hh * 0.7; };
const ovalPts = (hw, hh) => { const a = Math.round(hw * 0.55), k = hh * 0.3; return [-a, -hh, a, -hh, hw, -k, hw, k, a, hh, -a, hh, -hw, k, -hw, -k]; };
// The needle swing (round 6): a white-cyan arc that follows the tip of the needle.
//   from, to: the clip frames (30 a second) in which the arc shows. reach: px from the hand to the tip.
//   lean: px the head leans into the hit (the torso leans half of it). The third hit is longer and larger.
export const SWING = Object.freeze({
  // The arc of a needle swing. It shows for `frames` clip frames (30 fps, so two ticks each) from the frame `on`,
  // the clip's hit_on. The tip sweeps from angle a0 to a1 (degrees, 0 is forward, negative is up) at `r` px
  // from the shoulder; each frame adds one piece. `w` is the width of a piece at 0, 1 and 2 frames old.
  // The third hit is larger: a longer reach, a wider sweep, wider pieces and more lean.
  attack1: Object.freeze({ on: 4, frames: 3, hold: 2, r: 21, a0: -105, a1: 45, lean: 2, w: Object.freeze([4, 3, 2]) }),
  attack2: Object.freeze({ on: 4, frames: 3, hold: 2, r: 21, a0: 60, a1: -90, lean: 2, w: Object.freeze([4, 3, 2]) }),
  attack3: Object.freeze({ on: 5, frames: 3, hold: 3, r: 29, a0: -135, a1: 60, lean: 3, w: Object.freeze([6, 4, 2]) }),
});
const DEG = Math.PI / 180;
export const NEEDLE_LEN = 14;
export const SHOULDER = Object.freeze({ x: 1, y: 17 });   // the pivot of the arc, from the feet (x is forward)
export const SWING_COLORS = Object.freeze(['#e8ffff', '#5ff3ff', '#3fe0ff']);   // newest piece first
const SWING_EM = Object.freeze({ color: '#5ff3ff', k: 0.4 });
// A hit: the whole rig is white for this many ticks, and the body leans back by HURT.lean px, less each tick.
export const HURT = Object.freeze({ white: 2, ticks: 12, lean: 4 });
// Stun: the head hangs, the visor is dark and blinks on for `on` of every `period` ticks, and two marks circle
// over the head.
export const STUN = Object.freeze({ period: 16, on: 4, drop: 2, marks: 2, radius: 9, y: 39 });
const STUN_DARK = '#1a1220', STUN_BAR = '#6e5f52', MARK_ARM = '#ffb23d', MARK_CORE = '#fff3c8';
const MARK_EM = Object.freeze({ color: '#ffb23d', k: 0.4 });
const HERO_FX = Object.freeze(['noglow']);
// Which block of the body a part belongs to: 2 the head, 1 the torso and the arms, 0 the legs. A lean moves
// each block by whole px, so the pixels of a block never tear.
const blockOf = (id) => (/^(head|ear|bezel|visor|collar|antenna|tip)/.test(id) ? 2 : /^(torso|slot|arm|fore|hand|cuff|grip)/.test(id) ? 1 : 0);

export function createSideView() {
  let ctx = null, room = null, world = null, ctrl = null, anim = null, parts = null;
  // roomId: the side room to build (content/rooms.js ROOMS). staged: it has the lamp and the stage drum (demo_side).
  let roomId = 'demo_side', staged = true, set = SETS.demo_side, centre = 'stage';
  let own = null, driven = false;        // own: this view's controller. driven: the shell's game moves the hero (setDriver)
  let tick = 0, landT = 0, hopT = 0, curClip = '';
  const camera = { x: 0, y: 1, zoom: 1, view: 'side', shake: { x: 0, y: 0 }, target: { x: 0, y: 0 } };
  const view = { id: 'side', camera };
  const partRecs = [];
  let lookAhead = 0, focus = 0;
  // Built once per room.
  let stBack = [], stLevel = [], stNear = [], moving = [];
  // Reused each frame.
  const dyn = [], lights = [];
  const fill = { x: 0, y: 0, z: 0, color: '#f2e6d0', radius: 34, intensity: 0.7, shadow: false, id: 'fill' };
  const shadowRec = { type: 'rbox', x: 0, y: 0, w: 16, h: 2, r: 1, palette: '#3a1d10', normalMode: 'flat', z: 99 };
  const occluders = [];
  // The warm rim of the hero under the lamp: two records, reused. The mote options are reused too.
  const rimTop = { type: 'rbox', x: 0, y: 0, w: 14, h: 1, r: 0, rot: 0, ramp: RIM, step: B(6), normalMode: 'flat', z: 0, mask: HERO_MASK, id: 'rimTop' };
  const rimSide = { type: 'rbox', x: 0, y: 0, w: 1, h: 7, r: 0, rot: 0, ramp: RIM, step: B(6), normalMode: 'flat', z: 0, mask: HERO_MASK, id: 'rimSide' };
  const mote = { n: 1, x: 0, y: 0, vx: 0, vy: 0, life: MOTES.life, size: 1, color: CYAN, z: -30, emissive: MOTE_EM };
  // The second bar and the centre of a plus-shaped mote. Made once, used again each frame.
  const PLUS_MAX = 96;
  const plusV = [], plusC = [];
  for (let i = 0; i < PLUS_MAX; i++) {
    plusV.push({ type: 'rbox', x: 0, y: 0, w: 1, h: 3, r: 0, rot: 0, palette: CYAN, normalMode: 'flat', z: 0, mask: 'noshadow', emissive: MOTE_EM, plus: 'v' });
    plusC.push({ type: 'rbox', x: 0, y: 0, w: 1, h: 1, r: 0, rot: 0, palette: CYAN, normalMode: 'flat', z: 0, mask: 'noshadow', emissive: MOTE_EM, plus: 'c' });
  }
  let coneTan = 0, coneNear = 0, coneEnd = 0;
  let warmRamps = null, blocks = null;
  // The needle swing: three arc pieces (index = age in frames) and the needle. The same records every frame.
  let swing = null;
  const arc = [];
  for (let i = 0; i < 3; i++) arc.push({ type: 'poly', x: 0, y: 0, pts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], palette: SWING_COLORS[i], normalMode: 'flat', z: 0, mask: HERO_FX, emissive: SWING_EM, id: 'arc' + i });
  const needle = { type: 'poly', x: 0, y: 0, pts: [0, 0, 0, 0, 0, 0, 0, 0], palette: SWING_COLORS[0], normalMode: 'flat', z: 0, mask: HERO_FX, emissive: SWING_EM, id: 'needle' };
  const heroShapes = [], heroLights = [];
  const heroOpts = { facing: 1, squash: null, zBase: 100, biome: 'B1', flash: false }, lightOpts = { facing: 1, biome: 'B1' };
  // Hurt and stun.
  let whiteT = 0, flashQuiet = 99, hurtT = 0, hurtDir = 0, stunned = false, stunT = 0;
  const marks = [];
  for (let i = 0; i < STUN.marks; i++) {
    marks.push({ type: 'rbox', x: 0, y: 0, w: 3, h: 1, r: 0, rot: 0, palette: MARK_ARM, normalMode: 'flat', z: 0, mask: HERO_FX, emissive: MARK_EM, id: 'stunMark' + i + 'h' });
    marks.push({ type: 'rbox', x: 0, y: 0, w: 1, h: 3, r: 0, rot: 0, palette: MARK_ARM, normalMode: 'flat', z: 0, mask: HERO_FX, emissive: MARK_EM, id: 'stunMark' + i + 'v' });
    marks.push({ type: 'rbox', x: 0, y: 0, w: 1, h: 1, r: 0, rot: 0, palette: MARK_CORE, normalMode: 'flat', z: 0, mask: HERO_FX, emissive: MARK_EM, id: 'stunMark' + i + 'c' });
  }
  const frame = {
    camera: { x: 0, y: 1, zoom: 1, view: 'side' }, time: 0, dt: 1 / 60, palette: 'B1',
    ambient: [0.27, 0.27, 0.31], lights, occluders, clear: '#04080c',
  };

  function setup() {
    tick = 0; curClip = ''; landT = 0; hopT = 0; lookAhead = 0;
    swing = null; whiteT = 0; flashQuiet = 99; hurtT = 0; hurtDir = 0; stunned = false; stunT = 0;
    view.clip = ''; view.flash = false; view.stun = 0; view.hitDir = 0; view.blink = 0;
    room = parseRoom(ROOMS[roomId]);
    staged = room.lights.some((l) => l.kind === 'cone');
    set = SETS[roomId] || SETS.demo_side;
    centre = staged ? set.centre || 'stage' : '';
    world = createTileWorld(room);
    ctrl = own = createSideController({}); driven = false;
    const rig = loadBuiltinRig('hero_side');
    anim = createAnimator(rig);
    warmRamps = heroRamps(rig);
    blocks = new Map(rig.parts.map((p) => [p.id, blockOf(p.id)]));
    parts = createParticles(768, 7);
    buildStatic();
    const lamp = room.lights.find((l) => l.kind === 'cone');
    coneTan = lamp ? Math.tan(lamp.cone / 2) : 0; coneNear = lamp ? lamp.near || 0 : 0; coneEnd = lamp ? lamp.y + lamp.length : 0;
    // The hall is full of motes from the first frame: run the mote source ahead with its own number stream,
    // so the core rng is not used here.
    let seed = 0x9e3779b9;
    const warm = { float() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; } };
    for (let i = 0; i < MOTES.warm; i++) { if (i % MOTES.every === 0) emitMote(warm); parts.step(1 / 60, null); }
    const sp = room.entities.find((e) => e.type === 'spawn');
    ctrl.spawn(sp.x * T + T / 2, sp.y * T);
    listen(ctrl);
  }
  function listen(c) {
    c.events.on('land', (e) => { landT = 6; dust(e.x, e.y, 5); });
    c.events.on('jump', (e) => dust(e.x, e.y, 3));
    c.events.on('hop', (e) => { hopT = 14; spark(e.x, e.y - 4, 6); });
    c.events.on('roll', (e) => dust(e.x, e.y, 4));
  }
  // The shell's game (engine/game) owns the hero in play: give its side controller here. The view then draws that
  // controller's state and does not step it. null gives the hero back to the view's own controller.
  // view.clip: a clip id that the shell sets for a combat pose (attack1, parry, hurt, die ...), or '' for the view's choice.
  view.clip = '';
  // The shell sets view.flash while the hero's hit flash runs (it may blink). The view makes its own picture of a
  // hit from the first tick it is true: the whole rig white for HURT.white ticks, then the knock-back lean.
  view.flash = false; view.blink = 0;   // blink: ticks of the hero's safe time after a hit (round 10)
  // Stun: the shell sets view.stun to the ticks left (game.hero.stunLeft), 0 when the hero is not stunned.
  // view.clip 'stun' means the same. view.hitDir: -1 or 1, the way the last blow pushes the hero in x; 0 = from the front.
  view.stun = 0; view.hitDir = 0;
  view.shakeX = 0; view.shakeY = 0;      // the shell's screen shake, in whole px
  view.setDriver = (c) => {
    if (c) { ctrl = c; driven = true; listen(c); } else { ctrl = own; driven = false; }
    view.clip = ''; curClip = ''; landT = 0; hopT = 0;
    view.flash = false; view.stun = 0; view.hitDir = 0; whiteT = 0; flashQuiet = 99; hurtT = 0; stunned = false; swing = null;
  };

  function dust(x, y, n) {
    parts.emit({ n, x, y: y - 1, vx: 0, vy: -8, angle: -Math.PI / 2, arc: Math.PI * 0.9, speed: [10, 34], life: [0.25, 0.5], size: 2, color: '#7d8a90', gravity: 20, drag: 2, shrink: true, z: 60 });
  }
  function spark(x, y, n) {
    parts.emit({ n, x, y, speed: [20, 60], life: [0.2, 0.45], size: 2, color: '#bff8ff', gravity: 60, drag: 1, shrink: true, z: 62, emissive: { color: CYAN, k: 0.9 } });
  }

  // One mote. Cool sparks drift up through the hall. Most rise from the deck line, as in the anchor.
  // Three kinds: a point, a plus 3 px across and a plus 5 px across. A few are amber and stay near the lamp
  // beam. A few float in front of the level. The particle keeps the colour of the arms; draw() adds the centre.
  function emitMote(rng) {
    const a = rng.float(), b = rng.float(), c = rng.float(), d = rng.float(), e = rng.float();
    const warm = e < 0.1;
    mote.x = warm ? LAMP.x - 70 + a * 140 : a * room.widthPx;
    mote.y = b < 0.65 ? 166 + c * 58 : 24 + c * 140;
    mote.vx = (d - 0.5) * 6; mote.vy = -(3 + c * 8);
    mote.size = d < 0.6 ? 1 : d < 0.9 ? 3 : 5;
    mote.color = warm ? MOTE_WARM[1] : mote.size === 1 ? (b > 0.5 ? MOTE_COOL[0] : CYAN) : b > 0.8 || mote.size === 5 ? MOTE_COOL[1] : MOTE_DIM[1];
    mote.emissive = warm ? MOTE_EM_WARM : MOTE_EM;
    mote.z = e > 0.86 ? 60 : -30;
    parts.emit(mote);
  }
  const moteCentre = (arm) => (arm === MOTE_WARM[1] ? MOTE_WARM[0] : arm === MOTE_DIM[1] ? MOTE_DIM[0] : MOTE_COOL[0]);

  // ------------------------------------------------------------------ static art

  // A rectangle from its top-left corner.
  function rect(out, x0, y0, w, h, ramp, base, z, extra) {
    const r = { type: 'rbox', x: x0 + w / 2, y: y0 + h / 2, w, h, r: 0, ramp, step: B(base), normalMode: 'flat', z };
    if (extra) Object.assign(r, extra);
    out.push(r);
    return r;
  }
  // A flat-sided metal block with a bevel: lit top edge, lit left edge, dark right edge, dark underside.
  // All pieces share z, mask and material, so the outline goes round the whole block only.
  function block(out, x0, y0, w, h, o = {}) {
    const ramp = o.ramp || LOOK.copper, base = o.base ?? 4, z = o.z ?? 0, lip = o.lip ?? 2, under = o.under ?? 2;
    const ex = { mask: o.mask || 'outline', material: o.material ?? 1 };
    if (o.height != null) ex.height = o.height;
    rect(out, x0, y0, w, h, ramp, base, z, { ...ex, r: o.r ?? 1 });
    if (h > lip + under + 1) {
      if (o.side !== false && w > 6) {
        rect(out, x0, y0 + 1, 1, h - 2, ramp, base + 1, z, ex);
        rect(out, x0 + w - 1, y0 + 1, 1, h - 2, ramp, base - 1, z, ex);
      }
      if (under) rect(out, x0 + 1, y0 + h - under, w - 2, under, ramp === LOOK.copper ? LOOK.copperLo : ramp, ramp === LOOK.copper ? 5 : base - 2, z, ex);
      if (lip) rect(out, x0 + 1, y0, w - 2, lip, ramp, o.lipBase ?? Math.min(7, base + 2), z, ex);
    }
  }
  // A rivet: a 2 px bright head with a 1 px shade under it.
  function rivet(out, x, y, ramp, base, z, material = 1) {
    rect(out, x - 1, y, 2, 2, LOOK.copperLo, 5, z, { material });
    rect(out, x - 1, y - 1, 2, 2, ramp, Math.min(7, base + 2), z, { material });
  }
  // A dark inset panel: a recess with a shaded top (the lip above it shades it) and a lit bottom edge.
  function inset(out, x0, y0, w, h, z, material = 1) {
    rect(out, x0, y0, w, h, LOOK.panel, 4, z, { material });
    rect(out, x0, y0, w, 1, LOOK.panel, 1, z, { material });
    rect(out, x0, y0 + h, w, 1, LOOK.copper, 6, z, { material });
  }
  // A cyan light window in a steel frame. It glows (emissive) and gets a halo from the lighting module.
  // One step of spill lies on the metal round the frame (the lightest copper), and the frame has a cyan inner
  // line, so the lamp lights the pillar it is set in.
  function lampWindow(out, cx, cy, w, h, z, k = 0.9, ramp = LOOK.steel) {
    out.push({ type: 'rbox', x: cx, y: cy, w: w + 14, h: h + 14, r: 6, ramp: LOOK.copper, step: B(7), normalMode: 'flat', z: z - 0.5, material: 1 });
    out.push({ type: 'rbox', x: cx, y: cy, w: w + 2, h: h + 2, r: 3, palette: '#0b5a73', normalMode: 'flat', z: z + 0.5 });
    out.push({ type: 'rbox', x: cx, y: cy, w: w + 6, h: h + 6, r: 3, ramp, step: B(3), normalMode: 'flat', mask: 'outline', material: 2, z });
    out.push({ type: 'rbox', x: cx, y: cy, w, h, r: 2, ramp: LOOK.cyan, step: B(5), normalMode: 'flat', z: z + 1, emissive: { color: CYAN, k } });
    out.push({ type: 'rbox', x: cx - w / 2 + 1.5, y: cy, w: 1, h: h - 4, r: 0, ramp: LOOK.cyan, step: B(7), normalMode: 'flat', z: z + 2, emissive: { color: '#bff8ff', k } });
  }
  // A pipe run: straight pieces through the points, 2 tones (body and a lit line on the top or left).
  function pipe(out, pts, th, ramp, base, z, tag) {
    const a = out.length;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const horiz = y0 === y1;
      const lx = Math.min(x0, x1) - (horiz ? th / 2 : th / 2), ly = Math.min(y0, y1) - th / 2;
      const w = horiz ? Math.abs(x1 - x0) + th : th, h = horiz ? th : Math.abs(y1 - y0) + th;
      rect(out, lx, ly, w, h, ramp, base, z, { r: 1 });
      if (horiz) rect(out, lx + 1, ly, w - 2, 1, ramp, base + 2, z);
      else rect(out, lx, ly + 1, 1, h - 2, ramp, base + 2, z);
    }
    for (const [x, y] of pts.slice(1, -1)) rect(out, x - th / 2 - 1, y - th / 2 - 1, th + 2, th + 2, ramp, base + 1, z + 1, { r: 2 });
    if (tag) for (let i = a; i < out.length; i++) tag(out[i]);
  }

  // A rectangle of one palette colour. No light changes it. Used for the far layers (palette fog).
  function flat(out, x0, y0, w, h, hex, z, extra) {
    const r = { type: 'rbox', x: x0 + w / 2, y: y0 + h / 2, w, h, r: 0, palette: hex, normalMode: 'flat', z };
    if (extra) Object.assign(r, extra);
    out.push(r);
    return r;
  }

  function buildBackdrop(out) {
    // Round 9 (inspired by the tile look of Cave Story, no art taken): the back wall is a grid of hand-shaded
    // panels, PANEL px square. Each panel is one flat step with a 1 px light edge at the top and left and a 1 px dark
    // seam at the bottom and right, so the grid reads like built tiles. Some panels carry a detail: two bolts, a
    // vent or an inset plate, picked by a fixed hash so a room looks the same every time. The light under the lamp
    // is in whole panels: the panels near the lamp are one or two steps lighter (BAND), with hard edges and no
    // dither. The lamp cone is drawn on the wall by the cone light, so every shape here has a z under LAMP.beamZ.
    const RW = room.widthPx, P = PANEL;
    flat(out, -8, -8, RW + 16, H + 16, WALL[1], -95);
    const hash = (x, y) => { let v = Math.imul(x * 374761393 + y * 668265263 + roomId.length * 2246822519, 1274126177); return ((v ^ (v >>> 13)) >>> 0) % 7; };
    // One fill per run of panel columns with the same step, then the seams as long lines: few shapes.
    const cols = [];
    for (let tx = -1; tx * P < RW + 8; tx++) {
      const d = Math.abs(tx * P + P / 2 - BAND.x);
      cols.push({ x0: tx * P, step: !staged ? 1 : d < BAND.core / 2 ? 3 : d < BAND.w / 2 ? 2 : 1 });
    }
    const rows = []; for (let y0 = BAND.y0; y0 < BAND.y1; y0 += P) rows.push({ y0, h: Math.min(P, BAND.y1 - y0) });
    const H0 = BAND.y0, HH = BAND.y1 - BAND.y0;
    for (let i = 0; i < cols.length;) {
      let j = i; while (j + 1 < cols.length && cols[j + 1].step === cols[i].step) j++;
      const st = cols[i].step, x0 = cols[i].x0, w = cols[j].x0 + P - x0, lo = WALL[st - 1], hi = WALL[Math.min(3, st + 1)];
      flat(out, x0, H0, w, HH, WALL[st], -94.8, { panel: st, run: 1 });
      for (const r of rows) {
        flat(out, x0, r.y0 + r.h - 1, w, 1, lo, -94.7, { panel: st, seam: 'h' });
        if (st < 3) flat(out, x0, r.y0, w, 1, hi, -94.7, { panel: st, edge: 'h' });
      }
      for (let k = i; k <= j; k++) {
        flat(out, cols[k].x0 + P - 1, H0, 1, HH, lo, -94.7, { panel: st, seam: 'v' });
        if (st < 3) flat(out, cols[k].x0, H0, 1, HH, hi, -94.65, { panel: st, edge: 'v' });
      }
      i = j + 1;
    }
    // Details on some panels: two bolts or a vent.
    for (const c of cols) for (const r of rows) {
      if (r.h < P) continue;
      const k = hash(c.x0 / P, (r.y0 - H0) / P), lo = WALL[c.step - 1], x0 = c.x0, y0 = r.y0;
      if (k === 0) { flat(out, x0 + 5, y0 + 5, 2, 2, lo, -94.6); flat(out, x0 + P - 7, y0 + P - 7, 2, 2, lo, -94.6); }
      else if (k === 1) for (let i = 0; i < 3; i++) flat(out, x0 + 9, y0 + 11 + i * 4, P - 18, 1, lo, -94.6);
    }
    // The ceiling band and the skirting are the darkest step. A 1 px line of the wall step tops the skirting.
    flat(out, -8, -8, RW + 16, BAND.y0 + 8, WALL[0], -94.4);
    flat(out, -8, BAND.y1 + 1, RW + 16, 80, WALL[0], -94.2);
    flat(out, -8, BAND.y1, RW + 16, 1, WALL[1], -94.1);
  }

  // Far layer piece: a flat-sided machine column with two collars and a dim lamp. One flat colour per face.
  function farColumn(out, bx) {
    // A round copper column in shade (anchor.jpg): a dark edge, the body, a lit stripe left of the axis, a 1 px
    // highlight in it and a wide shaded side. Three collars, each a wider ring with a lit top edge and bolts.
    flat(out, bx - 22, -8, 44, H + 16, FAR.body, -70);
    flat(out, bx - 22, -8, 3, H + 16, FAR.shade, -70);
    flat(out, bx - 12, -8, 9, H + 16, FAR.lit, -70);
    flat(out, bx - 9, -8, 1, H + 16, FAR.bandLit, -69.9);
    flat(out, bx + 10, -8, 12, H + 16, FAR.shade, -70);
    for (const cy of [36, 120, 176]) {
      flat(out, bx - 26, cy, 52, 14, FAR.band, -68);
      flat(out, bx - 26, cy, 52, 2, FAR.bandLit, -68);
      flat(out, bx - 26, cy + 11, 52, 3, FAR.shade, -68);
      flat(out, bx + 12, cy + 2, 14, 9, FAR.body, -67.9);
      for (const dx of [-18, -2]) flat(out, bx + dx, cy + 5, 2, 2, FAR.bandLit, -67);
      flat(out, bx - 22, cy + 14, 44, 2, FAR.shade, -69);
    }
    // A dim window, like the near pillars but far away: a dark frame, a teal glass and a cyan line.
    flat(out, bx - 9, 62, 18, 44, FAR.shade, -68.5, { r: 4 });
    flat(out, bx - 7, 66, 14, 36, FAR.spill, -68, { r: 3 });
    out.push({ type: 'rbox', x: bx, y: 84, w: 2, h: 22, r: 1, palette: '#2b7b86', normalMode: 'flat', z: -67, emissive: { color: '#1596b8', k: 0.3 } });
  }
  // Far layer piece: a duct between two columns with a machine box that hangs from it.
  function farDuct(out, x0, x1, y, boxX) {
    flat(out, x0, y, x1 - x0, 9, FAR.body, -72);
    flat(out, x0, y, x1 - x0, 1, FAR.lit, -72);
    flat(out, x0, y + 7, x1 - x0, 2, FAR.shade, -72);
    for (let x = x0 + 14; x < x1 - 8; x += 26) flat(out, x, y - 1, 4, 11, FAR.band, -71);
    // The box: a cabinet with a dark door, a lit top edge and one amber pilot light.
    flat(out, boxX - 3, y + 9, 6, 8, FAR.shade, -71);
    flat(out, boxX - 17, y + 17, 34, 30, FAR.body, -71, { r: 2 });
    flat(out, boxX - 16, y + 17, 32, 1, FAR.lit, -70);
    flat(out, boxX - 12, y + 24, 16, 17, FAR.shade, -70);
    flat(out, boxX + 8, y + 24, 5, 2, FAR.band, -70);
    flat(out, boxX + 8, y + 29, 5, 2, FAR.band, -70);
    out.push({ type: 'rbox', x: boxX + 10.5, y: y + 38, w: 3, h: 3, r: 1, palette: '#a2501f', normalMode: 'flat', z: -69, emissive: { color: '#a2501f', k: 0.3 } });
    // A drain pipe from the box to the floor.
    flat(out, boxX - 9, y + 47, 4, H, FAR.body, -72);
    flat(out, boxX - 9, y + 47, 1, H, FAR.lit, -72);
  }

  // Mid layer piece: a copper tank on legs with two bands, a gauge and a feed pipe to the ceiling. Lit.
  function midTank(out, cx, top, w, h, tag) {
    const a = out.length, z = -52, R = MID;
    rect(out, cx - 2, -8, 5, top + 10, R, 5, z - 1);
    rect(out, cx - 2, -8, 1, top + 10, R, 7, z - 1);
    rect(out, cx - w / 2, top, w, h, R, 5, z, { r: 5 });
    rect(out, cx - w / 2 + 2, top + 3, 2, h - 8, R, 7, z);                       // lit left side
    rect(out, cx + w / 2 - 5, top + 3, 4, h - 6, R, 4, z);                       // shaded right side
    for (const by of [top + 10, top + h - 14]) { rect(out, cx - w / 2 - 1, by, w + 2, 3, R, 6, z + 1); rect(out, cx - w / 2 - 1, by + 3, w + 2, 1, R, 3, z + 1); }
    out.push({ type: 'circle', x: cx - 1, y: top + h / 2, w: 11, ramp: R, step: B(3), normalMode: 'flat', z: z + 1 });
    out.push({ type: 'circle', x: cx - 1, y: top + h / 2, w: 7, ramp: LOOK.panel, step: B(4), normalMode: 'flat', z: z + 2 });
    out.push({ type: 'rbox', x: cx - 0.5, y: top + h / 2 - 1, w: 1, h: 3, r: 0, palette: '#ffb23d', normalMode: 'flat', z: z + 3, emissive: { color: '#ffb23d', k: 0.3 } });
    for (const lx of [cx - w / 2 + 3, cx + w / 2 - 7]) rect(out, lx, top + h, 4, H, R, 4, z - 1);
    for (let i = a; i < out.length; i++) tag(out[i]);
  }
  // Mid layer piece: a valve wheel on a pipe.
  function midValve(out, x, y, tag) {
    const a = out.length;
    rect(out, x - 6, y - 5, 12, 10, MID, 5, -48, { r: 1 });
    rect(out, x - 6, y - 5, 12, 2, MID, 7, -48);
    out.push({ type: 'ring', x, y, w: 17, h: 2, ramp: MID, step: B(6), normalMode: 'flat', z: -47 });
    rect(out, x - 7, y - 1, 14, 2, MID, 6, -47);
    rect(out, x - 2, y - 2, 4, 4, MID, 7, -46, { r: 1 });
    for (let i = a; i < out.length; i++) tag(out[i]);
  }

  function buildFar(out, tag) {
    // Wall traces (the anchor has thin routed lines on the back wall): 1 px lines in the darkest wall step,
    // each with a small ring at its end. They show on every band of the wall and on the lamp beam.
    const t0 = out.length;
    for (const pl of set.traces) {
      for (let i = 0; i < pl.length - 1; i++) {
        const [x0, y0] = pl[i], [x1, y1] = pl[i + 1];
        const len = Math.hypot(x1 - x0, y1 - y0);
        if (x0 === x1 || y0 === y1) flat(out, Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) + 1, Math.abs(y1 - y0) + 1, WALL[0], -86);
        else out.push({ type: 'capsule', x: (x0 + x1) / 2 + 0.5, y: (y0 + y1) / 2 + 0.5, w: len + 1, h: 1, rot: Math.atan2(y1 - y0, x1 - x0), palette: WALL[0], normalMode: 'flat', z: -86 });
      }
      const e = pl[pl.length - 1];
      out.push({ type: 'ring', x: e[0] + 0.5, y: e[1] + 0.5, w: 5, h: 1, palette: WALL[0], normalMode: 'flat', z: -85 });
    }
    for (let i = t0; i < out.length; i++) tag(out[i], 0.3);
    // Far layer (0.45): machine columns, and ducts with a hanging cabinet between them. Grey-teal with
    // dark copper bands, flat colours, no outline, no lamp light. The bay over the stage stays open for the beam.
    const p0 = out.length;
    // This layer moves up to 88 px against the level. No column may cross the beam at any camera place,
    // because the beam is on the wall behind it: columns stay out of world x 285 to 355.
    for (const bx of set.columns) farColumn(out, bx);
    for (const d of set.ducts) farDuct(out, ...d);
    for (let i = p0; i < out.length; i++) tag(out[i], 0.45);
    // Mid layer (0.7): copper pipes, valves and tanks between the far machines and the level. Lit by the lamps.
    const m0 = out.length;
    const mt = (r) => { r.height = 20; };
    for (const [pts, th = 6] of set.pipes) pipe(out, pts, th, MID, 5, -50, mt);
    for (const [x, y] of set.joints) block(out, x - 6, y - 4, 12, 8, { ramp: MID, base: 6, z: -48, mask: 'none', height: 20 });
    for (const [x, y] of set.clamps) {
      // A clamp on a level pipe is tall and thin; on an upright pipe it is wide and flat.
      const horiz = set.pipes.some(([pts]) => pts.some((p, i) => i && p[1] === y && pts[i - 1][1] === y && Math.min(p[0], pts[i - 1][0]) <= x && x <= Math.max(p[0], pts[i - 1][0])));
      block(out, x - (horiz ? 3 : 5), y - (horiz ? 4 : 3), horiz ? 6 : 10, horiz ? 8 : 6, { ramp: MID, base: 6, z: -48, mask: 'none', height: 20, lip: 1, under: 1 });
    }
    for (const [x, y] of set.valves) midValve(out, x, y, mt);
    for (const t of set.tanks) midTank(out, ...t, mt);
    for (const x of set.extra) if (x[0] === 'cassette') midCassette(out, x[1], mt);
    for (let i = m0; i < out.length; i++) tag(out[i], 0.7);
  }

  // SCRIBE LINE, mid layer: a wafer cassette on a stand. A copper frame with two side rails and a stack of wafers
  // in its slots: grey-white edges with a cyan line in every other one. Lit by the lamps like the other mid pieces.
  function midCassette(out, cx, tag) {
    const a = out.length, z = -50, R = MID, top = 112, h = 76;
    rect(out, cx - 2, -8, 5, top + 10, R, 5, z - 1);
    rect(out, cx - 2, -8, 1, top + 10, R, 7, z - 1);
    rect(out, cx - 22, top, 44, h, R, 3, z, { r: 2 });
    rect(out, cx - 22, top, 6, h, R, 5, z); rect(out, cx - 22, top, 1, h, R, 7, z);
    rect(out, cx + 16, top, 6, h, R, 4, z);
    rect(out, cx - 24, top - 4, 48, 5, R, 6, z + 1, { r: 1 }); rect(out, cx - 24, top + h - 1, 48, 5, R, 6, z + 1, { r: 1 });
    for (let i = 0; i < 9; i++) {
      const y = top + 6 + i * 7;
      flat(out, cx - 15, y, 30, 3, i % 3 === 1 ? '#7d8a90' : '#4a555c', z + 0.5);
      flat(out, cx - 15, y, 30, 1, '#b6c2c6', z + 0.6);
      if (i % 2 === 0) flat(out, cx + 4, y + 1, 1, 1, '#3fe0ff', z + 0.7);
    }
    for (const lx of [cx - 20, cx + 16]) rect(out, lx, top + h + 4, 4, H, R, 4, z - 1);
    for (let i = a; i < out.length; i++) tag(out[i]);
  }

  // Glow clusters behind the deck edge. Flat colours: a rim, a lighter body set up and to the left, and a
  // lighter pixel pair at the top left that glows a little (no halo). They are in front of the mid layer and
  // behind the level, so the deck cuts them. A later orb of a pile is drawn over the one before it.
  function buildOrbs(out) {
    for (let i = 0; i < set.orbs.length; i++) {
      const [x, y, d, tone] = set.orbs[i], t = ORB_TONES[tone], z = -24 + i * 0.05;
      out.push({ type: 'circle', x, y, w: d, palette: t.rim, normalMode: 'flat', z, orb: i });
      out.push({ type: 'circle', x: x - 1, y: y - 1, w: d - 4, palette: t.body, normalMode: 'flat', z: z + 0.01, orb: i });
      const g = Math.round(d * 0.2);
      out.push({ type: 'rbox', x: x - g, y: y - g - 0.5, w: 2, h: 1, r: 0, palette: t.glint, normalMode: 'flat', z: z + 0.02, emissive: MOTE_EM, orb: i });
    }
  }

  // Round 10: a mass of T px tiles in the under-deck colours, after the traits of Cave Story's terrain. One flat
  // fill, then for each row a lit top line and for each column a dark seam with a lit edge after it. A hash puts a
  // dark pit in some tiles. Long lines keep the shape count low. `tiles` names the pieces for the tests.
  function mass(out, x0, y0, w, h, z, where) {
    const D = UNDER.dark, L = UNDER.lit, V = UNDER.void, tag = { tiles: where };
    out.push({ type: 'rbox', x: x0 + w / 2, y: y0 + h / 2, w, h, r: 0, ramp: fixed(D), step: B(4), normalMode: 'flat', z, mask: ['outline', 'occluder'], ...tag });
    for (let y = y0; y < Math.min(y0 + h, H); y += T) {
      if (y < 0) continue;                     // off the top of the screen
      flat(out, x0, y, w, 1, L, z + 0.01, tag);
      if (y + T - 1 < y0 + h) flat(out, x0, y + T - 1, w, 1, V, z + 0.01, tag);
    }
    for (let x = x0 + T; x < x0 + w; x += T) {
      flat(out, x - 1, y0, 1, h, V, z + 0.02, tag);
      flat(out, x, y0, 1, h, L, z + 0.02, tag);
    }
    for (let y = y0, j = 0; y + T <= y0 + h + 4; y += T, j++) for (let x = x0, i = 0; x + T <= x0 + w; x += T, i++) {
      const k = (i * 7 + j * 13 + (x0 >> 4)) % 5;
      if (k === 0) flat(out, (i + j) % 2 ? x + 9 : x + 4, (i + j) % 2 ? y + 9 : y + 5, 3, 2, V, z + 0.03, tag);
    }
  }

  // The deck: a slab with a lit lip, rivets, tile seams and the ground under it. Also drawn while a turn room turns.
  function deck(out, px, py, pw) {
    // The deck: a slab with a lit lip, a row of rivets and a shaded underside. Under the slab the camera
    // sees the under-deck layer: a dark void with pipes and brackets (round 5; it was a row of windows).

    block(out, px, py, pw, SLAB, { base: DECK_BASE, lip: 2, under: 0, z: 0, mask: ['outline', 'occluder'], side: false, r: 0 });
    rect(out, px, py + 2, pw, 1, LOOK.copper, 6, 0, { mask: 'outline', material: 1 });
    rect(out, px, py + SLAB - 5, pw, 5, LOOK.copperLo, 5, 0, { mask: 'outline', material: 1 });
    rect(out, px, py + SLAB - 5, pw, 1, LOOK.copper, 3, 0, { mask: 'outline', material: 1 });
    for (let x = px + 12; x < px + pw - 4; x += 28) rivet(out, x, py + 8, LOOK.copper, 5, 0);
    // Round 9: the deck is built of T px tiles. Each joint is a 1 px dark seam with a 1 px light edge after it.
    for (let x = px + T; x < px + pw; x += T) {
      rect(out, x - 1, py + 3, 1, SLAB - 8, LOOK.copperLo, 3, 0, { mask: 'outline', material: 1, seam: 1 });
      rect(out, x, py + 3, 1, SLAB - 8, LOOK.copper, 6, 0, { mask: 'outline', material: 1, seam: 1 });
    }
    // Round 10: under the slab is solid ground, a mass of tiles (it was a void with pipes).
    mass(out, px, py + SLAB, pw, H - py - SLAB + 8, 0.2, 'ground');
  
  }

  function buildLevel(out) {
    const rects = mergeRects(room.w, room.h, (x, y) => room.tiles[y * room.w + x] === TILE.SOLID);
    const oneways = rowRuns(room.w, room.h, (x, y) => room.tiles[y * room.w + x] === TILE.ONEWAY);
    const RW = room.widthPx;
    let deckX0 = 1e9, deckX1 = -1e9, deckY = 0;
    for (const r of rects) {
      const px = r.x * T, py = r.y * T, pw = r.w * T, ph = r.h * T;
      const isPillar = (r.x === 0 || r.x + r.w === room.w) && r.h >= 8;
      if (isPillar) {
        // A flat-sided copper pillar with collars and a cyan window. Round 6: the tower is one ramp step
        // darker than the deck (TOWER), so the frame edge is darker than the stage and the hero (anchor.jpg).
        const left = px === 0, tb = TOWER.base;
        block(out, px, -8, pw, H + 16, { base: tb, lip: 0, under: 0, z: 0, mask: ['outline', 'occluder'] });
        rect(out, left ? px + 4 : px + 3, -8, 3, H + 16, LOOK.copper, tb + 1, 0, { mask: 'outline', material: 1 });
        rect(out, left ? px + pw - 7 : px + pw - 9, -8, 6, H + 16, LOOK.copper, tb - 1, 0, { mask: 'outline', material: 1 });
        for (const cy of [18, 112, 198]) {
          block(out, px - 4, cy, pw + 8, 13, { base: tb, z: 3, under: 3, lipBase: tb + 1 });
          rivet(out, px + 6, cy + 6, LOOK.copper, tb - 1, 3); rivet(out, px + pw - 6, cy + 6, LOOK.copper, tb - 1, 3);
          rect(out, px, cy + 13, pw, 3, LOOK.copperLo, 5, 1, { mask: 'outline', material: 1 });   // the collar shades the pillar under it
        }
        // Round 9: tile seams across the pillar between the collars, a dark line with a light line under it.
        for (let y = 32; y < H; y += T) {
          if ([18, 112, 198].some((cy) => y >= cy - 2 && y <= cy + 17) || (y > 50 && y < 96) || (y > 150 && y < 172)) continue;
          rect(out, px + 1, y - 1, pw - 2, 1, LOOK.copperLo, 3, 0.5, { mask: 'outline', material: 1, seam: 1 });
          rect(out, px + 1, y, pw - 2, 1, LOOK.copper, 6, 0.5, { mask: 'outline', material: 1, seam: 1 });
        }
        lampWindow(out, px + pw / 2, 72, 10, 34, 4);
        lampWindow(out, px + pw / 2, 160, 4, 9, 4, 0.7);
        inset(out, px + 9, 134, 14, 10, 1);
      } else if (r.y === 0) {
        // Round 10: the ceiling, a band of tiles between the pillars. It is behind the collars.
        const x0 = Math.max(px, 32), x1 = Math.min(px + pw, RW - 32);
        mass(out, x0, -16, x1 - x0, ph + 16, -0.5, 'ceiling');
        flat(out, x0, ph, x1 - x0, 2, UNDER.void, -0.45, { tiles: 'ceiling' });
      } else if (r.y + r.h === room.h) {
        // A piece of the deck. The deck is drawn once, below, over the span of all its pieces.
        deckX0 = Math.min(deckX0, px); deckX1 = Math.max(deckX1, px + pw); deckY = Math.max(deckY, py);
      } else {
        // Round 12: a wall that hangs in the room (the shaft of the Test Keys, game/quests.js). A copper column in
        // the tower's colour, with a dark cap, tile seams, rivets and a cyan strip on its foot to mark the way in.
        const tb = TOWER.base;
        block(out, px, py, pw, ph, { base: tb, lip: 0, under: 0, z: 0, mask: ['outline', 'occluder'] });
        rect(out, px + 3, py, 2, ph, LOOK.copper, tb + 1, 0, { mask: 'outline', material: 1 });
        for (let y = py + T; y < py + ph; y += T) rect(out, px + 1, y - 1, pw - 2, 1, LOOK.copperLo, 3, 0.5, { mask: 'outline', material: 1, seam: 1 });
        for (let y = py + 8; y < py + ph; y += 2 * T) rivet(out, px + pw - 5, y, LOOK.copper, tb - 1, 0.6);
        rect(out, px + 2, py + ph - 3, pw - 4, 2, LOOK.cyan, 5, 1, { emissive: { color: CYAN, k: 0.8 } });
      }
    }
    if (deckX1 > deckX0) deck(out, deckX0, deckY, deckX1 - deckX0);
    if (centre === 'chuck') centreChuck(out);
    if (centre === 'prober') centreProber(out);
    if (centre === 'stage') {
    // The stage (the anchor's centre piece, round 6): a round drum on a pedestal. Every piece of the drum has a
    // ramp of one colour, so the picture is the flat steps written in STAGE and no lamp draws circles on it.
    const SCX = STAGE.x, SY = STAGE.y, FY = SY - 1;          // FY: the centre line of the top face
    const SD = STAGE.side, CU = ['#3a1d10', '#6b3216', '#a2501f', '#d9772c', '#f2a24a', '#ffd08a'];
    const SA = Math.round(SD.hw * 0.55);                     // the bottom of the side is flat this far from the axis
    const sideBottom = (dx) => SD.bottom + SD.belly * Math.min(1, (SD.hw - Math.abs(dx)) / (SD.hw - SA));
    const lipBottom = (dx) => FY + STAGE.lip + ovalAt(STAGE.w / 2, STAGE.face / 2, dx);
    const bandAt = (dx) => { for (let i = 0; i < STAGE.bands.length; i++) if (Math.abs(dx) <= STAGE.bands[i][0]) return CU.indexOf(STAGE.bands[i][1]); return 1; };
    const DM = 10;                                           // material id of the drum side
    // The pedestal under the drum, in shade. Lower z than the drum, so the drum's outline lies on it.
    const PY = SD.bottom + SD.belly + SD.under - 2;
    block(out, SCX - 30, PY, 60, 40, { ramp: LOOK.copperLo, base: 5, z: 1.5, lip: 0, under: 0, r: 0, material: 5 });
    rect(out, SCX - 29, PY + 2, 2, 38, LOOK.copperLo, 6, 1.5, { material: 5 });
    rect(out, SCX + 22, PY + 2, 7, 38, LOOK.copperLo, 3, 1.5, { material: 5 });
    out.push({ type: 'circle', x: SCX, y: PY + 13, w: 15, ramp: LOOK.copperLo, step: B(6), normalMode: 'flat', mask: 'outline', material: 6, z: 1.6 });
    out.push({ type: 'ring', x: SCX, y: PY + 13, w: 11, h: 2, ramp: LOOK.copperLo, step: B(4), normalMode: 'flat', z: 1.7 });
    rect(out, SCX - 2, PY + 8, 4, 2, LOOK.copper, 5, 1.7);
    // Braces from the pedestal up to the drum, in the under-deck colours.
    for (const d of [-1, 1]) {
      out.push({ type: 'poly', x: SCX + d * 30, y: PY + 2, pts: [0, 0, d * 34, 0, d * 34, 3, d * 4, 22, 0, 22], palette: UNDER.dark, normalMode: 'flat', z: 1.4 });
      out.push({ type: 'poly', x: SCX + d * 30, y: PY + 2, pts: [d * 4, 6, d * 24, 6, d * 6, 18, d * 4, 18], palette: UNDER.void, normalMode: 'flat', z: 1.45 });
    }
    // The drum side: one silhouette from the face down. Its bottom is lower in the middle (a round drum seen
    // from a little above). `stage` names the piece for the tests.
    const drum = (w, dy, hex, z, tag) => {
      const a = Math.min(w, SA), yb = sideBottom(w) - FY + dy, ym = SD.bottom + SD.belly - FY + dy;
      out.push({ type: 'poly', x: SCX, y: FY, pts: w <= SA ? [-w, 0, w, 0, w, ym, -w, ym] : [-w, 0, w, 0, w, yb, a, ym, -a, ym, -w, yb],
        ramp: fixed(hex), step: B(4), normalMode: 'flat', mask: 'outline', material: DM, z, stage: tag });
    };
    // The underside: the same shape, 4 px lower, in the darkest copper. Then the side, in flat steps: each
    // band is narrower and one step lighter. The band on the axis is the part inside the lamp cone.
    drum(SD.hw, SD.under, CU[0], 1.96, 'under');
    for (let i = STAGE.bands.length - 1; i >= 0; i--) drum(STAGE.bands[i][0], 0, STAGE.bands[i][1], 2 + (STAGE.bands.length - 1 - i) * 0.01, 'band');
    // The top plate shades the side for 2 px under its lip, where the side is lit.
    out.push({ type: 'poly', x: SCX, y: FY + STAGE.lip + 2, pts: ovalPts(STAGE.bands[1][0], STAGE.face / 2), palette: CU[2], normalMode: 'flat', z: 2.1, stage: 'shade' });
    // Dark panels in the side. They get narrower toward the ends, as they turn away (three on each half).
    const panel = (x0, y0, w, h, edge) => {
      flat(out, x0, y0, w, h, '#0c1c26', 2.12, { stage: 'panel' });
      flat(out, x0, y0, w, 1, '#04080c', 2.13, { stage: 'panelShade' });
      flat(out, x0, y0 + h, w, 1, edge, 2.13, { stage: 'panelEdge' });
    };
    for (const d of [-1, 1]) for (const [x0, w, y0, h] of [[4, 34, 225, 11], [46, 24, 224, 11], [77, 8, 223, 10]]) {
      panel(d > 0 ? SCX + x0 : SCX - x0 - w, y0, w, h, CU[Math.min(5, bandAt(x0 + w / 2) + 1)]);
    }
    // Rivets in two rows that follow the lip and the bottom of the side. They crowd toward the ends.
    for (let k = -6; k <= 6; k++) {
      const dx = Math.round((SD.hw - 4) * Math.sin(k * 12 * Math.PI / 180)), b = bandAt(dx);
      for (const y of [Math.round(lipBottom(dx)) + 3, Math.round(sideBottom(dx)) - 5]) {
        flat(out, SCX + dx - 1, y, 2, 2, CU[Math.max(0, b - 1)], 2.14, { stage: 'rivet' });
        flat(out, SCX + dx - 1, y - 1, 2, 2, CU[Math.min(5, b + 1)], 2.15, { stage: 'rivet' });
      }
    }
    // The top plate: its lip (the same ellipse as the face, STAGE.lip px lower), then the face in three rings
    // round the walk line: the rim ring, the mid ring and the inner disc, with a darker groove between them
    // (anchor.jpg). The inner disc is as wide as the end of the lamp cone: it is the lit ellipse.
    // The z steps are under 0.25, so the outline pass draws no line between the lip, the face and its rings.
    out.push({ type: 'poly', x: SCX, y: FY + STAGE.lip, pts: ovalPts(STAGE.w / 2, STAGE.face / 2), ramp: fixed(CU[2]), step: B(4), normalMode: 'flat', mask: 'outline', material: 7, z: 4, stage: 'lip' });
    STAGE.rings.forEach((g, i) => out.push({ type: 'poly', x: SCX, y: FY, pts: ovalPts(g.hw, g.hh), ramp: fixed(g.color), step: B(4), normalMode: 'flat', mask: 'outline', material: 7, z: 4.04 + i * 0.04, stage: g.id }));
    // Bolts on the rim ring: a row at the back, a row at the front and one at each end.
    for (const dx of [-45, -27, -9, 9, 27, 45]) for (const y of [FY - 6, FY + 5]) flat(out, SCX + dx - 1, y, 2, 1, CU[2], 4.23, { stage: 'bolt' });
    for (const d of [-1, 1]) flat(out, SCX + d * 88 - 1, FY - 1, 2, 2, CU[2], 4.23, { stage: 'bolt' });
    }
    // Ramps up to the stage: a wedge with a lit slope edge.
    for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) {
      const k = room.tiles[y * room.w + x];
      if (k !== TILE.SLOPE_R && k !== TILE.SLOPE_L) continue;
      const cx = x * T + T / 2, cy = y * T + T / 2, up = k === TILE.SLOPE_R;
      out.push({ type: 'poly', x: cx, y: cy, pts: up ? [-8, 8, 8, 8, 8, -8] : [-8, -8, -8, 8, 8, 8], ramp: LOOK.copper, step: B(4), normalMode: 'flat', mask: 'outline', material: 1, z: 1 });
      out.push({ type: 'poly', x: cx, y: cy, pts: up ? [-8, 8, 8, -8, 8, -5, -5, 8] : [-8, -8, 8, 8, 5, 8, -8, -5], ramp: LOOK.copper, step: B(6), normalMode: 'flat', mask: 'outline', material: 1, z: 1 });
    }
    // One way platforms: a flat copper plate on two brackets, with a cyan strip in its underside.
    for (const o of oneways) {
      const pw = o.w * T, px = o.x * T, py = o.y * T;
      // Round 10: a row of chunky T px blocks, each with a lit top-left and a dark seam on its right.
      block(out, px, py, pw, PLATE, { base: 5, z: 6, lip: 2, under: 2, lipBase: PLATFORM_LIP, mask: ['outline', 'occluder'], material: 8 });
      rect(out, px + 5, py + PLATE, pw - 10, 2, LOOK.cyan, 5, 7, { emissive: { color: CYAN, k: 0.8 } });
      for (let x = px + T; x < px + pw; x += T) {
        rect(out, x - 1, py + 2, 1, PLATE - 4, LOOK.copperLo, 3, 6, { mask: 'outline', material: 8, seam: 1 });
        rect(out, x, py + 2, 1, PLATE - 4, LOOK.copper, 7, 6, { mask: 'outline', material: 8, seam: 1 });
      }
    }
    // The probe that hangs over the stage (the anchor has it at the top centre). It ends in a lamp shade.
    // The bulb is the mouth of the cone light in the room data (LAMP). All of it is in front of the beam.
    if (centre === 'chuck') scribeHead(out);
    else if (staged) {
    const PZ = LAMP.beamZ + 50;
    pipe(out, [[LAMP.x - 12, -8], [LAMP.x - 12, 20], [LAMP.x, 20], [LAMP.x, LAMP.y - 14]], 6, LOOK.copperLo, 5, PZ, (r) => { r.mask = 'outline'; r.material = 9; r.z = PZ; });
    block(out, LAMP.x - 4, LAMP.y - 14, 8, 4, { base: 4, z: PZ + 1, lip: 1, under: 1, material: 9 });
    out.push({ type: 'poly', x: LAMP.x, y: LAMP.y - 5, pts: [-4, -5, 4, -5, 9, 4, -9, 4], ramp: LOOK.copper, step: B(3), normalMode: 'flat', mask: 'outline', material: 9, z: PZ + 1 });
    out.push({ type: 'poly', x: LAMP.x, y: LAMP.y - 5, pts: [-4, -5, -1, -5, -4, 4, -9, 4], ramp: LOOK.copper, step: B(5), normalMode: 'flat', mask: 'outline', material: 9, z: PZ + 1 });
    out.push({ type: 'rbox', x: LAMP.x, y: LAMP.y, w: 12, h: 2, r: 0, ramp: GOLD, step: B(7), normalMode: 'flat', z: PZ + 2, emissive: { color: '#ffd08a', k: 0.7 } });
    }
    void RW;
  }


  // SCRIBE LINE centre piece (round 8): a wafer chuck under the lamp. A shaded pedestal with a collar, a copper
  // platter (lip and face) and a wafer on it: a grey-white disc with cyan scribe lines. Behind the walk line.
  function centreChuck(out) {
    const X = LAMP.x, TOP = 196, DECK = room.h * T - 3 * T;
    block(out, X - 18, TOP + 6, 36, DECK - TOP - 4, { ramp: LOOK.copperLo, base: 5, z: 1.5, lip: 0, under: 0, r: 0, material: 5 });
    rect(out, X - 16, TOP + 8, 3, DECK - TOP - 8, LOOK.copperLo, 6, 1.5, { material: 5 });
    rect(out, X + 10, TOP + 8, 7, DECK - TOP - 8, LOOK.copperLo, 3, 1.5, { material: 5 });
    block(out, X - 26, TOP + 14, 52, 6, { base: 4, z: 1.6, lip: 2, under: 1, material: 5 });
    for (const dx of [-18, 0, 18]) rivet(out, X + dx, TOP + 17, LOOK.copper, 4, 1.7, 5);
    out.push({ type: 'poly', x: X, y: TOP + 4, pts: ovalPts(72, 6), ramp: fixed('#a2501f'), step: B(4), normalMode: 'flat', mask: 'outline', material: 7, z: 3 });
    out.push({ type: 'poly', x: X, y: TOP, pts: ovalPts(72, 6), ramp: fixed('#d9772c'), step: B(4), normalMode: 'flat', mask: 'outline', material: 7, z: 3.04 });
    out.push({ type: 'poly', x: X, y: TOP, pts: ovalPts(62, 5), ramp: fixed('#f2a24a'), step: B(4), normalMode: 'flat', material: 7, z: 3.08 });
    out.push({ type: 'poly', x: X, y: TOP - 1, pts: ovalPts(52, 4), ramp: fixed('#7d8a90'), step: B(4), normalMode: 'flat', material: 7, z: 3.12, stage: 'wafer' });
    out.push({ type: 'poly', x: X - 1, y: TOP - 1.5, pts: ovalPts(46, 3), ramp: fixed('#b6c2c6'), step: B(4), normalMode: 'flat', material: 7, z: 3.16, stage: 'wafer' });
    // Scribe lines: the streets between the dies, cyan, across the wafer face.
    for (let dx = -36; dx <= 36; dx += 12) {
      const hh = Math.floor(ovalAt(46, 3, dx));
      flat(out, X + dx - 1, TOP - 1.5 - hh, 1, 2 * hh, '#3fe0ff', 3.2, { stage: 'scribe' });
    }
    flat(out, X - 40, TOP - 2, 78, 1, '#3fe0ff', 3.2, { stage: 'scribe' });
    for (const dx of [-60, -30, 30, 60]) flat(out, X + dx - 1, TOP + 6, 2, 2, '#ffd08a', 3.3);
  }

  // SCRIBE LINE lamp (round 8): the scribe head on a gantry. A thick copper beam under the ceiling, a drop and a
  // head with a teal window; the cone leaves its nozzle (LAMP). In front of the beam.
  function scribeHead(out) {
    const PZ = LAMP.beamZ + 50, X = LAMP.x, ex = { mask: 'outline', material: 9 };
    pipe(out, [[X - 150, 18], [X + 150, 18]], 10, LOOK.copperLo, 5, PZ, (r) => Object.assign(r, ex, { z: PZ }));
    for (let x = X - 140; x <= X + 140; x += 20) rect(out, x, 22, 3, 2, LOOK.copperLo, 3, PZ + 0.1, ex);
    block(out, X - 14, 10, 28, 20, { base: 4, z: PZ + 0.5, lip: 2, under: 2, material: 9 });
    pipe(out, [[X, 28], [X, 40]], 8, LOOK.copper, 4, PZ + 0.6, (r) => Object.assign(r, ex, { z: PZ + 0.6 }));
    block(out, X - 13, 40, 26, 17, { base: 5, z: PZ + 1, lip: 2, under: 2, material: 9 });
    out.push({ type: 'rbox', x: X - 3, y: 48, w: 10, h: 6, r: 1, ramp: LOOK.cyan, step: B(5), normalMode: 'flat', z: PZ + 1.2, emissive: { color: CYAN, k: 0.6 } });
    rivet(out, X + 8, 46, LOOK.copper, 5, PZ + 1.2, 9); rivet(out, X + 8, 52, LOOK.copper, 5, PZ + 1.2, 9);
    out.push({ type: 'poly', x: X, y: LAMP.y - 3, pts: [-6, -4, 6, -4, 3, 3, -3, 3], ramp: LOOK.copper, step: B(3), normalMode: 'flat', mask: 'outline', material: 9, z: PZ + 1 });
    out.push({ type: 'rbox', x: X, y: LAMP.y, w: 6, h: 2, r: 0, ramp: LOOK.cyan, step: B(7), normalMode: 'flat', z: PZ + 2, emissive: { color: '#bff8ff', k: 0.7 } });
  }

  // TEST KEYS centre piece (round 8): a probe station. A copper block on the deck with a gold test pad, and over
  // it a probe card on two rods: a copper ring with needles that meet on the pad. Behind the walk line.
  function centreProber(out) {
    const X = LAMP.x, DECK = room.h * T - 3 * T, PAD = DECK - 16, CARD = 176;
    block(out, X - 40, PAD, 80, DECK - PAD + 2, { base: 4, z: 1.5, lip: 2, under: 2, material: 5 });
    rect(out, X - 38, PAD + 6, 76, 6, LOOK.panel, 2, 1.6, { material: 5 });
    for (const dx of [-30, -20, 20, 30]) out.push({ type: 'rbox', x: X + dx, y: PAD + 9, w: 3, h: 2, r: 0, palette: dx < 0 ? '#ffb23d' : '#3fe0ff', normalMode: 'flat', z: 1.7, emissive: { color: dx < 0 ? '#ffb23d' : '#1596b8', k: 0.4 } });
    rect(out, X - 18, PAD - 3, 36, 3, LOOK.gold, 4, 1.8, { mask: 'outline', material: 6, stage: 'pad' });
    rect(out, X - 17, PAD - 3, 34, 1, LOOK.gold, 6, 1.9, { material: 6 });
    // The rods from the ceiling and the card ring.
    for (const dx of [-34, 34]) {
      rect(out, X + dx - 2, -8, 4, CARD + 8, LOOK.copperLo, 5, 1.2, { mask: 'outline', material: 8 });
      rect(out, X + dx - 2, -8, 1, CARD + 8, LOOK.copperLo, 6, 1.2, { material: 8 });
    }
    out.push({ type: 'poly', x: X, y: CARD + 3, pts: ovalPts(46, 6), ramp: fixed('#6b3216'), step: B(4), normalMode: 'flat', mask: 'outline', material: 8, z: 2 });
    out.push({ type: 'poly', x: X, y: CARD, pts: ovalPts(46, 6), ramp: fixed('#d9772c'), step: B(4), normalMode: 'flat', mask: 'outline', material: 8, z: 2.04 });
    out.push({ type: 'poly', x: X, y: CARD, pts: ovalPts(30, 3), ramp: fixed('#1a1220'), step: B(4), normalMode: 'flat', material: 8, z: 2.08 });
    for (const dx of [-36, -12, 12, 36]) flat(out, X + dx - 1, CARD - 4, 2, 2, '#ffd08a', 2.1);
    // The needles: thin steel lines from the ring to the pad.
    for (const dx of [-24, -14, -5, 5, 14, 24]) {
      const ax = X + dx, ay = CARD + 6, bx = X + dx * 0.25, by = PAD - 4, len = Math.hypot(bx - ax, by - ay);
      out.push({ type: 'capsule', x: (ax + bx) / 2, y: (ay + by) / 2, w: len, h: 1, rot: Math.atan2(by - ay, bx - ax), palette: '#b6c2c6', normalMode: 'flat', z: 1.95, stage: 'needle' });
    }
    out.push({ type: 'rbox', x: X, y: PAD - 4, w: 10, h: 1, r: 0, palette: '#bff8ff', normalMode: 'flat', z: 1.96, emissive: { color: CYAN, k: 0.5 } });
  }

  // Near silhouettes at the frame edge. One flat colour, so no light changes them.
  function buildNear(out, tag) {
    const dark = '#04080c';
    const n = (r) => { out.push(r); tag(r, 1.25); };
    // Round 10: the slack cables across the top edge are gone; the tile ceiling is the top of the frame now.
    void dark; void n;
  }

  function buildStatic() {
    stBack = []; stLevel = []; stNear = []; moving = [];
    const tag = (r, f) => { r._bx = r.x; r._f = f; moving.push(r); };
    buildBackdrop(stBack);
    buildFar(stBack, tag);
    buildOrbs(stBack);
    buildLevel(stLevel);
    buildNear(stNear, tag);
  }

  // Parallax: a layer with factor f follows f of the camera move. Whole px, so layers do not shimmer.
  function placeLayers() {
    const cx = Math.round(camera.x);
    for (let i = 0; i < moving.length; i++) { const r = moving[i]; r.x = r._bx + Math.round(cx * (1 - r._f)); }
  }

  // The floor under a point, for the contact shadow. Returns the y of the first walk surface, or -1.
  function floorUnder(x, y) {
    const tx = Math.floor(x / T);
    for (let ty = Math.max(0, Math.floor(y / T)); ty < room.h; ty++) {
      const k = world.tileAt(tx, ty);
      if (k === TILE.SOLID || k === TILE.ONEWAY) return ty * T;
      if (k === TILE.SLOPE_R) return ty * T + T - ((x - tx * T) | 0);
      if (k === TILE.SLOPE_L) return ty * T + ((x - tx * T) | 0);
    }
    return -1;
  }

  function chooseClip() {
    const s = ctrl.state;
    let want;
    if (stunned) want = 'idle';             // the stun pose is made in draw(): the head hangs, the visor blinks
    else if (view.clip) want = view.clip;
    else if (s.rolling) want = 'roll';
    else if (!s.ground) want = hopT > 0 ? 'air_hop' : s.vy < -45 ? 'jump_up' : s.vy < 45 ? 'jump_apex' : 'fall';
    else if (landT > 0) want = 'land';
    else want = Math.abs(s.vx) > 15 ? 'run' : 'idle';
    if (want !== curClip) {
      anim.play(want, { blend: want === 'roll' ? 0.03 : 0.07 }); curClip = want;
      swing = SWING[want] || null;
      if (want === 'hurt' && hurtT === 0) { hurtT = HURT.ticks; hurtDir = view.hitDir || -s.facing; }
    }
  }

  view.init = (c) => { ctx = c; setup(); };
  // Build another side room (AUDIT A8: the side area is a chain of rooms). The hero stands at the room's spawn.
  view.setRoom = (id) => { if (!ROOMS[id] || ROOMS[id].view !== 'side') throw new Error('side: no room ' + id); roomId = id; setup(); };
  view.roomId = () => roomId;
  view.enter = (from) => {
    void from;
    // No room SDF and no occluders in this view. The camera sees the front faces of the deck and the stage.
    // A shadow marched in the picture plane falls on those faces and on the solid mass itself, which is wrong:
    // it gave dark streaks on the stage. Shadows here are drawn: the contact shadow and the shaded undersides.
    ctx.renderer.setRoomSDF(null);
    curClip = '';
    chooseClip();
    followCamera(true);
  };
  view.exit = () => {};
  view.world = null;

  // The camera deadzone (gamedev-cheatsheet.com "camera deadzone"): the camera holds still while the hero moves in a
  // box a quarter of the screen wide around `focus`. Past the box edge, focus is dragged with the hero, and only then
  // does the look-ahead grow toward the way it pushes. Turning back inside the box moves nothing.
  function followCamera(snap) {
    const s = ctrl.state;
    if (snap) { focus = s.x; lookAhead = 0; }
    let push = 0;
    if (s.x > focus + DEADZONE) { focus = s.x - DEADZONE; push = 1; } else if (s.x < focus - DEADZONE) { focus = s.x + DEADZONE; push = -1; }
    if (push) lookAhead += ((push * LOOK_AHEAD) - lookAhead) * 0.05;
    const tx = Math.max(0, Math.min(room.widthPx - W, focus + lookAhead - W / 2));
    camera.target.x = tx; camera.target.y = 1;
    camera.x = snap ? tx : camera.x + (tx - camera.x) * 0.12;
    camera.y = 1;
  }

  view.update = (dt) => {
    tick++;
    const input = ctx.core.input;
    if (!driven) ctrl.step(input, world, dt);
    const s = ctrl.state;
    if (landT > 0) landT--;
    if (hopT > 0) hopT--;
    // A hit: the first tick of the shell's flash starts two white frames and the knock-back lean.
    if (whiteT > 0) whiteT--;
    if (hurtT > 0) hurtT--;
    if (view.flash && flashQuiet >= 3) { whiteT = HURT.white; hurtT = HURT.ticks; hurtDir = view.hitDir || -s.facing; }
    flashQuiet = view.flash ? 0 : flashQuiet + 1;
    const st = view.stun > 0 || view.clip === 'stun';
    stunT = st ? (stunned ? stunT + 1 : 0) : 0; stunned = st;
    anim.setFacing(s.facing);
    chooseClip();
    anim.setOrigin(s.x, -s.y);
    anim.update(dt);
    if (tick % MOTES.every === 0) emitMote(ctx.core.rng);
    parts.step(dt, null);
    followCamera(false);
  };

  // Make `rec` (a poly with 4 points) the piece from (ax, ay) to (bx, by), wa px wide at a and wb px wide at b.
  function quad(rec, ax, ay, bx, by, wa, wb) {
    const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, mx = (ax + bx) / 2, my = (ay + by) / 2;
    const q = rec.pts;
    rec.x = mx; rec.y = my;
    q[0] = ax - mx + nx * wa / 2; q[1] = ay - my + ny * wa / 2; q[2] = bx - mx + nx * wb / 2; q[3] = by - my + ny * wb / 2;
    q[4] = bx - mx - nx * wb / 2; q[5] = by - my - ny * wb / 2; q[6] = ax - mx - nx * wa / 2; q[7] = ay - my - ny * wa / 2;
  }

  view.draw = (r, alpha) => {
    const s = ctrl.state;
    placeLayers();
    dyn.length = 0;
    const p = renderPos(s.px, s.py, s.x, s.y, alpha);
    const pose = anim.pose();
    const org = { x: p.x, y: p.y };
    const white = whiteT > 0;
    // Round 6 wiring: the hero's shape and light lists are pooled (animator.toShapes(..., out)).
    heroOpts.facing = s.facing; heroOpts.squash = s.squash; heroOpts.flash = white;
    const hero = anim.toShapes(pose, org, heroOpts, heroShapes);
    // The lean of the body, in whole px at the head (the torso and the arms move half of it, the legs stay):
    // into the hit while the needle swings, back after a hit. In a stun the head hangs and sways.
    const fr = swing ? anim.frame() : 0;
    const sk = swing ? Math.floor(fr) - swing.on : -1;          // which frame of the arc: 0, 1, 2, then the hold
    let lean = 0, dropHead = 0, dropTorso = 0;
    if (swing) lean = s.facing * (sk >= 0 && sk < swing.frames + swing.hold ? swing.lean : sk === -1 || sk === swing.frames + swing.hold ? 1 : 0);
    else if (hurtT > 0) lean = hurtDir * Math.ceil(HURT.lean * hurtT / HURT.ticks);
    if (stunned) { const q = (stunT >> 3) & 3; lean += q === 1 ? 1 : q === 3 ? -1 : 0; dropHead = STUN.drop; dropTorso = STUN.drop >> 1; }
    const leanTorso = Math.trunc(lean / 2);
    const dark = stunned && !white && (stunT % STUN.period) < STUN.period - STUN.on;
    // Round 10 (Cave Story level 1 feel): while the hero is safe after a hit, it blinks: hidden 4 ticks in 8.
    const hidden = view.blink > 0 && !white && ((tick >> 2) & 1) === 1;
    let headRec = null, topRec = null, handRec = null, foreRec = null;
    for (let i = 0; i < hero.length; i++) {
      const h = hero[i];
      // No lamp halo and no beam is drawn over the hero, so it stays readable next to a window.
      // That holds for the details too (bezel, cuff, pipe): a halo over them hid the visor frame and the antenna.
      if (h.mask === 'outline') h.mask = HERO_MASK; else if (h.mask === 'none') h.mask = HERO_NOGLOW;
      // The antenna tip is the hero's beacon: its halo shows on the noglow hero too (mask `glowover`, round 6).
      if (h.id === 'tip' && h.emissive) h.mask = TIP_MASK;
      if (h.id === 'visorCore' && h.emissive) h.emissive = CORE_EM;
      else if (Array.isArray(h.mask) && h.mask.length === 2 && h.mask[1] === 'occluder') h.mask = HERO_MASK_OCC;
      const b = blocks.get(h.id) || 0;
      if (b === 2) { h.x += lean; h.y += dropHead; } else if (b === 1) { h.x += leanTorso; h.y += dropTorso; }
      if (h.id === 'head') headRec = h; else if (h.id === 'headLight') topRec = h; else if (h.id === 'handNear') handRec = h; else if (h.id === 'foreNear') foreRec = h;
      // The visor of a stunned hero is dark, with a dead bar where the core is. It blinks on for a few ticks.
      if (dark && (h.id === 'visor' || h.id === 'visorLow' || h.id === 'visorCore')) { h.palette = h.id === 'visorCore' ? STUN_BAR : STUN_DARK; h.emissive = null; }
      // The warm trim of this view. A flashing part (no ramp) keeps its flash colour.
      if (h.ramp) { const w = warmRamps.get(h.id); if (w) h.ramp = w; }
      if (!hidden) dyn.push(h);
    }
    // The needle and its arc. The tip is `r` px from the shoulder. Each of the three arc frames adds one piece
    // of the sweep; the newest piece is white and the widest, the older ones are cyan and thinner.
    if (swing && handRec && sk >= 0 && sk < swing.frames + swing.hold && !white) {
      const cx = p.x + s.facing * SHOULDER.x + leanTorso, cy = p.y - SHOULDER.y + dropTorso;
      const n = Math.min(sk + 1, swing.frames), da = (swing.a1 - swing.a0) / swing.frames * DEG;
      const at = swing.a0 * DEG + da * n;
      const tx = cx + s.facing * Math.cos(at) * swing.r, ty = cy + Math.sin(at) * swing.r;
      // The needle: the last NEEDLE_LEN px of the line from the near hand to the tip.
      let nx = tx - handRec.x, ny = ty - handRec.y; const nl = Math.hypot(nx, ny) || 1, nk = Math.min(1, NEEDLE_LEN / nl);
      quad(needle, tx - nx * nk, ty - ny * nk, tx, ty, 2, 1); needle.z = 157; dyn.push(needle);
      if (sk < swing.frames) for (let j = 0; j < n; j++) {
        const age = n - 1 - j, rec = arc[age], q = rec.pts, w = swing.w[age], a = swing.a0 * DEG + da * j;
        rec.x = cx; rec.y = cy; rec.z = 158 + (2 - age) * 0.1;
        for (let k = 0; k < 3; k++) {
          const ak = a + da * k / 2, c = s.facing * Math.cos(ak), sn = Math.sin(ak), wi = k === 0 ? Math.max(1, w - 1) : w;
          q[k * 2] = c * swing.r; q[k * 2 + 1] = sn * swing.r;
          q[10 - k * 2] = c * (swing.r - wi); q[11 - k * 2] = sn * (swing.r - wi);
        }
        dyn.push(rec);
      }
    }
    // Two marks circle over the head of a stunned hero: a plus of 1 px arms each.
    if (stunned && headRec) {
      for (let i = 0; i < STUN.marks; i++) {
        const a = stunT * 0.18 + i * Math.PI * 2 / STUN.marks;
        const mx = Math.round(headRec.x + Math.cos(a) * STUN.radius) + 0.5, my = Math.round(p.y - STUN.y + dropHead + Math.sin(a) * 2.5) + 0.5;
        for (let j = 0; j < 3; j++) { const m = marks[i * 3 + j]; m.x = mx; m.y = my; m.z = 170 + j * 0.1; dyn.push(m); }
      }
    }
    // Warm rim while the hero is inside the lamp cone (anchor.jpg): 1 px of the lamp colour on the top of
    // the head, and on the side of the head toward the lamp when the hero is off its axis.
    const hd = p.y - 26 - LAMP.y, off = p.x - LAMP.x;
    if (headRec && topRec && !white && coneTan > 0 && hd > 0 && p.y <= coneEnd + 4 && Math.abs(off) < coneNear + hd * coneTan - 6 && !s.rolling) {
      const rot = topRec.rot || 0, up = topRec.h / 2 - 0.5;
      rimTop.rot = rot; rimTop.w = topRec.w - 4; rimTop.z = topRec.z;
      rimTop.x = topRec.x + Math.sin(rot) * up; rimTop.y = topRec.y - Math.cos(rot) * up;
      dyn.push(rimTop);
      if (Math.abs(off) > 6 && Math.abs(rot) < 0.3) {
        const ox = (off < 0 ? 1 : -1) * (headRec.w / 2 - 0.5), oy = -0.5, c = Math.cos(rot), sn = Math.sin(rot);
        rimSide.x = headRec.x + c * ox - sn * oy; rimSide.y = headRec.y + sn * ox + c * oy;
        rimSide.rot = rot; rimSide.h = headRec.h - 6; rimSide.z = headRec.z;
        dyn.push(rimSide);
      }
    }
    // Contact shadow: a dark line on the floor under the feet. It shrinks as the hero rises.
    const fy = floorUnder(p.x, p.y - 1);
    if (fy >= 0 && fy - p.y < 72) {
      const k = Math.max(0, fy - p.y);
      shadowRec.x = p.x; shadowRec.y = fy + 1; shadowRec.w = Math.max(6, 18 - (k >> 2) * 2);
      dyn.push(shadowRec);
    }
    lights.length = 0;
    for (let i = 0; i < room.lights.length; i++) lights.push(room.lights[i]);
    lightOpts.facing = s.facing;
    const hl = anim.toLights(pose, org, lightOpts, heroLights);
    for (let i = 0; i < hl.length; i++) if (!(dark && hl[i].color === '#5ff3ff')) lights.push(hl[i]);   // a dark visor gives no light
    // A small lamp that follows the hero, so the cream body never goes dark in a corner.
    fill.x = p.x; fill.y = p.y - 16;
    lights.push(fill);
    parts.draw(partRecs);
    // A mote sits on whole px. A mote of 3 or 5 px is a plus: the particle is the level bar, and a second bar and
    // a lighter centre come from the pool.
    let np = 0;
    for (let i = 0; i < partRecs.length; i++) {
      const r = partRecs[i];
      if (r.emissive === MOTE_EM || r.emissive === MOTE_EM_WARM) {
        const size = r.w;
        r.x = Math.floor(r.x) + 0.5; r.y = Math.floor(r.y) + 0.5;
        if (size > 1 && np < PLUS_MAX) {
          const v = plusV[np], c = plusC[np++];
          r.h = 1;
          v.x = c.x = r.x; v.y = c.y = r.y; v.h = size; v.palette = r.palette; v.emissive = c.emissive = r.emissive; v.z = r.z; c.z = r.z + 1;
          c.palette = moteCentre(r.palette);
          dyn.push(v); dyn.push(c);
        }
      }
      dyn.push(r);
    }
    partRecs.length = 0;
    if (view.extras) view.extras(dyn, lights);   // shell hook: ports, caches, messages (game.js)
    frame.camera.x = camera.x + view.shakeX; frame.camera.y = camera.y + view.shakeY; frame.time = tick / 60;
    r.begin(frame);
    r.drawShape(stBack);
    r.drawShape(spinShapes || stLevel);
    r.drawShape(dyn);
    r.drawShape(stNear);
    r.end();
  };

  // Round 13 b: the turn of a turn room (content/turn.js spinFaces). faces: the near sides of the room's boxes at
  // this tick's camera angle, far ones first; null to draw the room's own level again. A platform side is a copper
  // plate with a cyan strip under it; the floor is the deck with the ground under it. The light step of a side
  // follows how square it is to the camera, so the turn reads as a solid thing that turns.
  let spinShapes = null;
  view.setSpin = (faces) => {
    if (!faces) { spinShapes = null; return; }
    const out = spinShapes || (spinShapes = []);
    out.length = 0;
    let deckDone = false;
    for (let i = 0; i < faces.length; i++) {
      const f = faces[i], w = Math.max(1, Math.round(f.x1) - Math.round(f.x0)), x0 = Math.round(f.x0);
      const lit = f.facing > 0.75 ? 2 : f.facing > 0.4 ? 1 : 0, z = 6 + i * 0.002;
      if (f.c === '#') {
        // The floor is the same in every view: the deck once, across the screen.
        if (!deckDone) { deck(out, 0, f.y0, room.widthPx); deckDone = true; }
      } else {
        rect(out, x0, f.y0, w, PLATE, LOOK.copper, 3 + lit, z, { mask: ['outline', 'occluder'], material: 8 });
        rect(out, x0, f.y0, w, 2, LOOK.copper, 5 + lit, z + 0.001, { mask: 'outline', material: 8 });
        if (w > 6) rect(out, x0 + 2, f.y0 + PLATE, w - 4, 2, LOOK.cyan, 5, z + 0.001, { emissive: { color: CYAN, k: 0.8 } });
        // The tile seams, closer together as the side turns away (f.tiles: its length in tiles).
        const step = (f.x1 - f.x0) / f.tiles;
        if (step >= 3) for (let k = 1; k < f.tiles; k++) {
          const sx = Math.round(f.x0 + k * step);
          rect(out, sx - 1, f.y0 + 2, 1, PLATE - 4, LOOK.copperLo, 3, z + 0.001, { mask: 'outline', material: 8, seam: 1 });
          rect(out, sx, f.y0 + 2, 1, PLATE - 4, LOOK.copper, 7, z + 0.001, { mask: 'outline', material: 8, seam: 1 });
        }
      }
    }
  };

  view.state = () => {
    const s = ctrl.state;
    return {
      view: 'side', room: room.id, tick, seed: ctx.core.rng.seed,
      hero: { x: s.x, y: s.y, vx: Math.round(s.vx * 100) / 100, vy: Math.round(s.vy * 100) / 100, hp: s.hp, ground: s.ground, rolling: s.rolling, facing: s.facing, clip: curClip, stunned, hurt: hurtT, white: whiteT > 0 },
      camera: { x: camera.x, y: camera.y }, lights: room.lights.length + 2, particles: parts.count ?? 0, entities: [],
      doors: [], biome: 'B1',
    };
  };
  view.reset = () => { const sp = room.entities.find((e) => e.type === 'spawn'); ctrl.spawn(sp.x * T + T / 2, sp.y * T); };
  view.spawnAt = (x, y) => ctrl.spawn(x, y);
  view.hero = () => ctrl.state;
  view.roomData = () => room;
  view.staticCount = () => stBack.length + stLevel.length + stNear.length;
  return view;
}
