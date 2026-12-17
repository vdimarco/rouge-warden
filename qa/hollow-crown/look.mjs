#!/usr/bin/env node
// Frame grader for Hollow Crown (round R2, package GFX-research). It adapts the frame checks of the pixelcore
// skill (.agents/skills/pixelcore/references/checks.md section 2, scripts/look.mjs: isolated px, value planes,
// palette size) and the R1 and R2 critic measures (log/critic/R1-CR-style.md metric table, R2-CR-game.md) to
// our own low-res frame and G-buffer passes. It prints one JSON object on stdout. It has no pass or fail
// gate: the GFX packages read the numbers before and after a change (research/R2-graphics.md).
//
// Live mode (default; the site must be served on 8765, SITE_URL for another):
//   NODE_PATH=/opt/node22/lib/node_modules node qa/hollow-crown/look.mjs [options]
//     --quality low|medium|high   renderer quality (default low, as ground.e2e and light.e2e)
//     --seed N                    match seed (default 3, as the CR-game critic and ground.e2e)
//     --moods day,dusk,night      moods to grade (any of dawn, day, dusk, night)
//     --spots name:x:z,...        camera spots in tiles (default: 'hero' = on the player's hero, so units are in
//                                 view; the A-01 crossing; the 5 ground.e2e spots)
//     --shots DIR                 save the low-res frame of every graded frame (PNG, 1 px per world px),
//                                 and a 1280x720 screenshot of the title and of the first spot per mood
//     --no-title                  skip the title frame
//     --fog on|off                fog of war (default on, as a player sees it; off grades the art under it)
//     --warm N                    ticks before the first frame (default 900, 30 s, as light.e2e)
//     --viewport WxH              css viewport (default 1280x720); --dpr N device scale factor (default 1)
//     --pixels NAME               pixel size (?pixels=, e.g. high); default: the ?test default (fine)
//     --game DIR                  game folder under the site (default hollow-crown; an A/B copy, e.g. hc-base)
//     --bars on|off               world health bars and numbers (default on, as a player sees it; off grades the
//                                 art alone: bars over units and ground count as shared unit and ground colors)
//   It starts a bot match (Sela, Emberhold) with ?test hooks, steps the warm-up, stops the camera follow,
//   and for each mood and spot moves the camera, renders, and reads the passes final, normal and edges.
// File mode: node qa/hollow-crown/look.mjs a.png b.png ...
//   Image-only metrics (colors, flat runs, isolated px, near black, mood shares). A whole-number upscale
//   (a 1280x720 screenshot at scale 3) is reduced to its native px first.
//
// Metrics (every share is a percent of the frame or of the named set; the 1-texel margin is left out):
//   colors        distinct colors in the low-res frame (R1 critic; LOCKED target at most 48)
//   runs          meanRun: mean run of one color along a row (px / runs); share8: px in runs of 8 or more
//                 (R1 finding 1: A-01 cut to 48 colors gives 1.74 px and 13.3%); ground*: the same on
//                 terrain px only (object id 1), runs cut at non-ground px
//   steps25       share of right and lower neighbour pairs with a Rec.601 luma step over 25 (R2-CR-game-6)
//   isolated      px with no equal 4-neighbour (pixelcore look.mjs `isolated`, band 2.5%; lone-px item 1%)
//   nearBlack     luma40: px with Rec.601 luma under 40 (R2-CR-game-3, target at most 55% at night);
//                 luma40r709: the same with Rec.709 luma (the light.e2e night gate, 75%);
//                 planeDark: Rec.709 luma of sRGB bytes under 0.135 (pixelcore value plane)
//   mood          OKLab mean L and the shares green (a < -0.02), warm (a and b > 0.015), violet
//                 (a > 0.02, b < -0.02), as in R1-CR-style.md (A-01: 0.311 / 7.9 / 3.7 / 7.1)
//   pools         live only. For every light whose ground point is in the frame: 8 rays from the ground
//                 point to POOL_FIT (0.8) of its radius, projected with the camera. Shades = distinct
//                 colors on terrain px along the ray (rays with under 60% terrain px are skipped).
//                 share34: rays with 3 or 4 shades (R1 finding 5 target 80%); median; flat2: rays with 2 or
//                 fewer; busy5: rays with 5 or more
//   units         live only. Unit px = material byte bit 7 (normal pass b). interior = unit px not flagged
//                 as outline (edges pass r = 0). sharedGround: interior px whose color is also on a terrain
//                 px within 4 px (R1 finding 8, target under 20%). lone: interior px with no equal
//                 4-neighbour among unit px (render.e2e speckle, limit 3%). heights: box heights of the
//                 unit objects by object id (median, max), a rough check of LOCKED 20-24 px heroes and
//                 12-15 px creeps. contrastL: median over units of |mean OKLab L of the unit interior -
//                 mean L of the terrain px in a 3 px ring round its box|; lighter: share of those units lighter than
//                 their ring (%)
//   water         live only. Water px = water pass info a > 0.5; foam = info g > 0. share: water px in the
//                 frame; tones: distinct final colors on water px; flat8: water px in row runs of one color of
//                 8 or more (flat blobs, R2-CR-game-7); foamStraight: foam px in a horizontal or vertical
//                 straight foam run of 5 or more (the bank staircase, R1 finding 2: 42% by day, target under 10%)
//   seam          title only: ground px the sun shadows change that are 1 px wide (thin, %), and the longest straight line
//                 of them (longest, px; gaps of up to 2 px). A seam through the pools is one long line (target under 6)
//   outline       live only. Border = unit px with a 4-neighbour of another object or the sky. flagged:
//                 share flagged in the edges pass. rule: share darker than the inner unit neighbour and
//                 not lighter than the outer neighbour (ARCHITECTURE 4.5, LOCKED "Outlines"; R1: 75-80%).
//                 ruleInside: the same against interior neighbours only (border px with no interior neighbour,
//                 on 1 px stairs and thin parts, are left out; R2 GFX-units)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const SITE = process.env.SITE_URL || 'http://127.0.0.1:8765';
const DEFAULT_SPOTS = [['hero', 0, 0], ['crossing', 64, 66], ['causeway-west', 9, 60], ['causeway-south', 10, 92], ['crownscar-mid', 40, 88], ['crownscar-base', 28, 100], ['reedmarch-west', 45, 119]];
const POOL_FIT = 0.8;

