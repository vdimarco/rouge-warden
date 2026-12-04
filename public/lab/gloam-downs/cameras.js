// Gloam Downs: the run's two cameras on top of play.js's follow camera. No DOM, so Node tests use it as it is
// (qa/lab/gloam-downs-camera.test.mjs).
// - The combat camera turns the view toward a foe when the player has not turned it for a while (spec "Combat camera").
// - The boss camera frames the lamplighter and the boss together in the arena (spec "Boss camera"); stage 3 wires it to the boss.
// Both plug into follow(s, dt, inp, turn) through its turn hook, so the player's look input wins on the same step, and both keep the
// follow camera's walls: they come no nearer than a wall lets them, and rise over a hill first.
//
// The foes report themselves through one function, foes(): the awake foes as { id, x, y, z, home, range }. home is true while the foe
// stands at home or walks home. range is how near the lamplighter must be for the combat camera to take it: 10 m, or (stage 3) Infinity
// for the boss while the fight has started, the boss is up and the lamplighter is outside the arena within 16 m of its centre. Until the
// foes land, the training posts and the lineup figures stand in.
import { makeCamera as viewCamera } from './ink/webgl/view.mjs';
import { autoTurn, damp } from './play.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// the camera yaw whose forward direction is the world direction (dx, dz): the renderer's eye sits at +(sin yaw, cos yaw) from the aim
const yawFor = (dx, dz) => Math.atan2(-dx, -dz);
/* the yaw difference, seen from the lamplighter at s: the angle from the view's forward direction to the direction to p, signed so that
   adding it to the yaw faces p. Seen from the eye it would be smaller: at 390x844 the view was only about ±9° wide */
export const yawDiff = (yaw, s, p) => wrap(yawFor(p.x - s.x, p.z - s.z) - yaw);
const flat = (s, p) => Math.hypot(p.x - s.x, p.z - s.z);
/* the page's targets (training posts, the foes that the foes part hands the page, the boss) as the combat camera's foes: the live ones
   that are not asleep. A target may say home (at home or walking home) and range (default 10 m) */
export const asFoes = targets => targets.filter(t => t.alive !== false && t.awake !== false)
  .map(t => ({ id: t.id, x: t.x, y: t.y, z: t.z, home: !!t.home, range: t.range }));

/* ---------------- the combat camera ----------------
   Its foe is the nearest awake foe in range that is not home and not walking home. It keeps that foe until another is 1.5 m nearer, or
   its foe goes out, goes home or out of range. With no such foe the explorer's swing applies. After 2 s with no look input it turns
   the yaw toward its foe at no more than 0.6 rad/s, and stops at a yaw difference of 20°. Look input wins on the same step, and with
   reduced motion, while the mouse is taken or while a move across the view is held (play.js autoTurn) it never turns. The turn eases
   in and out (John Nesky, "50 Game Camera Mistakes": no camera move starts or stops at full speed): its rate builds at no more than
   `acc` rad/s², and slows at that rate so it comes to rest at the stop (it went from 0 to 0.6 rad/s in one step, and stopped dead). */
export const COMBAT = { wait: 2.0, rate: 0.6, stop: 20 * DEG, range: 10, keep: 1.5, held: 20 * DEG, acc: 3 };
/* the rate of an auto-turn this step: toward `rate`, built at no more than acc rad/s², and no faster than lets it stop at the stop with
   `left` rad still to turn, a step at a time (v² = 2·acc·left, for steps of dt) */
export const easeTurn = (v, rate, acc, left, dt) => {
  const h = acc * dt / 2;
  return Math.max(0, Math.min(rate, v + acc * dt, Math.sqrt(2 * acc * Math.max(0, left) + h * h) - h));
};
export function makeCombat({ foes = () => [], still = false, P = COMBAT } = {}) {
  const m = { foe: null, turning: false, rate: 0 };
  function pick(s) {
    const list = foes().filter(f => !f.home && flat(s, f) <= (f.range ?? P.range));
    if (!list.length) return (m.foe = null);
    let best = list[0];
    for (const f of list) if (flat(s, f) < flat(s, best)) best = f;
    const kept = m.foe && list.find(f => f.id === m.foe.id);
    return (m.foe = kept && flat(s, best) > flat(s, kept) - P.keep ? kept : best);
  }
  // follow()'s turn hook: true when the combat camera takes the place of the explorer's swing this step
  function turn(c, s, dt, looked) {
    m.turning = false;
    const f = pick(s);
    if (!f) { m.rate = 0; return false; }
    if (still || looked || !autoTurn({ ...c, auto: true }, P.wait)) { m.rate = 0; return true; }
    const d = yawDiff(c.yaw, s, f);
    if (Math.abs(d) <= P.stop) { m.rate = 0; return true; }
    m.rate = easeTurn(m.rate, P.rate, P.acc ?? COMBAT.acc, Math.abs(d) - P.stop, dt);
    c.yaw += Math.sign(d) * Math.min(m.rate * dt, Math.abs(d) - P.stop);
    m.turning = c.turning = true;
    return true;
  }
  return { m, pick, turn, get foe() { return m.foe; }, get turning() { return m.turning; } };
}

