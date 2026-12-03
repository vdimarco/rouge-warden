// Hairline reference mockups. Script-made, no libraries (node built-ins only).
// Draws at 480x270 with one pixel size. Saves a 1x and a nearest-scaled 4x PNG.
// Every colour must be in ART_DIRECTION.md section 3 (shared + the piece's biome palette).
// Run: node games/hairline/tools/mockups.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const OUT = path.join(root, 'refs/generated/mockups');
fs.mkdirSync(OUT, { recursive: true });

// ---- palettes, parsed from ART_DIRECTION.md section 3 ----
const md = fs.readFileSync(path.join(root, 'docs/ART_DIRECTION.md'), 'utf8');
const sec3 = md.split('## 3. Palette rules')[1].split('## 4.')[0];
const hexes = (s) => new Set((s.match(/#[0-9a-fA-F]{6}\b/g) || []).map((h) => h.toLowerCase()));
const parts = sec3.split('### ');
const find = (k) => parts.find((p) => p.startsWith(k)) || '';
const PAL = {
  shared: hexes(find('Shared')), hub: hexes(find('Hub')),
  b1: hexes(find('B1')), b2: hexes(find('B2')), b3: hexes(find('B3')),
};
const allowed = (...k) => new Set(k.flatMap((x) => [...PAL[x]]));

// ---- tiny raster ----
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
class Canvas {
  constructor(w, h, bg, ok) { this.w = w; this.h = h; this.ok = ok; this.d = new Uint8Array(w * h * 3); this.used = new Set(); this.rect(0, 0, w, h, bg); }
  px(x, y, c) {
    x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h || !c) return;
    c = c.toLowerCase();
    if (!this.ok.has(c)) throw new Error('colour not in palette: ' + c);
    this.used.add(c); const i = (y * this.w + x) * 3; const v = rgb(c); this.d[i] = v[0]; this.d[i + 1] = v[1]; this.d[i + 2] = v[2];
  }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c); }
  stamp(s, x, y, outline) {
    if (outline) for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (!s.a[j * s.w + i]) {
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => s.get(i + dx, j + dy));
      if (n) this.px(x + i, y + j, outline);
    }
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) { const c = s.a[j * s.w + i]; if (c) this.px(x + i, y + j, c); }
  }
}
class Sprite {
  constructor(w, h) { this.w = w; this.h = h; this.a = new Array(w * h).fill(null); }
  set(x, y, c) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.a[y * this.w + x] = c; }
  get(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.a[y * this.w + x] : null; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  flipX() { const s = new Sprite(this.w, this.h); for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) s.set(this.w - 1 - i, j, this.get(i, j)); return s; }
}