// ---------- args ----------
const argv = process.argv.slice(2);
const opt = { quality: 'low', seed: 3, fog: 'on', warm: 900, moods: ['day', 'dusk', 'night'], spots: DEFAULT_SPOTS, shots: null, title: true, files: [] };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--help' || a === '-h') { console.log(fs.readFileSync(new URL(import.meta.url)).toString().split('\nimport ')[0]); process.exit(0); }
  else if (a === '--quality') opt.quality = argv[++i];
  else if (a === '--seed') opt.seed = Number(argv[++i]);
  else if (a === '--moods') opt.moods = argv[++i].split(',');
  else if (a === '--spots') opt.spots = argv[++i].split(',').map((s) => { const [n, x, z] = s.split(':'); return [n, Number(x), Number(z)]; });
  else if (a === '--shots') opt.shots = argv[++i];
  else if (a === '--no-title') opt.title = false;
  else if (a === '--fog') opt.fog = argv[++i];
  else if (a === '--bars') opt.bars = argv[++i];
  else if (a === '--warm') opt.warm = Number(argv[++i]);
  else if (a === '--viewport') opt.viewport = argv[++i];
  else if (a === '--dpr') opt.dpr = Number(argv[++i]);
  else if (a === '--pixels') opt.pixels = argv[++i];
  else if (a === '--game') opt.game = argv[++i];
  else if (a.startsWith('--')) { console.error('unknown option ' + a); process.exit(2); }
  else opt.files.push(a);
}

