// Hairline gameplay simulation. Pure logic: no rendering, no DOM. Runs in node.
// Fixed 60 Hz. One seeded random stream. The same seed and the same inputs give the same run.
// Entity time: e.t is the count of ticks done in the state. A state of N frames ends on the tick where t + 1 is N.
//
//   const game = createGame({ seed, view: 'side' | 'plan', room, spawn, enemies, boss });
//   const events = game.step(input);     // input: { left, right, up, down, jump, attack, roll, parry, heal, interact }
//   game.entities                        // what to draw: each has kind, type, x, y, pose, poseT, tell, flash ...
//   game.fx                              // hit stop and shake for the camera
//   game.run                             // the run state: health, flasks, cells, scrap, kills, status
//   game.tells                           // this tick's danger shapes: one shared record per wind-up and per live zone
//   game.token                           // the attack token: who may wind up, and when the next wind-up may start
//
// Coordinates are world px, y down, the same as engine/phys. Side: the hero's x, y is its feet.
// Plan: x, y is the centre of its circle. Every other entity's x, y is its centre.
// For the solid (3D) view use view 'plan': x, y is the floor plane.

import { createRng } from '../core/rng.js';
import { parseRoom, createTileWorld, createHitStop, createTrauma, HITSTOP, TRAUMA, hashState } from '../phys/index.js';
import { HERO, DAMAGE, DROPS, heroDamage, reflectDamage } from './damage.js';
import {
  BOX, CIRCLE, RING, SEG, setBox, setCircle, setRing, setSeg, overlaps, createHitSystem, wasHit, markHit,
  MOVE, pushOut, moveCircle, pointSolid, lineOfSight, floorBelow,
} from './hit.js';
import { createHero, MISS, HIT, PARRIED, BLOCKED, HERO_POSES, STRENGTH } from './hero.js';
import { ENEMIES, ENEMY_TYPES, STRAY } from './enemies.js';
import { BOSS, BOSS_TYPES, placeBoss } from './boss.js';
import { makeArena } from './arena.js';
import { createBot } from './bot.js';
import { createTells, TELL_SHAPES, TELL_LAST } from './tells.js';
import { xpOf } from './quests.js';
export * as QUEST from './quests.js';

export {
  HERO, DAMAGE, DROPS, heroDamage, reflectDamage, ENEMIES, STRAY, BOSS, makeArena, createBot, TELL_SHAPES, TELL_LAST,
  BOX, CIRCLE, RING, SEG, setBox, setCircle, setRing, setSeg, overlaps, createHitSystem, wasHit, markHit,
  MOVE, pushOut, moveCircle, pointSolid, lineOfSight, floorBelow, MISS, HIT, PARRIED, BLOCKED, HERO_POSES, STRENGTH,
};

export const BUTTONS = Object.freeze(['left', 'right', 'up', 'down', 'jump', 'attack', 'roll', 'parry', 'heal', 'interact', 'shoot']);
export const EVENT_TYPES = Object.freeze([
  'spawn', 'aggro', 'telegraph', 'attack', 'swing', 'guard', 'hit', 'kill', 'hurt', 'parry', 'block', 'dodge', 'reflect',
  'hitstop', 'shake', 'roll', 'jump', 'land', 'flask', 'stun', 'lodge', 'shake_off', 'stick', 'defect', 'scar',
  'strike', 'fizzle', 'pit:open', 'pit:close', 'shot', 'impact', 'drop', 'pickup', 'tap', 'latch', 'powercycle',
  'boss:phase', 'reward', 'hero:death', 'run:end', 'key', 'guardian:shed',
]);

const DT = 1 / 60;
const HEAVY_STAGGER = 20;
// The attack token (REVIEWS round 5, Play 3): one wind-up at a time, a pause between two, none right after the door.
export const TOKEN = Object.freeze({ max: 1, gap: 30, grace: 90 });
// A guardian (AUDIT A8) is one of the four enemies with this many times the health. It fights as its type does.
// When its health first falls to `shed` of the most, it sheds guardian.adds (a type) `n` times, beside it.
export const GUARDIAN = Object.freeze({ hp: 5, scale: 1.8, shed: 0.5, n: 2, spread: 40 });
// scale: the body radius (hit and hurt circle) is that many times its type's; views/actors.js draws the rig as large.
const TYPES = { ...ENEMY_TYPES, ...BOSS_TYPES };

