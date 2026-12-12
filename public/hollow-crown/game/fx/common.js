// Shared effects, package G6: basic projectiles (refs/locked/ui-fx/fx-ember-bolt.webp and
// fx-veil-bolt.webp), creep, tower and monster shots, melee hits, level up, recall, respawn, the Hold
// Fast shell, building damage stages, and Cindermaw's and the Cairnback's attacks and telegraphs.
import { shotOrb, shell, slash, lavaPool, emberCrown } from './draw.js';
import { hash2 } from './pen.js';
import { rgbList } from './rgb.js';

// Bolts: a 9 px coal (r 4) in three bands inside a dark rim, and a 6 px solid trail (R1 strips: the
// r 2 coal lost its outer ring to the outline and read as a white "+").
const EMBER = { r: 4, colors: ['#ffd27a', '#ff8a2a', '#d8602a'], rim: '#7a1f24', streak: 7, trail: ['#ffb02e', '#ff8a2a', '#d8602a', '#9c4a2f'] };
const VEIL = { r: 4, colors: ['#c8fff4', '#5ff2e0', '#2fb8b0'], rim: '#23304a', streak: 7, trail: ['#5ff2e0', '#b07aff', '#8a5cc8', '#6a4a9a'] };
// Option objects made once (draw.js caches shapes on them; no garbage a frame).
const O1 = { angle: 80, colors: ['#e8e0d0', '#bdb6a8', '#8a8f96'], lift: 0.9 };
const O2 = { angle: 120, colors: ['#fff1c9', '#ffb02e', '#a8301a'], lift: 0.6, thick: true };
const O3 = { angle: 110, colors: ['#ffb02e', '#ff6a1f', '#3a2a2e'], lift: 0.4 };

// A speckled burst ring that widens over u (the impact frame of both bolt strips). It is a function of
// the effect's own stepped time only, so each stepped frame is recorded once per look (pen.keyed).
function burstShape(pen, x, y, z, B, f) {
  const r = B.r, u = B.u, colors = B.cols;
  // a round, thick speckled band of 2 px blocks (3 deep) facing the camera, so most blocks touch others and keep their color
  const rr = r * (0.5 + 0.5 * u), n = Math.ceil((Math.PI * 2 * rr) / (pen.tw * 1.6));
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    for (let j = 0; j < 3; j++) {
      const h = hash2(k * 3 + j, f);
      if (h > 0.9 - u * 0.4) continue;
      const d = rr + (j - 1) * pen.tw * 1.6 + (h - 0.5) * pen.tw;
      pen.bb(x + Math.cos(a) * d, y, z, 0, Math.round(Math.sin(a) * d / pen.tw), colors[(k + j + (h * 3 | 0)) % colors.length], 1, 2);
    }
  }
}
const BURST = { r: 0, u: 0, cols: null };
export function burstRing(pen, x, y, z, r, u, I, colors) {
  const f = Math.floor(I.t * 15);
  if (!colors.rgb) { colors.rgb = rgbList(colors); colors.hold = new Map(); }
  BURST.r = r; BURST.u = Math.min(1, f / 3.3); BURST.cols = colors.rgb;
  pen.keyed(colors.hold, f * 64 + Math.round(r * 16), x, y, z, burstShape, BURST, f);
}

// A basic shot: a stepped orb with a streak, a trail and a pool; size r in texels.
function bolt(id, o) {
  return {
    id, projectile: true, speed: o.speed || 18, arc: o.arc || 0, y: o.y ?? 1.1, impact: o.impact,
    parts: [
      { t: 0, emit: o.launch, n: 4, at: 'origin', y: o.y ?? 1.1, dir: 'fwd' },
      { t: 0, dur: 99, at: 'proj', draw: o.draw || ((pen, x, y, z, u, I) => shotOrb(pen, x, y, z, I, o.look)) },
      { t: 0, dur: 99, emit: o.trail, rate: o.rate ?? 36, at: 'proj', dir: 'back' },
      { t: 0, dur: 99, at: 'proj', light: { color: o.light, radius: o.radius ?? 1.4, intensity: 0.9, steps: 3, y: 0 }, fade: 0 },
    ],
  };
}

