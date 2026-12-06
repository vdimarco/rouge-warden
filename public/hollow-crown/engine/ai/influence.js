// Influence map: per team, how much damage per second the team can bring to each cell (threat to
// the others), on a coarse grid (32 x 32 for 128 tiles), updated at 2 Hz. Each source adds its
// DPS with a linear falloff over (range + 6) tiles from the cell centre; reads are bilinear between
// cell centres, so a lone source peaks where it stands.
// Source: Dave Mark, "Modular Tactical Influence Maps", Game AI Pro 2 (2015).
import { MASK } from '../sim/index.js';

const TEAMS = 3;
const EVERY = 15; // ticks: 2 Hz
const REACH = 6;

export function createInfluence(gw = 32, gh = 32, mapW = 128, mapH = 128) {
  const cw = mapW / gw, ch = mapH / gh;
  const maps = Array.from({ length: TEAMS }, () => new Float64Array(gw * gh));
  let last = -1000000;
  const out = [0, 0];

  const at = (t, cx, cz) => {
    if (cx < 0) cx = 0; else if (cx >= gw) cx = gw - 1;
    if (cz < 0) cz = 0; else if (cz >= gh) cz = gh - 1;
    return maps[t][cz * gw + cx];
  };

  const inf = {
    gw, gh, version: 0, maps,
    update(ctx, force) {
      if (!force && ctx.tick - last < EVERY) return false;
      last = ctx.tick;
      for (let t = 0; t < TEAMS; t++) maps[t].fill(0);
      const w = ctx.world, f = w.f;
      w.each(MASK.UNIT, (i) => {
        if (!(f.damage[i] > 0) || !(f.atkInterval[i] > 0)) return;
        const t = f.team[i] < TEAMS ? f.team[i] : TEAMS - 1;
        const dps = f.damage[i] / f.atkInterval[i];
        const R = f.range[i] + REACH;
        const x0 = Math.max(0, Math.floor((f.x[i] - R) / cw)), x1 = Math.min(gw - 1, Math.floor((f.x[i] + R) / cw));
        const z0 = Math.max(0, Math.floor((f.z[i] - R) / ch)), z1 = Math.min(gh - 1, Math.floor((f.z[i] + R) / ch));
        const m = maps[t];
        for (let cz = z0; cz <= z1; cz++) {
          for (let cx = x0; cx <= x1; cx++) {
            const dx = (cx + 0.5) * cw - f.x[i], dz = (cz + 0.5) * ch - f.z[i];
            const d = Math.sqrt(dx * dx + dz * dz);
            if (d < R) m[cz * gw + cx] += dps * (1 - d / R);
          }
        }
      });
      inf.version++;
      return true;
    },
    // Threat against `team` at a point: the sum of every other team's map, bilinear between cell centres.
    threat(x, z, team) {
      const gx = x / cw - 0.5, gz = z / ch - 0.5;
      const x0 = Math.floor(gx), z0 = Math.floor(gz), fx = gx - x0, fz = gz - z0;
      let v = 0;
      for (let t = 0; t < TEAMS; t++) {
        if (t === team) continue;
        v += (at(t, x0, z0) * (1 - fx) + at(t, x0 + 1, z0) * fx) * (1 - fz) + (at(t, x0, z0 + 1) * (1 - fx) + at(t, x0 + 1, z0 + 1) * fx) * fz;
      }
      return v;
    },
    // The cell centre within r of (x, z) with the least threat for `team` (ties: nearest). Returns [x, z] (reused).
    safest(x, z, r, team) {
      let best = Infinity, bd = Infinity;
      out[0] = x; out[1] = z;
      const x0 = Math.max(0, Math.floor((x - r) / cw)), x1 = Math.min(gw - 1, Math.floor((x + r) / cw));
      const z0 = Math.max(0, Math.floor((z - r) / ch)), z1 = Math.min(gh - 1, Math.floor((z + r) / ch));
      for (let cz = z0; cz <= z1; cz++) {
        for (let cx = x0; cx <= x1; cx++) {
          const px = (cx + 0.5) * cw, pz = (cz + 0.5) * ch;
          const dx = px - x, dz = pz - z, d = dx * dx + dz * dz;
          if (d > r * r) continue;
          const v = inf.threat(px, pz, team);
          if (v < best - 1e-9 || (Math.abs(v - best) <= 1e-9 && d < bd)) { best = v; bd = d; out[0] = px; out[1] = pz; }
        }
      }
      return out;
    },
  };
  return inf;
}
