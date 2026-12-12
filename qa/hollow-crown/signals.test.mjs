// Signals (R5 P5D, M-PINGS): the ping bus (game/bots/signals.js) and how bots answer it, in headless
// 3v3 Normal matches. Done-when checks of ROADMAP P5D:
// - allied bots within 40 tiles move toward a gather ping in at least 70% of trials;
// - allied bots near a danger ping move away from it (at least 70% of trials);
// - bots send danger pings.
// A trial: at a match time, a team-0 bot hero that is alive gets a ping from the team (no sender, as the
// player's ping is), at a walkable spot 15 to 35 tiles away in a straight walk (gather) or 4 to 7 tiles away (danger). After
// 3 s, a gather trial passes when the bot is at least 4 tiles nearer, a danger trial when it is at least
// 3 tiles farther. Trials run every 20 s from 1:30 to 7:50 in each seed, one bot at a time.
// Run: node qa/hollow-crown/signals.test.mjs [seeds] (default 3)
import assert from 'node:assert/strict';
import fs from 'node:fs';

const R = '../../public/hollow-crown/';
const { createHeadlessMatch } = await import(R + 'game/bots/headless.js');
const { losXZ } = await import(R + 'engine/nav/smooth.js');
const { disjointPicks } = await import(R + 'game/bots/picks.js');
const S = await import(R + 'game/bots/signals.js');
const { createRng } = await import(R + 'engine/core/index.js');
const LEVEL = JSON.parse(fs.readFileSync(new URL(R + 'game/content/map/ardenmere.json', import.meta.url), 'utf8'));
const SEEDS = +(process.argv[2] || 3);

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

function match(seed) {
  const pickRng = createRng(seed * 7 + 3).stream('picks');
  const picks = disjointPicks({ size: 3, rng: () => pickRng.float() });
  return createHeadlessMatch({ level: JSON.parse(JSON.stringify(LEVEL)), seed, difficulty: 'normal', size: 3, picks });
}
const len = (dx, dz) => Math.hypot(dx, dz);

test('bus: ping records, the event, spam limit, expiry, bad input', () => {
  const ev = [];
  const ctx = { tick: 0, events: { emit: (t, d) => ev.push([t, d]) } };
  const sig = S.signalsOf(ctx);
  assert.equal(S.signalsOf(ctx), sig, 'one bus a context');
  const p = sig.ping(0, 'gather', 10, 20, 5);
  assert.ok(p && p.type === 'gather' && p.team === 0 && p.x === 10 && p.z === 20 && p.from === 5);
  assert.equal(ev.length, 1); assert.equal(ev[0][0], 'ping');
  assert.equal(sig.ping(0, 'danger', 1, 1, 5), null, 'a second ping in the same second is refused');
  ctx.tick = 31;
  assert.ok(sig.ping(0, 'danger', 1, 1, 5));
  ctx.tick = 62;
  assert.ok(sig.ping(0, 'omw', 1, 1, 5));
  ctx.tick = 93;
  assert.equal(sig.ping(0, 'gather', 1, 1, 5), null, `at most ${S.PING_BURST} in ${S.PING_WINDOW} s`);
  assert.ok(sig.ping(1, 'gather', 1, 1, 9), 'another sender is not limited');
  assert.equal(sig.ping(0, 'wave', 1, 1, 7), null); assert.equal(sig.ping(2, 'gather', 1, 1, 7), null); assert.equal(sig.ping(0, 'gather', NaN, 1, 7), null);
  assert.equal(sig.active(0).length, 3);
  assert.equal(sig.active(1).length, 1, 'teams apart');
  ctx.tick = 31 + S.PING_LIFE * 30 + 1;
  assert.deepEqual(sig.active(0).map((x) => x.type), ['omw'], 'pings end after PING_LIFE s');
});

