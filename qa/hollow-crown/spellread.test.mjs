// P4B readable spells (finding M-SPELLREAD), node part. Run: node qa/hollow-crown/spellread.test.mjs
//  1. every active hero ability has a windup (`<id>:windup`) with a ground mark in viewer-relative
//     colour, alpha >= 0.45 and a dotted rim; its shape and size follow the ability data
//  2. the mark starts on the sim's castStart (the same update) and the cast stops it
//  3. colours are viewer relative: ally teal, enemy red-orange; setViewer(1) swaps them
//  4. a cone or line rim is dotted (gaps along the edge); a circle rim is a dotted ring decal
//  5. every hero shape decal (not scorch marks or shadows) uses the side colour, alpha >= 0.45
//  6. every ultimate shakes the camera; all 6 heroes have at least one shake
//  7. an unseen enemy caster's windup draws no mark round itself
import assert from 'node:assert/strict';
import { FX, createFx } from '../../public/hollow-crown/game/fx/index.js';
import { createPlayer, SIDE, SPINE_W } from '../../public/hollow-crown/game/fx/player.js';
import { aimShape } from '../../public/hollow-crown/game/fx/abilities/aim.js';
import { ABILITY_BY_ID, abilityInfo } from '../../public/hollow-crown/game/content/abilities.js';

let passed = 0, failed = 0;
function check(name, fn) {
  try { const note = fn(); passed++; console.log('ok   ' + name + (note ? '\n     ' + note : '')); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e && e.message).split('\n').join('\n     ')); }
}

const HEROES = ['brannoc', 'sela', 'oriel', 'mirrow', 'gorrum', 'wren'];
const ACTIVE = Object.values(ABILITY_BY_ID).filter((a) => HEROES.includes(a.id.split('.')[0]) && /\.[qwer]$/.test(a.id) && a.target !== 'passive' && a.target !== 'toggle');
const sideDecals = (d) => (d.parts || []).flatMap((p) => (p.parts ? sideDecals(p) : p.decal ? [p.decal] : []));

check('1 every active hero ability has a side-coloured windup mark with a dotted rim, shaped from the data', () => {
  assert.ok(ACTIVE.length >= 20, `only ${ACTIVE.length} active abilities`);
  const rows = [];
  for (const a of ACTIVE) {
    const w = FX[a.id + ':windup'];
    assert.ok(w && w.windup, `${a.id}: no windup effect`);
    assert.ok((w.parts || []).some((q) => q.play === a.id + ':aim'), `${a.id}: the windup does not play the mark`);
    const ds = sideDecals(FX[a.id + ':aim']).filter((d) => d.color === 'side');
    assert.equal(ds.length, 1, `${a.id}: ${ds.length} side marks`);
    const d = ds[0], info = abilityInfo(a.id);
    assert.ok(d.alpha >= 0.45, `${a.id}: alpha ${d.alpha}`);
    assert.ok(d.rim, `${a.id}: no rim`);
    if (info.shape) assert.equal(d.shape, info.shape, `${a.id}: shape ${d.shape} vs data ${info.shape}`);
    if (info.shape === 'circle' && a.target === 'point') assert.equal(d.r, info.radius, `${a.id}: radius`);
    if (info.shape === 'cone') assert.ok(Math.abs(d.spread - info.angle * Math.PI / 360) < 1e-9 && d.r === info.range, `${a.id}: cone size`);
    if (info.shape === 'line') assert.ok(d.width === info.width && d.r === info.range, `${a.id}: line size`);
    rows.push(`${a.id} ${d.shape}`);
  }
  const shapes = new Set(rows.map((r) => r.split(' ')[1]));
  assert.deepEqual([...shapes].sort(), ['circle', 'cone', 'line']);
  return `${rows.length} abilities: ${rows.join(', ')}`;
});

// A small fake world: unit 1 (team 0) at (10, 10), unit 2 (team 1) at (14, 10).
const UNITS = { 1: [10, 0, 10, 0], 2: [14, 0, 10, 1] };
const pos = (id, out) => { const u = UNITS[id]; if (!u) return false; out[0] = u[0]; out[1] = u[1]; out[2] = u[2]; return true; };
const info = (id) => (UNITS[id] ? { kind: 'brannoc', team: UNITS[id][3], faction: 'emberhold', hero: 'brannoc', ranged: false, structure: null, target: -1, hp: 1, hpMax: 1 } : null);
const newSink = () => ({ lights: [], decals: [], shake() {} });
const sideOf = (sink) => sink.decals.filter((d) => d.color === SIDE.ally || d.color === SIDE.enemy);

