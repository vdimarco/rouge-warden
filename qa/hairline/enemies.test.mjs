// Hairline: enemy and boss rigs per view, and how views/actors.js draws them (round 6). Node only.
//   node qa/hairline/enemies.test.mjs
// The rules come from the round 5 critic review, "Enemies" 1 to 5 (games/hairline/docs/REVIEWS.md).
import assert from 'node:assert/strict';
import { loadBuiltinRig, createAnimator, buildShapes, recordBounds, getRigData, RIG_IDS } from '../../public/hairline/engine/anim/index.js';
import { VIEW_RIGS } from '../../public/hairline/engine/anim/data/index.js';
import { isInPalette } from '../../public/hairline/engine/core/config.js';
import { createGame } from '../../public/hairline/engine/game/index.js';
import { createActors, rigFor, clipFor, HIT_WHITE, HIT_RECOIL } from '../../public/hairline/engine/views/actors.js';

let n = 0;
const t = (name, fn) => { try { fn(); n++; console.log('ok', name); } catch (e) { console.log('FAIL', name); throw e; } };
const VIEWS = ['side', 'plan', 'solid'];
const TYPES = ['killer_particle', 'via_void', 'seu_strike', 'hot_carrier'];
const O = { x: 0, y: 0 };
const rest = (id, params, opts) => { const r = loadBuiltinRig(id); return buildShapes(r, r.restPose(params), O, { biome: 'B1', ...(opts || {}) }); };
const colours = (recs) => recs.flatMap((r) => r.ramp || [r.palette]);
const prim = (id, part) => getRigData(id).parts.find((p) => p.id === part);

// One game with one enemy, and the records of that enemy's rig as actors.js draws them.
function scene(view, type, at = { x: 300, y: 150 }, boss = false) {
  const game = createGame({ seed: 5, view: view === 'side' ? 'side' : 'plan', spawn: { x: 120, y: 150 }, enemies: type ? [{ type, ...at }] : [], boss });
  const actors = createActors(), out = [];
  const e = game.entities.find((x) => (boss ? x.kind === 'boss' : x.kind === 'enemy'));
  // Round 6 wiring: the rig records are pooled per animator (toShapes(..., out)), so a list that is kept over the next
  // draw is copied here.
  const draw = (tick = 0) => { out.length = 0; actors.build(game, view, out, { ox: 0, oz: 0, tick }); return out.filter((r) => r.id !== 'actor').map((r) => ({ ...r, pts: r.pts ? r.pts.slice() : r.pts })); };
  const step = (k = 1) => { for (let i = 0; i < k; i++) { game.step({}); actors.step(game, 1 / 60); } };
  return { game, actors, e, out, draw, step };
}
// The middle of a part on the screen. A poly keeps its points beside its origin, so its middle is the mean of them.
const centre = (recs, id) => {
  const l = recs.filter((r) => r.id === id); let x = 0, y = 0;
  for (const r of l) {
    let px = 0, py = 0;
    if (r.pts) { const k = r.pts.length / 2; for (let i = 0; i < r.pts.length; i += 2) { px += r.pts[i] / k; py += r.pts[i + 1] / k; } const c = Math.cos(r.rot || 0), s = Math.sin(r.rot || 0); [px, py] = [px * c - py * s, px * s + py * c]; }
    x += r.x + px; y += r.y + py;
  }
  return { x: x / l.length, y: y / l.length };
};

t('every enemy type and the boss have a rig for the side, plan and solid views, and each one loads', () => {
  for (const type of [...TYPES, 'latchup']) for (const v of VIEWS) {
    const id = VIEW_RIGS[type][v];
    assert.ok(RIG_IDS.includes(id), type + ' ' + v + ' -> ' + id);
    assert.equal(rigFor(type, v), id);
    const rig = loadBuiltinRig(id);
    assert.ok(rig.clips.size >= 6, id + ' clips');
    // Every clip that actors.js can ask for exists in the rig of every view.
    const poses = ['spawn', 'patrol', 'idle', 'aggro', 'windup', 'attack', 'recover', 'stuck', 'stagger', 'latched', 'death'];
    for (const pose of poses) for (const move of ['rings', 'sweep', 'volley', 'latch']) assert.ok(rig.clips.has(clipFor({ type, pose, move })), id + ' has no clip for ' + pose + ' ' + move);
  }
  assert.equal(VIEW_RIGS.latchup.solid, 'latchup_tq');
  assert.equal(loadBuiltinRig('latchup_tq').role, 'boss');
});

