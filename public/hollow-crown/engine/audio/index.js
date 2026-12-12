// Public API of engine/audio (ARCHITECTURE 2.9).
export { createAudio, createVoices, spatial, MAX_VOICES, REPEAT_GUARD } from './engine.js';
export { bake, bakeAll, validatePatch, patchLength, schedulePatch, WAVES, BUSES, SAMPLE_RATE } from './synth.js';
export { createMusic, createSequencer, LOOKAHEAD, TIMER_MS } from './music.js';
export { createAmbience, validateBed } from './ambience.js';
