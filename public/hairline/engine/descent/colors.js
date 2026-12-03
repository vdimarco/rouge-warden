// Colour roles. Each role is a 4 step ramp (dark, mid, light, highlight) per palette.
// Every hex is in core/config.js for that palette or in SHARED. A test checks this.
export const ROLES = {
  // metal: copper (B1), gold (B2), gate metal (B3)
  metal: {
    B1: ['#6b3216', '#a2501f', '#d9772c', '#f2a24a'],
    B2: ['#5c4310', '#a67a1e', '#e0b040', '#ffe08a'],
    B3: ['#5a5240', '#8e8466', '#c8bc90', '#ffc46a'],
  },
  // dielectric and bulk
  diel: {
    B1: ['#0c1c26', '#12303a', '#1a4350', '#1f5a66'],
    B2: ['#0a0d1c', '#11162b', '#1a2140', '#242d56'],
    B3: ['#07071a', '#0d0f2a', '#151a44', '#1f2660'],
  },
  bulk: {
    B1: ['#04080c', '#08121a', '#0c1c26', '#12303a'],
    B2: ['#05060d', '#0a0d1c', '#11162b', '#1a2140'],
    B3: ['#03030a', '#07071a', '#0d0f2a', '#151a44'],
  },
  // barrier layer (Ta/TaN)
  barrier: {
    B1: ['#2a3238', '#4a555c', '#7d8a90', '#b6c2c6'],
    B2: ['#34406e', '#46568c', '#5f72a8', '#8497c4'],
    B3: ['#2c3a70', '#4c64a8', '#7f9ad8', '#bcd0f5'],
  },
  // cyan accent: electron light, visor colour family
  accent: {
    B1: ['#0b5a73', '#1596b8', '#3fe0ff', '#bff8ff'],
    B2: ['#1d5c5c', '#3fa6a0', '#5ff3ff', '#e8ffff'],
    B3: ['#1d6a72', '#3aa6a6', '#6ff0e0', '#d8fff6'],
  },
  // silicon fin
  fin: {
    B1: ['#1a4350', '#1f5a66', '#2b7b86', '#3fe0ff'],
    B2: ['#242d56', '#34406e', '#46568c', '#8497c4'],
    B3: ['#12404a', '#1d6a72', '#3aa6a6', '#6ff0e0'],
  },
  // HfO2 skin
  skin: {
    B1: ['#1f5a66', '#2b7b86', '#3fe0ff', '#bff8ff'],
    B2: ['#1d5c5c', '#3fa6a0', '#6fd49a', '#e8ffff'],
    B3: ['#1f6a4a', '#38b07a', '#8ef0b8', '#d8fff6'],
  },
  // epitaxial source and drain
  epi: {
    B1: ['#6b3216', '#a2501f', '#ff5a2a', '#ffd36b'],
    B2: ['#2a1458', '#4a2a9a', '#7a52e0', '#b49cff'],
    B3: ['#6a1a6a', '#c03ab0', '#ff8ae8', '#ffc46a'],
  },
  // hair (keratin): a dark brown hair with tan lights. Browner and darker than the copper pad, so the two do not
  // merge, and darker than the hero shell, so the hero reads in front of it. (Round 3 used the copper ramp.)
  hair: {
    B1: ['#3a1d10', '#6b3216', '#6e5f52', '#c9b79a'],
    B2: ['#5c4310', '#a67a1e', '#e0b040', '#ffe08a'],
    B3: ['#5a5240', '#8e8466', '#c8bc90', '#ffc46a'],
  },
  // gold: the ball bond and the bond wire (lead-in). Yellower than the copper pad.
  gold: {
    B1: ['#a2501f', '#f2a24a', '#ffd36b', '#fff3c8'],
    B2: ['#5c4310', '#a67a1e', '#e0b040', '#ffe08a'],
    B3: ['#5a5240', '#8e8466', '#c8bc90', '#ffc46a'],
  },
  // far layer: the package cavity behind the scene, two steps above the clear colour
  far: {
    B1: ['#08121a', '#0c1c26', '#12303a', '#1a4350'],
    B2: ['#0a0d1c', '#11162b', '#1a2140', '#242d56'],
    B3: ['#07071a', '#0d0f2a', '#151a44', '#1f2660'],
  },
  // ink: the shared outline colour, for silhouettes and dimension lines
  ink: {
    B1: ['#1a1220', '#1a1220', '#1a1220', '#1a1220'],
    B2: ['#1a1220', '#1a1220', '#1a1220', '#1a1220'],
    B3: ['#1a1220', '#1a1220', '#1a1220', '#1a1220'],
  },
  // silicon atom spheres
  atom: {
    B1: ['#1f5a66', '#2b7b86', '#3fe0ff', '#bff8ff'],
    B2: ['#34406e', '#5f72a8', '#8497c4', '#e0e8f6'],
    B3: ['#1d6a72', '#3aa6a6', '#6ff0e0', '#d8fff6'],
  },
  bond: {
    B1: ['#2a3238', '#4a555c', '#7d8a90', '#b6c2c6'],
    B2: ['#34406e', '#46568c', '#5f72a8', '#8497c4'],
    B3: ['#5a5240', '#8e8466', '#c8bc90', '#fff0c0'],
  },
};

// SHARED colours used by hero, HUD and flash. All are SHARED slots.
export const SH = Object.freeze({
  outline: '#1a1220', shellLight: '#f2e6d0', shellMid: '#c9b79a', shellDark: '#6e5f52',
  visor: '#5ff3ff', visorCore: '#e8ffff', antenna: '#ffb23d', antennaCore: '#fff3c8',
  flash: '#ffffff', ui: '#e8e4dc', panel: '#0b0d14', signal: '#3fe0ff',
});

export const ramp = (role, pal) => ROLES[role][pal];

// All hex strings used by roles for one palette (for tests).
export function rolesHexes(pal) {
  const out = [];
  for (const r of Object.keys(ROLES)) out.push(...ROLES[r][pal]);
  return out;
}

// Clear colour per palette.
export const CLEAR = { B1: '#04080c', B2: '#05060d', B3: '#03030a' };

// Light direction in world space (x right, y toward camera, z up). About unit length.
export const LIGHT = [-0.35, 0.45, 0.82];
export function shadeOf(n) {
  const d = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
  return d < 0 ? 0 : d < 0.5 ? 1 : d < 0.95 ? 2 : 3;
}
