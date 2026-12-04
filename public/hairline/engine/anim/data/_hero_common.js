// Shared pieces of the three hero rigs. Plain data and two small helpers.
// The design is games/hairline/refs/locked/hero_sheet.jpg at the audit A2 sizes.

export const HERO_PALETTE = {
  OUT: '#1a1220',
  SHELL_L: '#f2e6d0',
  SHELL_M: '#c9b79a',
  SHELL_D: '#6e5f52',
  VISOR: '#5ff3ff',
  VISOR_C: '#e8ffff',
  COPPER: '#d9772c',
  ANT: '#ffb23d',
  ANT_C: '#fff3c8',
  FLASH: '#ffffff',
};

// Three flat tones of the cream shell. Each tone keeps its colour over a wide range of light:
// the light tone is SHELL_L, the mid tone SHELL_M, the dark tone SHELL_D. Form comes from which
// tone a piece uses, not from dither. The outline colour goes first (rig.outlinePrepend adds it
// on outlined parts; detail parts with no outline use the O_ lists).
export const T_L = ['SHELL_M', 'SHELL_L', 'SHELL_L', 'SHELL_L'];
export const T_M = ['SHELL_D', 'SHELL_M', 'SHELL_M', 'SHELL_L'];
export const T_D = ['SHELL_D', 'SHELL_D', 'SHELL_D', 'SHELL_M'];
export const T_PIPE = ['SHELL_D', 'COPPER', 'COPPER', 'ANT'];
export const O_L = ['OUT', ...T_L];
export const O_M = ['OUT', ...T_M];
export const O_D = ['OUT', ...T_D];

const FLAT = { mode: 'flat' };

// An outlined body piece.
export function piece(id, bone, prim, at, z, ramp, extra) {
  return { id, bone, prim, ...(at ? { at } : {}), z, mat: { ramp }, bevel: FLAT, outline: 'inherit', ...(extra || {}) };
}
// A detail on top of a piece: no outline of its own.
export function detail(id, bone, prim, at, z, ramp, extra) {
  return { id, bone, prim, ...(at ? { at } : {}), z, mat: { ramp }, bevel: FLAT, outline: 'none', ...(extra || {}) };
}
export const rbox = (w, h, r = 0) => ({ t: 'rbox', size: [w, h], r });
export const box3 = (w, h, d, r = 0) => ({ t: 'box3', size: [w, h, d], r });

export const VISOR_GLOW = (radius) => ({ slot: 'VISOR', k: 1.0, light: { color: 'VISOR', radius, k: 0.45, shadow: false } });
export const CORE_GLOW = { slot: 'VISOR_C', k: 1.5 };
export const TIP_GLOW = (radius) => ({ slot: 'ANT', k: 1.0, light: { color: 'ANT', radius, k: 0.5, shadow: false } });
