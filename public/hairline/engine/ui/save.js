// The save, version 2. One plain object in localStorage under hairline.save.v2.
//
//   data = { v: 2,
//            abilities: { shrink_1, shrink_2, ... },   carrier tiers and other unlocks the player owns
//            hops:      { hopId: true },               descents seen in full
//            ports:     { portId: true },              print ports used once
//            codex:     { entryId: true },             codex entries found
//            settings:  { shake, quality, hudScale, touch, volume, bindings: { keys, pad } },
//            stats:     { runs, deaths, clears, cells, bestTicks },
//            progress:  { quests, relics, items, xp } }        round 12: the quests of game/quests.js; kept on a death
//
// abilities, hops and ports have the shape of the version 1 save (core/save.js), so code that used that save
// reads this one. A version 1 save under hairline.save.v1 is taken over once (it is not deleted).
//
// Safe fallback. Nothing here throws.
//   no storage, or a storage that throws      the save lives in memory (status 'memory')
//   text that is not JSON, or not an object   a clean save; the bad text is kept under <key>.bad (status 'recovered')
//   a save from a newer version               known fields are read, and write() does not touch the storage, so
//                                             the newer save is not lost (status 'newer')
//   a field of the wrong type                 that field takes its default
import { cleanBindings, defaultBindings } from './input.js';
import { emptyProgress, cleanProgress } from '../game/quests.js';

export const SAVE_VERSION = 2;
export const SAVE_KEY = 'hairline.save.v2';
export const OLD_SAVE_KEY = 'hairline.save.v1';
export const QUALITY_CHOICES = Object.freeze(['auto', 'low', 'medium', 'high']);
export const TOUCH_CHOICES = Object.freeze(['auto', 'on', 'off']);
export const HUD_SCALE_CHOICES = Object.freeze([0, 1, 2]);       // 0: the host picks by the size of the window

export function defaultSettings() {
  return { shake: true, quality: 'auto', hudScale: 0, touch: 'auto', volume: 8, bindings: defaultBindings() };
}
export function emptySave() {
  return {
    v: SAVE_VERSION, abilities: { shrink_1: false, shrink_2: false }, hops: {}, ports: {}, codex: {},
    settings: defaultSettings(), stats: { runs: 0, deaths: 0, clears: 0, cells: 0, bestTicks: 0 },
    progress: emptyProgress(),
  };
}

const ID = /^[\w:.-]{1,40}$/;
const count = (v) => (Number.isFinite(v) && v >= 0 ? Math.min(Math.floor(v), 1e9) : 0);

export function cleanSettings(raw) {
  const d = defaultSettings();
  if (!raw || typeof raw !== 'object') return d;
  if (typeof raw.shake === 'boolean') d.shake = raw.shake;
  if (QUALITY_CHOICES.includes(raw.quality)) d.quality = raw.quality;
  if (HUD_SCALE_CHOICES.includes(raw.hudScale)) d.hudScale = raw.hudScale;
  if (TOUCH_CHOICES.includes(raw.touch)) d.touch = raw.touch;
  if (Number.isInteger(raw.volume) && raw.volume >= 0 && raw.volume <= 10) d.volume = raw.volume;
  d.bindings = cleanBindings(raw.bindings);
  return d;
}

// Copy only known fields with the right type. A broken, old or partial save becomes a whole one.
// Version 1 has no v field problems: it has abilities, hops and ports in the same shape.
export function cleanSave(raw) {
  const out = emptySave();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  if (raw.abilities && typeof raw.abilities === 'object') for (const k of Object.keys(raw.abilities)) if (ID.test(k)) out.abilities[k] = raw.abilities[k] === true;
  for (const part of ['hops', 'ports', 'codex']) {
    const src = raw[part];
    if (src && typeof src === 'object' && !Array.isArray(src)) for (const k of Object.keys(src)) if (src[k] === true && ID.test(k)) out[part][k] = true;
  }
  out.settings = cleanSettings(raw.settings);
  if (raw.stats && typeof raw.stats === 'object') for (const k of Object.keys(out.stats)) out.stats[k] = count(raw.stats[k]);
  out.progress = cleanProgress(raw.progress);
  return out;
}

// createSave({ storage, key, oldKey }) -> { data, status, write(), reset(), load(), key }
// storage: an object with getItem and setItem (localStorage), or null for memory only.
// data is always the same object, so a module can keep a reference to it.
export function createSave(opts = {}) {
  const key = opts.key || SAVE_KEY, oldKey = opts.oldKey === undefined ? OLD_SAVE_KEY : opts.oldKey;
  let storage = opts.storage || null;
  const save = { key, data: emptySave(), status: 'new', error: '' };
  const get = (k) => { try { return storage ? storage.getItem(k) : null; } catch (e) { save.error = String(e && e.message || e); storage = null; return null; } };
  const put = (obj) => { for (const k of Object.keys(save.data)) delete save.data[k]; Object.assign(save.data, obj); };

  // Read the storage again. Returns the status.
  save.load = function load() {
    save.error = '';
    if (!storage) { put(emptySave()); save.status = 'memory'; return save.status; }
    let text = get(key), status = 'loaded';
    if (!storage) { put(emptySave()); save.status = 'memory'; return save.status; }
    if (text == null && oldKey) { text = get(oldKey); status = 'migrated'; }
    if (text == null) { put(emptySave()); save.status = 'new'; return save.status; }
    let raw = null;
    try { raw = JSON.parse(text); } catch { raw = null; }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      try { storage.setItem(key + '.bad', String(text).slice(0, 20000)); } catch { /* no room: the bad text is dropped */ }
      put(emptySave()); save.status = 'recovered'; return save.status;
    }
    put(cleanSave(raw));
    if (Number.isFinite(raw.v) && raw.v > SAVE_VERSION) status = 'newer';
    save.status = status;
    if (status === 'migrated') save.write();
    return save.status;
  };
  // Returns true when the save reached the storage.
  save.write = function write() {
    if (!storage || save.status === 'newer') return false;
    try { save.data.v = SAVE_VERSION; storage.setItem(key, JSON.stringify(save.data)); return true; } catch (e) { save.error = String(e && e.message || e); return false; }
  };
  // Empty the save in place. keepSettings: the settings and bindings stay.
  save.reset = function reset(keepSettings = false) {
    const e = emptySave();
    if (keepSettings) e.settings = cleanSettings(save.data.settings);
    put(e);
    if (save.status === 'newer') save.status = 'loaded';
    return save.write();
  };
  save.load();
  return save;
}

// Count a finished run in the stats and write the save. run: the run object of engine/game (tick, cells).
export function recordRun(save, run, cleared) {
  const st = save.data.stats;
  st.runs++;
  if (cleared) { st.clears++; if (run && run.tick > 0 && (st.bestTicks === 0 || run.tick < st.bestTicks)) st.bestTicks = run.tick; } else st.deaths++;
  if (run && run.cells > 0) st.cells = Math.min(1e9, st.cells + Math.floor(run.cells));
  return save.write();
}