// The impact of a basic shot: a burst ring, then smoke or motes.
function impact(id, o) {
  return {
    id,
    parts: [
      { t: 0, emit: o.hit, n: o.n ?? 10, at: 'point', y: 1.0 },
      { t: 0, dur: 0.3, at: 'point', y: 1.0, draw: (pen, x, y, z, u, I) => burstRing(pen, x, y, z, o.r ?? 0.6, u, I, o.ring) },
      { t: 0.15, emit: o.after, n: o.afterN ?? 3, at: 'point', y: 1.0, spread: 0.3, dir: 'up' },
      { t: 0, dur: 0.2, at: 'point', light: { color: o.light, radius: o.radius ?? 1.6, intensity: 1.2, steps: 3, y: 1 }, fade: 0.8 },
      ...(o.decal ? [{ t: 0, dur: 2, at: 'point', decal: o.decal }] : []),
    ],
  };
}

const crystal = (core, edge, h = 5) => (pen, x, y, z) => pen.diamond(x, y, z, h, core, edge);

// A building shell for Hold Fast (5 s): glass and leading for the Emberhold, bark and teal for the Veilwood.
function holdFast(id, o) {
  const O0 = { lead: o.lead, pane: o.pane, glint: '#fff1c9', merid: 12, lats: 3, density: 0.25 };
  return {
    id,
    parts: [
      { t: 0, dur: 0.08, at: 'source', draw: (pen, x, y, z) => pen.ring(x, y + 0.03, z, 2.6, '#fff1c9', true) },
      { t: 0, emit: o.spark, n: 24, at: 'source', y: 0.5, ring: 2.2, dir: 'up' },
      { t: 0, dur: 5, at: 'source', draw: (pen, x, y, z, u, I) => {
        if (u > 0.85 && Math.floor(I.t * 10) % 2) return; // blinks out in the last 0.75 s
        shell(pen, x, y, z, 2.4, o.h ?? 7, I, O0);
      } },
      { t: 0, dur: 5, at: 'source', light: { color: o.pane, radius: 3.2, intensity: 0.9, steps: 4, y: 2 }, fade: 0.15 },
    ],
  };
}

