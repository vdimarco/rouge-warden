// Descent drafts (round 6, user direction A7): five versions of the first hop, hair to the 100 nm carrier, for the
// user to watch and pick from. This is a style layer over the descent modules. It changes no engine file.
//
// What it reuses: font.js (the 3 x 5 pixel font), project.js (Arena, flat ramps, emissive objects), colors.js (the
// B1 ramps and the SHARED colours), the hero's plan rig from anim/. What it adds: a top-down pinhole camera over a
// world drawn in real nm, so layers at different heights move at different rates (real parallax), and a timeline per
// version (buildup, held beat, dive, arrival).
//
// createDraft(id) -> { id, name, duration, phases, frame(tSeconds, { game, hint }), samples() }
// B2 is the first descent of the game and BR its repeat (views/transitions.js DIVE).
// A frame is { shapes, clear, palette, camera, ambient, lights, key, info }. shapes are ShapeRecords in screen px.
// Time is a parameter. Nothing here reads the clock, so every frame is the same each time it is built.
//
// Sizes. Sourced in SCALE.md: hair 70 um, gold wire 25 um, ball 40 to 50 um, carriers A 2.0 um and B 100 nm, minimum
// metal pitch 30 nm. Drawn values with no source (pictures only, listed in NOTES.md): the mold window, pad and
// passivation window, the stack heights, the upper wire pitches, the port size.
import { Arena, emis } from './project.js';
import { textInto, textWidth } from './font.js';
import { SH } from './colors.js';
import { loadBuiltinRig, createAnimator, HERO_RIGS } from '../anim/index.js';

export const W = 480, H = 270, FPS = 30;
const CX0 = W / 2, CY0 = H / 2;
// Focal length in px. The camera looks straight down; one nm at distance d is F / d px. With F = 480 the field of
// view is 53 degrees across and the screen spans exactly the camera's height above a plane.
const F = 480;

// ------------------------------------------------------------------ small maths
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function hashF(a, b = 0, c = 0) {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
// Smooth value noise in -1..1 (the cheat sheet's shake rule: smooth noise, not a fresh random number each frame).
// x: time in noise cells. ch: a channel, so x and y shake apart.
function snoise(x, ch) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(hashF(i, ch, 77), hashF(i + 1, ch, 77), u) * 2 - 1;
}
const logLerp = (a, b, t) => Math.exp(lerp(Math.log(a), Math.log(b), t));

// ------------------------------------------------------------------ materials (B1 ramps, dark to light)
const M = {
  mold: ['#1a1220', '#2b2536', '#433c50', '#524a60'],
  moldWall: ['#1a1220', '#2b2536', '#433c50', '#62504f'],
  sub: ['#04080c', '#08121a', '#0c1c26', '#12303a'],
  gold: ['#a2501f', '#f2a24a', '#ffd36b', '#fff3c8'],
  goldDim: ['#6b3216', '#a2501f', '#f2a24a', '#ffd36b'],
  die: ['#0c1c26', '#12303a', '#1a4350', '#1f5a66'],
  strap: ['#12303a', '#1a4350', '#1f5a66', '#2b7b86'],
  steel: ['#2a3238', '#4a555c', '#7d8a90', '#b6c2c6'],
  copper: ['#6b3216', '#a2501f', '#d9772c', '#f2a24a'],
  copperDk: ['#3a1d10', '#6b3216', '#a2501f', '#d9772c'],
  hair: ['#3a1d10', '#6b3216', '#a2501f', '#c9b79a'],
  ink: ['#1a1220', '#1a1220', '#1a1220', '#1a1220'],
  well: ['#04080c', '#0c1c26', '#12303a', '#1a4350'],
  floor: ['#1a1220', '#2b2536', '#433c50', '#524a60'],
  barrier: ['#2a3238', '#4a555c', '#7d8a90', '#b6c2c6'],
  cyan: ['#0b5a73', '#1596b8', '#3fe0ff', '#bff8ff'],
  epi: ['#6b3216', '#a2501f', '#ff5a2a', '#ffd36b'],
  void: ['#04080c', '#04080c', '#08121a', '#0c1c26'],
};
for (const k in M) Object.freeze(M[k]);

// ------------------------------------------------------------------ the world (nm). Origin: the port centre on the pad.
// x right, y down the screen, z up. z = 0 is the top of M3, where the carrier lands.
const UM = 1000;
export const WORLD = Object.freeze({
  hairR: 35 * UM,             // SCALE.md: 70 um hair
  hairAt: [-10 * UM, 52 * UM], hairRot: 0, hairRow: 3.5 * UM, hairZ: 71 * UM, hairEnds: [-560 * UM, 480 * UM],   // drawn: rests on the ball bonds of the pad row, cuticle rows 3.5 um
  wireD: 25 * UM,             // SCALE.md: 25 um gold wire
  ballD: 45 * UM,             // SCALE.md: 40 to 50 um ball
  padPitch: 80 * UM, pad: 60 * UM, win: 52 * UM, padC: [-14 * UM, 14 * UM],   // drawn
  zPass: 7000, zPad: 6000,    // drawn: passivation top, pad top
  dieEdge: -60 * UM, seal: [-48 * UM, -40 * UM],
  zSub: -120 * UM, finger: [-340 * UM, -220 * UM],
  mold: [600 * UM, 400 * UM], zMold: 350 * UM,       // drawn: the decap window, half sizes, and the mold top
  pkg: [6000 * UM, 0], zBoard: -900 * UM,     // drawn: a 12 mm package body (half size, centre y) on its board
  loop: 160 * UM,             // drawn: the wire loop height
});

// The stepped port (a FIB cut, licence L9: the dielectric is gone). Each level: its top z, its hole radius, wires.
// A to D: the carrier lands on M3. E: on the upper wires (M6), with wider holes.
const PIT_AD = [
  { id: 'pad', z: 6000, hole: 6000, mat: 'copper' },
  { id: 'global', z: 4000, hole: 4000, wire: { w: 1000, p: 2000, t: 900, dir: 'v' }, base: 'steel', mat: 'copper' },
  { id: 'semi', z: 1800, hole: 2600, wire: { w: 200, p: 400, t: 250, dir: 'h' }, base: 'steel', mat: 'copper' },
  { id: 'inter', z: 600, hole: 1700, wire: { w: 50, p: 100, t: 80, dir: 'v' }, vias: 200, base: 'barrier', mat: 'copper' },
  { id: 'floor', z: 0, floor: 'm3', base: 'floor' },
];
const PIT_E = [
  { id: 'pad', z: 6000, hole: 16000, mat: 'copper' },
  { id: 'global', z: 4000, hole: 11000, wire: { w: 1000, p: 2000, t: 900, dir: 'v' }, base: 'steel', mat: 'copper' },
  { id: 'semi', z: 1800, floor: 'm6', wire: { w: 200, p: 400, t: 250, dir: 'h' }, vias: 800, base: 'floor', mat: 'copper' },
];

