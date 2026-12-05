// Plan view, round 6: the calm floor, the painted wall shadows, the lamp wedges, the one warm pool, the frame
// with wide tiles, the quiet traces, the hero in 8 facings. Node only: the view runs against a mock renderer that records what a frame submits.
//   node qa/hairline/plan.test.mjs
// The pixel checks of the same items are in plan.e2e.mjs.
import assert from 'node:assert/strict';
import { createInput, createRng, isInPalette } from '../../public/hairline/engine/core/index.js';
import { rampTo8 } from '../../public/hairline/engine/render/palette.js';
import { keyGeom } from '../../public/hairline/engine/light/lightmath.js';
import { parseRoom } from '../../public/hairline/engine/phys/index.js';
import { ROOMS, LOOK } from '../../public/hairline/engine/content/index.js';
import { createPlanView, PLAN_KEY, PLAN_LOOK, PLAN_ZONES, PLAN_POOL, PLAN_SHADOW, PLAN_WEDGE, PLAN_LAMPS, PLAN_TILES, PLAN_GLOW, PLAN_TRACES, planZone, planShadows } from '../../public/hairline/engine/views/plan.js';

let n = 0;
const ok = (m) => { n++; console.log('ok', m); };
const lum = (h) => parseInt(h.slice(1, 3), 16) * 0.3 + parseInt(h.slice(3, 5), 16) * 0.59 + parseInt(h.slice(5, 7), 16) * 0.11;
// The colour a flat record shows in plain light, and the colour of a key shadow on it (one ramp colour down;
// at the bottom of a ramp it stays). The same rule as the light pass (API.md, "Key light", item 18).
const entry = (r) => Math.floor(r.step / 32);
const lit = (r) => rampTo8(r.ramp)[entry(r)];
const shade = (r) => { const row = rampTo8(r.ramp); let i = entry(r); while (i > 0 && row[i] === row[entry(r)]) i--; return row[i]; };

function mount() {
  const calls = [];
  let frame = null;
  const renderer = { setRoomSDF() {}, begin: (f) => { frame = f; calls.length = 0; }, drawShape: (a) => calls.push(a), end() {} };
  const input = createInput();
  const view = createPlanView();
  view.init({ core: { input, rng: createRng(3) }, renderer });
  view.enter(null);
  const draw = () => { view.draw(renderer, 1); return { batches: calls.slice(), frame }; };
  const step = (ticks, held = {}) => { for (let t = 0; t < ticks; t++) { for (const a of ['left', 'right', 'up', 'down', 'jump', 'roll']) input.setAction(a, !!held[a]); input.poll(); view.update(1 / 60); } };
  return { view, draw, step };
}

const room = parseRoom(ROOMS.demo_plan);
const solidAt = (x, y) => { const tx = Math.floor(x / 8), ty = Math.floor(y / 8); return tx < 0 || ty < 0 || tx >= room.w || ty >= room.h || room.tiles[ty * room.w + tx] === 1; };
const m = mount();
m.step(5);
const d0 = m.draw();
const [floor, walls, dyn] = d0.batches;
assert.equal(d0.batches.length, 3, 'floor, walls and moving shapes are three batches');

// ---- Ramps: palette only, 3 to 6 colours.
for (const [name, ramp] of Object.entries(PLAN_LOOK)) {
  assert.ok(ramp.length >= 3 && ramp.length <= 6, `PLAN_LOOK.${name} has ${ramp.length} colours`);
  for (const h of ramp) assert.ok(isInPalette('B1', h), `PLAN_LOOK.${name}: ${h} is not in B1`);
}
for (const batch of d0.batches) for (const r of batch) if (Array.isArray(r.ramp)) for (const h of r.ramp) assert.ok(isInPalette('B1', h), `${r.type} ramp colour ${h} is not in B1`);
ok('plan ramps: 3 to 6 colours, all in B1');

