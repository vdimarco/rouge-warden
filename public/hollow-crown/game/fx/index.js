// Effects, package G6 (ARCHITECTURE 4.6 and 8.1). Effect data for every ability, shot, hit, death,
// building stage and collapse, Cindermaw attack, Hold Fast, recall and level up; the player that runs
// it; weather and ambient life. Everything is pixels: particles snapped to the texel grid by the
// engine, held shapes redrawn each frame as one-texel particles, and stepped light pools.
//
// createFx(opts) -> fx
//   opts: { rng (the fx stream), particles (a store for flying particles; else fx makes and updates its
//     own), reducedMotion, sim: true in a match (shots and landings come from sim events),
//     pos(id, out[3]) -> bool (unit or shot position, y = ground + flight height), heightAt(x, z),
//     info(id) -> { kind, team, faction, hero, ranged, structure, ability, target, hp, hpMax } | null,
//     structures(team) -> [ids] (for Hold Fast), others: [stores] (the view's own particle stores, counted
//     against the cap), maxParticles (4000 in all stores), maxLights (160) }
//   fx: { play(id, at) -> handle, stop(handle), onSimEvent(e, type), onAnimEvent(e),
//     update(dt, sink, view), weather(id), clear(), setCamera(info), mark(id, name, on), stores, stats() }
//   Weather and ambient life draw into their own two stores (`fx.ambient`), at most `ambientMax`
//   (1500) particles together, so ability and death effects always keep room under the cap
//   (CR-perf R1 finding 10). stats() reports the effect, ambient and view counts apart.
//   mark(id, 'regents-ember', on): the Regent's Ember crown over a unit while the buff runs (GI calls it
//   when the status starts and ends; calling it again with the same state does nothing). Sim events
//   `statusApplied` / `statusRemoved` with { unit or target, status } do the same.
//   sink = { lights: [], decals: [], shake(px, s) } (GI hands lights and decals to the renderer);
//   update also sets sink.weather. `stores` lists the particle stores the renderer must draw
//   (renderer.drawEffects({ particles: [...view stores, ...fx.stores] })).
//   view (for weather and life): { rect, mood, placeAt, water, heightAt, perches, warm, smokers, units: { n, xz } }.
import { createParticles } from '../../engine/render/index.js';
import { ABILITY_FX } from './abilities/index.js';
import { COMMON_FX } from './common.js';
import { DEATH_FX, deathFor } from './deaths.js';
import { createPlayer, MAX_PARTICLES, MAX_FX_LIGHTS } from './player.js';
import { createHeld } from './held.js';
import { createPen } from './pen.js';
import { createWeather } from './weather.js';
import { createLife } from './life.js';

export const FX = { ...COMMON_FX, ...DEATH_FX, ...ABILITY_FX };
export { createWeather } from './weather.js';
export { createLife } from './life.js';
export { deathFor } from './deaths.js';
export { SPECS, checkSpec } from './specs.js';
export { normalize, hasPool, MAX_PARTICLES, MAX_FX_LIGHTS } from './player.js';

const DMG_MELEE = 8; // engine/sim DMG.MELEE
const HEAVY = { cindermaw: 1, cairnback: 1, 'bellows-ram': 1, 'geode-beetle': 1, gorrum: 1, brannoc: 1 };
const CUES = {
  smoke: 'cue.smoke', puff: 'cue.smoke', emberOut: 'cue.smoke', fireOut: 'cue.smoke',
  kilnFlare: 'cue.flare', glowUp: 'cue.flare', emberLight: 'cue.flare', mouthGlow: 'cue.flare', beadFlare: 'cue.flare', fuseLit: 'cue.flare',
  sapFlare: 'cue.glow', shardFlare: 'cue.glow', seamPulse: 'cue.glow', mossGrow: 'cue.glow', dissolve: 'cue.glow',
  breathShimmer: 'cue.heat',
};
const FOOT = /^foot/;
const DMG_ABILITY = 2; // engine/sim DMG.ABILITY
export const ULT_WINDOW = 3, SHAKE_GAP = 0.3;
export const AMBIENT_MAX = 1500;
// Unit marks by status id -> effect id.
export const MARKS = { 'regents-ember': 'mark.regentsEmber' };

// The shot effect for an attack shot by unit kind (owner info).
export function shotFor(o) {
  if (!o) return 'bolt.ember';
  const veil = o.faction === 'veilwood' || o.team === 1;
  if (o.structure) return veil ? 'shot.tower.veil' : 'shot.tower.ember';
  const k = 'shot.' + o.kind;
  if (COMMON_FX[k]) return k;
  return veil ? 'bolt.veil' : 'bolt.ember';
}
// The melee hit effect by the attacker.
export function hitFor(o) {
  if (!o) return 'hit.warm';
  if (o.kind === 'mirrow' || o.kind === 'thornback') return 'hit.claw';
  if (o.kind === 'gorrum' || o.kind === 'cairnback' || o.kind === 'pebbling') return 'hit.stone';
  return o.faction === 'veilwood' || (o.faction == null && o.team === 1) ? 'hit.cool' : 'hit.warm';
}