// ------------------------------------------------------------------ the versions
// Times in seconds. sWide: nm per px at the pad when the camera is at the top. sEnd: nm per px at the landing plane.
// curve: the dive's speed profile. a: how fast it speeds up (exponential), brake: where it starts to stop, q: how hard.
const BASE = { sClose: 100, sWide: 3500, sEnd: 5, zLand: 0, heroA: 2000, heroB: 100, pit: PIT_AD, fallFrom: 40 * UM };
export const VERSIONS = Object.freeze({
  A: { ...BASE, id: 'A', name: 'SLOW WONDER', build: 3.0, beat: 0.4, dive: 6.0, arrive: 3.4,
    close: 1.5, shrink: [1.15, 1.75], pull: [1.45, 3.0], curve: { a: 1.1, brake: 0.78, q: 2.2 }, drift: 0.07, streak: 0, shake: 0.6,
    card: 0.7, compare: 1.9 },
  B: { ...BASE, id: 'B', name: 'PLUNGE', build: 1.5, beat: 0.35, dive: 3.5, arrive: 2.4,
    close: 0.95, shrink: [0.86, 1.0], pull: [0.95, 1.5], curve: { a: 3.4, brake: 0.975, q: 1 }, drift: 0, streak: 1, shake: 4,
    slam: true, card: 0.45, compare: 1.2 },
  // B2: the user's pick (B), refined. Buildup 2.0 s, the same freeze, a 4.5 s dive on the same steep curve, then the
  // slam and 1.5 s of quiet after it with the light and the two cards. The shake runs on smooth noise. About 10 s.
  B2: { ...BASE, id: 'B2', name: 'PLUNGE (FINAL)', build: 2.0, beat: 0.35, dive: 4.5, arrive: 3.1,
    close: 1.27, shrink: [1.15, 1.33], pull: [1.27, 2.0], curve: { a: 3.4, brake: 0.975, q: 1 }, drift: 0, streak: 1, shake: 4,
    smooth: true, slam: true, card: 0.55, compare: 1.45 },
  // BR: the cut of B2 when the dive plays again. 3 s, the same order of events, no comparison card.
  BR: { ...BASE, id: 'BR', name: 'PLUNGE (REPEAT)', build: 0.5, beat: 0.12, dive: 1.9, arrive: 0.5,
    close: 0.32, shrink: [0.18, 0.3], pull: [0.3, 0.5], curve: { a: 3.4, brake: 0.975, q: 1 }, drift: 0, streak: 1, shake: 3,
    smooth: true, slam: true, card: 0.08, compare: 99 },
  C: { ...BASE, id: 'C', name: 'THROUGH THE RINGS', sWide: 6000, build: 2.6, beat: 0.3, dive: 6.6, arrive: 2.8,
    close: 1.3, shrink: [1.0, 1.5], pull: [1.3, 2.6], curve: { a: 0.35, brake: 0.86, q: 2 }, drift: 0, streak: 0, shake: 0.6,
    rings: true, card: 0.55, compare: 1.5 },
  D: { ...BASE, id: 'D', name: 'HERO TO A PIXEL', build: 2.5, beat: 0.6, whip: 1.0, beat2: 0.3, dive: 5.4, arrive: 2.6,
    close: 2.5, shrink: [0.2, 2.5], pull: null, curve: { a: 1.6, brake: 0.84, q: 2 }, drift: 0, streak: 0.5, shake: 0.5,
    pointer: true, card: 0.55, compare: 1.5 },
  // E: bigger hops. Carrier A is 70 um (hair-sized), carrier B 700 nm: a 100x shrink. The carrier fills 20 px at
  // 3500 nm per px before the shrink and at 35 nm per px after it. The staging is A's: the pull back goes out to the
  // whole package (45 um per px), then the dive comes down 1,300x.
  E: { ...BASE, id: 'E', name: 'BIGGER HOPS', sClose: 3500, sWide: 45000, sEnd: 35, zLand: 1800, heroA: 70000, heroB: 700, pit: PIT_E, fallFrom: 160 * UM,
    build: 3.0, beat: 0.4, dive: 6.0, arrive: 2.8, close: 1.6, shrink: [1.15, 1.75], pull: [1.45, 3.0], curve: { a: 1.2, brake: 0.82, q: 2 },
    drift: 0.04, streak: 0.4, shake: 0.6, card: 0.55, compare: 1.5 },
});

// ------------------------------------------------------------------ speed profile of the dive
// v(u) = exp(a u) until u = brake, then it falls to 0 at u = 1 as (1 - x)^q. p(u) is its integral, 0..1.
function makeCurve(c) {
  const n = 2000, cum = new Float64Array(n + 1);
  const v = (u) => Math.exp(c.a * u) * (u < c.brake ? 1 : Math.pow(1 - (u - c.brake) / (1 - c.brake), c.q));
  for (let i = 1; i <= n; i++) cum[i] = cum[i - 1] + (v((i - 0.5) / n)) / n;
  const tot = cum[n];
  return { p(u) { u = clamp01(u); const x = u * n, i = Math.min(n - 1, Math.floor(x)); return lerp(cum[i], cum[i + 1], x - i) / tot; },
    v(u) { return v(clamp01(u)) / tot; } };
}

// ------------------------------------------------------------------ the timeline of one version
function timeline(V) {
  const T = {};
  T.build0 = 0; T.build1 = V.build;
  let t = V.build;
  T.beat0 = t; t += V.beat; T.beat1 = t;
  if (V.whip) { T.whip0 = t; t += V.whip; T.whip1 = t; T.beat20 = t; t += V.beat2; T.beat21 = t; }
  T.dive0 = t; t += V.dive; T.dive1 = t;
  T.arr0 = t; t += V.arrive; T.arr1 = t;
  T.total = t;
  return T;
}

// Heights of the camera. sAt(z, s): the camera height that shows the plane z at s nm per px.
const hAt = (z, s) => z + s * F;

export function createDraft(id) {
  const V = VERSIONS[id];
  if (!V) throw new Error('drafts: no version ' + id);
  const T = timeline(V), curve = makeCurve(V.curve);
  const zPad = WORLD.zPad;
  const Hclose = hAt(zPad, V.sClose), Hwide = hAt(zPad, V.sWide), Hend = hAt(V.zLand, V.sEnd);
  const heroX0 = id === 'E' ? -60 * UM : -8000, heroX1 = id === 'E' ? -52 * UM : -6900;   // feet, x nm (port centre is 0)
  const camClose = id === 'E' ? -26 * UM : -4000;                                       // close framing: between hero and port
  // The carrier falls down the port while the camera follows: its plane goes from the pad top to the landing plane.
  const fallH = V.fallFrom;
  function heroZ(Hc) {
    if (Hc >= fallH) return zPad;
    const q = clamp01(Math.log(Hc / Hend) / Math.log(fallH / Hend));
    return V.zLand + (zPad - V.zLand) * q;
  }

  // State at time t (seconds).
  function state(t) {
    const S = { t, phase: 'buildup', pu: 0, H: Hclose, cx: camClose, cy: 0, sx: 0, sy: 0, heroNm: V.heroA, heroX: heroX0, heroY: 1000,
      heroZ: zPad, crouch: 0, dim: 0, spin: 0, speed: 0, streak: 0, lightUp: 0, card: -1, compare: -1, slam: 0, travel: 0, divep: 0, rings: 0 };
    const fi = Math.round(t * FPS);
    // --- buildup
    const b = clamp01(t / V.build);
    S.spin = sstep(0, V.close * 0.9, t);
    S.dim = sstep(V.build * 0.05, V.build * 0.8, t);
    S.crouch = sstep(V.close * 0.35, V.close * 0.85, t);
    const pulled = sstep(V.close * 0.2, V.close * 0.9, t);
    S.heroX = lerp(heroX0, heroX1, pulled);
    // the shrink: carrier A to carrier B, on a log scale
    const sh = sstep(V.shrink[0], V.shrink[1], t);
    S.heroNm = logLerp(V.heroA, V.heroB, sh);
    S.shrinkQ = sh;
    // after the shrink the carrier (now a pixel) steps to the port centre
    const toPort = sstep(V.shrink[1] - 0.05, V.shrink[1] + 0.35, t);
    S.heroX = lerp(S.heroX, 0, toPort); S.heroY = lerp(1000, 0, toPort);
    if (id === 'E') S.heroY = lerp(5 * UM, 0, toPort);
    // camera: close, then the pull back to the wide shot (not in D and E)
    if (V.pull) {
      const q = easeIO(clamp01((t - V.pull[0]) / (V.pull[1] - V.pull[0])));
      S.H = logLerp(Hclose, Hwide, q); S.cx = lerp(camClose, 0, q);
    } else { S.H = Hclose; S.cx = camClose; }
    // shake in the buildup: grows on each beat of 0.25 s
    if (t < T.build1) {
      S.phase = 'buildup'; S.pu = b;
      const beat = Math.floor(t / 0.25), amp = V.shake * sstep(V.build * 0.25, V.build, t) * (0.4 + 0.6 * ((beat % 2) ? 1 : 0.6));
      const a = Math.round(amp);
      if (V.smooth) { S.sx = Math.round(snoise(t * 14, 1) * amp); S.sy = Math.round(snoise(t * 14, 2) * amp); }
      else if (a > 0 && (V.shake >= 2 || t < V.close)) { S.sx = Math.round((hashF(fi, 1) * 2 - 1) * a); S.sy = Math.round((hashF(fi, 2) * 2 - 1) * a); }
    }
    // --- held beat(s)
    if (t >= T.beat0 && t < T.beat1) { S.phase = 'beat'; S.pu = (t - T.beat0) / V.beat; S.sx = 0; S.sy = 0; }
    if (V.whip && t >= T.whip0) {
      const q = easeIO(clamp01((t - T.whip0) / V.whip));
      S.H = logLerp(Hclose, Hwide, q); S.cx = lerp(camClose, 0, q);
      S.phase = t < T.whip1 ? 'pull back' : 'beat'; S.pu = t < T.whip1 ? q : (t - T.beat20) / V.beat2;
      S.speed = t < T.whip1 ? 0.6 * Math.sin(Math.PI * q) : 0;
    }
    // --- dive
    if (t >= T.dive0) {
      const u = clamp01((t - T.dive0) / V.dive), p = curve.p(u);
      S.divep = p;
      S.H = Math.exp(lerp(Math.log(Hwide), Math.log(Hend), p));
      S.cx = 0;
      if (V.drift) {
        const f = (S.H - V.zLand) * V.drift * Math.pow(1 - p, 0.6);
        S.cx = f * Math.sin(2 * Math.PI * 0.21 * (t - T.dive0) + 0.6); S.cy = f * 0.7 * Math.sin(2 * Math.PI * 0.16 * (t - T.dive0) + 2.1);
      }
      // decades per second
      S.speed = curve.v(u) * Math.log10(Hwide / Hend) / V.dive;
      S.travel = p * Math.log10(Hwide / Hend);
      S.phase = t < T.dive1 ? 'dive' : 'arrival'; S.pu = u;
      S.dim = lerp(1, 0.35, sstep(0, 0.5, u));
      S.crouch = 0;
    }
    S.heroZ = heroZ(S.H);
    // --- arrival
    if (t >= T.arr0) {
      const a = t - T.arr0; S.pu = a / V.arrive; S.phase = 'arrival';
      S.lightUp = sstep(0.05, V.slam ? 0.5 : 1.3, a);
      S.dim = lerp(0.35, 0, S.lightUp);
      S.card = a - V.card; S.compare = a - V.compare;
      if (V.slam && V.smooth) { const k = Math.max(0, 1 - a / 0.35), am = 4 * k * k; S.slam = a; S.sx = Math.round(snoise(a * 30, 3) * am); S.sy = Math.round(snoise(a * 30, 4) * am); }
      else if (V.slam) { const k = Math.max(0, 1 - a / 0.35); const am = Math.round(4 * k); S.slam = a; if (am) { S.sx = Math.round((hashF(fi, 3) * 2 - 1) * am); S.sy = Math.round((hashF(fi, 4) * 2 - 1) * am); } }
      if (id === 'A') { const br = sstep(0, V.arrive, a); S.H = Hend * (1 + 0.035 * Math.sin(Math.PI * br)); }   // a slow breath: the place opens
    }
    S.field = S.H - S.heroZ;           // what the screen spans, nm, at the carrier's plane
    S.nmPerPx = S.field / F;
    return S;
  }

  function frame(t, opts) {
    GAME.on = !!(opts && opts.game); GAME.hint = !!(opts && opts.hint);
    const S = state(t), fr = build(V, T, S);
    GAME.on = false; GAME.hint = false;
    fr.time = t;
    // For the sound (audio/engine.js dive): the phase, the speed in decades a second, the time since the slam, the card.
    fr.info.slam = S.slam; fr.info.card = S.card; fr.info.pu = S.pu;
    return fr;
  }
  // Eight sample times for the contact sheet, with a phase name each.
  function samples() {
    const s = [];
    const add = (t, ph) => s.push({ t: Math.min(T.total - 1 / FPS, t), phase: ph });
    add(0.15, 'buildup');
    add(V.close * 0.8, 'buildup');
    add(V.pull ? (V.pull[0] + V.pull[1]) / 2 : V.shrink[1] - 0.1, V.pull ? 'buildup (pull back)' : 'buildup (shrink)');
    if (V.whip) add(T.beat20 + 0.1, 'beat'); else add(T.beat0 + V.beat / 2, 'beat');
    add(T.dive0 + V.dive * 0.3, 'dive');
    add(T.dive0 + V.dive * 0.62, 'dive');
    add(T.dive0 + V.dive * 0.86, 'dive');
    add(T.arr0 + Math.max(V.compare + 0.6, V.arrive * 0.85), 'arrival');
    return s;
  }
  return { id, name: V.name, version: V, duration: T.total, phases: T, frame, state, samples };
}