/* ---------------- a move while a camera turns ----------------
   While the combat camera or the boss camera turns by itself, a held move keeps the world direction it had when the turn started, so a
   player who runs away from a foe behind does not curve back into it as the view comes round. The hold ends when the stick or keys turn
   by more than 20° or are let go, or the player turns the view. yaw(inp, c) is the yaw that the held move reads this step, for the
   follow camera's state c (c.turning and c.from, set by follow() on the step before; c.idle 0 on a look input) */
export function makeMoveLock(P = COMBAT) {
  let lock = null;
  return {
    get lock() { return lock; },
    yaw(inp, c) {
      const mx = inp.mx || 0, mz = inp.mz || 0;
      if (Math.hypot(mx, mz) < 0.2 || c.idle === 0) { lock = null; return c.yaw; }
      const a = Math.atan2(mx, mz);
      if (lock && Math.abs(wrap(a - lock.a)) > P.held) lock = null;
      if (!lock && c.turning) lock = { yaw: c.from ?? c.yaw, a };
      return lock ? lock.yaw : c.yaw;
    }
  };
}

/* ---------------- the frame ----------------
   Where world points land on a w × h screen for a camera view, with the renderer's own maths (view.mjs): [x, y] in px, or null behind
   the eye */
export function projector(view, w, h) {
  const c = viewCamera({ radius: 60 }, { camera: view }, w, h), V = c.view, M = c.projection;
  const f = ([x, y, z]) => {
    const e0 = V[0] * x + V[4] * y + V[8] * z + V[12], e1 = V[1] * x + V[5] * y + V[9] * z + V[13];
    const e2 = V[2] * x + V[6] * y + V[10] * z + V[14], e3 = V[3] * x + V[7] * y + V[11] * z + V[15];
    const cw = M[3] * e0 + M[7] * e1 + M[11] * e2 + M[15] * e3;
    if (cw <= 1e-6) return null;
    const cx = M[0] * e0 + M[4] * e1 + M[8] * e2 + M[12] * e3, cy = M[1] * e0 + M[5] * e1 + M[9] * e2 + M[13] * e3;
    return [(cx / cw * 0.5 + 0.5) * w, (0.5 - cy / cw * 0.5) * h];
  };
  f.eye = c.eye;
  return f;
}
const inRect = ([x, y], [rx, ry, rw, rh]) => x >= rx && x <= rx + rw && y >= ry && y <= ry + rh;
/* Is the frame clear? The lamplighter's chest and the ground within 1.3 m of its feet are inside the screen and under no control; the
   boss's head, chest and feet are inside the middle 80% of the width, below the Lab bar row and under no control. screen: { w, h, bar,
   rects }: the Lab bar row's height and the rects of the touch buttons, the HUD and the tools, as [x, y, w, h] in px. ground(x, z) is
   the floor there (flat ground: 0) */
export function frameClear(pr, L, B, screen, ground = () => L.y) {
  const { w, h, bar = 52, rects = [] } = screen;
  const free = p => p && !rects.some(r => inRect(p, r));
  const on = p => p && p[0] >= 0 && p[0] <= w && p[1] >= 0 && p[1] <= h;
  for (let q = 0; q <= 16; q++) {
    const P = q < 16 ? [L.x + 1.3 * Math.cos(q * Math.PI / 8), 0, L.z + 1.3 * Math.sin(q * Math.PI / 8)] : [L.x, L.y + 0.9, L.z];
    if (q < 16) P[1] = ground(P[0], P[2]);
    const p = pr(P);
    if (!on(p) || p[1] < bar || !free(p)) return false;
  }
  for (const up of [3.4, 1.7, 0]) {
    const p = pr([B.x, B.y + up, B.z]);
    if (!p || p[0] < 0.1 * w || p[0] > 0.9 * w || p[1] < bar || p[1] > h || !free(p)) return false;
  }
  return true;
}

