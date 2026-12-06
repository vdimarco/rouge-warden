// Rootfall art, drawn in code: heroes, creeps, beasts, buildings, trees and item icons.
// One look for everything: flat shapes, a 2 px ink outline, a soft shadow and daylight colors.
import { HEROES, compose, PAL, OUTLINE } from "./pixels.js";
import { TEAMS } from "./data.js";

export const INK = "#2b1d14";
const TAU = Math.PI * 2;

function ol(ctx, w = 2) { ctx.lineWidth = w; ctx.strokeStyle = INK; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke(); }
function fillOl(ctx, color, w) { ctx.fillStyle = color; ctx.fill(); ol(ctx, w); }
function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
function ellipse(ctx, x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); }
let BAKING = false;
export function shadow(ctx, x, y, rx, ry = rx * 0.42) { if (BAKING) return; ctx.fillStyle = "rgba(40, 52, 30, 0.28)"; ellipse(ctx, x, y, rx, ry); ctx.fill(); }
// a lumpy leaf cluster: every bump is outlined first, then all are filled, so only the outer edge keeps an ink line
function leafCluster(ctx, cx, cy, r, base, hi, seed = 0) {
  const bumps = [[0, 0, r * 0.72]];
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + seed; const q = 0.62 + 0.14 * Math.sin(i * 2.3 + seed * 5); bumps.push([Math.cos(a) * r * q, Math.sin(a) * r * q * 0.82, r * (0.34 + 0.06 * Math.cos(i * 1.7 + seed))]); }
  ctx.lineWidth = 6; ctx.strokeStyle = INK;
  for (const [bx, by, br] of bumps) { circle(ctx, cx + bx, cy + by, br); ctx.stroke(); }
  ctx.fillStyle = base;
  for (const [bx, by, br] of bumps) { circle(ctx, cx + bx, cy + by, br); ctx.fill(); }
  ctx.fillStyle = hi;
  for (const [bx, by, br] of bumps.slice(1, 6)) { circle(ctx, cx + bx * 0.8 - br * 0.2, cy + by * 0.8 - br * 0.25, br * 0.55); ctx.fill(); }
}

// a hero, centered on its feet. The sprite is pixel art from pixels.js: each frame is built once, then drawn
// at a whole number of device pixels per sprite pixel, at a snapped position, with smoothing off, so every
// pixel stays square at any camera zoom. pose: { walk, lunge, flip, time, cast }
const HERO_UNIT = 2;            // world units per sprite pixel at scale 1
const SPRITES = new Map();
export const spriteCache = () => SPRITES; // for the art checks in qa/
function spriteCanvas(key, make) {
  let c = SPRITES.get(key); if (c) return c;
  const sp = make(); c = document.createElement("canvas"); c.width = sp.w; c.height = sp.h;
  const x = c.getContext("2d");
  sp.cells.forEach((col, i) => { if (col) { x.fillStyle = col; x.fillRect(i % sp.w, (i / sp.w) | 0, 1, 1); } });
  c.footX = sp.footX ?? sp.w / 2; SPRITES.set(key, c); return c;
}
function mirrored(key, src) {
  let c = SPRITES.get(key); if (c) return c;
  c = document.createElement("canvas"); c.width = src.width; c.height = src.height;
  const x = c.getContext("2d"); x.translate(src.width, 0); x.scale(-1, 1); x.drawImage(src, 0, 0);
  c.footX = src.width - src.footX; SPRITES.set(key, c); return c;
}
// a pixel ellipse for the shadow and the team ring under a unit
function ringSprite(color, rw, rh) {
  return spriteCanvas(`ring|${color}|${rw}|${rh}`, () => {
    const w = rw * 2 + 1, h = rh * 2 + 1, cells = new Array(w * h).fill(null);
    const inside = (x, y, a, b) => ((x - rw) / a) ** 2 + ((y - rh) / b) ** 2 <= 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!inside(x, y, rw + 0.5, rh + 0.5)) continue;
      cells[y * w + x] = inside(x, y, rw - 0.6, rh - 0.6) ? "rgba(24, 20, 37, 0.28)" : color;
    }
    return { w, h, cells };
  });
}
// draw a 1x sprite canvas with its foot point at world (x, y), k world units per sprite pixel, snapped to device pixels
export function blitPixels(ctx, img, x, y, k, footY = img.height) {
  const T = ctx.getTransform();
  const n = Math.max(1, Math.round(T.a * k));          // device pixels per sprite pixel
  const dx = Math.round(T.a * x + T.c * y + T.e - img.footX * n), dy = Math.round(T.b * x + T.d * y + T.f - footY * n);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, dx, dy, img.width * n, img.height * n);
  ctx.restore();
}
export function heroFrame(id, pose = {}) {
  const t = pose.time || 0, lunge = pose.lunge || 0;
  if (lunge > 3 || pose.cast) return ["attack", 1];
  if (lunge < -2) return ["attack", 0];
  if (pose.walk) return ["walk", Math.floor(t * 8) % 4];
  return ["idle", Math.floor(t * 1.6) % 2];
}
export function drawHero(ctx, id, team, x, y, s, pose = {}) {
  const def = HEROES[id]; if (!def) return;
  const t = TEAMS[team] || TEAMS[0], k = HERO_UNIT * s;
  const [fr, f] = heroFrame(id, pose);
  let img = spriteCanvas(`hero|${id}|${fr}|${f}`, () => compose(def, fr, f));
  if (pose.flip) img = mirrored(`hero|${id}|${fr}|${f}|flip`, img);
  const ring = ringSprite(t.color, 12, 5);
  blitPixels(ctx, ring, x, y, k, ring.height / 2);
  blitPixels(ctx, img, x, y + k, k);
}