// ---- PNG writer ----
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(t, data) { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(t, 4, 'ascii'); data.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + data.length)), 8 + data.length); return b; }
function png(w, h, rgbData) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; Buffer.from(rgbData.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
function save(c, name) {
  fs.writeFileSync(path.join(OUT, name + '.png'), png(c.w, c.h, c.d));
  const S = 4, big = new Uint8Array(c.w * S * c.h * S * 3);
  for (let y = 0; y < c.h * S; y++) for (let x = 0; x < c.w * S; x++) { const s = (((y / S) | 0) * c.w + ((x / S) | 0)) * 3, o = (y * c.w * S + x) * 3; big[o] = c.d[s]; big[o + 1] = c.d[s + 1]; big[o + 2] = c.d[s + 2]; }
  fs.writeFileSync(path.join(OUT, name + '.x4.png'), png(c.w * S, c.h * S, big));
  console.log(name, c.used.size, 'colours');
}

// ---- shared colours ----
const O = '#1a1220', L = '#f2e6d0', M = '#c9b79a', D = '#6e5f52', VIS = '#5ff3ff', CORE = '#e8ffff', AMB = '#ffb23d', ACORE = '#fff3c8', SIG = '#3fe0ff';
const PANEL = '#0b0d14';

// ---- hero: side, 12 wide x 24 tall ----
// rows 0-1 antenna tip 2x2, rows 2-3 stem, rows 4-21 body with outline, rows 22-23 four pad feet.
function heroSide({ lift = [0, 0, 0, 0], rim = null } = {}) {
  const s = new Sprite(12, 24);
  s.rect(6, 0, 2, 2, AMB); s.set(6, 0, ACORE); s.set(6, 2, O); s.set(6, 3, O);
  s.rect(0, 4, 12, 18, O); s.rect(1, 5, 10, 16, M);
  s.rect(1, 5, 9, 2, L); s.rect(1, 7, 1, 10, L); s.rect(2, 17, 9, 2, D); s.rect(10, 7, 1, 10, D); s.rect(1, 19, 10, 2, D);
  if (rim) s.rect(1, 7, 1, 10, rim);
  s.rect(3, 7, 8, 4, O); s.rect(4, 8, 6, 2, VIS); s.rect(7, 8, 2, 1, CORE);
  [0, 3, 7, 10].forEach((fx, i) => { const l = lift[i]; s.rect(fx, 22 - l, 2, 1, D); s.rect(fx, 23 - l, 2, 1, O); });
  return s;
}
// ---- hero: top down, 12 x 12, visor faces dir (0 up,1 right,2 down,3 left); antenna leans 2 px ----
function heroTop(dir = 0) {
  const s = new Sprite(12, 12);
  s.rect(0, 0, 12, 12, O); s.rect(1, 1, 10, 10, M); s.rect(1, 1, 10, 2, L); s.rect(1, 1, 2, 10, L); s.rect(3, 9, 8, 2, D); s.rect(9, 3, 2, 8, D);
  for (const [x, y] of [[0, 0], [10, 0], [0, 10], [10, 10]]) s.rect(x, y, 2, 2, D);
  const v = new Sprite(12, 12);
  v.rect(3, 1, 6, 4, O); v.rect(3, 2, 6, 2, VIS); v.rect(5, 2, 2, 1, CORE);
  const rot = (sp) => { const r = new Sprite(12, 12); for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) r.set(11 - j, i, sp.get(i, j)); return r; };
  let vs = v; for (let k = 0; k < dir; k++) vs = rot(vs);
  for (let i = 0; i < 144; i++) if (vs.a[i]) s.a[i] = vs.a[i];
  const lean = [[0, 2], [-2, 0], [0, -2], [2, 0]][dir]; // antenna leans away from the visor
  const ax = 5 + (dir === 1 ? -2 : dir === 3 ? 2 : 0), ay = 6 + (dir === 0 ? 2 : dir === 2 ? -2 : 0);
  void lean; s.rect(ax, ay, 2, 2, AMB); s.set(ax, ay, ACORE);
  return s;
}
// ---- hero: 3D, 14 wide (oblique block, outline included) ----
function hero3d() {
  const s = new Sprite(14, 26);
  const fx = 1, fw = 8, fy = 8, fh = 16; // front face
  s.rect(7, 0, 2, 2, AMB); s.set(7, 0, ACORE); s.set(7, 2, O); s.set(7, 3, O); s.set(7, 4, O); s.set(7, 5, O);
  for (let k = 1; k <= 3; k++) s.rect(fx + k, fy - k + 1 - 1 + 4 - 4, fw, 1, k === 1 ? L : M);
  s.rect(fx, fy, fw, fh, M); s.rect(fx, fy, fw, 2, L); s.rect(fx, fy, 1, fh, L); s.rect(fx, fy + fh - 3, fw, 3, D);
  for (let j = 1; j <= 3; j++) s.rect(fx + fw - 1 + j, fy - j + 1, 1, fh, j === 3 ? O : D);
  s.rect(fx + 2, fy + 3, 6, 4, O); s.rect(fx + 2, fy + 4, 6, 2, VIS); s.rect(fx + 4, fy + 4, 2, 1, CORE);
  [1, 3, 5, 8].forEach((x) => { s.rect(x, 24, 2, 1, D); });
  return s;
}

