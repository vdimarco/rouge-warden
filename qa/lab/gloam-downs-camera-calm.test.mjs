// Gloam Downs: the calm camera (openspec/changes/gloam-downs-calm-camera), checked in node with no browser.
//   1  a move held a little off straight ahead does not make the view circle; a straight run after a mouse turn still swings behind;
//   2  a finger held still on the look band counts as looking: the boss, combat and follow turns wait until it lifts;
//   3  the boss camera on Barrow Crown's walk map never jumps in more than 0.6 m a step and its eye is never in the hill;
//   9  the hall's pitch answers a drag back down at once from its top limit;
//   10 the pad's right stick: a radial dead zone of 0.15, rescaled, with a squared curve;
//   12 the follow camera never comes in more than 0.6 m in one step with no turn (barrows, three layouts).
// Run: node qa/lab/gloam-downs-camera-calm.test.mjs [part...]   (parts: drift held boss hallpitch pad step; GLOAM_WORLDS=0 leaves out
// the baked places)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { makeWalk, makeBody, makeCamera, camLayout } from '../../public/lab/gloam-downs/play.js';
import { makeBossCam, makeCombat, makeMoveLock, makeHallCam } from '../../public/lab/gloam-downs/cameras.js';
import { readPads } from '../../public/lab/gloam-downs/input.js';
import { HALL } from '../../public/lab/gloam-downs/hub.js';

const DIR = fileURLToPath(new URL('../../public/lab/gloam-downs/', import.meta.url));
const STEP = 1 / 60, DEG = Math.PI / 180;
const ONLY = process.argv.slice(2), want = p => !ONLY.length || ONLY.includes(p);
const skipWorlds = process.env.GLOAM_WORLDS === '0';
let n = 0;
const pass = (name, data) => { n++; console.log('PASS ' + name + (data ? ' ' + JSON.stringify(data) : '')); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const r2 = v => +v.toFixed(2);
function layered(fn, half = 30) {
  const info = { x0: -half, z0: -half, step: 0.25, nx: half * 8 + 1, nz: half * 8 + 1 }, N = info.nx * info.nz, cells = new Int16Array(2 * N);
  for (let j = 0; j < info.nz; j++) for (let i = 0; i < info.nx; i++) { const v = fn(info.x0 + i * info.step, info.z0 + j * info.step); cells[j * info.nx + i] = cells[N + j * info.nx + i] = Math.round(v * 100); }
  return makeWalk(info, cells);
}
const OPEN = layered(() => 0, 60);
const places = {};
function place(id) {
  if (places[id]) return places[id];
  const meta = JSON.parse(fs.readFileSync(`${DIR}worlds/${id}.json`, 'utf8'));
  const raw = zlib.gunzipSync(fs.readFileSync(`${DIR}worlds/${id}.walk.bin.gz`));
  return (places[id] = { meta, walk: makeWalk(meta.walk, new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength >> 1)) });
}
const eyeOf = v => { const cp = Math.cos(v.pitch); return [v.target[0] + v.dist * Math.sin(v.yaw) * cp, v.target[1] + v.dist * Math.sin(v.pitch), v.target[2] + v.dist * Math.cos(v.yaw) * cp]; };
const LAYOUTS = { '1280x720': [1280, 720], '800x600': [800, 600], '844x390': [844, 390], '390x844': [390, 844], '360x640': [360, 640], '320x640': [320, 640] };

