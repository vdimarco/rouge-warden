// In Full Swing: the game loop. It boots the page (the 2D title over a live city, or straight into the headset when
// the app starts from its icon), owns the rig and the body, runs the 14 steps of every frame, routes events to the
// portal, the game and the feedback table, saves, and exposes window.G and G.test (spec §6 and §12).
import * as THREE from "three";
import { createRenderScale } from "./render-scale.js";
import { createFrameMetrics } from "./frame-metrics.js";
import { VERSION, SAVE_KEY, WORLD, SWING, COMFORT, PERF, COLORS, PHONE, CLIMB, TARGET, DESKTOP, PAD, HINT, MOVES, SUN_DIR } from "./config.js";
import { generate } from "./city.js";
import { createPlayer, fire, release, step, teleport, easyAnchor, armEasy, easyBoost } from "./physics.js";
import { createXR } from "./xr.js";
import { createDesktop } from "./desktop.js";
import { createCityView } from "./cityview.js";
import { createRopes } from "./rope.js";
import { createHands } from "./hands.js";
import { createComfort } from "./comfort.js";
import { createGame } from "./game.js";
import { createUI } from "./ui.js";
import { createPortal } from "./portal.js";
import { createAudio } from "./audio.js";
import { VERSE, createMotion } from "./motion.js";
import { createFX, createShoeInk } from "./fx.js";
import { createFlightMoves, arcProgress, drawNeedle } from "./skyline-moves.js";
import { createHero } from "./hero.js";
import { createFlatCam } from "./flatcam.js";
import { createCutscenes } from "./cutscene.js";
import { createStreet, STREET } from "./street.js";
import { createStreetView, createFigures } from "./streetview.js";
import { createCombat, FIGHT } from "./combat.js";
import { createCars, nearTraffic, trafficAt, CAR } from "./cars.js";
import { createJobs, JOB, JOB_NAMES, MISS, STORY_ROUTE, STORY_NEAR, gauntletPay } from "./jobs.js";
import { createActionView } from "./actionview.js";
import { createActionHud, placeGoal } from "./actionhud.js";
import { createBloom } from "./bloom.js";
import { createTarget, bidOf, project, releaseWindow, kick } from "./target.js";
import { playYaw, handFiresRope, buttonHand } from "./playturn.js";

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const DEG = Math.PI / 180;
const QS = new URLSearchParams(location.search);
const ROOMS = ["office_small", "living_room", "meeting_room", "music_room", "office_large"];
const FLAGS = {
  god: QS.has("god"), skipintro: QS.has("skipintro"), nocut: QS.has("nocut"), nomv: QS.has("nomv"), debug: QS.has("debug"), nosw: QS.has("nosw"),
  emulate: QS.has("emulate") ? (QS.get("emulate") === "ar" ? "ar" : "vr") : null,
  room: ROOMS.includes(QS.get("room")) ? QS.get("room") : "office_small",
  pwa: QS.get("source") === "pwa",
  gauntlet: QS.has("gauntlet"), // play starts in the Gauntlet (a link from the arcade, and the Gauntlet's own tests)
};
const TOUCH_ONLY = navigator.maxTouchPoints > 0 || matchMedia("(any-pointer: coarse)").matches;
const motionMedia = matchMedia("(prefers-reduced-motion: reduce)");
let REDUCED = motionMedia.matches;

/* ---------------- save and settings ---------------- */
// Only main writes localStorage. ui and game change G.save / G.settings and call G.saveNow().
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage off */ } },
};
function defaultSettings() {
  const p = COMFORT.presets[COMFORT.defaultPreset];
  return { preset: COMFORT.defaultPreset, vignette: p.vignette, turn: p.turn, snap: p.snap, aim: p.aim, vignetteLook: "room", seated: false, height: 0, hand: "right", hold: "hold", cue: true, hz: PERF.hz, foveation: PERF.foveation, music: true, speedLines: true, motionPreference: "system", verse: motionMedia.matches ? "calm" : "full" };
}
// seen: the comic scenes already played (cutscene.js), so each plays once, and the phone's gesture card (mobile.js)
function blankSave() { return { v: 1, intro: false, tutorial: false, clogs: [], loonies: [], bonus: 0, king: "sleeping", pipes: [], best: {}, seen: { opening: false, king: false, finale: false, mission2: false, mission3: false, mission4: false, mission5: false, phoneCoach: false, districts: [] }, jobs: { sludge: false, route: 0, done: {} }, settings: defaultSettings() }; }
function loadSave() {
  const s = blankSave(), raw = store.get(SAVE_KEY, null);
  if (!raw || typeof raw !== "object" || raw.v !== 1) return s;
  const ints = (a) => (Array.isArray(a) ? [...new Set(a.filter((x) => Number.isInteger(x) && x >= 0))] : []);
  s.intro = raw.intro === true; s.tutorial = raw.tutorial === true;
  s.clogs = ints(raw.clogs); s.loonies = ints(raw.loonies); s.pipes = ints(raw.pipes);
  s.bonus = Number.isFinite(raw.bonus) && raw.bonus >= 0 ? raw.bonus : 0;
  s.king = ["sleeping", "awake", "beaten"].includes(raw.king) ? raw.king : "sleeping";
  if (raw.seen && typeof raw.seen === "object") {
    for (const k of ["opening", "king", "finale", "mission2", "mission3", "mission4", "mission5", "phoneCoach"]) s.seen[k] = raw.seen[k] === true;
    s.seen.districts = ints(raw.seen.districts).filter((d) => d < 6);
  }
  if (raw.jobs && typeof raw.jobs === "object") {
    s.jobs.sludge = raw.jobs.sludge === true;
    s.jobs.route = Number.isInteger(raw.jobs.route) && raw.jobs.route >= 0 && raw.jobs.route <= STORY_ROUTE.length ? raw.jobs.route : 0;
    if (raw.jobs.done && typeof raw.jobs.done === "object") for (const [k, v] of Object.entries(raw.jobs.done)) if (JOB_NAMES[k] && Number.isInteger(v) && v > 0) s.jobs.done[k] = v;
  }
  if (raw.best && typeof raw.best === "object") for (const [k, v] of Object.entries(raw.best)) if (Number.isFinite(v) && v > 0) s.best[k] = v;
  const r = raw.settings && typeof raw.settings === "object" ? raw.settings : {}, t = s.settings;
  if (COMFORT.presets[r.preset] && r.preset !== "desktop" && r.preset !== "phone") t.preset = r.preset;
  if (r.vignette in COMFORT.vignetteMinFov) t.vignette = r.vignette;
  if (r.turn === "snap" || r.turn === "smooth") t.turn = r.turn;
  if ([30, 45, 90].includes(r.snap)) t.snap = r.snap;
  if (r.aim in SWING.aimCone) t.aim = r.aim;
  if (r.vignetteLook === "room" || r.vignetteLook === "black") t.vignetteLook = r.vignetteLook;
  if (typeof r.seated === "boolean") t.seated = r.seated;
  if (Number.isFinite(r.height) && r.height >= 0 && r.height < 3) t.height = r.height;
  if (r.hand === "left" || r.hand === "right") t.hand = r.hand;
  if (r.hold === "hold" || r.hold === "toggle") t.hold = r.hold;
  if (typeof r.cue === "boolean") t.cue = r.cue;
  if (r.hz === 72 || r.hz === 90) t.hz = r.hz;
  if (r.bloom === "off" || r.bloom === "low" || r.bloom === "high") t.bloom = r.bloom;
  // Older builds saved the default "full" as though the player had chosen it.
  // Preserve quieter explicit settings and let other old profiles follow the OS.
  if (["full", "calm", "off", "system"].includes(r.motionPreference)) t.motionPreference = r.motionPreference;
  else if (r.verse === "calm" || r.verse === "off") t.motionPreference = r.verse;
  if (["low", "med", "high"].includes(r.flatAim)) t.flatAim = r.flatAim;
  if (Number.isFinite(r.foveation)) t.foveation = clamp(r.foveation, 0, 1);
  for (const k of ["sound", "music", "stance", "speedLines"]) if (k in r && (typeof r[k] === "boolean" || typeof r[k] === "string")) t[k] = r[k];
  return s;
}
const save = loadSave();
const settings = save.settings;
// Skyline can change mute without rewriting a save that contains city progress.
const soundKey = SAVE_KEY + ".sound", cueKey = SAVE_KEY + ".cue";
const sharedSound = store.get(soundKey, null);
if (typeof sharedSound === "boolean") settings.sound = sharedSound;
const sharedCue = store.get(cueKey, null);
if (typeof sharedCue === "boolean") settings.cue = sharedCue;
let savedSound = settings.sound, savedCue = settings.cue;
function applyMotion() {
  settings.verse = settings.motionPreference === "system" ? (motionMedia.matches ? "calm" : "full") : settings.motionPreference;
  REDUCED = settings.verse !== "full";
}
applyMotion();
motionMedia.addEventListener("change", applyMotion);
// While flat play borrows the "desktop" comfort preset (applyComfort), the save keeps the headset's own fields.
let headsetComfort = null;
function saveNow() {
  applyMotion();
  if (typeof settings.sound === "boolean" && settings.sound !== savedSound) {
    store.set(soundKey, settings.sound);
    savedSound = settings.sound;
  }
  if (settings.cue !== savedCue) {
    store.set(cueKey, settings.cue);
    savedCue = settings.cue;
  }
  if (headsetComfort) settings.flatAim = settings.aim;
  save.settings = settings;
  if (!headsetComfort) { store.set(SAVE_KEY, save); return; }
  const now = { vignette: settings.vignette, turn: settings.turn, snap: settings.snap, aim: settings.aim };
  Object.assign(settings, headsetComfort);
  store.set(SAVE_KEY, save);
  Object.assign(settings, now);
}

/* ---------------- G ---------------- */
const G = (window.G = {
  version: VERSION, mode: "title", state: "title", ready: false, flags: FLAGS,
  renderer: null, scene: null, camera: null, rig: null, rigYaw: 0, bodyLocal: { x: 0, z: 0 }, prevHeadLocal: new THREE.Vector3(), seatedOffset: 0,
  input: null, xr: null, desktop: null, city: null, view: null, P: null, ropes: null, hands: null, comfort: null, game: null, ui: null, portal: null, audio: null, fx: null, hero: null, flatcam: null,
  save, settings, frame: 0, time: 0, dt: 0, viewDone: false, titleShows: 0, held: false,
  placeRig, saveNow, setWorldVisible, haptic, test: null,
});

// The Quest emulator for tests and development (spec §12): it must be installed before createXR looks at navigator.xr.
async function installEmulator() {
  const { XRDevice, metaQuest3 } = await import("iwer");
  const dev = new XRDevice(metaQuest3, { stereoEnabled: false });
  dev.installRuntime({ forceInstall: true });
  window.xrDevice = dev;
  if (FLAGS.emulate === "ar") {
    // "iwer" resolves to the same URL for SEM, so its planes and meshes are the page's own classes
    const { SyntheticEnvironmentModule } = await import("@iwer/sem");
    dev.installSEM(SyntheticEnvironmentModule);
    await dev.sem.loadDefaultEnvironment(FLAGS.room);
  }
}

/* ---------------- renderer, scene, rig (spec §2) ---------------- */
let renderer, scene, camera, rig, X, D, audio;
let city, P, view, ropes, hands, comfort, game, ui, portal, fx, shoeInk, hero, flatcam, picker, cutscenes, street, streetView, bloom;
let figures, combat, cars, jobs, actionView, actHud; // the city action (flat play): fights, cars, jobs
let loadRing = null;
const renderScale = createRenderScale();
addEventListener("visibilitychange", () => renderScale.frame(0, false));
// A previous fight may have been CPU-bound. Let the new workload prove itself.
function beginPlaythrough() {
  if (G.mode === "desktop" && !renderer.xr.isPresenting && renderScale.beginRun()) {
    renderer.setPixelRatio(flatPixelRatio());
  }
}
// Bound high-DPI ultrawide fill cost; the DOM interface keeps its native resolution.
function flatPixelRatio() {
  return Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3840 * 2160 / (innerWidth * innerHeight))) * renderScale.scale;
}
function createRenderer() {
  THREE.ColorManagement.enabled = false;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true, multiviewStereo: !FLAGS.nomv, powerPreference: "high-performance" });
  r.outputColorSpace = THREE.LinearSRGBColorSpace;
  r.toneMapping = THREE.NoToneMapping;
  r.setClearColor(COLORS.fog, 1);
  r.setPixelRatio(flatPixelRatio());
  r.setSize(innerWidth, innerHeight);
  r.xr.enabled = true;
  $("#view").appendChild(r.domElement);
  return r;
}
function createStage() {
  renderer = G.renderer = createRenderer();
  scene = G.scene = new THREE.Scene();
  scene.background = null; // AR needs the clear to stay transparent; VR and desktop use the fog clear colour
  rig = G.rig = new THREE.Group();
  rig.name = "rig";
  scene.add(rig);
  camera = G.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, PERF.cameraNear, PERF.cameraFar);
  rig.add(camera);
  // a small spinning ring while the PWA builds the city behind a started session
  loadRing = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 8, 32, Math.PI * 1.5), new THREE.MeshBasicMaterial({ color: 0xffc27a, fog: false, depthTest: false }));
  loadRing.position.set(0, 0, -1.2);
  loadRing.renderOrder = 999;
  loadRing.visible = false;
  camera.add(loadRing);
  X = G.xr = createXR(renderer, rig, camera, settings);
  D = G.desktop = createDesktop(renderer.domElement, camera, settings);
  D.chooseHand = chooseHand;
  G.input = D.input;
  audio = G.audio = createAudio(settings);
  bloom = G.bloom = createBloom(renderer); // flat play: the glow round the neon, the lamps and the sun
}
// Everything that needs the city. Normal boot does it before the title; the PWA does it after the session starts.
function createWorld() {
  city = G.city = generate(WORLD.seed);
  P = G.P = createPlayer(city);
  view = G.view = createCityView(renderer, scene, city, { low: false });
  street = G.street = createStreet(city); // people on the sidewalks and the shop signs (js/street.js)
  figures = G.figures = createFigures(scene, 240); // the people, the Sludge Gang and the job people, in two draws
  // the brute's charge, baked with MotionBricks (anim/CREDITS.md); without it pose 16 keeps its stand-in
  fetch(new URL("../anim/brute-charge.json", import.meta.url)).then((r) => (r.ok ? r.json() : null)).then((c) => c && figures.setClip(c)).catch(() => {});
  streetView = G.streetView = createStreetView(scene, street, figures);
  combat = G.combat = createCombat(city);
  cars = G.cars = createCars(city);
  jobs = G.jobs = createJobs({ city, combat, cars });
  actionView = G.actionView = createActionView(scene, { cars, jobs, renderer, traffic: { cars: () => view.traffic && view.traffic(TRAFFIC_DATA), hide: (i, on) => view.veilTraffic && view.veilTraffic(i, on) } });
  actHud = G.actHud = createActionHud();
  actHud.retry.addEventListener("click", retryGauntlet);
  addEventListener("keydown", e => {
    if (e.code === "Enter" && !e.repeat && !e.defaultPrevented && !e.altKey && !e.ctrlKey && !e.metaKey &&
        !e.target.closest?.("button,input,select,textarea,a,[contenteditable]") && retryGauntlet()) e.preventDefault();
  });
  ropes = G.ropes = createRopes(scene, city, settings);
  ensureWeb(); // the easy web's world-space line, compiled with the city so the first swing does not hitch
  hands = G.hands = createHands(rig, scene, settings);
  comfort = G.comfort = createComfort(camera, rig, settings);
  fx = G.fx = createFX(scene, renderer); // the comic sound words; game.js reaches it as G.fx
  shoeInk = createShoeInk(scene);
  hero = G.hero = createHero(scene, renderer, true); // flat play: the hero and the chase camera (hidden and unused in XR)
  flatcam = G.flatcam = createFlatCam(camera, city);
  cutscenes = G.cutscenes = createCutscenes({ camera });
  picker = G.picker = createTarget(city); // flat play: the auto target (js/target.js)
  TCTX.specials = () => ropes.targets();
  ui = G.ui = createUI({ scene, camera, rig, renderer, city, view, save, settings, comfort, audio, xr: X, hands, saveNow, haptic, setWorldVisible });
  game = G.game = createGame({ scene, city, view, ropes, hands, ui, audio, P, save, settings, saveNow, haptic });
  game.onStory(story);
  game.onClogBeat(noteClogBeat);
  portal = G.portal = createPortal({ scene, rig, camera, renderer, xr: X, city, view, ropes, audio, ui, P, placeRig, haptic });
  portal.onDone(handOff);
  ui.onExit(exitPlay);
  ui.onRestart(resetProgress);
  if (ui.onTravel) ui.onTravel((s) => travel(s));
  ropes.onValid && ropes.onValid((side) => haptic(side, 0.1, 10));
  applyComfort(settings.preset);
  hands.setVisible(false);
}

/* ---------------- rig ownership (spec §6) ---------------- */
// Only main writes rig and rigYaw. Ry is three's rotation about +Y; yaw 0 faces −z.
const T = { x: 0, z: 0 };
function rotY(yaw, x, z, out) { const c = Math.cos(yaw), s = Math.sin(yaw); out.x = x * c + z * s; out.z = -x * s + z * c; return out; }
// Puts the rig so the current head is over (x, z) with the tracking floor at y + seatedOffset.
function placeRig(yaw, x, y, z) {
  const hl = G.input.head.local.pos;
  G.rigYaw = yaw;
  G.bodyLocal.x = hl.x; G.bodyLocal.z = hl.z;
  rotY(yaw, hl.x, hl.z, T);
  rig.position.set(x - T.x, y + G.seatedOffset, z - T.z);
  rig.rotation.set(0, yaw, 0);
  rig.updateMatrixWorld(true);
}
// rig = P.pos − Ry(rigYaw)·bodyLocal, floor at P.pos.y + seatedOffset
function syncRig() {
  rotY(G.rigYaw, G.bodyLocal.x, G.bodyLocal.z, T);
  rig.position.set(P.pos.x - T.x, P.pos.y + G.seatedOffset, P.pos.z - T.z);
  rig.rotation.set(0, G.rigYaw, 0);
  rig.updateMatrixWorld(true);
}
const QY = new THREE.Quaternion(), YAXIS = new THREE.Vector3(0, 1, 0);
// Fills the world head and hand poses from the local ones and the current rig.
function toWorld(inp) {
  const c = Math.cos(G.rigYaw), s = Math.sin(G.rigYaw), R = rig.position;
  QY.setFromAxisAngle(YAXIS, G.rigYaw);
  const hp = inp.head.local.pos;
  inp.head.pos.set(R.x + hp.x * c + hp.z * s, R.y + hp.y, R.z - hp.x * s + hp.z * c);
  inp.head.quat.copy(QY).multiply(inp.head.local.quat);
  for (const h of inp.hands) {
    const g = h.gripLocal.pos, a = h.aimLocal.pos, d = h.aimLocal.dir;
    h.gripPos.set(R.x + g.x * c + g.z * s, R.y + g.y, R.z - g.x * s + g.z * c);
    h.gripQuat.copy(QY).multiply(h.gripLocal.quat);
    h.aimPos.set(R.x + a.x * c + a.z * s, R.y + a.y, R.z - a.x * s + a.z * c);
    h.aimDir.set(d.x * c + d.z * s, d.y, -d.x * s + d.z * c);
  }
}
// yaw of a quaternion's forward (−z) direction
function yawOfQuat(q) { return Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)); }

/* ---------------- world visibility, haptics, comfort ---------------- */
let worldVisible = true, handsVisible = false;
function setWorldVisible(v) {
  worldVisible = !!v;
  if (view) view.root.visible = worldVisible;
  if (streetView) streetView.setVisible(worldVisible);
  if (figures) figures.setVisible(worldVisible);
  if (game && game.root && gameStarted) game.root.visible = worldVisible;
  if (ropes) ropes.setVisible(worldVisible);
  if (fx) fx.setVisible(worldVisible);
}
function haptic(side, intensity, ms) {
  if (!X || !X.session) return;
  const h = X.input.hands[side === "right" || side === 1 ? 1 : 0];
  if (h.connected) h.pulse(intensity, ms);
}
function showHands(v) { handsVisible = !!v; if (hands) hands.setVisible(handsVisible); }
// A preset sets the body's speed caps. Its vignette, turning and aim fields are written when you pick the preset (the title
// page or the pause menu) and are yours to change after that, so starting a session leaves them alone. Flat play borrows the
// "desktop" preset (a phone: the "phone" preset, with faster physics) and puts your headset fields back when it ends.
// Flat play (a mouse or a phone) also climbs walls; a headset does not.
const FLAT_SWING = { ...SWING, climb: CLIMB, moves: MOVES }, PHONE_SWING = { ...SWING, ...PHONE.physics, climb: CLIMB, moves: MOVES };
function applyComfort(name) {
  const p = COMFORT.presets[name] || COMFORT.presets[COMFORT.defaultPreset];
  P.cfg = name === "phone" ? PHONE_SWING : name === "desktop" ? FLAT_SWING : SWING;
  if (name === "desktop" || name === "phone") {
    if (!headsetComfort) headsetComfort = { vignette: settings.vignette, turn: settings.turn, snap: settings.snap, aim: settings.aim };
    comfort.applyPreset(name);
    if (settings.flatAim) settings.aim = settings.flatAim;
  } else if (headsetComfort) { Object.assign(settings, headsetComfort); headsetComfort = null; }
  P.speedCap = p.speedCap; P.fallCap = p.fallCap;
}

/* ---------------- states ---------------- */
let gameStarted = false, resumable = false, lastMode = null, pendingStart = false, pendingPlace = false, pendingReset = false;
let respawning = false, resumeGrace = 0, headInside = false, compiledXR = false, viewShotBefore = null, audioStarted = false;
const isXR = () => G.mode === "ar" || G.mode === "vr";

