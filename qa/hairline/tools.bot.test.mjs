// Tools: bot policy, runner and perf HUD. Run: node qa/hairline/tools.bot.test.mjs
import assert from 'node:assert/strict';
import { createPolicy } from '../../games/hairline/tools/bot/policy.js';
import { runBot, playSeed, summarize, formatReport } from '../../games/hairline/tools/bot/run.js';
import { createPerfHud } from '../../games/hairline/tools/hud/perf-hud.js';

let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log('ok', name); };

const side = (hero, entities = [], extra = {}) => ({ view: 'side', room: 'b1_r01', tick: 0, hero: { x: 0, y: 0, vx: 0, vy: 0, hp: 5, ground: true, rolling: false, ...hero }, entities, ...extra });

await t('policy walks toward a pickup and attacks a close enemy', () => {
  const p = createPolicy();
  let a = p.act(side({ x: 10 }, [{ type: 'pickup', x: 100, y: 0 }]));
  assert.equal(a.right, true); assert.ok(!a.left);
  a = p.act(side({ x: 10 }, [{ type: 'enemy', x: 25, y: 0, hp: 3 }]));
  assert.equal(a.attack, true); assert.equal(a.right, true);
});

await t('policy rolls away at low hp, and ignores dead enemies', () => {
  const p = createPolicy();
  const a = p.act(side({ x: 50, hp: 1 }, [{ type: 'enemy', x: 70, y: 0, hp: 3 }]));
  assert.equal(a.roll, true); assert.equal(a.left, true);
  const b = createPolicy().act(side({ x: 50 }, [{ type: 'enemy', x: 55, y: 0, hp: 0 }]));
  assert.ok(!b.attack);
});

await t('policy unsticks: flips direction after the hero stops', () => {
  const p = createPolicy({ stuckCalls: 3 });
  const s = side({ x: 40 }, [], {});
  const first = p.act(s);
  assert.equal(first.right, true);
  let last;
  for (let i = 0; i < 8; i++) last = p.act(s);
  assert.ok(last.left || last.jump, JSON.stringify(last));
});

await t('policy in plan view moves in 8 directions toward the goal', () => {
  const p = createPolicy();
  const a = p.act({ view: 'plan', room: 'b2_r01', hero: { x: 50, y: 50, hp: 5 }, entities: [], goal: { x: 20, y: 90 } });
  assert.equal(a.left, true); assert.equal(a.down, true);
});

// Toy sim with the __hl shape. A hero on a line walks right. Seeds >= 15 put a hazard that kills at x=80. Reaching x=200 enters the boss room.
function toy() {
  let seed = 1, tick = 0, x = 0, hp = 3, room = 'b1_r01';
  const sim = {
    setSeed(s) { seed = s; tick = 0; x = 0; hp = 3; room = 'b1_r01'; },
    step(c, inp) {
      for (let i = 0; i < c; i++) {
        tick++;
        if (inp.right) x += 1.5; if (inp.left) x -= 1.5;
        if (seed >= 15 && x > 80) hp = 0;
        room = x >= 200 ? 'b1_boss' : x >= 100 ? 'b1_r02' : 'b1_r01';
      }
    },
    state() { return { view: 'side', room, tick, seed, hero: { x, y: 0, vx: 0, vy: 0, hp, ground: true }, entities: [{ type: 'pickup', x: 400, y: 0 }] }; },
  };
  return sim;
}

await t('runBot plays 20 seeds and reports boss, deaths, time and coverage', async () => {
  const rep = await runBot({ hl: toy(), seeds: 20, maxTicks: 3000, chunk: 6, totalRooms: 3 });
  assert.equal(rep.seeds, 20);
  assert.equal(rep.reachedBoss, 14);
  assert.equal(rep.died, 6);
  assert.equal(rep.timeouts, 0);
  assert.deepEqual(Object.keys(rep.deathsByRoom), ['b1_r01']);
  assert.ok(rep.meanSecondsByBiome.B1 > 0);
  assert.equal(rep.coverage.roomsSeen, 3);
  assert.equal(rep.coverage.fraction, 1);
  const text = formatReport(rep);
  assert.match(text, /reached the boss: 14 of 20/);
  assert.match(text, /deaths by room: b1_r01 x6/);
});

await t('a stuck run times out', async () => {
  const sim = toy(); const step = sim.step; sim.step = (c) => step(c, {});
  const r = await playSeed(sim, 1, { maxTicks: 120 });
  assert.equal(r.outcome, 'timeout');
  assert.ok(r.ticks >= 120);
});

await t('summarize handles no runs', () => {
  const rep = summarize([]);
  assert.equal(rep.seeds, 0); assert.equal(rep.reachedBoss, 0);
});

await t('perf hud: averages frame time, lists passes, draw calls, lights, particles', () => {
  const renderer = { stats: () => ({ drawCalls: 12, shapes: 340, passMs: { gbuffer: 0.4, light: 1.2, bloom: 0, post: 0.3, blit: 0.1 }, quality: 'high' }) };
  const hud = createPerfHud({ renderer, getCounts: () => ({ lights: 7, particles: 123 }), parent: null });
  for (let i = 0; i < 30; i++) hud.frame(i % 2 ? 16 : 18);
  const s = hud.stats();
  assert.ok(Math.abs(s.frameMs - 17) < 1e-6);
  assert.equal(s.maxMs, 18);
  const text = hud.lines().join('\n');
  assert.match(text, /frame 17\.0 ms/);
  assert.match(text, /light 1\.2/);
  assert.match(text, /draw calls 12/);
  assert.match(text, /lights 7  particles 123/);
  hud.draw(); // no DOM: must not throw
});

await t('perf hud: the hud action toggles it and a missing pass table shows n/a', () => {
  let pressed = false;
  const core = { input: { pressed: (a) => a === 'hud' && pressed } };
  const hud = createPerfHud({ renderer: { stats: () => ({}) }, core, parent: null });
  assert.equal(hud.visible, false);
  pressed = true; hud.frame(16); pressed = false;
  assert.equal(hud.visible, true);
  assert.match(hud.lines()[1], /n\/a/);
  hud.toggle(); assert.equal(hud.visible, false);
});

console.log(`${n} passed`);
