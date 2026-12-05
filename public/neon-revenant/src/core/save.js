// core/save.js: localStorage saves. Lane B. SYNTHESIS 1.10.
//
// Keys: pv.settings, pv.meta, pv.run (config.SAVE.prefix + contracts.SAVE_KEYS).
// Stored value: JSON of { v, t, data, sum }
//   v    save format version (config.SAVE.version)
//   t    wall-clock ms at write time (information only; never read by the sim)
//   data the caller's object
//   sum  FNV-1a 32-bit of JSON.stringify(data), 8 hex digits
// Write order: `<key>.tmp`, read it back, copy the old good value to `<key>.bak`, write
// `<key>`, remove `.tmp`. A crash at any point leaves at least one record that passes its
// checksum. Load order: `<key>`, then `.tmp`, then `.bak`; the first valid one wins.
// Every storage call is inside try/catch: a full, blocked or missing localStorage makes
// loads return the defaults and writes return false. Nothing here throws.
//
// The five functions in the contract (loadSave, writeSave, clearSave, exportSave,
// importSave) use one default store on globalThis.localStorage. Tests and tools make their
// own with createSaveStore(storage), or swap the default with setSaveStorage(storage).

import { SAVE } from '../config.js';
import { SAVE_KEYS } from '../contracts.js';
import { hashString } from './rng.js';

/** FNV-1a 32-bit of a string as 8 hex digits. */
export function checksum(s) { return hashString(s).toString(16).padStart(8, '0'); }