function vecCreep(ctx, team, sub, x, y, s, pose = {}) {
  ctx.save(); ctx.translate(x, y); shadow(ctx, 0, 0, 14 * s);
  ctx.translate((pose.lunge || 0) * s, -(pose.bob || 0) * s); ctx.scale(pose.flip ? -s : s, s);
  const ranged = sub === "ranged";
  if (team === 0) {
    // acorn folk
    ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-4, -6); ctx.moveTo(5, 0); ctx.lineTo(4, -6); ol(ctx, 3);
    ctx.beginPath(); ctx.ellipse(0, -16, 11, 13, 0, 0, TAU); fillOl(ctx, ranged ? "#e89a4a" : "#d9762e", 2);
    ctx.beginPath(); ctx.ellipse(0, -27, 13, 7, 0, Math.PI, TAU); ctx.closePath(); fillOl(ctx, "#7a4a24", 2);
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(1, -38); ol(ctx, 2);
    ctx.fillStyle = INK; circle(ctx, 4, -18, 1.4); ctx.fill();
    if (ranged) { ctx.beginPath(); ctx.moveTo(10, -18); ctx.lineTo(16, -26); ol(ctx, 2); circle(ctx, 16, -27, 3); fillOl(ctx, "#8a5a2a", 1); }
    else { ctx.beginPath(); ctx.moveTo(9, -14); ctx.lineTo(18, -22); ol(ctx, 3); ctx.strokeStyle = "#c9b28a"; ctx.lineWidth = 1.5; ctx.stroke(); }
  } else {
    // pinecone folk
    ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-4, -6); ctx.moveTo(5, 0); ctx.lineTo(4, -6); ol(ctx, 3);
    ctx.beginPath(); ctx.moveTo(0, -36); ctx.quadraticCurveTo(14, -22, 9, -6); ctx.quadraticCurveTo(0, -2, -9, -6); ctx.quadraticCurveTo(-14, -22, 0, -36); fillOl(ctx, ranged ? "#4fb3b8" : "#2f8f9e", 2);
    ctx.strokeStyle = "#1d5f6e"; ctx.lineWidth = 1.2;
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(-8, -10 - k * 8); ctx.lineTo(0, -6 - k * 8); ctx.lineTo(8, -10 - k * 8); ctx.stroke(); }
    ctx.fillStyle = INK; circle(ctx, 4, -20, 1.4); ctx.fill();
    if (ranged) { ctx.beginPath(); ctx.moveTo(9, -18); ctx.lineTo(15, -24); ol(ctx, 2); circle(ctx, 16, -26, 3); fillOl(ctx, "#dff6f6", 1); }
    else { ctx.beginPath(); ctx.moveTo(9, -14); ctx.lineTo(18, -22); ol(ctx, 3); ctx.strokeStyle = "#c9e6ea"; ctx.lineWidth = 1.5; ctx.stroke(); }
  }
  ctx.restore();
}

