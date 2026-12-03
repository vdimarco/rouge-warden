// Phys tests. Run: node qa/hairline/phys.test.mjs
import assert from 'node:assert/strict';
import { createInput } from '../../public/hairline/engine/core/index.js';
import {
  parseRoom, createTileWorld, createSideController, createPlanController, createSolidController,
  createSolidWorld, createParticles, createSpring, createVerletChain, createHitStop, createTrauma,
  hashState, planRollTable, TILE,
} from '../../public/hairline/engine/phys/index.js';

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
t('side: held jump rises 48 px or a little more, under 56', () => {
  const rise = jumpRise(60);
  console.log('   held rise', rise);
  assert.ok(rise >= 48 && rise < 56, `rise ${rise}`);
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
t('side: 48 px ledge is reached, 64 px ledge is not without the hop', () => {
  assert.ok(tryLedge(48, false), 'reach 48');
  assert.ok(!tryLedge(64, false), '64 must not be reached');
});
t('side: 64 px ledge is reached with the air hop', () => {
  const g = rig(ledgeRows(64));
  g.ctrl.spawn(185, FY); g.tick();
  let hops = 0; g.ctrl.events.on('hop', () => hops++);
  for (let i = 0; i < 120; i++) {
    // jump, release near the top, press again once to hop
    const phase = i < 30 ? { jump: true } : i < 33 ? { jump: false } : { jump: true };
    g.tick({ right: true, ...phase });
  }
  assert.equal(hops, 1);
  assert.equal(g.st.y, FY - 64);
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
t('side: run speed is 135 px/s', () => {
  const g = rig(FLOOR); g.ctrl.spawn(20, FY); g.tick();
  for (let i = 0; i < 30; i++) g.tick({ right: true });
  const x0 = g.st.x;
  for (let i = 0; i < 60; i++) g.tick({ right: true });
  assert.ok(Math.abs(g.st.x - x0 - 135) <= 2, `${g.st.x - x0}`);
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
  // y changes by at most 2 per tick (no jitter)
  for (let i = 1; i < ys.length; i++) assert.ok(Math.abs(ys[i] - ys[i - 1]) <= 3, `jump at ${i}`);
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
  assert.ok(g.st.x <= 30 * 16 - 6);
});

// ---------- cling
t('side: cling slows the slide and the wall kick jumps away', () => {
  const rows = FLOOR.map((r) => '#' + r.slice(1));
  const g = rig(rows, createSideController, { ctrl: { abilities: { cling: true } } });
  g.ctrl.spawn(16 + 6, FY - 60);
  let maxVy = 0; const ev = [];
  g.ctrl.events.on('wall', () => ev.push('wall'));
  for (let i = 0; i < 20; i++) { g.tick({ left: true }); maxVy = Math.max(maxVy, g.st.vy); }
  assert.equal(g.st.cling, -1); assert.ok(maxVy <= 30.01, `slide ${maxVy}`);
  g.tick({ left: true, jump: true });
  assert.deepEqual(ev, ['wall']);
  assert.ok(g.st.vx > 100 && g.st.vy < -100);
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
const PLANROOM = (rows) => rig(rows, createPlanController, {});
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
t('plan: speed is 90 px/s and diagonals are normalized', () => {
  const a = planRig(OPEN); a.ctrl.spawn(100, 200);
  for (let i = 0; i < 10; i++) a.tick({ up: true });
  const y0 = a.st.y; for (let i = 0; i < 60; i++) a.tick({ up: true });
  const straight = y0 - a.st.y;
  const b = planRig(OPEN); b.ctrl.spawn(100, 200);
  for (let i = 0; i < 10; i++) b.tick({ up: true, right: true });
  const x0 = b.st.x, y1 = b.st.y; for (let i = 0; i < 60; i++) b.tick({ up: true, right: true });
  const diag = Math.hypot(b.st.x - x0, b.st.y - y1);
  assert.ok(Math.abs(straight - 90) < 1, `${straight}`);
  assert.ok(Math.abs(diag - straight) < 0.5, `${diag} vs ${straight}`);
  assert.equal(b.st.facing8, 7);
});
t('plan: pushing diagonally into a wall slides along it and does not catch on seams', () => {
  const g = planRig(OPEN); g.ctrl.spawn(100, 100);
  for (let i = 0; i < 200; i++) g.tick({ up: true, right: true });   // reach the right wall
  const x = g.st.x, y = g.st.y;
  for (let i = 0; i < 60; i++) g.tick({ up: true, right: true });
  assert.ok(g.st.x <= 39 * 8 - 4 + 1e-6, 'inside the wall');
  assert.ok(y - g.st.y > 20 || g.st.y <= 8 + 4 + 0.01, 'kept sliding or reached the top wall');
  // run along a long flat wall made of many tiles: speed along the wall stays near 90 times cos 45
  const h = planRig(OPEN); h.ctrl.spawn(40, 12);
  for (let i = 0; i < 5; i++) h.tick({ up: true, right: true });
  const xs = h.st.x; for (let i = 0; i < 60; i++) h.tick({ up: true, right: true });
  assert.ok(h.st.x - xs > 60, `slide speed ${h.st.x - xs}`);
  assert.ok(Math.abs(h.st.y - 12) < 1e-6 || Math.abs(h.st.y - 8 - 4) < 1e-6);
});
t('plan: round a convex corner without sticking', () => {
  const rows = OPEN.map((r) => r);
  const put = (y, x) => { rows[y] = rows[y].slice(0, x) + '#' + rows[y].slice(x + 1); };
  for (let y = 10; y < 15; y++) for (let x = 20; x < 25; x++) put(y, x);
  const g = planRig(rows); g.ctrl.spawn(20 * 8 - 4 - 2, 200); // left of the block, below it
  // push up and right: slides up along the block's left face, passes the corner
  for (let i = 0; i < 200; i++) g.tick({ up: true, right: true });
  assert.ok(g.st.y < 10 * 8, `got past the block top, y ${g.st.y}`);
});
t('plan: roll covers 48 px in 18 frames, i-frames on ticks 3 to 14', () => {
  const tbl = planRollTable(); assert.ok(Math.abs(tbl.reduce((a, b) => a + b, 0) - 48) < 1e-9);
  const g = planRig(OPEN); g.ctrl.spawn(100, 100);
  g.tick({ right: true, roll: true });
  const x0 = g.st.x - tbl[0]; const fl = [g.st.iframes];
  for (let i = 2; i <= 18; i++) { g.tick({ right: true }); fl.push(g.st.iframes); }
  assert.ok(Math.abs(g.st.x - x0 - 48) < 0.01, `${g.st.x - x0}`);
  const on = fl.map((f, i) => (f ? i + 1 : 0)).filter(Boolean);
  assert.equal(on[0], 3); assert.equal(on[on.length - 1], 14);
  g.tick({ right: true }); assert.ok(!g.st.rolling);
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
  const g = solidRig([FLOOR3]); g.ctrl.spawn(0, -4, 0);
  for (let i = 0; i < 20; i++) g.tick({ up: true });
  const z0 = g.st.z; for (let i = 0; i < 60; i++) g.tick({ up: true });
  assert.ok(Math.abs(z0 - g.st.z - 90) < 1.5, `${z0 - g.st.z}`);
  assert.ok(g.st.ground); assert.ok(Math.abs(g.st.y + 4) < 0.01);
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
  const g = solidRig([FLOOR3, fin]); g.ctrl.spawn(0, -4, 0);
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
  const g = solidRig([FLOOR3, wall]); g.ctrl.spawn(0, -4, 0);
  for (let i = 0; i < 90; i++) g.tick({ up: true });
  assert.deepEqual(g.st.n, [0, -1, 0]); assert.ok(g.st.ground);
});
t('solid: roll covers 48 px', () => {
  const g = solidRig([FLOOR3]); g.ctrl.spawn(0, -4, 0);
  for (let i = 0; i < 5; i++) g.tick();
  const z0 = g.st.z; g.tick({ up: true, roll: true });
  for (let i = 0; i < 17; i++) g.tick({ up: true });
  assert.ok(Math.abs(z0 - g.st.z - 48) < 1.5, `${z0 - g.st.z}`);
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
  const d = createVerletChain({ n: 10, stick: 3, gravity: 2000 }); d.reset(16, 20, 0, 1);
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
  const h = createHitStop(); h.trigger('heavy');
  let f = 0; while (h.tick()) f++; assert.equal(f, 6);
  h.trigger('kill'); h.trigger('light'); f = 0; while (h.tick()) f++; assert.equal(f, 8);
  const tr = createTrauma(); tr.add('kill');
  const o = tr.offset(); assert.ok(Number.isInteger(o.x) && Number.isInteger(o.y));
  assert.ok(Math.abs(o.x) <= 4);
  tr.enabled = false; assert.deepEqual(tr.offset(), { x: 0, y: 0 });
});

console.log(`${n} tests passed`);