// ---- 1. The floor (round 6): one base tone and one lit zone a single step lighter. One shadow colour.
{
  const base = floor.find((r) => r.type === 'rbox' && r.w >= 480 && r.h >= 270);
  const zones = floor.filter((r) => r.id === 'lit');
  assert.ok(base && zones.length === 1 && zones[0].type === 'poly' && zones[0].pts.length === 16, 'a base tone and one lit octagon');
  assert.ok(base.z < zones[0].z, 'the lit zone is drawn over the floor');
  const tones = [lit(base), lit(zones[0])];
  assert.deepEqual(tones, ['#433c50', '#524a60']);
  // One step: both are grey-violets next to each other in B1, and the lit one is 8 to 25 luma lighter.
  assert.ok(lum(tones[1]) - lum(tones[0]) >= 8 && lum(tones[1]) - lum(tones[0]) <= 25, `the lit zone is one small step lighter (${(lum(tones[1]) - lum(tones[0])).toFixed(1)})`);
  for (const r of [base, ...zones]) { assert.equal(r.normalMode, 'flat'); assert.equal(shade(r), '#2b2536', 'the key shadow is the dark violet on both'); }
  // The lit tone holds over a range of light: the three ramp entries above the one in use are the same colour.
  for (const r of [base, ...zones]) { const row = rampTo8(r.ramp); assert.ok(row[4] === row[3] && row[5] === row[3] && row[6] === row[3], 'a little more light does not change the floor tone'); }
  assert.equal(planZone(240, 136), 2); assert.equal(planZone(40, 136), 1); assert.equal(planZone(240, 30), 1); assert.equal(planZone(10, 136), 0); assert.equal(planZone(26, 26), 0);
  const [x0, y0, x1, y1] = PLAN_ZONES.cen;
  assert.ok(Math.abs((x0 + x1) / 2 - 240) <= 1 && Math.abs((y0 + y1) / 2 - 136) <= 1, 'the lit zone is centred on the room');
  assert.ok((x1 - x0) * (y1 - y0) > 0.25 * 432 * 224, 'and it is a large part of the floor, not a spot');
  // Its corners land on whole px, so a 45 degree edge moves 1 px a row (the renderer snaps a polygon by its size).
  const z = zones[0], m = Math.max(...z.pts.map((_, i) => (i % 2 ? 0 : Math.hypot(z.pts[i], z.pts[i + 1]))));
  assert.equal(Math.floor(m * 2 + 0.5) % 2 === 1, z.x % 1 !== 0, 'the polygon centre agrees with the snap rule of the renderer');
  for (let i = 0; i < z.pts.length; i++) assert.ok(Number.isInteger(z.pts[i] + (i % 2 ? z.y : z.x)), 'corners on whole px');
  assert.ok(d0.frame.lights.every((l) => l.radius <= 16), 'no point light wide enough to draw a pool');
  ok(`floor: ${tones.join(' < ')}, shadow #2b2536, flat shapes`);
}

// ---- 2. Wall shadows (round 6): painted polygons in one colour, 24 px each way, joined, 1 px diagonal steps.
{
  const polys = planShadows(room);
  const recs = floor.filter((r) => r.id === 'shade');
  assert.equal(polys.length, 7, 'one shape for the frame, five bays and the block');
  assert.equal(recs.length, polys.length);
  assert.deepEqual(m.view.shadows(), polys);
  for (const r of recs) {
    assert.ok(r.type === 'poly' && r.height === 0 && r.normalMode === 'flat');
    assert.deepEqual([...new Set(rampTo8(r.ramp))], ['#2b2536'], 'one colour: a key shadow inside a wall shadow changes nothing, so they join');
    for (let i = 0; i < r.pts.length; i++) assert.ok(Number.isInteger(r.pts[i] + (i % 2 ? r.y : r.x)), 'shadow corners on whole px');
    // Every edge is flat, upright or at 45 degrees, so its px steps are 1 px.
    for (let i = 0; i < r.pts.length; i += 2) { const j = (i + 2) % r.pts.length, dx = Math.abs(r.pts[j] - r.pts[i]), dy = Math.abs(r.pts[j + 1] - r.pts[i + 1]); assert.ok(dx === 0 || dy === 0 || dx === dy, 'edge at 0, 45 or 90 degrees'); }
  }
  assert.equal(PLAN_SHADOW, 24);
  const sh = m.view.inShadow;
  // Under the top wall and left of the right wall: 24 px of floor. None along the bottom and left walls.
  assert.ok(sh(200.5, 24.5) && sh(200.5, 47.5) && !sh(200.5, 48.5), 'the top wall shades 24 px');
  assert.ok(sh(455.5, 150.5) && sh(432.5, 150.5) && !sh(431.5, 150.5), 'the right wall shades 24 px');
  assert.ok(!sh(60.5, 150.5) && !sh(260.5, 240.5), 'the bottom and left walls face the light');
  // The block (352..384 by 112..144): 24 px left and 24 px down along the diagonal, nothing up or right.
  assert.ok(sh(351.5 - 20, 144.5 + 20) && !sh(351.5 - 25, 144.5 + 25) && !sh(388.5, 104.5) && !sh(340.5, 100.5));
  // A bay of the top wall and the wall shadow are one area: no lit px between them.
  for (let x = 90; x < 112; x++) assert.ok(sh(x + 0.5, 47.5), 'wall shadow left of the first bay');
  assert.ok(sh(100.5, 60.5) && sh(112.5 - 10, 48.5 + 20), 'the bay shadow continues the wall shadow');
  // The frame, the bays and the block no longer cast with the key light: their shadow is painted once.
  const tall = walls.filter((r) => r.height >= 24 && r.material === 1);
  assert.ok(tall.length >= 10 && tall.every((r) => r.mask.includes('outline') && r.mask.includes('noshadow')), 'wall bodies: outlined, no key shadow');
  assert.ok(walls.every((r) => (Array.isArray(r.mask) ? r.mask : [r.mask]).includes('noshadow')), 'no frame piece casts or takes the key shadow');
  // Order: floor, lit zone, shadows, then the lamp wedges; the traces are over all of them.
  const zLit = floor.find((r) => r.id === 'lit').z, zSh = Math.max(...recs.map((r) => r.z)), zW = Math.min(...floor.filter((r) => /^wedge/.test(r.id)).map((r) => r.z));
  assert.ok(zLit < zSh && zSh < zW, 'lit zone, then shadows, then lamp light');
  ok(`wall shadows: ${polys.length} polygons in #2b2536, ${PLAN_SHADOW} px each way, joined, 0/45/90 degree edges`);
}

