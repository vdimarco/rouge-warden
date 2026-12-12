// The player profile (R5 P5F, M-META): match history and hero records kept in localStorage under
// `hollow-crown:profile`, so they survive a reload. The result screen records each finished match once
// (result.js); the practice run marks the practice done; the title's Profile page shows it all.
//   createProfile(storage = localStorage | null) -> profile
//   profile.record(result) -> true when stored (a result with the same key is stored once)
//     result: { won, draw, side, hero, difficulty, size, time, practice, rows: [{ hero, team, kills, deaths,
//       assists, lastHits, gold, self }] } (the result screen's params; the player's row is self).
//   profile.recent(n) -> the last n matches, newest first: { at, hero, side, won, draw, difficulty, size,
//     time, kills, deaths, assists, lastHits, gold, practice }
//   profile.hero(id) -> { played, won, kills, deaths, assists, lastHits, best } (best: most kills in a match)
//   profile.heroes() -> [[id, record]] most played first
//   profile.totals() -> { played, won, lost, drawn, practiceDone }
//   profile.setPracticeDone(), profile.reset(), profile.data (the saved object)
// Old or broken data is dropped back to an empty profile. The history keeps HISTORY_MAX matches.
export const PROFILE_STORAGE = 'hollow-crown:profile';
export const PROFILE_VERSION = 1;
export const HISTORY_MAX = 30;

const empty = () => ({ v: PROFILE_VERSION, matches: [], heroes: {}, totals: { played: 0, won: 0, lost: 0, drawn: 0 }, practiceDone: false, keys: [] });
const num = (v) => (Number.isFinite(v) ? v : 0);

function clean(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== PROFILE_VERSION || !Array.isArray(raw.matches) || !raw.heroes || typeof raw.heroes !== 'object') return empty();
  const d = empty();
  d.matches = raw.matches.filter((m) => m && typeof m.hero === 'string').slice(0, HISTORY_MAX);
  for (const [id, h] of Object.entries(raw.heroes)) if (h && typeof h === 'object') d.heroes[id] = { played: num(h.played), won: num(h.won), kills: num(h.kills), deaths: num(h.deaths), assists: num(h.assists), lastHits: num(h.lastHits), best: num(h.best) };
  const t = raw.totals || {};
  d.totals = { played: num(t.played), won: num(t.won), lost: num(t.lost), drawn: num(t.drawn) };
  d.practiceDone = !!raw.practiceDone;
  d.keys = Array.isArray(raw.keys) ? raw.keys.filter((k) => typeof k === 'string').slice(0, HISTORY_MAX) : [];
  return d;
}

// The key of a result: one record per finished match, even when the result screen draws many frames
// or is opened again with the same params.
export function resultKey(r) {
  const me = (r.rows || []).find((x) => x && x.self) || {};
  return [r.at || '', r.hero || me.hero || '', r.side || '', Math.round(num(r.time) * 10), r.won ? 1 : 0, r.draw ? 1 : 0, me.kills | 0, me.deaths | 0, me.lastHits | 0, me.gold | 0].join(':');
}

export function createProfile(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  let d = empty();
  const p = {
    get data() { return d; },
    load() {
      if (!storage) return p;
      try { d = clean(JSON.parse(storage.getItem(PROFILE_STORAGE) || 'null')); } catch { d = empty(); }
      return p;
    },
    save() { if (storage) try { storage.setItem(PROFILE_STORAGE, JSON.stringify(d)); } catch { /* full or blocked */ } },
    record(r) {
      if (!r || !(r.rows || r.hero)) return false;
      const key = resultKey(r);
      if (d.keys.includes(key)) return false;
      const me = (r.rows || []).find((x) => x && x.self) || {};
      const hero = r.hero || me.hero;
      if (!hero) return false;
      const m = {
        at: typeof r.at === 'number' ? r.at : Date.now(), hero, side: r.side || '', won: !!r.won && !r.draw, draw: !!r.draw,
        difficulty: r.difficulty || 'normal', size: r.size || 3, time: Math.round(num(r.time)), practice: !!r.practice,
        kills: me.kills | 0, deaths: me.deaths | 0, assists: me.assists | 0, lastHits: me.lastHits | 0, gold: Math.round(num(me.gold)),
      };
      d.matches.unshift(m);
      d.matches.length = Math.min(d.matches.length, HISTORY_MAX);
      d.keys.unshift(key);
      d.keys.length = Math.min(d.keys.length, HISTORY_MAX);
      const h = d.heroes[hero] || (d.heroes[hero] = { played: 0, won: 0, kills: 0, deaths: 0, assists: 0, lastHits: 0, best: 0 });
      h.played++; if (m.won) h.won++;
      h.kills += m.kills; h.deaths += m.deaths; h.assists += m.assists; h.lastHits += m.lastHits; h.best = Math.max(h.best, m.kills);
      d.totals.played++;
      if (m.draw) d.totals.drawn++; else if (m.won) d.totals.won++; else d.totals.lost++;
      p.save();
      return true;
    },
    recent: (n = 10) => d.matches.slice(0, n),
    hero: (id) => d.heroes[id] || { played: 0, won: 0, kills: 0, deaths: 0, assists: 0, lastHits: 0, best: 0 },
    heroes: () => Object.entries(d.heroes).sort((a, b) => b[1].played - a[1].played || b[1].won - a[1].won),
    totals: () => ({ ...d.totals, practiceDone: d.practiceDone }),
    setPracticeDone() { if (!d.practiceDone) { d.practiceDone = true; p.save(); } },
    reset() { d = empty(); p.save(); },
  };
  return p.load();
}

// One profile for the page (the screens share it). Node checks make their own with createProfile.
let shared = null;
export function profile() { return shared || (shared = createProfile()); }
