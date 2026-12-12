// Effect player (ARCHITECTURE 4.6, 8.1), package G6. Plays effect data on the view's particle store
// plus a held store (shapes redrawn each frame, see pen.js), and hands lights and decals to the sink.
//
// Effect data: { id, life, channel, projectile, impact, land, arc, speed, parts: [...] }.
// A part starts at `t` seconds. With `dur` it runs for that long, else it fires once:
//   { t, emit, n, at, y, dir, ring, spread, cone }   burst of `n` particles of spec `emit`
//   { t, dur, emit, rate, at, y, dir, ring, spread } stream, `rate` particles a second
//   { t, dur, at, y, draw(pen, x, y, z, u, inst) }   held shape; u runs 0..1 over the part
//   { t, dur, at, y, light: { color, radius, intensity, steps, flicker, pulse }, fade }  stepped light pool
//   { t, dur, at, decal: { shape, r, color, alpha, dotted, spread, width, grow, fade, rim } }  ground decal
//     color 'side': viewer-relative (SIDE.ally teal for the viewer's team, SIDE.enemy red-orange for the
//     other, SIDE.neutral for team 2), so a fight reads by side whatever faction you play (P4B,
//     M-SPELLREAD). r 'reach': the distance from the origin to the target or point at play time.
//     rim: a dotted rim at the full size (a dotted ring decal for circles; dashes of thin line decals
//     along the edges of cones and lines, which the decal shader cannot dot). Side decals anchored on the caster
//     stay hidden while the caster is unseen (setViewer's seen(id)), so fog does not leak a windup.
//     bold (windup marks): the fill shows at full size from the first frame, a second fill grows to
//     the rim over `grow` (the fill says when), and the rim is three texels thick with a dark tone of
//     the side colour outside it (circles) or wide dashes (cones and lines), so it reads over teal
//     water, bright spell art and a crowd that hides the middle.
//   Draw functions read inst.ally (the caster is on the viewer's team) and inst.side (its side
//   colour), so faction-coloured ground art can turn to the side colour for an enemy cast.
//   { t, shake: [px, seconds] }  { t, play: 'other-id', at, keepOrigin }  { t, every, count, parts }  (repeats)
//   { t, shot: 'shot-id', fan: deg, length }  a free shot along the cast direction (fan: spread over repeats)
// Parts with `solo: true` and `shot` parts run only without the sim (fx viewer, strips): in a match the
// sim's own projectile and land events play those (createFx sets `sim: true`).
// Anchors (`at`): 'origin' (source at play time), 'source' (follows the source unit), 'point' (cast point),
// 'target' (follows the target, else the point), 'proj' (the shot in flight).
// Values may be R(a, b, c): one per ability rank.

import { createParticles } from '../../engine/render/index.js';
import { rgbOf } from './rgb.js';
import { specOf } from './specs.js';
import { createPen } from './pen.js';
import { createHeld } from './held.js';

export const R = (...v) => ({ rank: v });
const rv = (v, rank) => (v && v.rank ? v.rank[Math.min(v.rank.length, Math.max(1, rank)) - 1] : v);

export const MAX_PARTICLES = 4000;
// Viewer-relative spell colours (P4B): ally teal, enemy red-orange, monsters amber.
export const SIDE = Object.freeze({ ally: '#3fe0c8', enemy: '#ff3d2a', neutral: '#ffb02e' });
// Dark tones of the side colours: the outline round a bold rim (contrast on bright ground and art).
// The width of a windup spine line (thinner than a bold rim dash, so checks can tell them apart).
export const SPINE_W = 0.12;
export const SIDE_DARK = Object.freeze({ ally: '#063a33', enemy: '#5a0c04', neutral: '#4a2c04' });
export const MAX_FX_LIGHTS = 160;

// Expand repeats and sort parts; resolve spec names. -> normalized copy.
export function normalize(def) {
  const parts = [];
  const add = (p, t0, k = 0, of = 1) => {
    if (p.every) { const c = p.count || 1; for (let j = 0; j < c; j++) for (const q of p.parts) add(q, t0 + (p.t || 0) + j * p.every, j, c); return; }
    // light colors become shared [r, g, b] arrays once here, so a frame does no color lookup
    const light = p.light ? { ...p.light, rgb: rgbOf(p.light.color) } : undefined;
    parts.push({ ...p, t: (p.t || 0) + t0, spec: p.emit ? specOf(p.emit) : null, k, of, light, cull: p.cull ?? 6 });
  };
  for (const p of def.parts || []) add(p, 0);
  parts.sort((a, b) => a.t - b.t);
  let end = 0;
  for (const p of parts) end = Math.max(end, p.t + (typeof p.dur === 'number' ? p.dur : p.dur && p.dur.rank ? Math.max(...p.dur.rank) : 0) + (p.spec && !p.dur ? p.spec.life : 0));
  return { ...def, parts, life: def.life ?? end };
}

