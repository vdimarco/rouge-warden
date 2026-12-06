// The Rootfall world renderer: painted ground, y-sorted trees and units, spell light, effects and fog.
import { MAP, TEAMS, HERO_BY_ID } from "./data.js";
import { LANES, TRAILS, RIVER, RIVER_HALF, FOUNTAIN, HEARTWOOD, CAMPS, STAG_PIT } from "./map.js";
import { rng } from "./rng.js";
import { drawHero, drawCreep, drawBeast, drawTower, drawHeart, drawFountain, drawWard, makeTreeSprite, drawTree, nearest, setFxLayers, INK } from "./art.js";
import { PAL } from "./pixels.js";

const TAU = Math.PI * 2;
let CACHE = null;
const FX = {
  thorn: "#a9c24a", bark: "#c49a5a", root: "#7ab84a", overgrowth: "#8cd05a",
  arrow: "#f3dfa2", feather: "#fff4d0", hawk: "#ffe27a", gale: "#d8f4ff",
  ember: "#ff8a2a", ash: "#ff6a2a", flicker: "#ffcf6a", wildfire: "#ff5a1a",
  mend: "#b8ff9a", spore: "#b8d86a", lantern: "#e9ffb0", bloom: "#ffb8d8",
  rush: "#e8d8b8", grind: "#d8ccb4", chaff: "#f6e2a0", landslide: "#b89a6a",
  dart: "#c9b4ff", veil: "#9d8cd0", pounce: "#e6d6ff", mark: "#b07aff",
  seed: "#8a5a2a", spark: "#fff0a8", bolt: "#ffffff", spore2: "#c8f08a",
};
export const fxColor = (fx, team) => (fx === "bolt" ? TEAMS[team]?.light || "#fff" : FX[fx] || "#fff");

