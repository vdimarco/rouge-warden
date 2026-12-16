// In Full Swing: the camera for flat screens. A chase camera behind and above the hero, turned by the look input, that swings
// toward your travel while you swing and never goes inside a building; V (or the Y button, or the eye button) moves it to the
// hero's eyes and back. It drives camera.position and camera.quaternion in world space, so the camera is a child of the scene.
// The arm hangs from a pivot above the hero's head and always points up from it, so the camera never drops below the head and
// never looks up at the hero from underneath. Looking down swings the arm up with the view. Looking up past the default
// lowers the arm toward a floor just over the head (and past level shortens it a little), while the view tilts up on its
// own: the hero slides down the screen and the aim (the middle of the screen) stays above the head.
import * as THREE from "three";
import { COMFORT, FLATCAM } from "./config.js";

const DEG = Math.PI / 180;
const ARM = FLATCAM.arm;        // the spring arm, metres from the pivot
const ARM_FAST = 5.6;           // it lets out a little at speed
const DRIVE_ARM = 1.7;          // behind a car the arm is this much longer
const ARM_UP = 0.9;             // looking up from level to the limit shortens it to this part of its length
const PIVOT_UP = 0.35;          // the pivot sits this far above the eyes, so the middle of the view is above the head
const OVER_HEAD = 0.45;         // looking up brings the camera down to this height above the eyes, and no lower
const PITCH_MIN = -60 * DEG, PITCH_MAX = 25 * DEG, PITCH_FP = 85 * DEG; // at +25 degrees the head is still in view, near the bottom
const PITCH0 = FLATCAM.pitch0;  // the default view looks down 20 degrees, over the hero's head
const NEAR_HIT = 0.3;           // stays this far off a wall
const MIN_DIST = 0.35;          // never closer than this to the pivot: closer than about 1.2 m the camera is nearly in the head
const FADE_FROM = 1.5, FADE_TO = 0.8; // the hero fades out between these camera distances
const FOLLOW_TAU = FLATCAM.followTau; // s, the swing toward your velocity
const HOLD_LOOK = FLATCAM.holdLook;   // s of no follow after a look input
const FOV_TP = [70, 88], FOV_FP = [75, 87], FOV_V = [15, 35]; // degrees at rest and at speed; the speeds (m/s) that span them
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (dt, rate) => 1 - Math.exp(-dt * rate);
const stepK = (t, secs) => { const k = t / secs; return k * k * (3 - 2 * k); }; // the smooth step of turnTo (made once, so a frame allocates nothing)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// the Verse camera (drawn only, never aimed with): a bank into the turn of a swing, and a shake from blows. The shake follows
// the "trauma" model (Squirrel Eiserloh, GDC 2016): blows add trauma 0..1, it decays, and the shake grows with its square.
const BANK_MAX = 7 * DEG, BANK_K = 0.006, BANK_RATE = 3; // rad at most, rad per m/s² across the view, the ease
const SHAKE = { decay: 1.8, move: 0.22, turn: 1.6 * DEG, roll: 3 * DEG }; // trauma per s; m, rad and rad at full trauma

// Exact critically damped tracking. Only framing changes are filtered.
// The player pivot, look deltas and collision limits stay current.
function channel(initial, rate) {
  let x = initial, v = 0;
  return {
    reset(value) { x = value; v = 0; },
    step(goal, dt) {
      const offset = x - goal, j = v + rate * offset, decay = Math.exp(-rate * dt);
      x = goal + (offset + j * dt) * decay;
      v = (v - rate * j * dt) * decay;
      return x;
    }
  };
}

// See along the current face, then pan across the open side before the
// rider turns. Waiting until the new wall is underfoot puts the back of
// the camera arm inside the old building. Use the actual supporting box.
function runYaw({wall, wallRun:run, pos, cfg}, speed) {
  const sign = Math.sign(run.side), c = run.corner, b = wall.collider;
  const angle = 1.02;
  if (c) return Math.atan2(c.nx, c.nz) + sign * (angle - Math.PI / 2) * smooth(0, 1, c.t);
  let lead = 0;
  if (b?.type === "box") {
    const distance = Math.abs(wall.nx) > .5
      ? (sign * wall.nx > 0 ? b.maxZ - pos.z : pos.z - b.minZ)
      : (sign * wall.nz < 0 ? b.maxX - pos.x : pos.x - b.minX);
    const start = cfg.climb.traverse.lead;
    lead = smooth(start + speed * .42, start, distance);
  }
  return Math.atan2(wall.nx, wall.nz) + sign * angle * (1 - lead);
}

