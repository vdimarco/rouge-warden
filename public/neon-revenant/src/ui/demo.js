// ui/demo.js: lane ITEMS2. The looping demonstration on a preview card. It is the game itself in a small room of
// its own: a real hero controller with the item equipped and scripted button presses, a real combat table, the
// real shot, skill and gear systems and effects, and a training dummy (a brawler) that can walk in, swing or
// shoot. The picture is drawn on the CPU from the same rigs and effect pools the world uses (ui/raster.js).
// Nothing here touches the run: its own actors, combat, bus, particles and effects.
//
//   const demo = createDemo({ heroRig, heroClips, dummy: { rig, clips }, small: { rig, clips }, palette, rigs: { gear, arsenal, drone, mine, grenade } })
//   demo.set(itemId)        start the item's script (no-op when it already runs)
//   demo.tick(n)            n sim ticks (60 a second)
//   demo.draw()             render into demo.surface (DEMO_W x DEMO_H)
//   demo.info()             { id, t, loop, dealt, taken, healed, hits, ... } of the current loop (tests)

import { ACTION, ANIM, ENTITY, TEAM, EVENT, ACTOR_FLAG } from '../contracts.js';
import { DT, TICK_RATE } from '../config.js';
import { createActors } from '../physics/actor.js';
import { createTiles } from '../physics/tiles.js';
import { createBus } from '../core/events.js';
import { createCombat, loadWeapon } from '../game/combat.js';
import { createParticles } from '../game/particles.js';
import { createVfx, FONT_CHARS } from '../game/vfx.js';
import { createAnimator } from '../art/animator.js';
import { loadRig, rigAttachIndex } from '../art/rig.js';
import { loadClip } from '../art/clip.js';
import { createPlayer } from '../game/player.js';
import { createSkills } from '../game/skills.js';
import { createArsenal } from '../game/arsenal.js';
import { createGear } from '../game/gear.js';
import { itemDef, ITEM_INFO, createGrenades, MAX_GRENADES } from '../game/items.js';
import { createSurface, fill, line, glow, text, createRigPainter } from './raster.js';

export const DEMO_W = 176, DEMO_H = 76;
const TW = 40, TH = 9, FLOOR = 7 * 16, HERO_X = 224, DUMMY_ID = 2, MAX_BOLTS = 8, MAX_LIGHTS = 40;

const BOLT = loadWeapon({ id: 'demo_bolt', attacks: [{ anim: 'SKILL', startup: 0, active: 0, recovery: 0, damage: 14, kind: 'projectile', knockX: 60, knockY: 20, flags: ['PROJECTILE'], boxes: [] }] }).attacks[0];
const SWING = loadWeapon({ id: 'demo_swing', attacks: [{ anim: 'SKILL', startup: 0, active: 0, recovery: 0, damage: 16, kind: 'heavy', knockX: 120, knockY: 40, flags: [], boxes: [] }] }).attacks[0];

const tap = (action, ...at) => at.map((t) => [t, t + 2, action]);
const holdKey = (action, a, b) => [[a, b, action]];

/**
 * The script of an item: { loop, view (hero's x on the card), keys [[from, to, action]], dummies [{ dx, walk,
 * shoot [ticks], swing [ticks], air, small (a rat) }], hurt (the hero starts hurt), dodge (he hops incoming bolts) }.
 */
