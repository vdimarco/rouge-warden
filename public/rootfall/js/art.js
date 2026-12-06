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
      // legs like roots
      ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-8, -14); ctx.lineTo(-2, -14); ctx.lineTo(-3, 0); ctx.closePath(); fillOl(ctx, "#6b4a2b", lw);
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(8, -14); ctx.lineTo(2, -14); ctx.lineTo(3, 0); ctx.closePath(); fillOl(ctx, "#6b4a2b", lw);
      // trunk body
      ctx.beginPath(); ctx.moveTo(-18, -12); ctx.quadraticCurveTo(-22, -40, -10, -50); ctx.lineTo(10, -50); ctx.quadraticCurveTo(22, -40, 18, -12); ctx.closePath(); fillOl(ctx, "#7a5634", lw);
      ctx.beginPath(); ctx.moveTo(-8, -18); ctx.quadraticCurveTo(-4, -32, -9, -44); ctx.moveTo(6, -16); ctx.quadraticCurveTo(10, -30, 5, -46); ctx.lineWidth = 1.5; ctx.strokeStyle = "#4e3520"; ctx.stroke();
      // moss mantle
      ctx.beginPath(); ctx.moveTo(-20, -40); ctx.quadraticCurveTo(0, -30, 20, -40); ctx.quadraticCurveTo(14, -56, 0, -56); ctx.quadraticCurveTo(-14, -56, -20, -40); fillOl(ctx, "#7a9a3a", lw);
      // head
      circle(ctx, 0, -60, 9); fillOl(ctx, "#9b7348", lw);
      ctx.fillStyle = "#f6e27a"; circle(ctx, 3, -61, 2); ctx.fill(); circle(ctx, -3, -61, 2); ctx.fill();
      // antler branches with leaves
      ctx.beginPath(); ctx.moveTo(-5, -67); ctx.lineTo(-12, -80); ctx.lineTo(-18, -84); ctx.moveTo(-12, -80); ctx.lineTo(-11, -88); ctx.moveTo(5, -67); ctx.lineTo(12, -80); ctx.lineTo(18, -84); ctx.moveTo(12, -80); ctx.lineTo(11, -88); ol(ctx, 3); ctx.strokeStyle = "#8b6a42"; ctx.lineWidth = 1.5; ctx.stroke();
      for (const [lx, ly] of [[-18, -84], [-11, -88], [18, -84], [11, -88]]) { ellipse(ctx, lx, ly, 4, 2.6); fillOl(ctx, "#a9c24a", 1.2); }
      // bark shield arm
      ctx.beginPath(); ctx.ellipse(16 + cast * 4, -30, 9, 14, 0.2, 0, TAU); fillOl(ctx, "#5e7a2c", lw);
      break;
    }
    case "wren": {
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-5, -14); ctx.moveTo(6, 0); ctx.lineTo(5, -14); ol(ctx, 4); ctx.strokeStyle = "#5a4630"; ctx.lineWidth = 2.5; ctx.stroke();
      // cloak
      ctx.beginPath(); ctx.moveTo(-14, -12); ctx.quadraticCurveTo(-16, -38, -6, -48); ctx.lineTo(6, -48); ctx.quadraticCurveTo(16, -38, 14, -12); ctx.quadraticCurveTo(0, -6, -14, -12); fillOl(ctx, "#c8a25a", lw);
      ctx.beginPath(); ctx.moveTo(-10, -22); ctx.lineTo(10, -22); ctx.lineWidth = 3; ctx.strokeStyle = "#7c5a30"; ctx.stroke();
      // feathered hood with a beak point
      ctx.beginPath(); ctx.moveTo(-11, -46); ctx.quadraticCurveTo(-12, -66, 0, -68); ctx.quadraticCurveTo(10, -66, 14, -56); ctx.lineTo(20, -54); ctx.lineTo(12, -50); ctx.quadraticCurveTo(4, -44, -11, -46); fillOl(ctx, "#8d6a3c", lw);
      circle(ctx, 4, -54, 6); fillOl(ctx, "#f2d2ac", 1.5);
      ctx.fillStyle = INK; circle(ctx, 6, -55, 1.4); ctx.fill();
      for (const k of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(-10 + k * 2, -60 + k * 4); ctx.lineTo(-18 + k * 2, -62 + k * 5); ctx.lineWidth = 2; ctx.strokeStyle = "#f3dfa2"; ctx.stroke(); }
      // bow
      const pull = cast ? 6 : 0;
      ctx.beginPath(); ctx.arc(14, -32, 18, -1.2, 1.2); ol(ctx, 3.5); ctx.strokeStyle = "#6e4b26"; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14 + 18 * Math.cos(-1.2), -32 + 18 * Math.sin(-1.2)); ctx.lineTo(10 - pull, -32); ctx.lineTo(14 + 18 * Math.cos(1.2), -32 + 18 * Math.sin(1.2)); ctx.lineWidth = 1; ctx.strokeStyle = "#f8f0dc"; ctx.stroke();
      break;
    }
    case "cinder": {
      // robe
      ctx.beginPath(); ctx.moveTo(-16, 0); ctx.quadraticCurveTo(-14, -30, -8, -42); ctx.lineTo(8, -42); ctx.quadraticCurveTo(14, -30, 16, 0); ctx.quadraticCurveTo(0, 4, -16, 0); fillOl(ctx, "#d9562b", lw);
      ctx.beginPath(); ctx.moveTo(-14, -6); ctx.quadraticCurveTo(0, -2, 14, -6); ctx.lineWidth = 3; ctx.strokeStyle = "#ffcf6a"; ctx.stroke();
      // shoulders
      ctx.beginPath(); ctx.ellipse(0, -42, 13, 6, 0, 0, TAU); fillOl(ctx, "#a8391c", lw);
      // lantern head: a glass box with a flame inside
      ctx.beginPath(); ctx.rect(-8, -64, 16, 18); fillOl(ctx, "rgba(255, 236, 180, 0.85)", lw);
      ctx.beginPath(); ctx.moveTo(-10, -64); ctx.lineTo(10, -64); ctx.lineTo(6, -70); ctx.lineTo(-6, -70); ctx.closePath(); fillOl(ctx, "#5b3b22", lw);
      const fl = 1 + Math.sin((pose.time || 0) * 12) * 0.15 + cast * 0.4;
      ctx.beginPath(); ctx.moveTo(0, -48); ctx.quadraticCurveTo(-5 * fl, -54, 0, -62 * (0.9 + 0.1 * fl)); ctx.quadraticCurveTo(5 * fl, -54, 0, -48); ctx.fillStyle = "#ff8a2a"; ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -49); ctx.quadraticCurveTo(-2.5, -53, 0, -57); ctx.quadraticCurveTo(2.5, -53, 0, -49); ctx.fillStyle = "#fff2a8"; ctx.fill();
      // staff
      ctx.beginPath(); ctx.moveTo(17, 2); ctx.lineTo(19, -58); ol(ctx, 4); ctx.strokeStyle = "#7a4f2a"; ctx.lineWidth = 2; ctx.stroke();
      circle(ctx, 19, -61, 4 + cast * 2); fillOl(ctx, "#ffb347", 1.5);
      break;
    }
    case "moss": {
      // a wide mossy mound with flowers
      ctx.beginPath(); ctx.moveTo(-24, 0); ctx.quadraticCurveTo(-26, -40, 0, -44); ctx.quadraticCurveTo(26, -40, 24, 0); ctx.quadraticCurveTo(0, 5, -24, 0); fillOl(ctx, "#5e9f74", lw);
      ctx.fillStyle = "#7dbb84"; for (const [bx, by, br] of [[-12, -26, 7], [8, -32, 6], [14, -14, 6], [-4, -12, 5]]) { circle(ctx, bx, by, br); ctx.fill(); }
      for (const [fx, fy, c] of [[-14, -30, "#ffd1e0"], [10, -36, "#fff4b0"], [16, -16, "#ffd1e0"], [-6, -10, "#d8f0a0"]]) { ctx.fillStyle = c; circle(ctx, fx, fy, 2.5); ctx.fill(); }
      // face
      ctx.beginPath(); ctx.ellipse(0, -40, 9, 8, 0, 0, TAU); fillOl(ctx, "#e8d2b0", 1.5);
      ctx.fillStyle = INK; circle(ctx, -3, -41, 1.3); ctx.fill(); circle(ctx, 3, -41, 1.3); ctx.fill();
      // hat of moss
      ctx.beginPath(); ctx.ellipse(0, -48, 16, 6, 0, 0, TAU); fillOl(ctx, "#3f7a52", lw);
      ctx.beginPath(); ctx.moveTo(-8, -50); ctx.quadraticCurveTo(0, -64, 8, -50); fillOl(ctx, "#4f8d60", lw);
      // lantern staff
      ctx.beginPath(); ctx.moveTo(-20, 2); ctx.lineTo(-22, -54); ol(ctx, 4); ctx.strokeStyle = "#7a5a34"; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-22, -54); ctx.quadraticCurveTo(-30, -58, -30, -50); ol(ctx, 3); ctx.strokeStyle = "#7a5a34"; ctx.lineWidth = 1.5; ctx.stroke();
      circle(ctx, -30, -45, 5 + cast * 2); fillOl(ctx, "#e9ffb0", 1.5);
      break;
    }
    case "grist": {
      // millstone on the back
      circle(ctx, -6, -40, 17); fillOl(ctx, "#a59a8a", lw); circle(ctx, -6, -40, 5); fillOl(ctx, "#6b6258", 1.5);
      ctx.beginPath(); ctx.moveTo(-17, -46); ctx.lineTo(-10, -40); ctx.moveTo(4, -50); ctx.lineTo(-2, -44); ctx.lineWidth = 1.5; ctx.strokeStyle = "#7d7366"; ctx.stroke();
      // legs
      ctx.beginPath(); ctx.rect(-11, -14, 8, 14); fillOl(ctx, "#5c4a38", lw); ctx.beginPath(); ctx.rect(3, -14, 8, 14); fillOl(ctx, "#5c4a38", lw);
      // broad body with an apron
      ctx.beginPath(); ctx.moveTo(-18, -14); ctx.lineTo(-20, -44); ctx.quadraticCurveTo(0, -52, 20, -44); ctx.lineTo(18, -14); ctx.closePath(); fillOl(ctx, "#9a7f63", lw);
      ctx.beginPath(); ctx.moveTo(-10, -14); ctx.lineTo(-8, -36); ctx.lineTo(8, -36); ctx.lineTo(10, -14); ctx.closePath(); fillOl(ctx, "#e8d8b8", 1.5);
      // head with a flour cap
      circle(ctx, 0, -56, 9); fillOl(ctx, "#e1b98e", lw);
      ctx.beginPath(); ctx.ellipse(0, -63, 11, 5, 0, Math.PI, TAU); fillOl(ctx, "#f4efe4", 1.5);
      ctx.fillStyle = INK; circle(ctx, 3, -56, 1.4); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-4, -51); ctx.quadraticCurveTo(0, -48, 5, -51); ctx.lineWidth = 2; ctx.strokeStyle = "#8a5a3a"; ctx.stroke();
      // fists
      circle(ctx, 22 + cast * 6, -28, 6); fillOl(ctx, "#e1b98e", lw); circle(ctx, -22, -28, 6); fillOl(ctx, "#e1b98e", lw);
      break;
    }
    case "vesper": {
      // wings behind
      const flap = Math.sin((pose.time || 0) * 9) * 0.12;
      for (const sd of [-1, 1]) {
        ctx.save(); ctx.rotate(sd * flap);
        ctx.beginPath(); ctx.moveTo(0, -40); ctx.quadraticCurveTo(sd * 34, -68, sd * 30, -36); ctx.quadraticCurveTo(sd * 28, -18, 0, -28); fillOl(ctx, "#7a6aa8", lw);
        circle(ctx, sd * 20, -44, 5); fillOl(ctx, "#e6d6ff", 1.2); ctx.fillStyle = "#3c2f5c"; circle(ctx, sd * 20, -44, 2); ctx.fill();
        ctx.restore();
      }
      // slim body
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-8, -36); ctx.quadraticCurveTo(0, -42, 8, -36); ctx.lineTo(6, 0); ctx.closePath(); fillOl(ctx, "#3c2f5c", lw);
      ctx.beginPath(); ctx.moveTo(-6, -20); ctx.lineTo(6, -20); ctx.moveTo(-6, -28); ctx.lineTo(6, -28); ctx.lineWidth = 1.5; ctx.strokeStyle = "#9d8cd0"; ctx.stroke();
      // head and antennae
      circle(ctx, 0, -46, 8); fillOl(ctx, "#cdbfe8", lw);
      ctx.fillStyle = "#3c2f5c"; circle(ctx, 3, -46, 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-3, -53); ctx.quadraticCurveTo(-8, -64, -14, -62); ctx.moveTo(3, -53); ctx.quadraticCurveTo(8, -64, 14, -62); ol(ctx, 2.5); ctx.strokeStyle = "#cdbfe8"; ctx.lineWidth = 1; ctx.stroke();
      // dusk blade
      ctx.beginPath(); ctx.moveTo(8, -24); ctx.lineTo(24 + cast * 6, -34); ctx.lineTo(10, -20); ctx.closePath(); fillOl(ctx, "#e6d6ff", 1.5);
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
  ctx.save(); ctx.translate(x, y); shadow(ctx, 0, 0, 40 * s);
  ctx.scale(s, s);
  if (!o.alive) {
    ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(-22, -20); ctx.lineTo(-6, -26); ctx.lineTo(8, -18); ctx.lineTo(20, -24); ctx.lineTo(26, 0); ctx.closePath(); fillOl(ctx, "#a39a8c", 2);
    ctx.restore(); return;
  }
  // a standing stone on a base
  ctx.beginPath(); ctx.ellipse(0, -4, 34, 13, 0, 0, TAU); fillOl(ctx, "#8f8676", 2);
  ctx.beginPath(); ctx.moveTo(-20, -6); ctx.quadraticCurveTo(-26, -70, -12, -104); ctx.quadraticCurveTo(0, -114, 12, -104); ctx.quadraticCurveTo(26, -70, 20, -6); ctx.closePath(); fillOl(ctx, o.tier === 3 ? "#d6ccb8" : "#c9bfaa", 2.4);
  ctx.beginPath(); ctx.moveTo(-14, -14); ctx.quadraticCurveTo(-18, -60, -8, -96); ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255, 255, 255, 0.35)"; ctx.stroke();
  // carved glyph
  ctx.beginPath(); ctx.moveTo(0, -36); ctx.lineTo(0, -76); ctx.moveTo(-8, -66); ctx.lineTo(0, -58); ctx.lineTo(8, -66); ctx.moveTo(-8, -48); ctx.lineTo(0, -40); ctx.lineTo(8, -48);
  ctx.lineWidth = 3; ctx.strokeStyle = t.dark; ctx.stroke();
  // glowing orb on top
  const glow = 0.5 + 0.5 * Math.sin((o.time || 0) * 2 + x);
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(0, -122, 0, 0, -122, 30); g.addColorStop(0, t.light); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.globalAlpha = 0.6 + 0.3 * glow; circle(ctx, 0, -122, 30); ctx.fill();
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  circle(ctx, 0, -122, 10); fillOl(ctx, t.color, 2);
  circle(ctx, -3, -125, 3); ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.fill();
  if (o.shielded) { ctx.beginPath(); ctx.ellipse(0, -60, 42, 70, 0, 0, TAU); ctx.fillStyle = "rgba(220, 240, 255, 0.22)"; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255, 255, 255, 0.7)"; ctx.stroke(); }
  ctx.restore();
}