// ---------- PNG (8-bit gray, RGB, RGBA; no interlace) ----------
function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let o = 8, w = 0, h = 0, ct = 0, bd = 0, il = 0; const idat = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), type = buf.toString('ascii', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; il = d[12]; }
    else if (type === 'IDAT') idat.push(d);
    else if (type === 'IEND') break;
    o += 12 + len;
  }
  if (bd !== 8 || il !== 0 || ![0, 2, 6].includes(ct)) throw new Error(`PNG kind not read (bit depth ${bd}, color type ${ct}, interlace ${il})`);
  const ch = ct === 0 ? 1 : ct === 2 ? 3 : 4, stride = w * ch, raw = zlib.inflateSync(Buffer.concat(idat));
  const px = Buffer.alloc(h * stride), out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? px[row + x - ch] : 0, b = y > 0 ? px[row - stride + x] : 0, c = x >= ch && y > 0 ? px[row - stride + x - ch] : 0;
      let v = src[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[row + x] = v & 255;
    }
  }
  for (let i = 0; i < w * h; i++) {
    const s = i * ch;
    out[i * 4] = px[s]; out[i * 4 + 1] = px[s + (ch > 1 ? 1 : 0)]; out[i * 4 + 2] = px[s + (ch > 1 ? 2 : 0)]; out[i * 4 + 3] = ch === 4 ? px[s + 3] : 255;
  }
  return { w, h, data: out };
}
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc32(b) { let c = -1; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(type, data) {
  const t = Buffer.from(type, 'ascii'), len = Buffer.alloc(4), crc = Buffer.alloc(4);
  len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}
function encodePng(img) {
  const { w, h, data } = img, raw = Buffer.alloc(h * (w * 3 + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = (y * w + x) * 4, d = y * (w * 3 + 1) + 1 + x * 3; raw[d] = data[s]; raw[d + 1] = data[s + 1]; raw[d + 2] = data[s + 2]; }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
// A whole-number upscale (k x k uniform blocks, best phase) back to native px. A screenshot has the HUD on
// its own 3 px grid and the world shifted by the camera's sub-texel offset, so the bar is 85% of blocks.
function native(img) {
  for (const k of [6, 5, 4, 3, 2]) {
    let best = null;
    for (let oy = 0; oy < k; oy++) for (let ox = 0; ox < k; ox++) {
      let blocks = 0, same = 0;
      for (let by = oy; by + k <= img.h; by += k * 5) for (let bx = ox; bx + k <= img.w; bx += k * 5) {
        blocks++; const i0 = (by * img.w + bx) * 4; let ok = true;
        for (let y = 0; y < k && ok; y++) for (let x = 0; x < k; x++) { const i = ((by + y) * img.w + bx + x) * 4; if (img.data[i] !== img.data[i0] || img.data[i + 1] !== img.data[i0 + 1] || img.data[i + 2] !== img.data[i0 + 2]) { ok = false; break; } }
        if (ok) same++;
      }
      if (blocks > 50 && (!best || same / blocks > best.share)) best = { share: same / blocks, ox, oy };
    }
    if (best && best.share >= 0.85) {
      const { ox, oy } = best, w = Math.floor((img.w - ox) / k), h = Math.floor((img.h - oy) / k), data = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = ((oy + y * k) * img.w + ox + x * k) * 4; data.set(img.data.subarray(s, s + 4), (y * w + x) * 4); }
      return { w, h, data, scale: k, blocks: Math.round(best.share * 1000) / 10 };
    }
  }
  return { ...img, scale: 1 };
}

// ---------- color helpers ----------
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const LIN = Float64Array.from({ length: 256 }, (_, i) => lin(i));
function oklab(r, g, b) {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const r2 = (v, d = 2) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);
const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };

// ---------- image metrics (frame top-down, RGBA) ----------
function imageMetrics(img, margin = 1, ground = null) {
  const { w, h, data } = img, key = (i) => (data[i * 4] << 16) | (data[i * 4 + 1] << 8) | data[i * 4 + 2];
  const x0 = margin, x1 = w - margin, y0 = margin, y1 = h - margin;
  const cols = new Map(); let n = 0, iso = 0, dark40 = 0, dark709 = 0, plane = 0, steps = 0, stepN = 0;
  let runs = 0, in8 = 0, gPx = 0, gRuns = 0, gIn8 = 0, sumL = 0, green = 0, warm = 0, violet = 0;
  const labCache = new Map();
  for (let y = y0; y < y1; y++) {
    let run = 0, prev = -1, gRun = 0, gPrev = -1;
    const close = () => { if (run) { runs++; if (run >= 8) in8 += run; } run = 0; };
    const gClose = () => { if (gRun) { gRuns++; if (gRun >= 8) gIn8 += gRun; } gRun = 0; };
    for (let x = x0; x < x1; x++) {
      const i = y * w + x, k = key(i), r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
      n++; cols.set(k, (cols.get(k) || 0) + 1);
      if (k !== prev) close(); run++; prev = k;
      if (ground) { if (ground[i]) { gPx++; if (k !== gPrev) gClose(); gRun++; gPrev = k; } else { gClose(); gPrev = -1; } }
      const l601 = 0.299 * r + 0.587 * g + 0.114 * b;
      if (l601 < 40) dark40++;
      const l709 = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (l709 < 40) dark709++;
      if (l709 / 255 < 0.135) plane++;
      let lab = labCache.get(k); if (!lab) { lab = oklab(r, g, b); labCache.set(k, lab); }
      sumL += lab[0]; if (lab[1] < -0.02) green++; if (lab[1] > 0.015 && lab[2] > 0.015) warm++; if (lab[1] > 0.02 && lab[2] < -0.02) violet++;
      let eq = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; if (key(yy * w + xx) === k) { eq = true; break; } }
      if (!eq) iso++;
      for (const j of [x + 1 < x1 ? i + 1 : -1, y + 1 < y1 ? i + w : -1]) { if (j < 0) continue; const s = Math.abs(l601 - (0.299 * data[j * 4] + 0.587 * data[j * 4 + 1] + 0.114 * data[j * 4 + 2])); stepN++; if (s > 25) steps++; }
    }
    close(); gClose();
  }
  const out = {
    size: [w, h], colors: cols.size,
    runs: { meanRun: r2(n / runs), share8: r2(100 * in8 / n, 1) },
    steps25: r2(100 * steps / stepN, 1), isolated: r2(100 * iso / n),
    nearBlack: { luma40: r2(100 * dark40 / n, 1), luma40r709: r2(100 * dark709 / n, 1), planeDark: r2(100 * plane / n, 1) },
    mood: { meanL: r2(sumL / n, 3), green: r2(100 * green / n, 1), warm: r2(100 * warm / n, 1), violet: r2(100 * violet / n, 1) },
  };
  if (ground) { out.runs.groundMeanRun = r2(gPx / Math.max(gRuns, 1)); out.runs.groundShare8 = r2(100 * gIn8 / Math.max(gPx, 1), 1); out.runs.groundPx = r2(100 * gPx / n, 1); }
  return out;
}

