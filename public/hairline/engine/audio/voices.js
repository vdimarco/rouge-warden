// The voice pool of the effects. Pure. Runs in node. It decides which voice plays a layer; the engine makes the sound.
// A voice is one source (an oscillator or the noise loop) with a filter and a gain. All voices exist from the start:
// playing an effect makes no audio node.
//
// Rules:
// - An effect has `max` live copies. When all are live: a `retrig` effect cuts its oldest copy; any other is dropped.
// - An effect starts again only `gap` seconds after its last start (three hits on one tick sound as one).
// - A layer takes a free voice of its kind. With none free it steals the voice that ends first among those with the
//   lowest priority, if that priority is not above its own. Else the layer is dropped.

export const POOL = Object.freeze({ osc: 12, noise: 6 });
export const KIND = Object.freeze({ osc: 0, noise: 1 });
export const MAX_LAYERS = 4;

export function createVoicePool(sizes = POOL, effects = 64) {
  const nOsc = sizes.osc, nNoise = sizes.noise, total = nOsc + nNoise;
  const end = new Float64Array(total);        // the time the voice is free again
  const prio = new Int8Array(total);
  const owner = new Int32Array(total);        // copy id of the effect that holds the voice, 0 when none
  const MAXC = 8;                             // most live copies of one effect that the pool can count
  const copyEnd = new Float64Array(effects * MAXC);
  const copyId = new Int32Array(effects * MAXC);
  const lastStart = new Float64Array(effects).fill(-1e9);
  const out = new Int16Array(MAX_LAYERS);     // the voice of each layer of the last request, -1 when dropped
  const cut = new Int16Array(total);          // voices the engine must fade: they belong to a copy that was cut
  let nextCopy = 1;
  const stats = { played: 0, dropped: 0, gapped: 0, stolen: 0, cut: 0, layersDropped: 0 };

  const P = {
    total, nOsc, nNoise, out, cut, cutCount: 0, copy: 0, stats, end, prio, owner,
    // Live voices at `now`.
    live(now, kind = -1) {
      let c = 0;
      const a = kind === KIND.noise ? nOsc : 0, b = kind === KIND.osc ? nOsc : total;
      for (let i = a; i < b; i++) if (end[i] > now) c++;
      return c;
    },
    // Live copies of effect `id` at `now`.
    copies(id, now) {
      let c = 0;
      for (let i = id * MAXC, e = i + MAXC; i < e; i++) if (copyEnd[i] > now) c++;
      return c;
    },
    // request(id, spec, now) -> number of layers that got a voice. spec = { max, gap, prio, dur, retrig, kinds: Int8Array, n }.
    // After the call: out[i] is the voice of layer i (or -1), cut[0..cutCount) are voices to fade, copy is the copy id.
    request(id, spec, now) {
      P.cutCount = 0; P.copy = 0;
      for (let i = 0; i < MAX_LAYERS; i++) out[i] = -1;
      if (now - lastStart[id] < spec.gap) { stats.gapped++; return 0; }
      const max = spec.max < MAXC ? spec.max : MAXC, base = id * MAXC;
      // Find a free copy slot, or the oldest live one.
      let slot = -1, oldest = -1;
      for (let i = base; i < base + max; i++) {
        if (copyEnd[i] <= now) { slot = i; break; }
        if (oldest < 0 || copyEnd[i] < copyEnd[oldest]) oldest = i;
      }
      if (slot < 0) {
        if (!spec.retrig) { stats.dropped++; return 0; }
        const dead = copyId[oldest];
        for (let v = 0; v < total; v++) if (owner[v] === dead && end[v] > now) { cut[P.cutCount++] = v; end[v] = now; owner[v] = 0; }
        stats.cut++;
        slot = oldest;
      }
      const copy = nextCopy++;
      if (nextCopy > 0x7ffffff0) nextCopy = 1;
      let got = 0;
      for (let l = 0; l < spec.n; l++) {
        const kind = spec.kinds[l], a = kind === KIND.noise ? nOsc : 0, b = kind === KIND.noise ? total : nOsc;
        let v = -1;
        for (let i = a; i < b; i++) if (end[i] <= now) { v = i; break; }
        if (v < 0) {
          // Steal: the lowest priority, then the earliest end. Never a voice of this copy.
          for (let i = a; i < b; i++) {
            if (owner[i] === copy || prio[i] > spec.prio) continue;
            if (v < 0 || prio[i] < prio[v] || (prio[i] === prio[v] && end[i] < end[v])) v = i;
          }
          if (v >= 0) stats.stolen++;
        }
        if (v < 0) { stats.layersDropped++; continue; }
        end[v] = now + spec.dur; prio[v] = spec.prio; owner[v] = copy; out[l] = v; got++;
      }
      if (got === 0) { stats.dropped++; return 0; }
      // A cut voice that a layer took again must not be faded by the engine after the layer starts.
      let w = 0;
      for (let i = 0; i < P.cutCount; i++) if (owner[cut[i]] !== copy) cut[w++] = cut[i];
      P.cutCount = w;
      copyEnd[slot] = now + spec.dur; copyId[slot] = copy; lastStart[id] = now; P.copy = copy;
      stats.played++;
      return got;
    },
    // Free every voice (a song or a view change does not need it; a hard stop does).
    reset() { end.fill(0); owner.fill(0); copyEnd.fill(0); copyId.fill(0); lastStart.fill(-1e9); P.cutCount = 0; },
  };
  return P;
}