function vecBeast(ctx, sub, x, y, s, pose = {}) {
  ctx.save(); ctx.translate(x, y);
  const big = sub === "stag" ? 2 : sub === "troll" ? 1.4 : 1;
  shadow(ctx, 0, 0, 20 * s * big);
  ctx.translate((pose.lunge || 0) * s, -(pose.bob || 0) * s); ctx.scale(pose.flip ? -s : s, s);
  const time = pose.time || 0;
  if (sub === "moth") {
    const f = Math.sin(time * 14) * 0.35;
    ctx.translate(0, -26 - Math.sin(time * 3) * 3);
    for (const sd of [-1, 1]) { ctx.save(); ctx.scale(sd, 1); ctx.rotate(f); ctx.beginPath(); ctx.ellipse(10, -4, 12, 8, -0.4, 0, TAU); fillOl(ctx, "#fff0a8", 1.5); ctx.restore(); }
    ctx.beginPath(); ctx.ellipse(0, 0, 4, 9, 0, 0, TAU); fillOl(ctx, "#a88a4a", 1.5);
    
  } else if (sub === "boar") {
    ctx.beginPath(); ctx.ellipse(0, -14, 20, 12, 0, 0, TAU); fillOl(ctx, "#7a5236", 2);
    for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(-12 + k * 5, -24); ctx.lineTo(-10 + k * 5, -32); ctx.lineTo(-8 + k * 5, -24); fillOl(ctx, "#5e8a3a", 1.2); }
    ctx.beginPath(); ctx.ellipse(18, -12, 8, 7, 0, 0, TAU); fillOl(ctx, "#8a6044", 2);
    ctx.beginPath(); ctx.moveTo(24, -9); ctx.quadraticCurveTo(29, -12, 27, -17); ol(ctx, 3); ctx.strokeStyle = "#f6edd8"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = INK; circle(ctx, 20, -15, 1.4); ctx.fill();
    for (const lx of [-12, -4, 6, 12]) { ctx.beginPath(); ctx.moveTo(lx, -4); ctx.lineTo(lx, 0); ol(ctx, 3); }
  } else if (sub === "troll") {
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.quadraticCurveTo(-26, -40, 0, -50); ctx.quadraticCurveTo(26, -40, 18, 0); ctx.closePath(); fillOl(ctx, "#6d5a44", 2);
    ctx.strokeStyle = "#4f3f30"; ctx.lineWidth = 1.5; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(-12 + k * 7, -6); ctx.quadraticCurveTo(-10 + k * 7, -24, -12 + k * 7, -40); ctx.stroke(); }
    ctx.beginPath(); ctx.ellipse(0, -48, 16, 7, 0, Math.PI, TAU); fillOl(ctx, "#6f9a48", 2);
    ctx.fillStyle = "#ffe27a"; circle(ctx, -5, -36, 2.2); ctx.fill(); circle(ctx, 5, -36, 2.2); ctx.fill();
    circle(ctx, 24, -22, 8); fillOl(ctx, "#6d5a44", 2); circle(ctx, -24, -22, 8); fillOl(ctx, "#6d5a44", 2);
  } else if (sub === "stag") {
    // a big old deer with mossy antlers
    for (const lx of [-16, -8, 10, 18]) { ctx.beginPath(); ctx.moveTo(lx, -20); ctx.lineTo(lx + 1, 0); ol(ctx, 4); ctx.strokeStyle = "#cdb48a"; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.beginPath(); ctx.ellipse(0, -28, 26, 13, 0, 0, TAU); fillOl(ctx, "#e6d2a8", 2);
    ctx.beginPath(); ctx.moveTo(18, -34); ctx.lineTo(26, -54); ctx.lineTo(34, -50); ctx.lineTo(28, -30); ctx.closePath(); fillOl(ctx, "#e6d2a8", 2);
    ctx.beginPath(); ctx.ellipse(34, -56, 9, 6, 0.3, 0, TAU); fillOl(ctx, "#efe0bc", 2);
    ctx.fillStyle = INK; circle(ctx, 36, -58, 1.6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(30, -62); ctx.lineTo(24, -78); ctx.lineTo(16, -84); ctx.moveTo(24, -78); ctx.lineTo(28, -88); ctx.moveTo(36, -62); ctx.lineTo(42, -78); ctx.lineTo(50, -82); ctx.moveTo(42, -78); ctx.lineTo(40, -90); ol(ctx, 4); ctx.strokeStyle = "#f4ead0"; ctx.lineWidth = 2; ctx.stroke();
    for (const [mx, my] of [[24, -78], [42, -78], [16, -84], [50, -82]]) { circle(ctx, mx, my, 3.5); fillOl(ctx, "#8cbf5a", 1.2); }
    ctx.fillStyle = "rgba(140, 191, 90, 0.8)"; ctx.beginPath(); ctx.ellipse(-4, -40, 14, 4, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function vecTower(ctx, team, x, y, s, o = {}) {
  const t = TEAMS[team];
  ctx.save(); ctx.translate(x, y); shadow(ctx, 0, 0, 40 * s); ctx.scale(s, s);
  if (!o.alive) {
    ctx.beginPath(); ctx.rect(-30, -14, 60, 14); fillOl(ctx, "#8f8676", 2);
    ctx.beginPath(); ctx.moveTo(-20, -14); ctx.lineTo(-18, -34); ctx.lineTo(-6, -40); ctx.lineTo(2, -28); ctx.lineTo(14, -36); ctx.lineTo(20, -14); ctx.closePath(); fillOl(ctx, "#a39a8c", 2);
    for (const [bx, by, r] of [[-38, -4, 6], [34, -2, 5], [26, 6, 4]]) { ctx.beginPath(); ctx.ellipse(bx, by, r * 1.4, r, 0.3, 0, TAU); fillOl(ctx, "#b8ae9c", 1.5); }
    ctx.restore(); return;
  }
  const stone = o.tier === 3 ? "#d2c8b4" : "#bdb3a0";
  // square plinth
  ctx.beginPath(); ctx.moveTo(-32, -2); ctx.lineTo(-30, -18); ctx.lineTo(30, -18); ctx.lineTo(32, -2); ctx.quadraticCurveTo(0, 6, -32, -2); fillOl(ctx, "#8f8676", 2.2);
  ctx.beginPath(); ctx.moveTo(-30, -18); ctx.lineTo(30, -18); ctx.lineWidth = 3; ctx.strokeStyle = "#a59c8a"; ctx.stroke();
  // tapered pillar of stacked blocks
  ctx.beginPath(); ctx.moveTo(-21, -18); ctx.lineTo(-15, -104); ctx.lineTo(15, -104); ctx.lineTo(21, -18); ctx.closePath(); fillOl(ctx, stone, 2.4);
  ctx.save(); ctx.beginPath(); ctx.moveTo(-21, -18); ctx.lineTo(-15, -104); ctx.lineTo(15, -104); ctx.lineTo(21, -18); ctx.closePath(); ctx.clip();
  ctx.fillStyle = "rgba(60, 50, 40, 0.16)"; ctx.fillRect(4, -110, 20, 96);
  ctx.beginPath();
  for (let r = 0; r < 6; r++) { const yy = -18 - (r + 1) * 14.3; ctx.moveTo(-24, yy); ctx.lineTo(24, yy); const off = r % 2 ? -6 : 5; ctx.moveTo(off, yy); ctx.lineTo(off, yy + 14.3); }
  ctx.lineWidth = 1.6; ctx.strokeStyle = "#7d7464"; ctx.stroke(); ctx.restore();
  // carved glyph in team color
  ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(0, -80); ctx.moveTo(-7, -70); ctx.lineTo(0, -62); ctx.lineTo(7, -70); ctx.moveTo(-7, -52); ctx.lineTo(0, -44); ctx.lineTo(7, -52);
  ctx.lineWidth = 3; ctx.strokeStyle = t.dark; ctx.stroke();
  // cap and orb
  ctx.beginPath(); ctx.rect(-18, -112, 36, 8); fillOl(ctx, "#a59c8a", 2);
  ctx.beginPath(); ctx.ellipse(0, -114, 9, 3.5, 0, 0, TAU); fillOl(ctx, "#8a5a2a", 1.5);
  circle(ctx, 0, -124, 10); fillOl(ctx, t.color, 2);
  circle(ctx, -3, -127, 3); ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.fill();
  ctx.restore();
}

function vecHeart(ctx, team, x, y, s, o = {}) {
  const t = TEAMS[team];
  ctx.save(); ctx.translate(x, y); shadow(ctx, 0, 0, 110 * s, 40 * s); ctx.scale(s, s);
  // flagstone ring
  ctx.beginPath(); ctx.ellipse(0, 0, 118, 44, 0, 0, TAU); fillOl(ctx, "#d8c9a4", 2.5);
  ctx.beginPath();
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + 0.1; ctx.moveTo(Math.cos(a) * 80, Math.sin(a) * 30); ctx.lineTo(Math.cos(a) * 116, Math.sin(a) * 43); }
  ctx.ellipse(0, 0, 98, 36, 0, 0, TAU); ctx.lineWidth = 1.4; ctx.strokeStyle = "#a8956c"; ctx.stroke();
  if (!o.alive) {
    ctx.beginPath(); ctx.moveTo(-46, 0); ctx.lineTo(-40, -40); ctx.lineTo(-22, -30); ctx.lineTo(-8, -52); ctx.lineTo(6, -34); ctx.lineTo(24, -46); ctx.lineTo(42, 0); ctx.closePath(); fillOl(ctx, "#5a3d22", 3);
    ctx.beginPath(); ctx.ellipse(0, -18, 14, 10, 0, 0, TAU); ctx.fillStyle = "#2e2016"; ctx.fill();
    ctx.restore(); return;
  }
  const leaf = team === 0 ? ["#e8742c", "#f5a640", "#c9531e", "#ffcf6a"] : ["#2f9fae", "#5cc2b8", "#1f7a8c", "#a8e6d8"];
  // back canopy
  leafCluster(ctx, -92, -196, 62, leaf[2], leaf[0], 0.4);
  leafCluster(ctx, 92, -196, 62, leaf[2], leaf[0], 1.3);
  leafCluster(ctx, 0, -250, 74, leaf[0], leaf[1], 2.1);
  // spreading roots
  for (const sd of [-1, 1]) for (const [ex, ey] of [[104, 8], [78, 26], [36, 36]]) {
    ctx.beginPath(); ctx.moveTo(sd * 30, -46); ctx.quadraticCurveTo(sd * (ex * 0.55), ey - 22, sd * ex, ey); ctx.quadraticCurveTo(sd * (ex * 0.6), ey - 4, sd * 14, -4); ctx.closePath(); fillOl(ctx, "#6b4a2b", 2.5);
  }
  // a broad flared trunk
  ctx.beginPath(); ctx.moveTo(-66, 2); ctx.quadraticCurveTo(-40, -26, -42, -86); ctx.quadraticCurveTo(-44, -136, -36, -166); ctx.lineTo(36, -166); ctx.quadraticCurveTo(44, -136, 42, -86); ctx.quadraticCurveTo(40, -26, 66, 2); ctx.quadraticCurveTo(0, 14, -66, 2); fillOl(ctx, "#7a5634", 3);
  ctx.beginPath(); ctx.moveTo(-30, -8); ctx.quadraticCurveTo(-24, -60, -32, -150); ctx.moveTo(28, -4); ctx.quadraticCurveTo(34, -70, 26, -150); ctx.moveTo(-6, -120); ctx.quadraticCurveTo(-2, -140, -8, -160); ctx.lineWidth = 2; ctx.strokeStyle = "#5a3d22"; ctx.stroke();
  ctx.fillStyle = "rgba(40, 24, 10, 0.18)"; ctx.beginPath(); ctx.moveTo(14, -166); ctx.lineTo(36, -166); ctx.quadraticCurveTo(44, -136, 42, -86); ctx.quadraticCurveTo(40, -26, 66, 2); ctx.lineTo(26, 6); ctx.closePath(); ctx.fill();
  // bare branches reaching into the canopy
  ctx.beginPath(); ctx.moveTo(-26, -158); ctx.quadraticCurveTo(-60, -186, -112, -186); ctx.moveTo(-70, -180); ctx.lineTo(-84, -214); ctx.moveTo(26, -158); ctx.quadraticCurveTo(60, -186, 112, -186); ctx.moveTo(70, -180); ctx.lineTo(86, -214); ctx.moveTo(-8, -164); ctx.lineTo(-16, -226); ctx.moveTo(10, -164); ctx.lineTo(24, -222);
  ctx.lineWidth = 13; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 8; ctx.strokeStyle = "#6b4a2b"; ctx.stroke();
  // front canopy, clear of the trunk top so the branches show
  leafCluster(ctx, -128, -204, 40, leaf[0], leaf[3], 3.0);
  leafCluster(ctx, 128, -204, 40, leaf[0], leaf[3], 0.9);
  leafCluster(ctx, -56, -268, 46, leaf[1], leaf[3], 1.7);
  leafCluster(ctx, 60, -266, 46, leaf[1], leaf[3], 2.6);
  // a heart-shaped hollow with glowing rings
  const heart = (sc) => { const k = 26 * sc, cy = -74; ctx.beginPath(); ctx.moveTo(0, cy + k); ctx.bezierCurveTo(-1.5 * k, cy, -1.1 * k, cy - 1.2 * k, 0, cy - 0.5 * k); ctx.bezierCurveTo(1.1 * k, cy - 1.2 * k, 1.5 * k, cy, 0, cy + k); };
  heart(1); fillOl(ctx, "#3e2614", 3);
  heart(0.78); ctx.fillStyle = t.color; ctx.fill();
  heart(0.55); ctx.fillStyle = t.light; ctx.fill();
  ctx.restore();
}

function vecFountain(ctx, team, x, y, s, time = 0) {
  const t = TEAMS[team];
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath(); ctx.ellipse(0, 0, 90, 40, 0, 0, TAU); fillOl(ctx, "#cfc3a8", 3);
  ctx.beginPath(); ctx.ellipse(0, 0, 76, 32, 0, 0, TAU); ctx.fillStyle = t.light; ctx.fill();
  ctx.beginPath(); ctx.rect(-8, -50, 16, 50); fillOl(ctx, "#d8ccb4", 2);
  circle(ctx, 0, -56, 12); fillOl(ctx, t.color, 2);
  ctx.restore();
}

function vecWard(ctx, team, x, y, s, time = 0) {
  const t = TEAMS[team];
  ctx.save(); ctx.translate(x, y); shadow(ctx, 0, 0, 10 * s); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-3, -12, 0, -22); ol(ctx, 4); ctx.strokeStyle = "#6a9a3a"; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-6, -12, 6, 3, -0.5, 0, TAU); fillOl(ctx, "#8cbf5a", 1.2);
  circle(ctx, 0, -27, 7); fillOl(ctx, "#f6f0dc", 1.5);
  ctx.fillStyle = t.color; circle(ctx, Math.sin(time * 1.5) * 2, -27, 3.4); ctx.fill();
  ctx.restore();
}

// tree sprites: four kinds on each side, drawn once and reused
export function makeTreeSprite(side, v, px) {
  const c = document.createElement("canvas"); c.width = px; c.height = px * 1.3;
  const ctx = c.getContext("2d"); const k = px / 140;
  ctx.translate(px / 2, px * 1.3 - 18 * k); ctx.scale(k, k);
  shadow(ctx, 6, 0, 46, 18);
  if (side === 0) {
    // autumn maples and oaks
    // Endesga 32 colors, so the pixel bake keeps them exactly
    const sets = [["#f77622", "#feae34", "#be4a2f"], ["#d77643", "#feae34", "#be4a2f"], ["#feae34", "#fee761", "#f77622"], ["#be4a2f", "#f77622", "#a22633"]][v];
    ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(-5, -50); ctx.lineTo(5, -50); ctx.lineTo(7, 0); ctx.closePath(); fillOl(ctx, "#6b4a2b", 2);
    const blobs = [[-26, -70, 30, 0], [24, -72, 30, 2], [0, -96, 34, 1], [-12, -60, 26, 1], [14, -58, 24, 0]];
    for (const [x, y, r, i] of blobs) { circle(ctx, x, y, r); fillOl(ctx, sets[i], 2.5); }
    if (!BAKING) { ctx.fillStyle = "rgba(255, 240, 200, 0.35)"; circle(ctx, -6, -104, 12); ctx.fill(); circle(ctx, -30, -78, 8); ctx.fill(); }
  } else {
    if (v % 2 === 0) {
      // blue-green pines
      const g = ["#265c42", "#3e8948", "#193c3e"][v === 0 ? 0 : 2];
      ctx.beginPath(); ctx.rect(-5, -24, 10, 24); fillOl(ctx, "#5a4030", 2);
      for (let i = 0; i < 4; i++) { const w = 46 - i * 10, y = -18 - i * 26; ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(0, y - 46); ctx.lineTo(w, y); ctx.quadraticCurveTo(0, y + 10, -w, y); fillOl(ctx, i % 2 ? "#3e8948" : g, 2.5); }
      if (!BAKING) { ctx.fillStyle = "rgba(220, 255, 250, 0.35)"; ctx.beginPath(); ctx.moveTo(-6, -110); ctx.lineTo(0, -126); ctx.lineTo(4, -112); ctx.fill(); }
    } else {
      // teal birches
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-4, -60); ctx.lineTo(4, -60); ctx.lineTo(6, 0); ctx.closePath(); fillOl(ctx, "#f2efe6", 2);
      ctx.strokeStyle = INK; ctx.lineWidth = 2; for (const y of [-12, -30, -46]) { ctx.beginPath(); ctx.moveTo(-5, y); ctx.lineTo(0, y - 2); ctx.stroke(); }
      const sets = v === 1 ? ["#0099db", "#124e89", "#2ce8f5"] : ["#3e8948", "#265c42", "#2ce8f5"];
      for (const [x, y, r, i] of [[-22, -76, 26, 1], [22, -78, 26, 0], [0, -100, 30, 2], [0, -70, 24, 0]]) { circle(ctx, x, y, r); fillOl(ctx, sets[i], 2.5); }
    }
  }
  return c;
}

