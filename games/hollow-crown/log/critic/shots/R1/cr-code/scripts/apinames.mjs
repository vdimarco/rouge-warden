// CR-code R1: every function name ARCHITECTURE section 2 gives per engine folder, checked against the
// static exports of all files in that folder (parsed text, so GL-only modules need no browser).
import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(new URL('.', import.meta.url).pathname, '../../../../../../../..');
const E = path.join(ROOT, 'public/hollow-crown/engine');
const want = {
  core: 'createLoop createRng prdChance hashSeed createEvents createPool growTyped hex toOklab oklabDist mix createLog sinT cosT atan2T clamp lerp smoothstep angleDiff wrapAngle quantize pickQuality createAutoQuality QUALITY CONFIG',
  gl: 'createGL program vbo ibo dynamicBuffer vao tex2D tex3D depthTex dataTexture target ubo createGpuTimer drawFullscreen',
  render: 'createRenderer lowResSize createPixelCamera drawGBuffer createDrawList uploadMesh freeMesh writeBones boneRow createParticles buildPaletteAtlas',
  light: 'createLighting createMoods buildRamps MATERIALS buildTiles createFogTextures',
  mesh: 'box roundBox cylinder cone sphere capsule torus wedge plane merge transform mirror flatNormals smoothNormals paint setMaterial setBone jitter decimate bounds lathe extrude sweep meshSdf createVoxels greedyMesh buildTerrain heightAt normalAt buildRecipe validateRecipe',
  anim: 'loadPoseTables createRig createAnimator spring createFootPlanter createChain lookAt fabrik',
  nav: 'createNavGrid createPathfinder findPath lineOfSight pull buildLaneField sample refresh visibleCells',
  level: 'parseLevel validate instantiate rle unrle encodeLevel',
  sim: 'createSimContext createWorld createHash stepMovement issue stepOrders applyStatus dispel stepStatuses hasFlag loadAbilities canCast cast runEffects registerHook spawnProjectile stepProjectiles queueDamage resolveDamage stepAttacks stepVision canSee stateHash',
  ai: 'curve createBrain scoreOptions seq sel cond act timer invert tick createInfluence',
  audio: 'createAudio bake bakeAll createMusic createAmbience',
  input: 'createInput createActions createPicker createTouchControls',
  ui: 'createFont createUI',
};
const out = [];
for (const [dir, names] of Object.entries(want)) {
  const files = fs.readdirSync(path.join(E, dir)).filter((f) => f.endsWith('.js'));
  const ex = new Set();
  for (const f of files) {
    const s = fs.readFileSync(path.join(E, dir, f), 'utf8');
    for (const m of s.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class|var)\s+([A-Za-z_$][\w$]*)/g)) ex.add(m[1]);
    for (const m of s.matchAll(/export\s*\{([^}]*)\}/g)) for (const p of m[1].split(',')) { const n = p.trim().split(/\s+as\s+/).pop().trim(); if (n) ex.add(n); }
  }
  const missing = names.split(/\s+/).filter((n) => !ex.has(n));
  out.push(`${dir.padEnd(7)} ${names.split(/\s+/).length - missing.length}/${names.split(/\s+/).length}` + (missing.length ? `  missing: ${missing.join(', ')}` : ''));
}
console.log(out.join('\n'));
