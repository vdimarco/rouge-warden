// Mock G-buffer scenes for the light self-test. Pure JS. Runs in node and in the browser.
// Each scene is drawn on the CPU into the three G-buffer targets (API.md 2.1). Rows are image order (y down).
import { PALETTES, paletteFor } from '../core/config.js';
import { buildRoomSDF, sampleSDF } from './edt.js';

export const W = 480, H = 270;

// Ramp rows used by the mock. Row ids: 1 wall, 2 copper, 3 back wall, 4 hero shell, 5 floor.
export function mockRamps() {
  const rows = [];
  rows[1] = ['#2a3238', '#4a555c', '#7d8a90', '#b6c2c6'];
  rows[2] = ['#3a1d10', '#6b3216', '#a2501f', '#d9772c', '#f2a24a', '#ffd08a'];
  rows[3] = ['#0c1c26', '#12303a', '#1a4350', '#1f5a66', '#2b7b86', '#4a555c', '#7d8a90', '#b6c2c6'];
  rows[4] = ['#3a1d10', '#6e5f52', '#c9b79a', '#f2e6d0'];
  rows[5] = ['#08121a', '#12303a', '#1a4350', '#1f5a66', '#2b7b86', '#4a555c', '#7d8a90', '#b6c2c6'];
  return rows;
}

function targets() {
  return { a0: new Uint8Array(W * H * 4), a1: new Uint8Array(W * H * 4), a2: new Uint8Array(W * H * 4) };
}
function put(t, x, y, row, step, mat, nx, ny, nzPos, height, em, glow, mask = 0) {
  const i = (y * W + x) * 4;
  t.a0[i] = row; t.a0[i + 1] = step * 32; t.a0[i + 2] = mat; t.a0[i + 3] = 255;
  t.a1[i] = Math.round((nx * 0.5 + 0.5) * 255); t.a1[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
  t.a1[i + 2] = Math.max(0, Math.min(255, Math.round(height * 4))); t.a1[i + 3] = (nzPos ? 128 : 0) | mask; // bit 7: normal z is positive. Bits 0..5 are the mask flags (render/shapes.js MASK_BITS).
  t.a2[i] = t.a2[i + 1] = t.a2[i + 2] = t.a2[i + 3] = 0;
  if (em) { t.a2[i] = em[0]; t.a2[i + 1] = em[1]; t.a2[i + 2] = em[2]; t.a2[i + 3] = glow; }
}

// Side scene. 30 x 17 tiles. Floor at rows 15 and 16. A pillar at tiles 13 and 14 (x 208 to 240, y 144 to 240).
export function sideScene(o = {}) {
  const opt = Object.assign({ ball: true, hero: false, pillar: true, lamp: true, heroX: 120 }, o);
  const rows = [];
  for (let y = 0; y < 17; y++) {
    let r = '';
    for (let x = 0; x < 30; x++) {
      let c = '.';
      if (y === 0 || y >= 15 || x === 0 || x === 29) c = '#';
      if (opt.pillar && (x === 13 || x === 14) && y >= 9) c = '#';
      r += c;
    }
    rows.push(r);
  }
  const sdf = buildRoomSDF(rows, 30, 17, 16, { scale: 2 });
  const t = targets();
  // Window depth as the renderer writes it: 0.5 - z / 4096. Back wall z 0, tiles z 10, lamp z 5, ball and hero z 20.
  const depth = new Float32Array(W * H);
  const zAt = (x, y, z) => { depth[y * W + x] = 0.5 - z / 4096; };
  const ball = { x: 150, y: 226, r: 14 };
  const hero = { x: opt.heroX, y: 224, w: 12, h: 18 };
  const lampPos = opt.lampPos || { x: 60, y: 120 };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const wx = x + 0.5, wy = y + 0.5;
    if (opt.hero && Math.abs(wx - hero.x) < hero.w / 2 && Math.abs(wy - hero.y) < hero.h / 2) { put(t, x, y, 4, 2, 1, 0, 0, true, 6); zAt(x, y, 20); continue; }
    if (opt.lamp && Math.hypot(wx - lampPos.x, wy - lampPos.y) < 3) { put(t, x, y, 3, 5, 2, 0, 0, true, 2, [0x3f, 0xe0, 0xff], 255); zAt(x, y, 5); continue; }
    if (opt.ball) {
      const dx = wx - ball.x, dy = wy - ball.y;
      if (dx * dx + dy * dy < ball.r * ball.r) {
        const nx = dx / ball.r, ny = dy / ball.r, nz = Math.sqrt(1 - nx * nx - ny * ny);
        put(t, x, y, 2, 4, 1, nx, ny, true, nz * ball.r); zAt(x, y, 20); continue;
      }
    }
    const d = sampleSDF(sdf, wx, wy);
    if (d < 0) {
      const gx = sampleSDF(sdf, wx + 1, wy) - sampleSDF(sdf, wx - 1, wy);
      const gy = sampleSDF(sdf, wx, wy + 1) - sampleSDF(sdf, wx, wy - 1);
      const gl = Math.hypot(gx, gy) || 1;
      const s = Math.max(0, 1 - -d / 5) * 0.8;
      put(t, x, y, 1, 3, 0, (gx / gl) * s, (gy / gl) * s, true, 12); zAt(x, y, 10);
    } else { put(t, x, y, 3, 3, 0, 0, 0, true, 0); zAt(x, y, 0); }
  }
  return { kind: 'side', ...t, depth, sdf, tiles: rows, ball, hero, lampPos };
}