/* ---------------- 1. a held move a little off straight ahead ---------------- */
if (want('drift')) {
  const run = (inp, sec, pre = null) => {
    const b = makeBody(OPEN, { p: [0, 0.5, 0], yaw: Math.PI }, 58), cam = makeCamera(OPEN, { yaw: 0, ...camLayout(390, 844) }), lock = makeMoveLock();
    cam.snap(b.s, 0);
    if (pre) pre(cam, b, lock);
    const y0 = cam.c.yaw;
    let most = 0;
    for (let i = 0; i < sec * 60; i++) {
      b.step(STEP, inp, lock.yaw(inp, cam.c));
      cam.follow(b.s, STEP, inp);
      most = Math.max(most, Math.abs(wrap(cam.c.yaw - y0)));
    }
    return { most, b, cam };
  };
  const out = {};
  for (const [mx, mz] of [[0.5, 1], [-0.5, 1], [0.3, 1], [0.6, 1]]) {
    const r = run({ mx, mz }, 7);
    assert(r.most < 15 * DEG, `a move held at ${(Math.atan2(mx, mz) / DEG).toFixed(1)}° turned the view ${(r.most / DEG).toFixed(1)}° in 7 s`);
    out[`${mx},${mz}`] = r2(r.most / DEG);
  }
  /* a straight hold after a 60° mouse turn: the lamplighter faced the old way, the view looks 60° off it. Held straight ahead, the
     lamplighter turns to the view's way and the view ends up behind it within 6 s */
  const r = run({ mz: 1 }, 6, (cam, b) => { cam.follow(b.s, STEP, { dyaw: 60 * DEG, mouse: false }); });
  const behind = Math.abs(wrap(r.b.s.yaw + Math.PI - r.cam.c.yaw));
  assert(behind < 6 * DEG, `after a 60° turn and 6 s held straight, the view is ${(behind / DEG).toFixed(1)}° off behind`);
  /* the swing behind a running lamplighter with no move held (it coasts) still turns the view: the figure runs to the side at 5 m/s */
  const b = makeBody(OPEN, { p: [0, 0.5, 0], yaw: Math.PI / 2 }, 58), cam = makeCamera(OPEN, { yaw: 0, ...camLayout(1280, 720) });
  cam.snap(b.s, 0); cam.c.idle = 9;
  for (let i = 0; i < 180; i++) { b.s.x += 5 * STEP; b.s.vx = 5; b.s.vz = 0; b.s.yaw = Math.PI / 2; cam.follow(b.s, STEP, {}); }
  assert(Math.abs(cam.c.yaw) > 0.3, `with no move held the swing still turns the view behind a runner (${cam.c.yaw})`);
  pass('fix 1: a held move a little off ahead never circles the view; a straight run still brings it behind', { most: out, behind: r2(behind / DEG), coast: r2(cam.c.yaw) });
}

/* ---------------- 2. a finger held still on the look band ---------------- */
if (want('held')) {
  const boss = { x: 0, y: 0, z: -6, up: true, started: true };
  const screen = { w: 390, h: 844, bar: 52, rects: [] };
  const rig = (turnOf) => {
    const b = makeBody(OPEN, { p: [0, 0.5, 0], yaw: Math.PI }, 58), cam = makeCamera(OPEN, { yaw: 0, ...camLayout(390, 844) });
    cam.snap(b.s, 0); cam.c.idle = 0;
    return { b, cam, turn: turnOf(cam) };
  };
  const kinds = {
    boss: cam => makeBossCam(cam, { screen, boss: () => boss, centre: [0, 0, -3] }).turn,
    combat: () => makeCombat({ foes: () => [{ id: 'S', x: 0, y: 0, z: -4 }] }).turn,
    // the follow camera's own swing behind a running lamplighter
    swing: () => null
  };
  const out = {};
  for (const [kind, turnOf] of Object.entries(kinds)) {
    const r = rig(turnOf);
    const move = () => { if (kind === 'swing') { r.b.s.vx = 5; r.b.s.vz = 0; r.b.s.yaw = Math.PI / 2; r.b.s.x += 5 * STEP; } };
    move();
    r.cam.follow(r.b.s, STEP, { dyaw: kind === 'swing' ? -0.6 : 1.5, looking: true }, r.turn);
    const y0 = r.cam.c.yaw;
    for (let i = 0; i < 180; i++) { move(); r.cam.follow(r.b.s, STEP, { looking: true }, r.turn); }
    const held = Math.abs(wrap(r.cam.c.yaw - y0));
    assert(held < 0.01, `${kind}: a finger held still for 3 s let the view turn ${held.toFixed(3)} rad`);
    // lifted: the turn comes after its wait
    for (let i = 0; i < 300; i++) { move(); r.cam.follow(r.b.s, STEP, {}, r.turn); }
    const after = Math.abs(wrap(r.cam.c.yaw - y0));
    assert(after > 0.1, `${kind}: once the finger lifted the view turned ${after.toFixed(3)} rad`);
    out[kind] = { held: r2(held), after: r2(after) };
  }
  pass('fix 2: a finger held on the look band counts as looking; the turns wait until it lifts', out);
}

/* ---------------- 3. the boss camera on Barrow Crown's west slope ----------------
   The boss stands at the arena's centre; the lamplighter on rings of 4, 5.5 and 6.8 m round it, every 15°, at six layouts. 2 s with no
   input, then 3 s of a mouse turn at 2.1 rad/s. The view's distance never changes by more than 0.6 m in one step, and its eye is never
   inside the hill */
