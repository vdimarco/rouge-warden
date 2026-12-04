// Side controller. 60 Hz, one step per tick. Numbers: docs/DEADCELLS.md section 4.
// Position is integer px (feet, centre x) plus a float remainder kept in the box.

import { createEvents } from '../core/events.js';
import { approach } from './util.js';

// Round 3 (audit A2): the hero is 20 px wide and about 34 px tall with the antenna. The collider is 14 x 28.
// Every length and speed is the round 2 value times 1.4. Gravity is times 1.4 too, so all times stay the same.
// The frame counts (coyote, buffer, roll, i-frames) did not change. Tiles stay 16 px.
export const SIDE = Object.freeze({
  w: 14, h: 28,
  run: 189, accel: 2100, stop: 2520, airMult: 0.65,
  gravUp: 1890, gravDownMul: 1.15, maxFall: 336, fastFall: 462,
  hang: 0.5, hangSpeed: 84,
  jump: 259, varJump: 12, hop: 207, hops: 1,
  coyote: 6, buffer: 6,
  rollFrames: 24, rollSpeed: 280, rollTailFrom: 16, rollTailSpeed: 84,
  iframeFrom: 3, iframeTo: 15, rollCool: 9, hurtFrames: 30,
  cornerUp: 8, ledgeSide: 6,
  clingSlide: 42, kickFrames: 8, kickSpeed: 210,
  dropFrames: 12, dropSpeed: 84,
  hopNearBase: 10, hopNearMax: 34,   // px: a press this near the floor while falling waits for the landing
});

// Roll speed at roll tick t (1..rollFrames).
export function sideRollSpeed(t, P = SIDE) {
  if (t <= P.rollTailFrom) return P.rollSpeed;
  const k = (t - P.rollTailFrom) / (P.rollFrames - P.rollTailFrom);
  return P.rollSpeed + (P.rollTailSpeed - P.rollSpeed) * k;
}

