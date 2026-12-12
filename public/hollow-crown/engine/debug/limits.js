// WebGL limits for the debug log and `__hc.limits()`: every MAX_* value, the renderer string,
// precision and the extensions the engine asks for (research/rendering.md 3).
import { LIMIT_RULES } from '../gl/index.js';

export function limitsOf(caps) {
  const out = { renderer: caps.renderer, vendor: caps.vendor, version: caps.version, low: [] };
  for (const k of Object.keys(caps)) if (k.startsWith('MAX_')) out[k] = caps[k];
  out.extensions = (caps.extensions || []).slice();
  out.has = { ...(caps.has || {}) };
  if (caps.precision) out.precision = caps.precision;
  // Limits under the spec minimum the engine plans for.
  for (const [name, min] of LIMIT_RULES) if (typeof caps[name] === 'number' && caps[name] < min) out.low.push(name);
  return out;
}

// Text lines for the debug overlay (one per rule).
export function limitLines(caps) {
  return LIMIT_RULES.map(([name, min]) => `${name.replace('MAX_', '')} ${caps[name]}${caps[name] < min ? ' LOW' : ''}`);
}
