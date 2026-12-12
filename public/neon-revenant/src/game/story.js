// game/story.js: the story's state and its line choice. Lane STORY. Source: docs/STORY_BIBLE.md.
//
// The script is src/data/story/script.json (tools/story/extract.mjs writes it from the bible): entries
// { id, when, lines: [l1, l2?] } in bible order. This module decides which line a moment gets; it draws
// nothing and touches no simulation state, so it can never change a run (no sim RNG stream is read:
// pool lines are picked by a hash of its own counter).
//
// Persistent state lives in meta.story (game/meta.js saves it with meta):
//   seen    { id: 1 } every line ever shown (drives `once` and `after ID`)
//   frags   memory ember bitset, bit n-1 = EMBER.n found (18 in all)
//   flags   usedSlam, usedCharge, grapple, newRune, reachedFoundry, ...
//   boss    { id: { met, kills } }
//   last    { biome, by } of the last death
//   met     { nona, pim, lattice, moru, lockkeeper, foreman }
//   pimSpent  Bits ever spent at Pim
// WHEN keys (bible section 12) understood here: runs= runs>= runs< deaths= deaths>= wins= wins>= frags>=
// banked 0 / banked>0 / banked>=N, last=<biome>, by=<kind>, biome=<id>, a bare biome id, safehouse,
// boss:<id> first kill, flag:<name>, frag:<n>, after <ID>, met <who>, before seraph, boss killed before,
// once (and first shown / first take / first visit / first stall), pool, old, chalk.
// A key this build has no use for (grey, first dive terminal, bazaar enemy, ...) makes the line never show.

import { hash2i } from '../contracts.js';

export const FRAG_COUNT = 18;
/** Memory embers by biome (bible 11.6). Cathedral and Spire embers fall back to elites once the Foundry is reached. */
export const BIOME_EMBERS = Object.freeze({
  undercroft: [1, 2, 3], scaffold: [4, 5, 6], bazaar: [7, 8, 9], foundry: [10, 11, 12], cathedral: [13, 14, 15], spire: [16, 17, 18],
});
const LATE_EMBERS = [13, 14, 15, 16, 17, 18];
const EMBER_HOME = {};
for (const b in BIOME_EMBERS) for (const n of BIOME_EMBERS[b]) EMBER_HOME[n] = b;
const BIOMES = new Set(['undercroft', 'scaffold', 'bazaar', 'foundry', 'cathedral', 'spire']);

/** Who speaks a line, by id prefix: drives the glyph and the colour (ui/speech.js SPEAKERS). */
export function speakerOf(id, chalk) {
  if (chalk) return 'chalk';
  const p = id.slice(0, id.indexOf('.') < 0 ? id.length : id.indexOf('.'));
  switch (p) {
    case 'START': case 'SAFE': case 'IDLE': case 'BANK': case 'BENCH': case 'BUY': case 'NONA': case 'WIN':
    case 'BODY': case 'BODYNEAR': case 'BODYWIN': return 'nona';      // jam twist: your last body (game/lastbody.js)
    case 'PIM': case 'ITEM': return 'pim';
    case 'LAT': case 'TERM': case 'OBJ': case 'GREY': return 'lattice';
    case 'EMBER': return 'rui';
    case 'MORU': case 'OPEN': return 'moru';
    case 'HALF': return 'half';
    case 'LOCK': return 'lockkeeper';
    case 'FORE': return 'foreman';
    case 'SER': return 'seraph';
    case 'RUNE': return 'rune';
    case 'BARK': return 'bark';
    case 'END': return id === 'END.3' ? 'pim' : id === 'END.1' ? 'lattice' : id === 'END.4' || id === 'END.5' ? 'rui' : 'nona';
    default: return 'none';
  }
}

/**
 * Wave 1A: does the line on screen hold the fight? `cur` is ui/speech.js speech.cur (null when no line is up).
 * Every story line does while it is on screen (play-test 1: three brawler hits landed while the player stood
 * still to read). Barks are not speech.cur, so they never hold. main.js copies this into ai.holdAttacks and
 * boss.hold each tick; the story still touches no simulation state itself.
 */
export function talkHolds(cur) { return !!cur && !!cur.lines && cur.speaker !== 'bark'; }

export function storyDefaults() {
  return { v: 1, seen: {}, frags: 0, flags: {}, boss: {}, last: { biome: '', by: '' }, met: {}, pimSpent: 0 };
}

