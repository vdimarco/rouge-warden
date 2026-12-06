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

// Column-major placement on the ground: uniform scale s, turn yaw about y, move to (x, 0, z).
// Same convention as standins.mat and engine/anim toWorld (model +z forward).
function place(x, z, yaw, s, out) {
  const c = Math.cos(yaw) * s, n = Math.sin(yaw) * s;
  out[0] = c; out[1] = 0; out[2] = -n; out[3] = 0;
  out[4] = 0; out[5] = s; out[6] = 0; out[7] = 0;
  out[8] = n; out[9] = 0; out[10] = c; out[11] = 0;
  out[12] = x; out[13] = 0; out[14] = z; out[15] = 1;
  return out;
}

// ---------- stand-in world (SoA, the field names of engine/sim world) ----------
// kind: name in KINDS. team 0 Emberhold, 1 Veilwood. Moves by its own velocity (vx, vz tiles/s).
// Attackers (o.attack = seconds between attacks) face their target (the nearest enemy, `tgt`), start an
// attack (atkSeq + 1) and land it after o.atkPoint seconds: the world logs { type: 'attack' } and
// { type: 'hit' } with the tick. Units turn at TURN_RATE toward their velocity or their target, so a
// turn-around takes a quarter second instead of one tick (R0b CR-motion 1); the view draws yaw
// interpolated from pyaw. o.home: [x, z] the point a mover bounces around (default the spawn point).
export const TURN_RATE = (720 * Math.PI) / 180; // rad/s until GI wires the sim's turn rate
const TAU = Math.PI * 2;
export const wrapAngle = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);
export function createStandinWorld(cap = 1024) {
  const f = {
    x: new Float32Array(cap), z: new Float32Array(cap), px: new Float32Array(cap), pz: new Float32Array(cap),
    yaw: new Float32Array(cap), pyaw: new Float32Array(cap), vx: new Float32Array(cap), vz: new Float32Array(cap),
    hp: new Float32Array(cap), hpMax: new Float32Array(cap), team: new Uint8Array(cap), alive: new Uint8Array(cap),
    kind: new Array(cap).fill(null), home: new Float32Array(cap * 2), range: new Float32Array(cap),
    gen: new Uint32Array(cap), anim: new Array(cap).fill(null), rig: new Uint8Array(cap), light: new Uint8Array(cap),
    atkEvery: new Float32Array(cap), atkPoint: new Float32Array(cap), atkT: new Float32Array(cap), atkSeq: new Uint32Array(cap),
    atkHit: new Uint8Array(cap), tgt: new Int32Array(cap).fill(-1),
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
      f.vx[i] = o.vx || 0; f.vz[i] = o.vz || 0;
      // Movers spawn facing their velocity, others the team's default (R0b CR-motion 1).
      f.yaw[i] = f.pyaw[i] = o.yaw ?? (f.vx[i] || f.vz[i] ? Math.atan2(f.vx[i], f.vz[i]) : team === 0 ? -Math.PI / 4 : (3 * Math.PI) / 4);
      f.hpMax[i] = o.hpMax || 100; f.hp[i] = o.hp ?? f.hpMax[i];
      f.home[i * 2] = o.home ? o.home[0] : x; f.home[i * 2 + 1] = o.home ? o.home[1] : z; f.range[i] = o.range || 0;
      f.anim[i] = o.anim || null; f.rig[i] = o.rig === false ? 0 : 1; f.light[i] = o.light === false ? 0 : 1;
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
        if (f.vx[i] || f.vz[i]) {
          f.x[i] += f.vx[i] * dt; f.z[i] += f.vz[i] * dt;
          const r = f.range[i];
          if (r > 0) {
            const dx = f.x[i] - f.home[i * 2], dz = f.z[i] - f.home[i * 2 + 1];
            // turn back only when moving away from home, so a unit outside its range walks back in
            if (dx * dx + dz * dz > r * r && dx * f.vx[i] + dz * f.vz[i] > 0) { f.vx[i] = -f.vx[i]; f.vz[i] = -f.vz[i]; }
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
};
// Display height per hero pose table (tiles): the poses differ (Wren's halo, Mirrow's wings), so each
// hero is sized to land at 22 to 24 px (LOCKED scale table) at the default zoom.
export const HERO_H = { brannoc: 1.75, sela: 1.6, oriel: 1.6, mirrow: 1.6, gorrum: 1.6, wren: 1.45 };
// Static stand-in heights (model units) for the instanced path, so both paths share display heights.
const STATIC_H = { creep: 1.17, caster: 1.15, siege: 1.85, hero: 2.11 };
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
const LOOK_MAX = (20 * Math.PI) / 180; // head yaw left after the body faces the target
const PLAY_LOCO = { fade: 0.12, loop: true }, PLAY_IDLE = { fade: 0.15, loop: true }, PLAY_START = { fade: 0, loop: true };
const EV_N = 32; // per-unit event ring (tick, name pairs) for animOf
const clampAbs = (v, m) => (v > m ? m : v < -m ? -m : v);

export function createSceneView(renderer, opts = {}) {
  const meshes = new Map(); // name -> meshId
  const dl = createDrawList();
  const particles = createParticles({ seed: opts.seed ?? 7 });
  let statics = [], waters = [], staticLights = [], torchCopies = [], emitters = [], visionStatic = [], sceneNumbers = null;
  let world = null, tables = null;
  const lightsOut = [], discs = [], bars = [], decals = [], picks = [];
  // Instance batches per static unit mesh, in parallel arrays (no Map iterators per frame).
  const instIndex = new Map(), instIds = [], instB = [];
  let emitAcc = [];
  const stats = { units: 0, lights: 0, particles: 0, statics: 0, rigs: 0, animMs: 0 };
  const torch = { on: true, flare: 0, scale: 1 };

  // make: mesh data or a function that builds it (called once per name).
  function mesh(name, make) {
    if (!meshes.has(name)) meshes.set(name, renderer.uploadMesh(typeof make === 'function' ? make() : make || BUILDERS[name]()));
    return meshes.get(name);
  }
  // Static mesh for a kind and team, built on first use (names cached, no string per frame).
  const kindNames = {};
  function kindMesh(kind, team) {
    const names = kindNames[kind] || (kindNames[kind] = [KINDS[kind].mesh + '0', KINDS[kind].mesh + '1']);
    const name = names[team];
    if (!meshes.has(name)) meshes.set(name, renderer.uploadMesh(BUILDERS[KINDS[kind].mesh](team)));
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
  const rigMeshes = new Map(); // anim id + team -> meshId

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
    const key = id + team;
    if (!rigMeshes.has(key)) rigMeshes.set(key, renderer.uploadMesh(rigStandin(rig, lookFor(id, team))));
    const height = f.kind[i] === 'hero' && HERO_H[id] ? HERO_H[id] : KINDS[f.kind[i]].height;
    const s = {
      i, gen: f.gen ? f.gen[i] : 0, id, def, rig, anim, meshId: rigMeshes.get(key),
      loco: c.run ? 'run' : c.walk ? 'walk' : null, idle: c.idle ? 'idle' : null, attack: c.attack ? 'attack' : c.attackA ? 'attackA' : null,
      scale: height / def.height, place: { x: f.x[i], z: f.z[i], yaw: f.yaw[i], scale: 1 },
      mode: '', seq: f.atkSeq ? f.atkSeq[i] : 0, target: -1, t: 0, vx: 0, vz: 0, yaw0: f.yaw[i], phase: (i * 0.618) % 1,
      springs: [], chains: [], ev: new Array(EV_N * 2).fill(0), evHead: 0, evN: 0, head: def.index.head ?? -1, xf: new Float32Array(16),
      sec: null, hold: null, atkOpts: null, upd: null,
    };
    s.place.scale = s.scale;
    s.upd = { place: s.place };
    const atk = s.attack && c[s.attack];
    s.hitName = atk ? (atk.events.some((e) => e.name === 'hit') ? 'hit' : atk.events.some((e) => e.name === 'release') ? 'release' : null) : null;
    // play() options for the attack, made once (the warp time is set per attack)
    s.atkOpts = { fade: 0.06, loop: false, warpEventTo: s.hitName ? { event: s.hitName, at: 0.4 } : undefined };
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
  function poseLoose(s, x, z, yaw, c, sn) {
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
        turnJoint(rig, j, B3, T3, 1.0);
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

  // Drive one unit's animator from the world state; writes bone rows and returns the row (-1 when full).
  // alpha: how far the drawn frame is from the last tick to the current one.
  function driveUnit(s, x, z, yaw, dt, alpha) {
    const f = world.f, i = s.i, a = s.anim, rig = s.rig;
    const vx = (f.x[i] - f.px[i]) / CONFIG.dt, vz = (f.z[i] - f.pz[i]) / CONFIG.dt, speed = Math.sqrt(vx * vx + vz * vz);
    const seq = f.atkSeq ? f.atkSeq[i] : 0;
    let udt = dt;
    if (seq !== s.seq && s.attack) {
      // An attack started in the sim: warp the clip so its hit (or release) lands on the sim's attack
      // point, and catch the clip up to the drawn time: the units are drawn (1 - alpha) ticks behind
      // the sim, so the clip is too (R0b CR-motion 13).
      s.seq = seq; s.mode = 'attack'; s.target = targetOf(i);
      if (s.atkOpts.warpEventTo) s.atkOpts.warpEventTo.at = f.atkPoint ? f.atkPoint[i] : 0.4;
      a.play(s.attack, s.atkOpts);
      const t = (f.atkT ? f.atkT[i] : dt) - (1 - alpha) * CONFIG.dt;
      udt = t > 0 ? t : 0;
      for (let k = 0; k < s.springs.length; k++) s.springs[k].sp.kick(1);
    }
    if (s.mode === 'attack' && a.done) s.mode = '';
    if (s.mode !== 'attack') {
      if (speed > 0.1 && s.loco) {
        if (a.current !== s.loco) a.play(s.loco, PLAY_LOCO);
        a.setGroundSpeed(speed);
      } else if (s.idle && a.current !== s.idle) a.play(s.idle, PLAY_IDLE);
    }
    s.place.x = x; s.place.z = z; s.place.yaw = yaw;
    a.update(udt, s.upd);
    const evs = a.events();
    for (let k = 0; k < evs.length; k++) note(s, evs[k].name, evs[k].clip, evs[k].t);
    s.t += dt;
    // Spring and chain physics run every frame; their pose is taken on step frames only.
    const ax = dt > 0 ? (vx - s.vx) / dt : 0, az = dt > 0 ? (vz - s.vz) / dt : 0;
    const turn = dt > 0 ? wrapAngle(yaw - s.yaw0) / dt : 0;
    s.vx = vx; s.vz = vz; s.yaw0 = yaw;
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    const fwdAcc = ax * sn + az * c;
    for (let k = 0; k < s.springs.length; k++) {
      const sp = s.springs[k];
      sp.sp.target = clampAbs(sp.wing ? 0.04 * turn * (sp.side || 1) : -0.01 * fwdAcc - 0.03 * turn * sp.side, SPRING_CAP);
      sp.ang = clampAbs(sp.sp.update(dt), SPRING_CAP);
    }
    for (let n = 0; n < s.chains.length; n++) {
      const chn = s.chains[n];
      rig.jointPos(chn.ja, P3);
      toWorld(s.place, P3[0], P3[2], W2);
      A3[0] = W2[0]; A3[1] = P3[1] * s.scale; A3[2] = W2[1];
      // rest: hang down and back from the body
      B3[0] = -sn * 0.6; B3[1] = -0.8; B3[2] = -c * 0.6;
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
    if (a.stepped) poseLoose(s, x, z, yaw, c, sn);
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
  const barPool = [];
  const discPool = [];
  const pickPool = [];
  const unitOpts = { id: 0, outline: 'unit', tint: null, flash: 0, emissive: 0 };
  let drawAlpha = 1, drawDt = 0, units = 0, ul = 0, rigs = 0;

  function drawUnit(i) {
    const f = world.f, kind = f.kind[i], k = KINDS[kind];
    const alpha = drawAlpha;
    const x = f.px[i] + (f.x[i] - f.px[i]) * alpha, z = f.pz[i] + (f.z[i] - f.pz[i]) * alpha;
    // yaw interpolated on the short way round (the world turns at a set rate; R0b CR-motion 1)
    const yaw = f.pyaw[i] + wrapAngle(f.yaw[i] - f.pyaw[i]) * alpha;
    unitOpts.id = UNIT_ID0 + (i % UNIT_IDS);
    // animated or static
    let s = slots[i];
    const id = animIdFor(i);
    if (id && (!s || s.id !== id || (f.gen && s.gen !== f.gen[i]))) s = slots[i] = makeSlot(i, id);
    if (!id && s) s = slots[i] = null;
    let drawn = false;
    if (s) {
      const row = driveUnit(s, x, z, yaw, drawDt, alpha);
      if (row >= 0) {
        place(x, z, yaw, s.scale, s.xf);
        dl.skinned(s.meshId, row, s.xf, unitOpts);
        rigs++; drawn = true;
      }
    }
    if (!drawn) {
      place(x, z, yaw, k.height / STATIC_H[kind], xf);
      const b = batch(kindMesh(kind, f.team[i]));
      writeInstance(b.data, b.count++, xf, unitOpts, -1);
    }
    if (k.light && (!f.light || f.light[i]) && lightsOut.length < 256) {
      const n = ul++;
      const L = unitLights[n] || (unitLights[n] = { x: 0, y: 0, z: 0, color: null, radius: 0, intensity: 0, steps: 4 });
      L.y = k.light.y; L.radius = k.light.radius; L.intensity = k.light.intensity; L.steps = k.light.steps;
      L.x = x; L.z = z; L.color = k.light.colorRgb || TEAM_LIGHT[f.team[i]];
      lightsOut.push(L);
    }
    if (k.bar) {
      const B = barPool[bars.length] || (barPool[bars.length] = { x: 0, y: 0, z: 0, hp: 1, team: 'ally', w: 10 });
      B.x = x; B.y = (s ? s.scale * s.def.height : k.height) + 0.25; B.z = z; B.hp = f.hp[i] / f.hpMax[i]; B.team = f.team[i] === 0 ? 'ally' : 'enemy'; B.w = k.bar;
      bars.push(B);
    }
    units++;
  }
  for (const k of Object.values(KINDS)) if (k.light && k.light.color) k.light.colorRgb = hex(k.light.color);

  const lightCopy = (l) => ({ ...l, color: typeof l.color === 'string' ? hex(l.color) : l.color });

  const NO_EXTRA = {};
  const fx = { particles: [particles], decals, bars, numbers: null };
  const view = {
    meshes, particles, stats,
    get world() { return world; },
    get lights() { return lightsOut; },
    get torches() { return torch; },
    get numbers() { return sceneNumbers ? sceneNumbers.length : 0; },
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
      for (const s of scene.statics || []) statics.push({ id: mesh(s.mesh, s.make), xform: s.xform || null, opts: { ...(s.opts || {}) }, torch: !!s.torch, emissive: s.torch || 0 });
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
    setWorld(w) { world = w; slots.length = 0; },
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
          if (!f.alive[i] || f.team[i] !== 0) continue;
          const d = discPool[discs.length] || (discPool[discs.length] = { x: 0, z: 0, r: 0 });
          d.x = f.x[i]; d.z = f.z[i]; d.r = KINDS[f.kind[i]].vision;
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
        if (!f.alive[i]) continue;
        const p = pickPool[picks.length] || (pickPool[picks.length] = { id: 0, x: 0, z: 0, height: 0, radius: 0.5 });
        p.id = i; p.x = f.x[i]; p.z = f.z[i]; p.height = KINDS[f.kind[i]].height;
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
    // extra: { decals, lights, numbers, dt, tick }.
    draw(alpha, extra = NO_EXTRA) {
      const t0 = performance.now();
      dl.clear();
      const dt = extra.dt ?? 0;
      torch.flare = Math.max(0, torch.flare - dt);
      torch.scale = torch.on ? 1 + 0.5 * torch.flare : 0;
      for (let k = 0; k < statics.length; k++) {
        const s = statics[k];
        // torch-lit parts (lamp heads, the Watch windows) glow only while the torches burn (R0b CR-style 9)
        if (s.torch) { if (!torch.on) continue; s.opts.emissive = s.emissive * torch.scale; }
        dl.mesh(s.id, s.xform, s.opts);
        if (s.torch) s.opts.emissive = 0;
      }
      for (let k = 0; k < waters.length; k++) dl.water(waters[k].id, waters[k].xform, waters[k].opts);
      lightsOut.length = 0;
      for (let k = 0; k < staticLights.length; k++) {
        const l = staticLights[k], c = torchCopies[k];
        if (!c) { lightsOut.push(l); continue; }
        if (!torch.on) continue;
        c.intensity = l.intensity * torch.scale;
        lightsOut.push(c);
      }
      bars.length = 0;
      units = 0; ul = 0; rigs = 0; drawAlpha = alpha; drawDt = dt;
      worldTick = extra.tick ?? (world && world.tick) ?? 0;
      if (world) {
        for (let k = 0; k < instB.length; k++) instB[k].count = 0;
        const f = world.f;
        for (let i = 0; i < world.count; i++) if (f.alive[i]) drawUnit(i);
        for (let k = 0; k < instB.length; k++) if (instB[k].count) dl.instanced(instIds[k], instB[k].data, instB[k].count);
      }
      if (extra.lights) for (let k = 0; k < extra.lights.length; k++) lightsOut.push(extra.lights[k]);
      decals.length = 0;
      if (extra.decals) for (let k = 0; k < extra.decals.length; k++) decals.push(extra.decals[k]);
      fx.numbers = extra.numbers || sceneNumbers;
      renderer.submit(dl);
      renderer.addLights(lightsOut);
      renderer.drawEffects(fx);
      stats.units = units; stats.lights = lightsOut.length; stats.particles = particles.count; stats.rigs = rigs;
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
        x: s.place.x, z: s.place.z, yaw: s.place.yaw, target: s.target, stepped: a.stepped,
        springs: s.springs.map((p) => ({ joint: p.name, angle: p.ang, v: p.sp.v })), chains: s.chains.length, events };
    },
    // Animation events since a tick: [{ tick, id, name, clip, t }], oldest first.
    animEvents(since = 0) {
      const out = [];
      for (let k = 0; k < animN; k++) { const e = animLog[(animHead - animN + k + animLog.length) % animLog.length]; if (e.tick >= since) out.push({ tick: e.tick, id: e.id, name: e.name, clip: e.clip, t: e.t }); }
      return out;
    },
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
        if (f.vx[i] || f.vz[i]) {
          f.x[i] += f.vx[i] * dt; f.z[i] += f.vz[i] * dt;
          const r = f.range[i];
          if (r > 0) {
            const dx = f.x[i] - f.home[i * 2], dz = f.z[i] - f.home[i * 2 + 1];
            // turn back only when moving away from home, so a unit outside its range walks back in
            if (dx * dx + dz * dz > r * r && dx * f.vx[i] + dz * f.vz[i] > 0) { f.vx[i] = -f.vx[i]; f.vz[i] = -f.vz[i]; }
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
};
// Display height per hero pose table (tiles): the poses differ (Wren's halo, Mirrow's wings), so each
// hero is sized to land at 22 to 24 px (LOCKED scale table) at the default zoom.
export const HERO_H = { brannoc: 1.75, sela: 1.6, oriel: 1.6, mirrow: 1.6, gorrum: 1.6, wren: 1.45 };
// Static stand-in heights (model units) for the instanced path, so both paths share display heights.
const STATIC_H = { creep: 1.17, caster: 1.15, siege: 1.85, hero: 2.11 };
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
const LOOK_MAX = (20 * Math.PI) / 180; // head yaw left after the body faces the target
const PLAY_LOCO = { fade: 0.12, loop: true }, PLAY_IDLE = { fade: 0.15, loop: true }, PLAY_START = { fade: 0, loop: true };
const EV_N = 32; // per-unit event ring (tick, name pairs) for animOf
const clampAbs = (v, m) => (v > m ? m : v < -m ? -m : v);

export function createSceneView(renderer, opts = {}) {
  const meshes = new Map(); // name -> meshId
  const dl = createDrawList();
  const particles = createParticles({ seed: opts.seed ?? 7 });
  let statics = [], waters = [], staticLights = [], torchCopies = [], emitters = [], visionStatic = [], sceneNumbers = null;
  let world = null, tables = null;
  const lightsOut = [], discs = [], bars = [], decals = [], picks = [];
  // Instance batches per static unit mesh, in parallel arrays (no Map iterators per frame).
  const instIndex = new Map(), instIds = [], instB = [];
  let emitAcc = [];
  const stats = { units: 0, lights: 0, particles: 0, statics: 0, rigs: 0, animMs: 0 };
  const torch = { on: true, flare: 0, scale: 1 };

  // make: mesh data or a function that builds it (called once per name).
  function mesh(name, make) {
    if (!meshes.has(name)) meshes.set(name, renderer.uploadMesh(typeof make === 'function' ? make() : make || BUILDERS[name]()));
    return meshes.get(name);
  }
  // Static mesh for a kind and team, built on first use (names cached, no string per frame).
  const kindNames = {};
  function kindMesh(kind, team) {
    const names = kindNames[kind] || (kindNames[kind] = [KINDS[kind].mesh + '0', KINDS[kind].mesh + '1']);
    const name = names[team];
    if (!meshes.has(name)) meshes.set(name, renderer.uploadMesh(BUILDERS[KINDS[kind].mesh](team)));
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
  const rigMeshes = new Map(); // anim id + team -> meshId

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
    const key = id + team;
    if (!rigMeshes.has(key)) rigMeshes.set(key, renderer.uploadMesh(rigStandin(rig, lookFor(id, team))));
    const height = f.kind[i] === 'hero' && HERO_H[id] ? HERO_H[id] : KINDS[f.kind[i]].height;
    const s = {
      i, gen: f.gen ? f.gen[i] : 0, id, def, rig, anim, meshId: rigMeshes.get(key),
      loco: c.run ? 'run' : c.walk ? 'walk' : null, idle: c.idle ? 'idle' : null, attack: c.attack ? 'attack' : c.attackA ? 'attackA' : null,
      scale: height / def.height, place: { x: f.x[i], z: f.z[i], yaw: f.yaw[i], scale: 1 },
      mode: '', seq: f.atkSeq ? f.atkSeq[i] : 0, target: -1, t: 0, vx: 0, vz: 0, yaw0: f.yaw[i], phase: (i * 0.618) % 1,
      springs: [], chains: [], ev: new Array(EV_N * 2).fill(0), evHead: 0, evN: 0, head: def.index.head ?? -1, xf: new Float32Array(16),
      sec: null, hold: null, atkOpts: null, upd: null,
    };
    s.place.scale = s.scale;
    s.upd = { place: s.place };
    const atk = s.attack && c[s.attack];
    s.hitName = atk ? (atk.events.some((e) => e.name === 'hit') ? 'hit' : atk.events.some((e) => e.name === 'release') ? 'release' : null) : null;
    // play() options for the attack, made once (the warp time is set per attack)
    s.atkOpts = { fade: 0.06, loop: false, warpEventTo: s.hitName ? { event: s.hitName, at: 0.4 } : undefined };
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
  function poseLoose(s, x, z, yaw, c, sn) {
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
        turnJoint(rig, j, B3, T3, 1.0);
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

  // Drive one unit's animator from the world state; writes bone rows and returns the row (-1 when full).
  // alpha: how far the drawn frame is from the last tick to the current one.
  function driveUnit(s, x, z, yaw, dt, alpha) {
    const f = world.f, i = s.i, a = s.anim, rig = s.rig;
    const vx = (f.x[i] - f.px[i]) / CONFIG.dt, vz = (f.z[i] - f.pz[i]) / CONFIG.dt, speed = Math.sqrt(vx * vx + vz * vz);
    const seq = f.atkSeq ? f.atkSeq[i] : 0;
    let udt = dt;
    if (seq !== s.seq && s.attack) {
      // An attack started in the sim: warp the clip so its hit (or release) lands on the sim's attack
      // point, and catch the clip up to the drawn time: the units are drawn (1 - alpha) ticks behind
      // the sim, so the clip is too (R0b CR-motion 13).
      s.seq = seq; s.mode = 'attack'; s.target = targetOf(i);
      if (s.atkOpts.warpEventTo) s.atkOpts.warpEventTo.at = f.atkPoint ? f.atkPoint[i] : 0.4;
      a.play(s.attack, s.atkOpts);
      const t = (f.atkT ? f.atkT[i] : dt) - (1 - alpha) * CONFIG.dt;
      udt = t > 0 ? t : 0;
      for (let k = 0; k < s.springs.length; k++) s.springs[k].sp.kick(1);
    }
    if (s.mode === 'attack' && a.done) s.mode = '';
    if (s.mode !== 'attack') {
      if (speed > 0.1 && s.loco) {
        if (a.current !== s.loco) a.play(s.loco, PLAY_LOCO);
        a.setGroundSpeed(speed);
      } else if (s.idle && a.current !== s.idle) a.play(s.idle, PLAY_IDLE);
    }
    s.place.x = x; s.place.z = z; s.place.yaw = yaw;
    a.update(udt, s.upd);
    const evs = a.events();
    for (let k = 0; k < evs.length; k++) note(s, evs[k].name, evs[k].clip, evs[k].t);
    s.t += dt;
    // Spring and chain physics run every frame; their pose is taken on step frames only.
    const ax = dt > 0 ? (vx - s.vx) / dt : 0, az = dt > 0 ? (vz - s.vz) / dt : 0;
    const turn = dt > 0 ? wrapAngle(yaw - s.yaw0) / dt : 0;
    s.vx = vx; s.vz = vz; s.yaw0 = yaw;
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    const fwdAcc = ax * sn + az * c;
    for (let k = 0; k < s.springs.length; k++) {
      const sp = s.springs[k];
      sp.sp.target = clampAbs(sp.wing ? 0.04 * turn * (sp.side || 1) : -0.01 * fwdAcc - 0.03 * turn * sp.side, SPRING_CAP);
      sp.ang = clampAbs(sp.sp.update(dt), SPRING_CAP);
    }
    for (let n = 0; n < s.chains.length; n++) {
      const chn = s.chains[n];
      rig.jointPos(chn.ja, P3);
      toWorld(s.place, P3[0], P3[2], W2);
      A3[0] = W2[0]; A3[1] = P3[1] * s.scale; A3[2] = W2[1];
      // rest: hang down and back from the body
      B3[0] = -sn * 0.6; B3[1] = -0.8; B3[2] = -c * 0.6;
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
    if (a.stepped) poseLoose(s, x, z, yaw, c, sn);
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
  const barPool = [];
  const discPool = [];
  const pickPool = [];
  const unitOpts = { id: 0, outline: 'unit', tint: null, flash: 0, emissive: 0 };
  let drawAlpha = 1, drawDt = 0, units = 0, ul = 0, rigs = 0;

  function drawUnit(i) {
    const f = world.f, kind = f.kind[i], k = KINDS[kind];
    const alpha = drawAlpha;
    const x = f.px[i] + (f.x[i] - f.px[i]) * alpha, z = f.pz[i] + (f.z[i] - f.pz[i]) * alpha;
    // yaw interpolated on the short way round (the world turns at a set rate; R0b CR-motion 1)
    const yaw = f.pyaw[i] + wrapAngle(f.yaw[i] - f.pyaw[i]) * alpha;
    unitOpts.id = UNIT_ID0 + (i % UNIT_IDS);
    // animated or static
    let s = slots[i];
    const id = animIdFor(i);
    if (id && (!s || s.id !== id || (f.gen && s.gen !== f.gen[i]))) s = slots[i] = makeSlot(i, id);
    if (!id && s) s = slots[i] = null;
    let drawn = false;
    if (s) {
      const row = driveUnit(s, x, z, yaw, drawDt, alpha);
      if (row >= 0) {
        place(x, z, yaw, s.scale, s.xf);
        dl.skinned(s.meshId, row, s.xf, unitOpts);
        rigs++; drawn = true;
      }
    }
    if (!drawn) {
      place(x, z, yaw, k.height / STATIC_H[kind], xf);
      const b = batch(kindMesh(kind, f.team[i]));
      writeInstance(b.data, b.count++, xf, unitOpts, -1);
    }
    if (k.light && (!f.light || f.light[i]) && lightsOut.length < 256) {
      const n = ul++;
      const L = unitLights[n] || (unitLights[n] = { x: 0, y: 0, z: 0, color: null, radius: 0, intensity: 0, steps: 4 });
      L.y = k.light.y; L.radius = k.light.radius; L.intensity = k.light.intensity; L.steps = k.light.steps;
      L.x = x; L.z = z; L.color = k.light.colorRgb || TEAM_LIGHT[f.team[i]];
      lightsOut.push(L);
    }
    if (k.bar) {
      const B = barPool[bars.length] || (barPool[bars.length] = { x: 0, y: 0, z: 0, hp: 1, team: 'ally', w: 10 });
      B.x = x; B.y = (s ? s.scale * s.def.height : k.height) + 0.25; B.z = z; B.hp = f.hp[i] / f.hpMax[i]; B.team = f.team[i] === 0 ? 'ally' : 'enemy'; B.w = k.bar;
      bars.push(B);
    }
    units++;
  }
  for (const k of Object.values(KINDS)) if (k.light && k.light.color) k.light.colorRgb = hex(k.light.color);

  const lightCopy = (l) => ({ ...l, color: typeof l.color === 'string' ? hex(l.color) : l.color });

  const view = {
    meshes, particles, stats,
    get world() { return world; },
    get lights() { return lightsOut; },
    get torches() { return torch; },
    get numbers() { return sceneNumbers ? sceneNumbers.length : 0; },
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
      for (const s of scene.statics || []) statics.push({ id: mesh(s.mesh, s.make), xform: s.xform || null, opts: { ...(s.opts || {}) }, torch: !!s.torch, emissive: s.torch || 0 });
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
    setWorld(w) { world = w; slots.length = 0; },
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
          if (!f.alive[i] || f.team[i] !== 0) continue;
          const d = discPool[discs.length] || (discPool[discs.length] = { x: 0, z: 0, r: 0 });
          d.x = f.x[i]; d.z = f.z[i]; d.r = KINDS[f.kind[i]].vision;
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
        if (!f.alive[i]) continue;
        const p = pickPool[picks.length] || (pickPool[picks.length] = { id: 0, x: 0, z: 0, height: 0, radius: 0.5 });
        p.id = i; p.x = f.x[i]; p.z = f.z[i]; p.height = KINDS[f.kind[i]].height;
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
    // extra: { decals, lights, numbers, dt, tick }.
    draw(alpha, extra = {}) {
      const t0 = performance.now();
      dl.clear();
      for (const s of statics) dl.mesh(s.id, s.xform, s.opts);
      for (const s of waters) dl.water(s.id, s.xform, s.opts);
      lightsOut.length = 0;
      const dt = extra.dt ?? 0;
      torch.flare = Math.max(0, torch.flare - dt);
      torch.scale = torch.on ? 1 + 0.5 * torch.flare : 0;
      for (let k = 0; k < staticLights.length; k++) {
        const l = staticLights[k], c = torchCopies[k];
        if (!c) { lightsOut.push(l); continue; }
        if (!torch.on) continue;
        c.intensity = l.intensity * torch.scale;
        lightsOut.push(c);
      }
      bars.length = 0;
      units = 0; ul = 0; rigs = 0; drawAlpha = alpha; drawDt = dt;
      worldTick = extra.tick ?? (world && world.tick) ?? 0;
      if (world) {
        for (const b of inst.values()) b.count = 0;
        const f = world.f;
        for (let i = 0; i < world.count; i++) if (f.alive[i]) drawUnit(i);
        for (const [id, b] of inst) if (b.count) dl.instanced(id, b.data, b.count);
      }
      if (extra.lights) for (const l of extra.lights) lightsOut.push(l);
      decals.length = 0;
      if (extra.decals) for (const d of extra.decals) decals.push(d);
      renderer.submit(dl);
      renderer.addLights(lightsOut);
      renderer.drawEffects({ particles: [particles], decals, bars, numbers: extra.numbers || sceneNumbers });
      stats.units = units; stats.lights = lightsOut.length; stats.particles = particles.count; stats.rigs = rigs;
      stats.animMs = performance.now() - t0;
      return stats;
    },
    // Animation state of world unit i for checks: { unit, clip, time, rate, mode, events: [tick, name, ...] }.
    animOf(i) {
      const s = slots[i];
      if (!s) return null;
      const a = s.anim;
      return { unit: s.id, clip: a.current, time: a.time, rate: a.rate, mode: s.mode || (a.current === s.loco ? 'move' : 'idle'), scale: s.scale,
        springs: s.springs.map((p) => ({ joint: p.name, angle: p.sp.x, v: p.sp.v })), chains: s.chains.length, events: s.events.slice() };
    },
    // Animation events since a tick: [{ tick, id, name, clip, t }], oldest first.
    animEvents(since = 0) {
      const out = [];
      for (let k = 0; k < animN; k++) { const e = animLog[(animHead - animN + k + animLog.length) % animLog.length]; if (e.tick >= since) out.push({ tick: e.tick, id: e.id, name: e.name, clip: e.clip, t: e.t }); }
      return out;
    },
    clear() { statics = []; waters = []; staticLights = []; torchCopies = []; emitters = []; visionStatic = []; sceneNumbers = null; world = null; slots.length = 0; particles.update(1e9); },
  };
  return view;
}

