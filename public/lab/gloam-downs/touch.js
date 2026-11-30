// Gloam Downs: the touch controls' plan (openspec/changes/gloam-downs-touch). Where the round buttons go, how big they are, where the
// stick rests and where the Use prompt and the first-run hint sit, for any window. The page (main.js) puts the buttons where touchLayout
// says, and input.js asks pickButton which button a touch that lands just off a button meant. All of it is pure, so Node tests use it.
//
// The plan: Attack is the big button in the bottom-right corner, and the others sit on rings around it, as a thumb sweeps from the
// corner (ring 1 nearest, then ring 2, ...). Each ring is a quarter circle from the left of Attack (180°) up to above it (90°), cut where
// it would cross the stick's half of an upright phone or reach the tools at the top. Along a ring the buttons are spread evenly, never
// closer than their gap. The easiest slots (ring 1, then those nearest the bottom-right corner on each next ring) go to the buttons pressed
// most in a fight or in a pinch: Roll, Jump, Heal, Ability 1, Ability 2, then the off-hand.

// the buttons in the order they get the easiest slots
export const TOUCH_ORDER = ['roll', 'jump', 'heal', 'ab1', 'ab2', 'off'];
// how far past its drawn edge a touch still counts for a button, px (pickButton)
export const SLOP = 14;
// the stick: dead size and full tilt, px from where the thumb landed, and how far the knob travels
export const STICK = { dead: 6, full: 52, travel: 44 };

/* (gloam-downs-calm-camera) where a first touch on the view holds the stick: the left half, and on an upright phone only its lower
   part, below STICK_TOP of the height, where the thumb rests (C7). Higher up on the left, as anywhere on the right, a touch looks: in
   the lower 40% of an upright phone only 18 to 33% of the right half was free to look. A phone on its side or a wider window keeps
   the whole left half */
export const STICK_TOP = 0.45;
export const stickTakes = (x, y, w, h) => x < w * 0.5 && (h <= w || y >= STICK_TOP * h);
/* the look drag's turn per px: LOOK_YAW, or more on a narrow window, so a swipe across the look band (half the width) turns at
   least LOOK_TURN (C6: one swipe turned 66 to 84° there, and the camera felt as if it would not come round) */
export const LOOK_YAW = 0.009, LOOK_PITCH = 0.006, LOOK_TURN = (120 * Math.PI) / 180;
export const touchYaw = w => Math.max(LOOK_YAW, LOOK_TURN / Math.max(1, w / 2));

// how far up the stick rests on a tablet, so its ring and MOVE stay over the gear row (gear.css: 14 px from the bottom, 40 px tall), px
export const GEAR_CLEAR = 46;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rad = d => (d * Math.PI) / 180;

/* the kind of window: 'portrait' (an upright phone), 'landscape' (a phone on its side: wider than tall and 500 px tall or less) or
   'tablet' (any other window wider than tall, such as 800x600 or 1280x720 with a touch screen) */
export function touchKind(w, h) {
  if (h > w) return 'portrait';
  return h <= 500 ? 'landscape' : 'tablet';
}

/* the plan for a window of w x h px (the part inside the safe areas). o.run: the run's buttons (else the explorer's Jump alone, in
   Attack's place). o.top: the lowest y the buttons may reach up to (under the tools), px from the top. -> { kind, a (Attack's size), s
   (the others' size), gap, buttons: { attack|jump|roll|heal|ab1|ab2|off: { x, y, d } } (centre and size, px from the top left),
   stick: { x, y, d } (where it rests), top (the highest button's top edge), left (the leftmost button's left edge), split (x past
   which a touch is the stick's) } */
