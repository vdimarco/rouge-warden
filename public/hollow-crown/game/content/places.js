// The 13 places of Ardenmere (BIBLE 8.3, 9.2), package G1. Pure data, runs in node.
// PLACES[i] = { id, name, region, faction, signatureMood, view, lights }
//   region: code in the level 'region' layer (index + 1); the renderer's place map uses the index.
//   signatureMood: the mood of its reference shot (BIBLE 18 item 2); view: [x, z] camera spot for it.
//   lights: the kinds of light the place has (BIBLE 9.2); the level holds the placed lights.
// SECRET_PATHS: the four hidden paths (BIBLE 8.5) with their own region codes 14 to 17.
// MIRROR: the place on the other side of the point symmetry (BIBLE 8.1).
export const PLACE_IDS = Object.freeze(['kilnreach', 'mossvault', 'old-causeway', 'crownscar', 'reedmarch', 'silverrun', 'crownfall',
  'ashfern-wood', 'kilnmoor-ruins', 'glowcap-hollow', 'shardfen', 'cinder-hollow', 'wellstone-ford']);

const L = (color, radius, steps, o = {}) => ({ color, radius, steps, ...o });

export const PLACES = [
  { id: 'kilnreach', name: 'Kilnreach', faction: 'emberhold', signatureMood: 'night', view: [17, 110],
    lights: [L('#ffb347', 3.4, 4, { flicker: 0.08, torch: true, kind: 'brazier' }), L('#ff8a2a', 2.6, 3, { flicker: 0.1, kind: 'kiln mouth' })] },
  { id: 'mossvault', name: 'Mossvault', faction: 'veilwood', signatureMood: 'night', view: [111, 18],
    lights: [L('#7dffb0', 2.2, 3, { pulse: 0.15, kind: 'glow mushrooms' }), L('#b07aff', 2.8, 3, { pulse: 0.1, kind: 'lantern pod' })] },
  { id: 'old-causeway', name: 'The Old Causeway', faction: null, signatureMood: 'day', view: [14, 42],
    lights: [L('#ffcf8a', 1.8, 4, { flicker: 0.2, torch: true, kind: 'broken lamp post' })] },
  { id: 'crownscar', name: 'The Crownscar', faction: null, signatureMood: 'dusk', view: [50, 78],
    lights: [L('#ffb347', 1.7, 4, { flicker: 0.08, torch: true, kind: 'lamp post' }), L('#7a5cff', 1.8, 3, { pulse: 0.2, night: true, kind: 'crack glow' })] },
  { id: 'reedmarch', name: 'The Reedmarch', faction: null, signatureMood: 'night', view: [82, 116],
    lights: [L('#ffb347', 1.8, 4, { flicker: 0.08, torch: true, kind: 'lantern post' }), L('#d8ff7a', 1, 3, { kind: 'fireflies (fx)' })] },
  { id: 'silverrun', name: 'The Silverrun', faction: null, signatureMood: 'night', view: [22, 24],
    lights: [L('#ffd27a', 3, 4, { flicker: 0.05, torch: true, kind: 'bank lantern' })] },
  { id: 'crownfall', name: 'The Crownfall', faction: null, signatureMood: 'dusk', view: [64, 66],
    lights: [L('#b07aff', 1.8, 3, { pulse: 0.2, kind: 'ring glow below' }), L('#fff0c0', 1.6, 3, { pulse: 0.2, kind: 'crack light' })] },
  { id: 'ashfern-wood', name: 'Ashfern Wood', faction: 'emberhold', signatureMood: 'day', view: [30, 60],
    lights: [L('#ff6a1f', 2.6, 3, { flicker: 0.1, kind: 'charcoal pit' })] },
  { id: 'kilnmoor-ruins', name: 'Kilnmoor Ruins', faction: 'emberhold', signatureMood: 'day', view: [66, 98],
    lights: [L('#ff8a2a', 3, 4, { flicker: 0.1, kind: 'smouldering kiln' })] },
  { id: 'glowcap-hollow', name: 'Glowcap Hollow', faction: 'veilwood', signatureMood: 'night', view: [62, 30],
    lights: [L('#b07aff', 3, 3, { pulse: 0.15, kind: 'giant mushroom cap' }), L('#ff7ad8', 2, 3, { pulse: 0.15, kind: 'small caps' })] },
  { id: 'shardfen', name: 'Shardfen', faction: 'veilwood', signatureMood: 'night', view: [98, 68],
    lights: [L('#5ff2e0', 2.8, 3, { pulse: 0.08, kind: 'crystal cluster' }), L('#8aa8ff', 2.2, 3, { pulse: 0.08, kind: 'sky crystal' })] },
  { id: 'cinder-hollow', name: 'The Cinder Hollow', faction: null, signatureMood: 'night', view: [36, 38],
    lights: [L('#ff6a1f', 3.2, 4, { pulse: 0.12, kind: 'lava rivulet' }), L('#ffb02e', 2.2, 3, { pulse: 0.12, kind: 'lava core' })] },
  { id: 'wellstone-ford', name: 'Wellstone Ford', faction: null, signatureMood: 'dawn', view: [92, 93],
    lights: [L('#ffd27a', 3.4, 4, { flicker: 0.05, torch: true, kind: 'well-house lantern' })] },
].map((p, i) => ({ ...p, region: i + 1 }));

export const PLACE_INDEX = Object.fromEntries(PLACES.map((p, i) => [p.id, i]));

// BIBLE 8.5. `place`: the place whose palette and look the path uses.
export const SECRET_PATHS = [
  { id: 'hollow-stair', name: 'Hollow Stair', region: 14, team: 0, from: 'ashfern-wood', to: 'cinder-hollow', place: 'ashfern-wood' },
  { id: 'reed-tunnel-emberhold', name: 'Reed Tunnel', region: 15, team: 0, from: 'kilnmoor-ruins', to: 'wellstone-ford', place: 'kilnmoor-ruins' },
  { id: 'moth-run', name: 'Moth Run', region: 16, team: 1, from: 'glowcap-hollow', to: 'cinder-hollow', place: 'glowcap-hollow' },
  { id: 'reed-tunnel-veilwood', name: 'Reed Tunnel', region: 17, team: 1, from: 'shardfen', to: 'wellstone-ford', place: 'shardfen' },
];

export const MIRROR = Object.freeze({
  kilnreach: 'mossvault', mossvault: 'kilnreach', 'old-causeway': 'reedmarch', reedmarch: 'old-causeway', crownscar: 'crownscar',
  silverrun: 'silverrun', crownfall: 'crownfall', 'ashfern-wood': 'shardfen', shardfen: 'ashfern-wood',
  'kilnmoor-ruins': 'glowcap-hollow', 'glowcap-hollow': 'kilnmoor-ruins', 'cinder-hollow': 'wellstone-ford', 'wellstone-ford': 'cinder-hollow',
});

// Place id for a region code (secret paths give their place).
export function placeOfRegion(code) {
  if (code >= 1 && code <= PLACES.length) return PLACES[code - 1].id;
  const s = SECRET_PATHS.find((x) => x.region === code);
  return s ? s.place : null;
}

// A-01 framing (the Crownfall crossing) for the four mood shots (refs/locked/places/mood-*.webp).
export const MOOD_SHOT = Object.freeze({ view: [63, 64.5], moods: ['dawn', 'day', 'dusk', 'night'] });