/* ---------------- the boss camera ----------------
   On while the fight has started, the boss is up and the lamplighter is within 7.0 m of the arena's centre, and also, out to 16 m from
   that centre, while an attack of the boss is under way (its marker stands or its shards fly): a lunge or lamp-shards that the player
   steps out of the arena from is watched to its end from the boss camera, not from a follow camera pressed against the grave stones
   south of the arena (from 7.5 m there it stood 0.5 m from the lamplighter, faded out whole). It aims at a point on the
   line from the lamplighter to the boss, 1.15 m up, and picks the smallest distance (from `least` to 24 m) and the aim nearest the
   lamplighter that keep the frame clear. Its own ease takes it there in 60 steps, and back to the follow camera in 60 steps when it goes
   off. After 0.6 s with no look input it turns toward the boss at up to 1.5 rad/s, and stops at a yaw difference of 15°, but not while
   the mouse is taken or a move across the view is held (play.js autoTurn), eased in and out as the combat camera's turn (BOSS.acc,
   0.2 s to full rate). A hill or a wall that would bring it nearer than it chose
   raises its pitch, eased, by the least that lets it stand at its distance (bossRaise), to a pitch of 1.1; what is still in the way
   brings the eye in at no more than 15 m/s and lets it back out at no more than 12 m/s (at once only to keep the eye out of the scenery). With reduced motion it does not turn, but it still aims and pulls back. */
export const BOSS = { on: 7.0, held: 16, wait: 0.6, rate: 1.5, stop: 15 * DEG, far: 24, least: 12, steps: 60, up: 1.15, slope: 1.1, rise: 0.05, aims: 0.8, acc: 7.5, pull: 15, back: 12, liftUp: 12, liftDown: 4, hide: 0.3, through: 1.0, step: 0.55 };
/* the raise of the pitch over what stands in the way: the least raise (in steps of 0.05, to a pitch of 1.1) at which the eye stands at
   its distance D and sees every point of marks (the boss's chest and feet, and the far points of its marker: a stone beside the eye can
   hide a shard ring without standing between the eye and the aim); failing that, the least at which it stands at D and sees the most of
   them; failing that, the raise that lets it stand farthest back. reach is play.js's camera reach, and sees(a, b) the sight test (none: every point is seen).
   look is a least pitch that the marker asks for (the lunge's lane, 0.6), where the search starts.
   Read from the layout's pitch and not from the raise of the step before, so the answer does not flick between two raises */
export function bossRaise(reach, aim, yaw, base, D, marks = [], sees = null, look = 0) {
  let best = { lift: 0, room: -1 }, far = null;
  for (let l = Math.max(0, Math.round((look - base) / BOSS.rise) * BOSS.rise); base + l <= BOSS.slope + 1e-6; l += BOSS.rise) {
    const p = base + l, room = reach(aim[0], aim[1], aim[2], yaw, p, D);
    if (room >= D - 0.1) {
      const eye = [aim[0] + Math.sin(yaw) * Math.cos(p) * D, aim[1] + Math.sin(p) * D, aim[2] + Math.cos(yaw) * Math.cos(p) * D];
      const seen = sees ? marks.filter(m => sees(eye, m)).length : marks.length;
      if (seen === marks.length) return { lift: l, room, seen: true };
      if (!far || seen > far.n) far = { lift: l, room, seen: false, n: seen };
    } else if (!far && room > best.room + 0.3) best = { lift: l, room };
  }
  return far || best;
}
// the least distance: the layout's follow distance, and never under 12 m
export const bossLeast = follow => Math.max(BOSS.least, follow);
export function bossFrame(L, B, yaw, view, screen, ground, least) {
  for (let D = least; D <= BOSS.far + 1e-6; D += 0.25)
    for (let k = 0; k <= BOSS.aims + 1e-6; k += 0.05) {
      const aim = [L.x + (B.x - L.x) * k, L.y + BOSS.up + (B.y - L.y) * k, L.z + (B.z - L.z) * k];
      const pr = projector({ ...view, target: aim, dist: D, yaw }, screen.w, screen.h);
      if (frameClear(pr, L, B, screen, ground)) return { dist: D, k, aim, clear: true };
    }
  const k = 0.3;
  return { dist: BOSS.far, k, aim: [L.x + (B.x - L.x) * k, L.y + BOSS.up + (B.y - L.y) * k, L.z + (B.z - L.z) * k], clear: false };
}
/* cam: a play.js follow camera; screen as for frameClear; boss(): null, or { x, y, z, up, started, busy, marks } for the boss (a stand-in
   in the tests; busy: an attack under way; marks are the far points of its marker, for the raise). sees(a, b): the sight test of the walk map (moves.js clearLine). centre: the arena's centre. step(s, dt, inp, view) takes the follow camera's view of this step and returns the view to draw */