// Fill a game input from the core input object. Parry is skill1 and the flask is skill2.
export function inputFromCore(core, out = {}) {
  out.left = core.down('left'); out.right = core.down('right'); out.up = core.down('up'); out.down = core.down('down');
  // Round 10: a button that went down and up between two ticks (a quick click or tap) counts for its one tick.
  const on = (a) => core.down(a) || (core.pressed ? core.pressed(a) : false);
  out.jump = on('jump'); out.attack = on('attack'); out.roll = on('roll');
  out.parry = on('skill1'); out.heal = on('skill2'); out.interact = on('interact');
  out.shoot = on('shoot');   // round 11: the bolt
  return out;
}

function blankEntity() {
  return {
    id: 0, kind: '', type: '', team: 1, alive: false,
    x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, facing: 1, r: 0, w: 0, h: 0, size: 1,
    hp: 0, hpMax: 0, pose: '', phase: '', poseT: 0, state: '', t: 0, tell: 0, flash: 0, stop: 0,
    a: 0, b: 0, c: 0, d: 0, tx: 0, ty: 0, hx: 0, hy: 0, x2: 0, y2: 0, r0: 0, g: 0, life: 0,
    owner: null, def: null, amount: 0, serial: 0, stagT: 0, deathT: 18, reflected: false,
    ask: 0, askAt: -99, hitX: 0, hitY: 0, hitT: 0,
    gain: 0, bossPhase: 0, cycles: 0, move: '', guardian: null, shed: false, simple: false,
    hurt: { shape: 1, x: 0, y: 0, w: 0, h: 0, r: 0, on: false },
    seen: new Int32Array(6), seenI: 0,
  };
}

