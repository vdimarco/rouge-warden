// Match controls. Keep the full rectangular touch target even when its painted corners step in.
// All marks are opaque, on the UI grid and in the same palette as the character portraits.
import { N } from './widgets.js';

const CUSTOM = { id: null, frame: false };
function mark(ui, r, id) {
  CUSTOM.id = id;
  ui.panel(r.x, r.y, r.w, r.h, CUSTOM);
}

// Clipped plates, with four small steps to round the thumb buttons. One UI batch.
function plate(ui, x, y, w, h, cut, color) {
  ui.rect(x, y + cut, w, h - 2 * cut, color);
  for (let j = 0; j < cut; j++) {
    const d = cut - j;
    ui.rect(x + d, y + j, w - 2 * d, 1, color);
    ui.rect(x + d, y + h - 1 - j, w - 2 * d, 1, color);
  }
}

// Shadow, burnished rim, face, then the highlight on the sunward edge.
export function bezel(ui, r, id, held, rim = N.amber, face = N.dark, cut = 4) {
  const { x, y, w, h } = r;
  if (id) mark(ui, r, id);
  const c = Math.min(cut, (Math.min(w, h) - 4) >> 1);
  const light = held ? N.glow : rim;
  plate(ui, x, y, w, h, c, N.ink);
  plate(ui, x + 1, y + 1, w - 2, h - 3, c - 1, held ? N.teal : rim === N.stone ? N.edge : N.inner);
  plate(ui, x + 2, y + 2, w - 4, h - 5, c - 2, held ? N.water1 : face);
  ui.rect(x + c, y + 1, w - c * 2, 1, light);
  ui.rect(x + 1, y + c, 1, (h - c * 2) >> 1, light);
  ui.rect(x + w - 2, y + c, 1, (h - c * 2) >> 1, light);
  for (let i = 1; i < c - 1; i++) {
    ui.rect(x + c - i, y + 1 + i, 1, 1, light);
    ui.rect(x + w - 1 - c + i, y + 1 + i, 1, 1, light);
  }
  if (rim !== N.stone) ui.rect(x + (w >> 1) - 2, y + 1, 4, 1, N.cream);
}

function gem(ui, x, y, c) {
  ui.rect(x - 1, y - 2, 3, 5, c);
  ui.rect(x - 2, y - 1, 5, 3, c);
  ui.rect(x, y, 1, 1, N.ink);
}

// Tiny pictograms, compiled once into horizontal runs. The symbols share a limited ramp.
const colors = { c: N.cream, g: N.gold, a: N.amber, b: N.brass, j: N.teal, t: N.water2, k: N.ink, f: N.foam, s: N.water3 };
function glyph(rows) {
  const spans = [];
  rows.forEach((line, j) => {
    for (let i = 0; i < line.length;) {
      const start = i, c = line[i++];
      while (line[i] === c) i++;
      if (colors[c]) spans.push({ x: start - (line.length >> 1), y: j - (rows.length >> 1), w: i - start, c: colors[c] });
    }
  });
  return (ui, x, y) => {
    for (let i = 0; i < spans.length; i++) {
      const s = spans[i];
      ui.rect(x + s.x, y + s.y, s.w, 1, s.c);
    }
  };
}
const marks = {
  recall: glyph([
    '.....cc.....', '....cccc.gg.', '...ccffccgg.', '..ccffffccg.', '.ccffffffcc.', 'ccffffffffcc',
    '..ffffssss..', '..ffffssss..', '..ffkkkkss..', '..ffkjjkss..', '..ffkjjkss..', '.gggggggggg.',
  ]),
  holdFast: glyph([
    '....cccc....', '.cccgjjgccc.', 'cgttjjjjttgc', 'cgttjjjjttgc', 'cgttjffjttgc', 'cgttjffjttgc',
    '.gttjffjttg.', '.gttjjjjttg.', '..gttjjttg..', '...gtjjtg...', '....agga....', '.....aa.....',
  ]),
  shop: glyph([
    '...gggggg...', '..gccccccg..', '.gcccggggga.', 'gccgggggggga', 'gcgggaagggga', 'gcggaaaagggb',
    'ggggaaaagggb', 'aggggaaggggb', 'agggggggaggb', '.agggggaagb.', '..aaaaaaab..', '...bbbbbb...',
  ]),
  bag: glyph([
    '....aggga...', '...ag...ga..', '...ag...ga..', '..gggggggg..', '.cggaaaaaab.', '.cgggaaaaab.',
    '.aaaaaggaab.', '.akkkggkkkb.', '.aggagggaab.', '.agaaaaaaab.', '.agaaaaaaab.', '..bbbbbbbb..',
  ]),
};
export function utility(ui, r, id, wid, down) {
  const cx = r.x + (r.w >> 1), cy = r.y + ((r.h - 1) >> 1) + (down ? 1 : 0);
  bezel(ui, r, wid, down, id === 'shop' ? N.gold : N.tan, id === 'shop' ? N.pave : N.dark);
  if (id === 'pause') {
    ui.rect(cx - 5, cy - 5, 4, 10, N.cream);
    ui.rect(cx + 1, cy - 5, 4, 10, N.cream);
    ui.rect(cx - 5, cy + 4, 4, 1, N.amber);
    ui.rect(cx + 1, cy + 4, 4, 1, N.amber);
  } else marks[id]?.(ui, cx, cy);
}

