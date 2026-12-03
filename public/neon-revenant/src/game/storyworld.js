// game/storyworld.js: the story in the rooms. Lane STORY. Source: docs/STORY_BIBLE.md.
//
// What it puts in a run (all drawing and words; nothing here touches the simulation, its RNG streams,
// the AI, combat, pickups or the run record, so a run plays the same with or without it):
//   - the opening (first run only): Moru's recording over a letterbox, then the core drops down the chute
//     into Nona's net and lights the scrap body; any button skips it
//   - every new run: the core drops into the net again and Nona says her run-start line (bible 11.2)
//   - Nona herself, standing in the entrance room of each biome (she rides the freight lift up behind you):
//     idles, faces you, says one line when you come near and another each time you use her (bible 11.3)
//   - the Lattice's PA line in the first room of each biome, once per biome per run, only when calm (11.5)
//   - story objects in each biome (bible 16.2): Nona's net, the D-night water line, the strikers' clips,
//     a Keeping booth that rings for you from run 2 (the other half, 15.4), the Foundry's lunch tins
//   - memory embers (11.6): every elite leaves one, and each biome hides one in a side room
// The caller (main.js) passes the hero, the room's tiles and the aggro count each tick and draws what
// submit() pushes. Words go through ui/speech.js; the persistent record is game/story.js.

import { ANIM, LAYER, hash2i } from '../contracts.js';
import { netRigDef, funnelRigDef, emberRigDef, waterlineRigDef, clipsRigDef, boothRigDef, tinsRigDef } from './storyprops.js';

const NEAR_X = 40, NEAR_Y = 26, OBJ_X = 46, EMBER_X = 12, EMBER_Y = 22;
const DROP_TICKS = 34;
/** Which object each biome shows, and where (bible 16.2). */
const OBJECTS = Object.freeze({
  undercroft: Object.freeze([{ obj: 'water', line: 'OBJ.WATER', where: 'combat' }]),
  scaffold: Object.freeze([{ obj: 'clips', line: 'OBJ.CLIPS', where: 'combat' }]),
  bazaar: Object.freeze([{ obj: 'booth', line: 'OBJ.BOOTH', where: 'combat' }]),
  foundry: Object.freeze([{ obj: 'tins', line: 'OBJ.TINS', where: 'combat' }]),
});

/**
 * @param {{rigDraw: object, story: object, speech: object, createAnimator: Function, nona: {rig: object, clips: object},
 *          light?: Function, sound?: Function}} d
 */
const PA_HOLD = 480;                         // ticks (8 s)

