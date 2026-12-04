// Round 15: size by distance in the solid zone (engine/content/scale.js) and the core puzzle of the solid room.
// Node only. Run: node qa/hairline/game.scale.test.mjs
import assert from 'node:assert/strict';
import { dirOf, sightDepth, canGrab, angleOf, heldBlock, fitOf, footprintClear, tileBlocked, SCALE_MIN, SCALE_MAX, GRAB_REACH } from '../../public/hairline/engine/content/scale.js';
import { ROOMS, SOLID_CORE, SOLID_CORES, SOLID_HATCHES } from '../../public/hairline/engine/content/rooms.js';
import { parseRoom } from '../../public/hairline/engine/phys/index.js';
import { PORTS } from '../../public/hairline/engine/views/common.js';
import * as QUEST from '../../public/hairline/engine/game/quests.js';

let n = 0;
const ok = (m) => { n++; console.log('ok ' + m); };

// The floor plane of the solid room, as views/game.js SOLID_PLANE and solidPlaneRoom: 100 x 440 px, the stack solid.
const OX = 50, OZ = 220, PW = 100, PH = 440;
const st = ROOMS.demo_solid.boxes.find((b) => b.id === 'stack');
const stack = { x0: st.x + OX, x1: st.x + st.w + OX, y0: st.z + OZ, y1: st.z + st.d + OZ };
const blocked = (x, y) => x < 0 || y < 0 || x >= PW || y >= PH || (x >= stack.x0 && x < stack.x1 && y >= stack.y0 && y < stack.y1);

// ---- 1. The rules.
{
  assert.deepEqual(dirOf(0), { x: 1, y: 0 }); assert.deepEqual(dirOf(6), { x: 0, y: -1 });
  const open = () => false, wall = (x) => x >= 100;
  assert.equal(sightDepth(0, 0, 0, wall), 100);
  assert.equal(sightDepth(0, 0, 4, open, 50), 50, 'nothing in the way: the sight stops at max');
  // A held block keeps its angle: side over the distance from the eye to its middle.
  const a = angleOf({ x: 20, y: 0, s: 10 }, 0, 0);
  assert.equal(a, 0.5);
  for (const far of [40, 80, 120]) {
    const b = heldBlock(a, 0, 0, 0, (x) => x >= far);
    assert.ok(Math.abs(b.s / Math.hypot(b.x, b.y) - a) < 1e-9, `the angle holds at ${far}`);
    assert.ok(Math.abs(b.x + b.s / 2 - far) < 1e-9, `its far side touches the wall at ${far}`);
  }
  assert.ok(heldBlock(a, 0, 0, 0, (x) => x >= 80).s > heldBlock(a, 0, 0, 0, (x) => x >= 40).s, 'far away, it grows');
  assert.equal(heldBlock(a, 0, 0, 0, (x) => x >= 2000).s, SCALE_MAX, 'the size has a top');
  assert.equal(heldBlock(0.1, 0, 0, 0, (x) => x >= 10).s, SCALE_MIN, 'and a floor');
  // Lift reach: from the near side of the block.
  assert.ok(canGrab({ x: 0, y: 0, s: 8 }, 4 + GRAB_REACH, 0) && !canGrab({ x: 0, y: 0, s: 8 }, 5 + GRAB_REACH, 0));
  // The fit on a socket.
  const k = { x: 0, y: 0, min: 24, max: 32, tol: 6 };
  assert.equal(fitOf({ x: 0, y: 0, s: 28 }, k), 'fits');
  assert.equal(fitOf({ x: 0, y: 0, s: 20 }, k), 'small');
  assert.equal(fitOf({ x: 0, y: 0, s: 40 }, k), 'big');
  assert.equal(fitOf({ x: 10, y: 0, s: 28 }, k), 'aside');
  assert.equal(fitOf({ x: 40, y: 0, s: 28 }, k), 'off');
  ok('rules: a held block keeps its angle, its far side touches the end of the sight, it grows with distance, the size has a floor and a top; fit, small, big, aside, off');
}