// ---------- live metrics from the passes ----------
// fin, nrm, edg: top-down RGBA frames of the passes final, normal (b material byte, a object id), edges.
function liveMetrics(fin, nrm, edg, wat, lights, depthBg) {
  const { w, h } = fin, F = fin.data, N = nrm.data, E = edg.data, W = wat.data;
  const id = (i) => N[i * 4 + 3], unit = (i) => (N[i * 4 + 2] & 128) !== 0 && !depthBg[i], key = (i) => (F[i * 4] << 16) | (F[i * 4 + 1] << 8) | F[i * 4 + 2];
  const ground = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) ground[i] = !depthBg[i] && id(i) === 1 && !unit(i) ? 1 : 0;
  const base = imageMetrics(fin, 1, ground);
  const L = (i) => oklab(F[i * 4], F[i * 4 + 1], F[i * 4 + 2])[0];
  const luma = (i) => 0.2126 * F[i * 4] + 0.7152 * F[i * 4 + 1] + 0.0722 * F[i * 4 + 2];

  // pools
  const shades = [];
  let lightsIn = 0;
  for (const l of lights) {
    const [cx, cy] = l.at;
    if (cx < 4 || cy < 4 || cx >= w - 4 || cy >= h - 4) continue;
    lightsIn++;
    for (const [ex, ey] of l.rays) {
      const len = Math.max(Math.abs(ex), Math.abs(ey)); if (len < 3) continue;
      const seen = new Set(); let tot = 0, gr = 0, last = -1;
      for (let s = 0; s <= len; s++) {
        const x = Math.round(cx + ex * s / len), y = Math.round(cy + ey * s / len);
        if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) break;
        const i = y * w + x; tot++;
        if (ground[i]) { gr++; const k = key(i); if (k !== last) { seen.add(k); last = k; } }
      }
      if (tot >= 3 && gr / tot >= 0.6) shades.push(seen.size);
    }
  }
  const pools = { lights: lights.length, lightsInFrame: lightsIn, rays: shades.length, share34: shades.length ? r2(100 * shades.filter((s) => s === 3 || s === 4).length / shades.length, 1) : null,
    median: median(shades), flat2: shades.length ? r2(100 * shades.filter((s) => s <= 2).length / shades.length, 1) : null, busy5: shades.length ? r2(100 * shades.filter((s) => s >= 5).length / shades.length, 1) : null };

  // units and outline
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let interior = 0, shared = 0, lone = 0, border = 0, flagged = 0, rule = 0, ruleIn = 0, ruleInN = 0;
  const boxes = new Map();
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (!unit(i)) continue;
    const me = id(i), k = key(i);
    let b = boxes.get(me); if (!b) { b = { x0: x, x1: x, y0: y, y1: y, sumL: 0, n: 0 }; boxes.set(me, b); }
    b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
    let isBorder = false, innerL = [], outerL = [], eq = false;
    for (const [dx, dy] of N4) {
      const j = (y + dy) * w + x + dx, same = unit(j) && id(j) === me;
      if (!same) { isBorder = true; outerL.push(luma(j)); } else { innerL.push(luma(j)); if (key(j) === k) eq = true; }
    }
    if (isBorder) {
      border++;
      if (E[i * 4] > 0) flagged++;
      const li = luma(i), inner = innerL.length ? Math.max(...innerL) : Infinity, outer = Math.min(...outerL);
      if ((innerL.length === 0 || li < inner) && li <= outer) rule++;
      // ruleInside (R2 GFX-units): the same rule against the inside only, that is the same-unit neighbours that
      // are not border px themselves and carry no outline flag. A border px on a 1 px stair or a 2 px thin part has only border px
      // inside it (they share the outline color), and the plain rule counts it as a fail.
      let inIn = -Infinity;
      for (const [dx, dy] of N4) {
        const xx = x + dx, yy = y + dy, j = yy * w + xx;
        if (!(unit(j) && id(j) === me) || xx < 1 || yy < 1 || xx >= w - 1 || yy >= h - 1) continue;
        let b2 = false;
        for (const [ex, ey] of N4) { const q = (yy + ey) * w + xx + ex; if (!(unit(q) && id(q) === me)) { b2 = true; break; } }
        if (!b2 && E[j * 4] === 0) inIn = Math.max(inIn, luma(j));   // an interior px (inner lines and joined dots are outline)
      }
      if (inIn > -Infinity) { ruleInN++; if (li < inIn && li <= outer) ruleIn++; }
    } else if (E[i * 4] === 0) {
      interior++; b.sumL += L(i); b.n++;
      if (!eq) lone++;
      let hit = false;
      for (let yy = Math.max(1, y - 4); yy <= Math.min(h - 2, y + 4) && !hit; yy++) for (let xx = Math.max(1, x - 4); xx <= Math.min(w - 2, x + 4); xx++) { const j = yy * w + xx; if (ground[j] && key(j) === k) { hit = true; break; } }
      if (hit) shared++;
    }
  }
  const heights = [], contrast = [], signed = [];
  for (const b of boxes.values()) {
    const bh = b.y1 - b.y0 + 1; if (bh < 6) continue; // fragments at the frame edge or behind props
    heights.push(bh);
    if (!b.n) continue;
    let gs = 0, gn = 0;
    for (let y = Math.max(1, b.y0 - 3); y <= Math.min(h - 2, b.y1 + 3); y++) for (let x = Math.max(1, b.x0 - 3); x <= Math.min(w - 2, b.x1 + 3); x++) {
      if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) continue;
      const i = y * w + x; if (ground[i]) { gs += L(i); gn++; }
    }
    if (gn >= 8) { contrast.push(Math.abs(b.sumL / b.n - gs / gn)); signed.push(b.sumL / b.n - gs / gn); }
  }
  heights.sort((a, b) => a - b);
  const pc = (a, b) => (b ? r2(100 * a / b, 1) : null);   // null when the set is empty (no unit in view)
  const units = { objects: heights.length, interior, sharedGround: pc(shared, interior), lone: pc(lone, interior),
    heights: { median: median(heights), p90: heights.length ? heights[Math.floor(heights.length * 0.9)] : null, max: heights.length ? heights[heights.length - 1] : null },
    contrastL: r2(median(contrast), 3), lighter: signed.length ? r2(100 * signed.filter((v) => v > 0).length / signed.length, 1) : null };
  const outline = { border, flagged: pc(flagged, border), rule: pc(rule, border), ruleInside: pc(ruleIn, ruleInN) };
  // water
  const isW = (i) => W[i * 4 + 3] > 127, isF = (i) => isW(i) && W[i * 4 + 1] > 0;
  let wn = 0, wIn8 = 0, fn = 0;
  const wTones = new Set(), straight = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    let run = 0, prev = -1;
    const close = () => { if (run >= 8) wIn8 += run; run = 0; };
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!isW(i)) { close(); prev = -1; continue; }
      wn++; const k = key(i); wTones.add(k); if (isF(i)) fn++;
      if (k !== prev) close(); run++; prev = k;
    }
    close();
  }
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x; if (!isF(i) || isF((y - dy) * w + x - dx)) continue;   // start of a run
      let L = 0; while (x + L * dx < w - 1 && y + L * dy < h - 1 && isF((y + L * dy) * w + x + L * dx)) L++;
      if (L >= 5) for (let k = 0; k < L; k++) straight[(y + k * dy) * w + x + k * dx] = 1;
    }
  }
  let fs5 = 0; for (let i = 0; i < w * h; i++) if (straight[i]) fs5++;
  const water = { share: r2(100 * wn / ((w - 2) * (h - 2)), 1), tones: wn ? wTones.size : null, flat8: wn ? r2(100 * wIn8 / wn, 1) : null, foam: fn, foamStraight: fn ? r2(100 * fs5 / fn, 1) : null };
  return { ...base, pools, units, outline, water };
}

