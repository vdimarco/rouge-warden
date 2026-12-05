// Gloam Downs: the blades' looks, checked in Node (gloam-downs-hub design.md "Blade looks"; public/lab/gloam-downs/blade-looks.js):
//   each blade's shown tip on the contact step of every cut of its string matches the cut's reach within 0.15 m (plain, bright and with
//   Wide), the stretch and the hand's reach stay in their limits, and the Bell maul's head lands inside its slam's ring;
//   the Twin knives sit in two hands, one on each arm, and stay apart in a cut;
//   the tier changes the edge: its colour and how much of it shows, on the held looks, on the baked Lamp blade's rim and on the ground;
//   the looks on the baked Sunken Gaol: the Lamp blade moved onto its bone, the held look on the bones, a blade stuck in the ground tip
//   down, the counts; the pause card's Gear list; and the hall's rack bakes each blade's own shape.
// Run: node qa/lab/gloam-downs-blades.test.mjs   (GLOAM_WORLDS=0 leaves out the baked places)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { makeWalk, makeBody, PARAMS, bladeAt, pose, SWINGS, BLADE, REACH, reachFit } from '../../public/lab/gloam-downs/play.js';
import { makeFighter } from '../../public/lab/gloam-downs/moves.js';
import { plain, STRINGS, BLADES, slamOf } from '../../public/lab/gloam-downs/gear.js';
import { LOOKS, LOOK_IDS, OFF_LOOKS, LEFT, RIGHT, TIER_EDGE, EDGE_PARTS, REST, lookDots, raster, shapesOf, makeLooks, colourOf, GROUND } from '../../public/lab/gloam-downs/blade-looks.js';
import { gearList, gearListHTML } from '../../public/lab/gloam-downs/hud-gear.js';

const DIR = fileURLToPath(new URL('../../public/lab/gloam-downs/', import.meta.url));
const WORLDS = process.env.GLOAM_WORLDS !== '0';
let n = 0;
const pass = (name, data) => { n++; console.log('PASS ' + name + (data ? ' ' + JSON.stringify(data) : '')); };
const half = 20, info = { x0: -half, z0: -half, step: 0.25, nx: half * 8 + 1, nz: half * 8 + 1 };
const FLAT = makeWalk(info, new Int16Array(2 * info.nx * info.nz));
const NAMES = ['body', 'head', 'legL', 'legR', 'armL', 'armR', 'shadow', 'blade'];
const PIVOTS = [[0, 80.1, 0], [0, 80.82, 0], [0.15, 80.24, 0], [-0.15, 80.24, 0], [0.33, 80.72, 0.04], [-0.33, 80.72, 0], [0, 120, 0], [REST[0] + BLADE.hand[0], REST[1] + BLADE.hand[1], REST[2] + BLADE.hand[2]]];
const rigOf = id => ({ names: NAMES, pivots: PIVOTS, look: { id, tip: LOOKS[id].tip } });
const app = (out, b, p) => [0, 1, 2].map(r => out[12 * b + r * 3] * p[0] + out[12 * b + r * 3 + 1] * p[1] + out[12 * b + r * 3 + 2] * p[2] + out[12 * b + 9 + r]);

/* the string of a blade held down, played on flat ground: on each contact step (the pose's step 7, 7 and 13), the tip's distance from
   the figure's middle on the floor plane, against the row's reach */
