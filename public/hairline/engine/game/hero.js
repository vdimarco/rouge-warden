// The hero's combat state machine. It sits on the phys controller of the view (side or plan).
// The controller moves the body. This file decides what the body may do, and when a hit lands.
// States (hero.act): free, attack, parry, hurt, stun, flask, dead. Roll is the controller's state.

import { createSideController, createPlanController } from '../phys/index.js';
import { HERO, DAMAGE, heroDamage } from './damage.js';
import { setBox, setCircle } from './hit.js';

const DT = 1 / 60;
// How hard a blow is, 0 to 1, by the hit stop kind of its damage row.
export const STRENGTH = Object.freeze({ tiny: 0.2, light: 0.4, heavy: 0.7, kill: 1 });
// takeHit results.
export const MISS = 0, HIT = 1, PARRIED = 2, BLOCKED = 3;
const ATTACK_POSES = ['attack1', 'attack2', 'attack3'];
export const HERO_POSES = Object.freeze(['idle', 'run', 'jump', 'fall', 'roll', 'attack1', 'attack2', 'attack3', 'attack_up',
  'parry', 'block', 'hurt', 'stun', 'flask', 'death']);

export function createHero(G, opts = {}) {
  const side = G.view === 'side';
  let hpMax = opts.hp ?? HERO.hp;
  // Round 11: the side hero moves with HERO.move (momentum, a floatier jump). opts.params still wins.
  // Round 12: opts.abilities ({ cling }) are the relics of the side controller (game/quests.js, the Gecko Pads).
  const ctrl = side ? createSideController({ hp: hpMax, params: { ...HERO.move, ...(opts.params || {}) }, abilities: opts.abilities })
    : createPlanController({ hp: hpMax, params: opts.params });
  const st = ctrl.state;
  const inp = G.input;
  const run = G.run;

  const h = {
    id: 1, kind: 'hero', type: 'fiducial', team: 0, alive: true,
    x: 0, y: 0, px: 0, py: 0, cx: 0, cy: 0, vx: 0, vy: 0, facing: 1, facing8: 0, r: side ? 7 : 8, w: 14, h: 28,
    hp: hpMax, hpMax, pose: 'idle', phase: '', poseT: 0, state: 'free', act: 'free', t: 0,
    tell: 0, flash: 0, stop: 0, size: 1,
    combo: 0, chain: 0, comboT: 99, aimX: 1, aimY: 0, aimUp: false, swing: 0,
    lodgeT: 0, iframes: false, rolling: false, parrying: false, blocking: false, ground: false,
    // For the HUD and the views. Ticks left in the state, 0 when not in it. hitX, hitY: the unit direction of the
    // last blow that hurt (from the attacker to the hero). hitT: its tick.
    hurtLeft: 0, stunLeft: 0, slowLeft: 0, invuln: 0, hitX: 0, hitY: 0, hitT: 0,
    blinkLeft: 0,     // round 10: ticks of the blink after a hit (the safe time; not after a parry or a roll)
    hurt: { shape: side ? 0 : 1, x: 0, y: 0, w: 14, h: 28, r: 8, on: true },
    seen: new Int32Array(6), seenI: 0, ctrl,
    gain: 0, bossPhase: 0, cycles: 0, move: '',
    riposteT: 0, crit: false,   // ticks left to start a riposte after a parry; this swing is a riposte
    shotDef: opts.shotDef || DAMAGE.hero_shot,   // round 12: the bolt's damage row (the Arc Lens and the levels raise it)
    shotCool: 0, shotT: 99,     // round 11: ticks until the next bolt may fly; ticks since the last one (the muzzle flash)
  };
  let rel = false, rec = 0;
  let lockMove = false, lockJump = false, lockRoll = false;

  // The keys as a direction on the floor. In the solid room the floor is drawn turned 45 degrees (screen x = x - y,
  // screen y = (x + y) / 2), so a player's keys are turned back by the same angle: right moves right on the screen,
  // up moves up. inp.turn is set by the shell for a player in the solid room only; the bot steers in floor axes.
  const R = Math.SQRT1_2;
  function keyAxes() {
    const kx = (inp.held.right ? 1 : 0) - (inp.held.left ? 1 : 0);
    const ky = (inp.held.down ? 1 : 0) - (inp.held.up ? 1 : 0);
    if (side || !inp.turn) return [kx, ky];
    return [(kx + ky) * R, (ky - kx) * R];
  }

  // What the controller sees. The locks hide the buttons that the state does not allow.
  const shim = {
    axis(neg, pos) {
      if (lockMove) return 0;
      if (!side && inp.turn && (neg === 'left' || neg === 'up')) return keyAxes()[neg === 'left' ? 0 : 1];
      return (inp.held[pos] ? 1 : 0) - (inp.held[neg] ? 1 : 0);
    },
    down(a) {
      if (a === 'jump') return inp.held.jump && !lockJump;
      if (a === 'down') return inp.held.down && !lockMove;
      return !!inp.held[a];
    },
    pressed(a) { return a === 'jump' ? inp.pressed.jump && !lockJump : !!inp.pressed[a]; },
    buffered(a, n = 6) { return a === 'roll' ? !lockRoll && inp.age.roll < n : inp.age[a] < n; },
    consume(a) { const ok = inp.age[a] < 6; inp.age[a] = 1e9; return ok; },
  };

  const free = () => { h.act = 'free'; h.t = 0; h.parrying = false; h.blocking = false; };
  ctrl.events.on('jump', () => { if (h.act === 'attack') { free(); h.chain = 0; } G.emit('jump', h.x, h.y, h); });
  ctrl.events.on('hop', () => { if (h.act === 'attack') { free(); h.chain = 0; } G.emit('jump', h.x, h.y, h, null, 0, 'hop'); });
  ctrl.events.on('land', () => G.emit('land', h.x, h.y, h));

  function sync() {
    h.px = st.px; h.py = st.py; h.x = st.x; h.y = st.y; h.vx = st.vx; h.vy = st.vy;
    h.facing = st.facing; h.facing8 = st.facing8 || 0; h.ground = st.ground;
    h.cx = st.x; h.cy = side ? st.y - 14 : st.y;
    h.hp = st.hp; run.hp = st.hp; h.iframes = st.iframes; h.rolling = st.rolling;
    if (side) setBox(h.hurt, ctrl.box.x, ctrl.box.y, ctrl.box.w, ctrl.box.h);
    else setCircle(h.hurt, st.x, st.y, 8);
    h.hurtLeft = h.act === 'hurt' ? HERO.hurtStun - h.t : 0;
    h.stunLeft = h.act === 'stun' ? HERO.stunFrames - h.t : 0;
    h.slowLeft = h.lodgeT; h.invuln = st.hurtT > 0 ? st.hurtT : 0;
    run.hurtLeft = h.hurtLeft; run.stunLeft = h.stunLeft; run.slowLeft = h.slowLeft; run.invuln = h.invuln;
  }

  function startAttack(idx) {
    h.act = 'attack'; h.t = 0; h.combo = idx; h.swing = G.nextSerial();
    h.crit = h.riposteT > 0; h.riposteT = 0;
    inp.age.attack = 1e9;
    let [ax, ay] = keyAxes();
    // A left click swings toward the cursor: in the side view left or right of the hero, or up when the cursor is
    // well above the hero. Held keys win over the cursor.
    let up = side && !!inp.held.up;
    if (inp.aimAge <= HERO.aimTicks) {
      inp.aimAge = 1e9;
      const dx = inp.aimX - st.x, dy = inp.aimY - (side ? st.y - 14 : st.y);
      if (side) {
        if (!ax && Math.abs(dx) > 2) ax = Math.sign(dx);
        if (!up && dy < -HERO.aimUpPx && -dy > Math.abs(dx)) up = true;
      } else if (!ax && !ay && Math.hypot(dx, dy) > 2) { ax = dx; ay = dy; }
    }
    if (side) {
      if (ax) st.facing = Math.sign(ax);
      h.aimX = st.facing; h.aimY = 0; h.aimUp = up;
    } else {
      if (ax || ay) {
        const l = Math.hypot(ax, ay);
        h.aimX = ax / l; h.aimY = ay / l;
        st.facing8 = (((Math.round(Math.atan2(ay, ax) / (Math.PI / 4)) % 8) + 8) % 8);
        if (ax) st.facing = Math.sign(ax);
      } else {
        const a = (st.facing8 * Math.PI) / 4;
        h.aimX = Math.cos(a); h.aimY = Math.sin(a);
      }
      h.aimUp = false;
    }
    run.swings++;
    G.emit('attack', h.cx, h.cy, h, null, 0, HERO.attacks[idx].id);
  }
  // Round 11: a bolt from the needle. Side: the way the hero faces, up with up held, down with down held in the air.
  // Plan: the held keys, or the facing. The hero keeps moving; a bolt is no state of its own.
  function shotsInAir() {
    let n = 0;
    for (const e of G.entities) if (e.alive && e.kind === 'projectile' && e.owner === h) n++;
    return n;
  }
  function tryShoot() {
    const S = HERO.shot;
    if (h.shotCool > 0 || !(inp.age.shoot < 6) || shotsInAir() >= S.max) return;
    inp.age.shoot = 1e9;
    let dx, dy;
    if (side) {
      if (inp.held.up) { dx = 0; dy = -1; } else if (inp.held.down && !st.ground) { dx = 0; dy = 1; } else { dx = st.facing; dy = 0; }
    } else {
      const [kx, ky] = keyAxes();
      if (kx || ky) { const l = Math.hypot(kx, ky); dx = kx / l; dy = ky / l; } else { const a = (st.facing8 * Math.PI) / 4; dx = Math.cos(a); dy = Math.sin(a); }
    }
    const x = st.x + dx * 10, y = (side ? st.y - 16 : st.y) + dy * 10;
    G.shoot(h, 'bolt', h.shotDef, x, y, dx * S.speed, dy * S.speed, 0, S.life, S.r);
    h.shotCool = S.cool; h.shotT = 0; run.shots++;
  }

  function startParry() {
    h.act = 'parry'; h.t = 0; h.chain = 0; rel = false; rec = 0; h.parrying = true;
    inp.age.parry = 1e9;
    G.emit('guard', h.cx, h.cy, h);
  }

  function stepAttack() {
    const A = HERO.attacks[h.combo], t = h.t;
    if (t === A.windup) G.emit('swing', h.cx, h.cy, h, null, 0, A.id);
    if (t >= A.windup && t < A.windup + A.active) {
      // The lunge: a short step forward on the active frames. In the air the hero keeps its own speed.
      if (side) { if (st.ground && !h.aimUp) st.vx = h.aimX * A.lunge; }
      else { st.vx = h.aimX * A.lunge; st.vy = h.aimY * A.lunge; }
      const hb = G.hits.add(h, 0, h.crit ? DAMAGE.hero_heavy3 : DAMAGE[A.id], heroDamage(A.id, run.stats) * (h.crit ? HERO.riposte : 1), h.swing);
      if (!side) setCircle(hb, st.x + h.aimX * A.off, st.y + h.aimY * A.off, A.r);
      else if (h.aimUp) setBox(hb, st.x - 13, st.y - 62, 26, 40);
      else setBox(hb, h.aimX > 0 ? st.x - 2 : st.x - A.reach, st.y - HERO.swingTop, A.reach + 2, HERO.swingTop + 2);
    }
    const rt = t - A.windup - A.active;
    if (rt >= 0) {
      if (rt === 0) { h.comboT = 0; h.chain = h.combo < 2 ? h.combo + 1 : 0; }
      if (rt >= HERO.rollCancelFrom && inp.age.parry < 6) { startParry(); return; }
      if (rt >= HERO.chainFrom && h.chain > 0 && inp.age.attack < 6) { startAttack(h.chain); stepAttack(); return; }
      if (rt >= A.recover) { free(); return; }
    }
    h.t++;
  }

  function stepParry() {
    h.t++;
    h.parrying = h.t < HERO.parryWindow;      // the press tick was frame 1 of the window
    h.blocking = false;
    if (h.parrying) return;
    if (inp.held.parry && !rel) { h.blocking = true; return; }
    rel = true;
    if (++rec > HERO.parryRecover) free();
  }

  function tryActions() {
    if (st.rolling) return;
    if (h.comboT > HERO.comboWindow) h.chain = 0;
    if (inp.age.parry < 6) startParry();
    else if (inp.age.attack < 6) { startAttack(h.chain); stepAttack(); }   // the press tick is wind-up frame 1
    else if (inp.pressed.heal && run.flasks > 0 && st.hp < hpMax && (!side || st.ground)) {
      h.act = 'flask'; h.t = 0; h.chain = 0;
      G.emit('flask', h.cx, h.cy, h, null, 0, 'start');
    }
  }

  function pose() {
    let p = 'idle', ph = '';
    if (h.act === 'dead') p = 'death';
    else if (h.act === 'hurt') p = 'hurt';
    else if (h.act === 'stun') p = 'stun';
    else if (st.rolling) p = 'roll';
    else if (h.act === 'attack') {
      const A = HERO.attacks[h.combo];
      p = h.aimUp ? 'attack_up' : ATTACK_POSES[h.combo];
      ph = h.t <= A.windup ? 'windup' : h.t <= A.windup + A.active ? 'active' : 'recover';
    } else if (h.act === 'parry') { p = h.blocking ? 'block' : 'parry'; ph = h.parrying ? 'active' : h.blocking ? 'hold' : 'recover'; }
    else if (h.act === 'flask') p = 'flask';
    else if (side && !st.ground) p = st.vy < 0 ? 'jump' : 'fall';
    else if (Math.hypot(st.vx, side ? 0 : st.vy) > 12) p = 'run';
    if (p !== h.pose || ph !== h.phase) { h.pose = p; h.phase = ph; h.poseT = 0; } else h.poseT++;
    h.state = h.act;
  }

  h.spawn = (x, y) => { ctrl.spawn(x, y); st.hp = hpMax; free(); h.alive = true; sync(); pose(); };

  h.update = () => {
    if (h.stop > 0) { h.stop--; h.px = h.x; h.py = h.y; st.px = st.x; st.py = st.y; return; }
    if (h.flash > 0) h.flash--;
    if (h.lodgeT > 0 && --h.lodgeT === 0) G.emit('shake_off', h.cx, h.cy, h);
    ctrl.moveMul = h.lodgeT > 0 ? HERO.lodgeSlow : 1;
    if (h.comboT < 99) h.comboT++;
    if (h.riposteT > 0) h.riposteT--;
    if (h.blinkLeft > 0) h.blinkLeft--;
    if (h.shotCool > 0) h.shotCool--;
    if (h.shotT < 99) h.shotT++;

    if (h.act === 'free' && !st.rolling) tryShoot();
    if (h.act === 'free') tryActions();
    else if (h.act === 'attack') stepAttack();
    else if (h.act === 'parry') stepParry();
    else if (h.act === 'hurt') { if (++h.t >= HERO.hurtStun) free(); }
    else if (h.act === 'stun') { if (++h.t >= HERO.stunFrames) free(); }
    else if (h.act === 'flask') {
      h.t++;
      if (h.t === HERO.flaskAt) {
        run.flasks--;
        st.hp = Math.min(hpMax, st.hp + HERO.flaskHeal);
        G.emit('flask', h.cx, h.cy, h, null, HERO.flaskHeal, 'heal');
      }
      if (h.t >= HERO.flaskFrames) free();
    } else if (h.act === 'dead') {
      if (++h.t === HERO.deathFrames) G.endRun('dead');
    }

    const a = h.act, atk = a === 'attack';
    const A = HERO.attacks[h.combo];
    const rt = atk ? h.t - A.windup - A.active : -1;
    const hard = a === 'dead' || a === 'hurt' || a === 'stun';
    lockMove = hard || a === 'parry' || a === 'flask' || (atk && (!side || st.ground));
    lockJump = hard || a === 'parry' || a === 'flask' || (atk && rt < HERO.jumpCancelFrom);
    lockRoll = hard || (a === 'parry' && h.parrying) || (atk && rt < HERO.rollCancelFrom);

    const was = st.rolling;
    ctrl.step(shim, G.world, DT);
    if (st.rolling && !was) {
      free(); h.chain = 0; run.rolls++;
      if (h.lodgeT > 0) { h.lodgeT = 0; G.emit('shake_off', st.x, st.y, h); }
      G.emit('roll', st.x, st.y, h);
    }
    if (st.hazard && a !== 'dead' && st.hurtT === 0) h.applyDamage(8, st.x - st.facing, st.y, false);
    sync(); pose();
  };

  // Take Integrity off and start the hurt state. fromX, fromY: where the hit came from.
  h.applyDamage = (amount, fromX, fromY, blocked) => {
    st.hp -= amount; st.hurtT = HERO.hurtIframes; st.iframes = true; h.blinkLeft = HERO.hurtIframes;
    h.invuln = st.hurtT; run.invuln = st.hurtT;
    h.flash = 8; run.damageTaken += amount;
    h.hp = st.hp; run.hp = st.hp;
    if (st.hp <= 0) {
      st.hp = 0; h.hp = 0; run.hp = 0;
      h.act = 'dead'; h.t = 0; h.parrying = false; h.blocking = false; h.hurt.on = false; h.alive = false;
      st.vx = 0; if (!side) st.vy = 0;
      G.emit('hero:death', h.cx, h.cy, h);
      pose();
      return;
    }
    if (blocked) { sync(); return; }
    h.act = 'hurt'; h.t = 0; h.chain = 0; h.parrying = false; h.blocking = false;
    const dx = h.cx - fromX, dy = h.cy - fromY, l = Math.hypot(dx, dy) || 1;
    if (side) { st.vx = (dx >= 0 ? 1 : -1) * HERO.knockX; st.vy = HERO.knockY; }
    else { st.vx = (dx / l) * 180; st.vy = (dy / l) * 180; }
    h.hurtLeft = HERO.hurtStun; run.hurtLeft = HERO.hurtStun;
    pose();                 // the pose changes on the hit tick, also in hit stop
  };

  // An enemy hit box touched the hero. Returns MISS, HIT, PARRIED or BLOCKED.
  // by: the entity that hit (an enemy, a shot or a zone); the 'hurt' event names it in target.
  h.takeHit = (def, amount, fromX, fromY, by = null) => {
    if (h.act === 'dead') return MISS;
    if (h.parrying && def.parry) {
      run.parries++;
      free(); st.hurtT = HERO.parryIframes; st.iframes = true;
      // Face the blow, so the mirror is drawn on the side it came from, and open the riposte.
      if (side && Math.abs(fromX - st.x) > 1) st.facing = fromX > st.x ? 1 : -1;
      h.riposteT = HERO.riposteTicks;
      G.emit('parry', h.cx, h.cy, h);
      pose();
      return PARRIED;
    }
    if (st.hurtT > 0) return MISS;
    if (def.roll && st.iframes) {
      if (st.rolling) { run.dodges++; G.emit('dodge', h.cx, h.cy, h); }
      return MISS;
    }
    const blocked = h.blocking && def.parry;
    if (blocked) { amount *= HERO.blockTake; run.blocks++; G.emit('block', h.cx, h.cy, h, null, amount); }
    // The direction of the blow, and the point on the body where it lands.
    let ux = h.cx - fromX, uy = h.cy - fromY;
    const ul = Math.hypot(ux, uy);
    if (ul > 1e-6) { ux /= ul; uy /= ul; } else { ux = -h.facing; uy = 0; }
    const rr = Math.min(side ? 7 : 8, ul);
    h.hitX = ux; h.hitY = uy; h.hitT = G.tick;
    h.applyDamage(amount, fromX, fromY, blocked);
    G.emit('hurt', h.cx, h.cy, h, by, amount, blocked ? 'blocked' : '', h.cx - ux * rr, h.cy - uy * rr, ux, uy,
      h.act === 'dead' ? STRENGTH.kill : blocked ? STRENGTH.tiny : STRENGTH[def.stop] || STRENGTH.light);
    return blocked ? BLOCKED : HIT;
  };

  h.stun = (ticks) => {
    if (h.act === 'dead') return;
    h.act = 'stun'; h.t = HERO.stunFrames - ticks; h.chain = 0;
    st.vx = 0; if (!side) st.vy = 0;
    h.stunLeft = ticks; run.stunLeft = ticks; h.hurtLeft = 0; run.hurtLeft = 0;
    G.emit('stun', h.cx, h.cy, h, null, ticks);
    pose();
  };
  h.lodge = () => { h.lodgeT = HERO.lodgeFrames; h.slowLeft = h.lodgeT; run.slowLeft = h.lodgeT; G.emit('lodge', h.cx, h.cy, h, null, h.lodgeT); };
  h.heal = (n) => { st.hp = Math.min(hpMax, st.hp + n); sync(); };
  // Round 12: a new most (a level up or a relic). full: health to the new most too.
  h.setHpMax = (n, full = false) => { hpMax = n; h.hpMax = n; run.hpMax = n; if (full) st.hp = n; else st.hp = Math.min(st.hp, n); sync(); };

  return h;
}