export function createGame(opts = {}) {
  const view = opts.view === 'plan' ? 'plan' : 'side';
  const side = view === 'side';
  const seed = opts.seed ?? 1;
  const rng = createRng(seed);
  const room = opts.room && opts.room.tiles instanceof Uint8Array ? opts.room : parseRoom(opts.room || makeArena(view));
  const world = opts.world || createTileWorld(room, { outside: { left: 'solid', right: 'solid', top: 'solid', bottom: 'solid' } });
  const hitStop = createHitStop();
  const trauma = createTrauma({ enabled: opts.shake !== false, seed: (seed ^ 0x5bd1e995) >>> 0 });
  const bus = opts.events || null;      // optional core event bus: every game event is sent to it too, as 'game:<type>'
  const busNames = {};

  const input = {
    held: Object.fromEntries(BUTTONS.map((b) => [b, false])),
    pressed: Object.fromEntries(BUTTONS.map((b) => [b, false])),
    age: Object.fromEntries(BUTTONS.map((b) => [b, 1e9])),
    turn: false,              // the shell sets this for a player in the solid room (game/hero.js keyAxes)
    // Mouse aim: the world point of the last left click, and its age in ticks. The shell sets it with aimAge -1 on
    // the click; the next attack that starts within HERO.aimTicks swings toward it (game/hero.js startAttack).
    aimX: 0, aimY: 0, aimAge: 1e9,
  };
  const run = {
    seed, slot: opts.slot ?? 1, view, tick: 0, status: 'playing', cleared: false,
    hp: HERO.hp, hpMax: opts.hp ?? HERO.hp, flasks: opts.flasks ?? HERO.flasks, flasksMax: opts.flasks ?? HERO.flasks,
    cells: opts.cells ?? 0, scrap: 0, scrapLost: 0, xp: 0,
    hurtLeft: 0, stunLeft: 0, slowLeft: 0, invuln: 0,   // ticks left of the hero's states, for the HUD (0: not in it)
    kills: 0, killsBy: { killer_particle: 0, via_void: 0, seu_strike: 0, hot_carrier: 0, latchup: 0 },
    swings: 0, shots: 0, hitsLanded: 0, damageDealt: 0, damageTaken: 0, parries: 0, blocks: 0, dodges: 0, rolls: 0,
    stats: { fabrication: 0, signal: 0, tolerance: 0, ...(opts.stats || {}) },
    weapon: 'probe_needle', shield: 'mirror_shield',
    bossPhase: 0, bossCycles: 0, bossGain: 0, reward: '',
  };
  const fx = { hitStop, trauma, shakeX: 0, shakeY: 0 };
  const entities = [];
  const events = [];
  const evPool = [];
  const pool = [];
  const hits = createHitSystem();
  let serial = 1, nextId = 2, tick = 0, evN = 0, hostiles = 0;
  const token = {
    max: Math.max(1, Math.min(4, opts.windups ?? TOKEN.max)), gap: opts.windupGap ?? TOKEN.gap, grace: opts.windupGrace ?? TOKEN.grace,
    held: 0, holders: [null, null, null, null], ids: [0, 0, 0, 0], lastStart: -1e9, lastEnd: -1e9,
    queueId: 0, nextId: 0, nextT: 0, nextAt: 0,
  };

  const G = {
    view, side, room, world, rng, input, run, fx, entities, events, hits, token, hero: null, boss: null, guardian: null,
    get tick() { return tick; },
  };

  // An event record. Records are reused: read them before the next step.
  // cx, cy: the contact point (the place x, y when there is none). dx, dy: the unit direction of the blow.
  // strength: 0 to 1 (STRENGTH). scrap, cells: what a kill drops. tell: the shape record of a 'telegraph' (set by
  // the end of the step).
  G.emit = (type, x = 0, y = 0, src = null, dst = null, amount = 0, kind = '', cx = x, cy = y, dx = 0, dy = 0, strength = 0, scrap = 0, cells = 0) => {
    let ev = evPool[evN];
    if (!ev) {
      ev = { type: '', tick: 0, x: 0, y: 0, id: 0, src: '', target: 0, amount: 0, kind: '', cx: 0, cy: 0, dx: 0, dy: 0, strength: 0, scrap: 0, cells: 0, tell: null };
      evPool.push(ev);
    }
    evN++;
    ev.type = type; ev.tick = tick; ev.x = x; ev.y = y; ev.id = src ? src.id : 0; ev.src = src ? src.type : '';
    ev.target = dst ? dst.id : 0; ev.amount = amount; ev.kind = kind;
    ev.cx = cx; ev.cy = cy; ev.dx = dx; ev.dy = dy; ev.strength = strength; ev.scrap = scrap; ev.cells = cells; ev.tell = null;
    events.push(ev);
    if (bus) bus.emit(busNames[type] || (busNames[type] = 'game:' + type), ev);
    return ev;
  };
  G.nextSerial = () => (serial = (serial + 1) | 0) || (serial = 1);

  G.setState = (e, s) => { e.state = s; e.pose = s; e.t = 0; e.poseT = 0; e.tell = 0; };

  // The attack token. An enemy asks before each wind-up. It gets the token when no other wind-up runs,
  // token.gap ticks have passed since the last one started and since it ended, and the room is older than
  // token.grace ticks. The one that has asked for the longest goes first. A denied enemy asks again next tick.
  // With max 2 or more (opts.windups) the gap counts from the last start only.
  G.askWindup = (e) => {
    if (tick - e.askAt > 10) e.ask = tick;                   // a new wait starts
    e.askAt = tick;
    if (tick > token.grace && token.held < token.max && (token.max > 1 || tick - token.lastEnd >= token.gap) && tick - token.lastStart >= token.gap
      && (token.queueId === 0 || token.queueId === e.id)) {
      for (let i = 0; i < token.max; i++) if (!token.holders[i]) { token.holders[i] = e; token.ids[i] = e.id; break; }
      token.held++; token.lastStart = tick; e.askAt = -99;
      if (token.queueId === e.id) token.queueId = 0;
      return true;
    }
    if (token.nextId === 0 || e.ask < token.nextT) { token.nextId = e.id; token.nextT = e.ask; }
    return false;
  };
  // A holder keeps the token for its wind-up (the SEU strike: for its whole string of strikes).
  function stepToken() {
    for (let i = 0; i < token.max; i++) {
      const e = token.holders[i];
      if (!e) continue;
      const T = TYPES[e.type];
      if (e.alive && e.id === token.ids[i] && (e.state === 'windup' || (T.holdsToken && T.holdsToken(e)))) continue;
      token.holders[i] = null; token.ids[i] = 0; token.held--; token.lastEnd = tick;
    }
    token.queueId = token.nextId; token.nextId = 0;
    token.nextAt = Math.max(token.grace + 1, token.max > 1 ? 0 : token.lastEnd + token.gap, token.lastStart + token.gap);
  }

  // Make an entity. kind: enemy, boss, projectile, zone, prop, drop.
  G.spawn = (kind, type, x, y) => {
    const e = pool.pop() || blankEntity();
    const hurt = e.hurt, seen = e.seen;
    Object.assign(e, BLANK);
    e.hurt = hurt; e.seen = seen; seen.fill(0); hurt.on = false; hurt.shape = 1; hurt.r = 0;
    e.id = nextId++; e.kind = kind; e.type = type; e.alive = true;
    e.x = x; e.y = y; e.px = x; e.py = y; e.hx = x; e.hy = y;
    const T = TYPES[type];
    if (T && T.init) T.init(G, e);
    entities.push(e);
    if (kind === 'enemy' || kind === 'boss') { hostiles++; G.emit('spawn', e.x, e.y, e); }
    return e;
  };
  // o.guardian: a guardian (AUDIT A8): GUARDIAN.hp times the health. Its death drops a print key ('key' event,
  // kind = o.guardian.key) on the floor under it. o.guardian.name names it on the HUD bar.
  G.spawnEnemy = (type, x, y, o) => {
    if (type === 'latchup') return placeBoss(G, { x, y });
    if (!ENEMY_TYPES[type] || !ENEMIES[type]) throw new Error('game: unknown enemy ' + type);
    const e = G.spawn('enemy', type, x, y);
    // Round 11: a simple foe of the first room (enemies.js STRAY): no wind-up, it only touches.
    if (o && o.simple && STRAY[type]) {
      const S = STRAY[type];
      e.simple = true; e.hp = S.hp; e.hpMax = S.hp; e.r = S.r;
    }
    if (o && o.guardian) {
      e.guardian = o.guardian; e.hpMax = Math.round(e.hpMax * GUARDIAN.hp); e.hp = e.hpMax; e.r *= GUARDIAN.scale;
      G.guardian = e;
    }
    return e;
  };
  // A shot. It flies, it dies on a solid tile, and it carries one hit.
  G.shoot = (owner, type, def, x, y, vx, vy, g = 0, life = 180, r = 3) => {
    const p = G.spawn('projectile', type, x, y);
    p.owner = owner; p.a = owner ? owner.id : 0; p.team = owner ? owner.team : 1; p.def = def; p.amount = def.amount;
    p.vx = vx; p.vy = vy; p.g = g; p.life = life; p.r = r; p.serial = G.nextSerial();
    G.setState(p, 'fly');
    G.emit('shot', x, y, p, null, 0, type);
    return p;
  };

  G.heroDist = (e) => Math.hypot(G.hero.cx - e.x, G.hero.cy - e.y);
  G.seesHero = (e, range) => G.hero.alive && G.heroDist(e) <= range && lineOfSight(world, e.x, e.y, G.hero.cx, G.hero.cy);
  G.floor = (x, y) => floorBelow(world, x, y);

  function stopBoth(a, b, kind) {
    const n = HITSTOP[kind] || 0;
    if (a && a.stop < n) a.stop = n;
    if (b && b.stop < n) b.stop = n;
    hitStop.trigger(kind);
    G.emit('hitstop', 0, 0, a, b, n, kind);
  }
  function shake(kind) {
    trauma.add(kind);
    G.emit('shake', 0, 0, null, null, TRAUMA[kind], kind);
  }
  G.stopBoth = stopBoth; G.shake = shake;

  function dropLoot(e, n, cells) {
    for (let i = 0; i < n + cells; i++) {
      const d = G.spawn('drop', i < n ? 'scrap' : 'cell', e.x, e.y);
      const a = rng.range(0, Math.PI * 2), s = rng.range(40, 110);
      d.vx = Math.cos(a) * s; d.vy = side ? -Math.abs(Math.sin(a) * s) - 60 : Math.sin(a) * s;
      d.amount = 1; d.r = 3; d.team = 2;
      G.setState(d, 'fly');
      G.emit('drop', d.x, d.y, d, null, 1, d.type);
    }
  }

  function dropHeart(e) {
    const d = G.spawn('drop', 'heart', e.x, e.y);
    d.vx = rng.range(-40, 40); d.vy = side ? -120 : rng.range(-40, 40);
    d.amount = HERO.heart; d.r = 3; d.team = 2;
    G.setState(d, 'fly');
    G.emit('drop', d.x, d.y, d, null, d.amount, d.type);
  }

  // Hurt an enemy, the boss or a prop. Returns false (no hit), 1 (hit) or 2 (kill). by: the entity that hit.
  G.damage = (e, amount, def, fromX, fromY, by) => {
    if (!e.hurt.on || e.state === 'death') return false;
    const T = TYPES[e.type];
    if (T.armor) amount = T.armor(G, e, amount, def);
    if (amount < 0) return false;
    e.hp -= amount; e.flash = 6;
    if (by && by.team === 0) run.damageDealt += amount;
    // Where the blow lands and which way it pushes: from the attacker to the nearest point of the hurt shape.
    const hs = e.hurt;
    let cx, cy, ux = e.x - fromX, uy = e.y - fromY;
    const ul = Math.hypot(ux, uy);
    if (ul > 1e-6) { ux /= ul; uy /= ul; } else { ux = by && by.facing < 0 ? -1 : 1; uy = 0; }
    if (hs.shape === BOX) {
      cx = fromX < hs.x ? hs.x : fromX > hs.x + hs.w ? hs.x + hs.w : fromX;
      cy = fromY < hs.y ? hs.y : fromY > hs.y + hs.h ? hs.y + hs.h : fromY;
    } else { const rr = Math.min(hs.r, ul); cx = hs.x - ux * rr; cy = hs.y - uy * rr; }
    e.hitX = ux; e.hitY = uy; e.hitT = tick;
    let killed = false;
    if (e.hpMax > 0 && e.hp <= 0) {
      e.hp = 0; killed = true;
      G.setState(e, 'death'); e.hurt.on = false; e.deathT = T.deathT || 18; e.vx = 0; e.vy = 0;
      run.kills++; if (e.type in run.killsBy) run.killsBy[e.type]++;
      run.xp += xpOf(e);                                    // round 12 (game/quests.js): the levels
      hostiles--;
      const D = DROPS[e.type];
      const scrap = D ? rng.int(D.scrap[0], D.scrap[1]) : 0;
      const cells = D ? D.cells + (D.cell > 0 && rng.chance(D.cell) ? 1 : 0) : 0;
      G.emit('kill', e.x, e.y, by, e, amount, e.type, cx, cy, ux, uy, STRENGTH.kill, scrap, cells);
      dropLoot(e, scrap, cells);
      // No heart in a boss fight: the boss's adds stay a cost (the boss is the skill check).
      if (D && D.heart > 0 && !G.boss && rng.chance(D.heart)) dropHeart(e);
      if (T.onDeath) T.onDeath(G, e);
      if (e.guardian) {
        const ky = side ? floorBelow(world, e.x, e.y) : e.y;
        G.emit('key', e.x, ky, by, e, 0, e.guardian.key || '');
        if (G.guardian === e) G.guardian = null;
      }
    } else {
      G.emit('hit', e.x, e.y, by, e, amount, amount > 0 ? '' : 'immune', cx, cy, ux, uy, amount > 0 ? STRENGTH[def.stop] || STRENGTH.light : 0);
      // Poise: a wind-up is broken only by a heavy hit or a parry. An attack is broken only by a parry.
      const can = T.canStagger ? T.canStagger(G, e, def)
        : def === DAMAGE.reflect || (e.state === 'windup' ? def.stagger >= HEAVY_STAGGER : e.state !== 'attack');
      if (amount > 0 && def.stagger > 0 && can) {
        const dx = e.x - fromX, dy = e.y - fromY, l = Math.hypot(dx, dy) || 1;
        G.setState(e, 'stagger'); e.stagT = def.stagger;
        if (T.moves !== false) { e.vx = (dx / l) * def.knock; e.vy = side ? 0 : (dy / l) * def.knock; }
      }
      if (T.onHurt) T.onHurt(G, e, amount);
      if (e.guardian && e.guardian.adds && !e.shed && e.hp <= e.hpMax * GUARDIAN.shed) {
        e.shed = true;
        for (let i = 0; i < GUARDIAN.n; i++) {
          const d = (i % 2 ? 1 : -1) * GUARDIAN.spread * (1 + (i >> 1));
          const a = G.spawnEnemy(e.guardian.adds, e.x + d, e.y);
          if (pointSolid(world, a.x, a.y)) { a.x = e.x; a.y = e.y; }
        }
        G.emit('guardian:shed', e.x, e.y, e, null, GUARDIAN.n, e.guardian.adds);
      }
    }
    return killed ? 2 : 1;
  };

  function reflectShot(p) {
    const o = p.owner, sp = Math.max(220, Math.hypot(p.vx, p.vy));
    if (o && o.id === p.a && o.alive && o.state !== 'death') {      // p.a: the id of the one that shot it
      const dx = o.x - p.x, dy = o.y - p.y, l = Math.hypot(dx, dy) || 1;
      p.vx = (dx / l) * sp; p.vy = (dy / l) * sp;
    } else { p.vx = -p.vx; p.vy = -p.vy; }
    p.g = 0; p.team = 0; p.life = 150; p.reflected = true; p.serial = G.nextSerial();
    p.amount = reflectDamage(p.amount, run.stats);
    p.def = DAMAGE.reflect;
    G.emit('reflect', p.x, p.y, G.hero, p, p.amount, p.type);
  }

  function hitHero(hb) {
    const hero = G.hero, o = hb.owner, T = TYPES[o.type];
    // A foe killed earlier in this tick's list does not hurt (round 11: its onHitHero would bring it back to life).
    if (o.state === 'death' && o.kind !== 'projectile') return;
    markHit(hero, hb.serial);
    const res = hero.takeHit(hb.def, hb.amount, o.x, o.y, o);
    if (res === MISS) return;
    if (res === PARRIED) {
      stopBoth(hero, o, 'heavy'); shake('light');
      if (o.kind === 'projectile') reflectShot(o);
      else if (T && T.onParried) T.onParried(G, o, hb);
      return;
    }
    stopBoth(hero, o.kind === 'zone' ? null : o, hb.def.stop); shake(hb.def.shake);
    if (o.kind === 'projectile') o.alive = false;
    if (res === HIT && T && T.onHitHero) T.onHitHero(G, o, hb);
  }

  function hitEnemy(hb, e) {
    const o = hb.owner;
    markHit(e, hb.serial);
    // A strike that also hits enemies does half damage to them.
    const res = G.damage(e, hb.friendly && hb.team === 1 ? hb.amount * 0.5 : hb.amount, hb.def, o.kind === 'hero' ? o.cx : o.x, o.kind === 'hero' ? o.cy : o.y, o);
    if (!res) return;
    if (o.kind === 'projectile') o.alive = false;
    if (o.kind === 'hero') {
      run.hitsLanded++;
      stopBoth(o, e, res === 2 ? 'kill' : hb.def.stop);
      shake(res === 2 ? 'kill' : hb.def.shake);
    } else if (hb.team === 0) { e.stop = Math.max(e.stop, HITSTOP.light); }
  }

  function resolveHits() {
    const hero = G.hero, n = hits.count, list = hits.pool, m = entities.length;
    for (let i = 0; i < n; i++) {
      const hb = list[i];
      if (hb.team === 1 && hero.hurt.on && !wasHit(hero, hb.serial) && overlaps(hb, hero.hurt)) hitHero(hb);
      if (hb.team === 0 || hb.friendly) {
        for (let j = 1; j < m; j++) {
          const e = entities[j];
          if (e.team !== 1 || !e.hurt.on || e === hb.owner || (hb.team === 1 && e === hb.owner.owner)) continue;
          if (hb.friendly && hb.team === 1 && e.kind !== 'enemy') continue;
          if (!wasHit(e, hb.serial) && overlaps(hb, e.hurt)) hitEnemy(hb, e);
        }
      }
    }
  }

  function stepShot(p) {
    p.vy += p.g * DT;
    p.x += p.vx * DT; p.y += p.vy * DT;
    if (--p.life <= 0 || pointSolid(world, p.x, p.y)) {
      p.alive = false;
      G.emit('impact', p.x, p.y, p, null, 0, p.type);
      return;
    }
    setCircle(hits.add(p, p.team, p.def, p.amount, p.serial), p.x, p.y, p.r);
  }

  function stepDrop(d) {
    const hero = G.hero;
    d.t++;
    if (d.type === 'heart' && d.t >= HERO.heartLife) { d.alive = false; return; }
    const dx = hero.cx - d.x, dy = hero.cy - d.y, dist = Math.hypot(dx, dy);
    if (d.t > 20 && hero.alive && dist < HERO.magnet) {
      const k = 260 / (dist || 1);
      d.vx = dx * k; d.vy = dy * k;
      if (dist < HERO.pickup) {
        d.alive = false;
        if (d.type === 'cell') run.cells += d.amount;
        else if (d.type === 'heart') hero.heal(d.amount);
        else run.scrap += d.amount;
        G.emit('pickup', d.x, d.y, hero, d, d.amount, d.type);
        return;
      }
    } else if (side) { d.vy += 900 * DT; d.vx *= 0.97; } else { d.vx *= 0.9; d.vy *= 0.9; }
    const nx = d.x + d.vx * DT, ny = d.y + d.vy * DT;
    if (!pointSolid(world, nx, d.y)) d.x = nx; else d.vx = -d.vx * 0.4;
    if (!pointSolid(world, d.x, ny + (side ? 2 : 0))) d.y = ny; else { d.vy = side ? 0 : -d.vy * 0.4; if (side) d.vx *= 0.8; }
  }

  function stepEntity(e) {
    e.px = e.x; e.py = e.y;
    if (e.stop > 0) { e.stop--; return; }
    if (e.flash > 0) e.flash--;
    if (e.kind === 'projectile') { stepShot(e); e.t++; e.poseT++; return; }
    if (e.kind === 'drop') { stepDrop(e); return; }
    const T = TYPES[e.type];
    if (e.state === 'death') {
      if (++e.t >= e.deathT) { e.alive = false; if (T.onGone) T.onGone(G, e); }
      e.poseT++;
      return;
    }
    if (e.state === 'spawn') {
      e.tell = e.t / 30;
      if (++e.t >= 30) { G.setState(e, T.first || 'patrol'); e.hurt.on = true; }
    } else if (e.state === 'stagger') {
      if (T.moves !== false) { moveCircle(world, e, e.vx * DT, e.vy * DT); e.vx *= 0.85; e.vy *= 0.85; }
      if (++e.t >= e.stagT) { e.vx = 0; e.vy = 0; G.setState(e, T.afterStagger || 'aggro'); }
      e.poseT++;
    } else {
      const s = e.state;
      T.update(G, e);
      if (e.state === s) { e.t++; e.poseT++; }
    }
    if (T.sync) T.sync(G, e); else setCircle(e.hurt, e.x, e.y, e.r);
  }

  G.endRun = (status) => {
    if (run.status !== 'playing') return;
    run.status = status;
    if (status === 'dead') { run.scrapLost = run.scrap; run.scrap = 0; }
    G.emit('run:end', G.hero.cx, G.hero.cy, G.hero, null, run.cells, status);
  };

  // One tick. input: an object with a boolean per button (see BUTTONS). Returns this tick's events.
  function step(inp) {
    evN = 0; events.length = 0;
    tick++; run.tick = tick;
    const hero = G.hero, frozen = hero.stop > 0;
    for (let i = 0; i < BUTTONS.length; i++) {
      const b = BUTTONS[i], dn = !!(inp && inp[b]);
      input.pressed[b] = dn && !input.held[b];
      input.held[b] = dn;
      if (input.pressed[b]) input.age[b] = 0; else if (!frozen && input.age[b] < 1e9) input.age[b]++;
    }
    if (input.aimAge < 1e9) input.aimAge++;
    hitStop.step();
    if (trauma.trauma > 0) {
      const s = trauma.shake;
      fx.shakeX = s.x; fx.shakeY = s.y;
      trauma.step(DT);
    } else { fx.shakeX = 0; fx.shakeY = 0; }

    hits.clear();
    hero.update();
    const n = entities.length;
    for (let i = 1; i < n; i++) if (entities[i].alive) stepEntity(entities[i]);
    resolveHits();
    stepToken();
    tells.build();
    // A 'telegraph' of this tick carries the shape record of its wind-up.
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === 'telegraph') ev.tell = tells.find(ev.target || ev.id);
    }

    // Take the dead out. The order of the rest does not change.
    let w = 1;
    for (let i = 1; i < entities.length; i++) {
      const e = entities[i];
      if (e.alive) entities[w++] = e;
      else { e.owner = null; e.def = null; pool.push(e); }
    }
    entities.length = w;
    run.cleared = hostiles === 0;
    return events;
  }

  const BLANK = blankEntity();
  delete BLANK.hurt; delete BLANK.seen;

  const tells = createTells(G, TYPES);
  G.tells = tells;
  G.hero = createHero(G, { hp: run.hpMax, params: opts.heroParams, abilities: opts.abilities, shotDef: opts.shotDef });
  entities.push(G.hero);
  const T0 = room.tileSize;
  const sp = opts.spawn || (side ? { x: 3 * T0, y: floorBelow(world, 3 * T0, room.heightPx / 2) } : { x: room.widthPx * 0.2, y: room.heightPx / 2 });
  G.hero.spawn(sp.x, sp.y);
  run.hp = G.hero.hp;
  for (const e of opts.enemies || []) G.spawnEnemy(e.type, e.x, e.y, e);
  if (opts.boss) placeBoss(G, opts.boss === true ? {} : opts.boss);
  // The first 'spawn' events stay in events until the first step, so the caller can read them.

  return {
    view, room, world, rng, run, fx, entities, events, hits, input, token,
    tells: tells.list,
    get hero() { return G.hero; },
    get boss() { return G.boss; },
    get guardian() { return G.guardian; },
    get tick() { return tick; },
    step,
    spawnEnemy: G.spawnEnemy,
    // Hurt an enemy, the boss or a prop as the hero does: for skills, traps and tests. row: a DAMAGE id.
    // Returns 0 (no hit), 1 (hit) or 2 (kill). The poise and armour rules apply. No hit stop is asked for.
    damage(e, row, amount = DAMAGE[row].amount, fromX = G.hero.cx, fromY = G.hero.cy) {
      return G.damage(e, amount, DAMAGE[row], fromX, fromY, G.hero) | 0;
    },
    // A number that sums up the whole state. Two runs with the same seed and inputs give the same number.
    hash() {
      let acc = hashState(run);
      for (let i = 0; i < entities.length; i++) {
        const e = entities[i];
        acc = (Math.imul(acc ^ ((e.x * 256) | 0), 0x01000193) ^ ((e.y * 256) | 0) ^ ((e.hp * 16) | 0) ^ e.id) >>> 0;
      }
      return acc;
    },
  };
}