// ------------------------------------------------------------------ building a frame
let A = null, OUT = null, CAM = null, LIFT = 0;   // LIFT: step added to the package and board, so the dim keeps them readable
const BIAS = { v: 128 };
// The camera of a frame: height H, centre (cx, cy) in nm, the screen origin with shake.
function camOf(S) { return { H: S.H, cx: S.cx, cy: S.cy, ox: CX0 + S.sx, oy: CY0 + S.sy }; }
const kz = (z) => { const d = CAM.H - z; return d > 40 ? F / d : 0; };
const px = (x, k) => CAM.ox + (x - CAM.cx) * k;
const py = (y, k) => CAM.oy + (y - CAM.cy) * k;

function rec(type, x, y, w, h, ramp, z, step, extra) {
  const r = A.rec();
  r.type = type; r.x = x; r.y = y; r.w = w; r.h = h; r.ramp = ramp; r.palette = ramp[2] || ramp[ramp.length - 1];
  r.z = z; r.step = step === undefined ? BIAS.v : Math.max(0, Math.min(255, Math.round(BIAS.v + step)));
  if (extra) { if (extra.emissive) r.emissive = extra.emissive; if (extra.rot) r.rot = extra.rot; if (extra.mask) r.mask = extra.mask; }
  OUT.push(r);
  return r;
}
// A world rectangle at height z, axis aligned. Clipped to the screen.
function wRect(x0, y0, x1, y1, z, ramp, order, step, extra) {
  const k = kz(z); if (!k) return;
  let a = px(x0, k), b = py(y0, k), c = px(x1, k), d = py(y1, k);
  if (c < -8 || a > W + 8 || d < -8 || b > H + 8) return;
  if (c - a < 0.45 || d - b < 0.45) return;
  a = Math.max(a, -8); b = Math.max(b, -8); c = Math.min(c, W + 8); d = Math.min(d, H + 8);
  rec('rbox', (a + c) / 2, (b + d) / 2, c - a, d - b, ramp, order, step, extra);
}
// A screen rectangle (no camera), for the HUD and for effects.
function sRect(x, y, w, h, color, order, emissive) {
  const r = A.rect(x, y, w, h, color, 0, emissive || null); r.z = order; OUT.push(r); return r;
}
function screenDist(cx, cy) {
  const dx = Math.max(0 - cx, 0, cx - W), dy = Math.max(0 - cy, 0, cy - H);
  const near = Math.hypot(dx, dy);
  const fx = Math.max(Math.abs(cx), Math.abs(cx - W)), fy = Math.max(Math.abs(cy), Math.abs(cy - H));
  return [near, Math.hypot(fx, fy)];
}
// A disc of radius r at height z.
function wDisc(x, y, z, r, ramp, order, step, extra) {
  const k = kz(z); if (!k) return;
  const R = r * k, sx = px(x, k), sy = py(y, k);
  if (R < 0.5) return;
  const [near, far] = screenDist(sx, sy);
  if (R < near) return;
  if (R > far && R > 2000) { rec('rbox', CX0, CY0, W + 16, H + 16, ramp, order, step, extra); return; }
  rec('circle', sx, sy, 2 * R, 2 * R, ramp, order, step, extra);
}
// A ring between screen radii Ri and Ro, centred on (sx, sy).
function sRing(sx, sy, Ro, Ri, ramp, order, step, extra) {
  if (Ro - Ri < 0.5 || Ro < 0.5) return;
  const [near, far] = screenDist(sx, sy);
  if (Ro < near || Ri > far) return;
  if (Ro > 30000) return;
  if (Ri <= 0.5) { rec('circle', sx, sy, 2 * Ro, 2 * Ro, ramp, order, step, extra); return; }
  rec('ring', sx, sy, 2 * Ro, Ro - Ri, ramp, order, step, extra);
}
// A world ring at height z (flat on a plane).
function wRing(x, y, z, ro, ri, ramp, order, step, extra) {
  const k = kz(z); if (!k) return;
  sRing(px(x, k), py(y, k), ro * k, ri * k, ramp, order, step, extra);
}
// The wall of a round hole: the band between its rim (zTop) and its foot (zBot), seen from above.
function wWall(x, y, r, zTop, zBot, ramp, order, step, bands) {
  const kt = kz(zTop), kb = kz(zBot); if (!kb) return;
  const kT = kt || 1e9;
  const n = bands ? bands.length : 1;
  for (let i = 0; i < n; i++) {
    const za = lerp(zTop, zBot, i / n), zb = lerp(zTop, zBot, (i + 1) / n);
    const ka = kz(za) || kT, kb2 = kz(zb);
    if (!kb2) continue;
    const sx = px(x, kb2), sy = py(y, kb2);
    sRing(sx, sy, Math.min(r * ka, 40000), r * kb2, bands ? bands[i][0] : ramp, order, (bands ? bands[i][1] : 0) + (step || 0));
  }
}
// A quad between two world points (a wire segment) of width wd, each end at its own height.
function wSeg(x0, y0, z0, x1, y1, z1, wd, ramp, order, step) {
  const k0 = kz(z0), k1 = kz(z1); if (!k0 || !k1) return;
  const a = px(x0, k0), b = py(y0, k0), c = px(x1, k1), d = py(y1, k1);
  const w0 = Math.max(0.6, wd * k0 / 2), w1 = Math.max(0.6, wd * k1 / 2);
  const minx = Math.min(a, c) - Math.max(w0, w1), maxx = Math.max(a, c) + Math.max(w0, w1);
  const miny = Math.min(b, d) - Math.max(w0, w1), maxy = Math.max(b, d) + Math.max(w0, w1);
  if (maxx < -4 || minx > W + 4 || maxy < -4 || miny > H + 4) return;
  if (Math.max(w0, w1) > 3000) return;
  let nx = -(d - b), ny = c - a; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
  const mx = (a + c) / 2, my = (b + d) / 2;
  const r = rec('poly', mx, my, maxx - minx, maxy - miny, ramp, order, step);
  r.pts = [a + nx * w0 - mx, b + ny * w0 - my, c + nx * w1 - mx, d + ny * w1 - my, c - nx * w1 - mx, d - ny * w1 - my, a - nx * w0 - mx, b - ny * w0 - my];
}
// A screen quad (4 points).
function sQuad(p, ramp, order, step, extra) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < 8; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
  if (x1 < -4 || x0 > W + 4 || y1 < -4 || y0 > H + 4) return;
  if (x1 - x0 > 20000 || y1 - y0 > 20000) return;
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const r = rec('poly', mx, my, x1 - x0, y1 - y0, ramp, order, step, extra);
  r.pts = [p[0] - mx, p[1] - my, p[2] - mx, p[3] - my, p[4] - mx, p[5] - my, p[6] - mx, p[7] - my];
}