// ---- 3. Lamp light: one flat wedge per lamp, after the shadows, a step lighter than the lit floor, 16 px, dithered end.
{
  const lamps = walls.filter((r) => r.emissive && r.emissive.color === '#3fe0ff');
  assert.equal(lamps.length, 8, 'eight wall lamps');
  assert.equal(PLAN_LAMPS.length, 8); assert.equal(m.view.lamps(), PLAN_LAMPS);
  const wedges = floor.filter((r) => r.id === 'wedge'), dots = floor.filter((r) => r.id === 'wedgeDither');
  assert.equal(wedges.length, 8, 'one wedge for each lamp');
  assert.equal(PLAN_WEDGE.len, 16);
  for (const w of [...wedges, ...dots]) {
    const c = lit(w);
    assert.deepEqual([...new Set(rampTo8(w.ramp))], [c], 'one flat colour');
    assert.ok(parseInt(c.slice(5, 7), 16) > parseInt(c.slice(1, 3), 16) + 30, `wedge colour ${c} is teal`);
    assert.ok(lum(c) > lum('#524a60') + 8, `the wedge (${c}) is lighter than the lit floor`);
    assert.ok(w.mask === 'noshadow' && w.height === 0);
  }
  for (const l of PLAN_LAMPS) {
    const lamp = lamps.find((r) => Math.hypot(r.x - l.x, r.y - l.y) < 1.5);
    assert.ok(lamp, `a slit at ${l.x},${l.y}`);
    const diag = l.nx !== 0 && l.ny !== 0;
    const w = wedges.find((r) => { const p = r.pts; return Math.hypot(r.x + (p[0] + p[2]) / 2 - l.fx, r.y + (p[1] + p[3]) / 2 - l.fy) < 0.01; });
    assert.ok(w, 'the wedge starts on the floor edge in front of the lamp');
    const p = w.pts, near = Math.hypot(p[2] - p[0], p[3] - p[1]), far = Math.hypot(p[4] - p[6], p[5] - p[7]);
    const fx = w.x + (p[4] + p[6]) / 2, fy = w.y + (p[5] + p[7]) / 2;
    const len = Math.hypot(fx - l.fx, fy - l.fy);
    assert.ok(far > near && !solidAt(fx, fy), 'the wedge opens onto the floor');
    assert.ok(len >= 14.5 && len <= 15.5, `the flat part is ${len.toFixed(1)} px`);
    assert.ok(Math.hypot(fx - 240, fy - 136) < Math.hypot(l.fx - 240, l.fy - 136), 'it points into the room');
    // The dithered row: every second px of one row past the flat part, so the whole is 16 px long.
    const mine = dots.filter((r) => { const u = (r.x - l.fx) * l.nx + (r.y - l.fy) * l.ny, v = (r.x - l.fx) * -l.ny + (r.y - l.fy) * l.nx; return u > 14 && u < 17 && Math.abs(v) <= PLAN_WEDGE.far; });
    assert.ok(mine.length >= 8 && mine.length <= 14, `${mine.length} dither px`);
    const us = mine.map((r) => (r.x - l.fx) * l.nx + (r.y - l.fy) * l.ny);
    assert.ok(Math.max(...us) - Math.min(...us) < 0.01, 'the dither px are one row');
    assert.ok(us[0] > len && us[0] < 16.01, `the row lies at ${us[0].toFixed(2)} px, past the flat part and inside 16 px`);
    for (const a of mine) for (const b of mine) if (a !== b) assert.ok(Math.abs(a.x - b.x) + Math.abs(a.y - b.y) >= 2, 'no two dither px share an edge');
    assert.ok(mine.every((r) => r.w === 1 && r.h === 1 && (diag || Math.abs(r.y - mine[0].y) < 0.01)));
  }
  // Clear of the HUD panel (0..146 by 0..26 px, ui/hud.js): no lamp slit lies under it.
  for (const l of lamps) { const half = Math.max(l.w, l.h) / 2 + 3; assert.ok(l.x - half > 146 || l.y - (l.rot ? half * 0.71 + 4 : l.h / 2 + 3) > 26, `lamp at ${l.x},${l.y} is clear of the HUD`); }
  ok('lamp light: 8 lamps clear of the HUD, each with one flat teal wedge of 15 px and a dithered 16th row, over the shadows');
}