function contacts(item, steps = 260) {
  const body = makeBody(FLAT, { p: [0, 0.5, 0], yaw: 0.4 }, 20, { ...PARAMS }), s = body.s;
  const F = makeFighter(body, FLAT, { stats: () => ({ blade: item }) }), rig = rigOf(item.id), out = [];
  for (let i = 0; i < 30; i++) F.step({}, 0, [], []);
  for (let i = 0; i < steps; i++) {
    F.step({ attack: i < steps - 60 && i % 2 === 0 }, 0, [], []);
    const a = s.act, S = a && SWINGS[a.move];
    if (!S || !(a.pt >= S.hit && a.pt < S.hit + a.dp)) continue;
    const tip = bladeAt(rig, s).tip;
    out.push({ move: a.move, reach: a.reach, d: Math.hypot(tip[0] - s.x, tip[2] - s.z), y: tip[1] - s.y });
  }
  return out;
}
{ // each blade's tip meets its reach on every cut of its string
  const got = {};
  for (const id of LOOK_IDS) for (const v of [{}, { tier: 'bright' }, { traits: ['wide'] }, { tier: 'blazing', traits: ['quick', 'wide'] }]) {
    const item = { ...plain(id), ...v }, c = contacts(item);
    const moves = new Set(c.map(x => x.move));
    // the string's cuts: each pose it plays (the Twin knives' fourth is the first cut's)
    const want = new Set(STRINGS[id].map(i => ['cut1', 'cut2', 'fin', 'cut2', 'cut1'][i]));
    assert.deepEqual([...moves].sort(), [...want].sort(), `${id} ${JSON.stringify(v)}: every cut of the string is played (${[...moves]})`);
    for (const x of c) {
      assert(Math.abs(x.d - x.reach) <= 0.15, `${id} ${JSON.stringify(v)} ${x.move}: the tip ${x.d.toFixed(2)} m out against the reach ${x.reach.toFixed(2)}`);
      assert(x.y > 0.1, `${id} ${x.move}: the tip over the floor (${x.y.toFixed(2)})`);
    }
    if (!v.tier && !v.traits) got[id] = [...moves].map(m => { const x = c.find(q => q.move === m); return `${m} ${x.d.toFixed(2)}/${x.reach.toFixed(1)}`; }).join(', ');
  }
  pass('each blade\'s shown tip matches its reach within 0.15 m on every cut of its string, plain, bright, Wide and Quick', got);
}
{ /* the stretch, the hand's reach and the lunge in their limits; each look's rest length is its own (the hook long, the knives short).
     The reach comes from the hand and a lunge of the body first, so a blade keeps its own length: at most 1.15 times on a plain blade
     (the Twin knives' finisher drew the knife 1.58 times its length before), and at most 1.5 times with Wide, the longest reach */
  const fits = {};
  for (const id of LOOK_IDS) {
    const B = BLADES.find(b => b.id === id);
    for (const i of STRINGS[id]) for (const wide of [0, 0.3]) {
      const move = ['cut1', 'cut2', 'fin', 'cut2', 'cut1'][i], reach = [1.8, 1.8, 2.1, 1.8, 1.8][i] + B.reach + wide, f = reachFit(move, reach, LOOKS[id].tip);
      assert(f.e >= 0 && f.e <= REACH.hand + 1e-9, `${id} ${move}: the hand goes out ${f.e}`);
      assert((f.step ?? 0) >= 0 && (f.step ?? 0) <= (REACH.step ?? 0) + 1e-9, `${id} ${move}: the lunge ${f.step}`);
      assert(f.k >= REACH.k[0] && f.k <= (wide ? 1.5 : 1.15), `${id} ${move}${wide ? ' Wide' : ''}: the stretch ${f.k.toFixed(2)} at most ${wide ? 1.5 : 1.15}`);
      fits[`${id}.${move}${wide ? '.wide' : ''}`] = `hand ${f.e.toFixed(2)} m, lunge ${(f.step ?? 0).toFixed(2)} m, x${f.k.toFixed(2)}`;
    }
  }
  assert(LOOKS.hook.tip > LOOKS.bell.tip && LOOKS.bell.tip > LOOKS.lamp.tip && LOOKS.lamp.tip > LOOKS.twin.tip, 'the Hook blade is longest, the knives shortest');
  assert.equal(LOOKS.lamp.tip, BLADE.tip, 'the Lamp blade keeps its baked length');
  pass('the strike\'s reach: the hand out at most 0.25 m, a lunge of at most 0.4 m, and the blade stretched at most 1.15 times (1.5 with Wide) on a contact step', fits);
}
{ /* the Bell maul's slam: from the carry on the shoulder the head comes down over the landing pose's blend in (3 steps), then it is
     low and inside the slam's ring; at the start it is up over the shoulder (an overhead slam) */
  const rig = rigOf('bell'), sl = slamOf(plain('bell'));
  for (const k of [3 / 18, 0.3]) {
    const s = { x: 0, y: 0, z: 0, yaw: 0, phase: 0, moveK: 0, runK: 0, ground: true, landK: 0, landAge: 9, vy: 0, floor: 0, act: { move: 'land', ph: 'land', k, t: k * 18 }, after: null };
    const tip = bladeAt(rig, s).tip, d = Math.hypot(tip[0], tip[2]);
    assert(d <= sl.r, `the maul's head ${d.toFixed(2)} m out, inside the slam's ${sl.r} m`);
    assert(tip[1] <= 0.6, `the maul's head ${tip[1].toFixed(2)} m over the floor`);
  }
  pass('the Bell maul\'s head lands low and inside its slam\'s ring');
}
{ /* at rest in a run each blade is carried up over the right shoulder, not stuck out sideways at the chest like a pointer: the tip
     well over the hand, out to the right and no more than a little forward; the Twin knives' left knife points back along the
     forearm, clear of the lantern */
  const got = {};
  for (const id of LOOK_IDS) {
    const rig = rigOf(id), s = { x: 0, y: 0, z: 0, yaw: 0, phase: 0, moveK: 0, runK: 0, ground: true, landK: 0, landAge: 9, vy: 0, floor: 0, act: null, after: null };
    const b = bladeAt(rig, s), up = b.tip[1] - b.hand[1], len = Math.hypot(b.tip[0] - b.hand[0], up, b.tip[2] - b.hand[2]);
    assert(up > 0.7 * len, `${id}: the blade stands up (${up.toFixed(2)} of ${len.toFixed(2)} m)`);
    assert(b.tip[0] < b.hand[0] && b.tip[2] <= b.hand[2] + 0.1, `${id}: out to the right, not ahead`);
    got[id] = b.tip.map(x => +x.toFixed(2));
  }
  // the lantern hangs under the left hand: the left knife's dots stay out of a 0.16 m column under it
  const L = lookDots('twin').filter(d => d.hand === 'L'), lantern = [REST[0] + LEFT.hand[0], REST[2] + LEFT.hand[2]];
  assert(L.every(d => d.p[1] > REST[1] + LEFT.hand[1] - 0.02 || Math.hypot(d.p[0] - lantern[0], d.p[2] - lantern[1]) > 0.16), 'the left knife clear of the lantern');
  pass('at rest each blade is carried up over the right shoulder; the left knife clear of the lantern', got);
}
{ // the Twin knives: one in each hand, on two arms, apart in a cut
  const dots = lookDots('twin'), R = dots.filter(d => d.hand === 'R'), L = dots.filter(d => d.hand === 'L');
  assert(R.length > 50 && L.length === R.length, `two knives of the same shape (${R.length}, ${L.length})`);
  const near = (list, h) => Math.min(...list.map(d => Math.hypot(d.p[0] - REST[0] - h[0], d.p[1] - REST[1] - h[1], d.p[2] - REST[2] - h[2])));
  assert(near(R, RIGHT.hand) < 0.12 && near(L, LEFT.hand) < 0.12, 'each knife starts at its own hand');
  // the left hand is the lantern hand: by the lantern's handle (lib/common.mjs: the handle's top at 0.47, 0.6, 0.1 from the feet)
  assert(Math.hypot(LEFT.hand[0] - 0.47, LEFT.hand[1] - 0.6, LEFT.hand[2] - 0.1) < 0.15, 'the left knife is in the lantern hand');
  assert(Math.hypot(LEFT.hand[0] - RIGHT.hand[0], LEFT.hand[2] - RIGHT.hand[2]) > 0.6, 'the two hands are apart');
  // posed in a cut: the right knife rides the blade bone, the left the lantern arm
  const rig = rigOf('twin'), out = new Float32Array(12 * NAMES.length), gripR = [0, 1, 2].map(c => REST[c] + RIGHT.hand[c] + RIGHT.u[c] * 0.3), gripL = [0, 1, 2].map(c => REST[c] + LEFT.hand[c] + LEFT.u[c] * 0.3);
  for (const t of [0, 4, 7, 12]) {
    const s = { x: 0, y: 0, z: 0, yaw: 0, phase: 0, moveK: 0, runK: 0, ground: true, landK: 0, landAge: 9, vy: 0, floor: 0, act: { move: 'cut1', ph: 'act', k: 0, t, pt: t, reach: 1.8 }, after: null };
    pose(out, rig, s, 0, true);
    const a = app(out, NAMES.indexOf('blade'), gripR), b = app(out, NAMES.indexOf('armL'), gripL);
    assert(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 0.45, `step ${t}: the knives ${Math.hypot(a[0] - b[0], a[2] - b[2]).toFixed(2)} m apart`);
  }
  pass('the Twin knives sit in two hands, the right on the blade bone and the left in the lantern hand, apart through a cut');
}
{ // the tier on the edge: the colour and the parts shown
  const cols = Object.values(TIER_EDGE).map(t => t.colour);
  assert.equal(new Set(cols).size, 3, 'three edge colours');
  assert(TIER_EDGE.plain.parts.length < TIER_EDGE.bright.parts.length && TIER_EDGE.bright.parts.length < TIER_EDGE.blazing.parts.length, 'a better tier shows more of the edge');
  assert.equal(TIER_EDGE.plain.colour, 0xffbe4a, 'plain keeps the lamp\'s amber of the Lamp blade\'s baked rim');
  for (const id of LOOK_IDS) {
    const edge = raster(shapesOf(id), LOOKS[id].res).filter(d => EDGE_PARTS.includes(d.m));
    for (const part of EDGE_PARTS) assert(edge.some(d => d.m === part), `${id}: its ${part} edge`);
    /* each tier adds a good deal of lit edge, not a thin line on the far side: bright at least 2.5 times plain's dots and blazing 1.5
       times bright's; and bright's lines are on the cutting edge (-w, s < 0) except the Bell maul's ring, which goes all round */
    const of = t => edge.filter(d => TIER_EDGE[t].parts.includes(d.m)).length;
    assert(of('bright') >= 2.5 * of('plain') && of('blazing') >= 1.5 * of('bright'), `${id}: lit dots a tier ${[of('plain'), of('bright'), of('blazing')]}`);
    if (id !== 'bell') assert(edge.filter(d => d.m === 'edge').every(d => d.p[1] < 0), `${id}: bright's edge on the cutting edge`);
    // thick enough to show on both faces: wider than the steel is thick
    assert(raster(shapesOf(id), LOOKS[id].res).filter(d => d.m === 'edge').every(d => d.size >= 0.016), `${id}: bright's edge shows on both faces`);
    for (const tier of Object.keys(TIER_EDGE)) assert.equal(colourOf('tip', [0, 0, 0], tier), TIER_EDGE[tier].colour);
  }
  pass('the tier changes the edge: amber on the tip (plain), gold down the cutting edge (bright), the palest flame down both edges and the flats (blazing)');
}
{ // the pause card's Gear list
  const v = { slots: [
    { kind: 'blade', label: 'Blade', x: { id: 'hook', tier: 'bright', traits: ['smoulder'] } },
    { kind: 'offhand', label: 'Off-hand', x: { id: 'sling', tier: 'blazing', traits: ['quick', 'wide'] } },
    { kind: 'ability', label: 'Ability 1', x: { id: 'bomb', tier: 'plain', traits: [] } },
    { kind: 'ability', label: 'Ability 2', x: null }
  ], panes: [], wicks: 0 };
  const rows = gearList(v);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows.map(r => r.name), ['Hook blade', 'Sling', 'Lantern bomb', 'none']);
  assert.deepEqual(rows[0].traits, ['+ Smouldering: its hits burn (a blade\'s 2 s, others 1 s)']);
  assert(rows[0].nums.includes('reach 2.4 m') && rows[0].nums.some(x => /^first cut \d+$/.test(x)), `the blade's numbers: ${rows[0].nums}`);
  assert(rows[1].nums.includes('cooldown 1.4 s') && rows[1].nums.includes('11 damage'), `the off-hand's numbers (Quick, blazing): ${rows[1].nums}`);
  assert(rows[3].empty && rows[3].does);
  const html = gearListHTML(rows);
  assert.equal((html.match(/<button/g) || []).length, 4, 'each row a button');
  assert(/aria-label="Blade: Hook blade\. bright\. \+ Smouldering/.test(html), 'a row reads its whole line');
  pass('the pause card\'s Gear list: blade, off-hand and abilities with names, tiers, traits and what they do; each row a button');
}
{ // the hall's blade rack bakes each blade in its own shape
  const meta = JSON.parse(fs.readFileSync(`${DIR}worlds/lamproom.json`, 'utf8')), grow = Object.fromEntries(meta.grow.map(g => [g.id, g.n]));
  const ns = LOOK_IDS.map(id => grow[`blade:${id}`]);
  assert(ns.every(x => x > 40), `each blade on the rack has its splats: ${ns}`);
  // the rack's dots are the shapes' own at its spacing, with the hook and the grip
  for (const id of LOOK_IDS) assert.equal(grow[`blade:${id}`], raster(shapesOf(id), LOOKS[id].res * 1.35).length * (LOOKS[id].left ? 2 : 1) + 2, `${id}: the rack holds its own shape`);
  pass('the hall\'s blade rack holds each blade in its own shape', Object.fromEntries(LOOK_IDS.map((id, i) => [id, ns[i]])));
}
if (WORLDS) { // the looks on the baked Sunken Gaol
  const SplatCodec = new Function(fs.readFileSync(DIR + 'ink/splat-codec.js', 'utf8') + '\nreturn SplatCodec;')();
  const meta = JSON.parse(fs.readFileSync(`${DIR}worlds/gaol.json`, 'utf8'));
  const { data, count } = SplatCodec.decode(new Uint8Array(zlib.gunzipSync(fs.readFileSync(`${DIR}worlds/gaol.bin.gz`))), { maxRows: 1_000_000 });
  assert.deepEqual(meta.bones.pivots[0], [REST[0], REST[1] + 0.1, REST[2]], 'the figure stands at REST');
  const world = { data, count, anim: { bones: new Float32Array(12 * meta.bones.names.length), boned: new Int32Array(0) } };
  const rows = new Set();
  const L = makeLooks(world, meta, {});
  const v0 = L.view();
  assert(v0.baked > 300 && v0.rim > 50, `the baked Lamp blade moved onto its bone (${v0.baked}, its rim ${v0.rim})`);
  assert.equal(meta.bones.names[L.blade], 'blade');
  for (const id of LOOK_IDS) assert(v0.held[id] <= 1000, `${id}: ${v0.held[id]} splats held`);
  // the ground slots: two of each look (the lit edges and the hook made them 4,430 splats, about 3% of a place)
  assert(v0.count <= 5000, `the ground slots: ${v0.count} splats`);
  // holding each look: its range rides the bones, the baked Lamp blade shows only with the Lamp blade
  const D = () => world.data, shownIn = (a, b) => { let k = 0; for (let i = a; i < b; i++) if (D()[i * 16 + 3] > 0) k++; return k; };
  const bakedShown = () => { let k = 0; for (let i = meta.bones.first; i < meta.bones.end; i++) if (D()[i * 16 + 12] === L.blade && D()[i * 16 + 3] > 0) k++; return k; };
  const edgeOf = (id, tier) => {
    L.hold({ id, tier }, rows);
    const b = L.held[id], cols = new Set();
    let shown = 0;
    for (let i = b.first; i < b.end; i++) if (D()[i * 16 + 11] >= 32 && D()[i * 16 + 3] > 0) { shown++; cols.add(D()[i * 16 + 7]); }
    return { shown, cols: [...cols] };
  };
  const pk = c => ((c >> 16) & 255) + ((c >> 8) & 255) * 256 + (c & 255) * 65536;
  for (const id of ['hook', 'twin', 'bell']) {
    const e = Object.fromEntries(Object.keys(TIER_EDGE).map(t => [t, edgeOf(id, t)]));
    assert.equal(bakedShown(), 0, `${id}: the Lamp blade is put away`);
    assert(e.plain.shown < e.bright.shown && e.bright.shown < e.blazing.shown, `${id}: more edge a tier: ${[e.plain.shown, e.bright.shown, e.blazing.shown]}`);
    for (const t of Object.keys(TIER_EDGE)) assert.deepEqual(e[t].cols, [pk(TIER_EDGE[t].colour)], `${id}: the ${t} edge's colour`);
    assert.deepEqual(L.ranges(), [[L.held[id].first, L.held[id].end]], `${id}: its look rides the bones`);
  }
  L.hold({ id: 'lamp', tier: 'blazing' }, rows);
  assert.equal(bakedShown(), v0.baked, 'the Lamp blade is back');
  let rim = 0;
  for (let i = meta.bones.first; i < meta.bones.end; i++) if (D()[i * 16 + 12] === L.blade && D()[i * 16 + 7] === pk(TIER_EDGE.blazing.colour)) rim++;
  assert.equal(rim, v0.rim, 'the Lamp blade\'s baked rim takes the tier\'s colour');
  assert(shownIn(L.held.lamp.first, L.held.lamp.end) > 0, 'the blazing Lamp blade shows its added edges');
  L.hold({ id: 'lamp', tier: 'plain' }, rows);
  assert.equal(shownIn(L.held.lamp.first, L.held.lamp.end), 0, 'the plain Lamp blade is the baked one alone');
  // the ground: a blade stuck tip down, an off-hand on the floor, a third of one id left over for the glows
  const items = [{ kind: 'blade', id: 'hook', tier: 'bright', x: 2, y: 1, z: 3, colour: 'flame' }, { kind: 'offhand', id: 'pot', tier: 'plain', x: -2, y: 1, z: 3, colour: 'flame' },
    { kind: 'blade', id: 'bell', x: 0, y: 1, z: 5 }, { kind: 'blade', id: 'bell', x: 1, y: 1, z: 5 }, { kind: 'blade', id: 'bell', x: 2, y: 1, z: 5 }];
  const left = L.lay(items, rows);
  assert.deepEqual(left.map(l => [l.id, l.x]), [['bell', 2]], 'two slots a look: the third Bell maul is left to the glows');
  assert.equal(L.lying().length, 4);
  L.pose(world.anim.bones);
  const g = L.ground.find(q => q.item?.id === 'hook'), tipP = [0, 1, 2].map(c => REST[c] + BLADE.hand[c] + BLADE.u[c] * LOOKS.hook.tip), hand = [0, 1, 2].map(c => REST[c] + BLADE.hand[c]);
  const t1 = app(world.anim.bones, g.bone, tipP), h1 = app(world.anim.bones, g.bone, hand);
  assert(t1[1] < 1 && t1[1] > 1 - 0.4, `the hook's tip in the ground (${t1[1].toFixed(2)})`);
  assert(h1[1] > 2, `its grip up out of the ground (${h1[1].toFixed(2)})`);
  assert(Math.hypot(t1[0] - 2, t1[2] - 3) < 0.15, 'stuck where it lies');
  assert(L.ranges().length === 1 + 4, 'the held look and the four lying ride the bones');
  // a fade that leaves out the whole figure leaves out the held look too
  L.hold({ id: 'bell', tier: 'plain' }, rows);
  L.fade(true, rows);
  assert.equal(shownIn(L.held.bell.first, L.held.bell.end), 0, 'faded out with the figure');
  L.fade(false, rows);
  assert(shownIn(L.held.bell.first, L.held.bell.end) > 0, 'back with the figure');
  assert.equal(GROUND.blade, 2);
  pass('on the baked Sunken Gaol: the Lamp blade on its bone, each held look with its tier\'s edge on the bones, gear stuck in the ground, the fade', { baked: v0.baked, held: v0.held, ground: v0.count });
}
console.log(`\n${n} checks passed`);
void OFF_LOOKS;
