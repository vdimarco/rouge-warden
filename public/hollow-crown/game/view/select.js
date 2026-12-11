// Hover and selection highlight, range rings on Alt, cast previews (ARCHITECTURE 8; package EI, P3C).
// Produces ground decals for engine/render (decals.js format).
// P3C (M-AIM): setPreview takes one decal or a list (the aim module's cone, line or circle and the
// cast range ring). setSelf gives the player's hero rings: with Alt held and nothing else selected,
// the hero's attack ring (solid) and one dotted ring per learned ability range are drawn.
const RING = { ally: '#5fd85f', enemy: '#ff4b4b', self: '#ffe066' };
// Preview colour: a warm cream, not the hero's colour (M-SPELLREAD keeps hero colours for the cast).
export const PREVIEW = { fill: '#f2ead8', alpha: 0.9, ring: '#f2ead8', ringAlpha: 0.8, ability: '#bfe3ff' };

export function createSelection() {
  const st = { hover: -1, selected: -1, ranges: false, preview: null, self: null, team: 0 };
  const out = [];
  // Reused decal objects (no garbage per frame).
  const selfDecals = [];
  const selfDecal = (k) => selfDecals[k] || (selfDecals[k] = { shape: 'ring', x: 0, z: 0, r: 1, color: RING.self, dotted: false, alpha: 1 });
  return {
    get hover() { return st.hover; },
    get selected() { return st.selected; },
    get ranges() { return st.ranges; },
    get preview() { return st.preview; },
    setHover(i) { st.hover = i ?? -1; },
    // The viewer's team (R4 P4E): hover and selection rings are ally green or enemy red from its side.
    setTeam(t) { st.team = t | 0; },
    select(i) { st.selected = i ?? -1; },
    setRanges(on) { st.ranges = !!on; },
    // preview: { shape:'circle'|'cone'|'line'|'ring', x, z, r, dir:[x,z], spread, width, color?, alpha?, dotted? },
    // a list of them, or null.
    setPreview(p) { st.preview = p; },
    // self: { x, z, attack, rings: [r, ...] } (world units) or null. Shown with Alt when nothing else is selected.
    setSelf(s) { st.self = s; },
    // world: stand-in or sim world (f.x, f.z, f.team, f.alive). range(i) -> attack range in tiles.
    decals(world, range) {
      out.length = 0;
      if (!world) return out;
      const f = world.f;
      const feet = (i, color) => out.push({ shape: 'feet', x: f.x[i], z: f.z[i], r: 0.7, color, alpha: 1 });
      const sel = st.selected >= 0 && f.alive[st.selected];
      if (sel) {
        feet(st.selected, f.team[st.selected] === st.team ? RING.self : RING.enemy);
        if (st.ranges && range) out.push({ shape: 'ring', x: f.x[st.selected], z: f.z[st.selected], r: range(st.selected), color: RING.self, dotted: true, alpha: 1 });
      }
      if (st.ranges && !sel && st.self) {
        const s = st.self;
        let k = 0;
        const a = selfDecal(k++);
        a.x = s.x; a.z = s.z; a.r = Math.max(0.5, s.attack || 1); a.dotted = false; a.color = RING.self; a.alpha = 1;
        out.push(a);
        const rings = s.rings || [];
        for (let j = 0; j < rings.length; j++) {
          if (!(rings[j] > 0)) continue;
          const d = selfDecal(k++);
          d.x = s.x; d.z = s.z; d.r = rings[j]; d.dotted = true; d.color = PREVIEW.ability; d.alpha = 0.9;
          out.push(d);
        }
      }
      if (st.hover >= 0 && st.hover !== st.selected && f.alive[st.hover]) feet(st.hover, f.team[st.hover] === st.team ? RING.ally : RING.enemy);
      const p = st.preview;
      if (p) {
        if (Array.isArray(p)) { for (let j = 0; j < p.length; j++) out.push(p[j]); }
        else out.push(p.color ? p : { shape: p.shape, x: p.x, z: p.z, r: p.r, dir: p.dir, spread: p.spread, width: p.width, color: PREVIEW.fill, alpha: PREVIEW.alpha });
      }
      return out;
    },
  };
}
