// Bone texture (research/rendering.md 2.14): RGBA32F, one row per skinned instance per frame,
// 3 texels per bone holding the rows of a 4x3 matrix. Read with texelFetch only.
// Matrices come as Float32Array(bones * 12), row-major 3x4 per bone (engine/anim Rig.solve).
import { dataTexture } from '../gl/index.js';

export const BONES_PER_ROW = 64;

export function createBones(gl, rows = 256) {
  const w = BONES_PER_ROW * 3;
  const data = new Float32Array(w * rows * 4);
  let used = 0, tex = null;
  const b = {
    rows,
    get tex() { return tex; },
    build() { tex = dataTexture(gl, w, rows, 'rgba32f', data); },
    beginFrame() { used = 0; },
    // A fresh row for this frame, or -1 when full.
    boneRow() { return used < rows ? used++ : -1; },
    writeBones(row, matrices) {
      if (row < 0 || row >= rows) return;
      const n = Math.min(BONES_PER_ROW, (matrices.length / 12) | 0);
      data.set(matrices.subarray(0, n * 12), row * w * 4);
    },
    upload() { if (used) tex.upload(data.subarray(0, used * w * 4), 0, 0, w, used); },
    get used() { return used; },
  };
  b.build();
  return b;
}