// ---- enemies ----
function disc(s, cx, cy, r, ramp) { // ramp = [light, base, shade]
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const dx = x - cx, dy = y - cy; if (dx * dx + dy * dy <= r * r) { const t = (dx + dy) / (r * 1.6); s.set(x, y, t < -0.35 ? ramp[0] : t > 0.35 ? ramp[2] : ramp[1]); } }
}
function e1() { // spiky ball, 12 px including outline (B1 steel + hot)
  const s = new Sprite(12, 12); const c = 5.5;
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]]) for (let k = 3; k <= 4; k++) s.set(Math.round(c + dx * k + (dx > 0 ? -0.5 : 0.5) * (dx ? 1 : 0) + (dx === 0 ? 0 : 0) - 0.5 + 0.5 * (dx === 0 ? 1 : 0)), Math.round(c + dy * k - 0.5 + 0.5 * (dy === 0 ? 1 : 0) - (dy > 0 ? -0.0 : 0)), k === 4 ? '#ff5a2a' : '#ffd36b');
  disc(s, c - 0.5, c - 0.5, 3, ['#b6c2c6', '#7d8a90', '#4a555c']);
  return s;
}
function e2() { // ring with a hole, 24 px (B2 slate, hot notches)
  const s = new Sprite(24, 24), c = 11.5;
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { const d = Math.hypot(x - c, y - c); if (d <= 10.5 && d >= 5.5) { const t = (x - c + y - c) / 14; s.set(x, y, t < -0.4 ? '#8497c4' : t > 0.4 ? '#242d56' : '#46568c'); } else if (d < 5.5) s.set(x, y, '#05060d'); }
  for (const [x, y] of [[11, 1], [12, 1], [11, 22], [12, 22], [1, 11], [1, 12], [22, 11], [22, 12]]) s.set(x, y, '#ff6a3a');
  s.set(8, 8, '#0a0d1c'); s.set(15, 15, '#11162b');
  return s;
}
function e3() { // ray ring seen from above, 24 px (B2 violet)
  const s = new Sprite(24, 24), c = 11.5;
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { const d = Math.hypot(x - c, y - c); if (d >= 4.5 && d <= 6.5) s.set(x, y, d < 5.5 ? '#b49cff' : '#4a2a9a'); else if (d < 4.5) s.set(x, y, '#2a1458'); }
  for (let a = 0; a < 8; a++) { const ang = (a * Math.PI) / 4 + Math.PI / 8; for (let r = 7; r <= 11; r++) { const x = Math.round(c + Math.cos(ang) * r), y = Math.round(c + Math.sin(ang) * r); s.set(x, y, r < 10 ? '#b49cff' : '#7a52e0'); } }
  s.rect(11, 11, 2, 2, '#e0e8f6');
  return s;
}
function e4() { // orange ball with a tail, 24 x 12 (B3 hot carrier)
  const s = new Sprite(24, 12), cx = 17.5, cy = 5.5;
  for (let x = 1; x < 14; x++) { const h = Math.max(1, Math.round(4 - (x < 6 ? (6 - x) * 0.7 : 0))); const hh = Math.round(h * (x / 13)); for (let j = -hh; j <= hh; j++) s.set(x, 6 + j + (x % 5 === 0 ? 0 : 0), Math.abs(j) < hh / 2 ? '#ffc46a' : '#ff7a2a'); }
  disc(s, cx, cy, 4.5, ['#ffc46a', '#ff7a2a', '#ff7a2a']);
  s.rect(16, 4, 3, 3, '#fff0c0'); s.set(15, 4, '#ffc46a');
  return s;
}
// ---- boss: slab tower, 120 x 120 (B3 gate metal, fin silicon, latch-up magenta) ----
function boss() {
  const s = new Sprite(120, 120);
  const slabs = [[110, 20, 'm'], [98, 20, 'f'], [86, 18, 'm'], [74, 18, 'f'], [62, 16, 'm'], [48, 14, 'f']]; // [width,height]
  let y = 119 - 1;
  slabs.forEach(([w, h, k]) => {
    y -= h; const x = Math.floor((120 - w) / 2);
    const ramp = k === 'm' ? ['#c8bc90', '#8e8466', '#5a5240'] : ['#7f9ad8', '#4c64a8', '#2c3a70'];
    s.rect(x, y + 1, w, h - 2, ramp[1]); s.rect(x, y + 1, w, 2, ramp[0]); s.rect(x, y + 1, 2, h - 2, ramp[0]); s.rect(x + 2, y + h - 4, w - 2, 3, ramp[2]); s.rect(x + w - 3, y + 3, 3, h - 6, ramp[2]);
    for (let i = 6; i < w - 6; i += 12) { s.set(x + i, y + 6, ramp[0]); s.set(x + i + 1, y + 6, ramp[2]); }
    y -= 1;
  });
  // latch-up core: a vertical slot through the slabs
  s.rect(54, 14, 12, 104, '#6a1a6a'); s.rect(56, 14, 8, 104, '#c03ab0'); s.rect(58, 14, 4, 104, '#ff8ae8');
  for (let j = 18; j < 112; j += 14) { s.rect(52, j, 16, 3, '#07071a'); s.rect(57, j, 6, 3, '#ff8ae8'); }
  s.rect(52, 6, 16, 8, '#5a5240'); s.rect(52, 6, 16, 1, '#c8bc90'); s.rect(57, 8, 6, 3, '#ff8ae8'); // crown
  return s;
}