export function createFlatCam(camera, city) {
  const E = new THREE.Euler(0, 0, 0, "YXZ");
  const HIT = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, collider: null }, SPH = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
  const T = new THREE.Vector3(), EYE = new THREE.Vector3(), DIR = new THREE.Vector3(), BACK = new THREE.Vector3(), POS = new THREE.Vector3();
  const S = { yaw: 0, pitch: PITCH0, dist: ARM, room: ARM, el: PITCH0, blend: 1, fp: false, hold: 9, fov: FOV_TP[0], keyEdge: false, settle: false, turn: null };
  const VX = { zoom: 0, fov: 0, bank: 0, lat: 0, pvx: 0, pvz: 0, trauma: 0, t: 0, ox: 0, oy: 0, rx: 0, ry: 0, rz: 0 }; // the Verse camera

  const center = channel(0, 10), boom = channel(ARM, 14), rise = channel(0, 15), shoulder = channel(.95, 15);
  const FC = {
    active: false,
    yaw: 0, pitch: PITCH0, forward: new THREE.Vector3(0, 0, -1), firstPerson: false, fovWant: null,
    pos: POS, dist: ARM, opacity: 1, following: false, lifting: false, blocked: false,
    // First person (the old view) or third. Turning the view between them eases over about half a second.
    setFirstPerson(b) { S.fp = !!b; FC.firstPerson = S.fp; },
    toggle() { FC.setFirstPerson(!S.fp); },
    // V is read here so the camera works with any input; main also calls toggle() on input.viewDown. takeKey() gives both
    // one edge, so a press that both paths see is one toggle.
    takeKey() { const k = S.keyEdge; S.keyEdge = false; return k; },
    setYaw(y) { S.yaw = FC.yaw = wrap(y); },
    setPitch(p) { S.pitch = FC.pitch = clamp(p, -PITCH_FP, PITCH_FP); },
    // Start the view: yaw, pitch (the default looks down at the hero), and whether the camera starts at the eye (it then
    // pulls out to the chase position, unless a first-person flag holds it there).
    reset(yaw, pitch = PITCH0, atEye = false, deck = false) {
      S.yaw = FC.yaw = wrap(yaw); S.pitch = FC.pitch = pitch; S.hold = 9; S.dist = S.room = ARM; S.recover = false; S.settle = false; S.turn = null;
      center.reset(deck ? 1 : 0); boom.reset(deck ? 3.55 : ARM); rise.reset(0); shoulder.reset(deck ? .08 : .95);
      if (deck) { camera.fov = 54; camera.updateProjectionMatrix(); }
      VX.lat = VX.bank = VX.trauma = VX.zoom = VX.pvx = VX.pvz = 0;
      S.fp = FC.firstPerson = false; S.blend = atEye ? 0 : 1;
    },
    // the Verse camera: bank and shake on (main sets them from the Comic motion setting)
    bankOn: true, shakeOn: true,
    // a blow: add trauma (0..1); the shake is its square, so small knocks stay small
    shake(amount) { if (FC.shakeOn) VX.trauma = Math.min(1, VX.trauma + amount); },
    // a snap zoom on a strong blow: the view narrows by part (0.12 is 12 %) at once and eases back over about six frames
    snap(part) { if (FC.shakeOn) VX.zoom = Math.max(VX.zoom, part); },
    // Before the draw: lean and shake the camera (real time, so a hit-stop still shakes). True when it moved the camera: then
    // call restore() after the draw.
    post(dt, apply = true) {
      dt = clamp(dt || 0, 0, 0.1);
      VX.t += dt;
      VX.trauma = FC.shakeOn ? Math.max(0, VX.trauma - SHAKE.decay * dt) : 0;
      VX.zoom *= FC.shakeOn ? Math.exp(-dt * 30) : 0;
      if (VX.zoom < 1e-3) VX.zoom = 0;
      if (!apply) return false;
      const k = VX.trauma * VX.trauma, t = VX.t;
      // noise from three sines a side: smooth, never a pattern you notice
      const n = (a, b, c) => (Math.sin(t * a) + Math.sin(t * b + 1.3) * 0.6 + Math.sin(t * c + 2.1) * 0.3) / 1.9;
      VX.ox = n(47, 71, 113) * SHAKE.move * k; VX.oy = n(53, 79, 101) * SHAKE.move * k;
      VX.rx = n(37, 61, 97) * SHAKE.turn * k; VX.ry = n(41, 67, 89) * SHAKE.turn * k; VX.rz = n(43, 59, 107) * SHAKE.roll * k;
      const roll = (FC.bankOn ? VX.bank : 0) + VX.rz;
      if (Math.abs(roll) + k < 1e-5 && !VX.zoom) return false;
      if (VX.zoom) { VX.fov = camera.fov; camera.fov = VX.fov * (1 - VX.zoom); camera.updateProjectionMatrix(); }
      E.set(S.pitch + VX.rx, S.yaw + VX.ry, roll);
      camera.quaternion.setFromEuler(E);
      camera.position.copy(POS);
      camera.position.x += Math.cos(S.yaw) * VX.ox; camera.position.z -= Math.sin(S.yaw) * VX.ox; camera.position.y += VX.oy;
      return true;
    },
    // Ease the pitch to the default over the next second (the hand-off from the intro), until you move the view yourself.
    settle() { S.settle = true; },
    // Turn the view to face yaw (radians) over secs (0.4 s by default): a swing from a wall in third person. It does not start the
    // timer of the look hold. First person never turns by itself.
    turnTo(yaw, secs = FLATCAM.turnSecs) {
      if (S.fp) return;
      S.turn = { d: wrap(yaw - S.yaw), t: 0, secs: Math.max(0.05, secs) };
    },
    // The frame. look = { dx: yaw radians turned (left is +), dy: pitch radians tilted (up is +) }; flags = { swinging, lift, forceFirst }.
    update(dt, P, hero, look, flags) {
      dt = clamp(dt || 0, 0, 0.1);
      const dx = (look && look.dx) || 0, dy = (look && look.dy) || 0;
      const fp = S.fp || !!(flags && flags.forceFirst);
      S.yaw = wrap(S.yaw + dx);
      // third person has a narrower range than first person: a view left outside it (by V or the intro's hand-off) eases back
      // in instead of snapping, and the look cannot push it further out meanwhile
      let p = clamp(S.pitch + dy, -PITCH_FP, PITCH_FP);
      if (!fp && p > PITCH_MAX) p = S.pitch > PITCH_MAX ? PITCH_MAX + (Math.min(p, S.pitch) - PITCH_MAX) * (1 - ease(dt, 6)) : PITCH_MAX;
      else if (!fp && p < PITCH_MIN) p = S.pitch < PITCH_MIN ? PITCH_MIN + (Math.max(p, S.pitch) - PITCH_MIN) * (1 - ease(dt, 6)) : PITCH_MIN;
      S.pitch = p;
      if (Math.abs(dx) + Math.abs(dy) > 1e-4) { S.hold = 0; S.settle = false; } else S.hold += dt;
      if (S.settle) {
        S.pitch += (PITCH0 - S.pitch) * ease(dt, 3.5);
        if (Math.abs(PITCH0 - S.pitch) < 0.004) S.settle = false;
      }
      const vx = P.vel.x, vy = P.vel.y, vz = P.vel.z, hs = Math.hypot(vx, vz), speed = Math.hypot(hs, vy);
      // a swing from a wall turns the view toward the swing (turnTo): a smooth step over about 0.4 s, on top of any look input
      const tn = S.turn;
      if (tn) {
        const t1 = Math.min(tn.secs, tn.t + dt);
        S.yaw = wrap(S.yaw + tn.d * (stepK(t1, tn.secs) - stepK(tn.t, tn.secs)));
        tn.t = t1;
        if (t1 >= tn.secs || fp) S.turn = null;
      }
      // The lift. While a rope flies or holds (or you fall or fly faster than 6 m/s) and you have not moved the view for 0.7 s, the
      // pitch eases up to FLATCAM.lift, where the next buildings are. It only raises the pitch, and it leaves the follow timer alone.
      // main turns flags.lift off while a clog or a pipe is near the view: the lift would pull it off the screen.
      const rope = !!P.ropes && (P.ropes[0].state !== "idle" || P.ropes[1].state !== "idle");
      // At altitude the next targets are below the horizon. Ease toward
      // the streets until the chase comes back between the buildings.
      const overhead = flags?.skyline ? smooth(65, 155, P.pos.y) : 0;
      const aim = FLATCAM.lift - .55 * overhead;
      FC.lifting = !!(flags && flags.lift) && !fp && S.hold > FLATCAM.liftHold && (rope || (!P.onGround && !P.wall && speed > 6)) && S.pitch < aim;
      if (FC.lifting) S.pitch += (aim - S.pitch) * ease(dt, FLATCAM.liftRate);
      // while you swing and move fast, the view turns slowly toward where you go (never right after you moved it yourself)
      FC.following = !!(flags && flags.swinging) && !fp && speed > 6 && hs > 3 && S.hold > HOLD_LOOK && !S.turn;
      if (FC.following) S.yaw = wrap(S.yaw + wrap(Math.atan2(-vx, -vz) - S.yaw) * ease(dt, 1 / FOLLOW_TAU) * smooth(3, 7, hs));
      // A deliberate look still takes precedence. The angular cap keeps
      // landing on a wall and changing direction readable in portrait.
      const corner = P.wallRun?.corner;
      if (dt > 0 && !fp && P.wall && P.wallRun?.lateral && !S.turn && S.hold > (corner ? 0 : .22)) {
        const delta = wrap(runYaw(P, hs) - S.yaw);
        let turn = clamp(delta * ease(dt, 8.5), -dt * 3.9, dt * 3.9);
        // A late catch can start halfway into the usual lead time. Clear
        // the second face while still over the open part of the stride.
        if (corner) {
          const sign = corner.sign;
          const behind = sign * wrap(S.yaw - Math.atan2(corner.nx, corner.nz));
          const time = Math.max(0, .68 * corner.length - corner.distance) / Math.max(1, hs);
          if (behind > 0) turn = sign * Math.max(-10.5 * dt, Math.min(sign * turn, -behind * dt / (time + dt)));
        }
        S.yaw = wrap(S.yaw + turn);
        FC.following = true;
      }
      // driving (flags.drive: the car's yaw): the view swings round behind the car, faster than a swing's follow
      if (flags && flags.drive != null && !fp && S.hold > HOLD_LOOK * 0.5) { FC.following = true; S.yaw = wrap(S.yaw + wrap(flags.drive - S.yaw) * ease(dt, 2.2) * smooth(0.5, 4, hs)); }
      FC.yaw = S.yaw; FC.pitch = S.pitch;
      // the bank: lean into the pull across the view while you swing or fly fast in third person
      if (dt > 0) {
        const ax = (vx - VX.pvx) / dt, az = (vz - VX.pvz) / dt, lat = ax * Math.cos(S.yaw) - az * Math.sin(S.yaw);
        VX.pvx = vx; VX.pvz = vz;
        VX.lat += (clamp(lat, -60, 60) - VX.lat) * ease(dt, 6);
        const air = !fp && !P.onGround && !P.wall && (rope || speed > 10) && !(flags && flags.drive != null);
        VX.bank += ((air ? clamp(-VX.lat * BANK_K, -BANK_MAX, BANK_MAX) : 0) - VX.bank) * ease(dt, BANK_RATE);
      }
      const cp = Math.cos(S.pitch);
      DIR.set(-Math.sin(S.yaw) * cp, Math.sin(S.pitch), -Math.cos(S.yaw) * cp); // the way the camera looks
      FC.forward.copy(DIR);

      // the blend between the eye (0) and the chase position (1)
      S.blend += ((fp ? 0 : 1) - S.blend) * ease(dt, 7);
      if (Math.abs(S.blend - (fp ? 0 : 1)) < 0.003) S.blend = fp ? 0 : 1;
      // Physics has already cleared the lip. Follow the hands and body
      // over it, including in the obstruction probe, until they catch up.
      const subject = hero?.mantling ? hero.root.position : P.pos;
      const px = subject.x, py = subject.y, pz = subject.z;
      EYE.set(px, py + COMFORT.standingHead, pz);
      // A continuous blend leaves shoulder room on foot and centers the
      // body while flying. Keep the collision probe on the same pivot.
      // Stay centered on a runner. A slow cling leaves some shoulder
      // room for aiming, without a second camera move at the next leap.
      const framing = P.wall ? .74 + .26 * smooth(3, 10, speed) : P.onGround && !flags?.deck ? .26 : 1;
      const flight = center.step(flags?.skyline && !fp ? framing : 0, dt);
      // Rise into the aiming position when looking high on foot, while
      // allowing a low tracking angle during a free aerial launch.
      const track = flight * (1 - smooth(.0, .25, S.pitch) * (1 - smooth(.26, 1, flight)));
      T.set(px, EYE.y + PIVOT_UP - .67*track, pz);

      // the arm: longer at speed, and a little shorter as you look up past level (the hero keeps its size in ordinary play)
      const full = (ARM + (ARM_FAST - ARM) * smooth(FOV_V[0], FOV_V[1], speed)) * (flags && flags.drive != null ? DRIVE_ARM : 1);
      // On a fast rope the arm lets out further, so the body takes less of the frame and the avenue
      // ahead keeps the rest. A stand stays on the ordinary arm. Haigh-Hutchinson, lead room.
      const airborne = !P.onGround && rope;
      // Phone lenses already widen with speed. Retain the silhouette
      // through take-off with less dolly travel and matching headroom.
      const widePhone = flags?.phone && camera.aspect > 1;
      const extension = flags?.skyline ? .16 : widePhone ? .82 : 2.6;
      const length = flags?.deck ? 3.55 : flags?.skyline ? full - .65 * smooth(.26, 1, flight) * smooth(70, 145, py) : full;
      // In shallow landscape a steep dive foreshortens the rider. Ease
      // closer on the existing collision-tested arm, then open for landing.
      const closing = widePhone && flags.skyline && airborne && !fp
        ? .94 * smooth(12,35,-P.vel.y) * smooth(8,34,py) : 0;
      const reach = boom.step(length - closing + (airborne ? extension * smooth(11, 16, hs) : 0), dt);
      const extraLift = rise.step(airborne ? (widePhone ? .73 : 1.15) * smooth(8, 14, hs) : 0, dt);
      const arm = reach * (1 - (1 - ARM_UP) * smooth(0, PITCH_MAX, S.pitch));
      // its angle: the view's while you look down; above the default it bends smoothly toward the floor over the head
      // (with the same slope at the default, so the camera never jerks there)
      const top = -Math.asin(clamp((OVER_HEAD - PIVOT_UP) / arm, 0, 1)), bend = top - PITCH0;
      const el = S.pitch <= PITCH0 || bend <= 0 ? S.pitch : S.pitch * track + (1-track)*(PITCH0 + bend * Math.tanh((S.pitch - PITCH0) / bend));
      const ce = Math.cos(el);
      S.el = el;
      BACK.set(Math.sin(S.yaw) * ce, -Math.sin(el), Math.cos(S.yaw) * ce); // from the pivot out to the camera

      // the room behind: never through a building or under the street
      let room = reach;
      FC.blocked = false;
      if (S.blend > 0.001) {
        const hit = city.raycast(T.x, T.y, T.z, BACK.x, BACK.y, BACK.z, arm + NEAR_HIT, HIT);
        if (hit) { room = Math.max(MIN_DIST, hit.t - NEAR_HIT); FC.blocked = true; }
        // (the arm always points up from the pivot, so it never reaches under the street)
        // the camera is a small ball: back off if the ball still touches something (a corner the ray slipped past)
        for (let k = 0; k < 3; k++) {
          const a = Math.min(arm, room), cx = T.x + BACK.x * a, cy = T.y + BACK.y * a, cz = T.z + BACK.z * a;
          if (a <= MIN_DIST || !city.collideSphere(cx, cy, cz, 0.28, SPH)) break;
          room = Math.max(MIN_DIST, a * 0.8); FC.blocked = true;
        }
      }
      // the room comes in at once and lets out slowly, so a wall never gets a frame inside the view; the look's own pull-in
      // follows the look at once
      // Ease only recovery from actual obstructions. Speed changes already
      // passed through the boom spring, including on the release frame.
      if (FC.blocked) S.recover = true;
      if (!S.recover || room <= S.room) S.room = room;
      else S.room += (room - S.room) * ease(dt, 7);
      if (!FC.blocked && reach - S.room < .01) S.recover = false;
      S.dist = Math.min(arm, S.room);
      POS.copy(T).addScaledVector(BACK, S.dist);
      if (S.blend < 1) POS.lerpVectors(EYE, POS, S.blend);
      FC.dist = Math.hypot(POS.x - T.x, POS.y - T.y, POS.z - T.z);
      // Framing, not a new rig: the arm length and the pitch stay. The camera slides onto the hero's right
      // and a little higher, so the body sits left of centre and the street ahead keeps the middle.
      // Mark Haigh-Hutchinson, Real-Time Cameras (2009): lead room, and the subject off the centre line.
      // The slide stops at a wall. It eases out in first person with the blend.
      const offset = shoulder.step(.95 * (1-.9*flight) * smooth(.28, 1, camera.aspect), dt);
      if (S.blend > 0) {
        const rx = Math.cos(S.yaw), rz = -Math.sin(S.yaw);
        let side = offset * S.blend;
        const wall = city.raycast(POS.x, POS.y + 0.3, POS.z, rx, 0, rz, side + 0.35, HIT);
        if (wall) side = Math.max(0, wall.t - 0.35);
        // A small lift at the default chase. It fades once the arm is already down by the head
        // (looking up), where more height would push the head off the bottom of the frame.
        // On a fast rope the camera rises a little more, so the body sits in the lower third and the street ahead
        // keeps the upper frame. The arm length and the pitch are unchanged. Haigh-Hutchinson, lead room.
        // The same fade covers the fast-rope rise. Looking up already has the camera down by the head,
        // and another rise there would push the body off the bottom of the frame.
        const headRoom = Math.max(0, Math.min(1, (POS.y - EYE.y - 0.7) / 0.5));
        let lift = (.22 + extraLift) * S.blend * headRoom * (1-.95*flight);
        const ceil = city.raycast(POS.x + rx * side, POS.y, POS.z + rz * side, 0, 1, 0, lift + 0.25, HIT);
        if (ceil) lift = Math.max(0, ceil.t - 0.25);
        for (let k = 0; k < 3; k++) {
          if (!city.collideSphere(POS.x + rx * side, POS.y + lift, POS.z + rz * side, 0.28, SPH)) break;
          side *= 0.55; lift *= 0.55;
        }
        POS.x += rx * side; POS.z += rz * side; POS.y += lift;
      }
      camera.position.copy(POS);
      E.set(S.pitch, S.yaw, 0);
      camera.quaternion.setFromEuler(E);
      FC.opacity = smooth(FADE_TO, FADE_FROM, FC.dist);

      // the view widens with speed, eased; the two views have their own range, and the blend moves between them
      const tv = smooth(FOV_V[0], FOV_V[1], speed);
      const wantTP = FOV_TP[0] + (FOV_TP[1] - FOV_TP[0]) * tv, wantFP = FOV_FP[0] + (FOV_FP[1] - FOV_FP[0]) * tv;
      // a phone sets its own faster curve (main writes fovWant each frame); else the two views' ranges, blended
      const want = FC.fovWant != null ? FC.fovWant : wantFP + (wantTP - wantFP) * S.blend;
      // Protect the head at the upward aim limit, even after a fast flick.
      // The normal easing returns the lens to rest when the aim drops.
      const floor = flags?.skyline ? 70 * smooth(.08, PITCH_MAX, S.pitch) : 0;
      const lens = Math.max(floor, camera.fov + (want - camera.fov) * ease(dt, 4));
      if (Math.abs(lens - camera.fov) > .0001) { camera.fov = lens; camera.updateProjectionMatrix(); }
      if (hero) hero.setOpacity(FC.opacity);
      FC.firstPerson = S.fp;
      return FC;
    },
    // The input module writes the camera every frame (it is the head there). This puts back the pose of the last update, so
    // whatever reads the camera before the next update (the reticles, the opening) sees the view you see.
    restore() {
      if (VX.fov) { camera.fov = VX.fov; VX.fov = 0; camera.updateProjectionMatrix(); }
      camera.position.copy(POS);
      camera.quaternion.setFromEuler(E.set(S.pitch, S.yaw, 0));
    },
    // the state, for tests
    info: () => ({ zoom: VX.zoom, bank: VX.bank, trauma: VX.trauma, yaw: S.yaw, pitch: S.pitch, el: S.el, room: S.room, dist: S.dist, blend: S.blend, firstPerson: S.fp, following: FC.following, lifting: FC.lifting, turning: !!S.turn, blocked: FC.blocked, opacity: FC.opacity, fov: camera.fov, hold: S.hold }),
  };

  // The V key. It is not read while a menu, a text field or a modifier key is in play.
  addEventListener("keydown", (e) => {
    if (e.code !== "KeyV" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (FC.active) S.keyEdge = true;
  });
  return FC;
}
