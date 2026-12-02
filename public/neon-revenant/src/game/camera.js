// game/camera.js: the follow camera. Lane I. SYNTHESIS 1.8 with the G11 formula.
//
// The camera is simulated in the fixed tick and interpolated by snapshot(). `focus` is the level
// pixel at the centre of the view. Per tick, per axis (G11, velocities in px per tick):
//   dist = target - focus
//   past the dead zone:  d += sign(dist) * (0.8 * |dist| - deadZone * view) * spd * zoom
//   frict = 0.89 - zoom * 0.027 * 0.89;  near a bound: frict *= 1 - brake * ratio
//   focus += d;  d *= frict
// Shake, bump and zoom bump are added in snapshot() and never feed back into the focus.
//
// Use per tick:  camera.follow(x, y, vx, vy, facing, grounded);  camera.update(dt)
// Use per frame: camera.snapshot(view, alpha)
// (x, y) is the hero's feet centre. No allocation after createCamera().

import { CAMERA, COMBAT, TICK_RATE, DT } from '../config.js';
import { hash2i, hashToFloat } from '../contracts.js';

const MAX_REGIONS = 8, MAX_CUES = 8;

function noise1(seed, t) {                      // value noise in [-1, 1], t in lattice units
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
  const a = hashToFloat(hash2i(i, seed)), b = hashToFloat(hash2i(i + 1, seed));
  return (a + (b - a) * u) * 2 - 1;
}

/**
 * @param {{w:number, h:number}} view internal view size in px (480 x 270)
 */
