// dev/profiler.js: frame, CPU-span and GPU-pass timing, counters, the F3 overlay. Lane P.
//
// Contract (docs/CONTRACTS.md, lane P):
//   createProfiler(ctx): Profiler                         ctx = { gl, caps } from gl/context.js, or null (CPU only)
//   profiler.begin(label) / profiler.end(label)           CPU spans, summed per frame
//   profiler.gpuBegin(pass) / profiler.gpuEnd()           EXT_disjoint_timer_query_webgl2 when present, else a no-op
//   profiler.count(name, n)                               adds n to this frame's counter
//   profiler.frame(frameMs)                               closes the frame: rolls spans, counters, polls queries
//   profiler.draw(font, batcher)                          overlay; with no font it writes a DOM <pre>
//   profiler.snapshot()                                   { p50, p95, p99, max, longFrames, passes, counts, heapDelta, ... }
//   profiler.multiply(pass, n)                            pass-multiplication fallback (see below)
//
// Additions (lane P, recorded in docs/log/P.md):
//   profiler.repeat(pass): number      how many times the frame graph should run `pass` this frame (1 unless multiplied)
//   profiler.reset()                   clears statistics (perf runs call it after warm-up)
//   profiler.flush()                   commits GPU results that have arrived
//   profiler.visible, profiler.toggle(), profiler.bindKeys(target)   F3 overlay, F9 context loss and restore after 1 s
//   profiler.onContextRestored()       rebuilds the query pool
//   profiler.gpuTimer: boolean         true when timer queries are in use
//   profiler.palette                   set to the render/palette.js object so the overlay graph takes its ramp
//                                      ids by name (CONTRACTS 2.9); unset, it uses the scaffold ids 15 / 13 / 18
//
// GL: ctx.gl and ctx.canvas are read when used, never kept (gl/context.js rule: recreateContext swaps both).
//   runPerf(profiler, gl, opts)        the body of window.__pv.perf(), see the end of this file
//
// Pass-multiplication fallback (risk 14): when the timer extension is missing, a pass's GPU cost is
// estimated by running it n times and measuring how much the gl.finish()-bounded frame grows:
// cost = (frameMs(n) - frameMs(1)) / (n - 1). The frame graph asks `profiler.repeat(pass)` and loops.
//
// No allocation in begin/end/gpuBegin/gpuEnd/count/frame after a label has been seen once.
import { PERF } from '../config.js';
import { BATCH, INST, INST_KIND, GFLAG, LAYER, depthZ } from '../contracts.js';

const HISTORY = 600;          // frames kept for percentiles (section 6.4 measures 600 frames)
const GRAPH = 240;            // frames in the overlay graph
const MAX_LABELS = 64;
const QUERY_POOL = 96;
const now = () => performance.now();

function slotOf(map, names, label) {
  let s = map.get(label);
  if (s === undefined) {
    s = names.length;
    if (s >= MAX_LABELS) return -1;
    map.set(label, s);
    names.push(label);
  }
  return s;
}