export function createStoryWorld(d) {
  const { rigDraw, story, speech } = d;
  const one = new Float32Array([0, 0, 1, 0]);
  const rig = {
    net: rigDraw.registerRig(netRigDef(false)), netSag: rigDraw.registerRig(netRigDef(true)), funnel: rigDraw.registerRig(funnelRigDef()),
    ember: rigDraw.registerRig(emberRigDef()), water: rigDraw.registerRig(waterlineRigDef()), clips: rigDraw.registerRig(clipsRigDef()),
    booth: rigDraw.registerRig(boothRigDef(false)), boothRing: rigDraw.registerRig(boothRigDef(true)), tins: rigDraw.registerRig(tinsRigDef()),
    nona: rigDraw.registerRig(d.nona.rig),
  };
  const anim = d.createAnimator(d.nona.rig, { [ANIM.IDLE]: d.nona.clips.idle, [ANIM.INTERACT]: d.nona.clips.talk });
  const light = d.light || (() => {});
  const sound = d.sound || (() => {});

  const run = { no: 1, biomes: {}, objSaid: {}, embers: {}, placed: [], hidden: {}, biome: '' };
  const room = { key: '', props: [], embers: null, tiles: null, entrance: false, firstOfRun: false };
  const npc = { on: false, x: 0, y: 0, facing: 1, near: false, greeted: false, lastNear: false };
  const net = { on: false, x: 0, y: 0, sag: 0, funnelY: -1 };
  const drop = { on: false, t: 0, x0: 0, y0: 0, x: 0, y: 0, wait: 0 };
  let phase = '', phaseT = 0, pendingPA = false, pendingStart = false, startOwner = 'radio', paHeld = 0;
  const pos = new Float32Array(2);

  /** The top of the floor under (x, y) within 24 px, with nothing solid at body height; -1 when none. */
  function floorAt(t, x, y) {
    if (!t) return -1;
    for (let yy = y - 20; yy < y + 24; yy++) {
      const solid = t.solidAt(x, yy) || t.atPx(x, yy) === 2;
      if (!solid) continue;
      const top = (yy >> 4) << 4;
      if (t.solidAt(x, top - 6) || t.solidAt(x, top - 18) || t.solidAt(x, top - 26)) return -1;
      return top;
    }
    return -1;
  }
  /** A floor spot near (x, y) wide enough for a prop of half width hw: [x, y] or null. */
  function spot(t, x, y, hw, dirs) {
    for (const dx of dirs) {
      const cx = Math.round(x + dx), fy = floorAt(t, cx, y);
      if (fy < 0) continue;
      if (floorAt(t, cx - hw, fy) !== fy || floorAt(t, cx + hw, fy) !== fy) continue;
      return [cx, fy];
    }
    return null;
  }
  /** Queue a line (FIX8: speech.onShow marks it seen once it was on screen). */
  function say(e, opts) { if (!e) return false; return speech.say(e, opts); }
  function followNona(out) { if (!npc.on) return false; out[0] = npc.x; out[1] = npc.y - 42; return true; }
  function sayNona(e, now) { return say(e, npc.on ? { anchor: 'world', follow: followNona, owner: 'nona', now } : { anchor: 'top', owner: 'nona', now }); }

  /** Nona's next line in person: an unseen once line of the safehouse set, else an idle line. */
  function nonaLine() {
    story.setContext(run.no, run.biome, 'safehouse', 0);
    return story.pick('SAFE.', { onceOnly: true }) || story.pick('NONA.', { onceOnly: true }) || story.pick('IDLE.');
  }

  const w = {
    /** The opening's state ('' when none) and the core's fall (tests). */
    get phase() { return phase; },
    npc, net, drop, room, run,

    /**
     * A run starts. isNew: not a resumed save. opening: the first run's opening plays (title START RUN).
     * runNo: meta.runs + 1.
     */
    onRunStart(runNo, isNew, opening) {
      run.no = runNo; run.biomes = {}; run.objSaid = {}; run.embers = {}; run.placed.length = 0; run.hidden = {};
      speech.drop('');
      phase = ''; phaseT = 0; drop.on = false; pendingStart = false; paHeld = opening && isNew ? 0 : PA_HOLD;   // lane TUTOR: only the opening run waits
      story.meet('nona');
      if (opening && isNew) {
        story.setContext(runNo, 'undercroft', '', 0);
        let n = 0;
        for (const id of ['OPEN.1', 'OPEN.2', 'MORU.0']) {
          const e = story.line(id);
          if (e && story.holds(e) && !story.seen(id)) { say(e, { anchor: 'center', owner: 'open' }); n++; }
        }
        if (n) { phase = 'opening'; story.meet('moru'); }
        else phase = 'drop';
      } else if (isNew) phase = 'drop';
      if (phase) { drop.wait = phase === 'drop' ? 18 : 0; pendingStart = true; }
    },

    /** The first room of the run is up and the hero stands at (hx, hy). Places the net and starts the drop. */
    onRoom(rm, level, biome, roomIndex, tiles, hx, hy, facing, firstOfRun) {
      room.tiles = tiles; room.props.length = 0;
      room.key = biome + ':' + roomIndex;
      room.entrance = rm.tag === 'entrance';
      room.firstOfRun = !!firstOfRun;
      run.biome = biome;
      net.on = false; npc.on = false; npc.near = false; npc.greeted = false; npc.lastNear = false;
      speech.drop('nona'); speech.drop('obj'); speech.drop('term'); speech.drop('safe');
      if (biome === 'foundry') story.flag('reachedFoundry');
      // Nona's net under the chute, where every new body is caught (the undercroft's entrance).
      if (biome === 'undercroft' && room.entrance) {
        const fy = floorAt(tiles, hx, hy);
        net.on = true; net.x = Math.round(hx); net.y = fy >= 0 ? fy : Math.round(hy); net.sag = 0;
        net.funnelY = -1;
        for (let y = net.y - 40; y > net.y - 260 && y > 0; y--) if (tiles.solidAt(net.x, y)) { net.funnelY = ((y >> 4) << 4) + 16; break; }
        room.props.push({ h: rig.net, x: net.x, y: net.y, line: firstOfRun ? '' : 'OBJ.NET', obj: 'net', ring: false });
      }
      // Nona herself in the entrance room of each biome, a few steps in from where you arrive.
      if (room.entrance) {
        const f = facing || 1;
        const s = spot(tiles, hx, hy, 6, [f * 150, f * 136, f * 168, f * 124, f * 186, f * 110, -f * 56, -f * 72]);
        if (s) { npc.on = true; npc.x = s[0]; npc.y = s[1]; npc.facing = -f; }
      }
      // The biome's story object in its first combat room on the main path (deepest-first fallback).
      const objs = OBJECTS[biome];
      if (objs && level && !rm.boss) {
        let first = null;
        for (const r of level.rooms) if (r.onMainPath && r.tag === 'combat' && !r.boss && (!first || r.depth < first.depth)) first = r;
        if (first === rm) {
          for (const o of objs) {
            const sp = rm.spawns.find((s) => !s.air && typeof s.px === 'number') || rm.spawns.find((s) => !s.air);
            const sx = sp ? (typeof sp.px === 'number' ? sp.px : (sp.x + 0.5) * 16) : hx + (facing || 1) * 96;
            const sy = sp ? (typeof sp.py === 'number' ? sp.py : (sp.y + 1) * 16) : hy;
            const hw = o.obj === 'clips' ? 34 : o.obj === 'tins' ? 26 : o.obj === 'water' ? 30 : 9;
            const s = spot(tiles, sx, sy, hw, [0, 24, -24, 48, -48, 72, -72, 96, -96]);
            if (s) room.props.push({ h: rig[o.obj], x: s[0], y: s[1], line: o.line, obj: o.obj, ring: false });
          }
        }
      }
      // Embers: those lying in this room this run, and the biome's hidden one in its first side room.
      room.embers = run.embers[room.key] || (run.embers[room.key] = []);
      if (level && !run.hidden[biome] && !rm.boss && rm.tag !== 'entrance') {
        let side = null;
        for (const r of level.rooms) if (!r.onMainPath && !r.boss && r.tag !== 'entrance' && (!side || r.depth < side.depth)) side = r;
        if (!side) for (const r of level.rooms) if (r.onMainPath && r.tag === 'combat' && !r.boss && (!side || r.depth > side.depth)) side = r;
        if (side === rm) {
          run.hidden[biome] = 1;
          const n = story.nextEmber(biome, run.placed);
          const sp = rm.spawns.find((s) => !s.air) || null;
          const sx = sp ? (typeof sp.px === 'number' ? sp.px : (sp.x + 0.5) * 16) : hx + (facing || 1) * 64;
          const sy = sp ? (typeof sp.py === 'number' ? sp.py : (sp.y + 1) * 16) : hy;
          const s = spot(tiles, sx, sy, 4, [32, -32, 0, 56, -56, 80, -80]);
          if (n && s) { room.embers.push({ n, x: s[0], y: s[1] - 12 }); run.placed.push(n); }
        }
      }
      // The Lattice notices you in the first room of each biome, once per run, when nothing is fighting.
      if (!run.biomes[biome]) { run.biomes[biome] = 1; pendingPA = !rm.boss; story.meet('lattice'); }
      if (firstOfRun && phase === 'drop') drop.wait = 18;
    },

    /** An elite fell at (x, y) feet: it leaves a memory ember. */
    dropEmber(x, y) {
      const n = story.nextEmber(run.biome, run.placed);
      if (!n || !room.embers) return 0;
      room.embers.push({ n, x: Math.round(x), y: Math.round(y) - 14 });
      run.placed.push(n);
      return n;
    },

    /**
     * One tick. h: { x, y (hero feet), dead, aggro (hostiles chasing), pressed (INTERACT this tick, nothing else
     * took it), skip (any button pressed: skips the opening), slams, charged }. Returns true when the press
     * was used by Nona (the caller consumes it), and sets w.useZone when the use button should show.
     */
    update(h) {
      let used = false;
      w.useZone = false;
      const calm = h.aggro === 0 && !h.dead;
      if (h.slams > 0) story.flag('usedSlam');
      if (h.charged > 0) story.flag('usedCharge');
      // the opening: the letterbox stays while Moru speaks; any button ends it
      if (phase === 'opening') {
        phaseT++;
        // FIX8 (round 8, finding 4): a button skips (main passes no stick); lines not yet shown stay unseen.
        if (h.skip && phaseT > 20) speech.drop('open');
        let open = false;
        for (const id of ['OPEN.1', 'OPEN.2', 'MORU.0']) if (speech.has(id)) open = true;
        speech.cinema = Math.min(1, speech.cinema + 0.05);
        if (!open) { phase = 'drop'; drop.wait = 10; }
      } else if (speech.cinema > 0) speech.cinema = Math.max(0, speech.cinema - 0.05);
      // the core drops down the chute into the body in the net
      if (phase === 'drop' && net.on && room.firstOfRun) {
        if (drop.wait > 0) drop.wait--;
        else if (!drop.on) {
          drop.on = true; drop.t = 0; drop.x0 = net.x; drop.y0 = net.funnelY >= 0 ? net.funnelY + 12 : net.y - 140;
          sound('portal_enter', net.x, drop.y0, 0.5);
        } else {
          drop.t++;
          const k = Math.min(1, drop.t / DROP_TICKS);
          drop.x = drop.x0 + (h.x - drop.x0) * k; drop.y = drop.y0 + (h.y - 26 - drop.y0) * k * k;
          light(drop.x, drop.y, 30, 1.0, 0.5, 0.12, 1.4, 1);
          if (k >= 1) {
            drop.on = false; phase = 'radio'; phaseT = 0; net.sag = 24;
            light(h.x, h.y - 24, 64, 1.0, 0.55, 0.15, 2.4, 6);
            sound('pickup_cell', h.x, h.y - 20, 0.9);
          }
        }
      } else if (phase === 'drop') { phase = 'radio'; phaseT = 0; }
      if (net.sag > 0) net.sag--;
      // run start: Nona's line, in person when she is here, on the radio otherwise
      if (phase === 'radio' && ++phaseT > 30 && !speech.busy) {
        phase = '';
        if (pendingStart) {
          pendingStart = false;
          story.setContext(run.no, 'undercroft', '', 0);
          sayNona(story.pick('START.'));
        }
      }
      // the Lattice's PA in a biome's first room
      // lane TUTOR (FIX9): it waits while the very first lesson of all comes up (h.holdPA), 8 s at most, on the opening
      // run and only when the opening was heard out (a skipped box of Moru's is not put off).
      if (pendingPA && calm && !phase && !speech.busy && !(h.holdPA && paHeld < PA_HOLD && story.seen('MORU.0') && ++paHeld)) {
        pendingPA = false;
        story.setContext(run.no, run.biome, '', 0);
        say(story.pick('LAT.'), { anchor: 'top', owner: 'pa' });
        // a pending reckoning box (bible 14.2). FIX8: arriving in the Foundry counts as before the last boss of this
        // build (14.4), so Moru's fifth box plays here and not over the Foreman's fight.
        story.cx.beforeFinal = run.biome === 'foundry';
        const box = story.pick('MORU.', { onceOnly: true });
        story.cx.beforeFinal = false;
        if (box) { say(box, { anchor: 'top', owner: 'pa' }); story.meet('moru'); }
      }
      // Nona: turns to you, talks when you come near, and on each use
      if (npc.on) {
        const dx = h.x - npc.x, dy = h.y - npc.y;
        if (Math.abs(dx) < 120) npc.facing = dx >= 0 ? 1 : -1;
        npc.near = !h.dead && Math.abs(dx) < NEAR_X && Math.abs(dy) < NEAR_Y;
        if (npc.near && !npc.greeted && calm && !phase && !speech.has('START.FIRST') && !(speech.cur && speech.cur.owner === 'nona')) {
          npc.greeted = true;
          if (!speech.cur || speech.cur.owner !== 'nona') sayNona(nonaLine());
        }
        npc.lastNear = npc.near;
        if (npc.near && calm) {
          w.useZone = true;
          if (h.pressed) {
            used = true;
            if (speech.cur && speech.cur.owner === 'nona') speech.advance();
            else sayNona(nonaLine(), true);
          }
        }
        const talking = !!(speech.cur && speech.cur.owner === 'nona');
        anim.play(talking ? ANIM.INTERACT : ANIM.IDLE);
        anim.update(1 / 60, { vx: 0, vy: 0, onGround: true, facing: npc.facing, x: npc.x, y: npc.y });
      }
      // story objects: walking past says the object's line, once a run, when calm
      for (const p of room.props) {
        if (p.obj === 'booth') p.ring = run.no >= 2 && !!story.pick('HALF.', { onceOnly: true });
        if (!p.line || run.objSaid[p.line + room.key] || !calm || phase) continue;
        if (Math.abs(h.x - p.x) < OBJ_X && Math.abs(h.y - p.y) < 40) {
          run.objSaid[p.line + room.key] = 1;
          story.setContext(run.no, run.biome, '', 0);
          const e = story.line(p.line);
          if (e) say(e, { anchor: 'world', wx: p.x, wy: p.y - (p.obj === 'booth' ? 40 : p.obj === 'water' ? 58 : 26), owner: 'obj' });
          if (p.ring) { const half = story.pick('HALF.', { onceOnly: true }); if (half) { say(half, { anchor: 'world', wx: p.x, wy: p.y - 40, owner: 'obj' }); story.meet('half'); } }
        }
      }
      // embers: walk into one to take it
      if (room.embers && !h.dead) {
        for (let i = room.embers.length - 1; i >= 0; i--) {
          const e = room.embers[i];
          if (Math.abs(h.x - e.x) < EMBER_X && h.y - EMBER_Y < e.y + 4 && h.y + 4 > e.y) {
            room.embers.splice(i, 1);
            if (story.takeFrag(e.n)) {
              const line = story.line('EMBER.' + e.n);
              if (line) say(line, { anchor: 'bottom', owner: 'ember', front: true });
              light(e.x, e.y, 70, 1.0, 0.5, 0.12, 2.2, 10);
              sound('pickup_cell', e.x, e.y, 1);
              w.taken++;
            }
          }
        }
      }
      return used;
    },
    /** Embers taken since the page loaded (tests). */
    taken: 0,
    useZone: false,

    /** Push the net, the props, Nona, the embers and the falling core. tick: for the ember's pulse. */
    submit(tick) {
      for (const p of room.props) {
        let hd = p.h;
        if (p.obj === 'net' && net.sag > 0) hd = rig.netSag;
        if (p.obj === 'booth' && p.ring && ((tick >> 3) & 1)) hd = rig.boothRing;
        rigDraw.submit(hd, one, p.x, p.y, 1, LAYER.PROP, 0, 0, 0, 0, 0);
        if (p.obj === 'booth') light(p.x - 1, p.y - 22, p.ring ? 46 : 30, 0.2, 0.85, 0.95, p.ring && ((tick >> 3) & 1) ? 1.6 : 0.8, 1);
      }
      if (net.on && net.funnelY >= 0) rigDraw.submit(rig.funnel, one, net.x, net.funnelY, 1, LAYER.PROP, 0, 0, 0, 0, 0);
      if (npc.on) {
        rigDraw.submit(rig.nona, anim.bones, npc.x, npc.y, npc.facing, LAYER.ENEMY, 0, 0, 0, 0, 0);
        light(npc.x + npc.facing * 5, npc.y - 16, 36, 1.0, 0.72, 0.36, 1.15, 1);        // her amber work lamp
      }
      if (room.embers) for (let i = 0; i < room.embers.length; i++) {
        const e = room.embers[i], bob = ((tick + i * 13) >> 4) & 1;
        rigDraw.submit(rig.ember, one, e.x, e.y - bob, 1, LAYER.PICKUP, 0, 0, 0, 0, (tick >> 2) & 1 ? 4 : 2);
        light(e.x, e.y, 34, 1.0, 0.5, 0.12, 1.1, 1);
      }
      if (drop.on) rigDraw.submit(rig.ember, one, Math.round(drop.x), Math.round(drop.y), 1, LAYER.PICKUP, 0, 0, 0, 0, 6);
    },
  };
  return w;
}

/** Which bark set an enemy kind uses (bible 11.8). */
export const BARK_KIND = Object.freeze({ brawler: 'brawler', trooper: 'trooper', gunner: 'gunner', heavy: 'gunner', drone: 'drone', bruiser: 'bruiser', turret: 'turret', rat: 'rat' });
/** A deterministic 0..99 for "does this kill bark", from its own inputs (never the sim RNG). */
export function barkRoll(a, b) { return (hash2i(a | 0, b | 0) >>> 0) % 100; }