t('every rig colour is a B1 or shared palette colour in a B1 room, flashing or not', () => {
  for (const type of [...TYPES, 'latchup']) for (const v of VIEWS) {
    const id = VIEW_RIGS[type][v];
    if (id === 'latchup') continue;                      // the B3 front view; anim.test covers its palette
    const rig = loadBuiltinRig(id);
    const all = Object.fromEntries(rig.params.map((p) => [p.id, p.max]));
    for (const c of colours(buildShapes(rig, rig.restPose(all), O, { biome: 'B1' }))) assert.ok(isInPalette('B1', c), id + ' ' + c);
  }
});

t('killer particle: 18 to 20 px across in every view, 8 spikes of 3 px, a dark outline, a pink glint on the lower half', () => {
  for (const v of VIEWS) {
    const id = VIEW_RIGS.killer_particle[v], recs = rest(id), b = recordBounds(recs);
    assert.ok(b.w >= 18 && b.w <= 20 && b.h >= 18 && b.h <= 20, id + ' is ' + b.w.toFixed(1) + ' x ' + b.h.toFixed(1));
    const sp = prim(id, 'spikes').prim, core = prim(id, 'core').prim;
    assert.equal(sp.n, 8);
    assert.equal(recs.filter((r) => r.id === 'spikes').length, 8);
    assert.equal(sp.r0 + sp.len - core.r[0], 3, 'a spike stands 3 px out of the ball');
    assert.equal(core.r[0] * 2, 13);
    const ball = recs.find((r) => r.id === 'core');
    assert.equal(ball.ramp[0], '#0b0d14'); assert.ok(String(ball.mask).includes('outline'));
    const glint = recs.find((r) => r.id === 'underGlow');
    assert.equal(glint.ramp[0], '#ff8fb0'); assert.ok(glint.y > 0, 'screen y is down: the glint is under the centre');
  }
  // The light differs by view: the shine is not in the same place.
  const at = (v) => prim(VIEW_RIGS.killer_particle[v], 'shine').at.join();
  assert.equal(new Set(VIEWS.map(at)).size, 3);
});

t('killer particle wind-up: the spikes grow and a hot eye opens', () => {
  for (const v of VIEWS) {
    const rig = loadBuiltinRig(VIEW_RIGS.killer_particle[v]), a = createAnimator(rig);
    const p0 = a.poseAt('windup', 0), p1 = a.poseAt('windup', 12 / 30);
    const r0 = buildShapes(rig, p0, O, { biome: 'B1' }), r1 = buildShapes(rig, p1, O, { biome: 'B1' });
    assert.ok(recordBounds(r1).w >= recordBounds(r0).w + 3, 'wider by 3 px or more');
    assert.ok(!r0.some((r) => r.id === 'eye') && r1.some((r) => r.id === 'eye'));
  }
});

t('hot carrier: a round head of 8 px, a straight tail of 10 to 14 px in 3 flat steps, no chain of blobs', () => {
  const recs = rest('hot_carrier'), b = recordBounds(recs);
  const head = recs.find((r) => r.id === 'ball');
  assert.equal(head.type, 'circle'); assert.equal(head.w, 8);
  const tail = -b.x0 - 4;                                   // px behind the head's back edge
  assert.ok(tail >= 10 && tail <= 14, 'tail ' + tail);
  assert.ok(Math.abs(b.x1 - 4) < 0.01, 'nothing in front of the head');
  const steps = ['tail1', 'tail2', 'tail3'].map((id) => recs.find((r) => r.id === id));
  for (const s of steps) { assert.equal(s.type, 'poly'); assert.equal(new Set(s.ramp.slice(-3)).size, 1, 'one flat colour'); }
  assert.equal(new Set(steps.map((s) => s.ramp.at(-1))).size, 3);
  const len = steps.map((s) => -Math.min(...s.pts.filter((_, i) => i % 2 === 0)));
  assert.ok(len[0] > len[1] && len[1] > len[2], 'each step is shorter: ' + len);
  assert.ok(!getRigData('hot_carrier').parts.some((p) => p.prim.t === 'trail'));
});

