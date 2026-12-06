// Rootfall art, drawn in code: heroes, creeps, beasts, buildings, trees and item icons.
// One look for everything: flat shapes, a 2 px ink outline, a soft shadow and daylight colors.
import { TEAMS } from "./data.js";

export const INK = "#2b1d14";
const TAU = Math.PI * 2;

function ol(ctx, w = 2) { ctx.lineWidth = w; ctx.strokeStyle = INK; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke(); }
function fillOl(ctx, color, w) { ctx.fillStyle = color; ctx.fill(); ol(ctx, w); }
function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
function ellipse(ctx, x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); }
export function shadow(ctx, x, y, rx, ry = rx * 0.42) { ctx.fillStyle = "rgba(40, 52, 30, 0.28)"; ellipse(ctx, x, y, rx, ry); ctx.fill(); }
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

// a hero, centered on its feet, about 64 units tall at scale 1. pose: { bob, lunge, flip, cast }
export function drawHero(ctx, id, team, x, y, s, pose = {}) {
  const t = TEAMS[team] || TEAMS[0];
  ctx.save();
  ctx.translate(x, y);
  shadow(ctx, 0, 0, 22 * s);
  // team ring
  ctx.beginPath(); ctx.ellipse(0, 0, 25 * s, 11 * s, 0, 0, TAU); ctx.lineWidth = 3 * s; ctx.strokeStyle = t.color; ctx.stroke();
  ctx.translate((pose.lunge || 0) * s, -(pose.bob || 0) * s);
  ctx.scale(pose.flip ? -s : s, s);
  const lw = 2 / 1;
  const cast = pose.cast || 0;
  switch (id) {
    case "bramble": {
      // green cape behind the trunk
      ctx.beginPath(); ctx.moveTo(-20, -50); ctx.quadraticCurveTo(-30, -26, -24, -8); ctx.lineTo(-14, -14); ctx.lineTo(-8, -6); ctx.lineTo(8, -6); ctx.lineTo(14, -14); ctx.lineTo(24, -8); ctx.quadraticCurveTo(30, -26, 20, -50); ctx.closePath(); fillOl(ctx, "#5f9a34", lw);
      // root feet
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 3, -16); ctx.lineTo(sd * 4, -4); ctx.lineTo(sd * 1, 0); ctx.lineTo(sd * 9, -2); ctx.lineTo(sd * 14, 1); ctx.lineTo(sd * 12, -6); ctx.lineTo(sd * 11, -16); ctx.closePath(); fillOl(ctx, "#7a4f2c", lw); }
      // trunk body and head in one piece
      ctx.beginPath(); ctx.moveTo(-15, -14); ctx.quadraticCurveTo(-19, -40, -11, -52); ctx.quadraticCurveTo(-12, -66, -5, -70); ctx.lineTo(6, -70); ctx.quadraticCurveTo(12, -66, 11, -52); ctx.quadraticCurveTo(19, -40, 15, -14); ctx.closePath(); fillOl(ctx, "#8a5a32", lw);
      ctx.beginPath(); ctx.moveTo(-7, -18); ctx.quadraticCurveTo(-3, -32, -8, -46); ctx.moveTo(5, -16); ctx.quadraticCurveTo(9, -30, 4, -44); ctx.moveTo(-1, -50); ctx.lineTo(1, -58); ctx.lineWidth = 1.5; ctx.strokeStyle = "#5a3a1e"; ctx.stroke();
      // mossy mantle with a clasp
      ctx.beginPath(); ctx.moveTo(-20, -50); ctx.quadraticCurveTo(0, -40, 20, -50); ctx.quadraticCurveTo(12, -58, 0, -56); ctx.quadraticCurveTo(-12, -58, -20, -50); fillOl(ctx, "#7cb342", lw);
      circle(ctx, 0, -48, 2.6); fillOl(ctx, "#a8763a", 1.2);
      // glowing eyes under a heavy brow
      ctx.beginPath(); ctx.moveTo(-7, -64); ctx.lineTo(7, -64); ctx.lineWidth = 2.5; ctx.strokeStyle = "#5a3a1e"; ctx.stroke();
      ctx.fillStyle = "#ffe95a"; circle(ctx, -3.5, -61, 1.9 + cast); ctx.fill(); circle(ctx, 3.5, -61, 1.9 + cast); ctx.fill();
      // antler branches with leaves
      ctx.beginPath(); ctx.moveTo(-4, -70); ctx.lineTo(-10, -80); ctx.lineTo(-17, -84); ctx.moveTo(-10, -80); ctx.lineTo(-9, -89); ctx.moveTo(4, -70); ctx.lineTo(10, -80); ctx.lineTo(17, -84); ctx.moveTo(10, -80); ctx.lineTo(9, -89); ol(ctx, 3.5); ctx.strokeStyle = "#8a5a32"; ctx.lineWidth = 2; ctx.stroke();
      for (const [lx, ly] of [[-17, -84], [-9, -89], [17, -84], [9, -89]]) { ellipse(ctx, lx, ly, 3.6, 2.4); fillOl(ctx, "#8cc84b", 1.2); }
      // round shield of bark planks
      const shx = 15 + cast * 4;
      circle(ctx, shx, -32, 13); fillOl(ctx, "#9a6436", lw);
      ctx.save(); circle(ctx, shx, -32, 13); ctx.clip();
      ctx.beginPath(); for (const dx of [-5, 0, 5]) { ctx.moveTo(shx + dx, -46); ctx.lineTo(shx + dx, -18); } ctx.lineWidth = 1.3; ctx.strokeStyle = "#5a3a1e"; ctx.stroke(); ctx.restore();
      circle(ctx, shx, -32, 13); ctx.lineWidth = 2.5; ctx.strokeStyle = "#6b4222"; ctx.stroke(); ol(ctx, 1.2);
      break;
    }
    case "wren": {
      // quiver on the back
      ctx.beginPath(); ctx.moveTo(-14, -60); ctx.lineTo(-6, -62); ctx.lineTo(-2, -36); ctx.lineTo(-8, -34); ctx.closePath(); fillOl(ctx, "#7a4f2a", lw);
      ctx.beginPath(); for (const k of [0, 1, 2]) { ctx.moveTo(-12 + k * 2.5, -61); ctx.lineTo(-15 + k * 3, -68); } ctx.lineWidth = 1.5; ctx.strokeStyle = INK; ctx.stroke();
      // legs and boots
      ctx.beginPath(); ctx.moveTo(-5, -16); ctx.lineTo(-6, -6); ctx.moveTo(5, -16); ctx.lineTo(6, -6); ol(ctx, 5); ctx.strokeStyle = "#3a3330"; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.rect(-9, -8, 6, 8); fillOl(ctx, "#6e4b2a", 1.5); ctx.beginPath(); ctx.rect(3, -8, 6, 8); fillOl(ctx, "#6e4b2a", 1.5);
      // tan cloak
      ctx.beginPath(); ctx.moveTo(-10, -50); ctx.quadraticCurveTo(-20, -30, -18, -8); ctx.lineTo(-8, -14); ctx.lineTo(-8, -46); ctx.closePath(); fillOl(ctx, "#cfae62", lw);
      ctx.beginPath(); ctx.moveTo(10, -50); ctx.quadraticCurveTo(20, -30, 18, -8); ctx.lineTo(8, -14); ctx.lineTo(8, -46); ctx.closePath(); fillOl(ctx, "#cfae62", lw);
      // green tunic and a belt
      ctx.beginPath(); ctx.moveTo(-8, -46); ctx.lineTo(8, -46); ctx.lineTo(9, -16); ctx.lineTo(-9, -16); ctx.closePath(); fillOl(ctx, "#5f9a44", lw);
      ctx.beginPath(); ctx.moveTo(-9, -26); ctx.lineTo(9, -26); ctx.lineWidth = 3; ctx.strokeStyle = "#6e4b2a"; ctx.stroke();
      // feathered hood with a beak point over a face
      ctx.beginPath(); ctx.moveTo(-11, -46); ctx.quadraticCurveTo(-13, -66, 0, -69); ctx.quadraticCurveTo(10, -68, 13, -60); ctx.lineTo(19, -58); ctx.lineTo(11, -54); ctx.quadraticCurveTo(6, -44, -11, -46); fillOl(ctx, "#c8a25a", lw);
      circle(ctx, 3, -53, 6); fillOl(ctx, "#f2d2ac", 1.5);
      ctx.fillStyle = INK; circle(ctx, 5, -54, 1.3); ctx.fill();
      ctx.fillStyle = INK; circle(ctx, 9, -62, 1.2); ctx.fill();
      for (const k of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(-6 + k * 2, -66); ctx.lineTo(-12 + k * 3, -76 - k); ctx.lineWidth = 2.4; ctx.strokeStyle = "#f6ecd2"; ctx.stroke(); }
      // longbow
      const pull = cast ? 6 : 0;
      ctx.beginPath(); ctx.arc(12, -30, 22, -1.25, 1.25); ol(ctx, 3.5); ctx.strokeStyle = "#7a4f2a"; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(12 + 22 * Math.cos(-1.25), -30 + 22 * Math.sin(-1.25)); ctx.lineTo(8 - pull, -30); ctx.lineTo(12 + 22 * Math.cos(1.25), -30 + 22 * Math.sin(1.25)); ctx.lineWidth = 1; ctx.strokeStyle = "#f8f0dc"; ctx.stroke();
      break;
    }
    case "cinder": {
      // robe with a gold hem and a belt
      ctx.beginPath(); ctx.moveTo(-17, 0); ctx.quadraticCurveTo(-15, -30, -9, -44); ctx.lineTo(9, -44); ctx.quadraticCurveTo(15, -30, 17, 0); ctx.quadraticCurveTo(0, 4, -17, 0); fillOl(ctx, "#d9562b", lw);
      ctx.beginPath(); ctx.moveTo(-16, -4); ctx.quadraticCurveTo(0, 0, 16, -4); ctx.moveTo(0, -22); ctx.lineTo(0, 1); ctx.lineWidth = 2.5; ctx.strokeStyle = "#f2b84a"; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-12, -24); ctx.lineTo(12, -24); ctx.lineWidth = 3.2; ctx.strokeStyle = "#5b3b22"; ctx.stroke();
      // hood folds on the shoulders
      ctx.beginPath(); ctx.ellipse(0, -44, 14, 6.5, 0, 0, TAU); fillOl(ctx, "#b8401e", lw);
      // lantern head: a glass globe with a cap and a flame inside
      circle(ctx, 0, -57, 10); fillOl(ctx, "rgba(255, 228, 160, 0.9)", lw);
      const fl = 1 + Math.sin((pose.time || 0) * 12) * 0.15 + cast * 0.4;
      ctx.beginPath(); ctx.moveTo(0, -50); ctx.quadraticCurveTo(-6 * fl, -56, 0, -65 * (0.92 + 0.08 * fl)); ctx.quadraticCurveTo(6 * fl, -56, 0, -50); ctx.fillStyle = "#ff8a2a"; ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -51); ctx.quadraticCurveTo(-2.6, -55, 0, -60); ctx.quadraticCurveTo(2.6, -55, 0, -51); ctx.fillStyle = "#fff2a8"; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-8, -64); ctx.lineTo(8, -64); ctx.lineTo(5, -70); ctx.lineTo(-5, -70); ctx.closePath(); fillOl(ctx, "#4a3428", 1.5);
      circle(ctx, 0, -72, 2.4); fillOl(ctx, "#4a3428", 1.2);
      // crooked staff topped with an amber stone
      ctx.beginPath(); ctx.moveTo(18, 2); ctx.lineTo(20, -30); ctx.lineTo(17, -44); ctx.lineTo(21, -58); ol(ctx, 4); ctx.strokeStyle = "#7a4f2a"; ctx.lineWidth = 2; ctx.stroke();
      const g = 4 + cast * 2;
      ctx.beginPath(); ctx.moveTo(21, -58 - g * 2.4); ctx.lineTo(21 + g, -60 - g); ctx.lineTo(21, -58); ctx.lineTo(21 - g, -60 - g); ctx.closePath(); fillOl(ctx, "#ffb347", 1.5);
      break;
    }
    case "moss": {
      // crooked staff with a green lantern hanging from it, behind the body
      ctx.beginPath(); ctx.moveTo(20, 2); ctx.lineTo(22, -24); ctx.lineTo(19, -40); ctx.lineTo(23, -58); ctx.lineTo(29, -60); ol(ctx, 4); ctx.strokeStyle = "#7a5a34"; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(29, -60); ctx.lineTo(29, -54); ol(ctx, 1.5);
      ctx.beginPath(); ctx.rect(25, -54, 8, 11); fillOl(ctx, cast ? "#f4ffc8" : "#c8f08a", 1.5);
      ctx.beginPath(); ctx.moveTo(24, -54); ctx.lineTo(34, -54); ctx.moveTo(24, -43); ctx.lineTo(34, -43); ol(ctx, 2);
      // a wide round mossy mound
      ctx.beginPath(); ctx.moveTo(-23, 0); ctx.quadraticCurveTo(-28, -42, 0, -46); ctx.quadraticCurveTo(26, -42, 23, 0); ctx.quadraticCurveTo(0, 5, -23, 0); fillOl(ctx, "#6fae4a", lw);
      ctx.fillStyle = "#86c25a"; for (const [bx, by, br] of [[-12, -30, 7], [9, -34, 6], [14, -14, 6], [-14, -10, 5]]) { circle(ctx, bx, by, br); ctx.fill(); }
      // flowers
      for (const [fx, fy, c] of [[-15, -32, "#f6a8c0"], [12, -38, "#f6a8c0"], [16, -18, "#f8e27a"], [-17, -14, "#f6a8c0"], [-6, -8, "#f8e27a"], [8, -6, "#f6a8c0"], [-2, -40, "#f8e27a"]]) {
        ctx.fillStyle = c; for (let p = 0; p < 5; p++) { circle(ctx, fx + Math.cos(p * 1.26) * 1.7, fy + Math.sin(p * 1.26) * 1.7, 1.4); ctx.fill(); }
        ctx.fillStyle = "#c8762a"; circle(ctx, fx, fy, 0.8); ctx.fill();
      }
      // a kind face set in the moss
      ctx.fillStyle = INK; circle(ctx, -4, -28, 1.6); ctx.fill(); circle(ctx, 4, -28, 1.6); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-3, -23); ctx.quadraticCurveTo(0, -20.5, 3, -23); ctx.lineWidth = 1.4; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = "rgba(240, 140, 150, 0.6)"; circle(ctx, -8, -24, 2.2); ctx.fill(); circle(ctx, 8, -24, 2.2); ctx.fill();
      // flat hat of dark moss
      ctx.beginPath(); ctx.ellipse(0, -47, 14, 4.5, -0.08, 0, TAU); fillOl(ctx, "#3f7a32", lw);
      ctx.beginPath(); ctx.moveTo(-7, -49); ctx.quadraticCurveTo(0, -56, 7, -50); fillOl(ctx, "#4f8d3c", 1.5);
      // a stubby arm on the staff
      circle(ctx, 19, -26, 4.5); fillOl(ctx, "#6fae4a", 1.5);
      break;
    }
    case "grist": {
      // millstone on the back
      circle(ctx, -4, -44, 20); fillOl(ctx, "#a8a49a", lw); circle(ctx, -4, -44, 5); fillOl(ctx, "#6b6258", 1.5);
      ctx.beginPath(); ctx.moveTo(-18, -52); ctx.lineTo(-10, -46); ctx.moveTo(8, -58); ctx.lineTo(2, -50); ctx.moveTo(-14, -30); ctx.lineTo(-8, -36); ctx.lineWidth = 1.5; ctx.strokeStyle = "#7d7366"; ctx.stroke();
      // trousers and boots
      ctx.beginPath(); ctx.rect(-11, -16, 8, 12); fillOl(ctx, "#5c4232", lw); ctx.beginPath(); ctx.rect(3, -16, 8, 12); fillOl(ctx, "#5c4232", lw);
      ctx.beginPath(); ctx.rect(-12, -5, 10, 5); fillOl(ctx, "#4a3022", 1.5); ctx.beginPath(); ctx.rect(2, -5, 10, 5); fillOl(ctx, "#4a3022", 1.5);
      // broad brown shirt
      ctx.beginPath(); ctx.moveTo(-17, -14); ctx.lineTo(-20, -44); ctx.quadraticCurveTo(0, -52, 20, -44); ctx.lineTo(17, -14); ctx.closePath(); fillOl(ctx, "#7a5236", lw);
      // straps and a cream apron
      ctx.beginPath(); ctx.moveTo(-12, -46); ctx.lineTo(-9, -32); ctx.moveTo(12, -46); ctx.lineTo(9, -32); ctx.lineWidth = 3; ctx.strokeStyle = "#5a3a22"; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-10, -10); ctx.lineTo(-9, -36); ctx.lineTo(9, -36); ctx.lineTo(10, -10); ctx.closePath(); fillOl(ctx, "#f2ead8", 1.5);
      // head with a flour cap
      circle(ctx, 0, -56, 9); fillOl(ctx, "#e1b98e", lw);
      ctx.beginPath(); ctx.ellipse(0, -63, 10.5, 5, 0, Math.PI, TAU); ctx.closePath(); fillOl(ctx, "#f6f2ea", 1.5);
      ctx.fillStyle = INK; circle(ctx, -3, -56, 1.3); ctx.fill(); circle(ctx, 3.5, -56, 1.3); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-4, -51); ctx.quadraticCurveTo(0, -48, 5, -51); ctx.lineWidth = 1.8; ctx.strokeStyle = "#8a5a3a"; ctx.stroke();
      // strong arms and fists
      for (const sd of [-1, 1]) { const px = sd * (22 + (sd > 0 ? cast * 6 : 0)); ctx.beginPath(); ctx.moveTo(sd * 17, -42); ctx.quadraticCurveTo(sd * 25, -38, px, -28); ol(ctx, 9); ctx.strokeStyle = "#e1b98e"; ctx.lineWidth = 6; ctx.stroke(); circle(ctx, px, -26, 5.5); fillOl(ctx, "#e1b98e", lw); }
      break;
    }
    case "vesper": {
      // dusky moth wings with pale bands and eye spots
      const flap = Math.sin((pose.time || 0) * 9) * 0.12;
      for (const sd of [-1, 1]) {
        ctx.save(); ctx.rotate(sd * flap);
        ctx.beginPath(); ctx.moveTo(0, -42); ctx.quadraticCurveTo(sd * 26, -74, sd * 38, -60); ctx.quadraticCurveTo(sd * 40, -40, sd * 24, -36); ctx.quadraticCurveTo(sd * 30, -20, sd * 14, -14); ctx.quadraticCurveTo(sd * 6, -22, 0, -30); ctx.closePath(); fillOl(ctx, "#6f5a96", lw);
        ctx.beginPath(); ctx.moveTo(sd * 10, -38); ctx.quadraticCurveTo(sd * 26, -44, sd * 34, -52); ctx.moveTo(sd * 8, -26); ctx.quadraticCurveTo(sd * 18, -28, sd * 22, -22); ctx.lineWidth = 2.2; ctx.strokeStyle = "#e8d8b0"; ctx.stroke();
        circle(ctx, sd * 24, -56, 4.2); fillOl(ctx, "#e8d8b0", 1.2); ctx.fillStyle = "#3a2c52"; circle(ctx, sd * 24, -56, 1.7); ctx.fill();
        ctx.restore();
      }
      // blue cape
      ctx.beginPath(); ctx.moveTo(-8, -38); ctx.quadraticCurveTo(-16, -18, -12, 0); ctx.lineTo(12, 0); ctx.quadraticCurveTo(16, -18, 8, -38); ctx.closePath(); fillOl(ctx, "#33507e", lw);
      // slim segmented armor
      ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-7, -38); ctx.quadraticCurveTo(0, -44, 7, -38); ctx.lineTo(5, 0); ctx.closePath(); fillOl(ctx, "#3c2f5c", lw);
      ctx.beginPath(); ctx.moveTo(-6, -14); ctx.lineTo(6, -14); ctx.moveTo(-6, -22); ctx.lineTo(6, -22); ctx.moveTo(-6, -30); ctx.lineTo(6, -30); ctx.lineWidth = 1.4; ctx.strokeStyle = "#8a78c0"; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, -40, 10, 4.5, 0, 0, TAU); fillOl(ctx, "#4c3c74", 1.5);
      // pale lilac head and feathery antennae
      ctx.beginPath(); ctx.ellipse(0, -48, 6.5, 8, 0, 0, TAU); fillOl(ctx, "#cdbfe8", lw);
      ctx.fillStyle = "#3c2f5c"; ctx.beginPath(); ctx.ellipse(2.5, -48, 2.6, 1.4, -0.3, 0, TAU); ctx.fill();
      for (const sd of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(sd * 2, -55); ctx.quadraticCurveTo(sd * 6, -66, sd * 10, -72); ol(ctx, 2); ctx.strokeStyle = "#cdbfe8"; ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath(); for (let i = 0; i < 4; i++) { const ax = sd * (4 + i * 1.6), ay = -60 - i * 3; ctx.moveTo(ax, ay); ctx.lineTo(ax - sd * 3, ay - 1.5); ctx.moveTo(ax, ay); ctx.lineTo(ax + sd * 2, ay + 2); } ctx.lineWidth = 1.2; ctx.strokeStyle = "#cdbfe8"; ctx.stroke();
      }
      // curved pale blade
      ctx.beginPath(); ctx.moveTo(6, -22); ctx.quadraticCurveTo(20 + cast * 6, -24, 28 + cast * 6, -36); ctx.quadraticCurveTo(22 + cast * 4, -18, 8, -18); ctx.closePath(); fillOl(ctx, "#e6e2f2", 1.5);
      break;
    }
  }
  ctx.restore();
}