// An ivory broadsword on lacquer. A single blade keeps attack distinct from cancel.
export function attackButton(ui, r, hold) {
  const cx = r.x + (r.w >> 1), cy = r.y + ((r.h - 1) >> 1);
  const blade = Math.min(12, (r.h >> 1) - 4);
  bezel(ui, r, 'touch:attack', hold >= 0, N.gold, N.crimson, Math.floor(r.w * 0.26));
  for (let k = -1; k <= 1; k += 2) {
    const x = cx + k * Math.min(10, (r.w >> 1) - 6);
    if (r.w >= 28) {
      ui.rect(x, cy - 5, 1, 7, N.brass);
      ui.rect(x - k, cy - 3, 1, 4, N.amber);
      ui.rect(x + k, cy - 6, 1, 3, N.gold);
    }
  }
  const y = cy + Math.floor(blade * 0.32);
  ui.rect(cx - 2, cy - blade + 2, 5, blade + y - cy - 2, N.ink);
  ui.rect(cx - 2, cy - blade + 2, 4, blade + y - cy - 2, N.cream);
  ui.rect(cx, cy - blade + 1, 2, blade + y - cy - 1, N.ice);
  ui.rect(cx - 1, cy - blade + 1, 2, 2, N.cream);
  ui.rect(cx, cy - blade, 1, 1, N.cream);
  ui.rect(cx - 1, y + 1, 3, 4, N.brass);
  ui.rect(cx - 5, y, 11, 2, N.gold);
  ui.rect(cx - 6, y - 1, 2, 2, N.cream);
  ui.rect(cx + 5, y - 1, 2, 2, N.cream);
  ui.rect(cx - 2, y + 4, 5, 2, N.gold);
  ui.rect(cx - 1, y, 3, 2, N.teal);
  if (hold >= 0) {
    const width = (r.w >> 2) * 2;
    ui.rect(cx - width / 2, r.y + r.h - 4, width, 2, N.ink);
    ui.rect(cx - width / 2, r.y + r.h - 4, Math.round(width * hold), 2, hold >= 1 ? N.teal : N.gold);
  }
}

export function itemWell(ui, r, id, filled, down) {
  bezel(ui, r, id, down, filled ? N.tan : N.stone, filled ? N.dark : N.deep, 3);
  if (!filled) gem(ui, r.x + (r.w >> 1), r.y + ((r.h - 1) >> 1), N.slate);
}

// A small compass rose hints at the drag zone, without masking the battlefield.
export function compass(ui, r) {
  const cx = r.x + (r.w >> 1), cy = r.y + (r.h >> 1), rad = (r.w >> 1) - 3;
  const face = Math.min(6, rad - 3);
  for (let d = -1; d <= 1; d += 2) {
    const x = cx + rad * d, y = cy + rad * d;
    ui.rect(x - 1, cy - 3, 3, 7, N.ink);
    ui.rect(cx - 3, y - 1, 7, 3, N.ink);
    ui.rect(x, cy - 2, 1, 5, N.gold);
    ui.rect(cx - 2, y, 5, 1, N.gold);
    ui.rect(x + d, cy - 1, 1, 3, N.cream);
    ui.rect(cx - 1, y + d, 3, 1, N.cream);
    for (let j = -1; j <= 1; j += 2) {
      const a = Math.round(rad * .7);
      ui.rect(cx + a * j - 1, cy + a * d - 1, 3, 3, N.ink);
      ui.rect(cx + a * j, cy + a * d, 1, 1, N.teal);
    }
  }
  plate(ui, cx - face, cy - face, 2 * face + 1, 2 * face + 1, 3, N.ink);
  plate(ui, cx - face + 1, cy - face + 1, 2 * face - 1, 2 * face - 1, 2, N.water1);
  gem(ui, cx, cy, N.teal);
}

// Compass points and partial arcs leave the world visible inside the stick ring.
const KNOB = { x: 0, y: 0, w: 16, h: 16 };
export function drawStick(ui, L, st, radius) {
  const cx = Math.round(st.x0 / L.cssPerUi), cy = Math.round(st.y0 / L.cssPerUi);
  const r = Math.round(radius / L.cssPerUi);
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    const x = cx + Math.round(Math.cos(a) * r), y = cy + Math.round(Math.sin(a) * r);
    if (i % 4 === 0) {
      gem(ui, x, y, N.ink);
      ui.rect(x - 1, y - 1, 3, 3, N.gold);
    } else {
      ui.rect(x - 1, y - 1, 3, 3, N.ink);
      ui.rect(x, y, 1, 1, N.teal);
    }
  }
  gem(ui, cx, cy, N.cream);
  // Thumb travel past the ring still steers. The knob stays on the compass.
  const dx = st.x - st.x0, dy = st.y - st.y0;
  const limit = Math.min(1, radius / (Math.hypot(dx, dy) || 1));
  const x = Math.round((st.x0 + dx * limit) / L.cssPerUi), y = Math.round((st.y0 + dy * limit) / L.cssPerUi);
  KNOB.x = x - 8; KNOB.y = y - 8;
  bezel(ui, KNOB, 'touch:knob', true);
  gem(ui, x, y - 1, N.glow);
}
