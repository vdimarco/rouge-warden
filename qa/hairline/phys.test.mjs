// Phys tests. Run: node qa/hairline/phys.test.mjs
// Round 3 (audit A2): the hero grew. Side collider 14 x 28, plan radius 8, solid box 24 px cube.
// Lengths and speeds are the round 2 numbers times 1.4. Frame counts are the same. The numbers below follow that.
import assert from 'node:assert/strict';
import { createInput } from '../../public/hairline/engine/core/index.js';
import {
  parseRoom, createTileWorld, createSideController, createPlanController, createSolidController,
  createSolidWorld, createParticles, createSpring, createVerletChain, createHitStop, createTrauma,
  hashState, planRollTable, resolveCircle, TILE, HITSTOP, TRAUMA,
} from '../../public/hairline/engine/phys/index.js';
import * as animFx from '../../public/hairline/engine/anim/fx.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const LEG = { '.': 'empty', '#': 'solid', '=': 'oneway', '/': 'slope_r', '\\': 'slope_l', '^': 'hazard', '~': 'liquid' };

// Build a room from rows. Rows are padded with '.' to the width.
function room(rows, extra = {}) {
  const w = Math.max(...rows.map((r) => r.length));
  const tiles = rows.map((r) => r.padEnd(w, '.'));
  return parseRoom({
    schema: 'hairline.room/1', id: 't', view: 'side', biome: 'B1', size: [w, rows.length], tileSize: 16,
    tiles, legend: LEG, entities: [], lights: [], doors: [], variants: [], graph: { enter: [], exit: [], links: [] }, ...extra,
  });
}
function rig(rows, ctrlFactory = createSideController, opts = {}) {
  const world = createTileWorld(room(rows), opts.world);
  const ctrl = ctrlFactory(opts.ctrl);
  const input = createInput();
  const held = {};
  const tick = (keys = {}) => {
    for (const a of ['left', 'right', 'up', 'down', 'jump', 'roll', 'attack']) {
      const want = !!keys[a];
      if (want !== !!held[a]) { input.setAction(a, want); held[a] = want; }
    }
    input.poll();
    ctrl.step(input, world, 1 / 60);
  };
  return { world, ctrl, input, tick, st: ctrl.state };
}
const FLOOR = ['.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30),
  '.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '.'.repeat(30),
  '.'.repeat(30), '.'.repeat(30), '.'.repeat(30), '#'.repeat(30), '#'.repeat(30)]; // floor top y = 240
const FY = 240;

// ---------- room parser
t('parseRoom reads tiles and names the bad door', () => {
  const r = room(['..#', '###']);
  assert.equal(r.w, 3); assert.equal(r.tiles[2], TILE.SOLID);
  assert.throws(() => room(['..', '..'], { doors: [{ id: 'd9', edge: 'left', at: 7, to: null }] }), /door d9/);
  assert.throws(() => room(['#.', '#.'], { doors: [{ id: 'dx', edge: 'left', at: 0, to: null }] }), /door dx.*solid/);
  assert.throws(() => room(['..', '..'], { graph: { enter: ['nope'], exit: [], links: [] } }), /door nope/);
  assert.throws(() => room(['.?', '..']), /not in the legend/);
});

// ---------- side: jump
function jumpRise(holdTicks) {
  const g = rig(FLOOR);
  g.ctrl.spawn(100, FY);
  g.tick(); // settle
  let minY = g.st.y;
  for (let i = 0; i < 90; i++) {
    g.tick({ jump: i < holdTicks });
    minY = Math.min(minY, g.st.y);
  }
  return FY - minY;
}
// Was 48 to 56. 49 px times 1.4 is 69: the jump clears 4 tiles (64 px) and not 5.
t('side: held jump rises 64 px or a little more, under 72', () => {
  const rise = jumpRise(60);
  console.log('   held rise', rise);
  assert.ok(rise >= 64 && rise < 72, `rise ${rise}`);
});
t('side: tap jump rises less than half of a held jump', () => {
  const tap = jumpRise(1), held = jumpRise(60);
  console.log('   tap rise', tap);
  assert.ok(tap < held / 2, `${tap} vs ${held}`);
  assert.ok(tap > 4);
});
t('side: lands, emits land, squash decays to 1', () => {
  const g = rig(FLOOR); g.ctrl.spawn(100, FY); g.tick();
  const ev = []; g.ctrl.events.on('land', () => ev.push('land')); g.ctrl.events.on('jump', () => ev.push('jump'));
  for (let i = 0; i < 90; i++) g.tick({ jump: i < 10 });
  assert.deepEqual(ev, ['jump', 'land']);
  assert.ok(g.st.ground);
  assert.ok(Math.abs(g.st.squash.x - 1) < 0.01);
});