export function scriptFor(id) {
  const info = ITEM_INFO[id], S = { loop: 230, view: 34, keys: [], dummies: [{ dx: 30 }], hurt: 0 };
  if (info.slot === 'melee') {
    S.keys = [...tap('MELEE', 24, 42, 62), ...holdKey('MELEE', 112, 158)];
    if (id === 'longshore_pike') S.dummies = [{ dx: 46, small: true }, { dx: 84 }];
    else if (id === 'cable_whip') { S.dummies = [{ dx: 78 }, { dx: 44, small: true }, { dx: -62 }]; S.view = 86; }
    else if (id === 'piledriver') { S.dummies = [{ dx: 34 }, { dx: -46 }]; S.view = 84; S.keys = [...tap('MELEE', 22), ...holdKey('MELEE', 100, 146)]; S.loop = 240; }
    else if (id === 'twin_fangs') { S.dummies = [{ dx: 22, small: true }, { dx: 34 }]; S.keys = [...tap('MELEE', 20, 29, 38, 47, 57), ...holdKey('MELEE', 112, 156)]; }
    else if (id === 'thermal_cleaver') { S.dummies = [{ dx: 30 }]; S.keys = [...tap('MELEE', 22), ...holdKey('MELEE', 100, 146)]; S.loop = 240; }
    else if (id === 'mono_katana') S.dummies = [{ dx: 42 }];
    return S;
  }
  if (info.slot === 'ranged') {
    S.dummies = [{ dx: 96 }];
    S.keys = [...tap('RANGED', 24, 60), ...holdKey('RANGED', 104, 150)];
    if (id === 'mirror_guard') {
      S.dummies = [{ dx: 84, shoot: [24, 74, 118] }]; S.loop = 220;
      S.keys = [...tap('RANGED', 38), ...holdKey('RANGED', 78, 148), ...tap('MELEE', 132)];
    } else if (id === 'ram_bulwark') {
      S.dummies = [{ dx: 70, shoot: [26, 70], swing: [] }]; S.loop = 220;
      S.keys = [...tap('RANGED', 35), ...holdKey('RANGED', 62, 130), ...tap('MELEE', 116)];
    } else if (id === 'mag_hook') { S.dummies = [{ dx: 118 }, { dx: 138 }]; S.keys = [...tap('RANGED', 26), ...tap('MELEE', 56, 72), ...holdKey('RANGED', 108, 152)]; }
    else if (id === 'rail_driver') S.dummies = [{ dx: 74 }, { dx: 108 }];
    else if (id === 'arc_lash') S.dummies = [{ dx: 72 }, { dx: 128 }];
    else if (id === 'filament_bow' || id === 'frost_bow') S.dummies = [{ dx: 100 }, { dx: 126 }];
    else if (id === 'pyre_hose') S.dummies = [{ dx: 52 }];
    else if (id === 'scatter_gun') S.dummies = [{ dx: 46 }];
    else if (id === 'tumbler') S.dummies = [{ dx: 112 }];
    return S;
  }
  S.keys = tap('SKILL1', 26);
  S.dummies = [{ dx: 70 }];
  switch (id) {
    case 'jaw_trap': case 'cryo_mine': S.dummies = [{ dx: 104, walk: 34 }]; S.loop = 250; break;
    case 'gravity_well': S.dummies = [{ dx: 54 }, { dx: 124 }]; S.loop = 240; break;
    case 'holo_decoy': S.dummies = [{ dx: 74, walk: 16, shoot: [56, 96, 136] }]; S.view = 60; S.keys = [...tap('SKILL1', 24), ...holdKey('LEFT', 34, 52), ...holdKey('RIGHT', 53, 55)]; S.loop = 360; break;
    case 'orbit_blades': S.dummies = [{ dx: 100, walk: 30, shoot: [50] }, { dx: -70, walk: 22 }]; S.view = 80; S.loop = 250; break;
    case 'shock_tether': S.dummies = [{ dx: 110 }, { dx: 56, walk: 0, pace: 40 }]; S.loop = 280; break;
    case 'stasis_field': S.dummies = [{ dx: 104, walk: 26, shoot: [44, 128, 212] }]; S.view = 52; S.loop = 330; S.dodge = true; S.keys = [...tap('SKILL1', 22), ...tap('RANGED', 70, 100, 160, 190, 250)]; break;
    case 'siphon_pylon': S.dummies = [{ dx: 44 }, { dx: 80 }]; S.hurt = 55; S.loop = 360; break;
    case 'hardlight_aegis': S.dummies = [{ dx: 100, shoot: [44, 74, 104] }]; break;
    case 'emp_pulse': S.dummies = [{ dx: 42 }, { dx: -46 }]; S.view = 80; break;
    case 'phase_blink': S.dummies = [{ dx: 44 }]; break;
    case 'sentry_drone': S.dummies = [{ dx: 96 }]; S.loop = 280; break;
    case 'bulwark_turret': S.dummies = [{ dx: 112 }]; S.loop = 280; break;
    case 'flame_wave': S.dummies = [{ dx: 60 }, { dx: 104 }]; break;
    case 'frag_grenade': S.dummies = [{ dx: 86 }]; break;
    default: break;
  }
  return S;
}

