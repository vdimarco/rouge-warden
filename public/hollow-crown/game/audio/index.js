// STUB made by GI at the start of round R1 so imports never fail.
// Owner: G7. createGameAudio(audio) with audio = engine/audio createAudio() -> {
//   load() -> Promise,                     // bakes PATCHES, sets up music (SONGS) and ambience (BEDS)
//   onSimEvent(e), onAnimEvent(e), ui(id), // map events to sounds through events.js
//   setMood(name), setPlace(placeId), setFight(on), setScreen(id), stop()
// }. Sound starts on the first gesture (engine/audio unlocks then).
import { PATCHES } from './sfx.js';
import { SONGS } from './songs.js';
import { BEDS } from './beds.js';
export { PATCHES, SONGS, BEDS };
export function createGameAudio() {
  return { load() { return Promise.resolve(); }, onSimEvent() {}, onAnimEvent() {}, ui() {}, setMood() {}, setPlace() {}, setFight() {}, setScreen() {}, stop() {} };
}
