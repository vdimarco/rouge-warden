// Shared color list for the map props (package G1): the locked core palette (LOCKED.md, BIBLE 10.1)
// plus the place colors the props use. Each recipe lists it as its palette, so every part color
// is checked by validateRecipe. The renderer maps each place to its own 48 colors.
export const PROP_PALETTE = Object.freeze([
  '#0b0e24', '#0d182c', '#111930', '#192737', '#232e43', '#284157',
  '#352f41', '#48464c', '#5d605c', '#979779', '#bdb6a8', '#151c33', '#241c34',
  '#1a2a26', '#20342a', '#2d5837', '#406d48', '#4f8a48', '#86b641', '#9cca43', '#d4e17d',
  '#1f3a5a', '#2f6a8a', '#3d818c', '#5fa8c0', '#a8e0e8', '#e8fbff',
  '#5a2e22', '#9c4a2f', '#c8703f', '#e8a15a', '#7a1f24', '#ffb347', '#ffd27a', '#fff1c9',
  '#2a1d1c', '#3a2a20', '#6a4a30', '#3c2a5a', '#6a4a9a', '#b07aff', '#5ff2e0', '#c8fff4',
  '#a8301a', '#ff6a1f', '#ffb02e', '#fff0c0', '#9fb8ff', '#8aa8ff', '#ff7ad8', '#7dffb0',
  '#8e8a86', '#6a6458',
]);
