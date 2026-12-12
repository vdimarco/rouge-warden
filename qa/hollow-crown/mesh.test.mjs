// Node checks for the Hollow Crown model builder (package E4). No DOM, no GL.
// Run: node qa/hollow-crown/mesh.test.mjs
// Checks: every primitive and op gives closed meshes with consistent outward winding and unit normals
// that agree with the faces; lathe, extrude, sweep, SDF surface nets and greedy voxels give fixed
// vertex and triangle counts; buildRecipe is deterministic by seed; validateRecipe rejects an unknown
// op, a missing bone, an off-palette color and a triangle budget overrun; terrain and noise basics.
// R0a: lathe split columns, paint per polygon (no half-quad colors), band and brick rows cut into
// lathe parts, smooth normals on curved parts, and no GPU module in the engine/mesh import graph.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../../public/hollow-crown/engine/mesh/index.js';
import { faceGroups } from '../../public/hollow-crown/engine/mesh/build.js'; // internal helper, not in API.md
import { m4, q4 } from '../../public/hollow-crown/engine/core/index.js';

let passed = 0, failed = 0;
function check(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n     ') : e)); }
}

// ---------- mesh analysis (test only) ----------
const verts = (m) => m.positions.length / 3;
const tris = (m) => m.indices.length / 3;