// ---------- file mode ----------
if (opt.files.length) {
  const frames = opt.files.map((f) => { const img = native(decodePng(fs.readFileSync(f))); return { file: f, scale: img.scale, uniformBlocks: img.blocks ?? null, ...imageMetrics(img, img.scale > 1 ? 1 : 0) }; });
  console.log(JSON.stringify({ mode: 'files', frames }, null, 1));
  process.exit(0);
}

// ---------- live mode ----------
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const t0 = Date.now();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const [VW, VH] = (opt.viewport || '1280x720').split('x').map(Number);
const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: opt.dpr || 1 });
page.on('pageerror', (e) => errors.push(e.message));
if (opt.shots) fs.mkdirSync(opt.shots, { recursive: true });

// Read final, normal, edges and depth in the page; returned as base64 and flipped top-down here.
async function grab(withLights) {
  const r = await page.evaluate((withLights) => {
    const hc = window.__hc;
    const b64 = (a) => { const u = Uint8Array.from(a); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
    const f = hc.readLowRes(), n = hc.readPass('normal'), e = hc.readPass('edges'), d = hc.readPass('depth'), wa = hc.readPass('water');
    let lights = [];
    if (withLights) {
      const o = hc.project(0, 0, 0);
      lights = hc.lights().map((l) => {
        const rays = [];
        for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, q = hc.project(Math.cos(a) * l.radius * 0.8, 0, Math.sin(a) * l.radius * 0.8); rays.push([q[0] - o[0], q[1] - o[1]]); }
        return { at: l.at, radius: l.radius, torch: l.torch, rays };
      });
    }
    return { w: f.w, h: f.h, fin: b64(f.data), nrm: b64(n.data), edg: b64(e.data), dep: b64(d.data), wat: b64(wa.data), lights };
  }, withLights);
  const flip = (s) => { const src = Buffer.from(s, 'base64'), out = new Uint8Array(src.length), row = r.w * 4; for (let y = 0; y < r.h; y++) out.set(src.subarray((r.h - 1 - y) * row, (r.h - y) * row), y * row); return { w: r.w, h: r.h, data: out }; };
  const fin = flip(r.fin), nrm = flip(r.nrm), edg = flip(r.edg), dep = flip(r.dep), wat = flip(r.wat);
  const bg = new Uint8Array(r.w * r.h);
  for (let i = 0; i < r.w * r.h; i++) bg[i] = dep.data[i * 4] === 255 && dep.data[i * 4 + 1] === 255 && dep.data[i * 4 + 2] === 255 ? 1 : 0;
  return { fin, nrm, edg, wat, bg, lights: r.lights };
}
function save(name, img) { if (opt.shots) fs.writeFileSync(path.join(opt.shots, name), encodePng(img)); }

