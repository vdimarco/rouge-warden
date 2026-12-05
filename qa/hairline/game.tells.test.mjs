// Round 6 fight rules: the attack token, the tell records, the hit and kill event data, the hero's hurt and stun
// states. Run: node qa/hairline/game.tells.test.mjs
import assert from 'node:assert/strict';
import {
  createGame, createBot, ENEMIES, BOSS, DAMAGE, HERO, TOKEN, STRENGTH, TELL_SHAPES, TELL_LAST,
} from '../../public/hairline/engine/game/index.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const VIEWS = ['side', 'plan'];
const TYPES = ['killer_particle', 'via_void', 'seu_strike', 'hot_carrier'];
const safe = (g) => { g.hero.ctrl.state.hp = HERO.hp; };
const pack = (view, types = TYPES) => types.map((type, i) => ({ type, x: 170 + i * 55, y: view === 'side' ? 180 : 70 + i * 45 }));
const winding = (g) => g.entities.filter((e) => (e.kind === 'enemy' || e.kind === 'boss') && e.state === 'windup' && e.move !== 'latch');
const holding = (g) => g.entities.filter((e) => (e.kind === 'enemy' || e.kind === 'boss') && e.move !== 'latch'
  && (e.state === 'windup' || (e.type === 'seu_strike' && e.state === 'attack')));

t('the token numbers are the rule of the review: one wind-up, 30 ticks apart, none in the first 90 ticks', () => {
  assert.deepEqual({ ...TOKEN }, { max: 1, gap: 30, grace: 90 });
  const g = createGame({ seed: 1, view: 'plan' });
  assert.equal(g.token.max, 1); assert.equal(g.token.gap, 30); assert.equal(g.token.grace, 90);
});