// Weld positions on a fine grid, then check that the surface is watertight: every directed edge
// (split at any welded vertex lying inside it, so T-junctions from greedy meshing count too) is
// matched by exactly one opposite edge piece. That also proves consistent winding.
function analyse(m, { eps = 1e-5 } = {}) {
  const n = verts(m), key = new Map(), id = new Int32Array(n), pts = [];
  for (let i = 0; i < n; i++) {
    const k = Math.round(m.positions[i * 3] / eps) + ',' + Math.round(m.positions[i * 3 + 1] / eps) + ',' + Math.round(m.positions[i * 3 + 2] / eps);
    let v = key.get(k);
    if (v === undefined) { v = pts.length; key.set(k, v); pts.push([m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]]); }
    id[i] = v;
  }
  const I = m.indices, edges = new Map();
  let volume = 0, degenerate = 0, badNormal = 0;
  const addEdge = (a, b) => { const k = a + '>' + b; edges.set(k, (edges.get(k) || 0) + 1); };
  // Split an edge at welded points on its segment (brute force; test meshes are small).
  const split = (a, b) => {
    const A = pts[a], B = pts[b], d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    const on = [];
    if (pts.length < 6000) {
      for (let v = 0; v < pts.length; v++) {
        if (v === a || v === b) continue;
        const P = pts[v], w = [P[0] - A[0], P[1] - A[1], P[2] - A[2]];
        const t = (w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / L2;
        if (t <= 1e-6 || t >= 1 - 1e-6) continue;
        const e0 = w[0] - t * d[0], e1 = w[1] - t * d[1], e2 = w[2] - t * d[2];
        if (e0 * e0 + e1 * e1 + e2 * e2 < 1e-10) on.push([t, v]);
      }
    }
    on.sort((x, y) => x[0] - y[0]);
    let prev = a;
    for (const [, v] of on) { addEdge(prev, v); prev = v; }
    addEdge(prev, b);
  };
  for (let t = 0; t < I.length; t += 3) {
    const a = id[I[t]], b = id[I[t + 1]], c = id[I[t + 2]];
    const A = pts[a], B = pts[b], C = pts[c];
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const fn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const fl = Math.hypot(fn[0], fn[1], fn[2]);
    if (a === b || b === c || a === c || fl < 1e-12) { degenerate++; continue; }
    volume += (A[0] * (B[1] * C[2] - B[2] * C[1]) + A[1] * (B[2] * C[0] - B[0] * C[2]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
    split(a, b); split(b, c); split(c, a);
    for (const vi of [I[t], I[t + 1], I[t + 2]]) {
      const nx = m.normals[vi * 3], ny = m.normals[vi * 3 + 1], nz = m.normals[vi * 3 + 2];
      const l = Math.hypot(nx, ny, nz);
      if (!(Math.abs(l - 1) < 1e-3) || (nx * fn[0] + ny * fn[1] + nz * fn[2]) / fl < 0.05) badNormal++;
    }
  }
  let open = 0, nonManifold = 0;
  for (const [k, c] of edges) {
    const [a, b] = k.split('>');
    const r = edges.get(b + '>' + a) || 0;
    if (r === 0) open++;
    else if (c !== 1 || r !== 1) nonManifold++;
  }
  return { open, nonManifold, volume, degenerate, badNormal, welded: pts.length };
}
function assertSolid(name, m, opts) {
  const a = analyse(m, opts);
  assert.equal(a.open, 0, `${name}: ${a.open} open edges`);
  assert.equal(a.nonManifold, 0, `${name}: ${a.nonManifold} edges used more than twice`);
  assert.equal(a.degenerate, 0, `${name}: ${a.degenerate} degenerate triangles`);
  assert.equal(a.badNormal, 0, `${name}: ${a.badNormal} corner normals not unit or not along the face`);
  assert.ok(a.volume > 0, `${name}: signed volume ${a.volume} (winding must face out)`);
  return a;
}
function assertFormat(name, m) {
  const n = verts(m);
  assert.ok(m.positions instanceof Float32Array, name + ' positions');
  assert.ok(m.normals instanceof Float32Array && m.normals.length === n * 3, name + ' normals');
  assert.ok(m.colors instanceof Uint8Array && m.colors.length === n * 4, name + ' colors');
  assert.ok(m.attrs instanceof Uint8Array && m.attrs.length === n * 4, name + ' attrs');
  assert.ok(m.indices instanceof (n > 65535 ? Uint32Array : Uint16Array), name + ' index type');
  for (let i = 0; i < m.indices.length; i++) assert.ok(m.indices[i] < n, name + ' index range');
  for (let i = 0; i < m.positions.length; i++) assert.ok(Number.isFinite(m.positions[i]), name + ' finite');
}

// ---------- primitives ----------
const PRIMS = {
  box: [M.box(1, 2, 0.5), 24, 12],
  roundBox1: [M.roundBox(1, 1, 1, 0.2, 1), 216, 108],
  roundBox2: [M.roundBox(2, 1, 1, 0.25, 2), 600, 300],
  cylinder8: [M.cylinder(0.5, 1, 8), 48, 28],
  cone8: [M.cone(0.5, 1, 8), 32, 14],
  sphere1: [M.sphere(1, 1), 240, 80],
  sphere2: [M.sphere(0.5, 2), 960, 320],
  capsule8: [M.capsule(0.3, 0.6, 8), 144, 64],
  torus: [M.torus(1, 0.3, 8, 6), 192, 96],
  wedge: [M.wedge(1, 1, 1), 18, 8],
};
check('primitives: closed, outward winding, unit face normals, exact counts', () => {
  for (const [name, [m, v, t]] of Object.entries(PRIMS)) {
    assertFormat(name, m);
    assertSolid(name, m);
    assert.equal(verts(m), v, name + ' vertex count');
    assert.equal(tris(m), t, name + ' triangle count');
  }
});
check('primitives: sizes and volumes', () => {
  const b = M.bounds(M.box(1, 2, 0.5));
  assert.deepEqual([...b.size].map((x) => +x.toFixed(6)), [1, 2, 0.5]);
  assert.deepEqual([...b.center].map((x) => +x.toFixed(6) + 0), [0, 0, 0]);
  const vb = analyse(M.box(1, 2, 0.5)).volume;
  assert.ok(Math.abs(vb - 1) < 1e-6, 'box volume ' + vb);
  const vs = analyse(M.sphere(1, 3)).volume;
  assert.ok(vs > 4.0 && vs < 4.19, 'sphere volume near 4/3 pi: ' + vs);
  const cb = M.bounds(M.cone(0.5, 2, 6));
  assert.ok(Math.abs(cb.min[1] + 1) < 1e-6 && Math.abs(cb.max[1] - 1) < 1e-6, 'cone centred on y');
  const rb = M.bounds(M.roundBox(2, 1, 1, 0.25, 2));
  assert.ok(Math.abs(rb.size[0] - 2) < 1e-6 && Math.abs(rb.size[1] - 1) < 1e-6, 'roundBox outer size');
});
check('plane: open grid with up normals', () => {
  const p = M.plane(2, 1, 4);
  assert.equal(verts(p), 25); assert.equal(tris(p), 32);
  for (let i = 0; i < verts(p); i++) assert.equal(p.normals[i * 3 + 1], 1);
});

// ---------- lathe, extrude, sweep ----------
check('lathe: counts, caps, poles, twist', () => {
  const tower = M.lathe([[0.5, 0], [0.45, 2], [0.6, 2.1], [0.6, 2.4], [0, 3]], 8);
  // 3 quad segments x 8 + 1 pole segment x 8 tris + bottom cap (8 verts, 6 tris)
  assert.equal(tris(tower), 3 * 16 + 8 + 6); assert.equal(verts(tower), 3 * 32 + 24 + 8);
  assertSolid('lathe tower', tower);
  const pot = M.lathe([[0, 0], [0.3, 0.05], [0.4, 0.3], [0.2, 0.5], [0, 0.55]], 6);
  assert.equal(tris(pot), 6 + 2 * 12 + 6); assertSolid('lathe pot', pot);
  const tw = M.lathe([[0.5, 0], [0.5, 1], [0.5, 2]], 6, { twist: 30 });
  assertSolid('lathe twist', tw);
  const open = M.lathe([[0.5, 0], [0.5, 1]], 6, { cap: false });
  assert.equal(tris(open), 12);
  assert.ok(analyse(open).open > 0, 'cap false leaves the ends open');
});
const STAR = [];
for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.4 : 1; STAR.push([Math.cos(a) * r, Math.sin(a) * r]); }
check('extrude: concave star, steps and bevel', () => {
  const s = M.extrude(STAR, 0.3);
  assert.equal(verts(s), 4 * 10 + 2 * 10); assert.equal(tris(s), 2 * 10 + 2 * 8);
  assertSolid('extrude star', s);
  const s2 = M.extrude(STAR.slice().reverse(), 0.3, { steps: 3 });
  assert.equal(tris(s2), 2 * 30 + 16); assertSolid('extrude star cw input, 3 steps', s2);
  const sq = M.extrude([[0, 0], [1, 0], [1, 1], [0, 1]], 0.5, { bevel: 0.1 });
  assert.equal(tris(sq), 2 * 4 + 2 * 2 + 4 * 4); assert.equal(verts(sq), 16 + 8 + 32);
  assertSolid('extrude bevel', sq);
  const bz = M.bounds(sq);
  assert.ok(Math.abs(bz.size[2] - 0.5) < 1e-6, 'depth along z, centred');
});
check('sweep: counts, scale and twist along a bent path', () => {
  const path = [[0, 0, 0], [0, 1, 0], [0.5, 1.8, 0], [1.4, 2.2, 0.2]];
  const sh = [[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1]];
  const s = M.sweep(sh, path, { scale: (t) => 1 - 0.6 * t, twist: (t) => 45 * t });
  assert.equal(tris(s), 3 * 4 * 2 + 2 * 2); assert.equal(verts(s), 3 * 4 * 4 + 8);
  assertSolid('sweep', s);
  const blade = M.sweep(STAR, [[0, 0, 0], [0, 0, 1], [0, 0.2, 2]]);
  assertSolid('sweep star', blade);
});

// ---------- SDF surface nets ----------
const S = M.sdf;
check('sdf: distance functions', () => {
  const f = M.compileSdf(S.sphere(1));
  assert.ok(Math.abs(f(2, 0, 0) - 1) < 1e-9 && Math.abs(f(0, 0, 0) + 1) < 1e-9);
  const b = M.compileSdf(S.box([2, 2, 2]));
  assert.ok(Math.abs(b(2, 0, 0) - 1) < 1e-9);
  const u = M.compileSdf(S.subtract(S.box([2, 2, 2]), S.sphere(0.5)));
  assert.ok(u(0, 0, 0) > 0 && u(0.8, 0, 0) < 0);
  const t = M.compileSdf(S.translate([1, 0, 0], S.sphere(0.5)));
  assert.ok(Math.abs(t(1, 0, 0) + 0.5) < 1e-9);
  const sm = M.compileSdf(S.smoothUnion([S.sphere(0.5), S.translate([0.8, 0, 0], S.sphere(0.5))], 0.3));
  const hard = M.compileSdf(S.union([S.sphere(0.5), S.translate([0.8, 0, 0], S.sphere(0.5))]));
  assert.ok(sm(0.4, 0.45, 0) < hard(0.4, 0.45, 0), 'smooth union fills the neck');
  const c = M.compileSdf(S.cone(0.5, 1));
  assert.ok(Math.abs(c(0, 0.5, 0)) < 1e-9 && c(0, 0, 0) < 0 && c(0, 0.6, 0) > 0);
  const tor = M.compileSdf(S.torus(1, 0.25));
  assert.ok(Math.abs(tor(1, 0, 0) + 0.25) < 1e-9);
  const m = M.compileSdf(S.mirror('x', S.translate([0.5, 0, 0], S.sphere(0.2))));
  assert.ok(m(-0.5, 0, 0) < 0);
});
check('sdf: surface nets give closed meshes with fixed counts', () => {
  const sp = M.meshSdf(S.sphere(1), null, 0.25);
  assertSolid('nets sphere', sp);
  const sp2 = M.meshSdf(S.sphere(1), null, 0.25);
  assert.equal(verts(sp), verts(sp2)); assert.equal(tris(sp), tris(sp2));
  assert.deepEqual([verts(sp), tris(sp)], [1620, 540], 'sphere r1 voxel 0.25 counts (pinned)');
  const blob = M.meshSdf(S.smoothUnion([S.sphere(0.6), S.translate([0.9, 0.2, 0], S.capsule(0.6, 0.3))], 0.25), null, 0.15);
  assertSolid('nets blob', blob);
  assert.deepEqual([verts(blob), tris(blob)], [2496, 832], 'blob counts (pinned)');
  const twisted = M.meshSdf(S.twist(1.2, S.box([0.6, 1.6, 0.6])), null, 0.12);
  assertSolid('nets twisted box', twisted);
  const rock = M.meshSdf(S.displace({ amount: 0.12, freq: 2.5, seed: 7 }, S.ellipsoid([1, 0.6, 0.8])), null, 0.15);
  assertSolid('nets displaced rock', rock);
  const b = M.bounds(sp);
  assert.ok(b.max[0] > 0.9 && b.max[0] < 1.1, 'sphere radius kept: ' + b.max[0]);
});
check('decimate: merges flat faces, keeps the solid closed', () => {
  const box = M.meshSdf(S.box([1, 1, 1]), null, 0.1);
  const before = tris(box);
  const d = M.decimate(box, 2);
  assertSolid('decimated box', d);
  assert.ok(tris(d) < before / 2, `decimate ${before} -> ${tris(d)}`);
  const vb = analyse(box).volume, vd = analyse(d).volume;
  assert.ok(Math.abs(vb - vd) / vb < 0.02, `volume kept ${vb} vs ${vd}`);
  const sp = M.sphere(1, 2);
  assert.equal(tris(M.decimate(sp, 1)), tris(sp), 'curved surface not decimated at 1 deg');
});

// ---------- voxels ----------
check('voxels: greedy mesh counts and closed', () => {
  const a = M.createVoxels(4, 4, 4);
  a.set(0, 0, 0, '#9c4a2f'); a.set(1, 0, 0, '#9c4a2f');
  let g = M.greedyMesh(a);
  assert.deepEqual([verts(g), tris(g)], [24, 12], 'one bar of one color = 6 quads');
  assertSolid('bar', g);
  const b = M.createVoxels(3, 3, 3);
  for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) b.set(x, y, z, '#5d605c');
  g = M.greedyMesh(b);
  assert.deepEqual([verts(g), tris(g)], [24, 12], 'full 3x3x3 = 6 quads');
  const c = M.createVoxels(2, 1, 1);
  c.set(0, 0, 0, '#9c4a2f'); c.set(1, 0, 0, '#b8862f');
  g = M.greedyMesh(c);
  assert.deepEqual([verts(g), tris(g)], [40, 20], 'two colors = 10 quads');
  assertSolid('two colors', g);
  const d = M.createVoxels(5, 4, 3);
  const rng = (() => { let s = 7; return () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); })();
  // a stepped ruin wall (no voxels touching only along an edge) with random brick colors
  for (let x = 0; x < 5; x++) for (let y = 0; y < 4; y++) for (let z = 0; z < 3; z++) if (y <= 3 - Math.floor(x * 0.7) && (z > 0 || y < 2)) d.set(x, y, z, rng() < 0.5 ? '#9c4a2f' : '#5a2e22', rng() < 0.5 ? 1 : 0);
  g = M.greedyMesh(d, { size: 0.25 });
  assertSolid('random ruin (T-junctions split)', g, { eps: 1e-6 });
  const g2 = M.greedyMesh(d, { size: 0.25 });
  assert.deepEqual([verts(g), tris(g)], [verts(g2), tris(g2)]);
  const mat = new Set(); for (let i = 0; i < verts(g); i++) mat.add(g.attrs[i * 4]);
  assert.deepEqual([...mat].sort(), [0, 1], 'materials kept per face');
});

