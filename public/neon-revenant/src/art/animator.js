// art/animator.js: per-entity animation state machine. Lane G. No allocation in update().
//
// Each update(dt, ctx):
//   1. fires the clip's events for the ticks covered by dt (every tick, never quantized)
//   2. samples the clip (poseRate quantized) and cross-fades from the previous state's pose
//   3. adds lag springs (rig.springs) and the squash channel
//   4. locks stance feet (clip.stance) with IK so they do not slide
//   5. solves the bones for ctx.facing into animator.bones (relative to the entity root)
//   6. steps verlet chains (rig.chains) and writes their bones
//
// A clip with `drive: "distance"` advances by distance: phase += |vx| * dt / stride.
// Squash never scales a part: it moves bone origins (y by s, x by 1 / s, about the feet).

import { ANIMATION, TICK_RATE } from '../config.js';
import { CLIP_EVENT } from '../contracts.js';
import { rigBoneIndex } from './rig.js';
import { createPose, poseCopy, poseBlend, solveBones, boneLocalToRoot, chainTip, POSE_SQUASH } from './pose.js';
import { sampleClip, clipEvents, bindClip, DRIVE_DISTANCE } from './clip.js';
import { springDamp } from './spring.js';
import { createChain, chainStep, chainShift } from './verlet.js';

const SQUASH_RECOVER = 0.07;   // s, spring back to 1 after the hold
const TELEPORT_PX = 48;        // a root jump larger than this moves the chains with it
const TOE_OFF_STRETCH = 1.08;  // a locked foot up to 8% out of reach stays locked with a straight leg
const POSE_POP_PX = 2.5;       // a chain anchor that moves more than this inside the rig in one tick popped: the chain goes with it

const EV_HIT_CLOSE = Object.freeze({ t: -1, type: CLIP_EVENT.HIT_CLOSE, name: 'HIT_CLOSE', interrupted: true });
const EV_CANCEL_CLOSE = Object.freeze({ t: -1, type: CLIP_EVENT.CANCEL_CLOSE, name: 'CANCEL_CLOSE', interrupted: true });
const EV_IFRAME_OFF = Object.freeze({ t: -1, type: CLIP_EVENT.IFRAME_OFF, name: 'IFRAME_OFF', interrupted: true });
const EV_ARMOR_OFF = Object.freeze({ t: -1, type: CLIP_EVENT.SUPER_ARMOR_OFF, name: 'SUPER_ARMOR_OFF', interrupted: true });
const EV_TELEGRAPH_OFF = Object.freeze({ t: -1, type: CLIP_EVENT.TELEGRAPH_OFF, name: 'TELEGRAPH_OFF', interrupted: true });

function roundPx(v) { return v < 0 ? -Math.floor(-v + 0.5) : Math.floor(v + 0.5); }

/**
 * @param {object} rig from loadRig
 * @param {object} stateTable {[contracts.ANIM id]: Clip}; an array indexed by id works too
 * @param {{autoSquash?: boolean}} [opts] autoSquash (default true): squash on landing, stretch on take-off
 */