export function makeBossCam(cam, { screen, boss = () => null, centre = [18, 0.68, -22], still = false, ground = null, sees = null } = {}) {
  const b = { on: false, w: 0, goal: null, cur: null, view: null, lift: 0, turning: false, n: 0, rate: 0, dist: null, hid: 0, yaw0: null, up: 0 };
  const live = s => {
    const B = boss();
    if (!B || !B.started || !B.up) return null;
    const d = Math.hypot(s.x - centre[0], s.z - centre[2]);
    return d <= BOSS.on || (B.busy && d <= BOSS.held) ? B : null;
  };
  // follow()'s turn hook while the fight is on: the boss camera's turn takes the place of the combat camera's
  function turn(c, s, dt, looked) {
    b.turning = false;
    const B = live(s);
    if (!B) { b.rate = 0; return false; }
    if (still || looked || !autoTurn({ ...c, auto: true }, BOSS.wait)) { b.rate = 0; return true; }
    const d = yawDiff(c.yaw, s, B);
    if (Math.abs(d) <= BOSS.stop) { b.rate = 0; return true; }
    b.rate = easeTurn(b.rate, BOSS.rate, BOSS.acc, Math.abs(d) - BOSS.stop, dt);
    c.yaw += Math.sign(d) * Math.min(b.rate * dt, Math.abs(d) - BOSS.stop);
    b.turning = c.turning = true;
    return true;
  }
  function step(s, dt, view) {
    const B = live(s), c = cam.c;
    b.on = !!B;
    // its own ease: in over 60 steps while on, back over 60 steps when off
    b.w = clamp(b.w + (B ? 1 : -1) * dt * 60 / BOSS.steps, 0, 1);
    // the frame, solved every 4th step; the camera's own aim and distance follow it at 5/s, so a new solution is never a jump
    if (B && (!b.goal || b.n++ % 4 === 0)) {
      const floor = ground || (() => s.y);
      b.goal = bossFrame({ x: s.x, y: s.y, z: s.z }, B, c.yaw, { pitch: c.base + b.lift, ...(c.fov ? { fov: c.fov } : {}) }, screen, floor, bossLeast(c.want));
    }
    if (B && !b.cur) b.cur = { aim: b.goal.aim.slice(), dist: b.goal.dist };
    else if (B) {
      const k = Math.min(1, 5 * dt);
      b.cur.aim = b.cur.aim.map((v, i) => v + (b.goal.aim[i] - v) * k);
      b.cur.dist += (b.goal.dist - b.cur.dist) * k;
    }
    if (!b.cur || b.w <= 0) { b.cur = B ? b.cur : null; b.goal = B ? b.goal : null; b.dist = null; b.view = view; return view; }
    /* the walls: a stone or a hill in the way raises the pitch until the eye can stand at its distance (to a pitch of 1.1), and the eye
       comes no nearer than the first thing still in the way. A raise only to 0.55 left the camera 1.9 to 5.7 m from the lamplighter at
       about one point in six of the arena (south and west of it, with the grave stones and the crown's slope behind), and the boss's
       head off the top of the picture. The raise is solved with the frame, every 4th step, and eased at 4/s */
    const [ax, ay, az] = b.cur.aim;
    const marks = B ? [[B.x, B.y + 1.7, B.z], [B.x, B.y + 0.3, B.z], ...(B.marks || [])] : [];
    const solve = () => bossRaise(cam.reach, b.cur.aim, c.yaw, c.base, b.cur.dist, marks, sees, B.look || 0);
    if (B && (!b.raise || b.n % 4 === 1)) {
      const r = solve();
      // the frame is solved at the raised pitch, so the two move each other: a raise comes down only by more than 0.1 at once, or a
      // stone at the edge of sight rocks the pitch by 2° for as long as the two stand there
      if (!b.raise || r.lift > b.raise.lift || b.raise.lift - r.lift > 0.1 + 1e-9) b.raise = r;
    } else if (B && b.dist !== null && cam.reach(ax, ay, az, c.yaw, c.base + b.lift, b.cur.dist) < b.dist - 0.05) {
      /* something came between in a step that does not solve the frame: the raise is solved now too, so the rise starts on this step
         and not up to 3 steps late (gloam-downs-calm-camera, fix 3) */
      const r = solve();
      if (r.lift > b.raise.lift) b.raise = r;
    }
    /* up fast (12/s), down slow (4/s): the room is read at the pitch drawn now, so a raise eased in at 4/s left the eye pressed in for
       a second while the pitch climbed (8.7 m a second after the camera came on south of the arena, with a grave stone behind, and down
       to 3.3 m as a sweep's marks asked for more raise). Coming down slowly keeps a stone at the edge of sight from rocking the pitch */
    b.lift += (b.raise.lift - b.lift) * Math.min(1, (b.raise.lift > b.lift ? BOSS.liftUp : BOSS.liftDown) * dt);
    /* the eye comes no nearer than the first thing in the way, and never in a jump (gloam-downs-calm-camera, fix 3: it plunged 5 to 9 m
       in one step through Barrow Crown's west slope, as the eye at the next eased distance was inside the hill). Something between
       with the eye itself clear: the eye holds where it is while the raise works, for up to BOSS.hide s; then it comes in at no more
       than BOSS.pull m/s, to no nearer than the room (through a thing still between only once it has hidden the figure BOSS.through s). The eye itself inside the scenery at its distance (a turn swung it into the
       hill): the pitch rises at once by the least that clears it, and failing that the eye comes in to the nearest clear point. Back out
       at no more than BOSS.back m/s */
    const clearAt = (d, pp) => cam.clear({ target: b.cur.aim, yaw: c.yaw, pitch: pp, dist: d });
    let p = c.base + b.lift, room = Math.min(b.cur.dist, cam.reach(ax, ay, az, c.yaw, p, b.cur.dist));
    let dist = b.dist ?? room;
    if (room < dist - 1e-6) {
      b.hid += dt;
      if (!clearAt(dist, p)) {
        let l = b.lift;
        while (c.base + l < BOSS.slope - 1e-6 && !clearAt(dist, c.base + l)) l += 0.01;
        if (clearAt(dist, c.base + l)) { b.lift = l; p = c.base + l; room = Math.min(b.cur.dist, cam.reach(ax, ay, az, c.yaw, p, b.cur.dist)); }
      }
      if (room >= dist - 1e-6) b.hid = 0;
      else if (!clearAt(dist, p) || b.hid > BOSS.hide) {
        // eased in at BOSS.pull while the eye is clear, and up to BOSS.step a step to get the eye out of the scenery
        const eyeIn = !clearAt(dist, p);
        let d = Math.max(room, dist - (eyeIn ? BOSS.step : BOSS.pull * dt));
        // the eye clear where it is: in only to a clear point within the step, or (hidden past BOSS.through s) through to the next one
        if (!eyeIn && !clearAt(d, p) && b.hid <= BOSS.through) d = dist;
        while (d > room + 1e-6 && !clearAt(d, p)) d = Math.max(room, d - 0.05);
        dist = d;
      }
    } else {
      // (the room looks past a thin thing, a post or a stake: the eye goes out only as far as it is not inside one)
      b.hid = 0;
      const out = Math.min(room, dist + BOSS.back * dt);
      let d = out;
      while (d > dist + 1e-6 && !clearAt(d, p)) d = Math.max(dist, d - 0.05);
      // (past a thin thing it steps over, to the first clear point within BOSS.step, rather than stop behind it for good)
      if (d <= dist + 1e-6 && out > dist + 1e-6) for (let e = out; e <= Math.min(room, dist + BOSS.step) + 1e-6; e += 0.05) if (clearAt(e, p)) { d = e; break; }
      dist = d;
    }
    /* last, the eye inside something thin that the room looks past (a post, a stake): in by up to BOSS.step, else up by the least
       raise that clears it */
    if (!clearAt(dist, p)) {
      let d = dist;
      const lo = Math.max(0.5, dist - BOSS.step);
      while (d > lo && !clearAt(d, p)) d = Math.max(lo, d - 0.05);
      if (clearAt(d, p)) dist = d;
      else {
        let l = b.lift;
        while (c.base + l < BOSS.slope - 1e-6 && !clearAt(dist, c.base + l)) l += 0.01;
        if (clearAt(dist, c.base + l)) { b.lift = l; p = c.base + l; }
      }
    }
    /* a turn of the view that will swing the eye into a hill in the next 0.3 s brings it in now, a step at a time, rather than all at
       once when it gets there (as the follow camera's look-ahead) */
    const spin = b.yaw0 === null || dt <= 0 ? 0 : wrap(c.yaw - b.yaw0) / dt;
    b.yaw0 = c.yaw;
    if (Math.abs(spin) > 0.1) {
      let by = 0;
      for (const t of [0.1, 0.2, 0.3, 0.45]) by = Math.max(by, (dist - cam.reach(ax, ay, az, c.yaw + spin * t, p, dist)) * dt / t);
      const d = dist - Math.min(BOSS.pull * dt, by);
      if (by > 0 && clearAt(d, p)) dist = d;
    }
    b.dist = dist;
    const e = b.w * b.w * (3 - 2 * b.w), mix = (p, q) => p + (q - p) * e;
    const target = view.target.map((v, i) => mix(v, b.cur.aim[i])), md = mix(view.dist, dist);
    /* while it eases in or out, the eye between the two views can stand in a hill that neither of them is in: the mixed pitch then
       rises by the least that clears it (eased back down as the blend goes on), so the eye goes over the hill and not through it */
    let pitch = mix(view.pitch, p);
    const up0 = b.up;
    b.up = 0;
    if (e > 0 && e < 1) {
      let up = 0;
      while (up < 0.9 && !cam.clear({ target, yaw: view.yaw, pitch: pitch + up, dist: md })) up += 0.01;
      const eased = Math.max(up, up0 - 0.6 * dt);
      b.up = cam.clear({ target, yaw: view.yaw, pitch: pitch + eased, dist: md }) ? eased : up;
      pitch += b.up;
    }
    b.view = {
      ...view,
      target,
      dist: md,
      pitch,
      // the boss camera sets the pitch: the mouse's pitch drawn between steps (play.js look) is the follow camera's share of it
      lookPitch: 1 - e,
      // the cutaway (play.js) yields to the boss camera: its eye stands 12 to 24 m back, and a cone cut that far would empty the arena
      cut: false
    };
    return b.view;
  }
  return { b, turn, step, live };
}

