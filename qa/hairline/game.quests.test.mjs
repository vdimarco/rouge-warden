// Round 12 (user: "add more story line so that in level 1 I can gain some abilities and items and get more powerful
// by completing some quests like a metroidvania, or castlevania"). The quests, the relics, the levels and the shaft.
// Run: node qa/hairline/game.quests.test.mjs
import assert from 'node:assert/strict';
import { createGame, HERO, DAMAGE, QUEST } from '../../public/hairline/engine/game/index.js';
import { ROOMS } from '../../public/hairline/engine/content/index.js';
import { emptySave, cleanSave } from '../../public/hairline/engine/ui/save.js';
import { hudLayout } from '../../public/hairline/engine/ui/hud.js';
import { textWidth } from '../../public/hairline/engine/ui/draw.js';
import { FOES } from '../../public/hairline/engine/views/game.js';
import { DOORS } from '../../public/hairline/engine/views/common.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const P = () => QUEST.emptyProgress();

t('the Tender gives the quests in order; each relic comes when its goal is met', () => {
  const p = P();
  assert.equal(QUEST.trackLine(p, {}), 'TALK TO THE TENDER');
  assert.ok(QUEST.tenderNews(p, {}));
  let r = QUEST.talk(p, { swept: false });
  assert.deepEqual(r.started, ['sweep']); assert.deepEqual(r.relics, []);
  assert.ok(r.lines.length >= 2);
  assert.equal(QUEST.trackLine(p, { strays: 3 }), 'CLEAR STRAYS: 3 LEFT');
  assert.ok(!QUEST.tenderNews(p, { swept: false }));
  r = QUEST.talk(p, { swept: false });
  assert.deepEqual(r.relics, [], 'no relic while the strays are there');
  assert.ok(QUEST.tenderNews(p, { swept: true }), 'the mark shows when the goal is met');
  assert.equal(QUEST.trackLine(p, { swept: true }), 'RETURN TO THE TENDER');
  r = QUEST.talk(p, { swept: true });
  assert.deepEqual(r.relics, ['gecko_pads']); assert.deepEqual(r.started, ['capacitor']);
  assert.equal(p.quests.sweep, 'done');
  assert.equal(QUEST.trackLine(p, {}), 'FIND THE CAPACITOR');
  assert.deepEqual(QUEST.talk(p, {}).relics, []);
  assert.ok(QUEST.take(p, 'capacitor')); assert.ok(!QUEST.take(p, 'capacitor'), 'once');
  assert.equal(QUEST.trackLine(p, {}), 'BRING IT TO THE TENDER');
  r = QUEST.talk(p, {});
  assert.deepEqual(r.relics, ['arc_lens']); assert.equal(p.quests.cluster, 'active');
  assert.equal(QUEST.trackLine(p, {}), 'BREAK THE CLUSTER');
  assert.equal(QUEST.guardianDown(p), 'core_plating');
  assert.equal(QUEST.guardianDown(p), '', 'once');
  assert.equal(QUEST.trackLine(p, {}), '');
  assert.equal(QUEST.currentQuest(p), null);
  assert.ok(QUEST.talk(p, {}).lines.length >= 1, 'the Tender still speaks');
});

t('a hero who cleared the strays before the first talk gets the pads in that talk', () => {
  const p = P();
  const r = QUEST.talk(p, { swept: true });
  assert.deepEqual(r.relics, ['gecko_pads']);
  assert.ok(!r.lines.some((l) => l.includes('CLEAR THE STRAYS')), 'no task to clear what is clear');
});

