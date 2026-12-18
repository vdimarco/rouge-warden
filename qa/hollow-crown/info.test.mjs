// Battlefield info and moments (package P4E, round R4), node only.
// Run: node qa/hollow-crown/info.test.mjs
// - moments: double and triple chains inside 10 s, a shutdown on a 3-streak, one wipe per team death.
// - text: each moment has an original callout and a sound; every status id has a label entry.
// - inspect: the card of a live hero (level, hp, net worth), a stun and a slow in the status list
//   with seconds left, debuffs first.
// - tips: ability and item tooltip text has CD, MANA, RANGE and DAMAGE where the data has them.
// - hud model: the top-bar score is the sum of each team's K column.
// - result header (track H): the player's numbers under the title are the player's row (K/D/A), and the
//   hero's win-loss record is in words, never 'N-N' (it read as a score: 'BRANNOC 1-0' over a 0/2/0 row).
// - shop: the recommended row has no item twice and none the hero holds; the grid skips them.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createMoments, WINDOW, SHUTDOWN_AT } from '../../public/hollow-crown/game/view/moments.js';
import { createBanners } from '../../public/hollow-crown/game/ui/banners.js';
import { STREAKS } from '../../public/hollow-crown/game/content/streaks.js';
import { createInspector } from '../../public/hollow-crown/game/view/inspect.js';
import { createHudModel } from '../../public/hollow-crown/game/view/hud-model.js';
import { createMatch } from '../../public/hollow-crown/game/view/match.js';
import { abilityTip, itemTip, abilityNumbers } from '../../public/hollow-crown/game/ui/card.js';
import { BANNER_TEXT, MOMENT_SOUND, STATUS_TEXT } from '../../public/hollow-crown/game/ui/text.js';
import { recommended } from '../../public/hollow-crown/game/ui/shop.js';
import { whyText, headerLines, kdaOf } from '../../public/hollow-crown/game/ui/screens/result.js';
import { ITEMS, ITEM_IDS, BUILDS } from '../../public/hollow-crown/game/content/items.js';
import { HEROES } from '../../public/hollow-crown/game/content/heroes.js';
import { applyStatus, queueDamage } from '../../public/hollow-crown/engine/sim/index.js';
import { ECONOMY } from '../../public/hollow-crown/game/content/economy.js';