/* ---------------- the hall camera (gloam-downs-hub, the Lamp-room) ----------------
   The hall is a room with an open front and no roof. The follow camera, 6 to 15 m behind the lamplighter, stood behind the back wall as
   soon as the lamplighter turned to face the front, and its cutaway then showed only the floor from above for the first 7 m of the walk
   back. So in the hall the view is the high three-quarter view of a cut-away room (a stage with its fourth wall taken away: the open front is
   the missing wall): the eye always stands on the open front's side of the lamplighter, its yaw within
   HALLCAM.yaw of looking straight at the back wall. Walking toward the front walks toward the camera. Where a side wall would come
   between, the yaw is held back toward the front (the controls' yaw with it, so the keys still move as they look), and the eye never
   stands behind a wall, so the hall needs no cutaway. A station in reach draws the aim part way to its object and looks a little further
   down, so the object shows over the lamplighter's head; with its card open the view also turns HALLCAM.frame.turn to the side with
   more room, so the object stands beside the figure. Eased with a critically damped spring of `ease` s; with reduced motion it does not
   glide, it cuts. */
/* (gloam-downs-calm-camera) the yaw the walls push by themselves turns at no more than `turn` rad/s, and is read for where the aim
   will be `ahead` s on, so it starts early; the player's own turn into a wall stops there at once. With reduced motion the walls never
   turn the yaw, so where a wall would come between, the eye rises instead until it looks down over the wall (to `steep`, 83°), and
   only if that is not enough does it come in (to no less than `closest`). It cuts, as all of reduced motion does: a 4.4 m wall beside
   the lamplighter is seen over only from nearly overhead. The player's own pitch is eased over `look` s (not `ease`: a drag lagged a quarter of
   a second), and the pitch limits are written back into the player's pitch, so a drag past the top is not dead drag on the way back */