export function createSideController(opts = {}) {
  const P = { ...SIDE, ...(opts.params || {}) };
  const events = createEvents();
  const abilities = { cling: false, ...(opts.abilities || {}) };
  const halfW = P.w >> 1;
  const box = { x: 0, y: 0, w: P.w, h: P.h, remX: 0, remY: 0 };

  const state = {
    x: 0, y: 0, vx: 0, vy: 0, facing: 1, ground: false,
    coyote: 0, jumpBuf: 0, rolling: false, rollT: 0, iframes: false,
    hopsLeft: P.hops, squash: { x: 1, y: 1 }, dropT: 0, hp: opts.hp ?? 100,
    px: 0, py: 0, cling: 0, hurtT: 0, rollCool: 0, kickT: 0, varT: 0, varSpeed: 0, hazard: false,
  };
  const ctrl = { state, events, abilities, moveMul: 1, box };

  function place(x, y) {
    box.x = x - halfW; box.y = y - P.h;
    state.x = x; state.y = y;
  }
  ctrl.spawn = (x, y) => {
    place(Math.round(x), Math.round(y));
    box.remX = 0; box.remY = 0;
    state.px = state.x; state.py = state.y;
    Object.assign(state, {
      vx: 0, vy: 0, ground: false, coyote: 0, jumpBuf: 0, rolling: false, rollT: 0, iframes: false,
      hopsLeft: P.hops, dropT: 0, cling: 0, hurtT: 0, rollCool: 0, kickT: 0, varT: 0,
    });
    state.squash.x = 1; state.squash.y = 1;
  };

  // Call when an enemy hit lands. Returns true if damage was taken.
  ctrl.hurt = (amount) => {
    if (state.iframes) return false;
    state.hp -= amount;
    state.hurtT = P.hurtFrames;
    state.iframes = true;
    return true;
  };

  function startJump(speed, kind) {
    state.vy = -speed; state.varT = P.varJump; state.varSpeed = speed;
    state.coyote = 0; state.jumpBuf = 0;
    state.squash.x = 0.75; state.squash.y = 1.25;
    state.ground = false;
    events.emit(kind, { x: state.x, y: state.y });
  }

  ctrl.step = (input, world, dt = 1 / 60) => {
    state.px = state.x; state.py = state.y;
    const ax = input.axis('left', 'right');
    const down = input.down('down');
    const held = input.down('jump');
    if (input.pressed('jump')) state.jumpBuf = P.buffer;

    // Ground now. A body that moves up is not on the ground.
    const wasGround = state.vy >= 0 && world.supported(box, state.dropT > 0);
    state.ground = wasGround;
    if (wasGround) {
      state.coyote = P.coyote;
      state.hopsLeft = P.hops;
      state.vy = 0;
    }
    state.cling = 0;
    if (!wasGround && abilities.cling && ax !== 0 && state.vy >= 0 && !state.rolling) {
      if (world.rectHits(ax > 0 ? box.x + box.w : box.x - 1, box.y + 2, 1, box.h - 4)) state.cling = ax;
    }

    // Jump decisions. Ground jump, then wall kick, then air hop.
    let jumped = false;
    if (state.jumpBuf > 0 && !state.rolling) {
      if (wasGround && down && world.onOneWayOnly(box)) {
        state.dropT = P.dropFrames; state.jumpBuf = 0; state.vy = P.dropSpeed; state.ground = false;
        input.consume('jump');
      } else if (wasGround || state.coyote > 0) {
        input.consume('jump');
        startJump(P.jump, 'jump'); jumped = true;
      } else if (state.cling) {
        input.consume('jump');
        state.vx = -state.cling * P.kickSpeed; state.kickT = P.kickFrames;
        state.facing = -state.cling;
        startJump(P.jump, 'wall');
        state.cling = 0; jumped = true;
      } else if (input.pressed('jump') && state.hopsLeft > 0) {
        const reach = Math.min(P.hopNearMax, state.vy * 0.1 + P.hopNearBase);
        const near = state.vy > 0 && world.groundDistance(box, Math.ceil(reach), state.dropT > 0) >= 0;
        if (!near) {
          input.consume('jump');
          state.hopsLeft--;
          startJump(P.hop, 'hop'); jumped = true;
        }
      }
    }

    // Roll.
    if (state.rollCool > 0 && !state.rolling) state.rollCool--;
    if (!state.rolling && state.rollCool === 0 && state.ground && !jumped && input.buffered('roll')) {
      input.consume('roll');
      state.rolling = true; state.rollT = 0;
      if (ax !== 0) state.facing = ax;
      events.emit('roll', { x: state.x, y: state.y, facing: state.facing });
    }
    if (state.rolling) {
      state.rollT++;
      if (state.rollT > P.rollFrames) {
        state.rolling = false; state.rollT = 0; state.rollCool = P.rollCool;
        state.vx = state.facing * P.rollTailSpeed;
      } else {
        state.vx = state.facing * sideRollSpeed(state.rollT, P);
      }
    }

    // Run.
    if (!state.rolling) {
      if (state.kickT > 0) {
        state.kickT--;
      } else {
        const speed = P.run * ctrl.moveMul;
        const target = ax * speed;
        const turning = ax !== 0 && state.vx !== 0 && Math.sign(state.vx) !== ax;
        let a = ax === 0 || turning ? P.stop : P.accel;
        if (Math.abs(state.vx) > speed && Math.sign(state.vx) === ax) a = P.stop;
        if (!state.ground) a *= P.airMult;
        state.vx = approach(state.vx, target, a * dt);
        if (ax !== 0) state.facing = ax;
      }
    }

    // Gravity and jump hold.
    if (!state.ground || jumped) {
      let g = P.gravUp * (state.vy > 0 ? P.gravDownMul : 1);
      if (held && Math.abs(state.vy) < P.hangSpeed) g *= P.hang;
      if (state.varT > 0) {
        if (held) { state.vy = -state.varSpeed; state.varT--; g = 0; } else state.varT = 0;
      }
      if (g > 0) {
        const cap = down ? P.fastFall : P.maxFall;
        if (state.vy > cap) state.vy = approach(state.vy, cap, P.stop * dt);
        else state.vy = Math.min(state.vy + g * dt, cap);
      }
      if (state.cling && state.vy > P.clingSlide) state.vy = P.clingSlide;
    }

    // Move.
    const preVy = state.vy;
    const r = world.sweep(box, state.vx * dt, state.vy * dt, {
      stick: state.ground && state.vy >= 0 && !jumped,
      skipOneWay: state.dropT > 0,
      cornerUp: P.cornerUp, ledgeSide: P.ledgeSide,
    });
    box.x = r.x; box.y = r.y; box.remX = r.remX; box.remY = r.remY;
    state.x = box.x + halfW; state.y = box.y + P.h;
    if (r.hitX) state.vx = 0;
    if (r.ceil) { state.vy = 0; state.varT = 0; }

    // Ground after the move. Land and run the buffered jump.
    const nowGround = state.vy >= 0 && world.supported(box, state.dropT > 0);
    if (nowGround && !wasGround) {
      if (preVy > 0) {
        state.squash.x = 1.25; state.squash.y = 0.75;
        events.emit('land', { vy: preVy, x: state.x, y: state.y });
      }
      state.hopsLeft = P.hops; state.vy = 0; state.coyote = P.coyote;
      if (state.jumpBuf > 0 && !state.rolling) {
        input.consume('jump');
        startJump(P.jump, 'jump');
        state.ground = false;
      } else state.ground = true;
    } else if (nowGround) {
      state.ground = true; state.vy = 0;
    } else {
      state.ground = false;
      if (!wasGround) state.coyote = Math.max(0, state.coyote - 1);
    }
    if (state.dropT > 0) state.dropT--;
    if (state.jumpBuf > 0) state.jumpBuf--;
    if (state.hurtT > 0) state.hurtT--;
    state.hazard = world.hazardHits(box.x, box.y, box.w, box.h);

    // I-frames from the roll window or a recent hit.
    state.iframes = (state.rolling && state.rollT >= P.iframeFrom && state.rollT <= P.iframeTo) || state.hurtT > 0;

    // Squash goes back to 1 at 4 per second.
    const sq = state.squash, ds = 4 * dt;
    sq.x = approach(sq.x, 1, ds); sq.y = approach(sq.y, 1, ds);
  };

  return ctrl;
}
