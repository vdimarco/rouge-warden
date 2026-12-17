// 9-slice frames drawn from code (BIBLE 13; locked title.webp menu panel). The plain frame is the
// title.webp panel: 1 px dark line, a 2 px tan border, 1 px dark line, a flat navy fill, and a tan
// corner plate with a 2 x 2 dark rivet in each corner. Faction styles (Emberhold brass, Veilwood
// bark) swap the border colors; the faction strip on top is an option for the HUD (`strip: true`).
// Every part is a flat rect, so a frame costs 5 to 30 quads and no extra draw call.

// UI colors. Each one is a color of the shared palette (render/palette.js DEFAULT_PALETTE,
// ARCHITECTURE 3.4), so the UI adds no color to the frame. The BIBLE 10 UI color each one stands
// for is in the comment. The four bar colors are not in the palette yet: they are listed in
// UI_RESERVED, and the palette tool must keep a slot for each (request to G1 and E2).
export const UI_COLORS = {
  ink: '#0b0e24', // outlines
  dark: '#192737', // panel dark #141018 -> title.webp navy fill #182441
  mid: '#232e43', // panel mid #2a2230
  deep: '#0d182c', // pressed fill
  edge: '#48464c', // panel edge #4a3e52
  edgeLight: '#5d605c', // light edge #6e6078
  tan: '#979779', // title.webp border tan #a58575
  rivet: '#3a2a20', // title.webp rivet
  inner: '#6a4a30', // title letters' inner line #5f3f28
  text: '#fff1c9', // text #f2ead8
  dim: '#bdb6a8', // text dim #9a90a0
  cursor: '#e8a15a', // title.webp menu arrow
  gold: '#ffd27a', xp: '#b07aff',
  ally: '#5fd85f', enemy: '#ff4b4b', self: '#ffe066', mana: '#4a8aff',
  shade: '#0b0e24', // cooldown shade (was #000000; drawn at 60%)
  brass: '#c8703f', brassLight: '#ffd27a', crimson: '#7a1f24',
  bark: '#6a4a30', barkDark: '#3a2a20', barkLight: '#9c4a2f', teal: '#5ff2e0', tealDark: '#3d818c',
};
// UI colors the shared palette does not hold yet: the palette must reserve these slots.
export const UI_RESERVED = ['ally', 'enemy', 'self', 'mana'];

const STYLES = {
  plain: { border: 'tan', fill: 'dark', plate: 'tan', rivet: 'rivet' },
  ember: { border: 'brass', fill: 'dark', plate: 'brass', rivet: 'brassLight', strip: 'crimson' },
  veil: { border: 'bark', fill: 'dark', plate: 'bark', rivet: 'barkDark', strip: 'teal' },
};
// Button states change the fill and the border; focus turns the inner dark line gold.
const STATES = {
  normal: {},
  hot: { fill: 'mid' },
  active: { fill: 'deep' },
  disabled: { fill: 'dark', border: 'edge', plate: 'edge', rivet: 'ink' },
};

// rect(x, y, w, h, color, alpha) is any rect function (batch.rect). opts: { style: 'plain'|'ember'|'veil',
//   state: 'normal'|'hot'|'active'|'disabled', focus: bool, alpha (fill only), fill (override),
//   strip: bool (faction strip on top, HUD only), rivets: bool (default true) }
// Big frames (12 px and up on both sides): dark, 2 px border, dark, fill. Small frames: dark, 1 px border, fill.
// Merged style and state colors, made once per pair (R2 GFX-perf: the object spread per frame was
// about 8 KB of UI garbage a frame in a match).
const C = (k) => UI_COLORS[k] || k;
const merged = new Map();
function styleOf(style, state) {
  let byState = merged.get(style);
  if (!byState) { byState = new Map(); merged.set(style, byState); }
  let st = byState.get(state);
  if (!st) {
    const m = { ...STYLES[style] || STYLES.plain, ...STATES[state] };
    st = { border: C(m.border), fill: C(m.fill), plate: C(m.plate), rivet: C(m.rivet), strip: m.strip ? C(m.strip) : null };
    byState.set(state, st);
  }
  return st;
}
const NO_OPTS = Object.freeze({});

