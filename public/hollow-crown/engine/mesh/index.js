// Public API of engine/mesh (ARCHITECTURE 2.5): procedural model builder. Pure, runs in node.
export {
  box, roundBox, cylinder, cone, sphere, capsule, torus, wedge, plane,
  merge, transform, mirror, flatNormals, smoothNormals, paint, setColor, setMaterial, setBone, jitter, decimate, bounds,
  clone, compact, weld, createBuilder, makeMesh, toRGBA, hash3,
} from './build.js';
export { lathe } from './lathe.js';
export { extrude, sweep, triangulate, inset } from './extrude.js';
export { sdf, compileSdf, sdfBounds, meshSdf } from './sdf.js';
export { createVoxels, greedyMesh } from './voxel.js';
export { createNoise } from './noise.js';
export { buildTerrain, heightAt, normalAt } from './terrain.js';
export { buildRecipe, validateRecipe, rigJoints, OPS, TRI_BUDGET } from './recipe.js';