// ---- scene helpers ----
function bevelBox(c, x, y, w, h, hi, mid, lo, shadow) {
  if (shadow) c.rect(x + 3, y + 3, w, h, shadow);
  c.rect(x, y, w, h, mid); c.rect(x, y, w, 1, hi); c.rect(x, y, 1, h, hi); c.rect(x, y + h - 1, w, 1, lo); c.rect(x + w - 1, y, 1, h, lo);
}
function copperLine(c, x, y, w, h, hor = true) { // copper in a Ta/TaN barrier trench, side view
  c.rect(x - 2, y - 2, w + 4, h + 4, '#2a3238'); c.rect(x - 2, y - 2, w + 4, 1, '#4a555c'); c.rect(x - 2, y - 2, 1, h + 4, '#4a555c');
  c.rect(x, y, w, h, '#d9772c');
  if (hor) { c.rect(x, y, w, 1, '#ffd08a'); c.rect(x, y + 1, w, 2, '#f2a24a'); c.rect(x, y + h - 4, w, 3, '#a2501f'); c.rect(x, y + h - 1, w, 1, '#6b3216'); }
  else { c.rect(x, y, 2, h, '#f2a24a'); c.rect(x, y, 1, h, '#ffd08a'); c.rect(x + w - 3, y, 3, h, '#a2501f'); c.rect(x + w - 1, y, 1, h, '#6b3216'); }
}