// ------------------------------------------------------------------ world layers
// Draw order bands (record z): substrate 100, die 200, pads 220, pit 300..399, port ring 400, balls and wires 450,
// hair 500, mold 600, hero 700, streaks 800, HUD 900, cards 950.

function drawPackage(V) {
  const Wd = WORLD;
  // substrate (the cavity floor of the package) and its gold bond fingers
  wRect(-Wd.mold[0] * 1.6, -Wd.mold[1] * 1.6, Wd.mold[0] * 1.6, Wd.dieEdge, Wd.zSub, M.sub, 100, 0);
  for (let i = -9; i <= 9; i++) {
    if (i === 0) continue;
    const x = Wd.padC[0] + i * Wd.padPitch;
    wRect(x - 24 * UM, Wd.finger[0], x + 24 * UM, Wd.finger[1], Wd.zSub, M.goldDim, 110, -10);
    wRect(x - 8 * UM, Wd.finger[0] - 160 * UM, x + 8 * UM, Wd.finger[0], Wd.zSub, M.copperDk, 105, -40);
  }
  // the die: passivation over it, top metal straps under it, macro blocks
  const zp = Wd.zPass;
  wRect(-3000 * UM, Wd.dieEdge, 3000 * UM, 3000 * UM, zp, M.die, 200, -10);
  const k = kz(zp);
  if (k && 40 * UM * k > 2) {
    for (let i = -40; i <= 40; i++) { const y = 140 * UM + i * 60 * UM; if (y > 60 * UM) wRect(-3000 * UM, y, 3000 * UM, y + 10 * UM, zp, M.strap, 205, -30); }
    for (let i = -40; i <= 40; i++) { const x = i * 90 * UM + 30 * UM; wRect(x, 60 * UM, x + 12 * UM, 3000 * UM, zp, M.strap, 205, -30); }
    // two SRAM macros and a block of logic, drawn as panels
    wRect(110 * UM, 120 * UM, 520 * UM, 360 * UM, zp, M.strap, 203, -50);
    wRect(-560 * UM, 150 * UM, -200 * UM, 330 * UM, zp, M.strap, 203, -50);
  }
  // die edge: scribe strip with test pads, seal ring
  wRect(-3000 * UM, Wd.dieEdge, 3000 * UM, Wd.seal[0] - 2 * UM, zp, M.well, 210, 0);
  for (let i = -30; i <= 30; i++) wRect(i * 50 * UM - 5 * UM, Wd.dieEdge + 2 * UM, i * 50 * UM + 5 * UM, Wd.dieEdge + 9 * UM, zp, M.steel, 212, -20);
  wRect(-3000 * UM, Wd.seal[0], 3000 * UM, Wd.seal[1], zp, M.steel, 212, 0);
  wRect(-3000 * UM, Wd.seal[1] + 2 * UM, 3000 * UM, Wd.seal[1] + 4 * UM, zp, M.steel, 212, -40);
  // the pad row (each pad shows through its passivation window)
  for (let i = -9; i <= 9; i++) {
    const cx = Wd.padC[0] + i * Wd.padPitch, cy = Wd.padC[1], h = Wd.win / 2;
    wRect(cx - h - 1 * UM, cy - h - 1 * UM, cx + h + 1 * UM, cy + h + 1 * UM, zp, M.die, 218, -60);
    wRect(cx - h, cy - h, cx + h, cy + h, Wd.zPad, M.copper, 220, -20);
  }
  grains();
}

// Copper grains on the port pad (drawn: 1.5 um), once they are 3 px or more.
function grains() {
  const Wd = WORLD, g = 1500, k = kz(Wd.zPad); if (!k || g * k < 3) return;
  const h = Wd.win / 2, cx = Wd.padC[0], cy = Wd.padC[1];
  const x0 = Math.max(cx - h, CAM.cx + (-CAM.ox - 8) / k), x1 = Math.min(cx + h, CAM.cx + (W + 8 - CAM.ox) / k);
  const y0 = Math.max(cy - h, CAM.cy + (-CAM.oy - 8) / k), y1 = Math.min(cy + h, CAM.cy + (H + 8 - CAM.oy) / k);
  if (x1 <= x0 || y1 <= y0) return;
  const i0 = Math.floor(x0 / g), i1 = Math.ceil(x1 / g), j0 = Math.floor(y0 / g), j1 = Math.ceil(y1 / g);
  if ((i1 - i0) * (j1 - j0) > 2600) return;
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    const r = hashF(i, j, 7), off = (j & 1) ? g / 2 : 0;
    const gx = i * g + off, gy = j * g;
    if (gx < cx - h || gx + g > cx + h || gy < cy - h || gy + g > cy + h) continue;
    const step = r < 0.33 ? -45 : r < 0.66 ? 0 : 38;
    const gap = Math.max(1 / k, g * 0.08);
    wRect(gx + gap, gy + gap, gx + g, gy + g, Wd.zPad, M.copper, 222, step);
  }
}

// Bond wires and balls on the neighbour pads (the port pad's wire was pulled).
function drawWires() {
  const Wd = WORLD;
  for (let i = -9; i <= 9; i++) {
    if (i === 0) continue;
    const x = Wd.padC[0] + i * Wd.padPitch, y0 = Wd.padC[1], zb = Wd.zPad;
    // the ball: a squashed sphere, lit from the upper left
    const zc = zb + 15 * UM;
    wDisc(x, y0, zc, Wd.ballD / 2, M.gold, 450, -40);
    wDisc(x - 4 * UM, y0 - 4 * UM, zc + 8 * UM, Wd.ballD * 0.34, M.gold, 451, 10);
    wDisc(x - 8 * UM, y0 - 8 * UM, zc + 14 * UM, Wd.ballD * 0.1, M.gold, 452, 70);
    // the wire: up from the ball, a loop, down to the finger
    const yf = (Wd.finger[0] + Wd.finger[1]) / 2, zf = Wd.zSub;
    const N = 18; let px0 = x, py0 = y0, pz0 = zb + 28 * UM;
    for (let s = 1; s <= N; s++) {
      const u = s / N;
      const y = lerp(y0, yf, Math.pow(u, 1.25));
      const zUp = zb + 28 * UM + (Wd.loop - 28 * UM) * Math.sin(Math.min(1, u / 0.3) * Math.PI / 2);
      const z = u < 0.3 ? zUp : lerp(Wd.loop + zb, zf, Math.pow((u - 0.3) / 0.7, 1.7));
      wSeg(x, py0, pz0, x, y, z, Wd.wireD, M.gold, 460, -20);
      wSeg(x - Wd.wireD * 0.18, py0, pz0 + 1, x - Wd.wireD * 0.18, y, z + 1, Wd.wireD * 0.3, M.gold, 461, 50);
      px0 = x; py0 = y; pz0 = z;
    }
  }
}