/** A clean story record from whatever was saved (an old save has none). Never throws. */
export function normalizeStory(d) {
  const s = storyDefaults();
  if (!d || typeof d !== 'object') return s;
  const id = /^[A-Za-z][A-Za-z0-9_.]{0,40}$/;
  if (d.seen && typeof d.seen === 'object') for (const k of Object.keys(d.seen)) if (id.test(k) && d.seen[k]) s.seen[k] = 1;
  if (typeof d.frags === 'number' && isFinite(d.frags)) s.frags = (d.frags >>> 0) & ((1 << FRAG_COUNT) - 1);
  if (d.flags && typeof d.flags === 'object') for (const k of Object.keys(d.flags)) if (/^[A-Za-z0-9_]{1,24}$/.test(k) && d.flags[k]) s.flags[k] = 1;
  if (d.met && typeof d.met === 'object') for (const k of Object.keys(d.met)) if (/^[a-z0-9_]{1,24}$/.test(k) && d.met[k]) s.met[k] = 1;
  if (d.boss && typeof d.boss === 'object') {
    for (const k of Object.keys(d.boss)) {
      const b = d.boss[k];
      if (!/^[a-z0-9_]{1,24}$/.test(k) || !b || typeof b !== 'object') continue;
      const n = (v) => (typeof v === 'number' && isFinite(v) && v > 0 ? Math.min(1e6, Math.floor(v)) : 0);
      s.boss[k] = { met: n(b.met), kills: n(b.kills) };
    }
  }
  if (d.last && typeof d.last === 'object') {
    s.last.biome = typeof d.last.biome === 'string' ? d.last.biome.slice(0, 24) : '';
    s.last.by = typeof d.last.by === 'string' ? d.last.by.slice(0, 24) : '';
  }
  if (typeof d.pimSpent === 'number' && isFinite(d.pimSpent) && d.pimSpent > 0) s.pimSpent = Math.min(1e9, Math.floor(d.pimSpent));
  return s;
}

function bitCount(v) { let n = 0; for (let x = v >>> 0; x; x &= x - 1) n++; return n; }

/** Compile a WHEN string into { once, pool, chalk, test(st, cx) }. */
export function parseWhen(when, id) {
  const r = { once: false, pool: false, chalk: false, tests: [] };
  const toks = when ? when.split(',').map((t) => t.trim()).filter(Boolean) : [];
  const T = r.tests;
  for (const t of toks) {
    let m;
    if (t === 'once' || t === 'first shown' || t === 'first take' || t === 'first visit' || t === 'first stall' || t === 'once per rune') r.once = true;
    else if (t === 'pool') r.pool = true;
    else if (t === 'old') { /* annotation */ }
    else if (t === 'chalk') r.chalk = true;
    else if ((m = /^(runs|deaths|wins|frags|banked)\s*(>=|<=|=|<|>)\s*(\d+)$/.exec(t))) {
      const key = m[1], op = m[2], v = +m[3];
      const get = key === 'frags' ? (st) => bitCount(st.frags) : null;
      T.push((st, cx) => { const a = get ? get(st) : cx[key]; return op === '=' ? a === v : op === '>=' ? a >= v : op === '<=' ? a <= v : op === '<' ? a < v : a > v; });
    } else if (t === 'banked 0') T.push((st, cx) => cx.banked === 0);
    else if ((m = /^last=(\w+)$/.exec(t))) { const b = m[1]; T.push((st) => st.last.biome === b); }
    else if ((m = /^by=(\w+)$/.exec(t))) { const k = m[1]; T.push((st) => st.last.by === k); }
    else if ((m = /^biome=(\w+)$/.exec(t))) { const b = m[1]; T.push((st, cx) => cx.biome === b); }
    else if (BIOMES.has(t)) T.push((st, cx) => cx.biome === t);
    else if (t === 'safehouse') T.push((st, cx) => cx.place === 'safehouse');
    else if ((m = /^boss:(\w+) first kill$/.exec(t))) { const b = m[1]; r.once = true; T.push((st) => !!st.boss[b] && st.boss[b].kills >= 1); }
    else if ((m = /^flag:(\w+)/.exec(t))) { const f = m[1]; T.push((st) => !!st.flags[f]); }
    else if ((m = /^frag:(\d+)$/.exec(t))) { const bit = 1 << (+m[1] - 1); T.push((st) => (st.frags & bit) !== 0); }
    // FIX8: a line queued to be shown just before this one counts (cx.pending), so a chain queues in order.
    else if ((m = /^after (\S+)$/.exec(t))) { const other = m[1]; T.push((st, cx) => !!st.seen[other] || !!(cx && cx.pending && cx.pending[other] > 0)); }
    else if ((m = /^met (\w+)$/.exec(t))) { const who = m[1]; T.push((st) => !!st.met[who]); }
    else if (t === 'before seraph') T.push((st, cx) => !!cx.beforeFinal);
    else if (t === 'boss killed before') T.push((st, cx) => cx.bossKills > 0);
    else T.push(() => false);                                   // a key this build has no use for
  }
  return r;
}

/**
 * @param {object} meta game/meta.js meta (meta.story is the persistent record; meta.save() stores it)
 * @param {{lines: {id:string, when:string, lines:string[]}[]}} script src/data/story/script.json
 */
