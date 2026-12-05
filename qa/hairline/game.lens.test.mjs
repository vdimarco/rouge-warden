// Round 14: the lens of the plan zone (engine/content/lens.js) and the lens puzzle of the plan room.
// Node only. Run: node qa/hairline/game.lens.test.mjs
import assert from 'node:assert/strict';
import { makeWires, frameAt, keepView, layView, powerOf, hasSide, layResult, shownSides, liveEnds, LENS_N, LENS_REACH } from '../../public/hairline/engine/content/lens.js';
import { bindLabel, withKey, defaultBindings, rebindKey, rebindPad, createHud, createPen, hudLayout, CODEX, checkCodex, layoutEntry } from '../../public/hairline/engine/ui/index.js';
import { wireShapes, lensShapes, LENS_Z } from '../../public/hairline/engine/views/plan.js';
import { ROOMS, PLAN_LENS } from '../../public/hairline/engine/content/rooms.js';
import { parseRoom } from '../../public/hairline/engine/phys/index.js';
import { PORTS } from '../../public/hairline/engine/views/common.js';
import * as QUEST from '../../public/hairline/engine/game/quests.js';

let n = 0;
const ok = (m) => { n++; console.log('ok ' + m); };

// ---- 1. The rules: keep, lay, power.
{
  const w = makeWires(['S--.....', '........', '...+-...', '...|....', '....P...']);
  assert.equal(powerOf(w).contact, false);
  assert.equal(powerOf(w).live[2], 1, 'a wire joined to the source is live');
  assert.equal(powerOf(w).live[3 + 2 * 8], 0, 'a wire with no chain to the source is dead');
  const pic = keepView(w, 0, 0);
  assert.equal(pic.length, LENS_N * LENS_N);
  assert.equal(pic[0], '.', 'the lens does not keep a source');
  assert.deepEqual(pic.slice(1, 3), ['-', '-']);
  // Laying takes the place of what was there, empty cells too, and never covers a source, a contact or a wall.
  const w2 = makeWires(['S---', '.--.', '..P.', '....']);
  const changed = layView(w2, ['-', '|', '+', '.', '.', '.', '.', '.', '.', '.', '.', '.', '.', '.', '.', '.'], 0, 0, (x, y) => x === 3 && y === 0);
  assert.equal(w2.c[0], 'S'); assert.equal(w2.c[3], '-', 'a wall cell keeps its wire');
  assert.deepEqual(w2.c.slice(1, 3), ['|', '+']);
  assert.deepEqual(w2.c.slice(4, 8), ['.', '.', '.', '.'], 'an empty cell of the picture clears the floor');
  assert.equal(w2.c[10], 'P');
  assert.equal(changed, 4);
  // A sealed rectangle can be kept from, not laid on.
  const w3 = makeWires(['-+..', '.|..'], [{ x: 0, y: 0, w: 2, h: 2 }]);
  assert.deepEqual(keepView(w3, 0, 0).slice(0, 2), ['-', '+']);
  assert.equal(layView(w3, new Array(16).fill('.'), 0, 0), 0);
  assert.deepEqual(w3.c.slice(0, 2), ['-', '+']);
  // Two cells join only when each has a side that faces the other.
  assert.equal(powerOf(makeWires(['S-|P'])).contact, false);
  assert.equal(powerOf(makeWires(['S-+P'])).contact, true);
  assert.equal(powerOf(makeWires(['S..', '-..', 'P..'])).contact, false, '- has no north or south side');
  assert.equal(powerOf(makeWires(['S..', '|..', 'P..'])).contact, true);
  assert.equal(powerOf(makeWires(['S..', '+..', 'P..'])).contact, true);
  assert.ok(hasSide('-', 0) && hasSide('-', 2) && !hasSide('-', 1) && hasSide('|', 3) && !hasSide('.', 0));
  ok('rules: the lens keeps wire, not a source; a lay takes the place of the floor, empty cells too, but not a source, a contact, a wall or a sealed bay; power runs through facing sides');
}

