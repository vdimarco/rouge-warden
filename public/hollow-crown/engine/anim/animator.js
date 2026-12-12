// Clip player (ARCHITECTURE 2.6, research/engine.md 12.3).
// createAnimator(rig, clips, { poseHz, rateCap, feet }) -> Animator
//   play(name, { fade = 0.12, speed = 1, loop, warpEventTo: { event, at } })
//   layer(name, weight)        additive clip on top (hurt flinch), plays once
//   setGroundSpeed(v)          stride matching: rate = v / (stride / length), capped to rateCap
//                              (default 0.7 .. max(1, poseHz * length / 4): at least 2 held poses per step)
//   update(dt, world)          advance, emit events, pose step, weapon-grip IK, foot planting
//                              world = { place: { x, z, yaw, scale } } (needed for foot planting only)
//   events() -> [{ name, data, t, clip }]   since the last call; t = seconds since that clip's play()
//   weights() -> [{ name, w }]               crossfade weights, they sum to 1
// Each event fires once per pass through it: across a loop wrap and for a dt longer than the clip.
// Pose step: the pose is sampled at poseHz and held for a whole number of display frames
//   (floor(frame rate / poseHz), frame rate measured from dt), so holds are even at 30, 60 and 144 fps
//   and poses never come slower than poseHz.
//   When a key falls inside the coming hold, the hold shows that key (sampled at the key time), so no
//   key is skipped. Impact keys and hit or release times are sampled exactly on the frame that crosses
//   them (critic R0a motion 4, 5, 7). The swing foot target also moves only on pose steps (motion 8).
// Weapon in chest space (heroes-1, Wren): each frame the weapon is moved so every gripping hand can reach
//   its grip (0.98 of the arm), its tip is kept above the ground (not in death clips), then the hands
//   solve by two-bone IK onto the grips (motion 1, 2, 16). anim.weaponFix shows the last shift.
// play() hands the feet over: they blend from where they stand to the new clip over the fade
//   (motion 11). update(dt, { place, plant: false }) skips foot planting and the gait (far or
//   off-screen units: keyed feet only; critic R0a perf 2).
// Gait (looping stride clips with foot planting): each leg gets its own phase and a stance cut short to
//   what its leg can sweep at display scale, so the planted foot never has to slide. The leg joints are
//   sampled at a remapped time; body, arms and events stay on the clip's own time. The swing foot aims
//   at a footfall half the stance travel ahead of the hip (Raibert, "Legged Robots That Balance", 1986).
//   Per-leg timing after K. Johansen, "Automated Semi-Procedural Animation for Character Locomotion"
//   (2009). Notes and numbers: games/hollow-crown/research/E5-unblock.md.
import { sampleClip, createSample, anglesToQuats, rootQuat } from './sample.js';
import { twoBoneQ, turnQ } from './ik.js';
import { createFootPlanter } from './procedural.js';
import { createRig } from './rig.js';

const MAX_PASSES = 64, EPS = 1e-9;
// keeps the latest pass time p * L + t inside (prev, next] in LATEST[0] (crossesImpact; module level, no closure)
const NO_EVENTS = Object.freeze([]);
const LATEST = new Float64Array(1);
function latestIn(t, L, p0, p1, prev, next) {
  for (let p = p0; p <= p1; p++) { const occ = p * L + t; if (occ > prev + EPS && occ <= next + EPS && occ > LATEST[0]) LATEST[0] = occ; }
}

