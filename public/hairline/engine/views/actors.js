// Actors: everything of engine/game that is not the hero's body. Enemies and the boss are drawn with their rigs
// (engine/anim); shots, zones, props and drops are flat pooled records. One module for the three views.
//
//   const actors = createActors();
//   actors.reset()                      a new room: let go of every animator
//   actors.step(game, dt, view)         once per sim tick: pick clips, advance the rigs, read the events (sparks, chips)
//   actors.build(game, view, out, o)    once per frame: push the records. o: { ox, oz } (solid: game x = world x + ox,
//                                       game y = world z + oz), { tick }
//
// Coordinates: side and plan draw the game's world px as they are. The solid view runs the game on the floor plane
// and projects it 2:1 (as views/solid.js): screen x = wx - wz, screen y = (wx + wz) / 2.
// Colours are B1 and SHARED palette colours. Flat records are made once and used again each frame.
//
// Round 6 (enemies):
//   - Each enemy type has a rig per view (VIEW_RIGS in anim/data/index.js). Latch-up stands in the solid room with its
//     own three-quarter rig, latchup_tq.
//   - A hit: the whole rig is white for HIT_WHITE ticks (2 animation frames at 30 fps) and is pushed 2 px away from
//     the hero for those ticks, then 1 px for the rest of entity.flash.
//   - A wind-up: the rig is white on its first 2 ticks and from tell 0.87 on (the last ticks before the attack).
//   - The hot carrier is turned to its motion (to its locked aim in the wind-up), so its tail is behind it.
//   - The via void lies on the floor. `crack` is set at half hp.
//
// Round 6 (wiring): what the game says is drawn here, the same way in the three views.
//   - Tells (game.tells): one routine. A 1 px outline of the full shape in the danger colour, a flat fill of the same
//     colour that grows with k, a white frame on the last TELL_LAST ticks, a blinking white core while it is live.
//     The Latch-up ring is a band of 3 px, red with a white core line, between two dark edge lines.
//   - Sparks: a `hit`, `kill`, `hurt` or `parry` event starts a spark of SPARK.frames frames at its contact point,
//     10 to 14 px across by the event's strength. A `kill` also throws chips along the blow.
//   - A flyer is drawn in front of the hero in every view.
//   - Animator shape lists are pooled (animator.toShapes(..., out)); the flat records were pooled before.

import { loadBuiltinRig, createAnimator } from '../anim/index.js';
import { glyphOf } from '../ui/font.js';
import { VIEW_RIGS } from '../anim/data/index.js';

const HOT = '#ff5a2a', AMBER = '#ffb23d', GOLD = '#ffd08a', PINK = '#ff8fb0', CYAN = '#3fe0ff', ICE = '#bff8ff';
const VIOLET = '#7a52e0', WHITE = '#ffffff', SHADE = '#2b2536';
const INK = '#0b0d14', RED = '#ff4d4d', GREEN = '#7bff9a', COPPER = '#d9772c', DARK = '#3a1d10', STEEL = '#4a555c', STEEL_D = '#2a3238', CREAM = '#f2e6d0';
const FLAT_MASK = Object.freeze(['noglow', 'noshadow']);
// A halo is never drawn over an enemy body (noglow), so its flat steps stay as they are next to its own lights.
const BODY_MASK = Object.freeze(['outline', 'noshadow', 'noglow']);
const BODY_FLAT = Object.freeze(['noshadow', 'noglow']);
const SQ2 = Math.SQRT2;
// The danger colour of the biome (B1 and SHARED hold it) and the dark edge of a live band.
export const DANGER = RED;
// A spark: frames of TICKS ticks each. size = base + span * strength px (10 to 14). Chips of a kill: count, life.
export const SPARK = Object.freeze({ frames: 6, ticks: 2, base: 10, span: 4, chips: 4, chipsMax: 12, chipLife: 26, max: 96 });
// Round 10: damage numbers (Cave Story level 1 feel). life: ticks, rise: px over the first 16 ticks, max: numbers at once.
export const NUM = Object.freeze({ life: 42, rise: 12, max: 24 });
const HEART_BLINK = 360;    // ticks: a heart blinks after this (game/index.js removes it at HERO.heartLife)
const SPARK_LIFE = SPARK.frames * SPARK.ticks;
const CHIP_COLORS = Object.freeze({
  killer_particle: [STEEL, PINK], via_void: [COPPER, DARK], seu_strike: [VIOLET, PINK], hot_carrier: [HOT, GOLD], latchup: [COPPER, CYAN],
});
const CHIP_DEFAULT = Object.freeze([COPPER, GOLD]);

// A hit: entity.flash starts at 6. White and 2 px of recoil while it is above FLASH_TAIL (4 ticks), then 1 px.
export const HIT_WHITE = 4, HIT_RECOIL = 2;
export const GUARDIAN_SCALE = 1.8;
// Scale the shape records out[from..] by k round (cx, cy): places, sizes, corner radii and polygon points.
function grow(out, from, cx, cy, k) {
  for (let i = from; i < out.length; i++) {
    const h = out[i];
    h.x = cx + (h.x - cx) * k; h.y = cy + (h.y - cy) * k;
    if (h.w) h.w *= k; if (h.h) h.h *= k; if (h.r) h.r *= k;
    if (h.pts) { const p = h.pts; for (let j = 0; j < p.length; j++) p[j] *= k; }
  }
}
const FLASH_TAIL = 2;
// How each type stands in a view. lift: px over the deck in the solid room. floor: it lies on the floor (no lift, no
// shadow, drawn under the things that stand). turn: the drawing is turned to the motion. glow: it lights the floor.
const KIND = Object.freeze({
  killer_particle: Object.freeze({ lift: 10, floor: false, turn: false, glow: false }),
  via_void: Object.freeze({ lift: 0, floor: true, turn: false, glow: false }),
  seu_strike: Object.freeze({ lift: 12, floor: false, turn: false, glow: true }),
  hot_carrier: Object.freeze({ lift: 10, floor: false, turn: true, glow: false }),
});
const FRONT = 48;
const NO_KIND = Object.freeze({ lift: 0, floor: false, turn: false, glow: false });
// The rig id of an entity type in a view.
export function rigFor(type, view) { const m = VIEW_RIGS[type]; return (m && m[view]) || type; }