// ---- 2. The frame lies LENS_REACH px ahead of the feet, on whole cells, in all 8 facings.
{
  for (let f = 0; f < 8; f++) {
    const a = f * Math.PI / 4, fr = frameAt(200, 140, f);
    const cx = (fr.x + LENS_N / 2) * 8, cy = (fr.y + LENS_N / 2) * 8;
    assert.ok(Math.abs(cx - (200 + Math.cos(a) * LENS_REACH)) <= 4 && Math.abs(cy - (140 + Math.sin(a) * LENS_REACH)) <= 4, `facing ${f}: frame middle ${cx},${cy}`);
  }
  ok(`frame: 4 x 4 cells, its middle ${LENS_REACH} px ahead of the feet, in 8 facings`);
}

// ---- 3. The plan room: P2 has no power at first. The bay's piece, laid on the gap, gives it power.
const room = parseRoom(ROOMS.demo_plan);
const solid = (x, y) => room.tiles[y * room.w + x] === 1;
const fresh = () => makeWires(ROOMS.demo_plan.wires, [{ ...PLAN_LENS.bay, w: LENS_N, h: LENS_N }]);
{
  const w = fresh();
  assert.equal(powerOf(w).contact, false, 'P2 has no power at first');
  const p2 = PORTS.plan.find((p) => p.id === 'P2');
  assert.equal(p2.power, true, 'port P2 needs power');
  assert.equal(w.at(Math.floor(p2.x / 8), Math.floor(p2.y / 8)), 'P', 'the contact lies under the P2 pad');
  const pic = keepView(w, PLAN_LENS.bay.x, PLAN_LENS.bay.y);
  assert.deepEqual(pic.join(''), '---+...|...|...|');
  layView(w, pic, PLAN_LENS.gap.x, PLAN_LENS.gap.y, solid);
  assert.equal(powerOf(w).contact, true, 'the bay piece on the gap powers P2');
  // One cell off in any way is not enough.
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const w2 = fresh();
    layView(w2, pic, PLAN_LENS.gap.x + dx, PLAN_LENS.gap.y + dy, solid);
    assert.equal(powerOf(w2).contact, false, `laid ${dx},${dy} off the gap`);
  }
  ok('room: P2 has no power; the bay piece laid on the gap gives it power; one cell off does not');
}

// ---- 4. The bay is needed. Every open wire runs east and west, the source and the contact are on different rows,
// and the lens keeps no source or contact, so no picture of the open floor can join them. The bay is sealed, so a lay
// never loses its piece, and the hero cannot walk into it.
{
  const w = fresh(), S = [], P = [];
  const bay = PLAN_LENS.bay, inBay = (x, y) => x >= bay.x && x < bay.x + LENS_N && y >= bay.y && y < bay.y + LENS_N;
  for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) {
    const c = w.at(x, y);
    if (c === 'S') S.push(y); if (c === 'P') P.push(y);
    if (!inBay(x, y) && c !== 'S' && c !== 'P') assert.ok(c === '.' || c === '-', `open cell ${x},${y} is ${c}`);
    if (inBay(x, y)) assert.ok(!solid(x, y), 'the bay holds floor');
  }
  assert.ok(S.length === 1 && P.length === 1 && S[0] !== P[0], 'one source and one contact, on different rows');
  // The bay is a closed ring of wall: a flood fill from the hero's spawn does not reach it.
  const seen = new Uint8Array(room.w * room.h), todo = [17 * room.w + 30];
  seen[todo[0]] = 1;
  while (todo.length) {
    const i = todo.pop(), x = i % room.w, y = (i / room.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, j = ny * room.w + nx;
      if (nx < 0 || ny < 0 || nx >= room.w || ny >= room.h || seen[j] || solid(nx, ny)) continue;
      seen[j] = 1; todo.push(j);
    }
  }
  for (let y = bay.y; y < bay.y + LENS_N; y++) for (let x = bay.x; x < bay.x + LENS_N; x++) assert.equal(seen[y * room.w + x], 0, `bay cell ${x},${y} is shut`);
  // The hero reaches a spot that frames the bay (facing north, from below) and one that frames the gap.
  const stand = (x, y) => { for (const [dx, dy] of [[-4, -2], [4, -2], [-4, 0], [4, 0]]) if (solid(Math.floor((x + dx) / 8), Math.floor((y + dy) / 8))) return false; return seen[Math.floor(y / 8) * room.w + Math.floor(x / 8)] === 1; };
  const spots = (target) => {
    const out = [];
    for (let f = 0; f < 8; f += 2) for (let y = 0; y < room.h * 8; y++) for (let x = 0; x < room.w * 8; x++) {
      const fr = frameAt(x, y, f);
      if (fr.x === target.x && fr.y === target.y && stand(x, y)) out.push([x, y, f]);
    }
    return out;
  };
  const atBay = spots(bay), atGap = spots(PLAN_LENS.gap);
  assert.ok(atBay.length > 20, `${atBay.length} spots frame the bay`);
  assert.ok(atBay.some(([x, y, f]) => f === 6 && x === 184 && y === 108), 'from below the bay, facing north: (184, 108)');
  assert.ok(atGap.some(([x, y, f]) => f === 0 && x === 348 && y === 184), 'west of the gap, facing east: (348, 184)');
  ok(`room: open wires all run east-west; the bay is sealed; ${atBay.length} spots frame the bay from outside, ${atGap.length} frame the gap`);
}