// item icons, drawn into a square of size px
function vecItemIcon(ctx, id, px) {
  ctx.save(); ctx.clearRect(0, 0, px, px); ctx.scale(px / 48, px / 48);
  ctx.fillStyle = "#f4e7c6"; ctx.beginPath(); ctx.roundRect(1, 1, 46, 46, 8); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
  ctx.translate(24, 26);
  switch (id) {
    case "flask": ctx.beginPath(); ctx.moveTo(-5, -14); ctx.lineTo(5, -14); ctx.lineTo(5, -6); ctx.quadraticCurveTo(14, 0, 10, 10); ctx.quadraticCurveTo(0, 16, -10, 10); ctx.quadraticCurveTo(-14, 0, -5, -6); ctx.closePath(); fillOl(ctx, "#e86a5a", 2); ctx.fillStyle = "#ffd0c8"; circle(ctx, -4, 2, 3); ctx.fill(); break;
    case "bluemoss": for (const [x, y, r] of [[-6, 4, 8], [6, 2, 9], [0, -6, 8]]) { circle(ctx, x, y, r); fillOl(ctx, "#5a9ad8", 2); } break;
    case "ward": vecWard(ctx, 0, 0, 14, 1.1); break;
    case "boots": case "storm": ctx.beginPath(); ctx.moveTo(-8, -14); ctx.lineTo(2, -14); ctx.lineTo(2, 2); ctx.lineTo(14, 6); ctx.lineTo(14, 12); ctx.lineTo(-8, 12); ctx.closePath(); fillOl(ctx, id === "storm" ? "#5a8ac8" : "#8a5a34", 2); if (id === "storm") { ctx.beginPath(); ctx.moveTo(8, -16); ctx.lineTo(4, -6); ctx.lineTo(10, -6); ctx.lineTo(6, 2); ctx.lineWidth = 2; ctx.strokeStyle = "#ffe27a"; ctx.stroke(); } break;
    case "ring": circle(ctx, 0, 2, 12); ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 4; ctx.strokeStyle = "#a8763a"; ctx.stroke(); circle(ctx, 0, -10, 5); fillOl(ctx, "#7ab84a", 2); break;
    case "knife": ctx.beginPath(); ctx.moveTo(-12, 12); ctx.lineTo(8, -12); ctx.lineTo(12, -14); ctx.lineTo(10, -8); ctx.lineTo(-8, 14); ctx.closePath(); fillOl(ctx, "#ffb347", 2); ctx.beginPath(); ctx.moveTo(-12, 6); ctx.lineTo(-4, 14); ol(ctx, 4); break;
    case "feather": ctx.beginPath(); ctx.moveTo(-12, 14); ctx.quadraticCurveTo(-8, -10, 12, -14); ctx.quadraticCurveTo(6, 6, -12, 14); fillOl(ctx, "#c8a25a", 2); ctx.beginPath(); ctx.moveTo(-12, 14); ctx.lineTo(8, -10); ol(ctx, 1.5); break;
    case "lantern": ctx.beginPath(); ctx.rect(-8, -10, 16, 20); fillOl(ctx, "#fff0b0", 2); ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, -16); ol(ctx, 2); ctx.fillStyle = "#ff9a3a"; circle(ctx, 0, 1, 4); ctx.fill(); break;
    case "heart": ctx.beginPath(); ctx.moveTo(0, 14); ctx.bezierCurveTo(-18, 2, -12, -16, 0, -6); ctx.bezierCurveTo(12, -16, 18, 2, 0, 14); fillOl(ctx, "#d94a4a", 2); break;
    case "thorn": ctx.beginPath(); ctx.moveTo(-12, -12); ctx.lineTo(12, -12); ctx.lineTo(10, 6); ctx.lineTo(0, 14); ctx.lineTo(-10, 6); ctx.closePath(); fillOl(ctx, "#7a9a3a", 2); for (const [x, y] of [[-12, -12], [12, -12], [0, 14], [-10, 6], [10, 6]]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x * 1.3, y * 1.3); ol(ctx, 2); } break;
    case "kiln": ctx.beginPath(); ctx.moveTo(-10, 14); ctx.lineTo(6, -8); ol(ctx, 4); ctx.strokeStyle = "#7a4f2a"; ctx.lineWidth = 2; ctx.stroke(); circle(ctx, 8, -10, 7); fillOl(ctx, "#ff7a2a", 2); break;
    case "axe": ctx.beginPath(); ctx.moveTo(-10, 14); ctx.lineTo(6, -10); ol(ctx, 4); ctx.beginPath(); ctx.moveTo(2, -16); ctx.quadraticCurveTo(16, -12, 12, 4); ctx.lineTo(4, -6); ctx.closePath(); fillOl(ctx, "#ffd36a", 2); break;
    case "mossguard": ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(12, -8); ctx.lineTo(10, 6); ctx.lineTo(0, 14); ctx.lineTo(-10, 6); ctx.lineTo(-12, -8); ctx.closePath(); fillOl(ctx, "#5e9f74", 2); ctx.fillStyle = "#d8f0a0"; circle(ctx, 0, 0, 4); ctx.fill(); break;
  }
  ctx.restore();
}