// Every part that glows must bring a stepped light pool: true when an effect has one.
export function hasPool(def) {
  return (def.parts || []).some((p) => (p.light && (p.light.steps === 3 || p.light.steps === 4)) || (p.parts && hasPool(p)));
}

export function createPlayer(FX, opts = {}) {
  const rng = opts.rng && opts.rng.float ? opts.rng : null;
  const rnd = rng ? () => rng.float() : (() => { let s = (opts.seed ?? 99) >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); })();
  const flying = opts.particles || createParticles({ rng: rng || undefined, seed: 11 });
  const held = opts.held || createHeld();
  const maxParticles = opts.maxParticles ?? MAX_PARTICLES;
  const maxLights = opts.maxLights ?? MAX_FX_LIGHTS;
  const extra = opts.others || []; // other stores that count against the cap (the view's own)
  const total = () => { let n = flying.count + held.count; for (let k = 0; k < extra.length; k++) n += extra[k].count; return n; };
  const left = () => maxParticles - total();
  const pen = createPen(held, { budget: left, limit: opts.heldLimit ?? 2400 });
  const reduced = !!opts.reducedMotion;
  const simMode = !!opts.sim;             // true in a match: shots and landings come from sim events
  const posFn = opts.pos || null;          // (id, out[3]) -> true when the unit or shot exists
  const heightAt = opts.heightAt || (() => 0);
  // The viewer's team and what it sees (setViewer; main.js calls it when a match starts).
  let viewerTeam = opts.viewerTeam ?? 0, seenFn = opts.seen || null;
  const sideColor = (I) => (I.team === 2 ? SIDE.neutral : I.team === viewerTeam ? SIDE.ally : SIDE.enemy);
  const sideDark = (I) => (I.team === 2 ? SIDE_DARK.neutral : I.team === viewerTeam ? SIDE_DARK.ally : SIDE_DARK.enemy);
  const hiddenSrc = (I) => !!seenFn && I.team !== viewerTeam && I.src >= 0 && !seenFn(I.src);
  const defs = new Map();
  const def = (id) => {
    let d = defs.get(id);
    if (d === undefined) { d = FX[id] ? normalize(FX[id]) : null; defs.set(id, d); }
    return d;
  };

  // ---- instances (pooled) ----
  const insts = [], free = [];
  let nextHandle = 1;
  const newInst = () => free.pop() || { h: 0, def: null, t: 0, rank: 1, team: 0, src: -1, tgt: -1, proj: -1,
    ox: 0, oy: 0, oz: 0, px: 0, pz: 0, dx: 0, dz: 1, fired: [], acc: [], stopAt: Infinity, scale: 1,
    fx: 0, fz: 0, fy: 0, tx: 0, tz: 0, speed: 0, arc: 0, flown: 0, dist: 0, cx: 0, cy: 0, cz: 0, vx: 0, vz: 0, done: false, param: null, reach: 0, ally: true, side: SIDE.ally, sideDark: SIDE_DARK.ally };
  const tmp = [0, 0, 0], tmpDir = [0, 0, 0], tmpAt = [0, 0, 0];
  const where = (id, out) => (id >= 0 && posFn ? posFn(id, out) : false);

  function play(id, at = {}) {
    const d = def(id);
    if (!d) return -1;
    const I = newInst();
    I.h = nextHandle++; I.def = d; I.t = 0; I.done = false; I.stopAt = Infinity;
    I.rank = at.rank || 1; I.team = at.team ?? 0; I.scale = at.scale || 1; I.param = at.param || null;
    I.ally = I.team === viewerTeam; I.side = sideColor(I); I.sideDark = sideDark(I);
    I.src = at.source ?? -1; I.tgt = at.target ?? -1; I.proj = at.proj ?? -1;
    I.px = at.x ?? 0; I.pz = at.z ?? 0;
    if (where(I.src, tmp)) { I.ox = tmp[0]; I.oy = tmp[1]; I.oz = tmp[2]; }
    else { I.ox = at.fromX ?? I.px; I.oz = at.fromZ ?? I.pz; I.oy = heightAt(I.ox, I.oz); }
    if (at.fromX !== undefined) { I.ox = at.fromX; I.oz = at.fromZ; I.oy = heightAt(I.ox, I.oz); }
    let dx = at.dx, dz = at.dz;
    if (dx === undefined) { dx = I.px - I.ox; dz = I.pz - I.oz; if (I.tgt >= 0 && where(I.tgt, tmp)) { dx = tmp[0] - I.ox; dz = tmp[2] - I.oz; } }
    const l = Math.hypot(dx, dz);
    I.dx = l > 1e-6 ? dx / l : 0; I.dz = l > 1e-6 ? dz / l : 1; I.reach = l;
    I.fired.length = d.parts.length; I.acc.length = d.parts.length;
    for (let k = 0; k < d.parts.length; k++) { I.fired[k] = false; I.acc[k] = 0; }
    // A shot: follows the sim shot `proj`, or flies on its own from origin to the target or point.
    if (d.projectile) {
      I.fx = I.ox; I.fz = I.oz; I.fy = d.y ?? 1.1;
      I.tx = I.px; I.tz = I.pz;
      if (I.tgt >= 0 && where(I.tgt, tmp)) { I.tx = tmp[0]; I.tz = tmp[2]; }
      if (at.tx !== undefined) { I.tx = at.tx; I.tz = at.tz; }
      I.speed = at.speed || d.speed || 18; I.arc = d.arc || 0; I.flown = 0;
      I.dist = Math.hypot(I.tx - I.fx, I.tz - I.fz);
      I.cx = I.fx; I.cz = I.fz; I.cy = heightAt(I.fx, I.fz) + I.fy;
    }
    insts.push(I);
    return I.h;
  }
  function find(h) { for (let k = 0; k < insts.length; k++) if (insts[k].h === h) return insts[k]; return null; }

  // Anchor position into tmpAt. -> true when found.
  function anchor(I, a, y) {
    let x, z, base;
    switch (a) {
      case 'source':
        if (where(I.src, tmpAt)) { x = tmpAt[0]; z = tmpAt[2]; base = tmpAt[1]; break; }
        x = I.ox; z = I.oz; base = I.oy; break;
      case 'target':
        if (where(I.tgt, tmpAt)) { x = tmpAt[0]; z = tmpAt[2]; base = tmpAt[1]; break; }
        x = I.px; z = I.pz; base = heightAt(x, z); break;
      case 'proj': x = I.cx; z = I.cz; base = I.cy; y = (y || 0); break;
      case 'origin': x = I.ox; z = I.oz; base = I.oy; break;
      default: x = I.px; z = I.pz; base = heightAt(x, z);
    }
    tmpAt[0] = x; tmpAt[1] = base + (y || 0) * (a === 'proj' ? 1 : I.scale); tmpAt[2] = z;
    return true;
  }

  // Direction: 'up', 'down', 'fwd', 'back' (against the shot or cast), [x,y,z] or null (any).
  function direction(I, dir) {
    if (!dir) return null;
    if (dir === 'up') { tmpDir[0] = 0; tmpDir[1] = 1; tmpDir[2] = 0; return tmpDir; }
    if (dir === 'down') { tmpDir[0] = 0; tmpDir[1] = -1; tmpDir[2] = 0; return tmpDir; }
    if (dir === 'fwd' || dir === 'back') {
      const s = dir === 'fwd' ? 1 : -1;
      const vx = I.def.projectile ? I.vx : I.dx, vz = I.def.projectile ? I.vz : I.dz;
      tmpDir[0] = vx * s; tmpDir[1] = 0.1; tmpDir[2] = vz * s; return tmpDir;
    }
    return dir;
  }

  const ringAt = [0, 0, 0], ringDir = [0, 0, 0];
  function emitPart(I, p, n) {
    const spec = p.spec;
    if (!spec || n <= 0) return;
    n = Math.min(n, left());
    if (n <= 0) return;
    pen.took(n);
    anchor(I, p.at, p.y);
    const x = tmpAt[0], y = tmpAt[1], z = tmpAt[2];
    if (p.ring || p.spread || p.cone) {
      const r = (rv(p.ring, I.rank) || 0) * I.scale;
      for (let k = 0; k < n; k++) {
        let a = rnd() * Math.PI * 2, d = r;
        if (p.cone) { // a fan along the cast direction
          const half = (p.cone.angle || 60) * Math.PI / 360, base = Math.atan2(I.dz, I.dx);
          a = base + (rnd() * 2 - 1) * half; d = rnd() * (p.cone.length || 3);
        } else if (p.spread) d = r + rnd() * rv(p.spread, I.rank) * I.scale;
        const cx = Math.cos(a), cz = Math.sin(a);
        ringAt[0] = x + cx * d; ringAt[1] = y; ringAt[2] = z + cz * d;
        let dv = direction(I, p.dir);
        if (p.dir === 'out') { ringDir[0] = cx; ringDir[1] = p.lift ?? 0.15; ringDir[2] = cz; dv = ringDir; }
        flying.emit(spec, 1, ringAt, dv);
      }
      return;
    }
    tmp[0] = x; tmp[1] = y; tmp[2] = z;
    flying.emit(spec, n, tmp, direction(I, p.dir));
  }

  // ---- lights and decals (pooled records handed to the sink) ----
  const lightPool = [], decalPool = [];
  let lightN = 0, decalN = 0;
  function pushLight(sink, x, y, z, L, scale, I) {
    if (!sink || !sink.lights || lightN >= maxLights) return;
    const o = lightPool[lightN] || (lightPool[lightN] = { x: 0, y: 0, z: 0, color: null, intensity: 1, radius: 1, steps: 3, flicker: 0, pulse: 0, seed: 0, castsPool: true, fx: true });
    lightN++;
    o.x = x; o.y = y; o.z = z; o.color = L.rgb || rgbOf(L.color); o.intensity = (L.intensity ?? 1) * scale;
    o.radius = rv(L.radius, I.rank) * I.scale; o.steps = L.steps || 3; o.flicker = L.flicker || 0; o.pulse = L.pulse || 0; o.seed = I.h & 255;
    sink.lights.push(o);
  }
  const decalRec = () => decalPool[decalN] || (decalPool[decalN] = { shape: 'ring', x: 0, y: 0, z: 0, r: 1, dir: [0, 1], spread: 0.5, width: 1, color: '#ffffff', alpha: 1, dotted: false, inner: 0 });
  const decalR = (D, I) => (D.r === 'reach' ? Math.max(0.6, I.reach) : rv(D.r, I.rank) * I.scale);
  function pushDecal(sink, x, y, z, D, u, I) {
    if (!sink || !sink.decals) return;
    // bold cones and lines: a dark underlay a little larger than the shape, drawn first, so the edge
    // has a dark line outside it on any ground (teal water, lit paving, bright spell art)
    if (D.bold && (D.shape === 'cone' || D.shape === 'line')) {
      const b = decalRec();
      decalN++;
      const r0 = decalR(D, I);
      b.shape = D.shape; b.x = x - I.dx * RIM_STEP; b.y = y; b.z = z - I.dz * RIM_STEP; b.r = r0 + RIM_STEP * 2;
      b.dir[0] = I.dx; b.dir[1] = I.dz; b.spread = D.spread || 0.5; b.width = (D.width || 1) + RIM_STEP * 2;
      b.color = sideDarkOf(D, I); b.alpha = 1; b.dotted = false; b.inner = 0;
      sink.decals.push(b);
    }
    const o = decalRec();
    decalN++;
    o.shape = D.shape; o.x = x; o.y = y; o.z = z;
    const r = decalR(D, I);
    const rg = D.grow ? r * Math.min(1, D.grow[0] + (D.grow[1] - D.grow[0]) * u) : r;
    o.r = D.bold ? r : rg; // bold: the fill is at full size from the first frame
    o.dir[0] = I.dx; o.dir[1] = I.dz; o.spread = D.spread || 0.5; o.width = D.width || 1;
    const color = D.color === 'side' ? sideColor(I) : D.color;
    o.color = color; o.alpha = (D.alpha ?? 0.6) * (D.fade ? 1 - u * 0.7 : 1); o.dotted = !!D.dotted; o.inner = D.inner || 0;
    sink.decals.push(o);
    if (D.bold) { // the growing second fill (stacked: about 70% cover where both lie)
      const g = decalRec();
      decalN++;
      g.shape = o.shape; g.x = x; g.y = y; g.z = z; g.r = rg; g.dir[0] = I.dx; g.dir[1] = I.dz; g.spread = o.spread; g.width = o.width;
      g.color = color; g.alpha = o.alpha; g.dotted = false; g.inner = 0;
      sink.decals.push(g);
    }
    // the rim of a circle: a dotted ring decal at the full radius, stronger than the fill
    if (D.rim && (D.shape === 'circle' || D.shape === 'scorch')) {
      const ra = Math.min(1, Math.max(0.9, o.alpha * 1.6));
      ring(sink, x, y, z, r, color, ra, true, I);
      if (D.bold) { // three texels thick, a dark outline outside
        ring(sink, x, y, z, r - RIM_STEP, color, ra, true, I);
        ring(sink, x, y, z, r - RIM_STEP * 2, color, ra, false, I);
        ring(sink, x, y, z, r + RIM_STEP, sideDarkOf(D, I), ra, false, I);
      }
    }
  }
  const RIM_STEP = 0.07; // about one low-res texel at the game camera
  const sideDarkOf = (D, I) => (D.color === 'side' ? sideDark(I) : D.color);
  function ring(sink, x, y, z, r, color, alpha, dotted, I) {
    if (r <= 0) return;
    const q = decalRec();
    decalN++;
    q.shape = 'ring'; q.x = x; q.y = y; q.z = z; q.r = r; q.dir[0] = I.dx; q.dir[1] = I.dz; q.spread = 0.5; q.width = 1;
    q.color = color; q.alpha = alpha; q.dotted = dotted; q.inner = 0;
    sink.decals.push(q);
  }
  // The dotted rim of a cone or a line: short thin line decals (dashes) along its edges, at the full
  // size. Decals test the scene under each pixel, so the rim lies on hills and bridge decks alike.
  // Bold rims (windup marks) are wider and fill each gap with the dark side tone: bright and dark
  // dashes in turn, which read on light and dark ground alike.
  const DASH = 0.22, DASH_W = 0.1, MAX_DASH = 72, MAX_BOLD = 168;
  let dashes = 0, dashMax = MAX_DASH;
  let dashW = DASH_W, gapColor = null;
  function seg(sink, x, y, z, ux, uz, r, color, alpha) {
    const q = decalRec();
    decalN++; dashes++;
    q.shape = 'line'; q.x = x; q.y = y; q.z = z; q.r = r;
    q.dir[0] = ux; q.dir[1] = uz; q.spread = 0.5; q.width = dashW; q.color = color; q.alpha = alpha; q.dotted = false; q.inner = 0;
    sink.decals.push(q);
  }
  function dashSeg(sink, ax, ay, az, bx, bz, color, alpha) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 1e-4) return;
    const ux = dx / len, uz = dz / len;
    for (let d = 0; d < len - DASH * 0.5 && dashes < dashMax; d += DASH * 2) {
      seg(sink, ax + ux * d, ay, az + uz * d, ux, uz, Math.min(DASH, len - d), color, alpha);
      if (gapColor && d + DASH < len && dashes < dashMax) seg(sink, ax + ux * (d + DASH), ay, az + uz * (d + DASH), ux, uz, Math.min(DASH, len - d - DASH), gapColor, alpha);
    }
  }
  function drawRim(sink, x, y, z, D, I) {
    if (!sink || !sink.decals) return;
    const color = D.color === 'side' ? sideColor(I) : D.color, alpha = Math.min(1, Math.max(0.9, (D.alpha ?? 0.6) * 1.6));
    const r = decalR(D, I), dx = I.dx, dz = I.dz;
    dashes = 0; dashW = D.bold ? DASH_W * 2.5 : DASH_W; dashMax = D.bold ? MAX_BOLD : MAX_DASH; gapColor = D.bold ? sideDarkOf(D, I) : null;
    if (D.shape === 'cone') {
      const s = D.spread || 0.5, a = Math.atan2(dz, dx);
      const lx = x + Math.cos(a - s) * r, lz = z + Math.sin(a - s) * r, rx = x + Math.cos(a + s) * r, rz = z + Math.sin(a + s) * r;
      dashSeg(sink, x, y, z, lx, lz, color, alpha);
      dashSeg(sink, x, y, z, rx, rz, color, alpha);
      // the arc as chords of about one dash period
      const n = Math.max(2, Math.ceil((2 * s * r) / (DASH * 2)));
      for (let k = 0; k < n; k++) {
        const a0 = a - s + (2 * s * k) / n, a1 = a0 + (2 * s) / n * 0.5;
        dashSeg(sink, x + Math.cos(a0) * r, y, z + Math.sin(a0) * r, x + Math.cos(a1) * r, z + Math.sin(a1) * r, color, alpha);
      }
    } else if (D.shape === 'line') {
      const hw = (D.width || 1) * 0.5, px = -dz * hw, pz = dx * hw, ex = x + dx * r, ez = z + dz * r;
      dashSeg(sink, x + px, y, z + pz, ex + px, ez + pz, color, alpha);
      dashSeg(sink, x - px, y, z - pz, ex - px, ez - pz, color, alpha);
      dashSeg(sink, ex + px, y, ez + pz, ex - px, ez - pz, color, alpha);
    }
    if (D.bold) spine(sink, x, y, z, dx, dz, r, color, sideDarkOf(D, I));
  }
  // The spine of a bold cone or line (R4 fix): a solid bright line down the middle between two solid
  // dark ones, ending in an arrowhead. Solid pixels (no dither) read over teal water, wooden decks and a
  // crowd's own lights, where the dithered fill and dashes washed out; the arrow says "from here, that way".
  const SPINE_OFF = 0.11;
  function solid(sink, x, y, z, ux, uz, r, w, color) {
    if (r <= 0) return;
    const q = decalRec();
    decalN++;
    q.shape = 'line'; q.x = x; q.y = y; q.z = z; q.r = r; q.dir[0] = ux; q.dir[1] = uz; q.spread = 0.5; q.width = w;
    q.color = color; q.alpha = 1; q.dotted = false; q.inner = 0;
    sink.decals.push(q);
  }
  function spine(sink, x, y, z, dx, dz, r, color, dark) {
    const s0 = Math.min(0.5, r * 0.15), len = r - s0; // start clear of the caster's feet
    if (len <= 0.3) return;
    const sx = x + dx * s0, sz = z + dz * s0, px = -dz * SPINE_OFF, pz = dx * SPINE_OFF;
    solid(sink, sx + px, y, sz + pz, dx, dz, len, SPINE_W, dark);
    solid(sink, sx - px, y, sz - pz, dx, dz, len, SPINE_W, dark);
    solid(sink, sx, y, sz, dx, dz, len, SPINE_W, color);
    // the arrowhead: two barbs back from the tip, each a dark line under a bright one
    const ex = x + dx * r, ez = z + dz * r, hl = Math.min(0.9, r * 0.3), a = Math.atan2(dz, dx);
    for (const sg of [-1, 1]) {
      const b = a + Math.PI + sg * 0.6, bx = Math.cos(b), bz = Math.sin(b);
      const nx = -bz * SPINE_OFF * sg, nz = bx * SPINE_OFF * sg;
      solid(sink, ex + nx, y, ez + nz, bx, bz, hl, SPINE_W, dark);
      solid(sink, ex, y, ez, bx, bz, hl, SPINE_W, color);
    }
  }

  let shakeFn = null;
  // One reused `at` for the child plays below (play copies what it needs; no object a call).
  const sub = { x: 0, z: 0, team: 0, rank: 1, scale: 1, source: -1, target: -1, fromX: undefined, fromZ: undefined, tx: undefined, tz: undefined };
  function subAt(x, z, team, rank, scale, source, target) {
    sub.x = x; sub.z = z; sub.team = team; sub.rank = rank; sub.scale = scale; sub.source = source; sub.target = target;
    sub.fromX = undefined; sub.fromZ = undefined; sub.tx = undefined; sub.tz = undefined;
    return sub;
  }
  function runPart(I, k, p, dt, sink) {
    if (p.team !== undefined && p.team !== I.team) return; // a part for one team's colors only
    const dur = p.dur !== undefined ? rv(p.dur, I.rank) : undefined;
    const t0 = p.t;
    if (dur === undefined) { // one shot
      if (I.fired[k] || I.t < t0 || t0 > I.stopAt) return;
      I.fired[k] = true;
      if ((p.solo || p.shot) && simMode) return;
      if (p.shot) { fireShot(I, p); return; }
      if (p.emit) emitPart(I, p, Math.round(rv(p.n, I.rank) * Math.sqrt(I.scale)) || 1);
      if (p.shake && !reduced && sink && sink.shake) sink.shake(p.shake[0], p.shake[1]);
      if (p.play) {
        anchor(I, p.at, 0);
        const S = subAt(tmpAt[0], tmpAt[2], I.team, I.rank, I.scale, I.src, p.at === 'target' ? I.tgt : -1);
        if (p.keepOrigin) { S.fromX = I.ox; S.fromZ = I.oz; } // the child aims from the parent's origin
        play(p.play, S);
      }
      return;
    }
    const end = Math.min(t0 + dur, I.stopAt);
    if (I.t < t0 || I.t - dt >= end) return;
    const u = Math.min(1, Math.max(0, (I.t - t0) / Math.max(1e-6, dur)));
    if (p.emit) {
      I.acc[k] += rv(p.rate, I.rank) * Math.min(dt, I.t - t0 + 1e-9) * Math.sqrt(I.scale);
      const n = Math.floor(I.acc[k]);
      if (n > 0) { I.acc[k] -= n; emitPart(I, p, n); }
    }
    if (I.t >= end) return;
    anchor(I, p.at, p.y);
    // held shapes outside the view are not drawn (`cull`: the shape's radius in tiles)
    if (p.draw && pen.inView(tmpAt[0], tmpAt[2], p.cull, 8)) {
      // a glyph over an unseen caster is not drawn (it would leak a windup through fog)
      if (!(p.hideUnseen && hiddenSrc(I))) {
        const c0 = pen.store.nc, a0 = pen.store.na;
        p.draw(pen, tmpAt[0], tmpAt[1], tmpAt[2], u, I);
        // R5 P5A: faction ground art (flame rings, slag, roots) of an enemy cast is dimmed toward grey and
        // loses its glow, so the side-coloured marks and rims over it stay the brightest thing there
        if (p.ground && !I.ally) dimHeld(c0, a0);
      }
    }
    if (p.light) {
      const fi = p.fadeIn || 0, fo = p.fade ?? 0.3;
      let s = 1;
      if (fi > 0 && u < fi) s = u / fi;
      if (fo > 0 && u > 1 - fo) s = Math.min(s, (1 - u) / fo);
      if (s > 0.02) pushLight(sink, tmpAt[0], tmpAt[1] + (p.light.y ?? 0.6), tmpAt[2], p.light, s, I);
    }
    if (p.decal) {
      const D = p.decal;
      // a side decal on an unseen caster is not drawn (point decals show: the ground there may be seen)
      if (D.color === 'side' && (p.at === 'origin' || p.at === 'source') && hiddenSrc(I)) return;
      pushDecal(sink, tmpAt[0], tmpAt[1], tmpAt[2], D, u, I);
      if (D.rim && (D.shape === 'cone' || D.shape === 'line')) drawRim(sink, tmpAt[0], tmpAt[1], tmpAt[2], D, I);
    }
  }

  // Dim the held pixels written since (c0, a0): half brightness, half grey, no glow (enemy ground art).
  function dimHeld(c0, a0) {
    const dimArr = (A, from, to) => {
      for (let o = from * 8; o < to * 8; o += 8) {
        const r = A[o + 4], g = A[o + 5], b = A[o + 6], l = (r + g + b) / 3;
        A[o + 4] = (r + l) * 0.3; A[o + 5] = (g + l) * 0.3; A[o + 6] = (b + l) * 0.3; A[o + 7] = 0;
      }
    };
    const H = pen.store;
    dimArr(H.cutArr, c0, H.nc);
    dimArr(H.addArr, a0, H.na);
  }

  // A free shot from the source along the cast direction, turned by its place in a fan.
  function fireShot(I, p) {
    anchor(I, 'source', 0);
    const fan = (p.fan || 0) * Math.PI / 180;
    const a = Math.atan2(I.dz, I.dx) + (p.of > 1 ? -fan / 2 + fan * (p.k / (p.of - 1)) : 0) + (fan ? (rnd() - 0.5) * fan / (p.of * 2 + 2) : 0);
    const len = p.length || Math.hypot(I.px - I.ox, I.pz - I.oz) || 8;
    const x = tmpAt[0], z = tmpAt[2];
    const S = subAt(x + Math.cos(a) * len, z + Math.sin(a) * len, I.team, I.rank, 1, I.src, -1);
    S.fromX = x; S.fromZ = z; S.tx = S.x; S.tz = S.z;
    play(p.shot, S);
  }

  function flyStep(I, dt) {
    const d = I.def;
    if (I.proj >= 0) { // follow the sim shot
      if (where(I.proj, tmp)) {
        const vx = tmp[0] - I.cx, vz = tmp[2] - I.cz, l = Math.hypot(vx, vz);
        if (l > 1e-5) { I.vx = vx / l; I.vz = vz / l; }
        I.cx = tmp[0]; I.cz = tmp[2]; I.cy = (tmp[1] || heightAt(tmp[0], tmp[2])) + (d.arc && tmp[1] ? 0 : I.fy);
        return false;
      }
      return true; // the shot is gone; projectileHit plays the impact
    }
    // a free flight toward the target (tracking) or the point
    if (I.tgt >= 0 && where(I.tgt, tmp)) { I.tx = tmp[0]; I.tz = tmp[2]; }
    const vx = I.tx - I.cx, vz = I.tz - I.cz, l = Math.hypot(vx, vz), stepL = I.speed * dt;
    if (l > 1e-5) { I.vx = vx / l; I.vz = vz / l; }
    if (l <= stepL) { I.cx = I.tx; I.cz = I.tz; I.flown = I.dist; return true; }
    I.cx += I.vx * stepL; I.cz += I.vz * stepL; I.flown += stepL;
    const u = I.dist > 0 ? Math.min(1, I.flown / I.dist) : 1;
    I.cy = heightAt(I.cx, I.cz) + I.fy + I.arc * 4 * u * (1 - u);
    return false;
  }

  // keepPen: the caller already cleared the held store this frame (createFx shares the pen).
  function update(dt, sink, keepPen = false) {
    if (!keepPen) pen.begin();
    lightN = 0; decalN = 0;
    shakeFn = sink && sink.shake;
    // R6 P6A: two passes, windup marks first. The held pixels have a cap a frame (pen.limit); in a big
    // fight the ground art of earlier casts (burr fields, slag) used it up and the glyph of a new windup
    // was skipped. A mark is small and says the most, so it takes its room first.
    // Marks played during this update (a windup's child) are pushed at the end and run in the second pass.
    const n0 = insts.length;
    for (let pass = 0; pass < 2; pass++) for (let k = 0; k < (pass ? insts.length : n0); k++) {
      const I = insts[k];
      if (pass === 0 ? !I.def.aim : I.def.aim && k < n0) continue;
      I.t += dt;
      if (I.def.projectile && !I.done) {
        if (flyStep(I, dt)) {
          I.done = true;
          if (I.proj < 0 && I.def.impact) play(I.def.impact, subAt(I.cx, I.cz, I.team, I.rank, 1, I.src, I.tgt));
          I.stopAt = I.t; // trails stop; held parts end
        }
      }
      const parts = I.def.parts;
      for (let j = 0; j < parts.length; j++) runPart(I, j, parts[j], dt, sink);
    }
    // retire finished instances
    let w = 0;
    for (let k = 0; k < insts.length; k++) {
      const I = insts[k];
      const life = I.def.projectile ? (I.done ? I.stopAt + 0.05 : Infinity) : Math.min(I.def.life, I.stopAt + (I.def.tail ?? 0.3));
      if (I.t > life) { free.push(I); continue; }
      insts[w++] = I;
    }
    insts.length = w;
    void shakeFn;
  }

  return {
    flying, held, pen, defs: def, play, find,
    // End a playing effect early (channels, recall). Held parts and streams stop; bursts after it skip.
    stop(h) { const I = find(h); if (I) I.stopAt = Math.min(I.stopAt, I.t); return !!I; },
    stopWhere(fn) { for (let k = 0; k < insts.length; k++) { const I = insts[k]; if (fn(I)) I.stopAt = Math.min(I.stopAt, I.t); } },
    // End a shot instance that follows sim shot `projId`; -> the instance (for its impact) or null.
    findShot(projId) { for (let k = 0; k < insts.length; k++) { const I = insts[k]; if (I.proj === projId && !I.done) return I; } return null; },
    endShot(projId) { for (let k = 0; k < insts.length; k++) { const I = insts[k]; if (I.proj === projId && !I.done) { I.done = true; I.stopAt = I.t; return I; } } return null; },
    update,
    clear() { for (const I of insts) free.push(I); insts.length = 0; flying.update(1e9); held.clear(); },
    get active() { return insts.length; },
    get particles() { return total(); },
    get lights() { return lightN; },
    get decals() { return decalN; },
    setTexel(tw) { pen.setTexel(tw); },
    // The viewer for side colours (P4B): team (0 or 1) and seen(simId) -> bool (null: all seen).
    setViewer(team, seen) { viewerTeam = team | 0; if (seen !== undefined) seenFn = seen || null; },
    setViewerTeam(team) { viewerTeam = team | 0; },
    get viewerTeam() { return viewerTeam; },
    sideColor: (team) => (team === 2 ? SIDE.neutral : team === viewerTeam ? SIDE.ally : SIDE.enemy),
    left,
  };
}