// ---------- side: reach
function ledgeRows(h) {
  const rows = FLOOR.map((r) => r);
  const top = 15 - Math.floor(h / 16);          // tile row of the ledge top
  for (let ty = top; ty < 15; ty++) rows[ty] = '.'.repeat(12) + '#'.repeat(18);
  return rows;
}
function tryLedge(h, hop) {
  const g = rig(ledgeRows(h));
  g.ctrl.spawn(185, FY); g.tick();
  let hopped = false;
  for (let i = 0; i < 90; i++) {
    const k = { right: true, jump: i < 60 };
    if (hop && !hopped && i === 40) { g.input.setAction('jump', false); }
    g.tick(k);
    if (hop && i >= 34 && i % 2 === 0 && !hopped) { g.tick({ right: true, jump: false }); g.tick({ right: true, jump: true }); hopped = true; }
  }
  return g.st.y === FY - h && g.st.x > 192;
}
// Was 48 and 64 px (3 and 4 tiles). The larger hero reaches 4 tiles with a jump and 5 with the hop.
t('side: 64 px ledge is reached, 80 px ledge is not without the hop', () => {
  assert.ok(tryLedge(64, false), 'reach 64');
  assert.ok(!tryLedge(80, false), '80 must not be reached');
});
t('side: 80 px and 96 px ledges are reached with the air hop', () => {
  // 96 px needs the hop near the top of the jump (tick 21). 80 px has slack.
  for (const [h, at] of [[80, 30], [96, 22]]) {
    const q = rig(ledgeRows(h));
    q.ctrl.spawn(185, FY); q.tick();
    for (let i = 0; i < 120; i++) q.tick({ right: true, jump: i < at || i >= at + 3 });
    assert.equal(q.st.y, FY - h, `ledge ${h}`);
  }
  const g = rig(ledgeRows(80));
  g.ctrl.spawn(185, FY); g.tick();
  let hops = 0; g.ctrl.events.on('hop', () => hops++);
  for (let i = 0; i < 120; i++) {
    // jump, release near the top, press again once to hop
    const phase = i < 30 ? { jump: true } : i < 33 ? { jump: false } : { jump: true };
    g.tick({ right: true, ...phase });
  }
  assert.equal(hops, 1);
  assert.equal(g.st.y, FY - 80);
});

// ---------- side: coyote and buffer
const LEDGE_GAP = (() => { const rows = FLOOR.map((r) => r); rows[15] = '#'.repeat(10) + '.'.repeat(20); rows[16] = '#'.repeat(10) + '.'.repeat(20); return rows; })();
function coyoteTry(k) {
  const g = rig(LEDGE_GAP); g.ctrl.spawn(120, FY); g.tick();
  let jumped = 0; g.ctrl.events.on('jump', () => jumped++);
  let left = -1, i = 0;
  while (left < 0 && i++ < 100) { g.tick({ right: true }); if (!g.st.ground) left = i; }
  assert.ok(left > 0, 'walked off');
  for (let j = 1; j <= k; j++) g.tick({ right: true, jump: j === k });
  g.tick({ right: true });
  return jumped === 1;
}
t('side: coyote time is 6 frames', () => {
  assert.ok(coyoteTry(1)); assert.ok(coyoteTry(5)); assert.ok(coyoteTry(6));
  assert.ok(!coyoteTry(7), '7 frames is too late');
});
function landTick() {
  const g = rig(FLOOR); g.ctrl.spawn(100, FY); g.tick();
  for (let i = 0; i < 100; i++) { g.tick({ jump: i < 20 }); if (i > 5 && g.st.ground) return i; }
}
function bufferTry(before, hops) {
  const T = landTick();
  const g = rig(FLOOR); g.ctrl.spawn(100, FY); g.tick();
  let jumps = 0; g.ctrl.events.on('jump', () => jumps++);
  for (let i = 0; i <= T + 3; i++) {
    if (i === 1) g.st.hopsLeft = hops;
    // press a fresh jump at tick T - before, after releasing it first
    g.tick({ jump: i < 20 || i === T - before });
    if (i >= 20) g.st.hopsLeft = Math.min(g.st.hopsLeft, hops);
  }
  return jumps;
}
t('side: jump buffer is 6 frames (press 5 frames before landing jumps on landing)', () => {
  assert.equal(bufferTry(5, 1), 2, 'with a hop left, a press near the floor still buffers');
  assert.equal(bufferTry(5, 0), 2);
  assert.equal(bufferTry(9, 0), 1, 'too early: nothing happens');
});