export function createStory(meta, script) {
  if (!meta.story) meta.story = storyDefaults();
  const entries = (script && script.lines) || [];
  const byId = {};
  for (const e of entries) {
    const w = parseWhen(e.when, e.id);
    byId[e.id] = { id: e.id, lines: e.lines, once: w.once, pool: w.pool, chalk: w.chalk, tests: w.tests, speaker: speakerOf(e.id, w.chalk) };
  }
  const groups = {};
  /** Entries whose id starts with `prefix`, in bible order (cached). */
  function group(prefix) {
    let g = groups[prefix];
    if (!g) { g = groups[prefix] = []; for (const e of entries) if (e.id.startsWith(prefix)) g.push(byId[e.id]); }
    return g;
  }
  const recent = {};
  // FIX8: lines queued on screen but not yet shown (id -> count). They count as seen for picking, so a line is not
  // queued twice, but only mark() (called once the line was on screen) saves them as seen.
  const pending = {};
  // (story.cx.pending is set to it below, for the WHEN test "after ID".)
  let counter = 0;

  const story = {
    /** The reused condition context. The caller sets runs, deaths, wins, biome, place, banked before a pick. */
    cx: { runs: 1, deaths: 0, wins: 0, biome: '', place: '', banked: 0, beforeFinal: false, bossKills: 0, pending },
    get st() { return meta.story; },
    /** Lines shown this session, in order (tests and the codex's last-heard list). */
    log: [],
    line(id) { return byId[id] || null; },
    has(id) { return !!byId[id]; },
    holds(e) { const st = meta.story; for (let i = 0; i < e.tests.length; i++) if (!e.tests[i](st, story.cx)) return false; return true; },
    /** Shown on this save, or queued to be shown now (FIX8: such a line is not queued twice). */
    seen(id) { return !!meta.story.seen[id] || (pending[id] | 0) > 0; },
    /** FIX8: shown on this save (fully typed on screen). */
    shown(id) { return !!meta.story.seen[id]; },
    /** FIX8: ui/speech.js queued a line / lost it before it was shown. */
    queued(e) { if (e) pending[e.id] = (pending[e.id] | 0) + 1; },
    unqueued(e) { if (e && pending[e.id] > 0 && --pending[e.id] === 0) delete pending[e.id]; },

    /** Fill cx from meta and the moment. runNo: the run being played (meta.runs + 1 while it runs). */
    setContext(runNo, biome, place, banked) {
      const c = story.cx;
      c.runs = runNo; c.deaths = meta.deaths | 0; c.wins = meta.wins | 0; c.biome = biome || ''; c.place = place || ''; c.banked = banked | 0;
      return c;
    },

    /**
     * The line for a moment: the first unseen `once` line whose conditions hold, in bible order; else the first
     * keyed line (neither once nor pool) that holds and is not among the group's last 5; else a pool line that
     * holds and is not among the last 5. null when nothing fits. Does not mark it seen (say() does).
     */
    pick(prefix, opts) {
      const g = group(prefix), st = meta.story, rec = recent[prefix] || (recent[prefix] = []);
      const skip0 = opts && opts.skip, skip = (e) => (pending[e.id] | 0) > 0 || (skip0 ? skip0(e) : false);
      for (const e of g) if (e.once && !st.seen[e.id] && !(skip && skip(e)) && story.holds(e)) return e;
      if (opts && opts.onceOnly) return null;
      for (const e of g) if (!e.once && !e.pool && rec.indexOf(e.id) < 0 && !(skip && skip(e)) && story.holds(e)) return e;
      let n = 0;
      for (const e of g) if (e.pool && rec.indexOf(e.id) < 0 && !(skip && skip(e)) && story.holds(e)) n++;
      if (n === 0) {      // every pool line was heard lately: forget the oldest and allow repeats
        for (const e of g) if (e.pool && !(skip && skip(e)) && story.holds(e) && (rec.length === 0 || e.id !== rec[rec.length - 1])) n++;
        if (n === 0) return null;
        rec.length = 0;
      }
      let k = (hash2i(++counter, story.cx.runs * 131 + g.length) >>> 0) % n;
      for (const e of g) if (e.pool && rec.indexOf(e.id) < 0 && !(skip && skip(e)) && story.holds(e) && k-- === 0) return e;
      return null;
    },

    /** A terminal's line: the first line of the group never shown on this save that holds, else pick(). */
    pickUnseen(prefix) {
      const st = meta.story;
      for (const e of group(prefix)) if (!st.seen[e.id] && story.holds(e)) return e;
      return story.pick(prefix);
    },

    /** Record that a line was shown: seen (saved), the group's recent list, the session log. */
    mark(e, prefix) {
      if (!e) return;
      const st = meta.story;
      if (pending[e.id] > 0 && --pending[e.id] === 0) delete pending[e.id];
      if (!st.seen[e.id]) { st.seen[e.id] = 1; story.save(); }
      const key = prefix || e.id.slice(0, e.id.indexOf('.') + 1);
      const rec = recent[key] || (recent[key] = []);
      rec.push(e.id); if (rec.length > 5) rec.shift();
      story.log.push(e.id); if (story.log.length > 200) story.log.shift();
    },

    flag(name) { const st = meta.story; if (st.flags[name]) return false; st.flags[name] = 1; story.save(); return true; },
    meet(who) { const st = meta.story; if (st.met[who]) return false; st.met[who] = 1; story.save(); return true; },
    bossMet(id) { const b = story.boss(id); b.met++; story.save(); return b.met; },
    bossKilled(id) { const b = story.boss(id); b.kills++; story.save(); return b.kills; },
    boss(id) { const st = meta.story; return st.boss[id] || (st.boss[id] = { met: 0, kills: 0 }); },
    setLast(biome, by) { const st = meta.story; st.last.biome = biome || ''; st.last.by = by || ''; story.save(); },

    // ---- memory embers
    hasFrag(n) { return (meta.story.frags & (1 << (n - 1))) !== 0; },
    fragCount() { return bitCount(meta.story.frags); },
    /** Mark ember n found. Returns false when it already was. */
    takeFrag(n) {
      if (n < 1 || n > FRAG_COUNT || story.hasFrag(n)) return false;
      meta.story.frags |= 1 << (n - 1); story.save(); return true;
    },
    /**
     * The ember this biome offers: its lowest unfound ember whose conditions hold (runs gate the late ones),
     * skipping `taken` (embers already lying in this run). Once the Foundry has been reached, the Cathedral and
     * Spire embers come from anywhere (bible 11.6). 0 when none.
     */
    nextEmber(biome, taken) {
      const c = story.cx, was = c.biome;
      const tryList = (list) => {
        for (const n of list) {
          if (story.hasFrag(n) || (taken && taken.indexOf(n) >= 0)) continue;
          const e = byId['EMBER.' + n];
          if (!e) continue;
          c.biome = EMBER_HOME[n];
          const ok = story.holds(e);
          c.biome = was;
          if (ok) return n;
        }
        return 0;
      };
      let n = tryList(BIOME_EMBERS[biome] || []);
      if (!n && meta.story.flags.reachedFoundry) n = tryList(LATE_EMBERS);
      return n;
    },

    /** Store now (meta.save writes meta and its story). */
    save() { if (meta.save) meta.save(); },

    /** The codex's pages, made when the codex opens (allocates). */
    codex() {
      const st = meta.story, pages = [];
      const embers = [];
      for (let n = 1; n <= FRAG_COUNT; n++) if (story.hasFrag(n) && byId['EMBER.' + n]) embers.push({ id: 'EMBER.' + n, n, lines: byId['EMBER.' + n].lines, speaker: 'rui' });
      pages.push({ key: 'embers', glyph: 'rui', count: embers.length, of: FRAG_COUNT, entries: embers });
      const boxes = [];
      for (const e of group('MORU.')) if (st.seen[e.id]) boxes.push({ id: e.id, lines: e.lines, speaker: 'moru' });
      for (const e of group('OPEN.')) if (st.seen[e.id]) boxes.unshift({ id: e.id, lines: e.lines, speaker: 'moru' });
      const years = (meta.wins | 0) > 0 ? -1 : 7;
      pages.push({ key: 'reckoning', glyph: 'moru', count: boxes.length, of: group('MORU.').length + group('OPEN.').length, entries: boxes, years });
      const people = [];
      for (const e of group('CODEX.')) if (story.holds(e)) people.push({ id: e.id, lines: e.lines, speaker: CODEX_GLYPH[e.id] || 'none' });
      pages.push({ key: 'people', glyph: 'nona', count: people.length, of: group('CODEX.').length, entries: people });
      const notes = [];
      for (const e of entries) {
        if (!(e.id.startsWith('TERM.') || e.id.startsWith('OBJ.') || e.id.startsWith('HALF.') || e.id.startsWith('RUNE.'))) continue;
        if (st.seen[e.id]) notes.push({ id: e.id, lines: e.lines, speaker: byId[e.id].speaker });
      }
      pages.push({ key: 'notes', glyph: 'lattice', count: notes.length, of: 0, entries: notes });
      return pages;
    },
  };
  return story;
}

const CODEX_GLYPH = { 'CODEX.NONA': 'nona', 'CODEX.LATTICE': 'lattice', 'CODEX.MORU': 'moru', 'CODEX.VENN': 'lockkeeper', 'CODEX.NUNES': 'foreman',
  'CODEX.PIM': 'pim', 'CODEX.DESSA': 'chalk', 'CODEX.RUI': 'rui' };