export function createProfiler(ctx) {
  const glNow = () => (ctx && ctx.gl ? ctx.gl : null);
  const canvasNow = () => { const g = glNow(); return (ctx && ctx.canvas) || (g && g.canvas) || null; };
  let ext = null;
  // Overlay graph ramps: danger_red, flame, neon_green. Resolved from profiler.palette by name.
  let rampBad = 18, rampWarn = 13, rampOk = 15, rampDef = null;
  const onLostPrevent = (e) => e.preventDefault();
  let lostCanvas = null;   // canvas that carries onLostPrevent while bindKeys is active
  let keysBound = false;
  function watchCanvas() {
    const c = keysBound ? canvasNow() : null;
    if (c === lostCanvas) return;
    if (lostCanvas && lostCanvas.removeEventListener) lostCanvas.removeEventListener('webglcontextlost', onLostPrevent);
    lostCanvas = c && c.addEventListener ? c : null;
    if (lostCanvas) lostCanvas.addEventListener('webglcontextlost', onLostPrevent);
  }

  // frame history
  const hist = new Float64Array(HISTORY);
  const sorted = new Float64Array(HISTORY);
  let histN = 0, histAt = 0, frames = 0, longFrames = 0, frameSum = 0, frameMax = 0;

  // CPU spans
  const cpuMap = new Map(); const cpuNames = [];
  const cpuStart = new Float64Array(MAX_LABELS), cpuAcc = new Float64Array(MAX_LABELS);
  const cpuLast = new Float64Array(MAX_LABELS), cpuSum = new Float64Array(MAX_LABELS), cpuMax = new Float64Array(MAX_LABELS);

  // GPU passes
  const gpuMap = new Map(); const gpuNames = [];
  const gpuLast = new Float64Array(MAX_LABELS), gpuSum = new Float64Array(MAX_LABELS), gpuN = new Float64Array(MAX_LABELS);
  const gpuCurFrame = new Float64Array(MAX_LABELS).fill(-1), gpuCurSum = new Float64Array(MAX_LABELS);
  const gpuMult = new Uint8Array(MAX_LABELS).fill(1);
  let multActive = 0;                     // number of passes with a multiplier > 1
  let baseSum = 0, baseN = 0;             // gl.finish-bounded frame ms with no multiplier, for the fallback

  // timer queries: a pool, a free stack and a FIFO of in-flight queries
  const queries = new Array(QUERY_POOL).fill(null);
  const freeStack = new Int16Array(QUERY_POOL); let freeN = 0;
  const fifo = new Int16Array(QUERY_POOL); let fifoHead = 0, fifoLen = 0;
  const qPass = new Int16Array(QUERY_POOL), qFrame = new Float64Array(QUERY_POOL);
  let active = -1, dropped = 0, disjoint = 0;

  // counters
  const cntMap = new Map(); const cntNames = [];
  const cntAcc = new Float64Array(MAX_LABELS), cntLast = new Float64Array(MAX_LABELS), cntMax = new Float64Array(MAX_LABELS);

  // heap
  const mem = () => (typeof performance !== 'undefined' && performance.memory ? performance.memory.usedJSHeapSize : 0);
  let heap0 = mem();

  // overlay
  const lines = [];
  let linesAge = 999;
  let dom = null;

  function buildPool() {
    // ctx.caps.timerQuery === false switches the queries off (and is how the fallback is tested).
    const allowed = !(ctx && ctx.caps && ctx.caps.timerQuery === false);
    const gl = glNow();
    ext = gl && allowed ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null;
    freeN = 0; fifoHead = 0; fifoLen = 0; active = -1;
    if (!ext) return;
    for (let i = 0; i < QUERY_POOL; i++) { queries[i] = gl.createQuery(); freeStack[freeN++] = i; }
  }
  buildPool();

  function commit(slot) {
    if (gpuCurFrame[slot] < 0) return;
    gpuLast[slot] = gpuCurSum[slot];
    gpuSum[slot] += gpuCurSum[slot];
    gpuN[slot]++;
    gpuCurFrame[slot] = -1;
    gpuCurSum[slot] = 0;
  }

  function poll() {
    if (!ext || fifoLen === 0) return;
    const gl = ctx.gl;
    // A disjoint event (GPU reset, power state change) makes every pending result unreliable.
    const bad = gl.getParameter(ext.GPU_DISJOINT_EXT);
    if (bad) disjoint++;
    while (fifoLen > 0) {
      const idx = fifo[fifoHead];
      const q = queries[idx];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      if (!bad) {
        const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) * 1e-6;
        const slot = qPass[idx];
        if (gpuCurFrame[slot] !== qFrame[idx]) { commit(slot); gpuCurFrame[slot] = qFrame[idx]; }
        gpuCurSum[slot] += ms;
      }
      fifoHead = (fifoHead + 1) % QUERY_POOL;
      fifoLen--;
      freeStack[freeN++] = idx;
    }
  }

  function percentile(n, p) {
    if (n === 0) return 0;
    const i = Math.min(n - 1, Math.max(0, Math.ceil(p * n) - 1));
    return sorted[i];
  }

  function sortHistory() {
    sorted.set(hist);
    // Unused tail entries are 0 and sort to the front; skip them by indexing from the end.
    sorted.sort();
    if (histN < HISTORY) sorted.copyWithin(0, HISTORY - histN);
    return histN;
  }

  const snap = { p50: 0, p95: 0, p99: 0, max: 0, mean: 0, frames: 0, longFrames: 0, passes: {}, passesLast: {}, cpu: {}, cpuMax: {}, counts: {}, countsMax: {}, heapDelta: 0, heapUsed: 0, gpuTimer: false, droppedQueries: 0, disjoint: 0 };

  const profiler = {
    visible: false,
    graph: true,
    get gpuTimer() { return !!ext; },

    begin(label) {
      const s = slotOf(cpuMap, cpuNames, label);
      if (s >= 0) cpuStart[s] = now();
    },
    end(label) {
      const s = cpuMap.get(label);
      if (s !== undefined) cpuAcc[s] += now() - cpuStart[s];
    },

    gpuBegin(pass) {
      const s = slotOf(gpuMap, gpuNames, pass);      // registered even without the extension, so the fallback knows the names
      if (!ext || s < 0) return;
      if (active >= 0 || freeN === 0) { dropped++; return; }   // TIME_ELAPSED queries cannot nest
      const idx = freeStack[--freeN];
      qPass[idx] = s; qFrame[idx] = frames;
      ctx.gl.beginQuery(ext.TIME_ELAPSED_EXT, queries[idx]);
      active = idx;
    },
    gpuEnd() {
      if (active < 0) return;
      ctx.gl.endQuery(ext.TIME_ELAPSED_EXT);
      fifo[(fifoHead + fifoLen) % QUERY_POOL] = active;
      fifoLen++;
      active = -1;
    },

    count(name, n) {
      const s = slotOf(cntMap, cntNames, name);
      if (s >= 0) cntAcc[s] += n;
    },

    multiply(pass, n) {
      const s = slotOf(gpuMap, gpuNames, pass);
      if (s < 0) return;
      n = n < 1 ? 1 : n > 255 ? 255 : n | 0;
      if (gpuMult[s] > 1 && n === 1) multActive--;
      else if (gpuMult[s] === 1 && n > 1) multActive++;
      gpuMult[s] = n;
    },
    repeat(pass) {
      const s = gpuMap.get(pass);
      return s === undefined ? 1 : gpuMult[s];
    },

    frame(frameMs) {
      hist[histAt] = frameMs;
      histAt = (histAt + 1) % HISTORY;
      if (histN < HISTORY) histN++;
      frames++;
      frameSum += frameMs;
      if (frameMs > frameMax) frameMax = frameMs;
      if (frameMs > PERF.longFrame) longFrames++;

      for (let i = 0; i < cpuNames.length; i++) {
        const v = cpuAcc[i];
        cpuLast[i] = v; cpuSum[i] += v; if (v > cpuMax[i]) cpuMax[i] = v;
        cpuAcc[i] = 0;
      }
      for (let i = 0; i < cntNames.length; i++) {
        const v = cntAcc[i];
        cntLast[i] = v; if (v > cntMax[i]) cntMax[i] = v;
        cntAcc[i] = 0;
      }
      if (ext) poll();
      else if (multActive === 0) { baseSum += frameMs; baseN++; }
      else if (multActive === 1 && baseN > 0) {
        // Fallback: exactly one pass is multiplied; the growth of the frame is that pass.
        for (let i = 0; i < gpuNames.length; i++) {
          if (gpuMult[i] > 1) {
            const est = (frameMs - baseSum / baseN) / (gpuMult[i] - 1);
            gpuLast[i] = est > 0 ? est : 0;
            gpuSum[i] += gpuLast[i]; gpuN[i]++;
          }
        }
      }
      linesAge++;
    },

    flush() {
      if (ext) poll();
      for (let i = 0; i < gpuNames.length; i++) commit(i);
    },

    reset() {
      histN = 0; histAt = 0; frames = 0; longFrames = 0; frameSum = 0; frameMax = 0;
      hist.fill(0);
      cpuSum.fill(0); cpuMax.fill(0); cpuAcc.fill(0);
      gpuSum.fill(0); gpuN.fill(0); gpuCurFrame.fill(-1); gpuCurSum.fill(0);
      cntMax.fill(0); cntAcc.fill(0);
      baseSum = 0; baseN = 0; dropped = 0; disjoint = 0;
      heap0 = mem();
    },

    /** Reused object: copy it (JSON) if you need to keep it. `passes` and `cpu` are means in ms since reset(). */
    snapshot() {
      profiler.flush();
      const n = sortHistory();
      snap.p50 = percentile(n, 0.5); snap.p95 = percentile(n, 0.95); snap.p99 = percentile(n, 0.99);
      snap.max = frameMax; snap.mean = frames ? frameSum / frames : 0;
      snap.frames = frames; snap.longFrames = longFrames;
      for (let i = 0; i < gpuNames.length; i++) { snap.passes[gpuNames[i]] = gpuN[i] ? gpuSum[i] / gpuN[i] : 0; snap.passesLast[gpuNames[i]] = gpuLast[i]; }
      for (let i = 0; i < cpuNames.length; i++) { snap.cpu[cpuNames[i]] = frames ? cpuSum[i] / frames : 0; snap.cpuMax[cpuNames[i]] = cpuMax[i]; }
      for (let i = 0; i < cntNames.length; i++) { snap.counts[cntNames[i]] = cntLast[i]; snap.countsMax[cntNames[i]] = cntMax[i]; }
      snap.heapUsed = mem(); snap.heapDelta = snap.heapUsed - heap0;
      snap.gpuTimer = !!ext; snap.droppedQueries = dropped; snap.disjoint = disjoint;
      return snap;
    },

    toggle() { profiler.visible = !profiler.visible; if (dom) dom.style.display = profiler.visible ? 'block' : 'none'; },

    /**
     * F3 toggles the overlay. F9 loses the GL context and restores it after 1 s. Returns an unbind function.
     * Chromium only allows restoreContext() when the webglcontextlost event was default-prevented, so this
     * also prevents it on the canvas (gl/context.js does the same; doing it twice is harmless).
     */
    bindKeys(target) {
      keysBound = true;
      watchCanvas();
      const onKey = (e) => {
        if (e.code === 'F3') { e.preventDefault(); profiler.toggle(); }
        else if (e.code === 'F9') {
          const gl = glNow();           // the context of this moment, not of bindKeys time
          if (!gl) return;
          e.preventDefault();
          const lose = gl.getExtension('WEBGL_lose_context');
          if (lose && !gl.isContextLost()) { lose.loseContext(); setTimeout(() => lose.restoreContext(), 1000); }
        }
      };
      target.addEventListener('keydown', onKey);
      return () => { target.removeEventListener('keydown', onKey); keysBound = false; watchCanvas(); };
    },

    /** Call after a context restore or recreateContext: new query pool, and the F9 guard moves to the new canvas. */
    onContextRestored() { buildPool(); gpuCurFrame.fill(-1); gpuCurSum.fill(0); watchCanvas(); },

    /** render/palette.js palette, or null. See the header. */
    palette: null,

    /** Text of the overlay, rebuilt at most every 20 frames. Returns the cached array of lines. */
    text() {
      if (linesAge < 20 && lines.length) return lines;
      linesAge = 0;
      const n = sortHistory();
      lines.length = 0;
      const gates = PERF.flood;
      lines.push(`FRAME p50 ${percentile(n, 0.5).toFixed(2)} p95 ${percentile(n, 0.95).toFixed(2)} p99 ${percentile(n, 0.99).toFixed(2)} max ${frameMax.toFixed(1)} ms`);
      lines.push(`GATE  p50 ${gates.p50} p95 ${gates.p95} p99 ${gates.p99}  LONG ${longFrames}  HEAP ${((mem() - heap0) / 1024).toFixed(0)} KB`);
      let s = 'CPU ';
      for (let i = 0; i < cpuNames.length; i++) s += ` ${cpuNames[i]} ${cpuLast[i].toFixed(2)}`;
      lines.push(s);
      s = ext ? 'GPU ' : 'GPU (no timer ext)';
      let total = 0;
      for (let i = 0; i < gpuNames.length; i++) { s += ` ${gpuNames[i]} ${gpuLast[i].toFixed(2)}`; total += gpuLast[i]; if (s.length > 64) { lines.push(s); s = '    '; } }
      if (s.trim()) lines.push(s);
      lines.push(`GPU TOTAL ${total.toFixed(2)} ms`);
      s = 'N   ';
      for (let i = 0; i < cntNames.length; i++) { s += ` ${cntNames[i]} ${cntLast[i]}`; if (s.length > 64) { lines.push(s); s = '    '; } }
      if (s.trim()) lines.push(s);
      return lines;
    },

    /**
     * Overlay, top left of the backbuffer. Text goes through font.draw; the 240-frame graph is
     * HUD_RECT instances in BATCH.HUD (pivot = top-left px, PARAM2/3 = size px). With no font
     * (tools, or before lane O is wired) it writes a DOM <pre> instead.
     */
    draw(font, batcher) {
      if (!profiler.visible) return;
      const t = profiler.text();
      if (!font || !batcher) {
        if (typeof document === 'undefined') return;
        if (!dom) {
          dom = document.createElement('pre');
          dom.id = 'pv-profiler';
          dom.style.cssText = 'position:fixed;left:4px;top:4px;margin:0;padding:4px 6px;font:11px/1.25 monospace;color:#3dff8a;background:rgba(5,7,13,.8);pointer-events:none;z-index:99;white-space:pre';
          document.body.appendChild(dom);
        }
        if (linesAge === 0) dom.textContent = t.join('\n');
        return;
      }
      const pal = profiler.palette;
      if (pal && pal.def !== rampDef) {   // once per palette, not per frame
        rampDef = pal.def;
        rampBad = pal.hasRamp('danger_red') ? pal.rampId('danger_red') : 18;
        rampWarn = pal.hasRamp('flame') ? pal.rampId('flame') : 13;
        rampOk = pal.hasRamp('neon_green') ? pal.rampId('neon_green') : 15;
      }
      const scale = 2, lineH = 9 * scale;
      for (let i = 0; i < t.length; i++) font.draw(batcher, t[i], 8, 8 + i * lineH, rampOk, 0, scale);
      if (!profiler.graph) return;
      const gy = 8 + t.length * lineH + 4, gh = 60, msPerPx = 30 / gh;   // graph spans 0..30 ms
      for (let i = 0; i < GRAPH && i < histN; i++) {
        const v = hist[(histAt - 1 - i + HISTORY * 2) % HISTORY];
        const h = Math.min(gh, Math.max(1, Math.round(v / msPerPx)));
        const o = batcher.push(BATCH.HUD);
        if (o < 0) return;
        const f32 = batcher.f32, u16 = batcher.u16, u8 = batcher.u8;
        f32[(o + INST.PIVOT_X) >> 2] = 8 + (GRAPH - 1 - i) * 2;
        f32[(o + INST.PIVOT_Y) >> 2] = gy + gh - h;
        f32[(o + INST.AXIS_X) >> 2] = 1; f32[(o + INST.AXIS_Y) >> 2] = 0; f32[(o + INST.SCALE_Y) >> 2] = 1;
        f32[(o + INST.DEPTH) >> 2] = depthZ(LAYER.DECOR_FRONT, 0);
        u16[(o + INST.PARAM0) >> 1] = 0; u16[(o + INST.PARAM1) >> 1] = 0;
        u16[(o + INST.PARAM2) >> 1] = 2; u16[(o + INST.PARAM3) >> 1] = h;
        u8[o + INST.RAMP] = v > PERF.longFrame ? rampBad : v > gates16 ? rampWarn : rampOk;
        u8[o + INST.SHADE] = 128; u8[o + INST.EMISSIVE] = 255; u8[o + INST.FLAGS] = GFLAG.UNLIT;
        u8[o + INST.KIND] = INST_KIND.HUD_RECT; u8[o + INST.LAYER] = LAYER.DECOR_FRONT; u8[o + INST.ENTITY] = 0; u8[o + INST.RESERVED] = 0;
      }
    },
  };
  const gates16 = PERF.flood.p99;
  return profiler;
}