export function drawFrame(rect, x, y, w, h, opts = NO_OPTS) {
  if (w < 4 || h < 4) { rect(x, y, w, h, UI_COLORS.ink); return; }
  const st = styleOf(opts.style, opts.state || 'normal');
  const ink = UI_COLORS.ink, big = w >= 12 && h >= 12;
  // Interactive plates use a chamfered rim. The display-only HUD boxes
  // keep the heavier square rail so they read differently from controls.
  if (opts.state && w >= 12 && h >= 11) {
    const focus = opts.focus || opts.state === 'hot';
    const accent = opts.style === 'veil' ? UI_COLORS.teal : UI_COLORS.gold;
    const lit = opts.state === 'disabled' ? UI_COLORS.edge : focus ? accent :
      opts.style === 'veil' ? UI_COLORS.tealDark : opts.style === 'ember' ? UI_COLORS.cursor : UI_COLORS.tan;
    const base = focus ? lit : opts.style === 'veil' ? UI_COLORS.tealDark : UI_COLORS.inner;
    const face = opts.state === 'active' ? UI_COLORS.deep : focus ? UI_COLORS.mid : st.fill;
    rect(x + 2, y, w - 4, h, ink); rect(x, y + 2, w, h - 4, ink);
    rect(x + 1, y + 1, w - 2, h - 2, base);
    rect(x + 2, y + 1, w - 4, 1, lit);
    rect(x + 1, y + 2, 1, h - 5, lit);
    rect(x + 2, y + 2, w - 4, h - 4, face);
    if (w >= 27 && h >= 15) {
      rect(x + 3, y + 2, w - 6, 1, focus ? UI_COLORS.inner : UI_COLORS.mid);
      for (let side = 0; side < 2; side++) {
        const px = side ? x + w - 5 : x + 2;
        rect(px, y + 1, 3, 1, lit);
        rect(px + (side ? 2 : 0), y + 2, 1, 2, lit);
      }
    }
    return;
  }
  const b = big ? 2 : 1; // border width
  rect(x, y, w, h, ink); // outer dark line
  rect(x + 1, y + 1, w - 2, h - 2, st.border);
  const ix = x + 1 + b, iy = y + 1 + b, iw = w - 2 - 2 * b, ih = h - 2 - 2 * b;
  if (big) {
    rect(ix, iy, iw, ih, opts.focus ? UI_COLORS.gold : ink); // inner dark line (gold when focused)
    rect(ix + 1, iy + 1, iw - 2, ih - 2, opts.fill || st.fill, opts.alpha);
  } else {
    rect(ix, iy, iw, ih, opts.fill || st.fill, opts.alpha);
    if (opts.focus && iw > 2 && ih > 2) { // small frames: gold ring inside the border
      const f = UI_COLORS.gold;
      rect(ix, iy, iw, 1, f); rect(ix, iy + ih - 1, iw, 1, f); rect(ix, iy + 1, 1, ih - 2, f); rect(ix + iw - 1, iy + 1, 1, ih - 2, f);
    }
  }
  if (opts.strip && st.strip && big && w > 12) rect(ix + 1, iy + 1, iw - 2, h >= 20 ? 2 : 1, st.strip);
  // Corner plates with rivets: a 4 x 4 border-colored plate over the corner, a 2 x 2 rivet in it.
  if (big && opts.rivets !== false && w >= 16 && h >= 16) {
    const p = st.plate, r = st.rivet;
    for (let k = 0; k < 4; k++) {
      const px = k & 1 ? x + w - 5 : x + 1, py = k & 2 ? y + h - 5 : y + 1;
      rect(px, py, 4, 4, p);
      rect(px + 1, py + 1, 2, 2, r);
    }
  }
}
