// Debug overlays as ground decals (render/decals.js format): light radii, unit feet and the spatial
// hash grid. Turned on with `__hc.debug({ lights, hash, units })` or the F-key toggles.
export function overlayDecals(flags, src, out = []) {
  out.length = 0;
  if (flags.lightRadii && src.lights) {
    for (const l of src.lights) out.push({ shape: 'ring', x: l.x, z: l.z, r: l.radius || 1, color: '#ffe066', dotted: true, alpha: 1 });
  }
  if (flags.units && src.world) {
    const f = src.world.f;
    src.world.each((i) => out.push({ shape: 'ring', x: f.x[i], z: f.z[i], r: 0.5, color: f.team[i] === 0 ? '#ff8a2a' : '#5ff2e0', alpha: 1 }));
  }
  if (flags.hash && src.rect) {
    // Hash cells (CONFIG.hashCell tiles) over the camera rect as dotted lines.
    const [x0, z0, x1, z1] = src.rect, c = src.cell || 4;
    for (let x = Math.ceil(x0 / c) * c; x <= x1; x += c) out.push({ shape: 'line', x, z: (z0 + z1) / 2, r: (z1 - z0) / 2, dir: [0, 1], width: 0.06, color: '#b07aff', alpha: 0.8 });
    for (let z = Math.ceil(z0 / c) * c; z <= z1; z += c) out.push({ shape: 'line', x: (x0 + x1) / 2, z, r: (x1 - x0) / 2, dir: [1, 0], width: 0.06, color: '#b07aff', alpha: 0.8 });
  }
  return out;
}
