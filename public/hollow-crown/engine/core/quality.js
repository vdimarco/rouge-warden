// Quality presets (ARCHITECTURE 3.5) and the auto drop.
export const QUALITY = Object.freeze({
  high: Object.freeze({ name: 'high', shadowSize: 2048, maxLights: 256, grass: 'full', glow: 2, water: 'full', clouds: true, poseHz: 12 }),
  medium: Object.freeze({ name: 'medium', shadowSize: 1024, maxLights: 128, grass: 'half', glow: 1, water: 'full', clouds: true, poseHz: 12 }),
  low: Object.freeze({ name: 'low', shadowSize: 512, maxLights: 64, grass: 'off', glow: 0, water: 'flat', clouds: false, poseHz: 10 }),
});
const ORDER = ['high', 'medium', 'low'];

// The user setting wins; SwiftShader gets low; phones get medium; else high.
// opts: { user, mobile }. When mobile is not given, a coarse pointer or a small screen counts as a phone.
export function pickQuality(gl, caps, opts = {}) {
  if (opts.user && QUALITY[opts.user]) return opts.user;
  const r = (caps && caps.renderer) || '';
  if (/swiftshader|llvmpipe|software/i.test(r)) return 'low';
  let mobile = opts.mobile;
  if (mobile === undefined && typeof matchMedia === 'function') {
    mobile = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
  }
  // A GPU with small textures is treated as a phone unless the caller said otherwise.
  if (opts.mobile === undefined && caps && caps.MAX_TEXTURE_SIZE && caps.MAX_TEXTURE_SIZE < 4096) mobile = true;
  return mobile ? 'medium' : 'high';
}

// Drop one level when fps stays under dropBelowFps for `seconds`. Fps is measured in 0.5 s windows.
export function createAutoQuality(opts = {}) {
  const drop = opts.dropBelowFps || 40;
  const seconds = opts.seconds || 4;
  const locked = !!opts.locked;
  const fns = [];
  const st = new Float64Array(3); // 0 window ms, 1 window frames, 2 slow seconds
  const aq = {
    level: opts.level || 'high',
    sample(frameMs) {
      if (locked) return;
      st[0] += frameMs; st[1]++;
      if (st[0] < 500) return;
      const fps = (st[1] * 1000) / st[0];
      if (fps < drop) st[2] += st[0] / 1000; else st[2] = 0;
      st[0] = 0; st[1] = 0;
      if (st[2] >= seconds) {
        st[2] = 0;
        const i = ORDER.indexOf(aq.level);
        if (i < ORDER.length - 1) {
          const from = aq.level;
          aq.level = ORDER[i + 1];
          for (const fn of fns) fn(aq.level, from);
        }
      }
    },
    onChange(fn) { fns.push(fn); return () => { const i = fns.indexOf(fn); if (i >= 0) fns.splice(i, 1); }; },
    set(name) { if (QUALITY[name]) aq.level = name; st.fill(0); },
  };
  return aq;
}