// Plan scene. Flat floor. A tall block and a low block. Light above the floor between them.
// Round 6 options, all drawn over the floor in this order:
//   blocks: [{ x, y, w, h, height, mask? }] in place of the two default blocks (copper, row 2).
//   figs:   [{ x, y, w, h, height, mask }] boxes in the hero shell ramp (row 4). mask = MASK_BITS numbers,
//           for example 2 | 16 (noshadow and receive) or 8 (noglow).
//   lamps:  [{ x, y, w, h, color: [r, g, b], glow: 0..255, height?, mask? }] lit boxes (the mask may be 32, glowover).
//   noOcc:  true = the blocks are not in the dynamic occluder list (they cast from the G-buffer height only).
export function planScene(o = {}) {
  const opt = Object.assign({ tallH: 24, lowH: 2 }, o);
  const t = targets();
  const blocks = opt.blocks || [
    { x: 160, y: 135, w: 16, h: 16, height: opt.tallH },
    { x: 320, y: 135, w: 16, h: 16, height: opt.lowH },
  ];
  const figs = opt.figs || [], lamps = opt.lamps || [];
  const inBox = (b, wx, wy) => Math.abs(wx - b.x) < b.w / 2 && Math.abs(wy - b.y) < b.h / 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const wx = x + 0.5, wy = y + 0.5;
    let hit = null, fig = null, lamp = null;
    for (const b of blocks) if (inBox(b, wx, wy)) hit = b;
    for (const b of figs) if (inBox(b, wx, wy)) fig = b;
    for (const b of lamps) if (inBox(b, wx, wy)) lamp = b;
    if (lamp) put(t, x, y, 2, 5, 3, 0, 0, true, lamp.height || 0, lamp.color, lamp.glow == null ? 255 : lamp.glow, lamp.mask || 0);
    else if (fig) put(t, x, y, 4, 2, 2, 0, 0, true, fig.height || 0, null, 0, fig.mask || 0);
    else if (hit) put(t, x, y, 2, 4, 1, 0, 0, true, hit.height, null, 0, hit.mask || 0);
    else put(t, x, y, 5, 3, 0, 0, 0, true, 0);
  }
  const occluders = opt.noOcc ? [] : blocks.map((b) => ({ type: 'rect', x: b.x, y: b.y, w: b.w, h: b.h, height: b.height }));
  return { kind: 'plan', ...t, blocks, figs, lamps, occluders, sdf: null };
}