// ===== 1. hero side sheet (480x270) =====
{
  const c = new Canvas(480, 270, PANEL, allowed('shared'));
  const poses = [{}, { lift: [1, 0, 0, 1] }, { lift: [0, 1, 1, 0] }, { lift: [1, 1, 1, 1] }, { lift: [0, 0, 0, 0], rim: SIG }];
  poses.forEach((p, i) => c.stamp(heroSide(p), 40 + i * 50, 90));
  c.rect(20, 114, 440, 1, '#0b0d14');
  for (let i = 0; i < 5; i++) c.rect(36 + i * 50, 114, 20, 1, '#6e5f52'); // floor marks under each pose
  c.rect(300, 66, 16, 48, '#6e5f52'); c.rect(300, 66, 16, 1, '#c9b79a'); // 16 px tile column for scale (1 tile wide, 3 high)
  // readability at 6x6: cream square, one amber pixel on top
  c.rect(380, 108, 6, 6, L); c.set && 0; c.px(382, 107, AMB);
  // ruler: 24 px bar
  c.rect(430, 90, 1, 24, '#e8e4dc'); c.rect(428, 90, 5, 1, '#e8e4dc'); c.rect(428, 113, 5, 1, '#e8e4dc');
  // 2x view of idle for detail
  const big = new Canvas(24, 48, PANEL, allowed('shared'));
  save(c, 'hero-side-sheet'); void big;
}
// ===== 2. hero top down + 3D (480x270) =====
{
  const c = new Canvas(480, 270, PANEL, allowed('shared'));
  for (let d = 0; d < 4; d++) c.stamp(heroTop(d), 60 + d * 40, 80);
  c.rect(52, 100, 8 * 20, 1, '#0b0d14');
  const h3 = hero3d(); c.stamp(h3, 280, 76); c.stamp(h3.flipX(), 330, 76);
  c.rect(260, 100, 12, 12, '#424b5c' && '#6e5f52'); // 12 px scale block
  save(c, 'hero-topdown-3d');
}
// ===== 3. B1 side room =====
{
  const c = new Canvas(480, 270, '#08121a', allowed('shared', 'b1'));
  c.rect(0, 0, 480, 28, '#04080c'); c.rect(0, 28, 480, 1, '#0c1c26');
  c.rect(0, 200, 480, 70, '#0c1c26'); c.rect(0, 200, 480, 1, '#12303a'); c.rect(0, 201, 480, 1, '#1a4350');
  for (let x = 0; x < 480; x += 32) { c.rect(x, 30, 16, 168, '#0c1c26'); c.rect(x, 30, 16, 1, '#12303a'); } // dielectric blocks, 1 colour step, no dither noise
  copperLine(c, 0, 62, 480, 14);                       // upper metal line
  c.rect(0, 57, 480, 1, '#3fe0ff');                      // cyan rim on the upper edge
  copperLine(c, 20, 160, 360, 16);                       // floor line the hero stands on
  c.rect(18, 157, 364, 1, '#3fe0ff');
  copperLine(c, 200, 78, 16, 82, false);                 // via joining the two lines
  c.rect(198, 76, 20, 4, '#2a3238'); c.rect(198, 158, 20, 4, '#2a3238');
  copperLine(c, 380, 178, 16, 24, false);                // via down to the bond pad line
  copperLine(c, 380, 202, 90, 14);                       // line under the bond pad
  bevelBox(c, 408, 196, 48, 6, '#b6c2c6', '#7d8a90', '#4a555c', null); // bond pad opening, steel
  for (let j = 0; j < 8; j++) { const w = [14, 20, 24, 26, 26, 24, 20, 14][j]; c.rect(432 - w / 2, 178 + j, w, 1, j < 2 ? '#b6c2c6' : '#7d8a90'); } // wire-bond ball
  c.rect(432, 150, 2, 28, '#b6c2c6'); c.rect(434, 130, 2, 20, '#7d8a90');
  for (const x of [60, 90, 130, 260, 300, 340]) { c.rect(x, 66, 3, 1, '#bff8ff'); c.rect(x - 2, 67, 7, 2, '#3fe0ff'); c.rect(x, 69, 3, 1, '#0b5a73'); } // electrons in the upper line
  for (const x of [60, 100, 150, 250, 320]) { c.rect(x, 164, 3, 1, '#bff8ff'); c.rect(x - 2, 165, 7, 2, '#3fe0ff'); }
  c.stamp(heroSide({ rim: SIG }), 100, 134);
  c.rect(60, 120, 4, 4, '#ffd36b'); c.rect(60, 122, 4, 2, '#ff5a2a');      // contaminant particle
  save(c, 'b1-side-room');
}
// ===== 4. B2 plan room =====
{
  const c = new Canvas(480, 270, '#0a0d1c', allowed('shared', 'b2'));
  for (let x = 0; x < 480; x += 8) c.rect(x, 0, 1, 270, '#11162b');
  for (let y = 0; y < 270; y += 8) c.rect(0, y, 480, 1, '#11162b');
  const rail = (y, ramp, sh) => { c.rect(0, y + 8, 480, 3, '#05060d'); c.rect(0, y, 480, 8, ramp[2]); c.rect(0, y, 480, 1, ramp[3]); c.rect(0, y + 1, 480, 1, ramp[2]); c.rect(0, y + 5, 480, 3, ramp[0]); void sh; };
  rail(32, ['#5c4310', '#a67a1e', '#e0b040', '#ffe08a']);           // VDD gold
  rail(112, ['#1d5c5c', '#1d5c5c', '#3fa6a0', '#3fa6a0']);           // VSS teal
  rail(192, ['#5c4310', '#a67a1e', '#e0b040', '#ffe08a']);           // VDD gold
  let x = 12;
  [[34, 56], [20, 56], [48, 56], [26, 56], [40, 56]].forEach(([w]) => { bevelBox(c, x, 52, w, 56, '#6fd49a', '#2d7a5a', '#1d5c5c', '#05060d'); c.rect(x + 4, 60, 6, 4, '#6fd49a'); x += w + 6; });
  x = 20;
  [[44, 56], [28, 56], [36, 56], [22, 56]].forEach(([w]) => { bevelBox(c, x, 132, w, 56, '#6fd49a', '#2d7a5a', '#1d5c5c', '#05060d'); x += w + 8; });
  c.rect(150, 52, 20, 3, '#ff6a3a'); c.rect(150, 52, 20, 1, '#ffc070');          // hot row mark on one cell
  for (const [tx, ty, w, h] of [[250, 60, 140, 5], [310, 60, 5, 100], [250, 140, 70, 5], [380, 60, 5, 60]]) { c.rect(tx + 2, ty + 2, w, h, '#05060d'); c.rect(tx, ty, w, h, '#5f72a8'); c.rect(tx, ty, w, 1, '#8497c4'); c.rect(tx, ty, 1, h, '#8497c4'); }
  for (const [vx, vy] of [[307, 57], [307, 137], [377, 57]]) { c.rect(vx + 2, vy + 2, 11, 11, '#05060d'); c.rect(vx, vy, 11, 11, '#34406e'); c.rect(vx + 2, vy + 2, 7, 7, '#b4c2e2'); c.rect(vx + 4, vy + 4, 3, 3, '#e0e8f6'); }
  // via door: slate frame, EUV violet inside
  c.rect(405, 198, 28, 28, '#05060d'); c.rect(400, 192, 28, 28, '#46568c'); c.rect(400, 192, 28, 2, '#b4c2e2'); c.rect(400, 192, 2, 28, '#b4c2e2');
  c.rect(404, 196, 20, 20, '#2a1458'); c.rect(406, 198, 16, 16, '#4a2a9a'); c.rect(409, 201, 10, 10, '#7a52e0'); c.rect(412, 204, 4, 4, '#b49cff'); c.rect(413, 205, 2, 2, '#e0e8f6');
  for (const [gx, gy] of [[398, 204], [428, 204], [412, 188], [412, 220]]) c.rect(gx, gy, 2, 4, '#7a52e0');
  const h = heroTop(1); c.rect(103, 113, 12, 12, null) ; c.rect(102, 114, 14, 3, '#05060d'); c.stamp(h, 100, 86);
  save(c, 'b2-plan-room');
}
// ===== 5. B3 fin canyon =====
{
  const c = new Canvas(480, 270, '#07071a', allowed('shared', 'b3'));
  c.rect(0, 0, 480, 60, '#03030a'); c.rect(0, 60, 480, 60, '#07071a'); c.rect(0, 120, 480, 80, '#0d0f2a');
  c.rect(0, 218, 480, 52, '#12404a'); c.rect(0, 218, 480, 1, '#3aa6a6'); c.rect(0, 219, 480, 2, '#1d6a72'); // STI oxide floor
  const fins = [56, 156, 256, 356];
  for (const fx of fins) {
    c.rect(fx, 70, 28, 150, '#4c64a8'); c.rect(fx, 70, 8, 150, '#7f9ad8'); c.rect(fx + 20, 70, 8, 150, '#2c3a70'); c.rect(fx + 2, 70, 2, 150, '#bcd0f5');
    c.rect(fx - 1, 68, 30, 2, '#d8fff6'); c.rect(fx - 1, 70, 1, 150, '#6ff0e0'); c.rect(fx + 28, 70, 1, 150, '#6ff0e0'); // HfO2 skin, 1 px
  }
  // gate metal wrapping across the fins
  for (const fx of fins) { c.rect(fx - 6, 126, 40, 30, '#8e8466'); c.rect(fx - 6, 126, 40, 3, '#c8bc90'); c.rect(fx - 6, 150, 40, 6, '#5a5240'); c.rect(fx - 6, 126, 3, 30, '#c8bc90'); c.rect(fx + 31, 126, 3, 30, '#5a5240'); }
  c.rect(24, 134, 440, 14, '#8e8466'); c.rect(24, 134, 440, 2, '#c8bc90'); c.rect(24, 146, 440, 2, '#5a5240');
  for (const fx of fins) { c.rect(fx - 6, 126, 40, 30, '#8e8466'); c.rect(fx - 6, 126, 40, 3, '#c8bc90'); c.rect(fx - 6, 150, 40, 6, '#5a5240'); c.rect(fx - 6, 126, 3, 30, '#c8bc90'); c.rect(fx + 31, 126, 3, 30, '#5a5240'); }
  // epi source and drain bumps at the fin feet
  for (const fx of fins) for (const side of [-1, 1]) { const bx = fx + (side < 0 ? -22 : 28); c.rect(bx, 190, 22, 28, '#38b07a'); c.rect(bx, 190, 22, 3, '#8ef0b8'); c.rect(bx + 1, 187, 20, 3, '#8ef0b8'); c.rect(bx, 210, 22, 8, '#1f6a4a'); c.rect(bx + 3, 184, 16, 3, '#38b07a'); }
  c.rect(0, 218, 480, 3, '#1d6a72');
  c.stamp(hero3d(), 120, 193);
  for (const [x, y] of [[10, 230], [40, 244], [90, 236], [200, 240]]) c.rect(x, y, 4, 2, '#3aa6a6'); // oxide grain, palette colour, fixed
  c.rect(300, 96, 3, 3, '#ff7a2a'); c.set && 0;
  save(c, 'b3-fin-canyon');
}
// ===== 6. enemies + boss =====
{
  const c = new Canvas(480, 270, PANEL, allowed('shared', 'b1', 'b2', 'b3'));
  c.stamp(e1(), 24, 80, '#04080c');
  c.stamp(e2(), 56, 74, '#05060d');
  c.stamp(e3(), 100, 74, '#05060d');
  c.stamp(e4(), 144, 80, '#03030a');
  // scale references: hero side + tile
  c.stamp(heroSide(), 30, 150); c.rect(70, 158, 16, 16, '#6e5f52'); c.rect(70, 158, 16, 1, '#c9b79a');
  c.stamp(boss(), 290, 60, '#03030a');
  save(c, 'enemies-and-boss');
}
// ===== sheet for F1: all six at 1x in a 2x3 grid is made by the caller with ffmpeg =====