for (const view of VIEWS) {
  t(`${view}: no enemy winds up in the first 90 ticks in a room`, () => {
    for (let seed = 1; seed <= 6; seed++) {
      const g = createGame({ seed, view, enemies: pack(view), spawn: view === 'side' ? { x: 200, y: 256 } : { x: 200, y: 136 } });
      let first = 0;
      for (let i = 0; i < 400 && !first; i++) {
        safe(g);
        for (const ev of g.step({})) if (ev.type === 'telegraph') first = ev.tick;
        if (g.tick <= TOKEN.grace) { assert.equal(winding(g).length, 0, 'tick ' + g.tick); assert.equal(g.tells.length, 0, 'no tell at tick ' + g.tick); }
      }
      assert.ok(first > TOKEN.grace, 'seed ' + seed + ': first wind-up at ' + first);
      assert.ok(first < 400, 'seed ' + seed + ': a wind-up does come');
    }
  });

  t(`${view}: one wind-up at a time, and 30 ticks or more between two`, () => {
    let starts = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const g = createGame({ seed, view, enemies: [...pack(view), ...pack(view).map((e) => ({ ...e, x: e.x + 30, y: e.y + 12 }))] });
      const bot = createBot({ skill: 0.5, seed });
      let lastBusy = -1e9, holder = 0;
      for (let i = 0; i < 2400 && g.run.status === 'playing'; i++) {
        safe(g);
        g.step(seed % 2 ? bot.act(g) : {});
        const w = winding(g), h = holding(g);
        assert.ok(w.length <= 1, `seed ${seed} tick ${g.tick}: ${w.map((e) => e.type).join()} wind up together`);
        assert.ok(h.length <= 1, `seed ${seed} tick ${g.tick}: two hold the token`);
        assert.ok(g.token.held <= 1);
        if (h.length) {
          if (h[0].id !== holder) {
            assert.ok(g.tick - lastBusy > TOKEN.gap, `seed ${seed} tick ${g.tick}: ${h[0].type} starts ${g.tick - lastBusy} ticks after the last wind-up`);
            holder = h[0].id; starts++;
          }
          lastBusy = g.tick;
        } else holder = 0;
      }
    }
    assert.ok(starts > 40, 'wind-ups seen: ' + starts);
  });

  t(`${view}: the token goes round: each of three enemies gets its turn`, () => {
    for (const type of ['killer_particle', 'hot_carrier', 'seu_strike']) {
      const g = createGame({ seed: 4, view, enemies: [0, 1, 2].map((i) => ({ type, x: 250 + i * 40, y: view === 'side' ? 200 : 90 + i * 40 })), spawn: view === 'side' ? { x: 200, y: 256 } : { x: 200, y: 136 } });
      const turns = new Map();
      for (let i = 0; i < 1500; i++) {
        safe(g);
        for (const ev of g.step({})) if (ev.type === 'telegraph') turns.set(ev.id, (turns.get(ev.id) || 0) + 1);
      }
      assert.equal(turns.size, 3, type + ': ' + [...turns].join(' '));
      const c = [...turns.values()];
      assert.ok(Math.max(...c) <= Math.min(...c) * 3 + 3, type + ' turns ' + c.join());
    }
  });

  t(`${view}: a holder that dies gives the token back; the next wind-up still waits 30 ticks`, () => {
    const g = createGame({ seed: 9, view, enemies: [0, 1].map((i) => ({ type: 'killer_particle', x: 260 + i * 30, y: view === 'side' ? 220 : 120 + i * 30 })), spawn: view === 'side' ? { x: 200, y: 256 } : { x: 200, y: 136 } });
    let a = null;
    for (let i = 0; i < 600 && !a; i++) { safe(g); g.step({}); a = winding(g)[0] || null; }
    assert.ok(a, 'a wind-up started');
    assert.equal(g.damage(a, 'hero_heavy3', 999), 2);
    const died = g.tick;
    g.step({});
    assert.equal(g.token.held, 0);
    let next = 0;
    for (let i = 0; i < 300 && !next; i++) { safe(g); for (const ev of g.step({})) if (ev.type === 'telegraph') next = ev.tick; }
    assert.ok(next - died >= TOKEN.gap, 'next wind-up after ' + (next - died) + ' ticks');
  });

  t(`${view}: windups: 2 lets two enemies wind up, still 30 ticks apart`, () => {
    // An SEU string holds its token for about 130 ticks, so a second enemy starts inside it.
    const g = createGame({ seed: 5, view, windups: 2, enemies: [...pack(view), ...pack(view).map((e) => ({ ...e, x: e.x + 30, y: e.y + 12 }))], spawn: view === 'side' ? { x: 230, y: 256 } : { x: 230, y: 136 } });
    let two = 0, last = -1e9;
    for (let i = 0; i < 2400; i++) {
      safe(g);
      for (const ev of g.step({})) if (ev.type === 'telegraph' && ev.kind !== 'seu_mark') { assert.ok(ev.tick - last >= TOKEN.gap, 'starts ' + (ev.tick - last) + ' apart'); last = ev.tick; }
      const h = holding(g).length;
      assert.ok(h <= 2); if (h === 2) two++;
    }
    assert.ok(two > 0, 'two at once was seen');
  });

  t(`${view}: Latch-up and its adds share the token; only the latch ignores it`, () => {
    const g = createGame({ seed: 12, view, boss: true, enemies: [{ type: 'hot_carrier', x: 120, y: view === 'side' ? 200 : 60 }, { type: 'killer_particle', x: 330, y: view === 'side' ? 200 : 200 }] });
    const b = g.boss.e;
    const who = new Set();
    for (let i = 0; i < 2400; i++) {
      safe(g); if (b.gain > 0.6) b.gain = 0.1;
      for (const ev of g.step({})) if (ev.type === 'telegraph') who.add(ev.src);
      assert.ok(holding(g).length <= 1, 'tick ' + g.tick);
    }
    assert.ok(who.has('latchup') && who.size >= 2, [...who].join());
    // The latch is forced by the gain: it starts while another enemy holds the token.
    const g2 = createGame({ seed: 12, view, boss: true, enemies: [{ type: 'killer_particle', x: 150, y: view === 'side' ? 240 : 136 }], spawn: view === 'side' ? { x: 100, y: 256 } : { x: 100, y: 136 } });
    const b2 = g2.boss.e;
    let ok = false;
    for (let i = 0; i < 900 && !ok; i++) {
      safe(g2);
      const w = g2.entities.find((e) => e.type === 'killer_particle' && e.state === 'windup');
      if (w && b2.state === 'idle') b2.gain = 1;
      g2.step({});
      ok = b2.state === 'windup' && b2.move === 'latch' && g2.token.held === 1;
    }
    assert.ok(ok, 'the latch wind-up ran beside a held token');
  });

  t(`${view}: every wind-up has a tell record that counts down to the attack and turns white on the last ${TELL_LAST} ticks`, () => {
    const seen = new Set();
    for (let seed = 1; seed <= 5; seed++) {
      const g = createGame({ seed, view, enemies: pack(view), spawn: view === 'side' ? { x: 230, y: 256 } : { x: 230, y: 136 } });
      const due = new Map();                 // tell id -> the tick the attack goes live
      for (let i = 0; i < 2000; i++) {
        safe(g);
        const evs = g.step({});
        for (const ev of evs) {
          if (ev.type !== 'telegraph') continue;
          const id = ev.target || ev.id;
          assert.ok(ev.tell, 'the telegraph carries its tell: ' + ev.kind);
          assert.equal(ev.tell.id, id); assert.equal(ev.tell.age, 0); assert.equal(ev.tell.total, ev.amount); assert.equal(ev.tell.left, ev.amount);
          assert.equal(ev.tell.owner, ev.id);
          due.set(id, ev.tick + ev.amount);
        }
        for (const e of g.entities) {
          if (e.kind === 'enemy' && e.state === 'windup' && e.type !== 'seu_strike') assert.ok(g.tells.some((r) => r.id === e.id), e.type + ' winds up with no tell');
          if (e.type === 'seu_mark') assert.ok(g.tells.some((r) => r.id === e.id), 'a mark with no tell');
        }
        for (const r of g.tells) {
          assert.ok(TELL_SHAPES.includes(r.shape), r.shape);
          for (const k of ['x', 'y', 'r', 'r0', 'w', 'h', 'x2', 'y2', 'a', 'left', 'total', 'age', 'k']) assert.ok(Number.isFinite(r[k]), r.src + '.' + k);
          if (r.live) { assert.equal(r.left, 0); assert.equal(r.last, false); seen.add(r.src + ':live'); continue; }
          seen.add(r.src + ':' + r.shape);
          assert.ok(due.has(r.id), 'a tell with no telegraph: ' + r.src);
          assert.equal(r.left, due.get(r.id) - g.tick, `${r.src} at tick ${g.tick}`);
          assert.equal(r.age + r.left, r.total);
          assert.equal(r.last, r.left <= TELL_LAST);
          assert.ok(r.k >= 0 && r.k < 1);
        }
        // The attack goes live on the tick the tell said.
        for (const ev of evs) {
          if (ev.type === 'attack' && ev.id !== 1 && ev.src !== 'seu_strike') assert.equal(due.get(ev.id), ev.tick, ev.src + ' attack');
          if (ev.type === 'strike') assert.equal(due.get(ev.target), ev.tick, 'strike');
          if (ev.type === 'pit:open') assert.equal(due.get(ev.id), ev.tick, 'pit');
        }
      }
    }
    const line = 'line', area = view === 'side' ? 'box' : 'disc';
    for (const k of ['killer_particle:' + line, 'hot_carrier:' + line, 'via_void:' + area, 'seu_mark:' + area, 'via_void:live', 'seu_mark:live']) assert.ok(seen.has(k), 'saw ' + k + ' in ' + [...seen].join(' '));
  });

  t(`${view}: a dash tell is the line of the dash: it follows the hero until the lock frame, then the dash runs along it`, () => {
    for (const [type, K, speed, ticks] of [['killer_particle', ENEMIES.killer_particle, ENEMIES.killer_particle.dash, ENEMIES.killer_particle.dashTicks], ['hot_carrier', ENEMIES.hot_carrier, ENEMIES.hot_carrier.dart, ENEMIES.hot_carrier.dartTicks]]) {
      const g = createGame({ seed: 3, view, enemies: [{ type, x: 300, y: view === 'side' ? 236 : 136 }], spawn: view === 'side' ? { x: 220, y: 256 } : { x: 220, y: 136 } });
      let rec = null, e = null, locked = null;
      for (let i = 0; i < 900; i++) {
        safe(g); g.step({});
        e = g.entities.find((x) => x.type === type);
        if (e && e.state === 'windup') {
          rec = g.tells.find((r) => r.id === e.id);
          assert.equal(rec.shape, 'line'); assert.equal(rec.w, K.r + 1);
          assert.equal(rec.locked, e.t > K.lockAt);
          const len = Math.hypot(rec.x2 - rec.x, rec.y2 - rec.y);
          assert.ok(len <= speed * ticks / 60 + 1e-6 && len > 20, 'length ' + len);
          const ux = (rec.x2 - rec.x) / len, uy = (rec.y2 - rec.y) / len;
          const hx = g.hero.cx - e.x, hy = g.hero.cy - e.y, hl = Math.hypot(hx, hy);
          if (!rec.locked) assert.ok(ux * hx / hl + uy * hy / hl > 0.999, 'the open line points at the hero');
          if (rec.left === 1) locked = { ux, uy, x: e.x, y: e.y };
        } else if (locked && e && e.state === 'attack') {
          const l = Math.hypot(e.vx, e.vy);
          assert.ok(e.vx / l * locked.ux + e.vy / l * locked.uy > 0.9999, 'the dash runs along the locked line');
          break;
        }
      }
      assert.ok(locked, type + ': a locked line was seen');
    }
  });

  t(`${view}: no blow from a zone or a dash lands without a tell`, () => {
    let blows = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const g = createGame({ seed, view, boss: seed > 3, enemies: seed > 3 ? [] : pack(view) });
      const bot = createBot({ skill: 0.25, seed });
      const told = new Map();              // entity id -> the last tick it had a tell
      const prev = new Map();              // live records of the tick before, by id
      for (let i = 0; i < 3000 && g.run.status === 'playing'; i++) {
        safe(g); if (g.boss && g.boss.e.gain > 0.9 && seed === 4) g.boss.e.gain = 0.2;
        const evs = g.step(bot.act(g));
        for (const ev of evs) {
          if (ev.type !== 'hurt' || !ev.target) continue;
          const o = g.entities.find((e) => e.id === ev.target);
          if (!o) continue;
          if (o.kind === 'zone') { assert.ok(prev.has(o.id) || g.tells.some((r) => r.id === o.id && r.live), `${o.type} hit with no live tell (seed ${seed}, tick ${g.tick})`); blows++; }
          else if (o.kind === 'enemy' && o.type !== 'via_void') { assert.ok(g.tick - (told.get(o.id) ?? -1e9) < 80, `${o.type} hit with no tell before it`); blows++; }
          else if (o.type === 'via_void') { assert.ok(g.tick - (told.get(o.id) ?? -1e9) < 3, 'the pit hit with no live tell'); blows++; }
        }
        prev.clear();
        for (const r of g.tells) { told.set(r.id, g.tick); if (r.live) prev.set(r.id, r); }
      }
    }
    assert.ok(blows > 10, 'blows checked: ' + blows);
  });

  t(`${view}: Latch-up tells: the vent shape before each ring, the sweep line, the volley line, the latch area`, () => {
    const g = createGame({ seed: 31, view, boss: true, spawn: view === 'side' ? { x: 60, y: 256 } : { x: 60, y: 136 } });
    const b = g.boss.e, S = g.boss;
    const seen = new Set();
    let ringsDue = [];
    const toFloor = () => { for (let k = 0; k < 400 && g.damage(b, 'hero_heavy3') === 1 && b.hp > BOSS.floors[b.bossPhase - 1] * b.hpMax + 0.5; k++); };
    let want = 'rings', since = 0;
    for (let i = 0; i < 9000 && want; i++) {
      safe(g);
      // Phase by phase: see the new move, then take the phase to its floor, let it latch and cycle the power.
      if (seen.has(want) && b.state === 'idle' && g.tick - since > 200) {
        if (b.bossPhase === 3) want = '';
        else { toFloor(); b.gain = 1; want = 'latch'; }
      }
      if (want !== 'latch' && b.state === 'idle' && b.gain > 0.5) b.gain = 0.1;
      const evs = g.step({});
      if (b.state === 'latched' && S.switches[0].state === 'live') {
        g.damage(S.switches[0], 'hero_light1'); g.damage(b, 'hero_light1');
        want = b.bossPhase === 2 ? 'sweep' : 'volley'; since = g.tick;
      }
      const r = g.tells.find((x) => x.id === b.id);
      if (b.state === 'windup') {
        assert.ok(r, 'boss wind-up with no tell: ' + b.move);
        assert.equal(r.move, b.move); assert.equal(r.src, 'latchup');
        seen.add(b.move);
        if (view === 'plan') {
          if (b.move === 'rings') { assert.equal(r.shape, 'disc'); assert.equal(r.r, BOSS.ringDisc); assert.equal(r.x, S.cx); assert.equal(r.y, S.cy); }
          if (b.move === 'latch') { assert.equal(r.shape, 'disc'); assert.equal(r.r, BOSS.column); }
          if (b.move === 'sweep') { assert.equal(r.shape, 'line'); assert.ok(r.turn === 1 || r.turn === -1); assert.equal(r.w, BOSS.sweepWidth); }
          if (b.move === 'volley') { assert.equal(r.shape, 'line'); const l = Math.hypot(r.x2 - r.x, r.y2 - r.y); assert.ok(((r.x2 - r.x) * (g.hero.cx - b.x) + (r.y2 - r.y) * (g.hero.cy - b.y)) / (l * Math.hypot(g.hero.cx - b.x, g.hero.cy - b.y)) > 0.999, 'it points at the hero'); }
        } else assert.equal(r.shape, b.move === 'volley' ? 'line' : 'box');
        assert.equal(r.left + r.age, r.total);
      }
      // The sweep zone starts on the line that the tell showed, and turns the way it said.
      for (const ev of evs) if (ev.type === 'shot' && ev.kind === 'sweep' && view === 'plan') {
        const z = g.entities.find((x) => x.type === 'sweep');
        assert.ok(Math.abs(Math.cos(z.a) - Math.cos(b.tx)) < 1e-9 && Math.abs(Math.sin(z.a) - Math.sin(b.tx)) < 1e-9); assert.equal(z.b, b.ty);
        seen.add('sweep:zone');
      }
      // Between the rings of one string the vent counts down to the next ring.
      for (const ev of evs) if (ev.type === 'shot' && ev.kind === 'ring') ringsDue.push(ev.tick);
      if (b.state === 'attack' && b.move === 'rings' && r) { assert.ok(r.left >= 1 && r.left <= BOSS.ringGap); ringsDue.push(-(g.tick + r.left)); }
    }
    for (const k of ['rings', 'sweep', 'volley', 'latch']) assert.ok(seen.has(k), 'saw ' + k + ': ' + [...seen].join());
    // Each count down ended on a ring.
    const shots = new Set(ringsDue.filter((x) => x > 0));
    const promised = ringsDue.filter((x) => x < 0).map((x) => -x);
    assert.ok(promised.length > 50);
    for (const p of promised) assert.ok(shots.has(p), 'a ring was promised for tick ' + p);
  });
}