// ---------- side: roll
t('side: roll is 24 frames, i-frames on ticks 3 to 15, hit at frame 8 does no damage', () => {
  const g = rig(FLOOR); g.ctrl.spawn(60, FY); g.tick();
  g.tick({ roll: true, right: true });
  assert.ok(g.st.rolling);
  const flags = [g.st.iframes];                     // tick 1
  for (let i = 2; i <= 24; i++) { g.tick({ right: true }); flags.push(g.st.iframes); }
  const on = flags.map((f, i) => (f ? i + 1 : 0)).filter(Boolean);
  assert.equal(on[0], 3); assert.equal(on[on.length - 1], 15); assert.equal(on.length, 13);
  g.tick({ right: true });
  assert.ok(!g.st.rolling);
  // hit on tick 8
  const h = rig(FLOOR); h.ctrl.spawn(60, FY); h.tick();
  h.tick({ roll: true, right: true });
  for (let i = 2; i <= 8; i++) h.tick({ right: true });
  assert.equal(h.st.rollT, 8);
  assert.equal(h.ctrl.hurt(20), false); assert.equal(h.st.hp, 100);
  // hit on tick 2 does damage
  const e = rig(FLOOR); e.ctrl.spawn(60, FY); e.tick();
  e.tick({ roll: true, right: true }); e.tick({ right: true });
  assert.equal(e.ctrl.hurt(20), true); assert.equal(e.st.hp, 80);
});
// Was 135. 135 times 1.4 is 189.
t('side: run speed is 189 px/s', () => {
  const g = rig(FLOOR); g.ctrl.spawn(20, FY); g.tick();
  for (let i = 0; i < 30; i++) g.tick({ right: true });
  const x0 = g.st.x;
  for (let i = 0; i < 60; i++) g.tick({ right: true });
  assert.ok(Math.abs(g.st.x - x0 - 189) <= 2, `${g.st.x - x0}`);
});
// New in round 3. Round 2 covered 70 px (3.9 body heights of 18). 98 px is 3.5 body heights of 28.
t('side: roll covers 98 px', () => {
  const g = rig(FLOOR); g.ctrl.spawn(60, FY); g.tick();
  const x0 = g.st.x;
  g.tick({ roll: true, right: true });
  for (let i = 0; i < 24; i++) g.tick();
  assert.ok(!g.st.rolling);
  assert.ok(Math.abs(g.st.x - x0 - 98) <= 2, `${g.st.x - x0}`);
});
// New in round 3. The collider is 28 px tall and tiles are 16 px.
t('side: a 1 tile high gap blocks the hero, a 2 tile gap lets it pass', () => {
  const gap = (tiles) => {
    const rows = FLOOR.map((r) => r);
    // A wall from x = 160 to 239 that leaves `tiles` open rows above the floor.
    for (let ty = 0; ty < 15 - tiles; ty++) rows[ty] = '.'.repeat(10) + '#'.repeat(5) + '.'.repeat(15);
    const g = rig(rows); g.ctrl.spawn(100, FY); g.tick();
    for (let i = 0; i < 120; i++) g.tick({ right: true });
    return g.st;
  };
  const one = gap(1);
  assert.equal(one.x, 160 - 7, `stopped at the wall, x ${one.x}`);
  assert.ok(one.ground);
  const two = gap(2);
  assert.ok(two.x > 240 + 7, `walked through, x ${two.x}`);
  assert.equal(two.y, FY);
  // A roll does not shrink the collider, so it does not pass the 1 tile gap either.
  const rows = FLOOR.map((r) => r);
  for (let ty = 0; ty < 14; ty++) rows[ty] = '.'.repeat(10) + '#'.repeat(5) + '.'.repeat(15);
  const r = rig(rows); r.ctrl.spawn(120, FY); r.tick();
  r.tick({ right: true, roll: true });
  for (let i = 0; i < 30; i++) r.tick({ right: true });
  assert.equal(r.st.x, 160 - 7);
  // The collider is 14 px wide, so it fits a 1 tile wide shaft.
  const shaft = FLOOR.map((row, ty) => (ty < 15 ? '#'.repeat(6) + '.' + '#'.repeat(23) : row));
  const f = rig(shaft); f.ctrl.spawn(104, 100);
  for (let i = 0; i < 90; i++) f.tick();
  assert.equal(f.st.y, FY, 'fell down the 1 tile shaft');
});