// ---------- ops ----------
check('ops: merge, transform, mirror, flat and smooth normals, paint, material, bone, jitter', () => {
  const a = M.box(1, 1, 1), b = M.cylinder(0.3, 1, 6);
  const mg = M.merge(a, b);
  assert.equal(verts(mg), verts(a) + verts(b)); assert.equal(tris(mg), tris(a) + tris(b));
  const t = m4.fromRT(m4.create(), q4.fromEuler ? q4.fromEuler(q4.create(), 0.3, 0.7, 0.1) : [0, 0, 0, 1], [2, 1, 0]);
  assertSolid('transform', M.transform(M.box(1, 2, 3), t));
  const neg = m4.create(); neg[0] = -1;
  assertSolid('transform with negative scale', M.transform(M.cone(0.4, 1, 5), neg));
  const half = M.transform(M.wedge(1, 1, 1), m4.fromRT(m4.create(), [0, 0, 0, 1], [1, 0, 0]));
  const mir = M.mirror(half, 'x');
  assertSolid('mirror', mir);
  assert.ok(Math.abs(M.bounds(mir).center[0] + 1) < 1e-6, 'mirror across x');
  const fl = M.flatNormals(M.sphere(1, 1));
  assert.equal(verts(fl), 240); assertSolid('flatNormals', fl);
  const sm = M.smoothNormals(M.sphere(1, 2), 60);
  assertSolid('smoothNormals', sm);
  assert.ok(verts(sm) < verts(M.sphere(1, 2)), 'smooth welds shared corners');
  const smb = M.smoothNormals(M.box(1, 1, 1), 30);
  assert.equal(verts(smb), 24, 'box corners stay hard at 30 deg');
  const p = M.paint(M.box(1, 1, 1), (pos) => (pos[1] > 0 ? '#ffd27a' : [10, 20, 30, 255]));
  let top = 0; for (let i = 0; i < verts(p); i++) if (p.colors[i * 4] === 255) top++;
  assert.equal(top, 12, 'paint per vertex');
  const pf = M.paint(M.box(1, 1, 1), (pos, n) => (n[1] > 0.5 ? '#ff0000' : '#00ff00'), { perFace: true });
  assertSolid('paint per face', pf);
  const sb = M.setBone(M.setMaterial(M.box(1, 1, 1), 7), 5);
  for (let i = 0; i < verts(sb); i++) assert.deepEqual([...sb.attrs.subarray(i * 4, i * 4 + 4)], [7, 5, 5, 0]);
  const j1 = M.jitter(M.roundBox(1, 1, 1, 0.2, 1), 3, 0.05), j2 = M.jitter(M.roundBox(1, 1, 1, 0.2, 1), 3, 0.05);
  assertSolid('jitter', j1);
  assert.deepEqual(Array.from(j1.positions), Array.from(j2.positions), 'jitter deterministic by seed');
  const j3 = M.jitter(M.roundBox(1, 1, 1, 0.2, 1), 4, 0.05);
  assert.notDeepEqual(Array.from(j1.positions), Array.from(j3.positions), 'other seed, other jitter');
});