export function createAnimator(rig, clips, opts = {}) {
  const def = rig.def, J = rig.count, H = def.height;
  const poseHz = opts.poseHz ?? def.poseHz ?? 0;
  const rateCap = opts.rateCap || null;
  const STANCE_MARGIN = opts.stanceMargin ?? 0.8, STANCE_MIN = 0.15, DROP_USE = opts.dropUse ?? 0.5;
  const S = createSample(J), SA = createSample(J), S0 = createSample(J);
  const qa = new Float32Array(J * 4), qb = new Float32Array(J * 4), qd = new Float32Array(J * 4);
  const held = new Float32Array(J * 4), heldRoot = new Float32Array(5), heldWeapon = new Float32Array(3);
  const rq = new Float32Array(4), rootAng = new Float32Array(5), wpos = new Float32Array(3), dAng = new Float32Array(J * 3);
  let states = [], layers = [], queue = [], heldWeaponOn = false, force = true;
  let heldKey = null, gaitOn = false, velOk = false;
  let framesSince = 0, holdFrames = 1, stepNow = true, planting = false;
  // fractional state in a typed array: a closure variable that holds a fraction makes a new heap number on
  // every write (critic R0b perf 8). NUM[0] stride rate, [1] ground speed, [2] smoothed frame dt,
  // [3] forced impact time (-1 none), [4] hold span in seconds.
  // [5] clip time of the newest clip shown by the held pose (R5 P5E: checks see which key a hold shows).
  const NUM = new Float64Array(6); NUM[0] = 1; NUM[3] = -1;
  const weaponFix = { shift: 0, lift: 0, reachLeft: 0 };
  const WS = new Float64Array(8), OUT = new Float64Array(1), SPAN = new Float64Array(3);
  const vel = new Float32Array(2), prevPlace = new Float32Array(2), GS = createSample(J), GQ = new Float32Array(J * 4);
  const naturalCache = new Map();
  const legs = opts.feet === false ? null : opts.feet || autoLegs(def);
  const planter = legs && legs.length ? createFootPlanter(rig, legs) : null;
  const drive = planter ? planter.legs.map(() => ({
    stance: false, q: 0, u: 0, beta: 0.5, betaMax: 1, sMax: 0, sweep: 0, f: 0, v: 0,
    dirX: 0, dirZ: 0, half: 0, ground: 0, lift: 0, side: 0, remap: 0,
  })) : null;

  const anim = {
    rig, clips, poseHz, planter,
    get current() { const s = states[states.length - 1]; return s ? s.clip.name : null; },
    get time() { const s = states[states.length - 1]; return s ? localTime(s) : 0; },
    get done() { const s = states[states.length - 1]; return !!s && !s.loop && s.abs >= s.clip.length - EPS; },
    get rate() { return NUM[0]; },
    // per-leg gait of the playing stride clip (null when not stepping): stance, beta, f, sweep / sMax
    get gait() { return gaitOn ? drive : null; },
    // display frames each held pose lasts (floor(frame rate / poseHz)); true on frames that took a new pose
    get holdFrames() { return holdFrames; },
    get stepped() { return stepNow; },
    // clip time (abs seconds) the held pose of the newest clip was sampled at (R5 P5E)
    get shownAt() { return NUM[5]; },
    weaponFix,
    attach: null,
    pose: { quats: held, root: heldRoot, weaponPos: heldWeapon },

    play(name, o = {}) {
      const clip = clips[name];
      if (!clip) throw new Error(`anim: no clip ${name} on ${def.id}`);
      let speed = o.speed ?? 1;
      if (o.warpEventTo) {
        const w = o.warpEventTo, ev = clip.events.find((e) => e.name === w.event);
        if (ev && ev.t > 0 && w.at > 0) speed = ev.t / w.at;
      }
      const fade = o.fade ?? 0.12;
      const st = { clip, abs: 0, real: 0, speed, loop: o.loop ?? clip.loop, f: fade > 0 && states.length ? 0 : 1, fade, w0: 1 };
      if (st.f < 1) { weightsInto(WS); for (let i = 0; i < states.length; i++) states[i].w0 = WS[i]; }
      else states = [];
      states.push(st);
      if (states.length > 4) states.splice(0, states.length - 4);
      for (const e of clip.events) if (e.t <= EPS) queue.push({ name: e.name, data: e.data, t: 0, clip: clip.name });
      force = true; NUM[3] = -1; framesSince = 0;
      // feet: blend from where they stand to the new clip over the fade (they do not pop)
      // (over at least three held poses, so no single pose step carries most of the move)
      if (planter && !o.keepFeet) { planter.handover(Math.max(0.1, fade, poseHz > 0 ? 3 / poseHz : 0)); velOk = false; }
      return anim;
    },

    layer(name, weight = 1) {
      const clip = clips[name];
      if (!clip) throw new Error(`anim: no clip ${name} on ${def.id}`);
      layers = layers.filter((l) => l.clip !== clip);
      layers.push({ clip, abs: 0, weight });
      force = true;
      return anim;
    },

    setGroundSpeed(v) {
      const s = states[states.length - 1];
      NUM[1] = v;
      if (!s || !s.clip.stride) { NUM[0] = 1; return NUM[0]; }
      const r = v / (s.clip.stride / s.clip.length), cap = anim.rateCapFor(s.clip);
      NUM[0] = r < cap[0] ? cap[0] : r > cap[1] ? cap[1] : r;
      return NUM[0];
    },

    // Stride-matching limits for a clip: rMax keeps at least 2 held poses per step (4 per cycle).
    rateCapFor(clip) {
      if (rateCap) return rateCap;
      return [0.7, poseHz > 0 ? Math.max(1, poseHz * clip.length / 4) : 1.6];
    },

    weights() {
      const out = [];
      weightsInto(WS);
      for (let i = 0; i < states.length; i++) out.push({ name: states[i].clip.name, w: WS[i] });
      return out;
    },

    // an empty queue returns one shared frozen array, so a quiet frame allocates nothing
    events() { if (!queue.length) return NO_EVENTS; const e = queue; queue = []; return e; },

    update(dt, world) {
      if (!states.length) return anim;
      const top = states[states.length - 1];
      // two stores, not a ?: of a float and the tagged dt (that phi boxed a number each frame in V8)
      if (dt > 0) { if (NUM[2] > 0) NUM[2] += (dt - NUM[2]) * 0.25; else NUM[2] = dt; framesSince++; }
      // advance every state; only the newest one emits events
      for (const s of states) {
        const rate = s.speed * (s.clip.stride ? NUM[0] : 1);
        const prev = s.abs;
        let next = prev + dt * rate;
        if (!s.loop) next = Math.min(next, s.clip.length); // (no phi with a tagged value: no boxed number)
        if (s === top) {
          s.real += dt;
          SPAN[0] = prev; SPAN[1] = next; SPAN[2] = rate; // passed in a typed array: no boxed arguments
          emit(s);
          crossesImpact(s);
          if (OUT[0] >= 0) { force = true; NUM[3] = OUT[0]; }
        }
        s.abs = next;
        if (s !== top) continue;
        if (s.f < 1) s.f = s.fade > 0 ? Math.min(1, s.f + dt / s.fade) : 1;
      }
      if (top.f >= 1 && states.length > 1) states = [top];
      for (const l of layers) l.abs = Math.min(l.clip.length, l.abs + dt);
      // `next` chaining when a one-shot ends
      if (!top.loop && top.abs >= top.clip.length - EPS && top.clip.next && clips[top.clip.next]) {
        anim.play(top.clip.next, { fade: 0, keepFeet: true });
      }
      const plantNow = !!(planter && world && world.place && world.plant !== false);
      if (planter && plantNow !== planting) { planter.reset(); velOk = false; }
      planting = plantNow;
      // pose step: hold for a whole number of display frames
      const period = poseHz > 0 ? 1 / poseHz : 0;
      // whole frames, rounded down so poses never come slower than poseHz (12 Hz at 30 fps: 2 frames)
      holdFrames = period > 0 && NUM[2] > 0 ? Math.max(1, Math.floor(period / NUM[2] + 0.02)) : 1;
      stepNow = force || period === 0 || framesSince >= holdFrames;
      gaitOn = !!(plantNow && top.clip.stride && top.loop);
      if (gaitOn) gait(top, dt, world.place);
      if (stepNow) {
        NUM[4] = period > 0 ? holdFrames * (NUM[2] || period) : 0;
        samplePose();
        force = false; NUM[3] = -1; framesSince = 0;
      }
      // drop finished layers in place (no new array each frame)
      let nl = 0;
      for (let i = 0; i < layers.length; i++) if (layers[i].abs < layers[i].clip.length - EPS) layers[nl++] = layers[i];
      layers.length = nl;
      // write the held pose into the rig, then the IK layers
      rig.local.set(held);
      rig.rootPos[0] = 0; rig.rootPos[1] = heldRoot[0] * H; rig.rootPos[2] = heldRoot[1] * H;
      rig.weaponPosOn = heldWeaponOn;
      if (heldWeaponOn) rig.weaponPos.set(heldWeapon);
      anim.attach = heldKey ? heldKey.attach : null;
      if (plantNow) {
        planter.setContact(footInfo(top.clip).legs);
        planter.hold[0] = NUM[4];
        planter.update(dt, world.place, gaitOn ? drive : null, stepNow);
      }
      if (rig.weapon >= 0 && weaponInChest) holdWeapon(heldKey && NH ? heldKey.ik : null, top.clip.death, plantNow, stepNow);
      // FK: after the planter or the weapon pass only the joints below the IK ends are stale
      if (plantNow || (rig.weapon >= 0 && weaponInChest)) for (let n = 0; n < below.length; n++) rig.fkJoint(below[n]);
      else rig.fk();
      return anim;
    },
  };

  // Per-leg phase, stance length and footfall for a stride clip (research/E5-unblock.md section 2).
  function gait(top, dt, place) {
    const L = top.clip.length, study = footInfo(top.clip), k = place.scale || 1;
    // ground velocity in model space: from the body's motion, else the ground speed along +z (forward)
    if (velOk && dt > 0) {
      const c = Math.cos(place.yaw || 0), sn = Math.sin(place.yaw || 0);
      const dx = (place.x - prevPlace[0]) / dt / k, dz = (place.z - prevPlace[1]) / dt / k;
      let mx = c * dx - sn * dz, mz = sn * dx + c * dz;
      const m = Math.sqrt(mx * mx + mz * mz), cap = 30 / k; // a blink is not a step
      if (m > cap) { mx *= cap / m; mz *= cap / m; }
      const a = 1 - Math.exp(-20 * dt); // frame-rate independent (critic R0a motion 10)
      vel[0] += (mx - vel[0]) * a; vel[1] += (mz - vel[1]) * a;
    } else if (!velOk) { vel[0] = 0; vel[1] = NUM[1] / k; }
    prevPlace[0] = place.x; prevPlace[1] = place.z; velOk = true;
    const vm = Math.sqrt(vel[0] * vel[0] + vel[1] * vel[1]), v = vm * k;            // tiles per second
    const rate = top.speed * NUM[0], f = Math.max(1e-3, rate / L); // cycles per second
    const phi = (((top.abs % L) + L) % L) / L;
    for (let i = 0; i < planter.legs.length; i++) {
      const s = planter.legs[i], st = study.legs[i], d = drive[i];
      const R = 0.98 * s.reach, h = Math.max(0, st.hipH - DROP_USE * planter.maxDrop * H);
      const sMax = 2 * Math.sqrt(Math.max(0, R * R - h * h)) * k;  // tiles a planted foot can sweep
      const betaMax = v > 1e-4 ? sMax * f / v : 1;
      const beta = Math.min(0.95, Math.max(STANCE_MIN, Math.min(st.beta, STANCE_MARGIN * betaMax)));
      const q = (((phi - st.td) % 1) + 1) % 1;
      d.stance = q < beta; d.q = q; d.beta = beta; d.betaMax = betaMax; d.sMax = sMax; d.f = f; d.v = v;
      d.u = d.stance ? q / beta : (q - beta) / (1 - beta);
      d.sweep = v * beta / f;                                      // tiles the body moves during a stance
      d.half = vm * (beta / f) / 2;                                // model units, half the stance travel
      d.dirX = vm > 1e-6 ? vel[0] / vm : 0; d.dirZ = vm > 1e-6 ? vel[1] / vm : 1;
      d.ground = st.min; d.lift = st.lift; d.side = st.side; d.vx = vel[0]; d.vz = vel[1];
      // clip phase the leg joints are sampled at: the keyed stance and swing stretched onto beta
      d.remap = d.stance ? st.td + d.u * st.beta : st.td + st.beta + d.u * (1 - st.beta);
    }
  }

  // Leg joints of a stepping clip, sampled at each leg's remapped phase (into quats q).
  function remapLegs(top, q) {
    const L = top.clip.length, ls = planter.legs;
    for (let i = 0; i < ls.length; i++) {
      const s = ls[i];
      sampleClip(top.clip, (drive[i].remap % 1) * L, GS);
      anglesToQuats(def, GS.angles, GQ);
      for (let n = 0; n < 3; n++) {
        const j = n === 0 ? s.upper : n === 1 ? s.lower : s.end;
        for (let c = 0; c < 4; c++) q[j * 4 + c] = GQ[j * 4 + c];
      }
    }
  }

  function footInfo(clip) {
    let f = naturalCache.get(clip);
    if (!f) { f = footStudy(def, clip, legs); naturalCache.set(clip, f); }
    return f;
  }

  function localTime(s) {
    const L = s.clip.length;
    return s.loop ? ((s.abs % L) + L) % L : Math.min(s.abs, L);
  }

  function emit(s) {
    const prev = SPAN[0], next = SPAN[1], rate = SPAN[2];
    const evs = s.clip.events, L = s.clip.length;
    if (!evs.length || next <= prev) return;
    const p0 = s.loop ? Math.floor((prev - EPS) / L) : 0, p1 = s.loop ? Math.floor((next + EPS) / L) : 0;
    for (let p = Math.max(p0, p1 - MAX_PASSES); p <= p1; p++) {
      for (const e of evs) {
        const occ = p * L + e.t;
        if (occ > prev + EPS && occ <= next + EPS) {
          const t = s.real - (next - occ) / (rate || 1);
          queue.push({ name: e.name, data: e.data, t, clip: s.clip.name });
        }
      }
    }
  }

  // Latest impact (impact key, hit or release time) crossed in (prev, next], as clip abs time; else -1.
  // The answer goes to OUT[0]: no boxed number and no closure per call (critic R0b perf 8, code 8).
  function crossesImpact(s) {
    const prev = SPAN[0], next = SPAN[1], L = s.clip.length, c = s.clip, keys = c.keys, times = c.impactTimes;
    LATEST[0] = -1;
    if (next > prev) {
      const p1 = s.loop ? Math.floor((next + EPS) / L) : 0, p0 = Math.max(s.loop ? Math.floor((prev - EPS) / L) : 0, p1 - 2);
      for (let i = 0; i < keys.length; i++) if (keys[i].impact) latestIn(keys[i].t, L, p0, p1, prev, next);
      for (let i = 0; i < times.length; i++) latestIn(times[i], L, p0, p1, prev, next);
    }
    OUT[0] = LATEST[0];
  }

  // First key strictly inside (a, b) of clip abs time, before any impact in that span; else -1. Into OUT[0].
  function keyInSpan(s) {
    const a = SPAN[0];
    let b = SPAN[1];
    const L = s.clip.length, keys = s.clip.keys, times = s.clip.impactTimes;
    OUT[0] = -1;
    if (!(b > a + EPS)) return;
    if (!s.loop) b = Math.min(b, L);
    const p0 = s.loop ? Math.floor(a / L) : 0, p1 = s.loop ? Math.floor(b / L) : 0;
    let wall = Infinity;
    for (let p = p0; p <= p1; p++) {
      for (let i = 0; i < times.length; i++) { const o = p * L + times[i]; if (o > a + EPS && o < wall) wall = o; }
      for (let i = 0; i < keys.length; i++) if (keys[i].impact) { const o = p * L + keys[i].t; if (o > a + EPS && o < wall) wall = o; }
    }
    for (let p = p0; p <= p1; p++) {
      for (let i = 0; i < keys.length; i++) {
        const o = p * L + keys[i].t;
        if (Math.abs(o - a) <= 1e-6) return; // already on a key: show it
        if (o > a + 1e-6 && o < b - 1e-6 && o < wall) { OUT[0] = o; return; }
      }
    }
    // R5 P5E: an impact comes inside this hold and no key before it: keep showing the last key before the
    // impact (the smear), so the contact snaps from it and no in-between sits between smear and contact.
    if (wall < b - 1e-6) {
      const pa = s.loop ? Math.floor(a / L) : 0;
      let last = -1;
      for (let i = 0; i < keys.length; i++) { const o = pa * L + keys[i].t; if (o <= a + 1e-6 && o > last) last = o; }
      for (let i = 0; i < times.length; i++) { const o = pa * L + times[i]; if (o <= a + 1e-6 && o >= last) last = -1; }
      if (last >= 0 && a - last < (b - a)) OUT[0] = last;
    }
  }

  // crossfade weights of the states into w (no allocation)
  function weightsInto(w) {
    const top = states[states.length - 1];
    for (let i = 0; i < states.length; i++) { const s = states[i]; w[i] = s === top ? top.f : s.w0 * (1 - top.f); }
  }

  function sampleState(s, out, at = -1) {
    const t = at >= 0 ? at : s.abs;
    return sampleClip(s.clip, s.loop ? t : Math.min(t, s.clip.length), out);
  }

  function toQuats(sample, q) {
    anglesToQuats(def, sample.angles, q);
    rootQuat(def, sample.root, rq);
    mulInto(q, 0, rq);
  }

  function samplePose() {
    const impactAbs = NUM[3];
    weightsInto(WS);
    const top = states[states.length - 1];
    // the newest clip: an impact crossed this frame is shown exactly; else a key inside the coming hold
    let topAt = impactAbs;
    if (topAt < 0 && NUM[4] > 0) {
      const rate = top.speed * (top.clip.stride ? NUM[0] : 1);
      SPAN[0] = top.abs; SPAN[1] = top.abs + rate * NUM[4];
      keyInSpan(top);
      topAt = OUT[0];
    }
    let acc = 0;
    heldWeaponOn = false;
    for (let i = 0; i < states.length; i++) {
      const w = WS[i];
      if (w <= 0) continue;
      sampleState(states[i], S, states[i] === top ? topAt : -1);
      if (acc === 0) {
        toQuats(S, qa); rootAng.set(S.root);
        if (S.hasWeaponPos) { wpos.set(S.weaponPos); heldWeaponOn = true; }
      } else {
        const k = w / (acc + w);
        toQuats(S, qb);
        for (let j = 0; j < J; j++) slerpAt(qa, qb, j, k);
        for (let f = 0; f < 5; f++) rootAng[f] += (S.root[f] - rootAng[f]) * k;
        if (S.hasWeaponPos) {
          if (heldWeaponOn) for (let f = 0; f < 3; f++) wpos[f] += (S.weaponPos[f] - wpos[f]) * k;
          else { wpos.set(S.weaponPos); heldWeaponOn = true; }
        }
      }
      acc += w;
    }
    sampleState(top, S, topAt);
    NUM[5] = topAt >= 0 ? topAt : top.abs;
    heldKey = top.clip.keys[S.key];
    if (gaitOn && top.f >= 1) remapLegs(top, qa);
    // additive layers: (sample(t) - sample(0)) * weight, added as a rotation after the base
    for (const l of layers) {
      sampleClip(l.clip, l.abs, SA); sampleClip(l.clip, 0, S0);
      for (let i = 0; i < dAng.length; i++) dAng[i] = (SA.angles[i] - S0.angles[i]) * l.weight;
      anglesToQuats(def, dAng, qd);
      for (let j = 0; j < J; j++) mulInto(qa, j, qd, j * 4);
      for (let f = 0; f < 5; f++) rootAng[f] += (SA.root[f] - S0.root[f]) * l.weight;
    }
    held.set(qa); heldRoot.set(rootAng); heldWeapon.set(wpos);
  }

  // Weapon held in chest space: reach, ground and hands (see the header).
  const weaponInChest = rig.weapon >= 0 && def.rig.joints[rig.weapon].parent === 'chest';
  // joints below the IK ends (feet, hands) and below the weapon, in FK order: refreshed after the IK
  const below = (() => {
    const ends = new Set();
    if (planter) for (const l of planter.legs) ends.add(l.end);
    for (const s of ['L', 'R']) { const h = rig.index('hand' + s); if (h >= 0) ends.add(h); }
    if (rig.weapon >= 0) ends.add(rig.weapon);
    const under = (i) => { for (let p = rig.parent[i]; p >= 0; p = rig.parent[p]) if (ends.has(p)) return true; return false; };
    return Int16Array.from(Array.from(rig.order).filter(under));
  })();
  const G = new Float32Array(3), E = new Float32Array(3), Sh = new Float32Array(3), Tp = new Float32Array(3), Dv = new Float32Array(3);
  const arms = {};
  for (const side of ['L', 'R']) {
    const h = rig.index('hand' + side), u = rig.index('upperArm' + side), f = rig.index('foreArm' + side);
    if (h < 0 || u < 0 || f < 0) continue;
    const r = rig.rest;
    const reach = Math.hypot(r[f * 12 + 3] - r[u * 12 + 3], r[f * 12 + 7] - r[u * 12 + 7], r[f * 12 + 11] - r[u * 12 + 11]) +
      Math.hypot(r[h * 12 + 3] - r[f * 12 + 3], r[h * 12 + 7] - r[f * 12 + 7], r[h * 12 + 11] - r[f * 12 + 11]);
    arms['hand' + side] = { h, u, f, reach };
  }
  const tipLen = rig.weapon >= 0 ? Math.hypot(rig.tip[rig.weapon * 3], rig.tip[rig.weapon * 3 + 1], rig.tip[rig.weapon * 3 + 2]) || 1 : 1;
  // grip point of a hand on the weapon (model space), from the fresh weapon matrix
  function gripPoint(g, out) {
    const m = rig.world, o = rig.weapon * 12, w = rig.weapon, k = g / tipLen;
    const tx = rig.tip[w * 3], ty = rig.tip[w * 3 + 1], tz = rig.tip[w * 3 + 2];
    out[0] = m[o + 3] + (m[o] * tx + m[o + 1] * ty + m[o + 2] * tz) * k;
    out[1] = m[o + 7] + (m[o + 4] * tx + m[o + 5] * ty + m[o + 6] * tz) * k;
    out[2] = m[o + 11] + (m[o + 8] * tx + m[o + 9] * ty + m[o + 10] * tz) * k;
    return out;
  }
  // move the weapon by the model-space vector in SV (into chest space through the parent's rotation)
  const SV = new Float32Array(3);
  function shiftWeapon() {
    const w = rig.weapon, p = rig.parent[w], m = rig.world, o = p * 12, dx = SV[0], dy = SV[1], dz = SV[2];
    if (!rig.weaponPosOn) { rig.weaponPos.set(rig.offset.subarray(w * 3, w * 3 + 3)); rig.weaponPosOn = true; }
    rig.weaponPos[0] += m[o] * dx + m[o + 4] * dy + m[o + 8] * dz;
    rig.weaponPos[1] += m[o + 1] * dx + m[o + 5] * dy + m[o + 9] * dz;
    rig.weaponPos[2] += m[o + 2] * dx + m[o + 6] * dy + m[o + 10] * dz;
    rig.fkJoint(w);
  }
  // Gripping hands as a fixed list (no for-in each frame; critic R0b perf 8, code 8). ikW is each hand's IK
  // weight: 1 while the key grips, then it eases to 0 over two pose steps at a release (critic R0b motion 11).
  const gripHands = [];
  if (def.rig.grips) for (const hand of ['handL', 'handR']) {
    const g = def.rig.grips[hand], a = arms[hand];
    if (g != null && a) gripHands.push({ hand, g, a });
  }
  const NH = gripHands.length, ikW = new Float32Array(NH), on = new Uint8Array(NH);
  const RELEASE_STEPS = 2, FKQ = new Float32Array(8);
  // pull the grips of the active hands into reach (projection, a few rounds for two hands); moved and left
  // go to weaponFix (shift is added up)
  function reachGrips() {
    let left = 0;
    for (let it = 0; it < 6; it++) {
      left = 0;
      for (let i = 0; i < NH; i++) {
        if (!on[i]) continue;
        const gh = gripHands[i], a = gh.a;
        gripPoint(gh.g, G); rig.jointPos(a.u, Sh);
        const dx = G[0] - Sh[0], dy = G[1] - Sh[1], dz = G[2] - Sh[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), lim = 0.98 * a.reach;
        if (d <= lim) continue;
        const k = 1 - lim / d;
        SV[0] = -dx * k; SV[1] = -dy * k; SV[2] = -dz * k; shiftWeapon();
        weaponFix.shift += d - lim; if (d - lim > left) left = d - lim;
      }
      if (left < 1e-6) break;
    }
    weaponFix.reachLeft = left;
  }
  // main grip: the active one nearest the tip (the weapon turns about it); none: the weapon origin
  function mainGrip() {
    let best = -1;
    for (let i = 0; i < NH; i++) if (on[i] && (best < 0 || gripHands[i].g > gripHands[best].g)) best = i;
    return best;
  }
  function mainGripPoint(out) { const m = mainGrip(); return gripPoint(m < 0 ? 0 : gripHands[m].g, out); }
  // keep the tip at or above the ground: turn the weapon up about the main grip
  function groundTip() {
    const w = rig.weapon;
    rig.tipPos(w, Tp);
    if (Tp[1] >= 0) return;
    const below = -Tp[1];
    mainGripPoint(G);
    const rx = Tp[0] - G[0], ry = Tp[1] - G[1], rz = Tp[2] - G[2], l = Math.sqrt(rx * rx + ry * ry + rz * rz);
    if (l < 1e-6 || G[1] <= 0) return;
    const ny = Math.max(ry, -G[1]), hz = Math.sqrt(rx * rx + rz * rz), nh = Math.sqrt(Math.max(0, l * l - ny * ny));
    Dv[0] = hz > 1e-9 ? rx / hz * nh : nh; Dv[1] = ny; Dv[2] = hz > 1e-9 ? rz / hz * nh : 0;
    E[0] = rx; E[1] = ry; E[2] = rz;
    turnQ(rig, w, E, Dv, Math.PI);
    rig.fkJoint(w);
    mainGripPoint(Tp); // grip moved by the turn about the origin: move it back
    SV[0] = G[0] - Tp[0]; SV[1] = G[1] - Tp[1]; SV[2] = G[2] - Tp[2]; shiftWeapon();
    weaponFix.lift += below;
  }
  // two grips that no shift can bring into reach at once: turn the weapon about the main grip so the
  // other grip comes to the nearest point its hand can reach
  const Tg = new Float32Array(3), Mg = new Float32Array(3);
  function turnToReach() {
    const gm = mainGrip();
    for (let i = 0; i < NH; i++) {
      if (!on[i] || i === gm) continue;
      const gh = gripHands[i], a = gh.a;
      mainGripPoint(Mg); gripPoint(gh.g, G); rig.jointPos(a.u, Sh);
      const dx = G[0] - Sh[0], dy = G[1] - Sh[1], dz = G[2] - Sh[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), lim = 0.97 * a.reach;
      if (d <= lim) continue;
      Tg[0] = Sh[0] + dx * lim / d - Mg[0]; Tg[1] = Sh[1] + dy * lim / d - Mg[1]; Tg[2] = Sh[2] + dz * lim / d - Mg[2];
      E[0] = G[0] - Mg[0]; E[1] = G[1] - Mg[1]; E[2] = G[2] - Mg[2];
      turnQ(rig, rig.weapon, E, Tg, Math.PI);
      rig.fkJoint(rig.weapon);
      mainGripPoint(Tp);
      SV[0] = Mg[0] - Tp[0]; SV[1] = Mg[1] - Tp[1]; SV[2] = Mg[2] - Tp[2]; shiftWeapon();
    }
  }
  function holdWeapon(ik, death, fresh, step) {
    if (!fresh) rig.fk(); // after the planter the chest and weapon matrices are current
    let any = 0;
    for (let i = 0; i < NH; i++) {
      const want = ik && ik[gripHands[i].hand] ? 1 : 0;
      if (want) ikW[i] = 1;
      else if (step && ikW[i] > 0) ikW[i] = Math.max(0, ikW[i] - 1 / RELEASE_STEPS); // eases on pose steps only
      on[i] = ikW[i] > 0 ? 1 : 0; any |= on[i];
    }
    weaponFix.shift = 0; weaponFix.lift = 0; weaponFix.reachLeft = 0;
    if (any) reachGrips();
    for (let r = 0; any && r < 24 && weaponFix.reachLeft > 1e-4; r++) { turnToReach(); reachGrips(); }
    if (!death) for (let r = 0; r < 2; r++) {
      rig.tipPos(rig.weapon, Tp);
      if (Tp[1] >= -1e-6) break;
      groundTip();
      if (any) reachGrips();
    }
    for (let i = 0; i < NH; i++) {
      if (!on[i]) continue;
      const a = gripHands[i].a, w = ikW[i], L = rig.local;
      if (w < 1) for (let c = 0; c < 4; c++) { FKQ[c] = L[a.u * 4 + c]; FKQ[4 + c] = L[a.f * 4 + c]; }
      gripPoint(gripHands[i].g, G);
      rig.jointPos(a.f, E); // keyed elbow is the pole
      twoBoneQ(rig, a.u, a.f, a.h, G, E, true);
      if (w < 1) { // part way through a release: blend the arm from its keyed pose to the grip
        slerpTo(L, a.u * 4, FKQ, 0, w); slerpTo(L, a.f * 4, FKQ, 4, w);
        rig.fkJoint(a.u); rig.fkJoint(a.f); rig.fkJoint(a.h);
      }
    }
  }

  return anim;
}