// The hair: a 70 um cylinder lying on the die, with rows of cuticle scales.
function drawHair() {
  const Wd = WORLD, R = Wd.hairR, zc = Wd.hairZ, k = kz(zc); if (!k) return;
  const ca = Math.cos(Wd.hairRot), sa = Math.sin(Wd.hairRot), nx = -sa, ny = ca;   // along and across
  const cx = px(Wd.hairAt[0], k), cy = py(Wd.hairAt[1], k);
  // the visible length of the axis on the screen (param s in px from (cx, cy))
  let s0 = -1e9, s1 = 1e9;
  const pad = R * k + 20;
  const clip = (p, d, lo, hi) => { if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { s0 = 1; s1 = 0; } return; } let a = (lo - p) / d, b = (hi - p) / d; if (a > b) [a, b] = [b, a]; s0 = Math.max(s0, a); s1 = Math.min(s1, b); };
  clip(cx, ca, -pad, W + pad); clip(cy, sa, -pad, H + pad);
  // a loose hair about 1 mm long, inside the window
  s0 = Math.max(s0, (Wd.hairEnds[0] - Wd.hairAt[0]) * k); s1 = Math.min(s1, (Wd.hairEnds[1] - Wd.hairAt[0]) * k);
  if (s1 <= s0) return;
  const hw = R * k;
  if (hw > 4000) return;
  const L = s1 - s0, mid = (s0 + s1) / 2, mx = cx + ca * mid, my = cy + sa * mid;
  // strips across the cylinder: dark rim, mid, lit top (a little to the upper left), mid, dark rim
  const strips = [[-1, -0.78, -10], [-0.78, -0.42, 35], [-0.42, 0.1, 95], [0.1, 0.55, 45], [0.55, 1, 0]];
  for (const [a, b, st] of strips) {
    const o = (a + b) / 2 * hw, wdt = (b - a) * hw + 0.6;
    const r = rec('rbox', mx + nx * o, my + ny * o, L, Math.max(1, wdt), M.hair, 500, st, { rot: Wd.hairRot });
    void r;
  }
  // cuticle scale edges: short dark arcs across the hair every hairRow, broken in three
  const sp = Wd.hairRow * k;
  if (sp >= 2) {
    const n0 = Math.floor(s0 / sp), n1 = Math.ceil(s1 / sp);
    if (n1 - n0 < 400) {
      for (let n = n0; n <= n1; n++) {
        for (let piece = 0; piece < 3; piece++) {
          const a = -0.9 + piece * 0.62, b = a + 0.55;
          const jit = (hashF(n, piece, 11) - 0.5) * 0.6 * sp;
          const along = n * sp + jit + Math.abs((a + b) / 2) * sp * 0.35;    // the scale edge bows toward the tip
          const o = (a + b) / 2 * hw;
          const x = cx + ca * along + nx * o, y = cy + sa * along + ny * o;
          if (x < -10 || x > W + 10 || y < -10 || y > H + 10) continue;
          rec('rbox', x, y, Math.max(1, (b - a) * hw), sp > 8 ? 2 : 1, M.hair, 505, piece === 1 ? -40 : -20, { rot: Wd.hairRot + Math.PI / 2 });
          if (sp > 6) rec('rbox', x - ca * (sp > 12 ? 2 : 1), y - sa * (sp > 12 ? 2 : 1), Math.max(1, (b - a) * hw * 0.9), 1, M.hair, 506, piece === 1 ? 150 : 120, { rot: Wd.hairRot + Math.PI / 2 });
        }
      }
    }
  }
}

// The mold compound round the decap window, and the window's walls.
function drawMold() {
  const Wd = WORLD, [hx, hy] = Wd.mold, zt = Wd.zMold, zb = Wd.zSub, kt = kz(zt), kb = kz(zb);
  if (!kt || !kb) return;
  const big = Wd.pkg[0], yc = Wd.pkg[1], top = yc - big, bot = yc + big;
  // the board under the package, with traces and the package's solder fillets along its edge
  const zB = Wd.zBoard, B = 30000 * UM;
  wRect(-B, -B, B, B, zB, M.well, 50, 40 + LIFT);
  const kb0 = kz(zB);
  if (kb0 && 400 * UM * kb0 > 2) {
    for (let i = -40; i <= 40; i++) { const x = i * 500 * UM; wRect(x - 60 * UM, -B, x + 60 * UM, top - 600 * UM, zB, M.strap, 55, 10 + LIFT); wRect(x - 60 * UM, bot + 600 * UM, x + 60 * UM, B, zB, M.strap, 55, 10 + LIFT); }
    for (let i = -11; i <= 11; i++) { const x = i * 500 * UM; wRect(x - 150 * UM, top - 500 * UM, x + 150 * UM, top, zB, M.steel, 60, 20 + LIFT); wRect(x - 150 * UM, bot, x + 150 * UM, bot + 500 * UM, zB, M.steel, 60, 20 + LIFT); }
  }
  wRect(-big, top, big, -hy, zt, M.mold, 600, 10 + LIFT);
  wRect(-big, hy, big, bot, zt, M.mold, 600, 10 + LIFT);
  wRect(-big, -hy, -hx, hy, zt, M.mold, 600, 10 + LIFT);
  wRect(hx, -hy, big, hy, zt, M.mold, 600, 10 + LIFT);
  // the pin 1 mark: a shallow dimple in the mold
  wDisc(-big + 900 * UM, top + 900 * UM, zt, 350 * UM, M.moldWall, 602, -60);
  wDisc(-big + 900 * UM, top + 900 * UM, zt, 280 * UM, M.mold, 603, -50);
  // rim lines on the cut edge
  const e = 6 * UM;
  wRect(-hx - e, -hy - e, hx + e, -hy, zt, M.moldWall, 601, 40);
  wRect(-hx - e, hy, hx + e, hy + e, zt, M.moldWall, 601, 40);
  wRect(-hx - e, -hy, -hx, hy, zt, M.moldWall, 601, 40);
  wRect(hx, -hy, hx + e, hy, zt, M.moldWall, 601, 40);
  // inner walls: a quad per side, from the rim (top) to the floor (bottom), in two bands
  const P = (x, y, k) => [px(x, k), py(y, k)];
  const sides = [[[-hx, -hy], [hx, -hy]], [[hx, -hy], [hx, hy]], [[hx, hy], [-hx, hy]], [[-hx, hy], [-hx, -hy]]];
  for (let b = 0; b < 2; b++) {
    const za = lerp(zt, zb, b / 2), zz = lerp(zt, zb, (b + 1) / 2), ka = kz(za), kk = kz(zz);
    for (const [p, q] of sides) {
      const a = P(p[0], p[1], ka), c = P(q[0], q[1], ka), d = P(q[0], q[1], kk), f = P(p[0], p[1], kk);
      sQuad([a[0], a[1], c[0], c[1], d[0], d[1], f[0], f[1]], M.moldWall, 598, b ? -60 : -20);
    }
  }
}

