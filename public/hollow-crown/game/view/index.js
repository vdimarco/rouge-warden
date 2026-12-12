// game/view (package EI): the sim -> render bridge, the game camera, selection decals, primitive
// stand-ins and the engine testbed scenes. Other folders import game/view through this file.
export { createSceneView, createStandinWorld, KINDS } from './scene.js';
export { createGameCamera } from './camera.js';
export { createSelection } from './select.js';
export { SCENES, SCENE_NAMES, LATER_SCENES } from './scenes.js';
