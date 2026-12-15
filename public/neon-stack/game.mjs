// Neon Stack: one loop, plain objects, camera snapped once per frame.
import { TILE, build, pathfind, RUNNER_BOX, hackStep, rayHits, hitsMachine } from "./world.mjs";
import { atlasUrl } from "./art/atlas-data.mjs";
import { createRenderer, lookAt, perspective, mul } from "./render.mjs";
import * as sfx from "./sound.mjs";
import { JOBS, createHeist, readProgress, saveProgress, unlocked, totalStars, HACK_R, HACK_S, DASH_S, DASH_SPEED, DASH_COOL, CLOSE } from "./heist.mjs";

const FOV_PORTRAIT = 20 * Math.PI / 180;
const FOV_LAND = 30 * Math.PI / 180;
const RUNNER_SCALE = 1.64 / 1.5 * (1.64 / 1.66);
const TILES = 9;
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
// Steep enough to see down into the street; the block's lots are 1 to 2 storeys and the tower 4.
let tilt = 62;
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
function clampTilt(d) { return Math.max(35, Math.min(87, d)); }
function phone() { return window.innerWidth < 800; }
// Touch is about the input, not the width: a landscape phone or a tablet is wide and still has no mouse.
const fineMQ = window.matchMedia ? window.matchMedia("(pointer: fine)") : null;
function coarse() { return !!fineMQ && !fineMQ.matches; }
function touchy() { return phone() || coarse(); }
const calmMQ = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
function calm() { return !!calmMQ && calmMQ.matches; }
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