export function createFx(opts = {}) {
  const ownFlying = !opts.particles;
  const flying = opts.particles || createParticles({ rng: opts.rng && opts.rng.float ? opts.rng : undefined, seed: 21 });
  const held = createHeld();
  const maxParticles = opts.maxParticles ?? MAX_PARTICLES;
  const info = opts.info || (() => null);
  const pos = opts.pos || null;
  // ambient: weather and life, with a ceiling of their own
  const ambientMax = opts.ambientMax ?? AMBIENT_MAX;
  const ambFlying = createParticles({ rng: opts.rng && opts.rng.float ? opts.rng : undefined, seed: 31, max: Math.min(600, ambientMax) });
  const ambHeld = createHeld(ambientMax);
  const player = createPlayer(FX, { ...opts, others: [...(opts.others || []), ambFlying, ambHeld], particles: flying, held, maxParticles, maxLights: opts.maxLights ?? MAX_FX_LIGHTS });
  const ambLeft = () => Math.max(0, Math.min(ambientMax - ambFlying.count - ambHeld.count, player.left()));
  const ambPen = createPen(ambHeld, { budget: () => Math.max(0, Math.min(ambientMax - ambFlying.count, player.left())), limit: ambientMax });
  const weatherSys = createWeather({ rng: opts.rng, particles: ambFlying, pen: ambPen, budget: ambLeft });
  const lifeSys = createLife({ rng: opts.rng, particles: ambFlying, pen: ambPen, budget: ambLeft });
  const leaps = new Map(), toggles = new Map(), recalls = new Map(), stages = new Map(), marks = new Map();
  const tmp = [0, 0, 0];
  const at = { x: 0, z: 0, source: -1, target: -1, team: 0, rank: 1, proj: -1, fromX: undefined, fromZ: undefined };
  let pendingShake = 0, pendingDur = 0.1, lastFlock = -1e9, clock = 0, lastMs = 0;
  // Screen shake on ultimate hits and hero deaths on screen (P3B; BIBLE 12 "small shakes on big hits
  // only"). An ultimate's hits count for ULT_WINDOW s after its cast; one shake per SHAKE_GAP s.
  const ultUntil = new Map(), camRect = [0, 0, 0, 0];
  let haveRect = false, lastShake = -1e9, shakes = 0;
  const onScreen = (x, z) => !haveRect || (x >= camRect[0] && x <= camRect[2] && z >= camRect[1] && z <= camRect[3]);
  function shakeFor(px, dur) {
    if (clock - lastShake < SHAKE_GAP) return;
    if (px > pendingShake) { pendingShake = px; pendingDur = dur; }
    lastShake = clock; shakes++;
  }
  let view = null;

  // One reused `at` object per play call (play copies what it needs).
  function A(o) {
    at.x = o.x ?? 0; at.z = o.z ?? 0; at.source = o.source ?? -1; at.target = o.target ?? -1; at.team = o.team ?? 0; at.rank = o.rank || 1;
    at.proj = o.proj ?? -1; at.fromX = o.fromX; at.fromZ = o.fromZ;
    return at;
  }
  const where = (id) => (pos && id >= 0 ? pos(id, tmp) : false);
  const teamOf = (id) => { const o = info(id); return o ? o.team : 0; };

  function onSimEvent(e, type) {
    const t = type || e.type;
    switch (t) {
      case 'cast': {
        if (e.slot === 3 || e.slot === 'R') { const ci = info(e.unit); if (ci && ci.hero) ultUntil.set(e.unit, clock + ULT_WINDOW); }
        const d = FX[e.ability];
        if (!d) return;
        const team = teamOf(e.unit);
        if (d.toggle) { // Overgrowth: the second cast turns it off
          const h = toggles.get(e.unit);
          if (h) { player.stop(h); toggles.delete(e.unit); return; }
          toggles.set(e.unit, player.play(e.ability, A({ source: e.unit, x: e.x, z: e.z, team, rank: e.rank })));
          return;
        }
        player.stopWhere((I) => I.src === e.unit && I.def.windup);
        player.play(e.ability, A({ source: e.unit, x: e.x, z: e.z, target: e.target, team, rank: e.rank }));
        if (d.land) leaps.set(e.unit, { id: d.land, x: e.x, z: e.z, rank: e.rank, team });
        return;
      }
      case 'castStart': {
        const id = e.ability + ':windup';
        if (FX[id]) player.play(id, A({ source: e.unit, x: e.x, z: e.z, target: e.target, team: teamOf(e.unit) }));
        return;
      }
      case 'projectile': {
        const pi = info(e.id), oi = info(e.owner);
        const ab = pi && pi.ability;
        const id = ab && FX[ab] && FX[ab].shot ? FX[ab].shot : shotFor(oi);
        player.play(id, A({ proj: e.id, source: e.owner, target: pi ? pi.target ?? -1 : -1, team: oi ? oi.team : 0, x: e.x, z: e.z, fromX: e.x, fromZ: e.z, rank: pi && pi.rank }));
        return;
      }
      case 'projectileHit': {
        const I = player.findShot(e.id);
        if (I) {
          if (!I.def.pierce) player.endShot(e.id);
          if (I.def.impact) player.play(I.def.impact, A({ x: e.x, z: e.z, target: e.target, source: I.src, rank: I.rank, team: I.team }));
        }
        const ti = info(e.target);
        if (ti && ti.structure) {
          player.play(ti.faction === 'veilwood' || ti.team === 1 ? 'hit.building.veil' : 'hit.building.ember', A({ x: e.x, z: e.z, target: e.target }));
          if (clock - lastFlock > 2) { lifeSys.flock(e.x, e.z); lastFlock = clock; }
        }
        return;
      }
      case 'damaged': {
        const ti = info(e.target);
        if ((e.flags & DMG_ABILITY) && ultUntil.size && (ultUntil.get(e.source) || 0) > clock && where(e.target) && onScreen(tmp[0], tmp[2])) shakeFor(2, 0.2);
        if ((e.flags & DMG_MELEE) && where(e.target)) {
          player.play(hitFor(info(e.source)), A({ target: e.target, source: e.source, x: tmp[0], z: tmp[2] }));
          if (ti && ti.structure && clock - lastFlock > 2) { lifeSys.flock(tmp[0], tmp[2]); lastFlock = clock; }
        }
        if (ti && ti.structure && ti.hpMax > 0) {
          const f = ti.hp / ti.hpMax, s = f <= 0 ? 3 : f <= 0.33 ? 2 : f <= 0.66 ? 1 : 0, was = stages.get(e.target) || 0;
          if (s > was && s < 3 && where(e.target)) player.play(ti.faction === 'veilwood' || ti.team === 1 ? 'stage.veil' : 'stage.ember', A({ x: tmp[0], z: tmp[2], team: ti.team }));
          if (s !== was) stages.set(e.target, s);
        }
        return;
      }
      case 'killed': {
        const ti = info(e.target);
        if (!where(e.target)) return;
        const kind = ti ? ti.kind : '', fac = ti ? (ti.structure ? ti.team : ti.faction ?? ti.team) : e.team;
        const id = deathFor(kind, fac, !!(ti && ti.hero));
        if (ti && ti.hero && onScreen(tmp[0], tmp[2])) shakeFor(1, 0.12);
        player.stopWhere((I) => I.src === e.target && (I.def.channel || I.def.toggle || I.def.mark));
        toggles.delete(e.target); stages.delete(e.target); marks.delete(e.target);
        player.play(id, A({ x: tmp[0], z: tmp[2], team: ti ? ti.team : e.team }));
        return;
      }
      case 'land': {
        const L = leaps.get(e.unit);
        if (!L) return;
        leaps.delete(e.unit);
        const x = where(e.unit) ? tmp[0] : L.x, z = where(e.unit) ? tmp[2] : L.z;
        player.play(L.id, A({ x, z, rank: L.rank, team: L.team, source: e.unit }));
        return;
      }
      case 'channelEnd': player.stopWhere((I) => I.src === e.unit && I.def.channel); return;
      case 'heatBurst': player.play('brannoc.e', A({ source: e.unit, team: teamOf(e.unit) })); return;
      case 'resonance': player.play('wren.trait', A({ source: e.unit, team: teamOf(e.unit) })); return;
      case 'levelUp': player.play('levelUp', A({ source: e.unit, team: teamOf(e.unit) })); return;
      case 'respawned': player.play('respawn', A({ x: e.x, z: e.z, team: teamOf(e.unit) })); return;
      case 'holdFast': {
        const ids = opts.structures ? opts.structures(e.team) : [];
        for (const id of ids) player.play(e.team === 1 ? 'holdFast.veil' : 'holdFast.ember', A({ source: id, team: e.team }));
        return;
      }
      case 'telegraph': {
        const id = e.ability + ':telegraph';
        if (FX[id]) player.play(id, A({ source: e.unit, x: e.x, z: e.z, team: 2 }));
        return;
      }
      case 'recall': case 'recallStart': {
        const team = teamOf(e.unit);
        recalls.set(e.unit, player.play('recall', A({ source: e.unit, team })));
        return;
      }
      case 'recallEnd': case 'recallCancel': case 'recalled': {
        const h = recalls.get(e.unit);
        if (h) player.stop(h);
        recalls.delete(e.unit);
        if (t === 'recalled' && e.x !== undefined) player.play('recall:arrive', A({ x: e.x, z: e.z }));
        return;
      }
      case 'statusApplied': case 'statusAdded': case 'statusRemoved': case 'statusEnded': {
        const id = e.unit ?? e.target, name = e.status ?? e.id;
        if (MARKS[name]) mark(id, name, t === 'statusApplied' || t === 'statusAdded');
        return;
      }
      default:
    }
  }

  // Start or end a unit mark (MARKS). Idempotent.
  function mark(id, name, on) {
    const eff = MARKS[name];
    if (!eff || id == null || id < 0) return;
    let m = marks.get(id);
    const h = m ? m[name] : 0;
    if (on && !h) { if (!m) marks.set(id, m = {}); m[name] = player.play(eff, A({ source: id, team: teamOf(id) })); }
    else if (!on && h) { player.stop(h); m[name] = 0; }
  }

  function onAnimEvent(e) {
    const o = info(e.id);
    const kind = o ? o.kind : '';
    if (FOOT.test(e.name)) {
      if (HEAVY[kind] && where(e.id)) player.play('step.dust', A({ x: tmp[0], z: tmp[2] }));
      return;
    }
    if (e.name === 'hit' && kind === 'cindermaw') { player.play('cindermaw.maul', A({ source: e.id, target: o.target ?? -1, team: 2, x: o.tx, z: o.tz })); return; }
    if (e.name === 'shake') { pendingShake = Math.max(pendingShake, 1); return; }
    const cue = CUES[e.name] || (e.name === 'sfx' ? null : CUES[e.data]);
    if (cue) player.play(cue, A({ source: e.id, team: o ? o.team : 0 }));
  }

  const fx = {
    FX, player, weatherSys, lifeSys,
    stores: ownFlying ? [flying, held, ambFlying, ambHeld] : [held, ambFlying, ambHeld],
    ambient: { flying: ambFlying, held: ambHeld, pen: ambPen },
    mark,
    play: (id, a = {}) => player.play(id, a),
    stop: (h) => player.stop(h),
    onSimEvent, onAnimEvent,
    // Pen steps follow the camera zoom; the view rect feeds weather and life.
    setCamera(ci) {
      // the pen draws in base texels (engine/render/size.js); the engine draws each pen particle detail texels wide
      if (ci && ci.texelWorld) {
        const detail = ci.detail || 1, tw = ci.texelWorld * detail;
        player.setTexel(tw); ambPen.setTexel(tw);
        // The particle pass rounds each pixel to a whole number of texels.
        // Match that spacing on fractional grids to avoid holes in sprites.
        player.pen.spriteStep = Math.min(1, Math.round(detail) / detail);
      }
      if (ci && ci.rect) { player.pen.setView(ci.rect); camRect[0] = ci.rect[0]; camRect[1] = ci.rect[1]; camRect[2] = ci.rect[2]; camRect[3] = ci.rect[3]; haveRect = true; }
    },
    setView(v) { view = v; },
    update(dt, sink, v) {
      const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
      if (v) view = v;
      clock += dt;
      ambHeld.clear(); // last frame's ambient pixels do not take room from the effects
      player.pen.begin();
      if (ownFlying) flying.update(dt);
      player.update(dt, sink, true);
      ambFlying.update(dt);
      ambPen.begin();
      if (view) {
        weatherSys.update(dt, view, sink);
        lifeSys.update(dt, view, view.units, sink);
      }
      if (pendingShake && sink && sink.shake && !opts.reducedMotion) sink.shake(pendingShake, pendingDur);
      pendingShake = 0; pendingDur = 0.1;
      if (ultUntil.size) for (const [u, t] of ultUntil) if (t <= clock) ultUntil.delete(u);
      lastMs = (typeof performance !== 'undefined' ? performance.now() : 0) - t0;
    },
    weather(id) { weatherSys.set(id); },
    clear() { ultUntil.clear(); pendingShake = 0; player.clear(); leaps.clear(); toggles.clear(); recalls.clear(); stages.clear(); marks.clear(); ambFlying.update(1e9); ambHeld.clear(); if (ownFlying) flying.clear(); },
    stats() {
      let view = 0;
      for (const o of opts.others || []) view += o.count;
      return { particles: player.particles, effects: flying.count + held.count, ambient: ambFlying.count + ambHeld.count, view,
        flying: flying.count, held: held.count, ambientFlying: ambFlying.count, ambientHeld: ambHeld.count,
        lights: player.lights + lifeSys.lights, decals: player.decals, active: player.active, critters: lifeSys.count, ms: lastMs, shakes };
    },
  };
  return fx;
}
