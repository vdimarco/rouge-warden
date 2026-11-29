// Neon Stack: one loop, plain objects, camera snapped once per frame.
import { TILE, build, pathfind, RUNNER_BOX, hackStep, rayHits, hitsMachine } from "./world.mjs";
import { atlasUrl } from "./art/atlas-data.mjs";
import { createRenderer, lookAt, perspective, mul } from "./render.mjs";
import * as sfx from "./sound.mjs";

const FOV_PORTRAIT = 20 * Math.PI / 180;
const FOV_LAND = 30 * Math.PI / 180;
const RUNNER_SCALE = 1.64 / 1.5 * (1.64 / 1.66);
const TILES = 10;
const SUN = norm([0.48, 0.84, 0.26]);
const HAZE = [0x1f / 255, 0x2a / 255, 0x3a / 255];
const SMOG = [0x8a / 255, 0x83 / 255, 0x78 / 255];
const canvas = document.getElementById("view");
const params = new URLSearchParams(location.search);
const world = build(params.get("seed") || 1);
let renderer;
try {
  renderer = createRenderer(canvas);
} catch (e) {
  // No WebGL2: say so, rather than leave an empty page.
  const note = document.getElementById("nogl");
  if (note) note.hidden = false;
  throw e;
}
let lastDt = 1 / 60;

const player = { x: world.spawn.x, y: world.spawn.y };
let yaw = 20;
let tilt = 55;
let attract = true;
let eatClick = false;
let cutaway = true;
let route = [];
let time = 0;
const override = [null, null, null, null, null, null];
const fade = [1, 1, 1, 1, 1, 1];
let facing = 1;
let head = 0;
let faceWant = 1;
let faceT = 1;
let moving = false;
let speed = 0;
const stick = { x: 0, y: 0 };
let stickTimer = 0;
let wish = { x: 0, y: -1 };
let pose = "";
const keys = new Set();
const active = new Map();
let dragged = false;
let multi = false;
const samples = [];
let frameMs = 0;
let fps = 0;
let ready = false;
const dpr0 = window.devicePixelRatio || 1;
const locked = params.get("ratio");
let ratio = locked ? Math.min(Number(locked), dpr0) : Math.min(dpr0, 1.5);
let cool = 0;
let hack = { held: 0, flash: 0, cool: 0 };
let holding = false;
let warmed = 0;
const drops = new Float32Array(120);
for (let i = 0; i < 60; i++) {
  drops[i * 2] = (i * 97) % 311;
  drops[i * 2 + 1] = (i * 53) % 211;
}
const hz = 8 + (world.seed % 5);

function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function wrap(d) { return ((d % 360) + 360) % 360; }
function clampTilt(d) { return Math.max(20, Math.min(87, d)); }
function phone() { return window.innerWidth < 800; }
// In-plane half-width so the skyline meets both side edges. axis 0 extends in X, 1 in Z.
function skyHalf(cam, focus, fov, aspect, sky, axis) {
  const f = norm(sub(focus, cam));
  let right = cross(f, [0, 1, 0]);
  const rl = Math.hypot(right[0], right[1], right[2]) || 1;
  right = right.map((v) => v / rl);
  const rel = sub(sky, cam);
  const A = dot(rel, right);
  const B = Math.max(1, dot(rel, f));
  const tanH = Math.tan(fov / 2) * aspect;
  const ax = axis === 0 ? [1, 0, 0] : [0, 0, 1];
  const rx = dot(ax, right), fx = dot(ax, f);
  const hxR = (tanH * B - A) / (rx - tanH * fx || 1e-4);
  const hxL = (-tanH * B - A) / (rx + tanH * fx || 1e-4);
  const hx = Math.max(Math.abs(hxR), Math.abs(hxL)) * 1.06;
  return Math.min(28 * TILE, Math.max(2 * TILE, hx));
}
// One quad past the far side of the block, facing the camera, so a turn cannot
// swing it across a lot. Depth test keeps every building in front.
function placeSky(cam, focus, fov, aspect) {
  const f = norm(sub(focus, cam));
  const depthOf = (x, y, z) => (x - cam[0]) * f[0] + (y - cam[1]) * f[1] + (z - cam[2]) * f[2];
  const span = 6 * TILE;
  let farD = -1e9;
  for (const x of [0, span]) for (const z of [0, span]) for (const y of [0, 7 * TILE]) {
    farD = Math.max(farD, depthOf(x, y, z));
  }
  const fl = Math.hypot(f[0], f[2]) || 1;
  const fx = f[0] / fl, fz = f[2] / fl;
  const axisX = Math.abs(fx) >= Math.abs(fz);
  const sign = axisX ? (fx >= 0 ? 1 : -1) : (fz >= 0 ? 1 : -1);
  const y0 = 3.7 * TILE, hz = 1.6 * TILE;
  let gap = 0.6 * TILE;
  let sx = 3 * TILE, sz = -1.2 * TILE, hx = 8 * TILE, orient = 2;
  for (let n = 0; n < 10; n++) {
    const plane = sign > 0 ? span + gap : -gap;
    if (axisX) {
      const denom = Math.abs(f[0]) < 1e-4 ? 1e-4 : f[0];
      const t = (plane - cam[0]) / denom;
      sx = plane;
      sz = cam[2] + f[2] * t;
      orient = 1;
    } else {
      const denom = Math.abs(f[2]) < 1e-4 ? 1e-4 : f[2];
      const t = (plane - cam[2]) / denom;
      sz = plane;
      sx = cam[0] + f[0] * t;
      orient = 2;
    }
    hx = skyHalf(cam, focus, fov, aspect, [sx, y0, sz], axisX ? 1 : 0);
    const pts = [];
    for (const du of [-hx, hx]) for (const dy of [-hz, hz]) {
      pts.push(axisX ? [sx, y0 + dy, sz + du] : [sx + du, y0 + dy, sz]);
    }
    const nearest = Math.min(...pts.map((p) => depthOf(p[0], p[1], p[2])));
    if (nearest > farD + 2) break;
    gap += TILE;
  }
  const plane = sign > 0 ? span + gap : -gap;
  return { x: sx, z: sz, hx, orient, sign, plane: axisX ? sx : sz, axisX };
}
function solid(tx, ty) {
  return tx < 0 || ty < 0 || tx >= 6 || ty >= 6 || world.blocked[tx][ty];
}
function free(x, y) { return !solid(Math.floor(x), Math.floor(y)) && !hitsMachine(x, y); }
// Routes go round the corridor machine: a tile whose centre the machine covers is closed to paths too.
function walkBlocked(tx, ty) { return solid(tx, ty) || hitsMachine(tx + 0.5, ty + 0.5); }
function viewDelta(mx, my) {
  const yr = yaw * Math.PI / 180;
  const sy = my / Math.max(0.25, Math.sin(tilt * Math.PI / 180));
  const upx = -Math.sin(yr);
  const upz = -Math.cos(yr);
  const rx = -upz;
  const rz = upx;
  const len = Math.hypot(mx, sy) || 1;
  return [(mx * rx - sy * upx) / len, (mx * rz - sy * upz) / len];
}
function tryMove(dx, dy) {
  const nx = player.x + dx, ny = player.y + dy;
  if (free(nx, ny)) { player.x = nx; player.y = ny; return; }
  if (free(nx, player.y)) player.x = nx;
  else if (free(player.x, ny)) player.y = ny;
}
function hits(ax, az, bx, bz, box) {
  const dx = bx - ax, dz = bz - az;
  let t0 = 0, t1 = 1;
  const slabs = [[dx, ax, box.x - box.hx, box.x + box.hx], [dz, az, box.z - box.hz, box.z + box.hz]];
  for (const [d, o, min, max] of slabs) {
    if (Math.abs(d) < 1e-8) { if (o < min || o > max) return false; continue; }
    let tA = (min - o) / d, tB = (max - o) / d;
    if (tA > tB) { const s = tA; tA = tB; tB = s; }
    t0 = Math.max(t0, tA); t1 = Math.min(t1, tB);
    if (t0 > t1) return false;
  }
  return true;
}
let lastCam = [0, 0, 0];
for (const s of world.slices) s.uv0 = s.uv.slice();