// ---------- noise ----------
check('noise: seeded, bounded, smooth', () => {
  const n1 = M.createNoise(11), n2 = M.createNoise(11), n3 = M.createNoise(12);
  let same = true, diff = false, lo = 9, hi = -9;
  for (let i = 0; i < 500; i++) {
    const x = i * 0.137, y = i * 0.071, z = i * 0.031;
    const a = n1.simplex3(x, y, z), b = n2.simplex3(x, y, z), c = n3.simplex3(x, y, z);
    if (a !== b) same = false; if (a !== c) diff = true;
    lo = Math.min(lo, a, n1.value2(x, y), n1.fbm3(x, y, z, 4)); hi = Math.max(hi, a, n1.value2(x, y), n1.fbm3(x, y, z, 4));
  }
  assert.ok(same && diff); assert.ok(lo >= -1 && hi <= 1, `range ${lo} ${hi}`);
  assert.ok(Math.abs(n1.simplex2(1, 1) - n1.simplex2(1.001, 1)) < 0.02, 'smooth');
});

// ---------- terrain ----------
check('terrain: chunks, cliff walls, heightAt', () => {
  const w = 40, h = 36, height = new Float32Array(w * h), material = new Uint8Array(w * h);
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    height[z * w + x] = x >= 20 ? 2 : (x >= 16 && z < 6 ? (x - 15) * 0.4 : 0); // plateau, ramp below it
    material[z * w + x] = x >= 20 ? 1 : 14;
  }
  const level = { w, h, height, material };
  const chunks = M.buildTerrain(level, 32);
  assert.equal(chunks.length, 4);
  assert.deepEqual(chunks.map((c) => c.chunkId), [0, 1, 2, 3]);
  let walls = 0;
  for (const c of chunks) {
    assertFormat('chunk ' + c.chunkId, c.mesh);
    for (let i = 0; i < verts(c.mesh); i++) if (Math.abs(c.mesh.normals[i * 3 + 1]) < 1e-6) walls++;
  }
  assert.ok(walls > 0, 'cliff faces are vertical');
  assert.equal(M.heightAt(level, 30.5, 20.5), 2);
  assert.equal(M.heightAt(level, 5.5, 20.5), 0);
  const nrm = M.normalAt(level, 5.5, 20.5);
  assert.ok(Math.abs(nrm[1] - 1) < 1e-9);
  const ramp = M.heightAt(level, 17.5, 2.5);
  assert.ok(ramp > 0.5 && ramp < 1.5, 'ramp interpolates ' + ramp);
  const mats = new Set(); for (const c of chunks) for (let i = 0; i < verts(c.mesh); i++) mats.add(c.mesh.attrs[i * 4]);
  assert.ok(mats.has(1) && mats.has(14), 'ground material per cell');
});