// The stepped port. Each level: the wall of the hole above it, its base, its wires (clipped to its ring), its hole.
function drawPit(V, S, emph) {
  const pit = V.pit;
  // the pad hole: rim at the pad top. The port ring sits on it.
  for (let li = 1; li < pit.length; li++) {
    const L = pit[li], up = pit[li - 1];
    const ro = up.hole, zt = L.z, k = kz(zt);
    const base = 300 + li * 20;
    // wall of the hole above, from the upper level down to this level
    wWall(0, 0, ro, up.z, zt, null, base - 10, 0, wallBands(up.id));
    if (!k) continue;
    // this level's base
    const ri = L.hole || 0;
    const sx = px(0, k), sy = py(0, k);
    sRing(sx, sy, ro * k, ri * k, M[L.base || 'steel'], base, L.floor ? 10 : -50);
    if (L.floor === 'm3') floorM3(S, base + 1);
    // wires
    if (L.wire) wiresIn(L, ro, ri, base + 2, li);
    if (L.vias && L.wire) viasIn(L, ro, ri, base + 4);
  }
  // emphasis (version C): a lit rim on each opening the camera goes through
  if (emph && (S.phase === 'dive' || S.phase === 'beat')) rings(V, S);
}
function wallBands(id) {
  if (id === 'pad') return [[M.copper, -30], [M.copperDk, -40], [M.die, -60], [M.die, -80]];
  if (id === 'global') return [[M.copper, -50], [M.die, -70], [M.copperDk, -60], [M.die, -90]];
  if (id === 'semi') return [[M.copper, -60], [M.die, -80], [M.copperDk, -70], [M.die, -100]];
  return [[M.copperDk, -60], [M.die, -90]];
}
// Wires of one level inside the ring ro..ri (nm), as bars clipped to the ring.
function wiresIn(L, ro, ri, order, li) {
  const { w, p, dir } = L.wire, k = kz(L.z); if (!k) return;
  if (p * k < 2) { return; }
  const n = Math.ceil(ro / p);
  if (n > 400) return;
  for (let i = -n; i <= n; i++) {
    const c = i * p + p / 2, a = c - w / 2, b = c + w / 2;
    const m = Math.abs(c) < ro ? Math.sqrt(ro * ro - c * c) : 0; if (!m) continue;
    const inner = Math.abs(c) < ri ? Math.sqrt(ri * ri - c * c) : 0;
    const segs = inner ? [[-m, -inner], [inner, m]] : [[-m, m]];
    for (const [s0, s1] of segs) {
      if (dir === 'v') { wRect(a, s0, b, s1, L.z, M.copper, order, -10); if (w * k >= 4) wRect(a, s0, a + w * 0.25, s1, L.z, M.copper, order + 1, 45); }
      else { wRect(s0, a, s1, b, L.z, M.copper, order, -10); if (w * k >= 4) wRect(s0, a, s1, a + w * 0.25, L.z, M.copper, order + 1, 45); }
    }
  }
  void li;
}
// Via tops on the wires of a level (squares the width of the wire).
function viasIn(L, ro, ri, order) {
  const { w, p, dir } = L.wire, step = L.vias, k = kz(L.z); if (!k || p * k < 3) return;
  const n = Math.ceil(ro / p), m = Math.ceil(ro / step);
  if ((2 * n + 1) * (2 * m + 1) > 5000) return;
  for (let i = -n; i <= n; i++) for (let j = -m; j <= m; j++) {
    if (hashF(i, j, 5) < 0.55) continue;
    const c = i * p + p / 2, a = j * step + (hashF(i, 9) * step) % step;
    const x = dir === 'v' ? c : a, y = dir === 'v' ? a : c, d = Math.hypot(x, y);
    if (d > ro - w || d < ri + w) continue;
    wRect(x - w / 2, y - w / 2, x + w / 2, y + w / 2, L.z + 1, M.steel, order, 20);
  }
}
// The M3 wire field (tier B): buses of four tracks on the plan floor (licence L2), vias on the buses.
function floorM3(S, order) {
  const k = kz(0); if (!k) return;
  const track = 30, bus = 4 * track, period = bus + 240, ro = 1700;
  if (period * k < 3) return;
  const n = Math.ceil(ro / period);
  for (let i = -n; i <= n; i++) {
    const y0 = i * period + 120, y1 = y0 + bus;              // channel 240 nm centred on y = 0, where the carrier lands
    const yc = (y0 + y1) / 2, m = Math.abs(yc) < ro ? Math.sqrt(ro * ro - yc * yc) : 0; if (!m) continue;
    wRect(-m, y0, m, y1, 0, M.copperDk, order, -10);
    if (track * k >= 1.6) for (let t = 0; t < 4; t++) wRect(-m, y0 + t * track + 4, m, y0 + t * track + track - 4, 0, M.copper, order + 1, t === 0 ? 40 : 0);
    if (track * k >= 2.5) for (let j = -60; j <= 60; j++) {
      if (hashF(i, j, 3) < 0.7) continue;
      const x = j * 100; if (Math.abs(x) > m - 40) continue;
      const t = Math.floor(hashF(i, j, 4) * 4);
      wRect(x - 15, y0 + t * track, x + 15, y0 + t * track + track, 30, M.steel, order + 2, 30);
    }
    // M2 below the channel: dark tracks across, seen between the buses
    if (track * k >= 2) for (let j = -30; j <= 30; j++) { const x = j * 120; if (Math.abs(x) > m) continue; wRect(x, y1 + 6, x + 30, y1 + 234, -80, M.floor, order - 1, -45); }
  }
}

// Version C: the openings, each with a lit rim while it is on the screen. Returns the count passed.
const RINGS = [
  { id: 'MOLD WINDOW', rect: true, hx: WORLD.mold[0], hy: WORLD.mold[1], z: WORLD.zMold },
  { id: 'PASSIVATION WINDOW', rect: true, hx: WORLD.win / 2, hy: WORLD.win / 2, z: WORLD.zPass, c: WORLD.padC },
  { id: 'PORT BORE', r: 6000, z: 6000 },
  { id: 'TOP METAL OPENING', r: 4000, z: 4000 },
  { id: 'UPPER WIRE OPENING', r: 2600, z: 1800 },
  { id: 'VIA LEVEL OPENING', r: 1700, z: 600 },
  { id: 'WIRE GAP', gap: true, hy: 120, z: 0 },
];
// Version C: the opening the camera is heading for, and its size (for the caption).
function ringNow(S) {
  for (let i = 0; i < RINGS.length; i++) {
    const Rg = RINGS[i], k = kz(Rg.z); if (!k) continue;
    if ((Rg.rect || Rg.gap ? Rg.hy : Rg.r) * k < 250 || i === RINGS.length - 1) return { i, Rg };
  }
  return { i: RINGS.length - 1, Rg: RINGS[RINGS.length - 1] };
}
const RING_SIZE = ['1.2 mm', '52 um', '12 um', '8 um', '5.2 um', '3.4 um', '240 nm'];
function rings(V, S) {
  for (let i = 0; i < RINGS.length; i++) {
    const Rg = RINGS[i], k = kz(Rg.z); if (!k) continue;
    const size = (Rg.rect || Rg.gap ? Rg.hy : Rg.r) * k;
    if (size < 3 || size > 900) continue;
    const glow = emis('#3fe0ff', size < 260 ? 0.8 : 0.5);
    const th = Math.max(1, Math.min(3, size / 40));
    if (Rg.gap) {
      for (const y of [-Rg.hy, Rg.hy]) { const yy = py(y, k); if (yy > -4 && yy < H + 4) sRect(0, Math.round(yy) - (y < 0 ? th : 0), W, th, '#3fe0ff', 470, glow); }
    } else if (Rg.rect) {
      const c = Rg.c || [0, 0], x0 = px(c[0] - Rg.hx, k), x1 = px(c[0] + Rg.hx, k), y0 = py(c[1] - Rg.hy, k), y1 = py(c[1] + Rg.hy, k);
      for (const [a, b, w, h] of [[x0, y0 - th, x1 - x0, th], [x0, y1, x1 - x0, th], [x0 - th, y0 - th, th, y1 - y0 + 2 * th], [x1, y0 - th, th, y1 - y0 + 2 * th]]) {
        if (a + w < -4 || a > W + 4 || b + h < -4 || b > H + 4) continue;
        const cx = Math.max(-4, a), cy = Math.max(-4, b), cw = Math.min(W + 4, a + w) - cx, ch = Math.min(H + 4, b + h) - cy;
        const r = sRect(cx, cy, cw, ch, '#3fe0ff', 470, glow); void r;
      }
    } else sRing(px(0, k), py(0, k), size, size - th, M.cyan, 470, 200, { emissive: glow });
  }
}