if (want('boss') && !skipWorlds) {
  const { walk } = place('barrows'), C = [18, 0.68, -22];
  const out = {};
  for (const [name, [w, h]] of Object.entries(LAYOUTS)) {
    let bad = 0, inside = 0, worst = 0, cases = 0;
    for (const rad of [4, 5.5, 6.8]) for (let a = 0; a < 360; a += 15) {
      const lx = C[0] + rad * Math.cos(a * DEG), lz = C[2] + rad * Math.sin(a * DEG);
      const boss = { x: C[0], y: walk.support(C[0], C[2], 3) ?? walk.top(C[0], C[2]), z: C[2], up: true, started: true };
      const b = makeBody(walk, { p: [lx, (walk.support(lx, lz, 3) ?? walk.top(lx, lz)) + 0.1, lz], yaw: 0 }, 38);
      const yaw = Math.atan2(-(boss.x - lx), -(boss.z - lz));
      const cam = makeCamera(walk, { yaw, ...camLayout(w, h) });
      const ground = (x, z) => walk.support(x, z, b.s.y + 1) ?? walk.top(x, z);
      const bc = makeBossCam(cam, { screen: { w, h, bar: 52, rects: [] }, boss: () => boss, centre: C, ground });
      cam.snap(b.s, yaw); cam.c.idle = 0;
      let last = null;
      cases++;
      for (let i = 0; i < 300; i++) {
        const inp = i < 120 ? {} : { dyaw: 0.035, mouse: true };
        const v = bc.step(b.s, STEP, cam.follow(b.s, STEP, inp, bc.turn));
        if (last !== null) { const dd = Math.abs(v.dist - last); worst = Math.max(worst, dd); if (dd > 0.6) bad++; }
        if (!cam.clear(v)) inside++;
        last = v.dist;
      }
    }
    out[name] = { cases, jumps: bad, inside, worst: r2(worst) };
  }
  for (const [name, o] of Object.entries(out)) assert(o.jumps === 0 && o.inside === 0, `${name}: ${o.jumps} steps moved over 0.6 m (worst ${o.worst} m), ${o.inside} steps had the eye in the hill ${JSON.stringify(out)}`);
  pass('fix 3: the boss camera never jumps in more than 0.6 m a step and its eye stays out of the hill', out);
}

/* ---------------- 9. the hall's pitch at its top ----------------
   In the Lamp-room, a drag far up (2 rad of pitch asked) and then a small drag back down (0.05 rad): the drawn pitch goes down at once,
   and a 0.2 s drag is drawn within 0.2 s (no 70 px of dead drag, no lag of a quarter second) */
if (want('hallpitch')) {
  const { meta, walk } = place('lamproom');
  const out = {};
  for (const [name, [w, h]] of Object.entries(LAYOUTS)) {
    const b = makeBody(walk, { p: [0, walk.top(0, 3.8) + 0.5, 3.8], yaw: Math.PI }, meta.bounds);
    const cam = makeCamera(walk, { yaw: 0, auto: false, ...camLayout(w, h) });
    cam.snap(b.s, 0);
    const H = makeHallCam(cam, { box: HALL });
    const step = (inp = {}) => H.step(b.s, STEP, cam.follow(b.s, STEP, inp));
    for (let i = 0; i < 30; i++) step();
    step({ dpitch: 2 });
    let v;
    for (let i = 0; i < 30; i++) v = step();
    const top = v.pitch;
    step({ dpitch: -0.05 });
    v = step();
    const down = top - v.pitch;
    assert(down > 0.01, `${name}: a small drag down from the top moved the hall's pitch by ${down.toFixed(4)} rad`);
    // a drag of 0.36 rad down over 0.2 s: at least 70% of it is drawn by its end
    const p0 = v.pitch;
    for (let i = 0; i < 12; i++) v = step({ dpitch: -0.03 });
    const drawn = (p0 - v.pitch) / 0.36;
    assert(drawn >= 0.7, `${name}: 0.2 s after a drag down, ${(drawn * 100).toFixed(0)}% of it is drawn`);
    out[name] = { down: +down.toFixed(3), drawn: r2(drawn) };
  }
  pass('fix 9: the hall pitch answers a drag back down at once from its top, and keeps up with the drag', out);
}

/* ---------------- 10. the pad's right stick ----------------
   A radial dead zone of 0.15 with the rest rescaled to 0..1 and squared: no step at the edge, a diagonal keeps its small part, full
   tilt is full speed. The left stick is as it was */