// The heist: grab what shards you dare, hack the terminal, slip the searchlights, reach the exit.
// Feel numbers, all in tiles and seconds. The runner walks 3 tiles a second.
const HACK_S = 1.2;
const HACK_R = 0.45;
const SHARD_R = 0.42;
const SHARD_BONUS = 2;
// The final time is the run time less 2 s a shard. Gold needs all three shards and a final under 7.5 s, silver a final
// under 11 s, bronze any finish. Without shards a perfect run ends near 5.5 s, so gold is out of reach without them.
// Tuned against the autopilot over eight seeds (finals 3.2 to 7.1 s with all shards).
const MEDALS = [["gold", 7.5, 3], ["silver", 11, 0], ["bronze", Infinity, 0]];
const RANK = { gold: 3, silver: 2, bronze: 1, "": 0 };
const BEST_KEY = "neon-stack-best";
// The street light sweeps columns 2 and 3 between the alleys and leaves the goals in the dark.
// x swings 2.5 to 3.5, so with the catch radius it reaches both curbs (1.95 to 4.05) at its extremes.
// y0 1.6 keeps its reach (to y 1.05) clear of the hack zone, which ends at y 0.95.
const SWEEP = { x: 3.0, wobble: 0.5, y0: 1.6, y1: 4.0, period: 7, catchR: 0.55, drawR: 0.8 };
// After the hack the alarm runs the street light 1.4 times faster and lights the gate: a second light that
// crosses the alley to the exit (column 1, rows 3 to 6, over the roofs) every 3.6 s. Wait at the corner, then dash.
const ALARM_RATE = 1.4;
const GATE = { x: 1.5, y0: 3.0, y1: 6.0, period: 3.6 };
// A near miss: the light passes within this much of its catch radius.
const CLOSE = 0.3;
const HITSTOP = 0.18;
const SPOTTED_S = 0.9;
const sameUV = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6);
const termSlice = world.slices.find((s) => s.kind === 9 && sameUV(s.uv0, frameUV("terminal_0")));
const exitSlice = world.slices.find((s) => s.kind === 9 && sameUV(s.uv0, frameUV("exit_locked")));
const lightSlot = {
  x: 0, z: 0, y: 0.4, hx: SWEEP.drawR * TILE, hz: SWEEP.drawR * TILE, uv: frameUV("asphalt_0"),
  kind: 17, sign: 0, bid: -1, low: true, orient: 0,
};
const gateSlot = { ...lightSlot };
const goalSlot = { ...lightSlot, sign: 2, y: 0.35 };
const beamSlot = { ...lightSlot, sign: 3, orient: 2, low: false };
// Shards: three of these open tiles, picked by the seed. Two are off the light's path, the street ones are not.
// Only tiles a walk can reach from the spawn count (the machine closes the east alley at row 2).
const SHARD_SPOTS = [[0.5, 2.5], [3.5, 1.5], [4.5, 4.5], [3.5, 4.5], [5.5, 4.5], [3.5, 0.5]];
const reachable = (() => {
  const seen = new Set(), todo = [[Math.floor(world.spawn.x), Math.floor(world.spawn.y)]];
  while (todo.length) {
    const [x, y] = todo.pop();
    const k = x + "," + y;
    if (seen.has(k) || walkBlocked(x, y)) continue;
    seen.add(k);
    todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return seen;
})();
const shardSpots = (() => {
  const ok = SHARD_SPOTS.filter(([x, y]) => free(x, y) && reachable.has(Math.floor(x) + "," + Math.floor(y)));
  const out = [];
  for (let i = 0; i < 3 && ok.length; i++) out.push(ok.splice((world.seed * 7 + i * 3) % ok.length, 1)[0]);
  return out.map(([x, y]) => ({ x, y }));
})();
const shardSlots = shardSpots.map(() => ({ ...lightSlot, sign: 4, orient: 2, low: false }));
// The best run, as { t: final seconds, m: medal }. A better medal beats a faster time.
function readBest() {
  try {
    const v = JSON.parse(localStorage.getItem(BEST_KEY) || "null");
    return v && v.t >= 0 && v.m in RANK ? v : null;
  } catch { return null; }
}
function saveBest(v) {
  try { localStorage.setItem(BEST_KEY, JSON.stringify(v)); } catch { /* private window: keep it for this visit */ }
}
const heist = {
  on: true, phase: "terminal", hackT: 0, t: 0, sweepT: 0, gateT: 0, started: false,
  caught: 0, stop: 0, spotted: 0, last: 0, final: 0, medal: "", best: readBest(),
  got: [], near: false, closes: 0, pin: null, flash: 0, shake: 0, auto: false,
};
// Medals use the final as shown, in tenths, and "under" is strict: a shown 0:07.5 is silver.
function medalFor(final, shards) {
  const shown = Math.round(final * 10) / 10;
  for (const [name, t, need] of MEDALS) if (shown < t && shards >= need) return name;
  return "";
}
function sweepAt(t) {
  const k = 0.5 - 0.5 * Math.cos(t / SWEEP.period * Math.PI * 2);
  return { x: SWEEP.x + SWEEP.wobble * Math.sin(t / (SWEEP.period * 0.43) * Math.PI * 2), y: SWEEP.y0 + (SWEEP.y1 - SWEEP.y0) * k };
}
function gateAt(t) {
  const k = 0.5 - 0.5 * Math.cos(t / GATE.period * Math.PI * 2);
  return { x: GATE.x, y: GATE.y0 + (GATE.y1 - GATE.y0) * k };
}
// Every light that can catch the runner right now, at heist times (sweep, gate) shifted by dt.
function lightsAt(dt = 0) {
  const rate = heist.phase === "exit" ? ALARM_RATE : 1;
  const out = [sweepAt(heist.sweepT + dt * rate)];
  if (heist.phase === "exit") out.push(gateAt(heist.gateT + dt));
  return out;
}
function setDoors(open) {
  if (termSlice) termSlice.uv0 = frameUV(open ? "terminal_1" : "terminal_0");
  if (exitSlice) exitSlice.uv0 = frameUV(open ? "exit_open" : "exit_locked");
}
function resetHeist() {
  Object.assign(heist, {
    phase: "terminal", hackT: 0, t: 0, gateT: 0, started: false, caught: 0, stop: 0, spotted: 0,
    got: [], near: false, closes: 0, flash: 0, shake: 0, final: 0, medal: "",
  });
  setDoors(false);
  sfx.alarm(false);
  player.x = world.spawn.x;
  player.y = world.spawn.y;
  route = [];
  speed = 0;
  pose = "";
}
function frozen() { return heist.on && (heist.caught > 0 || heist.stop > 0 || heist.phase === "done"); }
let stepClock = 0;
function heistStep(dt) {
  if (!heist.on || attract) return;
  heist.flash = Math.max(0, heist.flash - dt);
  heist.shake = Math.max(0, heist.shake - dt);
  // Hit-stop: the world holds still for a beat, lights included.
  if (heist.stop > 0) { heist.stop = Math.max(0, heist.stop - dt); return; }
  const rate = heist.phase === "exit" ? ALARM_RATE : 1;
  heist.sweepT = heist.pin != null ? heist.pin : heist.sweepT + dt * rate;
  if (heist.phase === "exit") heist.gateT = heist.gatePin != null ? heist.gatePin : heist.gateT + dt;
  if (heist.phase === "done") return;
  if (heist.caught > 0) {
    heist.caught -= dt;
    if (heist.caught <= 0) {
      heist.caught = 0;
      pose = "";
      player.x = world.spawn.x;
      player.y = world.spawn.y;
      route = [];
      heist.hackT = 0;
    }
    return;
  }
  if (moving) {
    heist.started = true;
    stepClock -= dt;
    if (stepClock <= 0) { sfx.step(); stepClock = 0.28; }
  }
  if (heist.started) heist.t += dt;
  if (heist.auto) autopilot();
  // The exit wins over a light that touches it in the same frame.
  if (heist.phase === "exit") {
    const g = world.goals.exit;
    if (Math.hypot(player.x - g.x, player.y - g.y) < 0.6) {
      heist.phase = "done";
      heist.last = heist.t;
      heist.final = Math.max(0, Math.round((heist.t - SHARD_BONUS * heist.got.length) * 10) / 10);
      heist.medal = medalFor(heist.final, heist.got.length);
      const b = heist.best;
      if (!b || RANK[heist.medal] > RANK[b.m] || (RANK[heist.medal] === RANK[b.m] && heist.final < b.t)) {
        heist.best = { t: heist.final, m: heist.medal };
        saveBest(heist.best);
      }
      route = [];
      speed = 0;
      sfx.alarm(false);
      sfx.finish(heist.medal);
      return;
    }
  }
  let nearest = 9;
  for (const L of lightsAt()) nearest = Math.min(nearest, Math.hypot(player.x - L.x, player.y - L.y));
  if (nearest < SWEEP.catchR) {
    heist.stop = HITSTOP;
    heist.caught = SPOTTED_S;
    heist.spotted++;
    heist.flash = 0.35;
    heist.shake = 0.3;
    pose = "spotted";
    route = [];
    speed = 0;
    sfx.spotted();
    return;
  }
  const near = nearest < SWEEP.catchR + CLOSE;
  if (near && !heist.near) { heist.closes++; sfx.close(); }
  heist.near = near;
  shardSpots.forEach((s, i) => {
    if (heist.got.includes(i)) return;
    if (Math.hypot(player.x - s.x, player.y - s.y) < SHARD_R) { heist.got.push(i); sfx.shard(heist.got.length); }
  });
  if (heist.phase === "terminal") {
    const g = world.goals.terminal;
    if (Math.hypot(player.x - g.x, player.y - g.y) < HACK_R && !moving) {
      const before = Math.floor(heist.hackT / HACK_S * 8);
      heist.hackT += dt;
      pose = "hack";
      const after = Math.floor(heist.hackT / HACK_S * 8);
      if (after > before && after < 8) sfx.hackTick(after);
      if (heist.hackT >= HACK_S) {
        heist.phase = "exit";
        heist.hackT = HACK_S;
        heist.stop = 0.12;
        heist.flash = 0.2;
        pose = "";
        setDoors(true);
        sfx.hacked();
        sfx.alarm(true);
      }
    } else {
      if (pose === "hack") pose = "";
      heist.hackT = Math.max(0, heist.hackT - dt * 2);
    }
  }
}
// The autopilot: a bot that plays the heist the way a careful player does. Shards nearest first, then the
// terminal, then the exit; it steps one tile at a time and waits wherever a light would cross the next step.
function autoGoals() {
  const out = shardSpots.map((s, i) => ({ ...s, i })).filter((s) => !heist.got.includes(s.i));
  if (heist.phase === "terminal") {
    out.sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
    return [...out, world.goals.terminal];
  }
  return [world.goals.exit];
}
function safeAlong(ax, ay, bx, by, pad) {
  const d = Math.hypot(bx - ax, by - ay);
  const T = d / 3 + 0.45;
  for (let tau = 0; tau <= T; tau += 0.05) {
    const k = Math.min(1, tau / Math.max(0.001, d / 3));
    const px = ax + (bx - ax) * k, py = ay + (by - ay) * k;
    for (const L of lightsAt(tau)) if (Math.hypot(px - L.x, py - L.y) < SWEEP.catchR + pad) return false;
  }
  return true;
}
function autopilot() {
  if (route.length) return;
  const goal = autoGoals()[0];
  if (!goal) return;
  if (heist.phase === "terminal" && goal === world.goals.terminal && Math.hypot(player.x - goal.x, player.y - goal.y) < HACK_R) return;
  const path = pathfind(walkBlocked, player.x, player.y, goal.x, goal.y);
  let next = path.find((p) => Math.hypot(p[0] - player.x, p[1] - player.y) > 0.05);
  if (!next || (path.length && next === path[path.length - 1])) next = [goal.x, goal.y];
  if (safeAlong(player.x, player.y, next[0], next[1], 0.15)) { route = [next]; return; }
  // Waiting here is not safe either: step back to the last tile we came from.
  if (!safeAlong(player.x, player.y, player.x, player.y, 0.05) && heist.backTo) route = [heist.backTo];
}
function trackBack() {
  const c = [Math.floor(player.x) + 0.5, Math.floor(player.y) + 0.5];
  if (!heist.tile || heist.tile[0] !== c[0] || heist.tile[1] !== c[1]) { heist.backTo = heist.tile; heist.tile = c; }
}
const muteBtn = document.getElementById("mute");
function toggleMute() {
  sfx.setMuted(!sfx.isMuted());
  showMute();
}
function showMute() {
  if (!muteBtn) return;
  muteBtn.textContent = sfx.isMuted() ? "Sound off" : "Sound on";
  muteBtn.setAttribute("aria-pressed", sfx.isMuted() ? "true" : "false");
}
if (muteBtn) {
  showMute();
  // Blur after a click, so a later Enter or Space (drop in, run again) does not press the button too.
  muteBtn.addEventListener("click", () => { sfx.start(); toggleMute(); muteBtn.blur(); });
}
if (params.get("autopilot") === "1") heist.auto = true;
const hud = document.getElementById("hud");
const title = document.getElementById("title");
const flashEl = document.getElementById("flash");
let hudText = "";
function clock(t) {
  // Round to tenths first, so 9.96 reads 0:10.0 and 59.97 reads 1:00.0.
  const tenths = Math.round(t * 10);
  const m = Math.floor(tenths / 600), sec = (tenths - m * 600) / 10;
  return m + ":" + (sec < 10 ? "0" : "") + sec.toFixed(1);
}
const MEDAL_MARK = { gold: "★ GOLD", silver: "☆ SILVER", bronze: "· BRONZE" };
function shardsText() {
  return shardSpots.map((s, i) => (heist.got.includes(i) ? "◆" : "◇")).join("");
}
function hudLine() {
  if (!heist.on || attract) return "";
  if (heist.phase === "done") {
    const bonus = heist.got.length ? " − " + heist.got.length + "◆ " + (SHARD_BONUS * heist.got.length).toFixed(1) + " s = " + clock(heist.final) : "";
    const medal = heist.medal ? "  " + MEDAL_MARK[heist.medal] : "";
    const best = heist.best ? "Best " + clock(heist.best.t) + " " + MEDAL_MARK[heist.best.m] + " · " : "";
    return "Out in " + clock(heist.last) + bonus + medal + "\n" + best + (phone() ? "Tap to run again" : "Click or R (pad A) to run again");
  }
  const top = shardsText() + "  " + clock(heist.t);
  if (heist.caught > 0) return top + "\nSpotted · back to the start";
  if (heist.phase === "terminal") {
    if (heist.hackT > 0) {
      const n = Math.round(heist.hackT / HACK_S * 8);
      return top + "\nHacking " + "▮".repeat(n) + "▯".repeat(8 - n);
    }
    return top + "\nHack the terminal (amber ring)";
  }
  return top + "\nALARM · exit open · time the gate light";
}
function titleText() {
  const rule = "Gold: all 3 ◆ and under " + MEDALS[0][1] + " s";
  const best = heist.best ? rule + " · best " + clock(heist.best.t) + " " + MEDAL_MARK[heist.best.m] : rule;
  const go = phone() ? "Tap to drop in" : "Click or Enter (pad A) to drop in";
  return { best, go };
}
function drawHud() {
  if (title) {
    const show = heist.on && attract;
    if (title.hidden === show) title.hidden = !show;
    if (show) {
      const t = titleText();
      const key = t.best + t.go;
      if (title.dataset.key !== key) {
        title.dataset.key = key;
        title.querySelector(".best").textContent = t.best;
        title.querySelector(".go").textContent = t.go;
      }
    }
  }
  if (flashEl) {
    // A catch or the hack flashes the screen; the alarm pulses it red, 1.4 times a second, until the exit.
    // At most half strength: the catch should sting, not white out the street.
    const hit = heist.on ? 0.5 * Math.min(1, heist.flash / 0.35) : 0;
    const siren = heist.on && heist.phase === "exit" && heist.caught <= 0 ? 0.07 + 0.06 * Math.sin(time * Math.PI * 2.8) : 0;
    flashEl.style.opacity = Math.max(hit, siren).toFixed(2);
    flashEl.style.background = heist.caught > 0 || (hit <= siren) ? "#FF3D5A" : "#F3E9D6";
  }
  canvas.style.transform = heist.on && heist.shake > 0 ? "translate(" + (Math.round(Math.sin(time * 90) * 3)) + "px," + (Math.round(Math.cos(time * 70) * 2)) + "px)" : "";
  if (!hud) return;
  const t = hudLine();
  if (t === hudText) return;
  hudText = t;
  hud.textContent = t;
  hud.hidden = !t;
}
// Gamepad: left stick walks, LB and RB turn the camera, A or Start drops in and runs again.
const pad = { a: false };
function pollPad(dt) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = [...pads].find((p) => p && p.connected);
  if (!gp) return null;
  const dz = (v) => (Math.abs(v) < 0.25 ? 0 : v);
  const press = !!(gp.buttons[0] && gp.buttons[0].pressed) || !!(gp.buttons[9] && gp.buttons[9].pressed);
  if (press && !pad.a) {
    sfx.start();
    if (attract) attract = false;
    else if (heist.on && heist.phase === "done") { resetHeist(); sfx.click(); }
  }
  pad.a = press;
  if (gp.buttons[4] && gp.buttons[4].pressed) yaw -= 90 * dt;
  if (gp.buttons[5] && gp.buttons[5].pressed) yaw += 90 * dt;
  return { x: dz(gp.axes[0] || 0), y: dz(gp.axes[1] || 0) };
}
function aim(s, cam, uv) {
  const o = s.orient || 0;
  const back = o >= 1.5 ? cam[2] < s.z : o > 0.5 && cam[0] > s.x;
  s.hx = (back ? -1 : 1) * Math.abs(s.hx);
  s.uv = back ? [uv[2], uv[1], uv[0], uv[3]] : uv;
}
let shownOutline = { on: 0, colour: [0, 0, 0] };
function camera() {
  const tr = tilt * Math.PI / 180;
  const yr = yaw * Math.PI / 180;
  const aspect = renderer.view.artW / Math.max(1, renderer.view.artH);
  const portrait = renderer.view.artH > renderer.view.artW;
  const fov = portrait ? FOV_PORTRAIT : FOV_LAND;
  const hold = Math.tan(FOV_PORTRAIT / 2);
  const lens = Math.tan(fov / 2);
  const span = Math.abs(Math.cos(yr)) + Math.abs(Math.sin(yr));
  const establishing = !attract && player.y > 4;
  const tiles = portrait
    ? (attract ? 8.4 : establishing ? 6 : 7.25) * span
    : (attract ? TILES + 1 : establishing ? 10 : TILES);
  const dist = (tiles * TILE) / (2 * hold * aspect);
  const cx = (attract ? 3 : player.x) * TILE;
  const cz = (attract ? 3 : player.y) * TILE;
  const along = attract ? 16 : establishing ? TILE * (portrait ? -2 : -0.3125) : 36;
  const lift = establishing ? TILE * (portrait ? 4.125 : 5.625) : 0;
  const focus = [cx + Math.sin(yr) * along, lift, cz + Math.cos(yr) * along];
  const cam = [
    focus[0] + Math.cos(tr) * Math.sin(yr) * dist,
    focus[1] + Math.sin(tr) * dist,
    focus[2] + Math.cos(tr) * Math.cos(yr) * dist,
  ];
  const forward = norm(sub(focus, cam));
  let right = cross(forward, [0, 1, 0]);
  const rl = Math.hypot(right[0], right[1], right[2]);
  right = rl < 1e-5 ? [1, 0, 0] : right.map((v) => v / rl);
  const up = cross(right, forward);
  const wpp = (2 * dist * lens) / renderer.view.artH;
  const rel = sub(focus, cam);
  const vx = dot(rel, right), vy = dot(rel, up);
  const sx = Math.round(vx / wpp) * wpp - vx;
  const sy = Math.round(vy / wpp) * wpp - vy;
  cam[0] -= right[0] * sx + up[0] * sy;
  cam[1] -= right[1] * sx + up[1] * sy;
  cam[2] -= right[2] * sx + up[2] * sy;
  lastCam = cam;
  return { cam, focus, dist };
}
function scatterRain() {
  const w = renderer.view.artW || 320;
  const h = renderer.view.artH || 200;
  if (scatterRain.w === w && scatterRain.h === h) return;
  scatterRain.w = w;
  scatterRain.h = h;
  for (let i = 0; i < 60; i++) {
    drops[i * 2] = (i * 97) % w;
    drops[i * 2 + 1] = (i * 53) % h;
  }
}
function fit() {
  const cssW = window.innerWidth, cssH = window.innerHeight;
  const dpr = window.devicePixelRatio || 1;
  canvas.style.width = cssW + "px";
  canvas.style.height = cssH + "px";
  renderer.resize(cssW, cssH, dpr, ratio);
  const { backW, backH } = renderer.view;
  if (canvas.width !== backW || canvas.height !== backH) {
    canvas.width = backW;
    canvas.height = backH;
  }
}
function planes(dist) {
  return [Math.max(0.5, dist * 0.06), dist * 3.4];
}
function groundAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const { ox, oy, scale, artW, artH, backH } = renderer.view;
  const bx = (clientX - rect.left) * (canvas.width / rect.width);
  const byTop = (clientY - rect.top) * (canvas.height / rect.height);
  const ax = (bx - ox) / scale;
  const ay = artH - ((backH - byTop) - oy) / scale;
  if (ax < 0 || ay < 0 || ax >= artW || ay >= artH) return null;
  const hit = renderer.unproject(ax, ay);
  if (!hit) return null;
  return [hit[0] / TILE, hit[1] / TILE];
}
function onMachine(clientX, clientY) {
  const g = groundAt(clientX, clientY);
  if (!g) return false;
  const m = world.machine;
  const o = lastCam;
  const d = [g[0] * TILE - o[0], 0.05 - o[1], g[1] * TILE - o[2]];
  const span = [[m.x - m.hx, m.x + m.hx], [0, m.h], [m.z - m.hz, m.z + m.hz]];
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-6) { if (o[i] < span[i][0] || o[i] > span[i][1]) return false; continue; }
    let a = (span[i][0] - o[i]) / d[i], b = (span[i][1] - o[i]) / d[i];
    if (a > b) { const s = a; a = b; b = s; }
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return false;
  }
  return t0 <= 1;
}
function walkAt(clientX, clientY) {
  const hit = groundAt(clientX, clientY);
  if (!hit) return;
  route = pathfind(walkBlocked, player.x, player.y, hit[0], hit[1]);
}
function lightsNow() {
  const out = world.lights.map((l) => ({ ...l }));
  for (let i = 0; i < 6; i++) {
    const buzz = world.signs[i].buzz && (time % 3.6) < 0.08;
    const want = override[i] === false ? 0 : 1;
    const step = Math.min(Math.abs(want - fade[i]), lastDt / 0.15);
    fade[i] += Math.sign(want - fade[i]) * step;
    out[i].on = override[i] !== false && !buzz;
    out[i].intensity = buzz ? 0 : fade[i];
  }
  const fire = out.find((l) => l.type === "fire");
  if (fire) {
    const flick = 0.42 + 0.58 * Math.abs(Math.sin(time * hz * Math.PI * 2));
    fire.x += Math.sin(time * hz * 2.2) * 0.05;
    fire.z += Math.sin(time * hz * 3.1) * 0.35;
    fire.intensity = flick;
    fire.on = true;
  }
  return out;
}
function frameUV(name, flip) {
  const f = world.frames[name];
  let u0 = f.x / 1024, u1 = (f.x + f.w) / 1024;
  const v0 = 1 - (f.y + f.h) / 1024, v1 = 1 - f.y / 1024;
  if (flip) { const t = u0; u0 = u1; u1 = t; }
  return [u0, v0, u1, v1];
}
function flatPose() {
  return pose === "crouch" || pose === "hack" || pose === "spotted";
}
function runnerFrame() {
  if (pose === "idle") return "runner_idle";
  if (flatPose()) return "runner_" + pose;
  if (pose === "run" || moving) return "runner_run_" + (Math.floor(time * 8) % 2);
  return "runner_idle";
}
const STACK_N = 20;
const STACK_STEP = 1.2;
const stackSlots = Array.from({ length: STACK_N }, () => ({
  x: 0, z: 0, y: 0, hx: 0, hz: 0, uv: [0, 0, 0, 0],
  kind: 1, sign: 0, bid: -1, low: true, orient: 0,
}));
// The contact shadow: the widest slice, flat on the street, pushed away from the sun (sign -1).
const SHADOW_SLICE = 8;
const shadowSlot = {
  x: 0, z: 0, y: 0, hx: 0, hz: 0, uv: [0, 0, 0, 0],
  kind: 1, sign: -1, bid: -1, low: true, orient: 0,
};
const outlineSlot = {
  x: 0, z: 0, y: 0, hx: 0, hz: 0, uv: [0, 0, 0, 0],
  kind: 1, sign: 2, bid: -1, low: true, orient: 2,
};
// Flat cards and the outline ring share the stack's ground slice and its crown height.
function placeCard(s, fr, name, boost) {
  const px = (TILE / 16) * RUNNER_SCALE;
  const box = RUNNER_BOX[name];
  const ground = 0.5 * STACK_STEP * px;
  const span = (STACK_N - 1) * STACK_STEP * px;
  // A flat card foreshortens; the stack's top face does not. Standing poses use 1.5.
  const scale = span / (24 * px) * boost;
  const foot = ground - (boost > 1.2 ? 8 * px : 0);
  s.hx = fr.w * px / 2 * scale;
  s.hz = fr.h * px / 2 * scale;
  s.y = foot + s.hz - box.bottom * px * scale;
}
function stackKey() {
  if (pose === "run" || (pose !== "idle" && moving)) return "runner_stack_run_" + (Math.floor(time * 8) % 2);
  return "runner_stack_idle";
}
function pushStack(runner) {
  const fr = world.frames[stackKey()];
  const px = (TILE / 16) * RUNNER_SCALE;
  const x = player.x * TILE;
  const z = player.y * TILE;
  for (let i = 0; i < STACK_N; i++) {
    const s = stackSlots[i];
    const x0 = fr.x + i * 12;
    s.x = x;
    s.z = z;
    s.y = (i + 0.5) * STACK_STEP * px;
    s.hx = 12 * px / 2;
    s.hz = 10 * px / 2;
    s.uv[0] = x0 / 1024;
    s.uv[1] = 1 - (fr.y + 10) / 1024;
    s.uv[2] = (x0 + 12) / 1024;
    s.uv[3] = 1 - fr.y / 1024;
    // 0 at the feet, 1 at the hood: the shader shades the low slices so the stack has volume.
    s.sign = i / (STACK_N - 1);
    runner.push(s);
  }
  const top = stackSlots[SHADOW_SLICE];
  const sh = shadowSlot;
  const sl = Math.hypot(SUN[0], SUN[2]) || 1;
  sh.x = x - SUN[0] / sl * 2.5 * px;
  sh.z = z - SUN[2] / sl * 2.5 * px;
  sh.y = 0.3;
  sh.hx = top.hx * 1.15;
  sh.hz = top.hz * 1.15;
  sh.uv = top.uv;
  runner.push(sh);
}
function scene() {
  fit();
  const { cam, focus, dist } = camera();
  const aspect = renderer.view.artW / Math.max(1, renderer.view.artH);
  const portrait = renderer.view.artH > renderer.view.artW;
  const [near, far] = planes(dist);
  const view = lookAt(cam, focus, [0, 1, 0]);
  const proj = perspective(renderer.view.artH > renderer.view.artW ? FOV_PORTRAIT : FOV_LAND, renderer.view.artW / renderer.view.artH, near, far);
  const cuts = new Set();
  if (cutaway && !rayHits(cam[0], cam[2], player.x * TILE, player.y * TILE, world.machine)) {
    const px = player.x * TILE, pz = player.y * TILE;
    world.buildings.forEach((b, i) => { if (hits(cam[0], cam[2], px, pz, b)) cuts.add(i); });
    world.fillers.forEach((b) => { if (hits(cam[0], cam[2], px, pz, b)) cuts.add(b.bid); });
  }
  const lights = lightsNow();
  const runner = [];
  const rest = [];
  const runName = runnerFrame();
  const runFr = world.frames[runName];
  for (const s of world.slices) {
    if (s.kind === 1) {
      if (!flatPose()) continue;
      s.x = player.x * TILE;
      s.z = player.y * TILE;
      placeCard(s, runFr, runName, 1.5);
      s.uv = frameUV(runName, facing < 0);
      const yr = yaw * Math.PI / 180;
      s.orient = Math.abs(Math.sin(yr)) > Math.abs(Math.cos(yr)) ? 1 : 2;
      s.sign = 0;
      aim(s, cam, s.uv);
      runner.push(s);
    } else if (s.kind === 3 && s.sign >= 1) {
      const meta = world.signs[s.sign - 1];
      const on = override[s.sign - 1] !== false;
      s.uv = frameUV(meta.frame + (on ? "_on" : "_off"), false);
      if (s.bid < 0 || !cuts.has(s.bid) || s.low) rest.push(s);
    } else if (s.kind === 6) {
      s.uv = frameUV("steam_vent_" + (Math.floor(time * 8) % 4), false);
      aim(s, cam, s.uv);
      rest.push(s);
    } else if (s.kind === 5) {
      const placed = placeSky(cam, focus, portrait ? FOV_PORTRAIT : FOV_LAND, aspect);
      // Follow most of the walk so the sky shifts about a third as far as the lots,
      // and never cross back onto the block.
      const follow = 0.62;
      let x = placed.x + (player.x - world.spawn.x) * TILE * follow;
      let z = placed.z + (player.y - world.spawn.y) * TILE * follow;
      if (placed.axisX) x = placed.sign > 0 ? Math.max(x, placed.plane) : Math.min(x, placed.plane);
      else z = placed.sign > 0 ? Math.max(z, placed.plane) : Math.min(z, placed.plane);
      s.x = x;
      s.z = z;
      s.hx = placed.hx;
      s.orient = placed.orient;
      aim(s, cam, s.uv0);
      rest.push(s);
    } else if (s.bid < 0 || !cuts.has(s.bid) || s.low) {
      if (s.kind === 8 && s.sign < 0) {
        const zFace = (s.orient || 0) >= 1.5;
        const nx = zFace ? 0 : (s.hx < 0 ? 1 : -1);
        const nz = zFace ? (s.hx < 0 ? -1 : 1) : 0;
        if (nx * (cam[0] - s.x) + nz * (cam[2] - s.z) <= 0) continue;
      }
      if (s.kind === 16) s.sign = hack.flash > 0 ? 1 : 0;
      if (s.kind === 9 || s.kind === 12) aim(s, cam, s.uv0);
      rest.push(s);
    }
  }
  if (heist.on && !attract) {
    const [L, G] = lightsAt();
    lightSlot.x = L.x * TILE;
    lightSlot.z = L.y * TILE;
    // Red when it has you; a flicker of red when it passes close (the wind-up before a catch).
    const warn = heist.near ? 0.35 + 0.25 * Math.sin(time * 40) : 0;
    lightSlot.sign = heist.caught > 0 ? 1 : warn;
    rest.push(lightSlot);
    if (G) {
      gateSlot.x = G.x * TILE;
      gateSlot.z = G.y * TILE;
      gateSlot.sign = lightSlot.sign;
      rest.push(gateSlot);
    }
    const yr0 = yaw * Math.PI / 180;
    shardSpots.forEach((sp, i) => {
      if (heist.got.includes(i)) return;
      const sl = shardSlots[i];
      sl.x = sp.x * TILE;
      sl.z = sp.y * TILE;
      sl.hx = 0.26 * TILE;
      sl.hz = 0.34 * TILE;
      sl.y = (0.42 + 0.06 * Math.sin(time * 3 + i * 2)) * TILE;
      sl.orient = Math.abs(Math.sin(yr0)) > Math.abs(Math.cos(yr0)) ? 1 : 2;
      aim(sl, cam, lightSlot.uv);
      rest.push(sl);
    });
    const g = heist.phase === "terminal" ? world.goals.terminal : heist.phase === "exit" ? world.goals.exit : null;
    if (g && heist.caught <= 0) {
      // The ring stays inside the hack zone (HACK_R), so standing anywhere in it hacks.
      const r = (HACK_R - 0.05 + 0.04 * Math.sin(time * 5)) * TILE;
      goalSlot.x = g.x * TILE;
      goalSlot.z = g.y * TILE;
      goalSlot.hx = r;
      goalSlot.hz = r;
      rest.push(goalSlot);
      // The beam stands on the goal, three tiles tall, turned to face the camera like the runner card.
      const yr = yaw * Math.PI / 180;
      beamSlot.x = g.x * TILE;
      beamSlot.z = g.y * TILE;
      beamSlot.hx = 0.09 * TILE;
      beamSlot.hz = 1.5 * TILE;
      beamSlot.y = 1.5 * TILE;
      beamSlot.orient = Math.abs(Math.sin(yr)) > Math.abs(Math.cos(yr)) ? 1 : 2;
      // aim() turns hx toward the camera, as for the runner card, so back-face culling keeps the beam.
      aim(beamSlot, cam, lightSlot.uv);
      rest.push(beamSlot);
    }
  }
  if (!flatPose()) {
    pushStack(runner);
    const name = runnerFrame();
    const fr = world.frames[name];
    const s = outlineSlot;
    s.x = player.x * TILE;
    s.z = player.y * TILE;
    placeCard(s, fr, name, 1);
    const yr = yaw * Math.PI / 180;
    const facingCam = Math.cos(yr - head);
    const faceOn = Math.abs(facingCam);
    s.hx *= 0.7 + 0.3 * faceOn;
    if (facingCam < -0.4) s.hx *= 0.72;
    s.orient = Math.abs(Math.sin(yr)) > Math.abs(Math.cos(yr)) ? 1 : 2;
    s.sign = 2;
    aim(s, cam, frameUV(name, facing < 0));
    runner.push(s);
  }
  let nearD = 2;
  let outline = [0, 0, 0];
  let outlineOn = 0;
  for (const l of lights) {
    if (l.type !== "neon" || (l.intensity ?? 0) < 0.45) continue;
    const d = Math.hypot(l.x - player.x, l.y - player.y);
    if (d < 2 && d < nearD) {
      nearD = d;
      outlineOn = 1;
      const hex = l.colour;
      outline = [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
    }
  }
  shownOutline = { on: outlineOn, colour: outline.slice() };
  renderer.tile = TILE;

  const uL = new Float32Array(32);
  const uC = new Float32Array(32);
  const uI = new Float32Array(8);
  const halo = new Float32Array(32);
  const haloC = new Float32Array(32);
  const fadeU = new Float32Array(8);
  let rimx = SUN[0], rimz = SUN[2], best = 0;
  const rx = player.x * TILE, rz = player.y * TILE;
  lights.forEach((l, i) => {
    const x = l.x * TILE, y = l.z, z = l.y * TILE;
    uL[i * 4] = x; uL[i * 4 + 1] = y; uL[i * 4 + 2] = z; uL[i * 4 + 3] = l.sign >= 0 ? l.radius : 0;
    const hex = l.colour;
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    uC[i * 4] = r; uC[i * 4 + 1] = g; uC[i * 4 + 2] = b; uC[i * 4 + 3] = 1;
    uI[i] = l.intensity ?? 1;
    if (l.sign >= 0) fadeU[l.sign + 1] = l.intensity ?? 1;
    const dx = x - rx, dz = z - rz, dy = y - 8;
    const d = Math.hypot(dx, dy, dz) || 1;
    const a = Math.max(0, 1 - d / l.radius) * (l.intensity ?? 1);
    if (a > best) { best = a; rimx = dx / d; rimz = dz / d; }
    const onSign = l.sign >= 0 ? (l.intensity ?? 1) : 0;
    halo[i * 4 + 2] = onSign;
    haloC[i * 4] = r; haloC[i * 4 + 1] = g; haloC[i * 4 + 2] = b;
    const gx = l.x * TILE, gz = l.y * TILE;
    const dirx = Math.sin(yaw * Math.PI / 180), dirz = Math.cos(yaw * Math.PI / 180);
    const lim = 6 * TILE;
    const ex = Math.min(lim, Math.max(0, gx + dirx * TILE * 2));
    const ez = Math.min(lim, Math.max(0, gz + dirz * TILE * 2));
    l._ground = [gx, gz];
    l._end = [ex, ez];
    l._world = [x, y, z];
  });
  fadeU[0] = 1;
  const rl = Math.hypot(rimx, rimz) || 1;
  const vp = mul(proj, view);
  renderer.vp = vp;
  lights.forEach((l, i) => {
    const p = renderer.project([l._ground[0], 0.3, l._ground[1]]);
    const e = renderer.project([l._end[0], 0.3, l._end[1]]);
    const ah = renderer.view.artH;
    halo[i * 4] = p.x;
    halo[i * 4 + 1] = ah - p.y;
    halo[i * 4 + 3] = e.x;
    haloC[i * 4 + 3] = ah - e.y;
  });
  return {
    vp, slices: runner.concat(rest), runnerCount: runner.length, runnerPaper: false,
    outline, outlineOn,
    head,
    camXZ: [cam[0], cam[2]],
    runnerXZ: [player.x, player.y],
    frame: [runFr.x / 1024, 1 - (runFr.y + runFr.h) / 1024, (runFr.x + runFr.w) / 1024, 1 - runFr.y / 1024],
    sun: SUN, haze: HAZE, smog: SMOG,
    rim: [rimx / rl, rimz / rl],
    fade: fadeU, lights: uL, lightColor: uC, intensity: uI,
    drops, halo, haloColor: haloC, time, lightsApi: lights,
    // The night grade is what players see. Scene checks (the heist switched off) draw the block ungraded,
    // because their colour classifiers are written against the base palette.
    grade: heist.on ? 1 : 0,
  };
}
function step(dt) {
  if (attract) yaw += 12 * dt;
  if (keys.has("q")) yaw -= 90 * dt;
  if (keys.has("e")) yaw += 90 * dt;
  let mx = stick.x, my = stick.y;
  if (keys.has("a") || keys.has("arrowleft")) mx -= 1;
  if (keys.has("d") || keys.has("arrowright")) mx += 1;
  if (keys.has("w") || keys.has("arrowup")) my -= 1;
  if (keys.has("s") || keys.has("arrowdown")) my += 1;
  mx = Math.max(-1, Math.min(1, mx));
  my = Math.max(-1, Math.min(1, my));
  const padStick = pollPad(dt);
  if (padStick && (padStick.x || padStick.y)) { mx = Math.max(-1, Math.min(1, mx + padStick.x)); my = Math.max(-1, Math.min(1, my + padStick.y)); if (attract) { attract = false; sfx.start(); } }
  if (frozen()) { mx = 0; my = 0; route = []; speed = 0; }
  trackBack();
  const pushing = mx !== 0 || my !== 0;
  if (pushing) {
    const len = Math.hypot(mx, my) || 1;
    wish = { x: mx / len, y: my / len };
  }
  speed = Math.max(0, Math.min(1, speed + (pushing ? 1 : -1) * dt / 0.1));
  moving = false;
  if (speed > 0.001) {
    moving = true;
    route = [];
    const [dx, dy] = viewDelta(wish.x, wish.y);
    if (dx || dy) head = Math.atan2(dx, dy);
    if (Math.abs(dx) > 0.2) {
      const want = dx > 0 ? 1 : -1;
      if (want !== faceWant) { faceWant = want; faceT = 0; }
    }
    faceT += dt;
    if (faceT >= 0.08) facing = faceWant;
    tryMove(dx * 3 * speed * dt, dy * 3 * speed * dt);
  } else if (route.length) {
    const [tx, ty] = route[0];
    const dx = tx - player.x, dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    const step = 3 * dt;
    moving = true;
    if (dx || dy) head = Math.atan2(dx, dy);
    if (dx) facing = dx > 0 ? 1 : -1;
    // A route obeys the same collision as the stick: it slides along the machine, and gives up if it is stuck.
    const k = Math.min(1, step / Math.max(d, 1e-6));
    const ox = player.x, oy = player.y;
    tryMove(dx * k, dy * k);
    if (Math.hypot(player.x - tx, player.y - ty) < 1e-3 || d <= step && free(tx, ty)) { player.x = tx; player.y = ty; route.shift(); }
    else if (Math.hypot(player.x - ox, player.y - oy) < 1e-4) route = [];
  }
  hack = hackStep(hack, dt, holding);
  heistStep(dt);
  scatterRain();
  for (let i = 0; i < 60; i++) {
    let x = drops[i * 2] + 28 * dt;
    let y = drops[i * 2 + 1] - 28 * dt;
    const w = renderer.view.artW, h = renderer.view.artH;
    if (x >= w || y < 0 || x < 0 || y >= h) {
      x = (i * 97 + Math.floor(time * 13)) % w;
      y = (i * 53 + Math.floor(time * 29)) % h;
    }
    drops[i * 2] = Math.floor(x);
    drops[i * 2 + 1] = Math.floor(y);
  }
}
function frame(now) {
  const raw = Math.min(0.25, (now - (frame.then || now)) / 1000);
  frame.then = now;
  const dt = Math.min(0.1, raw);
  time = (time + dt) % 120;
  lastDt = dt;
  step(dt);
  if (!renderer.lost()) {
    const s = scene();
    renderer.draw(s);
    drawHud();
    frame.lights = s.lightsApi;
    ready = true;
  }
  samples.push(raw * 1000);
  if (samples.length > 60) samples.shift();
  if (fpsWant) {
    fpsWindow.push({ t: now, ms: raw * 1000 });
    while (fpsWindow.length && now - fpsWindow[0].t > 1000) fpsWindow.shift();
    if (now - (frame.fpsShown || 0) > 250 && fpsWindow.length) {
      const avg = fpsWindow.reduce((a, s) => a + s.ms, 0) / fpsWindow.length;
      fpsEl.textContent = avg > 0 ? (1000 / avg).toFixed(0) + " fps" : "";
      frame.fpsShown = now;
    }
  }
  frameMs = samples.reduce((a, b) => a + b, 0) / samples.length;
  fps = frameMs > 0 ? 1000 / frameMs : 0;
  warmed++;
  cool -= dt;
  const cap = Math.min(window.devicePixelRatio || 1, 2);
  if (!locked && warmed > 90 && cool <= 0) {
    if (frameMs < 12 && ratio + 0.25 <= cap + 1e-4) { ratio = Math.round((ratio + 0.25) * 4) / 4; cool = 2.5; fit(); }
    else if (frameMs > 28 && ratio - 0.25 >= 1) { ratio = Math.round((ratio - 0.25) * 4) / 4; cool = 2.5; fit(); }
  }
  requestAnimationFrame(frame);
}
frame.then = performance.now();

canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  try { canvas.setPointerCapture?.(e.pointerId); } catch (err) { /* already released */ }
  sfx.start();
  if (attract) { attract = false; eatClick = true; }
  active.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, btn: e.button, drag: false, machine: onMachine(e.clientX, e.clientY), done: heist.on && heist.phase === "done" });
  holding = [...active.values()].some((p) => p.machine) && hack.flash <= 0 && hack.cool <= 0;
  if (active.size >= 2) { multi = true; dragged = true; }
});
canvas.addEventListener("pointermove", (e) => {
  const p = active.get(e.pointerId);
  if (!p) return;
  if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 8) { p.drag = true; dragged = true; }
  if (phone() && active.size >= 2) {
    yaw -= (e.clientX - p.x) * 0.45;
    tilt = clampTilt(tilt + (e.clientY - p.y) * 0.15);
    p.x = e.clientX;
    p.y = e.clientY;
    stick.x = 0;
    stick.y = 0;
    multi = true;
    dragged = true;
  } else if (phone() && p.drag) {
    stick.x = Math.max(-1, Math.min(1, (e.clientX - p.sx) / 48));
    stick.y = Math.max(-1, Math.min(1, (e.clientY - p.sy) / 48));
  } else if (!phone() && p.btn === 2 && p.drag) {
    yaw -= (e.clientX - p.x) * 0.4;
    p.x = e.clientX;
  }
});
function endPointer(e) {
  const p = active.get(e.pointerId);
  if (!p) return;
  active.delete(e.pointerId);
  if (active.size) return;
  stick.x = 0;
  stick.y = 0;
  if (heist.on && heist.phase === "done" && p.done && !dragged && !multi && e.type === "pointerup" && (phone() || p.btn === 0)) {
    resetHeist();
    sfx.click();
    eatClick = false;
    dragged = false;
    multi = false;
    holding = false;
    return;
  }
  const walk = !eatClick && !dragged && !multi && !p.machine && (phone() || p.btn === 0);
  if (!active.size) holding = false;
  eatClick = false;
  dragged = false;
  multi = false;
  if (walk) walkAt(e.clientX, e.clientY);
}
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  attract = false;
  tilt = clampTilt(tilt - Math.sign(e.deltaY) * 3);
}, { passive: false });
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k.startsWith("arrow")) e.preventDefault();
  if (attract) attract = false;
  sfx.start();
  if (k === "m") { if (!e.repeat) toggleMute(); return; }
  if (heist.on && heist.phase === "done" && (k === "r" || k === "enter")) { resetHeist(); sfx.click(); return; }
  keys.add(k);
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

