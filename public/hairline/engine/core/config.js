// Global constants and palettes. Source: games/hairline/docs/ART_DIRECTION.md.

export const CONFIG = Object.freeze({
  width: 480,
  height: 270,
  hz: 60,
  dt: 1 / 60,
  maxCatchUp: 5,         // most sim steps per rendered frame
  tile: { side: 16, plan: 8 },
  inputBuffer: 6,        // frames
  maxShadowLights: 8,
  maxLights: 16,
  maxParticles: 2048,
  quality: ['low', 'medium', 'high'],
});

const hexes = (s) => s.trim().split(/\s+/);

// Palette ids: SHARED (16, all views), HUB, B1, B2, B3.
export const PALETTES = Object.freeze({
  SHARED: hexes('#1a1220 #f2e6d0 #c9b79a #6e5f52 #5ff3ff #e8ffff #ffb23d #fff3c8 #ffffff #ff4d4d #7bff9a #d9772c #3fe0ff #7a52e0 #e8e4dc #0b0d14'),
  HUB: hexes(`#0b0c10 #14161d #1e222c #2c323f #424b5c #5f6b80 #8793a8 #b8c2d2 #3a2a1a #6a4a2a #a87a3e #e0b060 #ffe0a0 #12303a #1f5a66 #3fe0ff #5a1f1f #a03a2a #ff7a4a #3d3a2a #6e6a44 #aaa468 #d8d49a #fff4d0`),
  B1: hexes(`#04080c #08121a #0c1c26 #12303a #1a4350 #1f5a66 #2b7b86
    #3a1d10 #6b3216 #a2501f #d9772c #f2a24a #ffd08a
    #0b5a73 #1596b8 #3fe0ff #bff8ff
    #2a3238 #4a555c #7d8a90 #b6c2c6 #ff5a2a #ffd36b #ff8fb0
    #2b2536 #433c50
    #524a60 #62504f`),   // round 4: two grey-violets for the plan floor and its shadows (topdown.jpg). Round 6: the lit
                         // plan floor (one step above #433c50) and the warm floor under the plan hero. B1 has 28; the others 26 at most.
  B2: hexes(`#05060d #0a0d1c #11162b #1a2140 #242d56
    #34406e #46568c #5f72a8 #8497c4 #b4c2e2 #e0e8f6
    #2a1458 #4a2a9a #7a52e0 #b49cff
    #5c4310 #a67a1e #e0b040 #ffe08a #1d5c5c #3fa6a0 #ff6a3a #ffc070 #2d7a5a #6fd49a`),
  B3: hexes(`#03030a #07071a #0d0f2a #151a44 #1f2660
    #2c3a70 #4c64a8 #7f9ad8 #bcd0f5
    #12404a #1d6a72 #3aa6a6 #6ff0e0 #d8fff6
    #5a5240 #8e8466 #c8bc90
    #1f6a4a #38b07a #8ef0b8
    #ff7a2a #ffc46a #fff0c0 #6a1a6a #c03ab0 #ff8ae8`),
});

// Names for the shared slots, in order.
export const SHARED_SLOTS = Object.freeze([
  'OUTLINE', 'SHELL_LIGHT', 'SHELL_MID', 'SHELL_DARK', 'VISOR', 'VISOR_CORE',
  'ANTENNA', 'ANTENNA_CORE', 'FLASH', 'DAMAGE', 'HEAL', 'FABRICATION',
  'SIGNAL', 'TOLERANCE', 'UI_TEXT', 'UI_PANEL',
]);

// Biome accent (rim light colour). Source: ART_DIRECTION.md section 4.
export const RIM = Object.freeze({ HUB: '#ffe0a0', B1: '#3fe0ff', B2: '#b49cff', B3: '#6ff0e0' });

export function paletteFor(id) {
  const biome = PALETTES[id];
  if (!biome) throw new Error('unknown palette ' + id);
  return id === 'SHARED' ? biome.slice() : PALETTES.SHARED.concat(biome);
}

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function isInPalette(id, hex) {
  return paletteFor(id).includes(hex.toLowerCase());
}
