// Fixed engine numbers. See design/ARCHITECTURE.md 2.1.
export const CONFIG = Object.freeze({
  hz: 30,
  dt: 1 / 30,
  maxSteps: 4,
  maxEntities: 2048,
  map: Object.freeze({ w: 128, h: 128 }),
  navCell: 0.5,
  hashCell: 4,
  pxPerTile: 14,
  pitchDeg: 50,
  zoomPxPerTile: Object.freeze([14, 11, 9]), // user 2026-12-11: zoomed out; the middle step (default) is 11
  lowResTarget: 240,
  lowResRange: Object.freeze([200, 270]),
  maxLights: 256,
  lightsPerTile: 32,
  tilePx: 16,
  maxParticles: 4096,
  maxBones: 4096,
});
