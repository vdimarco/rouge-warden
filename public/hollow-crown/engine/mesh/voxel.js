// Voxels with greedy meshing (ARCHITECTURE 2.5): ruins, crates, brick trims.
// Greedy meshing after Mikola Lysenko, "Meshing in a Minecraft Game" (0fps.net, 2012):
// faces of one color and material in a slice merge into the largest rectangles.
// Note: merged faces meet at T-junctions; the surface is watertight but not edge-matched.
import { createBuilder, toRGBA } from './build.js';

export function createVoxels(w, h, d) {
  const n = w * h * d, color = new Uint32Array(n), material = new Uint8Array(n);
  const at = (x, y, z) => (x >= 0 && y >= 0 && z >= 0 && x < w && y < h && z < d ? x + y * w + z * w * h : -1);
  return {
    w, h, d, color, material,
    // color: '#hex' or [r,g,b]; null clears the voxel.
    set(x, y, z, c, mat = 0) {
      const i = at(x, y, z);
      if (i < 0) return;
      if (c == null) { color[i] = 0; return; }
      const [r, g, b] = toRGBA(c);
      color[i] = ((1 << 24) | (r << 16) | (g << 8) | b) >>> 0;
      material[i] = mat;
    },
    get(x, y, z) { const i = at(x, y, z); return i < 0 ? 0 : color[i]; },
    // Fill a box of voxels, corners inclusive.
    fill(x0, y0, z0, x1, y1, z1, c, mat = 0) {
      for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, z, c, mat);
    },
  };
}

// -> mesh. size: edge of one voxel. origin: where voxel (0,0,0)'s low corner sits.
export function greedyMesh(vox, { size = 1, origin = [0, 0, 0] } = {}) {
  const dims = [vox.w, vox.h, vox.d], keys = new Map(), list = [];
  const keyOf = (i) => {
    const k = vox.color[i] * 256 + vox.material[i];
    let id = keys.get(k);
    if (id === undefined) { id = list.length + 1; keys.set(k, id); list.push(i); }
    return id;
  };
  const idx = (p) => p[0] + p[1] * dims[0] + p[2] * dims[0] * dims[1];
  const b = createBuilder();
  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3, v = (d + 2) % 3, mask = new Int32Array(dims[u] * dims[v]), x = [0, 0, 0];
    for (x[d] = -1; x[d] < dims[d];) {
      let n = 0;
      for (x[v] = 0; x[v] < dims[v]; x[v]++) for (x[u] = 0; x[u] < dims[u]; x[u]++, n++) {
        const a = x[d] >= 0 && vox.color[idx(x)] ? idx(x) : -1;
        const q = x.slice(); q[d]++;
        const c = q[d] < dims[d] && vox.color[idx(q)] ? idx(q) : -1;
        mask[n] = a >= 0 && c < 0 ? keyOf(a) : a < 0 && c >= 0 ? -keyOf(c) : 0;
      }
      x[d]++;
      n = 0;
      for (let j = 0; j < dims[v]; j++) for (let i = 0; i < dims[u];) {
        const m = mask[n];
        if (!m) { i++; n++; continue; }
        let wd = 1;
        while (i + wd < dims[u] && mask[n + wd] === m) wd++;
        let ht = 1, ok = true;
        while (j + ht < dims[v] && ok) {
          for (let k = 0; k < wd; k++) if (mask[n + k + ht * dims[u]] !== m) { ok = false; break; }
          if (ok) ht++;
        }
        const src = list[Math.abs(m) - 1], c = vox.color[src];
        b.setColor([(c >> 16) & 255, (c >> 8) & 255, c & 255, 255]).setAttr([vox.material[src], 0, 0, 0]);
        const corner = (du, dv) => {
          const p = [0, 0, 0]; p[d] = x[d]; p[u] = i + du; p[v] = j + dv;
          return [origin[0] + p[0] * size, origin[1] + p[1] * size, origin[2] + p[2] * size];
        };
        const quad = [corner(0, 0), corner(wd, 0), corner(wd, ht), corner(0, ht)];
        b.poly(m > 0 ? quad : quad.reverse());
        for (let l = 0; l < ht; l++) for (let k = 0; k < wd; k++) mask[n + k + l * dims[u]] = 0;
        i += wd; n += wd;
      }
    }
  }
  return b.finish();
}