/* (gloam-downs-lamproom-alive) the walk's pitch is 0.03 over the player's (0.22 before), so the start view holds the run door and its
   crown lamp and the floor is about half the frame, not 70%; frame.pitch is 0.31 (0.12 before), so a station in reach is framed
   exactly as before (0.34 in all) */
export const HALLCAM = { yaw: 1.1, dist: 7.5, tall: 9.5, pitch: 0.03, lo: 0.3, hi: 0.95, side: 6.4, back: 0.6, ease: 0.22, sheet: 2.0, turn: 2.5, ahead: 0.3, look: 0.06, steep: 1.45, closest: 2, frame: { k: 0.45, y: 1.3, pitch: 0.31, turn: 0.42 } };
/* the room along the ground from (ax, az) toward yaw's eye side (sin yaw, cos yaw), inside the hall's walls; once the line leaves by the
   open front it is free. box: { x0, x1, back, front } (hub.js HALL) -> metres */
export function hallRoom(ax, az, yaw, box, side = HALLCAM.side) {
  const ux = Math.sin(yaw), uz = Math.cos(yaw), lim = Math.min(side, (box.x1 - box.x0) / 2 - 0.5);
  const cx = (box.x0 + box.x1) / 2;
  let tx = Infinity, tz = Infinity, tf = Infinity;
  if (ux > 1e-6) tx = (cx + lim - ax) / ux; else if (ux < -1e-6) tx = (cx - lim - ax) / ux;
  if (uz < -1e-6) tz = (box.back + HALLCAM.back - az) / uz;
  if (uz > 1e-6) tf = (box.front - az) / uz;
  /* out by the open front before a side wall: free; and an aim already past the front is free (gloam-downs-calm-camera, fix 8: round
     the front's corner the room read 0 there, and the yaw snapped from 1.1 to 0 in one step, the eye 6.7 m) */
  if (tf <= 0 || tf < Math.min(tx, tz)) return Infinity;
  return Math.max(0, Math.min(tx, tz));
}
/* the yaw the hall allows nearest `yaw`: within ±HALLCAM.yaw of facing the back, and turned toward the front until the eye's ground
   distance h fits in the room */