window.__test = {
  // heist* calls drive the heist. Any other call is a scene check, and switches the heist off for that page.
  heist: () => ({ ...heist, light: sweepAt(heist.sweepT), terminal: world.goals.terminal, exit: world.goals.exit }),
  heistOn: () => { heist.on = true; attract = false; resetHeist(); },
  // pin: hold the searchlight at time t, so a check can walk a known path.
  heistSweep: (t, pin) => { heist.sweepT = t; heist.pin = pin ? t : null; },
  heistUnpin: () => { heist.pin = null; heist.gatePin = null; },
  // Walk to a tile the way a tap does.
  heistGo: (x, y) => { route = pathfind(walkBlocked, player.x, player.y, x, y); },
  heistGate: (t, pin) => { heist.gateT = t; heist.gatePin = pin ? t : null; },
  heistAuto: (on) => { heist.auto = !!on; },
  heistShards: () => shardSpots.map((sp, i) => ({ ...sp, got: heist.got.includes(i) })),
  heistLights: () => lightsAt(),
  // The closest each light comes to a point over 300 s of sweep (alarm rate for the street light after the hack).
  heistReach: (pts) => pts.map(([x, y]) => {
    let street = 9, gate = 9;
    for (let t = 0; t < 300; t += 0.01) {
      const L = sweepAt(t), G = gateAt(t);
      street = Math.min(street, Math.hypot(x - L.x, y - L.y));
      gate = Math.min(gate, Math.hypot(x - G.x, y - G.y));
    }
    return { x, y, street: +street.toFixed(3), gate: +gate.toFixed(3) };
  }),
  heistCatchR: () => SWEEP.catchR,
  heistMedals: () => MEDALS.map(([name, t, shards]) => ({ name, t: Number.isFinite(t) ? t : null, shards })),
  heistSound: () => sfx.status(),
  hud: () => (hud ? hud.textContent : ""),
  // A block roof (the tallest lot) and every filler roof, in tiles, with z the roof height in world units.
  roofs: () => {
    const tall = world.buildings.reduce((a, b) => (b.h > a.h ? b : a));
    const top = Math.min(4, tall.h);
    return {
      block: { x: tall.x / TILE, y: tall.z / TILE, z: tall.h * TILE },
      fillers: world.fillers.map((f) => ({ x: f.x / TILE, y: f.z / TILE, z: top * TILE })),
    };
  },
  ready: () => ready,
  state: () => ({
    player: { x: player.x, y: player.y, facing, heading: head * 180 / Math.PI },
    tilt, yaw: wrap(yaw),
    slices: renderer.slices,
    drawCalls: renderer.drawCalls,
    grade: heist.on ? 1 : 0,
    frameMs, fps,
    lights: (frame.lights || world.lights).map((l) => ({
      x: l.x, y: l.y, z: l.z, colour: l.colour, type: l.type, on: !!l.on, street: !!l.street,
    })),
  }),
  setTilt: (d) => { tilt = clampTilt(d); attract = false; },
  setYaw: (d) => { yaw = wrap(d); attract = false; },
  moveTo: (x, y) => { player.x = x; player.y = y; route = []; attract = false; },
  setSign: (i, on) => { override[i] = on; },
  forceCutaway: (on) => { cutaway = !!on; },
  enter: () => { attract = false; },
  buildings: () => world.buildings.map((b) => ({ x: b.tx, y: b.ty, h: b.h, prop: b.prop })),
  signs: () => world.signs.map((s) => ({
    name: s.name, colour: s.colour, tx: s.tx, ty: s.ty,
    plate: s.plate, light: [s.x, s.y],
  })),
  goals: () => world.goals,
  sky: () => {
    const s = world.slices.find((sl) => sl.kind === 5);
    return { x: s.x / TILE, y: s.z / TILE, h: s.y, hx: s.hx / TILE };
  },
  solid: (x, y) => solid(Math.floor(x), Math.floor(y)),
  project: (x, y, z) => renderer.project([x * TILE, z, y * TILE]),
  pixel: (x, y) => renderer.pixel(x, y),
  client: (x, y, z) => renderer.client(renderer.project([x * TILE, z, y * TILE]).x, renderer.project([x * TILE, z, y * TILE]).y, canvas.getBoundingClientRect()),
  view: () => ({ ...renderer.view, ratio }),
  cam: () => lastCam.slice(),
  probe: () => {
    const r = world.slices.find((s) => s.kind === 1);
    return r ? { x: r.x, y: r.y, z: r.z, hx: r.hx, uv: r.uv } : null;
  },
  setPose: (name) => { pose = name || ""; },
  setHeading: (deg) => { head = deg * Math.PI / 180; },
  outline: () => shownOutline,
  hack: () => ({ held: hack.held, flash: hack.flash, cool: hack.cool, holding }),
  holdMachine: (seconds) => {
    let left = seconds;
    while (left > 0) {
      const dt = Math.min(0.05, left);
      hack = hackStep(hack, dt, true);
      left -= dt;
    }
    hack = hackStep(hack, 0, false);
    return { held: hack.held, flash: hack.flash, cool: hack.cool };
  },
  moveInput: (dx, dy, ms = 100) => {
    attract = false;
    stick.x = Math.max(-1, Math.min(1, dx));
    stick.y = Math.max(-1, Math.min(1, dy));
    clearTimeout(stickTimer);
    stickTimer = setTimeout(() => { stick.x = 0; stick.y = 0; }, ms);
  },
  viewStep: (mx, my, dt = 0.3) => {
    attract = false;
    const [dx, dy] = viewDelta(mx, my);
    if (dx || dy) head = Math.atan2(dx, dy);
    if (dx) facing = dx > 0 ? 1 : -1;
    const before = { x: player.x, y: player.y };
    tryMove(dx * 3 * dt, dy * 3 * dt);
    return { before, after: { x: player.x, y: player.y }, dx, dy };
  },
  runnerRect: () => {
    const name = runnerFrame();
    const box = RUNNER_BOX[name];
    const f = world.frames[name];
    const px = TILE / 16 * RUNNER_SCALE;
    const halfW = f.w * px / 2;
    const halfH = f.h * px / 2;
    const cx = player.x * TILE;
    const cz = player.y * TILE;
    const left = facing < 0 ? box.right : box.left;
    const right = facing < 0 ? box.left : box.right;
    const x0 = cx - halfW + left * px;
    const x1 = cx + halfW - right * px;
    const y0 = box.bottom * px;
    const y1 = (f.h - box.top) * px;
    const rect = canvas.getBoundingClientRect();
    const css = (x, y, z) => {
      const p = renderer.project([x, y, z]);
      return renderer.client(p.x, p.y, rect);
    };
    const corners = [css(x0, y0, cz), css(x1, y0, cz), css(x0, y1, cz), css(x1, y1, cz)];
    const xs = corners.map((p) => p.x);
    const ys = corners.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const foot = css(cx, y0, cz);
    const tile = css(cx, y0 + TILE, cz);
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY, tilePx: Math.abs(tile.y - foot.y) };
  },
};
const fpsWant = params.get("fps") === "1";
const fpsEl = document.createElement("div");
fpsEl.id = "fps";
fpsEl.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:4;color:#F3E9D6;font:14px/1 ui-monospace,monospace;display:none;pointer-events:none";
document.body.appendChild(fpsEl);
if (fpsWant) fpsEl.style.display = "block";
const fpsWindow = [];
const atlas = new Image();
atlas.onload = () => {
  renderer.setAtlas(atlas);
  requestAnimationFrame(frame);
};
atlas.src = atlasUrl;
for (const k of Object.keys(window.__test)) {
  if (k.startsWith("heist") || ["hud", "state", "roofs", "project", "pixel", "view"].includes(k)) continue;
  const f = window.__test[k];
  window.__test[k] = (...a) => {
    if (heist.on) { heist.on = false; pose = ""; setDoors(false); sfx.alarm(false); drawHud(); }
    return f(...a);
  };
}