export function createAnimator(rig, stateTable, opts) {
  const o = opts || {};
  const autoSquash = o.autoSquash !== false;
  const table = [];
  for (const key of Object.keys(stateTable)) {
    const id = Number(key);
    if (!Number.isInteger(id) || id < 0) throw new Error(`createAnimator: state key ${JSON.stringify(key)} is not an ANIM id`);
    table[id] = stateTable[key];
    if (table[id]) bindClip(table[id], rig);
  }

  const base = createPose(rig);     // clip pose after the state cross-fade
  const from = createPose(rig);     // pose the last play() started from
  const target = createPose(rig);   // raw clip sample
  const cur = createPose(rig);      // base + springs + squash + foot locks: what is drawn
  const scratch = new Float32Array(rig.boneCount * 4);
  const springState = new Float32Array(Math.max(1, rig.springs.length) * 2);
  const squash = new Float32Array(2); squash[0] = 1;
  const nIk = rig.ikChains.length;
  const lockOn = new Uint8Array(Math.max(1, nIk)), lockWant = new Uint8Array(Math.max(1, nIk));
  const lockX = new Float32Array(Math.max(1, nIk)), lockY = new Float32Array(Math.max(1, nIk));
  const chains = rig.chains.map((c) => { const ch = createChain(c.bones.length + 1, c.seg); ch.damping = c.damping; return ch; });
  const _v = new Float32Array(2);

  // Doubles that change every tick live in one typed array: a closure variable that holds a
  // double allocates a heap number on every write (round-2 code finding 2).
  //   S_BLEND_T   ticks into the state cross-fade
  //   S_SHOWN     clip time of the pose on screen; stays put while dt = 0
  //   S_SQ_TARGET, S_SQ_HOLD   squash channel
  const S = new Float64Array(4); S[2] = 1;
  const S_BLEND_T = 0, S_SHOWN = 1, S_SQ_TARGET = 2, S_SQ_HOLD = 3;
  let blendTotal = 0;
  let wasGround = true, started = false;
  // Stance locks keep their anchor in world px, so a locked foot is drawn on the same pixel
  // every tick while the rounded root moves 3, 2, 3, 2 under it (round-2 motion finding 6).
  const lockWX = new Float64Array(Math.max(1, nIk));
  // Chain anchors in root space last tick: a pose pop (STEP key, squash kick) moves the anchor
  // several px in one tick, and that is not body velocity (round-2 motion finding 8).
  const anchorPrev = new Float32Array(Math.max(1, chains.length) * 2);
  let anchorLive = false, lastFacing = 1;

  const dispatch = (type, ev) => {
    switch (type) {
      case CLIP_EVENT.HIT_OPEN: a.hitBox = typeof ev.box === 'number' ? ev.box : 0; break;
      case CLIP_EVENT.HIT_CLOSE: a.hitBox = -1; break;
      case CLIP_EVENT.CANCEL_OPEN: a.cancelMask |= ev.mask; break;
      case CLIP_EVENT.CANCEL_CLOSE: a.cancelMask = 0; break;
      case CLIP_EVENT.IFRAME_ON: a.iframe = true; break;
      case CLIP_EVENT.IFRAME_OFF: a.iframe = false; break;
      case CLIP_EVENT.SUPER_ARMOR_ON: a.superArmor = true; break;
      case CLIP_EVENT.SUPER_ARMOR_OFF: a.superArmor = false; break;
      case CLIP_EVENT.TELEGRAPH_ON: a.telegraph = true; break;
      case CLIP_EVENT.TELEGRAPH_OFF: a.telegraph = false; break;
      default: break;
    }
    if (a.onEvent) a.onEvent(type, ev);
  };

  /** Close every window the old clip left open, so combat never keeps a stale hitbox. */
  function closeWindows() {
    if (a.hitBox >= 0) dispatch(CLIP_EVENT.HIT_CLOSE, EV_HIT_CLOSE);
    if (a.cancelMask !== 0) dispatch(CLIP_EVENT.CANCEL_CLOSE, EV_CANCEL_CLOSE);
    if (a.iframe) dispatch(CLIP_EVENT.IFRAME_OFF, EV_IFRAME_OFF);
    if (a.superArmor) dispatch(CLIP_EVENT.SUPER_ARMOR_OFF, EV_ARMOR_OFF);
    if (a.telegraph) dispatch(CLIP_EVENT.TELEGRAPH_OFF, EV_TELEGRAPH_OFF);
  }

  const a = {
    rig,
    /** boneCount * 4 floats (x, y, cos, sin), relative to the entity root: rigDraw.submit(handle, animator.bones, rootX, rootY, facing, ...). */
    bones: new Float32Array(rig.boneCount * 4),
    /** Current contracts.ANIM id, -1 before the first play(). */
    state: -1,
    /** Clip tick shown by the last update (whole ticks; for distance-driven clips, the phase in clip ticks). */
    stateTick: 0,
    /** Clip time in ticks, fractional. The next update shows this tick. */
    stateTime: 0,
    /** Real ticks since play(), whatever the clip's drive. */
    stateAge: 0,
    clip: null,
    /** True once a non-looping clip has shown its last tick. */
    done: false,
    /** Cycle position 0..1 of a looping clip. */
    phase: 0,
    /** Open cancel window: bits of contracts.CANCEL. */
    cancelMask: 0,
    iframe: false,
    superArmor: false,
    telegraph: false,
    /** Attack box index of the open hit window, or -1. */
    hitBox: -1,
    facing: 1,
    /** World root used for chains and bonePos: ctx.x / ctx.y when given, else integrated from vx, vy. */
    x: 0, y: 0,
    /** The pose that was solved (clip + springs + squash + foot locks). Read-only for callers. */
    pose: cur,
    /** Verlet chains, in rig.chains order. chain.pos holds world positions. */
    chains,
    /** @type {((type:number, ev:object) => void) | null} */
    onEvent: null,

    /**
     * Enter `state` now. Does nothing when it is already the state, unless `restart` is true.
     * Windows the old clip left open are closed with synthetic events (ev.interrupted = true).
     */
    play(state, restart) {
      if (state === a.state && !restart) return;
      const clip = table[state];
      if (!clip) throw new Error(`animator: no clip for state ${state} on rig "${rig.id}"`);
      closeWindows();
      poseCopy(base, from);
      a.state = state; a.clip = clip;
      a.stateTime = 0; a.stateTick = 0; a.stateAge = 0; a.phase = 0; a.done = false;
      blendTotal = started ? clip.blendIn : 0; S[S_BLEND_T] = 0; S[S_SHOWN] = 0;
      lockOn.fill(0);
    },

    /**
     * True when an action with these contracts.CANCEL bits may interrupt the current state:
     * the clip loops, or has ended, or has a cancel window open for one of the bits.
     */
    canCancel(bits) {
      const c = a.clip;
      return !c || c.loop || a.done || (a.cancelMask & bits) !== 0;
    },

    /** play(state, true) if canCancel(bits). Returns whether it played. */
    request(state, bits) {
      if (!a.canCancel(bits)) return false;
      a.play(state, true);
      return true;
    },

    hasState(state) { return !!table[state]; },

    /** Set the squash channel to sy for `ticks`, then spring back to 1. sy < 1 squashes, > 1 stretches. */
    squashKick(sy, ticks) { S[S_SQ_TARGET] = sy; S[S_SQ_HOLD] = ticks; squash[0] = sy; squash[1] = 0; },

    /** Move chain state with a teleport or a room swap. */
    shift(dx, dy) {
      for (let i = 0; i < chains.length; i++) chainShift(chains[i], dx, dy);
      for (let i = 0; i < nIk; i++) lockWX[i] += dx;
      a.x += dx; a.y += dy;
    },

    /**
     * @param {number} dt seconds (0 during hitstop: nothing advances, the pose is re-solved)
     * @param {{vx:number, vy:number, onGround:boolean, facing:number, x?:number, y?:number, tiles?:object, wind?:number}} ctx
     *        x, y: world root (feet). Give them when the rig has chains. tiles: for chains with collide.
     */
    update(dt, ctx) {
      const dTicks = dt * TICK_RATE;
      const facing = ctx.facing < 0 ? -1 : 1;
      a.facing = facing;

      // World root.
      let nx, ny;
      if (ctx.x !== undefined) { nx = ctx.x; ny = ctx.y; } else { nx = a.x + ctx.vx * dt; ny = a.y + ctx.vy * dt; }
      if (started && chains.length > 0) {
        const jx = nx - a.x, jy = ny - a.y;
        if (jx > TELEPORT_PX || jx < -TELEPORT_PX || jy > TELEPORT_PX || jy < -TELEPORT_PX) {
          for (let i = 0; i < chains.length; i++) chainShift(chains[i], jx, jy);
          for (let i = 0; i < nIk; i++) lockWX[i] += jx;
        }
      }
      a.x = nx; a.y = ny;

      if (autoSquash && started && dt > 0) {
        if (ctx.onGround && !wasGround) a.squashKick(ANIMATION.landSquash, ANIMATION.landSquashTicks);
        else if (!ctx.onGround && wasGround && ctx.vy < 0) a.squashKick(ANIMATION.jumpStretch, ANIMATION.landSquashTicks);
      }
      if (dt > 0 || !started) wasGround = !!ctx.onGround;

      if (a.done && a.clip && a.clip.next >= 0 && table[a.clip.next] && dt > 0) a.play(a.clip.next, true);

      const clip = a.clip;
      if (clip) {
        const t0 = a.stateTime;
        let t1 = t0 + (clip.drive === DRIVE_DISTANCE ? (ctx.vx < 0 ? -ctx.vx : ctx.vx) * dt / clip.stride * clip.ticks : dTicks);
        if (!clip.loop && t1 > clip.ticks) t1 = clip.ticks;
        if (t1 > t0) clipEvents(clip, t0, t1, dispatch);
        if (a.clip === clip) {            // an event handler may have called play()
          if (t1 > t0) S[S_SHOWN] = t0;
          const shown = S[S_SHOWN];
          sampleClip(clip, shown, target);
          a.stateTick = Math.floor(clip.loop ? shown : (shown < clip.ticks - 1 ? shown : clip.ticks - 1));
          if (clip.loop) { if (t1 >= clip.ticks) t1 -= clip.ticks; a.phase = t1 / clip.ticks; }
          else if (t1 >= clip.ticks) a.done = true;
          a.stateTime = t1;
          a.stateAge += dTicks;
        } else {
          sampleClip(a.clip, 0, target);
        }
        if (blendTotal > 0 && S[S_BLEND_T] < blendTotal) {
          // The cross-fade steps every 2 ticks whatever the clip's pose rate. With the clip's
          // own step (5 ticks at 12 Hz) a 5 or 6 tick blend was already at 1 on its first tick.
          const step = a.clip.poseStep < 2 ? a.clip.poseStep : 2;
          let u = (Math.floor(S[S_BLEND_T] / step) + 1) * step / blendTotal;
          if (u > 1) u = 1;
          poseBlend(from, target, u, base);
          S[S_BLEND_T] += dTicks;
        } else poseCopy(target, base);
      }
      poseCopy(base, cur);
      const d = cur.data;

      // Lag springs: a velocity-driven angle offset per listed bone.
      const springs = rig.springs;
      const vxl = ctx.vx * facing;
      for (let i = 0; i < springs.length; i++) {
        const s = springs[i];
        let want = s.velX * vxl + s.velY * ctx.vy;
        if (want > s.max) want = s.max; else if (want < -s.max) want = -s.max;
        d[cur.oAngle + s.bone] += springDamp(springState, i * 2, want, s.smooth, dt);
      }

      // Squash channel.
      if (S[S_SQ_HOLD] > 0) { squash[0] = S[S_SQ_TARGET]; squash[1] = 0; S[S_SQ_HOLD] -= dTicks; }
      else if (squash[0] !== 1) {
        springDamp(squash, 0, 1, SQUASH_RECOVER, dt);
        const e = squash[0] - 1;
        if (e < 0.01 && e > -0.01) { squash[0] = 1; squash[1] = 0; }
      }
      d[POSE_SQUASH] *= squash[0];

      // Stance feet: hold the foot where it first touched while the root moves on.
      const cc = a.clip;
      if (cc && cc.stance.length > 0 && nIk > 0) {
        const bound = cc._bound, st = cc.stance, T = a.stateTick;
        lockWant.fill(0);
        let any = false;
        for (let i = 0; i < st.length; i++) {
          const ci = bound.stanceChain[i];
          if (ci < 0) continue;
          const s = st[i];
          if (s.from <= s.to ? (T >= s.from && T < s.to) : (T >= s.from || T < s.to)) { lockWant[ci] = 1; any = true; }
        }
        if (any) {
          let solved = false;
          const rxw = roundPx(a.x);
          const sy = d[POSE_SQUASH] > 0 ? d[POSE_SQUASH] : 1;
          for (let ci = 0; ci < nIk; ci++) {
            if (!lockWant[ci]) { lockOn[ci] = 0; continue; }
            if (!solved) { solveBones(rig, cur, 0, 0, 1, scratch); solved = true; }
            if (!lockOn[ci]) {
              chainTip(rig, cur, scratch, ci, _v);
              lockX[ci] = _v[0] * sy; lockY[ci] = _v[1] / sy; lockOn[ci] = 1;
              lockWX[ci] = rxw + facing * lockX[ci];
            } else lockX[ci] = (lockWX[ci] - rxw) * facing;
            // Let go when the leg cannot reach any more (stride too long for this rig).
            const ch = rig.ikChains[ci], u = ch.upper;
            const ux = scratch[u * 4] * sy, uy = scratch[u * 4 + 1] / sy;
            const reach = (rig.length[u] * d[cur.oLen + u] + rig.length[ch.lower] * d[cur.oLen + ch.lower]) * ANIMATION.ikReach;
            const ex = lockX[ci] - ux, ey = lockY[ci] - uy;
            const e2 = ex * ex + ey * ey;
            if (lockOn[ci] === 2) continue;
            const io = cur.oIk + ci * 3;
            if (e2 > reach * reach) {
              // Just out of reach: the leg goes straight and the heel peels off the floor toward
              // the hip (toe-off). Further out, let go until the window ends (state 2).
              if (e2 > reach * reach * TOE_OFF_STRETCH * TOE_OFF_STRETCH) { lockOn[ci] = 2; continue; }
              const k = reach / Math.sqrt(e2);
              d[io] = ux + ex * k; d[io + 1] = uy + ey * k; d[io + 2] = 1;
              continue;
            }
            d[io] = lockX[ci]; d[io + 1] = lockY[ci]; d[io + 2] = 1;
          }
        } else lockOn.fill(0);
      }

      solveBones(rig, cur, 0, 0, facing, a.bones);

      // Verlet chains drive their bones: bone k runs from node k to node k + 1.
      if (chains.length > 0) {
        const rx = roundPx(a.x), ry = roundPx(a.y), bones = a.bones;
        for (let i = 0; i < chains.length; i++) {
          const def = rig.chains[i], ch = chains[i], p = ch.pos;
          boneLocalToRoot(bones, def.bone, facing, def.x, def.y, _v);
          if (anchorLive && facing === lastFacing) {
            const px = _v[0] - anchorPrev[i * 2], py = _v[1] - anchorPrev[i * 2 + 1];
            if (px * px + py * py > POSE_POP_PX * POSE_POP_PX) chainShift(ch, px, py);
          }
          anchorPrev[i * 2] = _v[0]; anchorPrev[i * 2 + 1] = _v[1];
          chainStep(ch, rx + _v[0], ry + _v[1], 0, def.gravity, def.wind + (ctx.wind || 0), dt, def.collide ? ctx.tiles : undefined);
          for (let k = 0; k < def.bones.length; k++) {
            const bo = def.bones[k] * 4, no = k * 2;
            const dx = p[no + 2] - p[no], dy = p[no + 3] - p[no + 1];
            const l = Math.sqrt(dx * dx + dy * dy) || 1;
            bones[bo] = p[no] - rx; bones[bo + 1] = p[no + 1] - ry; bones[bo + 2] = dx / l; bones[bo + 3] = dy / l;
          }
        }
      }
      anchorLive = chains.length > 0; lastFacing = facing;
      started = true;
    },

    /**
     * World position of a bone origin: round(root) + bone, the pixel rigdraw draws it at.
     * out[0] = x, out[1] = y; when out has 4 slots, out[2] = cos, out[3] = sin.
     */
    bonePos(boneIndex, out) {
      const o = boneIndex * 4;
      out[0] = roundPx(a.x) + a.bones[o]; out[1] = roundPx(a.y) + a.bones[o + 1];
      if (out.length >= 4) { out[2] = a.bones[o + 2]; out[3] = a.bones[o + 3]; }
    },

    /** World position of point (lx, ly) in a bone's part space. */
    bonePoint(boneIndex, lx, ly, out) {
      boneLocalToRoot(a.bones, boneIndex, a.facing, lx, ly, out);
      out[0] += roundPx(a.x); out[1] += roundPx(a.y);
    },

    /** World position of a rig attach point (rig.attach[attachIndex]). */
    attachPos(attachIndex, out) {
      const at = rig.attach[attachIndex];
      a.bonePoint(at.bone, at.x, at.y, out);
    },

    /**
     * World AABB of a rect authored in bone space (clip.boxes[i] or any {bone, x, y, w, h};
     * x, y = the rect's corner with the smallest part-space coordinates).
     * out = x, y, w, h. Returns false when the bone does not exist.
     */
    boxRect(box, out) {
      const bi = typeof box.bone === 'number' ? box.bone : rigBoneIndex(rig, box.bone);
      if (bi < 0) return false;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let k = 0; k < 4; k++) {
        boneLocalToRoot(a.bones, bi, a.facing, box.x + (k & 1 ? box.w : 0), box.y + (k & 2 ? box.h : 0), _v);
        if (_v[0] < x0) x0 = _v[0]; if (_v[0] > x1) x1 = _v[0];
        if (_v[1] < y0) y0 = _v[1]; if (_v[1] > y1) y1 = _v[1];
      }
      out[0] = roundPx(a.x) + x0; out[1] = roundPx(a.y) + y0; out[2] = x1 - x0; out[3] = y1 - y0;
      return true;
    },
  };
  return a;
}
