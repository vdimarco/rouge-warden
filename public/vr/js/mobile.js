// Phone play with two thumbs, one job each:
// - The left half of the city moves. A stick appears where the left thumb lands, and a drag walks (pushed to the rim, runs), steers
//   in the air, climbs a wall and drives a car. It never throws a plunger.
// - A dedicated swing pad fires at the marker immediately. Slide sideways to steer or up for a flip on release.
// - The right half of the city swings. A tap throws a plunger and its rope lets go by itself past the bottom of the arc. A hold
//   (still for PRESS ms) throws while the finger is down, and the rope holds until the finger lifts; lifted after HOLD ms, it lets
//   go with a fling. A drag (moved SLOP px before PRESS ms) looks around and throws nothing; a holding finger may drag to look too.
// The game picks the plunger: the one that is free, so taps chain from building to building. Two right fingers down together
// throw a pair: both plungers hold. Phone motion aims too.
// A ring under each right finger shows what it does: grey while it waits, yellow once its plunger flies, blue while it looks.
// The panel also draws the lock-on ring that marks the target.
// (This file keeps single quotes: qa/vr/mobile.test.mjs rewrites the import of three by its exact text.)
import * as THREE from 'three';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const RING = 28; // half of the 56 px lock-on ring
const GAP = 8; // clear space between the marker and any HUD box
const READ = 100; // ms between two reads of the HUD boxes (a resize reads at once)
const POP = 120; // ms of the catch pop
const BUZZ_GAP = 40; // ms between two vibrations
const SLOP = 12; // px a finger may move from where it went down and still tap
const CANCEL_TAP = 500; // ms (event time): a finger the browser cancels sooner than this, with no drag, still throws
const PRESS = 120; // ms a finger stays still before it throws while still down (a hold); a drag starts sooner than this
const HOLD = 350; // ms down: a finger lifted later than this lets go of its rope (a hold); sooner, it was a tap
const DOTS = 3; // finger rings
const STICK = { r: 46, dead: 0.12, sprint: 0.9 }; // the default of PHONE.stick (config.js): full push in px, the dead zone and the run push
const COACH = 10000; // ms the gesture card shows at most
// the hint line at the bottom. Each line fits on one line of the 328 px panel of a 360 px phone (the spoken line above it
// leaves room for exactly one line, and its tail would poke into a second one): keep them to about 42 letters. The wall line shows
// while the spoken lines are hidden (portrait) or far above (landscape), so it may run to two lines.
const SAY = {
  tap: 'Left thumb moves. Right thumb swings.',
  motion: 'Point the phone. Tap the right side.',
  center: 'Aim centered. Tap when the ring is yellow.',
  swing: 'Swinging. Tap again, or hold to keep it.',
  hold: 'Holding on. Lift your thumb to let go.',
  steer: 'Drag to steer. Release on gold.',
  both: 'Both lines out! Tap again to swing on.',
  fly: 'Flying. Tap the next building.',
  wall: 'On the wall. Left thumb climbs. Tap the right side to swing off.',
  kept: 'Keeping this rope. Tap a closer building.',
  none: 'Nothing in reach. Face the tall buildings.',
};
export function createMobile(canvas, active, opts = {}) {
  // opts.stick: PHONE.stick; opts.canMove(): the left half moves only while this says so (in play), else it swings like the right
  const ST = { ...STICK, ...(opts.stick || {}) }, canMove = opts.canMove || (() => true);
  const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  // fires, aims and holds: one slot per plunger (0 the left, 1 the right)
  // presses: a finger holds that plunger down now (its rope does not let go by itself); lets: that finger lifted after a hold (an edge)
  const state = { turn: 0, pitch: 0, moveX: 0, moveY: 0, reel: 0, yank: 0, jump: false, finish: false, menu: false, view: false, fires: [false, false], aims: [null, null], pairs: [false, false], presses: [false, false], lets: [false, false], flips: [false, false], dives: [false, false], twists: [0, 0], sprint: false };
  // no touch point: a stub with every method, so main.js calls them with no guard
  if (!touch) { state.holds = [false, false]; return { dots: () => [], stick: () => null, coach: () => false, get enabled() { return false; }, sample: () => state, reset() {}, regrip() {}, start() {}, tap() {}, miss() {}, target() {}, released() {}, idle: () => Infinity, rush() {}, climbing() {}, marker() {}, pop() {}, buzz() {}, use() {}, safe: () => null }; }
  let on = true, sensors = false, wasActive = false;
  const latched = [false, false], drags = new Map(); // a plunger out on each side; the fingers down, by pointer id
  const pressing = [null, null]; // the finger that holds each plunger down, or null
  let mover = null, lastSide = 1, nextPad = 1, resumeSide = null; // the left finger that moves (or null); the plunger thrown last
  let lastYaw = null, lastPitch = null, targetYaw = 0, targetPitch = 0, smoothYaw = 0, smoothPitch = 0;
  let pull = 0, cooldown = 0, lookAt = -1e9;
  const q = new THREE.Quaternion(), correction = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const screenQ = new THREE.Quaternion(), euler = new THREE.Euler(), zAxis = new THREE.Vector3(0, 0, 1);
  const panel = document.createElement('div'); panel.id = 'phoneControls'; panel.hidden = true;
  // The star is the ring of a clog or a pipe (sludge green, with points). The arrow shows when the target is off the window.
  const STAR = '0,-26 5.3,-16.2 15.3,-21 13.8,-10 24.7,-8 17,0 24.7,8 13.8,10 15.3,21 5.3,16.2 0,26 -5.3,16.2 -15.3,21 -13.8,10 -24.7,8 -17,0 -24.7,-8 -13.8,-10 -15.3,-21 -5.3,-16.2';
  const INK = '#140a18';
  const jumpIcon = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12 12 4 20 12M6 19l6-6 6 6"/></svg>';
  const flightButtons = `
    <button class="phone-swing" type="button" data-action="swing" aria-label="Swing. Hold and drag to steer, swipe up to flip or down to dive.">
      <svg aria-hidden="true" viewBox="0 0 36 32">
        <path d="M7 10a13 13 0 1 0 22 14m-5-1 6-1 .7 6M29 4 14 18"/>
        <circle cx="13" cy="19" r="3" fill="currentColor"/><circle cx="29" cy="4" r="1.5"/>
      </svg>SWING
    </button>
    <button class="phone-finish" data-action="finish" aria-label="Finish" type="button" hidden>FINISH</button>
    <button class="phone-launch" data-action="jump" aria-label="Jump" type="button" hidden>${jumpIcon}<span>JUMP</span></button>`;
  panel.innerHTML = `<div class="phone-rush" aria-hidden="true"></div><div class="phone-safe" aria-hidden="true"></div><div class="phone-top"><button data-action="motion" aria-label="Motion aim" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M8 3h8v18H8z M4 8q-3 4 0 8 M20 8q3 4 0 8 M11 18h2"/></svg>Motion</button><button data-action="center" hidden aria-label="Center the aim" hidden><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M12 2v5m0 10v5M2 12h5m10 0h5 M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 12h.1"/></svg>Center</button><button class="phone-view" data-action="view" aria-label="Switch between the view behind you and your own eyes"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M2 12Q12-3 22 12 12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0"/></svg>View</button><button data-action="menu" aria-label="Pause game"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M7 5h2v14H7zM15 5h2v14h-2z"/></svg>Pause</button></div><div class="phone-crosshair" aria-hidden="true"></div><div class="phone-target" data-kind="swing" hidden aria-hidden="true"><svg class="pt-body" viewBox="-28 -28 56 56"><g class="pt-ring"><circle r="19" fill="none" stroke="${INK}" stroke-width="10"/><circle r="19" fill="none" stroke="currentColor" stroke-width="5"/><path d="M0-26V-13M0 26V13M-26 0H-13M26 0H13" fill="none" stroke="${INK}" stroke-width="7"/><path d="M0-24V-15M0 24V15M-24 0H-15M24 0H15" fill="none" stroke="currentColor" stroke-width="3"/></g><g class="pt-star"><polygon points="${STAR}" fill="none" stroke="${INK}" stroke-width="8" stroke-linejoin="miter"/><polygon points="${STAR}" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="miter"/></g></svg><svg class="pt-arrow" viewBox="-28 -28 56 56"><polygon points="0,-24 19,3 7,3 7,23 -7,23 -7,3 -19,3" fill="currentColor" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/></svg></div>${flightButtons}<div class="phone-climb" hidden role="group" aria-label="Climb"><button data-action="hop" aria-label="Jump off the wall">${jumpIcon}JUMP</button></div><div class="phone-stick idle" aria-hidden="true"><i></i></div>${'<div class="phone-touch" hidden aria-hidden="true"></div>'.repeat(DOTS)}<div class="phone-coach" hidden role="note"><p><b>LEFT</b>Drag to move</p><p><b>RIGHT</b>Hold to swing</p></div><div class="phone-bottom"><p class="phone-hint" role="status">${SAY.tap}</p></div>`;
  document.body.append(panel);
  const button = name => panel.querySelector(`[data-action="${name}"]`), hint = panel.querySelector('.phone-hint'), rushEl = panel.querySelector('.phone-rush');
  const ring = panel.querySelector('.phone-target'), arrowEl = panel.querySelector('.pt-arrow'), safeEl = panel.querySelector('.phone-safe');
  const dotEls = [...(panel.querySelectorAll('.phone-touch') || [])];
  // the gesture card: until it is seen once (G.save.seen.phoneCoach), from the first frame of play until the first touch on the
  // city or COACH ms
  const coach = panel.querySelector('.phone-coach');
  let coachUntil = 0;
  const coachSeen = () => !!window.G?.save?.seen?.phoneCoach;
  const coachOff = () => {
    if (!coachUntil) return;
    coachUntil = 0; if (coach) coach.hidden = true;
    const seen = window.G?.save?.seen;
    if (seen && !seen.phoneCoach) { seen.phoneCoach = true; window.G.saveNow?.(); }
  };
  // On a wall the left thumb climbs, and a JUMP button shows to jump off
  const pad = panel.querySelector('.phone-climb');
  const finish = button('finish'), swing = button('swing'), launch = button('jump'), launchText = launch.querySelector('span');
  let onWall = false, padFinger = null, pendingPad = -1, action = '';
  function showActions() {
    const G = window.G, p = G?.P;
    const available = canMove() && !G?.cars?.driving;
    swing.hidden = !available;
    // The secondary action swaps between jump, yank and a ready finisher.
    // Readiness is only for display. Combat rechecks range on the input frame.
    const ready = available && p && !p.wall && G.combat?.focus >= 1 &&
      p.ropes.every(r => r.state === 'idle') && G.combat.inReach(p.pos);
    const next = !available || !p || p.wall ? '' : ready ? 'FINISH' : p.onGround ? 'JUMP' :
      p.ropes?.some(r => r.state === 'attached') ? 'YANK' : '';
    if (next === action) return;
    action = next;
    finish.hidden = action !== 'FINISH';
    launch.hidden = !action || !finish.hidden;
    launchText.textContent = action;
    launch.setAttribute('aria-label', action === 'YANK' ? 'Yank attached ropes' : 'Jump');
    boxAt = -1e9;
  }
  function jump() {
    if (active() && canMove()) { coachOff(); state.jump = true; }
  }
  function useFinish() {
    if (active() && canMove() && !finish.hidden) { coachOff(); state.finish = true; }
  }
  finish.addEventListener('pointerdown', e => { e.preventDefault(); useFinish(); });
  finish.onclick = e => { if (e.detail === 0) useFinish(); };
  launch.addEventListener('pointerdown', e => { e.preventDefault(); jump(); });
  launch.onclick = e => { if (e.detail === 0) jump(); }; // assistive activation
  if (pad) pad.querySelector('[data-action="hop"]').onclick = jump;
  // The move stick: a ghost at the bottom left until the left thumb lands, then a base under the thumb and a knob that follows it
  const stickEl = panel.querySelector('.phone-stick'), knob = stickEl?.querySelector?.('i');
  const stickClear = () => {
    mover = null; state.moveX = state.moveY = 0; state.sprint = false;
    if (stickEl) { stickEl.classList?.add?.('idle'); setStyle(stickEl, 'transform', ''); setStyle(knob, 'transform', ''); }
  };
  const stickMove = (x, y) => {
    // Clamp only the drawn base. The actual touch starts at zero even by a notch.
    let dx = (x - mover.x) / ST.r, dy = -(y - mover.y) / ST.r;
    const l = Math.hypot(dx, dy);
    if (l > 1) { dx /= l; dy /= l; }
    const k = l <= ST.dead ? 0 : (1 - ST.dead / Math.min(1, l)) / (1 - ST.dead);
    state.moveX = dx * k; state.moveY = dy * k; state.sprint = l > ST.sprint;
    setStyle(knob, 'transform', `translate(${Math.round(dx * ST.r)}px,${Math.round(-dy * ST.r)}px)`);
  };
  let rushK = -1;
  // the panel says when a plunger holds (for the styles and the tests)
  function label() { panel.classList?.toggle?.('holding', latched[0] || latched[1]); }
  function center() { lastYaw = lastPitch = null; targetYaw = targetPitch = smoothYaw = smoothPitch = 0; }
  function reset() {
    latched[0] = latched[1] = false; drags.clear(); pressing[0] = pressing[1] = null; pull = 0; center(); stickClear();
    Object.assign(state, { turn:0, pitch:0, moveX:0, moveY:0, reel:0, yank:0, jump:false, finish:false, menu:false, view:false });
    state.fires[0] = state.fires[1] = false; state.aims[0] = state.aims[1] = null; state.lets[0] = state.lets[1] = false;
    resumeSide = null; padFinger = null; pendingPad = -1; state.flips.fill(false); state.dives.fill(false); state.twists.fill(0);
    label(); dotsDraw();
  }
  // the hint line when no rope is out and nothing else has spoken: it depends on motion aim
  const flyTip = () => window.G?.game?.progress?.objective?.tag ? '' : SAY.fly;
  const steerTip = () => window.G?.settings?.cue === false ? 'Drag to steer. Lift your thumb to launch.' : SAY.steer;
  const rest = () => (sensors ? SAY.motion : SAY.tap);
  // A line that does not come from the wall (a Motion or Center press, a tap that finds nothing) must not hide the wall line:
  // it stays while the hero holds the wall, and climbing(false) puts the resting line back.
  const say = line => { hint.textContent = onWall ? SAY.wall : line; };
  // Center does something only while motion aim is on, so it shows only then.
  function motionUi() {
    const b = button('motion');
    b.setAttribute('aria-pressed', String(sensors)); b.classList.toggle('on', sensors);
    button('center').hidden = !sensors;
    say(rest());
  }
  // Accelerometer permission alone cannot steer the camera. A successful
  // orientation reading also handles browsers which grant but send no samples.
  let sensorRequest = 0, waiting = false, sampleTimer, messageTimer, pullEnabled = false;
  function sensorNote(text) {
    clearTimeout(messageTimer);
    panel.classList.toggle('sensor-note', !!text);
    if (text) {
      say(text);
      messageTimer = setTimeout(() => {
        panel.classList.toggle('sensor-note', false);
        if (hint.textContent === text) say(rest());
      }, 3600);
    }
  }
  function stopSensors(message = '') {
    sensorRequest++;
    clearTimeout(sampleTimer);
    waiting = sensors = pullEnabled = false;
    pull = state.yank = 0;
    center(); motionUi(); sensorNote(message);
  }
  async function start() {
    if (!on) return;
    stopSensors();
    const id = sensorRequest;
    const ask = async C => {
      if (!C) return false;
      try { return !C.requestPermission || await C.requestPermission() === 'granted'; }
      catch { return false; }
    };
    // Request both in the original user gesture, even if one permission
    // fails. Only a valid orientation sample can turn the button on.
    const orientation = ask(window.DeviceOrientationEvent);
    const motion = ask(window.DeviceMotionEvent);
    if (!await orientation) {
      if (id === sensorRequest) stopSensors('Motion unavailable. Drag the right side to look.');
      return;
    }
    if (id !== sensorRequest || !on) return;
    waiting = true;
    sensorNote('Move your phone to start motion aim.');
    motion.then(ok => { if (id === sensorRequest) pullEnabled = ok; });
    sampleTimer = setTimeout(() => {
      if (id === sensorRequest && waiting) stopSensors('No motion signal. Drag the right side to look.');
    }, 3200);
  }
  button('motion').onclick = () => {
    coachOff();
    if (sensors || waiting) stopSensors();
    else start();
  };
  button('center').onclick = () => { center(); say(SAY.center); };
  button('view').onclick = () => { if (active()) state.view = true; };
  button('menu').onclick = () => { state.menu = true; };
  // A tap throws a plunger. With that plunger out it moves to the tapped building, so taps chain swings with no gap.
  // aim: the tap's screen point (NDC, y up), or null for the marked target.
  function cast(side, aim = null, pair = false) {
    side = side === 0 ? 0 : 1; lastSide = side;
    latched[side] = true; state.fires[side] = true; state.aims[side] = aim; state.pairs[side] = !!pair; label();
    hint.textContent = padFinger?.side === side ? steerTip() : latched[0] && latched[1] ? SAY.both : SAY.swing;
  }
  // A real phone can drop one finger of a two-thumb press: it may read the two thumbs as a pinch and cancel the first one, or move
  // the pointer capture away. So the city takes no pinch or zoom gesture, the ups and cancels are read on the window, and a finger
  // that the browser cancels while it is still a tap throws its plunger.
  // the plunger a right finger throws: the free one (the other one while the last one thrown still holds), so taps chain
  const pick = () => (latched[lastSide] ? 1 - lastSide : lastSide);
  function padHand() {
    const side = resumeSide ?? (latched[0] || latched[1] ? pick() : nextPad);
    resumeSide = null;
    nextPad = 1 - side;
    return side;
  }
  const lift = d => {
    const rect = canvas.getBoundingClientRect(), x = (d.x-rect.left)/rect.width;
    // Prefer alternating hands for a neutral Swing press. Tapped targets
    // and dual touches keep their existing hand-off and pairing rules.
    d.side = d.pad ? padHand() : pick();
    d.thrown = true;
    cast(d.side, d.pad ? null : { x:clamp(x*2-1,-1,1), y:clamp(1-(d.y-rect.top)/rect.height*2,-1,1) }, d.both);
  };
  // a finger that holds its plunger down: the rope stays while it does (a newer finger on the same side takes it over)
  const press = d => { lift(d); pressing[d.side] = d; d.holding = true; };
  // the finger is up (or gone): the rope it held lets go if it was down long enough to be a hold
  const unpress = (d, t, letGo) => {
    if (!d.holding) return;
    d.holding = false;
    if (pressing[d.side] !== d) return;
    pressing[d.side] = null;
    const dx = d.x - d.x0, dy = d.y - d.y0;
    const flip = d.pad && dy <= -42;
    // A steering drag often arcs downward. Only a predominantly vertical swipe dives.
    const dive = d.pad && dy >= d.diveDistance && dy > Math.abs(dx) * 1.35;
    const twist = d.pad && !flip && !dive && Math.abs(dx) >= 24 ? Math.sign(dx) : 0;
    if (letGo && (t - d.t >= HOLD || flip || dive || twist) && latched[d.side]) {
      state.flips[d.side] = flip;
      state.dives[d.side] = dive;
      state.twists[d.side] = twist;
      state.lets[d.side] = true; latched[d.side] = false; label();
      hint.textContent = latched[0] || latched[1] ? SAY.swing : flyTip();
    } else if (d.pad && hint.textContent === steerTip()) {
      hint.textContent = latched[0] && latched[1] ? SAY.both : SAY.swing;
    }
  };
  // the finger rings: one under each finger down (wait, rope with its side, or look)
  function dotsDraw() {
    let k = 0;
    for (const d of drags.values()) {
      if (d.pad) continue;
      const el = dotEls[k++];
      if (!el) break;
      const mode = d.look && !d.thrown ? 'look' : d.thrown ? 'rope' : 'wait';
      if (el.dataset && (el.dataset.mode !== mode || el.dataset.side !== String(d.side ?? ''))) { el.dataset.mode = mode; el.dataset.side = String(d.side ?? ''); }
      setStyle(el, 'transform', `translate(${Math.round(d.x)}px,${Math.round(d.y)}px)`);
      if (el.hidden) el.hidden = false;
    }
    for (; k < dotEls.length; k++) if (!dotEls[k].hidden) dotEls[k].hidden = true;
  }
  function begin(ev, fromPad = false) {
    if (!on || !active()) return;
    ev.preventDefault();
    // a pointer id that is still listed lost its up somewhere: this press is a new one
    // another finger is down already: the two are a pair (two thumbs together), whenever each one lifts
    coachOff();
    // the left half: the move stick, under the thumb (a newer left thumb takes it over)
    const rect = canvas.getBoundingClientRect();
    if (!fromPad && (ev.clientX - rect.left) / rect.width < .5 && canMove()) {
      const w = rect.width || 1, h = rect.height || 1, m = ST.r + 14;
      mover = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, cx: clamp(ev.clientX, rect.left + m, rect.left + w / 2 - m), cy: clamp(ev.clientY, rect.top + m, rect.top + h - m) };
      if (stickEl) { stickEl.classList?.remove?.('idle'); setStyle(stickEl, 'transform', `translate(${Math.round(mover.cx)}px,${Math.round(mover.cy)}px)`); }
      stickMove(ev.clientX, ev.clientY);
      return;
    }
    const both = drags.size > 0;
    if (both) for (const o of drags.values()) o.both = true;
    const d = { x0:ev.clientX, y0:ev.clientY, x:ev.clientX, y:ev.clientY, look:false, t:ev.timeStamp, both, thrown:false, holding:false, side:null, pad:fromPad };
    drags.set(ev.pointerId, d);
    if (fromPad) {
      // The pad has no look gesture to disambiguate, so throw on contact.
      // Leave room to lift before the bottom edge, including on short landscape screens.
      const room = rect.top + rect.height - d.y0;
      d.diveDistance = clamp(Math.min(room * 0.5, rect.height * 0.1), 24, 42);
      padFinger = d;
      swing.setPointerCapture?.(ev.pointerId);
      press(d);
      pendingPad = d.side;
    }
    dotsDraw();
  }
  canvas.addEventListener('pointerdown', ev => begin(ev));
  swing.addEventListener('pointerdown', ev => begin(ev, true));
  swing.onclick = ev => {
    if (ev.detail === 0 && active() && on) { coachOff(); pendingPad = padHand(); cast(pendingPad); }
  };
  addEventListener('pointermove', ev => {
    if (mover && ev.pointerId === mover.id) { if (active()) stickMove(ev.clientX, ev.clientY); return; }
    const d = drags.get(ev.pointerId);
    if (!d || !active()) return;
    if (d.pad) { d.x = ev.clientX; d.y = ev.clientY; return; }
    const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
    // A finger that stays within SLOP px of where it went down is still a tap: a thumb that rocks as the other thumb lands looks nowhere.
    if (!d.look && Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) > SLOP) d.look = true;
    if (d.look) { state.turn -= dx * .004; state.pitch -= dy * .004; lookAt = performance.now(); }
    d.x = ev.clientX; d.y = ev.clientY;
    dotsDraw();
  });
  addEventListener('pointerup', ev => {
    if (mover && ev.pointerId === mover.id) { stickClear(); return; }
    const d = drags.get(ev.pointerId);
    if (!d) return;
    drags.delete(ev.pointerId);
    if (d === padFinger) padFinger = null;
    d.x = ev.clientX; d.y = ev.clientY;
    if (on && active() && !d.look && !d.thrown) lift(d);
    unpress(d, ev.timeStamp, on && active());
    dotsDraw();
  });
  addEventListener('pointercancel', ev => {
    if (mover && ev.pointerId === mover.id) { stickClear(); return; }
    const d = drags.get(ev.pointerId);
    if (!d) return;
    drags.delete(ev.pointerId);
    if (d === padFinger) padFinger = null;
    if (on && active() && !d.look && !d.thrown && ev.timeStamp - d.t < CANCEL_TAP) lift(d);
    unpress(d, ev.timeStamp, false); // the browser took the finger: the rope keeps going as after a tap
    dotsDraw();
  });
  // iPhone Safari: a second finger starts its own pinch gesture unless the touches and the gesture are cancelled
  const noGesture = ev => { if (on && active() && ev.cancelable) ev.preventDefault(); };
  for (const type of ['touchstart', 'touchmove']) canvas.addEventListener(type, noGesture, { passive:false });
  document.addEventListener('gesturestart', noGesture, { passive:false });
  addEventListener('deviceorientation', ev => {
    if ((!sensors && !waiting) || !active() || !Number.isFinite(ev.beta) || !Number.isFinite(ev.gamma) || !Number.isFinite(ev.alpha)) return;
    if (waiting) {
      waiting = false; sensors = true;
      clearTimeout(sampleTimer);
      center(); sensorNote(''); motionUi();
    }
    const rad = Math.PI/180, angle = (screen.orientation?.angle || 0)*rad;
    euler.set(ev.beta*rad,ev.alpha*rad,-ev.gamma*rad,'YXZ');
    q.setFromEuler(euler).multiply(correction).multiply(screenQ.setFromAxisAngle(zAxis,-angle));
    euler.setFromQuaternion(q,'YXZ');
    const yaw=euler.y, pitch=euler.x;
    if(lastYaw !== null && Math.abs(yaw-lastYaw)+Math.abs(pitch-lastPitch) > .02) lookAt = performance.now();
    if(lastYaw !== null) { targetYaw += clamp(Math.atan2(Math.sin(yaw-lastYaw),Math.cos(yaw-lastYaw)),-.18,.18); targetPitch += clamp(pitch-lastPitch,-.14,.14); }
    lastYaw=yaw; lastPitch=pitch;
  });
  addEventListener('devicemotion', ev => {
    if(!sensors || !pullEnabled || !active() || !(latched[0] || latched[1])) return;
    const z=ev.acceleration?.z, now=performance.now();
    if(!Number.isFinite(z) || z<1.6 || now<cooldown) return;
    pull=Math.max(pull,clamp(z/9,.2,1));
    if(z>4) { state.yank=clamp(z*.38,1.6,4.5); cooldown=now+450; }
  });
  addEventListener('blur',reset);
  document.addEventListener('visibilitychange',reset);
  screen.orientation?.addEventListener('change',reset);

  /* ---------------- the marker: a lock-on ring on the target, or an arrow at the edge of the safe window ---------------- */
  // The window is the frame (the .phone-safe box: the safe-area insets plus 8 px) cut so that it holds none of the HUD boxes
  // (the top buttons, the score pills, the spoken line with its tail, the toast, the hint panel, the JUMP button; the faint ghost of the move stick may sit under the ring). Each box
  // takes the cut that keeps the most area. The boxes are read 10 times a second at most, and on a resize. The objects below
  // are reused, so a frame allocates none.
  const win = { l: 0, t: 0, r: 0, b: 0 }, scr = { l: 0, t: 0, w: 1, h: 1 };
  const topEl = panel.querySelector('.phone-top'), bottomEl = panel.querySelector('.phone-bottom');
  let boxAt = -1e9, fsTop = null, fsSub = null, fsToast = null; // the HUD boxes outside the panel exist once ui.js has built them
  let shown = false, ready = false, kind = '', arrowed = false, lx = NaN, ly = NaN, la = NaN, popUntil = 0, buzzAt = -1e9;
  const find = sel => (typeof document.querySelector === 'function' ? document.querySelector(sel) : null);
  const setStyle = (el, key, value) => { const s = el?.style; if (s) s[key] = value; };
  function carve(l, t, r, b) {
    if (r <= win.l || l >= win.r || b <= win.t || t >= win.b) return; // it is clear of the window already
    const w = win.r - win.l, h = win.b - win.t;
    const below = Math.max(0, win.b - (b + GAP)) * w, above = Math.max(0, t - GAP - win.t) * w;
    const right = Math.max(0, win.r - (r + GAP)) * h, left = Math.max(0, l - GAP - win.l) * h, best = Math.max(below, above, right, left);
    if (best === below) win.t = b + GAP; else if (best === above) win.b = t - GAP; else if (best === right) win.l = r + GAP; else win.r = l - GAP;
  }
  // grow: how far the box reaches past its rectangle (a hard shadow, the tail of the speech bubble)
  function take(el, grow, needOn) {
    if (!el || (needOn && !el.classList?.contains?.('on'))) return;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) carve(r.left, r.top, r.right, r.bottom + grow);
  }
  function readBoxes(now) {
    boxAt = now;
    const c = canvas.getBoundingClientRect(), f = safeEl.getBoundingClientRect();
    scr.l = c.left; scr.t = c.top; scr.w = c.width || 1; scr.h = c.height || 1;
    win.l = f.left; win.t = f.top; win.r = f.right; win.b = f.bottom;
    fsTop = fsTop || find('.fs-top'); fsSub = fsSub || find('.fs-sub'); fsToast = fsToast || find('.fs-toast');
    take(topEl, 4, false); take(fsTop, 4, false); take(fsSub, 27, true); take(fsToast, 4, true); take(pad, 0, false); take(bottomEl, 0, false); take(swing, 0, false); take(launch, 0, false); take(finish, 0, false);
    if (win.b < win.t) win.t = win.b = (win.t + win.b) / 2;
    if (win.r < win.l) win.l = win.r = (win.l + win.r) / 2;
  }
  function hideMarker() {
    if (shown) { ring.hidden = true; shown = false; lx = ly = la = NaN; }
    if (ready) { panel.classList.toggle('target-ready', false); ready = false; }
  }
  addEventListener('resize', () => { boxAt = -1e9; });

  return { get enabled() { return on; }, reset, start,
    regrip(side) { resumeSide = side === 0 || side === 1 ? side : null; },
    // The player chose the mouse and the keyboard on a touch screen: the touch scheme is off for the session.
    use(v) {
      on = !!v;
      if (!on) { stopSensors(); reset(); hideMarker(); panel.hidden = true; }
    },
    // Tint the thumb edges at speed. The scene draws the actual streaks.
    rush(k) {
      if (!rushEl) return;
      k = Math.round(clamp(k, 0, 1) * 50) / 50;
      if (k !== rushK) { rushK = k; rushEl.style.opacity = String(k); }
    },
    // On a wall: show the JUMP button (the left thumb climbs). When you leave, the wall line goes too
    // (JUMP, over the top, down to the street). A tap that swung you off has set the swing line already: that one stays.
    climbing(wall) {
      wall = !!wall;
      if (wall === onWall || !pad) return;
      onWall = wall; pad.hidden = !wall; panel.classList.toggle('on-wall', wall);
      if (wall) { latched[0] = latched[1] = false; label(); hint.textContent = SAY.wall; }
      else { if (!latched[0] && !latched[1]) hint.textContent = rest(); }
    },
    // A tap on a side, from code (the tests, a keyboard on a touch screen): side 0 the left plunger, 1 the right; aim as cast.
    tap(side = 1, aim = null) { if (on && active()) cast(side, aim); },
    // A rope let go by itself (side, or both when no side is given).
    released(side) {
      for (let i = 0; i < 2; i++) if (side === undefined || side === i) { latched[i] = false; state.fires[i] = false; state.aims[i] = null; if (pressing[i]) pressing[i].holding = false; pressing[i] = null; }
      label(); hint.textContent = latched[0] || latched[1] ? SAY.swing : flyTip();
    },
    // Seconds since the player last dragged or tilted to look. The camera follow waits for this.
    idle() { return (performance.now()-lookAt)/1000; },
    // kept: the hint says the rope out is kept (a tap that found only the building it holds), though this plunger did not throw
    miss(side = 1, keepRope = false, kept = keepRope) { side = side === 0 ? 0 : 1; latched[side]=keepRope; state.fires[side]=false; label(); say(kept ? SAY.kept : SAY.none); },
    // Only the dead-latch safety: the ring belongs to marker().
    target(valid, attached) {
      // A broken rope must never leave the button showing a rope that is not there.
      if((latched[0] || latched[1]) && !attached && !state.fires[0] && !state.fires[1] && window.G?.P?.dead) reset();
    },
    // m: null, or { x, y, kind, dist, behind } with x and y in NDC (y up). null hides the ring.
    marker(m) {
      if (!on || !ring || !m || !Number.isFinite(m.x) || !Number.isFinite(m.y)) { hideMarker(); return; }
      const now = performance.now();
      if (now - boxAt >= READ) readBoxes(now);
      // the ring is 56 px across, so its centre stays 28 px inside the window
      let cl = win.l + RING, cr = win.r - RING, ct = win.t + RING, cb = win.b - RING;
      if (cr < cl) cl = cr = (cl + cr) / 2;
      if (cb < ct) ct = cb = (ct + cb) / 2;
      const wx = (cl + cr) / 2, wy = (ct + cb) / 2;
      let x = wx, y = wy, turn = 0, arrow = false;
      if (m.behind) {
        // behind the camera: the arrow sits on the bottom border, on the target's side, and points down
        arrow = true; x = clamp(wx + clamp(m.x, -1, 1) * (cr - cl) * .25, cl, cr); y = cb; turn = 180;
      } else {
        const px = scr.l + (m.x * .5 + .5) * scr.w, py = scr.t + (.5 - m.y * .5) * scr.h;
        if (px >= cl && px <= cr && py >= ct && py <= cb) { x = px; y = py; }
        else {
          // off the window: the arrow sits where the line from the window's middle to the target crosses its border
          arrow = true;
          const dx = px - wx, dy = py - wy;
          let s = 1;
          if (px > cr) s = Math.min(s, (cr - wx) / dx); else if (px < cl) s = Math.min(s, (cl - wx) / dx);
          if (py > cb) s = Math.min(s, (cb - wy) / dy); else if (py < ct) s = Math.min(s, (ct - wy) / dy);
          x = wx + dx * s; y = wy + dy * s; turn = Math.atan2(dx, -dy) * 180 / Math.PI;
        }
      }
      const k = m.kind || 'swing';
      if (k !== kind) { kind = k; ring.setAttribute('data-kind', k); }
      if (arrow !== arrowed) { arrowed = arrow; ring.classList.toggle('arrow', arrow); }
      const a = Math.round(turn);
      if (arrow && a !== la) { la = a; setStyle(arrowEl, 'transform', `rotate(${a}deg)`); }
      const rx = Math.round(x * 4) / 4, ry = Math.round(y * 4) / 4;
      if (rx !== lx || ry !== ly) { lx = rx; ly = ry; setStyle(ring, 'transform', `translate(${rx - RING}px,${ry - RING}px)`); }
      if (!shown) { ring.hidden = false; shown = true; }
      if (!ready) { panel.classList.toggle('target-ready', true); ready = true; }
    },
    // The window the ring and the arrow stay in: { l, t, r, b } in CSS px, read now (tests ask for it). null on the stub.
    safe() { readBoxes(performance.now()); return win; },
    // the gesture card shows now, and the finger rings shown now ({ mode: wait, rope or look, side }), for the tests
    coach: () => !!(coach && !coach.hidden),
    // the move stick now: null while no left thumb is down, else { x, y } (-1..1, y up) and run (pushed to the rim)
    stick: () => (mover ? { x: state.moveX, y: state.moveY, run: state.sprint } : null),
    dots: () => dotEls.filter(el => !el.hidden).map(el => ({ mode: el.dataset?.mode, side: el.dataset?.side })),
    // The catch pop: the ring grows for POP ms on every attach, yank and pump. It works on a phone with no vibration.
    pop() { if (!on || !ring) return; popUntil = performance.now() + POP; ring.classList.add('pop'); },
    // A short buzz where the browser has one (Android; iPhone has none). At most one in 40 ms, none while the page is hidden.
    buzz(ms) {
      if (!on || !(ms > 0) || document.hidden) return;
      const now = performance.now();
      if (now - buzzAt < BUZZ_GAP) return;
      buzzAt = now;
      try { navigator.vibrate?.(ms); } catch { /* a browser that refuses: the pop still shows */ }
    },
    sample(dt) {
      const live=on && active(); panel.hidden=!live;
      if(popUntil && performance.now()>=popUntil) { popUntil=0; ring.classList.remove('pop'); }
      if(!live) { if(wasActive) reset(); wasActive=false; if(coachUntil) { coachUntil=0; if(coach) coach.hidden=true; } return {...state,fires:[false,false],aims:[null,null],presses:[false,false],lets:[false,false],holds:[false,false]}; }
      if(!wasActive && !coachSeen() && coach && !coachUntil) { coachUntil=performance.now()+COACH; coach.hidden=false; }
      else if(coachUntil && performance.now()>=coachUntil) coachOff();
      if (!wasActive && hint.textContent === SAY.steer) say(rest());
      wasActive=true;
      showActions();
      // a finger down and still for PRESS ms throws now (a hold); one held past HOLD ms says how to let go
      const now=performance.now();
      let holdTip = '';
      for (const d of drags.values()) {
        if (!d.look && !d.thrown && now-d.t>=PRESS) { press(d); dotsDraw(); }
        if (d.holding && pressing[d.side]===d && (d.pad || now-d.t>=HOLD) && latched[d.side] && !onWall) {
          holdTip = d.pad ? steerTip() : holdTip || SAY.hold;
        }
      }
      if (holdTip && hint.textContent !== holdTip) hint.textContent = holdTip;
      for (let i=0;i<2;i++) state.presses[i]=!!pressing[i];
      const blend=1-Math.exp(-20*Math.min(dt,.05)), sy=smoothYaw, sp=smoothPitch;
      smoothYaw+=(targetYaw-smoothYaw)*blend; smoothPitch+=(targetPitch-smoothPitch)*blend;
      // The left stick takes priority. Sliding on the swing pad never turns the camera.
      // Keep the source of a tap down and up between frames, without simulating a hold.
      const heldPad = padFinger && pressing[padFinger.side] === padFinger;
      const padSide = heldPad ? padFinger.side : pendingPad;
      pendingPad = -1;
      const drag = heldPad && !mover ? padFinger.x - padFinger.x0 : 0;
      const steer = Math.sign(drag) * clamp((Math.abs(drag) - 5) / 65, 0, 1);
      const out={...state,padSide,steer,moveX:mover ? state.moveX : steer,flips:[...state.flips],dives:[...state.dives],twists:[...state.twists],turn:state.turn+smoothYaw-sy,pitch:state.pitch+smoothPitch-sp,fires:[...state.fires],aims:[...state.aims],pairs:[...state.pairs],presses:[...state.presses],lets:[...state.lets],holds:[...latched],reel:pull>.12?pull:0};
      state.flips.fill(false); state.dives.fill(false); state.twists.fill(0);
      pull*=Math.exp(-6*dt); state.turn=state.pitch=state.yank=0;state.finish=state.jump=state.menu=state.view=false;
      state.fires[0]=state.fires[1]=false; state.aims[0]=state.aims[1]=null; state.lets[0]=state.lets[1]=false;
      return out;
    },
  };
}
