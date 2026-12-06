// Motion checks shared by the anim viewer and qa/hollow-crown/anim.test.mjs (critic metric "foot slide").
// footSlide(def, clipName, opts) plays a locomotion clip at its ground speed on a moving body and measures,
// for every stance phase of every foot, how far the foot moves in the world while it should stand still,
// and the skate: how far a foot travels in the world while it is lifted but still within 0.5 px of the
// ground (a dragging foot; critic R0a motion 9). opts: fps, speedK (ground speed factor), cycles.
// in low-res pixels at default zoom (CONFIG.pxPerTile, ARCHITECTURE 0.2). It also logs the gait the
// animator picked (duty factor, cadence, stance sweep against the reachable chord, swing speed).
import { CONFIG } from '../core/index.js';
import { createRig } from './rig.js';
import { createAnimator, autoLegs, footStudy } from './animator.js';
import { toWorld } from './procedural.js';

// Display scale (model units -> tiles) from ARCHITECTURE 0.2 until game/content/scale.js exists.
export function displayScaleFor(def) {
  const H = def.height || 1, role = (def.role || '').toLowerCase();
  if (/hero/.test(role)) return 2.4 / H;
  if (/boss/.test(role)) return 4.3 / ((def.proportions.length || 1) * H);
  if (/siege|camp|monster/.test(role)) return 2.3 / H;
  return 1.5 / H;
}

export function footSlide(def, clipName, opts = {}) {
  const clip = def.clips[clipName];
  const scale = opts.displayScale ?? displayScaleFor(def), px = opts.pxPerTile ?? CONFIG.pxPerTile;
  const fps = opts.fps ?? 60, dt = 1 / fps, plant = opts.plant ?? true;
  const speed = opts.groundSpeed ?? (clip.stride / clip.length) * (opts.speedK ?? 1);
  const rig = createRig(def);
  const legs = autoLegs(def);
  const anim = createAnimator(rig, def.clips, { feet: plant ? legs : false, poseHz: opts.poseHz });
  anim.play(clipName, { fade: 0, loop: true });
  const rate = anim.setGroundSpeed(speed);
  const cycle = clip.length / rate, warm = cycle, total = warm + cycle * (opts.cycles ?? 3);
  const place = { x: 0, z: 0, yaw: 0, scale };
  const P = new Float32Array(3), W = new Float32Array(2);
  const contact = footStudy(def, clip, legs).legs.map((l) => l.contact);
  const open = legs.map(() => null), steps = [], sk = legs.map(() => null);
  // lowest foot height over one warm-up cycle (for the skate measure)
  const lowY = legs.map(() => Infinity);
  let skate = 0;
  const poseDt = anim.poseHz > 0 ? 1 / anim.poseHz : dt, last = legs.map(() => null);
  let swingPx = 0, maxDrop = 0, reachPx = 0, sweepRatio = 0, beta = 0, f = 0;
  for (let t = 0; t < total; t += dt) {
    place.z += speed * dt;
    anim.update(dt, { place });
    rig.fk();
    const g = anim.gait;
    legs.forEach((l, i) => {
      rig.jointPos(l.end, P);
      toWorld(place, P[0], P[2], W);
      const down = plant ? anim.planter.legs[i].planted : P[1] <= contact[i];
      if (t < warm) { open[i] = null; lowY[i] = Math.min(lowY[i], P[1]); return; }
      if (plant) {
        // swing foot move relative to the body between held poses, in px (a step that jumps too far reads as
        // a teleport). The swing target moves only on pose-step frames, so compare step frames.
        const L = anim.planter.legs[i];
        if (anim.stepped || poseDt === dt) {
          if (!down && last[i]) swingPx = Math.max(swingPx, Math.hypot(P[0] - last[i][0], P[2] - last[i][1]) * scale * px);
          last[i] = down ? null : [P[0], P[2]];
        }
        // skate: world travel while the foot is not planted but within 0.5 px of its lowest height
        const low = (P[1] - lowY[i]) * scale * px <= 0.5;
        if (!down && low) {
          if (!sk[i]) sk[i] = [W[0], W[1]];
          skate = Math.max(skate, Math.hypot(W[0] - sk[i][0], W[1] - sk[i][1]) * px);
        } else sk[i] = null;
        reachPx = Math.max(reachPx, L.reach * scale * px);
        maxDrop = Math.max(maxDrop, anim.planter.drop / rig.height);
        if (g) { sweepRatio = Math.max(sweepRatio, g[i].sweep / g[i].sMax); beta = Math.max(beta, g[i].beta); f = g[i].f; }
      }
      if (down) {
        if (!open[i]) open[i] = { x: W[0], z: W[1], max: 0 };
        const d = Math.hypot(W[0] - open[i].x, W[1] - open[i].z);
        if (d > open[i].max) open[i].max = d;
      } else if (open[i]) { steps.push({ foot: l.name, slidePx: open[i].max * px }); open[i] = null; }
    });
  }
  legs.forEach((l, i) => { if (open[i]) steps.push({ foot: l.name, slidePx: open[i].max * px }); });
  const maxPx = steps.reduce((m, s) => Math.max(m, s.slidePx), 0);
  // gait log: duty factor, cycles per second, stance sweep over the reachable chord, swing px per held
  // pose (and per leg length), largest hip drop as a fraction of the height
  const gait = { beta, f, sweepRatio, swingPx, swingLegs: reachPx > 0 ? swingPx / reachPx : 0, maxDrop };
  return { unit: def.id, clip: clipName, speed, rate, scale, steps, maxPx, skatePx: skate, planted: plant, legs: legs.length, gait };
}