// The city missions open on the lookout. Headset placement and the
// optional practice route still use the original start roof.
let onDeck = false;
const DECK_PITCH = -.66;
function beginIntro(mode) {
  onDeck = !!city.perch && mode === "desktop" && !FLAGS.skipintro && !FLAGS.nocut && !FLAGS.gauntlet;
  G.state = "intro";
  introYaw = 0;
  release(P, 0); release(P, 1);
  P.frozen = true;
  P.events.length = 0;
  ropes.setMode("special");
  portal.begin(mode, !save.intro);
  if (onDeck || FLAGS.skipintro || (mode === "desktop" && (D.mobile.enabled || FLAGS.gauntlet))) portal.skip();
  // Keep the original comic opening available for cities without a lookout.
  if (!onDeck && !FLAGS.gauntlet && mode === "desktop" && !save.seen.opening && !FLAGS.nocut && !FLAGS.skipintro) coldOpen();
}
// Portal done: the body starts where the head is, on the start roof. The rig does not move.
function handOff() {
  if (G.state !== "intro" && !(G.state === "paused" && G.pausedFrom === "intro")) return;
  const inp = G.input, S = city.start;
  toWorld(inp);
  const hx = inp.head.pos.x, hz = inp.head.pos.z;
  P.frozen = false;
  const entry = onDeck ? prepareMissionEntry() : null;
  if (onDeck) {
    const p = entry || city.perch;
    teleport(P, p.x, p.y, p.z);
    save.seen.opening = true;
  } else teleport(P, hx, S.y, hz);
  G.bodyLocal.x = inp.head.local.pos.x; G.bodyLocal.z = inp.head.local.pos.z;
  ropes.setMode("all");
  if (G.state === "paused") G.pausedFrom = "play"; else G.state = "play";
  // phone: start facing the gold ring and with the motion aim centred. Only the yaw turns: the view keeps its chase pitch (the aim
  // comes from the view, see flatInput), so the camera never tips up into the roof
  if (G.mode === "desktop" && D.mobile.enabled) {
    G.rigYaw = Math.atan2(-(city.goldRing.x - P.pos.x), -(city.goldRing.z - P.pos.z));
    D.mobile.reset();
  }
  // the turn you looked around with in the opening becomes the rig's, so the view keeps facing where you look
  if (introYaw) { G.rigYaw += introYaw; introYaw = 0; }
  if (onDeck) {
    const pitch = entry ? entry.pitch : DECK_PITCH;
    G.rigYaw = entry ? entry.yaw : city.perch.yaw;
    flatcam.reset(G.rigYaw, pitch, false, !entry);
    D.setPitch(pitch);
    lastPitchIn = inp.pitch = pitch;
    flatDy = 0;
  } else if (flatOn) flatcam.settle();
  if (flatOn) hero.setYaw(G.rigYaw);
  syncRig();
  // the toilet erupted (flat screen): the blast throws the hero out over the lake
  const launched = !!(portal && portal.launch);
  if (launched) { portal.launch = false; launchIntoLake(); if (flatOn) { flatcam.settle(); hero.setYaw(G.rigYaw); } syncRig(); }
  // stepped off the roof in the real room: fade and start on the roof proper
  const tb = city.topBelow(hx, S.y + 0.1, hz, 0.25);
  if (!onDeck && !launched && (!tb || tb.y < S.y - 0.5)) fadeMove(S.x, S.y, S.z);
  const first = !save.intro;
  save.intro = true;
  gameStarted = true;
  // The phone coach teaches the swing. Don't queue a second instruction
  // from training before its mission card has had a chance to appear.
  if (onDeck && D.mobile.enabled && (!save.jobs.sludge || jobs.active)) game.hush(true);
  game.start(first);
  if (!worldVisible && game.root) game.root.visible = false;
  resumable = true;
  saveNow();
  // Mission 1, the Sludge Run, starts at once; a returning save that has not
  // done it gets it too. A save that already won it continues Missions 2–5. The tests (?nocut, ?skipintro) start a job only when they ask.
  if (FLAGS.gauntlet) startGauntlet();
  else if (!FLAGS.nocut && !FLAGS.skipintro) {
    if (lakeDrop) lakeDrop.sludge = true;
    else if (!save.jobs.sludge) startSludge();
    else if (!jobs.active && (save.jobs.route || 0) < STORY_ROUTE.length) routeRetry = 0.8;
  }
}
function retryGauntlet() {
  if (actHud.retry.hidden || G.state !== "play" || jobs.active || !actionOn()) return false;
  if (!startGauntlet()) return false;
  actHud.dismissBanner();
  return true;
}
// The Gauntlet: to its roof, and the first round (?gauntlet, G.test.gauntlet)
function startGauntlet() {
  const a = jobs.arena();
  if (!a || !actionOn()) return false;
  game.cancelTrial();
  if (lakeDrop) endLakeDrop();
  if (driving) exitCar();
  G.rigYaw = Math.atan2(-(a.x - city.start.x), -(a.z - city.start.z));
  fadeMove(a.x, a.y, a.z, true);
  if (flatOn) { flatcam.reset(G.rigYaw); hero.setYaw(G.rigYaw); }
  jobs.start("gauntlet", jobs.offers.find((o) => o.type === "gauntlet") || null, heroFight());
  return true;
}
function coldOpen() {
  save.seen.opening = true;
  saveNow();
  const S = city.start, king = game.targets().find((t) => t.kind === "king") || { x: city.needle.x, y: 230, z: city.needle.z };
  const ctx = { city, king, clog: city.clogs[0], start: S, hero: { x: S.x, y: S.y + 1.6, z: S.z }, district: null };
  const was = G.state;
  G.state = "cutscene";
  cutscenes.play("opening", ctx, () => { if (G.state === "cutscene") G.state = was; });
}
// A comic scene (cutscene.js) in flat play, once per save: the opening after the hand-off, a district's briefing the first
// time you come near its clogs, the King waking, the finale. The game holds still while it plays (G.state "cutscene"); a
// headset plays none and shows the mission as a toast. ?skipintro and ?nocut (the tests) play none.
const STORY_TOAST = {
  mission2: () => "Mission 2: stop the purse snatcher.",
  mission3: () => "Mission 3: catch the person falling.",
  mission4: () => "Mission 4: clear the Sludge Gang off the roof.",
  mission5: () => "Mission 5: get the pizza to the roof.",
  king: () => "The King: rip off his three pipes, then flush him.",
  finale: () => "All clear! Free roam: trials and Loonies.",
};
function story(name, arg, force) {
  if (!force && (FLAGS.nocut || FLAGS.skipintro || !save.seen)) return;
  const seen = save.seen;
  if (!force && (name === "district" ? !arg || seen.districts.includes(arg.id) : seen[name])) return;
  if (name === "district") seen.districts.push(arg.id); else seen[name] = true;
  saveNow();
  if (isXR() || !flatOn || G.state !== "play" || cutscenes.playing) { const t = STORY_TOAST[name]; if (t) ui.toast(t(arg)); return; }
  const king = game.targets().find((t) => t.kind === "king") || { x: city.needle.x, y: 230, z: city.needle.z };
  let clog = arg && arg.clog;
  if (!clog) { let bd = Infinity; for (const t of game.targets()) if (t.kind === "clog" && !t.done) { const d = Math.hypot(t.x - P.pos.x, t.z - P.pos.z); if (d < bd) { bd = d; clog = t; } } }
  if (!clog) clog = city.clogs[0];
  const head = hero.head && Number.isFinite(hero.head.x) ? hero.head : { x: P.pos.x, y: P.pos.y + COMFORT.standingHead, z: P.pos.z };
  const ctx = { city, king, clog, start: city.start, hero: { x: head.x, y: head.y, z: head.z }, district: arg || null };
  G.state = "cutscene";
  ropes.meshes.reticles.visible = false; // the aim marks of play (rope.js shows them again on its next frame)
  cutscenes.play(name, ctx, () => { if (G.state === "cutscene") G.state = "play"; flatcam.restore(); game.resay(); });
}
// The frame of a scene: the scene moves the camera; the city keeps its clock and the hero breathes; the game holds still.
function cutsceneFrame(dt, inp) {
  cutscenes.update(dt);
  if (!cutscenes.playing) { if (G.state === "cutscene") G.state = "play"; return; }
  buildView();
  if (flatOn) hero.update(dt, P, ropes, inp);
  view.update(dt, G.time, camera.position);
  streetFrame(dt, false);
  fx.update(dt, camera.position, camera.quaternion);
  // the music and the city go on under a scene (play() is not running): the ear follows the scene's camera
  audio.setListener(camera.position, camera.quaternion);
  audio.setWind(0, P.pos.y);
  audio.setRope(0, 0); audio.setRope(1, 0);
  audio.update(dt);
}
// The people on the sidewalks: they walk on round the player, and see the hero (in play only). The murmur follows them.
const CAMW = new THREE.Vector3();
const TRAFFIC_DATA = {};
const ACTION_VIEW_OPTIONS = { markers: true, cam: CAMW };
const STREET_HAZARDS = [];
const HERO_SEEN = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: false };
function streetFrame(dt, inPlay) {
  street.limit = isXR() ? STREET.maxXR : STREET.max;
  HERO_SEEN.x = P.pos.x; HERO_SEEN.y = P.pos.y; HERO_SEEN.z = P.pos.z;
  HERO_SEEN.vx = P.vel.x; HERO_SEEN.vy = P.vel.y; HERO_SEEN.vz = P.vel.z; HERO_SEEN.onGround = !!P.onGround;
  const act = actionOn();
  street.update(dt, G.time, P.pos, inPlay ? HERO_SEEN : null, act ? cars.hazards(STREET_HAZARDS) : null);
  if (worldVisible) {
    figures.begin(camera.getWorldPosition(CAMW), G.time);
    streetView.update(dt, G.time, CAMW);
    if (act) {
      const tick = verseMode() === "off" || !flatOn ? null : Math.floor(G.time * VERSE.goons);
      for (const g of combat.goons) if (g.on) figures.add(goonOnThrees(g, tick), "goons", g); // the goon himself carries his fight marks (the flash, the telegraph)
      for (const q of jobs.people) if (q.on) figures.add(q, "jobs");
    }
    figures.end();
  }
  actionView.setVisible(act && worldVisible);
  if (act) {
    ACTION_VIEW_OPTIONS.markers = G.state !== "cutscene";
    actionView.update(dt, G.time, ACTION_VIEW_OPTIONS);
  }
  audio.setCrowd(inPlay ? street.crowd : 0);
}
/* ---------------- the city action: sprint, fights, cars and jobs (flat play) ---------------- */
// The action runs in flat play once the game has started; a headset keeps its swinging game.
let sprinting = false, energy = 1, energyWait = 0, driving = false, fightHints = 0, sludgeRetry = -1, routeRetry = -1;
// a won job hangs on a big word before the next mission card (winHold seconds, winCard on the pill, winStory after)
let winHold = 0, winCard = null, winStory = null, lastWin = null;
let missHold = 0, missCard = null, missJob = null, lastMiss = null;
// A test can run the story route under ?nocut. Real play runs it only after Mission 1, and the tests leave it off.
let routeForce = false;
// Ten flushes break the clog run, so the pump never runs three times in a row. The queue waits out a story mission.
const CLOG_BEAT = {
  2: { type: "catch", mission: "OVER THE EDGE", near: [36, 130] },
  3: { type: "gust", mission: "THROUGH THE GUST", near: [18, 70] },
  4: { type: "balloon", mission: "UP FOR AIR", near: [18, 80] },
  5: { type: "thief", mission: "PURSE RUN", near: [18, 55] },
  6: { type: "pizza", mission: "HOT PIE", near: [18, 80] },
  7: { type: "mugging", mission: "THE ALLEY", near: [18, 80] },
  8: { type: "washer", mission: "GET HIM DOWN", near: [24, 140] },
  9: { type: "getaway", mission: "STOP THAT CAR", near: [20, 120] },
  10: { type: "brawl", mission: "ROOF CREW", near: [24, 140] },
  11: { type: "lid", mission: "HOLD IT DOWN", near: [16, 80] },
};
const clogQueue = [];
function noteClogBeat(n) {
  const b = CLOG_BEAT[n];
  if (!b || clogQueue.some((q) => q.type === b.type)) return;
  clogQueue.push(b);
}
function startClogBeat() {
  if (!clogQueue.length || jobs.active || routeOpen() || winHold > 0 || missHold > 0 || G.state !== "play") return;
  const b = clogQueue[0], h = heroFight();
  const o = jobs.prepare(b.type, h, b.near) || jobs.prepare(b.type, h, [16, 900]);
  if (!o) return;
  clogQueue.shift();
  jobs.start(b.type, o, h, { mission: b.mission });
}
// The fall into the lake after the toilet erupts (flat screen): { t, sludge } while it lasts. The splash fishes the hero out on the
// start roof (respawn from lastSafe), and Mission 1 starts then, or when he lands somewhere else, or after 12 s.
let lakeDrop = null;
const LAKE_DROP = { y: 60, z: WORLD.shoreZ - 20, vy: 5, vz: 12, max: 12 };
function launchIntoLake() {
  const S = city.start;
  teleport(P, S.x, LAKE_DROP.y, LAKE_DROP.z);
  P.vel.x = 0; P.vel.y = LAKE_DROP.vy; P.vel.z = LAKE_DROP.vz;
  P.lastSafe.x = S.x; P.lastSafe.y = S.y; P.lastSafe.z = S.z;
  G.rigYaw = Math.PI; // facing the lake (+z)
  lakeDrop = { t: 0, sludge: false };
  wordAhead("WHOOOA!", P.pos, 3, 1, 1.2);
}
function endLakeDrop() {
  if (!lakeDrop) return;
  if (lakeDrop.sludge) {
    if (!save.jobs.sludge) sludgeRetry = 1.2;
    else if ((save.jobs.route || 0) < STORY_ROUTE.length) routeRetry = 1.2;
  }
  lakeDrop = null;
}
const HERO_FACE = { x: 0, z: -1 }, HERO_FIGHT = { x: 0, y: 0, z: 0, yaw: 0, onGround: false, safe: false, hidden: false, perch: false };
const ropeWant = new Map(), combatTargets = [], jobTargets = [];
const ropeIds = new Set(), GOON_ROPE = new Map(), firePerch = [false, false];
function actionOn() { return flatOn && !isXR() && gameStarted && G.mode === "desktop"; }
// Shift on the ground with no rope out and a direction held: sprint while the energy lasts; the gauge fills again after a pause
function sprintFrame(dt, inp, moving) {
  const rope = P.ropes[0].state !== "idle" || P.ropes[1].state !== "idle";
  const want = actionOn() && G.state === "play" && !!inp.sprintHeld && P.onGround && !rope && !P.wall && moving > 0.3;
  if (want && energy > (sprinting ? 1e-3 : MOVES.minEnergy)) { sprinting = true; energy = Math.max(0, energy - MOVES.drain * dt); energyWait = MOVES.wait; if (energy <= 1e-3) { energy = 0; sprinting = false; } }
  else { sprinting = false; if ((energyWait -= dt) <= 0) energy = Math.min(1, energy + MOVES.fill * dt); }
}
function heroFight() {
  const H = HERO_FIGHT;
  H.x = P.pos.x; H.y = P.pos.y; H.z = P.pos.z; H.yaw = hero.yaw || 0; H.onGround = !!P.onGround;
  H.safe = driving || P.roll > 0 || G.state !== "play" || respawning; H.hidden = driving || respawning;
  H.perch = !!(P.onGround || P.wall) && P.ropes[0].state !== "attached" && P.ropes[1].state !== "attached";
  H.vx = P.vel.x; H.vy = P.vel.y; H.vz = P.vel.z; H.busy = driving || respawning || G.state !== "play"; H.driving = driving && G.state === "play";
  return H;
}
// A strike, a knockout and the next zip can arrive on the same frame.
// Give the impact priority and keep the opponent visible on small screens.
let nextFightWord = 0;
function fightWord(name, p, scale) {
  if (!G.input.easySwing) return fx.word(name, p, { scale });
  if (G.time < nextFightWord) return;
  const size = screenWide(p, Math.min(.24, .18 / camera.aspect));
  if (fx.word(name, p, { size, life:.38 })) nextFightWord = G.time + .31;
}
// a swing press with a goon in reach: the hero punches (or kicks) him
function tryAttack() {
  if (driving) return false;
  const a = combat.attack(heroFight());
  if (!a) {
    // A second tap during strike recovery is still a punch input. Don't
    // pull the player out of the fight by turning it into a roof cast.
    if (G.input.easySwing && G.input.phonePad >= 0 && (zip || (combat.cool > 0 && combat.inReach(heroFight())))) return true;
    return tryZip();
  }
  hero.ghost(); // a multiple of the wind-up, then the strike at full reach (the pose the hit-stop holds)
  hero.attack(a.kind, a.side, true);
  audio.sfx(a.kind === "kick" ? "kick" : "punch", { pos: a.goon });
  // the word grows with the combo
  fightWord("BONK", FXP.set(a.goon.x, a.goon.y + 2.1, a.goon.z), (a.kind === "kick" ? 1.5 : 1.1) * (1 + Math.min(combat.hits, 10) * .05));
  haptic(1, 0.5, 30);
  catchFeedback(1, "yank");
  if (a.kind === "kick") impact(VERSE_HIT.kick); else impact(VERSE_HIT.punch);
  return true;
}
// The zip strike: a press while the combo runs, with no goon in reach, sends the hero at the next goon in front of the view.
let zip = null; // { id, t }
function tryZip() {
  if (zip || P.wall || G.state !== "play") return false;
  const hf = heroFight();
  let g = combat.zipTarget(hf, flatOn ? flatcam.yaw : hf.yaw);
  // On the pad the same thumb aims and strikes. Finish a close combo
  // across the street even when the camera is coming out of a dive.
  if (!g && G.input.easySwing && G.input.phonePad >= 0 && !flatcam.firstPerson &&
      combat.hits && combat.hitsT < FIGHT.zip.chain && !combat.inReach(hf)) {
    let best = 7;
    for (const q of combat.goons) {
      if (!combat.alive(q) || !q.aggro || Math.abs(q.y-hf.y) > FIGHT.zip.up) continue;
      const dx = q.x-hf.x, dy = q.y-hf.y, dz = q.z-hf.z, d = Math.hypot(dx,dy,dz);
      if (d >= best || city.raycast(hf.x,hf.y+1,hf.z,dx,dy,dz,d-.25,LINE)) continue;
      best = d;
      g = q;
    }
  }
  if (!g) return false;
  zip = { id: g.id, t: 0 };
  for (let i = 0; i < 2; i++) if (P.ropes[i].state !== "idle") release(P, i);
  hero.setYaw(Math.atan2(-(g.x - P.pos.x), -(g.z - P.pos.z)));
  hero.flip(0.3);
  audio.sfx("release", { vol: 0.9 });
  fightWord("THWIP", FXP.set(P.pos.x, P.pos.y + 1.8, P.pos.z), 1.1);
  motion.release();
  pushRing({ type: "zip", id: g.id });
  return true;
}
// before the physics: fly the zip at the goon's chest; in reach, the flying kick lands and the hero bounces off him
function zipFrame(dt) {
  if (!zip) return;
  const g = combat.goons.find((q) => q.id === zip.id), Z = FIGHT.zip;
  zip.t += dt;
  const intercept = zip.intercept;
  if (!g || !combat.alive(g) || zip.t > (intercept ? 3.6 : Z.time) || driving || G.state !== "play") { zip = null; return; }
  const dx = g.x - P.pos.x, dy = g.y + 0.9 - (P.pos.y + 0.9), dz = g.z - P.pos.z, d = Math.hypot(dx, dy, dz) || 1;
  if (d < FIGHT.reach * 0.75) {
    const hf = heroFight();
    if (combat.zipHit(g.id, hf)) {
      hero.ghost();
      hero.attack("kick", 1, true);
      audio.sfx("kick", { pos: g });
      fightWord("BONK", FXP.set(g.x, g.y + 2.1, g.z), 1.7);
      haptic(0, 0.8, 60); haptic(1, 0.8, 60);
      impact(VERSE_HIT.zip);
    }
    const hl = Math.hypot(dx, dz) || 1;
    P.vel.x = (-dx / hl) * Z.back; P.vel.z = (-dz / hl) * Z.back; P.vel.y = Z.bounce;
    P.onGround = false; P.ground = null;
    zip = null;
    return;
  }
  // A chase line brings the rider to the runner on the street. Steering,
  // jumping, gliding or a fresh cast breaks out of this longer zip.
  if (intercept && (G.input.jumpDown || G.input.jumpHeld || Math.hypot(G.input.move.x,G.input.move.y) > .3 ||
      P.wall || P.ropes.some(r => r.state !== "idle"))) { zip = null; return; }
  const speed = intercept ? 42 : Z.speed;
  P.vel.x = (dx / d) * speed; P.vel.y = (dy / d) * speed; P.vel.z = (dz / d) * speed;
  P.onGround = false; P.ground = null;
  if ((zip.ghostT = (zip.ghostT || 0) - dt) <= 0) { zip.ghostT = 0.07; hero.ghost(); } // multiples along the flight
}
// a rope caught a goon (he is yanked off his feet), a falling person or the balloon (caught)
function ropeCatch(i, r) {
  const tag = r.target.tag, id = String(r.target.id);
  if (tag === "goon") {
    const hf = heroFight();
    hf.perch = firePerch[i];
    const runner = chaseRunner();
    if (flatOn && runner && +id.slice(5) === runner.id && hf.y > runner.y + 5 && !P.wall) {
      zip = { id:runner.id, t:0, intercept:true, side:i, target:GOON_ROPE.get(runner.id) };
      release(P,i);
      if (G.input.easySwing) D.mobile.released(i);
      audio.sfx("yank",{ pos:r.anchor });
      motion.release();
      pushRing({ type:"intercept", id:runner.id });
      return;
    }
    const how = combat.pull(+id.slice(5), hf);
    if (how === "takedown") { audio.sfx("yank", { pos: r.anchor, vol: 0.5 }); fx.word("THWIP", r.anchor, { scale: 1.3 }); haptic(i, 0.5, 40); }
    else if (how) { audio.sfx("yank", { pos: r.anchor }); fx.word("YANK", r.anchor, { scale: 1.3 }); impact(VERSE_HIT.pull); }
  } else if (jobs.ropeCaught(tag)) {
    audio.sfx(tag === "getaway" ? "bump" : "stick", { pos: r.anchor });
    fx.word(tag === "getaway" ? "THUCK" : tag === "leak" ? "SPLORT" : "THWIP", r.anchor, { scale: 1.3 });
  }
  release(P, i);
}
// The rope targets: the fighting goons near the hero and a job's falling person or balloon. They are added and taken away as
// they come and go; a goon's target point is his chest.
function syncRopeTargets() {
  const want = ropeWant;
  want.clear();
  if (actionOn() && G.state === "play" && !driving) {
    combat.targets(heroFight(), 40, combatTargets);
    // Give only the active runner the full range of an aimed line.
    const runner = chaseRunner();
    if (runner && !combatTargets.includes(runner) && Math.hypot(runner.x - P.pos.x, runner.z - P.pos.z) <= TARGET.special.tapRange) combatTargets.push(runner);
    for (const g of combatTargets) {
      let t = GOON_ROPE.get(g.id);
      if (!t) { t = { id: "goon:" + g.id, tag: "goon", pos: { x: 0, y: 0, z: 0 }, radius: 1.3 }; GOON_ROPE.set(g.id, t); }
      t.pos.x = g.x; t.pos.y = g.y + 1.1; t.pos.z = g.z;
      want.set(t.id, t);
    }
    for (const t of jobs.ropeTargets(P.pos, jobTargets)) want.set(t.id, t);
  }
  for (const id of ropeIds) if (!want.has(id)) { ropes.removeTarget(id); ropeIds.delete(id); if (id.startsWith("goon:")) GOON_ROPE.delete(+id.slice(5)); }
  for (const [id, t] of want) if (!ropeIds.has(id)) { ropes.addTarget(t); ropeIds.add(id); }
}
function chaseRunner() {
  const d = jobs.active && jobs.active.data;
  return d && !d.crew && d.runner && combat.alive(d.runner) ? d.runner : null;
}
// One eligibility check for the shot and the goal badge. In chase view an
// overhead pass is a valid shot even when the camera is still catching up.
function runnerCatch() {
  if (!actionOn() || G.state !== "play" || driving) return null;
  const g = chaseRunner(), t = g && GOON_ROPE.get(g.id);
  if (!t) return null;
  const h = G.input.head.pos, dx = t.pos.x - h.x, dy = t.pos.y - h.y, dz = t.pos.z - h.z;
  const d = Math.hypot(dx, dy, dz);
  if (d < 1 || d > TARGET.special.tapRange) return null;
  camera.getWorldDirection(GOAL_LOOK);
  const under = !flatcam.firstPerson && -dy > Math.hypot(dx, dz);
  if (!under && dx * GOAL_LOOK.x + dy * GOAL_LOOK.y + dz * GOAL_LOOK.z <= 0) return null;
  return city.raycast(h.x, h.y, h.z, dx, dy, dz, d - 0.6, LINE) ? null : t;
}
function enterCar(c) {
  release(P, 0); release(P, 1);
  cars.enter(c);
  driving = true; sprinting = false;
  hero.setHidden(true);
  P.vel.x = P.vel.y = P.vel.z = 0;
  audio.sfx("door", { pos: c }); audio.sfx("engine", { pos: c });
  ui.say(G.input.easySwing ? "GAS and BRAKE to drive, the arrows to steer. OUT to get out." : G.input.kind === "pad" ? "Stick to drive and steer, A for the handbrake. B to get out." : "W and S to drive, A and D to steer, Space for the handbrake. R to get out.", 4);
}
// Car theft: the street car in reach of the hero (on the ground, or just above it, off the walls), from the traffic shader's lanes
function canSteal() { return !P.wall && (P.onGround || P.pos.y < CAR.stealUp); }
function trafficNear() { return canSteal() ? nearTraffic(view.traffic && view.traffic(TRAFFIC_DATA), P.pos.x, P.pos.z, G.time) : null; }
// the closest car in reach: { car } a parked one (or a stolen one left), { traffic } a street car, or null
function carInReach() {
  const c = P.onGround && !P.wall ? cars.near(P.pos.x, P.pos.y, P.pos.z) : null, t = trafficNear();
  if (c && (!t || Math.hypot(c.x - P.pos.x, c.z - P.pos.z) - CAR.half.w <= t.dist)) return { car: c };
  return t ? { traffic: t } : null;
}
// The street car stops and becomes the hero's car; its instance leaves the traffic; the driver jumps out and runs off shouting.
let shoutT = -1;
const SHOUT = { x: 0, y: 0, z: 0 };
function stealCar(t) {
  const c = cars.steal(t, P.pos);
  if (!c) return false;
  view.hideTraffic(t.i, true); // a reused slot's old traffic car comes back with the release event in actionFrame
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw); // the driver's door is on the car's left
  const dx = c.x + fz * 1.4, dz = c.z - fx * 1.4;
  const d = street.bail(dx, dz, P.pos.x, P.pos.z, Math.abs(fx) > Math.abs(fz) ? "x" : "z");
  enterCar(c);
  SHOUT.x = d ? d.x : dx; SHOUT.y = 0; SHOUT.z = d ? d.z : dz; SHOUT.who = d;
  audio.sfx("gasp", { pos: SHOUT });
  shoutT = 2.4;
  return true;
}
// the driver's shout: a speech bubble over the driver, "HEY!" and then "MY CAR!", for 2.4 s (actionhud.js draws it)
const SHOUT_V = new THREE.Vector3(), SHOUT_OUT = { text: "", x: 0, y: 0 };
function shoutFrame(dt) {
  if (shoutT <= 0) return null;
  shoutT -= dt;
  const p = SHOUT.who;
  if (p && p.on) { SHOUT.x = p.x; SHOUT.z = p.z; }
  SHOUT_V.set(SHOUT.x, (p ? p.y : 0) + 2.2, SHOUT.z).project(camera);
  if (shoutT <= 0 || SHOUT_V.z > 1 || Math.abs(SHOUT_V.x) > 1.1 || Math.abs(SHOUT_V.y) > 1.1) return null;
  SHOUT_OUT.text = shoutT > 1.3 ? "HEY!" : "MY CAR!";
  SHOUT_OUT.x = (SHOUT_V.x * 0.5 + 0.5) * innerWidth; SHOUT_OUT.y = (0.5 - SHOUT_V.y * 0.5) * innerHeight;
  return SHOUT_OUT;
}
function exitCar() {
  const o = cars.exit();
  driving = false;
  hero.setHidden(false);
  if (!o) return;
  teleport(P, o.x, o.y, o.z);
  P.vel.x = o.vx; P.vel.z = o.vz;
  placeRig(G.rigYaw, o.x, o.y, o.z);
  audio.sfx("door", { pos: o });
}
const DRIVE_IN = { throttle: 0, steer: 0, handbrake: false }, TRAFFIC_IN = { T: null, t: 0 };
let carWant = 0; // a car press with no car in reach waits this long (s) for one to come
// the car key, or a press still waiting: get into a parked car or steal a street car
function tryCar() {
  const r = carInReach();
  if (!r) return false;
  if (r.traffic) return stealCar(r.traffic); // ropes out too: enterCar lets them go
  if (P.ropes[0].state !== "idle" || P.ropes[1].state !== "idle") return false;
  enterCar(r.car);
  return true;
}
// 11b. After the physics and its events: the cars, the fights, the jobs, the rope targets and the screen bits
function actionFrame(dt, inp) {
  if (!actionOn()) return;
  const tc = actHud.takeCar();
  if (inp.carDown || tc) {
    if (driving) { exitCar(); carWant = 0; }
    else carWant = tryCar() ? 0 : CAR.stealBuffer;
  } else if (carWant > 0) {
    carWant = driving || G.state !== "play" ? 0 : Math.max(0, carWant - dt);
    if (carWant > 0 && tryCar()) carWant = 0;
  }
  if (driving) {
    // W/S or the stick (a phone's left thumb) drive: up is gas, down brakes, sideways steers
    DRIVE_IN.throttle = inp.move.y || 0;
    DRIVE_IN.steer = -(inp.move.x || 0);
    DRIVE_IN.handbrake = !!inp.jumpHeld;
  }
  TRAFFIC_IN.T = view.traffic ? view.traffic(TRAFFIC_DATA) : null; TRAFFIC_IN.t = G.time;
  cars.update(dt, P.pos, driving ? DRIVE_IN : null, TRAFFIC_IN);
  const car = cars.driving;
  if (driving && car) {
    // the body rides in the car: the camera, the people and the gang all see the car's place
    P.pos.x = car.x; P.pos.y = car.y; P.pos.z = car.z; P.vel.x = car.vx; P.vel.y = 0; P.vel.z = car.vz;
    P.onGround = true; P.lastSafe.x = car.x; P.lastSafe.y = 0; P.lastSafe.z = car.z;
    hero.setYaw(car.yaw);
    syncRig();
    if (combat.carHit(car.x, car.z, car.vx, car.vz)) { audio.sfx("bump", { vol: 1.2 }); fx.word("BONK", FXP.set(car.x, 2.5, car.z), { scale: 1.5 }); impact(VERSE_HIT.car); }
  } else if (driving) { driving = false; hero.setHidden(false); }
  for (const e of cars.events) {
    if (e.type === "bump") { audio.sfx("bump", { vol: Math.min(1.5, e.speed / 8) }); haptic(0, 0.6, 60); }
    else if (e.type === "release") view.hideTraffic(e.traffic, false); // a stolen car is gone: its traffic car drives again
    else if (e.type === "struck") view.hideTraffic(e.traffic, true); // the driven car hit a street car: it is a real car now
  }
  cars.events.length = 0;
  // the gang guards the clogs once Mission 1 is done
  if (save.jobs.sludge) guardClogs();
  const hf = heroFight();
  // Looking around, reading the card or dismissing a lesson costs no time.
  const A = jobs.active;
  if (A && (A.ready || A.data.hold) && (driving || inp.jumpDown || Math.hypot(inp.move.x, inp.move.y) > 0.12 ||
      inp.hands.some((hand) => hand.triggerDown || hand.swingDown) || P.ropes.some((r) => r.state !== "idle"))) {
    A.ready = false;
    if (A.data.hold) jobs.holdChase(false);
  }
  const waiting = A && (A.ready || A.data.hold);
  if (!waiting) combat.update(dt, hf);
  syncStory();
  const routing = routeOpen(), trial = !!game.progress.trial;
  jobs.offersOn = jobs.crimesOn = !!save.jobs.sludge && !routing && !trial;
  if (!trial && !routing && winHold <= 0 && missHold <= 0) startClogBeat();
  jobs.update(waiting ? 0 : dt, G.time, hf);
  throwFrame(dt);
  audio.fight(combat.fighting > 0 && G.state === "play");
  hero.setCarry(jobs.carrying());
  for (const e of combat.events) combatEvent(e);
  combat.events.length = 0;
  for (const e of jobs.events) jobEvent(e);
  jobs.events.length = 0;
  const card = jobs.card || routeCard();
  game.setJob(card, !!(card || jobs.active || routing || sludgeRetry > 0 || lakeDrop?.sludge));
  game.hush(jobs.active?.type === "gauntlet" || !actHud.retry.hidden || (inp.easySwing && (card || routing || sludgeRetry > 0)));
  syncRopeTargets();
  if (lakeDrop && ((lakeDrop.t += dt) > LAKE_DROP.max || (lakeDrop.t > 0.5 && P.onGround && !respawning))) endLakeDrop();
  if (!trial && sludgeRetry > 0 && (sludgeRetry -= dt) <= 0) { sludgeRetry = -1; startSludge(); }
  // the win hangs in play. The next mission, and its card, wait until that moment is over.
  // a miss holds its lesson the same way, and the retry waits until that card has been up.
  if (winHold > 0) {
    winHold -= dt;
    if (winHold <= 0) {
      winHold = 0; winCard = null;
      if (winStory) { const name = winStory; winStory = null; story(name); }
      if (routeOpen() && !jobs.active && routeRetry < 0) routeRetry = 0.35;
    }
  } else if (missHold > 0) {
    missHold -= dt;
    if (missHold <= 0) {
      missHold = 0; missCard = null;
      const job = missJob; missJob = null;
      if (job === "sludge" && !save.jobs.sludge) sludgeRetry = 0.4;
      else if (routeOpen() && !jobs.active && jobs.storyNext() && jobs.storyNext().type === job && routeRetry < 0) routeRetry = 0.4;
    }
  } else {
    if (routing && !jobs.active && routeRetry < 0) routeRetry = 0.8;
    if (!trial && routeRetry > 0 && (routeRetry -= dt) <= 0) startStoryStep();
  }
  hudFrame(dt, inp);
}
// two goons on each clogged roof near the hero, once (they come back after a reload)
const guarded = new Set();
function guardClogs() {
  for (const t of city.clogs) {
    if (save.clogs.includes(t.id) || guarded.has(t.id)) continue;
    if (Math.hypot(t.x - P.pos.x, t.z - P.pos.z) > 140) continue;
    guarded.add(t.id);
    for (let k = 0; k < 2; k++) combat.spawn(t.x + (k ? 4 : -4), t.y, t.z + (k ? -3 : 3), "clog:" + t.id);
  }
}
function combatEvent(e) {
  switch (e.type) {
    case "hurt": {
      const dx = P.pos.x - e.fromX, dz = P.pos.z - e.fromZ, d = Math.hypot(dx, dz) || 1;
      hero.hit(dx / d, dz / d);
      if (P.onGround) { P.vel.x += (dx / d) * 4; P.vel.z += (dz / d) * 4; }
      actHud.flash(); audio.sfx("hurt"); haptic(0, 0.9, 80); haptic(1, 0.9, 80);
      impact(e.heavy ? VERSE_HIT.heavy : VERSE_HIT.hurt);
      if (e.heavy) fx.word("THUCK", FXP.set(P.pos.x, P.pos.y + 2, P.pos.z), { scale: 1.5, tint: [0.91, 0.16, 0.12] });
      if (G.input.easySwing) D.mobile.buzz?.([60, 40, 60]);
      break;
    }
    case "knockout":
      if (jobs.active?.type !== "gauntlet") ui.toast("Knocked out! You wake up on a safe roof.");
      jobs.knockedOut();
      respawn();
      combat.heal();
      for (const g of combat.goons) g.aggro = false;
      break;
    case "ko": if (!e.quiet) { audio.sfx("goonDown", { pos: e }); fightWord("SPLORT", FXP.set(e.x, e.y + 1.6, e.z), 1.2); } break;
    case "dodge": fx.word("WHOOSH", FXP.set(e.x, e.y + 2, e.z), { scale: e.perfect ? 1.4 : 1 }); audio.sfx("release", { vol: 0.7 }); break;
    case "finisher": fx.word("KASPLASH", FXP.set(e.x, e.y + 2.4, e.z), { scale: 2, size: flatOn && !isXR() ? screenWide(FXP, 1 / 3) : 0 }); audio.sfx("kick", { vol: 1.5 }); haptic(0, 1, 120); haptic(1, 1, 120); impact(VERSE_HIT.finisher); break;
    case "slam": impact(VERSE_HIT.slam); break;
    // a brute: a punch only dents him (a grey THUCK); his charge starts with a stamp and a WHOOSH
    case "hit": if (e.armor) fx.word("THUCK", FXP.set(e.x, e.y + 2.6, e.z), { scale: 1.2, tint: [0.62, 0.6, 0.66] }); break;
    case "charge": fx.word("WHOOSH", FXP.set(e.x, e.y + 2.4, e.z), { scale: 1.6, tint: [0.91, 0.16, 0.12] }); audio.sfx("bump", { pos: e, vol: 1.1 }); if (G.mode === "desktop") flatcam.shake(0.25); break;
    case "windup": if (fightHints < 1 && !G.input.easySwing) { fightHints++; ui.say("A goon! Get close and press " + (G.input.kind === "pad" ? "RT" : "the left mouse button") + " to punch. When he winds up, press " + (G.input.kind === "pad" ? "A" : "Space") + " to dodge.", 4); } break;
  }
}
// A won job, in this game's own words. The sheet has no new title, so a flush and a kasplash carry the moment.
function winWord(job) { return job === "sludge" ? "FLUSH" : "KASPLASH"; }
// A won job gets a sting that fits it. The ring-trial fanfare stays on a finished trial.
const WIN_CUE = {
  sludge: "winWet", tanker: "winWet",
  brawl: "winFight", mugging: "winFight",
  thief: "winDash", pizza: "winDash", getaway: "winDash", taxi: "winDash",
  catch: "winLift", washer: "winLift", balloon: "winLift", gust: "winLift", kite: "winLift", line: "winLift", wheel: "winDash",
  lid: "winWet",
};
function winCue(job) { return WIN_CUE[job] || "winLift"; }
const WIN_HIT = { t: 0 };
// In front of the camera, short of the first wall, so the word sits in the view and not inside a block.
function winSpot(out) {
  camera.getWorldDirection(FXD);
  if (FXD.lengthSq() < 1e-8) FXD.set(0, 0, -1); else FXD.normalize();
  // in the gap between the camera and the hero, so the word is a title and the city does not cover it
  let dist = 2.8;
  const hit = city.raycast(camera.position.x, camera.position.y, camera.position.z, FXD.x, FXD.y, FXD.z, 8, WIN_HIT);
  if (hit && WIN_HIT.t < dist + 0.3) dist = Math.max(1.45, WIN_HIT.t * 0.5);
  return out.copy(camera.position).addScaledVector(FXD, dist);
}
// A roof fight, a getaway, a tanker, and the bomb hop higher and hang longer than a chase, a rescue, or a delivery.
const WIN_BIG = { sludge: 1, brawl: 1, getaway: 1, tanker: 1 };
// The payoff: a comic word wider than a finisher, a cheer, a short slow moment, and a hop off the street. The next card waits.
function winLaunch(job) {
  if (REDUCED || driving || !flatOn || isXR() || !P) return 0;
  const B = WIN_BIG[job] ? MOVES.winBig : MOVES.win, v = P.vel, hs = Math.hypot(v.x, v.z);
  if (hs > 0.5) { v.x += (v.x / hs) * B.forward; v.z += (v.z / hs) * B.forward; }
  else { v.x += -Math.sin(G.rigYaw) * B.forward; v.z += -Math.cos(G.rigYaw) * B.forward; }
  v.y = Math.max(v.y, 0) + B.up;
  // the ground step zeroes an upward speed while the feet are down, so the hop has to leave the street now
  P.onGround = false;
  P.ground = null;
  fovKick = Math.max(fovKick, B.kick);
  return B.up;
}
function winPayoff(e) {
  const word = winWord(e.job);
  const at = winSpot(FXP);
  const wide = flatOn && !isXR();
  const shown = !!fx.word(word, at, { scale: 2.4, size: wide ? screenWide(at, 0.62) : 0, life: 3.2 });
  const big = !!WIN_BIG[e.job];
  audio.sfx(winCue(e.job));
  audio.sfx("cheer", { vol: 1.1 });
  haptic(0, 1, 160); haptic(1, 1, 160);
  if (!REDUCED) { impact({ stop: 0.14, shake: 0.55, frame: true }); slowT = Math.max(slowT, big ? 0.9 : 0.55); }
  const up = winLaunch(e.job);
  lastWin = { job: e.job, word, shown, up, big };
  winCard = { title: "GOT IT", detail: (JOB_NAMES[e.job] || "Job") + " done. +" + (e.reward || 0) + " Loonies", short: "GOT IT", n: 0, of: 0, tag: "win", goal: null };
  winHold = big ? 1.9 : 1.35;
  winStory = null;
}
// A miss is a lesson, not a cheer. The card names the miss and one thing to do, and the retry waits it out.
function missPayoff(e) {
  const lesson = MISS[e.why] || { title: "MISSED", detail: "Try that one again.", short: "AGAIN" };
  lastMiss = { job: e.job, why: e.why, title: lesson.title };
  missCard = { title: lesson.title, detail: lesson.detail, short: lesson.short, n: 0, of: 0, tag: "miss", goal: null };
  missHold = 1.7;
  missJob = e.job;
  audio.sfx("miss");
}
const FAIL_LINES = {
  drain: "The Market drain blew! Sludge everywhere. Try again!",
  time: "Out of time!", dumpster: "Ouch! A dumpster broke the fall. They are fine, but you missed.",
  drainpipe: "The washer slid down a drainpipe. Safe, but shaken.", cold: "Cold pizza. No tip.", gone: "The balloon is gone. The kid will get over it.",
  knockout: "You were knocked out. The job is lost.", left: "You left the job behind.",
  walked: "The fare got bored and walked off.", late: "Too slow! The fare jumped out at a red light.", away: "They got away. Next time!",
  flood: "The tanker burst! Sludge everywhere. Next time!",
  popped: "The lid popped. Stand on it until it seats.",
  blown: "The gust blew past. Swing through it three times.",
  rolled: "The wheel rolled off. Get on the ground in front of it.",
  risen: "The kite rose away. Stay above it.",
  snapped: "The line went by. Swing onto it.",
};
function jobEvent(e) {
  switch (e.type) {
    case "start":
      beginPlaythrough();
      if (!actHud.retry.hidden) actHud.dismissBanner();
      ui.toast(e.line); audio.sfx(e.mission ? "beat" : "trialStart"); break;
    case "say": ui.say(e.line, 2.5); break;
    // a crime near the hero: the hero's shout, and a marker (actionview draws the offer)
    case "crime": ui.say(e.line, 3); ui.toast("Crime: " + JOB_NAMES[e.job] + ". Swing over there!"); audio.sfx("trialStart"); break;
    case "crimeover": ui.toast("Too late: the " + JOB_NAMES[e.job] + " is over."); break;
    case "leak": fx.word("GLUG", FXP.set(e.x, e.y + 1, e.z), { scale: 1.1 }); break;
    case "seal": fx.word("SPLORT", FXP.set(e.x, e.y + 0.6, e.z), { scale: 1.3 }); audio.sfx("pump"); if (e.n >= e.of) ui.toast("Leak sealed!"); break;
    case "caught": audio.sfx("unlock"); haptic(1, 0.6, 50); break;
    // the Gauntlet: a banner for each round, and a stamp when it is cleared
    case "round":
      actHud.banner("ROUND " + e.n, e.brutes ? (e.brutes > 1 ? e.brutes + " BRUTES" : "A BRUTE") + " + " + e.goons + " GOONS" : e.goons + " GOONS");
      audio.sfx("trialStart"); fx.word("KASPLASH", FXP.set(e.x, e.y + 3.5, e.z), { scale: 1.6 });
      break;
    case "roundClear":
      actHud.banner("CLEARED!", "ROUND " + e.n + " · " + e.reward + " LOONIES SO FAR", true);
      audio.sfx("unlock"); haptic(0, 0.6, 60); haptic(1, 0.6, 60);
      break;
    case "gust":
      fx.word("WHOOSH", FXP.set(e.x, e.y + 1.2, e.z), { scale: 1.4 });
      audio.sfx("release");
      if (P && !driving) { P.vel.y = Math.max(P.vel.y, 0) + JOB.gust.lift; P.onGround = false; }
      break;
    case "wheel": {
      fx.word("BONK", FXP.set(e.x, e.y + 1, e.z), { scale: 1.5 });
      audio.sfx("yank");
      if (P && !driving) {
        const len = Math.hypot(e.vx || 0, e.vz || 0) || 1;
        P.vel.x += ((e.vx || 0) / len) * 4;
        P.vel.z += ((e.vz || 0) / len) * 4;
        P.vel.y = Math.max(P.vel.y, 0) + JOB.wheel.bump;
        P.onGround = false;
      }
      break;
    }
    case "kite":
      fx.word(e.tug ? "UP" : "GOT IT", FXP.set(e.x, e.y + 1.2, e.z), { scale: e.tug ? 1.3 : 1.6 });
      audio.sfx("release");
      if (P && !driving) { P.vel.y = Math.max(P.vel.y, 0) + (e.tug ? JOB.kite.tug : JOB.kite.lift); P.onGround = false; }
      break;
    case "line":
      if (e.ride) {
        if (P && !driving) {
          P.pos.x = e.x; P.pos.y = e.y; P.pos.z = e.z;
          P.vel.x = e.vx; P.vel.y = 0; P.vel.z = e.vz;
          P.onGround = false;
        }
        break;
      }
      fx.word(e.hop ? "ZIP" : "CATCH", FXP.set(e.x, e.y + 1.2, e.z), { scale: e.hop ? 1.6 : 1.3 });
      audio.sfx("release");
      if (e.hop && P && !driving) {
        P.vel.x = e.vx; P.vel.z = e.vz;
        P.vel.y = Math.max(P.vel.y, 0) + JOB.line.hop;
        P.onGround = false;
      }
      break;
    case "done": {
      if (e.job === "gauntlet") { gauntletOver(e); break; }
      game.reward(e.reward);
      winPayoff(e);
      if (e.job === "sludge") {
        save.jobs.sludge = true;
        if (!Number.isInteger(save.jobs.route)) save.jobs.route = 0;
        syncStory();
        ui.toast("Bomb defused! +" + e.reward + " Loonies");
        if (routeOpen()) winStory = STORY_ROUTE[0].scene;
      } else {
        syncStory();
        const adv = routeOpen() ? jobs.storyAdvance(e.job) : null;
        if (adv && adv.ok) {
          save.jobs.route = jobs.story.route;
          ui.toast(JOB_NAMES[e.job] + " done! +" + e.reward + " Loonies" + (adv.next ? "" : ". The districts are still clogged. Flush them to wake the King."));
          if (adv.next) winStory = adv.next.scene;
        } else ui.toast(JOB_NAMES[e.job] + " done! +" + e.reward + " Loonies");
      }
      save.jobs.done[e.job] = (save.jobs.done[e.job] || 0) + 1;
      saveNow();
      break;
    }
    case "failed":
      if (e.job === "gauntlet") { gauntletOver(e); break; }
      ui.toast(FAIL_LINES[e.why] || "Job failed.");
      missPayoff(e);
      break;
  }
}
// the Gauntlet is over (a knock-out, or the hero left it): the pay, and the best round on this device
function gauntletOver(e) {
  const n = e.rounds || 0, best = save.best.gauntlet || 0;
  if (e.reward) game.reward(e.reward);
  if (n > best) save.best.gauntlet = n;
  const retry = e.why === "knockout" ? (D.mobile.enabled ? "RETRY" : "ENTER · RETRY") : "";
  const score = n > best ? "NEW BEST!" : "BEST " + Math.max(best, n) + " ·";
  actHud.banner(n ? n + (n > 1 ? " ROUNDS" : " ROUND") : "DOWN!",
    !n && !best && retry ? "DODGE WHEN THEY FLASH RED" : score + " +" + (e.reward || 0) + " LOONIES",
    true, retry ? 5 : 1.6, retry);
  if (!retry) ui.toast(n ? "The Gauntlet: " + n + " rounds cleared. +" + gauntletPay(n) + " Loonies" : "The Gauntlet got you. Try again: the marker is on the roof near the start.");
  audio.sfx("trialEnd");
  if (n) { save.jobs.done.gauntlet = (save.jobs.done.gauntlet || 0) + 1; }
  saveNow();
}
// Mission 1: the gang runner and his clog bomb (the story's fast start)
function startSludge() {
  if (!actionOn() || save.jobs.sludge) return;
  jobs.start("sludge", null, heroFight());
  jobs.holdChase(true);
}
// A saved chapter starts at its own approach, facing its objective. A new
// chapter reached in continuous play still uses the player's current position.
function prepareMissionEntry() {
  if (!save.jobs.sludge || !routeOpen()) return null;
  const step = jobs.storyNext(), h = city.start;
  const offer = jobs.prepare(step.type, h, STORY_NEAR[step.type]) || jobs.prepare(step.type, h, [20, 900]);
  if (!offer) return null;
  const A = jobs.start(step.type, offer, h, { mission: step.mission, arrive: true });
  A.ready = true;
  return jobs.chapterEntry(A);
}
function syncStory() {
  jobs.story.sludge = !!save.jobs.sludge;
  jobs.story.route = save.jobs.route || 0;
}
// Missions 2–5 run in real flat play after the bomb, and in a test that asks. They do not run under ?nocut or ?skipintro.
function routeOpen() {
  if (!routeForce && (FLAGS.nocut || FLAGS.skipintro)) return false;
  syncStory();
  return !!jobs.storyNext();
}
function routeCard() {
  if (winHold > 0 && winCard) return winCard;
  if (missHold > 0 && missCard) return missCard;
  if (jobs.active || !routeOpen()) return null;
  const step = jobs.storyNext();
  if (!step) return null;
  return { title: step.mission, detail: step.pending, short: step.mission, n: 0, of: 0, tag: step.type, goal: null };
}
function startStoryStep() {
  routeRetry = -1;
  if (!routeOpen() || G.state !== "play" || jobs.active) return;
  const step = jobs.storyNext();
  if (!step) return;
  const h = heroFight();
  const o = jobs.prepare(step.type, h, STORY_NEAR[step.type]) || jobs.prepare(step.type, h, [20, 900]);
  if (!o) { routeRetry = 1.2; return; }
  jobs.start(step.type, o, h, { mission: step.mission, arrive: true });
}
function hudFrame(dt, inp) {
  const phone = !!inp.easySwing, near = !driving ? carInReach() : null;
  const threat = combat.threat(heroFight());
  const throwable = combat.fighting > 0 && !!combat.throwTarget(throwFrom());
  const key = (k, m, t) => "<b>" + (phone ? t : inp.kind === "pad" ? k : m) + "</b>";
  let prompt = "";
  // in a fight, the dodge and the finisher come before a car in reach
  if (driving) prompt = phone ? "" : key("B", "R", "") + "GET OUT";
  else if (threat) prompt = phone ? "" : key("A", "SPACE", "") + "DODGE"; // (a phone shows its DODGE button)
  else if (!phone && combat.focus >= 1 && !P.wall && !P.ropes.some(r => r.state === "attached" || r.state === "flying") && combat.inReach(heroFight()))
    prompt = key("RB", "F", "") + "FINISH";
  else if (near) prompt = phone ? "" : key("B", "R", "") + (near.traffic ? "STEAL" : "GET IN");
  else if (takedownAim()) prompt = key("RT", "CLICK", "TAP") + "TAKEDOWN";
  else if (throwable && !phone) prompt = key("D-PAD UP", "G", "") + "THROW";
  else if (combat.inReach(heroFight()) && fightHints < 3) prompt = key("RT", "CLICK", "TAP") + "PUNCH";
  const fight = combat.hits > 0 || combat.focus > 0 || combat.fighting > 0;
  actHud.update(dt, { on: G.state === "play" || G.state === "paused", hp: combat.hp, max: FIGHT.hp, energy: energy < 0.999 || sprinting ? energy : -1, prompt, phone, nearCar: !!near, driving, shout: shoutFrame(dt),
    goal: goalFrame(phone),
    combo: combat.hits, focus: fight ? combat.focus : -1, warn: warnFrame(threat),
    wall: !!P.wall,
    air: G.state === "play" && !P.onGround && !P.wall && !driving && P.ropes[0].state !== "attached" && P.ropes[1].state !== "attached",
    throwable });
}
// the job sticker: the goal's name and distance, on the goal, or on the screen edge when it is off the view.
// A chase says CLOSING or FALLING BEHIND from how the distance changed over the last half second.
const GOAL_V = new THREE.Vector3(), GOAL_CAM = new THREE.Vector3(), GOAL_LOOK = new THREE.Vector3();
const GOAL_SIZE = { w: 0, h: 0 }, GOAL_PAD = { l: 80, t: 108, r: 80, b: 96 }, GOAL_PHONE_PAD = { l: 55, t: 108, r: 55, b: 168 };
const GOAL_OUT = { x: 0, y: 0, off: false, angle: 0, name: "", dist: 0, trend: "", cue: "" };
const GOAL_NAMES = { sludge: "RUNNER", thief: "THIEF", getaway: "CAR", balloon: "BALLOON", catch: "FALLING", washer: "WASHER", pizza: "DROP", taxi: "DROP", brawl: "FIGHT", mugging: "MUGGING", tanker: "LEAK" };
const GOAL_CHASE = { sludge: true, thief: true, getaway: true, balloon: true };
let goalTrack = { tag: "", d: 0, t: -1, trend: "" };
function goalFrame(phone) {
  const ob = jobs.card, g = ob && ob.goal;
  if (!ob || !g || G.state !== "play") { goalTrack.tag = ""; return null; }
  GOAL_V.set(g.x, (g.y || 0) + 2.4, g.z);
  camera.updateMatrixWorld();
  GOAL_CAM.copy(GOAL_V).applyMatrix4(camera.matrixWorldInverse);
  const ndc = GOAL_V.project(camera);
  camera.getWorldDirection(GOAL_LOOK);
  const gx = g.x - camera.position.x, gz = g.z - camera.position.z;
  const turn = Math.atan2(-GOAL_LOOK.z * gx + GOAL_LOOK.x * gz, GOAL_LOOK.x * gx + GOAL_LOOK.z * gz);
  GOAL_SIZE.w = innerWidth; GOAL_SIZE.h = innerHeight;
  if (phone) {
    GOAL_PHONE_PAD.t = innerHeight < 500 ? 88 : 190;
    GOAL_PHONE_PAD.b = innerHeight < 500 ? 120 : 188;
  }
  const place = placeGoal(GOAL_CAM, ndc, GOAL_SIZE, phone ? GOAL_PHONE_PAD : GOAL_PAD, turn, GOAL_OUT);
  // Reserve the middle for the silhouette, thread and release cue. Give a
  // target behind the rider an edge bearing even on a narrow portrait screen.
  if (phone && !flatcam.firstPerson && Math.abs(place.x - innerWidth/2) < Math.min(110,innerWidth*.34) &&
      place.y > innerHeight*.29 && place.y < innerHeight*.81) {
    const right = place.x > innerWidth/2 || (place.x === innerWidth/2 && turn >= 0);
    const x = right ? innerWidth - GOAL_PHONE_PAD.r : GOAL_PHONE_PAD.l;
    if (!place.off) place.angle = Math.atan2(place.y - innerHeight*.42, place.x - x);
    place.off = true;
    place.x = x;
    place.y = Math.max(GOAL_PHONE_PAD.t, innerHeight*.42);
  }
  const dy = (g.y || 0) - P.pos.y, distance = Math.hypot(g.x - P.pos.x, dy, g.z - P.pos.z);
  if (ob.tag !== goalTrack.tag) goalTrack = { tag: ob.tag, d: distance, t: G.time, trend: "" };
  else {
    const elapsed = G.time - goalTrack.t, jumped = Math.abs(distance - goalTrack.d) > 6;
    if (jumped || elapsed >= 0.45) {
      const rate = (distance - goalTrack.d) / Math.max(0.05, elapsed);
      let set = true;
      if (rate < -1.5) goalTrack.trend = "CLOSING";
      else if (rate > 1.5) goalTrack.trend = "FALLING BEHIND";
      else if (elapsed >= 1.1) goalTrack.trend = "";
      else set = false;
      if (set) { goalTrack.d = distance; goalTrack.t = G.time; }
    }
  }
  const crew = ob.tag === "sludge" && jobs.active?.data.crew;
  place.name = crew ? "CREW" : (GOAL_NAMES[ob.tag] || "GOAL"); place.dist = Math.round(distance);
  place.trend = GOAL_CHASE[ob.tag] && !crew ? goalTrack.trend : "";
  const runner = chaseRunner();
  place.cue = "";
  if (runner && zip?.intercept && zip.id === runner.id) { place.cue = "LOCKED"; place.trend = ""; }
  else if (runner && !driving && combat.inReach(heroFight()) === runner) place.cue = phone ? "TAP" : "HIT";
  else if (runner && runnerCatch()) place.cue = "SWING";
  else if (dy < -8) place.cue = "DIVE ↓";
  else if (dy > 8) place.cue = "CLIMB ↑";
  else if (runner && GOAL_CAM.z >= 0) place.cue = "TURN";
  else if (runner && distance < TARGET.special.tapRange) place.cue = "REPOSITION";
  return place;
}
// The chase bed: quiet while you are gaining, a clock while the distance holds, faster once you fall behind
// or the runner is already pulling away (a steady gap can still be a sprint). The first lesson holds the runner,
// so the clock stays quiet until the chase actually starts. A fight keeps its own pulse.
function chaseBed() {
  const A = jobs.active;
  if (!A || !GOAL_CHASE[A.type] || (A.data && A.data.hold)) return 0;
  if (A.type === "sludge" && A.data && A.data.crew) return 0;
  const pulling = !!(A.data && A.data.runner && (A.data.runner.heat || 0) >= 0.55);
  if (pulling || goalTrack.trend === "FALLING BEHIND") return 1;
  if (goalTrack.trend === "CLOSING") return 0;
  return 0.4;
}
// the warning: a red mark on the screen over the goon who winds up near the hero (the prompt line says how to dodge)
const WARN_V = new THREE.Vector3(), WARN_OUT = { x: 0, y: 0 };
function warnFrame(g) {
  if (!g) return null;
  WARN_V.set(g.x, g.y + 2.3, g.z).project(camera);
  if (WARN_V.z > 1 || Math.abs(WARN_V.x) > 1.1 || Math.abs(WARN_V.y) > 1.1) return null;
  WARN_OUT.x = (WARN_V.x * 0.5 + 0.5) * innerWidth; WARN_OUT.y = (0.5 - WARN_V.y * 0.5) * innerHeight;
  return WARN_OUT;
}
// the swing marker is on a guard the hero can take down from above
function takedownAim() {
  const res = pickerOn ? picker.result() : null;
  if (!res || !res.valid || res.tag !== "goon") return false;
  const g = combat.goons.find((q) => "goon:" + q.id === String(res.id));
  return combat.perched(g, heroFight());
}