function isPlain(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

/**
 * Lay loaded data over the defaults so that fields added after the save was written
 * exist. Plain objects merge key by key; a value whose type differs from the default's
 * is replaced by the default; arrays and keys the defaults do not know are kept as loaded.
 */
export function mergeDefaults(defaults, data) {
  if (data === undefined) return clone(defaults);
  if (defaults === undefined || defaults === null) return data;
  if (isPlain(defaults)) {
    if (!isPlain(data)) return clone(defaults);
    /** @type {any} */
    const out = {};
    for (const k of Object.keys(defaults)) out[k] = mergeDefaults(defaults[k], data[k]);
    for (const k of Object.keys(data)) if (!(k in out)) out[k] = data[k];
    return out;
  }
  if (Array.isArray(defaults)) return Array.isArray(data) ? data : clone(defaults);
  return typeof data === typeof defaults ? data : defaults;
}

/**
 * @param {{getItem:(k:string)=>string|null, setItem:(k:string, v:string)=>void, removeItem:(k:string)=>void}|null} storage
 * @param {{prefix?:string, version?:number, now?:()=>number}} [opts]
 */
export function createSaveStore(storage, opts) {
  const prefix = (opts && opts.prefix) || SAVE.prefix;
  const version = (opts && opts.version) || SAVE.version;
  const now = (opts && opts.now) || (() => Date.now());
  /** Migrations per key: migrations[key][v] turns data of version v into version v + 1. */
  /** @type {{[key:string]: {[from:number]: (data:any) => any}}} */
  const migrations = {};

  function known(key) { return SAVE_KEYS.indexOf(key) >= 0; }

  function get(name) {
    try { return storage ? storage.getItem(name) : null; } catch (_) { return null; }
  }

  function encode(data, v) {
    const body = JSON.stringify(data);
    if (body === undefined) return null;
    return `{"v":${v},"t":${now()},"data":${body},"sum":"${checksum(body)}"}`;
  }

  /** Parse and verify one stored string. Returns the record or null. */
  function decode(raw) {
    if (typeof raw !== 'string' || raw.length === 0) return null;
    try {
      const rec = JSON.parse(raw);
      if (!isPlain(rec) || typeof rec.v !== 'number' || typeof rec.sum !== 'string' || !('data' in rec)) return null;
      if (checksum(JSON.stringify(rec.data)) !== rec.sum) return null;
      return rec;
    } catch (_) { return null; }
  }

  /** The tmp / bak / real sequence for an already encoded record. */
  function putRaw(key, raw) {
    if (!storage) return false;
    const name = prefix + key;
    try {
      storage.setItem(name + '.tmp', raw);
      if (storage.getItem(name + '.tmp') !== raw) return false;
      const old = storage.getItem(name);
      if (old !== null && old !== raw && decode(old)) storage.setItem(name + '.bak', old);
      storage.setItem(name, raw);
      storage.removeItem(name + '.tmp');
      return true;
    } catch (_) { return false; }
  }

  /** Run ordered migrations from rec.v up to `version`. Returns the data or undefined on failure. */
  function migrate(key, rec) {
    let data = rec.data;
    const table = migrations[key] || {};
    for (let v = rec.v; v < version; v++) {
      const fn = table[v];
      if (!fn) return undefined;
      try { data = fn(data); } catch (_) { return undefined; }
      if (data === undefined) return undefined;
    }
    return data;
  }

  const store = {
    prefix, version,

    /**
     * Register the step that turns `key` data of version `fromVersion` into `fromVersion + 1`.
     * Steps run in order on load; a missing step makes that save unreadable (defaults are used).
     */
    registerMigration(key, fromVersion, fn) {
      (migrations[key] || (migrations[key] = {}))[fromVersion] = fn;
    },

    /**
     * @template T
     * @param {'settings'|'meta'|'run'} key
     * @param {T} defaults
     * @returns {T} a fresh object: the stored data laid over a copy of the defaults
     */
    load(key, defaults) {
      if (!known(key)) return clone(defaults);
      const name = prefix + key;
      const names = [name, name + '.tmp', name + '.bak'];
      // A record written by a newer build is never read (do not guess) and never overwritten by
      // the repair below: if the main slot holds one, an older .tmp or .bak is loaded for this
      // session but not written back, so going back to the newer build finds its save intact.
      let newer = false;
      for (let i = 0; i < names.length; i++) {
        const raw = get(names[i]);
        const rec = decode(raw);
        if (rec && rec.v > version) { if (i === 0) newer = true; continue; }
        if (!rec) continue;
        const data = rec.v === version ? rec.data : migrate(key, rec);
        if (data === undefined) continue;
        // Repair: the real key was bad or old, so store the good current record under it.
        if (!newer && (i > 0 || rec.v !== version)) {
          const fixed = encode(data, version);
          if (fixed) putRaw(key, fixed);
        }
        return mergeDefaults(defaults, data);
      }
      return clone(defaults);
    },

    /** @returns {boolean} true when the record is safely stored */
    write(key, data) {
      if (!known(key)) return false;
      let raw = null;
      try { raw = encode(data, version); } catch (_) { return false; }
      return raw ? putRaw(key, raw) : false;
    },

    clear(key) {
      if (!known(key) || !storage) return;
      const name = prefix + key;
      try { storage.removeItem(name); } catch (_) { /* ignore */ }
      try { storage.removeItem(name + '.tmp'); } catch (_) { /* ignore */ }
      try { storage.removeItem(name + '.bak'); } catch (_) { /* ignore */ }
    },

    /** True when a valid record exists for the key (real, tmp or bak). */
    has(key) {
      if (!known(key)) return false;
      const name = prefix + key;
      const a = decode(get(name)) || decode(get(name + '.tmp')) || decode(get(name + '.bak'));
      return !!a && a.v <= version;
    },

    /** All saves as one JSON string: { pv:'save', v, keys:{ settings, meta, run } }, each a stored record string or null. */
    exportAll() {
      /** @type {{[k:string]: string|null}} */
      const keys = {};
      for (let i = 0; i < SAVE_KEYS.length; i++) {
        const raw = get(prefix + SAVE_KEYS[i]);
        keys[SAVE_KEYS[i]] = decode(raw) ? raw : null;
      }
      return JSON.stringify({ pv: 'save', v: version, keys });
    },

    /**
     * Replace all saves from an exportAll() string. All or nothing: if any record fails its
     * checksum or is from a newer version, nothing is written and the result is false.
     * A key that is null in the export is cleared.
     */
    importAll(s) {
      let obj = null;
      try { obj = JSON.parse(s); } catch (_) { return false; }
      if (!isPlain(obj) || obj.pv !== 'save' || !isPlain(obj.keys)) return false;
      for (let i = 0; i < SAVE_KEYS.length; i++) {
        const raw = obj.keys[SAVE_KEYS[i]];
        if (raw === null || raw === undefined) continue;
        const rec = decode(raw);
        if (!rec || rec.v > version) return false;
      }
      if (!storage) return false;
      let ok = true;
      for (let i = 0; i < SAVE_KEYS.length; i++) {
        const key = SAVE_KEYS[i];
        const raw = obj.keys[key];
        if (raw === null || raw === undefined) store.clear(key);
        else if (!putRaw(key, raw)) ok = false;
      }
      return ok;
    },
  };
  return store;
}

// ---------------------------------------------------------------------------
// Default store and the contract functions
// ---------------------------------------------------------------------------

/** @type {ReturnType<typeof createSaveStore>|null} */
let defaultStore = null;

function getDefault() {
  if (!defaultStore) {
    let ls = null;
    try { ls = globalThis.localStorage || null; } catch (_) { ls = null; }
    defaultStore = createSaveStore(ls);
  }
  return defaultStore;
}

/** Point the contract functions at another storage object (tests, tools). Returns the new store. */
export function setSaveStorage(storage, opts) {
  defaultStore = createSaveStore(storage, opts);
  return defaultStore;
}

/** Register a migration on the default store. See store.registerMigration. */
export function registerMigration(key, fromVersion, fn) { getDefault().registerMigration(key, fromVersion, fn); }

/**
 * @template T
 * @param {'settings'|'meta'|'run'} key
 * @param {T} defaults
 * @returns {T}
 */
export function loadSave(key, defaults) { return getDefault().load(key, defaults); }

/** @param {'settings'|'meta'|'run'} key  @param {any} data  @returns {boolean} */
export function writeSave(key, data) { return getDefault().write(key, data); }

/** @param {'settings'|'meta'|'run'} key */
export function clearSave(key) { getDefault().clear(key); }

/** @param {'settings'|'meta'|'run'} key  @returns {boolean} */
export function hasSave(key) { return getDefault().has(key); }

/** @returns {string} */
export function exportSave() { return getDefault().exportAll(); }

/** @param {string} s  @returns {boolean} */
export function importSave(s) { return getDefault().importAll(s); }