t('hot carrier: the tail is behind the motion in every view, and behind the locked aim in the wind-up', () => {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.6, 0.8], [0.8, -0.6]];
  for (const v of VIEWS) for (const [dx, dy] of dirs) for (const wind of [false, true]) {
    const s = scene(v, 'hot_carrier');
    s.step(1);
    const e = s.e;
    if (wind) { e.pose = 'windup'; e.tx = dx; e.ty = dy; e.px = e.x; e.py = e.y; e.vx = 0; e.vy = 0; } else { e.pose = 'patrol'; e.px = e.x - dx * 2; e.py = e.y - dy * 2; }
    const recs = s.draw();
    const head = centre(recs, 'ball'), tail = centre(recs, 'tail1');
    // The motion on the screen: the solid view projects the floor plane 2:1.
    const mx = v === 'solid' ? dx - dy : dx, my = v === 'solid' ? (dx + dy) / 2 : dy, ml = Math.hypot(mx, my);
    const tx = tail.x - head.x, ty = tail.y - head.y, tl = Math.hypot(tx, ty);
    assert.ok(tl > 0.5, 'the tail has a place');
    assert.ok((tx * mx + ty * my) / (tl * ml) < -0.95, v + ' ' + dx + ',' + dy + (wind ? ' wind-up' : '') + ': the tail points against the motion');
  }
});

t('SEU strike: a white ring of 3 px, a white core, 8 thin rays, palette colours and no brown', () => {
  for (const id of ['seu_strike', 'seu_strike_side']) {
    const recs = rest(id);
    assert.equal(recs.filter((r) => r.id === 'rays').length, 8);
    for (const r of recs.filter((x) => x.id === 'rays')) assert.equal(r.h, 1, 'a ray is 1 px thick');
    const d = (part) => recs.find((r) => r.id === part).w;
    assert.equal((d('ringHot') - d('halo')) / 2, 3, 'white ring 3 px');
    assert.equal(recs.find((r) => r.id === 'ringHot').ramp.at(-1), '#ffffff');
    assert.equal(recs.find((r) => r.id === 'core').ramp.at(-1), '#ffffff');
    const used = new Set(colours(recs));
    for (const c of used) assert.ok(['#1a1220', '#7a52e0', '#ff8fb0', '#ffffff'].includes(c), id + ' uses ' + c);
    // In a B2 room it is the violet ramp of RIG.md.
    const rig = loadBuiltinRig(id);
    for (const c of colours(buildShapes(rig, rig.restPose(), O, { biome: 'B2' }))) assert.ok(isInPalette('B2', c), 'B2 ' + c);
    // Wind-up: the rays grow and a white outer ring shows.
    const a = createAnimator(rig), w0 = buildShapes(rig, a.poseAt('telegraph', 0), O), w1 = buildShapes(rig, a.poseAt('telegraph', 18 / 30), O);
    assert.ok(recordBounds(w1).w >= recordBounds(w0).w + 4);
    assert.ok(!w0.some((r) => r.id === 'flashRing') && w1.some((r) => r.id === 'flashRing'));
  }
});

t('via void: 4 tendrils of 1 px that sway, a hole that grows, a hot rim in the wind-up', () => {
  for (const v of VIEWS) {
    const id = VIEW_RIGS.via_void[v], rig = loadBuiltinRig(id), a = createAnimator(rig);
    const at = (clip, time) => buildShapes(rig, a.poseAt(clip, time), O, { biome: 'B1' });
    const r0 = at('idle_grow', 0), r1 = at('idle_grow', 1);
    const low = (l) => l.filter((r) => r.id === 'tendrils'), up = (l) => l.filter((r) => r.id === 'tendrilTips');
    assert.equal(low(r0).length, 4); assert.equal(up(r0).length, 4);
    for (const r of [...low(r0), ...up(r0)]) assert.equal(r.h, 1, id + ' tendril 1 px');
    for (let i = 0; i < 4; i++) assert.ok(Math.abs(low(r0)[i].rot - low(r1)[i].rot) > 0.2 && Math.hypot(up(r0)[i].x - up(r1)[i].x, up(r0)[i].y - up(r1)[i].y) > 1, id + ' tendril ' + i + ' sways');
    const hole = (g) => buildShapes(rig, rig.restPose({ grow: g }), O).find((r) => r.id === 'core').w;
    assert.ok(hole(1) > hole(0.35) * 2, 'the hole grows');
    assert.ok(!r0.some((r) => r.id === 'hotRim') && at('windup', 0.5).some((r) => r.id === 'hotRim'));
  }
  // Three drawings: edge-on with the floor 13 px under the origin, round from above, a 2:1 oval on the deck.
  const fl = (v) => rest(VIEW_RIGS.via_void[v]).find((r) => r.id === 'flange');
  assert.equal(fl('side').type, 'rbox'); assert.ok(fl('side').y > 6);
  assert.equal(fl('plan').type, 'ring');
  assert.equal(fl('solid').type, 'poly');
});