export function touchLayout(w, h, o = {}) {
  const run = o.run !== false, kind = touchKind(w, h), split = w / 2;
  const top = o.top ?? 112;
  let a, s, gap, m, mb;
  if (kind === 'portrait') {
    m = 8; mb = 12; gap = 10;
    a = clamp(Math.round(w * 0.25), 80, 92);
    // the second column of buttons must stay right of the half-way line, 2 px clear
    s = clamp(Math.floor(split - m - gap - 2 - a), 60, 68);
  } else if (kind === 'landscape') {
    m = 10; mb = 10; gap = 12;
    a = clamp(Math.round(h * 0.23), 80, 92);
    s = clamp(Math.round(a * 0.72), 60, 68);
  } else {
    m = 16; mb = 16; gap = 12;
    a = 92; s = 68;
  }
  const ax = w - m - a / 2, ay = h - mb - a / 2;
  const buttons = {};
  // the stick rests in the bottom-left corner, as far in as Attack is from its own corner; on a tablet the gear row holds the bottom-left
  // corner (gear.css, 54 px from the bottom), so the stick rests on top of it, GEAR_CLEAR px up
  const sd = kind === 'tablet' ? 132 : 120, lift = kind === 'tablet' ? GEAR_CLEAR : 0;
  const stick = { x: m + 12 + sd / 2, y: h - mb - 8 - lift - sd / 2, d: sd };
  if (!run) {
    buttons.jump = { x: ax, y: ay, d: a };
    return { kind, a, s, gap, buttons, stick, top: ay - a / 2, left: ax - a / 2, split };
  }
  buttons.attack = { x: ax, y: ay, d: a };
  // the slots, ring by ring, until there is one for each button
  const slots = [];
  for (let k = 0; slots.length < TOUCH_ORDER.length && k < 6; k++) {
    const R = a / 2 + gap + s / 2 + k * (s + gap);
    // the ring's range: up to 180° (left), cut where the button would cross the half-way line (upright) or leave the screen's left
    const room = (kind === 'portrait' ? ax - s / 2 - split - 2 : ax - s / 2 - m) / R;
    const hi = room >= 1 ? 180 : (Math.acos(-room) * 180) / Math.PI;
    // down to 90° (above Attack), or less where the button would reach the tools: above top it is cut
    const up = (ay - s / 2 - top) / R;
    const lo = up >= 1 ? 90 : 180 - (Math.asin(Math.max(0, up)) * 180) / Math.PI;
    if (hi < lo) continue;
    const step = (2 * Math.asin(Math.min(1, (s + gap) / (2 * R))) * 180) / Math.PI;
    const n = Math.min(TOUCH_ORDER.length - slots.length, Math.floor((hi - lo) / step + 1e-9) + 1);
    if (n < 1) continue;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? (hi - lo > 1 ? (hi + lo) / 2 : hi) : hi - (i * (hi - lo)) / (n - 1);
      slots.push({ k, t, x: ax + R * Math.cos(rad(t)), y: ay - R * Math.sin(rad(t)) });
    }
  }
  // the easiest first: the inner ring, then the nearest to the bottom-right corner, where the thumb's root is, the left one first on a tie
  const reach = p => Math.round(Math.hypot(w - p.x, h - p.y));
  slots.sort((p, q) => p.k - q.k || reach(p) - reach(q) || q.t - p.t);
  TOUCH_ORDER.forEach((name, i) => { const p = slots[i]; if (p) buttons[name] = { x: p.x, y: p.y, d: s }; });
  const list = Object.values(buttons);
  return { kind, a, s, gap, buttons, stick, top: Math.min(...list.map(b => b.y - b.d / 2)), left: Math.min(...list.map(b => b.x - b.d / 2)), split };
}

/* the button a touch at (x, y) meant: the one whose drawn edge is nearest, if that is no more than slop px away. buttons: [{ name, x, y,
   d }] (centres and sizes). minX: a touch left of it never counts past a drawn edge (the stick's half). -> name or null */
export function pickButton(x, y, buttons, { slop = SLOP, minX = -Infinity } = {}) {
  let best = null, bestE = Infinity;
  for (const b of buttons) {
    if (!b) continue;
    const e = Math.hypot(x - b.x, y - b.y) - b.d / 2;
    if (e > 0 && x < minX) continue;
    if (e <= slop && e < bestE) { best = b.name; bestE = e; }
  }
  return best;
}

/* the stick's tilt for a thumb dx, dy px from where it landed (screen axes: y down) -> { mx, mz } in -1..1 (mz forward), and the knob's
   offset { kx, ky }, held to the ring */
export function stickMove(dx, dy, P = STICK) {
  const l = Math.hypot(dx, dy), k = l > P.travel ? P.travel / l : 1;
  const out = { mx: 0, mz: 0, kx: dx * k, ky: dy * k };
  if (l > P.dead) { const m = Math.min(1, (l - P.dead) / (P.full - P.dead)); out.mx = (dx / l) * m; out.mz = (-dy / l) * m; }
  return out;
}

/* where the hall's Use prompt goes on a touch screen, from the plan: upright, at the right just over the highest button (the right
   thumb's, away from the stick); on its side or a tablet, at the bottom between the stick and the buttons. -> { right?, left?, bottom,
   maxW, centre } in px (bottom from the bottom edge, inside the safe areas) */
export function usePlace(L, w, h) {
  if (L.kind === 'portrait') return { right: 8, bottom: Math.round(h - L.top + 10), maxW: Math.round(w - 16), centre: false };
  const sr = L.stick.x + L.stick.d / 2, room = L.left - sr;
  return { left: Math.round(sr + room / 2), bottom: 12, maxW: Math.round(room - 16), centre: true };
}