// ---- 4. The warm pool under the hero: one step, radius 30 px, a warm floor tone, and the hero's shadow on top.
{
  const pool = (b) => b.find((r) => r.id === 'pool');
  const po = pool(dyn);
  const h = { x: m.view.hero().x, y: m.view.hero().y };      // a copy: the view returns its live state
  assert.ok(po && po.type === 'circle' && dyn.filter((r) => /^pool/.test(r.id || '')).length === 1, 'one disc');
  assert.equal(PLAN_POOL.radius, 30); assert.equal(po.w, 60);
  assert.ok(po.x === Math.round(h.x) && Math.abs(po.y - h.y) <= 3, 'the pool is centred on the feet');
  assert.equal(po.normalMode, 'flat'); assert.equal(po.height, 0);
  const c = lit(po), rgb = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  assert.equal(c, '#62504f');
  assert.ok(rgb[0] > rgb[2] + 10 && rgb[0] > rgb[1], `pool colour ${c} is warm`);
  assert.ok(!LOOK.copper.includes(c) && !LOOK.copperLo.includes(c), 'a floor tone, not a copper of the frame');
  assert.ok(lum(c) > lum('#524a60') && lum(c) < lum('#524a60') + 20, 'one small step above the lit floor');
  assert.equal(shade(po), '#2b2536', "the hero's key shadow on the pool is the dark floor step");
  assert.ok(po.z > Math.max(...floor.filter((r) => r.id === 'shade' || r.id === 'lit').map((r) => r.z)), 'over the floor tones and the wall shadows');
  assert.ok(po.z < Math.min(...floor.filter((r) => r.type === 'capsule').map((r) => r.z)), 'under the traces');
  // The visor light on the floor ahead of the hero: a 2 px bar, past the figure on the screen in every facing.
  const glow = dyn.find((r) => r.id === 'visorGlow');
  assert.ok(glow && glow.type === 'poly' && glow.height === 0 && glow.z > po.z && glow.z < 0, 'a bar on the floor over the pool');
  assert.ok(lit(glow) === '#2b7b86');
  assert.equal(PLAN_GLOW.length, 8);
  for (let f = 0; f < 8; f++) {
    const g = PLAN_GLOW[f], cx = Math.round(Math.cos(f * Math.PI / 4)), sy = Math.round(Math.sin(f * Math.PI / 4));
    assert.ok(Math.sign(g.x) === cx && (sy === 0 || Math.sign(g.y) === sy), `facing ${f}: the bar is ahead of the feet`);
    // The figure covers x -10..10 and y -31..0 from the feet. The bar is outside that box.
    const xs = g.pts.filter((_, i) => i % 2 === 0).map((v) => v + g.x), ys = g.pts.filter((_, i) => i % 2 === 1).map((v) => v + g.y);
    assert.ok(Math.min(...xs) >= 10 || Math.max(...xs) <= -10 || Math.min(...ys) >= 0 || Math.max(...ys) <= -31, `facing ${f}: the bar is clear of the figure`);
    if (!(cx && sy)) assert.ok(Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) === 2, 'the bar is 2 px thick');
  }
  m.step(40, { right: true, down: true });
  const d1 = m.draw();
  assert.ok(pool(d1.batches[2]) === po && d1.batches[2].find((r) => r.id === 'visorGlow') === glow, 'the pool and the bar are reused, not rebuilt');
  assert.ok(po.x === Math.round(m.view.hero().x) && po.x > Math.round(h.x) + 10, 'the pool follows the hero');
  assert.equal(glow.pts, PLAN_GLOW[1].pts, 'the bar turns with the hero (facing south-east)');
  assert.ok(glow.x > po.x && glow.y > m.view.hero().y);
  assert.equal(d1.batches[0], floor); assert.equal(d1.batches[1], walls);
  ok(`hero pool: one disc ${c} radius ${po.w / 2}, shadow #2b2536 on it; visor bar ${lit(glow)} ahead in 8 facings; records reused`);
}