// The heist: five short jobs. Grab the shards you dare, hack the terminal, slip the searchlights, reach the exit.
// The rules live in heist.mjs, so qa/neon/heist.test.mjs can play every job with a bot. This part draws them.
const sameUV = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6);
const termSlice = world.slices.find((s) => s.kind === 9 && sameUV(s.uv0, frameUV("terminal_0")));
const exitSlice = world.slices.find((s) => s.kind === 9 && sameUV(s.uv0, frameUV("exit_locked")));
const heist = createHeist({ walkBlocked, pathfind });
heist.on = true;
heist.auto = false;
const store = (() => { try { return window.localStorage; } catch { return null; } })();
const memStore = new Map();
const keep = store || { getItem: (k) => memStore.get(k) ?? null, setItem: (k, v) => memStore.set(k, v) };
let progress = readProgress(keep);
const LAST_KEY = "neon-stack-last";
// The job the title card shows first: the last one played, else the first job without three stars.
let pick = (() => {
  let last = -1;
  try { last = JOBS.findIndex((j) => j.id === keep.getItem(LAST_KEY)); } catch { /* none */ }
  if (last >= 0 && unlocked(progress, last)) return last;
  const open = JOBS.findIndex((j, i) => unlocked(progress, i) && !((progress[j.id] || {}).stars || []).every(Boolean));
  return open >= 0 ? open : 0;
})();
let newBest = false;
let resultGrace = 0;
let dashT = 0, dashCool = 0, dashDir = [0, 0];
let toast = { text: "", t: 0, tone: "" };
function say(text, tone = "", t = 1.4) { toast = { text, t, tone }; }
// One slot per marker, reused every frame.
const mk = (sign, extra) => ({ x: 0, z: 0, y: 0.4, hx: 0, hz: 0, uv: frameUV("asphalt_0"), kind: 17, sign, bid: -1, low: true, orient: 0, ...extra });
const lightSlots = [0, 1, 2, 3].map(() => mk(0));
const haloSlots = [0, 1, 2, 3].map(() => mk(8, { y: 0.38 }));
const goalSlot = mk(2, { y: 0.35 });
const beamSlot = mk(3, { orient: 2, low: false });
const shardSlots = [0, 1, 2].map(() => mk(4, { orient: 2, low: false }));
const shardBeams = [0, 1, 2].map(() => mk(3.5, { orient: 2, low: false }));
const ringSlot = mk(5, { y: 0.33 });
const pathSlots = Array.from({ length: 32 }, () => mk(6, { y: 0.32 }));
let trackSlots = [];
// Bursts of flat dots for the big moments: a shard, the hack, a catch, the escape, a dash.
const TINT = { amber: 0, lime: 0.25, pink: 0.5, cyan: 0.75, red: 0.9 };
const puffSlots = Array.from({ length: 48 }, () => mk(6, { y: 0.4 }));
const arcSlot = mk(9, { y: 0.37 });
let puffs = [];
function burst(x, y, tint, n = 10, speed = 1.8, life = 0.55) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (time * 7.3) % 1;
    const v = speed * (0.6 + 0.4 * ((i * 37) % 10) / 10);
    puffs.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: life, life, tint: TINT[tint] });
  }
  if (puffs.length > puffSlots.length) puffs = puffs.slice(puffs.length - puffSlots.length);
}
function stepPuffs(dt) {
  for (const p of puffs) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.9; p.vy *= 0.9; p.t -= dt; }
  puffs = puffs.filter((p) => p.t > 0);
}
function placeKiosk(slice, g, back) {
  if (!slice) return;
  slice.x = g.x * TILE;
  slice.z = (g.y - back) * TILE;
}
function loadJob(i) {
  heist.load(i);
  pick = heist.jobIndex;
  try { keep.setItem(LAST_KEY, heist.job.id); } catch { /* keep it for this visit */ }
  placeKiosk(termSlice, heist.job.terminal, 0.32);
  placeKiosk(exitSlice, heist.job.exit, 0);
  trackSlots = [];
  heist.tracks.forEach((pts, li) => pts.forEach((p) => trackSlots.push({ slot: mk(7, { y: 0.31, x: p.x * TILE, z: p.y * TILE, hx: 0.06 * TILE, hz: 0.06 * TILE }), li })));
  resetHeist();
}
function setDoors(open) {
  if (termSlice) termSlice.uv0 = frameUV(open ? "terminal_1" : "terminal_0");
  if (exitSlice) exitSlice.uv0 = frameUV(open ? "exit_open" : "exit_locked");
}
function resetHeist() {
  heist.reset();
  puffs = [];
  setDoors(false);
  sfx.alarm(false);
  player.x = heist.job.spawn.x;
  player.y = heist.job.spawn.y;
  route = [];
  speed = 0;
  pose = "";
  dashT = 0;
  dashCool = 0;
  newBest = false;
  toast = { text: "", t: 0, tone: "" };
}
function frozen() { return heist.on && heist.frozen(); }
function startJob(i) {
  if (!unlocked(progress, i)) {
    sfx.click();
    // On the job list, the card itself says no: its stars line flashes red.
    if (title) {
      title.dataset.nope = "1";
      clearTimeout(startJob.nope);
      startJob.nope = setTimeout(() => { delete title.dataset.nope; }, 900);
    }
    return false;
  }
  loadJob(i);
  attract = false;
  sfx.start();
  sfx.click();
  say("Job " + (i + 1) + " · " + heist.job.name, "", 1.6);
  return true;
}
function toTitle() {
  attract = true;
  resetHeist();
  sfx.alarm(false);
}
function record() {
  const id = heist.job.id;
  const was = progress[id] || { stars: [false, false, false], t: null };
  const stars = was.stars.map((s, i) => s || heist.stars[i]);
  const t = was.t == null ? heist.final : Math.min(was.t, heist.final);
  newBest = was.t == null || heist.final < was.t;
  progress = { ...progress, [id]: { stars, t } };
  saveProgress(keep, progress);
}
function tryDash() {
  if (!heist.on || attract || frozen() || dashCool > 0) return;
  let dx = 0, dy = 0;
  if (wish && (keys.size || stick.x || stick.y || padHeld)) [dx, dy] = viewDelta(wish.x, wish.y);
  else if (route.length) { dx = route[0][0] - player.x; dy = route[0][1] - player.y; }
  else { dx = Math.sin(head); dy = Math.cos(head); }
  const l = Math.hypot(dx, dy);
  if (l < 1e-6) return;
  dashDir = [dx / l, dy / l];
  dashT = DASH_S;
  dashCool = DASH_COOL;
  heist.dashes++;
  // A dash leaves a short trail of cyan dots behind the runner.
  for (let i = 0; i < 6; i++) puffs.push({ x: player.x - dashDir[0] * i * 0.12, y: player.y - dashDir[1] * i * 0.12, vx: -dashDir[0] * 0.6, vy: -dashDir[1] * 0.6, t: 0.3 + i * 0.03, life: 0.45, tint: TINT.cyan });
  sfx.dash();
}
let stepClock = 0;
let susBeep = 0;
function heistStep(dt) {
  resultGrace = Math.max(0, resultGrace - dt);
  if (!heist.on || attract) return;
  dashT = Math.max(0, dashT - dt);
  dashCool = Math.max(0, dashCool - dt);
  toast.t = Math.max(0, toast.t - dt);
  if (heist.phase !== "done" && heist.auto && !route.length && !heist.frozen()) {
    const next = heist.autoNext(player, heist.backTo);
    if (next) route = next.slice();
  }
  const susBefore = heist.sus;
  const ev = heist.step(dt, player, moving, dashT > 0);
  let hacking = false;
  for (const e of ev) {
    if (e.type === "shard") { sfx.shard(e.n); say("◆ " + e.n + " / " + heist.shards.length, "shard", 1); burst(player.x, player.y, "pink", 12, 2.2); }
    else if (e.type === "hackTick") { sfx.hackTick(e.n); hacking = true; }
    else if (e.type === "hacking") hacking = true;
    else if (e.type === "hacked") {
      setDoors(true);
      burst(heist.job.terminal.x, heist.job.terminal.y, "amber", 16, 2.6, 0.7);
      sfx.hacked();
      sfx.alarm(true);
      const gate = heist.job.lights.some((L) => L.alarm);
      say(gate ? "Hacked! Alarm: a new light is on. Get to the exit" : "Hacked! Get to the exit", "alarm", 2.2);
      pose = "";
    } else if (e.type === "spotted") {
      pose = "spotted";
      route = [];
      speed = 0;
      dashT = 0;
      burst(player.x, player.y, "red", 12, 2.4, 0.6);
      sfx.spotted();
      say("Spotted!", "bad", 1.1);
    } else if (e.type === "respawn") {
      pose = "";
      route = [];
      say(heist.phase === "exit" ? "Back to the terminal" : "Back to the start", "", 1.1);
    } else if (e.type === "close") sfx.close();
    else if (e.type === "finish") {
      route = [];
      speed = 0;
      dashT = 0;
      sfx.alarm(false);
      record();
      burst(player.x, player.y, "lime", 20, 3, 0.9);
      resultGrace = 0.5;
      sfx.finish(heist.stars.filter(Boolean).length);
    }
  }
  if (hacking) {
    pose = "hack";
    // Face the kiosk, which stands on the far side of the terminal tile.
    const g = heist.job.terminal;
    head = Math.atan2(g.x - player.x, g.y - 0.32 - player.y);
  }
  else if (pose === "hack") pose = "";
  if (moving && !heist.frozen()) {
    stepClock -= dt;
    if (stepClock <= 0) { sfx.step(); stepClock = 0.28; }
  }
  susBeep -= dt;
  if (heist.sus > susBefore && susBeep <= 0) { sfx.detect(heist.sus); susBeep = 0.11 - 0.05 * heist.sus; }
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
  // Blur after a click, so a later Enter or Space (start, next job) does not press the button too.
  muteBtn.addEventListener("click", () => { sfx.start(); toggleMute(); muteBtn.blur(); });
}
if (params.get("autopilot") === "1") heist.auto = true;
const hud = document.getElementById("hud");
const title = document.getElementById("title");
const result = document.getElementById("result");
const toastEl = document.getElementById("toast");
const alertEl = document.getElementById("alert");
const flashEl = document.getElementById("flash");
const dashBtn = document.getElementById("dash");
function clock(t) {
  // Round to tenths first, so 9.96 reads 0:10.0 and 59.97 reads 1:00.0.
  const tenths = Math.round(t * 10);
  const m = Math.floor(tenths / 600), sec = (tenths - m * 600) / 10;
  return m + ":" + (sec < 10 ? "0" : "") + sec.toFixed(1);
}
const starText = (s) => s.map((on) => (on ? "★" : "☆")).join("");
function stepState() {
  const n = heist.shards.length, got = heist.got.length;
  return {
    shards: (got === n ? "done" : "") + "",
    hack: heist.phase === "terminal" ? "now" : "done",
    exit: heist.phase === "exit" ? "now" : heist.phase === "done" ? "done" : "",
  };
}
let hudKey = "";
function hudLine() {
  if (!heist.on || attract || heist.phase === "done") return "";
  const n = heist.shards.length, got = heist.got.length;
  const top = "Job " + (heist.jobIndex + 1) + " · " + heist.job.name + "   " + clock(heist.t) + " / par " + clock(heist.job.par);
  const short = phone();
  const bar = Math.round(heist.hackT / HACK_S * 8);
  const hack = heist.phase === "terminal"
    ? (heist.hackT > 0 ? "Hacking " + "▮".repeat(bar) + "▯".repeat(8 - bar) : short ? "▣ Hack" : "▣ Hack the terminal")
    : "▣ ✓";
  const exit = heist.phase === "exit" ? (short ? "⇲ Exit!" : "⇲ Run to the exit") : "⇲ Exit";
  const shardsTxt = "◆".repeat(got) + "◇".repeat(n - got);
  return (short ? clock(heist.t) + " / par " + clock(heist.job.par) : top) + "\n" + shardsTxt + " · " + hack + " · " + exit;
}
function drawHud() {
  if (title) {
    const show = heist.on && attract;
    if (title.hidden === show) title.hidden = !show;
    if (show) drawTitle();
  }
  if (result) {
    const show = heist.on && !attract && heist.phase === "done";
    if (result.hidden === show) result.hidden = !show;
    if (show) drawResult();
  }
  if (flashEl) {
    // A catch or the hack flashes the screen; the alarm pulses it red until the exit. At most half strength.
    // Reduced motion: a low steady tint instead of flashes and a pulse, and no shake.
    const hit = heist.on ? (calm() ? 0.18 : 0.5) * Math.min(1, heist.flash / 0.35) : 0;
    const siren = heist.on && !attract && heist.phase === "exit" && heist.caught <= 0 ? (calm() ? 0.06 : 0.05 + 0.04 * Math.sin(time * Math.PI * 2.8)) : 0;
    const sus = heist.on && !attract ? 0.28 * heist.sus : 0;
    flashEl.style.opacity = Math.max(hit, siren, sus).toFixed(2);
    flashEl.style.background = heist.caught > 0 || hit <= Math.max(siren, sus) ? "#FF3D5A" : "#F3E9D6";
  }
  canvas.style.transform = heist.on && heist.shake > 0 && !calm() ? "translate(" + (Math.round(Math.sin(time * 90) * 3)) + "px," + (Math.round(Math.cos(time * 70) * 2)) + "px)" : "";
  if (toastEl) {
    const on = heist.on && !attract && toast.t > 0 && !!toast.text;
    if (toastEl.hidden === on) toastEl.hidden = !on;
    if (on && toastEl.textContent !== toast.text) { toastEl.textContent = toast.text; toastEl.dataset.tone = toast.tone; }
  }
  if (alertEl) {
    // One ring over the runner: red "!" while a light finds them, amber "▣" while the hack runs.
    const hacking = heist.on && !attract && heist.phase === "terminal" && heist.hackT > 0 && heist.sus <= 0.02;
    const on = heist.on && !attract && (heist.sus > 0.02 || heist.caught > 0 || hacking) && heist.phase !== "done";
    if (alertEl.hidden === on) alertEl.hidden = !on;
    if (on) {
      const mode = hacking ? "hack" : "seen";
      if (alertEl.dataset.mode !== mode) { alertEl.dataset.mode = mode; alertEl.textContent = hacking ? "▣" : "!"; }
      const p = renderer.project(runnerTop || [player.x * TILE, 1.7 * TILE, player.y * TILE]);
      const c = renderer.client(p.x, p.y, canvas.getBoundingClientRect());
      alertEl.style.transform = "translate(" + Math.round(c.x - 18) + "px," + Math.round(c.y - 18) + "px)";
      alertEl.style.setProperty("--k", (hacking ? heist.hackT / HACK_S : heist.caught > 0 ? 1 : heist.sus).toFixed(3));
    }
  }
  if (dashBtn) {
    const on = heist.on && !attract && heist.phase !== "done";
    if (dashBtn.hidden === on) dashBtn.hidden = !on;
    dashBtn.style.setProperty("--k", (1 - dashCool / DASH_COOL).toFixed(3));
  }
  if (!hud) return;
  const t = hudLine();
  const st = stepState();
  const key = t + JSON.stringify(st);
  if (key === hudKey) return;
  hudKey = key;
  hud.hidden = !t;
  const [top, steps] = t.split("\n");
  hud.querySelector(".top").textContent = top || "";
  hud.querySelector(".steps").textContent = steps || "";
  hud.dataset.phase = heist.phase;
}
function drawTitle() {
  const j = JOBS[pick];
  const p = progress[j.id] || {};
  const open = unlocked(progress, pick);
  const key = [pick, open, JSON.stringify(p), totalStars(progress), coarse()].join("|");
  if (title.dataset.key === key) return;
  title.dataset.key = key;
  title.querySelector(".job").textContent = "Job " + (pick + 1) + " of " + JOBS.length + " · " + j.name;
  title.querySelector(".stars").textContent = open ? starText(p.stars || [false, false, false]) + (p.t != null ? "  best " + clock(p.t) : "") : "Locked";
  title.querySelector(".brief").textContent = open ? j.brief : "Escape job " + pick + " to open this one.";
  title.querySelector(".total").textContent = "Stars " + totalStars(progress) + " / " + JOBS.length * 3;
  title.querySelector(".prev").disabled = pick === 0;
  title.querySelector(".next").disabled = pick === JOBS.length - 1;
  const go = title.querySelector(".start");
  go.disabled = !open;
  go.textContent = coarse() ? "Tap to start" : "Start (Enter)";
  title.querySelector(".keys").textContent = coarse()
    ? "Drag to run · Dash button · two fingers turn"
    : "WASD / arrows or click to run · Shift or Space to dash · Q E turn · pad: stick, B dash";
}
function drawResult() {
  const key = [heist.jobIndex, heist.final, heist.stars.join(), newBest, coarse()].join("|");
  if (result.dataset.key === key) return;
  result.dataset.key = key;
  const j = heist.job;
  result.querySelector(".head").textContent = "Escaped! Job " + (heist.jobIndex + 1) + " · " + j.name;
  const rows = result.querySelectorAll(".star");
  const labels = ["Escape", "All " + heist.shards.length + " ◆ (" + heist.got.length + ")", "Under par " + clock(j.par)];
  rows.forEach((r, i) => { r.textContent = (heist.stars[i] ? "★ " : "☆ ") + labels[i]; r.dataset.on = heist.stars[i] ? "1" : "0"; });
  result.querySelector(".time").textContent = "Time " + clock(heist.final) + (newBest ? "  · new best!" : "") + (heist.spotted ? "  · spotted " + heist.spotted + "×" : "");
  const hasNext = heist.jobIndex + 1 < JOBS.length;
  const nb = result.querySelector(".next");
  nb.hidden = !hasNext;
  nb.textContent = coarse() ? "Next job" : "Next job (Enter)";
  result.querySelector(".retry").textContent = coarse() ? "Retry" : "Retry (R)";
  result.querySelector(".jobs").textContent = coarse() ? "Jobs" : "Jobs (Esc)";
  result.querySelector(".total").textContent = hasNext ? "" : "That was the last job. Stars " + totalStars(progress) + " / " + JOBS.length * 3;
}
function resultNext() {
  if (heist.jobIndex + 1 < JOBS.length) startJob(heist.jobIndex + 1);
  else { resetHeist(); sfx.click(); }
}
function choose(d) {
  const n = Math.max(0, Math.min(JOBS.length - 1, pick + d));
  if (n !== pick) { pick = n; sfx.click(); }
}
if (title) {
  title.querySelector(".prev").addEventListener("click", (e) => { e.stopPropagation(); sfx.start(); choose(-1); e.currentTarget.blur(); });
  title.querySelector(".next").addEventListener("click", (e) => { e.stopPropagation(); sfx.start(); choose(1); e.currentTarget.blur(); });
  title.querySelector(".start").addEventListener("click", (e) => { e.stopPropagation(); sfx.start(); startJob(pick); e.currentTarget.blur(); });
}
if (result) {
  result.querySelector(".next").addEventListener("click", (e) => { e.currentTarget.blur(); resultNext(); });
  result.querySelector(".retry").addEventListener("click", (e) => { e.currentTarget.blur(); resetHeist(); sfx.click(); });
  result.querySelector(".jobs").addEventListener("click", (e) => { e.currentTarget.blur(); toTitle(); sfx.click(); });
}
if (dashBtn) {
  let viaPointer = false;
  dashBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); sfx.start(); viaPointer = true; tryDash(); });
  // A screen reader, switch access or the keyboard sends only a click.
  dashBtn.addEventListener("click", (e) => { e.stopPropagation(); if (viaPointer) { viaPointer = false; return; } sfx.start(); tryDash(); });
}
// Gamepad: left stick runs, B dashes, LB and RB turn the camera. On the title, left and right pick a job and
// A or Start starts it. On the result, A is next job, X retries, Back is the job list.
const pad = { a: false, b: false, x: false, back: false, lr: 0 };
let padHeld = false;
function pollPad(dt) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = [...pads].find((p) => p && p.connected);
  padHeld = false;
  if (!gp) return null;
  const dz = (v) => (Math.abs(v) < 0.25 ? 0 : v);
  const btn = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
  const a = btn(0) || btn(9), b = btn(1), x = btn(2), back = btn(8);
  const sx = dz(gp.axes[0] || 0), sy = dz(gp.axes[1] || 0);
  if (attract) {
    const lr = btn(14) || sx < -0.6 ? -1 : btn(15) || sx > 0.6 ? 1 : 0;
    if (lr && lr !== pad.lr) choose(lr);
    pad.lr = lr;
    if (a && !pad.a) startJob(pick);
  } else if (heist.on && heist.phase === "done") {
    if (resultGrace > 0) { /* let the card show first */ }
    else if (a && !pad.a) resultNext();
    else if (x && !pad.x) { resetHeist(); sfx.click(); }
    else if (back && !pad.back) toTitle();
  } else {
    if (b && !pad.b) tryDash();
    if (back && !pad.back) toTitle();
  }
  pad.a = a; pad.b = b; pad.x = x; pad.back = back;
  if (btn(4)) yaw -= 90 * dt;
  if (btn(5)) yaw += 90 * dt;
  if (attract) return null;
  padHeld = !!(sx || sy);
  return { x: sx, y: sy };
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
  // The whole block stays in frame on a wide screen: the camera leans toward the runner by `follow` only.
  // A phone is narrow: it follows the runner closer and shows the whole block across.
  const tiles = portrait ? (attract ? 8.4 : 7.25) * span : (attract ? TILES + 1 : TILES);
  const dist = (tiles * TILE) / (2 * hold * aspect);
  // Scene checks (the heist off) keep the phone framing they were written against: follow fully, lean forward.
  const sceneCheck = !heist.on;
  const follow = attract ? 0 : portrait ? (sceneCheck ? 1 : 0.8) : 0.25;
  let ox = (player.x - 3) * follow, oz = (player.y - 3) * follow;
  if (portrait && !attract && !sceneCheck) {
    // Across the screen a phone has little slack: keep the follow inside it, so the far side of the block (a
    // shard, the exit, a light coming) never slides off. Along the view there is room to follow.
    const rx = Math.cos(yr), rz = -Math.sin(yr);
    const across = ox * rx + oz * rz;
    const slack = Math.max(0.2, tiles / 2 - 3 * span);
    const keep = Math.max(-slack, Math.min(slack, across));
    ox += (keep - across) * rx;
    oz += (keep - across) * rz;
  }
  const cx = (3 + ox) * TILE;
  const cz = (3 + oz) * TILE;
  // Negative leans the frame away from the camera, so the block sits in the middle of the screen, not high.
  const along = attract ? 0 : sceneCheck && portrait ? 36 : -6;
  const focus = [cx + Math.sin(yr) * along, 0, cz + Math.cos(yr) * along];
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
  return { cam, focus, dist, right, up };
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
// In play the runner is a camera-facing sprite (the atlas's side-view frames: idle, a four-frame run, hack,
// spotted), the HD-2D way of standing 2D characters in a 3D world. From this steep camera the slice stack read as a
// blob. Scene checks keep the stack, with the flat cards only for crouch, hack and spotted.
function flatPose() {
  return heist.on || pose === "crouch" || pose === "hack" || pose === "spotted";
}
let screenFace = 1;
let runnerTop = null;
function runnerFrame() {
  if (heist.on) {
    if (pose === "hack" || pose === "spotted") return "runner_" + pose;
    if (moving) return "runner_run_" + (Math.floor(time * 10) % 4);
    return "runner_idle";
  }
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
// Heist passes a boost under 1 so the camera-facing card stays the size the jobs were tuned to.
function placeCard(s, fr, name, boost) {
  const px = (TILE / 16) * RUNNER_SCALE;
  const box = RUNNER_BOX[name];
  const ground = 0.5 * STACK_STEP * px;
  const span = (STACK_N - 1) * STACK_STEP * px;
  const scale = span / (24 * px) * boost;
  s.hx = fr.w * px / 2 * scale;
  s.hz = fr.h * px / 2 * scale;
  s.y = ground + s.hz - box.bottom * px * scale;
}
function ndcY(vp, x, y, z) {
  const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
  const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
  return cy / cw;
}
function yForNdc(vp, x, z, ndc) {
  const a = vp[1] * x + vp[9] * z + vp[13];
  const b = vp[5];
  const c = vp[3] * x + vp[11] * z + vp[15];
  const d = vp[7];
  const den = b - ndc * d;
  return Math.abs(den) < 1e-8 ? 0 : (ndc * c - a) / den;
}
// Scene cards: the opaque box covers the same screen span as the stack's corners, at this yaw.
// A fixed boost leaves the feet short at yaw 90, because the footprint's far edge sits higher than its centre.
function placeCardToStack(s, fr, name, vp) {
  const px = (TILE / 16) * RUNNER_SCALE;
  const box = RUNNER_BOX[name];
  const hx = 6 * px, hz = 5 * px;
  const c = -Math.cos(head), sn = Math.sin(head);
  const x = player.x * TILE, z = player.y * TILE;
  const y0 = 0.5 * STACK_STEP * px;
  const y1 = (STACK_N - 0.5) * STACK_STEP * px;
  let lo = Infinity, hi = -Infinity;
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) for (const y of [y0, y1]) {
    const lx = sy * hx, lz = sz * hz;
    const ndc = ndcY(vp, x + lx * c - lz * sn, y, z + lx * sn + lz * c);
    if (ndc < lo) lo = ndc;
    if (ndc > hi) hi = ndc;
  }
  const top = yForNdc(vp, x, z, hi);
  const bot = yForNdc(vp, x, z, lo);
  const opaque = fr.h - box.top - box.bottom;
  const scale = Math.max(0.2, (top - bot) / (opaque * px));
  s.hx = fr.w * px / 2 * scale;
  s.hz = fr.h * px / 2 * scale;
  s.y = bot + s.hz - box.bottom * px * scale;
}
// Opaque corners of the 20 idle slices, in each 12×10 cell. The hair is the highest of these on screen;
// the drawn shoes sit about 3.7 art px above the lowest corner, which is the part of the sole the street covers.
const STACK_BOX = [
  3, 8, 4, 6, 3, 8, 4, 6, 3, 8, 4, 6, 3, 8, 4, 6, 3, 8, 4, 6, 3, 8, 4, 6, 3, 8, 4, 6, 3, 8, 4, 6,
  0, 11, 0, 7, 0, 11, 0, 7, 0, 11, 0, 7, 0, 11, 0, 7, 0, 11, 0, 7, 0, 11, 0, 7,
  2, 9, 0, 8, 2, 9, 2, 8, 2, 9, 2, 8, 3, 8, 2, 9, 3, 8, 2, 7, 4, 7, 3, 6,
];
// The hack card follows the idle stack's hair and shoes at this yaw. The side feet are the low
// corners of a wide card, so the centre of the sole is not the bottom the player sees.
function placeHack(s, fr, vp) {
  const px = (TILE / 16) * RUNNER_SCALE;
  const artH = renderer.view.artH || 1;
  const artOf = (wx, wy, wz) => (0.5 - ndcY(vp, wx, wy, wz) * 0.5) * artH;
  const x = player.x * TILE, z = player.y * TILE;
  const foot = artOf(x, 0, z);
  const shx = 6 * px, shz = 5 * px;
  const c = -Math.cos(head), sn = Math.sin(head);
  const edge = (pix, n, half) => (0.5 - (pix + 0.5) / n) * 2 * half;
  let top = Infinity, bot = -Infinity;
  for (let i = 0; i < 20; i++) {
    const wy = (i + 0.5) * STACK_STEP * px;
    for (const col of [STACK_BOX[i * 4], STACK_BOX[i * 4 + 1]]) {
      for (const row of [STACK_BOX[i * 4 + 2], STACK_BOX[i * 4 + 3]]) {
        const lx = edge(col, 12, shx), lz = edge(row, 10, shz);
        const ay = artOf(x + lx * c - lz * sn, wy, z + lx * sn + lz * c);
        if (ay < top) top = ay;
        if (ay > bot) bot = ay;
      }
    }
  }
  // The near sole corner projects below the shoe that actually draws. Never below the foot point.
  const targetTop = top;
  // The near sole corner of the stack projects below the shoe that draws. Never below the foot point.
  let targetBot = bot - 3.7;
  if (targetBot > foot) targetBot = foot;
  const wide = 0.5 / (9 / 24);
  // The shoes are the centre columns of the last opaque row. The arm tips are not the sole.
  const aHair = 1 - 5 / 32, aShoe = 1 - 28.5 / 32;
  const hairX = [6.5 / 24, 14.5 / 24];
  const arm = 1 - 16.5 / 32;
  const lowX = [8.5 / 24, 12.5 / 24, 6.5 / 24, 18.5 / 24];
  const lowY = [aShoe, aShoe, arm, arm];
  const alongZ = Math.abs(Math.sin(yaw * Math.PI / 180)) > Math.abs(Math.cos(yaw * Math.PI / 180));
  let yHair = yForNdc(vp, x, z, 1 - 2 * targetTop / artH);
  let yShoe = yForNdc(vp, x, z, 1 - 2 * targetBot / artH);
  for (let k = 0; k < 8; k++) {
    const scale = Math.max(0.05, (yHair - yShoe) / ((aHair - aShoe) * 32 * px));
    const hx = 12 * px * scale * wide;
    const yAt = (aC) => yShoe + (aC - aShoe) / (aHair - aShoe) * (yHair - yShoe);
    const at = (aC, aY) => {
      const off = (aC - 0.5) * 2 * hx;
      return artOf(x + (alongZ ? 0 : off), yAt(aY), z + (alongZ ? off : 0));
    };
    let hair = Infinity, shoe = -Infinity;
    for (const aC of hairX) { const hy = at(aC, aHair); if (hy < hair) hair = hy; }
    for (let i = 0; i < lowX.length; i++) { const sy = at(lowX[i], lowY[i]); if (sy > shoe) shoe = sy; }
    const mid = (yHair + yShoe) / 2;
    const per = (artOf(x, mid + 4, z) - artOf(x, mid, z)) / 4;
    if (Math.abs(per) < 1e-6) break;
    yHair -= (hair - targetTop) / per;
    yShoe -= (shoe - targetBot) / per;
  }
  const scale = Math.max(0.05, (yHair - yShoe) / ((aHair - aShoe) * 32 * px));
  s.hx = 12 * px * scale * wide;
  s.hz = 16 * px * scale;
  s.y = yShoe - (aShoe - 0.5) * 32 * px * scale;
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
const lids = new Map();
function lidOf(s) {
  let l = lids.get(s);
  if (!l) { l = { ...s }; lids.set(s, l); }
  return l;
}
function scene() {
  fit();
  const { cam, focus, dist, right: camR, up: camU } = camera();
  const aspect = renderer.view.artW / Math.max(1, renderer.view.artH);
  const portrait = renderer.view.artH > renderer.view.artW;
  const [near, far] = planes(dist);
  const view = lookAt(cam, focus, [0, 1, 0]);
  const proj = perspective(renderer.view.artH > renderer.view.artW ? FOV_PORTRAIT : FOV_LAND, renderer.view.artW / renderer.view.artH, near, far);
  const cuts = new Set();
  // A building between the camera and the runner loses its upper storeys. In a heist so does one in front of the
  // next goal, a shard or a light, so nothing the player needs is ever behind a wall.
  const targets = [];
  if (cutaway && !rayHits(cam[0], cam[2], player.x * TILE, player.y * TILE, world.machine)) {
    targets.push([player.x, player.y], [player.x - 0.35, player.y], [player.x + 0.35, player.y]);
  }
  if (heist.on && !attract) {
    const g = heist.goal();
    if (g) targets.push([g.x, g.y]);
    heist.shards.forEach((sp, i) => { if (!heist.got.includes(i)) targets.push([sp.x, sp.y]); });
    for (const L of heist.lights()) targets.push([L.x, L.y]);
  }
  const inside = (px, pz, b) => Math.abs(px - b.x) <= b.hx && Math.abs(pz - b.z) <= b.hz;
  for (const [tx, tz] of targets) {
    const px = tx * TILE, pz = tz * TILE;
    // A one-storey lot hides nothing at this tilt, so only taller ones are cut. A point inside a box (a light at
    // the end of its swing over a roof) is not hidden by that box, and cutting it would not reveal it anyway.
    world.buildings.forEach((b, i) => { if (b.h > 1 && !inside(px, pz, b) && hits(cam[0], cam[2], px, pz, b)) cuts.add(i); });
    world.fillers.forEach((b) => { if (!inside(px, pz, b) && hits(cam[0], cam[2], px, pz, b)) cuts.add(b.bid); });
  }
  // Lots that touch share walls that were never built (a face starts above its neighbour's roof), so a cut lot
  // takes its taller neighbours down with it; otherwise the uncut one shows a hole where the shared wall was.
  for (let grew = true; grew;) {
    grew = false;
    world.buildings.forEach((b, i) => {
      if (cuts.has(i) || b.h <= 1) return;
      const touch = world.buildings.some((o, j) => cuts.has(j) && Math.abs(o.tx - b.tx) + Math.abs(o.ty - b.ty) === 1);
      if (touch) { cuts.add(i); grew = true; }
    });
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
      if (heist.on) placeCard(s, runFr, runName, 0.85);
      else if (runName === "runner_hack") placeHack(s, runFr, mul(proj, view));
      else placeCardToStack(s, runFr, runName, mul(proj, view));
      // The frames face right; in play they flip by which way the runner moves across the screen.
      s.uv = frameUV(runName, heist.on ? screenFace < 0 : facing < 0);
      s.sign = 0;
      if (heist.on) {
        // A billboard facing the camera, so the sprite is never squashed by the tilt; it stands on its feet.
        s.orient = 3;
        s.y = Math.max(0.2, s.y - s.hz);
        // The meter ring floats just above the sprite's head.
        runnerTop = [s.x + camU[0] * s.hz * 2.3, s.y + camU[1] * s.hz * 2.3, s.z + camU[2] * s.hz * 2.3];
      } else {
        const yr = yaw * Math.PI / 180;
        s.orient = Math.abs(Math.sin(yr)) > Math.abs(Math.cos(yr)) ? 1 : 2;
        aim(s, cam, s.uv);
      }
      runner.push(s);
    } else if (s.kind === 3 && s.sign >= 1) {
      const meta = world.signs[s.sign - 1];
      const on = override[s.sign - 1] !== false;
      s.uv = frameUV(meta.frame + (on ? "_on" : "_off"), false);
      // Plates stand on storeys 0 and 1, in front of the face, so they stay when their lot is cut.
      rest.push(s);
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
    } else if (s.kind === 11 && s.bid >= 0 && s.bid < world.buildings.length && cuts.has(s.bid)) {
      // A cut building keeps a lid one storey up, so it reads as a low building, not a hollow box.
      const lid = lidOf(s);
      lid.y = TILE;
      rest.push(lid);
    } else if (s.bid < 0 || !cuts.has(s.bid) || s.low) {
      if (s.kind === 8 && s.sign < 0) {
        const zFace = (s.orient || 0) >= 1.5;
        const nx = zFace ? 0 : (s.hx < 0 ? 1 : -1);
        const nz = zFace ? (s.hx < 0 ? -1 : 1) : 0;
        if (nx * (cam[0] - s.x) + nz * (cam[2] - s.z) <= 0) continue;
      }
      if (s.kind === 16) s.sign = hack.flash > 0 ? 1 : 0;
      // The clean look keeps the outer ring quiet: no rooftop clutter on the filler blocks.
      if (s.kind === 12 && heist.on && s.bid >= world.buildings.length) continue;
      if (s.kind === 9 || s.kind === 12) aim(s, cam, s.uv0);
      rest.push(s);
    }
  }
  if (heist.on && !attract) {
    const yr0 = yaw * Math.PI / 180;
    const side = Math.abs(Math.sin(yr0)) > Math.abs(Math.cos(yr0)) ? 1 : 2;
    // Light tracks first, so the light itself draws over its dots. Alarm tracks show once the alarm is on.
    for (const t of trackSlots) {
      if (heist.job.lights[t.li].alarm && heist.phase === "terminal") continue;
      rest.push(t.slot);
    }
    // Each light: a solid catch ring at its exact reach, dense inside, and a sparse near-miss halo outside.
    // It goes red as the meter fills, and flashes red while it has the runner.
    const red = heist.caught > 0 ? 1 : Math.min(1, heist.sus * 1.15);
    heist.lights().forEach((L, i) => {
      if (i >= lightSlots.length) return;
      const s = lightSlots[i], h = haloSlots[i];
      s.x = h.x = L.x * TILE;
      s.z = h.z = L.y * TILE;
      s.hx = s.hz = L.r * TILE;
      h.hx = h.hz = (L.r + CLOSE) * TILE;
      const inMe = Math.hypot(player.x - L.x, player.y - L.y) < L.r + 0.05;
      s.sign = inMe || heist.caught > 0 ? red : heist.near ? 0.2 : 0;
      h.sign = 8 + (inMe ? red : 0) * 0.79;
      rest.push(h, s);
    });
    shardSlots.forEach((sl, i) => {
      const sp = heist.shards[i];
      if (!sp || heist.got.includes(i)) return;
      sl.x = sp.x * TILE;
      sl.z = sp.y * TILE;
      sl.hx = 0.26 * TILE;
      sl.hz = 0.34 * TILE;
      sl.y = (0.48 + 0.06 * Math.sin(time * 3 + i * 2)) * TILE;
      sl.orient = side;
      aim(sl, cam, sl.uv);
      rest.push(sl);
      const bm = shardBeams[i];
      bm.x = sl.x;
      bm.z = sl.z;
      bm.hx = 0.05 * TILE;
      bm.hz = 0.9 * TILE;
      bm.y = 0.9 * TILE;
      bm.orient = side;
      aim(bm, cam, bm.uv);
      rest.push(bm);
    });
    const g = heist.goal();
    const tint = heist.phase === "exit" ? 0.25 : 0;
    if (g && heist.caught <= 0) {
      // The ring stays inside the goal's reach, so standing anywhere in it counts.
      const reach = heist.phase === "exit" ? 0.55 : HACK_R;
      const r = (reach - 0.05 + 0.04 * Math.sin(time * 5)) * TILE;
      goalSlot.x = g.x * TILE;
      goalSlot.z = g.y * TILE;
      goalSlot.hx = goalSlot.hz = r;
      goalSlot.sign = 2 + tint;
      rest.push(goalSlot);
      // The beam stands on the goal, three tiles tall, turned to face the camera like the runner card.
      beamSlot.x = g.x * TILE;
      beamSlot.z = g.y * TILE;
      beamSlot.hx = 0.1 * TILE;
      beamSlot.hz = 1.5 * TILE;
      beamSlot.y = 1.5 * TILE;
      beamSlot.orient = side;
      beamSlot.sign = 3 + tint;
      aim(beamSlot, cam, beamSlot.uv);
      rest.push(beamSlot);
      // The guide path: dots along the walk to the goal, flowing toward it.
      if (!frozen()) {
        const path = pathfind(walkBlocked, player.x, player.y, g.x, g.y);
        if (path.length) path[path.length - 1] = [g.x, g.y];
        const pts = [[player.x, player.y], ...path];
        const gap = 0.42;
        let carry = gap - ((time * 1.4) % gap);
        let n = 0;
        let walked = 0;
        for (let k = 0; k + 1 < pts.length && n < pathSlots.length; k++) {
          const [ax, ay] = pts[k], [bx, by] = pts[k + 1];
          const len = Math.hypot(bx - ax, by - ay);
          let u = carry;
          while (u < len && n < pathSlots.length) {
            const at = walked + u;
            const left = Math.hypot(g.x - (ax + (bx - ax) * u / len), g.y - (ay + (by - ay) * u / len));
            if (at > 0.4 && left > 0.35) {
              const d = pathSlots[n++];
              d.x = (ax + (bx - ax) * u / len) * TILE;
              d.z = (ay + (by - ay) * u / len) * TILE;
              d.hx = d.hz = 0.065 * TILE;
              d.sign = 6 + tint;
              rest.push(d);
            }
            u += gap;
          }
          carry = u - len;
          walked += len;
        }
      }
    }
    if (heist.phase === "terminal" && heist.hackT > 0) {
      arcSlot.x = heist.job.terminal.x * TILE;
      arcSlot.z = heist.job.terminal.y * TILE;
      arcSlot.hx = arcSlot.hz = (HACK_R + 0.08) * TILE;
      arcSlot.sign = 9 + Math.min(0.99, heist.hackT / HACK_S);
      rest.push(arcSlot);
    }
    puffs.forEach((p, i) => {
      const s = puffSlots[i];
      const k = p.t / p.life;
      s.x = p.x * TILE;
      s.z = p.y * TILE;
      // They float up as they fade, so a burst at the runner's feet still shows above the runner.
      s.hx = s.hz = (0.05 + 0.08 * k) * TILE;
      s.y = (0.15 + 1.1 * (1 - k)) * TILE;
      s.sign = 6 + p.tint;
      rest.push(s);
    });
    if (heist.phase !== "done") {
      ringSlot.x = player.x * TILE;
      ringSlot.z = player.y * TILE;
      ringSlot.hx = ringSlot.hz = (0.4 + 0.03 * Math.sin(time * 6)) * TILE;
      rest.push(ringSlot);
    }
  }
  if (!flatPose()) pushStack(runner);
  // Searchlight pools for the clean look: x, y in tiles, the catch radius, and how red the meter has it.
  const spots = new Float32Array(16);
  let spotN = 0;
  if (heist.on && !attract) {
    const red = heist.caught > 0 ? 1 : Math.min(1, heist.sus * 1.15);
    for (const L of heist.lights()) {
      if (spotN >= 4) break;
      const inMe = Math.hypot(player.x - L.x, player.y - L.y) < L.r + 0.05;
      spots.set([L.x, L.y, L.r, inMe || heist.caught > 0 ? red : 0], spotN * 4);
      spotN++;
    }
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
  // The clean look outlines by depth; the sign-coloured rim is for scene checks.
  if (heist.on) outlineOn = 0;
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
    // The clean look: whenever the game is live (title, jobs, results). Scene checks keep the base look.
    look: heist.on ? 1 : 0,
    camR, camU,
    spots, spotN, planes: [near, far],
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
  if (padStick && (padStick.x || padStick.y)) { mx = Math.max(-1, Math.min(1, mx + padStick.x)); my = Math.max(-1, Math.min(1, my + padStick.y)); }
  // On the title card nothing walks: left and right pick a job instead.
  if (attract && heist.on) { mx = 0; my = 0; }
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
    const across = Math.sin(head - yaw * Math.PI / 180);
    if (Math.abs(across) > 0.2) screenFace = across > 0 ? 1 : -1;
    if (dashT > 0) tryMove(dashDir[0] * DASH_SPEED * 3 * dt, dashDir[1] * DASH_SPEED * 3 * dt);
    else tryMove(dx * 3 * speed * dt, dy * 3 * speed * dt);
  } else if (dashT > 0 && !route.length) {
    // A dash from standing still goes the way the runner faces.
    moving = true;
    tryMove(dashDir[0] * DASH_SPEED * 3 * dt, dashDir[1] * DASH_SPEED * 3 * dt);
  } else if (route.length) {
    const [tx, ty] = route[0];
    const dx = tx - player.x, dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    const step = 3 * dt * (dashT > 0 ? DASH_SPEED : 1);
    moving = true;
    if (dx || dy) head = Math.atan2(dx, dy);
    if (dx) facing = dx > 0 ? 1 : -1;
    const across = Math.sin(head - yaw * Math.PI / 180);
    if (Math.abs(across) > 0.2) screenFace = across > 0 ? 1 : -1;
    // A route obeys the same collision as the stick: it slides along the machine, and gives up if it is stuck.
    const k = Math.min(1, step / Math.max(d, 1e-6));
    const ox = player.x, oy = player.y;
    tryMove(dx * k, dy * k);
    if (Math.hypot(player.x - tx, player.y - ty) < 1e-3 || d <= step && free(tx, ty)) { player.x = tx; player.y = ty; route.shift(); }
    else if (Math.hypot(player.x - ox, player.y - oy) < 1e-4) route = [];
  }
  hack = hackStep(hack, dt, holding);
  heistStep(dt);
  stepPuffs(dt);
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
  if (attract) {
    eatClick = true;
    // A tap on the block from the title card starts the job it shows.
    if (heist.on) startJob(pick);
    else attract = false;
  }
  active.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, btn: e.button, drag: false, machine: onMachine(e.clientX, e.clientY), done: heist.on && heist.phase === "done" });
  holding = [...active.values()].some((p) => p.machine) && hack.flash <= 0 && hack.cool <= 0;
  if (active.size >= 2) { multi = true; dragged = true; }
});
canvas.addEventListener("pointermove", (e) => {
  const p = active.get(e.pointerId);
  if (!p) return;
  if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 8) { p.drag = true; dragged = true; }
  if (touchy() && active.size >= 2) {
    yaw -= (e.clientX - p.x) * 0.45;
    tilt = clampTilt(tilt + (e.clientY - p.y) * 0.15);
    p.x = e.clientX;
    p.y = e.clientY;
    stick.x = 0;
    stick.y = 0;
    multi = true;
    dragged = true;
  } else if (touchy() && p.drag) {
    stick.x = Math.max(-1, Math.min(1, (e.clientX - p.sx) / 48));
    stick.y = Math.max(-1, Math.min(1, (e.clientY - p.sy) / 48));
  } else if (!touchy() && p.btn === 2 && p.drag) {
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
  if (heist.on && heist.phase === "done") {
    // The result card's buttons decide what comes next; a stray tap on the street does nothing.
    eatClick = false;
    dragged = false;
    multi = false;
    holding = false;
    return;
  }
  const walk = !eatClick && !dragged && !multi && !p.machine && (touchy() || p.btn === 0);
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
  // On the job list the wheel only tilts; it never starts a job behind the card's back.
  if (!heist.on) attract = false;
  tilt = clampTilt(tilt - Math.sign(e.deltaY) * 3);
}, { passive: false });
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k.startsWith("arrow") || k === " ") e.preventDefault();
  sfx.start();
  if (k === "m") { if (!e.repeat) toggleMute(); return; }
  // A focused card button gets its own Enter and Space; the page does not act on them too.
  if ((k === "enter" || k === " ") && e.target && e.target.closest && e.target.closest("button, a")) return;
  if (heist.on && attract) {
    // The title card: left and right pick a job, Enter or Space starts it.
    if (k === "arrowleft" || k === "a") choose(-1);
    else if (k === "arrowright" || k === "d") choose(1);
    else if ((k === "enter" || k === " ") && !e.repeat) startJob(pick);
    return;
  }
  if (attract) attract = false;
  if (heist.on && heist.phase === "done") {
    // Not Space (it is the dash, and a dash into the exit should not skip the card), and not in the first
    // half second, so a key already on its way does not skip the result.
    if (e.repeat || resultGrace > 0) return;
    if (k === "enter" || k === "n") resultNext();
    else if (k === "r") { resetHeist(); sfx.click(); }
    else if (k === "escape") { toTitle(); sfx.click(); }
    return;
  }
  if (heist.on) {
    if ((k === "shift" || k === " ") && !e.repeat) { tryDash(); return; }
    if (k === "escape") { toTitle(); sfx.click(); return; }
    if (k === "r" && !e.repeat) { resetHeist(); sfx.click(); say("Restart", "", 0.8); return; }
  }
  keys.add(k);
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

