// The save. One small plain object, kept in localStorage under hairline.save.v1.
// data = { v, abilities: { shrink_1, shrink_2 }, hops: { hopId: true }, ports: { portId: true } }
//   abilities: carrier tiers the player owns. hops: descents already seen in full. ports: print ports used once.
// The storage is injectable, so tests run in node. With no storage the save lives in memory only.

export const SAVE_KEY = 'hairline.save.v1';

export function emptySave() {
  return { v: 1, abilities: { shrink_1: false, shrink_2: false }, hops: {}, ports: {} };
}

// Copy only known fields with the right type. A broken or old save becomes a clean one.
export function cleanSave(raw) {
  const out = emptySave();
  if (!raw || typeof raw !== 'object') return out;
  for (const k of Object.keys(out.abilities)) out.abilities[k] = raw.abilities?.[k] === true;
  for (const part of ['hops', 'ports']) {
    const src = raw[part];
    if (src && typeof src === 'object') for (const k of Object.keys(src)) if (src[k] === true && /^[\w-]{1,32}$/.test(k)) out[part][k] = true;
  }
  return out;
}

// createSave({ storage, key }) -> { data, write(), reset(), key }
// storage: an object with getItem and setItem (localStorage), or null for memory only.
export function createSave(opts = {}) {
  const key = opts.key || SAVE_KEY;
  const storage = opts.storage || null;
  let raw = null;
  try { const s = storage?.getItem(key); if (s) raw = JSON.parse(s); } catch { raw = null; }
  const save = {
    key,
    data: cleanSave(raw),
    // Returns true when the save reached the storage.
    write() {
      if (!storage) return false;
      try { storage.setItem(key, JSON.stringify(save.data)); return true; } catch { return false; }
    },
    // Empty the save in place (the data object stays the same object).
    reset() {
      const e = emptySave();
      for (const k of Object.keys(save.data)) delete save.data[k];
      Object.assign(save.data, e);
      save.write();
    },
  };
  return save;
}
