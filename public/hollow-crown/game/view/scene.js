// Sim -> render bridge (ARCHITECTURE 8, package EI). Each frame it turns a world (sim world or the
// stand-in world below, same field names) plus the static scene into a draw list, lights, fog discs,
// particles, decals and health bars. Positions are interpolated with alpha between ticks.
// Units with a pose table are animated: one animator per unit (engine/anim), driven by the world's
// state (move speed, attack start and attack point), with springs and chains for loose parts and a
// head turn to the target. Their bone rows go to engine/render (skinned draws). Until G2x recipes land,
// the meshes are box stand-ins from ./standins.js.
// No allocation per frame in the steady state: records, light copies and bars are pooled.
import { createDrawList, writeInstance, INSTANCE_FLOATS, createParticles } from '../../engine/render/index.js';
import { createRig, createAnimator, spring, createChain, lookAt, turnJoint, toWorld } from '../../engine/anim/index.js';
import { hex, CONFIG } from '../../engine/core/index.js';
import { BUILDERS, rigStandin } from './standins.js';
import { createHitFeel } from './hitfeel.js';
import { HEROES } from '../content/heroes.js';
import { LABEL_COLORS } from '../ui/team-cue.js';

// Column-major placement on the ground: uniform scale s, turn yaw about y, move to (x, 0, z).
// Same convention as standins.mat and engine/anim toWorld (model +z forward).
// p: [x, z, yaw, scale] in a Float64Array, so no number is boxed on the call (R0b CR-code 9).
function place(p, out) {
  const x = p[0], z = p[1], yaw = p[2], s = p[3];
  const c = Math.cos(yaw) * s, n = Math.sin(yaw) * s;
  out[0] = c; out[1] = 0; out[2] = -n; out[3] = 0;
  out[4] = 0; out[5] = s; out[6] = 0; out[7] = 0;
  out[8] = n; out[9] = 0; out[10] = c; out[11] = 0;
  out[12] = x; out[13] = p.length > 4 ? p[4] : 0; out[14] = z; out[15] = 1;
  return out;
}

