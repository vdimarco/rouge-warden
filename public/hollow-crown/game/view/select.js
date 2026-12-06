// Hover and selection highlight, range rings on Alt, cast previews (ARCHITECTURE 8; package EI).
// Produces ground decals for engine/render (decals.js format).
const RING = { ally: '#5fd85f', enemy: '#ff4b4b', self: '#ffe066' };

export function createSelection() {
  const st = { hover: -1, selected: -1, ranges: false, preview: null };
  const out = [];
  return {
    get hover() { return st.hover; },
    get selected() { return st.selected; },
    setHover(i) { st.hover = i ?? -1; },
    select(i) { st.selected = i ?? -1; },
    setRanges(on) { st.ranges = !!on; },
    // preview: { shape:'circle'|'cone'|'line', x, z, r, dir:[x,z], spread, width } or null
    setPreview(p) { st.preview = p; },
    // world: stand-in or sim world (f.x, f.z, f.team, f.alive). range(i) -> attack range in tiles.
    decals(world, range) {
      out.length = 0;
      if (!world) return out;
      const f = world.f;
      const feet = (i, color) => out.push({ shape: 'feet', x: f.x[i], z: f.z[i], r: 0.7, color, alpha: 1 });
      if (st.selected >= 0 && f.alive[st.selected]) {
        feet(st.selected, f.team[st.selected] === 0 ? RING.self : RING.enemy);
        if (st.ranges && range) out.push({ shape: 'ring', x: f.x[st.selected], z: f.z[st.selected], r: range(st.selected), color: RING.self, dotted: true, alpha: 1 });
      }
      if (st.hover >= 0 && st.hover !== st.selected && f.alive[st.hover]) feet(st.hover, f.team[st.hover] === 0 ? RING.ally : RING.enemy);
      const p = st.preview;
      if (p) out.push({ shape: p.shape, x: p.x, z: p.z, r: p.r, dir: p.dir, spread: p.spread, width: p.width, color: '#f2ead8', alpha: 0.45 });
      return out;
    },
  };
}
