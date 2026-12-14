// Player settings (BIBLE 16) kept in localStorage under `hollow-crown:settings` (package G5).
// The settings screen returns { setting: { key, value } }; whoever runs the screens calls set(),
// which saves at once, so a reload keeps every choice. Keys and kinds are in text.js SETTINGS.
export const SETTINGS_STORAGE = 'hollow-crown:settings';
export const SETTINGS_DEFAULTS = Object.freeze({
  master: 0.8, music: 0.7, effects: 0.8,
  edgePan: true, quickCast: true, damageNumbers: true,
  graphics: 'medium', pixelSize: 'high', lights: 256, shadows: true, reducedMotion: false,
  colorblind: false,
  // Phone controls (2026-12-14, "make it auto attack"): the idle hero attacks the nearest foe in reach by
  // itself. 'auto': on for touch screens, off with a mouse; 'on' and 'off' for both.
  autoAttack: 'auto',
});
// Settings read where they are used, every frame, with no app handler (R5 P5F): colorblind is read by
// the team cue (game/ui/team-cue.js, teamCueDecals with settings.get('colorblind')), autoAttack by main.js
// autoAttackOn(). applySettings does
// not ask a handler for these.
export const LIVE_SETTINGS = Object.freeze(['colorblind', 'autoAttack']);
// Choice settings and their options (BIBLE 16: graphics level, pixel scale, lights cap). pixelSize is
// the engine renderer's setPixelSize name; lights is a cap on lights a frame (GI applies the smaller of
// this and the quality preset).
export const SETTINGS_CHOICES = Object.freeze({
  graphics: ['low', 'medium', 'high'],
  // high: about 540 rows of texels on any screen; fine: twice the pixels of medium; same framing (engine/render/size.js)
  pixelSize: ['high', 'fine', 'small', 'medium', 'large'],
  lights: [64, 128, 256],
  autoAttack: ['auto', 'on', 'off'],
});

// The pixel size the renderer really draws for a graphics level (engine/render/size.js LOW_DETAIL): Low keeps
// the classic grid, so 'fine' draws as 'medium' there (fine on Low was 72.5 ms a frame in SwiftShader against
// the 52 ms gate, log/HISTORY.md 2026-12-13). The settings screen shows this, so it never says 'fine' while
// the frame has the big pixels. 'high' draws as 'medium' on Low as well. -> { shown, note } (note: a line for the screen, or null)
export function pixelSizeShown(graphics, pixelSize) {
  if (graphics === 'low' && (pixelSize === 'fine' || pixelSize === 'high')) return { shown: 'medium', note: 'Low graphics: medium pixels' };
  return { shown: pixelSize, note: null };
}

const valid = (key, v) => {
  const d = SETTINGS_DEFAULTS[key];
  if (d === undefined) return false;
  if (SETTINGS_CHOICES[key]) return SETTINGS_CHOICES[key].includes(v);
  if (typeof d === 'number') return typeof v === 'number' && v >= 0 && v <= 1;
  return typeof d === 'boolean' && typeof v === 'boolean';
};

// Saved settings version. Version 2 (user 2026-12-13, "they're too pixel"): pixelSize 'fine' became the
// default; a save from before it that kept the old default 'medium' moves to 'fine' once.
// Version 3 (user 2026-12-14, "higher res"): pixelSize 'high' became the default; a save from before it that
// kept the old default ('fine' in v2, 'medium' before v2) moves to 'high' once. A choice made after that stays.
export const SETTINGS_VERSION = 3;

// storage: anything with getItem / setItem (localStorage by default; null keeps settings in memory).
export function createSettings(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const values = { ...SETTINGS_DEFAULTS };
  const listeners = [];
  const s = {
    get: (key) => values[key],
    all: () => ({ ...values }),
    // -> true when the value was taken
    set(key, value) {
      if (!valid(key, value)) return false;
      values[key] = typeof value === 'number' ? Math.round(value * 100) / 100 : value;
      s.save();
      for (const f of listeners) f(key, values[key]);
      return true;
    },
    onChange(f) { listeners.push(f); },
    load() {
      if (!storage) return s;
      try {
        const raw = JSON.parse(storage.getItem(SETTINGS_STORAGE) || '{}');
        for (const k of Object.keys(SETTINGS_DEFAULTS)) if (valid(k, raw[k])) values[k] = raw[k];
        const v = raw.v | 0;
        if ((v < 2 && raw.pixelSize === 'medium') || (v < 3 && raw.pixelSize === 'fine')) values.pixelSize = 'high';
      } catch { /* broken JSON: keep defaults */ }
      return s;
    },
    save() { if (storage) try { storage.setItem(SETTINGS_STORAGE, JSON.stringify({ ...values, v: SETTINGS_VERSION })); } catch { /* storage full or blocked */ } },
    reset() { Object.assign(values, SETTINGS_DEFAULTS); s.save(); },
  };
  return s.load();
}

// Apply every setting (P3A, M-SETTINGS): handlers is { key: (value) => void } with one entry per
// SETTINGS_DEFAULTS key. Each handler runs once now (boot) and again on every change.
// -> { missing: keys without a handler, applied: keys run at boot }
export function applySettings(settings, handlers) {
  const keys = Object.keys(SETTINGS_DEFAULTS).filter((k) => !LIVE_SETTINGS.includes(k) || typeof handlers[k] === 'function');
  const missing = keys.filter((k) => typeof handlers[k] !== 'function');
  const applied = [];
  for (const k of keys) if (handlers[k]) { handlers[k](settings.get(k), true); applied.push(k); }
  settings.onChange((k, v) => { if (handlers[k]) handlers[k](v, false); });
  return { missing, applied };
}
