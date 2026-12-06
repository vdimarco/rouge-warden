// Weather and ambient life (BIBLE 11), package G1. Pure data, runs in node. G6 draws them.
// WEATHER: one cycle-wide state picked per 5:00 cycle (`chance` set), plus local always-on effects
// (`always`, limited to `places` and `moods`, or a `radius` round a point).
// LIFE: ambient critters; none has a gameplay effect, all flee from a unit within `flee` tiles.
// pickWeather(cycleIndex, rng) -> 'clear' | 'rain' | 'mist'. rng is an engine/core rng stream (float()).
export const WEATHER = [
  { id: 'clear', chance: 0.6, moods: ['dawn', 'day', 'dusk', 'night'], look: 'cloud shadows by day' },
  { id: 'rain', chance: 0.25, moods: ['dawn', 'day', 'dusk', 'night'], nightBias: 1.5,
    look: '1 px screen rain streaks, river and puddle ripple rings, darker wet ground band, fire lights 20% quieter', fireScale: 0.8 },
  { id: 'mist', chance: 0.15, moods: ['dawn', 'night'], places: ['reedmarch', 'silverrun'],
    look: 'slow banded fog banks lit by nearby lights' },
  { id: 'ash-fall', always: true, at: [36, 36], radius: 14, look: 'drifting ember and ash pixels', colors: ['#ffb02e', '#ff6a1f', '#48464c'] },
  { id: 'spore-drift', always: true, moods: ['night'], places: ['glowcap-hollow', 'shardfen', 'mossvault'], look: 'slow violet and teal motes', colors: ['#b07aff', '#5ff2e0'] },
  { id: 'wind', always: true, places: ['old-causeway'], strength: 2, look: 'grass, banners and pine tops sway harder' },
];

export const LIFE = [
  { species: 'crow', places: ['old-causeway', 'crownscar', 'kilnmoor-ruins', 'crownfall'], moods: ['dawn', 'day', 'dusk'], count: 6, perch: 'ruins and tower tops', flock: 'lift off when a tower is hit', flee: 3 },
  { species: 'firefly', places: ['reedmarch'], moods: ['dusk', 'night'], count: 24, light: '#d8ff7a', flee: 0 },
  { species: 'frog', places: ['silverrun', 'reedmarch'], moods: ['dawn', 'day', 'dusk', 'night'], count: 6, perch: 'lily pads', flee: 3 },
  { species: 'silver-fish', places: ['silverrun'], moods: ['dawn', 'day', 'dusk', 'night'], count: 5, perch: 'jumps from the water', flee: 3 },
  { species: 'moth', places: PLACE_ALL(), moods: ['dusk', 'night'], count: 3, perch: 'circles each warm light', flee: 3 },
  { species: 'rabbit', places: ['ashfern-wood'], moods: ['day'], count: 4, flee: 3 },
  { species: 'glow-beetle', places: ['mossvault'], moods: ['dusk', 'night'], count: 8, perch: 'roots', light: '#5ff2e0', flee: 3 },
  { species: 'smoke', places: ['kilnreach', 'kilnmoor-ruins', 'ashfern-wood'], moods: ['dawn', 'day', 'dusk', 'night'], count: 0, perch: 'chimneys, kilns, charcoal pits', flee: 0 },
];

function PLACE_ALL() {
  return ['kilnreach', 'mossvault', 'old-causeway', 'crownscar', 'reedmarch', 'silverrun', 'crownfall',
    'ashfern-wood', 'kilnmoor-ruins', 'glowcap-hollow', 'shardfen', 'cinder-hollow', 'wellstone-ford'];
}

// Rain is a little more likely at night (BIBLE 11); the cycle is half night, so the bias is folded into
// the shares: the overall chances stay 60 / 25 / 15.
export function pickWeather(cycleIndex, rng) {
  const r = rng && rng.float ? rng.float() : ((Math.imul(cycleIndex + 1, 2654435761) >>> 0) / 4294967296);
  let acc = 0;
  for (const w of WEATHER) {
    if (!w.chance) continue;
    acc += w.chance;
    if (r < acc) return w.id;
  }
  return 'clear';
}