export const COMMON_FX = {
  // ---- unit marks (index.js MARKS) ----
  // Regent's Ember (BIBLE 6.2, CR-game R1 finding 15): a stepped ember crown over the head while the
  // 120 s buff runs, a few rising sparks and a small warm pool. `mark`: it runs until fx.mark ends it.
  'mark.regentsEmber': {
    id: 'mark.regentsEmber', mark: true,
    parts: [
      { t: 0, dur: 9999, at: 'source', y: 2.8, cull: 2, draw: (pen, x, y, z, u, I) => emberCrown(pen, x, y, z, I) },
      { t: 0, dur: 9999, emit: 'emberSpark', rate: 3, at: 'source', y: 2.8, spread: 0.25, dir: 'up' },
      { t: 0, dur: 9999, at: 'source', light: { color: '#ff8a2a', radius: 0.9, intensity: 0.6, steps: 3, y: 2.8 }, fade: 0 },
      { t: 0, emit: 'ember', n: 10, at: 'source', y: 2.4, spread: 0.4, dir: 'up' },
    ],
  },
  // ---- basic hero and creep shots ----
  'bolt.ember': bolt('bolt.ember', { look: EMBER, trail: 'trailEmber', launch: 'spark', light: '#ff8a2a', impact: 'bolt.ember:hit' }),
  'bolt.ember:hit': impact('bolt.ember:hit', { hit: 'spark', ring: ['#ff8a2a', '#c8703f', '#9c4a2f', '#7a1f24'], after: 'smallSmoke', light: '#ff8a2a', r: 1 }),
  'bolt.veil': bolt('bolt.veil', { look: VEIL, trail: 'trailTeal', launch: 'mote', light: '#5ff2e0', impact: 'bolt.veil:hit' }),
  'bolt.veil:hit': impact('bolt.veil:hit', { hit: 'sparkTeal', ring: ['#b07aff', '#5ff2e0', '#8a5cc8', '#b07aff'], after: 'moteViolet', afterN: 12, light: '#5ff2e0', r: 1.2 }),
  // Sparkslinger: a glowing coal bit. Sporecaster: a violet spore puff.
  'shot.sparkslinger': bolt('shot.sparkslinger', { look: { ...EMBER, r: 1, streak: 4 }, trail: 'trailEmber', launch: 'emberSpark', light: '#ff8a2a', radius: 1, impact: 'shot.sparkslinger:hit' }),
  'shot.sparkslinger:hit': impact('shot.sparkslinger:hit', { hit: 'spark', n: 6, ring: ['#ff8a2a', '#9c4a2f'], after: 'smallSmoke', afterN: 1, light: '#ff8a2a', r: 0.4, radius: 1 }),
  'shot.sporecaster': bolt('shot.sporecaster', { look: { r: 1, colors: ['#e6e0ff', '#b07aff', '#6a4a9a'], rim: '#3c2a5a', streak: 3, trail: ['#b07aff', '#6a4a9a'] }, trail: 'trailViolet', launch: 'sporeSquare', light: '#b07aff', radius: 1, impact: 'shot.sporecaster:hit' }),
  'shot.sporecaster:hit': impact('shot.sporecaster:hit', { hit: 'sporeSquare', n: 8, ring: ['#b07aff', '#6a4a9a'], after: 'moteViolet', afterN: 2, light: '#b07aff', r: 0.4, radius: 1 }),
  // Siege: the Bellows Ram lobs a fat coal (scorch); the Geode Beetle lobs a crystal chunk (teal shards).
  'shot.bellows-ram': bolt('shot.bellows-ram', { look: { ...EMBER, r: 2, streak: 3 }, speed: 14, arc: 2.5, trail: 'trailEmber', launch: 'smokeSquare', light: '#ff8a2a', impact: 'shot.bellows-ram:hit' }),
  'shot.bellows-ram:hit': impact('shot.bellows-ram:hit', { hit: 'coalBit', n: 14, ring: ['#ff8a2a', '#c8703f', '#7a1f24'], after: 'smokeSquare', afterN: 3, light: '#ff8a2a', r: 1, radius: 2,
    decal: { shape: 'scorch', r: 1.2, color: '#2b1d1a', alpha: 0.5, fade: true } }),
  'shot.geode-beetle': bolt('shot.geode-beetle', { draw: crystal('#6fe6ff', '#3d818c', 7), speed: 14, arc: 2.5, trail: 'trailTeal', launch: 'sparkTeal', light: '#5ff2e0', impact: 'shot.geode-beetle:hit' }),
  'shot.geode-beetle:hit': impact('shot.geode-beetle:hit', { hit: 'shardTeal', n: 18, ring: ['#6fe6ff', '#5ff2e0', '#3d818c'], after: 'mote', afterN: 4, light: '#5ff2e0', r: 1, radius: 2 }),
  // Towers: the Emberhold Watch arcs a glowing coal; the Veilwood Watch throws a teal crystal dart.
  'shot.tower.ember': bolt('shot.tower.ember', { look: { ...EMBER, r: 2, streak: 5 }, arc: 1.5, y: 5, trail: 'trailEmber', launch: 'spark', light: '#ffd27a', radius: 1.8, impact: 'shot.tower.ember:hit' }),
  'shot.tower.ember:hit': impact('shot.tower.ember:hit', { hit: 'spark', n: 14, ring: ['#ffd27a', '#ff8a2a', '#9c4a2f'], after: 'smallSmoke', afterN: 2, light: '#ffd27a', r: 0.8, radius: 2 }),
  'shot.tower.veil': bolt('shot.tower.veil', { draw: crystal('#c8fff4', '#3d818c', 5), y: 5, trail: 'trailTeal', launch: 'sparkTeal', light: '#5ff2e0', radius: 1.8, impact: 'shot.tower.veil:hit' }),
  'shot.tower.veil:hit': impact('shot.tower.veil:hit', { hit: 'shardTeal', n: 12, ring: ['#5ff2e0', '#b07aff', '#3d818c'], after: 'mote', afterN: 3, light: '#5ff2e0', r: 0.8, radius: 2 }),
  // Camp and river shots: Lampmoth dust, Mirefin water spit.
  'shot.lampmoth': bolt('shot.lampmoth', { look: { r: 1, colors: ['#e8e0d0', '#8d74b8'], rim: '#3c2a5a', streak: 3, trail: ['#8d74b8', '#6a4a9a'] }, trail: 'dustLilac', launch: 'dustLilac', light: '#e6e0ff', radius: 1, impact: 'shot.lampmoth:hit' }),
  'shot.lampmoth:hit': impact('shot.lampmoth:hit', { hit: 'dustLilac', n: 10, ring: ['#8d74b8', '#e8e0d0'], after: 'dustLilac', afterN: 3, light: '#e6e0ff', r: 0.5, radius: 1 }),
  'shot.mirefin': bolt('shot.mirefin', { look: { r: 1, colors: ['#e8fbff', '#a8e0e8', '#5fa8c0'], rim: '#23304a', streak: 4, trail: ['#a8e0e8', '#5fa8c0'] }, arc: 1, trail: 'water', launch: 'splash', light: '#a8e0e8', radius: 1, impact: 'shot.mirefin:hit' }),
  'shot.mirefin:hit': impact('shot.mirefin:hit', { hit: 'splash', n: 14, ring: ['#e8fbff', '#a8e0e8', '#5fa8c0'], after: 'water', afterN: 4, light: '#a8e0e8', r: 0.6, radius: 1.2 }),

  // ---- melee hits (the sim `damaged` event of a melee attack) ----
  'hit.warm': { id: 'hit.warm', parts: [{ t: 0, emit: 'spark', n: 6, at: 'target', y: 0.9 }, { t: 0, emit: 'hotFlash', n: 1, at: 'target', y: 0.9 },
    { t: 0, dur: 0.12, at: 'target', light: { color: '#ffd27a', radius: 1.2, intensity: 0.9, steps: 3 }, fade: 0.9 }] },
  'hit.cool': { id: 'hit.cool', parts: [{ t: 0, emit: 'sparkTeal', n: 6, at: 'target', y: 0.9 }, { t: 0, emit: 'mote', n: 2, at: 'target', y: 0.9 },
    { t: 0, dur: 0.12, at: 'target', light: { color: '#5ff2e0', radius: 1.2, intensity: 0.9, steps: 3 }, fade: 0.9 }] },
  'hit.stone': { id: 'hit.stone', parts: [{ t: 0, emit: 'sparkStone', n: 6, at: 'target', y: 0.9 }, { t: 0, emit: 'dust', n: 3, at: 'target', y: 0.3 }] },
  'hit.claw': { id: 'hit.claw', parts: [
    { t: 0, dur: 0.1, at: 'target', draw: (pen, x, y, z, u, I) => slash(pen, x, y, z, 0.6, I, u, O1) },
    { t: 0, emit: 'sparkStone', n: 4, at: 'target', y: 0.9 },
    { t: 0, dur: 0.1, at: 'target', light: { color: '#e8e0d0', radius: 1, intensity: 0.7, steps: 3 }, fade: 0.9 }] },
  // A building takes a hit: brick or bark chips and dust where the shot landed.
  'hit.building.ember': { id: 'hit.building.ember', parts: [{ t: 0, emit: 'brick', n: 5, at: 'target', y: 2.5, spread: 0.8, dir: 'up' }, { t: 0, emit: 'dust', n: 4, at: 'target', y: 2.0, spread: 1 }] },
  'hit.building.veil': { id: 'hit.building.veil', parts: [{ t: 0, emit: 'bark', n: 5, at: 'target', y: 2.5, spread: 0.8, dir: 'up' }, { t: 0, emit: 'leafGreen', n: 3, at: 'target', y: 3, spread: 1 }] },

  // ---- hero events ----
  // Level up: a gold ring at the feet and a column of sparks.
  levelUp: { id: 'levelUp', parts: [
    { t: 0, dur: 0.4, at: 'source', draw: (pen, x, y, z, u) => { pen.ring(x, y + 0.02, z, 0.6 + 0.6 * u, u < 0.5 ? '#fff1c9' : '#ffd27a', true); pen.ring(x, y + 0.02, z, 0.4 + 0.6 * u, '#e8a15a', true, { dotted: 3 }); } },
    { t: 0, dur: 0.6, emit: 'gold', rate: 60, at: 'source', y: 0.2, ring: 0.6, dir: 'up' },
    { t: 0, dur: 0.6, at: 'source', light: { color: '#ffd27a', radius: 2, intensity: 1.2, steps: 4, y: 1 }, fade: 0.6 }] },
  // Recall: a 4 s channel; motes rise inside a ground ring in the team's color. `recall:arrive` at the base.
  recall: { id: 'recall', channel: true, parts: [
    { t: 0, dur: 4, at: 'source', draw: (pen, x, y, z, u, I) => {
      const c = I.team === 1 ? '#5ff2e0' : '#ffd27a';
      pen.ring(x, y + 0.02, z, 1.0, c, true, { dotted: 2 + (Math.floor(I.t * 6) % 2) });
      pen.ring(x, y + 0.02, z, 1.0 - 0.8 * u, c, true);
    } },
    { t: 0, dur: 4, emit: 'gold', rate: 10, at: 'source', y: 0.1, ring: 0.9, dir: 'up', team: 0 },
    { t: 0, dur: 4, emit: 'mote', rate: 10, at: 'source', y: 0.1, ring: 0.9, dir: 'up', team: 1 },
    { t: 0, dur: 4, at: 'source', light: { color: '#fff1c9', radius: 1.6, intensity: 0.8, steps: 3, y: 0.5 }, fade: 0.1 }] },
  'recall:arrive': { id: 'recall:arrive', parts: [
    { t: 0, dur: 0.3, at: 'point', draw: (pen, x, y, z, u) => pen.ring(x, y + 0.02, z, 0.4 + 1.2 * u, '#fff1c9', true) },
    { t: 0, emit: 'gold', n: 20, at: 'point', y: 0.2, ring: 0.5, dir: 'up' },
    { t: 0, dur: 0.4, at: 'point', light: { color: '#fff1c9', radius: 2, intensity: 1.2, steps: 4 }, fade: 0.7 }] },
  respawn: { id: 'respawn', parts: [
    { t: 0, dur: 0.35, at: 'point', draw: (pen, x, y, z, u) => pen.ring(x, y + 0.02, z, 1.4 - u, '#fff1c9', true) },
    { t: 0, emit: 'gold', n: 16, at: 'point', y: 0.2, ring: 0.8, dir: 'up' },
    { t: 0, dur: 0.5, at: 'point', light: { color: '#fff1c9', radius: 2.2, intensity: 1.2, steps: 4 }, fade: 0.7 }] },

  // ---- buildings ----
  'holdFast.ember': holdFast('holdFast.ember', { lead: '#5a2e22', pane: '#f2b45a', spark: 'gold' }),
  'holdFast.veil': holdFast('holdFast.veil', { lead: '#3a2a20', pane: '#5ff2e0', spark: 'mote' }),
  // A damage stage (66% and 33%): a burst of bricks or bark and a puff of dust and smoke up the tower.
  'stage.ember': { id: 'stage.ember', parts: [
    { t: 0, emit: 'brick', n: 22, at: 'point', y: 4, spread: 1.2, dir: 'out', ring: 0.6 },
    { t: 0, emit: 'smokeSquare', n: 8, at: 'point', y: 3.5, spread: 1, dir: 'up' },
    { t: 0, emit: 'dust', n: 14, at: 'point', y: 0.2, ring: 1.6, dir: 'out' },
    { t: 0, emit: 'ember', n: 10, at: 'point', y: 4, spread: 0.8, dir: 'up' },
    { t: 0, dur: 0.3, at: 'point', light: { color: '#ff8a2a', radius: 2.4, intensity: 1, steps: 3, y: 3 }, fade: 0.7 },
    { t: 0, shake: [1, 0.12] }] },
  'stage.veil': { id: 'stage.veil', parts: [
    { t: 0, emit: 'bark', n: 20, at: 'point', y: 4, spread: 1.2, dir: 'out', ring: 0.6 },
    { t: 0, emit: 'leafGreen', n: 12, at: 'point', y: 5, spread: 1.4 },
    { t: 0, emit: 'shardTeal', n: 8, at: 'point', y: 6, spread: 0.6, dir: 'up' },
    { t: 0, emit: 'dust', n: 14, at: 'point', y: 0.2, ring: 1.6, dir: 'out' },
    { t: 0, dur: 0.3, at: 'point', light: { color: '#5ff2e0', radius: 2.4, intensity: 1, steps: 3, y: 4 }, fade: 0.7 },
    { t: 0, shake: [1, 0.12] }] },

  // ---- Cindermaw (BIBLE 6.2) ----
  // Maul: a 120 degree cleave, 2.5 long, with lava sparks.
  'cindermaw.maul': { id: 'cindermaw.maul', parts: [
    { t: 0, dur: 0.15, at: 'source', draw: (pen, x, y, z, u, I) => { slash(pen, x, y, z, 2.3, I, u, O2); slash(pen, x, y, z, 1.8, I, u, O3); } },
    { t: 0, emit: 'lava', n: 14, at: 'source', y: 0.5, cone: { angle: 120, length: 2.4 }, dir: 'fwd' },
    { t: 0, emit: 'dust', n: 10, at: 'source', y: 0.1, cone: { angle: 120, length: 2.4 } },
    { t: 0, dur: 0.25, at: 'source', light: { color: '#ff6a1f', radius: 2.6, intensity: 1.2, steps: 3, y: 0.8 }, fade: 0.7 },
    { t: 0, shake: [1, 0.12] }] },
  // Magma Spit: a glob arcs from the boss; the circle (radius 1.8) warns for 0.8 s; a lava pool burns 3 s.
  'cindermaw.spit:telegraph': { id: 'cindermaw.spit:telegraph', parts: [
    { t: 0, dur: 0.8, at: 'point', decal: { shape: 'circle', r: 1.8, color: '#ff6a1f', alpha: 0.35, grow: [0.2, 1] } },
    { t: 0, dur: 0.8, at: 'point', decal: { shape: 'ring', r: 1.8, color: '#ffb02e', alpha: 0.9, dotted: true } },
    { t: 0, dur: 0.8, at: 'point', draw: (pen, x, y, z, u, I) => pen.orb(I.ox + (x - I.ox) * u, I.oy + 2 + 3.5 * 4 * u * (1 - u) * (1 - u * 0.4), I.oz + (z - I.oz) * u, 2, ['#fff1c9', '#ffb02e', '#ff6a1f'], '#3a2a2e') },
    { t: 0, dur: 0.8, emit: 'lava', rate: 20, at: 'point', y: 0.1, spread: 1.6, dir: 'up' },
    { t: 0.8, emit: 'lava', n: 24, at: 'point', y: 0.2, spread: 1.2, dir: 'up' },
    { t: 0.8, emit: 'smokeSquare', n: 4, at: 'point', y: 0.4, spread: 1.2, dir: 'up' },
    { ground: true, t: 0.8, dur: 3, at: 'point', draw: (pen, x, y, z, u, I) => lavaPool(pen, x, y, z, 1.8, u, I) },
    { t: 0.8, dur: 3, emit: 'flame', rate: 10, at: 'point', y: 0.05, spread: 1.6, dir: 'up' },
    { t: 0, dur: 0.8, at: 'point', light: { color: '#ff6a1f', radius: 1.4, intensity: 0.7, steps: 3 }, fadeIn: 0.8, fade: 0 },
    { t: 0.8, dur: 3, at: 'point', light: { color: '#ff6a1f', radius: 2.6, intensity: 1.3, steps: 4, flicker: 0.1 }, fade: 0.25 },
    { t: 0.8, shake: [1, 0.1] }] },
  // Shell Quake: a ring (radius 6) warns for 1 s, then a shock ring with rock chips and dust.
  'cindermaw.quake:telegraph': { id: 'cindermaw.quake:telegraph', parts: [
    { t: 0, dur: 1, at: 'point', decal: { shape: 'ring', r: 6, color: '#ffb02e', alpha: 0.9, dotted: true } },
    { t: 0, dur: 1, at: 'point', decal: { shape: 'circle', r: 6, color: '#a8301a', alpha: 0.25, grow: [0.1, 1] } },
    { t: 0, dur: 1, emit: 'lava', rate: 18, at: 'source', y: 1.6, spread: 1.6, dir: 'up' },
    { t: 0, dur: 1, at: 'source', light: { color: '#ff6a1f', radius: 3, intensity: 1, steps: 4, y: 1.5, flicker: 0.15 }, fadeIn: 0.6, fade: 0 },
    { t: 1, dur: 0.45, at: 'point', draw: (pen, x, y, z, u) => { pen.ring(x, y + 0.02, z, 1.5 + 4.5 * u, u < 0.4 ? '#fff1c9' : '#ffb02e', true); pen.ring(x, y + 0.02, z, 1.2 + 4.5 * u, '#3a2a2e'); } },
    { t: 1, emit: 'shardStone', n: 30, at: 'point', y: 0.2, ring: 2.5, spread: 3, dir: 'up' },
    { t: 1, emit: 'dust', n: 40, at: 'point', y: 0.1, ring: 1.5, spread: 4.5, dir: 'out' },
    { t: 1, emit: 'lava', n: 20, at: 'point', y: 0.4, ring: 1.4, dir: 'out', lift: 0.8 },
    { t: 1, dur: 0.4, at: 'point', light: { color: '#ff6a1f', radius: 6, intensity: 1.4, steps: 4 }, fade: 0.8 },
    { t: 1, shake: [2, 0.25] }] },
  // The Cairnback raises its arms (0.6 s), then slams radius 2.
  'cairnback.slam:telegraph': { id: 'cairnback.slam:telegraph', parts: [
    { t: 0, dur: 0.6, at: 'point', decal: { shape: 'circle', r: 2, color: '#bdb6a8', alpha: 0.3, grow: [0.2, 1] } },
    { t: 0, dur: 0.6, at: 'point', decal: { shape: 'ring', r: 2, color: '#e8e0d0', alpha: 0.8, dotted: true } },
    { t: 0.6, dur: 0.3, at: 'point', draw: (pen, x, y, z, u) => pen.ring(x, y + 0.02, z, 0.8 + 1.2 * u, '#bdb6a8', false, { dotted: u < 0.5 ? 0 : 3 }) },
    { t: 0.6, emit: 'dust', n: 26, at: 'point', y: 0.1, ring: 0.5, spread: 1.4, dir: 'out' },
    { t: 0.6, emit: 'shardStone', n: 12, at: 'point', y: 0.2, spread: 1.6, dir: 'up' },
    { t: 0.6, emit: 'leafGreen', n: 6, at: 'point', y: 1.5, spread: 1 },
    { t: 0.6, dur: 0.2, at: 'point', light: { color: '#e8e0d0', radius: 2, intensity: 0.6, steps: 3 }, fade: 0.9 },
    { t: 0.6, shake: [1, 0.15] }] },
  // Small visual cues from animation events.
  'step.dust': { id: 'step.dust', parts: [{ t: 0, emit: 'dust', n: 4, at: 'point', y: 0.05, ring: 0.2, dir: 'out' }] },
  'cue.smoke': { id: 'cue.smoke', parts: [{ t: 0, emit: 'smokeSquare', n: 2, at: 'source', y: 1.8, dir: 'up' }] },
  'cue.flare': { id: 'cue.flare', parts: [{ t: 0, emit: 'emberSpark', n: 6, at: 'source', y: 1.4, dir: 'up' },
    { t: 0, dur: 0.25, at: 'source', light: { color: '#ff8a2a', radius: 1.6, intensity: 1, steps: 3, y: 1.4 }, fade: 0.8 }] },
  'cue.glow': { id: 'cue.glow', parts: [{ t: 0, emit: 'mote', n: 6, at: 'source', y: 1.4, dir: 'up' },
    { t: 0, dur: 0.25, at: 'source', light: { color: '#5ff2e0', radius: 1.6, intensity: 1, steps: 3, y: 1.4 }, fade: 0.8 }] },
  'cue.heat': { id: 'cue.heat', parts: [{ t: 0, emit: 'ashEmber', n: 3, at: 'source', y: 1.4, spread: 0.6, dir: 'up' },
    { t: 0, dur: 0.2, at: 'source', light: { color: '#ff6a1f', radius: 1.2, intensity: 0.6, steps: 3, y: 1.4 }, fade: 0.9 }] },
};