const out = { mode: 'live', site: SITE, quality: opt.quality, seed: opt.seed, fog: opt.fog, bars: opt.bars || 'on', warm: opt.warm, viewport: `${VW}x${VH}`, dpr: opt.dpr || 1, pixels: opt.pixels || null, game: opt.game || 'hollow-crown', title: null, frames: [], errors };
await page.goto(`${SITE}/${opt.game || 'hollow-crown'}/?test&quality=${opt.quality}&seed=${opt.seed}${opt.pixels ? '&pixels=' + opt.pixels : ''}`);
await page.waitForFunction(() => window.__hc, null, { timeout: 90000 });
await page.evaluate(async () => { await window.__hc.ready; });

// Seam row (R2 GFX-light, research change 11): the title frame with sun shadows on and off, ground px only. thin = px that the
// shadows change and that are 1 px wide (both neighbours across one axis unchanged): the straight lines that a
// thin caster (a lamp post) draws through the ground and the pools. longest = the longest straight line of
// thin px (36 angles), gaps of up to 2 px allowed (target under 6). share in % of the frame.
function seamMetrics(on, off, nrm, bg) {
  const { w, h } = on, A = on.data, B = off.data, ch = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) ch[i] = !bg[i] && nrm.data[i * 4 + 3] === 1 && (A[i * 4] !== B[i * 4] || A[i * 4 + 1] !== B[i * 4 + 1] || A[i * 4 + 2] !== B[i * 4 + 2]) ? 1 : 0;
  const thin = new Uint8Array(w * h);
  let n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (!ch[i]) continue;
    if ((!ch[i - 1] && !ch[i + 1]) || (!ch[i - w] && !ch[i + w])) { thin[i] = 1; n++; }
  }
  // Straight runs: from each thin px, step along 36 directions; a step hits when a thin px is within the rounded
  // point; up to 2 misses in a row are allowed (a post shadow is dotted where it crosses the grain).
  let longest = 0;
  const dirs = Array.from({ length: 36 }, (_, k) => [Math.cos(k * Math.PI / 36), Math.sin(k * Math.PI / 36)]);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (!thin[y * w + x]) continue;
    for (const [dx, dy] of dirs) {
      if (thin[Math.round(y - dy) * w + Math.round(x - dx)]) continue;   // not the start of this line
      let t = 1, miss = 0, last = 0;
      for (;;) {
        const xx = Math.round(x + dx * t), yy = Math.round(y + dy * t);
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) break;
        if (thin[yy * w + xx]) { last = t; miss = 0; } else if (++miss > 2) break;
        t++;
      }
      if (last + 1 > longest) longest = last + 1;
    }
  }
  return { thin: r2(100 * n / (w * h), 2), longest };
}

