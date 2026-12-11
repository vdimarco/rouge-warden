// Picking: screen point -> ground point or unit id (ARCHITECTURE 2.10).
// Units are found in screen space with a forgiving radius around their body (a vertical segment
// from the feet to the head), so small units are easy to click. An id buffer read can be given
// as the exact fallback.

// camera: { worldToScreen(x,y,z) -> [lx,ly], screenToWorld(lx,ly,heightAt) -> [x,y,z] } in low-res px
//   (the pixel camera of engine/render).
// units: array or function -> array of { id, x, z, y?, radius, height }.
// opts: { cssPerLow: number | () => number (css px per low-res px, default 1), minPx: 8 (low-res px),
//         idAt(lx, ly) -> id (0 or null = none), weight(u) -> distance factor (default HERO_WEIGHT for u.hero, else 1) }
export const HERO_WEIGHT = 0.6;
export function createPicker(camera, heightAt, units, opts = {}) {
  const minPx = opts.minPx ?? 8;
  const scale = () => (typeof opts.cssPerLow === 'function' ? opts.cssPerLow() : opts.cssPerLow || 1);
  const list = () => (typeof units === 'function' ? units() : units) || [];
  return {
    // css px -> [x, z] on the terrain
    ground(px, py) {
      const s = scale();
      const w = camera.screenToWorld(px / s, py / s, heightAt);
      return [w[0], w[2]];
    },
    // css px -> nearest unit id under the cursor, or null
    unit(px, py) {
      const s = scale();
      const lx = px / s, ly = py / s;
      // Heroes win close calls (P3A, M-SIZE click part): the distance to a hero counts 0.6 of itself, so a
      // click between a creep and a hero picks the hero. opts.weight(u) can give another factor.
      let best = null, bestD = Infinity;
      for (const u of list()) {
        const y0 = u.y ?? (heightAt ? heightAt(u.x, u.z) : 0);
        const a = camera.worldToScreen(u.x, y0, u.z);
        const b = camera.worldToScreen(u.x, y0 + (u.height ?? 1), u.z);
        const e = camera.worldToScreen(u.x + (u.radius ?? 0.5), y0, u.z);
        const reach = Math.max(minPx, Math.abs(e[0] - a[0]));
        const d = segDist(lx, ly, a[0], a[1], b[0], b[1]);
        const wd = d * (opts.weight ? opts.weight(u) : u.hero ? HERO_WEIGHT : 1);
        if (d <= reach && wd < bestD) { bestD = wd; best = u.id; }
      }
      if (best == null && opts.idAt) { const id = opts.idAt(lx, ly); if (id) best = id; }
      return best;
    },
  };
}

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
