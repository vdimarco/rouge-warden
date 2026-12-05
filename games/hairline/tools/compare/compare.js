// Compare page logic. Exposes window.__compare.run(...) for the Playwright script.
import { compareImages, diffImage } from '../lib/mask.js';
import { PALETTES } from '/engine/core/config.js';

function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image failed to load')); i.src = src; });
}
// Copy an image (optionally cropped to [x,y,w,h]) onto a canvas. All later steps use canvases.
function toCanvas(img, crop) {
  const sw = img.naturalWidth || img.width, sh = img.naturalHeight || img.height;
  const [x, y, w, h] = crop || [0, 0, sw, sh];
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d', { willReadFrequently: true }).drawImage(img, x, y, w, h, 0, 0, w, h);
  return c;
}
function readImage(c) {
  return { data: c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
}
function paletteList(id) { return id ? [...PALETTES.SHARED, ...(PALETTES[id] || [])] : null; }

// Draw `img` cropped to `bb` and scaled to fit a size x size canvas, centred.
function fitDraw(g, img, bb, size) {
  const k = size / Math.max(bb.w, bb.h);
  const w = Math.round(bb.w * k), h = Math.round(bb.h * k);
  g.imageSmoothingEnabled = false;
  g.drawImage(img, bb.x, bb.y, bb.w, bb.h, Math.floor((size - w) / 2), Math.floor((size - h) / 2), w, h);
}

// opts: { ref, render (data URLs or URLs), palette:'B1'|..., align:'bbox'|'none', size, tol, cropRef, cropRender }
async function run(opts) {
  const [r0, p0] = await Promise.all([loadImage(opts.ref), loadImage(opts.render)]);
  // opts.cropRef and opts.cropRender: [x,y,w,h] in image pixels, to cut the hero out of a scene.
  const ri = toCanvas(r0, opts.cropRef), pi = toCanvas(p0, opts.cropRender);
  const A = readImage(ri), B = readImage(pi);
  const align = opts.align || 'bbox', size = opts.size || 128;
  const pal = paletteList(opts.palette);
  // Render side: exact palette colours when a palette is given. Reference side: distance from its background.
  const res = compareImages(A, B, {
    align, size, tol: opts.tol || 40,
    optsB: pal ? { palette: pal, paletteTol: 4, tol: 6, bg: 'auto' } : undefined,
  });
  const S = 256;
  const dispW = align === 'none' ? A.w : S;
  // Side by side.
  const side = document.getElementById('side');
  const g1 = side.getContext('2d');
  const h = align === 'none' ? A.h : S;
  side.width = dispW * 2 + 4; side.height = h;
  g1.fillStyle = '#000'; g1.fillRect(0, 0, side.width, side.height);
  g1.imageSmoothingEnabled = false;
  const bbA = res.bbA || { x: 0, y: 0, w: A.w, h: A.h };
  const bbB = res.bbB || { x: 0, y: 0, w: B.w, h: B.h };
  const fit = align === 'bbox';
  const tmpA = document.createElement('canvas'); tmpA.width = tmpA.height = fit ? S : 0;
  const tmpB = document.createElement('canvas'); tmpB.width = tmpB.height = fit ? S : 0;
  if (fit) {
    fitDraw(tmpA.getContext('2d'), ri, bbA, S);
    fitDraw(tmpB.getContext('2d'), pi, bbB, S);
    g1.drawImage(tmpA, 0, 0); g1.drawImage(tmpB, S + 4, 0);
  } else { g1.drawImage(ri, 0, 0); g1.drawImage(pi, 0, 0, B.w, B.h, A.w + 4, 0, A.w, A.h); }
  // Overlay at 50 percent.
  const ov = document.getElementById('overlay');
  ov.width = dispW; ov.height = h;
  const g2 = ov.getContext('2d');
  g2.fillStyle = '#000'; g2.fillRect(0, 0, ov.width, ov.height);
  g2.imageSmoothingEnabled = false;
  if (fit) { g2.drawImage(tmpA, 0, 0); g2.globalAlpha = 0.5; g2.drawImage(tmpB, 0, 0); } else { g2.drawImage(ri, 0, 0); g2.globalAlpha = 0.5; g2.drawImage(pi, 0, 0, B.w, B.h, 0, 0, A.w, A.h); }
  g2.globalAlpha = 1;
  // Diff of the compared masks, scaled up for display.
  const dv = document.getElementById('diff');
  const dimg = diffImage(res.maskA, res.maskB, res.w, res.h);
  const tmp = document.createElement('canvas'); tmp.width = res.w; tmp.height = res.h;
  tmp.getContext('2d').putImageData(new ImageData(dimg, res.w, res.h), 0, 0);
  dv.width = fit ? S : res.w; dv.height = fit ? S : res.h;
  const g3 = dv.getContext('2d'); g3.imageSmoothingEnabled = false; g3.drawImage(tmp, 0, 0, dv.width, dv.height);

  const score = { iou: +res.iou.toFixed(4), differPct: +res.differPct.toFixed(2), areaRef: res.areaA, areaRender: res.areaB, align, compared: [res.w, res.h], palette: opts.palette || null };
  document.getElementById('score').textContent = `IoU ${score.iou}  (${score.differPct}% of the silhouette differs)`;
  return { score, png: { side: side.toDataURL('image/png'), overlay: ov.toDataURL('image/png'), diff: dv.toDataURL('image/png') } };
}

window.__compare = { run, ready: true };

// Manual use: pick two files.
const fileUrl = (f) => new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
document.getElementById('go').onclick = async () => {
  const a = document.getElementById('fref').files[0], b = document.getElementById('frender').files[0];
  if (!a || !b) return;
  await run({ ref: await fileUrl(a), render: await fileUrl(b), align: document.getElementById('align').value, palette: document.getElementById('pal').value || null });
};