// Study a clip's keyed feet (no IK). Per leg:
//   min, max     lowest and highest keyed height of the foot (model units)
//   contact      a foot is down when below this height
//   td, lo       touchdown and lift-off phase (0..1) of the longest down run, beta = keyed duty factor
//   lift         keyed swing lift (max - min)
//   hipH         mean height of the leg's top joint over the foot while down
//   side         mean sideways (x) offset of the foot from the leg's top joint while down
// `natural` is the mean backward speed of a foot while down, in model units per clip second.
export function footStudy(def, clip, legs, n = 96) {
  const rig = createRig(def), S = createSample(rig.count), rq = new Float32Array(4), P = new Float32Array(3), Hp = new Float32Array(3);
  const ys = legs.map(() => new Float32Array(n + 1)), zs = legs.map(() => new Float32Array(n + 1));
  const xs = legs.map(() => new Float32Array(n + 1)), hy = legs.map(() => new Float32Array(n + 1)), hx = legs.map(() => new Float32Array(n + 1));
  for (let i = 0; i <= n; i++) {
    sampleClip(clip, clip.length * i / n, S);
    anglesToQuats(def, S.angles, rig.local); rootQuat(def, S.root, rq); mulInto(rig.local, 0, rq);
    rig.rootPos[1] = S.root[0] * def.height; rig.rootPos[2] = S.root[1] * def.height;
    rig.weaponPosOn = S.hasWeaponPos; if (S.hasWeaponPos) rig.weaponPos.set(S.weaponPos);
    rig.fk();
    legs.forEach((l, k) => {
      rig.jointPos(l.end, P); ys[k][i] = P[1]; zs[k][i] = P[2]; xs[k][i] = P[0];
      rig.jointPos(l.upper, Hp); hy[k][i] = Hp[1]; hx[k][i] = Hp[0];
    });
  }
  let sum = 0, cnt = 0;
  const info = legs.map((l, k) => {
    let lo = Infinity, hi = -Infinity;
    for (const y of ys[k]) { if (y < lo) lo = y; if (y > hi) hi = y; }
    // down: the lower part of the keyed lift, at least a small band above the lowest point
    const contact = lo + Math.max(0.005 * def.height, Math.min(0.03 * def.height, 0.3 * (hi - lo)));
    for (let i = 1; i <= n; i++) {
      if (ys[k][i] <= contact && ys[k][i - 1] <= contact) { sum += (zs[k][i - 1] - zs[k][i]) / (clip.length / n); cnt++; }
    }
    // longest circular run of down samples (samples 0..n-1; sample n is sample 0 again on a loop)
    const down = (i) => ys[k][((i % n) + n) % n] <= contact;
    let best = 0, bestStart = 0;
    for (let i = 0; i < n; i++) {
      if (!down(i) || down(i - 1)) continue;
      let m = 0; while (m < n && down(i + m)) m++;
      if (m > best) { best = m; bestStart = i; }
    }
    if (best === 0) { // down the whole clip (or never): treat as a stand
      let all = true; for (let i = 0; i < n; i++) if (!down(i)) all = false;
      best = all ? n : 1; bestStart = 0;
    }
    let h = 0, sx = 0;
    for (let m = 0; m < best; m++) { const i = (bestStart + m) % n; h += hy[k][i] - lo; sx += xs[k][i] - hx[k][i]; }
    const beta = Math.min(0.95, Math.max(0.05, best / n));
    return { min: lo, max: hi, contact, td: bestStart / n, lo: ((bestStart + best) % n) / n, beta, lift: hi - lo, hipH: h / best, side: sx / best };
  });
  return { legs: info, natural: cnt ? sum / cnt : 0 };
}