// ---------- side: one way and slopes
const OW = (() => { const rows = FLOOR.map((r) => r); rows[13] = '.'.repeat(5) + '='.repeat(10) + '.'.repeat(15); return rows; })();
t('side: jump up through a one way platform and land on it; down+jump drops', () => {
  const g = rig(OW); g.ctrl.spawn(120, FY); g.tick();
  const top = 13 * 16;
  let passed = false;
  for (let i = 0; i < 80; i++) { g.tick({ jump: i < 40 }); if (g.st.y < top - 10) passed = true; }
  assert.ok(passed, 'went above the platform');
  assert.equal(g.st.y, top, 'stands on top');
  assert.ok(g.st.ground);
  for (let i = 0; i < 3; i++) g.tick();
  g.tick({ down: true, jump: true });
  g.tick({ down: true });
  for (let i = 0; i < 40; i++) g.tick();
  assert.equal(g.st.y, FY, 'dropped to the floor');
  assert.ok(g.st.dropT === 0);
});
const SLOPE = (() => {
  const rows = FLOOR.map((r) => r);
  // floor row 15 solid. Slope up in tiles x=4..7 rows 14..11, flat top after.
  const put = (y, x, c) => { rows[y] = rows[y].slice(0, x) + c + rows[y].slice(x + 1); };
  put(14, 4, '/'); put(13, 5, '/'); put(12, 6, '/'); put(11, 7, '/');
  for (let x = 8; x < 12; x++) { put(11, x, '#'); put(12, x, '#'); put(13, x, '#'); put(14, x, '#'); }
  for (let x = 5; x < 8; x++) for (let y = 14 - (x - 4) + 1; y <= 14; y++) put(y, x, '#');
  return rows;
})();
t('side: walk up a 45 degree slope and back down, always grounded, no jitter', () => {
  const g = rig(SLOPE); g.ctrl.spawn(40, FY); g.tick();
  let ys = []; let lost = 0;
  for (let i = 0; i < 160; i++) {
    g.tick({ right: true });
    if (g.st.x < 190) ys.push(g.st.y);
    if (!g.st.ground && g.st.x > 70 && g.st.x < 190) lost++;
  }
  assert.ok(Math.min(...ys) <= FY - 63, `climbed ${FY - Math.min(...ys)}`);
  assert.equal(lost, 0, 'ground lost on the slope');
  // No jitter. The run is 189 px/s, so one tick moves 3 or 4 px along x and the same up a 45 degree slope.
  // The limit was 3 px at 135 px/s. The climb also never goes back down.
  for (let i = 1; i < ys.length; i++) {
    assert.ok(Math.abs(ys[i] - ys[i - 1]) <= 4, `jump at ${i}`);
    assert.ok(ys[i] <= ys[i - 1], `went down at ${i}`);
  }
  // back down from the top of the block
  const h = rig(SLOPE); h.ctrl.spawn(150, 176); h.tick();
  let air = 0;
  for (let i = 0; i < 100; i++) { h.tick({ left: true }); if (!h.st.ground) air++; }
  assert.equal(air, 0, 'ground lost on the way down');
  assert.equal(h.st.y, FY);
});

// ---------- no tunneling
t('no tunneling: a 2 px wall stops a body at any speed', () => {
  const rows = ['.'.repeat(30), '.'.repeat(30), '#'.repeat(30)];
  const w = createTileWorld(room(rows.map((r, i) => (i === 1 ? '.'.repeat(15) + '#' + '.'.repeat(14) : r))));
  for (const speed of [9000, 54000, 180000, 1200000]) {   // px/s, so 150 to 20000 px per tick
    const r = w.sweep({ x: 100, y: 18, w: 12, h: 14, remX: 0, remY: 0 }, speed / 60, 0);
    assert.ok(r.hitX && r.x + 12 <= 240, `speed ${speed}: x ${r.x}`);
  }
  // falling fast onto the floor
  const f = w.sweep({ x: 100, y: 0, w: 12, h: 14, remX: 0, remY: 0 }, 0, 20000);
  assert.ok(f.hitY && f.y + 14 <= 32);
  // controller with huge velocity
  const g = rig(FLOOR); g.ctrl.spawn(100, FY); g.tick();
  g.st.vx = 20000; g.st.vy = 0;
  g.ctrl.state.vx = 20000;
  for (let i = 0; i < 5; i++) g.tick({ right: true, roll: false });
  assert.ok(g.st.x <= 30 * 16 - 7);   // half width is 7 now
});

// ---------- cling
t('side: cling slows the slide and the wall kick jumps away', () => {
  const rows = FLOOR.map((r) => '#' + r.slice(1));
  const g = rig(rows, createSideController, { ctrl: { abilities: { cling: true } } });
  g.ctrl.spawn(16 + 7, FY - 60);   // half width 7
  let maxVy = 0; const ev = [];
  g.ctrl.events.on('wall', () => ev.push('wall'));
  for (let i = 0; i < 20; i++) { g.tick({ left: true }); maxVy = Math.max(maxVy, g.st.vy); }
  assert.equal(g.st.cling, -1); assert.ok(maxVy <= 42.01, `slide ${maxVy}`);   // slide cap 30 times 1.4
  g.tick({ left: true, jump: true });
  assert.deepEqual(ev, ['wall']);
  assert.ok(g.st.vx > 140 && g.st.vy < -140);   // kick 210, jump 259
});

// ---------- determinism
t('side: same input script gives the same state hash', () => {
  const run = () => {
    const g = rig(SLOPE); g.ctrl.spawn(40, FY);
    let h = 0;
    for (let i = 0; i < 600; i++) {
      g.tick({ right: i % 90 < 60, left: i % 90 >= 70, jump: i % 37 < 8, roll: i % 111 === 0, down: i % 50 > 45 });
      h = hashState({ h, s: [g.st.x, g.st.y, g.st.vx, g.st.vy, g.st.ground, g.st.rolling] });
    }
    return h;
  };
  assert.equal(run(), run());
});