// 4x4 matrix helpers, column major, as WebGL wants them.
export function mat4Invert(m) {
  const inv = new Float32Array(16);
  const a = m;
  inv[0] = a[5]*a[10]*a[15] - a[5]*a[11]*a[14] - a[9]*a[6]*a[15] + a[9]*a[7]*a[14] + a[13]*a[6]*a[11] - a[13]*a[7]*a[10];
  inv[4] = -a[4]*a[10]*a[15] + a[4]*a[11]*a[14] + a[8]*a[6]*a[15] - a[8]*a[7]*a[14] - a[12]*a[6]*a[11] + a[12]*a[7]*a[10];
  inv[8] = a[4]*a[9]*a[15] - a[4]*a[11]*a[13] - a[8]*a[5]*a[15] + a[8]*a[7]*a[13] + a[12]*a[5]*a[11] - a[12]*a[7]*a[9];
  inv[12] = -a[4]*a[9]*a[14] + a[4]*a[10]*a[13] + a[8]*a[5]*a[14] - a[8]*a[6]*a[13] - a[12]*a[5]*a[10] + a[12]*a[6]*a[9];
  inv[1] = -a[1]*a[10]*a[15] + a[1]*a[11]*a[14] + a[9]*a[2]*a[15] - a[9]*a[3]*a[14] - a[13]*a[2]*a[11] + a[13]*a[3]*a[10];
  inv[5] = a[0]*a[10]*a[15] - a[0]*a[11]*a[14] - a[8]*a[2]*a[15] + a[8]*a[3]*a[14] + a[12]*a[2]*a[11] - a[12]*a[3]*a[10];
  inv[9] = -a[0]*a[9]*a[15] + a[0]*a[11]*a[13] + a[8]*a[1]*a[15] - a[8]*a[3]*a[13] - a[12]*a[1]*a[11] + a[12]*a[3]*a[9];
  inv[13] = a[0]*a[9]*a[14] - a[0]*a[10]*a[13] - a[8]*a[1]*a[14] + a[8]*a[2]*a[13] + a[12]*a[1]*a[10] - a[12]*a[2]*a[9];
  inv[2] = a[1]*a[6]*a[15] - a[1]*a[7]*a[14] - a[5]*a[2]*a[15] + a[5]*a[3]*a[14] + a[13]*a[2]*a[7] - a[13]*a[3]*a[6];
  inv[6] = -a[0]*a[6]*a[15] + a[0]*a[7]*a[14] + a[4]*a[2]*a[15] - a[4]*a[3]*a[14] - a[12]*a[2]*a[7] + a[12]*a[3]*a[6];
  inv[10] = a[0]*a[5]*a[15] - a[0]*a[7]*a[13] - a[4]*a[1]*a[15] + a[4]*a[3]*a[13] + a[12]*a[1]*a[7] - a[12]*a[3]*a[5];
  inv[14] = -a[0]*a[5]*a[14] + a[0]*a[6]*a[13] + a[4]*a[1]*a[14] - a[4]*a[2]*a[13] - a[12]*a[1]*a[6] + a[12]*a[2]*a[5];
  inv[3] = -a[1]*a[6]*a[11] + a[1]*a[7]*a[10] + a[5]*a[2]*a[11] - a[5]*a[3]*a[10] - a[9]*a[2]*a[7] + a[9]*a[3]*a[6];
  inv[7] = a[0]*a[6]*a[11] - a[0]*a[7]*a[10] - a[4]*a[2]*a[11] + a[4]*a[3]*a[10] + a[8]*a[2]*a[7] - a[8]*a[3]*a[6];
  inv[11] = -a[0]*a[5]*a[11] + a[0]*a[7]*a[9] + a[4]*a[1]*a[11] - a[4]*a[3]*a[9] - a[8]*a[1]*a[7] + a[8]*a[3]*a[5];
  inv[15] = a[0]*a[5]*a[10] - a[0]*a[6]*a[9] - a[4]*a[1]*a[10] + a[4]*a[2]*a[9] + a[8]*a[1]*a[6] - a[8]*a[2]*a[5];
  const det = a[0]*inv[0] + a[1]*inv[4] + a[2]*inv[8] + a[3]*inv[12];
  for (let i = 0; i < 16; i++) inv[i] /= det;
  return inv;
}