export function hallYaw(ax, az, yaw, h, box) {
  let y = clamp(wrap(yaw), -HALLCAM.yaw, HALLCAM.yaw);
  for (let i = 0; i < 200 && Math.abs(y) > 1e-3 && hallRoom(ax, az, y, box) < h; i++) y -= Math.sign(y) * Math.min(Math.abs(y), 0.02);
  return y;
}
/* cam: the follow camera (its yaw, the player's pitch, the layout's aim, distance and field of view); box: hub.js HALL; focus() -> the
   station to frame, { obj: [x, z], y, open } or null; still: reduced motion */
export function makeHallCam(cam, { box, focus = () => null, still = false } = {}) {
  const h = { aim: null, av: [0, 0, 0], pitch: 0, pv: 0, dist: 0, dv: 0, off: 0, ov: 0, w: 0, wv: 0, snaps: -1, view: null, yaw: null };
  function step(s, dt, view) {
    const c = cam.c, F = HALLCAM.frame, f = focus();
    const fresh = h.snaps !== c.snaps || !h.aim;
    h.snaps = c.snaps;
    const ease = (x, to, v, T = HALLCAM.ease) => (still || fresh ? [to, 0] : damp(x, to, v, T, dt));
    // the framing's weight: 1 with a station in reach, eased
    [h.w, h.wv] = ease(h.w, f ? 1 : 0, h.wv);
    /* (an upright phone's open card is a bottom sheet: the view keeps the sheet's own tilt, main.js SHEET_TILT, which puts the
       station above the sheet, and is not drawn toward the object, which would bring it down behind the sheet) */
    const tallNow = (c.asp ?? 16 / 9) < 1, fy = f ? f.y ?? F.y : 0, k = f?.open && tallNow ? 0 : F.k * h.w;
    // (and lowered a further HALLCAM.sheet m there: from the hall camera's higher pitch the sheet's tilt alone left a back-wall station
    // at the sheet's top edge)
    const goal = [s.x, s.y + c.aim - (f?.open && tallNow ? HALLCAM.sheet * h.w : 0), s.z];
    if (f) { goal[0] += (f.obj[0] - s.x) * k; goal[1] += (s.y + fy - goal[1]) * k * 0.5; goal[2] += (f.obj[1] - s.z) * k; }
    if (fresh) h.aim = goal.slice();
    for (let i = 0; i < 3; i++) [h.aim[i], h.av[i]] = ease(h.aim[i], goal[i], h.av[i]);
    const tall = (c.asp ?? 16 / 9) < 1, dist = Math.min(c.want, tall ? HALLCAM.tall : HALLCAM.dist);
    [h.dist, h.dv] = ease(h.dist, dist, h.dv);
    // the player's pitch is kept inside the hall's limits (fix 9), and eased over HALLCAM.look while the player moves it
    const add = HALLCAM.pitch + F.pitch * h.w;
    c.pitch = clamp(c.pitch, HALLCAM.lo - add, HALLCAM.hi - add);
    const pitch = clamp(c.pitch + add, HALLCAM.lo, HALLCAM.hi);
    [h.pitch, h.pv] = ease(h.pitch, pitch, h.pv, c.idle === 0 ? HALLCAM.look : HALLCAM.ease);
    // the controls' yaw: on the front's side and clear of the side walls
    const flat = h.dist * Math.cos(h.pitch);
    // a snap that puts the eye on the back's side (a teleport facing the front) mirrors it to the front's side, which faces the same way
    if (fresh && Math.abs(wrap(c.yaw)) > Math.PI / 2) c.yaw = Math.sign(wrap(c.yaw)) * (Math.PI - Math.abs(wrap(c.yaw)));
    /* the walls' yaw: clear now and for where the aim will be HALLCAM.ahead s on. On a fresh view it is taken at once. Else the part of
       it that stops the player's own turn of this step goes at once, and the rest (the walls coming nearer as the lamplighter walks) at
       no more than HALLCAM.turn rad/s, and never with reduced motion (fix 7, C5) */
    const ahead = [h.aim[0] + (s.vx || 0) * HALLCAM.ahead, h.aim[2] + (s.vz || 0) * HALLCAM.ahead];
    const fit = hallYaw(ahead[0], ahead[1], hallYaw(h.aim[0], h.aim[2], c.yaw, flat, box), flat, box);
    if (fresh || h.yaw === null) c.yaw = fit;
    else {
      const own = wrap(c.yaw - h.yaw), push = wrap(fit - c.yaw);
      // (so the player's own turn past ±HALLCAM.yaw, or into a wall, stops there at once, as before)
      const now = own * push < 0 ? Math.sign(push) * Math.min(Math.abs(push), Math.abs(own)) : 0;
      c.yaw += now + (still ? 0 : clamp(push - now, -HALLCAM.turn * dt, HALLCAM.turn * dt));
    }
    h.yaw = c.yaw;
    // an open card turns the view to the side with more room, so the object stands beside the figure
    let off = 0;
    if (f?.open) {
      const l = hallRoom(h.aim[0], h.aim[2], c.yaw - F.turn, box), r = hallRoom(h.aim[0], h.aim[2], c.yaw + F.turn, box);
      off = (r >= l ? 1 : -1) * F.turn;
      if (Math.max(l, r) < flat) off = 0;
    }
    [h.off, h.ov] = ease(h.off, off, h.ov);
    // (reduced motion: the yaw stays, so where a wall would come between, the eye rises to look down over it; C5)
    let vd = h.dist, vp = h.pitch;
    if (still && cam.reach) {
      // (play.js reach: how far back along this line the eye can stand with nothing but thin things between it and the aim)
      // (both the aim and the lamplighter's chest: on a tall screen the aim stands higher, and the line to it can clear a wall top
      // the line to the figure grazes)
      const yv = c.yaw + h.off, [ax, ay, az] = h.aim, ux = Math.sin(yv), uz = Math.cos(yv), chest = [s.x, s.y + 1.2, s.z];
      const sees = (p, d) => {
        if (cam.reach(ax, ay, az, yv, p, d) < d - 0.05) return false;
        const e = [ax + ux * Math.cos(p) * d - chest[0], ay + Math.sin(p) * d - chest[1], az + uz * Math.cos(p) * d - chest[2]];
        const l = Math.hypot(e[0], e[1], e[2]), fl = Math.hypot(e[0], e[2]);
        return cam.reach(chest[0], chest[1], chest[2], Math.atan2(e[0], e[2]), Math.atan2(e[1], fl), l) >= l - 0.05;
      };
      while (vp < HALLCAM.steep && !sees(vp, vd)) vp = Math.min(HALLCAM.steep, vp + 0.02);
      while (vd > HALLCAM.closest && !sees(vp, vd)) vd = Math.max(HALLCAM.closest, vd - 0.25);
    }
    h.view = { ...view, target: h.aim.slice(), dist: vd, yaw: c.yaw + h.off, pitch: vp, cut: false, ...(c.fov ? { fov: c.fov } : {}) };
    return h.view;
  }
  return { h, step };
}