// ---------- plan
function planRoom(rows) { return parseRoom({ schema: 'hairline.room/1', id: 'p', view: 'plan', biome: 'B1', size: [rows[0].length, rows.length], tileSize: 8, tiles: rows, legend: LEG, doors: [] }); }
function planRig(rows) {
  const world = createTileWorld(planRoom(rows));
  const ctrl = createPlanController(); const input = createInput(); const held = {};
  const tick = (keys = {}) => {
    for (const a of ['left', 'right', 'up', 'down', 'roll']) { const w = !!keys[a]; if (w !== !!held[a]) { input.setAction(a, w); held[a] = w; } }
    input.poll(); ctrl.step(input, world, 1 / 60);
  };
  return { world, ctrl, st: ctrl.state, tick };
}
const OPEN = (() => { const r = []; for (let y = 0; y < 30; y++) r.push(y === 0 || y === 29 ? '#'.repeat(40) : '#' + '.'.repeat(38) + '#'); return r; })();
// Was 90. 90 times 1.4 is 126.
t('plan: speed is 126 px/s and diagonals are normalized', () => {
  const a = planRig(OPEN); a.ctrl.spawn(100, 200);
  for (let i = 0; i < 10; i++) a.tick({ up: true });
  const y0 = a.st.y; for (let i = 0; i < 60; i++) a.tick({ up: true });
  const straight = y0 - a.st.y;
  const b = planRig(OPEN); b.ctrl.spawn(100, 200);
  for (let i = 0; i < 10; i++) b.tick({ up: true, right: true });
  const x0 = b.st.x, y1 = b.st.y; for (let i = 0; i < 60; i++) b.tick({ up: true, right: true });
  const diag = Math.hypot(b.st.x - x0, b.st.y - y1);
  assert.ok(Math.abs(straight - 126) < 1, `${straight}`);
  assert.ok(Math.abs(diag - straight) < 0.5, `${diag} vs ${straight}`);
  assert.equal(b.st.facing8, 7);
});
t('plan: pushing diagonally into a wall slides along it and does not catch on seams', () => {
  const g = planRig(OPEN); g.ctrl.spawn(100, 100);
  for (let i = 0; i < 200; i++) g.tick({ up: true, right: true });   // reach the right wall
  const x = g.st.x, y = g.st.y;
  for (let i = 0; i < 60; i++) g.tick({ up: true, right: true });
  assert.ok(g.st.x <= 39 * 8 - 8 + 1e-6, 'inside the wall');   // radius 8
  assert.ok(y - g.st.y > 20 || g.st.y <= 8 + 8 + 0.01, 'kept sliding or reached the top wall');
  // run along a long flat wall made of many tiles: speed along the wall stays near 126 times cos 45 (89)
  const h = planRig(OPEN); h.ctrl.spawn(40, 16);
  for (let i = 0; i < 5; i++) h.tick({ up: true, right: true });
  const xs = h.st.x; for (let i = 0; i < 60; i++) h.tick({ up: true, right: true });
  assert.ok(h.st.x - xs > 84, `slide speed ${h.st.x - xs}`);
  assert.ok(Math.abs(h.st.y - 16) < 1e-6);
});
t('plan: round a convex corner without sticking', () => {
  const rows = OPEN.map((r) => r);
  const put = (y, x) => { rows[y] = rows[y].slice(0, x) + '#' + rows[y].slice(x + 1); };
  for (let y = 10; y < 15; y++) for (let x = 20; x < 25; x++) put(y, x);
  const g = planRig(rows); g.ctrl.spawn(20 * 8 - 8 - 2, 200); // left of the block, below it
  // push up and right: slides up along the block's left face, passes the corner
  for (let i = 0; i < 200; i++) g.tick({ up: true, right: true });
  assert.ok(g.st.y < 10 * 8, `got past the block top, y ${g.st.y}`);
});
// Was 48 px. 48 times 1.4 is 67.
t('plan: roll covers 67 px in 18 frames, i-frames on ticks 3 to 14', () => {
  const tbl = planRollTable(); assert.ok(Math.abs(tbl.reduce((a, b) => a + b, 0) - 67) < 1e-9);
  const g = planRig(OPEN); g.ctrl.spawn(100, 100);
  g.tick({ right: true, roll: true });
  const x0 = g.st.x - tbl[0]; const fl = [g.st.iframes];
  for (let i = 2; i <= 18; i++) { g.tick({ right: true }); fl.push(g.st.iframes); }
  assert.ok(Math.abs(g.st.x - x0 - 67) < 0.01, `${g.st.x - x0}`);
  const on = fl.map((f, i) => (f ? i + 1 : 0)).filter(Boolean);
  assert.equal(on[0], 3); assert.equal(on[on.length - 1], 14);
  g.tick({ right: true }); assert.ok(!g.st.rolling);
});
// New in round 3. The circle is 16 px across and plan tiles are 8 px.
t('plan: a 1 tile corridor blocks the hero, 2 and 3 tile corridors let it pass', () => {
  const through = (open) => {
    const rows = OPEN.map((r, y) => (y >= 12 && y < 12 + open ? r : r.slice(0, 20) + '####' + r.slice(24)));
    const g = planRig(rows); g.ctrl.spawn(100, 12 * 8 + open * 4);
    for (let i = 0; i < 120; i++) g.tick({ right: true });
    return g.st.x;
  };
  // The circle rests on the two corners of the 8 px mouth: its centre stops sqrt(64 - 16) = 6.93 px short of the wall face.
  assert.ok(through(1) <= 20 * 8 - Math.sqrt(48) + 0.2, `1 tile: x ${through(1)}`);
  assert.ok(through(2) > 24 * 8 + 8, `2 tiles: x ${through(2)}`);
  assert.ok(through(3) > 24 * 8 + 8, `3 tiles: x ${through(3)}`);
});