t('plan: a Latch-up ring gives its band every tick: outer radius, inner radius and width, and it hits only inside the band', () => {
  assert.equal(BOSS.ringThick, 4, 'the band is 4 px: what is drawn is what hits');
  for (const d of [60, 110, 170]) {
    const g = createGame({ seed: 2, view: 'plan', boss: true, spawn: { x: 240 - d, y: 136 } });
    const b = g.boss.e;
    let hit = null, rows = 0, lastR = 0, id = 0;
    for (let i = 0; i < 400 && !hit; i++) {
      const hp = g.hero.hp;
      const evs = g.step({});
      const rec = g.tells.filter((r) => r.shape === 'ring');
      const zones = g.entities.filter((e) => e.type === 'ring');
      assert.equal(rec.length, zones.length, 'one record per ring');
      for (const r of rec) {
        const z = zones.find((e) => e.id === r.id);
        assert.equal(r.live, true); assert.equal(r.src, 'ring'); assert.equal(r.owner, b.id);
        assert.equal(r.x, g.boss.cx); assert.equal(r.y, g.boss.cy);
        assert.equal(r.r, z.r); assert.equal(r.r0, z.r0); assert.equal(r.w, r.r - r.r0);
        if (r.r > BOSS.ringDisc) assert.ok(Math.abs(r.w - BOSS.ringThick) < 1e-9, 'band width ' + r.w); else assert.equal(r.r0, 0, 'it starts as a full disc at the vent');
        if (r.id === id) assert.ok(Math.abs(r.r - lastR - BOSS.ringSpeed / 60) < 1e-9, 'it grows ' + BOSS.ringSpeed / 60 + ' px a tick');
        if (!id || r.id === id) { id = r.id; lastR = r.r; }
        rows++;
      }
      if (g.hero.hp < hp) {
        const ev = evs.find((x) => x.type === 'hurt');
        const r = rec.find((x) => x.id === ev.target);
        assert.ok(r, 'the ring that hit has a record on that tick');
        // The hero is a circle of 8 px. It was struck where its circle met the band.
        const dist = Math.hypot(g.hero.px - r.x, g.hero.py - r.y);
        assert.ok(dist - 8 < r.r && dist + 8 > r.r0, `hit at ${dist.toFixed(1)} with the band ${r.r0.toFixed(1)} to ${r.r.toFixed(1)}`);
        assert.ok(r.r - 8 - BOSS.ringSpeed / 60 <= dist, 'not before the band reached the body');
        hit = r;
      }
    }
    assert.ok(hit, 'the ring hit at ' + d + ' px'); assert.ok(rows > 5);
  }
});