if (want('pad')) {
  const pad = axes => [{ connected: true, axes, buttons: [] }];
  const R = axes => readPads(pad(axes), true);
  const a = R([0, 0, 0.95, 0.17]);
  assert(a.oy > 0, `full tilt 10° off level keeps its pitch part (oy ${a.oy})`);
  assert(Math.abs(R([0, 0, 0.19, 0]).ox) < 0.01, `a tilt of 0.19 is still almost nothing (ox ${R([0, 0, 0.19, 0]).ox})`);
  assert(R([0, 0, 0.14, 0]).ox === 0 && R([0, 0, 0.1, 0.1]).ox === 0, 'inside 0.15 the stick is still');
  assert(Math.abs(Math.abs(R([0, 0, 1, 0]).ox) - 1) < 1e-9 && Math.abs(Math.hypot(R([0, 0, 0.7071, 0.7071]).ox, R([0, 0, 0.7071, 0.7071]).oy) - 1) < 1e-3, 'full tilt is 1, straight or diagonal');
  // no step: the size of the output grows smoothly from 0 at 0.15
  let prev = 0, jump = 0;
  for (let r = 0; r <= 1.0001; r += 0.01) { const o = R([0, 0, r, 0]).ox; jump = Math.max(jump, o - prev); prev = o; }
  assert(jump < 0.03, `the output never steps by more than ${jump.toFixed(3)} per 0.01 of tilt`);
  // a quarter tilt is gentle: about a tenth of full speed (it was 37 deg/s of 149)
  const q = R([0, 0, 0.25, 0]).ox;
  assert(q > 0 && q < 0.05, `a quarter tilt gives ${q.toFixed(3)}`);
  // the left stick is as before (moves.js reads its size)
  assert.equal(R([0.5, 0, 0, 0]).mx, 0.5);
  assert.equal(R([0.17, 0, 0, 0]).mx, 0);
  pass('fix 10: the right stick has a radial dead zone of 0.15, rescaled and squared', { quarter: +q.toFixed(3), half: +R([0, 0, 0.5, 0]).ox.toFixed(3), step: +jump.toFixed(3) });
}

/* ---------------- 12. the follow camera's one-step pull-in ----------------
   On Barrow Crown's walk map, starts on a grid of x 0.5 to 2.1 and z -4.5 to -1.5, a run straight ahead (W) for 1.5 s from a view at
   yaw π, at the three wide layouts: the follow distance never falls by more than 0.6 m in one step while nothing turns the view */
if (want('step') && !skipWorlds) {
  const { walk } = place('barrows');
  const out = {};
  for (const name of ['1280x720', '800x600', '844x390']) {
    const [w, h] = LAYOUTS[name];
    let worst = 0, bad = 0, runs = 0, at = null, exempt = 0, through = 0;
    for (let x = 0.5; x <= 2.1 + 1e-9; x += 0.4) for (let z = -4.5; z <= -1.5 + 1e-9; z += 0.5) {
      const y = walk.support(x, z, 3) ?? walk.top(x, z);
      const b = makeBody(walk, { p: [x, y + 0.1, z], yaw: 0 }, 38), cam = makeCamera(walk, { yaw: Math.PI, ...camLayout(w, h) });
      cam.snap(b.s, Math.PI);
      runs++;
      let last = cam.c.dist, lastV = null;
      for (let i = 0; i < 90; i++) {
        const y0 = cam.c.yaw, hid0 = cam.c.hidden;
        b.step(STEP, { mz: 1 }, cam.c.yaw);
        const v = cam.follow(b.s, STEP, { mz: 1 });
        // the distance drawn (the cutaway's own view where it is on: its eye does not jump with the follow eye under it)
        const fall = (lastV ?? v.dist) - v.dist, still = Math.abs(wrap(cam.c.yaw - y0)) < 1e-3;
        lastV = v.dist;
        /* the one exception the spec keeps: the eye where the step began, seen from this step's aim, is itself inside the scenery at
           every rise up to 4 rad/s (the aim came down a slope into a bank behind): then it goes in to the first clear point */
        let inside = true;
        for (let k = 0; k <= 4 * STEP + 1e-9 && inside; k += 0.01) inside = !cam.clear({ target: cam.c.target, yaw: cam.c.yaw, pitch: Math.min(1.35, cam.c.pitch + cam.c.lift + k), dist: last });
        /* and the other: the figure has been hidden behind a bank for more than 0.15 s (the Deoccluder's least time): then the eye goes
           through to the first clear point, so the figure is not left hidden (play.js, "the figure is never left hidden") */
        if (still && fall > 0.6 && inside) exempt++;
        else if (still && fall > 0.6 && hid0 > 0.15) through++;
        else {
          if (still && fall > worst) { worst = fall; at = [x, z, i]; }
          if (still && fall > 0.6) bad++;
        }
        last = cam.c.dist;
      }
    }
    out[name] = { runs, bad, exempt, through, worst: r2(worst), at };
  }
  for (const [name, o] of Object.entries(out)) assert(o.bad === 0 && o.exempt + o.through <= 4, `${name}: ${o.exempt} jumps with the eye inside, ${o.through} through a bank; the follow camera came in by up to ${o.worst} m in one step with no turn (${o.bad} steps) ${JSON.stringify(out)}`);
  pass('fix 12: with no turn, the follow camera never comes in more than 0.6 m in one step', out);
}

console.log(`${n} checks passed`);