window.__test = {
  // heist* calls drive the heist. Any other call is a scene check, and switches the heist off for that page.
  heist: () => ({
    on: heist.on, job: heist.jobIndex, id: heist.job.id, name: heist.job.name, par: heist.job.par,
    phase: heist.phase, t: heist.t, lt: heist.lt, sus: heist.sus, caught: heist.caught, spotted: heist.spotted,
    got: heist.got.slice(), closes: heist.closes, final: heist.final, stars: heist.stars.slice(), hackT: heist.hackT,
    terminal: heist.job.terminal, exit: heist.job.exit, spawn: heist.job.spawn, attract, newBest, dashCool, dashT,
    dashes: heist.dashes, pick, toast: toast.t > 0 ? toast.text : "", player: { x: player.x, y: player.y }, pose,
  }),
  // Start a job as the title card's Start does (job 0 by default), or go back to the title.
  heistOn: (i = 0) => { heist.on = true; startJob(i); },
  heistTitle: () => { heist.on = true; toTitle(); },
  heistUnlockAll: () => { JOBS.forEach((j) => { if (!progress[j.id]) progress[j.id] = { stars: [true, false, false], t: 99 }; }); saveProgress(keep, progress); },
  heistProgress: () => JSON.parse(JSON.stringify(progress)),
  // pin: hold the lights at light time t, so a check can walk a known path.
  heistPin: (t) => { heist.lt = t; heist.pin = t; },
  heistUnpin: () => { heist.pin = null; },
  // Walk to a tile the way a tap does.
  heistGo: (x, y) => { route = pathfind(walkBlocked, player.x, player.y, x, y); },
  heistPlace: (x, y) => { player.x = x; player.y = y; route = []; dashT = 0; },
  // Set the run clock (it starts with the first step, which a teleport does not take).
  heistClock: (t) => { heist.t = t; heist.started = true; },
  heistAuto: (on) => { heist.auto = !!on; },
  heistDash: () => tryDash(),
  heistShards: () => heist.shards.map((sp, i) => ({ ...sp, got: heist.got.includes(i) })),
  heistLights: () => heist.lights(),
  heistJobs: () => JOBS.map((j) => ({ id: j.id, name: j.name, par: j.par, lights: j.lights.length })),
  heistCuts: () => {
    const { cam } = camera();
    const out = [];
    world.buildings.forEach((b, i) => { if (hits(cam[0], cam[2], player.x * TILE, player.y * TILE, b)) out.push(i); });
    return out;
  },
  heistSound: () => sfx.status(),
  // ready() is a scene check (it switches the heist off); heist checks wait on this one instead.
  heistReady: () => ready,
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
loadJob(pick);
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
    if (heist.on) { heist.on = false; pose = ""; setDoors(false); sfx.alarm(false); placeKiosk(termSlice, world.goals.terminal, 0.32); placeKiosk(exitSlice, world.goals.exit, 0); drawHud(); }
    return f(...a);
  };
}
