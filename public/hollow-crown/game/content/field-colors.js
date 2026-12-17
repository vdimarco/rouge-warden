// The paint on a model still selects a slot in the original 48-colour atlas.
// Re-ink those slots for the battlefield without recolouring team flags, bars,
// faction lights or spell accents. Keep the same value order in each ramp.
const pigments = {
  // Blue-violet shadows under trunks and cool slate for masonry.
  '#151c33': '#191e3d', '#192737': '#182940', '#241c34': '#29203f',
  '#284157': '#2b4962', '#352f41': '#413652', '#48464c': '#55475b',
  '#5d605c': '#77625e', '#979779': '#ab9577', '#bdb6a8': '#dac7a8',
  '#3c2a5a': '#453067', '#6a4a9a': '#79539e', '#7a7090': '#8a78a8',
  // Needle undersides through fern, meadow and yellow-green sun.
  '#21372c': '#103340', '#2d5837': '#145854', '#406d48': '#1b7158',
  '#4f8a48': '#38935f', '#86b641': '#73b95e', '#9cca43': '#b5d665',
  '#d4e17d': '#e4ea8d', '#8f9a4e': '#919e58',
  // Deep water through turquoise shoals and the foam lip.
  '#3d818c': '#138f9e',
  '#5fa8c0': '#38c6be', '#a8e0e8': '#92efde',
  // Bark and old terracotta. Preserve a separation between stone and fire.
  '#2b1d1a': '#2d2033', '#3a2a20': '#43283b',
  '#6a4a30': '#805044', '#9c4a2f': '#a95339',
  '#c8703f': '#c96d35', '#e8a15a': '#f4b836',
};

export function fieldColors(colors) {
  return colors.map(c => pigments[c] || c);
}