// One trial kind over the seeds. -> { ok, n, detail }
function trials(kind) {
  let ok = 0, n = 0, skipped = 0;
  const notes = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const m = match(seed);
    const { ctx } = m, w = ctx.world, f = w.f, g = ctx.nav;
    const sig = S.signalsOf(ctx);
    const rng = createRng(seed * 131).stream('trials');
    const mine = m.bots[0].bots;
    let k = 0;
    const open = (x, z) => x > 2 && z > 2 && x < 126 && z < 126 && (!g || g.walkable(Math.floor(x / g.navCell), Math.floor(z / g.navCell), 1));
    for (let t = 90; t <= 470 && m.winner() < 0; t += 20) {
      while (m.time() < t && m.winner() < 0) m.step();
      if (m.winner() >= 0) break;
      const b = mine[k++ % mine.length], i = w.idx(b.id);
      if (f.dead[i]) { skipped++; continue; }
      const x0 = f.x[i], z0 = f.z[i];
      // a walkable spot at the trial's distance
      let spot = null;
      for (let tries = 0; tries < 200 && !spot; tries++) {
        const a = rng.float() * Math.PI * 2, d = kind === 'gather' ? 15 + rng.float() * 20 : 4 + rng.float() * 3;
        const x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d;
        // a gather spot in a straight walk (no river or cliff between), so 3 s of walking shows as distance
        if (open(x, z) && (kind !== 'gather' || !g || losXZ(g, x0, z0, x, z, 0.5))) spot = [x, z];
      }
      if (!spot) { skipped++; continue; }
      const p = sig.ping(0, kind, spot[0], spot[1], -1, { force: true });
      assert.ok(p);
      const d0 = len(x0 - spot[0], z0 - spot[1]);
      m.step(90);
      if (f.dead[i]) { skipped++; continue; }
      const d1 = len(f.x[i] - spot[0], f.z[i] - spot[1]);
      n++;
      const good = kind === 'gather' ? d1 <= d0 - 4 : d1 >= d0 + 3;
      if (good) ok++;
      else if (notes.length < 12) notes.push(`seed ${seed} ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} ${b.heroId} ${d0.toFixed(1)} -> ${d1.toFixed(1)} (${b.action}, task ${b.task ? b.task.kind + (b.task.go ? ' go' : '') : '-'}, signal ${b.signal ? b.signal.type : '-'})`);
      // the ping ends before the next trial (6 s life, 20 s apart): no carry-over
    }
  }
  return { ok, n, skipped, notes };
}

test('gather: allied bots within 40 tiles move toward a gather ping in at least 70% of trials', () => {
  const r = trials('gather');
  console.log(`  gather: ${r.ok} of ${r.n} trials moved at least 4 tiles nearer in 3 s (${(r.ok / r.n * 100).toFixed(0)}%), ${r.skipped} skipped (dead)${r.notes.length ? '; misses: ' + r.notes.join('; ') : ''}`);
  assert.ok(r.n >= 20, 'enough trials');
  assert.ok(r.ok >= r.n * 0.7, `${r.ok} of ${r.n}`);
});

test('danger: allied bots near a danger ping move away from it in at least 70% of trials', () => {
  const r = trials('danger');
  console.log(`  danger: ${r.ok} of ${r.n} trials moved at least 3 tiles farther in 3 s (${(r.ok / r.n * 100).toFixed(0)}%), ${r.skipped} skipped${r.notes.length ? '; misses: ' + r.notes.join('; ') : ''}`);
  assert.ok(r.n >= 20, 'enough trials');
  assert.ok(r.ok >= r.n * 0.7, `${r.ok} of ${r.n}`);
});

test('bots send danger pings, and answer a player gather ping with on my way', () => {
  let danger = 0, omw = 0, matches = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const m = match(seed);
    const sig = S.signalsOf(m.ctx);
    let sent = 0;
    m.ctx.events.on('ping', (p) => { if (p.bot && p.type === 'danger') sent++; if (p.bot && p.type === 'omw') omw++; });
    // one player-style gather ping at 2:00 near team 0's first bot
    while (m.time() < 120) m.step();
    const b = m.bots[0].bots[0], i = m.ctx.world.idx(b.id), f = m.ctx.world.f;
    sig.ping(0, 'gather', f.x[i] + 10, f.z[i], -1, { force: true });
    while (m.winner() < 0 && m.time() < 600) m.step();
    danger += sent; matches++;
  }
  console.log(`  bot danger pings ${danger} in ${matches} matches (${(danger / matches).toFixed(1)} a match); on-my-way answers ${omw}`);
  assert.ok(danger >= matches, 'at least one bot danger ping a match on average');
  assert.ok(omw >= 1, 'a bot says it is on its way');
});

for (const [name, fn] of tests) {
  try { await fn(); passed++; console.log('ok - ' + name); } catch (e) { console.log('FAIL - ' + name + '\n   ' + (e && e.message)); }
}
console.log(`${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