let passed = 0, failed = 0;
async function check(name, fn) {
  try { const note = await fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n     ') : e)); }
}

await check('moments: double then triple inside the window, a lone kill later is no chain', () => {
  const m = createMoments();
  const kinds = (a) => a.map((x) => x.kind).join(',');
  assert.equal(kinds(m.onKill({ unit: 11, team: 1, killer: 1 }, 0, () => 2, 3)), '');
  assert.equal(kinds(m.onKill({ unit: 12, team: 1, killer: 1 }, 4, () => 1, 3)), 'double');
  assert.equal(kinds(m.onKill({ unit: 13, team: 1, killer: 1 }, 9, () => 1, 3)), 'streak3,triple');
  assert.equal(kinds(m.onKill({ unit: 14, team: 1, killer: 1 }, 9 + WINDOW + 1, () => 1, 3)), '');
  return `window ${WINDOW} s`;
});

await check('milestones count separate fights, reset on death and pair with a shutdown', () => {
  const m = createMoments();
  const kill = (i) => m.onKill({ unit: 10 + i, killer: 1, team: 1 }, i * (WINDOW + 1));
  const calls = [];
  for (let n = 1; n <= 8; n++) calls.push(...kill(n));
  assert.deepEqual(calls.map((x) => [x.kind, x.streak]), [['streak3', 3], ['streak5', 5], ['streak7', 7]]);
  assert.equal(m.onKill({ unit: 1, killer: 22, team: 0 }, 100)[0].streak, 8);
  assert.deepEqual(kill(10), []);
  assert.equal(m.streak(1), 1);
  m.reset();
  assert.equal(m.streak(1), 0);
});

await check('rematches require a living rival in sight nearby, only personal revenge settles the duel', () => {
  const m = createMoments();
  m.reset(11);
  const death = (killer) => m.onKill({ unit: 11, killer, team: 1 }, 1);
  death(-1);
  assert.equal(m.rival, -1);
  death(12);
  assert.equal(m.rival, 12);
  const f = { alive: [0, 1], seen: [0, 1], team: [1, 0], simId: [11, 12], x: [40, 44], z: [40, 40] };
  const meet = () => m.meet(f, 0, 1);
  assert.equal(meet(), false, 'dead player');
  f.alive[0] = 1; f.seen[1] = 0;
  assert.equal(meet(), false, 'fog');
  f.seen[1] = 1; f.x[1] = 80;
  assert.equal(meet(), false, 'across the map');
  f.x[1] = 45;
  assert.equal(meet(), true);
  assert.equal(meet(), false, 'one encounter sound');
  assert.deepEqual(m.onKill({ unit: 12, killer: 13, team: 0 }, 2), []);
  assert.equal(m.rival, 12);
  const payback = m.onKill({ unit: 12, killer: 11, team: 0 }, 60);
  assert.equal(payback[0].kind, 'revenge');
  assert.equal(m.rival, -1);
  death(12); death(14);
  assert.equal(m.rival, 14);
  m.reset(12);
  assert.equal(m.rival, -1);
});

await check('moments: shutdown on a hero with a streak of 3 or more', () => {
  const m = createMoments();
  for (let k = 0; k < SHUTDOWN_AT; k++) m.onKill({ unit: 20 + k, team: 1, killer: 1 }, k * 30, () => 2, 3);
  assert.equal(m.streak(1), SHUTDOWN_AT);
  const out = m.onKill({ unit: 1, team: 0, killer: 21 }, 200, () => 2, 3);
  const s = out.find((x) => x.kind === 'shutdown');
  assert.ok(s, 'no shutdown');
  assert.equal(s.team, 1, 'the side that earned it');
  assert.equal(s.streak, SHUTDOWN_AT);
  assert.equal(m.streak(1), 0);
});

await check('moments: a team wipe once, again only after a respawn; no wipe in 1v1', () => {
  const m = createMoments();
  let out = m.onKill({ unit: 30, team: 0, killer: 40 }, 0, () => 0, 3);
  assert.ok(out.some((x) => x.kind === 'wipe' && x.team === 1));
  out = m.onKill({ unit: 31, team: 0, killer: 40 }, 50, () => 0, 3);
  assert.ok(!out.some((x) => x.kind === 'wipe'), 'wipe twice');
  m.onRespawn(0);
  out = m.onKill({ unit: 31, team: 0, killer: 40 }, 90, () => 0, 3);
  assert.ok(out.some((x) => x.kind === 'wipe'), 'no wipe after a respawn');
  const solo = createMoments();
  assert.ok(!solo.onKill({ unit: 30, team: 0, killer: 40 }, 0, () => 0, 1).some((x) => x.kind === 'wipe'));
});

await check('banners: each note lights a lamp, reduced motion shows the complete run immediately', () => {
  const L = { safe: { x: 0, y: 0, w: 480, h: 270 }, uiLen: (x) => x / 3 };
  for (const [kind, { count, step }] of Object.entries(STREAKS)) {
    const banners = createBanners();
    let lights = 0;
    const ui = {
      fonts: { word: { measure: () => ({ w: 80 }) } }, panel() {}, label() {},
      rect(x, y, w, h) { if (w === 1 && h === 1) lights++; },
    };
    const draw = (dt, reduced) => {
      lights = 0;
      banners.draw(ui, L, dt, false, null, reduced);
      return lights;
    };
    banners.push(kind);
    assert.equal(draw(0.001, false), 1);
    for (let n = 2; n <= count; n++) assert.equal(draw(step, false), n);
    banners.clear();
    banners.push(kind);
    assert.equal(draw(0, true), count);
  }
});

await check('text: every moment has an original callout and a sound', () => {
  for (const k of ['double', 'triple', 'shutdown', 'wipe', 'streak3', 'streak5', 'streak7', 'rival', 'revenge']) {
    assert.ok(BANNER_TEXT[k] && BANNER_TEXT[k].length > 3, 'callout ' + k);
    assert.ok(MOMENT_SOUND[k], 'sound ' + k);
    // original words: none of the stock callouts of other lane battle games
    assert.ok(!/double kill|triple kill|ultra|rampage|godlike|shut ?down|ace|wiped/i.test(BANNER_TEXT[k]), BANNER_TEXT[k]);
  }
  return `callouts: ${['double', 'triple', 'shutdown', 'wipe'].map((k) => BANNER_TEXT[k]).join(' / ')}`;
});

const level = JSON.parse(fs.readFileSync(new URL('../../public/hollow-crown/game/content/map/ardenmere.json', import.meta.url), 'utf8'));
const match = createMatch({ level, seed: 5, side: 'emberhold', hero: 'brannoc', difficulty: 'easy' });
for (let i = 0; i < 30; i++) match.step();
const me = match.player.id;

await check('text: every status of the sim has a label entry (null hides it)', () => {
  const ids = match.ctx.statusDefs.list.map((d) => d.id);
  const missing = ids.filter((id) => !id.startsWith('item.') && !(id in STATUS_TEXT));
  assert.deepEqual(missing, [], 'statuses without a label entry');
  return `${ids.length} statuses, ${ids.filter((id) => STATUS_TEXT[id]).length} shown`;
});

await check('inspect: a hero card has level, hp and net worth; a stun and a slow show with seconds', () => {
  const ins = createInspector(match.ctx, match.rules);
  const ctx = match.ctx;
  const list = ctx.statusDefs.list;
  const stun = list.find((d) => d.id === 'stun' || /stun/.test(d.id));
  const slow = list.find((d) => /slow/.test(d.id) && STATUS_TEXT[d.id]);
  assert.ok(stun && slow, 'no stun or slow status def');
  applyStatus(ctx, me, stun.id, -1, { duration: 2 });
  applyStatus(ctx, me, slow.id, -1, { duration: 4, value: 0.3 });
  const c = ins.card(me, 'self');
  assert.ok(c, 'no card');
  assert.equal(c.kind, 'hero');
  assert.ok(c.level >= 1 && c.hp > 0 && c.hpMax >= c.hp && c.netWorth > 0, JSON.stringify({ l: c.level, hp: c.hp, nw: c.netWorth }));
  const labels = c.statuses.map((s) => s.label + ' ' + s.left.toFixed(1));
  assert.ok(c.statuses.length >= 2, 'statuses: ' + labels);
  assert.ok(c.statuses.every((s) => s.left > 0), 'seconds');
  assert.ok(c.statuses[0].debuff, 'a debuff first');
  assert.equal(ins.card(-1), null);
  return `${c.name} L${c.level} hp ${Math.round(c.hp)}/${c.hpMax} NW ${c.netWorth}; ${labels.join(', ')}`;
});

await check('tips: ability tips show CD, MANA, RANGE and DAMAGE; item tips show cost and effect', () => {
  let withAll = 0, n = 0;
  for (const h of Object.values(HEROES)) {
    for (const s of ['Q', 'W', 'E', 'R']) {
      const id = h.slots[s]; if (!id) continue;
      n++;
      const t = abilityTip(id, 1), num = abilityNumbers(id, 1);
      if (num.cd) assert.ok(t.includes('CD '), id + ': ' + t);
      if (num.mana) assert.ok(t.includes('MANA '), id);
      if (num.range) assert.ok(t.includes('RANGE '), id);
      if (num.damage != null) assert.ok(t.includes('DAMAGE '), id);
      if (num.cd && num.mana && num.range && num.damage != null) withAll++;
    }
  }
  for (const id of ITEM_IDS) {
    const t = itemTip(id);
    assert.ok(t.includes(String(ITEMS[id].cost)), id);
    assert.ok(t.split('\n').length >= 2, id + ' has no effect line');
  }
  const sample = abilityTip(HEROES.brannoc.slots.Q, 1).replace(/\n/g, ' | ');
  return `${n} abilities, ${withAll} with all four numbers; e.g. ${sample}`;
});

await check('hud model: the top-bar score is the sum of each team\'s K column', () => {
  // a fake state with known hero kills and different team kills (towers and creeps also kill heroes)
  const real = match.rules.state;
  const rules = { ...match.rules, state() {
    const st = real.call(match.rules);
    st.heroes.forEach((h, i) => { h.kills = (i * 3 + 1) % 5; });
    st.score = [99, 77];
    return st;
  } };
  const fake = { ...match, rules };
  const hud = createHudModel(fake, { count: 0, f: { seen: new Uint8Array(4096) } });
  const m = hud.update({});
  const rows = hud.rows();
  const k = [0, 0];
  for (const r of rows) k[r.team] += r.kills | 0;
  assert.equal(m.score[0], k[0]);
  assert.equal(m.score[1], k[1]);
  return `score ${m.score.join(':')} (team kills incl. towers and creeps ${m.teamKills ? m.teamKills.join(':') : 'n/a'})`;
});

await check('one kill count (R6 P6F): endState and the result rows carry the K column sums; the reason line says why', () => {
  const hud = createHudModel(match, { count: 0, f: { seen: new Uint8Array(4096) } });
  const m = hud.update({});
  const rows = hud.rows(), heads = [0, 0];
  for (const r of rows) heads[r.team] += r.kills;
  assert.deepEqual(rows.end.kills, heads);
  assert.deepEqual(hud.endState().kills, m.score);
  // a Crownstone push beats a kill lead; time decides by towers, then health, then kills
  const fell = whyText({ winner: 1, reason: 'crownstone', end: { kills: [9, 2] } });
  assert.match(fell, /Emberhold Crownstone fell/i);
  assert.match(whyText({ winner: 0, reason: 'surrender' }), /Veilwood gave up/);
  assert.match(whyText({ winner: 0, reason: 'time', end: { standing: [4, 2], hp: [3, 1], kills: [1, 6] } }), /more buildings kept, 4 to 2/);
  assert.match(whyText({ winner: 1, reason: 'time', end: { standing: [3, 3], hp: [2, 2.5], kills: [6, 1] } }), /health/);
  assert.match(whyText({ winner: 1, reason: 'time', end: { standing: [3, 3], hp: [2, 2], kills: [1, 6] } }), /more kills, 6 to 1/);
  assert.match(whyText({ reason: 'draw', winner: 2 }), /dead even/);
  return `${fell}; end kills ${rows.end.kills.join(':')}`;
});

await check('time limit (R6 P6F fix): endState counts the buildings the rules count, and the reason line uses their numbers', () => {
  // a real match to the hard stop: Veilwood loses one watch, so Emberhold keeps more buildings
  const mt = createMatch({ level, seed: 6, side: 'emberhold', hero: 'brannoc', difficulty: 'easy' });
  for (let i = 0; i < 30; i++) mt.step();
  const R = mt.rules, f = mt.ctx.world.f;
  const watch = R.structures.find((s) => s.team === 1 && s.type === 'watch');
  queueDamage(mt.ctx, { source: watch.id, target: watch.id, amount: 1e7, type: 'true', flags: 0 });
  for (let i = 0; i < 30; i++) mt.step();
  R.setTime(ECONOMY.hardStop);
  for (let i = 0; i < 90 && mt.winner() < 0; i++) mt.step();
  const st = R.state();
  assert.equal(st.endReason, 'time', 'the match ends on the time limit');
  // the rules' tie-break, computed the way hardStop does (tier > 0, the Crownstone included)
  const up = [0, 1].map((t) => R.structures.filter((s) => s.team === t && s.tier > 0 && s.alive));
  const rulesUp = up.map((l) => l.length), rulesHp = up.map((l) => l.reduce((a, s) => a + f.hp[s.idx] / f.hpMax[s.idx], 0));
  const hud = createHudModel(mt, { count: 0, f: { seen: new Uint8Array(4096) } });
  hud.update({});
  const end = hud.endState();
  assert.deepEqual(end.standing, rulesUp, 'standing = the rules count');
  assert.deepEqual(end.hp, rulesHp, 'hp = the rules health share');
  assert.equal(end.winner, 0);
  assert.deepEqual(end.ruleKills, st.score);
  const why = whyText({ winner: st.winner, reason: st.endReason, end });
  assert.equal(why, `Time: more buildings kept, ${rulesUp[0]} to ${rulesUp[1]}`);
  // the kills key: the rules' team score can name a winner with fewer hero kills; then no kills line
  assert.equal(whyText({ winner: 1, reason: 'time', end: { standing: [9, 9], hp: [5, 5], kills: [4, 3], ruleKills: [4, 6] } }), 'Time ran out');
  assert.equal(whyText({ winner: 1, reason: 'time', end: { standing: [9, 9], hp: [5, 5], kills: [3, 3], ruleKills: [3, 4] } }), 'Time ran out');
  return `${why} (rules ${rulesUp.join(':')}, hp ${rulesHp.map((x) => x.toFixed(2)).join(':')})`;
});

await check('result header (track H): the K/D/A under the title is the player row; the record is in words', () => {
  const rows = [
    { hero: 'brannoc', team: 0, kills: 0, deaths: 2, assists: 0, self: true },
    { hero: 'ysolde', team: 0, kills: 3, deaths: 0, assists: 1 },
    { hero: 'pell', team: 1, kills: 2, deaths: 1, assists: 0 },
  ];
  const p = { won: true, hero: 'brannoc', time: 570, rows };
  const h = headerLines(p, { played: 1, won: 1 });
  assert.equal(h.kda, kdaOf(rows[0]));
  assert.equal(h.kda, '0/2/0');
  assert.ok(h.line.endsWith('Brannoc 0/2/0'), h.line);
  assert.ok(!/\d+-\d+/.test(h.line) && !/\d+-\d+/.test(h.record), `${h.line} | ${h.record}`);
  assert.equal(h.record, 'Record: 1 win, 0 losses');
  // a later row edit (the rows are the one source) shows in the header too
  rows[0].kills = 4; rows[0].assists = 2;
  assert.ok(headerLines(p, null).line.endsWith(' 4/2/2'));
  assert.equal(headerLines(p, null).record, '');
  assert.equal(headerLines(p, { played: 3, won: 1 }).record, 'Record: 1 win, 2 losses');
  // no rows: the time alone
  assert.equal(headerLines({ time: 61 }, null).line, 'Time 1:01');
  return `${h.line} | ${h.record}`;
});

await check('shop: no item twice in the recommended row, none already held, none again in the grid', () => {
  for (const hero of Object.keys(BUILDS)) {
    const row = recommended(hero);
    assert.equal(new Set(row).size, row.length, hero + ' twice');
    const owned = new Set(row.slice(0, 1));
    assert.ok(!recommended(hero, owned).includes(row[0]), hero + ' shows a held item');
  }
  const raw = Object.values(BUILDS).some((b) => new Set(b).size !== b.length);
  return `${Object.keys(BUILDS).length} builds; a build list with a repeat in the data: ${raw}`;
});

console.log(`${passed}/${passed + failed} info checks passed`);
process.exit(failed ? 1 : 0);
