// Flicker and pulse curves for point lights. Pure and deterministic: same seed and time, same value.
// Time is `fx` time in seconds (visual only, never the sim).

// Integer hash to 0..1 (lowbias32 by Chris Wellons).
function hash01(x) {
  x = x >>> 0;
  x ^= x >>> 16; x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15; x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

// Value noise in -1..1: two octaves at 9 and 23 steps a second, smoothly joined.
function noise(seed, t, rate) {
  const x = t * rate, i = Math.floor(x), f = x - i;
  const s = Math.imul(seed | 0, 0x9e3779b1);
  const a = hash01(s + i), b = hash01(s + i + 1);
  const u = f * f * (3 - 2 * f);
  return (a + (b - a) * u) * 2 - 1;
}

// Fire flicker: 1 +- amount (default 8%, BIBLE 9.2 says 6 to 10%).
export function flicker(seed, t, amount = 0.08) {
  const v = 0.65 * noise(seed, t, 9) + 0.35 * noise(seed ^ 0x5bd1e995, t, 23);
  return 1 + amount * v;
}

// Slow pulse (fungus, lava): 1 +- depth over `period` seconds.
export function pulse(t, period = 4, depth = 0.25, phase = 0) {
  return 1 + depth * Math.sin(((t / period) + phase) * 6.283185307179586);
}

// Seed from a light's position when it has none.
export function seedOf(light) {
  if (light.seed !== undefined) return light.seed | 0;
  return (Math.imul(Math.round(light.x * 8), 73856093) ^ Math.imul(Math.round(light.z * 8), 19349663)) | 0;
}

// Effective intensity of a light at time t.
// light.flicker: true (8%) or an amount; light.pulse: true (4 s) or a period in seconds; light.pulseDepth.
export function lightLevel(light, t) {
  let k = light.intensity === undefined ? 1 : light.intensity;
  if (light.flicker) k *= flicker(seedOf(light), t, light.flicker === true ? 0.08 : light.flicker);
  if (light.pulse) {
    const period = light.pulse === true ? 4 : light.pulse;
    k *= pulse(t, period, light.pulseDepth === undefined ? 0.2 : light.pulseDepth, (seedOf(light) & 1023) / 1024);
  }
  return k;
}
