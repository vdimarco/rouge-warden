// Low-res target maths. Pure code: runs in node.

// Largest integer scale that fits, and the centred viewport. Bars fill the rest.
export function fitScale(devW, devH, w = 480, h = 270) {
  const scale = Math.max(1, Math.floor(Math.min(devW / w, devH / h)));
  const vw = w * scale, vh = h * scale;
  return { scale, x: Math.floor((devW - vw) / 2), y: Math.floor((devH - vh) / 2), w: vw, h: vh };
}

// Split a camera position: whole px for the draw, fraction for the blit shift.
export function splitCamera(cx, cy) {
  const x = Math.floor(cx), y = Math.floor(cy);
  return { x, y, fx: cx - x, fy: cy - y };
}

// Device px shift for the carry. Whole device px only, so the grid stays hard.
export function carryShift(fx, fy, scale) {
  return { dx: -Math.round(fx * scale), dy: -Math.round(fy * scale) };
}