// Game pose to clip, by rig.
const CLIPS = Object.freeze({
  killer_particle: { spawn: 'drift', patrol: 'drift', stuck: 'stick', aggro: 'drift', windup: 'windup', attack: 'charge', recover: 'stick', stagger: 'hurt', death: 'die' },
  via_void: { spawn: 'idle_grow', patrol: 'idle_grow', aggro: 'idle_grow', windup: 'windup', attack: 'open_pit', recover: 'retract', stagger: 'hurt', death: 'die' },
  seu_strike: { spawn: 'spin', patrol: 'spin', aggro: 'spin', windup: 'telegraph', attack: 'strike', recover: 'recover', stagger: 'hurt', death: 'die' },
  hot_carrier: { spawn: 'fly', patrol: 'fly', aggro: 'fly', windup: 'windup', attack: 'fly', recover: 'bounce', stagger: 'hurt', death: 'die' },
  latchup: { spawn: 'idle', idle: 'idle', recover: 'idle', latched: 'latch_hold', stagger: 'stagger_loop', death: 'die' },
});
const BOSS_WINDUP = { rings: 'rings_windup', sweep: 'well_sweep', volley: 'volley', latch: 'latch_on' };
const BOSS_ATTACK = { rings: 'rings_release', sweep: 'well_sweep', volley: 'volley', latch: 'latch_on' };

export function clipFor(e) {
  if (e.type === 'latchup') {
    if (e.pose === 'windup') return BOSS_WINDUP[e.move] || 'rings_windup';
    if (e.pose === 'attack') return BOSS_ATTACK[e.move] || 'rings_release';
  }
  const m = CLIPS[e.type];
  return (m && m[e.pose]) || (m && m.patrol) || 'idle';
}

// Hero pose of engine/game to a clip of the hero rigs, or '' when the view picks (idle, run, jump, fall, roll).
const HERO_CLIP = Object.freeze({ attack1: 'attack1', attack2: 'attack2', attack3: 'attack3', attack_up: 'attack3', parry: 'parry', block: 'parry', hurt: 'hurt', stun: 'hurt', flask: 'skill_cast', death: 'die' });
export const heroClip = (pose) => HERO_CLIP[pose] || '';

