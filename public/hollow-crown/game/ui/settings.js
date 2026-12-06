// Player settings (BIBLE 16) kept in localStorage under `hollow-crown:settings` (package G5).
// The settings screen returns { setting: { key, value } }; whoever runs the screens calls set(),
// which saves at once, so a reload keeps every choice. Keys and kinds are in text.js SETTINGS.
export const SETTINGS_STORAGE = 'hollow-crown:settings';
export const SETTINGS_DEFAULTS = Object.freeze({
  master: 0.8, music: 0.7, effects: 0.8,
  edgePan: true, quickCast: true, damageNumbers: true,
  graphics: 'medium', shadows: true, reducedMotion: false,
});

const valid = (key, v) => {
  const d = SETTINGS_DEFAULTS[key];
  if (d === undefined) return false;
  if (typeof d === 'number') return typeof v === 'number' && v >= 0 && v <= 1;
  if (typeof d === 'boolean') return typeof v === 'boolean';
  return ['low', 'medium', 'high'].includes(v);
};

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
      } catch { /* broken JSON: keep defaults */ }
      return s;
    },
    save() { if (storage) try { storage.setItem(SETTINGS_STORAGE, JSON.stringify(values)); } catch { /* storage full or blocked */ } },
    reset() { Object.assign(values, SETTINGS_DEFAULTS); s.save(); },
  };
  return s.load();
}