t('levels: XP by foe kind, the level table, and the stats of each level and relic', () => {
  assert.equal(QUEST.xpOf({ simple: true }), QUEST.XP.stray);
  assert.equal(QUEST.xpOf({}), QUEST.XP.foe);
  assert.equal(QUEST.xpOf({ guardian: {} }), QUEST.XP.guardian);
  assert.equal(QUEST.levelOf(0), 1); assert.equal(QUEST.levelOf(19), 1); assert.equal(QUEST.levelOf(20), 2);
  assert.equal(QUEST.levelOf(1e5), QUEST.LEVELS.length);
  assert.equal(QUEST.levelPart(35), 0.5); assert.equal(QUEST.levelPart(1e5), 1);
  // The five strays of the first room are one level.
  const strays = FOES.side_a.enemies.length * QUEST.XP.stray;
  assert.equal(QUEST.levelOf(strays), 2);
  const p = P();
  let s = QUEST.heroStats(p);
  assert.deepEqual([s.level, s.hpMax, s.cling], [1, HERO.hp, false]);
  assert.equal(s.shot, DAMAGE.hero_shot, 'no change: the same row');
  p.xp = 50; s = QUEST.heroStats(p);
  assert.equal(s.hpMax, HERO.hp + 2 * QUEST.LEVEL_UP.hp); assert.equal(s.shot.amount, DAMAGE.hero_shot.amount + 2);
  p.relics.arc_lens = true; p.relics.core_plating = true; p.relics.gecko_pads = true; s = QUEST.heroStats(p);
  assert.equal(s.shot.amount, DAMAGE.hero_shot.amount * 2 + 2);
  assert.equal(s.hpMax, HERO.hp + 20 + 25); assert.ok(s.cling);
  assert.equal(DAMAGE.hero_shot.amount, 5, 'the base row is not changed');
});

t('a kill adds to run.xp; createGame takes the Integrity, the bolt and the cling', () => {
  const shot = Object.freeze({ ...DAMAGE.hero_shot, amount: 11 });
  const g = createGame({ seed: 3, view: 'side', hp: 135, shotDef: shot, abilities: { cling: true }, enemies: [{ type: 'seu_strike', x: 250, y: 240 }], spawn: { x: 200, y: 256 } });
  for (let i = 0; i < 31; i++) { g.step({}); g.hero.ctrl.state.hp = 135; }
  assert.equal(g.run.hpMax, 135); assert.equal(g.hero.hpMax, 135); assert.equal(g.hero.ctrl.state.hp, 135);
  assert.ok(g.hero.ctrl.abilities.cling);
  assert.equal(g.run.xp, 0);
  const e = g.entities.find((x) => x.kind === 'enemy');
  e.hp = 1;
  g.step({ shoot: true, right: true });
  const bolt = g.entities.find((x) => x.alive && x.kind === 'projectile' && x.owner === g.hero);
  assert.equal(bolt && bolt.def, shot, 'the bolt uses the hero shotDef');
  for (let i = 0; i < 60 && g.run.kills === 0; i++) { g.step({}); g.hero.ctrl.state.hp = 135; }
  assert.equal(g.run.kills, 1);
  assert.equal(g.run.xp, QUEST.XP.foe, 'the foe gave its XP');
  g.hero.setHpMax(145, true);
  assert.equal(g.run.hpMax, 145); assert.equal(g.hero.hp, 145);
  g.hero.setHpMax(120);
  assert.equal(g.hero.hp, 120, 'health is cut to a lower most');
});

t('the default game is as before: no cling, the base bolt, 100 Integrity', () => {
  const g = createGame({ seed: 1, view: 'side' });
  assert.ok(!g.hero.ctrl.abilities.cling);
  assert.equal(g.hero.shotDef, DAMAGE.hero_shot);
  assert.equal(g.run.hpMax, HERO.hp);
});

// The shaft of the Test Keys. A climb that kicks from wall to wall, and a search that does not have the cling.
function shaftGame(cling, x = 592, y = 224) {
  const g = createGame({ seed: 5, view: 'side', room: ROOMS.side_b, enemies: [], spawn: { x, y }, abilities: { cling } });
  for (let i = 0; i < 5; i++) g.step({});
  return g;
}
const onLedge = (st) => st.ground && st.y <= QUEST.ITEMS.capacitor.y;