if (opt.title) {
  await page.evaluate(() => { const hc = window.__hc; hc.title(); hc.step(2); hc.debug({ shadows: false }); hc.render(); });
  const gOff = await grab(false);
  await page.evaluate(() => { const hc = window.__hc; hc.debug({ shadows: true }); hc.render(); });
  const g = await grab(false);
  out.title = { ...imageMetrics(g.fin, 1), seam: seamMetrics(g.fin, gOff.fin, g.nrm, g.bg) };
  save(`title-lowres-${opt.quality}.png`, g.fin);
  if (opt.shots) await page.screenshot({ path: path.join(opt.shots, `title-${opt.quality}-1280x720.png`) });
}

await page.evaluate((seed) => window.__hc.start({ side: 'emberhold', hero: 'sela', bot: true, lock: false, seed }), opt.seed);
await page.evaluate(([warm, fog, bars]) => {
  const hc = window.__hc;
  hc.step(warm); hc.command({ type: 'center', on: false });
  hc.debug({ palette: true, outlines: true, glow: true, shadows: true, lights: true, fog: fog !== 'off', dither: true, pass: null, bars: bars !== 'off' });
}, [opt.warm, opt.fog, opt.bars]);
for (const mood of opt.moods) {
  await page.evaluate((mood) => { const hc = window.__hc; hc.setMood(mood); hc.step(150); }, mood);
  let first = true;
  for (const [name, x, z] of opt.spots) {
    const st = await page.evaluate(([name, x, z]) => {
      const hc = window.__hc;
      if (name === 'hero') { const me = hc.state().heroes.find((h) => h.self); if (me) { x = me.x; z = me.z; } }
      hc.camera(x, z); hc.step(1); hc.render(); const s = hc.state(); return { mood: s.mood, time: s.time, tick: s.tick, x, z };
    }, [name, x, z]);
    const g = await grab(true);
    const m = liveMetrics(g.fin, g.nrm, g.edg, g.wat, g.lights, g.bg);
    out.frames.push({ moodName: mood, moodShown: st.mood, spot: name, at: [Math.round(st.x * 10) / 10, Math.round(st.z * 10) / 10], time: st.time, ...m });
    const tag = `${opt.quality}${opt.fog === 'off' ? '-nofog' : ''}`;
    save(`${mood}-${name}-lowres-${tag}.png`, g.fin);
    if (first && opt.shots) await page.screenshot({ path: path.join(opt.shots, `${mood}-${name}-${tag}-1280x720.png`) });
    first = false;
  }
}
await browser.close();

