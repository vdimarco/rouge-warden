// Hero clips for the three views. Plain data built with small helpers. Frame rates and events come
// from RIG.md section 4. The light attack follows the engine-animation spec: the hit window opens at
// frame 4, closes at frame 7, and recovery ends at frame 15.
//
// Rotation sign (all views): counter-clockwise from the bone rest direction is positive.
// A leg rest points down, so a positive thigh angle swings the foot forward.
// A torso rest points up, so a negative torso angle leans forward.

// Close a loop: copy the first key to frame `frames`.
const loop = (frames, keys) => [...keys, { ...keys[0], f: frames }];

// A key at frame f with bone channels b, params p.
const K = (f, b, p, e) => ({ f, b, ...(p ? { p } : {}), ...(e ? { e } : {}) });

// Side and 3d share bone meaning. 3d rotates about x (pitch) for the same motions.
function bodyClips(view) {
  const is3 = view === '3d';
  const N = is3 ? 'L' : 'Near', F = is3 ? 'R' : 'Far';
  const R = (v) => (is3 ? { rx: v } : v);
  const hip = (y) => [0, y];
  const legs = (a, b, c, d) => ({ ['thigh' + N]: R(a), ['shin' + N]: R(b), ['thigh' + F]: R(c), ['shin' + F]: R(d) });
  const body = (torso, head, hy) => ({ torso: R(torso), head: is3 ? { rx: head } : head, hip: hip(hy) });
  // With no side the weapon is held in both hands, so the near arm shows in front of the torso.
  const arm = (up, fore, side) => (side ? { ['upperArm' + side]: R(up), ['foreArm' + side]: R(fore) } : { upperArmR: R(up), foreArmR: R(fore), upperArmL: R(up), foreArmL: R(fore) });
  const swap = (b) => {
    const o = { ...b };
    const a = ['thigh', 'shin'];
    for (const n of a) { const x = b[n + N], y = b[n + F]; o[n + N] = y; o[n + F] = x; }
    return o;
  };
  const m = (...parts) => Object.assign({}, ...parts);
  const ARMED = { armed: 1 };
  const roll = (v) => (is3 ? { rx: v } : { rz: v });

  const run0 = m(legs(32, -8, -28, -45), body(-4, 1, -0.5));
  const run1 = m(legs(18, -25, -38, -60), body(-5, 0, -1.2));
  const run2 = m(legs(0, -50, -15, -10), body(-4, -1, -0.2));

  const clips = [
    { id: 'idle', frames: 8, fps: 12, loop: true, keys: loop(8, [
      K(0, m(legs(0, 0, 0, 0), body(0, 0, 0)), { armed: 0 }),
      K(4, m(legs(2, -4, -2, -2), body(1, 2, -0.5)), null, 'io'),
    ]) },
    { id: 'run', frames: 6, fps: 24, loop: true, events: [{ f: 0, e: 'step' }, { f: 3, e: 'step' }], keys: loop(6, [
      K(0, run0), K(1, run1), K(2, run2), K(3, swap(run0)), K(4, swap(run1)), K(5, swap(run2)),
    ]) },
    { id: 'run_start', frames: 3, fps: 24, loop: false, keys: [
      K(0, m(legs(0, 0, 0, 0), body(0, 0, 0))),
      K(3, m(legs(26, -10, -20, -40), body(-5, 1, -0.8)), null, 'out'),
    ] },
    { id: 'run_stop', frames: 3, fps: 24, loop: false, keys: [
      K(0, m(legs(30, -10, -25, -40), body(-5, 1, -0.6))),
      K(2, m(legs(14, -8, -14, -10), body(3, 2, -0.8)), null, 'out'),
      K(3, m(legs(0, 0, 0, 0), body(0, 0, 0)), null, 'out'),
    ] },
    { id: 'jump_up', frames: 3, fps: 12, loop: false, keys: [
      K(0, m(legs(0, 0, 0, 0), body(0, 0, -1)), { armed: 0 }),
      K(1, m(legs(10, -20, -5, -10), body(-3, -3, 0.5)), null, 'out'),
      K(3, m(legs(22, -48, -8, -20), body(-4, -4, 1)), null, 'out'),
    ] },
    { id: 'jump_apex', frames: 2, fps: 12, loop: true, keys: loop(2, [
      K(0, m(legs(24, -52, -8, -24), body(-3, -2, 1))),
      K(1, m(legs(20, -45, -4, -18), body(-2, 0, 0.6)), null, 'io'),
    ]) },
    { id: 'fall', frames: 2, fps: 12, loop: true, keys: loop(2, [
      K(0, m(legs(8, -12, -10, -6), body(2, 3, 0.4))),
      K(1, m(legs(12, -8, -14, -4), body(3, 4, 0.8)), null, 'io'),
    ]) },
    { id: 'land', frames: 4, fps: 30, loop: false, events: [{ f: 0, e: 'dust' }], keys: [
      K(0, m(legs(30, -70, 24, -60), body(-6, 4, -2))),
      K(2, m(legs(22, -50, 16, -40), body(-4, 2, -1.5)), null, 'out'),
      K(4, m(legs(0, 0, 0, 0), body(0, 0, 0)), null, 'out'),
    ] },
    { id: 'air_hop', frames: 6, fps: 30, loop: false, keys: [
      K(0, m(legs(10, -20, -5, -10), body(-2, 0, -0.5))),
      K(2, m(legs(42, -75, 36, -70), body(-8, -4, 1)), null, 'out'),
      K(4, m(legs(40, -72, 34, -66), body(-6, -3, 0.5))),
      K(6, m(legs(20, -40, 10, -25), body(-3, 0, 0)), null, 'io'),
    ] },
    { id: 'roll', frames: 12, fps: 30, loop: false, events: [{ f: 2, e: 'iframes_on' }, { f: 7, e: 'iframes_off' }], keys: [
      K(0, m(legs(0, 0, 0, 0), body(0, 0, 0), { hip: { y: 0, ...roll(0) } })),
      K(2, m(legs(40, -75, 40, -75), body(-10, -10, -1.5), { hip: { y: -1.5, ...roll(-60) } }), null, 'out'),
      K(7, m(legs(46, -78, 46, -78), body(-10, -10, -1.5), { hip: { y: -1.5, ...roll(-250) } })),
      K(12, m(legs(0, 0, 0, 0), body(0, 0, 0), { hip: { y: 0, ...roll(-360) } }), null, 'out'),
    ] },
    { id: 'attack1', frames: 15, fps: 30, loop: false, events: [{ f: 4, e: 'hit_on' }, { f: 7, e: 'hit_off' }, { f: 9, e: 'cancel_window' }], keys: [
      K(0, m(arm(-70, 20), legs(0, 0, 0, 0), body(4, 0, 0)), ARMED),
      K(2, m(arm(-100, 40), legs(-6, -10, 8, -10), body(7, 2, -0.5)), ARMED, 'out'),
      K(4, m(arm(40, 10), legs(16, -8, -20, -12), body(-8, -2, -0.5)), ARMED, 'in'),
      K(7, m(arm(100, 5), legs(20, -10, -24, -14), body(-11, -4, -0.8)), ARMED),
      K(10, m(arm(70, 20), legs(12, -6, -14, -8), body(-6, -2, -0.4)), ARMED, 'io'),
      K(13, m(arm(20, 10), legs(3, 0, -3, 0), body(-1, 0, 0)), ARMED, 'io'),
      K(15, m(arm(0, 0), legs(0, 0, 0, 0), body(0, 0, 0)), { armed: 0 }, 'io'),
    ] },
    { id: 'attack2', frames: 15, fps: 30, loop: false, events: [{ f: 4, e: 'hit_on' }, { f: 7, e: 'hit_off' }, { f: 9, e: 'cancel_window' }], keys: [
      K(0, m(arm(105, 30), legs(10, -6, -10, -6), body(-4, 0, 0)), ARMED),
      K(2, m(arm(125, 50), legs(-4, -8, 6, -8), body(5, 2, -0.5)), ARMED, 'out'),
      K(4, m(arm(30, 10), legs(18, -8, -22, -12), body(-9, -3, -0.6)), ARMED, 'in'),
      K(7, m(arm(-40, 5), legs(22, -10, -26, -14), body(-11, -4, -0.9)), ARMED),
      K(10, m(arm(-10, 15), legs(12, -6, -14, -8), body(-6, -2, -0.4)), ARMED, 'io'),
      K(13, m(arm(0, 10), legs(3, 0, -3, 0), body(-1, 0, 0)), ARMED, 'io'),
      K(15, m(arm(0, 0), legs(0, 0, 0, 0), body(0, 0, 0)), { armed: 0 }, 'io'),
    ] },
    { id: 'attack3', frames: 14, fps: 30, loop: false, events: [{ f: 5, e: 'hit_on' }, { f: 9, e: 'hit_off' }], keys: [
      K(0, m(arm(-80, 20), legs(-8, -6, 10, -6), body(6, 0, -0.5)), ARMED),
      K(3, m(arm(-130, 60), legs(-14, -14, 14, -14), body(10, 4, -1.2)), ARMED, 'out'),
      K(5, m(arm(20, 10), legs(22, -12, -28, -16), body(-9, -3, -1)), ARMED, 'in'),
      K(9, m(arm(120, 5), legs(26, -12, -32, -18), body(-12, -5, -1.2)), ARMED),
      K(12, m(arm(60, 20), legs(10, -6, -12, -8), body(-5, -2, -0.4)), ARMED, 'io'),
      K(14, m(arm(0, 0), legs(0, 0, 0, 0), body(0, 0, 0)), { armed: 0 }, 'io'),
    ] },
    { id: 'parry', frames: 8, fps: 30, loop: false, events: [{ f: 1, e: 'parry_on' }, { f: 5, e: 'parry_off' }], keys: [
      K(0, m(arm(20, 40), legs(0, 0, 0, 0), body(0, 0, 0)), ARMED),
      K(1, m(arm(85, 100), legs(8, -6, -8, -6), body(-3, -2, -0.5)), ARMED, 'out'),
      K(5, m(arm(80, 95), legs(8, -6, -8, -6), body(-3, -2, -0.5)), ARMED),
      K(8, m(arm(0, 0), legs(0, 0, 0, 0), body(0, 0, 0)), { armed: 0 }, 'io'),
    ] },
    { id: 'skill_cast', frames: 12, fps: 30, loop: false, keys: [
      K(0, m(arm(0, 0, 'R'), arm(0, 0, 'L'), legs(0, 0, 0, 0), body(0, 0, 0)), ARMED),
      K(4, m(arm(95, 20, 'R'), arm(95, 20, 'L'), legs(6, -6, -6, -6), body(-4, -3, -0.6)), ARMED, 'out'),
      K(8, m(arm(100, 10, 'R'), arm(100, 10, 'L'), legs(6, -6, -6, -6), body(-5, -3, -0.6)), ARMED),
      K(12, m(arm(0, 0, 'R'), arm(0, 0, 'L'), legs(0, 0, 0, 0), body(0, 0, 0)), { armed: 0 }, 'io'),
    ] },
    { id: 'wall_cling', frames: 2, fps: 12, loop: true, note: 'needs the wall-cling ability', keys: loop(2, [
      K(0, m(legs(20, -40, 10, -30), body(6, 4, -0.5), arm(150, 20, 'R'), arm(150, 20, 'L')), { armed: 1 }),
      K(1, m(legs(22, -42, 12, -32), body(7, 5, -0.8), arm(152, 22, 'R'), arm(152, 22, 'L')), { armed: 1 }, 'io'),
    ]) },
    { id: 'hurt', frames: 6, fps: 30, loop: false, keys: [
      K(0, m(legs(0, 0, 0, 0), body(0, 0, 0)), { armed: 0 }),
      K(1, m(legs(-10, -10, 12, -14), body(11, 14, -1)), null, 'out'),
      K(4, m(legs(-6, -6, 8, -8), body(8, 10, -0.6)), null, 'io'),
      K(6, m(legs(0, 0, 0, 0), body(0, 0, 0)), null, 'io'),
    ] },
    { id: 'die', frames: 14, fps: 24, loop: false, note: 'carrier is scrapped; parts scatter as debris', keys: [
      K(0, m(legs(0, 0, 0, 0), body(0, 0, 0)), { armed: 0 }),
      K(3, m(legs(-20, -30, 20, -40), body(11, 14, -1)), null, 'out'),
      K(8, m(legs(-40, -60, 40, -70), body(12, 15, -2)), null, 'in'),
      K(14, m(legs(-48, -78, 48, -78), body(12, 15, -2)), null, 'out'),
    ] },
    { id: 'print_in', frames: 12, fps: 24, loop: false, note: 'carrier prints in at a port, built line by line', keys: [
      K(0, m(legs(0, 0, 0, 0), body(0, 0, 1)), { armed: 0, ...(is3 ? {} : { squashY: 0.6 }) }),
      K(8, m(legs(0, 0, 0, 0), body(0, 0, 1)), is3 ? undefined : { squashY: 1 }, 'out'),
      K(12, m(legs(0, 0, 0, 0), body(0, 0, 0)), null, 'out'),
    ] },
  ];
  if (is3) {
    clips.splice(clips.findIndex((c) => c.id === 'run'), 1);
    clips.splice(2, 0, { ...walkFrom(clips, 'run'), id: 'walk' });
    clips.push({ id: 'hop', frames: 8, fps: 30, loop: false, events: [{ f: 0, e: 'dust' }], keys: [
      K(0, m(legs(0, 0, 0, 0), body(0, 0, -1.5))),
      K(3, m(legs(20, -45, 14, -40), body(-5, -2, 1)), null, 'out'),
      K(8, m(legs(0, 0, 0, 0), body(0, 0, 0)), null, 'out'),
    ] });
  }
  return clips;
}