export function drawHeart(ctx, team, x, y, s, o = {}) {
  const t = TEAMS[team];
  ctx.save(); ctx.translate(x, y); shadow(ctx, 0, 0, 110 * s, 40 * s); ctx.scale(s, s);
  if (!o.alive) { ctx.beginPath(); ctx.ellipse(0, -10, 70, 26, 0, 0, TAU); fillOl(ctx, "#6b4a2b", 3); circle(ctx, 0, -14, 40); ctx.fillStyle = "#8a6a44"; ctx.fill(); ctx.restore(); return; }
  // roots
  ctx.strokeStyle = "#5a3d22"; ctx.lineWidth = 10;
  for (const a of [-2.6, -2.0, -1.1, -0.5, 0.3]) { ctx.beginPath(); ctx.moveTo(0, -20); ctx.quadraticCurveTo(Math.cos(a) * 50, 10, Math.cos(a) * 95, 8 + Math.sin(a) * 8); ctx.stroke(); }
  // trunk
  ctx.beginPath(); ctx.moveTo(-40, 0); ctx.quadraticCurveTo(-30, -80, -26, -150); ctx.lineTo(26, -150); ctx.quadraticCurveTo(30, -80, 40, 0); ctx.closePath(); fillOl(ctx, "#7a5634", 3);
  // glowing heart in the trunk
  const pulse = 0.7 + 0.3 * Math.sin((o.time || 0) * 2.2);
  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(0, -70, 0, 0, -70, 70); g.addColorStop(0, t.light); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.globalAlpha = pulse; circle(ctx, 0, -70, 70); ctx.fill(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  ctx.beginPath(); ctx.ellipse(0, -70, 14, 22, 0, 0, TAU); fillOl(ctx, t.color, 3);
  // canopy
  const leaf = team === 0 ? ["#e8742c", "#f5a640", "#c9531e", "#ffcf6a"] : ["#2f9fae", "#5cc2b8", "#1f7a8c", "#a8e6d8"];
  for (const [cx, cy, cr, k] of [[-70, -170, 60, 0], [70, -170, 60, 2], [0, -220, 75, 1], [-40, -240, 50, 3], [45, -235, 52, 0], [0, -160, 60, 2]]) { circle(ctx, cx, cy, cr); fillOl(ctx, leaf[k], 3); }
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