// ---- 2. The room: the core lies loose on the deck, too small. Carried back from the stack, it fits the socket.
{
  const { block, socket } = SOLID_CORE;
  assert.ok(!blocked(block.x, block.y) && block.x >= block.s / 2 && block.x <= PW - block.s / 2, 'the core lies on the deck');
  const p2 = PORTS.solid.find((p) => p.id === 'P2');
  assert.ok(Math.hypot(p2.x + OX - block.x, p2.z + OZ - block.y) < 48, 'the core lies near the arrival pad');
  assert.ok(block.s < socket.min, 'the loose core is too small for the socket');
  assert.ok(Math.abs(socket.y - socket.max / 2 - stack.y1) <= 2 || socket.y > stack.y1, 'the socket lies at the foot of the stack');
  // Lift it from every spot in reach, then walk north along x = 50, facing the stack. Some band of spots fits.
  const lifts = [];
  for (let y = block.y - 20; y <= block.y + 20; y++) for (let x = block.x - 20; x <= block.x + 20; x++) if (!blocked(x, y) && canGrab(block, x, y)) lifts.push([x, y]);
  assert.ok(lifts.length > 100, `${lifts.length} spots can lift the core`);
  let worst = Infinity, best = 0;
  for (const [x, y] of lifts) {
    const a = angleOf(block, x, y), band = [];
    for (let hy = stack.y1 + 4; hy < PH; hy++) if (fitOf(heldBlock(a, socket.x, hy, 6, blocked), socket) === 'fits') band.push(hy);
    worst = Math.min(worst, band.length); best = Math.max(best, band.length);
    // Let go where it was lifted: it keeps its size and does not fit.
    assert.notEqual(fitOf(heldBlock(a, x, y, 6, blocked), socket), 'fits');
  }
  assert.ok(worst >= 8, `from any lift spot, a band of at least ${worst} px of the walk fits (best ${best})`);
  ok(`room: the core lies near P2, too small; ${lifts.length} lift spots, and from each a band of ${worst} to ${best} px south of the stack fits the socket`);
}