/** A fake input for the demo hero: the script's held keys, with the same press and buffer rules as core/input.js. */
function scriptInput() {
  const down = new Uint8Array(32), pressedAt = new Int32Array(32).fill(-1000), used = new Uint8Array(32);
  let t = 0;
  return {
    set(tick, keys) {
      t = tick;
      for (let i = 0; i < 32; i++) {
        let d = 0;
        for (const k of keys) if (ACTION[k[2]] === i && tick >= k[0] && tick < k[1]) d = 1;
        if (d && !down[i]) { pressedAt[i] = tick; used[i] = 0; }
        down[i] = d;
      }
    },
    down: (a) => down[a] === 1,
    pressed: (a) => pressedAt[a] === t && !used[a],
    buffered: (a, s) => !used[a] && t - pressedAt[a] <= Math.round(s * TICK_RATE),
    consume(a) { used[a] = 1; },
    axisX: () => (down[ACTION.RIGHT] ? 1 : 0) - (down[ACTION.LEFT] ? 1 : 0),
    axisY: () => 0,
  };
}

export function createDemo(deps) {
  const surface = createSurface(DEMO_W, DEMO_H);
  const painter = createRigPainter(surface, deps.palette);
  const grid = new Uint8Array(TW * TH);
  for (let x = 0; x < TW; x++) { grid[7 * TW + x] = 1; grid[8 * TW + x] = 1; }
  for (let y = 0; y < TH; y++) { grid[y * TW] = 1; grid[y * TW + TW - 1] = 1; }
  const heroRig = deps.heroRig;
  const attachHand = rigAttachIndex(heroRig, 'hand'), attachTip = rigAttachIndex(heroRig, 'weaponTip'), attachFlame = rigAttachIndex(heroRig, 'flame');
  const body = (src, w, h) => {
    const rig = loadRig(src.rig), clips = { [ANIM.IDLE]: loadClip(src.clips.idle, rig) };
    if (src.clips.walk) clips[ANIM.RUN] = loadClip(src.clips.walk, rig);
    if (src.clips.hurt) clips[ANIM.HURT] = loadClip(src.clips.hurt, rig);
    return { rig, clips, w, h };
  };
  const BIG = body(deps.dummy, 12, 26), SMALL = deps.small ? body(deps.small, 12, 9) : BIG;
  const oneBone = new Float32Array([0, 0, 1, 0]), mirror = new Float32Array([0, 0, -1, 0]), spin = new Float32Array([0, 0, 1, 0]);
  const v2 = new Float32Array(2);
  const lights = new Float32Array(MAX_LIGHTS * 7); let lightN = 0;
  const onLight = (x, y, r, R, G, B, i) => { if (lightN >= MAX_LIGHTS) return; lights.set([x, y, r, R, G, B, i], lightN++ * 7); };

  let id = '', script = null, W = null, t = 0, loops = 0, cam = 0;

  function setup() {
    const actors = createActors(24), bus = createBus(), tiles = createTiles(TW, TH, grid);
    const combat = createCombat(null, null, bus, { actors });
    const rampId = (n) => deps.palette.rampId(n);
    const particles = createParticles(240, { rampId, seed: 0x1234 });
    const vfx = createVfx({ particles, rampId, seed: 0x99, onLight });
    const bolts = [];
    for (let i = 0; i < MAX_BOLTS; i++) bolts.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, owner: 0 });
    const demoAi = {
      slotOf: () => -1, defs: [],
      cutShots(x, y, r, onCut) { let n = 0; for (const b of bolts) if (b.on && (b.x - x) ** 2 + (b.y - y) ** 2 <= r * r) { b.on = false; n++; if (onCut) onCut(b.owner); vfx.hitSpark(b.x, b.y, -b.vx, -b.vy, 1); } return n; },
    };
    const arsenal = createArsenal({ combat, actors, onLight });
    const gear = createGear({ combat, actors, ai: demoAi, arsenal, onLight });
    const skills = createSkills({ combat, onLight });
    skills.arsenal = arsenal; skills.gear = gear;
    const grenades = createGrenades(actors, combat, bus, { vfx });
    arsenal.setRoom(tiles, vfx); skills.setRoom(tiles, vfx); gear.setRoom(tiles, vfx, particles);
    const animator = createAnimator(heroRig, deps.heroClips);
    const input = scriptInput();
    const info = ITEM_INFO[id], def = itemDef(id);
    const player = createPlayer(null, actors, animator, input, {
      tiles, bus, combat, vfx, particles, grenades, skills, arsenal, gear, entityId: 1, x: HERO_X, y: FLOOR,
      melee: info.slot === 'melee' ? def : itemDef('plasma_saber'), ranged: info.slot === 'ranged' ? def : itemDef('laser_blaster'),
      skill1: info.slot === 'skill' ? def : null, medkit: null,
    });
    player.freeSkills = true; player.facing = 1; player.assists.autoFace = true;
    if (script.hurt) { player.hp = script.hurt; player.shield = 0; player.maxShield = 0; }
    const heroHit = combat.onHit, heroParry = combat.onParry;
    combat.onHit = (a, b, d, c, k) => { if (heroHit) heroHit(a, b, d, c, k); gear.onHit(a, b, d, c, k); };
    combat.onParry = (d, a, x, y, r) => { if (heroParry) heroParry(d, a, x, y, r); gear.onParry(d, a, x, y, r, player); };
    gear.setAnimator(animator, attachHand, attachTip); gear.setHero(player);
    const dummies = script.dummies.map((s, i) => {
      const x = HERO_X + s.dx, B = s.small ? SMALL : BIG;
      const a = actors.spawn(x - B.w / 2, FLOOR - B.h, B.w, B.h, ACTOR_FLAG.GRAVITY | ACTOR_FLAG.COLLIDE_TILES);
      const did = DUMMY_ID + i;
      combat.register(did, TEAM.ENEMY, a, 100000, ENTITY.ENEMY, 0);
      const an = createAnimator(B.rig, B.clips);
      an.play(ANIM.IDLE);
      return { s, B, a, id: did, an, hp: 100000, hurt: 0, home: x, facing: s.dx > 0 ? -1 : 1, ctx: { vx: 0, vy: 0, onGround: true, facing: -1, x, y: FLOOR } };
    });
    W = { actors, bus, tiles, combat, particles, vfx, arsenal, gear, skills, grenades, animator, input, player, dummies, bolts, dealt: 0, taken: 0, healed: 0, stunned: 0, moved: 0, slowed: 0, hopT: -1000 };
    lightN = 0; t = 0; cam = HERO_X - script.view;
  }

  function shoot(d) {
    const x = W.actors.x[d.a] + 6, y = FLOOR - 17, b = W.bolts.find((q) => !q.on);
    if (!b) return;
    let tx = W.player.x, ty = W.player.y - 15;
    if (script.dodge) ty = FLOOR - 15;                        // it fires level, so a hop clears it
    if (W.gear.lureAt(x, y)) { tx = W.gear.lureRect[0] + 5; ty = W.gear.lureRect[1] + 14; }
    const dx = tx - x, dy = ty - y, l = Math.hypot(dx, dy) || 1;
    b.on = true; b.x = x + Math.sign(dx) * 8; b.y = y; b.vx = dx / l * 230; b.vy = dy / l * 230; b.owner = d.id;
    W.vfx.glint(b.x, b.y, 6, W.vfx.ramps.danger_red, 5, 4);
  }

  function dummyTick(d) {
    const c = W.combat, a = d.a, acts = W.actors, s = d.s;
    c.center(d.id, v2);
    const scale = W.gear.timeScale(v2[0], v2[1], 0, d.id);
    const stunned = c.stagger[d.id] > 0;
    let want = 0, tx = W.player.x;
    if (W.gear.lureAt(v2[0], v2[1])) tx = W.gear.lureRect[0] + 5;
    if (!stunned) {
      d.facing = tx < v2[0] ? -1 : 1;
      if (s.walk && Math.abs(tx - v2[0]) > 20) want = d.facing * s.walk;
      if (s.pace) want = Math.sin(t * 0.045) * s.pace;
      else if (!s.walk && Math.abs(v2[0] - d.home) > 14) want = Math.sign(d.home - v2[0]) * 34;   // shoved away: it steps back to its mark
    }
    let vx = acts.vx[a];
    if (Math.abs(vx) > 6) { vx -= Math.sign(vx) * 520 * DT; acts.vx[a] = vx; } else { vx = 0; acts.vx[a] = 0; }
    acts.moveX(a, (vx + want) * scale * DT, W.tiles, null);
    if (acts.x[a] > HERO_X - script.view + DEMO_W - 18) { acts.x[a] = HERO_X - script.view + DEMO_W - 18; acts.vx[a] = 0; }   // it stays on the card
    const vy = Math.min(360, acts.vy[a] + 900 * DT);
    acts.vy[a] = vy;
    if (acts.moveY(a, vy * scale * DT, W.tiles, null)) acts.vy[a] = 0;
    if (!stunned && s.shoot && s.shoot.includes(t)) shoot(d);
    if (!stunned && s.swing && s.swing.includes(t)) { c.center(d.id, v2); if (Math.abs(W.player.x - v2[0]) < 44) c.projectileHit(d.id, 1, SWING, W.player.x, W.player.y - 14, W.player.x < v2[0] ? -1 : 1); }
    const hp = c.hp[d.id];
    if (hp < d.hp) { W.dealt += d.hp - hp; if (hp < d.hp - 0.5) d.hurt = 14; d.hp = hp; }
    if (stunned) W.stunned++;
    if (scale < 1) W.slowed++;
    const anim = stunned || d.hurt > 0 ? ANIM.HURT : Math.abs(want) > 4 ? ANIM.RUN : ANIM.IDLE;
    if (d.hurt > 0) d.hurt--;
    if (d.an.state !== anim && d.an.hasState(anim)) d.an.play(anim, true);
    c.center(d.id, v2);
    c.facing[d.id] = d.facing;
    d.ctx.vx = want; d.ctx.facing = d.facing; d.ctx.x = v2[0]; d.ctx.y = acts.y[a] + d.B.h;
    d.an.update(DT * scale, d.ctx);
  }

  function step() {
    if (t >= script.loop) { setup(); loops++; }
    t++;
    const p = W.player;
    if (script.dodge && p.onGround !== false && t >= W.hopT + 44 && W.bolts.some((b) => b.on && b.x - p.x > 0 && b.x - p.x < 16 && W.gear.timeScale(b.x, b.y, 1, -1) < 1)) W.hopT = t;
    W.input.set(t, script.dodge ? script.keys.concat([[W.hopT, W.hopT + 34, 'JUMP']]) : script.keys);
    lightN = 0;
    p.update(DT);
    for (const d of W.dummies) dummyTick(d);
    const hp1 = p.hp, sh1 = p.shield;
    for (const b of W.bolts) {
      if (!b.on) continue;
      const k = W.gear.timeScale(b.x, b.y, 1, -1);
      b.x += b.vx * DT * k; b.y += b.vy * DT * k;
      if (W.tiles.solidAt(b.x, b.y)) { b.on = false; continue; }
      if (W.gear.lureAt(b.x, b.y)) { const L = W.gear.lureRect; if (b.x >= L[0] - 3 && b.x <= L[0] + L[2] + 3) { W.gear.decoyHit(b.x, b.y); b.on = false; continue; } }
      if (Math.abs(b.x - p.x) < 9 && Math.abs(b.y - (p.y - 15)) < 16) { W.combat.projectileHit(b.owner, 1, BOLT, b.x, b.y, b.vx < 0 ? -1 : 1); b.on = false; }
      onLight(b.x, b.y, 18, 1, 0.2, 0.25, 1);
    }
    W.grenades.update(DT, W.tiles);
    W.combat.resolve(t);
    W.skills.update(DT, p);
    W.arsenal.update(DT, p);
    W.taken += Math.max(0, hp1 + sh1 - (p.hp + p.shield));
    const hp2 = p.hp;
    W.gear.update(DT, p);
    W.healed += Math.max(0, p.hp - hp2);
    W.bus.each(EVENT.FLOAT_TEXT, floatText);
    W.bus.clear();
    if (!p.dead && attachFlame >= 0) { W.animator.attachPos(attachFlame, v2); W.vfx.flame(v2[0], Math.min(v2[1] + 1, p.y - 3), p.vx, 0); }
    W.particles.update(DT, W.tiles);
    W.vfx.update(DT);
  }
  function floatText(tid, amount, x, y) { if (tid !== 0 || amount > 0) W.vfx.floatText(x, y, tid, 0, amount); }

  function rigThing(kind, x, y, ang, facing, glw) {
    if (kind === 'decoy') { const d = W.gear.decoy; if (d.bones) painter.draw(heroRig, d.bones, d.x, d.y, d.facing, deps.palette.rampId('neon_cyan'), glw >= 1 ? 2 : 0, glw >= 1 ? 0.9 : 0.62); return; }
    const r = deps.rigs.gear[kind];
    if (!r) return;
    if (ang !== 0) { spin[2] = Math.cos(ang); spin[3] = Math.sin(ang); painter.draw(r, spin, x, y, 1, 0, glw >= 1 ? 1 : 0); }
    else painter.draw(r, facing < 0 ? mirror : oneBone, x, y, facing, 0, glw >= 1 ? 1 : 0);
  }
  const SWAP = { arrow: 1, shard: 1, slug: 1, knife: 1 };
  function arsenalThing(kind, x, y, ang, facing, glw, ramp) {
    const r = deps.rigs.arsenal[kind];
    if (!r) return;
    if (kind === 'turret' || kind === 'aegis') { painter.draw(r, facing < 0 ? mirror : oneBone, x, y, facing, 0, glw >= 1 ? 1 : 0); return; }
    spin[2] = Math.cos(ang); spin[3] = Math.sin(ang);
    painter.draw(r, spin, x, y, 1, SWAP[kind] ? deps.palette.rampId(ramp) : 0, glw >= 1 ? 1 : 0);
  }
  function skillThing(kind, x, y, facing) {
    if (kind === 'drone') painter.draw(deps.rigs.drone, facing < 0 ? mirror : oneBone, x, y, facing);
    else painter.draw(deps.rigs.mine, oneBone, x, y, 1);
  }

  function draw() {
    if (!W) return surface;
    const s = surface;
    // the camera holds still, and only gives way when a lunge or a zip carries the hero toward an edge
    cam = Math.max(W.player.x - 126, Math.min(W.player.x - 22, cam));
    s.ox = cam; s.oy = FLOOR - 63;
    const ox = Math.round(s.ox), oy = Math.round(s.oy);
    // the training room: a dim wall with seams, a lit floor
    for (let y = 0; y < DEMO_H; y++) fill(s, 0, y, DEMO_W, 1, ((12 + (y * 10) / DEMO_H) << 16) | ((19 + (y * 12) / DEMO_H) << 8) | (31 + (y * 16) / DEMO_H));
    for (let x = -(ox % 32); x < DEMO_W; x += 32) fill(s, x, 0, 1, 63, 0x1b2940, 0.8);
    for (let y = 63 - 32; y > 0; y -= 32) fill(s, 0, y, DEMO_W, 1, 0x1b2940, 0.8);
    fill(s, 0, 63, DEMO_W, DEMO_H - 63, 0x232d40);
    fill(s, 0, 63, DEMO_W, 1, 0x7a93ad);
    for (let x = -(ox % 12); x < DEMO_W; x += 12) fill(s, x, 66, 5, 1, 0x3a4a62);
    for (let i = 0; i < lightN; i++) { const o = i * 7; const r = Math.min(52, lights[o + 2] * 0.75), k = Math.min(1.2, lights[o + 6]) * 0.34; if (r > 2) glow(s, lights[o] - ox, lights[o + 1] - oy, r, lights[o + 3] * 255, lights[o + 4] * 255, lights[o + 5] * 255, k); }
    const p = W.player;
    if (W.gear.stasis.on) {
      const f = W.gear.stasis, r = f.def.radius;
      for (let y = 0; y < 63; y++) { const dy = y + oy - f.y, q = r * r - dy * dy; if (q <= 0) continue; const half = Math.sqrt(q), x0 = f.x - ox - half, x1 = f.x - ox + half; fill(s, x0, y, half * 2, 1, 0x3a7ad0, 0.2); fill(s, x0, y, 2, 1, 0x9fd0ff, 0.9); fill(s, x1 - 2, y, 2, 1, 0x9fd0ff, 0.9); }
    }
    for (const d of W.dummies) { W.combat.center(d.id, v2); painter.draw(d.B.rig, d.an.bones, v2[0], W.actors.y[d.a] + d.B.h, d.an.facing, 0, d.hurt > 10 ? 3 : 0); if (W.combat.stagger[d.id] > 0 && (t & 8)) { line(s, v2[0] - ox - 3, W.actors.y[d.a] - oy - 5, v2[0] - ox + 3, W.actors.y[d.a] - oy - 7, 0xffd75a); } }
    painter.draw(heroRig, W.animator.bones, p.x, p.y, W.animator.facing, 0, 0);
    for (let i = 0; i < MAX_GRENADES; i++) if (W.grenades.pos(i, v2)) painter.draw(deps.rigs.grenade, oneBone, v2[0], v2[1], 1);
    W.skills.forEachDraw(skillThing);
    W.arsenal.forEachDraw(arsenalThing);
    W.gear.forEachDraw(rigThing);
    drawFx(s, ox, oy);
    for (const b of W.bolts) if (b.on) { const l = Math.hypot(b.vx, b.vy) || 1; line(s, b.x - ox - b.vx / l * 7, b.y - oy - b.vy / l * 7, b.x - ox, b.y - oy, 0xff3340, 2); fill(s, b.x - ox - 1, b.y - oy - 1, 2, 2, 0xffd0d4); }
    // the hero's health while it matters (a siphon, a shield)
    if (script.hurt) { fill(s, 3, 3, 44, 5, 0x2a0a10); fill(s, 3, 3, Math.round(44 * p.hp / p.maxHp), 5, 0x3dff8a); }
    // the charge of a held button
    const ch = Math.max(p.chargeMelee, p.chargeRanged);
    if (p.charging) { fill(s, p.x - ox - 9, p.y - oy - 38, 18, 2, 0x10202c); fill(s, p.x - ox - 9, p.y - oy - 38, Math.round(18 * ch), 2, ch >= 1 ? 0xf4f7fa : 0x35d6e8); }
    return s;
  }

  function drawFx(s, ox, oy) {
    const v = W.vfx, rgb = (r, l) => painter.rgb(r, l);
    const tr = v.trails;
    for (let i = 0; i < tr.count; i++) {
      const o = i * tr.samples * 4, n = tr.n[i], c = rgb(tr.ramp[i], 6);
      for (let k = 0; k < n; k++) { const q = o + k * 4; line(s, (tr.pts[q] + tr.pts[q + 2]) / 2 - ox, (tr.pts[q + 1] + tr.pts[q + 3]) / 2 - oy, tr.pts[q + 2] - ox, tr.pts[q + 3] - oy, c, 2, 0.25 + 0.7 * k / n); }
    }
    const b = v.beams;
    for (let i = 0; i < b.count; i++) { line(s, b.x0[i] - ox, b.y0[i] - oy, b.x1[i] - ox, b.y1[i] - oy, rgb(b.ramp[i], 6), b.width[i] > 3 ? 3 : b.width[i], 0.95); if (b.width[i] > 1) line(s, b.x0[i] - ox, b.y0[i] - oy, b.x1[i] - ox, b.y1[i] - oy, rgb(b.ramp[i], 7), 1, 0.9); }
    const tg = v.telegraphs;
    for (let i = 0; i < tg.count; i++) for (let k = 0; k <= 16; k++) { const a = tg.a0[i] + (tg.a1[i] - tg.a0[i]) * k / 16; fill(s, tg.x[i] + Math.cos(a) * tg.radius[i] - ox, tg.y[i] + Math.sin(a) * tg.radius[i] - oy, 2, 2, 0xff8a92, 0.8); }
    const f = v.flashes;
    for (let i = 0; i < f.count; i++) {
      const u = f.life[i] / (f.ticks[i] || 1), x = f.x[i] - ox, y = f.y[i] - oy, r = Math.min(40, f.radius[i]), c = rgb(f.ramp[i], 6);
      if (f.kind[i] === 0) glow(s, x, y, r, c >> 16 & 255, c >> 8 & 255, c & 255, 0.55 * u);
      else for (let k = 0; k < f.rays[i]; k++) { const a = f.phase[i] * 6.28 + k * 6.28 / f.rays[i]; line(s, x + Math.cos(a) * r * 0.25, y + Math.sin(a) * r * 0.25, x + Math.cos(a) * r * (0.5 + 0.6 * u), y + Math.sin(a) * r * (0.5 + 0.6 * u), rgb(f.ramp[i], 7), 1, 0.9); }
    }
    const fl = v.flames;
    for (let i = 0; i < fl.count; i++) {
      const big = fl.kind[i] >= 2;
      for (let k = 0; k < 4; k++) { const w = (big ? 5 : 4) - k, x = fl.x[i] + fl.dx[i] * k * 2 * fl.len[i] + (((t + i * 3 + k) % 5) > 2 ? 1 : 0), y = fl.y[i] + fl.dy[i] * k * 2.2 * fl.len[i]; fill(s, x - ox - w / 2, y - oy - 1, w, 2, rgb(fl.ramp[i], 6 - k)); }
    }
    const d = v.dashes;
    for (let i = 0; i < d.count; i++) fill(s, d.x[i] - ox, d.y[i] - oy, Math.max(1, d.len[i]), 1, rgb(d.ramp[i], 6), 0.8);
    const q = W.particles.soa;
    for (let i = 0; i < q.count; i++) { const w = q.size[i] >= 2 ? 2 : 1; fill(s, q.x[i] - ox, q.y[i] - oy, w, w, rgb(q.ramp[i], q.lv0[i] > 0 ? Math.min(7, q.lv0[i]) : 5), 0.9); }
    const fs = v.floats, placed = [];
    for (let i = fs.count - 1; i >= 0; i--) {
      const n = fs.len[i];
      let str = '';
      for (let k = 0; k < n; k++) str += FONT_CHARS[fs.glyphs[i * fs.maxLen + k]] || ' ';
      const u = 1 - fs.life[i] / (fs.ticks[i] || 1), x = Math.round(fs.x[i] - ox - n * 3);
      let y = Math.round(fs.y[i] - oy - 6 - u * 10);
      // the newest number keeps its place; an older one it would cover moves up, or is left out at the top
      const hit = () => placed.find((q) => x < q.x + q.w + 1 && x + n * 6 + 1 > q.x && y < q.y + 9 && y + 9 > q.y);
      for (let k = 0, q = hit(); q && k < 6; k++, q = hit()) y = q.y - 9;
      if (y < 0 || hit()) continue;
      placed.push({ x, y, w: n * 6 });
      W.floatBoxes = placed;
      text(s, str, x + 1, y + 1, 0x05070d); text(s, str, x, y, rgb(fs.ramp[i], 6));
    }
  }

  return {
    surface,
    painter,
    get id() { return id; },
    /** The live sandbox (tests). */
    get world() { return W; },
    /** The damage numbers of the last picture, as boxes (tests). */
    get floatBoxes() { return (W && W.floatBoxes) || []; },
    set(next) {
      if (next === id && W) return;
      id = next; script = scriptFor(id); loops = 0;
      setup();
      // a still first picture is never empty: run up to just before the first press
      for (let i = 0; i < 18; i++) step();
    },
    tick(n) { if (W) for (let i = 0; i < n; i++) step(); },
    draw,
    info() { return W ? { id, t, loop: script.loop, loops, dealt: W.dealt, taken: W.taken, healed: W.healed, stunned: W.stunned, slowed: W.slowed, gear: W.gear.stats, arsenal: W.arsenal.stats.hits } : null; },
  };
}