// ---------- solid
function solidRig(boxes, yaw = 0) {
  const world = createSolidWorld(boxes); const ctrl = createSolidController(); ctrl.setYaw(yaw);
  const input = createInput(); const held = {};
  const tick = (keys = {}) => {
    for (const a of ['left', 'right', 'up', 'down', 'jump', 'roll']) { const w = !!keys[a]; if (w !== !!held[a]) { input.setAction(a, w); held[a] = w; } }
    input.poll(); ctrl.step(input, world, 1 / 60);
  };
  return { world, ctrl, st: ctrl.state, tick };
}
const FLOOR3 = { x: -400, y: 0, z: -400, w: 800, h: 40, d: 800 };
t('solid: walks on the floor at the run speed and stays on it', () => {
  const g = solidRig([FLOOR3]); g.ctrl.spawn(0, -12, 0);   // half height is 12 now
  for (let i = 0; i < 20; i++) g.tick({ up: true });
  const z0 = g.st.z; for (let i = 0; i < 60; i++) g.tick({ up: true });
  assert.ok(Math.abs(z0 - g.st.z - 126) < 1.5, `${z0 - g.st.z}`);   // was 90
  assert.ok(g.st.ground); assert.ok(Math.abs(g.st.y + 12) < 0.01);
});
t('solid: no tunneling through a thin wall at huge speed', () => {
  const wall = { x: -50, y: -100, z: -60, w: 100, h: 100, d: 2 };
  const world = createSolidWorld([FLOOR3, wall]);
  for (const sp of [100, 5000, 1e6]) {
    const p = [0, -4, 0];
    const r = world.sweepAxis(p, [4, 4, 4], 2, -sp / 120);
    assert.ok(p[2] + r.moved >= -58 + 4 - 1e-6, `speed ${sp}: z ${p[2] + r.moved}`);
  }
});
t('solid: a fin side wall turns the pull and the hero walks up it', () => {
  const fin = { x: -60, y: -300, z: -40, w: 120, h: 300, d: 10, walk: true };   // face at z=-30 looks toward +z
  const g = solidRig([FLOOR3, fin]); g.ctrl.spawn(0, -12, 0);
  const surf = []; g.ctrl.events.on('surface', (e) => surf.push(e.to.join(',')));
  for (let i = 0; i < 60; i++) g.tick({ up: true });
  assert.deepEqual(g.st.n, [0, 0, 1], 'normal is the wall');
  const y1 = g.st.y;
  for (let i = 0; i < 60; i++) g.tick({ up: true });
  assert.ok(g.st.y < y1 - 50, `climbed ${y1 - g.st.y}`);
  assert.ok(g.st.ground, 'still on the wall');
  // walk down: back to the floor
  for (let i = 0; i < 200; i++) g.tick({ down: true });
  assert.deepEqual(g.st.n, [0, -1, 0]);
  assert.ok(surf.length >= 2);
});
t('solid: a wall that is not walkable does not turn the pull', () => {
  const wall = { x: -60, y: -80, z: -40, w: 120, h: 80, d: 10 };
  const g = solidRig([FLOOR3, wall]); g.ctrl.spawn(0, -12, 0);
  for (let i = 0; i < 90; i++) g.tick({ up: true });
  assert.deepEqual(g.st.n, [0, -1, 0]); assert.ok(g.st.ground);
});
// Was 48 px.
t('solid: roll covers 67 px', () => {
  const g = solidRig([FLOOR3]); g.ctrl.spawn(0, -12, 0);
  for (let i = 0; i < 5; i++) g.tick();
  const z0 = g.st.z; g.tick({ up: true, roll: true });
  for (let i = 0; i < 17; i++) g.tick({ up: true });
  assert.ok(Math.abs(z0 - g.st.z - 67) < 1.5, `${z0 - g.st.z}`);
});
// New in round 3. SCALE.md: fin gap 34 nm is 82 px, fin 19 px wide and 101 px tall. The hero is 24 px (10 nm).
t('solid: the 24 px hero walks through the 82 px fin gap, and a 20 px gap stops it', () => {
  const fins = (gap) => [FLOOR3,
    { x: -gap / 2 - 19, y: -101, z: -200, w: 19, h: 101, d: 160 },
    { x: gap / 2, y: -101, z: -200, w: 19, h: 101, d: 160 }];
  const a = solidRig(fins(82)); a.ctrl.spawn(0, -12, 0);
  assert.deepEqual(a.ctrl.half, [12, 12, 12]);
  for (let i = 0; i < 150; i++) a.tick({ up: true });
  assert.ok(a.st.z < -200 - 12, `passed the fins, z ${a.st.z}`);
  // It can also hug one fin: 82 - 24 leaves 58 px to spare.
  const c = solidRig(fins(82)); c.ctrl.spawn(41 - 12, -12, 0);
  for (let i = 0; i < 150; i++) c.tick({ up: true });
  assert.ok(c.st.z < -200 - 12, `passed along the fin face, z ${c.st.z}`);
  const b = solidRig(fins(20)); b.ctrl.spawn(0, -12, 0);
  for (let i = 0; i < 150; i++) b.tick({ up: true });
  assert.ok(Math.abs(b.st.z - (-40 + 12)) < 0.01, `stopped at the fin ends, z ${b.st.z}`);
});
// New in round 3. Rooms written for the old 8 px box spawn at y = -4. That point is inside the floor for the new box.
t('solid: a spawn inside the floor is lifted onto it on the first tick', () => {
  const g = solidRig([FLOOR3]); g.ctrl.spawn(0, -4, 0);
  g.tick();
  assert.ok(Math.abs(g.st.y + 12) < 0.01, `y ${g.st.y}`);
  for (let i = 0; i < 30; i++) g.tick({ up: true });
  assert.ok(g.st.ground); assert.ok(Math.abs(g.st.y + 12) < 0.01);
});