// 3d has no run: it walks. The walk reuses the run poses at a smaller swing.
function walkFrom() {
  const N = 'L', F = 'R';
  const R = (v) => ({ rx: v });
  const legs = (a, b, c, d) => ({ ['thigh' + N]: R(a), ['shin' + N]: R(b), ['thigh' + F]: R(c), ['shin' + F]: R(d) });
  const body = (t, h, y) => ({ torso: R(t), head: R(h), hip: [0, y] });
  const m = (...p) => Object.assign({}, ...p);
  const w0 = m(legs(26, -6, -24, -36), body(-3, 0, -0.5));
  const w1 = m(legs(14, -20, -30, -50), body(-3, 0, -1));
  const w2 = m(legs(0, -42, -12, -8), body(-3, 0, -0.2));
  const swapw = (b) => ({ ...b, thighL: b.thighR, thighR: b.thighL, shinL: b.shinR, shinR: b.shinL });
  return { frames: 6, fps: 24, loop: true, events: [{ f: 0, e: 'step' }, { f: 3, e: 'step' }], keys: loop(6, [
    K(0, w0), K(1, w1), K(2, w2), K(3, swapw(w0)), K(4, swapw(w1)), K(5, swapw(w2)),
  ]) };
}

// Top-down hero. Pads shuffle in and out by at most 1 px. Arms swing in the ground plane (yaw).
function topClips() {
  const pads = (a) => ({ footFL: [a, 0], footFR: [a, 0], footBL: [-a, 0], footBR: [-a, 0] });
  const padsWalk = (a, b) => ({ footFL: [a, 0], footBR: [-a, 0], footFR: [b, 0], footBL: [-b, 0] });
  const body = (torso, head) => ({ torso, head });
  const arm = (up, fore, side = 'R') => ({ ['upperArm' + side]: up, ['foreArm' + side]: fore });
  const m = (...p) => Object.assign({}, ...p);
  const ARMED = { armed: 1 };
  const z = { footFL: [0, 0], footFR: [0, 0], footBL: [0, 0], footBR: [0, 0] };
  return [
    { id: 'idle', frames: 6, fps: 12, loop: true, keys: loop(6, [
      K(0, m(z, body(0, 0), { hip: [0, 0] }), { armed: 0, leanPx: 0.33 }),
      K(3, m(z, body(1, 2), { hip: [0, 0] }), null, 'io'),
    ]) },
    { id: 'walk', frames: 6, fps: 24, loop: true, events: [{ f: 0, e: 'step' }, { f: 3, e: 'step' }], keys: loop(6, [
      K(0, m(padsWalk(1, -1), body(2, 0), { hip: [0, 0] })),
      K(1, m(padsWalk(0.5, -0.5), body(1, 0)), null, 'io'),
      K(2, m(padsWalk(0, 0), body(0, 0))),
      K(3, m(padsWalk(-1, 1), body(-2, 0))),
      K(4, m(padsWalk(-0.5, 0.5), body(-1, 0)), null, 'io'),
      K(5, m(padsWalk(0, 0), body(0, 0))),
    ]) },
    { id: 'roll', frames: 12, fps: 30, loop: false, events: [{ f: 2, e: 'iframes_on' }, { f: 7, e: 'iframes_off' }], keys: [
      K(0, m(z, { hip: { r: 0 } }), { shadowScale: 1 }),
      K(6, m(pads(0.5), { hip: { r: -180 } }), { shadowScale: 0.85 }),
      K(12, m(z, { hip: { r: -360 } }), { shadowScale: 1 }),
    ] },
    { id: 'attack1', frames: 15, fps: 30, loop: false, events: [{ f: 4, e: 'hit_on' }, { f: 7, e: 'hit_off' }, { f: 9, e: 'cancel_window' }], keys: [
      K(0, m(arm(-60, 20), body(10, 4), pads(0)), ARMED),
      K(2, m(arm(-90, 40), body(18, 8), pads(0.5)), ARMED, 'out'),
      K(4, m(arm(10, 10), body(-10, -4), pads(1)), ARMED, 'in'),
      K(7, m(arm(70, 5), body(-22, -10), pads(1)), ARMED),
      K(10, m(arm(40, 20), body(-10, -4), pads(0.5)), ARMED, 'io'),
      K(15, m(arm(0, 0), body(0, 0), pads(0)), { armed: 0 }, 'io'),
    ] },
    { id: 'attack2', frames: 15, fps: 30, loop: false, events: [{ f: 4, e: 'hit_on' }, { f: 7, e: 'hit_off' }, { f: 9, e: 'cancel_window' }], keys: [
      K(0, m(arm(70, 20), body(-10, -4), pads(0)), ARMED),
      K(2, m(arm(95, 40), body(-18, -8), pads(0.5)), ARMED, 'out'),
      K(4, m(arm(-10, 10), body(10, 4), pads(1)), ARMED, 'in'),
      K(7, m(arm(-70, 5), body(22, 10), pads(1)), ARMED),
      K(10, m(arm(-40, 20), body(10, 4), pads(0.5)), ARMED, 'io'),
      K(15, m(arm(0, 0), body(0, 0), pads(0)), { armed: 0 }, 'io'),
    ] },
    { id: 'attack3', frames: 14, fps: 30, loop: false, events: [{ f: 5, e: 'hit_on' }, { f: 9, e: 'hit_off' }], keys: [
      K(0, m(arm(-80, 20), body(14, 6), pads(0)), ARMED),
      K(3, m(arm(-120, 60), body(26, 14), pads(0.5)), ARMED, 'out'),
      K(5, m(arm(0, 10), body(-10, -4), pads(1)), ARMED, 'in'),
      K(9, m(arm(100, 5), body(-28, -14), pads(1)), ARMED),
      K(12, m(arm(50, 20), body(-10, -4), pads(0.5)), ARMED, 'io'),
      K(14, m(arm(0, 0), body(0, 0), pads(0)), { armed: 0 }, 'io'),
    ] },
    { id: 'parry', frames: 8, fps: 30, loop: false, events: [{ f: 1, e: 'parry_on' }, { f: 5, e: 'parry_off' }], keys: [
      K(0, m(arm(20, 40), body(0, 0), pads(0)), ARMED),
      K(1, m(arm(10, 110), body(-6, -4), pads(0.5)), ARMED, 'out'),
      K(5, m(arm(10, 100), body(-6, -4), pads(0.5)), ARMED),
      K(8, m(arm(0, 0), body(0, 0), pads(0)), { armed: 0 }, 'io'),
    ] },
    { id: 'skill_cast', frames: 12, fps: 30, loop: false, keys: [
      K(0, m(arm(0, 0, 'R'), arm(0, 0, 'L'), body(0, 0), pads(0)), ARMED),
      K(4, m(arm(30, 20, 'R'), arm(-30, 20, 'L'), body(-4, 0), pads(0.5)), ARMED, 'out'),
      K(8, m(arm(30, 10, 'R'), arm(-30, 10, 'L'), body(-4, 0), pads(0.5)), ARMED),
      K(12, m(arm(0, 0, 'R'), arm(0, 0, 'L'), body(0, 0), pads(0)), { armed: 0 }, 'io'),
    ] },
    { id: 'hurt', frames: 6, fps: 30, loop: false, keys: [
      K(0, m(z, body(0, 0)), { armed: 0 }),
      K(1, m(pads(1), body(-14, -20)), null, 'out'),
      K(6, m(z, body(0, 0)), null, 'io'),
    ] },
    { id: 'die', frames: 14, fps: 24, loop: false, keys: [
      K(0, m(z, body(0, 0)), { armed: 0 }),
      K(5, m(pads(1), body(-25, -40)), null, 'out'),
      K(14, m(pads(1), body(-30, -45), { hip: { r: -120 } }), null, 'out'),
    ] },
    { id: 'print_in', frames: 12, fps: 24, loop: false, keys: [
      K(0, m(pads(1), body(0, 0)), { armed: 0, leanPx: 0 }),
      K(8, m(z, body(0, 0)), { leanPx: 0.33 }, 'out'),
      K(12, m(z, body(0, 0)), null),
    ] },
  ];
}

export const HERO_SIDE_CLIPS = bodyClips('side');
export const HERO_3D_CLIPS = bodyClips('3d');
export const HERO_TOP_CLIPS = topClips();