const yieldTask = (() => {
  if (typeof MessageChannel === 'undefined') return () => new Promise((ok) => setTimeout(ok, 0));
  const ch = new MessageChannel();
  let wake = null;
  ch.port1.onmessage = () => { const w = wake; wake = null; if (w) w(); };
  return () => new Promise((ok) => { wake = ok; ch.port2.postMessage(0); });
})();

/**
 * The body of `window.__pv.perf(opts)`. Headless Chromium has no vsync (G14), so a frame here is
 * step + render + a GPU sync point (see `sync` below), timed with performance.now(). Timer-query results only become
 * available after the task ends, so the loop yields to the event loop once per frame.
 *
 *   opts = { frames = 600, warmup = 60, ticksPerFrame = 1,
 *            step: (n) => void,          advance n fixed ticks
 *            render: () => void,         one full frame (passes 1 to 12), alpha = 1
 *            multiplyN = 4, multiplyFrames = 60, passes?: string[] }   fallback only
 *
 * Returns a plain JSON object:
 *   { frames, warmup, p50, p95, p99, max, mean, longFrames, passes, passMethod: 'timer'|'multiply'|'none',
 *     gpuTotal, cpu, cpuMax, counts, countsMax, heapDelta, allocBytes, gcDrops, droppedQueries, disjoint, renderer }
 */
