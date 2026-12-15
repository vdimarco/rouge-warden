// The Gauntlet, with no browser: round after round on one roof (js/jobs.js), the brute (js/combat.js), and the bot that plays it
// (qa/vr/gauntlet-bot.mjs). Run from the repo root: node qa/vr/gauntlet.test.mjs
import assert from "node:assert/strict";
import { generate, ARENA } from "../../public/vr/js/city.js";
import { createCombat, FIGHT } from "../../public/vr/js/combat.js";
import { createJobs, JOB, gauntletRound, gauntletPay } from "../../public/vr/js/jobs.js";
import { playGauntlet } from "./gauntlet-bot.mjs";
import { matrix, checkFight } from "./gauntlet-loop.mjs";
import { readFileSync } from "node:fs";

const city = generate();
let fails = 0;
const test = (name, fn) => { try { fn(); console.log("PASS: " + name); } catch (e) { fails++; console.log("FAIL " + name + "\n  " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join("\n  ") : e)); } };
const DT = 1 / 30;
const hero = (x, y, z, o = {}) => ({ x, y, z, yaw: 0, onGround: true, safe: false, hidden: false, vx: 0, vy: 0, vz: 0, busy: false, ...o });

test("the rounds grow: more goons, a brute from round 3, a faster gang, shorter wind-ups", () => {
  const R = [1, 2, 3, 4, 6, 9, 30].map(gauntletRound);
  assert.deepEqual(R.map((r) => r.goons), [3, 4, 5, 6, 8, 8, 8]);
  assert.deepEqual(R.map((r) => r.brutes), [0, 0, 1, 1, 2, 2, 2]);
  for (let i = 1; i < R.length; i++) { assert.ok(R[i].pace >= R[i - 1].pace); assert.ok(R[i].windup <= R[i - 1].windup); }
  assert.ok(R[6].pace <= JOB.gauntlet.paceMost && R[6].windup >= JOB.gauntlet.windupMin);
  assert.equal(gauntletPay(0), 0); assert.equal(gauntletPay(3), JOB.gauntlet.reward * 6);
});
test("the arena is one flat roof near the start, the same every time, and its marker is always offered", () => {
  const C = createCombat(city), J = createJobs({ city, combat: C });
  const a = J.arena(), b = createJobs({ city, combat: createCombat(city) }).arena();
  assert.ok(a && a.y >= ARENA.lo && a.y <= ARENA.hi, JSON.stringify(a));
  assert.equal(a.bid, b.bid);
  J.update(DT, 0, hero(city.start.x, city.start.y, city.start.z));
  const o = J.offers.find((q) => q.type === "gauntlet");
  assert.ok(o && o.x === a.x && o.z === a.z);
});
test("a brute: six points, punches do not stop him, a kick staggers him, a rope cannot yank him, his blow takes two hearts", () => {
  const C = createCombat(city), h = hero(-150, 0, 2, { safe: true });
  const g = C.spawn(-151.4, 0, 2, "t", { brute: true });
  assert.equal(g.hp, FIGHT.brute.hp); assert.ok(g.height > 1.3);
  const near = () => { h.x = g.x + 1.3; h.z = g.z; };
  const a = C.attack(h);
  assert.equal(a.kind, "punch"); assert.notEqual(g.state, "stagger"); assert.ok(g.flash > 0);
  const wait = (sec) => { for (let i = 0; i < sec / 0.05; i++) C.update(0.05, h); };
  wait(0.3); near(); C.attack(h); wait(0.3); near(); const k = C.attack(h);
  assert.equal(k.kind, "kick"); assert.equal(g.state, "stagger");
  wait(1);
  assert.equal(C.pull(g.id, h), "pull"); assert.notEqual(g.state, "pulled");
  const C2 = createCombat(city), h2 = hero(-150, 0, 2);
  C2.spawn(-152, 0, 2, "t", { brute: true }).aggro = true;
  const seen = [];
  for (let i = 0; i < 5 / DT && C2.hp === FIGHT.hp; i++) { C2.update(DT, h2); for (const e of C2.events) seen.push(e); C2.events.length = 0; }
  assert.equal(C2.hp, FIGHT.hp - FIGHT.brute.dmg, JSON.stringify(seen.map((e) => e.type)));
  assert.ok(seen.find((e) => e.type === "hurt").heavy);
});
test("the charge plays the baked clip: pose 16, its phase 0 to 1 over the wind-up and 1 to 2 over the lunge; the clip fits the figure", () => {
  const C = createCombat(city), h = hero(-150, 0, 2);
  const g = C.spawn(-156, 0, 2, "t", { brute: true }); g.aggro = true; g.cool = 0;
  const seen = [];
  for (let i = 0; i < 2 / DT && seen.length < 200; i++) { C.update(DT, h); if (g.charge) seen.push([g.state, g.pose, g.poseT]); }
  const wind = seen.filter((s) => s[0] === "windup"), lunge = seen.filter((s) => s[0] === "swing");
  assert.ok(wind.length > 10 && lunge.length > 5, JSON.stringify(seen.slice(0, 3)));
  assert.ok(wind.every((s) => s[1] === 16) && lunge.every((s) => s[1] === 16), "pose 16 all the way");
  for (const part of [wind, lunge]) for (let i = 1; i < part.length; i++) assert.ok(part[i][2] >= part[i - 1][2], "the phase only goes forward");
  assert.ok(wind[0][2] < 0.1 && wind.at(-1)[2] <= 1 && lunge[0][2] >= 1 && lunge.at(-1)[2] <= 2);
  const clip = JSON.parse(readFileSync(new URL("../../public/vr/anim/brute-charge.json", import.meta.url)));
  assert.equal(clip.channels.length, 10);
  assert.ok(clip.frames.length >= 2 && clip.frames.length <= 24 && clip.frames.every((r) => r.length === 10 && r.every(Number.isFinite)));
  assert.ok(clip.wind > 0 && clip.length > clip.wind && Math.abs((clip.frames.length - 1) / clip.hz - clip.length) < 1 / clip.hz);
  assert.ok(clip.frames.at(-1)[9] > 4, "the clip runs forward (travel " + clip.frames.at(-1)[9] + " m)");
});
test("the brute's charge: a dodge as he lunges is perfect and he misses; a dodge early in his wind-up is over when he arrives", () => {
  const run = (when) => {
    const C = createCombat(city), h = hero(-150, 0, 2);
    const g = C.spawn(-156, 0, 2, "t", { brute: true }); g.aggro = true; g.cool = 0;
    let d = null;
    for (let i = 0; i < 3 / DT && C.hp === FIGHT.hp; i++) {
      C.update(DT, h);
      if (!d && ((when === "late" && g.state === "swing") || (when === "early" && g.state === "windup"))) d = C.dodge(h);
    }
    return { d, hp: C.hp };
  };
  const late = run("late"), early = run("early");
  assert.ok(late.d && late.d.perfect && late.hp === FIGHT.hp, JSON.stringify(late));
  assert.ok(early.d && !early.d.perfect && early.hp === FIGHT.hp - FIGHT.brute.dmg, JSON.stringify(early));
});
test("a group in flight cannot clear a wave or leak survivors into the next", () => {
  const C = createCombat(city), J = createJobs({ city, combat: C });
  const a = J.arena(), h = hero(a.x, a.y, a.z, { safe: true });
  J.start("gauntlet", null, h);
  for (let t = 0; t <= JOB.gauntlet.first; t += DT) J.update(DT, t, h);
  const crew = C.group("job");
  assert.equal(crew.length, 3);
  for (const g of crew) { g.x = h.x + 3; g.z = h.z; }
  assert.equal(C.pull(crew[0].id, h), "pull");
  assert.ok(crew.every(g => g.state === "pulled"));
  J.update(DT, DT, h);
  assert.equal(J.active.data.cleared, 0, "no early credit for airborne enemies");
  for (let t = 0; t <= FIGHT.pull.time; t += DT) C.update(DT, h);
  J.update(DT, 1, h);
  assert.ok(crew.every(g => C.alive(g) && g.hp === 1));
  assert.equal(J.active.data.cleared, 0, "the group survived");
  C.pull(crew[0].id, h);
  for (let t = 0; t <= FIGHT.pull.time; t += DT) C.update(DT, h);
  J.update(DT, 2, h);
  assert.equal(J.active.data.cleared, 1, "landing damage cleared the wave");
  assert.equal(J.events.filter(e => e.type === "roundClear").length, 1);
});
test("the Gauntlet loops: a round cleared brings a rest, a heart or two, and the next round", () => {
  const C = createCombat(city), J = createJobs({ city, combat: C });
  const a = J.arena(), h = hero(a.x, a.y, a.z, { safe: true });
  J.start("gauntlet", null, h);
  const ev = [];
  const tick = (n) => { for (let i = 0; i < n; i++) { C.update(DT, h); J.update(DT, i * DT, h); ev.push(...J.events); J.events.length = 0; C.events.length = 0; } };
  tick(Math.ceil(JOB.gauntlet.first / DT) + 2);
  assert.equal(J.info().active.data.round, 1, "round");
  const crew = C.group("job").filter(C.alive);
  assert.equal(crew.length, gauntletRound(1).goons, "crew");
  for (const g of crew) assert.ok(Math.abs(g.y - a.y) < 0.6, "on the roof: " + g.y + " vs " + a.y);
  C.hp = 2; C.quiet = 0;
  for (const g of crew) { g.hp = 0; g.state = "down"; g.t = 0.1; }
  tick(2);
  assert.ok(ev.some((e) => e.type === "roundClear" && e.n === 1));
  assert.equal(C.hp, 2 + JOB.gauntlet.heal, "hp");
  tick(Math.ceil(JOB.gauntlet.rest / DT) + 2);
  assert.equal(J.info().active.data.round, 2, "round 2");
  assert.ok(ev.some((e) => e.type === "round" && e.n === 2));
});
test("a knock-out ends the Gauntlet: it pays for the rounds cleared, and none cleared is a loss", () => {
  const C = createCombat(city), J = createJobs({ city, combat: C }), a = J.arena(), h = hero(a.x, a.y, a.z, { safe: true });
  J.start("gauntlet", null, h);
  J.active.data.cleared = 3; J.active.data.round = 4;
  J.knockedOut();
  const e = J.events.find((q) => q.type === "done");
  assert.ok(e && e.rounds === 3 && e.reward === gauntletPay(3), JSON.stringify(J.events));
  J.events.length = 0;
  J.start("gauntlet", null, h);
  J.knockedOut();
  assert.ok(J.events.some((q) => q.type === "failed" && q.why === "knockout"));
});
test("the final hit only knocks the hero out once", () => {
  const C = createCombat(city);
  const h = hero(-150, 0, 2);
  C.hp = 1; C.quiet = 0;
  for (const x of [-1,1]) {
    const g = C.spawn(h.x+x, h.y, h.z, "job");
    g.state = "swing"; g.t = .01;
  }
  C.update(DT, h);
  assert.equal(C.hp, 0);
  assert.equal(C.stats.hurt, 1);
  assert.equal(C.events.filter(e => e.type === "knockout").length, 1);
});
test("check every seeded fight and reject invalid credit even in a winning run", () => {
  const rows = matrix(city);
  assert.equal(rows.length, 48);
  assert.deepEqual(rows.filter(r => r.issues.length), []);
  const r = playGauntlet({city,seed:2,react:.30,seconds:240});
  assert.equal(r.stats.knockouts, 1);
  assert.deepEqual(checkFight(r), []);
  r.end.reward++;
  assert.ok(checkFight(r).includes("knockout or payout"));
  r.stats.kos = 0;
  assert.ok(checkFight(r).includes("credited an unfinished wave"));
});
test("a seed replays enemy cooldowns as well as bot decisions", () => {
  const fight = seed => playGauntlet({ city, seconds: 120, seed });
  const first = fight(1);
  assert.notDeepEqual(fight(2), first);
  assert.deepEqual(fight(1), first);
});
test("the bot clears rounds with the whole move set, and the brute makes it dodge", () => {
  const r = playGauntlet({ city, seconds: 150, seed: 3 });
  assert.ok(r.cleared >= 4, JSON.stringify(r));
  assert.ok(r.stats.kicks > 0 && r.stats.dodges > 0 && r.stats.zips > 0, JSON.stringify(r.stats));
  assert.ok(r.brutes > 0, "met a brute");
  console.log("  bot: " + JSON.stringify({ cleared: r.cleared, hurt: r.stats.hurt, dodges: r.stats.dodges, perfect: r.stats.perfect, zips: r.stats.zips, finishers: r.stats.finishers, bestCombo: r.bestCombo, roundTimes: r.roundTimes.map((t) => +t.toFixed(1)) }));
});

if (fails) { console.log("FAIL: gauntlet (" + fails + " failed)"); process.exitCode = 1; }
else console.log("PASS: gauntlet");