// ---- 4b. The key light: moving things only. 1 px a sample on High and Medium. A body sized hero shadow.
{
  const key = m.draw().frame.key;
  assert.equal(key, PLAN_KEY);
  assert.ok(Math.abs(Math.cos(key.dir) + Math.SQRT1_2) < 1e-9 && Math.abs(Math.sin(key.dir) - Math.SQRT1_2) < 1e-9, 'down and left at 45 degrees');
  assert.equal(key.steps, 1);
  const reach = (height, samples) => { const g = keyGeom(key, samples); const s = Math.round(Math.abs(g.sx)); let r = 0; for (let i = 1; i <= g.n; i++) if ((height - g.bias) / g.rise - i > 0) r = i * s; return { px: r, stride: s }; };
  assert.equal(reach(15, 16).stride, 1, 'High: the march moves 1 px a sample, so a shadow edge has 1 px steps');
  assert.equal(reach(15, 12).stride, 1, 'Medium: 1 px a sample');
  assert.ok(reach(15, 8).stride <= 2, 'Low: 2 px a sample');
  // A flat surface gets the same key light as in round 5 (0.75 at length 1.8), so the frame tones did not move.
  const flat = (k) => { const g = keyGeom(k, 16); return Math.min(1, Math.max(0, (g.dz + 0.25) / 1.25)) * k.intensity; };
  assert.ok(Math.abs(flat(key) - flat({ ...key, length: 1.8, intensity: 0.75 })) < 0.002, 'same light on a flat surface as the round 5 key');
  const oc = m.draw().frame.occluders;
  assert.equal(oc.length, 1);
  const hero = reach(oc[0].height, 16);
  // The hero is 20 px wide and 29 tall. Its shadow is a 12 px disc at the feet swept down-left.
  assert.ok(oc[0].type === 'circle' && oc[0].w === 12 && hero.px >= 8 && hero.px <= 12, `hero disc ${oc[0].w} px, shadow ${hero.px} px each way`);
  assert.ok(oc[0].w + hero.px >= 20, 'the shadow is about as wide as the body');
  ok(`key light: 1 px stride on High and Medium, hero shadow ${oc[0].w + hero.px} px each way, one step, down-left`);
}

// ---- 5. The frame: darker body, bevelled tiles in three tones, every third tile wide, a 4 px inner ledge.
{
  const body = walls.filter((r) => r.material === 1);
  for (const r of body) assert.equal(lit(r), '#6b3216', 'the frame body is the dark red copper');
  const faces = walls.filter((r) => r.type === 'rbox' && !r.rot && r.height === 24 && lit(r) === '#a2501f' && r.w >= 14 && r.h >= 14);
  assert.ok(faces.length >= 24, `${faces.length} raised tiles`);
  const edge = (f, x, y, w, h) => walls.find((r) => r.type === 'rbox' && r.z > f.z && Math.abs(r.x - x) < 0.01 && Math.abs(r.y - y) < 0.01 && r.w === w && r.h === h);
  for (const f of faces) {
    const x0 = f.x - f.w / 2, y0 = f.y - f.h / 2;
    const top = edge(f, f.x, y0 + 0.5, f.w, 1), right = edge(f, x0 + f.w - 0.5, f.y, 1, f.h);
    const bottom = edge(f, f.x - 0.5, y0 + f.h - 0.5, f.w - 1, 1), left = edge(f, x0 + 0.5, f.y + 0.5, 1, f.h - 1);
    assert.ok(top && right && bottom && left, `tile at ${x0},${y0} has four bevel edges`);
    assert.ok(lum(lit(top)) > lum(lit(f)) && lum(lit(right)) > lum(lit(f)), 'the edges toward the key light are lighter than the face');
    assert.ok(lum(lit(bottom)) < lum(lit(f)) && lum(lit(left)) < lum(lit(f)), 'the edges away from it are darker');
  }
  // Every third tile of a wall is a wide one: 12 tiles on the top and on the bottom wall, 6 on each side wall.
  const rowOf = (f) => PLAN_TILES.filter(f).sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
  for (const [name, row, n, along] of [['top', rowOf((t) => t[1] === 2 && t[4] !== 'c'), 12, 2], ['bottom', rowOf((t) => t[1] === 252 && t[4] !== 'c'), 12, 2], ['left', rowOf((t) => t[0] === 2 && t[1] > 20 && t[1] < 248 && t[4] !== 'c'), 6, 3], ['right', rowOf((t) => t[0] === 462 && t[4] !== 'c'), 6, 3]]) {
    assert.equal(row.length, n, `${name} wall: ${row.length} tiles`);
    row.forEach((t, i) => { const wide = t[along] >= 2 * row[0][along]; assert.equal(wide, i % 3 === 1, `${name} wall: tile ${i} is ${t[along]} px`); });
    for (let i = 1; i < row.length; i++) { const a = row[i - 1], b = row[i], k = along === 2 ? 0 : 1; assert.equal(b[k] - (a[k] + a[along]), 2, `${name} wall: 2 px of body between two tiles`); }
  }
  for (const t of PLAN_TILES) if (t[4] !== '=' ) assert.ok(faces.some((f) => f.x - f.w / 2 === t[0] && f.y - f.h / 2 === t[1] && f.w === t[2] && f.h === t[3]), `tile ${t} is drawn`);
  assert.equal(PLAN_TILES.filter((t) => t[4] === 'L').length, 4, 'four wide tiles carry a lamp');
  const tones = new Set(walls.filter((r) => r.height >= 12 && !r.emissive && r.ramp !== LOOK.steel).map(lit));
  for (const c of ['#3a1d10', '#6b3216', '#a2501f', '#d9772c']) assert.ok(tones.has(c), `frame tone ${c}`);
  assert.ok(!walls.some((r) => !r.emissive && r.ramp !== LOOK.steel && ['#ffd08a', '#f2a24a'].includes(lit(r)) && Math.max(r.w, r.h || 0) > 3), 'no bright orange fill on the frame (a 3 px glint on a bolt head is the most)');
  // The ledge: lower than the frame top, 4 px wide, along the whole floor edge (four walls and four chamfers),
  // darker than a tile face. In shade (#3a1d10) under the top and right walls, lit (#6b3216) on the other two.
  const ledge = walls.filter((r) => r.height === 12 && ['#6b3216', '#3a1d10'].includes(lit(r)));
  const bars = ledge.filter((r) => r.type === 'rbox' && Math.min(r.w, r.h) === 4);
  const side = (f) => bars.filter(f).reduce((s, r) => s + Math.max(r.w, r.h), 0);
  assert.ok(side((r) => r.y === 22) >= 150 && side((r) => r.y === 250) >= 150 && side((r) => r.x === 22) >= 100 && side((r) => r.x === 458) >= 100, 'a ledge along the top, bottom, left and right wall');
  for (const r of bars) assert.equal(lit(r), r.y === 22 || r.x === 458 ? '#3a1d10' : '#6b3216', 'top and right ledge in shade, bottom and left ledge lit');
  assert.equal(ledge.filter((r) => r.type === 'poly').length, 4, 'and along the four chamfers');
  for (const r of ledge) assert.ok(lum(lit(r)) < lum('#a2501f'), 'the ledge is darker than a tile face');
  ok(`frame: body #6b3216, ${faces.length} bevelled tiles, every third wide, tones ${[...tones].sort().join(' ')}, 4 px ledge`);
}