// ---------- stand-in world (SoA, the field names of engine/sim world) ----------
// kind: name in KINDS. team 0 Emberhold, 1 Veilwood. Moves by its own velocity (vx, vz tiles/s).
// Attackers (o.attack = seconds between attacks) face their target (the nearest enemy, `tgt`), start an
// attack (atkSeq + 1) and land it after o.atkPoint seconds: the world logs { type: 'attack' } and
// { type: 'hit' } with the tick. Units turn at TURN_RATE toward their velocity or their target, so a
// turn-around takes a quarter second instead of one tick (R0b CR-motion 1); the view draws yaw
// interpolated from pyaw. o.home: [x, z] the point a mover bounces around (default the spawn point).
export const TURN_RATE = (720 * Math.PI) / 180; // rad/s, the stand-in world's turn rate (the match draws the sim's yaw, rate-limited by YAW_RATE)
const TAU = Math.PI * 2;
export const wrapAngle = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);
export function createStandinWorld(cap = 1024) {
  const f = {
    x: new Float32Array(cap), z: new Float32Array(cap), px: new Float32Array(cap), pz: new Float32Array(cap),
    yaw: new Float32Array(cap), pyaw: new Float32Array(cap), vx: new Float32Array(cap), vz: new Float32Array(cap),
    hp: new Float32Array(cap), hpMax: new Float32Array(cap), team: new Uint8Array(cap), alive: new Uint8Array(cap),
    kind: new Array(cap).fill(null), home: new Float32Array(cap * 2), range: new Float32Array(cap),
    gen: new Uint32Array(cap), anim: new Array(cap).fill(null), model: new Array(cap).fill(null), rig: new Uint8Array(cap), light: new Uint8Array(cap),
    atkEvery: new Float32Array(cap), atkPoint: new Float32Array(cap), atkT: new Float32Array(cap), atkSeq: new Uint32Array(cap),
    atkHit: new Uint8Array(cap), tgt: new Int32Array(cap).fill(-1), dvx: new Float32Array(cap), dvz: new Float32Array(cap),
  };
  let count = 0, tick = 0, gen = 0, settled = true;
  const LOG = 1024;
  const log = new Array(LOG).fill(null).map(() => ({ tick: -1, type: '', id: -1 }));
  let logHead = 0, logN = 0;
  const note = (type, id) => { const e = log[logHead]; e.tick = tick; e.type = type; e.id = id; logHead = (logHead + 1) % LOG; if (logN < LOG) logN++; };
  function nearestEnemy(i) {
    let best = -1, bd = 1e9;
    for (let k = 0; k < count; k++) {
      if (!f.alive[k] || f.team[k] === f.team[i]) continue;
      const dx = f.x[k] - f.x[i], dz = f.z[k] - f.z[i], d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  }
  // Yaw the unit wants: toward its target while attacking, else along its velocity.
  function wantYaw(i) {
    const t = f.tgt[i];
    if (f.atkEvery[i] > 0 && t >= 0 && f.alive[t]) return Math.atan2(f.x[t] - f.x[i], f.z[t] - f.z[i]);
    if (f.vx[i] || f.vz[i]) return Math.atan2(f.vx[i], f.vz[i]);
    return f.yaw[i];
  }
  const w = {
    f, cap,
    get count() { return count; },
    get tick() { return tick; },
    spawn(kind, team, x, z, o = {}) {
      let i = 0;
      while (i < count && f.alive[i]) i++;
      if (i >= cap) return -1;
      if (i === count) count++;
      f.alive[i] = 1; f.kind[i] = kind; f.team[i] = team; f.gen[i] = ++gen;
      f.x[i] = f.px[i] = x; f.z[i] = f.pz[i] = z;
      f.vx[i] = f.dvx[i] = o.vx || 0; f.vz[i] = f.dvz[i] = o.vz || 0;
      // Movers spawn facing their velocity, others the team's default (R0b CR-motion 1).
      f.yaw[i] = f.pyaw[i] = o.yaw ?? (f.vx[i] || f.vz[i] ? Math.atan2(f.vx[i], f.vz[i]) : team === 0 ? -Math.PI / 4 : (3 * Math.PI) / 4);
      f.hpMax[i] = o.hpMax || 100; f.hp[i] = o.hp ?? f.hpMax[i];
      f.home[i * 2] = o.home ? o.home[0] : x; f.home[i * 2 + 1] = o.home ? o.home[1] : z; f.range[i] = o.range || 0;
      f.anim[i] = o.anim || null; f.model[i] = o.model || null; f.rig[i] = o.rig === false ? 0 : 1; f.light[i] = o.light === false ? 0 : 1;
      f.atkEvery[i] = o.attack || 0; f.atkPoint[i] = o.atkPoint ?? 0.35 * (o.attack || 0); f.atkSeq[i] = 0; f.atkHit[i] = 1;
      f.atkT[i] = o.attackPhase != null ? o.attackPhase : 0;
      f.tgt[i] = -1;
      if (f.atkEvery[i] > 0) settled = false;
      return i;
    },
    // Attackers take their nearest enemy as target and face it (call after the spawns; step calls it
    // too). No pop: yaw and pyaw are both set.
    settle() {
      for (let i = 0; i < count; i++) {
        if (!f.alive[i] || !(f.atkEvery[i] > 0)) continue;
        f.tgt[i] = nearestEnemy(i);
        f.yaw[i] = f.pyaw[i] = wantYaw(i);
      }
      settled = true;
    },
    kill(i) { if (i >= 0 && i < count) f.alive[i] = 0; },
    clear() { f.alive.fill(0); f.tgt.fill(-1); count = 0; settled = true; },
    // One sim tick: move, bounce inside `range` of home (stand-in for lane walking), turn at TURN_RATE,
    // attack on a timer.
    step(dt) {
      if (!settled) w.settle();
      tick++;
      const maxTurn = TURN_RATE * dt;
      for (let i = 0; i < count; i++) {
        if (!f.alive[i]) continue;
        f.px[i] = f.x[i]; f.pz[i] = f.z[i]; f.pyaw[i] = f.yaw[i];
        if (f.atkEvery[i] > 0) {
          if (f.tgt[i] < 0 || !f.alive[f.tgt[i]]) f.tgt[i] = nearestEnemy(i);
          f.atkT[i] += dt;
          if (f.atkT[i] >= f.atkEvery[i]) { f.atkT[i] -= f.atkEvery[i]; f.atkSeq[i]++; f.atkHit[i] = 0; note('attack', i); }
          if (!f.atkHit[i] && f.atkT[i] >= f.atkPoint[i] - 1e-6) { f.atkHit[i] = 1; note('hit', i); }
        }
        if (f.dvx[i] || f.dvz[i]) {
          // The velocity turns toward the wanted one at TURN_RATE with its speed kept, so a turn-around
          // is a tight run-around arc (radius speed / TURN_RATE, about 0.4 tiles) and the body faces
          // where it runs, never a backward step (R0b CR-motion 1).
          const sp = Math.sqrt(f.dvx[i] * f.dvx[i] + f.dvz[i] * f.dvz[i]), h = Math.atan2(f.vx[i], f.vz[i]);
          const dh = wrapAngle(Math.atan2(f.dvx[i], f.dvz[i]) - h), nh = h + (dh > maxTurn ? maxTurn : dh < -maxTurn ? -maxTurn : dh);
          f.vx[i] = Math.sin(nh) * sp; f.vz[i] = Math.cos(nh) * sp;
          f.x[i] += f.vx[i] * dt; f.z[i] += f.vz[i] * dt;
          const r = f.range[i];
          if (r > 0) {
            const dx = f.x[i] - f.home[i * 2], dz = f.z[i] - f.home[i * 2 + 1];
            // turn back only when heading away from home, so a unit outside its range walks back in
            if (dx * dx + dz * dz > r * r && dx * f.dvx[i] + dz * f.dvz[i] > 0) {
              // Aim back at the centre. Simply reversing a heading after
              // a curved turn adds lateral drift on each successive lap.
              const k = sp / Math.hypot(dx, dz);
              f.dvx[i] = -dx * k;
              f.dvz[i] = -dz * k;
            }
          }
        }
        const d = wrapAngle(wantYaw(i) - f.yaw[i]);
        f.yaw[i] = wrapAngle(f.yaw[i] + (d > maxTurn ? maxTurn : d < -maxTurn ? -maxTurn : d));
      }
    },
    each(fn) { for (let i = 0; i < count; i++) if (f.alive[i]) fn(i); },
    // World log since a tick (attack starts and hits), oldest first.
    log(since = 0) {
      const out = [];
      for (let k = 0; k < logN; k++) { const e = log[(logHead - logN + k + LOG) % LOG]; if (e.tick >= since) out.push({ tick: e.tick, type: e.type, id: e.id }); }
      return out;
    },
  };
  return w;
}

// Kinds: static stand-in mesh, display height (tiles), pose table per team, light, bar width, vision.
// Display heights follow ARCHITECTURE 0.2, lowered so the stand-ins land at 12 to 15 px (creeps) and
// 20 to 24 px (heroes) with their poses (R0a CR-style 15, R0b CR-style 16: HERO_H per hero). Every lane
// unit carries a small faction light, so it stays apart from the ground at night (LOCKED "Light",
// R0a CR-style 13); a spawn with light: false has none (the perf scene).
const FACTION_LIGHT = { y: 0.9, color: null, radius: 1.6, intensity: 0.8, steps: 3 };
export const KINDS = {
  creep: { mesh: 'creep', height: 1.2, anim: ['barkling', 'barkling'], bar: 10, vision: 6, light: FACTION_LIGHT },
  caster: { mesh: 'caster', height: 1.2, anim: ['sparkslinger', 'sparkslinger'], bar: 10, vision: 6, light: FACTION_LIGHT },
  siege: { mesh: 'siege', height: 1.8, anim: ['bellows-ram', 'bellows-ram'], bar: 14, vision: 6, light: { y: 1.4, color: '#ffb347', radius: 2.2, intensity: 0.8, steps: 3 } },
  hero: { mesh: 'hero', height: 1.65, anim: ['brannoc', 'gorrum'], bar: 16, vision: 9, light: { y: 1.6, color: null, radius: 3, intensity: 1, steps: 4 } },
  // Match kinds (GI, R1): camp monsters and the river guardian, the boss, buildings, summons.
  monster: { mesh: 'siege', height: 1.6, anim: null, bar: 14, vision: 0, light: null },
  boss: { mesh: 'siege', height: 2.2, anim: null, bar: 28, vision: 0, light: { y: 1.6, color: '#ff6a1f', radius: 4, intensity: 1, steps: 4 } },
  structure: { mesh: 'siege', height: 3, anim: null, bar: 24, vision: 0, light: null, static: true },
  summon: { mesh: 'creep', height: 0.8, anim: null, bar: 0, vision: 0, light: null },
};
// Display height per hero pose table (tiles): the poses differ (Wren's halo, Mirrow's wings), so each
// hero is sized to land at 22 to 24 px (LOCKED scale table) at the default zoom.
export const HERO_H = { brannoc: 1.75, sela: 1.6, oriel: 1.6, mirrow: 1.6, gorrum: 1.6, wren: 1.45 };
// Static stand-in heights (model units) for the instanced path, so both paths share display heights.
const STATIC_H = { creep: 1.17, caster: 1.15, siege: 1.85, hero: 2.11, monster: 1.85, boss: 1.85, structure: 1.85, summon: 1.17 };
const TEAM_LIGHT = [hex('#ff8a2a'), hex('#5ff2e0')];
// Object ids (8 bits): statics use 1 to 139 (scenes.js), units UNIT_ID0 and up (R0b CR-style 3).
export const UNIT_ID0 = 140;
const UNIT_IDS = 256 - UNIT_ID0;

// Stand-in looks per pose-table unit and team (palette colors).
const LOOKS = {
  barkling: [
    { body: '#c8703f', limb: '#5a2e22', head: '#c8703f', accent: '#9c4a2f', glow: '#ffb347', weapon: '#5d605c' },
    { body: '#6a4a30', limb: '#3a2a20', head: '#979779', accent: '#4f8a48', glow: '#5ff2e0', weapon: '#3a2a20' },
  ],
  sparkslinger: [
    { body: '#9c4a2f', limb: '#5a2e22', head: '#e8a15a', accent: '#7a1f24', glow: '#ffb347' },
    { body: '#6a4a9a', limb: '#3c2a5a', head: '#bdb6a8', accent: '#4f8a48', glow: '#5ff2e0' },
  ],
  'bellows-ram': [{ body: '#c8703f', limb: '#5a2e22', head: '#9c4a2f', accent: '#48464c', glow: '#ff6a1f' }],
  brannoc: [{ body: '#9c4a2f', limb: '#5a2e22', leg: '#3a2a20', head: '#c8703f', accent: '#5d605c', glow: '#ff6a1f' }],
  sela: [{ body: '#7a1f24', limb: '#352f41', head: '#e8a15a', accent: '#c8703f', glow: '#ffd27a' }],
  oriel: [{ body: '#bdb6a8', limb: '#5d605c', head: '#e8a15a', accent: '#9c4a2f', glow: '#ffd27a' }],
  mirrow: [{ body: '#3c2a5a', limb: '#352f41', head: '#6a4a9a', accent: '#3d818c', glow: '#5ff2e0' }],
  gorrum: [{ body: '#6a4a30', limb: '#3a2a20', head: '#979779', accent: '#4f8a48', glow: '#5ff2e0' }],
  wren: [{ body: '#6a4a9a', limb: '#3c2a5a', head: '#bdb6a8', accent: '#b07aff', glow: '#c8fff4' }],
};
const lookFor = (id, team) => { const l = LOOKS[id] || LOOKS.barkling; return l[Math.min(team, l.length - 1)]; };

// Loose parts: a spring per joint and a chain per two-joint strip (scarves, tails).
// The springs are a zero-mean layer on top of the keyed pose: they swing on forward acceleration and
// turn rate only (no steady lean from speed) and never move a joint more than SPRING_CAP from its key
// (R0b CR-motion 3). Springs, chains and the head turn change the pose only on the animator's pose-step
// frames and hold in between, so loose parts step at poseHz like the rest of the body (R0b CR-motion 4).
const SPRING_JOINTS = /^(wing|antenna|robe|coat|moss|apron|hat|mane|quills|halo|lantern|slingCord|smoke|tail$)/;
const CHAINS = [['scarf1', 'scarf2'], ['tail1', 'tail2']];
const SEC_K = 160, SEC_D = 20; // settles in about 0.4 s (critic bar: 0.5 s)
const SPRING_CAP = (4.5 * Math.PI) / 180;
const SPRING_TURN = 0.004, SPRING_ACC = 0.0015, SPRING_KICK = 0.4; // rad/s once per attack start: about a 2 deg swing
const LOOK_MAX = (4.5 * Math.PI) / 180; // head yaw left after the body faces the target (keys within 5 deg)
const PLAY_LOCO = { fade: 0.12, loop: true }, PLAY_IDLE = { fade: 0.15, loop: true }, PLAY_START = { fade: 0, loop: true };
const PLAY_BACK = { fade: 0.08, loop: true }; // attack or cast left for locomotion (R1 CR-motion 2)
const PLAY_DEATH = { fade: 0.08, loop: false }, PLAY_ONCE = { fade: 0.06, loop: false }, PLAY_STUN = { fade: 0.08, loop: true };
// Locomotion hysteresis (R1 CR-motion 11): start moving above LOCO_ON, stop below LOCO_OFF after LOCO_HOLD.
const LOCO_ON = 0.6, LOCO_OFF = 0.3, LOCO_HOLD = 0.15;
const LEAVE_SPEED = 0.5; // attack or cast clip left when the unit travels faster (tiles/s)
const CHARGE_SPEED = 3; // a unit with a 'charge' clip uses it above this speed (Thornback)
// Drawn turn rate cap (R1 CR-motion 15): the sim's face() and blinks can turn a unit in one tick; the
// view turns the drawn body at most this fast, so no frame turns more than the sim's turn rate.
const YAW_RATE = (715 * Math.PI) / 180;
const HURT_GAP = 0.4; // seconds between two hurt flinches
// R5 P5E: units that are not heroes flinch when their hp drops by at least this much (creeps, camps, boss).
const HURT_HP = 0.5, HURT_W_HERO = 0.6, HURT_W_UNIT = 0.8;
const PLAY_RECALL = { fade: 0.1, loop: true };
// R5 P5E teamfight read: a unit with CROWD_N or more units (itself included) within CROWD_R tiles is in a
// crowd; in a crowd the bars of units that are not the player's hero or its target draw at CROWD_ALPHA and
// their team rims go back to the ink outline, so the player and the target stand out.
export const CROWD_N = 6, CROWD_R = 2.2, CROWD_ALPHA = 0.5;
const WARP_EPS = 1e-3;
// Hero name labels (playtest "make it easier to see who the heroes are"): the first word of the hero's
// name in capitals over its bar (worldui.js lays them out). Priority where plates overlap: the player's
// own hero, its target, enemy heroes, then allies.
const LABEL_NAME = {}, RIVAL_NAME = {};
for (const id in HEROES) {
  LABEL_NAME[id] = HEROES[id].name.split(' ')[0].toUpperCase();
  RIVAL_NAME[id] = '!' + LABEL_NAME[id];
}
const PRIO_SELF = 100, PRIO_TARGET = 50, PRIO_ENEMY = 20, PRIO_ALLY = 10;
const CAST_NAMES = ['castQ', 'castW', 'castE', 'castR'];
const G_TERRAIN = 0, G_PROPS = 1, G_WATER = 2, G_UNITS = 3, G_STRUCT = 4, G_N = 5;
const EV_N = 32; // per-unit event ring (tick, name pairs) for animOf
const clampAbs = (v, m) => (v > m ? m : v < -m ? -m : v);

export function createSceneView(renderer, opts = {}) {
  const meshes = new Map(); // name -> meshId
  const dl = createDrawList();
  const particles = createParticles({ seed: opts.seed ?? 7 });
  let statics = [], waters = [], staticLights = [], torchCopies = [], emitters = [], visionStatic = [], sceneNumbers = null;
  let world = null, tables = null, models = null, team = 0, cull = null;
  const lightsOut = [], discs = [], bars = [], decals = [], picks = [];
  // Instance batches per static unit mesh, in parallel arrays (no Map iterators per frame).
  const instIndex = new Map(), instIds = [], instB = [];
  let emitAcc = [];
  const stats = { units: 0, lights: 0, particles: 0, statics: 0, rigs: 0, animMs: 0 };
  const torch = { on: true, flare: 0, scale: 1 };

  // make: mesh data or a function that builds it (called once per name).
  function mesh(name, make) {
    if (!meshes.has(name)) meshes.set(name, upload(typeof make === 'function' ? make() : make || BUILDERS[name]()));
    return meshes.get(name);
  }
  // Upload and keep the triangle count per mesh id (the per-group report).
  function upload(data) {
    const id = renderer.uploadMesh(data);
    const n = data.indices ? data.indices.length / 3 : data.positions ? data.positions.length / 9 : 0;
    if (id >= triOf.length) { const t = new Float64Array(Math.max(id + 1, triOf.length * 2)); t.set(triOf); triOf = t; const m = new Uint32Array(t.length * G_N); m.set(seenAt); seenAt = m; }
    triOf[id] = n;
    return id;
  }
  // Per-group draws (distinct meshes) and triangles of the last frame: terrain, props, water, units, structures.
  let triOf = new Float64Array(256), seenAt = new Uint32Array(256 * G_N), frameNo = 0;
  const groupStats = { terrain: { draws: 0, tris: 0 }, props: { draws: 0, tris: 0 }, water: { draws: 0, tris: 0 }, units: { draws: 0, tris: 0 }, structures: { draws: 0, tris: 0 } };
  const groupList = [groupStats.terrain, groupStats.props, groupStats.water, groupStats.units, groupStats.structures];
  function count(g, id, n = 1) {
    const gs = groupList[g];
    gs.tris += (triOf[id] || 0) * n;
    const k = id * G_N + g;
    if (seenAt[k] !== frameNo) { seenAt[k] = frameNo; gs.draws++; }
  }
  const drawFlags = { units: true, terrain: true, props: true, crowd: true, labels: true, colorblind: false }; // crowd: the R5 teamfight dimming (off for checks); labels: hero names; colorblind: label colors
  // Static mesh for a kind and team, built on first use (names cached, no string per frame).
  const kindNames = {};
  function kindMesh(kind, team) {
    const names = kindNames[kind] || (kindNames[kind] = [KINDS[kind].mesh + '0', KINDS[kind].mesh + '1']);
    const name = names[team];
    if (!meshes.has(name)) meshes.set(name, upload(BUILDERS[KINDS[kind].mesh](team)));
    return meshes.get(name);
  }
  function batch(meshId) {
    let b = instIndex.get(meshId);
    if (!b) { b = { data: new Float32Array(INSTANCE_FLOATS * 64), count: 0 }; instIndex.set(meshId, b); instIds.push(meshId); instB.push(b); }
    if ((b.count + 1) * INSTANCE_FLOATS > b.data.length) { const d = new Float32Array(b.data.length * 2); d.set(b.data); b.data = d; }
    return b;
  }

  // ---------- animated units ----------
  const slots = []; // per world index
  const animLog = new Array(512).fill(null).map(() => ({ tick: -1, id: -1, name: '', clip: '', t: 0 }));
  let animHead = 0, animN = 0, worldTick = 0;
  const P3 = new Float32Array(3), W2 = new Float32Array(2), A3 = new Float32Array(3), B3 = new Float32Array(3), T3 = new Float32Array(3), F3 = new Float32Array(3);
  const rigMeshes = new Map(); // anim id + team (stand-in) or 'm:' + recipe id -> { id, scale, height }
  const staticMeshes = new Map(); // recipe id + stage -> { id, scale, height, built }
  const lodMap = new Map(); // full unit mesh id -> its LOD mesh id (R5 P5E, renderer.setUnitLod)
  const UNIT_LOD = 1, LOD_QUALITIES = ['low'];

  function animIdFor(i) {
    const f = world.f, k = KINDS[f.kind[i]];
    if (!tables || !k || (f.rig && !f.rig[i])) return null;
    const id = (f.anim && f.anim[i]) || (k.anim && k.anim[f.team[i]]);
    return id && tables[id] ? id : null;
  }
  function makeSlot(i, id) {
    const f = world.f, def = tables[id], team = f.team[i];
    const rig = createRig(def);
    const anim = createAnimator(rig, def.clips);
    const c = def.clips;
    // The unit's recipe model (G2a, G2b) bound to its rig, else a box stand-in in its look.
    const model = f.model ? f.model[i] : null, rec = model && models ? models.recipes[model] : null;
    // Units made on Low use the recipe's coarser level (models.lod()). R5 P5E: a full mesh (made on Medium or
    // High) gets its LOD mesh too, mapped for the renderer (setUnitLod, Low only), so a quality drop
    // mid-match draws the coarse meshes at once.
    const lod = rec && models.lod ? models.lod() : 0, lodOn = !!(rec && models.lod) && lod === 0;
    const key = rec ? 'm:' + model + '@' + lod : id + team;
    let mm = rigMeshes.get(key);
    if (!mm) {
      if (rec) {
        const b = models.build(rec, { rig: def, lod });
        const dh = (models.displayHeight && models.displayHeight(model)) || b.displayHeight;
        mm = { id: upload(b.mesh), scale: dh / (b.displayHeight / b.displayScale), height: dh };
        if (lodOn && renderer.setUnitLod) {
          lodMap.set(mm.id, upload(models.build(rec, { rig: def, lod: UNIT_LOD }).mesh));
          renderer.setUnitLod({ meshes: lodMap, qualities: LOD_QUALITIES });
        }
      } else {
        const height = f.kind[i] === 'hero' && HERO_H[id] ? HERO_H[id] : KINDS[f.kind[i]].height;
        mm = { id: upload(rigStandin(rig, lookFor(id, team))), scale: height / def.height, height };
      }
      rigMeshes.set(key, mm);
    }
    const s = {
      i, gen: f.gen ? f.gen[i] : 0, id, def, rig, anim, meshId: mm.id, height: mm.height,
      loco: c.run ? 'run' : c.walk ? 'walk' : null, idle: c.idle ? 'idle' : null, attack: c.attack ? 'attack' : c.attackA ? 'attackA' : null,
      scale: mm.scale, place: { x: f.x[i], z: f.z[i], yaw: f.yaw[i], scale: 1 },
      mode: '', seq: f.atkSeq ? f.atkSeq[i] : 0, target: -1, t: 0, vx: 0, vz: 0, yaw0: f.yaw[i], phase: (i * 0.618) % 1,
      springs: [], chains: [], ev: new Array(EV_N * 2).fill(0), evHead: 0, evN: 0, head: def.index.head ?? -1, xf: new Float32Array(16),
      sec: null, hold: null, atkOpts: null, upd: null, lag: 0, stopT: 0, debt: 0,
      attack2: c.attackB ? 'attackB' : null, alt: 0, hitDone: false, atkClip: null, atkHit: null,
      cseq: f.castSeq ? f.castSeq[i] : 0, bseq: f.blinkSeq ? f.blinkSeq[i] : 0, hseq: f.hurtSeq ? f.hurtSeq[i] : 0, hurtAt: -9,
      castClip: null, castEv: null, castDone: false, castMoves: false, land: null, castOpts: { fade: 0.06, loop: false, warpEventTo: { event: 'cast', at: 0.3 } },
      moving: false, slowT: 0, dyaw: NaN, death: c.death ? 'death' : null, stunned: c.stunned ? 'stunned' : null,
      hurt: c.hurt && c.hurt.length > 0 ? 'hurt' : null, victory: c.victory ? 'victory' : null, charge: c.charge ? 'charge' : null,
      hp: f.hp ? f.hp[i] : 0, hero: f.kind[i] === 'hero', recall: c.recall ? 'recall' : null, flinches: 0,
    };
    s.place.scale = s.scale;
    s.upd = { place: s.place };
    const hitOf = (clip) => (clip ? (clip.events.some((e) => e.name === 'hit') ? 'hit' : clip.events.some((e) => e.name === 'release') ? 'release' : null) : null);
    s.hitName = hitOf(s.attack && c[s.attack]);
    s.hitName2 = hitOf(s.attack2 && c[s.attack2]);
    // play() options for the two attacks, made once (the warp time is set per attack)
    s.atkOpts = { fade: 0.06, loop: false, warpEventTo: s.hitName ? { event: s.hitName, at: 0.4 } : undefined };
    s.atkOpts2 = { fade: 0.06, loop: false, warpEventTo: s.hitName2 ? { event: s.hitName2, at: 0.4 } : undefined };
    const sec = [];
    rig.names.forEach((n, j) => {
      if (!SPRING_JOINTS.test(n)) return;
      const side = /L$/.test(n) ? 1 : /R$/.test(n) ? -1 : 0;
      s.springs.push({ j, sp: spring(SEC_K, SEC_D), side, wing: /^wing/.test(n), name: n, ang: 0 });
      sec.push(j);
    });
    for (const [a, b] of CHAINS) {
      const ja = def.index[a], jb = def.index[b];
      if (ja == null || jb == null) continue;
      const seg = Math.hypot(rig.tip[ja * 3], rig.tip[ja * 3 + 1], rig.tip[ja * 3 + 2]) * s.scale || 0.1;
      s.chains.push({ ja, jb, chain: createChain(3, seg, { stiffness: 0.25 }), last: null, warm: false });
      sec.push(ja, jb);
    }
    if (s.head >= 0) sec.push(s.head);
    s.sec = Int16Array.from(sec);
    s.hold = new Float32Array(rig.count * 4);
    if (s.idle) anim.play(s.idle, PLAY_START);
    return s;
  }
  function note(s, name, clip, t) {
    const e = animLog[animHead]; e.tick = worldTick; e.id = s.i; e.name = name; e.clip = clip; e.t = t;
    animHead = (animHead + 1) % animLog.length; if (animN < animLog.length) animN++;
    s.ev[s.evHead * 2] = e.tick; s.ev[s.evHead * 2 + 1] = name;
    s.evHead = (s.evHead + 1) % EV_N; if (s.evN < EV_N) s.evN++;
  }
  function targetOf(i) {
    const f = world.f;
    if (f.tgt) return f.tgt[i];
    let best = -1, bd = 1e9;
    for (let k = 0; k < world.count; k++) {
      if (!f.alive[k] || f.team[k] === f.team[i]) continue;
      const d = (f.x[k] - f.x[i]) ** 2 + (f.z[k] - f.z[i]) ** 2;
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  }

  // Loose parts on a pose-step frame: springs, chains, head turn; then keep the result in s.hold.
  function poseLoose(s) {
    const x = DP[0], z = DP[1], yaw = DP[2], c = Math.cos(yaw), sn = Math.sin(yaw);
    const f = world.f, rig = s.rig, q = rig.local;
    for (let k = 0; k < s.springs.length; k++) {
      const sp = s.springs[k];
      // swing about the joint's local x (pitch); wings about z, mirrored left and right
      const h = sp.ang / 2, sh = Math.sin(h), ch = Math.cos(h), o = sp.j * 4;
      const bx = sp.wing ? 0 : sh, bz = sp.wing ? sh * (sp.side || 1) : 0;
      const qx = q[o], qy = q[o + 1], qz = q[o + 2], qw = q[o + 3];
      q[o] = qw * bx + qx * ch + qy * bz; q[o + 1] = qy * ch - qx * bz + qz * bx;
      q[o + 2] = qw * bz + qz * ch - qy * bx; q[o + 3] = qw * ch - qx * bx - qz * bz;
    }
    const look = s.mode === 'attack' && s.target >= 0 && s.head >= 0 && f.alive[s.target];
    if (s.chains.length || look) rig.fk();
    for (let n = 0; n < s.chains.length; n++) {
      const chn = s.chains[n], p = chn.last;
      if (!p) continue;
      for (let k = 0; k < 2; k++) {
        const j = k === 0 ? chn.ja : chn.jb;
        // wanted direction (world -> model: inverse yaw), current tip direction (model)
        const dx = p[(k + 1) * 3] - p[k * 3], dy = p[(k + 1) * 3 + 1] - p[k * 3 + 1], dz = p[(k + 1) * 3 + 2] - p[k * 3 + 2];
        T3[0] = c * dx - sn * dz; T3[1] = dy; T3[2] = sn * dx + c * dz;
        rig.tipPos(j, B3); rig.jointPos(j, A3);
        B3[0] -= A3[0]; B3[1] -= A3[1]; B3[2] -= A3[2];
        turnJoint(rig, j, B3, T3, SPRING_CAP); // at most 4.5 deg off the key, like the springs
        rig.fk();
      }
    }
    if (look) {
      // The body already faces the target (the world turns it); the head takes only the yaw that is
      // left, at most LOOK_MAX, and keeps its keyed pitch and roll (R0b CR-motion 2).
      const d = clampAbs(wrapAngle(Math.atan2(f.x[s.target] - x, f.z[s.target] - z) - yaw), LOOK_MAX);
      if (d > 1e-3 || d < -1e-3) {
        const m = rig.world, o = s.head * 12;
        F3[0] = m[o + 2]; F3[1] = m[o + 6]; F3[2] = m[o + 10];
        const cd = Math.cos(d), sd = Math.sin(d);
        T3[0] = cd * F3[0] + sd * F3[2]; T3[1] = F3[1]; T3[2] = -sd * F3[0] + cd * F3[2];
        turnJoint(rig, s.head, F3, T3, LOOK_MAX);
      }
    }
    const sec = s.sec, hold = s.hold;
    for (let k = 0; k < sec.length; k++) { const o = sec[k] * 4; hold[o] = q[o]; hold[o + 1] = q[o + 1]; hold[o + 2] = q[o + 2]; hold[o + 3] = q[o + 3]; }
  }

  // Clip for a cast: heroes 'cast' + Q W E R (or its '_in' part); units the 'cast_<name>' clip whose
  // name is in the ability id (Cairnback cast_slam, Cindermaw cast_quake and cast_spit). null: none.
  function castClipFor(s, slot, ab) {
    const c = s.def.clips;
    if (slot >= 0 && slot < 4) {
      const n = CAST_NAMES[slot];
      if (c[n]) return n;
      if (c[n + '_in']) return n + '_in';
    }
    if (ab) for (const k in c) if (k.startsWith('cast_') && ab.indexOf(k.slice(5)) >= 0) return k;
    return null;
  }
  // Back to locomotion from an attack or a cast in a short crossfade.
  function leaveTo(s, a) {
    s.mode = ''; s.lag = 0;
    if (s.loco) { a.play(s.loco, PLAY_BACK); s.moving = true; s.slowT = 0; }
  }

  // Drive one unit's animator from the world state; writes bone rows and returns the row (-1 when full).
  // alpha: how far the drawn frame is from the last tick to the current one.
  function driveUnit(s) {
    const f = world.f, i = s.i, a = s.anim, rig = s.rig;
    const x = DP[0], z = DP[1], yaw = DP[2], dt = drawDt, alpha = drawAlpha;
    const vx = (f.x[i] - f.px[i]) / CONFIG.dt, vz = (f.z[i] - f.pz[i]) / CONFIG.dt, speed = Math.sqrt(vx * vx + vz * vz);
    const seq = f.atkSeq ? f.atkSeq[i] : 0;
    let udt = dt;
    // moving or still, with hysteresis (R1 CR-motion 11)
    if (speed > LOCO_ON) { s.moving = true; s.slowT = 0; }
    else if (speed < LOCO_OFF) { s.slowT += dt; if (s.slowT >= LOCO_HOLD) s.moving = false; }
    else s.slowT = 0;
    if (f.dying && f.dying[i]) {
      // killed: the death clip once, then its last pose (R1 CR-motion 1)
      if (s.mode !== 'death') { s.mode = 'death'; s.lag = 0; if (s.death) a.play(s.death, PLAY_DEATH); }
    } else {
      const cseq = f.castSeq ? f.castSeq[i] : 0;
      if (cseq !== s.cseq) {
        s.cseq = cseq;
        const clip = castClipFor(s, f.castSlot[i], f.castAb[i]);
        if (clip) {
          // A cast started in the sim: the ability's clip, warped so its cast (or release) event lands
          // on the sim's cast tick, caught up to the drawn time like attacks.
          const cl = s.def.clips[clip];
          s.mode = 'cast'; s.castClip = clip; s.castDone = false; s.target = -1;
          s.castEv = cl.events.some((e) => e.name === 'cast') ? 'cast' : cl.events.some((e) => e.name === 'release') ? 'release' : cl.events.some((e) => e.name === 'hit') ? 'hit' : null;
          s.castMoves = cl.events.some((e) => /dash|leap|blink/i.test(e.name));
          const cp = f.castPoint ? f.castPoint[i] : 0;
          const w = s.castOpts.warpEventTo;
          if (s.castEv && cp > WARP_EPS) { w.event = s.castEv; w.at = cp - WARP_EPS; s.castOpts.warpEventTo = w; } else s.castOpts.warpEventTo = undefined;
          a.play(clip, s.castOpts);
          s.castOpts.warpEventTo = w;
          const t = (f.castT ? f.castT[i] : dt) - (1 - alpha) * CONFIG.dt;
          udt = t > 0 ? t : 0; s.lag = t > 0 ? 0 : -t;
        }
      }
      const bseq = f.blinkSeq ? f.blinkSeq[i] : 0;
      if (bseq !== s.bseq) {
        s.bseq = bseq;
        // a blink lands: the cast's landing clip (Mirrow castE_land)
        const land = s.castClip && s.def.clips[s.castClip + '_land'] ? s.castClip + '_land' : null;
        // (played after this frame's update, so the cast clip's own release still fires first)
        if (land && s.mode === 'cast') s.land = land;
      }
      if (seq !== s.seq && s.attack) {
        // An attack started in the sim: warp the clip so its hit (or release) lands on the sim's land
        // tick, and catch the clip up to the drawn time: the units are drawn (1 - alpha) ticks behind
        // the sim, so the clip is too (R0b CR-motion 13). attackA and attackB take turns.
        s.seq = seq; s.mode = 'attack'; s.target = targetOf(i); s.hitDone = false;
        s.alt ^= 1;
        const two = s.attack2 && s.alt === 0;
        const opts = two ? s.atkOpts2 : s.atkOpts;
        s.atkClip = two ? s.attack2 : s.attack; s.atkHit = two ? s.hitName2 : s.hitName;
        // (WARP_EPS: the event then fires on the frame of the land tick, not one frame after it by float)
        if (opts.warpEventTo) opts.warpEventTo.at = (f.atkPoint ? f.atkPoint[i] : 0.4) - WARP_EPS;
        a.play(s.atkClip, opts);
        // springs swing once per attack start (R1 CR-motion 12)
        for (let k = 0; k < s.springs.length; k++) s.springs[k].sp.kick(SPRING_KICK);
        // t < 0: the drawn frame is still before the sim's attack start, so the clip waits (lag).
        const t = (f.atkT ? f.atkT[i] : dt) - (1 - alpha) * CONFIG.dt;
        udt = t > 0 ? t : 0; s.lag = t > 0 ? 0 : -t;
      } else if (s.lag > 0) {
        const take = s.lag < dt ? s.lag : dt;
        s.lag -= take; udt = dt - take;
      }
      // a channelled cast: the _in clip, then _loop while the sim channels, then _out
      if (s.mode === 'cast' && a.done && /_in$/.test(s.castClip) && f.chan && f.chan[i]) {
        const base = s.castClip.slice(0, -3);
        if (s.def.clips[base + '_loop']) { s.mode = 'chan'; s.castClip = base + '_loop'; a.play(s.castClip, PLAY_STUN); }
      }
      if (s.mode === 'chan' && !(f.chan && f.chan[i])) {
        const out = s.castClip.replace(/_loop$/, '_out');
        if (s.def.clips[out]) { s.mode = 'cast'; s.castClip = out; s.castDone = true; a.play(out, PLAY_ONCE); } else s.mode = '';
      }
      if ((s.mode === 'attack' || s.mode === 'cast') && a.done) s.mode = '';
      // Leave an attack when the unit travels after its hit or a cancelled windup, and a cast after its
      // event unless the cast itself moves the unit (dash, leap, blink): no clip skates (R1 CR-motion 2).
      // (cancelled: the sim's windup ended before its land point)
      const cancelled = f.wind && !f.wind[i] && f.atkT[i] <= f.atkPoint[i];
      // (a unit carried faster than CHARGE_SPEED, as by Thornback's charge, is never drawn attacking)
      if (s.mode === 'attack' && ((speed > LEAVE_SPEED && (s.hitDone || cancelled) && s.lag <= 0) || speed > CHARGE_SPEED)) leaveTo(s, a);
      else if (s.mode === 'cast' && speed > LEAVE_SPEED && s.castDone && !s.castMoves) leaveTo(s, a);
      // stunned: the stunned loop while the sim holds the stun
      if (f.stun && f.stun[i] && s.stunned && s.mode !== 'cast') { if (s.mode !== 'stun') { s.mode = 'stun'; a.play(s.stunned, PLAY_STUN); } }
      else if (s.mode === 'stun') s.mode = '';
      // hurt: an additive flinch on hero damage
      const hseq = f.hurtSeq ? f.hurtSeq[i] : 0;
      if (hseq !== s.hseq) { s.hseq = hseq; if (s.hurt && s.t - s.hurtAt >= HURT_GAP) { s.hurtAt = s.t; s.flinches++; a.layer(s.hurt, HURT_W_HERO); } }
      // R5 P5E: creeps, camps and the boss flinch on an hp drop (the mirror counts hurtSeq for heroes only)
      if (f.hp) {
        const hp = f.hp[i];
        if ((!s.hero || !f.hurtSeq) && hp < s.hp - HURT_HP && s.hurt && s.t - s.hurtAt >= HURT_GAP) { s.hurtAt = s.t; s.flinches++; a.layer(s.hurt, s.hero ? HURT_W_HERO : HURT_W_UNIT); }
        s.hp = hp;
      }
      // R5 P5E recall: the recall loop while the rules' recall channel runs (recallEvent), over any other clip
      if (recalling[i] && s.recall) {
        if (s.mode !== 'recall') { s.mode = 'recall'; s.lag = 0; a.play(s.recall, PLAY_RECALL); }
      } else if (s.mode === 'recall') { s.mode = ''; }
      if (s.mode === '') {
        if (s.moving && s.loco) {
          const lc = s.charge && speed > CHARGE_SPEED ? s.charge : s.loco;
          if (a.current !== lc) a.play(lc, PLAY_LOCO);
          a.setGroundSpeed(speed);
        } else {
          const ic = s.victory && f.win && f.win[i] ? s.victory : s.idle;
          if (ic && a.current !== ic) a.play(ic, PLAY_IDLE);
        }
      }
    }
    s.place.x = x; s.place.z = z; s.place.yaw = yaw;
    // Secondary joints back to rest (identity) first: a clip that does not key one leaves it alone, and
    // the spring would then add onto last step's spring (sparkslinger slingCord went 12 deg off).
    { const sec = s.sec, q = s.rig.local; for (let k = 0; k < sec.length; k++) { const o = sec[k] * 4; q[o] = 0; q[o + 1] = 0; q[o + 2] = 0; q[o + 3] = 1; } }
    // Hit-stop (P3B): the pose holds for the stop time (view only; the sim runs on), and the clip then
    // runs up to half again as fast until the lost time is paid back, so its hits stay on the sim ticks.
    const st = hitFeel.takeStopMs(i) / 1000;
    if (st > s.stopT) s.stopT = st;
    if (s.stopT > 0 && udt > 0) { const take = s.stopT < udt ? s.stopT : udt; s.stopT -= take; s.debt += take; udt -= take; stopNow++; }
    else if (s.debt > 0 && udt > 0) { const pay = s.debt < udt * 0.5 ? s.debt : udt * 0.5; s.debt -= pay; udt += pay; }
    a.update(udt, s.upd);
    const evs = a.events();
    for (let k = 0; k < evs.length; k++) {
      const ev = evs[k];
      if (s.mode === 'attack' && ev.name === s.atkHit && ev.clip === s.atkClip) s.hitDone = true;
      if (s.mode === 'cast' && ev.name === s.castEv && ev.clip === s.castClip) s.castDone = true;
      note(s, ev.name, ev.clip, ev.t); if (animHook) animHook(s.i, ev, x, z);
    }
    if (s.land) { a.play(s.land, PLAY_ONCE); s.castClip = s.land; s.castDone = true; s.castMoves = true; s.land = null; }
    s.t += dt;
    // Spring and chain physics run every frame; their pose is taken on step frames only.
    const ax = dt > 0 ? (vx - s.vx) / dt : 0, az = dt > 0 ? (vz - s.vz) / dt : 0;
    const turn = dt > 0 ? wrapAngle(yaw - s.yaw0) / dt : 0;
    s.vx = vx; s.vz = vz; s.yaw0 = yaw;
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    const fwdAcc = ax * sn + az * c;
    for (let k = 0; k < s.springs.length; k++) {
      const sp = s.springs[k];
      // small gains (R1 CR-motion 12): a 720 deg/s turn leans a wing about 3 deg, and the per-tick
      // speed steps do not keep the springs swinging
      sp.sp.target = clampAbs(sp.wing ? SPRING_TURN * turn * (sp.side || 1) : -SPRING_ACC * fwdAcc - SPRING_TURN * turn * sp.side, SPRING_CAP);
      sp.ang = clampAbs(sp.sp.update(dt), SPRING_CAP);
    }
    for (let n = 0; n < s.chains.length; n++) {
      const chn = s.chains[n];
      rig.jointPos(chn.ja, P3);
      toWorld(s.place, P3[0], P3[2], W2);
      A3[0] = W2[0]; A3[1] = P3[1] * s.scale; A3[2] = W2[1];
      // Rest: the keyed direction of the chain's first bone (model -> world by yaw), so the chain is a
      // zero-mean layer on the clip and only lags behind it (R0b CR-motion 3).
      rig.tipPos(chn.ja, B3);
      { const mx = B3[0] - P3[0], my = B3[1] - P3[1], mz = B3[2] - P3[2], l = Math.sqrt(mx * mx + my * my + mz * mz) || 1;
        B3[0] = (c * mx + sn * mz) / l; B3[1] = my / l; B3[2] = (-sn * mx + c * mz) / l; }
      if (!chn.warm) {
        // Start at the hanging rest for the unit's own motion: one second of the chain with the anchor
        // moving at the unit's velocity, so it does not swing in after spawn (R0b CR-motion 12).
        for (let k = 60; k >= 1; k--) {
          T3[0] = A3[0] - (vx * k) / 60; T3[1] = A3[1]; T3[2] = A3[2] - (vz * k) / 60;
          chn.chain.update(1 / 60, T3, B3);
        }
        chn.warm = true;
      }
      // A frame with no time (a redraw) keeps the last chain, so the same state draws the same picture.
      if (dt > 0 || !chn.last) chn.last = chn.chain.update(dt, A3, B3);
    }
    if (a.stepped) poseLoose(s);
    else {
      const sec = s.sec, hold = s.hold, q = rig.local;
      for (let k = 0; k < sec.length; k++) { const o = sec[k] * 4; q[o] = hold[o]; q[o + 1] = hold[o + 1]; q[o + 2] = hold[o + 2]; q[o + 3] = hold[o + 3]; }
    }
    const skin = rig.solve();
    const row = renderer.boneRow();
    if (row >= 0) renderer.writeBones(row, skin);
    return row;
  }

  const xf = new Float32Array(16);
  const unitLights = []; // reused light objects for unit lights
  const barPool = [], contactPool = [];
  const discPool = [];
  const pickPool = [];
  const DP = new Float64Array(5); // drawn x, z, yaw, scale, ground y of the unit being drawn
  let groundAt = null; // (x, z) -> ground height (the map has raised bases); none: 0
  const unitOpts = { id: 0, outline: 'unit', tint: null, flash: 0, emissive: 0, team: null, hero: false };
  let drawAlpha = 1, drawDt = 0, units = 0, ul = 0, rigs = 0;

  const structOpts = { id: 0, flash: 0 };
  // ---------- hit feel (P3B) ----------
  const hitFeel = createHitFeel();
  let drawnAt = new Uint32Array(0), topAt = new Float32Array(0), flashNow = 0, stopNow = 0, fedFrame = -1, autoNumbers = true;
  // R5 P5E: recall channel per world index (recallEvent), crowd flag per world index (draw)
  let recalling = new Uint8Array(0), crowd = new Uint8Array(0), targetIdx = -1, rivalIdx = -1, crowdN = 0, dimmed = 0;
  // Mark units in a crowd: CROWD_N or more units within CROWD_R tiles (buildings, the dying and the culled
  // are not counted). O(n^2) over the drawn units, no allocation.
  function markCrowds() {
    const f = world.f, n = world.count, R2 = CROWD_R * CROWD_R;
    crowdN = 0;
    if (crowd.length < n) crowd = new Uint8Array(world.cap || n);
    for (let i = 0; i < n; i++) {
      crowd[i] = 0;
      if (!f.alive[i] || (f.dying && f.dying[i]) || KINDS[f.kind[i]].static) continue;
      if (cull && (f.x[i] < cull[0] - 4 || f.x[i] > cull[2] + 4 || f.z[i] < cull[1] - 4 || f.z[i] > cull[3] + 6)) continue;
      let c = 1;
      for (let k = 0; k < n && c < CROWD_N; k++) {
        if (k === i || !f.alive[k] || (f.dying && f.dying[k]) || KINDS[f.kind[k]].static) continue;
        const dx = f.x[k] - f.x[i], dz = f.z[k] - f.z[i];
        if (dx * dx + dz * dz <= R2) c++;
      }
      if (c >= CROWD_N) { crowd[i] = 1; crowdN++; }
    }
  }
  const numList = [];
  function sizeHits() {
    const n = world ? world.cap || (world.f && world.f.x ? world.f.x.length : 0) : 0;
    if (n > drawnAt.length) { drawnAt = new Uint32Array(n); topAt = new Float32Array(n * 3); }
    if (n > recalling.length) { const r = new Uint8Array(n); r.set(recalling); recalling = r; crowd = new Uint8Array(n); }
    hitFeel.resize(n);
  }
  const feedCtx = {
    numbers: true, self: -1,
    // on screen: drawn in the last frame (a corpse: its old slot was)
    onScreen: (i) => drawnAt[i] === frameNo || (world.f.from && world.f.from[i] >= 0 && drawnAt[world.f.from[i]] === frameNo),
    gen: (i) => (world.f.gen ? world.f.gen[i] : 0),
  };
  const posOf = (i, gen, out) => {
    if (i < 0 || i >= drawnAt.length || drawnAt[i] !== frameNo || (world.f.gen && world.f.gen[i] !== gen)) return false;
    const o = i * 3; out[0] = topAt[o]; out[1] = topAt[o + 1]; out[2] = topAt[o + 2];
    return true;
  };
  function feed(events, numbersOn) {
    if (!world) return;
    sizeHits();
    // numbersOn: a boolean or { damageNumbers } (the settings object P3A passes)
    feedCtx.numbers = numbersOn && typeof numbersOn === 'object' ? numbersOn.damageNumbers !== false && numbersOn.numbers !== false : numbersOn !== false;
    feedCtx.self = selfIdx;
    if (!feedCtx.numbers && hitFeel.stats.numbers) hitFeel.dropNumbers();
    hitFeel.feed(events, feedCtx);
    fedFrame = frameNo;
  }
  const sLights = [];
  function staticFor(model, stage) {
    const key = model + '@' + stage;
    let e = staticMeshes.get(key);
    if (!e) {
      const rec = models.recipes[model];
      const b = models.build(rec, { stage: stage === 100 ? null : stage });
      const dh = (models.displayHeight && models.displayHeight(model)) || b.displayHeight;
      e = { id: upload(b.mesh), scale: dh / (b.displayHeight / b.displayScale), height: dh, built: b };
      staticMeshes.set(key, e);
    }
    return e;
  }
  // Recipe lights of a building at its stage, model -> world by the drawn place (DP).
  function structLights(rec, sm, hp, hpMax) {
    const list = models.structureLights(rec, sm.built, { stage: models.stageFor(hp, hpMax), t: worldTick / 30, nightness: nightness }, sLights);
    const c = Math.cos(DP[2]), sn = Math.sin(DP[2]), sc = DP[3];
    for (let k = 0; k < list.length && lightsOut.length < 256; k++) {
      const l = list[k], n = ul++;
      const L = unitLights[n] || (unitLights[n] = { x: 0, y: 0, z: 0, color: null, radius: 0, intensity: 0, steps: 4 });
      const mx = l.at[0] * sc, mz = l.at[2] * sc;
      L.x = DP[0] + c * mx + sn * mz; L.z = DP[1] - sn * mx + c * mz; L.y = DP[4] + l.at[1] * sc;
      L.radius = l.radius; L.intensity = l.intensity; L.steps = l.steps; L.color = colorOf(l.color);
      lightsOut.push(L);
    }
  }
  const colorCache = new Map();
  function colorOf(c) {
    if (typeof c !== 'string') return c;
    let v = colorCache.get(c);
    if (!v) { v = hex(c); colorCache.set(c, v); }
    return v;
  }
  let nightness = 0;

  function drawUnit(i) {
    const f = world.f, kind = f.kind[i], k = KINDS[kind];
    const alpha = drawAlpha;
    const x = f.px[i] + (f.x[i] - f.px[i]) * alpha, z = f.pz[i] + (f.z[i] - f.pz[i]) * alpha;
    // yaw interpolated on the short way round (the world turns at a set rate; R0b CR-motion 1)
    const yaw = f.pyaw[i] + wrapAngle(f.yaw[i] - f.pyaw[i]) * alpha;
    const gy = groundAt ? groundAt(x, z) : 0;
    DP[0] = x; DP[1] = z; DP[2] = yaw; DP[4] = gy;
    unitOpts.id = UNIT_ID0 + (i % UNIT_IDS);
    // R4 P4A: viewer-relative team and the hero flag, for team rims and the hidden-hero outline (neutrals: none).
    unitOpts.team = i === selfIdx ? 'self' : f.team[i] > 1 ? null : f.team[i] === team ? 'ally' : 'enemy';
    unitOpts.hero = f.kind[i] === 'hero';
    // R5 P5E: in a teamfight crowd only the player's hero and its target keep the team rim (and a full bar)
    const dim = crowd[i] === 1 && i !== selfIdx && i !== targetIdx;
    if (dim) { unitOpts.team = null; dimmed++; }
    // hit flash (P3B): white for 3 frames after a hit, on units the team sees
    const fl = hitFeel.flash(i);
    unitOpts.flash = fl;
    if (fl > 0) flashNow++;
    // animated or static
    let s = slots[i];
    // a corpse (mirror f.from): its animator moves over from the unit's old slot
    if (!s && f.from && f.from[i] >= 0) {
      const o = slots[f.from[i]];
      if (o && o.gen === f.gen[i]) { slots[i] = s = o; slots[f.from[i]] = null; s.i = i; }
    }
    const id = animIdFor(i);
    if (id && (!s || s.id !== id || (f.gen && s.gen !== f.gen[i]))) s = slots[i] = makeSlot(i, id);
    if (!id && s) s = slots[i] = null;
    let drawn = false;
    if (s) {
      // drawn turn at most YAW_RATE (a one-tick face() turns over a few frames)
      if (s.dyaw !== s.dyaw) s.dyaw = yaw;
      else if (drawDt > 0) { const d = wrapAngle(yaw - s.dyaw), m = YAW_RATE * drawDt; s.dyaw = wrapAngle(s.dyaw + (d > m ? m : d < -m ? -m : d)); }
      DP[2] = s.dyaw;
      const row = driveUnit(s);
      if (row >= 0) {
        DP[3] = s.scale; place(DP, s.xf);
        dl.skinned(s.meshId, row, s.xf, unitOpts);
        count(G_UNITS, s.meshId);
        rigs++; drawn = true;
      }
    }
    let topY = s ? s.height : k.height;
    if (!drawn && k.static && models && f.model && f.model[i] && models.recipes[f.model[i]]) {
      // A building (G2c): its recipe at the damage stage, with its lights (structureLights).
      const sm = staticFor(f.model[i], models.stageFor ? models.stageFor(f.hp[i], f.hpMax[i]) : 100);
      DP[3] = sm.scale; place(DP, xf);
      structOpts.id = unitOpts.id; structOpts.flash = fl * 0.5; // buildings flash half as bright
      dl.mesh(sm.id, xf, structOpts);
      count(G_STRUCT, sm.id);
      topY = sm.height;
      if (models.structureLights) structLights(models.recipes[f.model[i]], sm, f.hp[i], f.hpMax[i]);
      drawn = true;
    }
    if (!drawn) {
      DP[3] = k.height / STATIC_H[kind]; place(DP, xf);
      const b = batch(kindMesh(kind, f.team[i]));
      writeInstance(b.data, b.count++, xf, unitOpts, -1);
      count(G_UNITS, kindMesh(kind, f.team[i]));
    }
    // Ground contact is independent of the long cast shadow. Only the units
    // submitted for drawing can leave a mark, at the same interpolated feet.
    if (!k.static && !(f.dying && f.dying[i])) {
      const j = decals.length;
      const shade = contactPool[j] || (contactPool[j] = {
        shape: 'contact', color: colorOf('#10132b'), alpha: 0.68, x: 0, y: 0, z: 0, r: 0,
      });
      shade.x = x; shade.y = gy; shade.z = z;
      shade.r = k.height * 0.33;
      decals.push(shade);
    }
    const kl = (models && models.lightOf && f.model && f.model[i] && models.lightOf(f.model[i])) || k.light;
    if (kl && (!f.light || f.light[i]) && lightsOut.length < 256) {
      const n = ul++;
      const L = unitLights[n] || (unitLights[n] = { x: 0, y: 0, z: 0, color: null, radius: 0, intensity: 0, steps: 4 });
      L.y = gy + kl.y; L.radius = kl.radius; L.intensity = kl.intensity; L.steps = kl.steps;
      L.x = x; L.z = z; L.color = kl.colorRgb || TEAM_LIGHT[f.team[i]];
      lightsOut.push(L);
    }
    // where hit numbers sit: the top of the bar (P3B)
    if (drawnAt.length > i) { drawnAt[i] = frameNo; const o = i * 3; topAt[o] = x; topAt[o + 1] = gy + topY + 0.25; topAt[o + 2] = z; }
    if (k.bar && !(f.dying && f.dying[i]) && !(f.model && NO_BAR[f.model[i]])) {
      const B = barPool[bars.length] || (barPool[bars.length] = { x: 0, y: 0, z: 0, hp: 1, team: 'ally', w: 10, alpha: 1, name: null, nameColor: null, prio: 0, self: false });
      // viewer-relative (the bars of a Veilwood player's allies were red before)
      B.x = x; B.y = gy + topY + 0.25; B.z = z; B.hp = f.hp[i] / f.hpMax[i]; B.team = f.team[i] === team ? 'ally' : 'enemy'; B.w = k.bar;
      B.lastHit = !!f.lastHit?.[i];
      B.alpha = dim ? CROWD_ALPHA : 1;
      B.name = null; B.self = false;
      if (drawFlags.labels && kind === 'hero') {
        const pal = drawFlags.colorblind ? LABEL_COLORS.colorblind : LABEL_COLORS.normal;
        const names = i === rivalIdx ? RIVAL_NAME : LABEL_NAME;
        B.name = names[f.model ? f.model[i] : ''] || names[f.anim ? f.anim[i] : ''] || null;
        B.nameColor = i === selfIdx ? pal.self : f.team[i] === team ? pal.ally : pal.enemy;
        B.prio = i === selfIdx ? PRIO_SELF : i === targetIdx || i === rivalIdx ? PRIO_TARGET : f.team[i] === team ? PRIO_ALLY : PRIO_ENEMY;
        B.self = i === selfIdx;
      }
      // The player's own hero: the self color and 4 px wider than the allied hero bars (CR-game R2 5).
      if (i === selfIdx) { B.team = 'self'; B.w = k.bar + 4; }
      bars.push(B);
    }
    units++;
  }
  for (const k of Object.values(KINDS)) if (k.light && k.light.color) k.light.colorRgb = hex(k.light.color);

  const lightCopy = (l) => ({ ...l, color: typeof l.color === 'string' ? hex(l.color) : l.color });

  const NO_EXTRA = {};
  // The fountain and the shop are never attacked: no bar over them (the fountain's healing pool is game/view/fountain.js).
  const NO_BAR = { 'fountain-emberhold': 1, 'fountain-veilwood': 1, 'shop-emberhold': 1, 'shop-veilwood': 1 };
  // extra.more (game/view/fountain.js heal cue): numbers drawn after the hit numbers; joined into one fixed
  // array that grows only when a longer list comes, so a frame allocates nothing.
  const joined = [];
  const BLANK_NUM = { x: 0.5, y: 0.5, z: 0.5, text: '', color: '#ffffff', dx: 0, dy: 0, scale: 1 };
  let selfIdx = -1; // world index of the player's hero this frame (extra.self), -1 for none
  let animHook = null; // (i, { name, clip, t, data }, x, z): clip events for fx and sound (GI)
  const fx = { particles: [particles], decals, bars, numbers: null };
  const view = {
    meshes, particles, stats, groups: groupStats,
    // Leave groups out of the frame (debug drawUnits, drawTerrain, drawProps; R1 CR-perf 12).
    setDraw(o) { if ('units' in o) drawFlags.units = !!o.units; if ('terrain' in o) drawFlags.terrain = !!o.terrain; if ('props' in o) drawFlags.props = !!o.props; if ('crowd' in o) drawFlags.crowd = !!o.crowd; if ('labels' in o) drawFlags.labels = !!o.labels; if ('colorblind' in o) drawFlags.colorblind = !!o.colorblind; },
    get world() { return world; },
    get lights() { return lightsOut; },
    get torches() { return torch; },
    // Numbers on screen: hit numbers plus the scene's own (P3B).
    get numbers() { return hitFeel.stats.numbers + (sceneNumbers ? sceneNumbers.length : 0); },
    // Hit feel (P3B). feedEvents(events, numbers = true): this frame's hits, once a frame before draw().
    // events: the mirror's drainHits() batch (or an array, see hitfeel.js); numbers: the
    // settings.damageNumbers value, as a boolean or { damageNumbers } (false: flash and hit-stop only). Without a call in a frame, draw()
    // drains a world that has drainHits() itself, with setDamageNumbers()'s value (default true).
    feedEvents(events, numbers = true) { feed(events, numbers); },
    setDamageNumbers(on) { autoNumbers = !!on; },
    setReducedMotion(on) { hitFeel.setReducedMotion(on); },
    get hitFeel() { return hitFeel.stats; },
    // Checks: flash of view unit i this frame, its hit-stop left and anim time owed (seconds), and the
    // live hit numbers as plain records.
    flashOf(i) { return hitFeel.flash(i); },
    stopOf(i) { const s = slots[i]; return s ? { stop: s.stopT, debt: s.debt } : null; },
    hitNumbers() { const out = []; for (let k = 0; k < hitFeel.stats.numbers; k++) { const n = hitFeel.numbers[k]; out.push({ x: n.x, y: n.y, z: n.z, text: n.text, color: n.color, dx: n.dx, dy: n.dy, scale: n.scale, idx: n.idx, prio: n.prio }); } return out; },
    mesh,
    // Pose tables (mergeTables(...).units) for animated units; null keeps every unit static.
    setAnimTables(units) { tables = units || null; slots.length = 0; },
    get animTables() { return tables; },
    // scene: { statics:[{ mesh, make?, xform, opts }], waters, lights, emitters:[{ spec, rate, at, dir, torch }], vision:[{x,z,r}], numbers }
    // Lights with `torch: true` (lamps, braziers, the Watch lantern) burn only while the mood has
    // torchesOn (BIBLE 9.1), with a short flare when they light (R0a CR-style 4).
    load(scene) {
      statics = []; waters = [];
      // A static with `torch: emissive` glows with the torches (its mesh is built without glow).
      // s.bounds: [x0, z0, x1, z1] ground rect for culling (map chunks and props); none: always drawn.
      // s.group: 'terrain' or 'props' (draw flags and the per-group report); none: 'props'
      for (const s of scene.statics || []) statics.push({ id: mesh(s.mesh, s.make), xform: s.xform || null, opts: { ...(s.opts || {}) }, torch: !!s.torch, emissive: s.torch || 0, b: s.bounds || null, g: s.group === 'terrain' ? G_TERRAIN : G_PROPS });
      for (const s of scene.waters || []) waters.push({ id: mesh(s.mesh, s.make), xform: s.xform || null, opts: s.opts || {} });
      staticLights = (scene.lights || []).map(lightCopy);
      torchCopies = staticLights.map((l) => (l.torch ? { ...l } : null));
      emitters = scene.emitters || [];
      emitAcc = emitters.map(() => 0);
      visionStatic = scene.vision || [];
      sceneNumbers = scene.numbers || null;
      stats.statics = statics.length;
      slots.length = 0;
    },
    setWorld(w) { world = w; slots.length = 0; recalling.fill(0); hitFeel.clear(); sizeHits(); },
    // R5 P5E recall clip. recallEvent(type, simId): the rules' recallStart, recallCancel and recalled bus events
    // (any hero, not only the player); the unit plays its recall loop from recallStart until recalled or
    // recallCancel. simId: the sim id (the mirror's f.simId), or a view index when the world has no simId.
    recallEvent(type, simId) {
      if (!world) return -1;
      sizeHits();
      const f = world.f;
      let i = -1;
      if (f.simId) { for (let k = 0; k < world.count; k++) if (f.simId[k] === simId) { i = k; break; } } else i = simId;
      if (i < 0 || i >= recalling.length) return -1;
      recalling[i] = type === 'recallStart' ? 1 : 0;
      return i;
    },
    // Crowd flag of world unit i in the last frame (R5 P5E checks).
    crowdOf(i) { return crowd[i] === 1; },
    // Drawn height of world unit i in tiles before the character scale (its display height; heroes with the
    // stage scale), or 0 with no animated slot.
    heightOf(i) { const s = slots[i]; return s ? s.height : 0; },
    // Recipe models (GI, R1): { recipes: { id: recipe }, build(recipe, opts) (engine/mesh buildRecipe),
    // displayHeight(id), lightOf(id) -> unit light | null, structureLights, stageFor }. null: stand-ins.
    setModels(m) { models = m || null; slots.length = 0; },
    // The player's team: its units give the fog discs.
    setTeam(t) { team = t | 0; },
    // Clip events (name, clip, t, data) of each drawn unit, as they fire.
    onAnimEvent(fn) { animHook = fn || null; },
    // More particle stores drawn with the view's own (G6 fx.stores).
    setExtraStores(list) { fx.particles = [particles, ...(list || [])]; },
    setNightness(v) { nightness = v; },
    // Ground height under units: (x, z) -> y, or null for flat ground.
    setGround(fn) { groundAt = fn || null; },
    // Mood hook: torches on or off, with a flare as they light.
    setMood(m) {
      const on = !!m.torchesOn;
      if (on && !torch.on) torch.flare = 0.6;
      torch.on = on;
    },

    // Fog discs: static vision plus every team-0 unit (the player's side). Records are pooled.
    fogDiscs() {
      discs.length = 0;
      for (const v of visionStatic) discs.push(v);
      if (world) {
        const f = world.f;
        for (let i = 0; i < world.count; i++) {
          if (!f.alive[i] || f.team[i] !== team) continue;
          const r = f.vision ? f.vision[i] : KINDS[f.kind[i]].vision;
          if (!(r > 0)) continue;
          const d = discPool[discs.length] || (discPool[discs.length] = { x: 0, z: 0, r: 0 });
          d.x = f.x[i]; d.z = f.z[i]; d.r = r;
          discs.push(d);
        }
      }
      return discs;
    },
    // Units for the input picker: { id, x, z, height, radius }, pooled.
    pickList() {
      picks.length = 0;
      if (!world) return picks;
      const f = world.f;
      for (let i = 0; i < world.count; i++) {
        if (!f.alive[i] || (f.dying && f.dying[i])) continue;
        const p = pickPool[picks.length] || (pickPool[picks.length] = { id: 0, x: 0, z: 0, height: 0, radius: 0.5 });
        p.id = i; p.x = f.x[i]; p.z = f.z[i]; p.height = slots[i] ? slots[i].height : KINDS[f.kind[i]].height;
        picks.push(p);
      }
      return picks;
    },

    // Advance particles by fx time.
    updateFx(dt) {
      for (let k = 0; k < emitters.length; k++) {
        const e = emitters[k];
        if (e.torch && !torch.on) continue;
        emitAcc[k] += e.rate * dt;
        const n = Math.floor(emitAcc[k]);
        if (n > 0) { emitAcc[k] -= n; particles.emit(e.spec, n, e.at, e.dir || null); }
      }
      particles.update(dt);
    },

    // Fill the renderer for this frame. alpha: tick interpolation; dt: frame time (animation).
    // extra: { decals, lights, numbers, more (numbers added after the hit numbers), dt, tick, self, rect, staticRect }. self: world index of the player's hero (its bar is marked).
    draw(alpha, extra = NO_EXTRA) {
      const t0 = performance.now();
      dl.clear();
      // hits of this frame, when nobody fed them (P3B)
      if (fedFrame !== frameNo && world && world.drainHits) feed(world.drainHits(), autoNumbers);
      flashNow = 0; stopNow = 0;
      frameNo++;
      for (let g = 0; g < G_N; g++) { groupList[g].draws = 0; groupList[g].tris = 0; }
      const dt = extra.dt ?? 0;
      torch.flare = Math.max(0, torch.flare - dt);
      torch.scale = torch.on ? 1 + 0.5 * torch.flare : 0;
      cull = extra.rect || null;
      // extra.staticRect (R2b GFX-perf): a coarser rect for statics (the shadow cache needs a steady set).
      const sc = extra.staticRect || cull;
      for (let k = 0; k < statics.length; k++) {
        const s = statics[k];
        if (sc && s.b && (s.b[2] < sc[0] - 3 || s.b[0] > sc[2] + 3 || s.b[3] < sc[1] - 3 || s.b[1] > sc[3] + 8)) continue;
        // torch-lit parts (lamp heads, the Watch windows) glow only while the torches burn (R0b CR-style 9)
        if (s.g === G_TERRAIN ? !drawFlags.terrain : !drawFlags.props) continue;
        if (s.torch) { if (!torch.on) continue; s.opts.emissive = s.emissive * torch.scale; }
        dl.mesh(s.id, s.xform, s.opts);
        count(s.g, s.id);
        if (s.torch) s.opts.emissive = 0;
      }
      for (let k = 0; k < waters.length; k++) { dl.water(waters[k].id, waters[k].xform, waters[k].opts); count(G_WATER, waters[k].id); }
      lightsOut.length = 0;
      for (let k = 0; k < staticLights.length; k++) {
        const l = staticLights[k], c = torchCopies[k];
        if (cull && (l.x < cull[0] - l.radius || l.x > cull[2] + l.radius || l.z < cull[1] - l.radius || l.z > cull[3] + l.radius)) continue;
        if (!c) { lightsOut.push(l); continue; }
        if (!torch.on) continue;
        c.intensity = l.intensity * torch.scale;
        lightsOut.push(c);
      }
      bars.length = 0;
      decals.length = 0; // contact shade first, aiming marks and selection rings on top
      selfIdx = extra.self ?? -1;
      rivalIdx = extra.rival ?? -1;
      units = 0; ul = 0; rigs = 0; drawAlpha = alpha; drawDt = dt;
      worldTick = extra.tick ?? (world && world.tick) ?? 0;
      // R5 P5E: the player's target (extra.target, else what the player's hero last attacked) and the crowds
      dimmed = 0;
      { const ss = selfIdx >= 0 ? slots[selfIdx] : null; targetIdx = extra.target ?? (ss && ss.target >= 0 && world && world.f.alive[ss.target] ? ss.target : -1); }
      if (world && drawFlags.units && drawFlags.crowd) markCrowds(); else { crowdN = 0; if (crowd.length) crowd.fill(0); }
      if (world && drawFlags.units) {
        for (let k = 0; k < instB.length; k++) instB[k].count = 0;
        const f = world.f;
        for (let i = 0; i < world.count; i++) {
          if (!f.alive[i]) continue;
          if (cull && (f.x[i] < cull[0] - 4 || f.x[i] > cull[2] + 4 || f.z[i] < cull[1] - 4 || f.z[i] > cull[3] + 6)) continue;
          drawUnit(i);
        }
        for (let k = 0; k < instB.length; k++) if (instB[k].count) dl.instanced(instIds[k], instB[k].data, instB[k].count);
      }
      if (extra.lights) for (let k = 0; k < extra.lights.length; k++) lightsOut.push(extra.lights[k]);
      if (extra.decals) for (let k = 0; k < extra.decals.length; k++) decals.push(extra.decals[k]);
      // hit numbers follow their units, then the scene's own numbers
      // (hitFeel.numbers has a fixed length with blank entries, so a match frame allocates nothing; the
      // list is joined with the scene's numbers only on the scene pages)
      const hn = world ? hitFeel.place(posOf) : null;
      let nums = hn && hitFeel.stats.numbers ? hn : null;
      if (sceneNumbers) {
        if (nums) { numList.length = 0; for (let k = 0; k < hitFeel.stats.numbers; k++) numList.push(hn[k]); for (let k = 0; k < sceneNumbers.length; k++) numList.push(sceneNumbers[k]); nums = numList; }
        else nums = sceneNumbers;
      }
      if (extra.more && extra.more.length) {
        const a = nums ? nums.length : 0, need = a + extra.more.length;
        while (joined.length < need) joined.push(BLANK_NUM);
        for (let k = 0; k < a; k++) joined[k] = nums[k];
        for (let k = 0; k < extra.more.length; k++) joined[a + k] = extra.more[k];
        for (let k = need; k < joined.length; k++) joined[k] = BLANK_NUM;
        nums = joined;
      }
      fx.numbers = extra.numbers || nums;
      if (world) hitFeel.endFrame(dt, world.count);
      hitFeel.stats.flashes = flashNow; hitFeel.stats.stopping = stopNow;
      renderer.submit(dl);
      renderer.addLights(lightsOut);
      renderer.drawEffects(fx);
      stats.units = units; stats.lights = lightsOut.length; stats.particles = particles.count; stats.rigs = rigs;
      stats.crowd = crowdN; stats.dimmed = dimmed; stats.target = targetIdx;
      stats.animMs = performance.now() - t0;
      return stats;
    },
    // Animation state of world unit i for checks: { unit, clip, time, rate, mode, scale, x, z, yaw (as
    // drawn), stepped, springs, chains, events: [tick, name, ...] }.
    animOf(i) {
      const s = slots[i];
      if (!s) return null;
      const a = s.anim, events = [];
      for (let k = 0; k < s.evN; k++) { const h = (s.evHead - s.evN + k + EV_N) % EV_N; events.push(s.ev[h * 2], s.ev[h * 2 + 1]); }
      return { unit: s.id, clip: a.current, time: a.time, rate: a.rate, mode: s.mode || (a.current === s.loco ? 'move' : 'idle'), scale: s.scale,
        x: s.place.x, z: s.place.z, yaw: s.place.yaw, target: s.target, stepped: a.stepped, flinches: s.flinches, recalling: recalling[i] === 1,
        springs: s.springs.map((p) => ({ joint: p.name, angle: p.ang, v: p.sp.v })), chains: s.chains.length, events };
    },
    // Animation events since a tick: [{ tick, id, name, clip, t }], oldest first.
    animEvents(since = 0) {
      const out = [];
      for (let k = 0; k < animN; k++) { const e = animLog[(animHead - animN + k + animLog.length) % animLog.length]; if (e.tick >= since) out.push({ tick: e.tick, id: e.id, name: e.name, clip: e.clip, t: e.t }); }
      return out;
    },
    clear() { statics = []; waters = []; staticLights = []; torchCopies = []; emitters = []; visionStatic = []; sceneNumbers = null; world = null; slots.length = 0; hitFeel.clear(); particles.update(1e9); },
  };
  return view;
}
