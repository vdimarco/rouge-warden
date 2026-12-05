// Animator: plays clips on a rig, blends, solves IK, runs springs and Verlet chains, fires events.
// Pure code: runs in node. It does not draw. toShapes gives ShapeRecord[] for the renderer.
//
// Frames: clip time is in seconds. A clip frame is at its own fps (RIG.md section 2).
// Rig frame: side y up, x forward (mirrored by facing at draw time). Callers that use y-down
// world coordinates flip y at the call (setVelocity, setOrigin, ik.plant).

import { clamp, lerp, ease } from './math.js';
import { newLocal, solveFK, clampLimits, applyTwoBone, toWorld, legOf } from './fk.js';
import { sampleClip, eventsBetween } from './clips.js';
import { createSpring, createChain } from './secondary.js';
import { fabrik } from './ik.js';
import { buildShapes, buildLights, buildSolid } from './shapes.js';

const MAX_DT = 0.1;
const GRAVITY = 900; // rig units/s^2, used by chains

export function createAnimator(rig, opts = {}) {
  const nb = rig.bones.length;
  const listeners = [];
  const A = {
    rig, quality: opts.quality || 'high',
    clipId: null, clip: null, t: 0, speed: 1, finished: false,
    facing: rig.view === 'side' ? 1 : 0,
    time: 0, flags: { iframes: false }, warnings: 0, flashT: 0, yaw: 0,
    stateOverride: null,
  };
  const manual = {};                       // params set by setParam
  let blend = null;                        // { t, dur, from: { local, params, ik } }
  let local = newLocal(nb);
  let world = solveFK(rig, local, []);
  let params = rig.paramDefaults();
  let clipIk = {};
  const ikOver = new Map();                // thigh id -> { x, y, z, w, plant }
  const chainTarget = new Map();           // chain id -> { x, y } (FABRIK reach)
  let origin = { x: 0, y: 0 }, vel = { x: 0, y: 0 }, lastVel = { x: 0, y: 0 }, originSet = false, lastOrigin = null;
  let accel = { x: 0, y: 0 };
  const squashParams = { x: 1, y: 1 };

  // Secondary motion state.
  const springs = [];                      // { chain, bone, sp, ch }
  const verlets = new Map();               // chain id -> { chain, ch, lowSpring }
  for (const c of rig.chains) {
    if (c.kind === 'spring') {
      for (const bi of c.targets) {
        springs.push({ chain: c, bone: bi, ch: c.ch || (rig.view === '3d' ? (c.root.startsWith('slab') || c.root === 'cap' ? 'ry' : 'rx') : 'rz'), sp: createSpring({ k: c.k ?? 200, zeta: c.zeta ?? 0.6 }) });
      }
    } else if (c.kind === 'verlet') {
      const ch = createChain({ n: c.n, stick: c.stick, iters: c.iters ?? 4, damp: c.damp ?? 0.985, gravity: c.gravity ?? 0, stiff: c.stiff ?? 0.1, inertia: c.inertia ?? 0.15, zeta: c.zeta ?? 0.5 });
      verlets.set(c.id, { chain: c, ch, low: createSpring({ k: 200, zeta: 0.6 }), primed: false });
    }
  }

  const emit = (ev) => { for (const f of listeners.slice()) f(ev); };

  function startClip(id, speed) {
    const clip = rig.clips.get(id);
    if (!clip) throw new Error('rig ' + rig.id + ' has no clip ' + id);
    A.clip = clip; A.clipId = id; A.t = 0; A.speed = speed; A.finished = false; A.startPending = true;
  }

  // Sample the current clip (and the blend) into local/params/ik.
  function sample() {
    local = newLocal(nb);
    params = { ...rig.paramDefaults(), ...manual };
    clipIk = {};
    const ikW = {};
    if (A.clip) sampleClip(A.clip, A.t, local, params, clipIk);
    for (const id of Object.keys(clipIk)) ikW[id] = 1;
    if (blend) {
      const w = ease('io', clamp(blend.t / blend.dur, 0, 1));
      for (let i = 0; i < nb; i++) {
        const a = blend.from.local[i], b = local[i];
        for (const c of ['x', 'y', 'z', 'rx', 'ry', 'rz']) b[c] = lerp(a[c], b[c], w);
      }
      for (const id of new Set([...Object.keys(blend.from.params), ...Object.keys(params)])) {
        const a = blend.from.params[id] ?? params[id] ?? 0, b = params[id] ?? a;
        params[id] = lerp(a, b, w);
      }
      for (const id of Object.keys(blend.from.ik)) {
        if (clipIk[id]) clipIk[id] = clipIk[id].map((v, c) => lerp(blend.from.ik[id][c], v, w));
        else { clipIk[id] = blend.from.ik[id]; ikW[id] = 1 - w; }
      }
      for (const id of Object.keys(clipIk)) if (!blend.from.ik[id] && ikW[id] === 1) ikW[id] = w;
    }
    return ikW;
  }

  function solveBody(dt, withSecondary) {
    const ikW = sample.last;
    A.warnings += clampLimits(rig, local);
    if (withSecondary) {
      // Springs follow the keyed angle with lag. Acceleration can push the target.
      for (const s of springs) {
        const l = local[s.bone];
        let target = l[s.ch];
        if (s.chain.drive === 'accel') {
          const ax = rig.view === 'side' ? accel.x * A.facing : accel.x;
          target += clamp(-ax * (s.chain.gain ?? 0.004), -(s.chain.range ?? 6), s.chain.range ?? 6);
        } else if (s.chain.drive === 'vel') {
          // Drag: the bone leans back in proportion to the forward speed (a stiff antenna).
          const vx = rig.view === 'side' ? vel.x * A.facing : vel.x;
          target += clamp(vx * (s.chain.gain ?? 0.1), -(s.chain.range ?? 16), s.chain.range ?? 16);
        }
        if (dt > 0) { s.sp.step(dt, target); } else s.sp.reset(target);
        l[s.ch] = s.sp.x;
      }
      clampLimits(rig, local); // spring overshoot past a limit is clamped quietly
    }
    solveFK(rig, local, world);
    // IK. Clip targets first, then caller overrides (they win).
    const targets = {};
    for (const id of Object.keys(clipIk)) targets[id] = { v: clipIk[id], w: ikW[id] ?? 1 };
    for (const [id, o] of ikOver) {
      let v;
      if (o.plant) {
        const f = rig.view === 'side' ? A.facing : 1;
        v = [(o.x - origin.x) * f, o.y - origin.y, o.z || 0];
      } else v = [o.x, o.y, o.z || 0];
      targets[id] = { v, w: o.w };
    }
    let any = false;
    for (const id of Object.keys(targets)) {
      const t = targets[id];
      applyTwoBone(rig, local, world, id, rig.view === '3d' ? t.v : [t.v[0], t.v[1]], t.w);
      any = true;
    }
    if (any) solveFK(rig, local, world);
  }

  function chains(dt) {
    const out = {};
    for (const [id, v] of verlets) {
      const c = v.chain;
      const root = rig.bones[c.rootIndex];
      const w = world[root.i];
      const d = root.dir || [0, 1, 0];
      const p = toWorld(rig, w, 0, 0, 0), q = toWorld(rig, w, d[0], d[1], d[2] || 0);
      let dx = q[0] - p[0], dy = q[1] - p[1];
      const l = Math.hypot(dx, dy);
      if (l < 1e-3) { dx = c.restDir ? c.restDir[0] : 0; dy = c.restDir ? c.restDir[1] : -1; } else { dx /= l; dy /= l; }
      const rootP = { x: p[0], y: p[1], dx, dy };
      const f = rig.view === 'side' ? A.facing : 1;
      if (!v.primed) { v.ch.reset(p[0], p[1], dx, dy); v.primed = true; }
      if (A.quality === 'low') {
        // Spring fallback: a straight antenna that leans with acceleration.
        const lean = v.low.step(dt, clamp(-accel.x * f * 0.02, -25, 25));
        const a = Math.atan2(dy, dx) + lean * Math.PI / 180 * -1;
        v.ch.pts.forEach((pt, i) => { pt.x = p[0] + Math.cos(a) * c.stick * i; pt.y = p[1] + Math.sin(a) * c.stick * i; pt.px = pt.x; pt.py = pt.y; });
      } else {
        const move = { x: vel.x * dt * f, y: vel.y * dt };
        const g = rig.view === 'top' ? 0 : -GRAVITY;
        v.ch.step(dt, rootP, move, g);
      }
      const tgt = chainTarget.get(id);
      if (tgt) fabrik(v.ch.pts, tgt.x, tgt.y, 0, { iters: 8, tol: 0.25 });
      out[id] = v.ch.pts.map((pt) => ({ x: pt.x, y: pt.y }));
    }
    return out;
  }

  let chainPts = {};
  function rebuild(dt, withSecondary) {
    sample.last = sample();
    raw = { local: local.map((l) => ({ ...l })), params: { ...params }, ik: Object.fromEntries(Object.entries(clipIk).map(([k, v]) => [k, v.slice()])) };
    solveBody(dt, withSecondary);
    chainPts = chains(dt);
  }

  // The blend source is the sampled pose before springs and IK, so lag is not counted twice.
  let raw = null;
  function snapshot() { return raw; }

  A.play = (clipId, o = {}) => {
    const { speed = 1, blend: bt = 0.1, restart = false } = o;
    if (A.clipId === clipId && !restart && !(A.finished)) { A.speed = speed; return A; }
    const had = A.clip !== null;
    const snap = had ? snapshot() : null;
    startClip(clipId, speed);
    blend = had && bt > 0 ? { t: 0, dur: bt, from: snap } : null;
    return A;
  };
  A.setParam = (id, v) => {
    const d = rig.paramDefs.get(id);
    if (!d) throw new Error('rig ' + rig.id + ' has no param ' + id);
    manual[id] = clamp(v, d.min, d.max);
  };
  A.clearParam = (id) => { delete manual[id]; };
  A.setFacing = (f) => { A.facing = f; };
  // 3d rigs only: turn about the y axis for drawing, in degrees. 0 shows the back, 180 the face.
  A.setYaw = (deg) => { A.yaw = deg; };
  A.setVelocity = (vx, vy) => { vel = { x: vx, y: vy }; originSet = false; };
  A.setOrigin = (x, y) => { origin = { x, y }; originSet = true; };
  A.setState = (s) => { A.stateOverride = s; };
  A.setQuality = (q) => { A.quality = q; };
  A.hit = (ticks = 2) => { A.flashT = ticks / 60; };
  A.on = (name, fn) => {
    if (name !== 'event') throw new Error('animator: only the event signal exists');
    listeners.push(fn);
    return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
  };

  function resolveThigh(id) {
    let i = rig.index.get(id);
    if (i === undefined) throw new Error('rig ' + rig.id + ' has no bone ' + id);
    while (i >= 0 && rig.bones[i].ik !== 'two-bone') i = rig.bones[i].pi;
    if (i < 0) throw new Error('bone ' + id + ' has no two-bone parent');
    return rig.bones[i].id;
  }
  A.ik = {
    // Foot target in the rig frame (side: x forward, y up from the feet).
    foot(boneId, x, y, z = 0, w = 1) { ikOver.set(resolveThigh(boneId), { x, y, z, w, plant: false }); },
    // Foot fixed in the world (y up). The foot stays put while the body moves.
    plant(boneId, wx, wy, z = 0, w = 1) { ikOver.set(resolveThigh(boneId), { x: wx, y: wy, z, w, plant: true }); },
    release(boneId) { ikOver.delete(resolveThigh(boneId)); },
    clear() { ikOver.clear(); chainTarget.clear(); },
    // FABRIK: pull the tip of a chain (Verlet chain id, for example 'tailChain') toward a rig-frame point.
    chain(chainId, x, y) { if (!verlets.has(chainId)) throw new Error('rig ' + rig.id + ' has no chain ' + chainId); chainTarget.set(chainId, { x, y }); },
    releaseChain(chainId) { chainTarget.delete(chainId); },
    // Reach in px of the leg (thigh + shin).
    reach(boneId) {
      const { shin, foot } = legOf(rig, resolveThigh(boneId));
      return Math.hypot(shin.pos[0], shin.pos[1], shin.pos[2]) + Math.hypot(foot.pos[0], foot.pos[1], foot.pos[2]);
    },
  };

  A.update = (dtRaw) => {
    const dt = clamp(dtRaw, 0, MAX_DT);
    A.time += dt;
    if (A.flashT > 0) A.flashT = Math.max(0, A.flashT - dt);
    // Motion.
    if (originSet) {
      if (lastOrigin && dt > 0) vel = { x: (origin.x - lastOrigin.x) / dt, y: (origin.y - lastOrigin.y) / dt };
      lastOrigin = { ...origin };
    } else {
      origin = { x: origin.x + vel.x * dt, y: origin.y + vel.y * dt };
    }
    accel = dt > 0 ? { x: (vel.x - lastVel.x) / dt, y: (vel.y - lastVel.y) / dt } : accel;
    lastVel = { ...vel };
    // Clock and events.
    const clip = A.clip;
    if (clip) {
      const t0 = A.startPending ? -1 : A.t;
      A.startPending = false;
      if (!A.finished) {
        let t1 = A.t + dt * A.speed;
        const fire = (list, clipId) => { for (const ev of list) { handleEvent(ev); emit({ clip: clipId, f: ev.f, e: ev.e }); } };
        if (clip.loop) {
          let from = t0;
          let guard = 0;
          while (t1 > clip.duration && guard++ < 8) {
            fire(eventsBetween(clip, from, clip.duration), clip.id);
            t1 -= clip.duration; from = -1e-6 - 1e-9;
          }
          fire(eventsBetween(clip, from, t1), clip.id);
          A.t = t1;
        } else {
          if (t1 >= clip.duration) {
            fire(eventsBetween(clip, t0, clip.duration), clip.id);
            A.t = clip.duration; A.finished = true;
            emit({ clip: clip.id, f: clip.frames, e: '@end' });
          } else {
            fire(eventsBetween(clip, t0, t1), clip.id);
            A.t = t1;
          }
        }
      }
    }
    if (blend) { blend.t += dt; if (blend.t >= blend.dur) blend = null; }
    rebuild(dt, true);
    return A;
  };

  function handleEvent(ev) {
    if (ev.e === 'iframes_on') A.flags.iframes = true;
    else if (ev.e === 'iframes_off') A.flags.iframes = false;
  }

  function mkPose(withChains) {
    const bones = {};
    rig.bones.forEach((b, i) => { const w = world[i]; bones[b.id] = { x: w.x, y: w.y, z: w.z, rot: w.rot, m: w.m }; });
    const pc = {};
    if (withChains) for (const id of Object.keys(chainPts)) pc[id] = chainPts[id].map((p) => ({ ...p }));
    const pr = { ...params };
    for (const d of rig.params) if (pr[d.id] !== undefined) pr[d.id] = clamp(pr[d.id], d.min, d.max);
    const p = { view: rig.view, bones, params: pr, chains: pc, state: A.stateOverride || (A.clip ? A.clip.state : null), facing: A.facing, iframes: A.flags.iframes };
    return p;
  }
  A.pose = () => mkPose(true);

  // Pure sample of a clip at time t (seconds). No secondary motion, no blend, no state change.
  A.poseAt = (clipId, t) => {
    const clip = rig.clips.get(clipId);
    if (!clip) throw new Error('rig ' + rig.id + ' has no clip ' + clipId);
    const lc = newLocal(nb), wd = [];
    const pr = rig.paramDefaults(), ik = {};
    sampleClip(clip, t, lc, pr, ik);
    clampLimits(rig, lc);
    solveFK(rig, lc, wd);
    for (const id of Object.keys(ik)) applyTwoBone(rig, lc, wd, id, rig.view === '3d' ? ik[id] : [ik[id][0], ik[id][1]], 1);
    if (Object.keys(ik).length) solveFK(rig, lc, wd);
    const bones = {};
    rig.bones.forEach((b, i) => { const w = wd[i]; bones[b.id] = { x: w.x, y: w.y, z: w.z, rot: w.rot, m: w.m }; });
    return { view: rig.view, bones, params: pr, chains: {}, state: clip.state, facing: rig.view === 'side' ? 1 : 0, iframes: false };
  };

  const drawOpts = (o) => ({ facing: A.facing, yaw: A.yaw, flash: A.flashT > 0, ...o });
  // The same options in one reused object, for the pooled calls (no object per frame).
  const DO = {};
  const drawOptsPooled = (o) => {
    for (const k in DO) DO[k] = undefined;
    DO.facing = A.facing; DO.yaw = A.yaw; DO.flash = A.flashT > 0;
    if (o) for (const k in o) DO[k] = o[k];
    return DO;
  };
  // toShapes(pose, org, opts) returns a new array of new records, as before.
  // toShapes(pose, org, opts, out) (round 6) fills `out` and reuses its records: no garbage once the pool has
  // grown. Draw the records before the next call with the same array. toLights has the same two forms.
  A.toShapes = (pose, org, o, out) => (out ? buildShapes(rig, pose || A.pose(), org, drawOptsPooled(o), out) : buildShapes(rig, pose || A.pose(), org, drawOpts(o || {})));
  A.toLights = (pose, org, o, out) => (out ? buildLights(rig, pose || A.pose(), org, drawOptsPooled(o), out) : buildLights(rig, pose || A.pose(), org, drawOpts(o || {})));
  A.toSolid = (pose, org, o = {}) => buildSolid(rig, pose || A.pose(), org, drawOpts(o));
  A.hurtBoxes = (pose, state) => rig.hurtBoxes(pose || A.pose(), state);
  A.hitBoxes = (pose, state) => rig.hitBoxes(pose || A.pose(), state);
  A.frame = () => (A.clip ? A.t * A.clip.fps : 0);

  // Start state: first clip is 'idle' (or the first clip) so pose() is valid at once.
  const first = opts.clip || (rig.clips.has('idle') ? 'idle' : rig.clips.keys().next().value);
  if (first) startClip(first, 1);
  rebuild(0, true);
  void squashParams;
  return A;
}