// ---- 6. Traces: 2 px, one step darker, 4 px pads, a glint on about one run in five. Dust specks.
{
  const runs = floor.filter((r) => r.type === 'capsule');
  assert.ok(runs.length >= 30);
  // Round 6: the part of a trace under a painted wall shadow is one copper darker (#3a1d10, flat), the rest is
  // #6b3216 and falls to #3a1d10 in the hero's key shadow.
  let darkRuns = 0;
  for (const r of runs) {
    assert.equal(r.h, 2, 'a trace is 2 px');
    const mid = m.view.inShadow(r.x, r.y);
    if (lit(r) === '#3a1d10') { darkRuns++; assert.ok(mid, 'a dark run lies in a wall shadow'); assert.equal(shade(r), '#3a1d10'); }
    else { assert.equal(lit(r), '#6b3216'); assert.equal(shade(r), '#3a1d10'); assert.ok(!mid, 'a lit run lies outside the wall shadows'); }
  }
  assert.ok(darkRuns >= 4, `${darkRuns} trace runs in shadow`);
  const pads = floor.filter((r) => r.type === 'rbox' && r.w === 4 && r.h === 4 && r.z === -40);
  assert.equal(pads.length, PLAN_TRACES.length * 2, `a 4 px pad at each end of the ${PLAN_TRACES.length} traces`);
  for (const p of pads) assert.equal(lit(p), m.view.inShadow(p.x, p.y) ? '#6b3216' : '#a2501f');
  const glints = floor.filter((r) => r.type === 'rbox' && r.z === -41);
  assert.ok(glints.every((g) => Math.min(g.w, g.h) === 1 && Math.max(g.w, g.h) <= 10 && lum(lit(g)) > lum('#6b3216') + 40), 'a glint is a 1 px lighter line');
  assert.ok(glints.length >= runs.length / 8 && glints.length <= runs.length / 4, `${glints.length} glints on ${runs.length} runs`);
  assert.ok(!floor.some((r) => r.type === 'capsule' && r.h > 2) && !floor.some((r) => r.type === 'circle' && r.w >= 6), 'no 3 px line and no 6 px pad is left');
  const specks = floor.filter((r) => r.type === 'rbox' && r.w === 1 && r.h === 1 && r.z === -53);
  assert.ok(specks.length >= 30, `${specks.length} dust specks`);
  for (const s of specks) assert.ok(!solidAt(s.x, s.y), 'a speck is on open floor');
  const again = mount(); again.step(5);
  assert.deepEqual(again.draw().batches[0].filter((r) => r.z === -53).map((r) => [r.x, r.y]), specks.map((r) => [r.x, r.y]), 'the specks are the same on every run');
  ok(`traces: ${runs.length} runs of 2 px in #6b3216, 34 pads of 4 px, ${glints.length} glints; ${specks.length} dust specks`);
}