export function createCamera(view) {
  const VW = view.w, VH = view.h;
  // one Float64Array for every per-tick scalar
  const S = new Float64Array(32);
  const FX = 0, FY = 1, PFX = 2, PFY = 3, DX = 4, DY = 5, TX = 6, TY = 7, BX = 8, BY = 9, BW = 10, BH = 11,
    TRAUMA = 12, BUMPX = 13, BUMPY = 14, ZBUMP = 15, LOOK = 16, LOOK_T = 17, GROUND = 18, AIR_T = 19, PEEK_T = 20, PEEK = 21,
    ZOOM = 22, ZOOM_T = 23, HX = 24, HY = 25, TICK = 26, FLIP_X = 27, PZOOM = 28, LOOK_DIR = 29;
  S[BW] = VW; S[BH] = VH; S[ZOOM] = 1; S[ZOOM_T] = 1; S[PZOOM] = 1; S[LOOK_DIR] = 1;
  let hasTarget = false, track = false;
  const regions = [];
  for (let i = 0; i < MAX_REGIONS; i++) regions.push({ on: false, x: 0, y: 0, w: 0, h: 0, lockAxis: 0, anchorX: 0, anchorY: 0, zoom: 1, weight: 1 });
  const cue = new Float32Array(MAX_CUES * 6);   // x, y, inner, outer, strength, on
  let regionN = 0;

  function clampFocus() {
    const hw = VW * 0.5, hh = VH * 0.5;
    // G3: a room no larger than the view on an axis is centred on it and the camera does not move.
    if (S[BW] <= VW) { S[FX] = S[BX] + S[BW] * 0.5; S[DX] = 0; }
    else if (S[FX] < S[BX] + hw) { S[FX] = S[BX] + hw; if (S[DX] < 0) S[DX] = 0; }
    else if (S[FX] > S[BX] + S[BW] - hw) { S[FX] = S[BX] + S[BW] - hw; if (S[DX] > 0) S[DX] = 0; }
    if (S[BH] <= VH) { S[FY] = S[BY] + S[BH] * 0.5; S[DY] = 0; }
    else if (S[FY] < S[BY] + hh) { S[FY] = S[BY] + hh; if (S[DY] < 0) S[DY] = 0; }
    else if (S[FY] > S[BY] + S[BH] - hh) { S[FY] = S[BY] + S[BH] - hh; if (S[DY] > 0) S[DY] = 0; }
  }

  /** Friction multiplier from the 10% bounds brake on one axis. */
  function brake(focus, d, lo, hi, viewSize) {
    const zone = CAMERA.boundsBrake * viewSize;
    if (hi - lo <= 0 || zone <= 0) return 1;
    if (d < 0) { const dist = focus - lo; if (dist < zone) return 1 - CAMERA.brakeGainNeg * (1 - dist / zone); }
    else if (d > 0) { const dist = hi - focus; if (dist < zone) return 1 - CAMERA.brakeGain * (1 - dist / zone); }
    return 1;
  }

  const cam = {
    /** Focus (view centre) in level px, this tick. */
    get x() { return S[FX]; },
    get y() { return S[FY]; },
    /** Target the focus is pulled to (after look-ahead, regions and cues). */
    get targetX() { return S[TX]; },
    get targetY() { return S[TY]; },
    get trauma() { return S[TRAUMA]; },
    get zoom() { return S[ZOOM]; },
    viewW: VW, viewH: VH,

    /** The room rectangle in level px (G3). */
    setBounds(x, y, w, h) { S[BX] = x; S[BY] = y; S[BW] = w; S[BH] = h; clampFocus(); },

    /** Put the focus on the hero at once (room swap, respawn). (x, y) = feet centre. */
    teleport(x, y, facing) {
      S[LOOK_DIR] = facing >= 0 ? 1 : -1; S[LOOK] = S[LOOK_DIR] * CAMERA.lookAhead * VW; S[LOOK_T] = 0; S[FLIP_X] = x;
      S[GROUND] = y; S[AIR_T] = 0; S[PEEK_T] = 0; S[PEEK] = 0;
      S[HX] = x; S[HY] = y;
      S[TX] = x + S[LOOK]; S[TY] = y - CAMERA.groundOffset * VH;
      S[FX] = S[TX]; S[FY] = S[TY]; S[DX] = 0; S[DY] = 0;
      clampFocus();
      S[PFX] = S[FX]; S[PFY] = S[FY];
      S[BUMPX] = 0; S[BUMPY] = 0; S[ZBUMP] = 0; S[TRAUMA] = 0;
      hasTarget = true;
    },

    /**
     * Once per tick, before update(). (x, y) = the hero's feet centre in level px; vx, vy in px/s.
     * `trackY` (optional): follow the body's height while airborne (ladders, long climbs).
     */
    follow(x, y, vx, vy, facing, grounded, trackY) {
      if (!hasTarget) { cam.teleport(x, y, facing); }
      S[HX] = x; S[HY] = y;
      track = !!trackY;
      // Dual forward focus: the look-ahead flips only after 16 px or 0.25 s in the new direction.
      const dir = facing >= 0 ? 1 : -1;
      if (dir !== S[LOOK_DIR]) {
        S[LOOK_T] += DT;
        if (Math.abs(x - S[FLIP_X]) >= CAMERA.lookFlipDist || S[LOOK_T] >= CAMERA.lookFlipTime) { S[LOOK_DIR] = dir; S[LOOK_T] = 0; S[FLIP_X] = x; }
      } else { S[LOOK_T] = 0; S[FLIP_X] = x; }
      let lead = vx * CAMERA.lookVelTime;
      const leadMax = CAMERA.lookVelMax * VW;
      if (lead > leadMax) lead = leadMax; else if (lead < -leadMax) lead = -leadMax;
      const want = S[LOOK_DIR] * CAMERA.lookAhead * VW + lead;
      // ease the look-ahead over lookTime so a flip is a glide, not a jump of the target
      const k = DT / CAMERA.lookTime;
      S[LOOK] += (want - S[LOOK]) * (k > 1 ? 1 : k * 3);
      S[TX] = x + S[LOOK];

      // Vertical: stay on the last ground the hero stood on; track a fall after 0.25 s.
      if (grounded) { S[GROUND] = y; S[AIR_T] = 0; }
      else S[AIR_T] += DT;
      let ty = S[GROUND];
      if (!grounded) {
        if (track) ty = y;
        else if (vy > 0 && S[AIR_T] >= CAMERA.fallTrackDelay) ty = y + CAMERA.fallLead * VH;
        else if (y < S[GROUND] - VH * 0.3) ty = y + VH * 0.3;      // a long rise: do not let the hero leave the top
      }
      S[TY] = ty - CAMERA.groundOffset * VH + S[PEEK];
    },

    /** Peek: call every tick with -1 (up), 1 (down) or 0. After peekHold s the view shifts 30% of its height. */
    peek(dirY) {
      if (dirY === 0) { S[PEEK_T] = 0; S[PEEK] *= 0.8; if (Math.abs(S[PEEK]) < 0.5) S[PEEK] = 0; return; }
      S[PEEK_T] += DT;
      if (S[PEEK_T] >= CAMERA.peekHold) {
        const want = dirY * CAMERA.peekDist * VH;
        S[PEEK] += (want - S[PEEK]) * 0.12;
      }
    },

    /** One fixed tick. */
    update(dt) {
      S[TICK]++;
      S[PFX] = S[FX]; S[PFY] = S[FY]; S[PZOOM] = S[ZOOM];
      let tx = S[TX], ty = S[TY], zoomWant = 1;
      // Region anchors (boss rooms, shops): inside one, the target blends to its anchor on the locked axes.
      for (let i = 0; i < regionN; i++) {
        const r = regions[i];
        if (!r.on || S[HX] < r.x || S[HX] > r.x + r.w || S[HY] < r.y || S[HY] > r.y + r.h) continue;
        if (r.lockAxis & 1) tx += (r.anchorX - tx) * r.weight;
        if (r.lockAxis & 2) ty += (r.anchorY - ty) * r.weight;
        if (r.zoom > 0) zoomWant = 1 + (r.zoom - 1) * r.weight;
      }
      // Cue attractors pull the target toward a point of interest.
      for (let i = 0; i < MAX_CUES; i++) {
        const o = i * 6;
        if (cue[o + 5] === 0) continue;
        const cx = cue[o] - S[HX], cy = cue[o + 1] - S[HY];
        const dist = Math.sqrt(cx * cx + cy * cy), inner = cue[o + 2], outer = cue[o + 3];
        if (dist >= outer) continue;
        const f = dist <= inner ? 1 : 1 - (dist - inner) / (outer - inner);
        tx += (cue[o] - tx) * f * cue[o + 4];
        ty += (cue[o + 1] - ty) * f * cue[o + 4];
      }
      S[ZOOM_T] = zoomWant;
      S[ZOOM] += (S[ZOOM_T] - S[ZOOM]) * 0.08;
      const zoom = S[ZOOM];

      const distX = tx - S[FX], distY = ty - S[FY];
      const dzx = CAMERA.deadZoneX * VW, dzy = CAMERA.deadZoneY * VH;
      const ax = Math.abs(distX), ay = Math.abs(distY);
      if (ax >= dzx) S[DX] += (distX > 0 ? 1 : -1) * (CAMERA.distGain * ax - dzx) * CAMERA.spdX * zoom;
      if (ay >= dzy) S[DY] += (distY > 0 ? 1 : -1) * (CAMERA.distGain * ay - dzy) * CAMERA.spdY * zoom;
      const frict = CAMERA.baseFrict - zoom * CAMERA.zoomFrict * CAMERA.baseFrict;
      const hw = VW * 0.5, hh = VH * 0.5;
      const fx = frict * brake(S[FX], S[DX], S[BX] + hw, S[BX] + S[BW] - hw, VW);
      const fy = frict * brake(S[FY], S[DY], S[BY] + hh, S[BY] + S[BH] - hh, VH);
      S[FX] += S[DX]; S[FY] += S[DY];
      S[DX] *= fx; S[DY] *= fy;
      clampFocus();

      // Post-smoothing offsets.
      if (S[TRAUMA] > 0) { S[TRAUMA] -= COMBAT.shakeDecay * DT; if (S[TRAUMA] < 0) S[TRAUMA] = 0; }
      S[BUMPX] *= CAMERA.bumpFrict; S[BUMPY] *= CAMERA.bumpFrict; S[ZBUMP] *= CAMERA.zoomBumpFrict;
      if (Math.abs(S[BUMPX]) < 0.05) S[BUMPX] = 0;
      if (Math.abs(S[BUMPY]) < 0.05) S[BUMPY] = 0;
      if (Math.abs(S[ZBUMP]) < 0.0005) S[ZBUMP] = 0;
    },

    /** Adds trauma (0..1). The shake is trauma^2 * (5, 4) px of 30 Hz noise. */
    shake(trauma) { const t = S[TRAUMA] + trauma; S[TRAUMA] = t > 1 ? 1 : t; },
    /** Directional kick in px; decays by 0.85 per tick. */
    bump(dx, dy) { S[BUMPX] += dx; S[BUMPY] += dy; },
    /** Zoom kick, capped at config.CAMERA.zoomBumpMax; decays by 0.9 per tick. */
    bumpZoom(z) { const v = S[ZBUMP] + z; S[ZBUMP] = v > CAMERA.zoomBumpMax ? CAMERA.zoomBumpMax : v; },

    /** r = { x, y, w, h, lockAxis (1 x, 2 y, 3 both), anchorX, anchorY, zoom, weight }. Copied. */
    addRegion(r) {
      if (regionN >= MAX_REGIONS) return -1;
      const d = regions[regionN];
      d.on = true; d.x = r.x; d.y = r.y; d.w = r.w; d.h = r.h; d.lockAxis = r.lockAxis | 0;
      d.anchorX = r.anchorX; d.anchorY = r.anchorY; d.zoom = r.zoom || 1; d.weight = r.weight === undefined ? 1 : r.weight;
      return regionN++;
    },
    /** Returns a cue id, or -1 when the table is full. */
    addCue(x, y, inner, outer, strength) {
      for (let i = 0; i < MAX_CUES; i++) {
        const o = i * 6;
        if (cue[o + 5] !== 0) continue;
        cue[o] = x; cue[o + 1] = y; cue[o + 2] = inner; cue[o + 3] = outer > inner ? outer : inner + 1; cue[o + 4] = strength; cue[o + 5] = 1;
        return i;
      }
      return -1;
    },
    removeCue(id) { if (id >= 0 && id < MAX_CUES) cue[id * 6 + 5] = 0; },
    /** Drops regions and cues (room swap). */
    clearRegions() { regionN = 0; cue.fill(0); },

    /**
     * Fills a View for the renderer: camX, camY (top-left of the view in level px), camInt, camFrac, zoom.
     * `alpha` interpolates between the last two ticks.
     */
    snapshot(out, alpha) {
      let fx = S[PFX] + (S[FX] - S[PFX]) * alpha, fy = S[PFY] + (S[FY] - S[PFY]) * alpha;
      const tr = S[TRAUMA];
      if (tr > 0) {
        const p = tr * tr, t = (S[TICK] + alpha) * (COMBAT.shakeHz / TICK_RATE);
        fx += COMBAT.shakeMaxX * p * noise1(17, t);
        fy += COMBAT.shakeMaxY * p * noise1(53, t);
      }
      fx += S[BUMPX]; fy += S[BUMPY];
      const camX = fx - VW * 0.5, camY = fy - VH * 0.5;
      out.camX = camX; out.camY = camY;
      out.camIntX = Math.floor(camX); out.camIntY = Math.floor(camY);
      out.camFracX = camX - out.camIntX; out.camFracY = camY - out.camIntY;
      out.zoom = (S[PZOOM] + (S[ZOOM] - S[PZOOM]) * alpha) * (1 + S[ZBUMP]);
    },
  };
  return cam;
}
