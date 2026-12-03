// Hairline audio: procedural sound. WebAudio only, no sample files. See API.md, "Round 5: audio".
export { createAudio, makeupGain, softClip, clipCurve, LIMITER, DEFAULT_VOLUME, TRIM } from './engine.js';
export { SFX, SFX_NAMES, SFX_LIST, REQUIRED, GROUPS } from './sfx.js';
export { EVENT_SFX, EVENT_NAMES, SILENT, resolve } from './events.js';
export { createVoicePool, POOL, KIND, MAX_LAYERS } from './voices.js';
export { KEY, SONGS, BEDS, BED_OF_VIEW, MUSIC_VOICES, STEPS_PER_BEAT, n, midiToHz, hzToMidi, degreeToMidi, inKey, compileSong, songOf, stepNotes } from './notes.js';
export { shepard, crossings, octavesAt, partialPos, PARTIALS, OCT_PER_DECADE, REF_NM_PER_PX, BASE_HZ, LADDER_NM, LADDER_PX, TICK_HZ, PARTIAL_GAIN } from './shrink.js';