// Means per mood over the spots, for the research table.
const keys = [['colors'], ['runs', 'meanRun'], ['runs', 'share8'], ['runs', 'groundMeanRun'], ['runs', 'groundShare8'], ['steps25'], ['isolated'], ['nearBlack', 'luma40'], ['nearBlack', 'luma40r709'], ['nearBlack', 'planeDark'],
  ['mood', 'meanL'], ['mood', 'green'], ['mood', 'warm'], ['mood', 'violet'], ['pools', 'share34'], ['pools', 'median'], ['units', 'sharedGround'], ['units', 'lone'], ['units', 'contrastL'], ['units', 'lighter'], ['outline', 'flagged'], ['outline', 'rule'], ['outline', 'ruleInside'],
  ['water', 'share'], ['water', 'tones'], ['water', 'flat8'], ['water', 'foamStraight']];
out.byMood = {};
for (const mood of opt.moods) {
  const fr = out.frames.filter((f) => f.moodName === mood), row = {};
  for (const k of keys) {
    const v = fr.map((f) => k.reduce((o, p) => (o == null ? o : o[p]), f)).filter((x) => x != null && Number.isFinite(x));
    row[k.join('.')] = v.length ? r2(v.reduce((a, b) => a + b, 0) / v.length, 3) : null;
  }
  out.byMood[mood] = row;
}
out.seconds = r2((Date.now() - t0) / 1000, 1);
console.log(JSON.stringify(out, null, 1));
process.exit(errors.length ? 1 : 0);