// ---- 5. The Keep Lens: an item of the plan room that gives the relic. The mark of the solved room.
{
  const it = QUEST.ITEMS.keep_lens;
  assert.equal(it.room, 'demo_plan'); assert.equal(it.relic, 'keep_lens');
  assert.ok(!solid(Math.floor(it.x / 8), Math.floor(it.y / 8)), 'the lens lies on the floor');
  const p = QUEST.emptyProgress();
  assert.equal(QUEST.heroStats(p).lens, false);
  QUEST.take(p, 'keep_lens');
  assert.equal(QUEST.heroStats(p).lens, true);
  p.items[QUEST.WIRED] = true;
  assert.equal(QUEST.cleanProgress(JSON.parse(JSON.stringify(p))).items[QUEST.WIRED], true, 'the mark survives the save');
  ok('Keep Lens: an item on the plan floor gives the relic; the solved mark is kept in the save');
}

// ---- 6. Round 16 (user: "How do I lay wire? It's not clear"): what a lay says, the reset, the art of the goal.
{
  const lay = (pic, x, y) => {
    const w = fresh(), p0 = powerOf(w), before = { contact: p0.contact, live: p0.live.slice() };
    const n = layView(w, pic, x, y, solid);
    return { w, res: layResult(before, powerOf(w), n), n };
  };
  const bayPic = keepView(fresh(), PLAN_LENS.bay.x, PLAN_LENS.bay.y);
  assert.equal(lay(bayPic, PLAN_LENS.gap.x, PLAN_LENS.gap.y).res, 'power', 'the right lay gives power');
  assert.equal(lay(bayPic, PLAN_LENS.gap.x - 1, PLAN_LENS.gap.y).res, 'dark', 'one cell west: laid, still no power');
  // A picture of plain bus laid on the gap: the bus is longer, still dark, nothing cut.
  const busPic = keepView(fresh(), 20, 20);
  assert.deepEqual(busPic.join(''), '....----........');
  assert.equal(lay(busPic, PLAN_LENS.gap.x, PLAN_LENS.gap.y - 1).res, 'dark');
  // A picture of empty floor laid on the bus cuts it: the cells past the cut go dark.
  const empty = new Array(LENS_N * LENS_N).fill('.');
  const cut = lay(empty, 10, 20);
  assert.equal(cut.res, 'cut', 'an empty picture on the bus cuts it');
  assert.equal(powerOf(cut.w).live[21 * cut.w.w + 20], 0, 'the bus past the cut is dead');
  // The same picture again on the same cells changes nothing.
  { const w = cut.w, p0 = powerOf(w); const n2 = layView(w, empty, 10, 20, solid); assert.equal(layResult({ contact: p0.contact, live: p0.live.slice() }, powerOf(w), n2), 'none'); }
  // A lay that keeps the contact live (the room solved) and cuts nothing: plain 'laid'. Lifting the turn: a cut.
  {
    const w = fresh(); layView(w, bayPic, PLAN_LENS.gap.x, PLAN_LENS.gap.y, solid);
    const p0 = powerOf(w), before = { contact: p0.contact, live: p0.live.slice() };
    const n2 = layView(w, busPic, 30, 26, solid);
    assert.ok(n2 > 0); assert.equal(layResult(before, powerOf(w), n2), 'laid');
    const p1 = powerOf(w), b1 = { contact: p1.contact, live: p1.live.slice() };
    const n3 = layView(w, empty, PLAN_LENS.gap.x, PLAN_LENS.gap.y, solid);
    assert.equal(layResult(b1, powerOf(w), n3), 'cut', 'taking the live turn away is a cut');
  }
  // The reset: the room made again from its rows is the room as it was on entering, whatever was laid.
  {
    const start = fresh();
    assert.notDeepEqual(cut.w.c, start.c);
    const again = makeWires(ROOMS.demo_plan.wires, [{ ...PLAN_LENS.bay, w: LENS_N, h: LENS_N }]);
    assert.deepEqual(again.c, start.c); assert.equal(powerOf(again).contact, false);
  }
  // The turn in the sealed bay shows as a turn (west and south), not a cross; laid on the gap it is a turn again.
  {
    const w = fresh();
    assert.equal(w.at(24, 7), '+');
    assert.equal(shownSides(w, 24, 7), (1 << 1) | (1 << 2), 'the bay corner shows south and west');
    assert.equal(shownSides(w, 22, 7), 0b0101, 'a run shows east and west');
    layView(w, bayPic, PLAN_LENS.gap.x, PLAN_LENS.gap.y, solid);
    assert.equal(shownSides(w, 49, 21), 0b0110, 'laid on the gap, the corner shows south and west');
    assert.equal(shownSides(makeWires(['+']), 0, 0), 0b1111, 'a lone cross shows all four sides');
  }
  // The open end of the live bus: one, on its east side at (45, 21), facing the gap. None once P2 has power.
  {
    const w = fresh(), ends = liveEnds(w, powerOf(w).live);
    assert.deepEqual(ends, [{ x: 45, y: 21, d: 0 }]);
    assert.equal(PLAN_LENS.gap.x, ends[0].x + 1, 'the gap starts one cell past the end');
    layView(w, bayPic, PLAN_LENS.gap.x, PLAN_LENS.gap.y, solid);
    assert.deepEqual(liveEnds(w, powerOf(w).live), []);
  }
  // The art: the contact has shapes over the port pad (z above -27), the open end has a cap and an arrow, and the
  // frame's brackets lie over the hero (LENS_Z) with 8 px arms, 2 px thick.
  {
    const w = fresh(), p = powerOf(w), out = wireShapes(w, p.live, [], hasSide);
    const contact = out.filter((r) => Math.abs(r.x - (49 * 8 + 4)) <= 8 && Math.abs(r.y - (25 * 8 + 4)) <= 8);
    assert.ok(contact.length >= 5 && contact.every((r) => r.z > -27), 'the contact is drawn on the pad');
    const end = out.filter((r) => r.z === -36);
    assert.equal(end.length, 2, 'a cap and an arrow at the open end');
    assert.ok(end.some((r) => r.type === 'poly' && r.x > 46 * 8), 'the arrow points into the gap');
    const fr = lensShapes(10, 10, LENS_N, null, 0, 0, [], hasSide);
    const lit = fr.filter((r) => r.emissive);
    assert.equal(lit.length, 8, 'four corners of two bars');
    assert.ok(lit.every((r) => r.z === LENS_Z && Math.min(r.w, r.h) === 2 && Math.max(r.w, r.h) >= 6), 'brackets: 2 px thick, over the hero');
  }
  ok('round 16: a lay says power, still dark, cut or nothing; the wiring made again is the start; the bay turn reads as a turn; the bus end is marked; the contact is drawn');
}

