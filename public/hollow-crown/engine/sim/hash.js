// Uniform grid spatial hash, rebuilt each tick with a counting sort. No allocation after creation.
// Results are entity indices written into a caller Int32Array; each query returns the count.
// Source: Christer Ericson, "Real-Time Collision Detection", ch. 7 (uniform grids).
import { MASK } from './world.js';

export function createHash(w = 128, h = 128, cell = 4, cap = 2048) {
  const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell);
  const nCells = gw * gh;
  const cellStart = new Int32Array(nCells + 1);
  const cellOf = new Int32Array(cap);
  const items = new Int32Array(cap);
  const scratchT = new Float64Array(cap);
  const cursor = new Int32Array(nCells);
  const q = new Float64Array(5);
  let world = null;
  // Largest radius in the grid. In a typed array: a number kept in a closure variable is boxed on each write.
  const maxR = new Float64Array(1);
  const inv = 1 / cell;
  // Projectiles are not stored: they query, they are not queried.
  const SKIP = MASK.PROJECTILE;

  const cx = (x) => { let c = Math.floor(x * inv); return c < 0 ? 0 : c >= gw ? gw - 1 : c; };
  const cz = (z) => { let c = Math.floor(z * inv); return c < 0 ? 0 : c >= gh ? gh - 1 : c; };

  const hash = {
    gw, gh, cell,
    rebuild(wd) {
      world = wd;
      const f = wd.f;
      cellStart.fill(0);
      maxR[0] = 0;
      const live = wd.live, n = wd.count;
      for (let k = 0; k < n; k++) {
        const i = live[k];
        if (f.dead[i] || (f.mask[i] & SKIP) || f.mask[i] === 0 || !wd.isLive(i)) { cellOf[i] = -1; continue; }
        const c = cz(f.z[i]) * gw + cx(f.x[i]);
        cellOf[i] = c;
        cellStart[c + 1]++;
        if (f.radius[i] > maxR[0]) maxR[0] = f.radius[i];
      }
      for (let c = 0; c < nCells; c++) cellStart[c + 1] += cellStart[c];
      // scatter in index order, so each cell lists its units by index
      for (let c = 0; c < nCells; c++) cursor[c] = cellStart[c];
      for (let k = 0; k < n; k++) {
        const i = live[k];
        const c = cellOf[i];
        if (c >= 0) items[cursor[c]++] = i;
      }
    },
    // Query input for the Q forms: the sim's hot loops write numbers here and call queryCircleQ or
    // queryRayQ, so no double is passed as a call argument (V8 boxes those when it does not inline).
    q,
    // Units whose circle touches the query circle: dist <= r + radius.
    queryCircle(x, z, r, mask, out) {
      q[0] = x; q[1] = z; q[2] = r;
      return hash.queryCircleQ(mask, out);
    },
    // queryCircle with x, z, r in q[0], q[1], q[2].
    queryCircleQ(mask, out) {
      const f = world.f;
      const x = q[0], z = q[1], r = q[2];
      const reach = r + maxR[0];
      const x0 = cx(x - reach), x1 = cx(x + reach), z0 = cz(z - reach), z1 = cz(z + reach);
      let n = 0;
      for (let gz = z0; gz <= z1; gz++) {
        for (let gx = x0; gx <= x1; gx++) {
          const c = gz * gw + gx;
          for (let k = cellStart[c], e = cellStart[c + 1]; k < e; k++) {
            const i = items[k];
            if ((f.mask[i] & mask) === 0 || f.dead[i]) continue;
            const dx = f.x[i] - x, dz = f.z[i] - z, rr = r + f.radius[i];
            if (dx * dx + dz * dz <= rr * rr) out[n++] = i;
          }
        }
      }
      return n;
    },
    // Units whose circle touches the capsule from (x0,z0) to (x1,z1) with the given full width.
    // Sorted by distance along the segment, ties by index.
    queryRay(x0, z0, x1, z1, width, mask, out) {
      q[0] = x0; q[1] = z0; q[2] = x1; q[3] = z1; q[4] = width;
      return hash.queryRayQ(mask, out);
    },
    // queryRay with x0, z0, x1, z1, width in q[0] to q[4].
    queryRayQ(mask, out) {
      const f = world.f;
      const x0 = q[0], z0 = q[1], x1 = q[2], z1 = q[3], width = q[4];
      const reach = width / 2 + maxR[0];
      const gx0 = cx(Math.min(x0, x1) - reach), gx1 = cx(Math.max(x0, x1) + reach);
      const gz0 = cz(Math.min(z0, z1) - reach), gz1 = cz(Math.max(z0, z1) + reach);
      const dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz;
      let n = 0;
      for (let gz = gz0; gz <= gz1; gz++) {
        for (let gx = gx0; gx <= gx1; gx++) {
          const c = gz * gw + gx;
          for (let k = cellStart[c], e = cellStart[c + 1]; k < e; k++) {
            const i = items[k];
            if ((f.mask[i] & mask) === 0 || f.dead[i]) continue;
            // segment parameter of the closest point, clamped to [0, 1]
            let t = L2 <= 0 ? 0 : ((f.x[i] - x0) * dx + (f.z[i] - z0) * dz) / L2;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const ex = f.x[i] - (x0 + dx * t), ez = f.z[i] - (z0 + dz * t);
            const rr = width / 2 + f.radius[i];
            if (ex * ex + ez * ez <= rr * rr) {
              // insertion by (t, index)
              let j = n++;
              while (j > 0 && (scratchT[j - 1] > t || (scratchT[j - 1] === t && out[j - 1] > i))) { out[j] = out[j - 1]; scratchT[j] = scratchT[j - 1]; j--; }
              out[j] = i; scratchT[j] = t;
            }
          }
        }
      }
      return n;
    },
    // Index with the smallest edge distance (dist - radius) among units touching the circle and passing pred, or -1.
    nearest(x, z, r, pred, mask = 0xffffffff) {
      const f = world.f;
      const reach = r + maxR[0];
      const x0 = cx(x - reach), x1 = cx(x + reach), z0 = cz(z - reach), z1 = cz(z + reach);
      let best = -1, bd = Infinity;
      for (let gz = z0; gz <= z1; gz++) {
        for (let gx = x0; gx <= x1; gx++) {
          const c = gz * gw + gx;
          for (let k = cellStart[c], e = cellStart[c + 1]; k < e; k++) {
            const i = items[k];
            if ((f.mask[i] & mask) === 0 || f.dead[i]) continue;
            const dx = f.x[i] - x, dz = f.z[i] - z, rr = r + f.radius[i];
            const d2 = dx * dx + dz * dz;
            if (d2 > rr * rr) continue;
            const ed = Math.sqrt(d2) - f.radius[i];
            if ((ed < bd || (ed === bd && i < best)) && (!pred || pred(i))) { bd = ed; best = i; }
          }
        }
      }
      return best;
    },
  };
  return hash;
}