// The port ring on the pad: an outline, a barrier ring, spinning teeth, four posts with lamps.
function drawPortRing(V, S) {
  const r = V.pit[0].hole, z = WORLD.zPad, k = kz(z); if (!k) return;
  const R = r * k, sx = px(0, k), sy = py(0, k);
  if (R < 0.6) { rec('rbox', Math.round(sx), Math.round(sy), 1, 1, M.cyan, 402, 120, { emissive: emis('#3fe0ff', 0.9) }); return; }
  sRing(sx, sy, R * 1.42, R * 1.0, M.ink, 400, 0);
  sRing(sx, sy, R * 1.36, R * 1.06, M.barrier, 401, -10);
  sRing(sx, sy, R * 1.04, R * 0.96, M.cyan, 402, 60 + 120 * S.spin, { emissive: emis('#3fe0ff', Math.round((0.3 + 0.6 * S.spin) * 10) / 10) });
  if (R > 5) {
    const n = 12, spinAng = spinAngle(V, S.t);
    for (let i = 0; i < n; i++) {
      const a = spinAng + i * 2 * Math.PI / n;
      const tx = sx + Math.cos(a) * R * 1.21, ty = sy + Math.sin(a) * R * 1.21;
      rec('rbox', tx, ty, Math.max(1, R * 0.2), Math.max(1, R * 0.1), M.cyan, 403, -40 + 160 * S.spin, { rot: a + Math.PI / 2, emissive: S.spin > 0.5 ? emis('#3fe0ff', 0.5) : null });
    }
    for (let q = 0; q < 4; q++) {
      const a = Math.PI / 4 + q * Math.PI / 2, x = sx + Math.cos(a) * R * 1.58, y = sy + Math.sin(a) * R * 1.58;
      rec('circle', x, y, R * 0.34, R * 0.34, M.ink, 404, 0);
      rec('circle', x, y, R * 0.26, R * 0.26, M.copper, 405, 0);
      rec('circle', x, y, Math.max(1, R * 0.11), Math.max(1, R * 0.11), M.epi, 406, 120, { emissive: emis('#ff5a2a', 0.7) });
    }
  }
}
function spinAngle(V, t) {
  // angle = integral of the spin rate: it speeds up through the buildup, then keeps turning
  const c = V.close, w0 = 0.6, w1 = 9;
  const a = t < c ? w0 * t + (w1 - w0) * t * t * t / (3 * c * c) : w0 * c + (w1 - w0) * c / 3 + w1 * (t - c);
  return a;
}

// ------------------------------------------------------------------ the hero (the plan rig of the game)
let RIG = null;
function rigOf() { if (!RIG) { RIG = createAnimator(loadBuiltinRig(HERO_RIGS.top)); RIG.setFacing(0); } return RIG; }
const IDLE_LEN = 12 / 8;
function drawHero(V, S) {
  const z = S.heroZ, k = kz(z); if (!k) return null;
  const sizePx = S.heroNm * k, sx = px(S.heroX, k), sy = py(S.heroY, k);
  const box = { x: sx, y: sy, size: sizePx };
  if (sizePx < 4.5) {
    // a single pixel: the carrier is smaller than one pixel on the screen
    const blink = S.phase === 'beat' ? (Math.floor(S.t * 6) % 2 === 0) : true;
    const c = blink ? '#e8ffff' : '#3fe0ff';
    sRect(Math.round(sx), Math.round(sy), 1, 1, c, 760, emis('#5ff3ff', 1));
    if (sizePx > 1.6) sRect(Math.round(sx) - 1, Math.round(sy), 3, 1, '#3fe0ff', 759, emis('#3fe0ff', 0.6));
    box.pixel = true;
    return box;
  }
  const a = rigOf();
  const pose = a.poseAt('idle', (S.t % IDLE_LEN));
  const recs = a.toShapes(pose, { x: 0, y: 0 }, { biome: 'B1', squash: { x: 1, y: 1 }, zBase: 0, facing: 0 });
  const sc = sizePx / 20, kx = sc * (1 + 0.1 * S.crouch), ky = sc * (1 - 0.2 * S.crouch);
  for (const r0 of recs) {
    const r = A.rec();
    r.type = r0.type; r.x = sx + r0.x * kx; r.y = sy + r0.y * ky; r.w = r0.w * kx; r.h = r0.h * ky; r.r = (r0.r || 0) * sc; r.rot = r0.rot || 0;
    if (r0.pts) { r.pts = r0.pts.map((v, i) => v * (i % 2 ? ky : kx)); }
    r.ramp = r0.ramp; r.palette = r0.palette || r0.ramp[Math.min(2, r0.ramp.length - 1)]; r.step = r0.step; r.normalMode = r0.normalMode || 'flat';
    r.bevel = r0.bevel || 0; r.emissive = r0.emissive || null; r.z = 700 + (r0.z || 0); r.mask = sc < 0.6 && r0.mask === 'outline' ? 'none' : r0.mask; r.height = r0.height; r.material = r0.material;
    OUT.push(r);
  }
  return box;
}

// ------------------------------------------------------------------ effects
function streaks(V, S) {
  const amt = V.streak * clamp01((S.speed - 0.45) / 0.9);
  if (amt <= 0.02 || S.phase !== 'dive') return;
  const n = Math.round(14 + 46 * amt);
  for (let i = 0; i < n; i++) {
    const ang = hashF(i, 21) * Math.PI * 2;
    const ph = (hashF(i, 22) + S.travel * (1.6 + hashF(i, 23))) % 1;
    const r0 = 26 * Math.exp(ph * 2.6);
    const len = Math.min(140, r0 * (0.12 + 0.5 * S.speed * amt));
    const c = Math.cos(ang), s = Math.sin(ang);
    const x0 = CAM.ox + c * r0, y0 = CAM.oy + s * r0, x1 = x0 + c * len, y1 = y0 + s * len;
    const wd = 0.5 + 0.5 * (r0 > 120 ? 1 : 0);
    const p = [x0 - s * wd, y0 + c * wd, x1 - s * wd, y1 + c * wd, x1 + s * wd, y1 - c * wd, x0 + s * wd, y0 - c * wd];
    const col = hashF(i, 24) < 0.3 ? '#e8ffff' : '#3fe0ff';
    sQuad(p, [col, col, col], 800, 255, { emissive: emis(col, 0.4) });
  }
}
// B: the slam on arrival, a ring that runs out from the carrier.
function slamRing(S, hero) {
  if (!hero || S.slam <= 0 || S.slam > 0.45) return;
  const q = S.slam / 0.45, R = 12 + 260 * Math.pow(q, 0.6), th = Math.max(1, 4 * (1 - q));
  sRing(hero.x, hero.y, R, R - th, M.cyan, 810, 180, { emissive: emis('#3fe0ff', 0.7) });
}