export function createActors() {
  const rigs = {};                    // type -> rig
  const free = {};                    // type -> animators not in use
  const slots = new Map();            // entity id -> { anim, type, clip, seen }
  const recs = [];                    // flat records, pooled
  const ramps = new Map(), ems = new Map();
  const org = { x: 0, y: 0 };
  const drawOpts = { facing: 1, zBase: 0, biome: 'B1', flash: false };
  const P = { x: 0, y: 0 }, R = { x: 0, y: 0 };
  let hero = null;
  // Sparks and chips (pooled): kind 0 spark, 1 chip. x, y: game px. lift: px over the floor (solid and plan chips).
  const fx = [];
  let fxN = 0, chipSeed = 1;
  // Round 10 (user: the way Cave Story's first level plays): damage numbers. A number rises off each foe the hero
  // hurts (cream), and off the hero when it is hurt (red, with a minus). NUM: ticks of life and px of rise.
  const nums = []; let numN = 0;
  function addNum(x, y, v, color, minus) {
    let q = nums[numN];
    if (!q) { if (nums.length >= NUM.max) return; nums.push(q = { x: 0, y: 0, s: '', c: WHITE, t: 0 }); }
    numN++;
    q.x = x; q.y = y; q.s = (minus ? '-' : '') + Math.max(1, Math.round(v)); q.c = color; q.t = 0;
  }
  function drawNums(out) {
    for (let i = 0; i < numN; i++) {
      const q = nums[i];
      if (++q.t >= NUM.life) { numN--; nums[i] = nums[numN]; nums[numN] = q; i--; continue; }
      if (NUM.life - q.t < 8 && (q.t & 2)) continue;          // it blinks out
      const p = place(q.x, q.y), rise = Math.min(NUM.rise, q.t * NUM.rise / 16);
      let w = -1; for (let k = 0; k < q.s.length; k++) w += glyphOf(q.s.charCodeAt(k)).w + 1;
      let gx = Math.round(p.x - w / 2);
      const gy = Math.round(p.y - (view === 'solid' ? 16 : 0) - rise), z = topZ(q.x, q.y) + 6;
      for (let k = 0; k < q.s.length; k++) {
        const g = glyphOf(q.s.charCodeAt(k)), r = g.runs;
        for (let j = 0; j < g.n; j++) {
          const row = r[j * 3], col = r[j * 3 + 1], len = r[j * 3 + 2];
          rec(out, 'rbox', gx + col + len / 2 + 1, gy + row + 1.5, len, 1, INK, z);
          rec(out, 'rbox', gx + col + len / 2, gy + row + 0.5, len, 1, q.c, z + 1);
        }
        gx += g.w + 1;
      }
    }
  }
  // The tells drawn by the last build: { key: 'src:move', live, last, x, y, w, h } in draw px (a box round the shape).
  const tellBoxes = [];
  let tellN = 0;
  const sparkLight = { x: 0, y: 0, z: 8, color: GOLD, radius: 44, intensity: 0, tint: 0.35, shadow: false, id: 'spark' };
  let n = 0, stamp = 0, view = 'side', ox = 0, oz = 0, bw = 1e9, bh = 1e9;

  const rampOf = (c) => { let r = ramps.get(c); if (!r) ramps.set(c, r = [c, c, c]); return r; };
  const emOf = (c, k) => { const key = c + k; let e = ems.get(key); if (!e) ems.set(key, e = { color: c, k }); return e; };

  function rec(out, type, x, y, w, h, color, z, glow = 0) {
    let r = recs[n];
    if (!r) recs.push(r = { type: 'rbox', x: 0, y: 0, w: 0, h: 0, r: 0, rot: 0, pts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], ramp: null, normalMode: 'flat', z: 0, mask: FLAT_MASK, height: 60, emissive: null, id: 'actor' });
    n++;
    r.type = type; r.x = x; r.y = y; r.w = w; r.h = h; r.r = 0; r.rot = 0; r.ramp = rampOf(color); r.z = z;
    r.emissive = glow > 0 ? emOf(color, glow) : null;
    out.push(r);
    return r;
  }

  // A four-point poly at x, y (whole px).
  function poly4(out, x, y, color, z, x0, y0, x1, y1, x2, y2, x3, y3) {
    const r = rec(out, 'poly', x, y, 0, 0, color, z);
    const q = r.pts;
    q[0] = x0; q[1] = y0; q[2] = x1; q[3] = y1; q[4] = x2; q[5] = y2; q[6] = x3; q[7] = y3;
    q.length = 8;
    return r;
  }
  // Game place to draw place.
  function place(x, y) {
    if (view !== 'solid') { P.x = x; P.y = y; return P; }
    const wx = x - ox, wz = y - oz;
    P.x = wx - wz; P.y = (wx + wz) / 2;
    return P;
  }
  // Draw order of a thing that stands at a game place.
  const depth = (x, y, d = 0) => (view === 'solid' ? Math.round(4 * (x - ox + y - oz)) + 3 + d : view === 'plan' ? 90 + d : 96 + d);
  const floorZ = (d = 0) => (view === 'solid' ? -1880 + d : view === 'plan' ? -40 + d : 94 + d);

  // A disc that lies on the floor: a circle in side and plan, a 2:1 octagon on the deck in the solid view.
  function disc(out, x, y, r, color, z, glow = 0) {
    const p = place(x, y);
    if (view !== 'solid') return rec(out, 'circle', Math.round(p.x), Math.round(p.y), Math.max(1, Math.round(r * 2)), 0, color, z, glow);
    const q = rec(out, 'poly', Math.round(p.x), Math.round(p.y), 0, 0, color, z, glow);
    const rx = r * SQ2, ry = rx / 2;
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; q.pts[i * 2] = Math.round(Math.cos(a) * rx); q.pts[i * 2 + 1] = Math.round(Math.sin(a) * ry); }
    return q;
  }
  // The edge of a circle on the floor. Plan and side: a ring. Solid: dots along the ellipse.
  function hoop(out, x, y, r, th, color, z, glow = 0) {
    if (r < 1) return;
    if (view !== 'solid') { const p = place(x, y); rec(out, 'ring', Math.round(p.x), Math.round(p.y), Math.round(r * 2), th, color, z, glow); return; }
    const k = Math.max(12, Math.min(40, Math.round(r / 2.2)));
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2;
      const gx = x + Math.cos(a) * r, gy = y + Math.sin(a) * r;
      if (gx < 0 || gy < 0 || gx > bw || gy > bh) continue;       // off the deck: nothing to lie on
      const p = place(gx, gy);
      rec(out, 'rbox', Math.round(p.x), Math.round(p.y), th + 1, th, color, z, glow);
    }
  }
  // A straight line between two game places.
  function line(out, x0, y0, x1, y1, th, color, z, glow = 0) {
    const a = place(x0, y0), ax = a.x, ay = a.y, b = place(x1, y1);
    const dx = b.x - ax, dy = b.y - ay, len = Math.hypot(dx, dy);
    if (len < 1) return;
    const r = rec(out, 'rbox', (ax + b.x) / 2, (ay + b.y) / 2, len, th, color, z, glow);
    r.rot = Math.atan2(dy, dx);
  }

  // The slot of an entity: one animator of the rig that its type has in this view.
  function slotOf(e) {
    const rid = rigFor(e.type, view);
    let s = slots.get(e.id);
    if (s && s.rid === rid) return s;
    if (!rigs[rid]) { rigs[rid] = loadBuiltinRig(rid); free[rid] = []; }
    const anim = free[rid].pop() || createAnimator(rigs[rid]);
    if (s) { free[s.rid].push(s.anim); s.anim = anim; s.rid = rid; s.clip = ''; return s; }   // the view changed under it
    s = { anim, type: e.type, rid, clip: '', seen: 0, ang: 0, shapes: [] };
    slots.set(e.id, s);
    return s;
  }

  function reset() {
    for (const s of slots.values()) free[s.rid].push(s.anim);
    slots.clear();
    fxN = 0; numN = 0; tellN = 0; tellBoxes.length = 0;
  }

  // Once per sim tick.
  function step(game, dt = 1 / 60, v = '') {
    if (!game) return;
    hero = game.hero;
    stamp++;
    const list = game.entities;
    for (let i = 1; i < list.length; i++) {
      const e = list[i];
      if (e.kind !== 'enemy' && e.kind !== 'boss') continue;
      const s = slotOf(e);
      s.seen = stamp;
      const want = clipFor(e);
      if (want !== s.clip) { s.anim.play(want, { blend: 0.05 }); s.clip = want; }
      if (e.type === 'via_void') { s.anim.setParam('grow', e.size); s.anim.setParam('crack', e.hp * 2 <= e.hpMax ? 1 : 0); }
      else if (e.type === 'latchup') {
        s.anim.setParam('gain', e.gain);
        s.anim.setParam('latch', e.pose === 'latched' ? 1 : 0);
        s.anim.setParam('exposed', e.pose === 'stagger' ? 1 : 0);
        if (s.rid === 'latchup_tq') {
          s.anim.setParam('core', 0.3 + 0.7 * e.gain);
          s.anim.setParam('p2', e.bossPhase >= 2 ? 1 : 0);
          s.anim.setParam('p3', e.bossPhase >= 3 ? 1 : 0);
        }
      }
      if (e.stop <= 0) s.anim.update(dt);
    }
    if (slots.size) for (const [id, s] of slots) if (s.seen !== stamp) { free[s.rid].push(s.anim); slots.delete(id); }
    if (v) view = v;
    stepFx(game);
    readEvents(game);
  }

  // Turn the records from index `from` on by angle `a` (clockwise on the screen) about (cx, cy). In place.
  function turn(list, from, cx, cy, a) {
    const c = Math.cos(a), sn = Math.sin(a);
    for (let i = from; i < list.length; i++) {
      const h = list[i], dx = h.x - cx, dy = h.y - cy;
      h.x = cx + dx * c - dy * sn; h.y = cy + dx * sn + dy * c;
      if (h.type === 'poly') {
        const q = h.pts;
        for (let k = 0; k < q.length; k += 2) { const px = q[k], py = q[k + 1]; q[k] = px * c - py * sn; q[k + 1] = px * sn + py * c; }
      } else if (h.type === 'rbox' || h.type === 'capsule') h.rot = (h.rot || 0) + a;
    }
  }
  // The push of a hit, in screen px, away from the hero: HIT_RECOIL px while the rig is white, then 1 px.
  function recoil(e) {
    R.x = 0; R.y = 0;
    if (e.flash <= 0 || !hero) return R;
    const k = e.flash > FLASH_TAIL ? HIT_RECOIL : 1;
    const a = place(hero.cx, hero.cy), ax = a.x, ay = a.y, b = place(e.x, e.y);
    let dx = b.x - ax, dy = view === 'side' ? 0 : b.y - ay;
    const l = Math.hypot(dx, dy);
    if (l < 0.01) { dx = e.facing < 0 ? 1 : -1; dy = 0; } else { dx /= l; dy /= l; }
    R.x = Math.round(dx * k); R.y = Math.round(dy * k);
    if (!R.x && !R.y) R.x = dx < 0 ? -k : k;
    return R;
  }
  // White: a hit (the first HIT_WHITE ticks of entity.flash), the first 2 ticks of a wind-up and its last ticks.
  const white = (e) => e.flash > FLASH_TAIL || (e.pose === 'windup' && (e.poseT < 2 || e.tell >= 0.87));

  function body(out, e, tick) {
    const s = slotOf(e);
    // A spawn prints in: a closing cyan hoop, and the body blinks in over the second half.
    if (e.pose === 'spawn') {
      hoop(out, e.x, e.y, (e.r + 4) + 14 * (1 - e.tell), 1, CYAN, depth(e.x, e.y, 6), 0.7);
      if (e.tell < 0.5 || (tick & 2)) return;
    }
    const boss = e.kind === 'boss';
    if (boss && view === 'solid') { bossOnDeck(out, e, s, tick); return; }
    if (e.pose === 'death' && (e.poseT & 2)) return;
    const K = KIND[e.type] || NO_KIND;
    const solid = view === 'solid';
    const p = place(e.x, e.y), px = p.x, py = p.y;
    const push = recoil(e);
    // The rigs put their origin at the body centre. The boss rig stands on its feet.
    org.x = Math.round(px) + push.x; org.y = Math.round(py + (solid ? -K.lift : boss ? e.h / 2 : 0)) + push.y;
    drawOpts.facing = boss ? e.facing : 1;
    // A thing on the floor is drawn under the things that stand. In the side room a small enemy is drawn over the hero.
    // Round 6: a flyer is in front of the hero in the plan room (the hero's rig is at z 100) and in the solid room
    // (48 more: 12 px of depth), so a small enemy is never hidden by the hero's body.
    drawOpts.zBase = K.floor && view === 'plan' ? floorZ(6) : view === 'side' && !boss ? 180
      : view === 'plan' && !boss ? 150 : depth(e.x, e.y, boss ? -2 : K.floor ? 0 : FRONT);
    drawOpts.flash = white(e);
    const from = out.length;
    const sh = s.anim.toShapes(s.anim.pose(), org, drawOpts, s.shapes);
    for (let i = 0; i < sh.length; i++) {
      const h = sh[i];
      h.mask = h.mask === 'outline' ? BODY_MASK : BODY_FLAT;
      h.height = 14;
      out.push(h);
    }
    // A guardian (AUDIT A8) is its type's rig drawn GUARDIAN_SCALE times larger round the body centre. Its hit
    // circle is that much larger too (game/index.js GUARDIAN.scale).
    if (e.guardian) grow(out, from, org.x, org.y, GUARDIAN_SCALE);
    if (K.turn) {
      // To the locked aim in the wind-up, else to the motion. With no motion the last direction stays.
      let dx = e.x - e.px, dy = e.y - e.py;
      if (e.pose === 'windup' && (e.tx || e.ty)) { dx = e.tx; dy = e.ty; } else if (dx * dx + dy * dy < 0.01) { dx = e.vx || 0; dy = e.vy || 0; }
      if (dx * dx + dy * dy > 1e-4) {
        const a = place(e.x, e.y), ax = a.x, ay = a.y, b = place(e.x + dx, e.y + dy);
        s.ang = Math.atan2(b.y - ay, b.x - ax);
      }
      turn(out, from, org.x, org.y, s.ang);
    }
    // A flyer hangs over the floor: its shadow marks its place. A light marks it with a glow.
    if (!K.floor && !boss) {
      if (solid) disc(out, e.x, e.y, e.r * 0.7, K.glow ? PINK : STEEL, floorZ(3), K.glow ? 0.3 : 0);
      else if (view === 'plan' && !K.glow) disc(out, e.x - 4, e.y + 7, e.r * 0.7, SHADE, floorZ(3));
    }
    // The tell: a hot hoop closes on the body, and a dash shows its line once it is locked.
    if (e.pose === 'windup' && !boss) {
      hoop(out, e.x, e.y, e.r + 3 + 12 * (1 - e.tell), 1, HOT, depth(e.x, e.y, 7), 0.6);
    }
    // A health bar over a hurt enemy. The boss and a guardian have their bar in the HUD.
    if (!boss && !e.guardian && e.hp < e.hpMax && e.pose !== 'death') {
      const by = org.y - e.r - 8, w = 14, f = Math.max(1, Math.round((w * e.hp) / e.hpMax));
      rec(out, 'rbox', org.x, by, w + 2, 3, INK, 1980);
      rec(out, 'rbox', org.x - w / 2 + f / 2, by, f, 1, RED, 1981);
    }
  }

  // Latch-up in the solid view: its own rig, latchup_tq, stands over the vent at the foot of the room's stack (the
  // tower of boss_latchup.jpg: four layers on three legs, about 97 px tall). The rig shows the gain (core window and
  // plume), the phase (line colour, vents, seam) and the state (white when latched, green when open). Here: the vent
  // in the deck under it, the tell of a wind-up as a filled disc that grows at the vent, and the arcs.
  let arcSeed = 1;
  const arcRnd = () => { arcSeed = (Math.imul(arcSeed, 1664525) + 1013904223) >>> 0; return arcSeed / 4294967296; };
  function bossOnDeck(out, e, s, tick) {
    const gain = e.gain, latched = e.pose === 'latched', open = e.pose === 'stagger', dying = e.pose === 'death';
    if (dying && (e.poseT & 2)) return;
    const p = place(e.x, e.y), push = recoil(e);
    const x = Math.round(p.x) + push.x, y = Math.round(p.y) + push.y;
    const z = depth(e.x, e.y, 0);
    // The vent on the deck: a dark mouth and a hot pool that grows with the gain.
    const hot = open ? STEEL : latched ? GOLD : HOT;
    disc(out, e.x, e.y, 13, INK, floorZ(1));
    disc(out, e.x, e.y, 5 + 6 * gain + ((tick >> 3) & 1), hot, floorZ(2), open ? 0 : 0.7);
    // A wind-up: the tell routine draws the filled red disc that grows at the vent (drawTells).
    org.x = x; org.y = y;
    drawOpts.facing = 1; drawOpts.zBase = z; drawOpts.flash = white(e);
    const sh = s.anim.toShapes(s.anim.pose(), org, drawOpts, s.shapes);
    for (let i = 0; i < sh.length; i++) {
      const h = sh[i];
      h.mask = h.mask === 'outline' ? BODY_MASK : BODY_FLAT;
      h.height = 40;
      out.push(h);
    }
    // Arcs from the cap to the deck: 2 px wide, cyan with a white core. More of them as the fight goes on.
    // They hold 4 ticks. None while the supply is off.
    const arcs = open || dying ? 0 : latched ? 4 : (e.pose === 'windup' || e.pose === 'attack' ? 2 : gain > 0.5 ? 1 : 0) + (e.bossPhase >= 3 ? 1 : 0);
    arcSeed = ((tick >> 2) * 2654435761) >>> 0 || 1;
    for (let k = 0; k < arcs; k++) {
      const side = arcRnd() < 0.5 ? -1 : 1;
      let ax = x + side * (4 + arcRnd() * 14), ay = y - 88 + arcRnd() * 10;
      const tx = x + side * (34 + arcRnd() * 44), ty = y - 4 + arcRnd() * 26;
      for (let i = 1; i <= 5; i++) {
        const bx = ax + (tx - ax) / (6 - i) + (i < 5 ? (arcRnd() - 0.2) * side * 14 : 0), by = ay + (ty - ay) / (6 - i);
        const len = Math.hypot(bx - ax, by - ay) + 1, rot = Math.atan2(by - ay, bx - ax);
        rec(out, 'rbox', (ax + bx) / 2, (ay + by) / 2, len, 2, CYAN, z + 200, 0.4).rot = rot;
        rec(out, 'rbox', (ax + bx) / 2, (ay + by) / 2, len, 1, WHITE, z + 201, 0.4).rot = rot;
        ax = bx; ay = by;
      }
      // Where it lands: a small bright spot on the deck.
      rec(out, 'rbox', Math.round(tx), Math.round(ty), 4, 2, ICE, z + 202, 0.8);
    }
  }

  function shot(out, e) {
    const p = place(e.x, e.y), x = Math.round(p.x), y = Math.round(p.y) - (view === 'solid' ? 10 : 0);
    const z = depth(e.x, e.y, 4);
    const bolt = e.type === 'bolt';      // round 11: the hero's bolt is cyan, as its visor; foes' shots are warm
    const c = e.reflected || bolt ? CYAN : e.type === 'bead' ? COPPER : HOT;
    const l = Math.hypot(e.vx, e.vy) || 1;
    const q = place(e.x - (e.vx / l) * 7, e.y - (e.vy / l) * 7);
    rec(out, 'rbox', Math.round((x + q.x) / 2), Math.round((y + q.y - (view === 'solid' ? 10 : 0)) / 2), 5, 3, e.reflected ? CYAN : DARK, z - 1);
    rec(out, 'circle', x, y, e.r * 2 + 2, 0, c, z, 0.7);
    rec(out, 'circle', x, y, 2, 0, e.reflected || bolt ? ICE : GOLD, z + 1, 0.8);
    if (view === 'solid') disc(out, e.x, e.y, 2.5, STEEL, floorZ(3));
  }

  // A zone's danger shape is its tell (drawTells). Here: what stands on it.
  function zone(out, e, tick) {
    const blink = (tick & 2) === 0;
    if (e.type === 'seu_mark') {
      // The strike mark keeps the SEU's own violet edge, so the player knows whose strike it is.
      hoop(out, e.x, e.y, e.r + 2, 1, VIOLET, floorZ(2));
    } else if (e.type === 'column' && view === 'solid') {
      // The current column stands on the deck: a hot shaft over the disc.
      const p = place(e.x, e.y), w = Math.round(e.r * SQ2 * 0.5);
      rec(out, 'rbox', Math.round(p.x), Math.round(p.y) - 70, w, 140, blink ? AMBER : HOT, depth(e.x, e.y, -4), 0.6);
      rec(out, 'rbox', Math.round(p.x), Math.round(p.y) - 70, Math.max(2, w >> 2), 140, GOLD, depth(e.x, e.y, -3), 0.8);
    }
  }

  // ---------------------------------------------------------------- tells (game.tells)
  // A band along a circle on the floor. Plan and side: a ring record. Solid: straight pieces along the 2:1 ellipse,
  // left out where the circle is off the deck.
  function band(out, x, y, r, th, color, z, glow = 0) {
    if (r < 1) return;
    if (view !== 'solid') { const p = place(x, y); rec(out, 'ring', Math.round(p.x), Math.round(p.y), Math.round(r * 2), th, color, z, glow); return; }
    const k = Math.max(12, Math.min(48, Math.round(r / 2.5)));
    let px = 0, py = 0, pin = false;
    for (let i = 0; i <= k; i++) {
      const a = (i / k) * Math.PI * 2;
      const gx = x + Math.cos(a) * r, gy = y + Math.sin(a) * r;
      const inside = gx >= 0 && gy >= 0 && gx <= bw && gy <= bh;
      const q = place(gx, gy), qx = q.x, qy = q.y;
      if (i > 0 && inside && pin) {
        const dx = qx - px, dy = qy - py;
        rec(out, 'rbox', (px + qx) / 2, (py + qy) / 2, Math.hypot(dx, dy) + 1, th, color, z, glow).rot = Math.atan2(dy, dx);
      }
      px = qx; py = qy; pin = inside;
    }
  }
  function tellBox(t, x0, y0, x1, y1) {
    let b = tellBoxes[tellN];
    if (!b) tellBoxes.push(b = { key: '', src: '', move: '', shape: '', live: false, last: false, x: 0, y: 0, w: 0, h: 0 });
    tellN++;
    b.key = t.src + ':' + t.move; b.src = t.src; b.move = t.move; b.shape = t.shape; b.live = t.live; b.last = t.last;
    b.x = Math.min(x0, x1); b.y = Math.min(y0, y1); b.w = Math.abs(x1 - x0); b.h = Math.abs(y1 - y0);
  }
  // Every tell of this tick. z: on the floor, under everything that stands (side: behind the hero, over the room).
  function drawTells(out, list, tick) {
    tellN = 0;
    const blink = (tick & 2) === 0;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      const edge = t.last ? WHITE : DANGER, k = t.live ? 1 : Math.max(0.12, t.k);
      const z = floorZ(7);
      if (t.shape === 'ring') {
        // The current ring: dark edge, 3 px of red, a white core line. The band the game hurts in is r0 to r.
        const rm = t.r - t.w / 2 + 1.5;
        band(out, t.x, t.y, rm + 1, 5, INK, z);
        band(out, t.x, t.y, rm, 3, DANGER, z + 1, 0.7);
        band(out, t.x, t.y, rm - 1, 1, blink ? WHITE : GOLD, z + 2, 0.9);
        const p = place(t.x, t.y), e = view === 'solid' ? t.r * SQ2 : t.r;
        tellBox(t, p.x - e, p.y - (view === 'solid' ? e / 2 : e), p.x + e, p.y + (view === 'solid' ? e / 2 : e));
      } else if (t.shape === 'disc') {
        disc(out, t.x, t.y, Math.max(1, t.r * k), DANGER, z, 0.4);
        band(out, t.x, t.y, t.r, t.last ? 2 : 1, edge, z + 1, t.last ? 0.9 : 0.5);
        if (t.live) band(out, t.x, t.y, Math.max(2, t.r - 3), 1, blink ? WHITE : GOLD, z + 2, 0.8);
        const p = place(t.x, t.y), e = view === 'solid' ? t.r * SQ2 : t.r;
        tellBox(t, p.x - e, p.y - (view === 'solid' ? e / 2 : e), p.x + e, p.y + (view === 'solid' ? e / 2 : e));
      } else if (t.shape === 'line') {
        const dx = t.x2 - t.x, dy = t.y2 - t.y, l = Math.hypot(dx, dy);
        if (l < 1) continue;
        const nx = (-dy / l) * t.w, ny = (dx / l) * t.w, th = Math.max(2, Math.round(t.w * (view === 'solid' ? 1.4 : 2)));
        // The fill runs out from the attacker as the wind-up goes on. The two edge lines show the whole reach.
        line(out, t.x, t.y, t.x + dx * k, t.y + dy * k, th, DANGER, z, 0.4);
        line(out, t.x + nx, t.y + ny, t.x2 + nx, t.y2 + ny, t.last ? 2 : 1, edge, z + 1, 0.6);
        line(out, t.x - nx, t.y - ny, t.x2 - nx, t.y2 - ny, t.last ? 2 : 1, edge, z + 1, 0.6);
        line(out, t.x2 + nx, t.y2 + ny, t.x2 - nx, t.y2 - ny, t.last ? 2 : 1, edge, z + 1, 0.6);
        if (t.live) line(out, t.x, t.y, t.x2, t.y2, 1, blink ? WHITE : GOLD, z + 2, 0.9);
        const a = place(t.x, t.y), ax = a.x, ay = a.y, b = place(t.x2, t.y2);
        tellBox(t, Math.min(ax, b.x) - th, Math.min(ay, b.y) - th, Math.max(ax, b.x) + th, Math.max(ay, b.y) + th);
      } else {
        // A box (the side room): the fill rises from its lower edge.
        const x0 = Math.round(t.x), y0 = Math.round(t.y), w = Math.max(2, Math.round(t.w)), h = Math.max(2, Math.round(t.h));
        const fh = Math.max(1, Math.round(h * k)), e2 = t.last ? 2 : 1;
        rec(out, 'rbox', x0 + w / 2, y0 + h - fh / 2, w, fh, DANGER, z, 0.4);
        rec(out, 'rbox', x0 + w / 2, y0 + e2 / 2, w, e2, edge, z + 1, 0.6);
        rec(out, 'rbox', x0 + w / 2, y0 + h - e2 / 2, w, e2, edge, z + 1, 0.6);
        rec(out, 'rbox', x0 + e2 / 2, y0 + h / 2, e2, h, edge, z + 1, 0.6);
        rec(out, 'rbox', x0 + w - e2 / 2, y0 + h / 2, e2, h, edge, z + 1, 0.6);
        if (t.live) rec(out, 'rbox', x0 + w / 2, y0 + 1.5, Math.max(1, w - 4), 1, blink ? WHITE : GOLD, z + 2, 0.9);
        tellBox(t, x0, y0, x0 + w, y0 + h);
      }
    }
    tellBoxes.length = tellN;
  }

  // ---------------------------------------------------------------- sparks and chips
  const chipRnd = () => { chipSeed = (Math.imul(chipSeed, 1664525) + 1013904223) >>> 0; return chipSeed / 4294967296; };
  function addFx(kind, x, y, dx, dy, size, lift, c0, c1, life) {
    let f = fx[fxN];
    if (!f) { if (fx.length >= SPARK.max) return null; fx.push(f = { kind: 0, x: 0, y: 0, dx: 0, dy: 0, vx: 0, vy: 0, vh: 0, lift: 0, size: 0, t: 0, life: 0, c0: WHITE, c1: WHITE }); }
    fxN++;
    f.kind = kind; f.x = x; f.y = y; f.dx = dx; f.dy = dy; f.vx = 0; f.vy = 0; f.vh = 0; f.lift = lift; f.size = size; f.t = 0; f.life = life; f.c0 = c0; f.c1 = c1;
    return f;
  }
  function liftOf(game, id) {
    if (view !== 'solid') return 0;
    if (id === 1) return 14;
    const list = game.entities;
    for (let i = 1; i < list.length; i++) if (list[i].id === id) return list[i].kind === 'boss' ? 22 : (KIND[list[i].type] || NO_KIND).lift;
    return 8;
  }
  // Read this tick's events. A spark for each blow that lands, chips for a kill.
  function readEvents(game) {
    const ev = game.events, side = game.view === 'side';
    for (let i = 0; i < ev.length; i++) {
      const e = ev[i];
      if ((e.type === 'hit' || e.type === 'kill') && e.amount > 0) addNum(e.x, e.y - 12, e.amount, CREAM, false);
      else if (e.type === 'hurt' && e.amount > 0) addNum(e.x, e.y - 20, e.amount, RED, true);
      if (e.type === 'hit' || e.type === 'kill') {
        if (e.type === 'hit' && e.strength <= 0) { addFx(0, e.cx, e.cy, e.dx, e.dy, SPARK.base, liftOf(game, e.target), STEEL, STEEL, SPARK_LIFE); continue; }
        const lift = liftOf(game, e.target), kill = e.type === 'kill';
        addFx(0, e.cx, e.cy, e.dx, e.dy, Math.round(SPARK.base + SPARK.span * Math.min(1, e.strength)), lift, WHITE, kill ? GOLD : ICE, SPARK_LIFE);
        if (!kill) continue;
        const cols = CHIP_COLORS[e.kind] || CHIP_DEFAULT, k = Math.min(SPARK.chipsMax, SPARK.chips + e.scrap);
        chipSeed = (Math.imul(e.tick + 1, 2654435761) ^ (e.target * 40503)) >>> 0 || 1;
        for (let j = 0; j < k; j++) {
          const f = addFx(1, e.cx, e.cy, 0, 0, 1 + (j & 1), lift + 2, cols[j & 1], cols[j & 1], SPARK.chipLife - (j % 3) * 4);
          if (!f) break;
          const a = Math.atan2(e.dy, e.dx) + (chipRnd() - 0.5) * 2.2, sp = 50 + chipRnd() * 110;
          f.vx = Math.cos(a) * sp; f.vy = Math.sin(a) * sp;
          if (side) f.vy -= 60 + chipRnd() * 60; else f.vh = 50 + chipRnd() * 70;
        }
      } else if (e.type === 'hurt') {
        addFx(0, e.cx, e.cy, e.dx, e.dy, Math.round(SPARK.base + SPARK.span * Math.min(1, e.strength)), liftOf(game, 1), WHITE, e.kind === 'blocked' ? ICE : DANGER, SPARK_LIFE);
      } else if (e.type === 'parry') {
        addFx(0, e.cx, e.cy, e.dx, e.dy, SPARK.base + SPARK.span, liftOf(game, 1), WHITE, CYAN, SPARK_LIFE);
      }
    }
  }
  function stepFx(game) {
    const side = game.view === 'side', dt = 1 / 60;
    for (let i = 0; i < fxN; i++) {
      const f = fx[i];
      if (++f.t >= f.life) { fxN--; fx[i] = fx[fxN]; fx[fxN] = f; i--; continue; }
      if (f.kind !== 1) continue;
      f.x += f.vx * dt; f.y += f.vy * dt;
      if (side) { f.vy += 620 * dt; f.vx *= 0.98; }
      else { f.lift += f.vh * dt; f.vh -= 420 * dt; if (f.lift <= 0) { f.lift = 0; f.vh = 0; f.vx *= 0.7; f.vy *= 0.7; } else { f.vx *= 0.97; f.vy *= 0.97; } }
    }
  }
  const topZ = (x, y) => (view === 'solid' ? depth(x, y, 120) : 1900);
  function drawFx(out, lights) {
    let lit = false;
    for (let i = 0; i < fxN; i++) {
      const f = fx[i], p = place(f.x, f.y);
      const x = Math.round(p.x), y = Math.round(p.y - (view === 'side' ? 0 : f.lift)), z = topZ(f.x, f.y);
      if (f.kind === 1) {
        // A chip: 1 or 2 px, it blinks out over its last ticks.
        if (f.life - f.t < 6 && (f.t & 1)) continue;
        rec(out, 'rbox', x, y, f.size + 1, f.size, f.c0, z - 1);
        continue;
      }
      // The spark. Its long ray lies along the blow. Six frames: a white block, a white star, a star in colour with
      // a white core, then the four tips fly out and go.
      const fr = Math.min(SPARK.frames - 1, Math.floor(f.t / SPARK.ticks)), s = f.size;
      const q = place(f.x + f.dx, f.y + f.dy), a = Math.abs(f.dx) + Math.abs(f.dy) < 0.01 ? 0 : Math.atan2(q.y - p.y, q.x - p.x);
      const ca = Math.cos(a), sa = Math.sin(a);
      // The first three frames stand on a dark shape 1 px larger, so the spark reads on a white enemy and on a light deck.
      if (fr === 0) {
        rec(out, 'rbox', x, y, Math.round(s * 0.5) + 2, Math.round(s * 0.5) + 2, INK, z).rot = a + Math.PI / 4;
        rec(out, 'rbox', x, y, Math.round(s * 0.5), Math.round(s * 0.5), f.c1, z + 1, 0.9).rot = a + Math.PI / 4;
        rec(out, 'rbox', x, y, 2, 2, WHITE, z + 2);
      } else if (fr <= 2) {
        const th = fr === 1 ? 3 : 1, s2 = Math.round(s * 0.7);
        rec(out, 'rbox', x, y, s + 2, th + 2, INK, z).rot = a;
        rec(out, 'rbox', x, y, s2 + 2, th + 2, INK, z).rot = a + Math.PI / 2;
        rec(out, 'rbox', x, y, s, th, f.c1, z + 1, 0.9).rot = a;
        rec(out, 'rbox', x, y, s2, th, f.c1, z + 1, 0.9).rot = a + Math.PI / 2;
        rec(out, 'circle', x, y, fr === 1 ? Math.round(s * 0.5) : 4, 0, WHITE, z + 2, 0.9);
      } else {
        const d = s / 2 - (fr === 3 ? 2 : fr === 4 ? 1 : 0.5), d2 = d * 0.7, w = fr === 5 ? 1 : 2;
        rec(out, 'rbox', Math.round(x + ca * d), Math.round(y + sa * d), w, w, f.c1, z);
        rec(out, 'rbox', Math.round(x - ca * d), Math.round(y - sa * d), w, w, f.c1, z);
        rec(out, 'rbox', Math.round(x - sa * d2), Math.round(y + ca * d2), w, w, f.c1, z);
        rec(out, 'rbox', Math.round(x + sa * d2), Math.round(y - ca * d2), w, w, f.c1, z);
        if (fr === 3) rec(out, 'rbox', x, y, 2, 2, WHITE, z + 1);
      }
      // One short light for the newest strong spark. Its low tint keeps the floor in its own colour (light `tint`).
      if (lights && !lit && f.size >= SPARK.base + SPARK.span && f.t < 8) {
        sparkLight.x = x; sparkLight.y = y; sparkLight.color = f.c1 === DANGER ? RED : f.c1; sparkLight.intensity = 1.1 * (1 - f.t / 8);
        lights.push(sparkLight); lit = true;
      }
    }
  }

  function prop(out, e, tick) {
    if (e.type === 'tap') {
      const plugged = e.pose === 'plugged';
      disc(out, e.x, e.y, 9, STEEL_D, floorZ(0));
      hoop(out, e.x, e.y, 9, 1, plugged ? GREEN : CYAN, floorZ(2), plugged ? 0.6 : 0.3);
      if (plugged) disc(out, e.x, e.y, 5, GREEN, floorZ(1), 0.5);
      else if (e.tell > 0) disc(out, e.x, e.y, 1 + 7 * Math.min(1, e.tell), CYAN, floorZ(1), 0.5);
    } else if (e.type === 'switch') {
      const p = place(e.x, e.y), x = Math.round(p.x), y = Math.round(p.y), z = depth(e.x, e.y, 0);
      const live = e.pose === 'live', arming = e.pose === 'arming';
      const lamp = live ? ((tick & 8) ? GREEN : CREAM) : arming ? AMBER : STEEL_D;
      if (view === 'solid') {
        // The supply switch on the deck: a pedestal in the room's 2:1 projection (a top diamond and two side faces),
        // copper as the room's own posts, with a lamp on its top and a status slot on the left face.
        const hw = 8, hh = 4, ht = 12;
        const o = poly4(out, x, y, INK, z, -hw - 1, -ht, 0, -ht - hh - 1, hw + 1, -ht, hw + 1, 1).pts;
        o[8] = 0; o[9] = hh + 2; o[10] = -hw - 1; o[11] = 1;
        poly4(out, x, y, COPPER, z + 1, -hw, -ht, 0, -ht + hh, 0, hh, -hw, 0);
        poly4(out, x, y, DARK, z + 1, 0, -ht + hh, hw, -ht, hw, 0, 0, hh);
        poly4(out, x, y, GOLD, z + 2, -hw, -ht, 0, -ht - hh, hw, -ht, 0, -ht + hh);
        poly4(out, x, y, lamp, z + 3, -4, -ht, 0, -ht - 2, 4, -ht, 0, -ht + 2).emissive = live || arming ? emOf(lamp, 0.8) : null;
        rec(out, 'rbox', x - 4, y - 4, 4, 2, live ? GREEN : INK, z + 3);
      } else {
        rec(out, 'rbox', x, y - 8, 12, 18, INK, z);
        rec(out, 'rbox', x, y - 8, 10, 16, STEEL, z + 1);
        rec(out, 'rbox', x, y - 12, 6, 6, lamp, z + 2, live || arming ? 0.8 : 0);
        rec(out, 'rbox', x, y - 3, 6, 2, live ? GREEN : STEEL_D, z + 2);
      }
      if (live) hoop(out, e.x, e.y, 14 + ((tick >> 2) & 3), 1, GREEN, floorZ(2), 0.6);
    }
  }

  function drop(out, e, tick) {
    const p = place(e.x, e.y), x = Math.round(p.x), y = Math.round(p.y) - (view === 'solid' ? 3 : 0), z = depth(e.x, e.y, 2);
    if (e.type === 'heart') {
      // Round 10: a repair heart (Cave Story level 1 feel). It blinks in its last two seconds.
      if (e.t > HEART_BLINK && (tick & 4)) return;
      rec(out, 'rbox', x, y, 7, 6, INK, z);
      rec(out, 'rbox', x - 1.5, y - 1, 2, 2, RED, z + 1, 0.6); rec(out, 'rbox', x + 1.5, y - 1, 2, 2, RED, z + 1, 0.6);
      rec(out, 'rbox', x, y + 0.5, 5, 2, RED, z + 1, 0.6); rec(out, 'rbox', x, y + 2, 1, 1, RED, z + 1, 0.6);
      return;
    }
    if (e.type === 'cell') { rec(out, 'rbox', x, y, 5, 5, INK, z); rec(out, 'rbox', x, y, 3, 3, (tick & 8) ? ICE : CYAN, z + 1, 0.8); }
    else { rec(out, 'rbox', x, y, 4, 4, DARK, z); rec(out, 'rbox', x, y, 2, 2, COPPER, z + 1); }
  }

  // The hero's needle and mirror. The body itself is the view's rig.
  function heroFx(out, h, side) {
    const cx = h.cx, cy = h.cy;
    const z = depth(h.x, side ? cy : h.y, 8);
    if (h.act === 'attack' && h.phase === 'active') {
      if (side) {
        const p = place(cx, cy);
        if (h.aimUp) { rec(out, 'rbox', Math.round(p.x), Math.round(p.y) - 26, 1, 30, ICE, z, 0.9); rec(out, 'rbox', Math.round(p.x), Math.round(p.y) - 40, 3, 3, CYAN, z, 0.8); }
        // Round 6: the level swing (needle and arc) is drawn by the side view itself (views/side.js).
      } else {
        const lift = view === 'solid' ? 14 : 6;
        const a = place(cx + h.aimX * 8, cy + h.aimY * 8), ax = a.x, ay = a.y - lift, b = place(cx + h.aimX * 34, cy + h.aimY * 34);
        const bx = b.x, by = b.y - lift;
        const r = rec(out, 'rbox', (ax + bx) / 2, (ay + by) / 2, Math.hypot(bx - ax, by - ay), 1, ICE, z, 0.9);
        r.rot = Math.atan2(by - ay, bx - ax);
        rec(out, 'rbox', Math.round(bx), Math.round(by), 3, 3, CYAN, z, 0.8);
      }
    } else if (h.act === 'parry') {
      const c = h.parrying ? ICE : CREAM;
      if (side) { const p = place(cx, cy); rec(out, 'rbox', Math.round(p.x + h.facing * 11), Math.round(p.y) - 2, 2, 16, c, z, h.parrying ? 0.9 : 0); }
      else {
        const lift = view === 'solid' ? 14 : 6;
        const p = place(cx + h.aimX * 12, cy + h.aimY * 12);
        const r = rec(out, 'rbox', Math.round(p.x), Math.round(p.y) - lift, 2, 14, c, z, h.parrying ? 0.9 : 0);
        if (view === 'plan') r.rot = Math.atan2(h.aimY, h.aimX);
      }
    }
    if (h.lodgeT > 0) { const p = place(cx, cy); rec(out, 'rbox', Math.round(p.x) + 3, Math.round(p.y) - (view === 'solid' ? 16 : 4), 3, 3, HOT, z + 1, 0.8); }
    // Round 10: the riposte is open after a parry. A cyan glint blinks at the needle hand until the next swing.
    if (h.riposteT > 0 && (h.riposteT & 4)) { const p = place(cx, cy); rec(out, 'rbox', Math.round(p.x + h.facing * 9), Math.round(p.y) - (view === 'solid' ? 14 : 2), 3, 3, CYAN, z + 1, 0.9); }
  }

  // Once per frame. Returns the count of flat records used.
  function build(game, v, out, o) {
    n = 0;
    if (!game) return 0;
    hero = game.hero;
    view = v; ox = (o && o.ox) || 0; oz = (o && o.oz) || 0;
    bw = game.room.widthPx; bh = game.room.heightPx;
    const tick = (o && o.tick) || 0, list = game.entities;
    drawTells(out, game.tells, tick);
    for (let i = 1; i < list.length; i++) {
      const e = list[i];
      if (e.kind === 'enemy' || e.kind === 'boss') body(out, e, tick);
      else if (e.kind === 'projectile') shot(out, e);
      else if (e.kind === 'zone') zone(out, e, tick);
      else if (e.kind === 'prop') prop(out, e, tick);
      else if (e.kind === 'drop') drop(out, e, tick);
    }
    heroFx(out, game.hero, game.view === 'side');
    drawFx(out, o && o.lights);
    drawNums(out);
    return n;
  }

  return { reset, step, build, tellBoxes, get count() { return n; }, get animators() { return slots.size; }, get sparks() { return fxN; }, fx };
}
