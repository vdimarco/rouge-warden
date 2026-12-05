// Record pools for the rig-to-shape path (round 6). Pure code: runs in node.
// A pooled call takes an array `out` from the caller and fills it. The objects it puts there are kept on
// `out.pool` (not enumerable) and used again by the next call with the same array, so a frame makes no
// garbage once the pool has grown to the largest list. The caller must use the records before that next call.

// The pool of an out array. A caller's array gets one on its first use.
export function poolOf(out) {
  let pool = out.pool;
  if (!pool) { pool = []; Object.defineProperty(out, 'pool', { value: pool, enumerable: false }); }
  return pool;
}

// A pooled record has every field a ShapeRecord can have, so a reused one carries nothing over from the
// frame before (a field the last caller added, such as height, is cleared by the builder too).
export function blankRecord() {
  return { type: '', x: 0, y: 0, w: undefined, h: undefined, r: undefined, rot: undefined, pts: undefined, palette: undefined, ramp: undefined,
    step: undefined, normalMode: 'sdf', bevel: 1, id: '', emissive: undefined, mask: 'none', z: 0, height: undefined, material: undefined, flip: undefined,
    ptsOwn: null, emisOwn: null };
}

export function blankLight() {
  return { x: 0, y: 0, z: 0, color: '', radius: 0, intensity: 0, shadow: false, kind: 'point', id: '' };
}