t('via void: the rim is cracked at half hp and below, and only then', () => {
  const ids = ['crackA', 'crackB', 'notch', 'notchB'];
  for (const v of VIEWS) {
    const s = scene(v, 'via_void');
    s.step(40);
    assert.ok(!s.draw().some((r) => ids.includes(r.id)), v + ': whole at full hp');
    s.e.hp = s.e.hpMax / 2 + 1; s.step(1);
    assert.ok(!s.draw().some((r) => ids.includes(r.id)), v + ': whole above half');
    s.e.hp = s.e.hpMax / 2; s.step(1);
    const recs = s.draw();
    for (const id of ids) assert.ok(recs.some((r) => r.id === id), v + ': ' + id + ' at half hp');
  }
});

t('every hit: the rig is white for 2 animation frames (4 ticks) and pushed 2 px away from the hero', () => {
  assert.equal(HIT_WHITE, 4); assert.equal(HIT_RECOIL, 2);
  const white = (recs) => recs.length > 0 && recs.every((r) => r.palette === '#ffffff');
  for (const v of VIEWS) for (const type of [...TYPES, 'latchup']) {
    const boss = type === 'latchup';
    const s = scene(v, boss ? null : type, undefined, boss);
    s.step(45);
    const e = s.e;
    e.pose = boss ? 'idle' : 'patrol'; e.state = e.pose; e.flash = 0; e.px = e.x; e.py = e.y; e.vx = 0; e.vy = 0;
    s.actors.step(s.game, 0);
    assert.ok(!white(s.draw()), v + ' ' + type + ' is not white before the hit');
    assert.ok(s.game.damage(e, 'hero_light1') >= 1, v + ' ' + type + ' takes the hit');
    const f0 = e.flash;
    // The place without the push: the same entity with no flash (the knock-back of the hit turns a hot carrier).
    e.flash = 0; const b0 = recordBounds(s.draw()); e.flash = f0;
    assert.ok(f0 >= HIT_WHITE, 'the game flash lasts at least the white');
    const hero = s.game.hero;
    // Where the hero is on the screen, seen from the enemy.
    const hx = v === 'solid' ? (hero.cx - hero.cy) - (e.x - e.y) : hero.cx - e.x, hy = v === 'solid' ? ((hero.cx + hero.cy) - (e.x + e.y)) / 2 : v === 'side' ? 0 : hero.cy - e.y;
    let whites = 0;
    for (let k = 0; k < f0; k++) {
      const recs = s.draw(), b = recordBounds(recs);
      const dx = (b.x0 + b.x1) / 2 - (b0.x0 + b0.x1) / 2, dy = (b.y0 + b.y1) / 2 - (b0.y0 + b0.y1) / 2;
      const d = Math.hypot(dx, dy);
      if (white(recs)) {
        whites++;
        assert.ok(d >= 1.9 && d <= 2.9, v + ' ' + type + ' recoil ' + d.toFixed(2) + ' px on white tick ' + k);
        assert.ok(dx * hx + dy * hy < 0, v + ' ' + type + ' is pushed away from the hero');
      } else assert.ok(d >= 0.9 && d <= 1.5, v + ' ' + type + ' settles through 1 px, got ' + d.toFixed(2));
      e.flash--;
    }
    assert.equal(whites, HIT_WHITE, v + ' ' + type + ' white ticks');
    const after = s.draw(), b = recordBounds(after);
    assert.ok(!white(after) && Math.abs(b.x0 - b0.x0) < 0.01 && Math.abs(b.y0 - b0.y0) < 0.01, v + ' ' + type + ' is back in place');
  }
});