/* ---------------- the Verse look and feel (flat play) ---------------- */
// The gang moves on threes (8 poses a second) while the hero moves continuously: two rates in one shot, as in the film. A goon's
// place moves every frame; his pose (the walk, the pose clock, the fall) holds between steps, and a new pose shows at once.
const GOON_VIEW = new Map();
function goonOnThrees(g, k = verseMode() === "off" || !flatOn ? null : Math.floor(G.time * VERSE.goons)) {
  if (k === null) return g;
  let v = GOON_VIEW.get(g);
  if (!v) { v = { k: -1, pose: -1 }; GOON_VIEW.set(g, v); if (GOON_VIEW.size > 64) for (const q of GOON_VIEW.keys()) if (!q.on) GOON_VIEW.delete(q); }
  if (k !== v.k || g.pose !== v.pose || g.state !== v.state) {
    v.k = k; v.pose = g.pose; v.state = g.state;
    v.phase = g.phase; v.poseT = g.poseT; v.stride = g.stride; v.yaw = g.yaw; v.bp = g.bp; v.br = g.br; v.lift = g.lift; v.delay = g.delay;
  }
  v.x = g.x; v.y = g.y; v.z = g.z;
  v.shirt = g.shirt; v.pants = g.pants; v.skin = g.skin; v.height = g.height;
  return v;
}
// Each kind of blow: stop (s of hit-stop), shake (camera trauma 0..1), frame (an impact frame).
const VERSE_HIT = {
  punch: { stop: 0.045, shake: 0.2 }, kick: { stop: 0.08, shake: 0.38, frame: true }, zip: { stop: 0.09, shake: 0.42, frame: true },
  finisher: { stop: 0.12, shake: 0.6, frame: true }, slam: { stop: 0.06, shake: 0.45, frame: true }, pull: { stop: 0.05, shake: 0.22 },
  hurt: { stop: 0.05, shake: 0.4 }, car: { stop: 0.03, shake: 0.3 }, heavy: { stop: 0.1, shake: 0.7, frame: true },
};
const motion = createMotion();
const sample = {}, projected = new THREE.Vector3();
let hitStopT = 0;
function verseMode() { return settings.verse === "calm" || settings.verse === "off" ? settings.verse : "full"; }

function impact(k) {
  if (!k || !actionOn()) return;
  hitStopT = Math.max(hitStopT, k.stop || 0);
  const mode = verseMode();
  if (G.mode === "desktop" && mode === "full") {
    flatcam.shake(k.shake || 0);
    if (k.frame) flatcam.snap(VERSE.zoom);
  }
  const flash = !!k.frame && motion.strike(G.time, mode);
  pushRing({ type: "impact", stop: k.stop || 0, flash });
}

// Project after camera shake and bank, before drawing the scene. The speed fan
// looks along the actual trajectory, while strikes pull it back toward the hero.
function verseFrame(dt) {
  const active = actionOn();
  sample.mode = verseMode();
  sample.speed = Math.hypot(P.vel.x, P.vel.y, P.vel.z);
  sample.time = G.time;
  sample.threat = !!(active && !driving && combat.threat(heroFight()));
  sample.fighting = !!(active && (combat.fighting > 0 || combat.attacking));
  sample.hurt = active ? 1 - (combat.hp - 1) / (FIGHT.hp - 2) : 0;
  sample.height = renderer.getContext().drawingBufferHeight;
  sample.first = flatcam.opacity < .5;
  sample.focus = flatcam.dist + .4;
  sample.lines = settings.speedLines !== false;
  const frame = motion.update(dt, sample);
  if (!frame) return null;
  camera.updateMatrixWorld();
  projected.copy(hero.head).project(camera);
  frame.head.x = projected.x * .5 + .5;
  frame.head.y = projected.y * .5 + .5;
  const track = 1 - Math.exp(-dt * 9);
  projected.copy(P.vel).transformDirection(camera.matrixWorldInverse);
  frame.origin.x += (.5 + projected.x * .18 - frame.origin.x) * track;
  frame.origin.y += (.5 + projected.y * .16 - frame.origin.y) * track;
  return frame;
}

function drawFlat(dt) {
  const play = flatOn && G.mode === "desktop" && gameStarted && G.state === "play";
  const leaned = play && !shot && flatcam.post(dt, !G.held);
  try {
    bloom.render(scene, camera, bloomLevel(), play ? verseFrame(dt) : null, sunShaft());
  } finally {
    if (leaned) flatcam.restore();
  }
}
// The glow of flat play: the saved choice, else Low with a mouse or a pad and Off on a phone. A headset has none.
function bloomLevel() {
  if (G.mode !== "desktop" || renderer.xr.isPresenting) return "off";
  return settings.bloom || (G.input && G.input.easySwing ? "off" : "low");
}
// Fade out, move the body and the rig, fade in. Used by respawns, travel and the hand-off check.
let moveTarget;
function fadeMove(x, y, z, redirect = false) {
  // A rematch during the knockout fade takes over the pending destination.
  // Never run a second fade or let an incidental respawn override a retry.
  if (!respawning || redirect) moveTarget = { x, y, z };
  if (respawning) return;
  respawning = true;
  const look = G.mode === "ar" ? "room" : "black";
  Promise.resolve(ui.fade(1, 0.3, look)).then(() => {
    const { x, y, z } = moveTarget;
    teleport(P, x, y, z);
    placeRig(G.rigYaw, x, y, z);
    respawning = false;
    return ui.fade(0, 0.4, look);
  }).catch((e) => { respawning = false; console.error(e); });
}
function respawn() { D.mobile.reset(); const L = P.lastSafe, s = city.nearestSafe(L.x, L.y, L.z); fadeMove(s.x, s.y, s.z); }
function travel(s) { if (!s || !Number.isFinite(s.x)) return; if (driving) exitCar(); fadeMove(s.x, s.y, s.z); }

function syncPauseState() {
  if (ui.paused && (G.state === "play" || G.state === "intro")) { G.pausedFrom = G.state; G.state = "paused"; onPause(); }
  else if (!ui.paused && G.state === "paused") { G.state = G.pausedFrom || "play"; onResume(); }
}
function onPause() {
  D.mobile.reset();
  queuedCatch = null;
  ropes.setMode("special");
  if (G.mode === "ar") setWorldVisible(false); // passthrough around the pause panel and the diorama
  audio.duck(true);
}
function onResume() {
  ropes.setMode(G.state === "intro" ? "special" : "all");
  if (!worldVisible) setWorldVisible(true);
  // fade the city back in, and keep hold of the ropes for a moment while the hands find the triggers again
  const look = G.mode === "ar" ? "room" : "black";
  Promise.resolve(ui.fade(1, 0, look)).then(() => ui.fade(0, 0.4, look)).catch(() => {});
  const side = G.input.easySwing ? P.ropes.findIndex(r => r.state === "attached") : -1;
  resumeGrace = side >= 0 ? 1.1 : .3;
  D.mobile.regrip?.(side >= 0 ? side : null);
  audio.duck(false);
  if (G.mode === "desktop") takeLook(false);
}

/* ---------------- entering and leaving play ---------------- */
async function startXR(mode) {
  if (!G.ready || X.session || starting) return;
  starting = true;
  setBusy(true);
  try { await X.start(mode); }
  catch (e) { console.warn("XR session did not start:", e && e.message); note(mode === "ar" ? "Mixed reality did not start. Try again, or use ENTER VR." : "VR did not start. Try again."); }
  finally { starting = false; setBusy(false); }
}
let starting = false;
function onSessionStart(session) {
  G.mode = X.mode;
  lastMode = G.mode;
  settings.easySwing = false;
  compiledXR = false;
  D.active = false;
  flatView(false);
  hideTitle();
  if (FLAGS.pwa) {
    // no click on a PWA launch: wake the audio on the first trigger or grip press
    const wake = () => { audioStarted = true; audio.resume(); session.removeEventListener("selectstart", wake); session.removeEventListener("squeezestart", wake); };
    session.addEventListener("selectstart", wake);
    session.addEventListener("squeezestart", wake);
  }
  if (!G.ready) { pendingStart = true; loadRing.visible = true; return; }
  enterPlay(G.mode);
}
function enterPlay(mode) {
  loadRing.visible = false; // from here the portal shows its own progress
  applyComfort(mode === "desktop" ? (D.mobile.enabled ? "phone" : "desktop") : settings.preset);
  showHands(isXR());
  hero.setVisible(mode === "desktop");
  view.setSkyline(mode === "desktop");
  if (mode !== "desktop") onDeck = false;
  setWorldVisible(true);
  G.seatedOffset = comfort.seatedOffset || 0;
  // the rope pulls on the chest: a constant, scaled by the calibrated head height (never tracked, so crouching works)
  P.chest = SWING.chestH * clamp((settings.height > 0 ? settings.height : COMFORT.standingHead) / COMFORT.standingHead, 0.8, 1.2);
  if (resumable) {
    // back from a session that ended mid-play: carry on where you were, facing the same way
    G.state = "play";
    P.frozen = false;
    ropes.setMode("all");
    pendingPlace = true;
  } else beginIntro(mode);
}
function onSessionEnd() {
  const was = G.state;
  saveNow();
  if (ui && ui.paused) ui.closePause();
  if (was === "intro" || (was === "paused" && G.pausedFrom === "intro")) resumable = false;
  G.mode = "title"; G.state = "title";
  showHands(false);
  setWorldVisible(true);
  if (ropes) ropes.setVisible(false); // the attract camera flies the city, not your last rope
  renderer.setClearColor(COLORS.fog, 1);
  audio.duck(false);
  flatView(false);
  flatCamera(70);
  showTitle(true);
}
// Flat play fills the screen at once (the click allows it). Esc leaves full screen with the pointer lock; wantFs remembers that
// flat play asked for it, so the click or key that resumes asks again. Leaving to the title leaves it. A browser without the
// API (an iPhone) plays in the page as before.
let wantFs = false;
// The pointer lock first, then full screen: full screen uses up the click's permission, and a lock asked for after it may be
// refused (Firefox, Safari). When full screen has come on, D.relock makes sure the lock holds the cursor. click: in a click.
function takeLook(click = true) { D.lock(click); if (wantFs) goFullscreen(); }
function onFullscreen() {
  fsAt = 0;
  const on = !!(document.fullscreenElement || document.webkitFullscreenElement);
  if (on && G.mode === "desktop" && D.active && (G.state === "play" || G.state === "intro")) D.relock();
}
// one request at a time: the change animates, and the frame that resumes after a click asks again
let fsAt = 0;
function goFullscreen() {
  const el = document.documentElement, fs = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!fs || document.fullscreenElement || document.webkitFullscreenElement || performance.now() - fsAt < 1500) return;
  fsAt = performance.now();
  try { const p = fs.call(el, { navigationUI: "hide" }); if (p && p.catch) p.catch(() => { fsAt = 0; /* refused: play in the page */ }); } catch (e) { fsAt = 0; }
}
function leaveFullscreen() {
  const exit = document.exitFullscreen || document.webkitExitFullscreen;
  if (!exit || !(document.fullscreenElement || document.webkitFullscreenElement)) return;
  try { const p = exit.call(document); if (p && p.catch) p.catch(() => {}); } catch (e) { /* already out */ }
}
function startDesktop() {
  if (!G.ready || X.session) return;
  G.mode = "desktop";
  beginPlaythrough();
  lastMode = "desktop";
  hideTitle();
  D.active = true;
  if (!FLAGS.nocut && !FLAGS.gauntlet) cutscenes.preload(); // the comic scenes' pictures, ready by the time the opening ends
  settings.easySwing = D.mobile.enabled;
  D.level();
  picker.reset(); // (the PLAY click took the pointer lock before full screen: see takeLook)
  flatCamera(75);
  enterPlay("desktop");
  flatView(true);
}
// Pause menu Exit: end the session (the title comes back with RE-ENTER), or leave flat play.
function exitPlay() {
  if (X.session) { X.end(); return; }
  if (G.mode !== "desktop") return;
  saveNow();
  if (driving) exitCar();
  if (G.state === "intro" || (G.state === "paused" && G.pausedFrom === "intro")) resumable = false;
  D.active = false;
  D.unlock();
  wantFs = false; leaveFullscreen();
  ropes.setVisible(false);
  G.mode = "title"; G.state = "title";
  flatView(false);
  flatCamera(70);
  showTitle(true);
}
function resetProgress() {
  const fresh = blankSave();
  for (const k of Object.keys(fresh)) if (k !== "settings") save[k] = fresh[k];
  saveNow();
  if (X.session) X.end().then(() => location.reload()); else location.reload();
}
function flatCamera(fov) {
  camera.fov = fov;
  camera.aspect = innerWidth / innerHeight;
  camera.near = PERF.cameraNear; camera.far = PERF.cameraFar;
  camera.updateProjectionMatrix();
}