// ---- 3. The Gate Deck (round 15 c): the core lies big, the slot takes a small one, so the hero carries it in close.
{
  const R = ROOMS.solid_gate, C = SOLID_CORES.solid_gate;
  parseRoom(R);
  const boxes = (open) => R.boxes.filter((b) => b.id !== 'slab' && !(b.id === 'gate' && open)).map((b) => ({ x0: b.x + OX, x1: b.x + b.w + OX, y0: b.z + OZ, y1: b.z + b.d + OZ }));
  const blockedG = (open) => { const bx = boxes(open); return (x, y) => x < 0 || y < 0 || x >= PW || y >= PH || bx.some((b) => x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1); };
  const shut = blockedG(false);
  const { block, socket } = C;
  assert.equal(C.kind, 'gate'); assert.notEqual(C.mark, SOLID_CORES.demo_solid.mark);
  assert.ok(block.s > socket.max * 2, 'the loose core is far too big for the slot');
  const gate = boxes(false).find((b) => b.x0 === R.boxes.find((x) => x.id === 'gate').x + OX);
  assert.ok(socket.y > gate.y1 && socket.y - gate.y1 <= socket.max, 'the slot lies at the foot of the gate');
  assert.ok(socket.x - socket.tol >= gate.x0 && socket.x + socket.tol <= gate.x1, 'in the middle of the gate');
  const p2 = PORTS.solid.find((p) => p.id === 'P2');
  assert.equal(p2.room, 'solid_gate', 'P2 lands on the Gate Deck');
  // Every lift spot has a band of the walk to the gate, facing it, where the core fits.
  let lifts = 0, worst = Infinity, best = 0;
  for (let y = block.y - 40; y <= block.y + 40; y++) for (let x = block.x - 40; x <= block.x + 40; x++) {
    if (shut(x, y) || !canGrab(block, x, y) || Math.hypot(x - block.x, y - block.y) < block.s / 2 + 6) continue;
    lifts++;
    const a = angleOf(block, x, y);
    let band = 0;
    for (let hy = gate.y1 + 8; hy < PH; hy++) if (fitOf(heldBlock(a, socket.x, hy, 6, shut), socket) === 'fits') band++;
    worst = Math.min(worst, band); best = Math.max(best, band);
    assert.notEqual(fitOf(heldBlock(a, x, y, 6, shut), socket), 'fits');
  }
  assert.ok(lifts > 200 && worst >= 5, `${lifts} lift spots, each with a band of at least ${worst} px that fits (best ${best})`);
  // The hatch past the gate: a flood fill on the floor (in hero-sized steps, r 8) from P2 reaches it only with the gate open.
  const reach = (open) => {
    const bl = blockedG(open), free = (x, y) => { for (let dy = -8; dy <= 8; dy += 4) for (let dx = -8; dx <= 8; dx += 4) if (bl(x + dx, y + dy)) return false; return true; };
    const seen = new Set(), todo = [[p2.x + OX, p2.z + OZ]];
    while (todo.length) {
      const [x, y] = todo.pop(), k = x + ',' + y;
      if (seen.has(k) || !free(x, y)) continue;
      seen.add(k);
      for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) todo.push([x + dx, y + dy]);
    }
    const h = SOLID_HATCHES.solid_gate[0];
    return [...seen].some((k) => { const [x, y] = k.split(',').map(Number); return Math.hypot(x - h.x, y - h.y) <= 14; });
  };
  assert.equal(reach(false), false, 'with the gate shut the hatch is out of reach');
  assert.equal(reach(true), true, 'with the gate open the hero walks to the hatch');
  // The hatches pair up by id.
  for (const [room, list] of Object.entries(SOLID_HATCHES)) for (const h of list) assert.ok(SOLID_HATCHES[h.to].some((b) => b.id === h.id && b.to === room), `hatch ${h.id} of ${room}`);
  ok(`gate deck: P2 lands here; the core (${block.s} px) is far too big for the slot (${socket.min} to ${socket.max}); ${lifts} lift spots, each with a band of ${worst} to ${best} px close to the gate where it fits; the hatch is reached only through the open gate`);
}

// ---- 4. The held square never cuts into a wall or hangs off the deck, on any facing (the review found the ray alone
// let a diagonal or sideways sight bury the block in the stack, the fence or the edge).
{
  const R = ROOMS.solid_gate;
  const gb = R.boxes.filter((b) => b.id !== 'slab').map((b) => ({ x0: b.x + OX, x1: b.x + b.w + OX, y0: b.z + OZ, y1: b.z + b.d + OZ }));
  const gateBlocked = (x, y) => x < 0 || y < 0 || x >= PW || y >= PH || gb.some((b) => x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1);
  // A strict check, with no touch allowance beyond the 1 px the rule allows: the square inset by 1 px is clear.
  let n = 0;
  for (const [name, bl] of [['stack', blocked], ['gate', gateBlocked]]) {
    for (let hy = 4; hy < PH; hy += 6) for (let hx = 4; hx < PW; hx += 6) {
      let body = true; for (let dy = -8; dy <= 8; dy += 4) for (let dx = -8; dx <= 8; dx += 4) if (bl(hx + dx, hy + dy)) body = false;
      if (!body) continue;  // the hero's body (16 px) does not fit here
      for (let f = 0; f < 8; f++) for (const a of [0.2, 0.6, 1, 1.4, 3, 5]) {
        const b = heldBlock(a, hx, hy, f, bl);
        assert.ok(footprintClear(b.x, b.y, b.s, bl), `${name}: hero (${hx},${hy}) facing ${f} angle ${a}: block (${b.x.toFixed(1)},${b.y.toFixed(1)}) s ${b.s.toFixed(1)} cuts into a wall`);
        n++;
      }
    }
  }
  // The review's cases: the Stack Deck, east under the stack, north-west toward it, and north-west at the top edge.
  for (const [a, hx, hy, f] of [[1, 10, 196, 0], [1, 90, 260, 5], [5, 70, 60, 5]]) {
    const b = heldBlock(a, hx, hy, f, blocked);
    assert.ok(b.x - b.s / 2 >= -1 && b.x + b.s / 2 <= PW + 1 && b.y - b.s / 2 >= -1, 'on the deck');
    assert.ok(!(b.x + b.s / 2 > stack.x0 + 1 && b.x - b.s / 2 < stack.x1 - 1 && b.y + b.s / 2 > stack.y0 + 1 && b.y - b.s / 2 < stack.y1 - 1), 'out of the stack');
  }
  ok(`footprint: ${n} held blocks over both decks, all eight facings and six angles; none cuts into the stack, the fence, the gate or the edge`);
}