t('a wind-up reads: white on its first 2 ticks and its last ticks, and each rig changes its outline', () => {
  for (const v of VIEWS) for (const type of TYPES) {
    const s = scene(v, type);
    s.step(45);
    const e = s.e;
    e.pose = 'windup'; e.state = 'windup'; e.tx = 1; e.ty = 0; e.flash = 0;
    const white = () => s.draw().every((r) => r.palette === '#ffffff');
    e.poseT = 0; e.tell = 0; assert.ok(white(), v + ' ' + type + ' first tick');
    e.poseT = 1; assert.ok(white());
    e.poseT = 8; e.tell = 0.5; assert.ok(!white(), v + ' ' + type + ' middle');
    e.tell = 0.9; assert.ok(white(), v + ' ' + type + ' last ticks');
  }
  // The pose itself: the outline at the end of each telegraph clip differs from the rest pose by 3 px or more.
  const tele = { killer_particle: 'windup', via_void: 'windup', seu_strike: 'telegraph', hot_carrier: 'windup' };
  for (const type of TYPES) for (const v of VIEWS) {
    const rig = loadBuiltinRig(VIEW_RIGS[type][v]), a = createAnimator(rig), clip = rig.clips.get(tele[type]);
    const b0 = recordBounds(buildShapes(rig, a.poseAt(tele[type], 0), O)), b1 = recordBounds(buildShapes(rig, a.poseAt(tele[type], clip.duration), O));
    const d = Math.abs(b1.x0 - b0.x0) + Math.abs(b1.x1 - b0.x1) + Math.abs(b1.y0 - b0.y0) + Math.abs(b1.y1 - b0.y1);
    assert.ok(d >= 3, rig.id + ' outline moves ' + d.toFixed(1) + ' px');
  }
});