t('plan: the middle of the vent is not a safe place: the ring starts as a disc', () => {
  const g = createGame({ seed: 2, view: 'plan', boss: true, spawn: { x: 240, y: 136 } });
  let hurt = false;
  for (let i = 0; i < 300 && !hurt; i++) hurt = g.step({}).some((e) => e.type === 'hurt');
  assert.ok(hurt, 'a hero that stands on the vent is hit by the first ring');
});

t('tell records are pooled: a long fight makes no new record after the first seconds', () => {
  const g = createGame({ seed: 8, view: 'plan', boss: true, enemies: pack('plan') });
  const bot = createBot({ skill: 0.9, seed: 8 });
  const all = new Set();
  let most = 0;
  for (let i = 0; i < 4000 && g.run.status === 'playing'; i++) { safe(g); g.step(bot.act(g)); for (const r of g.tells) all.add(r); most = Math.max(most, g.tells.length); }
  assert.ok(most >= 2, 'tells seen at once: ' + most);
  assert.equal(all.size, most, 'records are used again');
  const list = g.tells;
  g.step({});
  assert.equal(g.tells, list, 'the list is the same array on every step');
});

for (const view of VIEWS) {
  t(`${view}: a hit event carries the contact point, the direction and the strength`, () => {
    const g = createGame({ seed: 6, view, enemies: [{ type: 'via_void', x: 250, y: view === 'side' ? 250 : 136 }], spawn: view === 'side' ? { x: 228, y: 256 } : { x: 228, y: 136 } });
    const e = g.entities.find((x) => x.type === 'via_void');
    const hits = [];
    let kill = null, drops = 0, cells = 0;
    for (let i = 0; i < 900 && !kill; i++) {
      safe(g);
      if (g.hero.act === 'free' && g.hero.x > 232) g.hero.ctrl.spawn(228, view === 'side' ? 256 : 136);     // the lunge carries it past: put it back
      for (const ev of g.step({ attack: i > 35 && i % 2 === 0 })) {
        if (ev.type === 'hit') hits.push({ ...ev, ex: e.hurt.x, ey: e.hurt.y, er: e.hurt.r, hx: g.hero.cx, hy: g.hero.cy });
        if (ev.type === 'kill') kill = { ...ev };
        if (kill && ev.type === 'drop') { if (ev.kind === 'scrap') drops++; else if (ev.kind === 'cell') cells++; }   // a heart is neither
      }
    }
    assert.ok(hits.length >= 2 && kill, 'hits ' + hits.length);
    for (const h of hits) {
      assert.equal(h.target, e.id); assert.equal(h.id, 1);
      assert.ok(Math.abs(Math.hypot(h.dx, h.dy) - 1) < 1e-9, 'a unit direction');
      const el = Math.hypot(h.ex - h.hx, h.ey - h.hy);
      assert.ok((h.dx * (h.ex - h.hx) + h.dy * (h.ey - h.hy)) / el > 0.999, 'from the hero to the enemy');
      // On the hurt circle, on the hero's side. A hero that stands inside the circle strikes where it stands.
      assert.ok(Math.abs(Math.hypot(h.cx - h.ex, h.cy - h.ey) - Math.min(h.er, el)) < 1e-6, 'the contact point is on the hurt circle');
      assert.ok(Math.hypot(h.cx - h.hx, h.cy - h.hy) <= el + 1e-9, 'on the side of the hero');
      assert.ok(h.strength === STRENGTH.light || h.strength === STRENGTH.heavy, 'strength ' + h.strength);
      assert.equal(h.strength, h.amount >= DAMAGE.hero_heavy3.amount ? STRENGTH.heavy : STRENGTH.light);
      assert.equal(h.x, e.x, 'x, y stay the centre of the enemy'); assert.equal(h.y, e.y);
    }
    // The kill: full strength, and the count of scrap and cells that fall on the same tick.
    assert.equal(kill.strength, STRENGTH.kill); assert.equal(kill.kind, 'via_void');
    assert.ok(Math.abs(Math.hypot(kill.dx, kill.dy) - 1) < 1e-9);
    assert.ok(kill.scrap >= 3 && kill.scrap <= 5, 'scrap ' + kill.scrap);
    assert.equal(kill.scrap, drops); assert.equal(kill.cells, cells);
    assert.equal(e.hitT, kill.tick); assert.equal(e.hitX, kill.dx);
  });

  t(`${view}: a hit that does nothing has strength 0; the boss box gives a contact point on its edge`, () => {
    const g = createGame({ seed: 6, view, boss: true });
    const b = g.boss.e;
    for (let i = 0; i < 40; i++) g.step({});
    g.damage(b, 'hero_light1', 12, b.x - 60, b.y);
    let ev = g.events.find((x) => x.type === 'hit');
    assert.equal(ev.strength, STRENGTH.light); assert.ok(ev.dx > 0.99);
    assert.ok(Math.abs(ev.cx - (view === 'side' ? b.x - BOSS.w / 2 : b.x - BOSS.r)) < 1e-6, 'contact x ' + ev.cx);
    b.gain = 1;
    for (let i = 0; i < 80 && b.state !== 'latched'; i++) { safe(g); g.step({}); }
    g.step({});
    g.damage(b, 'hero_light1', 12, b.x - 60, b.y);
    ev = g.events.find((x) => x.type === 'hit');
    assert.equal(ev.kind, 'immune'); assert.equal(ev.strength, 0);
  });

  t(`${view}: a hurt event names the attacker, the direction and the strength; the hero shows hurt, stun and slow`, () => {
    // A killer particle dash: hurt for 12 ticks, then the particle sits in the hero (slow).
    let g = createGame({ seed: 3, view, enemies: [{ type: 'killer_particle', x: 290, y: view === 'side' ? 242 : 136 }], spawn: view === 'side' ? { x: 220, y: 256 } : { x: 220, y: 136 } });
    let ev = null;
    for (let i = 0; i < 600 && !ev; i++) ev = g.step({}).find((x) => x.type === 'hurt') || null;
    assert.ok(ev, 'the dash hit');
    const p = g.entities.find((x) => x.type === 'killer_particle');
    assert.equal(ev.target, p.id); assert.equal(ev.amount, DAMAGE.particle_dash.amount); assert.equal(ev.strength, STRENGTH.light);
    assert.ok(Math.abs(Math.hypot(ev.dx, ev.dy) - 1) < 1e-9); assert.ok(ev.dx < -0.5, 'the blow came from the right');
    assert.ok(Math.hypot(ev.cx - g.hero.cx, ev.cy - g.hero.cy) <= 8 + 1e-6 && ev.cx > g.hero.cx, 'the contact point is on the body, on the side of the blow');
    assert.equal(g.hero.hitX, ev.dx); assert.equal(g.hero.hitT, ev.tick);
    assert.equal(g.hero.hurtLeft, HERO.hurtStun); assert.equal(g.run.hurtLeft, HERO.hurtStun);
    assert.equal(g.hero.slowLeft, HERO.lodgeFrames); assert.equal(g.run.slowLeft, HERO.lodgeFrames);
    assert.ok(g.hero.invuln > 0);
    let k = 0;
    while (g.hero.hurtLeft > 0 && k < 60) { const was = g.hero.hurtLeft, stop = g.hero.stop; g.step({}); if (!stop) assert.equal(g.hero.hurtLeft, was - 1); k++; }
    assert.equal(g.hero.act, 'free'); assert.equal(g.run.hurtLeft, 0);
    assert.ok(g.hero.slowLeft > 0 && g.hero.slowLeft < HERO.lodgeFrames, 'still slow: ' + g.hero.slowLeft);
    for (let i = 0; i < 4; i++) g.step({ roll: i === 0, left: true });
    assert.equal(g.hero.slowLeft, 0, 'a roll shakes it off'); assert.equal(g.run.slowLeft, 0);

    // An SEU strike: heavy, and a stun of 20 ticks.
    g = createGame({ seed: 3, view, enemies: [{ type: 'seu_strike', x: 300, y: view === 'side' ? 200 : 136 }], spawn: view === 'side' ? { x: 220, y: 256 } : { x: 220, y: 136 } });
    ev = null; let stun = null;
    for (let i = 0; i < 600 && !ev; i++) { const evs = g.step({}); ev = evs.find((x) => x.type === 'hurt') || null; stun = evs.find((x) => x.type === 'stun') || null; }
    assert.ok(ev && stun, 'the strike hit and stunned');
    assert.equal(ev.strength, STRENGTH.heavy);
    assert.equal(g.entities.find((x) => x.id === ev.target).type, 'seu_mark');
    assert.equal(stun.amount, ENEMIES.seu_strike.stun);
    assert.equal(g.hero.stunLeft, ENEMIES.seu_strike.stun); assert.equal(g.run.stunLeft, ENEMIES.seu_strike.stun); assert.equal(g.hero.hurtLeft, 0);
    assert.equal(g.hero.pose, 'stun');
    k = 0;
    while (g.hero.stunLeft > 0 && k < 80) { const was = g.hero.stunLeft, stop = g.hero.stop; g.step({}); if (!stop) assert.equal(g.hero.stunLeft, was - 1); k++; }
    assert.notEqual(g.hero.act, 'stun'); assert.equal(g.run.stunLeft, 0);
  });

  t(`${view}: the blow that kills the hero has strength 1`, () => {
    const g = createGame({ seed: 3, view, hp: DAMAGE.particle_dash.amount, enemies: [{ type: 'killer_particle', x: 290, y: view === 'side' ? 242 : 136 }], spawn: view === 'side' ? { x: 220, y: 256 } : { x: 220, y: 136 } });
    let ev = null;
    for (let i = 0; i < 600 && !ev; i++) ev = g.step({}).find((x) => x.type === 'hurt') || null;
    assert.ok(ev); assert.equal(g.hero.act, 'dead'); assert.equal(ev.strength, STRENGTH.kill);
  });
}

t('every event record has the same fields, and the extra ones are zero when not used', () => {
  const g = createGame({ seed: 3, view: 'plan', enemies: pack('plan') });
  const bot = createBot({ skill: 0.9, seed: 3 });
  const keys = 'type tick x y id src target amount kind cx cy dx dy strength scrap cells tell';
  for (let i = 0; i < 1500 && g.run.status === 'playing'; i++) {
    for (const ev of g.step(bot.act(g))) {
      assert.equal(Object.keys(ev).join(' '), keys);
      if (ev.type !== 'hit' && ev.type !== 'kill' && ev.type !== 'hurt') { assert.equal(ev.dx, 0); assert.equal(ev.dy, 0); assert.equal(ev.strength, 0); assert.equal(ev.cx, ev.x); assert.equal(ev.cy, ev.y); }
      if (ev.type !== 'kill') { assert.equal(ev.scrap, 0); assert.equal(ev.cells, 0); }
      if (ev.type !== 'telegraph') assert.equal(ev.tell, null);
    }
  }
});

console.log(`game.tells: ${n} tests passed`);