// ---------- recipes ----------
const RIG = { joints: ['root', 'spine', 'chest', 'head', 'thighL', 'thighR', 'weapon'].map((name) => ({ name })) };
const recipe = {
  id: 'testguy', kind: 'hero', displayHeight: 2.4, height: 1.2, rig: 'test#guy',
  ref: { file: 'heroes-1/brannoc-sheet.webp', views: { front: [0, 0, 10, 10] }, bg: '#7b828d' },
  materials: { clay: 'clay', iron: 'metal', glow: 'lava' },
  palette: ['#2b1d1a', '#5a2e22', '#9c4a2f', '#c8703f', '#b8862f', '#4a4f57', '#ff8a2a'],
  parts: [
    { name: 'kiln', bone: 'chest', op: 'lathe', profile: [[0, 0], [0.34, 0.05], [0.38, 0.3], [0.3, 0.55], [0, 0.6]], seg: 10, at: [0, 0.5, -0.28], material: 'clay', color: '#9c4a2f',
      bands: [{ y: [0.18, 0.22], color: '#b8862f', material: 'iron' }] },
    { name: 'mouth', bone: 'chest', op: 'box', size: [0.12, 0.1, 0.04], at: [0, 0.8, -0.62], emissive: 1, color: '#ff8a2a', material: 'glow' },
    { name: 'legL', bone: 'thighL', op: 'capsule', r: 0.1, h: 0.3, at: [0.12, 0.25, 0], mirror: 'legR:thighR', color: '#5a2e22' },
    { name: 'head', bone: 'head', op: 'sdf', node: { smoothUnion: [{ sphere: 0.15 }, { translate: [0, -0.12, 0.05], node: { ellipsoid: [0.12, 0.1, 0.08] } }], k: 0.05 }, voxel: 0.04, at: [0, 1.05, 0], color: '#c8703f' },
    { name: 'body', bone: 'spine', op: 'roundBox', size: [0.5, 0.45, 0.35], r: 0.06, seg: 1, at: [0, 0.65, 0], color: '#9c4a2f', paint: { pattern: 'bricks', colors: ['#9c4a2f', '#5a2e22'], scale: 0.1 }, jitter: 0.01 },
    { name: 'blade', bone: 'weapon', op: 'extrude', shape: [[-0.1, 0], [0.1, 0], [0.12, 0.2], [0, 0.26], [-0.12, 0.2]], depth: 0.03, at: [0.4, 0.9, 0.1], rot: [0, 0, 20], material: 'iron', color: '#4a4f57' },
    { name: 'crate', bone: 'root', op: 'voxels', size: 0.05, keys: { a: '#5a2e22', b: '#b8862f' }, layers: [['ab', 'ba'], ['aa', 'aa']], at: [0, 0.05, 0.3], material: 'clay' },
  ],
  sockets: { mouth: { bone: 'chest', at: [0, 0.8, -0.66] } },
  lights: [{ socket: 'mouth', color: '#ff8a2a', radius: 3.5, intensity: 1, steps: 4 }],
};
check('recipe: builds parts, mirror twin, bones, sockets, lights', () => {
  assert.deepEqual(M.validateRecipe(recipe, { rig: RIG }), []);
  const r = M.buildRecipe(recipe, { seed: 1, rig: RIG });
  assertFormat('recipe mesh', r.mesh);
  assert.deepEqual(r.parts.map((p) => p.name), ['kiln', 'mouth', 'legL', 'legR', 'head', 'body', 'blade', 'crate']);
  const legR = r.parts.find((p) => p.name === 'legR');
  assert.equal(legR.bone, 'thighR'); assert.equal(legR.boneIndex, 5);
  const legL = r.parts.find((p) => p.name === 'legL');
  // part ranges cover the index buffer in order
  let at = 0; for (const p of r.parts) { assert.equal(p.first, at); at += p.count; } assert.equal(at, r.mesh.indices.length);
  // the twin sits on the other side (+X is the model's left)
  const cx = (p) => { let s = 0, n = 0; for (let i = p.first; i < p.first + p.count; i++) { s += r.mesh.positions[r.mesh.indices[i] * 3]; n++; } return s / n; };
  assert.ok(cx(legL) > 0.05 && Math.abs(cx(legL) + cx(legR)) < 1e-4, 'mirror twin');
  // bone index written in attrs
  const v = r.mesh.indices[legR.first];
  assert.equal(r.mesh.attrs[v * 4 + 1], 5);
  // emissive part has alpha 0, others 255
  const mv = r.mesh.indices[r.parts[1].first];
  assert.equal(r.mesh.colors[mv * 4 + 3], 0);
  assert.equal(r.mesh.attrs[mv * 4], 13, 'material lava');
  assert.deepEqual([...r.sockets.mouth.at], [0, 0.8, -0.66]);
  assert.equal(r.lights.length, 1); assert.deepEqual(r.lights[0].at, [0, 0.8, -0.66]);
  assert.ok(Math.abs(r.displayScale - 2) < 1e-9, 'displayHeight / height');
  assert.equal(r.displayHeight, 2.4);
  // band paints the kiln in brass between y 0.18 and 0.22 (part space)
  const kiln = r.parts[0]; let brass = 0;
  for (let i = kiln.first; i < kiln.first + kiln.count; i++) { const q = r.mesh.indices[i]; if (r.mesh.colors[q * 4] === 0xb8) brass++; }
  assert.ok(brass > 0, 'band painted');
  assertSolid('recipe kiln part', M.buildRecipe({ ...recipe, parts: [recipe.parts[0]] }, { rig: RIG }).mesh);
});
check('recipe: deterministic by seed, cached by JSON, lod lowers triangles', () => {
  const a = M.buildRecipe(recipe, { seed: 5, rig: RIG }), b = M.buildRecipe(JSON.parse(JSON.stringify(recipe)), { seed: 5, rig: RIG });
  assert.deepEqual(Array.from(a.mesh.positions), Array.from(b.mesh.positions));
  assert.deepEqual(Array.from(a.mesh.colors), Array.from(b.mesh.colors));
  assert.equal(M.buildRecipe(recipe, { seed: 5, rig: RIG }), a, 'same recipe and seed hits the cache');
  const c = M.buildRecipe(recipe, { seed: 6, rig: RIG });
  assert.notDeepEqual(Array.from(a.mesh.positions), Array.from(c.mesh.positions), 'jitter follows the seed');
  const lod1 = M.buildRecipe(recipe, { seed: 5, rig: RIG, lod: 1 });
  assert.ok(tris(lod1.mesh) < tris(a.mesh), 'lod 1 has fewer triangles');
});
check('recipe: validateRecipe rejects unknown op, missing bone, off-palette color, budget', () => {
  const bad = (patch) => ({ ...recipe, parts: [...recipe.parts, patch] });
  let e = M.validateRecipe(bad({ name: 'x', op: 'teapot', bone: 'chest', color: '#9c4a2f' }), { rig: RIG });
  assert.ok(e.some((s) => /unknown op/.test(s)), e.join('; '));
  e = M.validateRecipe(bad({ name: 'x', op: 'box', size: [1, 1, 1], bone: 'tail', color: '#9c4a2f' }), { rig: RIG });
  assert.ok(e.some((s) => /bone "tail"/.test(s)), e.join('; '));
  e = M.validateRecipe(bad({ name: 'x', op: 'box', size: [1, 1, 1], bone: 'chest', color: '#00ff00' }), { rig: RIG });
  assert.ok(e.some((s) => /#00ff00.*palette/.test(s)), e.join('; '));
  e = M.validateRecipe(bad({ name: 'x', op: 'box', size: [1, 1, 1], bone: 'chest', color: '#9c4a2f', bands: [{ y: [0, 1], color: '#123456' }] }), { rig: RIG });
  assert.ok(e.some((s) => /#123456/.test(s)), e.join('; '));
  e = M.validateRecipe(bad({ name: 'x', op: 'sphere', r: 1, level: 5, bone: 'chest', color: '#9c4a2f' }), { rig: RIG });
  assert.ok(e.some((s) => /triangles/.test(s)), e.join('; '));
  e = M.validateRecipe(bad({ name: 'x', op: 'box', size: [1, 1, 1], bone: 'chest', color: '#9c4a2f', material: 'cheese' }), { rig: RIG });
  assert.ok(e.some((s) => /material/.test(s)), e.join('; '));
  assert.throws(() => M.buildRecipe(bad({ name: 'x', op: 'teapot' }), { rig: RIG }), /unknown op/);
});
check('recipe: ref op, stages and variants', () => {
  const lib = { crate: { id: 'crate', kind: 'prop', palette: ['#5a2e22'], parts: [{ name: 'c', op: 'box', size: [1, 1, 1], color: '#5a2e22' }] } };
  const r = { id: 'stack', kind: 'prop', palette: ['#5a2e22', '#b8862f'], parts: [{ name: 'a', op: 'ref', recipe: 'crate', at: [0, 0.5, 0] }, { name: 'b', op: 'ref', recipe: 'crate', at: [0, 1.5, 0], scale: 0.8 }],
    stages: { 33: [{ name: 'b', hide: true }] }, variants: { gold: [{ name: 'a', color: '#b8862f' }] } };
  assert.deepEqual(M.validateRecipe(r, { recipes: lib }), []);
  const full = M.buildRecipe(r, { recipes: lib });
  assert.equal(tris(full.mesh), 24);
  assert.ok(Math.abs(M.bounds(full.mesh).max[1] - 1.9) < 1e-6);
  const broken = M.buildRecipe(r, { recipes: lib, stage: 33 });
  assert.equal(tris(broken.mesh), 12);
  const gold = M.buildRecipe(r, { recipes: lib, variant: 'gold' });
  assert.equal(gold.mesh.colors[0], 0xb8);
});

// ---------- R0a fixes: paint per polygon, lathe rows, smooth curved parts, pure imports ----------
check('lathe split: flat columns, closed, fixed counts, no sliver caps', () => {
  const m = M.lathe([[1, 0], [0.8, 2]], 8, { split: 3 });
  assertSolid('lathe split', m);
  assert.equal(tris(m), 8 * 3 * 2 + 2 * 8 * 3); // side quads + fan caps
  // columns stay on the flat facet: the outline is the same octagon as split 1
  const a = M.bounds(m), b = M.bounds(M.lathe([[1, 0], [0.8, 2]], 8));
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(a.min[k] - b.min[k]) < 1e-6 && Math.abs(a.max[k] - b.max[k]) < 1e-6);
});
check('paint per polygon: no quad is split into two colors', () => {
  // a pattern that changes along the diagonal of every quad
  const m = M.paint(M.lathe([[1, 0], [1, 2]], 6, { cap: false }), (p) => (p[0] + p[1] > 0.9 ? '#ff0000' : '#00ff00'), { perFace: true });
  const { gid, count } = faceGroups(m), seen = new Map();
  assert.equal(count, 6);
  for (let t = 0; t < gid.length; t++) {
    const c = m.colors.slice(t * 12, t * 12 + 3).join(',');
    if (seen.has(gid[t])) assert.equal(seen.get(gid[t]), c, 'polygon ' + gid[t] + ' has two colors'); else seen.set(gid[t], c);
  }
});
check('recipe: band edges cut the lathe rows; brick rows and columns follow the pattern', () => {
  const r = { id: 'barrel', kind: 'prop', palette: ['#5a2e22', '#9c4a2f', '#b8862f'], parts: [
    { name: 'b', op: 'lathe', seg: 8, profile: [[0.5, 0], [0.5, 1]], color: '#5a2e22', material: 'clay', bands: [{ y: [0.4, 0.5], color: '#b8862f', material: 'metal' }] },
    { name: 'w', op: 'cylinder', r: 1, h: 2, seg: 8, at: [3, 0, 0], color: '#5a2e22', material: 'brick',
      paint: { pattern: 'bricks', colors: ['#5a2e22', '#9c4a2f'], scale: 0.4, rowHeight: 0.25, round: true, radius: 1 } }] };
  assert.deepEqual(M.validateRecipe(r), []);
  const out = M.buildRecipe(r), b = out.parts[0], w = out.parts[1], P = out.mesh.positions, I = out.mesh.indices, C = out.mesh.colors, A = out.mesh.attrs;
  // every band triangle lies fully inside the band, every other one fully outside
  let inBand = 0;
  for (let t = b.first; t < b.first + b.count; t += 3) {
    const ys = [0, 1, 2].map((k) => P[I[t + k] * 3 + 1]), gold = C[I[t] * 4] === 0xb8;
    if (gold) { inBand++; assert.ok(ys.every((y) => y >= 0.4 - 1e-6 && y <= 0.5 + 1e-6), 'band triangle leaves the band'); assert.equal(A[I[t] * 4], 7, 'band material metal'); }
    else assert.ok(!ys.every((y) => y > 0.4 + 1e-6 && y < 0.5 - 1e-6), 'plain triangle inside the band');
  }
  assert.equal(inBand, 8 * 2);
  // cylinder 2 high, rows of 0.25 -> 8 rows; arc per facet 0.785 / 0.4 -> 2 columns
  assert.equal(w.tris, 8 * 8 * 2 * 2 + 2 * 16);
});
check('recipe: curved parts get smooth normals, boxes and smooth:false stay flat', () => {
  const part = (extra) => ({ id: 's', kind: 'prop', palette: ['#5a2e22'], parts: [{ name: 'p', color: '#5a2e22', ...extra }] });
  const flatShare = (m) => { // share of corners whose normal equals their face normal
    let same = 0;
    for (let t = 0; t < m.indices.length; t += 3) {
      const ia = m.indices[t], ib = m.indices[t + 1], ic = m.indices[t + 2], p = (i, k) => m.positions[i * 3 + k];
      const u = [p(ib, 0) - p(ia, 0), p(ib, 1) - p(ia, 1), p(ib, 2) - p(ia, 2)], v = [p(ic, 0) - p(ia, 0), p(ic, 1) - p(ia, 1), p(ic, 2) - p(ia, 2)];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
      for (const i of [ia, ib, ic]) {
        const d = (m.normals[i * 3] * n[0] + m.normals[i * 3 + 1] * n[1] + m.normals[i * 3 + 2] * n[2]) / l;
        assert.ok(d > Math.cos((50 * Math.PI) / 180) - 1e-4, 'normal bent past the crease angle');
        assert.ok(Math.abs(Math.hypot(m.normals[i * 3], m.normals[i * 3 + 1], m.normals[i * 3 + 2]) - 1) < 1e-4, 'unit normal');
        if (d > 0.99999) same++;
      }
    }
    return same / m.indices.length;
  };
  const sph = M.buildRecipe(part({ op: 'sphere', r: 1, level: 1 })).mesh;
  assert.ok(flatShare(sph) < 0.05, 'sphere is smooth');
  const lat = M.buildRecipe(part({ op: 'lathe', seg: 8, profile: [[1, 0], [1, 1]] })).mesh;
  const share = flatShare(lat);
  assert.ok(share > 0.2 && share < 0.6, 'lathe sides smooth, caps flat: ' + share); // cap corners keep the face normal
  assert.equal(flatShare(M.buildRecipe(part({ op: 'box', size: [1, 1, 1] })).mesh), 1);
  assert.equal(flatShare(M.buildRecipe(part({ op: 'sphere', r: 1, level: 1, smooth: false })).mesh), 1);
  const an = analyse(sph); // smooth normals are not along the face, so only the surface is checked
  assert.equal(an.open, 0); assert.equal(an.nonManifold, 0); assert.ok(an.volume > 0);
});
check('engine/mesh loads no GPU module (CR-code R0a 5)', () => {
  // follow every relative import from mesh/index.js; only pure files may be reached
  const seen = new Set(), go = (f) => {
    if (seen.has(f)) return; seen.add(f);
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:import|export)\s[^;]*?from\s*['"](\.[^'"]+)['"]/g)) go(path.resolve(path.dirname(f), m[1]));
  };
  go(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/hollow-crown/engine/mesh/index.js'));
  const gpu = [...seen].filter((f) => /engine\/(gl|render)\/|engine\/light\/(?!ramps\.js)/.test(f));
  assert.deepEqual(gpu, [], 'GPU modules: ' + gpu.join(', '));
  assert.ok(seen.size <= 20, seen.size + ' modules');
});
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