export async function runPerf(profiler, gl, opts) {
  const frames = opts.frames || 600, warmup = opts.warmup ?? 60, ticks = opts.ticksPerFrame ?? 1;
  const step = opts.step || (() => {}), render = opts.render || (() => {});
  const heap = () => (performance.memory ? performance.memory.usedJSHeapSize : 0);
  // gl.finish() returns at once in Chromium (the GPU process runs behind a command buffer), so the
  // frame is closed with a 1x1 readPixels from the backbuffer, which does wait for the GPU.
  const px = new Uint8Array(4);
  const sync = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  const one = () => {
    const t0 = performance.now();
    profiler.begin('js.sim'); if (ticks) step(ticks); profiler.end('js.sim');
    profiler.begin('js.render'); render(); profiler.end('js.render');
    profiler.begin('gpu.sync'); if (gl) sync(); profiler.end('gpu.sync');
    profiler.frame(performance.now() - t0);
  };

  // What the measuring loop itself allocates (one promise per yield), so it can be subtracted.
  if (globalThis.gc) globalThis.gc();
  let h0 = heap();
  for (let i = 0; i < 200; i++) await yieldTask();
  const loopBytesPerFrame = Math.max(0, (heap() - h0) / 200);

  for (let i = 0; i < warmup; i++) { one(); await yieldTask(); }
  for (let i = 0; i < 8; i++) await yieldTask();     // let warm-up queries land
  profiler.reset();
  if (globalThis.gc) globalThis.gc();

  let alloc = 0, gcDrops = 0, last = heap();
  h0 = last;
  for (let i = 0; i < frames; i++) {
    one();
    await yieldTask();
    const h = heap();
    if (h >= last) alloc += h - last; else gcDrops++;
    last = h;
  }
  for (let i = 0; i < 8; i++) await yieldTask();
  const s = JSON.parse(JSON.stringify(profiler.snapshot()));

  let passMethod = profiler.gpuTimer ? 'timer' : 'none';
  if (!profiler.gpuTimer) {
    const names = opts.passes || Object.keys(s.passes);
    const n = opts.multiplyN || 4, mf = opts.multiplyFrames || 60;
    if (names.length) passMethod = 'multiply';
    for (const name of names) {
      profiler.multiply(name, n);
      for (let i = 0; i < mf; i++) { one(); await yieldTask(); }
      profiler.multiply(name, 1);
    }
    const s2 = profiler.snapshot();
    for (const name of names) s.passes[name] = s2.passes[name] || 0;
  }

  let gpuTotal = 0;
  for (const k in s.passes) gpuTotal += s.passes[k];
  const dbg = gl ? gl.getExtension('WEBGL_debug_renderer_info') : null;
  return {
    frames, warmup, ticksPerFrame: ticks,
    p50: s.p50, p95: s.p95, p99: s.p99, max: s.max, mean: s.mean, longFrames: s.longFrames,
    passes: s.passes, passMethod, gpuTotal,
    cpu: s.cpu, cpuMax: s.cpuMax, counts: s.counts, countsMax: s.countsMax,
    heapDelta: last - h0,
    allocBytes: Math.max(0, Math.round(alloc - loopBytesPerFrame * frames)),
    allocBytesRaw: alloc, loopBytesPerFrame, gcDrops,
    droppedQueries: s.droppedQueries, disjoint: s.disjoint,
    renderer: gl ? (dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : null,
  };
}