/* ---------------- the third-person view (flat play) ---------------- */
// Flat play shows the hero and a chase camera (flatcam.js). The camera is a child of the scene there, placed in world
// coordinates; the rig still carries the body and the yaw, so the physics, the input and every G.test hook work as before.
// The intro stays first person (the cottage room is small); the camera pulls out at the hand-off. V (or input.viewDown) toggles.
let deckView = false, flightView = false, flatOn = false, lastPitchIn = 0, flatDy = 0, viewAttr = "", introYaw = 0; // introYaw: the head's turn in the desktop opening
const FLAT_LOOK = { dx: 0, dy: 0 }, FLAT_FLAGS = { phone: false, swinging: false, lift: false, forceFirst: false, drive: null }, FLAT_VIEW = { pos: null, quat: null };
const FLAT_E = new THREE.Euler(0, 0, 0, "YXZ");
function flatView(on) {
  if (!hero || on === flatOn) return;
  flatOn = on;
  view.setSkyline(on);
  if (!on) { chain = 0; showLaunch(false); actHud.dismissBanner(); }
  if (!on) {
    shoeInk(hero.feet, camera, G.time, 0);
    document.body.classList.remove("in-flight", "on-deck");
    deckView = flightView = false;
  }
  flatcam.active = on;
  if (on) {
    scene.add(camera);
    const intro = G.state === "intro";
    flatcam.reset(G.rigYaw, onDeck ? DECK_PITCH : intro ? 0 : undefined, intro && !onDeck, onDeck);
    if (!intro) hero.setYaw(G.rigYaw);
    hero.setVisible(true);
    hero.prepareGhost(camera);
    lastPitchIn = 0; flatDy = 0; // startDesktop has just levelled the input's pitch
    if (!document.getElementById("flatview-css")) {
      // the crosshair of the first-person view would sit on the hero's neck; the target reticle marks the aim instead
      const st = document.createElement("style");
      st.id = "flatview-css";
      st.textContent = 'body[data-view="third"] .fs-cross { display: none; }';
      document.head.appendChild(st);
    }
  } else {
    rig.add(camera);
    camera.position.set(0, 0, 0); camera.quaternion.identity();
    hero.setVisible(false);
    viewAttr = ""; delete document.body.dataset.view;
    pickerOn = false;
    D.marker(null); D.cue(false); D.hints(false);
    if (D.mobile.marker) D.mobile.marker(null);
  }
}
// The world direction the head aims along for a screen position (NDC x and y; 0, 0 is the middle): toward the point where that
// pixel's ray from the camera lands. It is the exact ray, with no help: the opening and the pause aim with it, first person
// (V) aims with it, and the picker takes the point it hits as one of its tiers. The head is not where the camera is (the chase
// camera sits up to 5 m behind it), so the aim runs from the head to that point and not parallel to the view. Result in AIM_D;
// the hit, if the ray hit anything, in AIM_HIT (AIM_HAS says so).
const AIM_FAR = 400;
const AIM_D = new THREE.Vector3(), AIM_HIT = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, collider: null };
let AIM_HAS = false;
function viewAim(nx, ny, hx, hy, hz) {
  const f = Math.tan((camera.fov * Math.PI) / 360), c = camera.position;
  AIM_D.set(nx * f * camera.aspect, ny * f, -1).normalize().applyQuaternion(camera.quaternion);
  const h = city.raycast(c.x, c.y, c.z, AIM_D.x, AIM_D.y, AIM_D.z, AIM_FAR, AIM_HIT);
  AIM_HAS = !!h;
  const tx = h ? h.x : c.x + AIM_D.x * AIM_FAR, ty = h ? h.y : c.y + AIM_D.y * AIM_FAR, tz = h ? h.z : c.z + AIM_D.z * AIM_FAR;
  AIM_D.set(tx - hx, ty - hy, tz - hz);
  return AIM_D.lengthSq() > 1e-6 ? AIM_D.normalize() : AIM_D.set(0, 0, -1).applyQuaternion(camera.quaternion);
}
// The picker (target.js) decides every flat swing in play. Its context: one object, filled each frame and never kept by the picker.
let pickerOn = false; // true in flat play with the state "play"; false in the opening, in a pause and in a headset
const TCTX = {
  head: { x: 0, y: 0, z: 0 }, cam: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, fov: 70, aspect: 1, vel: null, chestY: 0, onGround: false, wall: null, time: 0,
  specials: null, ring: null, avoidBid: null, avoidBid2: null, exact: null, first: false, aimWidth: TARGET.fan.az.med, high: null,
};
const ropeBid = (r) => (r.state !== "idle" && r.target && !SPECIAL_TAGS[r.target.tag] && typeof r.target.id === "number" ? bidOf(city.colliders[r.target.id]) : null);
function fillContext(hx, hy, hz) {
  const c = TCTX, cp = camera.position;
  c.head.x = hx; c.head.y = hy; c.head.z = hz;
  c.cam.x = cp.x; c.cam.y = cp.y; c.cam.z = cp.z;
  c.yaw = flatcam.yaw; c.pitch = flatcam.pitch; c.fov = camera.fov; c.aspect = camera.aspect;
  c.vel = P.vel; c.chestY = P.pos.y + P.chest; c.onGround = P.onGround; c.wall = P.wall; c.time = G.time;
  // the gold ring is the first target of the tutorial (step 0)
  c.ring = game && game.progress && game.progress.tutorial === 0 ? city.goldRing : null;
  const a = ropeBid(P.ropes[0]), b = ropeBid(P.ropes[1]);
  c.avoidBid = a != null ? a : b; c.avoidBid2 = a != null ? b : null;
  c.exact = AIM_HAS ? AIM_HIT : null;
  c.first = flatcam.opacity <= 0.5;
  c.aimWidth = TARGET.fan.az[settings.aim] || TARGET.fan.az.med;
  c.high = G.input.easySwing ? PHONE.high : null;
  return c;
}
// A phone tap: the ray from the camera through the tapped pixel (NDC), or toward a point a test aims at. TAPR is a unit direction.
const TAPR = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 };
function tapRay(nx, ny) {
  const f = Math.tan((camera.fov * Math.PI) / 360), c = camera.position;
  AIM_D.set(nx * f * camera.aspect, ny * f, -1).normalize().applyQuaternion(camera.quaternion);
  TAPR.x = c.x; TAPR.y = c.y; TAPR.z = c.z; TAPR.dx = AIM_D.x; TAPR.dy = AIM_D.y; TAPR.dz = AIM_D.z;
  return TAPR;
}
function pointRay(p, from) {
  const dx = p.x - from.x, dy = p.y - from.y, dz = p.z - from.z, l = Math.hypot(dx, dy, dz) || 1;
  TAPR.x = from.x; TAPR.y = from.y; TAPR.z = from.z; TAPR.dx = dx / l; TAPR.dy = dy / l; TAPR.dz = dz / l;
  return TAPR;
}
// Aim a hand at a world point (or straight up, so its reticle hides) from the head.
function aimHandAt(h, p, hx, hy, hz) {
  if (!p) { h.aimLocal.dir.set(0, 1, 0); return; }
  const dx = p.x - hx, dy = p.y - hy, dz = p.z - hz, l = Math.hypot(dx, dy, dz) || 1;
  rotY(-G.rigYaw, dx / l, dz / l, T);
  h.aimLocal.dir.set(T.x, dy / l, T.z);
}
// After the input is read: the camera's pitch is the view, so the head, the muzzles and the aim rays follow it. The input's own
// pitch only brings the change (flatDy). In play the picker marks one target, and both hands aim at it (straight up when there is
// none, so no reticle shows); in the opening and in a pause the hands aim along the exact centre ray.
const FLAT_Q = new THREE.Quaternion(), XAXIS = new THREE.Vector3(1, 0, 0);
function flatInput(inp) {
  flatcam.restore(); // the input wrote the camera as the head; put the view back
  flatDy += inp.pitch - lastPitchIn;
  const p = flatcam.pitch, hp = inp.head.local.pos;
  // the input built the muzzles at its own pitch: turn them about the head to the view's, so they stay low in the first-person view
  FLAT_Q.setFromAxisAngle(XAXIS, p - inp.pitch);
  for (const h of inp.hands) { h.gripLocal.pos.sub(hp).applyQuaternion(FLAT_Q).add(hp); h.gripLocal.quat.premultiply(FLAT_Q); }
  // the input follows the view, so its own pitch limits never hold the camera back
  D.setPitch(p);
  lastPitchIn = inp.pitch = p;
  inp.head.local.quat.setFromEuler(FLAT_E.set(p, introYaw, 0));
  // in the opening the mouse turns the head inside the room (the room hangs from the rig), so the muzzles turn with it
  if (introYaw) {
    FLAT_Q.setFromAxisAngle(YAXIS, introYaw);
    for (const h of inp.hands) { h.gripLocal.pos.sub(hp).applyQuaternion(FLAT_Q).add(hp); h.gripLocal.quat.premultiply(FLAT_Q); }
  }
  const c = Math.cos(G.rigYaw), s = Math.sin(G.rigYaw), R = rig.position;
  const hx = R.x + hp.x * c + hp.z * s, hy = R.y + hp.y, hz = R.z - hp.x * s + hp.z * c; // the head in the world (toWorld, which runs next)
  viewAim(0, 0, hx, hy, hz);
  rotY(-G.rigYaw, AIM_D.x, AIM_D.z, T);
  inp.hands[0].aimLocal.dir.set(T.x, AIM_D.y, T.z);
  inp.hands[1].aimLocal.dir.copy(inp.hands[0].aimLocal.dir);
  pickerOn = G.state === "play";
  if (!pickerOn) return;
  const res = picker.update(fillContext(hx, hy, hz));
  aimHandAt(inp.hands[0], res, hx, hy, hz);
  aimHandAt(inp.hands[1], res, hx, hy, hz);
}
// The hero's pose and the camera, once the body has moved. In play the camera owns the yaw (it may turn toward your travel).
function flatFrame(dt, inp, yawDelta) {
  if (!flatOn || isXR()) return;
  const play = G.state === "play";
  const key = flatcam.takeKey();
  if (play && (inp.viewDown || key)) flatcam.toggle();
  flatcam.setYaw(G.rigYaw + introYaw - (play ? yawDelta : 0));
  FLAT_LOOK.dx = (play ? yawDelta : 0) + ov.lookX;
  FLAT_LOOK.dy = (G.state === "paused" ? 0 : flatDy) + ov.lookY;
  ov.lookX = ov.lookY = 0; flatDy = 0;
  // Touch already gets phoneFollow. Stacking the desktop follow fights thumb look.
  FLAT_FLAGS.phone = !!inp.easySwing;
  FLAT_FLAGS.swinging = !inp.easySwing && (P.ropes[0].state === "attached" || P.ropes[1].state === "attached");
  FLAT_FLAGS.lift = pickerOn && !inp.easySwing && !picker.specialNear; // the phone has its own follow; a clog in view stays in view
  FLAT_FLAGS.forceFirst = G.state === "intro" || (G.state === "paused" && G.pausedFrom === "intro");
  FLAT_FLAGS.drive = driving && cars.driving ? cars.driving.yaw : null; // behind the car, further back
  hero.setVisible(!shot);
  hero.setGlide(P.gliding);
  hero.setSmear(false);
  moves.update(dt,P,play && !driving && !zip && !hero.diving && !P.gliding);
  flatcam.bankOn = flatcam.shakeOn = verseMode() === "full";
  hero.update(dt, P, ropes, inp);
  const speed = Math.hypot(P.vel.x, P.vel.y, P.vel.z);
  const lens = PHONE.fov;
  const chase = !flatcam.firstPerson && !driving && play;
  if (onDeck && play && (!P.onGround || Math.abs(P.pos.y - city.perch.y) > .1)) onDeck = false;
  FLAT_FLAGS.deck = onDeck && !flatcam.firstPerson;
  if (FLAT_FLAGS.deck !== deckView) document.body.classList.toggle("on-deck", deckView = FLAT_FLAGS.deck);
  FLAT_FLAGS.skyline = chase;
  // Ease from a portrait of the rider to a wider view between buildings.
  // At street level the extra width keeps upcoming tap targets in reach.
  const altitude = clamp((P.pos.y - 105) / 65, 0, 1);
  const streetLens = (camera.aspect < 1 ? 68 : 62) + 12 * clamp((speed - 10) / 26, 0, 1) + fovKick * .65;
  const flightLens = (camera.aspect < 1 ? 62 : 57) + 11 * clamp((speed - 9) / 26, 0, 1) + fovKick * .38;
  flatcam.fovWant = FLAT_FLAGS.deck ? 54 :
    chase ? streetLens + (flightLens - streetLens) * altitude :
    inp.easySwing ? lens.base + lens.wide * clamp((speed - lens.from) / (lens.to - lens.from), 0, 1) + fovKick : null;
  flatcam.update(dt, P, hero, FLAT_LOOK, FLAT_FLAGS);
  const flying = play && !driving && !P.onGround && !P.wall;
  if (flying !== flightView) document.body.classList.toggle("in-flight", flightView = flying);
  const drawInk = flying && !shot && flatcam.opacity > 0.5 && verseMode() === "full" && G.time - boostAt < .30;
  shoeInk(hero.feet, camera, G.time, drawInk ? .56 * clamp((speed - 7) / 12, 0, 1) : 0);
  // body[data-view] tells the page (the crosshair, the touch buttons) which view is on
  const va = flatcam.opacity < 0.5 ? "first" : "third";
  if (va !== viewAttr) document.body.dataset.view = viewAttr = va;
  if (play && G.rigYaw !== flatcam.yaw) { G.rigYaw = flatcam.yaw; syncRig(); toWorld(inp); }
}
// The marker (the world reticle is rope.js; this is the ring on the screen), the release cue and the key strip. The marker shows the
// point the next swing will use, also while a rope holds (then it marks the next building); it hides when both ropes are out, in the
// opening, in a pause and with no target. The screen position comes from the camera of this frame, after it moved.
const MK = { x: 0, y: 0, kind: "swing", dist: 0, behind: false, go: false }, DRAG = [0, 0], cueAir = [false, false];
let hintT = 0, lastKind = "";
function flatHud(dt, inp) {
  if (!flatOn || isXR()) return;
  const play = G.state === "play", phone = inp.easySwing;
  if (play) hintT += dt;
  // how long each rope has dragged the body along a roof or a street since it caught (the release cue). It starts again from 0
  // whenever the body is off the ground: a swing that follows a drag must not keep the cue on
  for (let i = 0; i < 2; i++) { const r = P.ropes[i]; DRAG[i] = r.state !== "attached" || !P.onGround ? 0 : DRAG[i] + dt; }
  // each rope's cue in the air, for the release boost (it works with the cue drawing off too)
  for (let i = 0; i < 2; i++) cueAir[i] = play && !P.onGround && releaseWindow(P, P.ropes[i], 0);
  const single = (P.ropes[0].state === "idle" || P.ropes[1].state === "idle") && G.time - boostAt >= MOVES.release.cool;
  const held = phone && single && play && settings.cue !== false ? (phoneHeld(0) ? 0 : phoneHeld(1) ? 1 : -1) : -1;
  showLaunch(held >= 0 && cueAir[held], held >= 0 && inp.phonePad === held ? P.ropes[held] : null);
  const cue = pickerOn && !phone && settings.cue !== false && (releaseWindow(P, P.ropes[0], DRAG[0]) || releaseWindow(P, P.ropes[1], DRAG[1]));
  const res = pickerOn ? picker.result() : null, both = P.ropes[0].state !== "idle" && P.ropes[1].state !== "idle";
  let m = null;
  if (res && res.valid && !both && !(phone && res.same)) {
    const c = TCTX, cp = camera.position;
    c.cam.x = cp.x; c.cam.y = cp.y; c.cam.z = cp.z; c.yaw = flatcam.yaw; c.pitch = flatcam.pitch; c.fov = camera.fov; c.aspect = camera.aspect;
    project(c, res.x, res.y, res.z, PROJ);
    MK.x = PROJ.x; MK.y = PROJ.y; MK.kind = res.kind; MK.dist = res.dist; MK.behind = PROJ.behind; MK.go = cue;
    m = MK;
  }
  // the device in use (How to play puts its section first): also for touch, so a player who chose the mouse and then touch gets it back
  if (inp.kind !== lastKind) { lastKind = inp.kind; document.body.dataset.device = inp.kind; }
  if (phone) {
    D.marker(null); D.cue(false); D.hints(false);
    // The next automatic anchor is only useful between casts. Leave
    // interactable targets visible while swinging and during a trick.
    const casting = inp.phonePad >= 0 || !praise.hidden;
    D.mobile.marker(casting && m?.kind === "swing" ? null : m);
    return;
  }
  D.marker(m);
  D.cue(cue);
  D.hints(play && !save.tutorial && hintT < HINT.seconds);
}
// Which hand a swing input fires (desktop.js asks when the input goes down). Both ropes free: the left button
// is the left rope and the right button is the right rope. With one rope out, the idle hand fires. In the opening
// there is no answer: the old mapping holds. "Toggle": the next press of an input lets go of its own rope.
function chooseHand(which, last, busy) {
  if (G.state !== "play" || !flatOn || D.mobile.enabled) return undefined;
  if (settings.hold === "toggle" && last >= 0 && P.ropes[last].state !== "idle") return last;
  const f0 = !busy[0] && P.ropes[0].state === "idle", f1 = !busy[1] && P.ropes[1].state === "idle";
  if (f0 && f1) return buttonHand(which);
  return f0 ? 0 : f1 ? 1 : -1;
}
// The pose the ears, the comic words and the far city follow: the camera in flat play, the head otherwise.
function viewHead(inp) {
  if (!flatOn) return inp.head;
  FLAT_VIEW.pos = camera.position; FLAT_VIEW.quat = camera.quaternion;
  return FLAT_VIEW;
}

/* ---------------- the frame (spec §6, 14 steps) ---------------- */
const physIn = { move: { x: 0, z: 0 }, climb: { up: 0, x: 0, z: 0 }, jump: false, hands: [0, 1].map(() => ({ pos: { x: 0, y: 0, z: 0 }, velRel: { x: 0, y: 0, z: 0 }, yank: 0, grip: 0, holding: false, pressed: false, reeling: false })) };
const lastAim = [null, null], fireWait = [0, 0], hapT = [0, 0], TIPS = [null, null], toggled = [false, false];
const prevVel = new THREE.Vector3(), accelV = new THREE.Vector3(), comfortIn = { vel: null, speed: 0, accel: 0, yawRate: 0, snapped: false, play: false, ar: false, mode: "xr" };
const ring = [];
let ringAt = 0;
function pushRing(ev) {
  const e = { ...ev, frame: G.frame, time: +G.time.toFixed(4) };
  if (ring.length < 128) ring.push(e); else ring[ringAt] = e;
  ringAt = (ringAt + 1) % 128;
}

function tick(dt, frame, time) {
  // 1. time
  G.dt = dt; G.time += dt; G.frame++;
  if (!G.ready) return;
  if (G.mode === "title") { tickTitle(dt); return; }
  // 2. input
  const inp = (G.input = isXR() ? X.update(frame, time) : D.update(dt));
  if (flatOn && !isXR()) flatInput(inp);
  // 3. test overrides
  applyOverrides(inp);
  // a comic scene holds the game still
  if (G.state === "cutscene") { cutsceneFrame(dt, inp); return; }
  // the raw edges go in the event ring before the UI can claim them, so a test sees each edge even when the test
  // clock releases several frames at once
  for (const h of inp.hands) {
    if (h.triggerDown) pushRing({ type: "input", side: h.index, edge: "triggerDown", value: h.trigger });
    if (h.triggerUp) pushRing({ type: "input", side: h.index, edge: "triggerUp", value: h.trigger });
    if (h.gripDown) pushRing({ type: "input", side: h.index, edge: "gripDown", value: h.grip });
    if (h.gripUp) pushRing({ type: "input", side: h.index, edge: "gripUp", value: h.grip });
  }
  // 4. world poses from the current rig
  toWorld(inp);
  const hl = inp.head.local.pos;
  G.seatedOffset = comfort.seatedOffset || 0;
  if (pendingPlace) {
    pendingPlace = false;
    placeRig(G.rigYaw, P.pos.x, P.pos.y, P.pos.z);
    G.prevHeadLocal.copy(hl);
    toWorld(inp);
  }
  if (pendingReset) {
    // the headset recentred: keep the body, its speed and the yaw; only the head's tracking origin moved
    pendingReset = false;
    G.bodyLocal.x = hl.x; G.bodyLocal.z = hl.z;
    G.prevHeadLocal.copy(hl);
    if (G.state === "play" || (G.state === "paused" && G.pausedFrom === "play")) syncRig();
    toWorld(inp);
  }
  // 5. a hidden or blurred session: nothing moves, but the loop keeps rendering
  if (!inp.visible) { G.prevHeadLocal.copy(hl); return; }
  // 6. ui (it may take the trigger edges of a hand that points at a panel, and it sets menuDown for the wrist button)
  ui.update(dt, inp, P, game.progress);
  // 7. menu and map
  if (inp.menuDown && (G.state === "play" || G.state === "intro" || G.state === "paused")) { if (ui.paused) ui.closePause(); else ui.openPause(); }
  if (inp.mapDown) {
    if (G.state === "play") ui.openMap();
    else if (G.state === "paused" && G.mode === "desktop" && ui.info().map.open) { ui.closePause(); D.lock(); } // Tab again closes the map
  }
  // M: the sound on or off (flat play)
  if (inp.muteDown && G.mode === "desktop") {
    // a sound that is on but not playing starts again (the key's own retry may have done it): M does not turn it off then
    if (audio.isOn && (audio.stalled || audio.restarted)) audio.resume(); else audio.toggle();
    saveNow();
    ui.say(audio.isOn ? "Sound on." : "Sound off. Press M to turn it on.", 2.5);
    if (audio.isOn) audio.sfx("ui");
    if (G.soundLabel) G.soundLabel();
    if (ui.paused && ui.refresh) ui.refresh(); // the pause menu's own Sound button shows the new state
  }
  syncPauseState();
  const paused = G.state === "paused";
  lookHint(G.mode === "desktop" && !paused && D.active && !D.mobile.enabled && D.free && !shot);
  if (resumeGrace > 0 && !paused && (resumeGrace -= dt) <= 0) D.mobile.regrip?.(null);
  // 8. the opening (it may place the rig: then the world poses follow at once)
  if (G.state === "intro") { portal.update(dt, G.time, G.frame, inp); toWorld(inp); }
  // 9. aim and fire
  if (!paused && (G.state === "play" || G.state === "intro")) aimAndFire(dt, inp);
  // 10. the body follows the head, then the physics substeps
  if (G.state === "intro") {
    P.pos.x = inp.head.pos.x; P.pos.y = city.start.y; P.pos.z = inp.head.pos.z;
    P.vel.x = P.vel.y = P.vel.z = 0;
  } else if (G.state === "play") couple(inp);
  if (!paused && (G.state === "play" || G.state === "intro")) physics(dt, inp);
  // 11. events
  drainEvents();
  if (G.state === "play" && !paused) actionFrame(dt, inp);
  // 12. turning, the rig, world poses again
  let yawDelta = 0;
  if (G.state === "play") {
    // A headset never yaws to follow a swing. The stick snap or smooth turn still does: that is the player.
    const xrPlay = isXR() || inp.mode === "xr";
    const turn = inp.mode === "desktop" && !xrPlay ? inp.turn : comfort.turn(inp, dt);
    const follow = !xrPlay && inp.easySwing ? phoneFollow(dt, inp) : 0;
    yawDelta = playYaw({ xr: xrPlay, turn, follow });
    G.rigYaw += yawDelta;
    syncRig();
    toWorld(inp);
  } else if (G.state === "intro" && flatOn && !isXR() && inp.mode === "desktop" && inp.turn) {
    // a flat screen looks around the room in the opening: the turn goes to the head, as a headset's would
    const a = introYaw + inp.turn;
    introYaw = Math.atan2(Math.sin(a), Math.cos(a));
  }
  G.prevHeadLocal.copy(hl);
  // 13. the rest of the world
  after(dt, inp, yawDelta);
}

// Phone: in the air at speed, and with no drag or tilt for a moment, the view turns toward where you fly and looks a
// little up, where the next buildings to swing from are. Returns the yaw to add this frame.
function phoneFollow(dt, inp) {
  const F = PHONE.follow, v = P.vel, hs = Math.hypot(v.x, v.z);
  if (!flatcam.firstPerson && verseMode() === "full" && D.mobile.idle() >= F.idle &&
      (zip?.intercept || (jobs.active?.data?.crew && P.pos.y < 5 && !P.wall && hs < F.speed))) {
    // Hold the street in the frame on vertical approaches and lift the
    // horizon before impact so the next opponent is already visible.
    const gaze = -.24 - .78 * clamp((P.pos.y - 4) / 28, 0, 1);
    D.nudgePitch((gaze-inp.pitch) * (1-Math.exp(-5*dt)));
    return 0;
  }
  if (P.onGround || P.wall || hs < F.speed || D.mobile.idle() < F.idle) return 0;
  const want = Math.atan2(-v.x, -v.z), now = G.rigYaw + yawOfQuat(inp.head.local.quat);
  const diff = Math.atan2(Math.sin(want - now), Math.cos(want - now));
  // Blend assistance back after manual aim and cap the angular rate near a reversal.
  const blend = clamp((D.mobile.idle() - F.idle) * 3, 0, 1) * clamp((hs - F.speed) / 3, 0, 1);
  const chase = !flatcam.firstPerson && !picker.specialNear && verseMode() === "full";
  // Keep the next rooftops in sight over a crest. Follow descents more
  // than climbs so the lens never pitches skyward on a quick re-catch.
  const height = clamp((P.pos.y - 70) / 76, 0, 1);
  const travel = Math.atan2(v.y, Math.max(16,hs));
  const street = clamp(travel * .74, -.78, .2);
  const aerial = clamp(-.58 + travel * (v.y < 0 ? .51 : .23), -.88, .03);
  let gaze = chase ? street + (aerial - street) * height : F.pitch;
  const firstHook = chase && P.pos.y > 175 && P.pos.x > -30 && P.ropes.some(r => r.state === "attached" && r.target.id === city.cranes[0]?.id);
  if (firstHook) {
    // Reveal the trolley, then look through the bottom of the swing.
    // Easing out before crossing overhead avoids a sudden pitch reversal.
    const lead = clamp((P.pos.x + 30) / 11,0,1);
    gaze += (.38 - gaze) * lead * lead * (3 - 2 * lead);
  } else if (chase && descent() && v.y < 0) {
    const hook = hoistAhead();
    if (hook) gaze = clamp(Math.atan2(hook.y - P.pos.y, Math.hypot(hook.x - P.pos.x, hook.z - P.pos.z)) - .28, -.98, -.3);
  }
  const rate = firstHook ? 5.8 : chase ? 3.2 : F.pitchRate;
  const pitchChange = (gaze - inp.pitch) * (1 - Math.exp(-rate * dt * blend));
  D.nudgePitch(clamp(pitchChange,-2.2*dt,2.2*dt));
  return clamp(diff * (1 - Math.exp(-F.yawRate * dt * blend)), -2.4 * dt, 2.4 * dt);
}

// Title: build the city under the loading bar and fly the attract camera.
function tickTitle(dt) {
  buildView();
  if (!shot) attract(G.time, dt);
  view.update(dt, G.time, camera.position);
}
function buildView() {
  if (G.viewDone) return;
  G.viewDone = !!view.build(PERF.buildBudgetMs);
  loadBar(G.viewDone ? 1 : typeof view.progress === "number" ? view.progress : 0);
  if (G.viewDone) { loadRing.visible = false; window.swingLaunch?.ready(); }
}

// Coupling (spec §6): on the ground the body follows the head; in the air the head leans freely.
function couple(inp) {
  const hl = inp.head.local.pos, pv = G.prevHeadLocal;
  if (!P.onGround) return;
  const dx = hl.x - pv.x, dz = hl.z - pv.z;
  if (dx * dx + dz * dz <= 0.25) {
    G.bodyLocal.x += dx; G.bodyLocal.z += dz;
    rotY(G.rigYaw, dx, dz, T);
    P.pos.x += T.x; P.pos.z += T.z;
  } else { G.bodyLocal.x = hl.x; G.bodyLocal.z = hl.z; }
}

