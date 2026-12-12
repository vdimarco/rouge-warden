// CPU particle store (research/rendering.md 2.13): typed arrays, at most 4096 particles.
// Specs are data (ARCHITECTURE 4.6): { size:[minPx, maxPx], life, speed, gravity, drag,
// colors:[hex over life], blend:'cut'|'add', shape, light }. Colors step through the list over
// the particle's life (no blending between them). Sizes are whole texels. Pure CPU apart from
// upload(gl), which writes the instance buffer the renderer draws (cut particles first).
import { CONFIG } from '../core/config.js';
import { hex } from '../core/color.js';
import { track, generation } from '../gl/index.js';

export const PARTICLE_FLOATS = 8; // x, y, z, size, r, g, b, glow

export function createParticles(opts = {}) {
  const max = opts.max || CONFIG.maxParticles;
  // Visual randomness: the caller's fx stream ({ float() }) or a local deterministic LCG.
  let seed = (opts.seed ?? 12345) >>> 0;
  const rnd = opts.rng ? () => opts.rng.float() : () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const pos = new Float32Array(max * 3), vel = new Float32Array(max * 3);
  const age = new Float32Array(max), life = new Float32Array(max), size = new Float32Array(max);
  const grav = new Float32Array(max), drag = new Float32Array(max);
  const add = new Uint8Array(max), spec = new Array(max);
  const out = new Float32Array(max * PARTICLE_FLOATS);
  const specColors = new Map();
  let live = 0, buf = null, bufGen = null;
  const colorsOf = (s) => {
    let c = specColors.get(s);
    if (!c) { c = (s.colors || ['#ffffff']).map(hex); specColors.set(s, c); }
    return c;
  };

  const ps = {
    get count() { return live; },
    cut: 0,
    // at: [x, y, z]; dir: [x, y, z] or null for any direction.
    emit(s, n, at, dir) {
      for (let k = 0; k < n && live < max; k++) {
        const i = live++;
        pos[i * 3] = at[0]; pos[i * 3 + 1] = at[1]; pos[i * 3 + 2] = at[2];
        let dx, dy, dz;
        if (dir) { dx = dir[0] + (rnd() - 0.5) * 0.6; dy = dir[1] + (rnd() - 0.5) * 0.6; dz = dir[2] + (rnd() - 0.5) * 0.6; }
        else { dx = rnd() * 2 - 1; dy = rnd() * 2 - 1; dz = rnd() * 2 - 1; }
        const l = Math.hypot(dx, dy, dz) || 1, sp = (s.speed || 0) * (0.6 + 0.4 * rnd());
        vel[i * 3] = (dx / l) * sp; vel[i * 3 + 1] = (dy / l) * sp; vel[i * 3 + 2] = (dz / l) * sp;
        age[i] = 0;
        life[i] = (s.life || 0.5) * (0.75 + 0.5 * rnd());
        const sz = s.size || [1, 1];
        size[i] = Math.max(1, Math.round(sz[0] + (sz[1] - sz[0]) * rnd()));
        grav[i] = s.gravity || 0; drag[i] = s.drag || 0;
        add[i] = s.blend === 'add' ? 1 : 0;
        spec[i] = s;
      }
    },
    update(dt) {
      let i = 0;
      while (i < live) {
        age[i] += dt;
        if (age[i] >= life[i]) { // swap-remove
          const j = --live;
          if (i !== j) {
            for (let k = 0; k < 3; k++) { pos[i * 3 + k] = pos[j * 3 + k]; vel[i * 3 + k] = vel[j * 3 + k]; }
            age[i] = age[j]; life[i] = life[j]; size[i] = size[j]; grav[i] = grav[j]; drag[i] = drag[j]; add[i] = add[j]; spec[i] = spec[j];
          }
          spec[j] = undefined;
          continue;
        }
        const f = Math.max(0, 1 - drag[i] * dt);
        vel[i * 3] *= f; vel[i * 3 + 1] = vel[i * 3 + 1] * f - grav[i] * dt; vel[i * 3 + 2] *= f;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        i++;
      }
    },
    // Fill the instance array, cut particles first. -> number of floats written.
    pack() {
      let o = 0, cut = 0;
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < live; i++) {
          if (add[i] !== pass) continue;
          const cols = colorsOf(spec[i]);
          const c = cols[Math.min(cols.length - 1, Math.floor((age[i] / life[i]) * cols.length))];
          out[o] = pos[i * 3]; out[o + 1] = pos[i * 3 + 1]; out[o + 2] = pos[i * 3 + 2]; out[o + 3] = size[i];
          out[o + 4] = c[0]; out[o + 5] = c[1]; out[o + 6] = c[2]; out[o + 7] = pass ? 1 : 0;
          o += PARTICLE_FLOATS;
          if (!pass) cut++;
        }
      }
      ps.cut = cut;
      return o;
    },
    data: out,
    // Upload to this store's own buffer. -> { buf, cut, add }
    upload(gl) {
      if (!buf || bufGen !== generation(gl)) { // new context: make a new buffer
        buf = track(gl, 'buffer', gl.createBuffer());
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, out.byteLength, gl.DYNAMIC_DRAW);
        bufGen = generation(gl);
      }
      const n = ps.pack();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      if (n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, out.subarray(0, n));
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      return { buf, cut: ps.cut, add: live - ps.cut };
    },
    clear() { for (let i = 0; i < live; i++) spec[i] = undefined; live = 0; },
  };
  return ps;
}