t('the capacitor lies on the ledge at the top of the shaft, in the Test Keys', () => {
  const it = QUEST.ITEMS.capacitor, R = ROOMS.side_b;
  assert.equal(it.room, 'side_b');
  const tx = Math.floor(it.x / 16), ty = it.y / 16;
  assert.equal(R.tiles[ty][tx], '=', 'a one-way tile under the item');
  for (let row = 3; row <= 9; row++) assert.equal(R.tiles[row][35], '#', 'the shaft wall, row ' + row);
  assert.equal(R.tiles[2][35], '.', 'no way over the wall: row 2 is free, and 16 px is less than the hero');
  assert.equal(R.tiles[10][35], '.', 'the way in is from below');
  assert.ok(DOORS.side_b.some((d) => d.to === 'demo_side'), 'the hatch to the guardian stays');
});

t('with the Gecko Pads, a wall-to-wall climb reaches the ledge', () => {
  const g = shaftGame(true), st = g.hero.ctrl.state;
  let dir = 1, held = 0, got = false;
  for (let i = 0; i < 600 && !got; i++) {
    const inp = { [dir > 0 ? 'right' : 'left']: true };
    if (i < 2) inp.jump = true;
    else if (st.cling) { inp.jump = true; dir = -dir; held = 14; } else if (held > 0) { inp.jump = true; held--; }
    g.step(inp);
    got = onLedge(st);
  }
  assert.ok(got);
});

t('without the pads no jump, hop or run reaches the ledge (1500 random tries from the deck and the near platform)', () => {
  let seed = 7, best = 999;
  const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  for (let k = 0; k < 1500; k++) {
    const g = k % 2 ? shaftGame(false, 520, 160) : shaftGame(false, [540, 570, 592, 600][k % 4], 224), st = g.hero.ctrl.state;
    let cur = {};
    for (let i = 0; i < 200; i++) {
      if (i % 5 === 0) cur = { left: rnd() < 0.35, right: rnd() < 0.5, jump: rnd() < 0.6, down: rnd() < 0.05 };
      g.step(cur);
      if (st.x >= 576 && st.x <= 608) best = Math.min(best, st.y);
      assert.ok(!onLedge(st), `try ${k} reached the ledge at tick ${i}`);
    }
  }
  assert.ok(best > QUEST.ITEMS.capacitor.y + 20, 'best height in the shaft ' + best);
});

t('the save keeps the progress through a load and drops what is broken', () => {
  assert.deepEqual(emptySave().progress, QUEST.emptyProgress());
  const raw = { progress: { quests: { sweep: 'done', bad: 'maybe', capacitor: 'active' }, relics: { gecko_pads: true, x: 1 }, items: { capacitor: true }, xp: 42.7 } };
  const s = cleanSave(raw);
  assert.deepEqual(s.progress, { quests: { sweep: 'done', capacitor: 'active' }, relics: { gecko_pads: true }, items: { capacitor: true }, xp: 42 });
  assert.deepEqual(cleanSave({ progress: 'nope' }).progress, QUEST.emptyProgress());
  assert.deepEqual(cleanSave({ progress: { xp: -5 } }).progress.xp, 0);
});

t('every tracker line fits beside the flasks: full size at HUD scale 1, 1 px text at scale 2', () => {
  const p = P(), lines = new Set([QUEST.trackLine(p, {})]);
  const worlds = [{ strays: 5 }, { swept: true }, {}];
  QUEST.talk(p, { swept: false }); for (const w of worlds) lines.add(QUEST.trackLine(p, w));
  QUEST.talk(p, { swept: true }); lines.add(QUEST.trackLine(p, {}));
  QUEST.take(p, 'capacitor'); lines.add(QUEST.trackLine(p, {}));
  QUEST.talk(p, {}); lines.add(QUEST.trackLine(p, {}));
  for (const quest of lines) {
    const st = { cells: 99, scrap: 999, quest };
    const L1 = hudLayout(1, st), L2 = hudLayout(2, st);
    assert.ok(textWidth(quest, 1) + 30 <= L1.quest.w, `scale 1: ${quest}`);
    assert.ok(textWidth(quest, 1) + 54 <= L2.quest.w, `scale 2: ${quest}`);
    assert.ok(L2.quest.x + L2.quest.w <= L2.scrap.x, 'clear of the scrap box');
  }
});
console.log(`game.quests: ${n} tests passed`);