export class Renderer {
  constructor(canvas, game, opts = {}) {
    this.c = canvas; this.ctx = this.mainCtx = canvas.getContext("2d"); this.g = game;
    this.cam = { x: 2000, y: 2000, z: 1 }; this.zoomMul = 1;
    this.team = opts.team ?? 0; this.low = !!opts.low;
    this.parts = []; this.texts = []; this.flashes = []; this.rings = []; this.lines = [];
    this.freeze = new Map(); this.lastAtk = new Map(); this.time = 0; this.shake = 0;
    if (CACHE && CACHE.low === this.low) Object.assign(this, CACHE.a);
    else { this.buildGround(); this.buildTrees(); CACHE = { low: this.low, a: { ground: this.ground, gs: this.gs, mini: this.mini, treeSprites: this.treeSprites, trees: this.trees } }; }
    // fog on a grid of 2 art pixels a cell, drawn without smoothing
    this.fog = document.createElement("canvas"); this.fog.width = 16; this.fog.height = 16; this.fctx = this.fog.getContext("2d");
    // effects are drawn into pixel layers: under the units, light over them, and effects over everything
    this.layers = { ground: new PixelLayer(false), light: new PixelLayer(true), top: new PixelLayer(false) };
    this.r = rng(99);
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr);
    // the camera shows about 1500 units across a desktop and 850 across the short side of a phone
    this.baseZ = Math.max(w / 1500, Math.min(w, h) / 850);
  }

  buildGround() {
    const GS = this.low ? 0.32 : 0.5, size = Math.round(MAP * GS);
    const c = document.createElement("canvas"); c.width = size; c.height = size;
    const x = c.getContext("2d"); this.gs = GS; this.ground = c;
    const r = rng(5);
    x.scale(GS, GS);
    // grass, warmer on the Ember side and cooler on the Tide side
    const base = x.createLinearGradient(0, MAP, MAP, 0);
    base.addColorStop(0, "#86b444"); base.addColorStop(0.5, "#78b04a"); base.addColorStop(1, "#62a862");
    x.fillStyle = base; x.fillRect(0, 0, MAP, MAP);
    for (let i = 0; i < 900; i++) {
      const px = r() * MAP, py = r() * MAP, rad = 40 + r() * 160, ember = py > px;
      x.fillStyle = ember ? (r() < 0.5 ? "rgba(196, 190, 90, 0.18)" : "rgba(110, 150, 60, 0.16)") : (r() < 0.5 ? "rgba(90, 170, 150, 0.16)" : "rgba(160, 210, 150, 0.16)");
      x.beginPath(); x.arc(px, py, rad, 0, TAU); x.fill();
    }
    const stroke = (pts, w, color) => { x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) x.lineTo(p[0], p[1]); x.lineWidth = w; x.strokeStyle = color; x.lineCap = "round"; x.lineJoin = "round"; x.stroke(); };
    // jungle trails
    for (const t of TRAILS) { stroke(t, 150, "rgba(170, 150, 90, 0.35)"); stroke(t, 110, "rgba(196, 176, 112, 0.45)"); }
    // river with banks
    // cut earth banks: a dark grass lip, a clay face, then the water
    stroke(RIVER, RIVER_HALF * 2 + 60, "#4f8a30");
    stroke(RIVER, RIVER_HALF * 2 + 44, "#b8743e");
    stroke(RIVER, RIVER_HALF * 2 + 24, "#8a4e28");
    stroke(RIVER, RIVER_HALF * 2, "#3fb8cc");
    stroke(RIVER, RIVER_HALF * 1.3, "#5ccad8");
    stroke(RIVER, RIVER_HALF * 0.6, "#82dde4");
    x.strokeStyle = "rgba(255, 255, 255, 0.6)"; x.lineWidth = 6;
    for (let i = 0; i < 160; i++) { const t = r(), px = RIVER[0][0] + (RIVER[1][0] - RIVER[0][0]) * t, off = (r() - 0.5) * RIVER_HALF * 1.4; x.beginPath(); x.moveTo(px + off * 0.7 - 20, px - off * 0.7 + 20); x.quadraticCurveTo(px + off * 0.7, px - off * 0.7 - 6, px + off * 0.7 + 20, px - off * 0.7 - 20); x.stroke(); }
    // lanes: warm dirt with a darker edge
    for (const k in LANES) { stroke(LANES[k], 310, "#5a9234"); stroke(LANES[k], 276, "#d4b06e"); stroke(LANES[k], 230, "#e2c48a"); stroke(LANES[k], 120, "#e8cf9a"); }
    // ragged grass bites along the lane edges
    x.fillStyle = "#6aa23c";
    for (const k in LANES) for (let i = 0; i < 520; i++) { const p = LANES[k], seg = Math.floor(r() * (p.length - 1)), t = r(); const sx = p[seg + 1][0] - p[seg][0], sy = p[seg + 1][1] - p[seg][1], L = Math.hypot(sx, sy) || 1, side = r() < 0.5 ? -1 : 1; const px = p[seg][0] + sx * t - sy / L * side * 140, py = p[seg][1] + sy * t + sx / L * side * 140; x.beginPath(); x.ellipse(px, py, 10 + r() * 22, 6 + r() * 10, Math.atan2(sy, sx), 0, TAU); x.fill(); }
    x.fillStyle = "rgba(150, 110, 60, 0.35)";
    for (const k in LANES) for (let i = 0; i < 260; i++) { const p = LANES[k], seg = Math.floor(r() * (p.length - 1)), t = r(); const px = p[seg][0] + (p[seg + 1][0] - p[seg][0]) * t + (r() - 0.5) * 220, py = p[seg][1] + (p[seg + 1][1] - p[seg][1]) * t + (r() - 0.5) * 220; x.beginPath(); x.ellipse(px, py, 6 + r() * 8, 4 + r() * 4, r() * 3, 0, TAU); x.fill(); }
    // bases: stone plazas
    for (let t = 0; t < 2; t++) {
      const [hx, hy] = HEARTWOOD[t], [fx, fy] = FOUNTAIN[t], tc = TEAMS[t];
      for (const [cx, cy, rad] of [[hx, hy, 560], [fx, fy, 420]]) {
        x.beginPath(); x.arc(cx, cy, rad + 24, 0, TAU); x.fillStyle = "rgba(100, 90, 70, 0.35)"; x.fill();
        x.beginPath(); x.arc(cx, cy, rad, 0, TAU); x.fillStyle = "#ddd0b2"; x.fill();
        x.strokeStyle = "rgba(150, 130, 100, 0.5)"; x.lineWidth = 4;
        for (let ring = 120; ring < rad; ring += 110) { x.beginPath(); x.arc(cx, cy, ring, 0, TAU); x.stroke(); }
        for (let a = 0; a < 16; a++) { x.beginPath(); x.moveTo(cx + Math.cos(a / 16 * TAU) * 120, cy + Math.sin(a / 16 * TAU) * 120); x.lineTo(cx + Math.cos(a / 16 * TAU) * rad, cy + Math.sin(a / 16 * TAU) * rad); x.stroke(); }
      }
      x.beginPath(); x.arc(fx, fy, 700, 0, TAU); x.setLineDash([30, 30]); x.lineWidth = 8; x.strokeStyle = tc.color + "88"; x.stroke(); x.setLineDash([]);
    }
    // camps and the stag pit
    for (const cmp of CAMPS) {
      const [cx, cy] = cmp.at, rad = cmp.kind === "stag" ? 260 : 160;
      x.beginPath(); x.arc(cx, cy, rad, 0, TAU); x.fillStyle = cmp.kind === "stag" ? "#b9d6a8" : "rgba(170, 150, 100, 0.45)"; x.fill();
      for (let i = 0; i < (cmp.kind === "stag" ? 14 : 7); i++) { const a = i / (cmp.kind === "stag" ? 14 : 7) * TAU; x.beginPath(); x.ellipse(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, 22, 15, a, 0, TAU); x.fillStyle = "#b5ab98"; x.fill(); x.lineWidth = 5; x.strokeStyle = INK; x.stroke(); }
    }
    // flowers and tufts
    for (let i = 0; i < 3500; i++) {
      const px = r() * MAP, py = r() * MAP, ember = py > px;
      if (r() < 0.6) { x.strokeStyle = ember ? "rgba(70, 110, 30, 0.6)" : "rgba(40, 110, 70, 0.6)"; x.lineWidth = 4; x.beginPath(); x.moveTo(px, py); x.lineTo(px - 6, py - 14); x.moveTo(px, py); x.lineTo(px + 6, py - 14); x.stroke(); }
      else { x.fillStyle = ember ? ["#ffb03a", "#f07a2a", "#fff0c0"][i % 3] : ["#ff9a3a", "#bfe8ff", "#fff0c0"][i % 3]; x.beginPath(); x.arc(px, py, 6, 0, TAU); x.fill(); x.fillStyle = "rgba(43, 29, 20, 0.5)"; x.beginPath(); x.arc(px, py, 2, 0, TAU); x.fill(); }
    }
    // pixel art: every ground pixel snaps to the Endesga 32 palette, with a small ordered (Bayer 4x4) dither so the
    // painted blends turn into pixel texture instead of bands
    pixelPalette(x, size);
    // a small copy for the minimap
    const m = document.createElement("canvas"); m.width = 256; m.height = 256; m.getContext("2d").drawImage(c, 0, 0, 256, 256); this.mini = m;
  }

  buildTrees() {
    const px = this.low ? 96 : 150;
    this.treeSprites = [0, 1].map((side) => [0, 1, 2, 3].map((v) => makeTreeSprite(side, v, px)));
    this.trees = this.g.map.trees.slice().sort((a, b) => a.y - b.y);
    // draw the trees into the minimap too
    const m = this.mini.getContext("2d");
    for (const t of this.trees) { m.fillStyle = t.side === 0 ? "#c9733a" : "#2f8f7e"; m.fillRect(t.x / MAP * 256 - 1.5, t.y / MAP * 256 - 1.5, 3, 3); }
  }

  // ------------------------------------------------------------ events become effects
  consume(events) {
    const g = this.g;
    for (const e of events) {
      switch (e.t) {
        case "hit": {
          const u = g.byId.get(e.id);
          if (e.attack && u && u.kind !== "tower" && u.kind !== "heart") { const src = g.byId.get(e.src); if (src && (src.kind === "hero" || u.kind === "hero")) this.freeze.set(e.id, { until: this.time + 0.06, x: u.x, y: u.y }); }
          if (this.visible(e.x, e.y)) this.burst(e.x, e.y - 24, e.type === "magic" ? "#ffe9a8" : "#fff6e0", e.attack ? 4 : 6, 140);
          break;
        }
        case "attack": this.lastAtk.set(e.id, this.time); break;
        case "death": {
          const color = e.kind === "hero" ? TEAMS[e.team]?.color : e.team === 0 ? "#e8742c" : e.team === 1 ? "#2f9fae" : "#a9c24a";
          if (this.visible(e.x, e.y)) { this.burst(e.x, e.y - 20, color || "#ccc", e.kind === "hero" || e.kind === "tower" ? 26 : 10, 220, true); if (e.kind === "tower" || e.kind === "heart") { this.shake = 14; this.rings.push({ x: e.x, y: e.y, r0: 40, r1: 420, t: 0, d: 0.8, color: "#fff4d0" }); } }
          break;
        }
        case "gold": if (this.g.playerHero && e.id === this.g.playerHero.id && e.reason !== "tower") this.texts.push({ x: e.x, y: e.y - 50, s: "+" + e.amt, color: "#ffd84a", t: 0, d: 1.1 }); break;
        case "deny": if (this.visible(e.x, e.y)) this.texts.push({ x: e.x, y: e.y - 50, s: "!", color: "#ffffff", t: 0, d: 0.9 }); break;
        case "level": if (this.visible(e.x, e.y)) { this.rings.push({ x: e.x, y: e.y, r0: 10, r1: 120, t: 0, d: 0.6, color: "#fff2a0" }); this.burst(e.x, e.y - 30, "#fff2a0", 14, 160); } break;
        case "cast": this.castFx(e); break;
        case "spellHit": if (this.visible(e.x, e.y)) this.burst(e.x, e.y - 24, fxColor(e.fx), 10, 200); break;
        case "burst": this.rings.push({ x: e.x, y: e.y, r0: e.radius * 0.3, r1: e.radius, t: 0, d: 0.45, color: fxColor(e.fx), fill: true }); this.flashes.push({ x: e.x, y: e.y, r: e.radius * 1.6, color: fxColor(e.fx), t: 0, d: 0.5 }); this.burst(e.x, e.y, fxColor(e.fx), 30, 340); if (e.fx === "wildfire") this.shake = 10; break;
        case "blink": this.burst(e.x, e.y - 24, "#fff6d0", 12, 160); this.burst(e.tx, e.ty - 24, "#fff6d0", 12, 160); this.lines.push({ x: e.x, y: e.y, x2: e.tx, y2: e.ty, t: 0, d: 0.25, color: "#fff6d0", w: 30 }); break;
        case "projHit": if (this.visible(e.x, e.y)) this.burst(e.x, e.y - 24, fxColor(e.fx), e.fx === "bolt" ? 8 : 5, 160); break;
        case "markBurst": this.rings.push({ x: e.x, y: e.y, r0: 10, r1: 160, t: 0, d: 0.5, color: "#b07aff", fill: true }); this.burst(e.x, e.y - 30, "#c9a4ff", 24, 260); break;
        case "heal": this.burst(e.x, e.y - 30, "#b8ff9a", 12, 120); break;
        case "recallDone": this.burst(e.x, e.y - 30, "#fff6d0", 20, 200); this.burst(e.tx, e.ty - 30, "#fff6d0", 20, 200); break;
        case "shield": if (Math.random() < 0.3) this.texts.push({ x: e.x, y: e.y - 140, s: "Protected", color: "#e6f4ff", t: 0, d: 0.8, small: true }); break;
        case "stag": this.rings.push({ x: STAG_PIT[0], y: STAG_PIT[1], r0: 50, r1: 600, t: 0, d: 1, color: "#d8f0a0" }); break;
      }
    }
  }

  castFx(e) {
    const c = fxColor(e.fx);
    if (e.kind === "cone") this.rings.push({ x: e.x, y: e.y, r0: 40, r1: e.fx === "landslide" ? 560 : 380, t: 0, d: 0.35, color: c, fill: true, ang: e.ang, spread: e.fx === "landslide" ? 1.6 : 1.1 });
    else if (e.kind === "nova") this.rings.push({ x: e.x, y: e.y, r0: 20, r1: e.fx === "bloom" ? 950 : e.fx === "lantern" ? 700 : e.fx === "grind" ? 290 : 470, t: 0, d: 0.45, color: c, fill: e.fx !== "bloom" && e.fx !== "lantern" });
    else if (e.kind === "buff") this.rings.push({ x: e.x, y: e.y, r0: 10, r1: 90, t: 0, d: 0.4, color: c });
    if (e.kind !== "buff") this.flashes.push({ x: e.x, y: e.y, r: 260, color: c, t: 0, d: 0.35 });
  }

  burst(x, y, color, n, speed, leaves) {
    if (this.low) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = speed * (0.3 + Math.random() * 0.7);
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - speed * 0.3, t: 0, d: 0.35 + Math.random() * 0.4, color, s: leaves ? 6 + Math.random() * 5 : 3 + Math.random() * 3, leaf: !!leaves, rot: Math.random() * TAU });
    }
    if (this.parts.length > 900) this.parts.splice(0, this.parts.length - 900);
  }

  visible(x, y) {
    const g = this.g, team = this.team;
    for (const u of g.units) if (u.alive && u.team === team && u.vision && Math.abs(u.x - x) < u.vision && Math.abs(u.y - y) < u.vision && Math.hypot(u.x - x, u.y - y) < u.vision) return true;
    return false;
  }

  // ------------------------------------------------------------ drawing
  toScreen(x, y) { return [(x - this.cam.x) * this.cam.z + this.w / 2, (y - this.cam.y) * this.cam.z + this.h / 2]; }
  toWorld(sx, sy) { return [(sx - this.w / 2) / this.cam.z + this.cam.x, (sy - this.h / 2) / this.cam.z + this.cam.y]; }

  draw(alpha, dt, ui = {}) {
    const main = this.ctx = this.mainCtx, g = this.g, cam = this.cam;
    let ctx = main;
    this.time += dt;
    // one art pixel is 2 world units: snap the zoom so it covers a whole number of device pixels
    const n = Math.max(1, Math.round(this.baseZ * this.zoomMul * 2 * this.dpr));
    cam.z = n / (2 * this.dpr);
    const halfW = this.w / 2 / cam.z, halfH = this.h / 2 / cam.z;
    cam.x = halfW * 2 >= MAP ? MAP / 2 : Math.max(halfW, Math.min(MAP - halfW, cam.x));
    cam.y = halfH * 2 >= MAP ? MAP / 2 : Math.max(halfH - 60, Math.min(MAP - halfH + 140, cam.y));
    let sx = 0, sy = 0;
    if (this.shake > 0) { sx = (Math.random() - 0.5) * this.shake; sy = (Math.random() - 0.5) * this.shake; this.shake = Math.max(0, this.shake - dt * 40); }
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = "#6f9a54"; ctx.fillRect(0, 0, this.w, this.h);
    ctx.save();
    const Z = cam.z * this.dpr, OX = Math.round((this.w / 2 + sx) * this.dpr - cam.x * Z), OY = Math.round((this.h / 2 + sy) * this.dpr - cam.y * Z);
    ctx.setTransform(Z, 0, 0, Z, OX, OY);
    this.pxN = n; this.org = [OX, OY];
    const GL = this.layers.ground, LL = this.layers.light, TL = this.layers.top;
    for (const L of Object.values(this.layers)) L.begin(this);
    setFxLayers({ light: LL, top: TL });
    const vx0 = cam.x - halfW - 160, vx1 = cam.x + halfW + 160, vy0 = cam.y - halfH - 160, vy1 = cam.y + halfH + 260;
    // ground
    const gs = this.gs;
    const gx0 = Math.max(0, vx0), gy0 = Math.max(0, vy0), gx1 = Math.min(MAP, vx1), gy1 = Math.min(MAP, vy1);
    ctx.imageSmoothingEnabled = gs < 0.5;
    if (gx1 > gx0 && gy1 > gy0) ctx.drawImage(this.ground, gx0 * gs, gy0 * gs, (gx1 - gx0) * gs, (gy1 - gy0) * gs, gx0, gy0, gx1 - gx0, gy1 - gy0);
    // river shimmer: short pixel dashes drifting down the river
    this.shimmer(ctx, vx0, vy0, vx1, vy1);

    const lerp = (u) => { const f = this.freeze.get(u.id); if (f && f.until > this.time) return [f.x, f.y]; return [u.px + (u.x - u.px) * alpha, u.py + (u.y - u.py) * alpha]; };
    const seen = (u) => u.seen[this.team] || u.team === this.team;

    // ground marks: zones, telegraphs, selection (pixel layer under the units)
    ctx = this.ctx = GL.x; this.cur = GL;
    for (const z of g.zones) {
      if (z.team !== this.team && !this.visible(z.x, z.y)) continue;
      GL.mark(z.x, z.y, z.radius + 10);
      const c = fxColor(z.fx);
      if (z.kind === "field") {
        ctx.globalAlpha = 0.3 + 0.1 * Math.sin(this.time * 8); ctx.fillStyle = "#5a4a40"; ctx.beginPath(); ctx.arc(z.x, z.y, z.radius, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1; ctx.strokeStyle = c; ctx.lineWidth = 6; ctx.stroke();
        if (Math.random() < 0.6) this.parts.push({ x: z.x + (Math.random() - 0.5) * z.radius * 1.4, y: z.y + (Math.random() - 0.5) * z.radius * 1.4, vx: 0, vy: -60, t: 0, d: 0.7, color: "#ff8a3a", s: 4 });
      } else {
        const k = 1 - z.t / z.total;
        ctx.globalAlpha = 0.18; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(z.x, z.y, z.radius, 0, TAU); ctx.fill();
        ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(z.x, z.y, z.radius * k, 0, TAU); ctx.fill();
        ctx.globalAlpha = 0.9; ctx.strokeStyle = c; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(z.x, z.y, z.radius, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
      }
    }
    if (ui.aim) { GL.mark(cam.x, cam.y, Math.max(halfW, halfH) + 200); this.drawAim(ui.aim); }
    if (ui.moveMark && this.time - ui.moveMark.t < 0.5) { GL.mark(ui.moveMark.x, ui.moveMark.y, 40); const k = (this.time - ui.moveMark.t) / 0.5; ctx.strokeStyle = ui.moveMark.attack ? "#ff6a4a" : "#9fffb0"; ctx.lineWidth = 5; ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.ellipse(ui.moveMark.x, ui.moveMark.y, 30 * (1 - k * 0.5), 14 * (1 - k * 0.5), 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }

    GL.end(main);
    // the light of spells and projectiles, sliding over the ground (additive pixel layer)
    ctx = this.ctx = LL.x; this.cur = LL;
    ctx.globalCompositeOperation = "lighter";
    for (const p of g.projectiles) { if (!this.visible(p.x, p.y) && p.team !== this.team) continue; this.pool(p.x, p.y + 20, p.kind === "attack" ? 70 : 150, fxColor(p.fx, p.team), p.kind === "attack" ? 0.25 : 0.5); }
    for (const f of this.flashes) { const k = f.t / f.d; this.pool(f.x, f.y, f.r * (0.6 + k * 0.4), f.color, 0.55 * (1 - k)); }
    for (const z of g.zones) if (z.kind === "field") this.pool(z.x, z.y, z.radius * 1.5, "#ff6a2a", 0.3);
    for (const u of g.units) if (u.alive && u.cast && u.cast.t > 0 && seen(u)) { const [x, y] = lerp(u); this.pool(x, y, 160, fxColor(u.def.abilities[u.cast.slot].fx), 0.45); }
    ctx = this.ctx = main;

    // y-sorted world: trees, units, buildings
    const list = [];
    for (const t of this.trees) if (t.x > vx0 && t.x < vx1 && t.y > vy0 && t.y < vy1 + 100) list.push({ y: t.y, tree: t });
    for (const u of g.units) {
      if (u.x < vx0 - 200 || u.x > vx1 + 200 || u.y < vy0 - 100 || u.y > vy1 + 300) continue;
      if (!u.alive && u.kind !== "tower" && u.kind !== "heart") { if (g.t - (u.deathT || 0) > 1.2 || u.kind === "hero") continue; }
      if (u.alive && !seen(u)) continue;
      list.push({ y: u.y, u });
    }
    list.sort((a, b) => a.y - b.y);
    const ph = g.playerHero;
    for (const it of list) {
      if (it.tree) {
        const t = it.tree;
        // see-through when a hero walks behind it
        let fade = false; if (ph && ph.alive && Math.abs(ph.x - t.x) < 60 && ph.y < t.y && t.y - ph.y < 150) fade = true;
        if (fade) ctx.globalAlpha = 0.45;
        drawTree(ctx, t.side, t.v, t.r, t.x, t.y);
        if (fade) ctx.globalAlpha = 1;
        continue;
      }
      this.drawUnit(it.u, lerp(it.u));
    }
    // projectiles, rings, lines and particles over the units (pixel layer)
    ctx = this.ctx = TL.x; this.cur = TL;
    for (const p of g.projectiles) { if (!this.visible(p.x, p.y) && p.team !== this.team) continue; TL.mark(p.x, p.y - 30, p.fx === "gale" ? Math.max(70, p.width) : 70); this.drawProj(p); }
    // rings, lines, particles
    for (const r of this.rings) {
      const k = r.t / r.d, rad = r.r0 + (r.r1 - r.r0) * (1 - (1 - k) * (1 - k)); TL.mark(r.x, r.y, rad + 12);
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = r.color; ctx.lineWidth = 8 * (1 - k) + 2;
      ctx.beginPath();
      if (r.ang !== undefined) { ctx.moveTo(r.x, r.y); ctx.arc(r.x, r.y, rad, r.ang - r.spread / 2, r.ang + r.spread / 2); ctx.closePath(); }
      else ctx.arc(r.x, r.y, rad, 0, TAU);
      if (r.fill) { ctx.fillStyle = r.color; ctx.globalAlpha = 0.28 * (1 - k); ctx.fill(); ctx.globalAlpha = 1 - k; }
      ctx.stroke(); ctx.globalAlpha = 1;
    }
    for (const l of this.lines) { const k = l.t / l.d; TL.mark(l.x, l.y - 30, l.w); TL.mark(l.x2, l.y2 - 30, l.w); ctx.globalAlpha = 0.5 * (1 - k); ctx.strokeStyle = l.color; ctx.lineWidth = l.w * (1 - k); ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(l.x, l.y - 30); ctx.lineTo(l.x2, l.y2 - 30); ctx.stroke(); ctx.globalAlpha = 1; }
    for (const p of this.parts) {
      const k = p.t / p.d; ctx.globalAlpha = 1 - k; ctx.fillStyle = p.color; TL.mark(p.x, p.y, p.s + 2);
      if (p.leaf) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + p.t * 6); ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * 0.5, 0, 0, TAU); ctx.fill(); ctx.restore(); }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, TAU); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    ctx = this.ctx = main;
    LL.end(main); TL.end(main);
    setFxLayers(null);
    // fog of war: a pale veil, cut away where the team can see
    this.drawFog(cam.x - halfW - 8, cam.y - halfH - 8, cam.x + halfW + 8, cam.y + halfH + 8);
    // floating text above the fog, in a pixel layer of its own
    GL.begin(this); ctx = this.ctx = GL.x;
    ctx.textAlign = "center"; ctx.font = "800 30px 'Trebuchet MS', system-ui, sans-serif";
    for (const t of this.texts) { const k = t.t / t.d; GL.mark(t.x, t.y - k * 50 - 12, 120); ctx.globalAlpha = 1 - k * k; ctx.font = `800 ${t.small ? 22 : 30}px 'Trebuchet MS', system-ui, sans-serif`; ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.strokeText(t.s, t.x, t.y - k * 50); ctx.fillStyle = t.color; ctx.fillText(t.s, t.x, t.y - k * 50); }
    ctx.globalAlpha = 1;
    ctx = this.ctx = main; GL.end(main);
    ctx.restore();
    this.tickFx(dt);
  }

  pool(x, y, r, color, a) {
    if (this.cur) this.cur.mark(x, y, r);
    const ctx = this.ctx, g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = a; ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  }

  drawAim(a) {
    const ctx = this.ctx;
    ctx.save(); ctx.globalAlpha = 0.55; ctx.strokeStyle = "#fffbe8"; ctx.fillStyle = "rgba(255, 251, 232, 0.18)"; ctx.lineWidth = 5; ctx.setLineDash([18, 12]);
    if (a.range && a.range < 5000) { ctx.beginPath(); ctx.arc(a.x, a.y, a.range, 0, TAU); ctx.stroke(); }
    ctx.setLineDash([]);
    if (a.kind === "line") { const ang = Math.atan2(a.ty - a.y, a.tx - a.x); ctx.translate(a.x, a.y); ctx.rotate(ang); ctx.beginPath(); ctx.rect(0, -a.width / 2, a.range, a.width); ctx.fill(); ctx.stroke(); }
    else if (a.kind === "cone") { const ang = Math.atan2(a.ty - a.y, a.tx - a.x); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.arc(a.x, a.y, a.range, ang - a.angle / 2, ang + a.angle / 2); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else if (a.kind === "nova") { ctx.beginPath(); ctx.arc(a.x, a.y, a.radius, 0, TAU); ctx.fill(); ctx.stroke(); }
    else if (a.radius) { ctx.beginPath(); ctx.arc(a.tx, a.ty, a.radius, 0, TAU); ctx.fill(); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(a.tx, a.ty, 40, 0, TAU); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }

  drawUnit(u, [x, y]) {
    const ctx = this.ctx, g = this.g, time = this.time;
    const walk = u.moving || Math.hypot(u.x - u.px, u.y - u.py) > 0.5;
    const flip = Math.cos(u.facing) < 0;
    // wind-up pulls back, the release lunges, then the unit recovers
    let lunge = 0;
    if (u.atk && u.atk.total) lunge = -6 * (1 - u.atk.wind / u.atk.total);
    const la = this.lastAtk.get(u.id); if (la !== undefined && time - la < 0.2) lunge = 10 * (1 - (time - la) / 0.2);
    lunge *= flip ? -1 : 1;
    const bob = walk ? Math.abs(Math.sin(time * 11 + u.id)) * 4 : Math.sin(time * 2 + u.id) * 0.8;
    const hit = g.t - u.hitT < 0.09 && u.alive;
    const castK = u.cast && u.cast.t > 0 ? 1 : 0;
    const pose = { bob, lunge, flip, walk, time: time + u.id * 0.37, cast: castK };
    const sz = u.kind === "hero" ? 1.15 : 1;
    if (hit && !this.low) ctx.filter = "brightness(1.9)";
    const invis = u.alive && g.has(u, "invis");
    if (invis) ctx.globalAlpha = 0.4;
    switch (u.kind) {
      case "hero": drawHero(ctx, u.def.id, u.team, x, y, sz, pose); break;
      case "creep": drawCreep(ctx, u.team, u.sub, x, y, 1, pose); break;
      case "neutral": drawBeast(ctx, u.sub, x, y, u.sub === "stag" ? 1.3 : 1, pose); break;
      case "tower": drawTower(ctx, u.team, x, y, u.tier === 3 ? 1.1 : 1, { alive: u.alive, tier: u.tier, time, shielded: u.alive && g.protectedNow(u) && g.t - u.hitT < 0.6 }); break;
      case "heart": drawHeart(ctx, u.team, x, y, 1, { alive: u.alive, time }); break;
      case "fountain": drawFountain(ctx, u.team, x, y, 1, time); break;
      case "ward": drawWard(ctx, u.team, x, y, 1.2, time); break;
    }
    ctx.filter = "none"; ctx.globalAlpha = 1;
    if (!u.alive) return;
    // states: drawn in the top pixel layer
    const TL = this.layers.top; let fxc = TL.x; TL.mark(x, y - 40, 70);
    if (g.has(u, "stun")) { for (let i = 0; i < 3; i++) { const a = time * 5 + i * 2.1; fxc.fillStyle = "#ffe27a"; fxc.beginPath(); fxc.arc(x + Math.cos(a) * 18, y - 78 + Math.sin(a) * 6, 4, 0, TAU); fxc.fill(); } }
    else if (g.has(u, "root")) { fxc.strokeStyle = "#5e8a2a"; fxc.lineWidth = 5; for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; fxc.beginPath(); fxc.moveTo(x + Math.cos(a) * 26, y + Math.sin(a) * 10); fxc.quadraticCurveTo(x + Math.cos(a) * 10, y - 30, x + Math.cos(a) * 4, y - 20); fxc.stroke(); } }
    if (g.has(u, "slow")) { fxc.fillStyle = "rgba(160, 200, 255, 0.35)"; fxc.beginPath(); fxc.ellipse(x, y, 26, 10, 0, 0, TAU); fxc.fill(); }
    if (u.shield > 0) { fxc.strokeStyle = "rgba(255, 236, 170, 0.8)"; fxc.lineWidth = 3; fxc.beginPath(); fxc.ellipse(x, y - 34, 32, 44, 0, 0, TAU); fxc.stroke(); }
    const mark = g.has(u, "mark"); if (mark) { fxc.strokeStyle = "#b07aff"; fxc.lineWidth = 4; fxc.beginPath(); fxc.arc(x, y - 40, 30 + Math.sin(time * 12) * 3, 0, TAU); fxc.stroke(); }
    if (g.has(u, "blessing")) { { const L = this.layers.light, c0 = this.ctx; this.ctx = L.x; L.mark(x, y, 60); this.pool(x, y, 60, "#d8f0a0", 0.35); this.ctx = c0; } }
    if (u.recall) { const k = 1 - u.recall.t / 4; fxc.strokeStyle = "#fff6d0"; fxc.lineWidth = 4; fxc.beginPath(); fxc.arc(x, y - 30, 46, -Math.PI / 2, -Math.PI / 2 + k * TAU); fxc.stroke(); }
    // health bars
    if (u.kind === "fountain") return;
    const big = u.kind === "heart" ? 160 : u.kind === "tower" ? 90 : u.kind === "hero" ? 76 : u.sub === "stag" ? 90 : 44;
    const top = u.kind === "heart" ? 330 : u.kind === "tower" ? 150 : u.kind === "hero" ? 100 : u.sub === "stag" ? 130 : u.sub === "troll" ? 76 : 52;
    // bars sit on the art pixel grid (2 world units), so their edges stay sharp
    const bx = Math.round((x - big / 2) / 2) * 2, by = Math.round((y - top) / 2) * 2, bh = u.kind === "hero" ? 10 : 8;
    const ally = u.team === this.team, col = u.team === 2 ? "#e8d070" : ally ? "#6ad06a" : "#e85a4a";
    if (u.kind !== "hero" && u.hp >= u.maxHp && u.kind !== "heart") return;
    ctx.fillStyle = INK; ctx.fillRect(bx - 2, by - 2, big + 4, bh + 4);
    ctx.fillStyle = "#3a2a20"; ctx.fillRect(bx, by, big, bh);
    ctx.fillStyle = col; ctx.fillRect(bx, by, big * Math.max(0, u.hp / u.maxHp), bh);
    if (u.shield > 0) { ctx.fillStyle = "#fff2c0"; ctx.fillRect(bx, by, Math.min(big, big * u.shield / u.maxHp), 3); }
    if (u.kind === "hero") {
      ctx.fillStyle = "#3a5aa8"; ctx.fillRect(bx, by + bh + 2, big * (u.maxMana ? u.mana / u.maxMana : 0), 4);
      ctx.fillStyle = INK; ctx.fillRect(bx - 22, by - 3, 20, 16); ctx.fillStyle = TEAMS[u.team].light; ctx.font = "800 13px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText(u.level, bx - 12, by + 10);
      if (u.player) { ctx.fillStyle = "#fffbe8"; ctx.beginPath(); ctx.moveTo(x, by - 6); ctx.lineTo(x - 7, by - 16); ctx.lineTo(x + 7, by - 16); ctx.fill(); }
    }
  }

  drawProj(p) {
    const ctx = this.ctx, c = fxColor(p.fx, p.team);
    let x = p.x, y = p.y - 30;
    let ang = p.dx !== undefined ? Math.atan2(p.dy, p.dx) : 0;
    if (p.kind !== "line") { const t = this.g.byId.get(p.target); if (t) ang = Math.atan2(t.y - 20 - p.y, t.x - p.x); }
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    if (p.fx === "arrow" || p.fx === "dart") {
      ctx.strokeStyle = INK; ctx.lineWidth = p.kind === "line" ? 7 : 4; ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(10, 0); ctx.stroke();
      ctx.strokeStyle = c; ctx.lineWidth = p.kind === "line" ? 4 : 2; ctx.stroke();
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(6, -6); ctx.lineTo(6, 6); ctx.fill();
    } else if (p.fx === "gale") {
      ctx.globalAlpha = 0.5; ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, 0, 60, p.width / 2, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(-30, i * p.width / 6); ctx.lineTo(30, i * p.width / 6); ctx.stroke(); }
    } else if (p.fx === "root") {
      ctx.strokeStyle = "#5e8a2a"; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-30, 0); ctx.quadraticCurveTo(-15, Math.sin(this.time * 30) * 8, 0, 0); ctx.stroke();
      ctx.fillStyle = "#a9c24a"; ctx.beginPath(); ctx.arc(4, 0, 9, 0, TAU); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    } else {
      const r = p.fx === "bolt" ? 9 : p.fx === "seed" ? 5 : 8;
      ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = c; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(0, 0, r * 2.4, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      if (p.fx === "ember" && Math.random() < 0.5) this.parts.push({ x: p.x, y: p.y - 30, vx: (Math.random() - 0.5) * 40, vy: -40, t: 0, d: 0.4, color: "#ffb347", s: 4 });
    }
    ctx.restore();
  }

  drawFog(vx0, vy0, vx1, vy1) {
    // hard-edged cells of 2 art pixels (4 world units), only over the view: a pale veil, a half cut at the edge of
    // sight, a full cut inside it
    // the veil is rebuilt at most ten times a second, over the view and a margin, and drawn every frame
    const f = this.fctx, g = this.g, fc = this.fogAt;
    const inside = fc && vx0 >= fc[0] * 4 && vy0 >= fc[1] * 4 && vx1 <= fc[2] * 4 && vy1 <= fc[3] * 4;
    if (!inside || this.time - fc[4] > 0.1 || this.time < fc[4]) this.buildFog(vx0 - 300, vy0 - 300, vx1 + 300, vy1 + 300);
    // draw only the cells in view
    const [cx0, cy0] = this.fogAt;
    const sx0 = Math.max(cx0, Math.floor(vx0 / 4)), sy0 = Math.max(cy0, Math.floor(vy0 / 4)), sx1 = Math.min(this.fogAt[2], Math.ceil(vx1 / 4)), sy1 = Math.min(this.fogAt[3], Math.ceil(vy1 / 4));
    if (sx1 <= sx0 || sy1 <= sy0) return;
    const ctx = this.ctx; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.fog, sx0 - cx0, sy0 - cy0, sx1 - sx0, sy1 - sy0, sx0 * 4, sy0 * 4, (sx1 - sx0) * 4, (sy1 - sy0) * 4);
  }

  buildFog(vx0, vy0, vx1, vy1) {
    const f = this.fctx, g = this.g;
    const cx0 = Math.max(0, Math.floor(vx0 / 4)), cy0 = Math.max(0, Math.floor(vy0 / 4)), cx1 = Math.min(MAP / 4, Math.ceil(vx1 / 4)), cy1 = Math.min(MAP / 4, Math.ceil(vy1 / 4));
    const W = cx1 - cx0, H = cy1 - cy0; this.fogAt = [cx0, cy0, cx1, cy1, this.time]; if (W <= 0 || H <= 0) return;
    if (this.fog.width < W || this.fog.height < H) { this.fog.width = Math.max(W, this.fog.width); this.fog.height = Math.max(H, this.fog.height); }
    f.setTransform(1, 0, 0, 1, 0, 0); f.globalCompositeOperation = "source-over"; f.clearRect(0, 0, W, H);
    f.fillStyle = "rgba(192, 203, 220, 0.62)"; f.fillRect(0, 0, W, H);
    f.setTransform(0.25, 0, 0, 0.25, -cx0, -cy0);
    f.globalCompositeOperation = "destination-out";
    for (const [alpha, mul] of [[0.5, 1], [1, 0.86]]) {
      f.fillStyle = `rgba(0,0,0,${alpha})`;
      for (const u of g.units) {
        if (!u.alive || u.team !== this.team || !u.vision) continue;
        if (u.x + u.vision < vx0 || u.x - u.vision > vx1 || u.y + u.vision < vy0 || u.y - u.vision > vy1) continue;
        f.beginPath(); f.arc(u.x, u.y, u.vision * mul, 0, TAU); f.fill();
      }
    }
    f.globalCompositeOperation = "source-over";
  }

  shimmer(ctx, vx0, vy0, vx1, vy1) {
    ctx.save(); ctx.globalAlpha = 0.3; ctx.fillStyle = "#ffffff";
    const ph = (this.time * 60) % 130;
    for (const [ox, oy] of [[30, -30], [-40, 40]]) {
      const x0 = RIVER[0][0] + ox, y0 = RIVER[0][1] + oy, x1 = RIVER[1][0] + ox, y1 = RIVER[1][1] + oy, L = Math.hypot(x1 - x0, y1 - y0);
      for (let s0 = ph; s0 < L; s0 += 130) for (let q = 0; q < 40; q += 2) {
        const t = (s0 + q) / L; if (t > 1) break;
        const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; if (x < vx0 || x > vx1 || y < vy0 || y > vy1) continue;
        ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, 4, 4);
      }
    }
    ctx.restore();
  }

  tickFx(dt) {
    for (const p of this.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.vx *= 0.96; }
    this.parts = this.parts.filter((p) => p.t < p.d);
    for (const a of [this.texts, this.rings, this.flashes, this.lines]) for (const e of a) e.t += dt;
    this.texts = this.texts.filter((e) => e.t < e.d); this.rings = this.rings.filter((e) => e.t < e.d); this.flashes = this.flashes.filter((e) => e.t < e.d); this.lines = this.lines.filter((e) => e.t < e.d);
    if (this.freeze.size > 40) for (const [id, f] of this.freeze) if (f.until < this.time) this.freeze.delete(id);
  }

  // the minimap: ground, buildings, units the team can see, the camera frame
  drawMini(mc, size, dpr) {
    const m = mc.getContext("2d"), g = this.g, k = size / MAP;
    m.setTransform(dpr, 0, 0, dpr, 0, 0);
    m.drawImage(this.mini, 0, 0, size, size);
    const f = this.fog; m.globalAlpha = 0.9; m.drawImage(f, 0, 0, size, size); m.globalAlpha = 1;
    for (const u of g.units) {
      if (!u.alive && u.kind !== "heart") continue;
      if (u.alive && !u.seen[this.team] && u.team !== this.team) continue;
      const x = u.x * k, y = u.y * k;
      const col = u.team === 2 ? "#e8d070" : u.team === this.team ? (u.team === 0 ? "#ff9a4a" : "#3fc6d6") : (u.team === 0 ? "#ff5a2a" : "#1aa0c0");
      if (u.kind === "hero") { m.fillStyle = INK; m.beginPath(); m.arc(x, y, 5.5, 0, TAU); m.fill(); m.fillStyle = col; m.beginPath(); m.arc(x, y, 4, 0, TAU); m.fill(); if (u.player) { m.strokeStyle = "#fff"; m.lineWidth = 1.5; m.stroke(); } }
      else if (u.kind === "tower" || u.kind === "heart") { if (!u.alive) continue; const s = u.kind === "heart" ? 9 : 6; m.fillStyle = INK; m.fillRect(x - s / 2 - 1, y - s / 2 - 1, s + 2, s + 2); m.fillStyle = col; m.fillRect(x - s / 2, y - s / 2, s, s); }
      else if (u.kind === "creep" || u.kind === "neutral") { m.fillStyle = col; m.fillRect(x - 1.5, y - 1.5, 3, 3); }
    }
    const hw = this.w / 2 / this.cam.z * k, hh = this.h / 2 / this.cam.z * k;
    m.strokeStyle = "#fffbe8"; m.lineWidth = 1.5; m.strokeRect(this.cam.x * k - hw, this.cam.y * k - hh, hw * 2, hh * 2);
  }
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const PAL_RGB = Object.values(PAL).map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
function pixelPalette(x, size) {
  const im = x.getImageData(0, 0, size, size), d = im.data;
  for (let y = 0; y < size; y++) for (let xx = 0; xx < size; xx++) {
    const i = (y * size + xx) * 4, o = (BAYER[(y & 3) * 4 + (xx & 3)] - 7.5) * 0.9;
    const c = PAL_RGB[nearest(clamp8(d[i] + o), clamp8(d[i + 1] + o), clamp8(d[i + 2] + o))];
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
  x.putImageData(im, 0, 0);
}
function clamp8(v) { return v < 0 ? 0 : v > 255 ? 255 : v | 0; }

// A layer of effects drawn at one canvas pixel per art pixel (2 world units), lined up with the device-pixel grid
// of the world. At the end its alpha is cut to thirds with the Bayer dither and its colours snap to the palette,
// then it is scaled up without smoothing. Only the marked box is processed.
class PixelLayer {
  constructor(additive) { this.c = document.createElement("canvas"); this.c.width = 2; this.c.height = 2; this.x = this.c.getContext("2d", { willReadFrequently: true }); this.add = additive; this.bb = [1, 1, 0, 0]; }
  begin(r) {
    const n = r.pxN, [OX, OY] = r.org;
    this.n = n; this.ox0 = ((OX % n) + n) % n - n; this.oy0 = ((OY % n) + n) % n - n;
    const W = Math.ceil((r.w * r.dpr - this.ox0) / n) + 1, H = Math.ceil((r.h * r.dpr - this.oy0) / n) + 1;
    // clear only what the last frame drew (all of it now and then, in case a draw went past its mark)
    this.frames = (this.frames || 0) + 1;
    if (this.c.width !== W || this.c.height !== H) { this.c.width = W; this.c.height = H; this.last = null; }
    else if (this.last || this.frames % 60 === 0) { this.x.setTransform(1, 0, 0, 1, 0, 0); if (this.frames % 60 === 0) this.x.clearRect(0, 0, W, H); else this.x.clearRect(...this.last); }
    this.last = null;
    this.kx = (OX - this.ox0) / n; this.ky = (OY - this.oy0) / n;
    this.x.setTransform(0.5, 0, 0, 0.5, this.kx, this.ky); this.x.globalAlpha = 1; this.x.globalCompositeOperation = "source-over"; this.x.filter = "none";
    this.bb = [1e9, 1e9, -1e9, -1e9];
  }
  mark(x, y, r) { const b = this.bb; if (x - r < b[0]) b[0] = x - r; if (y - r < b[1]) b[1] = y - r; if (x + r > b[2]) b[2] = x + r; if (y + r > b[3]) b[3] = y + r; }
  end(main) {
    const b = this.bb; if (b[0] > b[2]) return;
    const x0 = Math.max(0, Math.floor(b[0] / 2 + this.kx)), y0 = Math.max(0, Math.floor(b[1] / 2 + this.ky));
    const x1 = Math.min(this.c.width, Math.ceil(b[2] / 2 + this.kx)), y1 = Math.min(this.c.height, Math.ceil(b[3] / 2 + this.ky));
    this.last = [Math.max(0, x0 - 8), Math.max(0, y0 - 8), x1 - x0 + 16, y1 - y0 + 16];
    if (x1 <= x0 || y1 <= y0) return;
    const w = x1 - x0, h = y1 - y0, im = this.x.getImageData(x0, y0, w, h), D = im.data;
    let lk = -1, lc = null;
    for (let y = 0; y < h; y++) {
      const row = ((y + y0) & 3) * 4;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, a = D[i + 3]; if (!a) continue;
        const v = a / 255 * 3; let q = Math.floor(v); if (v - q > (BAYER[row + ((x + x0) & 3)] + 0.5) / 16) q++;
        if (!q) { D[i + 3] = 0; continue; }
        D[i + 3] = q * 85;
        const key = ((D[i] >> 2) << 12) | ((D[i + 1] >> 2) << 6) | (D[i + 2] >> 2);
        if (key !== lk) { lk = key; lc = PAL_RGB[nearest(D[i], D[i + 1], D[i + 2])]; }
        D[i] = lc[0]; D[i + 1] = lc[1]; D[i + 2] = lc[2];
      }
    }
    this.x.putImageData(im, x0, y0);
    const n = this.n;
    main.save(); main.setTransform(1, 0, 0, 1, 0, 0); main.imageSmoothingEnabled = false; main.globalAlpha = 1; main.filter = "none";
    main.globalCompositeOperation = this.add ? "lighter" : "source-over";
    main.drawImage(this.c, x0, y0, w, h, this.ox0 + x0 * n, this.oy0 + y0 * n, w * n, h * n);
    main.restore();
  }
}