// Solid scene. Top down orthographic camera. World: x right, y up (height), z down the screen.
// Floor at y 0. One box. One light at 45 degrees; the shadow map is made on the CPU.
export function solidScene(o = {}) {
  const t = targets();
  const depth = new Float32Array(W * H);
  const box = { x0: 200, x1: 240, z0: 120, z1: 150, h: 30 };
  // Camera: ndc = (x/240 - 1, 1 - z/135, 0.8 - y/25). Depth = ndc.z * 0.5 + 0.5.
  const viewProj = new Float32Array([1 / 240, 0, 0, 0, 0, 0, -1 / 25, 0, 0, -1 / 135, 0, 0, -1, 1, 0.8, 1]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const wx = x + 0.5, wz = y + 0.5;
    const onBox = wx >= box.x0 && wx < box.x1 && wz >= box.z0 && wz < box.z1;
    const wy = onBox ? box.h : 0;
    put(t, x, y, onBox ? 2 : 5, onBox ? 4 : 3, onBox ? 1 : 0, 0, 1, true, 0);
    depth[y * W + x] = (0.8 - wy / 25) * 0.5 + 0.5;
  }
  // Light: position and direction. Ortho shadow map along f.
  const lp = [150, 100, 135];
  const f = [Math.SQRT1_2, -Math.SQRT1_2, 0], r = [0, 0, 1], u = [Math.SQRT1_2, Math.SQRT1_2, 0];
  const half = 80, far = 300, N = 256;
  const lightVP = new Float32Array(16);
  // ndc.x = dot(p - lp, r)/half; ndc.y = dot(p - lp, u)/half; ndc.z = 2*dot(p - lp, f)/far - 1.
  const rows4 = [
    [r[0] / half, r[1] / half, r[2] / half, -(r[0] * lp[0] + r[1] * lp[1] + r[2] * lp[2]) / half],
    [u[0] / half, u[1] / half, u[2] / half, -(u[0] * lp[0] + u[1] * lp[1] + u[2] * lp[2]) / half],
    [2 * f[0] / far, 2 * f[1] / far, 2 * f[2] / far, -2 * (f[0] * lp[0] + f[1] * lp[1] + f[2] * lp[2]) / far - 1],
    [0, 0, 0, 1],
  ];
  for (let rI = 0; rI < 4; rI++) for (let c = 0; c < 4; c++) lightVP[c * 4 + rI] = rows4[rI][c];
  const sm = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    // Texel (i, j): v is image order, so ndc.y = 1 - 2 (j+0.5)/N is NOT used; the shader maps ln.y straight to v.
    const lx = ((i + 0.5) / N * 2 - 1) * half, ly = ((j + 0.5) / N * 2 - 1) * half;
    const O = [lp[0] + r[0] * lx + u[0] * ly, lp[1] + r[1] * lx + u[1] * ly, lp[2] + r[2] * lx + u[2] * ly];
    let best = Infinity;
    if (f[1] !== 0) { const tt = -O[1] / f[1]; if (tt > 0) best = tt; }
    // Box slabs.
    let t0 = 0, t1 = Infinity;
    const lo = [box.x0, 0, box.z0], hi = [box.x1, box.h, box.z1];
    for (let a = 0; a < 3; a++) {
      if (Math.abs(f[a]) < 1e-9) { if (O[a] < lo[a] || O[a] > hi[a]) { t1 = -1; break; } continue; }
      let ta = (lo[a] - O[a]) / f[a], tb = (hi[a] - O[a]) / f[a];
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    }
    if (t1 >= t0 && t1 > 0) best = Math.min(best, t0);
    sm[j * N + i] = Math.min(1, best / far);
  }
  const invViewProj = mat4Invert(viewProj);
  return {
    kind: 'solid', ...t, depth, box, solid: { invViewProj, viewProj, lightViewProj: lightVP, shadowMap: sm, shadowSize: N, shadowBias: 0.002 },
    light: { x: lp[0], y: lp[1], z: lp[2] },
  };
}

export { PALETTES, paletteFor };