check('2 the mark starts on castStart (same update) and the cast stops it', () => {
  const fx = createFx({ sim: true, pos, info, seed: 3 });
  const rows = [];
  for (const a of ACTIVE) {
    fx.clear();
    const target = a.target === 'unit' ? (/ally/.test(a.targetMask || '') ? 1 : 2) : -1;
    fx.onSimEvent({ type: 'castStart', unit: 1, slot: 0, ability: a.id, x: 13, z: 11, target, ticks: 8 }, 'castStart');
    const sink = newSink();
    fx.update(1 / 60, sink);
    assert.ok(sideOf(sink).length >= 1, `${a.id}: no mark in the first update after castStart`);
    fx.onSimEvent({ type: 'cast', unit: 1, slot: 0, ability: a.id, x: 13, z: 11, target, rank: 1 }, 'cast');
    rows.push(a.id);
  }
  // the windup is stopped: one ability with no cast-time decal shows none after the cast
  fx.clear();
  fx.onSimEvent({ type: 'castStart', unit: 1, ability: 'sela.q', x: 15, z: 10, target: -1, ticks: 10 }, 'castStart');
  fx.update(1 / 60, newSink());
  fx.onSimEvent({ type: 'cast', unit: 1, ability: 'sela.q', x: 15, z: 10, target: -1, rank: 1 }, 'cast');
  let s = newSink(); fx.update(1 / 60, s); s = newSink(); fx.update(1 / 60, s);
  assert.equal(sideOf(s).length, 0, 'sela.q windup mark still drawn after the cast');
  return `${rows.length} windups seen in the first update`;
});

check('3 colours are viewer relative: ally teal, enemy red-orange; setViewer(1) swaps them', () => {
  const p = createPlayer(FX, { pos, seed: 1 });
  const colorOf = (team) => {
    p.clear();
    p.play('brannoc.q:windup', { source: team === 0 ? 1 : 2, x: 12, z: 12, team });
    const sink = newSink(); p.update(0.05, sink);
    return sink.decals.find((d) => d.shape === 'circle').color;
  };
  assert.equal(colorOf(0), SIDE.ally); assert.equal(colorOf(1), SIDE.enemy);
  p.setViewer(1);
  assert.equal(colorOf(0), SIDE.enemy); assert.equal(colorOf(1), SIDE.ally);
  p.setViewer(0);
  p.clear(); p.play('brannoc.q:windup', { x: 12, z: 12, team: 2 });
  const sink = newSink(); p.update(0.05, sink);
  assert.equal(sink.decals[0].color, SIDE.neutral);
  return `ally ${SIDE.ally}, enemy ${SIDE.enemy}, monsters ${SIDE.neutral}`;
});