// ability icons: one glyph per ability, on its hero's color
function vecAbilityIcon(ctx, hero, slot, px) {
  const ab = hero.abilities[slot];
  ctx.save(); ctx.clearRect(0, 0, px, px); ctx.scale(px / 48, px / 48);
  const bg = ctx.createLinearGradient(0, 0, 0, 48); bg.addColorStop(0, hero.accent); bg.addColorStop(1, hero.color);
  ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(1, 1, 46, 46, 9); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
  ctx.translate(24, 24); ctx.fillStyle = "#fffaf0"; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  const k = ab.kind;
  if (k === "line") { ctx.beginPath(); ctx.moveTo(-14, 10); ctx.lineTo(12, -10); ctx.lineTo(6, -12); ctx.moveTo(12, -10); ctx.lineTo(10, -4); ctx.lineWidth = 4; ctx.stroke(); ctx.strokeStyle = "#fffaf0"; ctx.lineWidth = 2; ctx.stroke(); }
  else if (k === "cone") { ctx.beginPath(); ctx.moveTo(-12, 8); ctx.arc(-12, 8, 26, -1.2, -0.1); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else if (k === "nova") { for (const r of [6, 12, 17]) { circle(ctx, 0, 0, r); ctx.lineWidth = 3; ctx.strokeStyle = r === 17 ? INK : "#fffaf0"; ctx.stroke(); } }
  else if (k === "circle" || k === "field") { circle(ctx, 0, 4, 14); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(0, -2); ctx.lineWidth = 3; ctx.stroke(); }
  else if (k === "buff") { ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(13, -8); ctx.lineTo(11, 7); ctx.lineTo(0, 15); ctx.lineTo(-11, 7); ctx.lineTo(-13, -8); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else if (k === "dash" || k === "blink" || k === "leap") { for (const dx of [-10, 0, 10]) { ctx.beginPath(); ctx.moveTo(dx - 5, -9); ctx.lineTo(dx + 4, 0); ctx.lineTo(dx - 5, 9); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = "#fffaf0"; ctx.stroke(); } }
  else if (k === "unit" || k === "mark") { circle(ctx, 0, 0, 13); ctx.fill(); ctx.stroke(); circle(ctx, 0, 0, 5); ctx.fillStyle = hero.color; ctx.fill(); ctx.stroke(); }
  else if (k === "ally") { ctx.beginPath(); ctx.rect(-4, -14, 8, 28); ctx.rect(-14, -4, 28, 8); ctx.fill(); ctx.stroke(); }
  ctx.restore();
}

// ------------------------------------------------------------------ pixel art for everything else
// The props, creeps and beasts are drawn as vector art above, then baked to pixels the way pixel-art-studio's
// image-to-pixel step works: render at one pixel per 2 world units, cut the edge hard (no soft alpha), snap each
// color to the nearest Endesga 32 color, and add a one-pixel outline. Each bake is cached.
const PAL_RGB = Object.values(PAL).map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
const NEAR = new Map();
// colors match in Oklab (Ottosson 2020), so a pale teal leaf stays teal instead of falling to grey
function oklab(r, g, b) {
  const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const R = f(r), G = f(g), B = f(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const PAL_LAB = PAL_RGB.map(([r, g, b]) => oklab(r, g, b));
export function nearest(r, g, b) {
  const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
  let i = NEAR.get(key);
  if (i === undefined) {
    const [L, A, B] = oklab(r, g, b); let best = 1e9; i = 0;
    // chroma counts double: the palette has few greys, and a muddy match reads worse than a slightly wrong lightness
    for (let j = 0; j < PAL_LAB.length; j++) { const p = PAL_LAB[j], dL = L - p[0], dA = A - p[1], dB = B - p[2]; const d = dL * dL + 2 * (dA * dA + dB * dB); if (d < best) { best = d; i = j; } }
    NEAR.set(key, i);
  }
  return i;
}
const PAL_HEX = Object.values(PAL);
// a lighter and a darker step for each palette color, close in hue, for the light pass below
function step(j, dir) {
  const [L, A, B] = PAL_LAB[j]; let best = 1e9, k = j;
  for (let i = 0; i < PAL_LAB.length; i++) {
    const p = PAL_LAB[i], dL = (p[0] - L) * dir; if (dL < 0.04) continue;
    const d = 6 * ((p[1] - A) ** 2 + (p[2] - B) ** 2) + (dL - 0.12) ** 2; if (d < best) { best = d; k = i; }
  }
  return best < 0.02 ? k : j;
}
const LIGHT = PAL_LAB.map((_, j) => step(j, 1)), SHADE = PAL_LAB.map((_, j) => step(j, -1));
function dark([r, g, b]) { return 0.3 * r + 0.59 * g + 0.11 * b < 64; }
// box: wU by hU world units; the foot point (fx, fy) in that box is where the sprite stands
function cellsFrom(x, w, h, shade = true) {
  const d = x.getImageData(0, 0, w, h).data, idx = new Int16Array(w * h).fill(-1), cells = new Array(w * h).fill(null), isDark = new Array(w * h).fill(false);
  for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] >= 150) idx[i] = nearest(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
  // each flat colour region is lit on its own: walk from a cell toward the light (up-left) and away from it
  // (down-right) while the colour holds; a short walk toward the light gives a light rim, a short walk away
  // gives a 2-cell form shadow. Regions too thin for both keep their flat colour.
  const lit = Int16Array.from(idx);
  const run = (xx, y, dx, dy, j) => { let n = 0; while (n < 4) { xx += dx; y += dy; if (xx < 0 || y < 0 || xx >= w || y >= h || idx[y * w + xx] !== j) break; n++; } return n; };
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const i = y * w + xx, j = idx[i]; if (j < 0 || dark(PAL_RGB[j])) continue;
    const up = Math.min(run(xx, y, -1, -1, j), Math.max(run(xx, y, -1, 0, j), run(xx, y, 0, -1, j)));
    const dn = Math.min(run(xx, y, 1, 1, j), Math.max(run(xx, y, 1, 0, j), run(xx, y, 0, 1, j)));
    if (!shade || up + dn < 3) continue;
    if (dn <= 1) lit[i] = SHADE[j]; else if (up === 0) lit[i] = LIGHT[j];
  }
  // no orphans (pixel-art-studio's rule): a lone pixel with no same-colour neighbour takes its neighbours' colour
  for (let pass = 0; pass < 2; pass++) for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const i = y * w + xx, j = lit[i]; if (j < 0) continue;
    const nb = [xx > 0 ? lit[i - 1] : -1, xx < w - 1 ? lit[i + 1] : -1, y > 0 ? lit[i - w] : -1, y < h - 1 ? lit[i + w] : -1];
    if (nb.includes(j)) continue;
    const count = new Map(); for (const n of nb) if (n >= 0) count.set(n, (count.get(n) || 0) + 1);
    let best = -1, bc = 0; for (const [n, c] of count) if (c > bc) { best = n; bc = c; }
    if (best >= 0 && bc >= 2) lit[i] = best;
  }
  for (let i = 0; i < w * h; i++) if (lit[i] >= 0) { cells[i] = PAL_HEX[lit[i]]; isDark[i] = dark(PAL_RGB[lit[i]]); }
  // the outline: an empty cell next to a filled cell that is not already dark ink
  const out = cells.slice();
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const i = y * w + xx; if (cells[i]) continue;
    const nb = [xx > 0 && i - 1, xx < w - 1 && i + 1, y > 0 && i - w, y < h - 1 && i + w];
    if (nb.some((n) => n !== false && cells[n] && !isDark[n])) out[i] = OUTLINE;
  }
  return { w, h, cells: out };
}
export function bake(key, wU, hU, fx, fy, draw) {
  return spriteCanvas(key, () => {
    const w = Math.ceil(wU / 2), h = Math.ceil(hU / 2);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d"); x.scale(0.5, 0.5);
    BAKING = true; try { draw(x, fx, fy); } finally { BAKING = false; }
    const r = cellsFrom(x, w, h); r.footX = fx / 2; return r;
  });
}
// icons: the 48-unit vector icon baked to a g by g grid (no extra light pass: icons are flat badges), drawn at a
// whole multiple of g so every icon pixel is the same size
function iconSprite(key, g, draw) {
  return spriteCanvas(key, () => {
    const c = document.createElement("canvas"); c.width = g; c.height = g;
    const x = c.getContext("2d"); x.scale(g / 48, g / 48);
    BAKING = true; try { draw(x); } finally { BAKING = false; }
    return cellsFrom(x, g, g, false);
  });
}
function blitIcon(ctx, img, px) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, px, px); ctx.imageSmoothingEnabled = false; ctx.drawImage(img, 0, 0, px, px); ctx.restore(); }
const iconGrid = (px) => (px % 4 === 0 && px / 4 <= 28 ? px / 4 : 24);
export function drawItemIcon(ctx, id, px) { const g = iconGrid(px); blitIcon(ctx, iconSprite(`item|${id}|${g}`, g, (x) => vecItemIcon(x, id, 48)), px); }
export function drawAbilityIcon(ctx, hero, slot, px) { const g = iconGrid(px); blitIcon(ctx, iconSprite(`ab|${hero.id}|${slot}|${g}`, g, (x) => vecAbilityIcon(x, hero, slot, 48)), px); }
function blitBaked(ctx, img, x, y, fyU, flip, key) {
  const im = flip ? mirrored(key + "|flip", img) : img;
  blitPixels(ctx, im, x, y, 2, fyU / 2);
}
function pixelShadow(ctx, x, y, rw) { const r = ringSprite("rgba(24, 20, 37, 0.28)", rw, Math.max(2, Math.round(rw * 0.4))); blitPixels(ctx, r, x, y, 2, r.height / 2); }
// soft light stays smooth: it is light on the pixels, not a pixel shape
let FX = null; // { light, top }: pixel layers from the renderer, each with a context x and mark(x, y, r)
export function setFxLayers(o) { FX = o; }
export function glow(ctx, x, y, r, color, alpha) {
  if (FX) { FX.light.mark(x, y, r); ctx = FX.light.x; }
  ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
}
const step2 = (v) => Math.round((v || 0) / 2) * 2;

