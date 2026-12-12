// The colorblind team cue (R5 P5F, M-META, COMP-11). With the `colorblind` setting on, every other seen
// hero gets a ground ring whose SHAPE says its side, so the sides never rest on red against green alone:
// - ally: a closed ring, light blue;
// - enemy: a ring with four notches (short bars across it, like a gear), orange.
// Both sit on a 1 px ink ring so they read on light and dark ground. Blue against orange is the pair the
// common colour-vision kinds keep apart; the notches carry the meaning on their own (grey-scale safe).
// The player's own hero keeps its faction ring (main.js playerMark) and gets nothing more.
// Source: the shape-plus-colour rule of accessible team marking (WCAG 1.4.1 "Use of Color": colour is
// never the only cue) and the Okabe-Ito colour-blind safe pair (blue #56B4E9-like, orange #E69F00-like).
//
// Interface for main.js (the render loop, after playerMark):
//   const cue = createTeamCue();
//   if (settings.get('colorblind') && st.match) cue.decals(vw, st.match.player.team, drawExtra.self, decals);
// vw: the view world (view/mirror.js f: x, z, team, alive, seen, kind, dying; count). self: the player's
// view index (-1 none). Decal objects are pooled: no allocation per frame after the first.
export const CUE_COLORS = Object.freeze({ ally: '#8fd3ff', enemy: '#ff9a3c', ink: '#0b0e24' });
export const CUE_R = 0.82; // outside the self ring (0.62 to 0.76) and the unit's feet
export const NOTCHES = Object.freeze({ ally: 0, enemy: 4 });
const NOTCH_LEN = 0.42, NOTCH_W = 0.16;

// The cue of one hero as plain shapes (checks read this): [{ shape, r, color, dir?, x0?, z0? }, ...] around (0, 0).
export function cueShapes(rel) {
  const color = CUE_COLORS[rel] || CUE_COLORS.enemy;
  const out = [{ shape: 'ring', r: CUE_R + 0.12, color: CUE_COLORS.ink }, { shape: 'ring', r: CUE_R, color }];
  const n = NOTCHES[rel] ?? 4;
  for (let k = 0; k < n; k++) {
    const a = Math.PI / 4 + (k * Math.PI * 2) / n, c = Math.cos(a), s = Math.sin(a);
    out.push({ shape: 'line', r: NOTCH_LEN, width: NOTCH_W, color, dir: [c, s], x0: c * (CUE_R - NOTCH_LEN / 2), z0: s * (CUE_R - NOTCH_LEN / 2) });
  }
  return out;
}

export function createTeamCue() {
  const pool = [];
  const SH = { ally: cueShapes('ally'), enemy: cueShapes('enemy') };
  const rec = (n) => pool[n] || (pool[n] = { shape: 'ring', x: 0, y: 0, z: 0, r: 1, dir: [0, 1], width: 1, color: null, alpha: 1, dotted: false });
  return {
    // Push the cue decals of every seen hero but self into out. -> decals pushed
    decals(vw, team, self, out) {
      if (!vw || !vw.f) return 0;
      const f = vw.f, n0 = out.length;
      let n = 0;
      for (let i = 0; i < vw.count; i++) {
        if (i === self || !f.alive[i] || f.kind[i] !== 'hero' || (f.dying && f.dying[i]) || (f.seen && !f.seen[i])) continue;
        const shapes = f.team[i] === team ? SH.ally : SH.enemy;
        for (const s of shapes) {
          const d = rec(n++);
          d.shape = s.shape; d.r = s.r; d.color = s.color; d.alpha = 1; d.dotted = false;
          d.x = f.x[i] + (s.x0 || 0); d.z = f.z[i] + (s.z0 || 0);
          if (s.dir) { d.dir[0] = s.dir[0]; d.dir[1] = s.dir[1]; d.width = s.width; }
          out.push(d);
        }
      }
      return out.length - n0;
    },
  };
}