// ---- 7. Round 16: the names of the controls (never a fixed key) and the relic's card.
{
  const b = defaultBindings();
  assert.equal(bindLabel(b, 'turn', 'keys'), 'Q/R');
  assert.equal(bindLabel(b, 'turn', 'pad'), 'LT');
  assert.equal(bindLabel(b, 'turn', 'touch', 'LENS'), 'LENS');
  rebindKey(b, 'turn', 0, 'KeyF'); rebindPad(b, 'turn', 0, 3);
  assert.equal(bindLabel(b, 'turn', 'keys'), 'F/R', 'a rebound key shows its new name');
  assert.equal(bindLabel(b, 'turn', 'pad'), 'Y');
  const R = QUEST.RELICS.keep_lens;
  assert.equal(R.use, 'turn'); assert.equal(R.touch, 'LENS'); assert.equal(R.view, 'plan');
  assert.ok(!/Q OR R/.test(R.line) && R.line.includes('{KEY}'), 'the lens line names no fixed key');
  assert.ok(/HOLD \{KEY\}/.test(R.line), 'the line tells of the reset');
  const line = withKey(R.line, bindLabel(b, 'turn', 'pad'));
  assert.ok(line.startsWith('Y KEEPS') && !line.includes('{KEY}'));
  assert.ok(!/Q OR R/.test(QUEST.RELICS.prism.line) && QUEST.RELICS.prism.use === 'turn');
  // The Tender's lines name no fixed key either.
  const p = QUEST.emptyProgress(); p.quests.sweep = 'done'; p.quests.capacitor = 'active'; p.items.capacitor = true;
  const said = QUEST.talk(p, {}).lines.join(' ');
  assert.ok(said.includes('{KEY}') && !/Q OR R/.test(said));
  ok('controls: the prompts name the bound key, pad button or touch word; the relic lines and the Tender name no fixed key');
}