// ---------- particles
t('particles: pool holds 2048, drops the oldest, draws records, deterministic', () => {
  const run = () => {
    const p = createParticles(2048, 5);
    p.emit({ n: 3000, x: 10, y: 10, speed: [10, 80], life: [0.3, 1], size: 2, color: '#ffffff', gravity: 100 });
    assert.equal(p.count, 2048);
    const out = []; const c = p.draw(out);
    assert.equal(c, 2048);
    for (let i = 0; i < 70; i++) p.step(1 / 60);
    return { c: p.count, h: hashState(Array.from(out.slice(0, 20).map((r) => [r.x, r.y]))) };
  };
  const a = run(), b = run(); assert.deepEqual(a, b); assert.ok(a.c < 2048);
});
// Audit E8, phys side. A new seed must restart the particle stream, or a replay after setSeed differs.
t('particles: reseed empties the pool and replays the same stream', () => {
  const p = createParticles(64, 5);
  const shot = () => { p.emit({ n: 40, x: 0, y: 0, speed: [10, 80], life: [0.3, 1], color: 1 }); for (let i = 0; i < 10; i++) p.step(1 / 60); const h = hashState(snap(p)); p.clear(); return h; };
  const first = shot();
  const drift = shot();            // the stream moved on, so the same call gives other particles
  assert.notEqual(first, drift);
  p.reseed(5); assert.equal(p.count, 0);
  assert.equal(shot(), first);
  p.reseed(6); assert.notEqual(shot(), first);
  p.reseed(); assert.equal(shot(), first, 'no argument means the first seed');
});
function snap(p) { const out = []; p.draw(out); return out.map((r) => [r.x, r.y]); }
t('particles: 2048 live cost well under 1 ms per step', () => {
  const p = createParticles(2048, 1);
  const out = [];
  p.emit({ n: 2048, x: 0, y: 0, speed: [1, 50], life: 100, size: 1, color: 3 });
  for (let i = 0; i < 50; i++) { p.step(1 / 60); p.draw(out); }       // warm up
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < 200; i++) { p.step(1 / 60); p.draw(out); }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 200;
  console.log('   step+draw ms', ms.toFixed(3));
  assert.ok(ms < 1, `${ms} ms`);
});
t('particles: collide stops on tiles, shrink hides at the end', () => {
  const w = createTileWorld(room(['..', '##']));
  const p = createParticles(16, 1);
  p.emit({ n: 1, x: 8, y: 20, vy: 100, life: 5, size: 2, color: 1, collide: true });
  for (let i = 0; i < 60; i++) p.step(1 / 60, w);
  const out = []; p.draw(out);
  assert.ok(out[0].y < 32 + 0.01);
  const q = createParticles(4, 1); q.emit({ x: 0, y: 0, life: 1, size: 3, color: 1, shrink: true });
  q.step(0.99); assert.equal(q.draw([]), 0);
});