// ------------------------------------------------------------------ HUD
const UI = SH.ui, DIM = '#7d8a90', PANEL = SH.panel, SIG = SH.signal;
function text(str, x, y, color, sc = 1, order = 930) { const n = OUT.length; textInto(A, OUT, str, Math.round(x), Math.round(y), color, sc); for (let i = n; i < OUT.length; i++) OUT[i].z = order; }
function panel(x, y, w, h, order = 920) { sRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h), PANEL, order); }
export function fmtLen(nm) {
  const f = (v) => (v >= 100 ? String(Math.round(v)) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
  if (nm >= 1e6) return f(nm / 1e6) + ' mm';
  if (nm >= 1e3) return f(nm / 1e3) + ' um';
  return f(nm) + ' nm';
}
// The rail: the screen's width in real units on a log scale, 3 mm at the top to 1 um at the bottom.
const RAIL = { x: 464, y0: 30, y1: 238, top: 3e7, bot: 1e3 };
const railY = (nm) => lerp(RAIL.y0, RAIL.y1, clamp01(Math.log10(RAIL.top / nm) / Math.log10(RAIL.top / RAIL.bot)));
// In the game (frame(t, opts) with opts.game) the draft label is hidden; opts.hint shows SKIP at the lower right.
const GAME = { on: false, hint: false };
function hud(V, S, hero, layer) {
  // version tag
  if (!GAME.on) text('DRAFT ' + V.id + '  ' + V.name, 6, 6, DIM, 1, 930);
  if (GAME.hint) text('SKIP', 446, 258, DIM, 1, 930);
  // big live readout of the field
  const label = fmtLen(S.field);
  const wBig = textWidth(label, 2);
  panel(240 - wBig / 2 - 5, 4, wBig + 10, 14, 920);
  text(label, 240 - wBig / 2, 6, S.phase === 'dive' ? '#e8ffff' : UI, 2, 930);
  const sub = 'SCREEN WIDTH   1 PX = ' + fmtLen(S.nmPerPx);
  const wSub = textWidth(sub);
  text(sub, 240 - wSub / 2, 21, DIM, 1, 930);
  // rail
  sRect(RAIL.x, RAIL.y0, 1, RAIL.y1 - RAIL.y0, '#4a555c', 925);
  for (const [nm, lab] of [[1e7, '10 mm'], [1e6, '1 mm'], [1e5, '100 um'], [1e4, '10 um'], [1e3, '1 um']]) {
    const y = Math.round(railY(nm)), passed = S.field < nm && S.t > 0.1;
    sRect(RAIL.x - 3, y, 7, 1, passed ? SIG : '#7d8a90', 926);
    text(lab, RAIL.x - 5 - textWidth(lab), y - 2, passed ? SIG : DIM, 1, 930);
    for (let m = 2; m < 10; m++) { const yy = Math.round(railY(nm * m)); if (yy > RAIL.y0 && yy < RAIL.y1) sRect(RAIL.x - 1, yy, 3, 1, '#4a555c', 925); }
  }
  const my = Math.round(railY(S.field));
  sRect(RAIL.x + 2, my - 1, 6, 3, '#e8ffff', 931, emis('#5ff3ff', 0.6));
  sRect(RAIL.x - 2, my, 4, 1, '#e8ffff', 931);
  // the carrier pointer while it is a pixel
  if (hero && hero.pixel && S.phase !== 'arrival') {
    const x = Math.round(hero.x), y = Math.round(hero.y);
    if (x > 10 && x < W - 60 && y > 30 && y < H - 20) {
      const s = 'YOU ' + fmtLen(S.heroNm);
      sRect(x + 3, y - 5, 6, 1, UI, 931); sRect(x + 3, y - 5, 1, 3, UI, 931);
      panel(x + 9, y - 8, textWidth(s) + 4, 9, 928);
      text(s, x + 11, y - 6, UI, 1, 932);
    }
  }
  // the layer the camera is passing
  if (V.rings && (S.phase === 'dive' || S.phase === 'beat')) {
    const { i, Rg } = ringNow(S);
    layer = { name: Rg.id, size: RING_SIZE[i] + ' ACROSS', n: i + 1, of: RINGS.length, ring: true };
  }
  if (layer && S.phase !== 'arrival') {
    const s1 = layer.name, s2 = layer.size;
    const w1 = Math.max(textWidth(s1), textWidth(s2)) + 8;
    panel(6, 238, w1, 26, 920);
    sRect(6, 238, 2, 26, SIG, 921);
    text(s1, 11, 242, UI, 1, 930);
    text(s2, 11, 251, DIM, 1, 930);
    text((layer.ring ? 'RING ' : 'LAYER ') + layer.n + ' OF ' + layer.of, 11, 230, layer.ring ? SIG : DIM, 1, 930);
  }
  // the name card and the comparison
  if (S.card >= 0) {
    const L = V.id === 'E'
      ? ['TIER B: THE UPPER WIRES', 'M6 COPPER, 400 nm PITCH', 'YOU: 700 nm   1 PX = 35 nm']
      : ['TIER B: THE WIRE FIELD', 'M3 COPPER, 30 nm PITCH', 'YOU: 100 nm   1 PX = 5 nm'];
    const n = Math.floor(S.card * 40);                       // typed on, 40 letters a second
    const w = textWidth(L[0], 2) + 16, x = 240 - w / 2, y = 186;
    panel(x, y, w, 40, 950);
    sRect(x, y, w, 1, SIG, 951); sRect(x, y + 39, w, 1, SIG, 951);
    text(L[0].slice(0, n), x + 8, y + 5, UI, 2, 955);
    text(L[1].slice(0, Math.max(0, n - 10)), x + 8, y + 20, DIM, 1, 955);
    text(L[2].slice(0, Math.max(0, n - 18)), x + 8, y + 29, SIG, 1, 955);
  }
  if (S.compare >= 0) {
    const s = V.id === 'E' ? '100 TIMES SMALLER THAN A HAIR' : '700 TIMES SMALLER THAN A HAIR';
    const n = Math.floor(S.compare * 45), w = textWidth(s, 2) + 16, x = 240 - w / 2, y = 36;
    panel(x, y, w, 16, 950);
    text(s.slice(0, n), x + 8, y + 3, '#ffd36b', 2, 955);
    // The quiet after the slam: once the line is typed, a cursor blinks at its end (3 Hz), so the picture still lives.
    if (V.smooth && n >= s.length && Math.floor(S.compare * 3) % 2 === 0) sRect(x + 8 + textWidth(s, 2) + 2, y + 3, 4, 10, '#ffd36b', 955);
  }
}
// Which layer the camera is passing, by the field width. Real order, top to bottom.
const LAYERS_AD = [
  { from: 1e12, name: 'PACKAGE EDGE: THE OPENED MOLD', size: 'DECAP WINDOW 1.2 mm' },
  { from: 700e3, name: 'GOLD BOND WIRES', size: '25 um ACROSS' },
  { from: 330e3, name: 'A HUMAN HAIR', size: '70 um ACROSS' },
  { from: 120e3, name: 'PASSIVATION WINDOW OVER THE PAD', size: '52 um' },
  { from: 40e3, name: 'BOND PAD AND PRINT PORT', size: 'PORT 12 um' },
  { from: 9e3, name: 'TOP METAL', size: 'WIRES 1 um WIDE' },
  { from: 5.2e3, name: 'UPPER WIRES', size: 'WIRES 200 nm WIDE' },
  { from: 3.3e3, name: 'VIAS AND LOWER WIRES', size: 'WIRES 50 nm WIDE' },
  { from: 2.7e3, name: 'THE WIRE FIELD: M3', size: '30 nm PITCH' },
];
const LAYERS_E = [
  { from: 1e12, name: 'THE PACKAGE ON ITS BOARD', size: '12 mm ACROSS' },
  { from: 4e6, name: 'PACKAGE EDGE: THE OPENED MOLD', size: 'DECAP WINDOW 1.2 mm' },
  { from: 700e3, name: 'GOLD BOND WIRES', size: '25 um ACROSS' },
  { from: 330e3, name: 'A HUMAN HAIR', size: '70 um ACROSS' },
  { from: 140e3, name: 'PASSIVATION WINDOW OVER THE PAD', size: '52 um' },
  { from: 70e3, name: 'BOND PAD AND PRINT PORT', size: 'PORT 32 um' },
  { from: 30e3, name: 'TOP METAL', size: 'WIRES 1 um WIDE' },
  { from: 24e3, name: 'UPPER WIRES: M6', size: '400 nm PITCH' },
];
function layerOf(V, S) {
  if (S.phase === 'buildup' || (S.phase === 'beat' && S.t < 1.0 + V.build) && !V.whip) {
    if (S.phase === 'buildup') return null;
  }
  if (S.phase !== 'dive' && S.phase !== 'beat') return null;
  const Ls = V.id === 'E' ? LAYERS_E : LAYERS_AD;
  let n = 0;
  for (let i = 0; i < Ls.length; i++) if (S.field < Ls[i].from) n = i;
  return { ...Ls[n], n: n + 1, of: Ls.length };
}

// ------------------------------------------------------------------ the frame
function build(V, T, S) {
  A = new Arena(false); OUT = []; CAM = camOf(S);
  BIAS.v = Math.round(128 - 95 * S.dim + 30 * S.lightUp);
  LIFT = Math.round(70 * S.dim);
  drawPackage(V);
  drawPit(V, S, !!V.rings);
  drawPortRing(V, S);
  drawWires();
  drawHair();
  drawMold();
  const hero = drawHero(V, S);
  streaks(V, S);
  slamRing(S, hero);
  BIAS.v = 128;
  hud(V, S, hero, layerOf(V, S));
  // lights: the port (cyan, stronger as the ring spins up), the carrier, and the light that comes up on arrival
  const lights = [];
  const kp = kz(WORLD.zPad);
  if (kp) {
    const R = V.pit[0].hole * kp;
    lights.push({ x: px(0, kp), y: py(0, kp), z: 30, color: '#3fe0ff', radius: Math.max(40, Math.min(260, R * 2.4)), intensity: 0.5 + 1.1 * S.spin, shadow: false, kind: 'point', id: 'port' });
  }
  if (hero) lights.push({ x: hero.x, y: hero.y - 4, z: 20, color: '#5ff3ff', radius: 70, intensity: V.smooth && S.slam > 0.5 ? 0.6 + 0.15 * Math.sin((S.slam - 0.5) * Math.PI * 1.6) : 0.6, shadow: false, kind: 'point', id: 'hero' });
  if (S.lightUp > 0) lights.push({ x: CX0, y: CY0, z: 60, color: '#ffd08a', radius: 40 + 420 * S.lightUp, intensity: 0.55 * S.lightUp, shadow: false, kind: 'point', id: 'arrive' });
  const amb = 0.8;
  return {
    shapes: OUT, clear: '#04080c', palette: 'B1', camera: { x: 0, y: 0, zoom: 1, view: 'plan' }, ambient: [amb, amb * 1.02, amb * 1.12], lights, key: null,
    info: { t: S.t, phase: S.phase, pu: S.pu, nmPerPx: S.nmPerPx, field: S.field, heroNm: S.heroNm, heroPx: hero ? hero.size : 0, H: S.H, shapes: OUT.length,
      layer: layerOf(V, S)?.name || '', speed: S.speed },
  };
}