// 9. Every connected hand with an idle rope aims (that drives its reticle). In flat play the picker (target.js) has marked one
// target and both hands aim at it: a mouse or pad press fires at it, and a phone tap goes through the tap rules. A held press
// still fires if a target shows up within SWING.fireHold; with none it is a dry fire along the view. A test aim override on a hand
// wins: for that hand ropes.aim decides, as before.
const latch = [false, false], realWait = [false, false], swingCool = [0, 0], otherHeld = [false, false];
let easyAvoid = -1;
let noneAt = -99;
const PICK_OPTS = { avoidBid: -1 }; // reused: the options of the second pick when both swing inputs go down in one frame
const PHONE_DIR = new THREE.Vector3(), PROJ = { x: 0, y: 0, depth: 0, behind: false, inView: false };
// Flat play never aims the web. Holding swing takes a point 10 body-heights ahead and 12 up, clamped to 16;
// a building within 6 snaps; with none, the rope takes that sky point. A test aim (G.test.aimAt) and a headset
// still use the old ray. A new web waits 150 ms after the last one let go.
let easyDx = 0, easyDz = -1;
const CAM = { cam: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, fov: 70, aspect: 1 };
function fillCam() {
  const c = camera.position;
  CAM.cam.x = c.x; CAM.cam.y = c.y; CAM.cam.z = c.z;
  CAM.yaw = flatcam ? flatcam.yaw : G.rigYaw; CAM.pitch = flatcam ? flatcam.pitch : 0; CAM.fov = camera.fov; CAM.aspect = camera.aspect;
  return CAM;
}
function easyDir() {
  easyDx = P.vel.x; easyDz = P.vel.z;
  if (Math.hypot(easyDx, easyDz) < 1) {
    const yaw = G.rigYaw + yawOfQuat(G.input.head.local.quat);
    easyDx = -Math.sin(yaw); easyDz = -Math.cos(yaw);
  }
}
function bodyH() { return (P.cfg && P.cfg.bodyH) || SWING.bodyH; }
// The mission card's goal, when the aim is already on it and it sits within `limit` metres of the chest.
function goalNear(res, limit) {
  const goal = game && game.progress && game.progress.goal;
  if (!goal || goal.x == null || !res || !res.valid) return false;
  const d = Math.hypot(goal.x - P.pos.x, (goal.y || 0) - (P.pos.y + P.chest), goal.z - P.pos.z);
  if (!(d <= limit) || d < 1) return false;
  return Math.hypot(res.x - goal.x, res.y - (goal.y == null ? res.y : goal.y), res.z - goal.z) < 15;
}
// A tutorial or mission target within 16h, or the gold ring while the picker still has it in range.
// Those shots fly the aimed cup. An easy web would land at once and cap the rope at 16h.
function markedCup() {
  if (!pickerOn) return false;
  const res = picker.result();
  if (!res || !res.valid || res.same) return false;
  if (res.kind === "ring") return true;
  const cap = 16 * bodyH();
  return res.dist <= cap && (res.special || res.prio || goalNear(res, cap));
}
function aimCopy(a) {
  return { x: a.x, y: a.y, z: a.z, nx: a.nx, ny: a.ny, nz: a.nz, tag: a.tag, id: a.id, bid: a.bid, easy: true, easyH: a.easyH, sky: !!a.sky, valid: true, same: false, special: false };
}
// A building the hero can hang under: the rope is the real distance, and the bottom of that arc stays 1.5 body-heights up.
function canHang(a) {
  if (!a || a.sky || a.tag !== "building") return false;
  const H = a.easyH || SWING.bodyH;
  const d = Math.hypot(a.x - P.pos.x, a.y - (P.pos.y + P.chest), a.z - P.pos.z);
  const gy = city.isWater(P.pos.x, P.pos.z) ? 0 : city.groundY(P.pos.x, P.pos.z);
  return d <= a.y - P.chest - (gy + 1.5 * H);
}
function playerEasy(avoid, pick) {
  easyDir();
  // mission or ring within 16h is the aimed cup (markedCup). A building within 6h is the first
  // sky alternative. The wider samples still prefer a real building over sky. Sky is last, and
  // easyAnchor keeps that point inside 16h of the chest.
  const tries = [{}, { up: 8, ahead: 20, reach: 10 }, { up: 4, ahead: 34, reach: 16 }];
  let sky = null;
  for (let t = 0; t < tries.length; t++) {
    const opt = avoid != null && avoid >= 0 ? { ...tries[t], avoid } : (t ? tries[t] : undefined);
    const a = easyAnchor(P, easyDx, easyDz, opt);
    if (!a) continue;
    if (a.sky) { if (!sky) sky = aimCopy(a); continue; }
    if (!(avoid != null && a.bid === avoid)) return { ...aimCopy(a), easy: canHang(a) };
  }
  if (pick !== false && pickerOn) {
    const res = picker.pick(TCTX, { avoidBid: avoid ?? -1 });
    if (res && res.valid && res.tag === "building" && res.bid !== avoid) {
      const copy = aimCopy(res);
      if (copy.easyH == null) copy.easyH = (P.cfg && P.cfg.bodyH) || SWING.bodyH;
      copy.easy = canHang(copy);
      return copy;
    }
  }
  return sky ? { ...sky, easy: true } : null;
}
// On the swing pad, pick a high anchor close enough to complete the arc
// before reaching the next block. A low face drags the rider across a roof.
// Aimed taps, special targets and the wall controls still use the city picker.
function pursuit() {
  const job = jobs?.active;
  if (job?.type !== "sludge" || job.data.crew || flatcam.firstPerson || driving) return null;
  return job.data.runner;
}
function hoistAhead(avoid) {
  if (!onDeck && (!pursuit() || P.pos.y < 78 || P.wall)) return null;
  easyDir();
  const speed = Math.hypot(easyDx, easyDz);
  for (const c of city.cranes) {
    const dx = c.x - P.pos.x, dy = c.y - P.pos.y - P.chest, dz = c.z - P.pos.z;
    const span = Math.hypot(dx, dz);
    if (c.bid === avoid || span < 8 || span > 56 || dy < -40 || dy > 36 ||
        dx * easyDx + dz * easyDz < span * speed * .83) continue;
    const hit = city.raycast(P.pos.x, P.pos.y + P.chest, P.pos.z, dx, dy, dz, Math.hypot(span, dy), LINE);
    if (!hit || hit.collider.id === c.id) return c;
  }
  return null;
}
function padAnchor(avoid, hook = hoistAhead(avoid)) {
  if (hook) return { ...hook, valid:true, pad:true, tag:"building", nx:0, ny:-1, nz:0 };
  easyDir();
  const H = bodyH(), ahead = onDeck ? 12 : P.onGround ? 7 : 10, up = onDeck ? 12 : 13;
  const a = aimCopy(easyAnchor(P, easyDx, easyDz, { ahead, up, reach: 5, avoid }));
  const h = a.y - P.pos.y - P.chest;
  const span = Math.hypot(a.x - P.pos.x, a.z - P.pos.z);
  if (h < 8 * H || span > 1.1 * h) {
    const scale = H / Math.max(.01, Math.hypot(easyDx, easyDz));
    Object.assign(a, { x: P.pos.x + easyDx * ahead * scale, y: P.pos.y + up * H, z: P.pos.z + easyDz * ahead * scale,
      nx: 0, ny: -1, nz: 0, tag: "sky", id: "sky", bid: -1, sky: true });
  }
  // Use the real distance and reel in smoothly on takeoff. armEasy would
  // snap the initial length to the roof clearance in a single substep.
  a.easy = false;
  a.pad = true;
  return a;
}
function interceptShot() {
  const t = !zip?.intercept && runnerCatch();
  if (!t) return null;
  return { ...t.pos, tag:t.tag, id:t.id, valid:true, special:true, nx:0, ny:1, nz:0 };
}
function touchAnchor(i, h, inp, assist) {
  if (!ov.aim[i] && inp.phonePad === i && !flatcam.firstPerson) {
    const shot = interceptShot();
    if (shot) return shot;
  }
  if (onDeck && !ov.aim[i] && !flatcam.firstPerson) return padAnchor(otherWeb(i));
  if (!assist) return phoneAim(i, h, inp);
  const avoid = otherWeb(i);
  return inp.phonePad === i ? padAnchor(avoid) : playerEasy(avoid);
}
// The building the other rope already holds, or the one this frame's first shot just took.
function otherWeb(i) {
  const held = ropeBid(P.ropes[1 - i]);
  if (held != null && held >= 0) return held;
  return i === 1 && easyAvoid >= 0 ? easyAvoid : undefined;
}
// A thumb can start the catch a fraction early during a 40 m/s dive.
// Remember intent only. Still test live range and sight on the firing frame.
let queuedCatch = null;
function bufferCatch(i, tap, dt, inp) {
  if (tap) queuedCatch = null;
  if (zip?.intercept || ov.aim[i] || !inp.easySwing) return false;
  const g = pursuit();
  if (tap && inp.phonePad === i && g && !P.wall && !inp.phoneSteer && P.vel.y < -16 &&
      P.ropes.every(r => r.state === "idle") && Math.hypot(g.x-P.pos.x,g.z-P.pos.z) < 33 &&
      P.pos.y > 80 && P.pos.y < TARGET.special.tapRange - P.vel.y * .72) {
    queuedCatch = { side:i, runner:g, left:.8 };
  }
  if (queuedCatch?.side !== i) return false;
  if (!g || queuedCatch.runner !== g || P.onGround || P.wall || P.dead) { queuedCatch = null; return false; }
  const shot = interceptShot();
  if (!shot && !inp.phoneSteer && (queuedCatch.left -= dt) > 0) return true;
  queuedCatch = null;
  if (!shot && !phoneHeld(i)) return false;
  shoot(i,inp.hands[i],shot || padAnchor(otherWeb(i)));
  return true;
}
function aimAndFire(dt, inp) {
  if (driving) return;
  easyAvoid = -1;
  for (let i = 0; i < 2; i++) {
    if (swingCool[i] > 0) swingCool[i] = Math.max(0, swingCool[i] - dt);
    const h = inp.hands[i], r = P.ropes[i];
    // a goon in reach: the swing input punches (punch, punch, kick) instead of firing a rope
    const tap = tapped(inp, i);
    // Repeated pad taps during a committed intercept keep the same line.
    // A drag, manual cast, jump or glide can still break the approach.
    if (tap && (zip?.intercept || P.ropes.some(q => q.state === "flying" && q.target?.tag === "goon")) &&
        inp.phonePad === i && !ov.aim[i]) continue;
    if (tap && resumeGrace > 0 && r.state === "attached" && inp.phonePad === i) {
      resumeGrace = 0;
      continue;
    }
    if (actionOn() && G.state === "play" && (inp.easySwing ? tap : h.triggerDown) && tryAttack()) { h.triggerDown = false; fireWait[i] = 0; continue; }
    // Chase view, no test aim, not on a wall: a held swing takes the auto anchor. A phone tap still
    // aims (the building under the finger). A finger that holds the right half does not. First person
    // keeps the crosshair. A headset and G.test.aimAt keep the old ray.
    // A goon in reach makes this button a punch. An easy web here would carry the hero off the fight.
    const melee = actionOn() && combat.inReach(heroFight());
    let useEasy = flatOn && !isXR() && G.state === "play" && !ov.aim[i] && !P.wall && !melee
      && !(pickerOn && picker.result()?.special)
      && !(flatcam && flatcam.firstPerson)
      && (!inp.easySwing || inp.phonePad === i || inp.phoneHeld?.[i]);
    // Mouse and pad: a tutorial or mission target within 16h, and the gold ring while it is in range, keep the aimed cup.
    // A 6h building still takes the easy web. Over open water an empty 6h ball stays sky, even when the aim can still
    // see a building across the shore. Over the city, that same empty ball uses the aimed building, and on the ground
    // with nothing aimed the cup dry-fires.
    const hook = useEasy && !inp.easySwing && (h.triggerDown || fireWait[i] > 0) && hoistAhead(otherWeb(i));
    if (useEasy && !inp.easySwing && !onDeck && !hook) {
      if (markedCup()) useEasy = false;
      else {
        const found = playerEasy(undefined, false);
        if (!found || found.sky) {
          const res = pickerOn ? picker.result() : null;
          const openWater = !P.onGround && P.city.isWater(P.pos.x, P.pos.z);
          if (!openWater && ((res && res.valid && !res.same) || P.onGround)) useEasy = false;
        }
      }
    }
    // phone: a tap on a side with that side's rope out moves it to the tapped building, or the next one ahead: one tap, one swing,
    // with no let-go between. With nothing new in reach the rope stays. A tap while the cup still flies (0.3 s at most) does
    // nothing: a new shot would cancel the cup before it lands.
    if ((tap || queuedCatch?.side === i) && !ui.blocking(i) && bufferCatch(i,tap,dt,inp)) continue;
    if (tap && r.state !== "idle") {
      if (r.state === "flying") continue;
      const next = touchAnchor(i, h, inp, useEasy);
      if (next?.valid && !next.same && !ui.blocking(i) && !(next.easy && swingCool[i] > 0)) shoot(i, h, next);
      else D.mobile.miss(i, true);
      continue;
    }
    if (tap && h.connected && !ui.blocking(i)) {
      const a = (lastAim[i] = touchAnchor(i, h, inp, useEasy));
      D.mobile.target(!!a?.valid && !a.same, false);
      // only the building the other rope holds is in reach: that rope stays, and this plunger stays home.
      // an easy web that just let go waits out its 150 ms before the next one
      if (a?.easy && swingCool[i] > 0) { fireWait[i] = 0; continue; }
      if (a?.valid && !a.same) shoot(i, h, a); else if (a?.same) D.mobile.miss(i, false, true); else dryFire(i, h, PHONE_DIR);
      fireWait[i] = 0;
      continue;
    }
    if (!h.connected || r.state !== "idle") {
      // "toggle" hold (a pause option): the next press lets go instead of the trigger opening
      if (r.state !== "idle" && h.triggerDown && settings.hold === "toggle") toggled[i] = false;
      lastAim[i] = null; fireWait[i] = 0; realWait[i] = false;
      continue;
    }
    latch[i] = false; // an idle rope has nothing to keep
    // easy swing only looks for an anchor on the press. The reticle still follows the aim, so the ring and the world mark agree.
    if (useEasy && !h.triggerDown && fireWait[i] <= 0) { ropes.aim(i, h.aimPos, h.aimDir, P.vel); lastAim[i] = null; continue; }
    const pk = pickerOn && !ov.aim[i] && !useEasy;
    let a;
    const intercept = !inp.easySwing && pickerOn && !ov.aim[i] && !flatcam.firstPerson && (h.triggerDown || fireWait[i] > 0) && interceptShot();
    if (intercept) a = intercept;
    else if (useEasy) a = onDeck || hook ? padAnchor(otherWeb(i),hook) : playerEasy(otherWeb(i));
    else if (pk) { ropes.aim(i, h.aimPos, h.aimDir, P.vel); a = picker.result(); } // the reticle follows the aim; the picker decides
    else a = ropes.aim(i, h.aimPos, h.aimDir, P.vel);
    lastAim[i] = a;
    const blocked = ui.blocking(i), cooling = !!(a && a.easy && swingCool[i] > 0);
    const ok = !!a && a.valid && !blocked && !cooling && !(inp.easySwing && a.same);
    if (inp.easySwing && i === 1) D.mobile.target(ok, false);
    if (handFiresRope(h) && !blocked) {
      if (ok) {
        const bid = a.bid;
        shoot(i, h, a);
        // The other hand fires in this same frame (two swing inputs went down together). The picker learns of this rope only next
        // frame, so ask it again for a building that does not hold it. pick() rewrites the result in place: after shoot, never in it.
        // An easy web has the same rule: the second shot this frame skips the building the first just took.
        if (useEasy && i === 0 && bid >= 0) easyAvoid = bid;
        if (pk && i === 0 && bid >= 0 && handFiresRope(inp.hands[1]) && P.ropes[1].state === "idle") { PICK_OPTS.avoidBid = bid; picker.pick(TCTX, PICK_OPTS); }
      } else { fireWait[i] = SWING.fireHold; realWait[i] = !!h.swingDown; }
    } else if (fireWait[i] > 0) {
      if (blocked) fireWait[i] = 0;
      else if (ok && h.holding) { shoot(i, h, a); fireWait[i] = 0; }
      else if (!h.holding || (fireWait[i] -= dt) <= 0) {
        dryFire(i, h, pk ? flatcam.forward : null);
        if (pk && !inp.easySwing) noBuilding();
        fireWait[i] = 0; realWait[i] = false;
      }
    }
  }
}
// a phone tap on side i (0 the left half of the screen, 1 the right) this frame
const tapped = (inp, i) => !!(inp.easySwing && inp.phoneFire && inp.phoneFire[i]);
// "No building to swing from here", at most once every 10 s (a mouse or a pad; the phone dims its SWING button)
function noBuilding() {
  if (G.time - noneAt < TARGET.noneLine) return;
  noneAt = G.time;
  ui.say("No building to swing from here. Face the city, or step off the edge.", 4);
}
// A phone shot: the tap rules of the picker (a clog or pipe near the tapped ray, the exact point, the marked target, a search that
// leans toward the tap). A test aim override on the hand acts as a tap at that point. The result says same when only the building
// that holds the rope qualifies: the rope stays. PHONE_DIR is the way a dry fire flies.
function phoneAim(i, h, inp) {
  const o = ov.aim[i], ray = o ? pointRay(o, h.aimPos) : inp.phoneAim && inp.phoneAim[i] ? tapRay(inp.phoneAim[i].x, inp.phoneAim[i].y) : null;
  if (ray) PHONE_DIR.set(ray.dx, ray.dy, ray.dz); else PHONE_DIR.copy(flatcam.forward);
  return pickerOn ? picker.tap(TCTX, ray, null) : null;
}
// A swing from a wall in third person turns the view toward the swing when the target is off the screen or behind the camera
function turnToSwing(a) {
  project(TCTX, a.x, a.y, a.z, PROJ);
  if (PROJ.behind || Math.abs(PROJ.x) > 1 || Math.abs(PROJ.y) > 1) flatcam.turnTo(Math.atan2(-(a.x - P.pos.x), -(a.z - P.pos.z)));
}
const LINE = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, collider: null };
function handOrigin(i, h) {
  if (flatOn && !isXR() && flatcam && flatcam.opacity > 0.5 && hero) {
    const p = hero.hand(i);
    if (p && Number.isFinite(p.x)) return p;
  }
  return h.aimPos;
}
// The face the gold ring is painted on, while that lesson is still the target.
function ringFace() {
  if (!game || !game.progress || game.progress.tutorial !== 0 || !city || !city.goldRing) return null;
  const g = city.goldRing;
  const hit = city.raycast(g.x + (g.nx || 0) * 0.6, g.y + (g.ny || 0) * 0.6, g.z + (g.nz || 0) * 0.6, -(g.nx || 0), -(g.ny || 0), -(g.nz || 0), 2, LINE);
  if (!hit || !hit.collider) return null;
  return { x: hit.x, y: hit.y, z: hit.z, nx: hit.nx, ny: hit.ny, nz: hit.nz, tag: hit.collider.tag || "building", id: hit.collider.id, bid: bidOf(hit.collider), easy: false, easyH: bodyH(), sky: false, valid: true, same: false, special: false };
}
function otherAnchor(i) {
  const o = P.ropes[1 - i];
  if (!o || (o.state !== "attached" && o.state !== "flying")) return null;
  return o.anchor;
}
function sameSpot(a, b) {
  return !!(b && Math.abs(a.x - b.x) < 1.5 && Math.abs(a.y - b.y) < 1.5 && Math.abs(a.z - b.z) < 1.5);
}
// Fire-time order: the ring face within 16 body-heights, then the aimed point, then a building, then sky.
// A blocked line is skipped. While the lesson is on, the ring tower past 16 body-heights is skipped. Sky is capped there.
// Any other clear building, including the one the aim already chose, keeps its real distance. The other hand does not copy the same point.
function clearAnchor(i, h, proposed) {
  const from = handOrigin(i, h), cap = 16 * bodyH(), held = otherAnchor(i);
  const ring = ringFace();
  if (ring) {
    const dx = ring.x - from.x, dy = ring.y - from.y, dz = ring.z - from.z, d = Math.hypot(dx, dy, dz);
    const blocked = d > 1.2 && d <= cap + 1e-3 && city.raycast(from.x, from.y, from.z, dx, dy, dz, d - 0.6, LINE);
    if (d <= cap + 1e-3 && d > 0.05 && !blocked && !sameSpot(ring, held)) return ring;
  }
  const list = [];
  // The far ring face is not a candidate. The loop below also skips any other point on the ring tower past 16 body-heights.
  const farRing = ring && proposed && proposed.id === ring.id && Math.abs(proposed.x - ring.x) < 1 && Math.abs(proposed.y - ring.y) < 2;
  if (proposed && proposed.valid && !farRing) list.push(proposed);
  const near = playerEasy(otherWeb(i), false);
  if (near && !near.sky) list.push(near);
  easyDir();
  // easyDir can be a velocity. Normalize it before measuring in body
  // heights, then reserve room for the trailing wrist during an aerial pose.
  const H = bodyH(), forward = 10 * H / Math.max(.01, Math.hypot(easyDx, easyDz));
  const cx = P.pos.x, cy = P.pos.y + P.chest, cz = P.pos.z;
  const vx = easyDx * forward, vy = 12 * H - P.chest, vz = easyDz * forward;
  const reach = cap - Math.hypot(from.x - cx, from.y - cy, from.z - cz);
  const k = clamp(reach / Math.hypot(vx, vy, vz), 0, 1);
  const sx = cx + vx * k, sy = cy + vy * k, sz = cz + vz * k;
  list.push({ x: sx, y: sy, z: sz, nx: 0, ny: -1, nz: 0, tag: "sky", id: "sky", bid: -1, easy: true, easyH: H, sky: true, valid: true, same: false, special: false });
  const seen = new Set();
  let clipped = null;
  for (const a of list) {
    if (sameSpot(a, held)) continue;
    const key = (a.tag || "") + ":" + a.id + ":" + Math.round(a.x * 2) + ":" + Math.round(a.y * 2) + ":" + Math.round(a.z * 2);
    if (seen.has(key)) continue;
    seen.add(key);
    const dx = a.x - from.x, dy = a.y - from.y, dz = a.z - from.z, d = Math.hypot(dx, dy, dz);
    if ((a.sky || (ring && a.id === ring.id)) && d > cap + 1e-3) continue;
    const blocked = d > 1.2 && city.raycast(from.x, from.y, from.z, dx, dy, dz, d - 0.6, LINE);
    if (!blocked) return a;
    if (!clipped) clipped = a;
  }
  return clipped;
}
function shoot(i, h, a) {
  // Phone taps keep the picker's own aim. The fire-time line check is the mouse and pad swing.
  if (flatOn && !isXR() && !ov.aim[i] && !G.input.easySwing && !a.pad && !a.special) {
    const pick = clearAnchor(i, h, a);
    if (!pick) { dryFire(i, h, h.aimDir); return; }
    a = pick;
  }
  const phone = G.input.easySwing, real = !phone && !!(h.swingDown || realWait[i]);
  realWait[i] = false;
  if (flatOn && !isXR() && pickerOn && P.wall && flatcam.opacity > 0.5 && (phone || real)) turnToSwing(a); // before fire: it lets go of the wall. A headset does not turn the view.
  firePerch[i] = heroFight().perch; // a rope fired from a roof or a wall: the takedown is judged from here, not where the cup lands
  otherHeld[i] = P.ropes[1 - i].state === "attached";
  fire(P, i, h.aimPos, a);
  if (a.easy) armEasy(P.ropes[i], a.easyH);
  if (a.pad) P.ropes[i].flyDur = 0;
  toggled[i] = true;
  if (phone) { firedAt[i] = G.time; handoffT[i] = -1; firedPair[i] = !!(G.input.phonePair && G.input.phonePair[i]); } // a rope thrown again is not the one that lets go
  latch[i] = real; // a real press keeps the cup in flight, and earns the kick
  if (real) picker.fired(i);
  if (phone && P.onGround) {
    // Launch only after a valid attach target is found. A miss never jumps off a roof.
    G.input.jumpDown = true;
    const dx = a.x - P.pos.x, dz = a.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > .01) { P.vel.x += dx / d * 5; P.vel.z += dz / d * 5; }
  } else if (real && DESKTOP.hop > 0 && P.onGround && !a.special && flatOn) {
    // a hop off the roof toward the target (a tuning value: it starts at 0)
    G.input.jumpDown = true;
    const dx = a.x - P.pos.x, dz = a.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > .01) { P.vel.x += dx / d * DESKTOP.hop; P.vel.z += dz / d * DESKTOP.hop; }
    pushRing({ type: "hop", side: i, speed: DESKTOP.hop });
  }
  audio.sfx("fire", { pos: h.aimPos });
  haptic(i, 0.2, 20);
  pushRing({ type: "fire", side: i, target: { tag: a.tag, id: a.id } });
  if (!G.input.easySwing && !a.pad) wordAtHand("THWIP", i);
}
function dryFire(i, h, dir) {
  if (G.input.easySwing) D.mobile.miss(i);
  ropes.dryFire(i, h.aimPos, dir || h.aimDir);
  audio.sfx("dry", { pos: h.aimPos });
  haptic(i, 0.15, 30);
  pushRing({ type: "dry", side: i });
}

// 10. n = ceil(dt / fixedDt) equal substeps (no accumulator, so no judder between frames).
function physics(dt, inp) {
  if (driving) return; // in a car the car moves the body (actionFrame)
  const n = Math.min(SWING.maxSubsteps, Math.max(1, Math.ceil(dt / SWING.fixedDt - 1e-9))), h = dt / n;
  const intro = G.state === "intro";
  // move: the stick (or WASD) relative to where the head looks, flattened
  const yaw = G.rigYaw + yawOfQuat(inp.head.local.quat), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  let mx = 0, mz = 0;
  if (!intro) { mx = -fz * inp.move.x + fx * inp.move.y; mz = fx * inp.move.x + fz * inp.move.y; }
  const ml = Math.sqrt(mx * mx + mz * mz);
  if (ml > 1) { mx /= ml; mz /= ml; }
  physIn.move.x = mx; physIn.move.z = mz;
  physIn.forward = !intro && inp.move.y > 0.2;
  // on a wall: W/S (or the phone's arrows) climb, and A/D go along it, toward the view's right
  physIn.climb.up = intro ? 0 : inp.move.y;
  physIn.climb.x = intro ? 0 : -fz * inp.move.x; physIn.climb.z = intro ? 0 : fx * inp.move.x;
  fightKeys(inp, mx, mz);
  zipFrame(dt);
  // desktop Space: a jump on the ground or off a wall, a yank on every rope in the air
  const airYank = inp.mode === "desktop" && inp.jumpDown && !P.onGround && !P.wall;
  physIn.jump = !intro && inp.jumpDown && !airYank;
  // the glide: jump held (pad A, the phone's GLIDE button) in the air with no rope out; physics waits a moment after the take-off
  physIn.glide = !intro && flatOn && !isXR() && G.state === "play" && !P.onGround && !P.wall && (!!inp.jumpHeld || !!actHud.touch.glide);
  if (physIn.glide && !P.gliding && G.time - glideAt > 3 && P.ropes[0].state !== "attached" && P.ropes[1].state !== "attached") { glideAt = G.time; wordAhead("WHOOSH", P.pos, 5, 1.2, 1); }
  for (let i = 0; i < 2; i++) {
    const src = inp.hands[i], o = physIn.hands[i];
    o.pos.x = src.gripPos.x; o.pos.y = src.gripPos.y; o.pos.z = src.gripPos.z;
    // velRel is tracking space; physics dots it with world directions, so turn it by the rig's yaw
    rotY(G.rigYaw, src.velRel.x, src.velRel.z, T);
    o.velRel.x = T.x; o.velRel.y = src.velRel.y; o.velRel.z = T.z;
    o.yank = airYank ? Math.max(src.yank, 2.5) : src.yank;
    const r = P.ropes[i];
    const autoPull = inp.easySwing && src.holding && r.state === "attached" && r.len > 14 && !r.sticky && r.tension < .65;
    o.grip = Math.max(src.grip, autoPull ? .72 : 0);
    // a phone rope on a clog or a pipe pumps by itself (physics lets one yank through per cooldown)
    if (inp.easySwing && src.holding && r.state === "attached" && SPECIAL_TAGS[r.target.tag]) o.yank = Math.max(o.yank, PHONE.pumpYank);
    // the cup of a real press always lands: while it flies the rope stays held, and after it lands the rope follows the button
    o.holding = (!inp.easySwing && settings.hold === "toggle" ? toggled[i] && P.ropes[i].state !== "idle" : src.holding) || resumeGrace > 0 || (r.state === "flying" && (latch[i] || CATCH_TAGS[r.target.tag]));
    // Snap cares about the button or the finger, not a phone tap's latch. A tap keeps the rope out (holding) until it lets go by itself, and that rope can still snap.
    o.pressed = resumeGrace > 0 || (inp.easySwing ? !!(inp.phoneHeld && inp.phoneHeld[i]) : !!src.holding);
    o.reeling = false;
  }
  // flat play: Shift sprints on the ground with no rope out, while the energy lasts; a landing from a dive rolls
  sprintFrame(dt, inp, ml);
  physIn.sprint = sprinting;
  P.rollReady = flatOn && !isXR() && hero.diving;
  P.face = HERO_FACE; HERO_FACE.x = -Math.sin(hero.yaw || 0); HERO_FACE.z = -Math.cos(hero.yaw || 0);
  const wasGround = P.onGround;
  // a phone finger that held a rope lifted: the rope lets go with its fling before physics drops it (the hand holds no more)
  if (!intro && inp.easySwing) {
    for (let i = 0; i < 2; i++) phoneLift(i);
    const line = P.ropes[inp.phonePad];
    if (inp.phoneSteer && !P.wall && !P.onGround && line?.state === "attached" &&
        !line.sticky && !SPECIAL_TAGS[line.target.tag]) {
      // Rotate the current horizontal momentum. Steering stays effective
      // even above the walking speed cap, with no added forward impulse.
      const v = P.vel, angle = inp.phoneSteer * 1.13 * dt;
      const c = Math.cos(angle), s = Math.sin(angle), x = v.x;
      v.x = x*c - v.z*s;
      v.z = x*s + v.z*c;
    }
  }
  for (let k = 0; k < n; k++) step(P, h, physIn);
  if (!intro && inp.easySwing) phoneRelease(dt);
  if (!intro && !wasGround && P.onGround && !P.dead) {
    // landing: the body goes under the head, in the same frame, so the camera does not move
    const hl = inp.head.local.pos;
    rotY(G.rigYaw, hl.x - G.bodyLocal.x, hl.z - G.bodyLocal.z, T);
    P.pos.x += T.x; P.pos.z += T.z;
    G.bodyLocal.x = hl.x; G.bodyLocal.z = hl.z;
  }
}

