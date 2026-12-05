// Thin canvas 2D preview of ShapeRecords. It is NOT the game renderer. It only lets us see the descent
// when render/ is not ready. No lighting, no bloom, no palette LUT: flat colours, 1 px outline for mask:'outline'.
// Rule: nearest filter. The canvas is 480 x 270 and is scaled by CSS with image-rendering: pixelated.

export function drawFrame(ctx, frame) {
  const W = 480, H = 270;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  ctx.fillStyle = frame.clear;
  ctx.fillRect(0, 0, W, H);
  const list = frame.shapes.slice().sort((a, b) => a.z - b.z);
  for (const s of list) drawShape(ctx, s);
}

function hexOf(p) { return typeof p === 'string' ? p : '#ff00ff'; }

function drawShape(ctx, s) {
  const col = hexOf(s.palette);
  const em = s.emissive;
  ctx.fillStyle = col;
  ctx.strokeStyle = '#1a1220';
  ctx.lineWidth = 1;
  switch (s.type) {
    case 'rbox': {
      ctx.save(); ctx.translate(s.x, s.y); if (s.rot) ctx.rotate(s.rot);
      const x = -s.w / 2, y = -s.h / 2;
      if (s.r > 0) { rr(ctx, x, y, s.w, s.h, Math.min(s.r, s.w / 2, s.h / 2)); ctx.fill(); }
      else ctx.fillRect(x, y, s.w, s.h);
      if (s.normalMode === 'sdf' && s.w > 3 && s.h > 3) {  // pillow highlight, top-left
        ctx.fillStyle = lighten(col); ctx.fillRect(x + 1, y + 1, Math.max(1, s.w - 3), 1); ctx.fillRect(x + 1, y + 1, 1, Math.max(1, s.h - 3));
      }
      if (s.mask === 'outline') ctx.strokeRect(x + 0.5, y + 0.5, s.w - 1, s.h - 1);
      if (em && Math.min(s.w, s.h) >= 3) glow(ctx, 0, 0, Math.max(s.w, s.h) * 0.9, em);
      ctx.restore(); break;
    }
    case 'circle': {
      ctx.beginPath(); ctx.arc(s.x, s.y, s.w / 2, 0, 7); ctx.fill();
      if (s.normalMode === 'sdf' && s.w >= 4) { ctx.fillStyle = lighten(col); ctx.beginPath(); ctx.arc(s.x - s.w * 0.15, s.y - s.w * 0.15, s.w * 0.22, 0, 7); ctx.fill(); }
      if (s.mask === 'outline') { ctx.beginPath(); ctx.arc(s.x, s.y, s.w / 2, 0, 7); ctx.stroke(); }
      if (em) glow(ctx, s.x, s.y, s.w, em);
      break;
    }
    case 'ring': ctx.beginPath(); ctx.arc(s.x, s.y, s.w / 2 - s.h / 2, 0, 7); ctx.strokeStyle = col; ctx.lineWidth = s.h; ctx.stroke(); break;
    case 'capsule': {
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot || 0);
      ctx.strokeStyle = col; ctx.lineWidth = s.h; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(-s.w / 2, 0); ctx.lineTo(s.w / 2, 0); ctx.stroke(); ctx.restore(); break;
    }
    case 'poly': {
      ctx.beginPath();
      for (let i = 0; i < s.pts.length; i += 2) { const x = s.x + s.pts[i], y = s.y + s.pts[i + 1]; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.closePath(); ctx.fill();
      if (s.mask === 'outline') ctx.stroke();
      break;
    }
    default: break;
  }
}

// Preview only: a hard-edged halo. The real renderer does bloom.
function glow(ctx, x, y, d, em) {
  ctx.save(); ctx.globalAlpha = 0.18 * (em.k ?? 0.5); ctx.fillStyle = em.color;
  ctx.beginPath(); ctx.arc(x, y, d * 0.9, 0, 7); ctx.fill(); ctx.restore();
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function lighten(hex) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.min(255, v + 48);
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join('');
}