// ---- 7. The plan hero (hero_top, rounds 5 and 6): legs, arms, outline, back, antenna.
{
  const { loadBuiltinRig, buildShapes } = await import('../../public/hairline/engine/anim/index.js');
  const rig = loadBuiltinRig('hero_top');
  const at = (f) => buildShapes(rig, rig.restPose(), { x: 0, y: 0 }, { facing: f, zBase: 0 });
  const by = (recs, id) => recs.find((r) => r.id === id);
  const flat = (r) => r.palette || r.ramp[Math.min(2, r.ramp.length - 1)];
  for (let f = 0; f < 8; f++) {
    const recs = at(f);
    for (const sd of ['L', 'R']) {
      const foot = by(recs, 'foot' + sd), sole = by(recs, 'sole' + sd);
      assert.ok(foot.ramp.filter((c) => c === '#c9b79a').length >= 2, 'the leg is cream');
      assert.ok(sole && sole.h === 1 && sole.z > foot.z && flat(sole) === '#6e5f52', 'a 1 px brown sole');
      assert.equal(sole.y + sole.h / 2, foot.y + foot.h / 2, 'the sole is the bottom row of the foot');
      // Round 6: a leg is a post 3 px wide (it was 5 with a 3 px sole inside), and the sole is its whole bottom row.
      assert.ok(foot.w === 3 && foot.h === 4 && Math.abs(sole.x - foot.x) < 0.01 && sole.w === 3, 'a 3 px leg on a 3 px sole');
      const fore = by(recs, 'fore' + sd), cuff = by(recs, 'cuff' + sd), hand = by(recs, 'hand' + sd), grip = by(recs, 'grip' + sd);
      assert.ok(cuff.h === 2 && cuff.w === fore.w && cuff.x === fore.x && cuff.y > fore.y && flat(cuff) === '#6e5f52' && cuff.z > fore.z, 'a 2 px darker cuff at the end of the fore arm');
      assert.ok(grip.w === 1 && grip.h === 1 && grip.x === hand.x && flat(grip) === '#1a1220' && grip.z > hand.z, 'a dark gap between the two gripper fingers');
    }
    // No two parts that overlap share a z, except the pieces of one arm or of the antenna (they are one outline).
    for (let i = 0; i < recs.length; i++) for (let j = i + 1; j < recs.length; j++) {
      const a = recs[i], b = recs[j];
      if (a.z !== b.z || Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2) continue;
      const one = (re) => re.test(a.id) && re.test(b.id);
      assert.ok(one(/^(arm|fore|hand)L/) || one(/^(arm|fore|hand)R/) || one(/collar|antenna/), `facing ${f}: ${a.id} and ${b.id} overlap at z ${a.z}`);
    }
  }
  // Toward the camera and away from it the arms lie beside the torso: a 1 px dark gap marks each. From the side
  // the near arm lies on the torso and has the gap, the far arm is behind the torso and needs none.
  for (const f of [2, 6]) { const g = at(f).filter((r) => /^gap/.test(r.id)); assert.equal(g.length, 2, `facing ${f}: two gaps`); for (const r of g) assert.ok(r.w === 1 && flat(r) === '#1a1220'); }
  assert.equal(at(0).filter((r) => /^gap/.test(r.id)).length, 1, 'side: the gap of the near arm only');
  // Round 6. The two legs show apart in every facing: at rest their boxes do not overlap, and from the front
  // and the back 4 px of floor lie between them.
  for (let f = 0; f < 8; f++) {
    const L = by(at(f), 'footL'), R = by(at(f), 'footR');
    assert.ok(Math.abs(L.x - R.x) >= 3, `facing ${f}: the legs stand ${Math.abs(L.x - R.x)} px apart`);
    if (f === 2 || f === 6) assert.equal(Math.abs(L.x - R.x) - 3, 4, 'front and back: 4 px between the legs');
  }
  // The outline is brown, not the violet-black: #6e5f52 as the base, #3a1d10 in a B1 room (the variant).
  const b1 = buildShapes(rig, rig.restPose(), { x: 0, y: 0 }, { facing: 2, zBase: 0, biome: 'B1' });
  for (const [recs, line] of [[at(2), '#6e5f52'], [b1, '#3a1d10']]) {
    const lined = recs.filter((r) => r.mask === 'outline');
    assert.ok(lined.length >= 10 && lined.every((r) => r.ramp[0] === line), `outlined parts start their ramp at ${line}`);
    assert.ok(by(recs, 'bezel') && flat(by(recs, 'bezel')) === '#1a1220', 'the bezel keeps the dark colour');
  }
  // The back reads as a back: no visor, two thin tall vent slits near the edges of the head (not two dots in
  // the middle, which read as eyes), and a 4 x 2 px port on the torso.
  {
    const back = at(6), vl = by(back, 'ventL'), vr = by(back, 'ventR'), port = by(back, 'slot');
    assert.ok(!by(back, 'visor') && vl.w === 1 && vr.w === 1 && vl.h >= 4 && Math.abs(vl.x) >= 7 && Math.abs(vr.x) >= 7 && vl.x === -vr.x, 'two thin vent slits at the edges');
    assert.ok(port.w === 4 && port.h === 2 && port.x === 0, 'a 4 x 2 px port on the back');
    // On a back diagonal: the ear slot of the side face, one vent of the back, a cyan strip at the edge.
    for (const f of [5, 7]) { const d = at(f); assert.ok(by(d, 'ear') && by(d, 'ventL') && !by(d, 'ventR') && by(d, 'visor').w === 1 && Math.abs(by(d, 'visor').x) > 8 && by(d, 'slot').w === 4, `facing ${f}: ear, vent, visor strip, port`); }
    assert.equal(by(at(5), 'visor').x, -by(at(7), 'visor').x, 'the two back diagonals mirror each other');
  }
  // The antenna in every facing: a collar, a 2 px pipe 4 px up, a bend toward the facing with the 2 x 2 tip at its end.
  for (let f = 0; f < 8; f++) {
    const recs = at(f), pipe = by(recs, 'antenna'), arm = by(recs, 'antennaArm'), tp = by(recs, 'tip'), collar = by(recs, 'collar');
    assert.ok(collar && pipe.w === 2 && pipe.h === 4 && tp.w === 2 && tp.h === 2, `facing ${f}: collar, pipe, tip`);
    assert.ok(collar.ramp.filter((c) => c === '#6e5f52').length >= 2, 'the collar is the dark shell tone');
    const c = Math.cos(f * Math.PI / 4);
    if (Math.abs(c) > 0.9) assert.ok(arm.w === 6 && arm.h === 2 && Math.abs(tp.x - pipe.x) === 4, `facing ${f}: the bend is 4 px forward and the tip is its last 2 px`);
    if (Math.abs(c) > 0.1) assert.equal(Math.sign(tp.x - pipe.x), Math.sign(c), `facing ${f}: the tip is on the facing side`);
    assert.ok(arm && Math.abs(tp.x - arm.x) <= arm.w / 2 && Math.abs(tp.y - arm.y) <= arm.h / 2 + 1, `facing ${f}: the tip sits on the bend`);
  }
  // A light rim down the right edge of the face (toward the key light), where no bezel is.
  assert.ok(by(at(6), 'rim') && by(at(6), 'rim').w === 1 && by(at(6), 'rim').x === 9.5 && flat(by(at(6), 'rim')) === '#f2e6d0' && !by(at(0), 'rim'));
  // The tip: amber, glowing above the halo threshold. Toward the camera the bend is a 4 px pipe mouth round it.
  const tip = by(at(2), 'tip'), mouth = by(at(2), 'antennaArm');
  assert.ok(tip.w === 2 && tip.h === 2 && tip.ramp.includes('#ffb23d') && tip.ramp.includes('#fff3c8') && tip.emissive.color === '#ffb23d' && tip.emissive.k >= 0.45, 'a 2 x 2 amber-white tip that glows');
  assert.ok(mouth && mouth.w === 4 && mouth.h === 4 && mouth.x === tip.x && mouth.y === tip.y && mouth.z < tip.z, 'facing the camera the bend is a pipe mouth with the tip in its middle');
  assert.ok(!by(at(6), 'antennaArm') || by(at(6), 'antennaArm').w === 2, 'away from the camera it is the straight pipe');
  ok('plan hero: 3 px legs on soles that show apart in 8 facings, brown outline, a back that reads, bent antenna in 8 facings, cuffs, arm gaps, rim');
}

// ---- The sim does not read the art: the same inputs give the same hero with or without a draw.
{
  const a = mount(), b = mount();
  for (let i = 0; i < 6; i++) { a.step(10, { right: i % 2 === 0, down: true }); a.draw(); b.step(10, { right: i % 2 === 0, down: true }); }
  assert.deepEqual(a.view.state().hero, b.view.state().hero);
  ok('drawing does not change the sim');
}

console.log(`plan.test: ${n} checks passed`);