// Phone: a rope lets go by itself once you swing past the bottom of the arc, and flings you on. Each plunger keeps its own clock.
// When a new plunger catches, the other one lets go PHONE.handoff s later (no fling: the new rope carries the swing), so taps on
// alternate sides chain from building to building. Two plungers thrown within PHONE.pair s of each other hold together.
const phoneRopeT = [0, 0], phoneGroundT = [0, 0], phoneSlowT = [0, 0], handoffT = [-1, -1], firedAt = [-99, -99];
const moves = createFlightMoves();
let showingLaunch = false, chain = 0, praiseUntil = 0;
const launchCue = $("#launchCue"), praise = $("#launchPraise");
const trickNames = { flip: "Flip", dive: "Dive", twist: "Corkscrew", stretch: "Boost" };
const launchNeedle = $("#launchNeedle"), launchLabel = launchCue.querySelector("span");
function showLaunch(on, rope) {
  const meter = rope?.state === "attached" && !P.onGround && !rope.sticky && !SPECIAL_TAGS[rope.target.tag];
  const visible = on || !!meter;
  if (launchCue.hidden === visible) launchCue.hidden = !visible;
  if (meter) {
    // Signed travel past vertical, on the same angle scale as releaseWindow.
    const a = rope.anchor, dx = P.pos.x - a.x, dz = P.pos.z - a.z;
    const angle = Math.atan2(Math.hypot(dx, dz), a.y - P.pos.y - P.chest);
    const away = dx * P.vel.x + dz * P.vel.z > 0;
    const progress = arcProgress(away ? angle : -angle, TARGET.cue.from * DEG, TARGET.cue.to * DEG);
    drawNeedle(launchNeedle, progress);
  } else if (on) drawNeedle(launchNeedle, .82);
  if (on !== showingLaunch) {
    showingLaunch = on;
    launchCue.classList.toggle("ready", on);
    launchLabel.textContent = on ? "Release!" : "Hold";
    $("#phoneControls")?.classList.toggle("gold", on);
  }
  if (!praise.hidden && (visible || !flatOn || G.state !== "play" || G.time > praiseUntil)) praise.hidden = true;
}
function launchResult(perfect, trick) {
  if (!perfect) { chain = 0; return; }
  chain++;
  if (chain > store.get("skyline.best", 0)) store.set("skyline.best", chain);
  if (settings.cue === false) return;
  praise.textContent = (chain > 1 ? "Perfect ×" + chain : "Perfect") + " · " + trickNames[trick];
  praiseUntil = G.time + .95;
  praise.hidden = false;
}
let fovKick = 0, climbTold = false;
function phoneRelease(dt) {
  for (let i = 0; i < 2; i++) phoneReleaseRope(i, dt);
}
// a finger that held a plunger down lifted: that rope lets go now, with the fling of an arc's let-go (in the air)
const phoneHeld = (i) => !!(G.input.phoneHeld && G.input.phoneHeld[i]);
function phoneLift(i) {
  if (!(G.input.phoneLetGo && G.input.phoneLetGo[i])) return;
  const r = P.ropes[i];
  if (r.state === "flying") { if (!CATCH_TAGS[r.target.tag]) release(P, i); phoneClear(i); return; }
  if (r.state !== "attached" || r.sticky || SPECIAL_TAGS[r.target.tag]) return;
  pushRing({ type: "letgo", side: i });
  if (P.onGround) { release(P, i); phoneClear(i); return; }
  phoneLetGo(i, false, true);
}
function phoneClear(i) { phoneRopeT[i] = phoneGroundT[i] = phoneSlowT[i] = 0; handoffT[i] = -1; }
function phoneReleaseRope(i, dt) {
  const r = P.ropes[i], R = PHONE.release;
  if (r.state !== "attached" || r.sticky || SPECIAL_TAGS[r.target.tag]) { phoneClear(i); return; }
  // a finger still down has no timer: not the roof, not a stall, not the bottom of the arc
  const held = phoneHeld(i);
  if (held || resumeGrace > 0) { handoffT[i] = -1; return; }
  if (handoffT[i] >= 0 && (handoffT[i] -= dt) <= 0) { release(P, i); phoneClear(i); D.mobile.released(i); pushRing({ type: "handoff", side: i }); return; }
  phoneRopeT[i] += dt;
  if (P.onGround) phoneGroundT[i] += dt; // all the time on roofs since the rope caught: a rope that drags you over them lets go
  phoneSlowT[i] = Math.hypot(P.vel.x, P.vel.y, P.vel.z) < R.stallSpeed ? phoneSlowT[i] + dt : 0;
  // landed on a roof, or hanging still: let go with no fling, so the next tap jumps and swings at once
  if (phoneRopeT[i] >= R.minT && (phoneGroundT[i] >= R.ground || (!held && phoneSlowT[i] >= R.stall))) {
    release(P, i); phoneClear(i); D.mobile.released(i); return;
  }
  if (held || phoneRopeT[i] < R.minT || P.onGround) return;
  const A = r.anchor, cx = P.pos.x - A.x, cy = P.pos.y + P.chest - A.y, cz = P.pos.z - A.z;
  const d = Math.sqrt(cx * cx + cy * cy + cz * cz), v = P.vel;
  if (d < 1e-3) return;
  // past the bottom: rising, and moving away from the point under the anchor
  const away = cx * v.x + cz * v.z > 0 && v.y > 0;
  const past = Math.acos(clamp(-cy / d, -1, 1)) / DEG; // degrees from straight down
  const vault = d < R.close;
  if (!vault && !(away && past >= R.angle) && !(cy > -R.overTop && v.y > 0)) return;
  phoneLetGo(i, vault);
}
// Restrict the dive assist to the high approach along the opening avenue.
function descent() {
  const g = pursuit(), p = P.pos;
  if (!g || p.y < 90 || p.x < -135 || Math.abs(p.z - 110) > 28 || P.wall) return null;
  const v = P.vel;
  return -v.x > .82 * Math.hypot(v.x, v.z) ? g : null;
}
// Keep the launch reward but trade lift for a steepening line into
// the avenue. Air steering and directional tricks always take priority.
function diveToward(g) {
  const v = P.vel, p = P.pos;
  const speed = Math.hypot(v.x, v.y, v.z);
  const dx = Math.min(-20, g.x - p.x - 15), dz = g.z - p.z;
  const run = Math.hypot(dx, dz);
  const horizontal = clamp(speed * run / Math.hypot(run, p.y - 60), 10, 19);
  v.x = dx / run * horizontal;
  v.z = dz / run * horizontal;
  v.y = -Math.sqrt(Math.max(22 ** 2, speed ** 2 - horizontal ** 2));
}
function phoneLetGo(i, vault, manual = false) {
  const perfect = manual && cueAir[i] && G.time-boostAt>=MOVES.release.cool;
  const v = P.vel, R = PHONE.release;
  release(P, i);
  phoneClear(i);
  D.mobile.released(i);
  // the other plunger still holds (a double swing): it carries you on, and flings when it lets go
  if (P.ropes[1 - i].state === "attached") return;
  const f = PHONE.fling;
  const neutral = !vault && !G.input.phoneFlip?.[i] && !G.input.phoneTwist?.[i] && !G.input.phoneSteer;
  // A fast regrip can swing into range on the next crane. The release
  // then transfers the line to the runner instead of boosting past him.
  const transfer = neutral && perfect && P.pos.y > 8 && pursuit() && interceptShot();
  if (transfer) {
    shoot(i,G.input.hands[i],transfer);
    physIn.hands[i].holding = true;
    launchResult(true,"dive");
    boostAt = G.time;
    return;
  }
  const chase = neutral && descent();
  const dive = (manual && G.input.phoneDive?.[i] && !P.wall) || !!chase;
  if (vault) {
    // reeled right up to the anchor (a wall ahead): up and over, on the way you look
    const yaw = G.rigYaw + yawOfQuat(G.input.head.local.quat);
    v.x = -Math.sin(yaw) * f.forward; v.z = -Math.cos(yaw) * f.forward; v.y = Math.max(v.y, 0) + R.vault;
  } else {
    const hs = Math.hypot(v.x, v.z);
    if (hs > 0.5) { v.x += (v.x / hs) * f.forward; v.z += (v.z / hs) * f.forward; }
    // Drive into the fall and let the existing clearance check blend into the dive and landing roll.
    v.y = dive ? Math.min(v.y, -16) : Math.max(v.y, 0) + f.up;
  }
  if (chase) diveToward(chase);
  P.pullVel.x = P.pullVel.y = P.pullVel.z = 0;
  fovKick = f.kick;
  motion.release();
  if (manual) {
    const flip = !!G.input.phoneFlip?.[i], twist = G.input.phoneTwist?.[i] || 0;
    if (perfect) {
      boostAt=G.time;
      const hs=Math.hypot(v.x,v.z);
      if(hs>.5){v.x+=v.x/hs*MOVES.release.forward;v.z+=v.z/hs*MOVES.release.forward;}
      v.y += dive ? -MOVES.release.up : MOVES.release.up;
      fovKick+=MOVES.release.kick;
      D.mobile.buzz(45);
      audio.sfx("ui",{pitch:1.35});
      pushRing({type:"boost",side:i,perfect:true,speed:Math.hypot(v.x,v.y,v.z),added:MOVES.release.forward});
    }
    const trick = dive ? "dive" : flip ? "flip" : twist ? "twist" : "stretch";
    if (flip) hero.flip(.72);
    else if (!dive) moves.launch(trick, twist || (i ? 1 : -1));
    launchResult(perfect, trick);
  } else chain = 0;

  pushRing({ type: "fling", side: i, speed: Math.hypot(v.x, v.y, v.z) });
}
// Mouse and pad: a real let-go. On the GO cue it boosts forward and up and flips. A fast let-go outside the cue still
// carries the swing on, so one arc does not die when the release is early. A slow drop stays a drop.
let boostAt = -9;
function releaseBoost(i) {
  const B = MOVES.release;
  if (G.input.easySwing || !flatOn || G.state !== "play" || P.onGround || P.wall || G.time - boostAt < B.cool) return;
  if (P.ropes[1 - i].state === "attached") return; // the other rope still holds: it carries you on
  const perfect = !!cueAir[i];
  const v = P.vel, hs = Math.hypot(v.x, v.z);
  if (!perfect && hs < B.carry) return;
  boostAt = G.time;
  const chase = descent();
  const forward = perfect ? B.forward : B.carryForward, up = perfect ? B.up : B.carryUp;
  if (hs > 0.5) { v.x += (v.x / hs) * forward; v.z += (v.z / hs) * forward; }
  if (perfect) v.y = Math.max(v.y, 0) + up; else v.y += up;
  if (chase) diveToward(chase);
  fovKick = perfect ? B.kick : B.carryKick;
  launchResult(perfect, chase ? "dive" : "flip");
  if (perfect) { motion.release(); if (!chase) hero.flip(B.flip); }
  if (G.time - whooshAt >= 2) { whooshAt = G.time; wordAhead("WHOOSH", P.pos, 6, 1.6, perfect ? 1.2 : 1); }
  pushRing({ type: "boost", side: i, speed: Math.hypot(v.x, v.y, v.z), perfect, added: forward });
}
// A new phone plunger on side i caught a building: the other one lets go soon, unless the two were thrown as a pair (close in
// time, or by two fingers that were down together)
const firedPair = [false, false];
function phoneHandoff(i) {
  const j = 1 - i, o = P.ropes[j];
  if (phoneHeld(j) || o.state !== "attached" || o.sticky || SPECIAL_TAGS[o.target.tag] || Math.abs(firedAt[i] - firedAt[j]) <= PHONE.pair || (firedPair[i] && firedPair[j])) return;
  handoffT[j] = PHONE.handoff;
}
// A rope that catches gives at least `speed` across the rope, toward where you look: the phone's PHONE.attachSpeed, or the
// DESKTOP.attachSpeed of a real mouse or pad swing (target.js holds the maths). A "kick" in the event ring lets a test see it.
function boost(i, speed) {
  const yaw = G.rigYaw + yawOfQuat(G.input.head.local.quat);
  if (kick(P, P.ropes[i], yaw, speed)) pushRing({ type: "kick", side: i, speed });
}
// Phone: a rope that catches keeps your speed. The part that flies away from the anchor (the rope would stop it) turns into swing
// across the rope, toward where you look. The rope is also short enough that the lowest point of its arc stays PHONE.catch.clear m
// over the street (the length moves there at PHONE.catch.rate: it pulls you up fast, with no pop).
function phoneCatch(r) {
  const A = r.anchor, v = P.vel, cx = P.pos.x - A.x, cy = P.pos.y + P.chest - A.y, cz = P.pos.z - A.z, d = Math.hypot(cx, cy, cz);
  if (d < 1e-3) return;
  const nx = cx / d, ny = cy / d, nz = cz / d, out = v.x * nx + v.y * ny + v.z * nz;
  if (out > 0) {
    const yaw = G.rigYaw + yawOfQuat(G.input.head.local.quat);
    let tx = -Math.sin(yaw), ty = 0, tz = -Math.cos(yaw);
    const k = tx * nx + tz * nz;
    tx -= k * nx; ty -= k * ny; tz -= k * nz;
    const tl = Math.hypot(tx, ty, tz);
    v.x -= nx * out; v.y -= ny * out; v.z -= nz * out;
    if (tl > 0.3) { v.x += (tx / tl) * out; v.y += (ty / tl) * out; v.z += (tz / tl) * out; }
  }
  if (G.input.phonePad === r.side && !r.sticky && !SPECIAL_TAGS[r.target.tag]) {
    const floor = city.isWater(P.pos.x, P.pos.z) ? 0 : city.groundY(P.pos.x, P.pos.z);
    const span = A.y - P.chest - floor - 3.2;
    if (span > PHONE.catch.min && span < r.lenTarget) {
      r.lenTarget = span;
      r.rate = 14;
    }
  }
  const most = A.y - P.chest - PHONE.catch.clear;
  if (most > PHONE.catch.min && r.lenTarget > most) { r.lenTarget = most; r.rate = PHONE.catch.rate; } // (a low point cannot keep you off the street: no change)
}
const SPECIAL_TAGS = { clog: true, pipe: true, crack: true, goon: true, person: true, balloon: true, getaway: true, leak: true };
// a rope that catches one of these does not stay: it yanks a goon off his feet, catches a falling person or the balloon, plunges
// the windscreen of a getaway car or plugs a tanker's leak
const CATCH_TAGS = { goon: true, person: true, balloon: true, getaway: true, leak: true };

// 11. One drain per frame: the portal hears them in the intro, the game in play; main plays the feedback.
function drainEvents() {
  const evs = P.events;
  if (!evs.length) return;
  const intro = G.state === "intro" || (G.state === "paused" && G.pausedFrom === "intro");
  for (let k = 0; k < evs.length; k++) {
    const ev = evs[k];
    pushRing(ev);
    try { if (intro) portal.onEvent(ev); else game.onEvent(ev, P); } catch (e) { console.error(e); }
    // one bad event must not stop the drain: the queue would replay every frame and the picture would freeze
    try { feedback(ev); } catch (e) { console.error(e); }
  }
  evs.length = 0;
}
function feedback(ev) {
  const i = ev.side === 1 || ev.side === "right" ? 1 : 0, r = P.ropes[i];
  switch (ev.type) {
    case "attach":
      if (r.target && CATCH_TAGS[r.target.tag]) { ropeCatch(i, r); break; }
      audio.sfx("stick", { pos: r.anchor }); haptic(i, 0.5, 30);
      if (!flatOn || !city.cranes.some(c => c.id === r.target?.id)) fx.word("THUCK", r.anchor, { dir: r.normal });
      // the rope can already be gone in the same step (the chest grabbed a wall and let go of the ropes): no kick then
      if (G.state === "play" && r.state === "attached" && !SPECIAL_TAGS[r.target.tag] && !r.sticky) {
        if (G.input.easySwing) {
          phoneRopeT[i] = 0;
          phoneCatch(r);
          // A descending catch already carries its own momentum. A second
          // kick on a low line can swing the rider back towards the roof.
          if (!(P.vel.y < -10 && descent())) boost(i, G.input.phonePad === i ? 23 : PHONE.attachSpeed);
          if (onDeck && r.target?.id === city.cranes[0]?.id) P.vel.y = Math.max(P.vel.y, 2.5);
          phoneHandoff(i);
        }
        else if (latch[i] && flatOn && !otherHeld[i] && !(P.pos.y > 140 && P.vel.y < -10 && descent())) boost(i, DESKTOP.attachSpeed); // a real press only, and not a second web: a test hook gets no kick
      }
      catchFeedback(i, "attach");
      break;
    case "detach":
      if (ev.easy) { easyBoost(P); swingCool[i] = 0.15; }
      audio.sfx("release", { pos: G.input.hands[i].gripPos }); if (latch[i]) releaseBoost(i); latch[i] = false; break;
    case "yank":
      audio.sfx(ev.pump ? "pump" : "yank", { pos: G.input.hands[i].gripPos }); haptic(i, 0.6, 40);
      if (ev.pump) fx.word("SPLORT", r.anchor, { dir: FX_UP, scale: 1.2 }); else wordAtHand("YANK", i);
      catchFeedback(i, ev.pump ? "pump" : "yank");
      break;
    case "roll":
      hero.roll(MOVES.roll.time);
      audio.sfx("land", { vol: 0.5 });
      // a dive into the gang flattens the goons round you (a plain hard landing, a smaller ring)
      if (actionOn() && combat.slam(P.pos.x, P.pos.y, P.pos.z, ev.dive ? FIGHT.slam.r : 3)) { fx.word("BONK", { x: P.pos.x, y: P.pos.y + 2, z: P.pos.z }, { scale: 1.6 }); haptic(0, 0.8, 80); }
      break;
    case "land": {
      chain = 0;
      audio.sfx("land", { vol: clamp(ev.speed / 10, 0.3, 1.5) });
      // the people near see it: a cheer, and a gasp first from the ones a hard landing made jump back
      const re = G.state === "play" ? street.land(P.pos.x, P.pos.y, P.pos.z, -ev.speed) : null;
      if (re && re.gasp) audio.sfx("gasp", { pos: re });
      if (re && re.cheer) audio.sfx("cheer", { pos: re, vol: clamp(re.n / 6, 0.4, 1.2) });
      break;
    }
    case "splash":
      audio.sfx("splash"); wordAhead("KASPLASH", P.pos, 2.6, 1, 1.5); respawn();
      if (lakeDrop) { ui.say("KASPLOOSH! Fished out of the lake. Port Loon. Go get him.", 3); endLakeDrop(); }
      break;
    case "oob": respawn(); break;
    case "bump": audio.sfx("bump", { vol: clamp(ev.speed / 10, 0.3, 1.5) }); haptic(0, Math.min(1, ev.speed / 10), 50); haptic(1, Math.min(1, ev.speed / 10), 50); wordAtBump(ev); break;
    case "snap": if (G.input.easySwing) D.mobile.miss(i); audio.sfx("snap", { pos: r.anchor }); break;
    case "cling":
      audio.sfx("land", { vol: 0.5 }); haptic(0, 0.3, 30); haptic(1, 0.3, 30);
      if (G.input.easySwing) D.mobile.released();
      else if (!climbTold) { climbTold = true; ui.sayLine("wall", 0); } // the first wall line, in the words of the device in use
      break;
    case "mantle": audio.sfx("land", { vol: 0.6 }); break;
    case "unclimb": if (ev.why === "jump" || ev.why === "leap") audio.sfx("release", { pos: G.input.head.pos }); if (ev.why === "leap") { fovKick = 6; hero.flip(0.6); } break;
    case "wallrun": audio.sfx("land", { vol: 0.4 }); if (G.time - whooshAt >= 2) { whooshAt = G.time; wordAhead("WHOOSH", P.pos, 3, 1.5, 1); } break;
    case "leap": audio.sfx("release", { vol: 1 }); fovKick = 8; hero.flip(0.6); wordAhead("WHOOSH", P.pos, 3, 2.5, 1.3); break;
  }
}

// A catch, a yank or a pump in flat play: the ring pops on every device, a phone vibrates (where the browser can), and a pad rumbles.
function catchFeedback(i, what) {
  if (!flatOn || isXR()) return;
  const inp = G.input;
  if (inp.easySwing) { D.mobile.pop?.(); D.mobile.buzz?.(PHONE.buzz[what]); return; }
  D.pop();
  if (inp.mode === "desktop" && inp.kind === "pad") { const r = PAD.rumble[what]; D.rumble(r[0], r[1]); }
}

/* ---------------- comic words (fx.js) ---------------- */
// fx.js skips a word closer than 1.2 m to the head, so the words for your own body go out along the line to the hand or
// ahead of you, never on you. Sizes come from fx.js (8 to 12 degrees across); scale makes the big moments bigger.
const FX_UP = { x: 0, y: 1, z: 0 }, FXP = new THREE.Vector3(), FXD = new THREE.Vector3(), FXQ = new THREE.Vector3();
let whooshAt = -99, whooshArmed = true;
// The grade's hour. A full turn is four minutes: sunset, blue hour, sunset again. Title shots stay at sunset.
let gradeClock = 0;
// on the line from the head through the hand's muzzle, 1.7 m from the head
function wordAtHand(name, i) {
  const hp = G.input.head.pos, t = TIPS[i] || hands.tip(i);
  FXD.set(t.x - hp.x, t.y - hp.y, t.z - hp.z);
  const l = FXD.length();
  if (l < 1e-3) return;
  FXD.multiplyScalar(1.7 / l);
  // 0.35 m outboard (away from the rope, which runs toward the middle of the view), and it keeps pace with you (vel),
  // or a swing would leave it behind in 0.1 s
  FXQ.set(i === 1 ? 0.35 : -0.35, FLAT_FLAGS.phone ? .31 : 0, 0).applyQuaternion(G.input.head.quat);
  fx.word(name, FXP.set(hp.x + FXD.x + FXQ.x, hp.y + FXD.y + FXQ.y + 0.25, hp.z + FXD.z + FXQ.z), { vel: P.vel, scale: FLAT_FLAGS.phone ? 1.07 : 1.5 });
}
// dist metres ahead of `from` along where the head looks (flat), and up metres higher
function wordAhead(name, from, dist, up, scale) {
  FXD.set(0, 0, -1).applyQuaternion(G.input.head.quat);
  FXD.y = 0;
  if (FXD.lengthSq() < 1e-4) FXD.set(0, 0, -1); else FXD.normalize();
  fx.word(name, FXP.set(from.x + FXD.x * dist, from.y + up, from.z + FXD.z * dist), { scale });
}
// the width in metres that spans part of the view's width at the distance of p from the camera (flat play)
function screenWide(p, part) {
  const d = camera.position.distanceTo(p), hf = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
  return 2 * d * Math.tan(hf) * part;
}
// on the wall you hit, 1.3 m along it to the side you face, so it is not on top of your own head
function wordAtBump(ev) {
  const nx = ev.nx || 0, nz = ev.nz || 0, hp = G.input.head.pos, l = Math.sqrt(nx * nx + nz * nz);
  const cx = P.pos.x - nx * 0.35, cy = P.pos.y + P.chest - (ev.ny || 0) * 0.35, cz = P.pos.z - nz * 0.35;
  FXD.set(0, 0, -1).applyQuaternion(G.input.head.quat);
  if (l < 0.3) { fx.word("BONK", FXP.set(hp.x + FXD.x * 1.6, hp.y + FXD.y * 1.6, hp.z + FXD.z * 1.6), { scale: 1.4 }); return; }
  // a tangent along the wall (flat), turned to the side the head faces
  let tx = nz / l, tz = -nx / l;
  if (tx * FXD.x + tz * FXD.z < 0) { tx = -tx; tz = -tz; }
  // in flat play a smaller copy stays on the wall for a while: the city keeps the story of your crashes
  const stay = flatOn && !isXR() && verseMode() !== "off";
  fx.word("BONK", FXP.set(cx + tx * 1.3, cy + 0.2, cz + tz * 1.3), { dir: { x: nx, y: 0, z: nz }, scale: stay ? 1 : 1.4, life: stay ? VERSE.stay : 0 });
}

// 13. Everything that draws or sounds.
function after(dt, inp, yawDelta) {
  buildView();
  const inPlay = G.state === "play";
  flatFrame(dt, inp, yawDelta); // flat play: the hero's pose, then the chase camera
  flatHud(dt, inp); // the lock-on ring, the LET GO caption and the first-minute strip
  const vh = viewHead(inp);
  hands.update(inp, P, dt);
  TIPS[0] = hands.tip(0); TIPS[1] = hands.tip(1);
  // third person: the ropes leave the hero's own hands (the old muzzles stay for first person)
  if (flatOn && flatcam.opacity > 0.5) { TIPS[0] = hero.hand(0); TIPS[1] = hero.hand(1); }
  markGoldInk(dt);
  ropes.update(dt, P, TIPS, G.time, flatOn && flatcam.firstPerson && flatcam.opacity <= 0.5);
  game.update(dt, G.time, P, inp); // before the hand-off it only lets the sleeping King breathe
  ui.paintMission(); // the score-row card was drawn at the start of the frame, before this objective existed
  if (inPlay) {
    gradeClock += dt;
    const blueHour = 0.5 - 0.5 * Math.cos(gradeClock * (Math.PI * 2 / 240));
    view.setDay(blueHour);
    hero.setSun(SUN_DIR, blueHour);
  }
  view.update(dt, G.time, vh.pos, inPlay && !driving ? P.pos : null);
  streetFrame(dt, inPlay);
  // comfort: the 50 ms low-passed acceleration, the smooth-turn rate, and whether a snap happened
  const speed = Math.sqrt(P.vel.x * P.vel.x + P.vel.y * P.vel.y + P.vel.z * P.vel.z);
  // WHOOSH: once as you cross 20 m/s, 14 m ahead along your path, at most every 4 s
  if (inPlay && !inp.easySwing && speed >= 20 && whooshArmed && G.time - whooshAt >= 4) {
    whooshAt = G.time; whooshArmed = false;
    const hp = inp.head.pos, k = 14 / speed;
    fx.word("WHOOSH", FXP.set(hp.x + P.vel.x * k, hp.y + P.vel.y * k + 1.2, hp.z + P.vel.z * k), { vel: P.vel, scale: 1.3 });
  } else if (speed < 17) whooshArmed = true;
  fx.update(dt, vh.pos, vh.quat);
  if (dt > 0) {
    const k = 1 - Math.exp(-dt / 0.05);
    accelV.x += ((P.vel.x - prevVel.x) / dt - accelV.x) * k; accelV.y += ((P.vel.y - prevVel.y) / dt - accelV.y) * k; accelV.z += ((P.vel.z - prevVel.z) / dt - accelV.z) * k;
  }
  prevVel.set(P.vel.x, P.vel.y, P.vel.z);
  comfortIn.vel = P.vel; comfortIn.speed = speed; comfortIn.accel = inPlay ? accelV.length() : 0;
  const smooth = settings.turn === "smooth" && inp.mode === "xr";
  comfortIn.yawRate = smooth && dt > 0 ? (Math.abs(yawDelta) / dt) * (180 / Math.PI) : 0;
  comfortIn.snapped = !smooth && inp.mode === "xr" && yawDelta !== 0;
  // the vignette only works in play; in AR it shows the real room; flat play has no seated offset
  comfortIn.play = inPlay; comfortIn.ar = G.mode === "ar"; comfortIn.mode = inp.mode;
  comfortIn.flat = flatOn && !isXR();
  comfort.update(dt, comfortIn);
  if (G.mode === "ar" && inPlay) comfort.reality(X, inp.head.local.pos, inp.hands, P);
  // the head inside a wall: fade to the fog colour (to passthrough in AR). The head is never pushed.
  if (inPlay) {
    const inside = city.collideSphere(inp.head.pos.x, inp.head.pos.y, inp.head.pos.z, 0.12);
    if (inside !== headInside && !respawning) { headInside = inside; ui.fade(inside ? 1 : 0, 0.1, G.mode === "ar" ? "room" : "fog"); }
  }
  // desktop: a wider view at speed (75° plus up to 12° from 15 to 35 m/s)
  fovKick *= Math.exp(-dt * 3);
  if (G.mode === "desktop" && !shot && !flatOn) {
    const Fv = PHONE.fov;
    if (inp.easySwing) {
      // the phone's faster view: wider with speed, and a kick on a fling; the chase camera takes it as its target
      const want = Fv.base + Fv.wide * clamp((speed - Fv.from) / (Fv.to - Fv.from), 0, 1) + fovKick;
      if (Math.abs(want - camera.fov) > 0.01) { camera.fov += (want - camera.fov) * (1 - Math.exp(-dt * 4)); camera.updateProjectionMatrix(); }
    } else {
      const want = 75 + 12 * clamp((speed - 15) / 20, 0, 1);
      if (Math.abs(want - camera.fov) > 0.01) { camera.fov += (want - camera.fov) * (1 - Math.exp(-dt * 4)); camera.updateProjectionMatrix(); }
    }
  }
  if (inp.easySwing) { D.mobile.rush(inPlay && verseMode() === "full" && settings.speedLines !== false ? (speed - PHONE.lines.from) / (PHONE.lines.to - PHONE.lines.from) : 0); D.mobile.climbing(inPlay && !!P.wall); }
  audio.setListener(vh.pos, vh.quat);
  audio.setWind(inPlay ? speed : 0, P.pos.y);
  audio.chase(inPlay ? chaseBed() : 0);
  for (let i = 0; i < 2; i++) {
    const r = P.ropes[i], on = r.state === "attached";
    audio.setRope(i, on ? r.tension : 0);
    // rope tension in the hand: a light pulse every 50 ms while attached
    if (on && isXR()) { hapT[i] -= dt; if (hapT[i] <= 0) { hapT[i] = 0.05; haptic(i, 0.05 + 0.35 * r.tension, 40); } } else hapT[i] = 0;
  }
  audio.update(dt);
  drawWeb(dt);
  publishSwing();
}

// Chase view only: a normal cup on the gold-ring tower is drawn as the ink web. The flight and the length
// stay the aimed cup (easy stays false). The flag lingers 150 ms after release so the hemp cup does not
// zip back across that fade. A headset and first person keep the mesh rope.
function markGoldInk(dt) {
  if (!P) return;
  const chase = flatOn && !isXR() && !(flatcam && flatcam.firstPerson);
  const g = city && city.goldRing;
  for (const r of P.ropes) {
    const on = !!(chase && r.state==="attached" && !r.sticky && r.target && (r.target.tag==="building" || r.target.tag==="sky")) ||
      !!(chase && g && r.state === "attached"
      && Math.abs(r.anchor.x - g.x) < 2
      && Math.abs(r.anchor.y - g.y) < 6
      && Math.abs(r.anchor.z - g.z) < 8);
    if (on) { r.inkLine = true; r.inkFade = 0; }
    else if (r.inkLine && chase && r.state === "idle") {
      r.inkFade = (r.inkFade || 0) + (dt || 0);
      if (r.inkFade > 0.15) r.inkLine = false;
    } else r.inkLine = false;
  }
}