export function drawCreep(ctx, team, sub, x, y, s, pose = {}) {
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

export function drawBeast(ctx, sub, x, y, s, pose = {}) {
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
    ctx.fillStyle = "rgba(255, 240, 160, 0.35)"; circle(ctx, 0, 0, 18); ctx.fill();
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

export function drawTower(ctx, team, x, y, s, o = {}) {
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
  const glow = 0.5 + 0.5 * Math.sin((o.time || 0) * 2 + x);
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(0, -124, 0, 0, -124, 32); g.addColorStop(0, t.light); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.globalAlpha = 0.6 + 0.3 * glow; circle(ctx, 0, -124, 32); ctx.fill();
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  circle(ctx, 0, -124, 10); fillOl(ctx, t.color, 2);
  circle(ctx, -3, -127, 3); ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.fill();
  if (o.shielded) { ctx.beginPath(); ctx.ellipse(0, -62, 42, 72, 0, 0, TAU); ctx.fillStyle = "rgba(220, 240, 255, 0.22)"; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255, 255, 255, 0.7)"; ctx.stroke(); }
  ctx.restore();
}

export function drawHeart(ctx, team, x, y, s, o = {}) {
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
  const pulse = 0.7 + 0.3 * Math.sin((o.time || 0) * 2.2);
  const heart = (sc) => { const k = 26 * sc, cy = -74; ctx.beginPath(); ctx.moveTo(0, cy + k); ctx.bezierCurveTo(-1.5 * k, cy, -1.1 * k, cy - 1.2 * k, 0, cy - 0.5 * k); ctx.bezierCurveTo(1.1 * k, cy - 1.2 * k, 1.5 * k, cy, 0, cy + k); };
  heart(1); fillOl(ctx, "#3e2614", 3);
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(0, -76, 0, 0, -76, 80); g.addColorStop(0, t.light); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.globalAlpha = pulse; circle(ctx, 0, -76, 80); ctx.fill(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  heart(0.78); ctx.fillStyle = t.color; ctx.fill();
  heart(0.55); ctx.fillStyle = t.light; ctx.fill();
  ctx.restore();
}

export function drawFountain(ctx, team, x, y, s, time = 0) {
  const t = TEAMS[team];
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath(); ctx.ellipse(0, 0, 90, 40, 0, 0, TAU); fillOl(ctx, "#cfc3a8", 3);
  ctx.beginPath(); ctx.ellipse(0, 0, 76, 32, 0, 0, TAU); ctx.fillStyle = t.light; ctx.fill();
  ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.4 + 0.2 * Math.sin(time * 3);
  ctx.beginPath(); ctx.ellipse(0, 0, 60, 24, 0, 0, TAU); ctx.fillStyle = "#ffffff"; ctx.fill();
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  ctx.beginPath(); ctx.rect(-8, -50, 16, 50); fillOl(ctx, "#d8ccb4", 2);
  circle(ctx, 0, -56, 12); fillOl(ctx, t.color, 2);
  ctx.restore();
}

export function drawWard(ctx, team, x, y, s, time = 0) {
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
    const sets = [["#e8742c", "#f5a640", "#c9531e"], ["#d9622a", "#f0b14a", "#b8481c"], ["#f08a32", "#ffcf6a", "#d96a24"], ["#c95a22", "#e89a3c", "#a84018"]][v];
    ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(-5, -50); ctx.lineTo(5, -50); ctx.lineTo(7, 0); ctx.closePath(); fillOl(ctx, "#6b4a2b", 2);
    const blobs = [[-26, -70, 30, 0], [24, -72, 30, 2], [0, -96, 34, 1], [-12, -60, 26, 1], [14, -58, 24, 0]];
    for (const [x, y, r, i] of blobs) { circle(ctx, x, y, r); fillOl(ctx, sets[i], 2.5); }
    ctx.fillStyle = "rgba(255, 240, 200, 0.35)"; circle(ctx, -6, -104, 12); ctx.fill(); circle(ctx, -30, -78, 8); ctx.fill();
  } else {
    if (v % 2 === 0) {
      // blue-green pines
      const g = ["#2f8f7e", "#3aa58e", "#277a6c"][v === 0 ? 0 : 2];
      ctx.beginPath(); ctx.rect(-5, -24, 10, 24); fillOl(ctx, "#5a4030", 2);
      for (let i = 0; i < 4; i++) { const w = 46 - i * 10, y = -18 - i * 26; ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(0, y - 46); ctx.lineTo(w, y); ctx.quadraticCurveTo(0, y + 10, -w, y); fillOl(ctx, i % 2 ? "#3aa58e" : g, 2.5); }
      ctx.fillStyle = "rgba(220, 255, 250, 0.35)"; ctx.beginPath(); ctx.moveTo(-6, -110); ctx.lineTo(0, -126); ctx.lineTo(4, -112); ctx.fill();
    } else {
      // teal birches
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-4, -60); ctx.lineTo(4, -60); ctx.lineTo(6, 0); ctx.closePath(); fillOl(ctx, "#f2efe6", 2);
      ctx.strokeStyle = INK; ctx.lineWidth = 2; for (const y of [-12, -30, -46]) { ctx.beginPath(); ctx.moveTo(-5, y); ctx.lineTo(0, y - 2); ctx.stroke(); }
      const sets = v === 1 ? ["#5cc2b8", "#2f9fae", "#8ad8cc"] : ["#4fb0a0", "#2b8a92", "#9fe6d8"];
      for (const [x, y, r, i] of [[-22, -76, 26, 1], [22, -78, 26, 0], [0, -100, 30, 2], [0, -70, 24, 0]]) { circle(ctx, x, y, r); fillOl(ctx, sets[i], 2.5); }
    }
  }
  return c;
}

// item icons, drawn into a square of size px
export function drawItemIcon(ctx, id, px) {
  ctx.save(); ctx.clearRect(0, 0, px, px); ctx.scale(px / 48, px / 48);
  ctx.fillStyle = "#f4e7c6"; ctx.beginPath(); ctx.roundRect(1, 1, 46, 46, 8); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
  ctx.translate(24, 26);
  switch (id) {
    case "flask": ctx.beginPath(); ctx.moveTo(-5, -14); ctx.lineTo(5, -14); ctx.lineTo(5, -6); ctx.quadraticCurveTo(14, 0, 10, 10); ctx.quadraticCurveTo(0, 16, -10, 10); ctx.quadraticCurveTo(-14, 0, -5, -6); ctx.closePath(); fillOl(ctx, "#e86a5a", 2); ctx.fillStyle = "#ffd0c8"; circle(ctx, -4, 2, 3); ctx.fill(); break;
    case "bluemoss": for (const [x, y, r] of [[-6, 4, 8], [6, 2, 9], [0, -6, 8]]) { circle(ctx, x, y, r); fillOl(ctx, "#5a9ad8", 2); } break;
    case "ward": drawWard(ctx, 0, 0, 14, 1.1); break;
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
export function drawAbilityIcon(ctx, hero, slot, px) {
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