// ---- 8. Round 16: the HUD shows the kept view; the codex has the Keep Lens.
{
  for (const sc of [1, 2]) {
    const none = hudLayout(sc, { cells: 9, scrap: 9 }), held = hudLayout(sc, { cells: 9, scrap: 9, kept: '---+...|...|...|' });
    assert.equal(none.kept.w, 0, 'no view, no box');
    assert.ok(held.kept.w > 0 && held.banner.x >= held.kept.x + held.kept.w, 'the banner moves past the view');
    assert.ok(held.kept.y + held.kept.h <= 30 * sc, 'in the top band');
    const hud = createHud(), pen = createPen(), out = [];
    const base = { hp: 50, hpMax: 100, flasks: 1, flasksMax: 2, cells: 9, scrap: 9, tier: 'B' };
    pen.begin(out); hud.draw(pen, base, sc); const n0 = out.length;
    out.length = 0; pen.begin(out); hud.draw(pen, { ...base, kept: '---+...|...|...|' }, sc);
    const k = held.kept, cyan = out.filter((r) => r.palette === '#3fe0ff' && r.x >= k.x && r.x <= k.x + k.w && r.y >= k.y && r.y <= k.y + k.h);
    assert.ok(out.length > n0 && cyan.length >= 8, `scale ${sc}: the picture is drawn (${cyan.length} cyan)`);
  }
  const e = CODEX.find((x) => x.id === 'c_keep_lens');
  assert.ok(e && e.guide && e.tag === 'L' && e.group === 'TIER B');
  assert.deepEqual(checkCodex([e]), []);
  assert.ok(/HOLD THE LENS KEY/.test(layoutEntry(e, 300).lines.map((l) => l.text).join(' ')), 'the codex tells of the reset');
  assert.equal(QUEST.RELICS.keep_lens.codex, 'c_keep_lens');
  ok('HUD: a held view shows as a picture in the top row; the codex has a Keep Lens entry that opens with the relic');
}

console.log(`game.lens.test: ${n} checks passed`);