check('4 rims are dotted: gaps along cone and line edges, a dotted ring decal round circles; cones and lines have a solid spine', () => {
  const out = [];
  for (const id of ['sela.r', 'brannoc.w', 'oriel.q', 'wren.q', 'brannoc.q', 'wren.w']) {
    const p = createPlayer(FX, { pos, seed: 1 });
    p.play(id + ':windup', { source: 1, x: 16, z: 10, team: 0 });
    const sink = newSink(); p.update(0.05, sink);
    const shape = aimShape(id).shape;
    if (shape === 'circle') {
      const ring = sink.decals.find((d) => d.shape === 'ring');
      assert.ok(ring && ring.dotted && ring.alpha >= 0.9, `${id}: no dotted rim ring`);
      // bold marks: one fill at full size from the first frame, a second fill that grows to the rim
      const fills = sink.decals.filter((d) => d.shape === 'circle').map((d) => d.r).sort((a, b) => a - b);
      assert.ok(fills.length === 2 && fills[1] === ring.r && fills[0] < ring.r, `${id}: fills ${fills.join(', ')} vs rim ${ring.r} (one full, one growing)`);
      const dark = sink.decals.find((d) => d.shape === 'ring' && d.r > ring.r);
      assert.ok(dark && dark.color !== ring.color, `${id}: no dark outline outside the rim`);
      out.push(`${id} ring r ${ring.r}`);
      continue;
    }
    // dashes: thin line decals along the edges, each followed by a gap as long as itself
    const dashes = sink.decals.filter((d) => d.shape === 'line' && d.width <= 0.3 && d.width > SPINE_W && d.color === SIDE.ally); // bright dashes (not the spine) (bold rims fill the gaps dark)
    const full = aimShape(id), r = full.r;
    const edge = shape === 'cone' ? 2 * r + 2 * full.spread * r : 2 * r + full.width;
    const drawn = dashes.reduce((t, d) => t + d.r, 0);
    assert.ok(dashes.length >= 8, `${id}: ${dashes.length} rim dashes`);
    assert.ok(dashes.every((d) => d.alpha >= 0.9), `${id}: faint dashes`);
    assert.ok(drawn > edge * 0.3 && drawn < edge * 0.7, `${id}: dashes cover ${(drawn / edge).toFixed(2)} of the edge (dotted: about half)`);
    // the spine: solid bright lines (the shaft and two barbs) between dark ones
    const spine = sink.decals.filter((d) => d.shape === 'line' && d.width === SPINE_W);
    assert.ok(spine.filter((d) => d.color === SIDE.ally).length === 3 && spine.length === 7, `${id}: spine ${spine.length} lines`);
    out.push(`${id} ${shape} ${dashes.length} dashes, ${(drawn / edge).toFixed(2)} of the edge`);
  }
  return out.join(', ');
});

check('5 every hero shape decal uses the side colour with alpha >= 0.45 (scorch marks and shadows aside)', () => {
  const bad = [], all = [];
  for (const [id, d] of Object.entries(FX)) {
    if (!HEROES.includes(id.split('.')[0])) continue;
    for (const D of sideDecals(d)) {
      if (D.shape === 'scorch') continue;
      if (id === 'gorrum.r' && D.color === '#10131f') continue; // the Elder's shadow, not an area
      all.push(id);
      if (D.color !== 'side' || !(D.alpha >= 0.45)) bad.push(`${id} ${D.shape} ${D.color} ${D.alpha}`);
    }
  }
  assert.deepEqual(bad, []);
  return `${all.length} shape decals`;
});

check('6 every ultimate shakes; all 6 heroes have at least one shake', () => {
  const shakes = (d, seen = new Set()) => {
    if (!d || seen.has(d.id)) return 0;
    seen.add(d.id);
    let n = 0;
    const walk = (ps) => { for (const p of ps || []) { if (p.shake) n++; if (p.parts) walk(p.parts); if (p.play) n += shakes(FX[p.play], seen); } };
    walk(d.parts);
    for (const k of ['land', 'shot', 'impact']) if (d[k]) n += shakes(FX[d[k]], seen);
    if (d.shot && FX[d.shot] && FX[d.shot].impact) n += shakes(FX[FX[d.shot].impact], seen);
    return n;
  };
  const rows = [];
  for (const h of HEROES) {
    const ult = shakes(FX[h + '.r']);
    let all = 0;
    for (const [id, d] of Object.entries(FX)) if (id.startsWith(h + '.')) all += (d.parts || []).filter((p) => p.shake).length;
    assert.ok(ult >= 1, `${h}.r has no shake`);
    assert.ok(all >= 1, `${h} has no shake`);
    rows.push(`${h} ult ${ult}, all ${all}`);
  }
  return rows.join('; ');
});

check('7 an unseen enemy caster draws no mark round itself; a point mark still shows', () => {
  const p = createPlayer(FX, { pos, seed: 1 });
  p.setViewer(0, (id) => id !== 2);
  p.play('brannoc.w:windup', { source: 2, x: 10, z: 10, team: 1 });
  let sink = newSink(); p.update(0.05, sink);
  assert.equal(sink.decals.length, 0, 'cone of an unseen caster drawn');
  p.clear();
  p.play('brannoc.q:windup', { source: 2, x: 11, z: 10, team: 1 });
  sink = newSink(); p.update(0.05, sink);
  assert.ok(sink.decals.length >= 1, 'point mark hidden');
  p.setViewer(0, null);
  p.clear();
  p.play('brannoc.w:windup', { source: 2, x: 10, z: 10, team: 1 });
  sink = newSink(); p.update(0.05, sink);
  assert.ok(sink.decals.length >= 1, 'cone hidden with no seen hook');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
