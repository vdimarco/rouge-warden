// GPU pass timer with EXT_disjoint_timer_query_webgl2. Results arrive a few frames late.
// Without the extension every call is a no-op and results() is empty.
// Only one query can be active at a time, so passes must not nest.
import { track } from './registry.js';

export function createGpuTimer(gl, ext) {
  const results = {};
  if (!ext) return { begin() {}, end() {}, results: () => results, supported: false };
  const free = [], pending = [];
  let active = null;
  return {
    supported: true,
    begin(pass) {
      if (active) return;
      const q = free.pop() || track(gl, 'query', gl.createQuery());
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      active = { q, pass };
    },
    end(pass) {
      if (!active || active.pass !== pass) return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      pending.push(active);
      active = null;
    },
    results() {
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      while (pending.length) {
        const p = pending[0];
        if (!gl.getQueryParameter(p.q, gl.QUERY_RESULT_AVAILABLE)) break;
        pending.shift();
        if (!disjoint) results[p.pass] = gl.getQueryParameter(p.q, gl.QUERY_RESULT) / 1e6;
        free.push(p.q);
      }
      return results;
    },
  };
}