// The easy web. In the 3D scene it is a line in the world from the hand toward the anchor, ink #2B2A33,
// about 2 CSS px wide at every distance (so a far anchor does not thin away). At the start, the middle
// of the part you can see sits about 16 px off that chord, toward the bottom of the screen, and
// tension pulls it straight. The bow is unprojected, and the line keeps going to the anchor past the
// edge. A hang at the middle of the whole rope does not show: on a sky web that point is off the
// screen. It fades over 150 ms on the let-go. The paper speed lines stay a 2D overlay. A scene that
// is not the perspective view keeps the old screen stroke, clipped to the edge.
let webCv = null, webCx = null, webW = 0, webH = 0, peakSp = 0;
const webCatch = [0, 0];
const webWas = [false, false], webFade = [0, 0], webSag = [0, 0];
const webA = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }];
const WEB_A = { x: 0, y: 0, depth: 0, behind: false, inView: false };
const WEB_B = { x: 0, y: 0, depth: 0, behind: false, inView: false };
const SWING_VIEW = { attached: false, anchor: { x: 0, y: 0, z: 0, offscreen: false }, ropeLength: 0, speed: 0 };
const WEB_N = 24, WEB_MAX = WEB_N * 2, WEB_SCAN = 16;
const WEB_PTS = Array.from({ length: WEB_N + 1 }, () => new THREE.Vector3());
const WEB_HAND = new THREE.Vector3(), WEB_ANCH = new THREE.Vector3(), WEB_DIR = new THREE.Vector3();
const WEB_G = new THREE.Vector3(), WEB_AXIS = new THREE.Vector3(), WEB_FROM = new THREE.Vector3();
const WEB_QT = new THREE.Quaternion(), WEB_M = new THREE.Matrix4(), WEB_SC = new THREE.Vector3(1, 1, 1);
const WEB_Y = new THREE.Vector3(0, 1, 0);
let webMesh = null, webFadeAttr = null, webSeg = 0, ropeLayer = null, webDrawPx = 0;
function webCss() {
  const e5 = camera.projectionMatrix.elements[5];
  const h = innerHeight || renderer.domElement.clientHeight || 1;
  return e5 > 0 && h > 0 ? (2 / e5) / h : 0.001;
}
// 2 CSS px at 1280 wide, 1.5 CSS px at 390 wide. The mesh radius is half of that.
function webPx() {
  const w = innerWidth || 1280, t = (w - 390) / (1280 - 390), k = t < 0 ? 0 : t > 1 ? 1 : t;
  return 1.5 + 0.5 * k;
}
function ensureWeb() {
  if (webMesh || !scene) return;
  const geo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0);
  webFadeAttr = new THREE.InstancedBufferAttribute(new Float32Array(WEB_MAX), 1);
  geo.setAttribute("aFade", webFadeAttr);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, fog: false,
    uniforms: {
      uClock: { value: 0 },
      uPix: { value: 0.001 },
      uColor: { value: new THREE.Color(0x2B2A33) },
      uGold: { value: 0 },
      uDepth: { value: null },
      uOcclude: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: `
      attribute float aFade;
      uniform float uPix;
      varying float vFade, vRange, vEdge;
      void main() {
        mat4 m = modelMatrix * instanceMatrix;
        vec3 axis = (m * vec4(0.0, position.y, 0.0, 1.0)).xyz;
        vec3 rad = normalize(mat3(m) * vec3(position.x, 0.0, position.z));
        float r = uPix * distance(axis, cameraPosition);
        vFade = aFade;
        vRange = distance(axis,cameraPosition);
        vEdge = (mat3(viewMatrix)*rad).x + .55*(mat3(viewMatrix)*rad).y;
        gl_Position = projectionMatrix * viewMatrix * vec4(axis + rad * max(r, 1e-4), 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uGold;
      uniform float uClock;
      uniform sampler2D uDepth;
      uniform float uOcclude;
      uniform vec2 uRes;
      varying float vFade, vRange, vEdge;
      void main() {
        if (uOcclude > 0.5) {
          vec2 uv = gl_FragCoord.xy / max(uRes, vec2(1.0));
          float sd = texture2D(uDepth, uv).r;
          if (gl_FragCoord.z > sd + 0.0005) discard;
        }
        // Two passes share the same mesh. A cold and a warm filament
        // run on either side of the ink. Short highlights race up the line.
        float phase = abs(fract(vRange*.082-uClock*1.25)-.5);
        float gleam = 1.-smoothstep(.008,.052,phase);
        vec3 silk = mix(vec3(.89,.95,1.),vec3(1.,.95,.83),smoothstep(-.62,.42,vEdge));
        vec3 thread = uColor.r>.5 ? silk : mix(uColor,vec3(.83,1.,1.),gleam*.92);
        gl_FragColor = vec4(mix(thread,vec3(1.,.82,.22),uGold),vFade);
      }`,
  });
  webMesh = new THREE.InstancedMesh(geo, mat, WEB_MAX);
  webMesh.name = "easyWeb";
  webMesh.frustumCulled = false;
  webMesh.visible = false;
  webMesh.count = 0;
  webMesh.renderOrder = 2;
  webMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  webFadeAttr.setUsage(THREE.DynamicDrawUsage);
  webMesh.onBeforeRender = () => {
    // paintRope sets the width for each pass. A render before that still needs a real line, or the rope is a fraction of a pixel.
    if (!(webDrawPx > 0)) webDrawPx = webCss() * (webPx() + 2) * 0.5;
    mat.uniforms.uPix.value = webDrawPx;
  };
  ropeLayer = new THREE.Scene();
  scene.add(webMesh);
}
// The grade and the red/blue fringe have already been drawn. The rope is a spot colour on top of that,
// ink in the middle and 1 CSS px of paper on each side, so the fringe cannot tint it or spread it.
function paintRope() {
  if (!webMesh || webMesh.count < 1) return;
  const mat = webMesh.material, gl = renderer.getContext(), straight = !!bloom.straight;
  mat.uniforms.uClock.value = G.time;
  mat.uniforms.uGold.value=showingLaunch || (!G.input.easySwing && settings.cue!==false && (cueAir[0] || cueAir[1])) ? 1 : 0;
  mat.uniforms.uOcclude.value = straight ? 0 : 1;
  mat.uniforms.uRes.value.set(gl.drawingBufferWidth, gl.drawingBufferHeight);
  if (!straight && bloom.depth) mat.uniforms.uDepth.value = bloom.depth();
  mat.depthTest = straight;
  const parent = webMesh.parent;
  if (parent) parent.remove(webMesh);
  ropeLayer.add(webMesh);
  webMesh.visible = true;
  const prev = renderer.autoClear;
  renderer.autoClear = false;
  renderer.setRenderTarget(null);
  const css = webCss(), ink = webPx();
  webDrawPx = css * (ink + 1.1 + mat.uniforms.uGold.value) * .5;
  mat.uniforms.uColor.value.set(0xF3E9D6);
  renderer.render(ropeLayer, camera);
  webDrawPx = css * ink * .32;
  mat.uniforms.uColor.value.set(0x2B2A33);
  renderer.render(ropeLayer, camera);
  renderer.autoClear = prev;
  ropeLayer.remove(webMesh);
  if (parent) parent.add(webMesh);
}
function webSagPx(tension) {
  const ten = tension < 0 ? 0 : tension > 1 ? 1 : tension;
  return (1 - ten) * 16;
}
function putWeb(hand, anchor, sagPx, alpha, age) {
  if (!(alpha > 0.01) || !webMesh) return;
  WEB_HAND.set(hand.x, hand.y, hand.z);
  WEB_ANCH.set(anchor.x, anchor.y, anchor.z);
  // Peel back from the anchor during the existing 150 ms release fade.
  if (alpha < 1) WEB_ANCH.lerp(WEB_HAND, (1-alpha)*(1-alpha));
  WEB_DIR.copy(WEB_ANCH).sub(WEB_HAND);
  if (WEB_DIR.length() < 1e-3) return;
  const w = innerWidth || 1, h = innerHeight || 1;
  const inv = camera.matrixWorldInverse;
  // Where the straight rope crosses the view. The belly of a sky web is often off the screen, so the
  // sag is measured on the part you can see, then the line still runs out to the anchor.
  let ua = 1, ub = 0, saw = false;
  let ax = 0, ay = 0, bx = 0, by = 0;
  for (let i = 0; i <= WEB_SCAN; i++) {
    const u = i / WEB_SCAN;
    WEB_AXIS.copy(WEB_HAND).lerp(WEB_ANCH, u);
    WEB_FROM.copy(WEB_AXIS).applyMatrix4(inv);
    const inFront = WEB_FROM.z < -0.05;
    WEB_FROM.copy(WEB_AXIS).project(camera);
    const sx = (WEB_FROM.x * 0.5 + 0.5) * w, sy = (0.5 - WEB_FROM.y * 0.5) * h;
    const vis = inFront && sx >= 0 && sy >= 0 && sx < w && sy < h;
    if (vis) {
      if (!saw || u < ua) { ua = u; ax = sx; ay = sy; }
      if (!saw || u > ub) { ub = u; bx = sx; by = sy; }
      saw = true;
    }
  }
  let tx = bx - ax, ty = by - ay, tl = Math.hypot(tx, ty);
  if (!saw || ub - ua < 0.02 || tl < 8) { tx = 0; ty = 1; tl = 0; }
  else { tx /= tl; ty /= tl; }
  let nx = -ty, ny = tx;
  if (ny < 0) { nx = -nx; ny = -ny; }
  const n = WEB_N;
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    let u;
    if (!saw || ub - ua < 0.02) u = t;
    else if (t < 0.15) u = ua > 0 ? (t / 0.15) * ua : 0;
    else if (t > 0.85) u = ub + ((t - 0.85) / 0.15) * (1 - ub);
    else u = ua + ((t - 0.15) / 0.7) * (ub - ua);
    const p = WEB_PTS[k].copy(WEB_HAND).lerp(WEB_ANCH, u);
    let drop = 0;
    if (saw && u > ua + 1e-4 && u < ub - 1e-4 && tl >= 8) {
      const s = (u - ua) / (ub - ua);
      // The visible ends sit partway off the rope, so the bow the eye measures is shallower than
      // this offset. 1.65 brings that bow back to about (1 - tension) * 16 px.
      const envelope = Math.sin(Math.PI*s);
      const crest = s-age*3.8;
      const pulse = Math.sin(crest*12)*Math.exp(-crest*crest*8);
      const whip = alpha<1 ? 10*(1-alpha)*Math.sin(s*9+alpha*5) : 0;
      drop = envelope*(sagPx*1.36*envelope + Math.min(11,tl*.06)*pulse + whip);
    }
    if (Math.abs(drop) > 0.05) {
      WEB_FROM.copy(p).project(camera);
      const nz = WEB_FROM.z;
      const sx = (WEB_FROM.x * 0.5 + 0.5) * w + nx * drop;
      const sy = (0.5 - WEB_FROM.y * 0.5) * h + ny * drop;
      WEB_FROM.x = (sx / w) * 2 - 1;
      WEB_FROM.y = 1 - (sy / h) * 2;
      WEB_FROM.z = nz;
      p.copy(WEB_FROM).unproject(camera);
    }
  }
  for (let k = 0; k < n && webSeg < WEB_MAX; k++) {
    const p = WEB_PTS[k], q = WEB_PTS[k + 1];
    WEB_AXIS.copy(q).sub(p);
    const l = WEB_AXIS.length();
    if (l < 1e-5) continue;
    WEB_AXIS.multiplyScalar(1 / l);
    WEB_FROM.copy(p).addScaledVector(WEB_AXIS, -0.004);
    WEB_QT.setFromUnitVectors(WEB_Y, WEB_AXIS);
    WEB_M.compose(WEB_FROM, WEB_QT, WEB_SC.set(1, l + 0.008, 1));
    webMesh.setMatrixAt(webSeg, WEB_M);
    webFadeAttr.setX(webSeg, alpha);
    webSeg++;
  }
}
function webCanvas() {
  if (!webCv) {
    webCv = document.createElement("canvas");
    webCv.id = "webLine";
    webCv.style.cssText = "position:fixed;inset:0;z-index:8;pointer-events:none";
    document.body.appendChild(webCv);
    webCx = webCv.getContext("2d");
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight;
  const bw = Math.floor(w * dpr), bh = Math.floor(h * dpr);
  if (webCv.width !== bw || webCv.height !== bh) { webCv.width = bw; webCv.height = bh; webCv.style.width = w + "px"; webCv.style.height = h + "px"; }
  webW = w; webH = h;
  webCx.setTransform(dpr, 0, 0, dpr, 0, 0);
  webCx.clearRect(0, 0, w, h);
  return webCx;
}
function clipSeg(x0, y0, x1, y1, w, h) {
  const code = (x, y) => (y < 0 ? 8 : y > h ? 4 : 0) | (x > w ? 2 : x < 0 ? 1 : 0);
  let c0 = code(x0, y0), c1 = code(x1, y1);
  for (let n = 0; n < 8; n++) {
    if (!(c0 | c1)) return { x0, y0, x1, y1, ok: true };
    if (c0 & c1) return { ok: false };
    const c = c0 || c1;
    let x, y;
    if (c & 8) { x = x0 + (x1 - x0) * (0 - y0) / ((y1 - y0) || 1e-6); y = 0; }
    else if (c & 4) { x = x0 + (x1 - x0) * (h - y0) / ((y1 - y0) || 1e-6); y = h; }
    else if (c & 2) { y = y0 + (y1 - y0) * (w - x0) / ((x1 - x0) || 1e-6); x = w; }
    else { y = y0 + (y1 - y0) * (0 - x0) / ((x1 - x0) || 1e-6); x = 0; }
    if (c === c0) { x0 = x; y0 = y; c0 = code(x0, y0); } else { x1 = x; y1 = y; c1 = code(x1, y1); }
  }
  return { ok: false };
}
function strokeWeb(ctx, hand, anchor, sag, alpha, w, h) {
  project(CAM, hand.x, hand.y, hand.z, WEB_A);
  project(CAM, anchor.x, anchor.y, anchor.z, WEB_B);
  const x0 = (WEB_A.x * 0.5 + 0.5) * w, y0 = (0.5 - WEB_A.y * 0.5) * h;
  const x1 = (WEB_B.x * 0.5 + 0.5) * w, y1 = (0.5 - WEB_B.y * 0.5) * h;
  const seg = clipSeg(x0, y0, x1, y1, w, h);
  if (!seg.ok) return;
  ctx.lineCap = "round";
  ctx.globalAlpha = alpha;
  const ink = webPx();
  const draw = (style, width) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(seg.x0, seg.y0);
    if (sag > 0.5) ctx.quadraticCurveTo((seg.x0 + seg.x1) / 2, (seg.y0 + seg.y1) / 2 + sag, seg.x1, seg.y1);
    else ctx.lineTo(seg.x1, seg.y1);
    ctx.stroke();
  };
  draw("#F3E9D6", ink + 2);
  draw("#2B2A33", ink);
  ctx.globalAlpha = 1;
}
const handOf = (i) => TIPS[i] || { x: P.pos.x, y: P.pos.y + P.chest, z: P.pos.z };
function drawWeb(dt) {
  // An empty full-screen canvas, cleared every frame, sits in the compositor and can stall the next
  // frame for seconds (the mouse-look resume timer). The 3D line is a mesh. The canvas stays hidden
  // until the paper speed lines are actually drawn.
  const threeD = !!(camera && camera.isPerspectiveCamera);
  if (!flatOn || isXR() || !P) {
    if (webCv) webCv.hidden = true;
    if (webMesh) { webMesh.visible = false; webMesh.count = 0; }
    return;
  }
  let pending = !!zip?.intercept;
  for (let i = 0; i < 2; i++) {
    if ((P.ropes[i].easy || P.ropes[i].inkLine) && P.ropes[i].state === "attached") pending = true;
    else if (webWas[i] || webFade[i] > 0) pending = true;
  }
  if (!pending) {
    if (webCv) webCv.hidden = true;
    if (webMesh) { webMesh.visible = false; webMesh.count = 0; }
    peakSp = 0;
    return;
  }
  if (threeD) { ensureWeb(); camera.updateMatrixWorld(); }
  else fillCam();
  webSeg = 0;
  const ctx2 = threeD ? null : webCanvas();
  if (!threeD) webCv.hidden = false;
  const w = webW, h = webH;
  let any = false;
  for (let i = 0; i < 2; i++) {
    const lock = zip?.side === i && zip.target?.pos;
    const r = P.ropes[i], on = !!((r.easy || r.inkLine) && r.state === "attached");
    if (lock) {
      if (!webWas[i]) webCatch[i] = G.time;
      webWas[i] = true; webFade[i] = webSag[i] = 0;
      Object.assign(webA[i],lock);
      if (threeD) putWeb(handOf(i),lock,0,1,G.time-webCatch[i]);
      else strokeWeb(ctx2,handOf(i),lock,0,1,w,h);
      any = true;
      continue;
    }
    if (on) {
      if (!webWas[i] || webA[i].x!==r.anchor.x || webA[i].y!==r.anchor.y || webA[i].z!==r.anchor.z) webCatch[i] = G.time;
      webWas[i] = true; webFade[i] = 0;
      webA[i].x = r.anchor.x; webA[i].y = r.anchor.y; webA[i].z = r.anchor.z;
      const ten = r.tension < 0 ? 0 : r.tension > 1 ? 1 : r.tension;
      const hand = handOf(i);
      webSag[i] = webSagPx(ten);
      if (threeD) putWeb(hand, webA[i], webSag[i], 1, G.time-webCatch[i]);
      else strokeWeb(ctx2, hand, webA[i], webSag[i], 1, w, h);
      any = true;
    } else if (webWas[i]) { webWas[i] = false; webFade[i] = 0.15; }
    if (!on && webFade[i] > 0) {
      webFade[i] = Math.max(0, webFade[i] - dt);
      const k = webFade[i] / 0.15, hand = handOf(i);
      if (threeD) putWeb(hand, webA[i], webSag[i] * k, k, 1);
      else strokeWeb(ctx2, hand, webA[i], webSag[i] * k, k, w, h);
    }
  }
  if (threeD && webMesh) {
    webMesh.count = webSeg;
    webMesh.visible = webSeg > 0;
    webMesh.userData.fade = Math.max(webFade[0], webFade[1]);
    webMesh.instanceMatrix.clearUpdateRanges(); webFadeAttr.clearUpdateRanges();
    if (webSeg > 0) {
      webMesh.instanceMatrix.addUpdateRange(0, webSeg * 16); webMesh.instanceMatrix.needsUpdate = true;
      webFadeAttr.addUpdateRange(0, webSeg); webFadeAttr.needsUpdate = true;
    }
  }
  const sp = any ? Math.hypot(P.vel.x, P.vel.y, P.vel.z) : 0;
  if (!any) peakSp = 0;
  else if (sp > peakSp) peakSp = sp;
  if (any && peakSp > 12 && sp > 0.88 * peakSp) {
    fillCam();
    project(CAM, P.pos.x, P.pos.y + P.chest, P.pos.z, WEB_A);
    if (!WEB_A.behind) {
      const ctx = threeD ? webCanvas() : ctx2;
      if (threeD) webCv.hidden = false;
      const bw = webW, bh = webH;
      const bx = (WEB_A.x * 0.5 + 0.5) * bw, by = (0.5 - WEB_A.y * 0.5) * bh;
      const k = 2 / (sp || 1);
      project(CAM, P.pos.x - P.vel.x * k, P.pos.y + P.chest - P.vel.y * k, P.pos.z - P.vel.z * k, WEB_B);
      let dx = ((WEB_B.x - WEB_A.x) * 0.5) * bw, dy = ((WEB_A.y - WEB_B.y) * 0.5) * bh;
      const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
      const n = sp > 0.95 * peakSp ? 4 : 3;
      ctx.strokeStyle = "#F3E9D6"; ctx.globalAlpha = 0.25; ctx.lineWidth = 1; ctx.lineCap = "round";
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * 7, x0 = bx - dy * off, y0 = by + dx * off, reach = 28 + i * 6;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx * reach, y0 + dy * reach); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (threeD && webCv) webCv.hidden = true;
  } else if (threeD && webCv) webCv.hidden = true;
}
function publishSwing() {
  window.__test = window.__test || {};
  window.__test.swing = SWING_VIEW;
  let r = null;
  if (P) {
    const live = (q) => q.state === "attached";
    if (live(P.ropes[0]) && P.ropes[0].easy) r = P.ropes[0];
    else if (live(P.ropes[1]) && P.ropes[1].easy) r = P.ropes[1];
    else if (live(P.ropes[0]) && P.ropes[0].inkLine) r = P.ropes[0];
    else if (live(P.ropes[1]) && P.ropes[1].inkLine) r = P.ropes[1];
  }
  SWING_VIEW.attached = !!r;
  SWING_VIEW.ropeLength = r ? r.len : 0;
  SWING_VIEW.speed = P ? Math.hypot(P.vel.x, P.vel.y, P.vel.z) : 0;
  if (r) {
    SWING_VIEW.anchor.x = r.anchor.x; SWING_VIEW.anchor.y = r.anchor.y; SWING_VIEW.anchor.z = r.anchor.z;
    if (flatOn && !isXR()) { fillCam(); project(CAM, r.anchor.x, r.anchor.y, r.anchor.z, WEB_B); SWING_VIEW.anchor.offscreen = !WEB_B.inView; }
    else SWING_VIEW.anchor.offscreen = !!(r.target && r.target.tag === "sky");
  } else { SWING_VIEW.anchor.x = SWING_VIEW.anchor.y = SWING_VIEW.anchor.z = 0; SWING_VIEW.anchor.offscreen = false; }
}

// The fight keys of flat play. Space (pad A, the phone's DODGE button) with a goon winding up near: a dodge, not a jump. F (pad RB) with a
// full focus meter, a goon in reach and no rope out: the finisher, not a yank. Each one eats the press it used.
let slowT = 0, glideAt = -9;
// the things the hero throws: a toilet lid that spins along an arc to its goon (one mesh each, made on the first throw)
const flying = [], lidPool = [];
function lidMesh() {
  let m = lidPool.find((q) => !q.visible);
  if (!m) {
    m = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.07, 18), new THREE.MeshBasicMaterial({ color: COLORS.porcelain }));
    const ink = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.33, 0.05, 18), new THREE.MeshBasicMaterial({ color: 0x140a18, side: THREE.BackSide }));
    m.add(ink);
    scene.add(m); lidPool.push(m);
  }
  m.visible = true;
  return m;
}
// a throw goes where you look (the view's yaw in flat play), not where the hero's body happens to face
function throwFrom() { const hf = heroFight(); if (flatOn) hf.yaw = flatcam.yaw; return hf; }
function throwFrame(dt) {
  for (let k = flying.length - 1; k >= 0; k--) {
    const f = flying[k], g = combat.goons.find((q) => q.id === f.id);
    if (!f.mesh) f.mesh = lidMesh();
    f.t += dt;
    const u = Math.min(1, f.t / f.dur), tx = g ? g.x : f.x0, ty = g ? g.y + 1.2 : f.y0, tz = g ? g.z : f.z0;
    f.mesh.position.set(f.x0 + (tx - f.x0) * u, f.y0 + (ty - f.y0) * u + Math.sin(Math.PI * u) * 1.5, f.z0 + (tz - f.z0) * u);
    f.mesh.rotation.set(0.4, f.t * 18, 0);
    if (u >= 1 || !g) {
      if (g && combat.landThrow(g.id, f.fromX, f.fromZ)) { audio.sfx("punch", { pos: g }); fx.word("BONK", FXP.set(g.x, g.y + 2.1, g.z), { scale: 1.4 }); impact(VERSE_HIT.punch); }
      f.mesh.visible = false; flying.splice(k, 1);
    }
  }
}
function fightKeys(inp, mx, mz) {
  if (!actionOn() || G.state !== "play" || driving || P.wall) return;
  const dodgeTap = actHud.takeDodge();
  if (inp.jumpDown || dodgeTap) {
    const d = combat.dodge(heroFight(), mx, mz);
    if (d) {
      inp.jumpDown = false;
      const D = FIGHT.dodge;
      P.vel.x = d.dx * D.speed; P.vel.z = d.dz * D.speed; P.vel.y = Math.max(P.vel.y, D.hop);
      P.onGround = false; P.ground = null;
      hero.roll(D.time);
      if (d.perfect) slowT = Math.max(slowT, 0.35); // a perfect dodge: a short slow moment
      pushRing({ type: "dodge", perfect: d.perfect });
    }
  }
  if ((inp.throwDown || actHud.takeThrow()) && !driving) {
    const t = combat.throw(throwFrom());
    if (t) {
      const g = t.goon;
      flying.push({ id: g.id, t: 0, dur: t.time, x0: P.pos.x, y0: P.pos.y + 1.4, z0: P.pos.z, fromX: P.pos.x, fromZ: P.pos.z });
      hero.attack("punch", 1);
      audio.sfx("release", { vol: 0.8 });
      pushRing({ type: "throw", id: g.id });
    }
  }
  const yank = inp.hands[0].yank > 0 || inp.hands[1].yank > 0;
  if ((yank || inp.phoneFinish) && combat.focus >= 1 && P.ropes[0].state === "idle" && P.ropes[1].state === "idle") {
    const hit = combat.finish(heroFight());
    if (hit) {
      inp.hands[0].yank = inp.hands[1].yank = 0;
      hero.ghost();
      hero.attack("kick", 1, true);
      slowT = MOVES.finisher.time; fovKick = -MOVES.finisher.zoom;
      pushRing({ type: "finisher", n: hit.length });
    }
  }
}

/* ---------------- the loop ---------------- */
let lastTime = -1, fps = 60, titleDraw = -1, settleTitleAt = 0;
function wakeTitle() { settleTitleAt = performance.now() + 3600; }
const frameMetrics = FLAGS.debug ? createFrameMetrics() : null;
if (frameMetrics) for (const type of ["keydown", "pointerdown"]) addEventListener(type, (e) => {
  if (!e.repeat && G.state === "play" && G.input?.visible && !document.hidden && !G.held) frameMetrics.input(e.timeStamp);
}, { capture: true, passive: true });
if (frameMetrics) addEventListener("visibilitychange", () => frameMetrics.frame(0, 0, false));
const lastInfo = { calls: 0, tris: 0, views: 1 };
const samples = [];
const errSeen = new Set();
const SUN_PT = new THREE.Vector3(), SUN_OUT = { x: 0, y: 0 };
// Where the sun sits on the screen, for the shaft pass. Null when it is behind the camera. Flat play only.
function sunShaft() {
  SUN_PT.set(camera.position.x + SUN_DIR.x * 800, camera.position.y + SUN_DIR.y * 800, camera.position.z + SUN_DIR.z * 800);
  SUN_PT.project(camera);
  if (SUN_PT.z > 1) return null;
  SUN_OUT.x = SUN_PT.x * 0.5 + 0.5; SUN_OUT.y = SUN_PT.y * 0.5 + 0.5;
  return SUN_OUT;
}
function loop(time, frame) {
  try {
    const raw = lastTime < 0 ? 1 / 60 : (time - lastTime) / 1000;
    lastTime = time;
    if (G.mode === "title" && G.viewDone && !shot && !samples.length && !FLAGS.debug &&
        !renderer.xr.isPresenting && !G.held) {
      if (!settleTitleAt || hero.model === "loading") wakeTitle();
      if (time > settleTitleAt) return;
    }
    if (raw > 0 && raw < 1) fps += (1 / raw - fps) * 0.1;
    const dt = raw > 0 ? Math.min(raw, 1 / 30) : 1 / 1000;
    // a finisher runs the world slowly for a moment (real time)
    const slow = slowT > 0 && G.state === "play" ? MOVES.finisher.slow : 1;
    slowT = Math.max(0, slowT - dt);
    // a blow that lands stops the world for a few hundredths of a second (the hit-stop); the camera still shakes
    const stopped = hitStopT > 0 && G.state === "play";
    hitStopT = Math.max(0, hitStopT - dt);
    if (!G.held && !stopped) tick(dt * slow, frame, time);
    if (renderScale.frame(time, G.state === "play" && G.input?.visible && !document.hidden && !G.held && !renderer.xr.isPresenting)) renderer.setPixelRatio(flatPixelRatio());
    render(frame, dt);
    if (frameMetrics) frameMetrics.frame(time, performance.now(), G.state === "play" && G.input?.visible && !document.hidden && !G.held);
  } catch (e) {
    // an exception in the XR callback would stop three's loop for good: report it once and keep going
    const k = String(e && e.message);
    if (!errSeen.has(k)) { errSeen.add(k); console.error(e); }
  }
}
function render(frame, rdt = 0) {
  const xr = renderer.xr.isPresenting;
  if (!xr && document.hidden) return;
  if (loadRing.visible) loadRing.rotation.z -= 0.08;
  if (shot && !xr) applyShot();
  if (xr && frame && !compiledXR) {
    // multiview programs differ from the flat ones: compile them now, with the XR target bound
    renderer.compile(scene, camera);
    compiledXR = true;
  }
  // The title shares the game scene. Limit idle GPU use once it is built.
  if (G.mode === "title" && G.viewDone && !shot && !samples.length && !FLAGS.debug) {
    if (G.time - titleDraw < 1/30 - .001) return;
    titleDraw = G.time;
  }
  // A painted comic panel covers the canvas. The draw under it is what a software frame spends its time on,
  // and that stall runs past the music horizon, so the scene goes quiet while the music step still moves.
  if (!xr && G.state === "cutscene" && cutscenes.painted && !shot && !samples.length && !FLAGS.debug) return;
  const showRope = !!(webMesh && webMesh.visible && webMesh.count > 0);
  if (showRope) webMesh.visible = false;
  if (xr) renderer.render(scene, camera);
  else drawFlat(rdt);
  const info = xr ? renderer.info.render : bloom.last;
  if (!xr && showRope) paintRope();
  lastInfo.calls = info.calls; lastInfo.tris = info.triangles;
  lastInfo.views = xr ? renderer.xr.getCamera().cameras.length || 1 : 1;
  if (samples.length) readSamples();
  if (FLAGS.debug) debugTick();
}
// Pixels must be read in the same task as the draw (the XR framebuffer is gone after the callback).
function readSamples() {
  const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4);
  const read = ([fx, fy]) => { gl.readPixels(clamp(Math.floor(w * fx), 0, w - 1), clamp(Math.floor(h * (1 - fy)), 0, h - 1), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [px[0], px[1], px[2], px[3]]; };
  for (const q of samples.splice(0)) {
    try { q.resolve(Array.isArray(q.points) ? q.points.map(read) : Object.fromEntries(Object.entries(q.points).map(([k, p]) => [k, read(p)]))); } catch (e) { q.reject(e); }
  }
}

/* ---------------- the attract camera and named shots ---------------- */
// A slow orbit of the actual playable lookout. Use a separate body so
// going back to the title cannot move the player or release a held line.
let coverBody = null;
const coverInput = { head: { quat: new THREE.Quaternion() } };
function attract(t, dt) {
  const p = city.perch || city.start;
  if (!coverBody) {
    coverBody = createPlayer(city);
    teleport(coverBody, p.x, p.y, p.z);
    coverInput.head.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw);
  }
  rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); rig.updateMatrixWorld(true);
  view.setSkyline(true);
  hero.setVisible(true); hero.setOpacity(1); hero.setYaw(p.yaw);
  hero.update(dt, coverBody, null, coverInput);
  const wide = camera.aspect > 1, orbit = REDUCED ? 0 : Math.sin(t*.14);
  const yaw = p.yaw - .11 + .11*orbit, pitch = -.62 + .032*orbit;
  camera.rotation.set(pitch, yaw, 0, "YXZ");
  camera.position.set(wide ? .68*camera.aspect : 0, wide ? .24 : -.40, wide ? 3.45 : 4.35)
    .applyQuaternion(camera.quaternion);
  camera.position.x += p.x; camera.position.y += p.y + 1; camera.position.z += p.z;
  if (camera.fov !== 52) { camera.fov = 52; camera.updateProjectionMatrix(); }
}
let shot = null, diorama = null;
function shotPose(name) {
  const c = city, S = c.start, N = c.needle;
  switch (name) {
    case "start": return { pos: [S.x, S.y + COMFORT.standingHead, S.z], at: [S.x - Math.sin(S.yaw) * 100, S.y + 10, S.z - Math.cos(S.yaw) * 100] };
    case "needle": return { pos: [N.x + 45, 190, N.z - 256], at: [N.x, 230, N.z] }; // a clear line to the whole Needle, the sunset behind it
    case "canyon": return { pos: [-18, 24, -60], at: [-18, 60, -400] };
    case "harbour": return { pos: [-90, 28, 470], at: [-90, 80, 150] };
    case "aerial": return { pos: [120, 720, 640], at: [-40, 0, -200] };
    case "street": return { pos: [-154.5, 1.7, 30.5], at: [-162, 8, -300] }; // the sidewalk corner, clear of the traffic
    case "lamp": return { pos: [-154.7, 1.65, 1], at: [-154.7, 0.15, -8] }; // the pavement under one street lamp
    case "diorama": return { pos: [0, 1.65, 0], at: [0, 1.0, -1.1], diorama: true };
    default: return null;
  }
}
function applyShot() {
  rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); rig.updateMatrixWorld(true);
  camera.position.fromArray(shot.pos);
  camera.lookAt(shot.at[0], shot.at[1], shot.at[2]);
  if (camera.fov !== 70) { camera.fov = 70; camera.updateProjectionMatrix(); }
}
function setShot(name) {
  if (diorama) { diorama.removeFromParent(); diorama = null; }
  if (viewShotBefore) { setWorldVisible(viewShotBefore.world); renderer.setClearColor(COLORS.fog, 1); viewShotBefore = null; }
  shot = name ? shotPose(name) : null;
  if (hero && (flatOn || G.mode === "title")) hero.setVisible(!shot); // a named shot is the city, not the hero (flatFrame keeps it in step)
  if (!shot) return null;
  if (shot.diorama) {
    viewShotBefore = { world: worldVisible };
    setWorldVisible(false);
    renderer.setClearColor(0x1a1020, 1);
    diorama = view.makeDiorama(1.0);
    diorama.position.set(0, 1.0, -1.1);
    scene.add(diorama);
  }
  applyShot();
  return { pos: shot.pos.slice(), at: shot.at.slice() };
}