// Legs for foot planting: both legs, plus the front legs of quadrupeds and of knuckle-walkers.
// Units whose notes say they glide (no foot planting) get none.
export function autoLegs(def) {
  const i = def.index, notes = def.rig.notes || '';
  if (/no foot planting/i.test(notes)) return [];
  const out = [];
  for (const s of ['L', 'R']) if (i['thigh' + s] != null && i['shin' + s] != null && i['foot' + s] != null) {
    out.push({ upper: i['thigh' + s], lower: i['shin' + s], end: i['foot' + s], name: 'foot' + s });
  }
  const four = (def.proportions && def.proportions.length != null) || /quadruped|foot ik runs on handl/i.test(notes);
  if (four) for (const s of ['L', 'R']) if (i['upperArm' + s] != null && i['foreArm' + s] != null && i['hand' + s] != null) {
    out.push({ upper: i['upperArm' + s], lower: i['foreArm' + s], end: i['hand' + s], name: 'hand' + s });
  }
  return out;
}

// q[j] = q[j] * b (b at offset bo, default a single quat)
function mulInto(q, j, b, bo = 0) {
  const o = j * 4, ax = q[o], ay = q[o + 1], az = q[o + 2], aw = q[o + 3];
  const bx = b[bo], by = b[bo + 1], bz = b[bo + 2], bw = b[bo + 3];
  q[o] = aw * bx + ax * bw + ay * bz - az * by;
  q[o + 1] = aw * by - ax * bz + ay * bw + az * bx;
  q[o + 2] = aw * bz + ax * by - ay * bx + az * bw;
  q[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
}

// a[j] = slerp(a[j], b[j], t)
function slerpAt(a, b, j, t) {
  const o = j * 4;
  let bx = b[o], by = b[o + 1], bz = b[o + 2], bw = b[o + 3];
  let c = a[o] * bx + a[o + 1] * by + a[o + 2] * bz + a[o + 3] * bw;
  if (c < 0) { c = -c; bx = -bx; by = -by; bz = -bz; bw = -bw; }
  let k0, k1;
  if (c > 0.9995) { k0 = 1 - t; k1 = t; } else { const th = Math.acos(c), s = Math.sin(th); k0 = Math.sin((1 - t) * th) / s; k1 = Math.sin(t * th) / s; }
  const x = a[o] * k0 + bx * k1, y = a[o + 1] * k0 + by * k1, z = a[o + 2] * k0 + bz * k1, w = a[o + 3] * k0 + bw * k1;
  const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
  a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = w * l;
}

// a = slerp(b, a, t) on the quat at a[ao] (b at bo): t = 1 keeps a, t = 0 gives b
function slerpTo(a, ao, b, bo, t) {
  let x0 = b[bo], y0 = b[bo + 1], z0 = b[bo + 2], w0 = b[bo + 3];
  const x1 = a[ao], y1 = a[ao + 1], z1 = a[ao + 2], w1 = a[ao + 3];
  let c = x0 * x1 + y0 * y1 + z0 * z1 + w0 * w1;
  if (c < 0) { c = -c; x0 = -x0; y0 = -y0; z0 = -z0; w0 = -w0; }
  let k0, k1;
  if (c > 0.9995) { k0 = 1 - t; k1 = t; } else { const th = Math.acos(c), sn = Math.sin(th); k0 = Math.sin((1 - t) * th) / sn; k1 = Math.sin(t * th) / sn; }
  const x = x0 * k0 + x1 * k1, y = y0 * k0 + y1 * k1, z = z0 * k0 + z1 * k1, w = w0 * k0 + w1 * k1;
  const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
  a[ao] = x * l; a[ao + 1] = y * l; a[ao + 2] = z * l; a[ao + 3] = w * l;
}