// Locomotion clips of a unit: the ones with a stride.
export function strideClips(def) { return Object.values(def.clips).filter((c) => c.stride).map((c) => c.name); }

// Skate of a clip played in place (critic R0b motion 6): the largest distance a foot travels in the
// world while it is within 0.5 px of its lowest height and not held by foot planting. A foot that
// steps must lift, or stay where it is. opts: fps, plant (default true), loops (for a looping clip),
// displayScale, pxPerTile. Returns { skatePx, foot, at } (at = clip time where the worst run ends).
export function clipSkate(def, clipName, opts = {}) {
  const clip = def.clips[clipName], legs = autoLegs(def);
  if (!legs.length) return { skatePx: 0, foot: null, at: 0 };
  const scale = opts.displayScale ?? displayScaleFor(def), px = opts.pxPerTile ?? CONFIG.pxPerTile;
  const fps = opts.fps ?? 60, dt = 1 / fps, plant = opts.plant ?? true;
  const rig = createRig(def), anim = createAnimator(rig, def.clips, { feet: plant ? legs : false, poseHz: opts.poseHz });
  const place = { x: 0, z: 0, yaw: 0, scale };
  const P = new Float32Array(3), W = new Float32Array(2);
  const len = clip.length * (clip.loop ? (opts.loops ?? 2) : 1);
  const track = legs.map(() => []);
  anim.play(clipName, { fade: 0 });
  for (let t = 0; t <= len + 1e-9; t += dt) {
    anim.update(dt, { place });
    rig.fk();
    legs.forEach((l, i) => {
      rig.jointPos(l.end, P); toWorld(place, P[0], P[2], W);
      track[i].push([W[0], P[1], W[1], plant && anim.planter.legs[i].planted, anim.time]);
    });
  }
  let skate = 0, foot = null, at = 0;
  track.forEach((h, i) => {
    let lo = Infinity;
    for (const p of h) if (p[1] < lo) lo = p[1];
    let st = null;
    for (const p of h) {
      if ((p[1] - lo) * scale * px <= 0.5) {
        if (!st) st = p;
        const d = Math.hypot(p[0] - st[0], p[2] - st[2]) * px;
        if (d > skate) { skate = d; foot = legs[i].name; at = p[4]; }
      } else st = null;
    }
  });
  return { skatePx: skate, foot, at };
}