// ---------- fx
t('verlet: chain keeps its length, trails the root, stays out of tiles', () => {
  const c = createVerletChain({ n: 10, stick: 3 }); c.reset(100, 50, 0, 1);
  for (let i = 0; i < 120; i++) { c.setRoot(100 + Math.min(i, 60) * 2, 50); c.step(1 / 60); }
  for (let i = 0; i < 9; i++) {
    const d = Math.hypot(c.x[i + 1] - c.x[i], c.y[i + 1] - c.y[i]);
    assert.ok(Math.abs(d - 3) < 0.5, `stick ${i}: ${d}`);
  }
  const w = createTileWorld(room(['....', '....', '####']));
  const d = createVerletChain({ n: 10, stick: 3, gravity: 2000 }); d.reset(16, 20, 1, 0);
  for (let i = 0; i < 120; i++) { d.setRoot(16, 20); d.step(1 / 60, w); }
  for (let i = 0; i < 10; i++) assert.ok(d.y[i] <= 32.01, `point ${i} in tile: ${d.y[i]}`);
  const rope = createVerletChain({ n: 8, stick: 4, pinEnd: true }); rope.reset(0, 0, 1, 0); rope.setRoot(0, 0); rope.setEnd(20, 0);
  for (let i = 0; i < 200; i++) rope.step(1 / 60);
  assert.ok(Math.abs(rope.x[7] - 20) < 1e-6 && rope.y[4] > 3, 'rope pinned at both ends and sags');
});
t('spring settles; hit stop counts frames; shake is whole px and off when off', () => {
  const s = createSpring({ k: 200, zeta: 0.6 });
  for (let i = 0; i < 120; i++) s.step(10);
  assert.ok(Math.abs(s.x - 10) < 0.01);
  // Audit E7: phys passes on the anim hit stop and trauma. tick() is now step(), offset() is now the shake getter.
  const h = createHitStop(); h.trigger('heavy');
  let f = 0; while (h.step()) f++; assert.equal(f, 6);
  h.trigger('kill'); h.trigger('light'); f = 0; while (h.step()) f++; assert.equal(f, 8);
  assert.throws(() => h.trigger('nope'), /unknown kind/);
  const tr = createTrauma(); tr.add('kill');
  const o = tr.shake; assert.ok(Number.isInteger(o.x) && Number.isInteger(o.y));
  assert.ok(Math.abs(o.x) <= 6);
  tr.enabled = false; assert.deepEqual(tr.shake, { x: 0, y: 0 });
  assert.deepEqual(HITSTOP, { tiny: 1, light: 3, heavy: 6, kill: 8 });
  assert.deepEqual(TRAUMA, { light: 0.3, heavy: 0.5, kill: 0.6 });   // one hit adds at most 0.6 (CHEATSHEET.md)
});
t('E7: phys and anim give the same hit stop and trauma functions', () => {
  assert.equal(createHitStop, animFx.createHitStop);
  assert.equal(createTrauma, animFx.createTrauma);
});

t('round 6: resolveCircle fills an out object; the old call still returns a new one', () => {
  const w = createTileWorld(planRoom(['##########', '#........#', '#...##...#', '#........#', '##########']));
  const out = { x: 0, y: 0, nx: 0, ny: 0 };
  let seed = 7;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 4294967296; };
  let pushed = 0;
  for (let i = 0; i < 400; i++) {
    const x = rnd() * 160, y = rnd() * 80, r = 4 + rnd() * 6;
    const a = resolveCircle(w, x, y, r);
    const b = resolveCircle(w, x, y, r, out);
    assert.equal(b, out, 'the out object is returned');
    assert.deepEqual({ x: b.x, y: b.y, nx: b.nx, ny: b.ny }, a);
    assert.notEqual(a, out);
    if (a.x !== x || a.y !== y) pushed++;
  }
  assert.ok(pushed > 50, `the cases push the circle (${pushed})`);
  // The controller uses the pooled form: same path as a hand step with the old call.
  const c = createPlanController({});
  c.spawn(40, 24);
  const input = createInput();
  input.setAction('right', true); input.setAction('down', true);
  for (let i = 0; i < 60; i++) { input.poll(); c.step(input, w, 1 / 60); }
  const free = resolveCircle(w, c.state.x, c.state.y, 8);
  assert.ok(Math.abs(free.x - c.state.x) < 1e-6 && Math.abs(free.y - c.state.y) < 1e-6, 'the controller ends clear of the walls');
});

console.log(`${n} tests passed`);