t('Latch-up in the solid room: its own rig, about 100 px tall, 3 legs, 4 layers', () => {
  const recs = rest('latchup_tq'), b = recordBounds(recs);
  assert.ok(b.h >= 95 && b.h <= 105, 'height ' + b.h.toFixed(1));
  assert.ok(b.w >= 60 && b.w <= 80, 'width ' + b.w.toFixed(1));
  const ids = new Set(recs.map((r) => r.id));
  for (const leg of ['thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'legBack', 'footBack']) assert.ok(ids.has(leg), leg);
  for (let k = 1; k <= 4; k++) for (const f of ['DrumL', 'DrumR', 'FlangeL', 'FlangeR', 'FlangeT']) assert.ok(ids.has('l' + k + f), 'layer ' + k + ' ' + f);
  assert.ok(!ids.has('l5DrumL'));
  // Each layer is narrower than the one under it, and higher.
  const top = (k) => recs.find((r) => r.id === 'l' + k + 'FlangeT');
  for (let k = 2; k <= 4; k++) { assert.ok(top(k).y < top(k - 1).y); assert.ok(recordBounds([top(k)]).w < recordBounds([top(k - 1)]).w); }
  // The feet are at the origin line (the deck), the tower is over them.
  assert.ok(Math.abs(b.y1) <= 6, 'feet at the deck: ' + b.y1);
  // actors.js draws this rig for the boss in the solid room, not the room's stack with a box on it.
  const s = scene('solid', null, undefined, true);
  s.step(45);
  const drawn = s.draw();
  assert.ok(drawn.some((r) => r.id === 'l4FlangeT') && drawn.some((r) => r.id === 'bezel'));
  const db = recordBounds(drawn);
  assert.ok(db.h >= 95 && db.h <= 106, 'drawn height ' + db.h);
});

t('Latch-up: the core window and the plume grow with boss.gain', () => {
  const s = scene('solid', null, undefined, true);
  s.step(45);
  const size = (gain) => { s.e.gain = gain; s.actors.step(s.game, 0); const l = s.draw(); const c = l.find((r) => r.id === 'core'), p = l.find((r) => r.id === 'plume'); return [c.w, c.h, p.w]; };
  const a = size(0), b = size(0.5), c = size(1);
  for (let i = 0; i < 3; i++) assert.ok(a[i] < b[i] && b[i] < c[i], 'grows: ' + [a[i], b[i], c[i]]);
  assert.deepEqual(c.slice(0, 2), [12, 10]);
  assert.ok(a[0] <= 4, 'small at gain 0: ' + a[0]);
});

t('Latch-up: the phases and states read (line colour, vents, seam, window)', () => {
  const s = scene('solid', null, undefined, true);
  s.step(45);
  const e = s.e;
  const look = (set) => { Object.assign(e, { pose: 'idle', bossPhase: 1, gain: 0.3, flash: 0, tell: 0, poseT: 10 }, set); e.state = e.pose; for (let i = 0; i < 30; i++) s.actors.step(s.game, 1 / 60); return s.draw(); };
  const has = (l, id) => l.some((r) => r.id === id);
  // Which line is on top of a flange.
  const line = (l) => l.filter((r) => /^l1Line.*L$/.test(r.id)).sort((p, q) => q.z - p.z)[0].ramp.at(-1);
  const p1 = look({}), p2 = look({ bossPhase: 2 }), p3 = look({ bossPhase: 3 });
  assert.equal(line(p1), '#3fe0ff'); assert.equal(line(p2), '#ffb23d'); assert.equal(line(p3), '#ff5a2a');
  assert.ok(!has(p1, 'l2Vent2') && has(p2, 'l2Vent2') && !has(p2, 'l2Vent3R') && has(p3, 'l2Vent3R'));
  assert.ok(!has(p2, 'seam') && has(p3, 'seam'));
  const latched = look({ pose: 'latched', gain: 1, bossPhase: 2 }), open = look({ pose: 'stagger', gain: 0, bossPhase: 2 });
  assert.ok(has(latched, 'coreLatch') && has(latched, 'plumeLatch') && !has(p2, 'coreLatch'));
  assert.ok(has(open, 'coreOpen') && !has(p2, 'coreOpen'));
  assert.equal(open.find((r) => r.id === 'coreOpen').ramp.at(-1), '#7bff9a');
  // The stagger slumps: the cap is lower than at rest.
  const capY = (l) => l.find((r) => r.id === 'capT').y;
  assert.ok(capY(open) >= capY(p2) + 4, 'slump');
  // The wind-up of the rings: the tower sinks and the window frame turns white.
  const wind = look({ pose: 'windup', move: 'rings', tell: 0.5 });
  assert.ok(has(wind, 'chargeFrame') || capY(wind) > capY(p1));
});

t('Latch-up arcs: 2 px wide with a white core of 1 px; more of them as the fight goes on; none while it is open', () => {
  const s = scene('solid', null, undefined, true);
  s.step(45);
  const e = s.e;
  const arcs = (set) => {
    Object.assign(e, { pose: 'idle', bossPhase: 1, gain: 0.2, flash: 0, move: '' }, set); e.state = e.pose;
    s.actors.step(s.game, 0); s.draw(8);
    const flat = s.out.filter((r) => r.id === 'actor' && r.type === 'rbox' && r.rot !== 0);
    const wide = flat.filter((r) => r.h === 2 && r.ramp[0] === '#3fe0ff'), core = flat.filter((r) => r.h === 1 && r.ramp[0] === '#ffffff');
    assert.equal(wide.length, core.length, 'each piece has its core');
    for (let i = 0; i < wide.length; i++) { assert.equal(wide[i].x, core[i].x); assert.equal(wide[i].rot, core[i].rot); assert.ok(core[i].z > wide[i].z); }
    return wide.length / 5;
  };
  assert.equal(arcs({}), 0);
  assert.equal(arcs({ gain: 0.6 }), 1);
  assert.equal(arcs({ pose: 'windup', move: 'rings', tell: 0.5 }), 2);
  assert.equal(arcs({ bossPhase: 3, gain: 0.6 }), 2);
  assert.equal(arcs({ pose: 'latched', gain: 1 }), 4);
  assert.equal(arcs({ pose: 'stagger', gain: 0 }), 0);
});

t('one animator per enemy, the right rig after a view change, and the flat records are pooled', () => {
  const game = createGame({ seed: 9, view: 'plan', enemies: TYPES.map((type, i) => ({ type, x: 150 + i * 50, y: 140 })) });
  const actors = createActors(), out = [];
  for (let i = 0; i < 40; i++) { game.step({}); actors.step(game, 1 / 60); out.length = 0; actors.build(game, 'plan', out, { tick: i }); }
  assert.equal(actors.animators, 4);
  assert.ok(out.some((r) => r.id === 'wall'), 'the plan via void (it has the lit inner wall)');
  out.length = 0; actors.build(game, 'solid', out, { tick: 41 });
  assert.equal(actors.animators, 4);
  assert.ok(out.some((r) => r.id === 'edge' && r.type === 'poly'), 'the solid via void after the change');
  const a = []; actors.build(game, 'solid', a, { tick: 42 });
  const b = []; actors.build(game, 'solid', b, { tick: 42 });
  const fa = a.filter((r) => r.id === 'actor'), fb = b.filter((r) => r.id === 'actor');
  assert.ok(fa.length > 0 && fa.length === fb.length);
  for (let i = 0; i < fa.length; i++) assert.equal(fa[i], fb[i], 'the same record object is used again');
});

console.log(n + ' checks passed');