// ---- 4 b. The tile grid (tileBlocked) answers a footprint at once. It must place every held block exactly where the
// samples do, on the real tiles of both decks (the room parsed as views/game.js parses it), with the gate shut and open.
{
  const plane = (id, open) => {
    const R = ROOMS[id], T = 2, w = PW / T, h = PH / T, tiles = new Uint8Array(w * h);
    for (const b of R.boxes) {
      if (b.id === 'slab' || (open && b.id === 'gate')) continue;
      const x0 = Math.floor((b.x + OX) / T), x1 = Math.ceil((b.x + b.w + OX) / T), y0 = Math.floor((b.z + OZ) / T), y1 = Math.ceil((b.z + b.d + OZ) / T);
      for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) tiles[y * w + x] = 1;
    }
    return tileBlocked(tiles, w, h, T);
  };
  let cases = 0, tFast = 0, tSlow = 0;
  for (const [id, open] of [['demo_solid', false], ['solid_gate', false], ['solid_gate', true]]) {
    const fast = plane(id, open), slow = (x, y) => fast(x, y);   // the same tiles, with no rect
    for (let hy = 3; hy < PH; hy += 5) for (let hx = 3; hx < PW; hx += 5) {
      if (fast(hx, hy)) continue;
      for (let f = 0; f < 8; f++) for (const a of [0.2, 0.6, 1, 1.4, 3, 5]) {
        let t = performance.now(); const A = heldBlock(a, hx, hy, f, fast, {}); tFast += performance.now() - t;
        t = performance.now(); const B = heldBlock(a, hx, hy, f, slow, {}); tSlow += performance.now() - t;
        assert.ok(A.x === B.x && A.y === B.y && A.s === B.s, `${id}${open ? ' open' : ''}: hero (${hx},${hy}) facing ${f} angle ${a}: grid ${JSON.stringify(A)} samples ${JSON.stringify(B)}`);
        cases++;
      }
    }
  }
  // A rect at the edge, or past it, is solid; a rect in the open is not.
  const g = plane('demo_solid', false);
  assert.ok(g.rect(-1, 10, 4, 14) && g.rect(96, 10, 100, 14) && !g.rect(10, 420, 20, 430));
  ok(`grid: ${cases} held blocks on the real tiles of both decks are placed the same by the grid and by the samples (${tFast.toFixed(0)} ms against ${tSlow.toFixed(0)} ms)`);
}

// ---- 5. The mark of the woken stack is kept in the save.
{
  const p = QUEST.emptyProgress();
  p.items[QUEST.SIZED] = true;
  assert.equal(QUEST.cleanProgress(JSON.parse(JSON.stringify(p))).items[QUEST.SIZED], true);
  ok('save: the mark of the woken stack survives the save');
}

console.log(`game.scale.test: ${n} checks passed`);