export function drawCreep(ctx, team, sub, x, y, s, pose = {}) {
  const ph = pose.walk ? Math.floor((pose.time || 0) * 8) % 4 : 0, bob = [0, 2, 4, 2][ph], lunge = Math.max(-6, Math.min(10, step2(pose.lunge)));
  const key = `creep|${team}|${sub}|${bob}|${lunge}|${s}`;
  const img = bake(key, 80, 70, 40, 62, (c, fx, fy) => vecCreep(c, team, sub, fx, fy, s, { bob, lunge, time: 0 }));
  pixelShadow(ctx, x, y, 7);
  blitBaked(ctx, img, x, y, 62, pose.flip, key);
}
export function drawBeast(ctx, sub, x, y, s, pose = {}) {
  const t = pose.time || 0, ph = sub === "moth" ? Math.floor(t * 8) % 4 : pose.walk ? Math.floor(t * 8) % 4 : 0;
  const bob = sub === "moth" ? 0 : [0, 2, 4, 2][ph], lunge = Math.max(-6, Math.min(10, step2(pose.lunge)));
  const key = `beast|${sub}|${ph}|${bob}|${lunge}|${s}`;
  const big = sub === "stag" ? 2 : sub === "troll" ? 1.4 : 1;
  const img = bake(key, 200, 180, 100, 160, (c, fx, fy) => vecBeast(c, sub, fx, fy, s, { bob, lunge, time: ph / 8 + (sub === "moth" ? 0.02 : 0) }));
  pixelShadow(ctx, x, y, Math.round(10 * s * big));
  blitBaked(ctx, img, x, y, 160, pose.flip, key);
  if (sub === "moth") glow(ctx, x, y - 26, 26, "#fff0a8", 0.45);
}
export function drawTower(ctx, team, x, y, s, o = {}) {
  const key = `tower|${team}|${o.alive ? 1 : 0}|${o.tier}|${s}`;
  const img = bake(key, 120, 190, 60, 170, (c, fx, fy) => vecTower(c, team, fx, fy, s, { ...o, time: 0, shielded: false }));
  pixelShadow(ctx, x, y, Math.round(20 * s));
  blitPixels(ctx, img, x, y, 2, 85);
  if (!o.alive) return;
  const t = TEAMS[team], pulse = 0.5 + 0.5 * Math.sin((o.time || 0) * 2 + x);
  glow(ctx, x, y - 124 * s, 34 * s, t.light, 0.55 + 0.3 * pulse);
  if (o.shielded) { if (FX) { FX.top.mark(x, y - 62 * s, 80 * s); ctx = FX.top.x; } ctx.save(); ctx.beginPath(); ctx.ellipse(x, y - 62 * s, 42 * s, 72 * s, 0, 0, TAU); ctx.fillStyle = "rgba(220, 240, 255, 0.22)"; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255, 255, 255, 0.7)"; ctx.stroke(); ctx.restore(); }
}
export function drawHeart(ctx, team, x, y, s, o = {}) {
  const key = `heart|${team}|${o.alive ? 1 : 0}|${s}`;
  const img = bake(key, 320, 380, 160, 330, (c, fx, fy) => vecHeart(c, team, fx, fy, s, { ...o, time: 0 }));
  pixelShadow(ctx, x, y, Math.round(55 * s));
  blitPixels(ctx, img, x, y, 2, 165);
  if (!o.alive) return;
  glow(ctx, x, y - 76 * s, 80 * s, TEAMS[team].light, 0.7 + 0.3 * Math.sin((o.time || 0) * 2.2));
}
export function drawFountain(ctx, team, x, y, s, time = 0) {
  const key = `fountain|${team}|${s}`;
  const img = bake(key, 200, 170, 100, 110, (c, fx, fy) => vecFountain(c, team, fx, fy, s, 0));
  blitPixels(ctx, img, x, y, 2, 55);
  glow(ctx, x, y, 64 * s, "#ffffff", 0.35 + 0.15 * Math.sin(time * 3));
}
export function drawWard(ctx, team, x, y, s, time = 0) {
  const ph = Math.floor(time * 2) % 4, key = `ward|${team}|${ph}|${s}`;
  const img = bake(key, 40, 50, 20, 44, (c, fx, fy) => vecWard(c, team, fx, fy, s, [0, 1, 0, -1][ph] * 0.9));
  pixelShadow(ctx, x, y, 4);
  blitPixels(ctx, img, x, y, 2, 22);
}
// trees: each kind baked at three sizes, so every tree on the map uses the same pixel size
const TREE_SC = [0.8, 1, 1.2];
const treeSize = (r) => (r < 30 ? 0 : r < 38 ? 1 : 2);
export function treeSprite(side, v, r) {
  const sz = treeSize(r), sc = TREE_SC[sz], key = `tree|${side}|${v}|${sz}`;
  return bake(key, 170 * sc, 220 * sc, 85 * sc, 200 * sc, (c, fx, fy) => {
    c.save(); c.translate(fx, fy); c.scale(sc, sc); c.translate(-75, -195 + 18);
    c.drawImage(makeTreeSprite(side, v, 150), 0, 0); c.restore();
  });
}
export function drawTree(ctx, side, v, r, x, y) { pixelShadow(ctx, x + 4, y, Math.round(22 * TREE_SC[treeSize(r)])); blitPixels(ctx, treeSprite(side, v, r), x, y, 2, 100 * TREE_SC[treeSize(r)]); }