/* ---------------- the 2D page ---------------- */
// Flat play with no pointer lock (refused, or lost without a pause): how to get the mouse look back
let hintOn = false;
function lookHint(on) { if (on !== hintOn) $("#lookHint").hidden = !(hintOn = on); }
function showTitle(reenter) {
  settleTitleAt = 0;
  G.titleShows++;
  lookHint(false);
  document.documentElement.removeAttribute("data-pwa");
  document.body.dataset.mode = "title";
  const t = $("#title");
  t.hidden = false;
  const re = $("#reenter");
  if (reenter && lastMode) {
    re.hidden = false;
    $("#reenterBtn").textContent = lastMode === "ar" ? "RE-ENTER MIXED REALITY" : lastMode === "vr" ? "RE-ENTER VR" : "RE-ENTER ON THIS SCREEN";
    $("#reenterBtn").focus({ preventScroll: true });
  } else re.hidden = true;
  const sp = $("#stubPause");
  if (sp) sp.hidden = true;
}
function hideTitle() {
  document.body.dataset.mode = G.mode;
  $("#title").hidden = true;
  for (const d of document.querySelectorAll("dialog[open]")) d.close();
}
let lastPct = -1;
function loadBar(p) {
  const pct = Math.round(clamp(p, 0, 1) * 100);
  if (pct === lastPct) return;
  lastPct = pct;
  const bar = $("#load");
  bar.setAttribute("aria-valuenow", String(pct));
  $("#loadFill").style.transform = "scaleX(" + pct / 100 + ")";
  $("#loadText").textContent = pct >= 100 ? "The city is ready." : "Building the city… " + pct + " %";
  bar.classList.toggle("done", pct >= 100);
}
function setBusy(on) { for (const b of document.querySelectorAll("[data-enter]")) b.disabled = on; }
function note(text) { const n = $("#note"); n.textContent = text; n.hidden = !text; }

function wireTitle() {
  const enter = (mode) => {
    // the click is the user activation: wake the audio now, before anything waits
    audio.init();
    audioStarted = true;
    note("");
    // a click you can hear, or a word on how to turn the sound on (it may be off from the arcade's speaker button); a toast,
    // so the opening's own lines do not cover it
    if (audio.isOn) audio.sfx("ui"); else setTimeout(() => ui.toast(mode === "desktop" && !D.mobile.enabled ? "Sound is off. Press M to turn it on." : "Sound is off. Turn it on in the pause menu."), 900);
    // The Motion button opts into tilt and its permission prompt. Touch
    // starts with the same steady camera as the assisted ride.
    if (mode === "desktop") { wantFs = true; takeLook(false); startDesktop(); } else startXR(mode);
  };
  $("#enterAR").addEventListener("click", () => enter("ar"));
  $("#enterVR").addEventListener("click", () => enter("vr"));
  // PLAY WITH TOUCH turns the touch scheme back on, also after PLAY WITH MOUSE AND KEYBOARD turned it off (no-op on a computer)
  $("#playFlat").addEventListener("click", () => { D.mobile.use(true); enter("desktop"); });
  // a touch device with a fine pointer (a touch laptop, a 2-in-1) chooses its scheme: touch, or the mouse and keyboard
  const playMouse = $("#playMouse");
  if (playMouse) playMouse.addEventListener("click", () => { D.mobile.use(false); enter("desktop"); });
  $("#reenterBtn").addEventListener("click", () => enter(lastMode || "desktop"));
  // SOUND on the title: the arcade's speaker button (or another game) may have turned it off for every game here
  const soundBtn = $("#soundBtn");
  // "ON" only while the sound plays (or will at the first click): a sound that failed to start, or that the browser stopped,
  // says so, and a press of it starts it again instead of turning it off
  const soundLabel = () => { soundBtn.textContent = "SOUND: " + (!audio.isOn ? "OFF" : audio.running ? "ON" : "ON, NOT PLAYING"); soundBtn.setAttribute("aria-pressed", String(audio.isOn)); };
  soundBtn.addEventListener("click", () => {
    audioStarted = true;
    if (audio.isOn && (audio.stalled || audio.restarted)) audio.resume(); else { audio.init(); audio.toggle(); }
    saveNow(); soundLabel(); if (audio.isOn) audio.sfx("ui");
  });
  soundLabel();
  G.soundLabel = soundLabel;
  // a browser that stopped the sound gets it back on the next tap or key (both count as a user gesture)
  const retry = () => { if (audioStarted && audio.stalled) { audio.resume(); soundLabel(); } };
  addEventListener("pointerdown", retry, true);
  addEventListener("keydown", retry, true);
  const motionChoice = $("#comicMotion"), cue = $("#releaseCue");
  motionChoice.onchange = () => { settings.motionPreference = motionChoice.value; saveNow(); };
  cue.onchange = () => { settings.cue = cue.checked; saveNow(); };
  for (const [btn, dlg] of [["#howBtn", "#how"], ["#comfortBtn", "#comfort"]]) {
    $(btn).addEventListener("click", () => {
      const d = $(dlg);
      if (dlg === "#comfort") {
        motionChoice.value = settings.motionPreference;
        cue.checked = settings.cue !== false;
        $("#screenSettings").hidden = quest;
        const headset = $("#headsetOptions");
        headset.hidden = !(quest || !TOUCH_ONLY || FINE || G.supported?.vr || G.supported?.ar);
        headset.open = quest;
        for (const radio of headset.querySelectorAll("input")) radio.checked = radio.value === settings.preset;
      } else {
        for (const tip of d.querySelectorAll("[data-release]")) tip.hidden = settings.cue === false;
      }
      if (d.showModal) d.showModal(); else d.setAttribute("open", "");
      d.querySelector("h2").focus({ preventScroll: true });
      d.scrollTop = 0;
    });
  }
  for (const b of document.querySelectorAll("dialog [data-close]")) b.addEventListener("click", () => b.closest("dialog").close());
  for (const d of document.querySelectorAll("dialog")) d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  // the comfort preset: saved at once, and used from the next time you enter
  for (const r of document.querySelectorAll("input[name=preset]")) {
    r.checked = r.value === settings.preset;
    r.addEventListener("change", () => {
      if (!r.checked) return;
      comfort.applyPreset(r.value);
      settings.preset = r.value;
      if (isXR()) applyComfort(r.value);
      saveNow();
    });
  }
  // the title for the device: a computer, a phone or a tablet (touch only), or a touch device with a fine pointer (both buttons)
  const FINE = matchMedia("(any-pointer: fine)").matches, hide = (id, on) => { const e = $(id); if (e) e.hidden = !on; };
  if (TOUCH_ONLY) { const b = $("#playFlat"); b.textContent = b.dataset.labelTouch || "PLAY WITH TOUCH"; }
  hide("#touchNote", TOUCH_ONLY && !FINE); hide("#hybridNote", TOUCH_ONLY && FINE); hide("#deskNote", !TOUCH_ONLY); hide("#playMouse", TOUCH_ONLY && FINE);
  document.body.dataset.device = TOUCH_ONLY ? "touch" : "mouse";
  // the pad is the device in use once it connects (How to play puts its section first)
  addEventListener("gamepadconnected", () => { if (!TOUCH_ONLY && G.mode === "title") document.body.dataset.device = "pad"; });
  const quest = /OculusBrowser|Quest/i.test(navigator.userAgent);
  if (quest) document.body.dataset.device = "headset";
  if (quest && !matchMedia("(display-mode: standalone)").matches) $("#installHint").hidden = false;
  X.supported.then(({ vr, ar }) => {
    $("#enterAR").hidden = !ar;
    $("#enterVR").hidden = !vr;
    if (!vr && !ar && !TOUCH_ONLY) $("#noXR").hidden = false;
    document.body.dataset.xr = ar ? "ar" : vr ? "vr" : "none";
    G.supported = { vr, ar };
  });
  // flat play: a click on the city while paused goes back to play (the menu closes first, so the city takes the lock), and a
  // click with no lock takes it back (desktop.js fires no rope with it)
  renderer.domElement.addEventListener("pointerdown", () => {
    if (G.mode !== "desktop") return;
    // the click that resumes, or that asks for the lock, starts no swing (D.lock(true) tells desktop.js); the lock comes before
    // full screen (takeLook)
    if (G.state === "paused") { ui.closePause(); takeLook(); }
    else if (!D.locked) takeLook();
  });
  // a pause-menu button that ends the pause (RESUME) takes the lock inside its own click: the frame that resumes is too
  // late for a browser that allows it only in the click
  document.addEventListener("click", (e) => {
    if (G.mode === "desktop" && G.state === "paused" && !ui.paused && e.target.closest && e.target.closest("#fsMenu button")) takeLook();
  });
  document.addEventListener("onfullscreenchange" in document ? "fullscreenchange" : "webkitfullscreenchange", onFullscreen);
  D.onUnlock(() => { if (G.mode === "desktop" && (G.state === "play" || G.state === "intro")) { ui.openPause(); syncPauseState(); } });
  $("#version").textContent = "v" + VERSION;
  setBusy(false);
}

/* ---------------- test overrides and G.test (spec §12) ---------------- */
const ov = { press: [null, null], grip: [null, null], yank: [0, 0], aim: [null, null], lookX: 0, lookY: 0 };
const ovOn = [false, false], ovGrip = [false, false];
function applyOverrides(inp) {
  const c = Math.cos(G.rigYaw), s = Math.sin(G.rigYaw), R = rig.position;
  for (let i = 0; i < 2; i++) {
    const h = inp.hands[i];
    if (ov.press[i] === true) {
      h.trigger = 1; h.triggerDown = !ovOn[i]; h.triggerUp = false; h.holding = true; ovOn[i] = true;
    } else if (ov.press[i] === false) {
      h.trigger = 0; h.triggerUp = ovOn[i]; h.triggerDown = false; h.holding = false; ovOn[i] = false; ov.press[i] = null;
    }
    if (ov.grip[i] != null) {
      const v = ov.grip[i], on = v >= 0.7;
      h.grip = v; h.gripDown = on && !ovGrip[i]; h.gripUp = !on && ovGrip[i] && v < 0.4; ovGrip[i] = on;
    }
    if (ov.yank[i]) { h.yank = ov.yank[i]; ov.yank[i] = 0; }
    const t = ov.aim[i];
    if (t) {
      // aim at a world point from the hand's current aim origin: store it as a tracking-space direction
      const a = h.aimLocal.pos;
      const ax = R.x + a.x * c + a.z * s, ay = R.y + a.y, az = R.z - a.x * s + a.z * c;
      let dx = t.x - ax, dy = t.y - ay, dz = t.z - az;
      const l = Math.hypot(dx, dy, dz) || 1;
      dx /= l; dy /= l; dz /= l;
      rotY(-G.rigYaw, dx, dz, T);
      h.aimLocal.dir.set(T.x, dy, T.z);
    }
  }
}
const v3 = (v) => ({ x: +v.x, y: +v.y, z: +v.z });
const q4 = (q) => ({ x: q.x, y: q.y, z: q.z, w: q.w });
function inputSnapshot() {
  const inp = G.input;
  return {
    mode: inp.mode, kind: inp.kind, visible: inp.visible,
    head: { local: { pos: v3(inp.head.local.pos), quat: q4(inp.head.local.quat) }, pos: v3(inp.head.pos), quat: q4(inp.head.quat) },
    move: { ...inp.move }, turn: inp.turn, pitch: inp.pitch, jumpDown: inp.jumpDown, menuDown: inp.menuDown, mapDown: inp.mapDown, viewDown: !!inp.viewDown,
    hands: inp.hands.map((h) => ({
      side: h.side, index: h.index, connected: h.connected, kind: h.kind,
      gripLocal: { pos: v3(h.gripLocal.pos), quat: q4(h.gripLocal.quat) }, aimLocal: { pos: v3(h.aimLocal.pos), dir: v3(h.aimLocal.dir) },
      gripPos: v3(h.gripPos), gripQuat: q4(h.gripQuat), aimPos: v3(h.aimPos), aimDir: v3(h.aimDir),
      trigger: h.trigger, triggerDown: h.triggerDown, triggerUp: h.triggerUp, swingDown: !!h.swingDown, grip: h.grip, gripDown: h.gripDown, gripUp: h.gripUp,
      holding: h.holding, velRel: v3(h.velRel), yank: h.yank, palmUp: h.palmUp, joints: h.joints ? Array.from(h.joints) : null,
    })),
  };
}
G.test = {
  performance: () => frameMetrics ? frameMetrics.report() : null,
  resetPerformance: () => frameMetrics?.reset(),
  // logic without rendering; while held the loop only renders, so step owns time
  step(dt = 1 / 60, n = 1) { for (let i = 0; i < n; i++) tick(dt, null, null); return G.test.state(); },
  hold(on = true) { G.held = !!on; return G.held; },
  state() {
    const inp = G.input, S = X && X.session;
    return {
      mode: G.mode, state: G.state, frame: G.frame, time: G.time, ready: G.ready, viewDone: G.viewDone,
      pos: P ? v3(P.pos) : null, vel: P ? v3(P.vel) : null, onGround: P ? P.onGround : false, dead: P ? P.dead : null, frozen: P ? P.frozen : false,
      ropes: P ? P.ropes.map((r) => ({ state: r.state, len: r.len, lenTarget: r.lenTarget, tag: r.target ? r.target.tag : null, id: r.target ? r.target.id : null, tension: r.tension, anchor: v3(r.anchor) })) : [],
      progress: game ? JSON.parse(JSON.stringify(game.progress)) : null,
      rig: { x: rig.position.x, y: rig.position.y, z: rig.position.z, yaw: G.rigYaw },
      head: v3(inp.head.pos), headLocal: v3(inp.head.local.pos), bodyLocal: { ...G.bodyLocal },
      portalPhase: portal ? portal.phase : null, paused: G.state === "paused", visible: inp.visible, handsVisible, fps: +fps.toFixed(1),
      xr: { session: !!S, mode: X ? X.mode : null, multiview: !!renderer.xr.isMultiview, blend: S ? S.environmentBlendMode : null, frameRate: X ? X.frameRate : null, requestedFrameRate: X ? X.requestedFrameRate : null, features: X ? X.features.slice() : [] },
    };
  },
  teleport(x, y, z) { teleport(P, x, y, z); placeRig(G.rigYaw, x, y, z); return v3(P.pos); },
  // turn the chase view toward a world point (a test frame, not a control)
  face(x, z) {
    const yaw = Math.atan2(-(x - P.pos.x), -(z - P.pos.z));
    G.rigYaw = yaw;
    placeRig(yaw, P.pos.x, P.pos.y, P.pos.z);
    if (flatOn && flatcam) { flatcam.settle(); hero.setYaw(yaw); }
    return yaw;
  },
  toLocal(x, y, z) { const R = rig.position; rotY(-G.rigYaw, x - R.x, z - R.z, T); return { x: T.x, y: y - R.y, z: T.z }; },
  toWorld(x, y, z) { const R = rig.position; rotY(G.rigYaw, x, z, T); return { x: R.x + T.x, y: R.y + y, z: R.z + T.z }; },
  aimAt(side, x, y, z) { ov.aim[side] = x == null ? null : { x, y, z }; },
  aim(side) { const a = lastAim[side]; return a ? { ...a } : null; },
  press(side, on) { ov.press[side] = on == null ? null : !!on; },
  grip(side, v) { ov.grip[side] = v == null ? null : +v; },
  yank(side, speed) { ov.yank[side] = +speed || 0; },
  events: () => JSON.parse(JSON.stringify(ring.length < 128 ? ring : ring.slice(ringAt).concat(ring.slice(0, ringAt)))),
  input: () => inputSnapshot(),
  skipIntro() { if (portal && (G.state === "intro" || G.pausedFrom === "intro")) portal.skip(); },
  // a comic scene now, whatever the flags and the save say (arg: a district's { id, name, left, clog })
  story(name, arg) { story(name, arg, true); },
  cutscene: () => cutscenes.info(),
  cutsceneArt: () => cutscenes.preload(), // resolves when every picture has loaded or failed
  wakeKing() { if (game && game.wakeKing) game.wakeKing(); },
  clearClog(id) { if (game && game.clearClog) game.clearClog(id); },
  portal: () => (portal ? portal.info() : null),
  lakeDrop: () => (lakeDrop ? { ...lakeDrop } : null),
  ui: () => (ui && ui.info ? ui.info() : { paused: !!(ui && ui.paused), panel: null, buttons: [] }),
  uiPress(id) { if (ui && ui.press) ui.press(id); },
  reality: () => (comfort && comfort.realityInfo ? comfort.realityInfo() : { planes: X.planes.size, meshes: X.meshes.size, maxFade: 0 }),
  camera: (name) => setShot(name),
  // flat play: turn the view by dx (yaw, left is +) and dy (pitch, up is +) radians at the next frame, like a mouse move
  look(dx = 0, dy = 0) { ov.lookX += +dx || 0; ov.lookY += +dy || 0; },
  // flat play: where the camera is and what the hero does ({ on: false } everywhere else)
  flat: () => (flatcam && flatOn ? { on: true, camera: v3(camera.position), quat: q4(camera.quaternion), fov: camera.fov, ...flatcam.info(), forward: v3(flatcam.forward), hero: hero.info() } : { on: false }),
  // flat play: the auto target. { on, tier, target, hand, side, ndc, inView, behind, pref, avoid, cue, specialNear, picks, rays }; on is
  // false outside flat play and in the opening. ndc is where the target lands on the screen of the camera now.
  target() {
    const on = !!(picker && pickerOn && flatOn && !isXR()), o = picker ? { ...picker.info() } : {};
    if (on && o.target) { project(TCTX, o.target.x, o.target.y, o.target.z, PROJ); o.ndc = { x: PROJ.x, y: PROJ.y }; o.inView = PROJ.inView; o.behind = PROJ.behind; }
    o.on = on; o.cue = !!(on && !G.input.easySwing && settings.cue !== false && (releaseWindow(P, P.ropes[0], DRAG[0]) || releaseWindow(P, P.ropes[1], DRAG[1])));
    return JSON.parse(JSON.stringify(o));
  },
  renderInfo: () => ({ ...lastInfo }),
  // one frame through the real render path (the bloom passes included) while the loop is off; pixels can be read after it
  // dt: real seconds since the last draw, for what fades in real time (the shake, the impact frame, the spider-sense)
  render(dt = 0) { render(null, dt); return { ...lastInfo }; },
  // the people and the signs (js/street.js): counts, states, reactions; people: every person out, for the scenario checks
  street: (all) => ({ ...street.info(), view: streetView.info(), people: all ? street.people.filter((p) => p.on).map((p) => ({ id: p.id, x: p.x, z: p.z, yaw: p.yaw, state: p.state, pose: p.pose, onWalk: street.onWalk(p) })) : undefined }),
  bloom: () => ({ ...bloom.info(), want: bloomLevel() }),
  // change saved settings for a test (not saved): settings({ verse: "calm" }); returns a copy of them all
  settings(o) { if (o) Object.assign(settings, o); return { ...settings }; },
  // tune the Verse numbers for a test (VERSE in motion.js): verse({ lines: 0 }); returns a copy of them all
  verse(o) { if (o) Object.assign(VERSE, o); return { ...VERSE }; },
  // the city action (flat play): fights, cars, jobs, the moves, and the screen bits
  action: () => ({ on: actionOn(), driving, sprinting, energy, roll: P.roll || 0, combat: combat.info(), cars: cars.info(), jobs: jobs.info(), hud: actHud.info(), view: actionView.info(), figures: figures.info(), save: JSON.parse(JSON.stringify(save.jobs)), ropeTargets: [...ropeIds], cueAir: cueAir.slice(), slowT, hero: G.hero.info().pose, zip: zip ? { ...zip } : null, hitStop: hitStopT, win: lastWin ? { ...lastWin, hold: winHold } : null, miss: lastMiss ? { ...lastMiss, hold: missHold } : null,
    verse: { mode: verseMode(), impact: motion.flash, sense: motion.sense, plate: motion.frame.plate, mood: motion.frame.mood, moodHurt: motion.frame.moodHurt, moodFight: motion.frame.moodFight, smear: G.hero.info().smear, cam: flatcam.info() } }),
  // the goon as the figures draw him (on threes in flat play)
  goonView(id) { const g = combat.goons.find((q) => q.id === id); if (!g) return null; const v = goonOnThrees(g); return { phase: v.phase, poseT: v.poseT, pose: v.pose, x: v.x, z: v.z }; },
  // start a job (type: sludge, catch, washer, pizza, balloon, brawl, taxi, thief) at the nearest offer of that type, or at the hero
  job(type, mission) { const o = jobs.offers.find((q) => q.type === type) || null; jobs.start(type, o, heroFight(), mission ? { mission } : undefined); return jobs.info(); },
  // The live getaway's cruise speed, or 0 when the job has no car.
  jobPace() { const c = jobs.active && jobs.active.data && jobs.active.data.car; return c && c.auto ? c.auto.speed : 0; },
  // Set the live job clock. The copy from action() is not the live one. Returns the timer, or false when nothing is running.
  jobClock(t) { const A = jobs.active; if (!A) return false; A.timer = +t; return A.timer; },
  // A free balloon, this many metres up. Returns false when the live job is not a balloon still in the air.
  jobFloat(y) { const A = jobs.active; if (!A || A.type !== "balloon" || !A.data || !A.data.b || A.data.b.held) return false; A.data.b.free = true; A.data.b.y = +y; return A.data.b.y; },
  // The person on the edge lets go. Returns false when the live job is not a rescue still in the air.
  jobFall() {
    const A = jobs.active;
    if (!A || A.type !== "catch" || !A.data || A.data.caught || A.data.falling) return false;
    const D = A.data;
    D.falling = true;
    if (D.p && D.out) { D.p.x = D.out.x; D.p.z = D.out.z; D.p.pose = 12; }
    return true;
  },
  // Start story mission i (0 thief, 1 catch, 2 brawl, 3 pizza). 4 or more ends the route and the clog card can show.
  storyMission(i = 0) {
    const n = Math.max(0, Math.min(STORY_ROUTE.length, i | 0));
    routeForce = n < STORY_ROUTE.length;
    save.jobs.sludge = true;
    save.jobs.route = n;
    syncStory();
    if (jobs.active) jobs.cancel();
    jobs.events.length = 0;
    routeRetry = routeForce ? 0.02 : -1;
    return n;
  },
  gauntlet() { return startGauntlet() ? jobs.info() : null; },
  arena: () => jobs.arena(),
  jobOffers(on = true) { save.jobs.sludge = !!on; return jobs.info().offers; },
  spawnGoon(x, y, z, aggro = true) { const g = combat.spawn(x, y, z, "test"); g.aggro = aggro; return g.id; },
  // get into the nearest parked car (or the given one), and out
  // the street cars within r of the hero now (cars.js trafficAt), nearest first, and the hidden (stolen) instances
  traffic(r = 60) {
    const T = view.traffic(), out = [];
    if (T) for (let i = 0; i < T.n; i++) {
      const t = trafficAt(T, i, G.time);
      if (Math.abs(t.y) < 1 && Math.hypot(t.x - P.pos.x, t.z - P.pos.z) < r) out.push({ i, x: t.x, z: t.z, yaw: t.yaw, fx: t.fx, fz: t.fz, speed: t.speed, s: t.s, len: t.len, paint: t.paint });
    }
    out.sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z));
    return { list: out, hidden: view.trafficHidden(), near: trafficNear() };
  },
  enterCar(id) { const c = id == null ? cars.near(P.pos.x, P.pos.y, P.pos.z) : cars.cars.find((q) => q.id === id && q.on); if (c) enterCar(c); return driving; },
  exitCar() { if (driving) exitCar(); return !driving; },
  attack() { return tryAttack(); },
  // End the live job on the next update: the runner, the crew, or a catch already in hand. The copy from action() is not the live one.
  finishJob() {
    const A = jobs.active;
    if (!A || !A.data) return false;
    const D = A.data;
    const down = (g) => { if (g) { g.hp = 0; g.state = "down"; g.on = false; } };
    if (A.type === "thief") down(D.runner);
    else if (A.type === "sludge") { D.crew = true; D.hold = false; down(D.runner); for (const g of combat.group("job")) down(g); }
    else if (A.type === "brawl" || A.type === "mugging") { if (A.type === "brawl") D.wave = 2; for (const g of combat.group("job")) down(g); }
    else if (A.type === "getaway") { D.stopped = true; D.crew = true; for (const g of combat.group("job")) down(g); }
    else if (A.type === "tanker") { D.seals = 99; for (const g of combat.group("job")) down(g); }
    else if (A.type === "catch") { D.falling = true; D.caught = true; }
    else if (A.type === "washer") D.caught = true;
    else if (A.type === "balloon") {
      D.b.free = true; D.b.held = true;
      if (D.kid) { D.kid.x = P.pos.x; D.kid.y = P.pos.y; D.kid.z = P.pos.z; }
    }
    else if (A.type === "pizza" && D.drop) {
      P.pos.x = D.drop.x; P.pos.y = D.drop.y; P.pos.z = D.drop.z;
      P.onGround = true;
    }
    else if (A.type === "lid") D.held = JOB.lid.hold;
    else if (A.type === "gust") D.n = JOB.gust.need;
    else if (A.type === "wheel") D.stop = true;
    else if (A.type === "kite") D.done = true;
    else if (A.type === "line") D.done = true;
    else return false;
    return true;
  },
  // Drop the live job's clock so the next update fails it (a chase says they got away).
  failJob() {
    const A = jobs.active;
    if (!A) return false;
    A.timer = 0;
    return true;
  },
  sample: (points) => new Promise((resolve, reject) => samples.push({ points, resolve, reject })),
};

/* ---------------- debug ---------------- */
let dbgEl = null, dbgT = 0;
function debugTick() {
  if (!dbgEl) { dbgEl = document.createElement("pre"); dbgEl.id = "debug"; document.body.appendChild(dbgEl); }
  const now = performance.now();
  if (now - dbgT < 500) return;
  dbgT = now;
  const m = frameMetrics.report(), ms = n => n === null ? "n/a" : n.toFixed(1);
  const p = P ? P.pos : { x: 0, y: 0, z: 0 };
  dbgEl.textContent = `${lastInfo.calls} calls  ${(lastInfo.tris / 1000).toFixed(0)}k tris  ${lastInfo.views} view(s)\n${G.mode} / ${G.state}  pos ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}\nPlay: ${ms(m.fps)} fps • p95 ${ms(m.p95Ms)} / p99 ${ms(m.p99Ms)} ms\n>50ms: ${m.over50}/${m.frames} • input→submit p95 ${ms(m.inputSubmitP95Ms)} ms (${m.inputs})\n3D: ${renderer.domElement.width}×${renderer.domElement.height} • scale ${renderScale.scale.toFixed(2)}`;
}

/* ---------------- boot ---------------- */
function onResize() {
  settleTitleAt = 0;
  if (!renderer || renderer.xr.isPresenting) return;
  renderScale.reset();
  renderer.setPixelRatio(flatPixelRatio());
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
async function boot() {
  if (FLAGS.emulate) {
    try { await installEmulator(); } catch (e) { console.error("The Quest emulator did not load:", e); }
  }
  createStage();
  X.onStart(onSessionStart);
  X.onEnd(onSessionEnd);
  X.onReset(() => { pendingReset = true; });
  X.onVisibility((state) => {
    frameMetrics?.frame(0, 0, false);
    const vis = state === "visible";
    if (!vis) {
      // hidden or blurred (a system menu): freeze, hide the hands, quiet the sound, keep the ropes
      showHands(false);
      audio.duck(true);
      if (state === "hidden") audio.suspend();
      saveNow();
    } else {
      showHands(isXR());
      if (audioStarted) audio.resume(); // never create the sound outside a user gesture
      audio.duck(G.state === "paused");
      if (G.state === "play") { ui.openPause(); syncPauseState(); }
    }
  });
  renderer.setAnimationLoop(loop);
  addEventListener("resize", onResize);
  renderer.domElement.addEventListener("webglcontextrestored", wakeTitle);
  addEventListener("pageshow", e => { if (e.persisted) wakeTitle(); });
  const interrupt = () => {
    if (flatOn && !isXR() && (G.state === "play" || G.state === "intro")) {
      ui.openPause();
      syncPauseState();
    }
  };
  addEventListener("blur", interrupt);
  addEventListener("pagehide", () => { interrupt(); saveNow(); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { interrupt(); saveNow(); }
    // on the phone (flat) the page itself hides; in a headset session the XR visibility callback above does this
    if (!isXR()) { if (document.hidden) audio.suspend(); else if (audioStarted) audio.resume(); }
  });

  // PWA launch (spec §6): the icon tap is the user activation, so ask for the session before building the city
  let launched = false;
  if (FLAGS.pwa) {
    // no audio.init() here: with no click it would only warn. The first trigger or grip press wakes it (onSessionStart)
    for (const m of ["ar", "vr"]) {
      try { await X.start(m); launched = true; break; } catch (e) { /* that mode is not here: try the next */ }
    }
  }
  if (!launched) showTitle(false);
  createWorld();
  wireTitle();
  G.ready = true;
  if (pendingStart && X.session) { pendingStart = false; enterPlay(G.mode); }
}
boot().catch((e) => { console.error(e); window.swingLaunch?.failed(e.message); note("The game did not start. Reload the page."); });
