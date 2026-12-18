// Hollow Crown game sound (package G7): patches, songs, beds and the controller that maps game
// events and states to them (ARCHITECTURE 8.1 "Audio").
//
// createGameAudio(audio, opts) with audio = engine/audio createAudio(). opts (all optional):
//   lookup  { isHero(id), isStructure(id), team(id), kind(id), pos(id, out) } (simLookup(ctx) makes one)
//   player  () -> the player's unit id (their sounds are loudest; last hits give a coin)
//   volume  (music or effects) -> the current slider value, even while paused
//   now     () -> seconds of game time (default: page clock); GI passes ctx.tick / 30
//   music, ambience: ready-made players (tests); by default load() makes them from SONGS and BEDS.
// Returns { load(), onSimEvent(e, type), onAnimEvent(e), ui(id), setMood(name), setPlace(placeId),
//   setFight(on), setScreen(id, params), update(), stop(), info() }.
//
// Sound starts on the first gesture: engine/audio makes its AudioContext on the first pointerdown,
// keydown or touchend anywhere on the page, and suspends it while the page is hidden. Until then
// everything here is quiet bookkeeping; load() bakes with OfflineAudioContext only.
import { createMusic, createAmbience, bakeAll } from '../../engine/audio/index.js';
import { MASK } from '../../engine/sim/world.js';
import { PLACES } from '../content/places.js';
import { PATCHES } from './sfx.js';
import { SONGS } from './songs.js';
import { BEDS } from './beds.js';
import { soundFor, FOOTSTEPS } from './events.js';

export { PATCHES, SONGS, BEDS };
export { SIM_SOUNDS, ANIM_SOUNDS, soundFor } from './events.js';

// Chain and wipe calls layer existing patches. Milestones and personal calls
// are each a single voice, including all notes of the run.
export const MOMENT_PATCHES = {
  double: ['horn-low', 'chime'],
  triple: ['horn-low', 'bell', 'chime-long'],
  quad: ['horn-low', 'bell', 'chime-long'],
  shutdown: ['candle-out', 'fire-out', 'chime'],
  wipe: ['bell', 'horn-low', 'stone-slam'],
  streak3: ['streak3'], streak5: ['streak5'], streak7: ['streak7'],
  rival: ['rival'], revenge: ['revenge'], 'well-contest': ['well-contest'],
};
// Separate deaths can land on one frame. Keep just the strongest announcement.
const PRIORITY = ['well-contest', 'rival', 'double', 'triple', 'quad', 'shutdown', 'wipe', 'streak3', 'streak5', 'streak7', 'revenge'];

export const FIGHT_HOLD = 5; // seconds the fight layer stays after the last hero-on-hero hit
const MENU_SCREENS = new Set(['title', 'side', 'pick', 'loading', 'settings', 'howto']);
const FACTION = { emberhold: 0, veilwood: 1 };
const PLACE_SIDE = Object.fromEntries(PLACES.map((p) => [p.id, p.faction in FACTION ? FACTION[p.faction] : null]));
// Mix rule (BIBLE 15): the player's own sounds are loudest, other heroes next, the crowd last.
export const GAIN = { own: 1, hero: 0.7, crowd: 0.42, step: 0.6, pauseMusic: 0.25, music: 0.7, ambience: 0.6 };
const NIGHT_BED = 0.8; // night layer gain at night

// The song for a state: menus -> menu; result -> victory of the player's side or defeat;
// in a match: Cinder Hollow -> boss, night -> night, else the day theme of the place's side
// (neutral places use the player's side).
export function songFor({ screen, mood, place, side = 0, result = null }) {
  if (screen === 'result') return result ? (result.won ? (result.side === 1 ? 'victory-veil' : 'victory-ember') : 'defeat') : 'menu';
  if (!screen || MENU_SCREENS.has(screen)) return 'menu';
  if (place === 'cinder-hollow') return 'boss';
  if (mood === 'night') return 'night';
  const s = PLACE_SIDE[place];
  return (s ?? side) === 1 ? 'day-veil' : 'day-ember';
}

// Unit questions answered from an engine/sim context. Ids may be full ids or world indices.
export function simLookup(ctx) {
  const f = ctx.world.f;
  const names = [];
  for (const [n, k] of ctx.kinds) names[k.index] = n;
  const ix = (id) => id & 4095;
  const ok = (id) => typeof id === 'number' && id >= 0;
  return {
    isHero: (id) => ok(id) && (f.mask[ix(id)] & MASK.HERO) !== 0,
    isStructure: (id) => ok(id) && (f.mask[ix(id)] & MASK.STRUCTURE) !== 0,
    team: (id) => (ok(id) ? f.team[ix(id)] : -1),
    kind: (id) => (ok(id) ? names[f.kind[ix(id)]] : undefined),
    pos: (id, out) => { if (!ok(id)) return null; out.x = f.x[ix(id)]; out.z = f.z[ix(id)]; return out; },
  };
}

// Bakes every patch, instrument and bed grain once (perf check: under 1.5 s on desktop).
export async function bakeEverything() {
  const grains = {};
  for (const [id, b] of Object.entries(BEDS)) (b.grains || []).forEach((gr, i) => { grains[id + '#' + i] = gr.patch; });
  const [a, b, c] = await Promise.all([bakeAll(PATCHES), bakeAll(SONGS.instruments), bakeAll(grains)]);
  return { patches: a, instruments: b, grains: c };
}

const clockNow = () => (globalThis.performance ? globalThis.performance.now() / 1000 : Date.now() / 1000);

export function createGameAudio(audio = {}, opts = {}) {
  const look = opts.lookup || null;
  const player = opts.player || (() => -1);
  const now = opts.now || clockNow;
  const volume = opts.volume || (() => 1);
  let lastThreat = -Infinity, lastCoin = -Infinity;
  let pendingMoment = null, pendingKill = null, lastCall = -Infinity;
  const lastMoment = new Map();
  let music = opts.music || null, amb = opts.ambience || null;
  let loaded = null;
  const st = { screen: null, mood: 'day', place: null, side: 0, result: null, fight: false, forced: false, fightUntil: -Infinity, song: null };
  const p = { x: 0, z: 0 };
  const playOpts = { x: undefined, z: undefined, gain: 1 };
  let meters = null;

  const can = (k) => typeof audio[k] === 'function';
  function makeMeters() {
    if (meters || !audio.ctx) return;
    meters = {};
    for (const b of ['music', 'ambience']) {
      const an = audio.ctx.createAnalyser();
      an.fftSize = 32768;
      audio.bus(b).connect(an);
      meters[b] = { an, buf: new Float32Array(an.fftSize) };
    }
  }

  function play(id, gain, unit, x, z) {
    if (!id || !can('play') || !PATCHES[id]) return null;
    playOpts.gain = gain;
    playOpts.x = x; playOpts.z = z;
    if (x === undefined && unit !== undefined && look && look.pos(unit, p)) { playOpts.x = p.x; playOpts.z = p.z; }
    return audio.play(id, playOpts);
  }

  // How loud a unit's sound is: the player's own, another hero, or the crowd.
  function gainOf(a, b = -1) {
    const me = player();
    if (me >= 0 && (a === me || b === me)) return GAIN.own;
    if (look && (look.isHero(a) || look.isHero(b))) return GAIN.hero;
    return look ? GAIN.crowd : GAIN.hero;
  }

  function applySong() {
    const name = songFor(st);
    st.song = name;
    if (music) music.setState(name);
  }

  function applyBeds(fade) {
    if (!amb) return;
    const m = {};
    const inMatch = st.screen === 'match' || st.screen === 'pause';
    for (const id of Object.keys(BEDS)) m[id] = 0;
    if (inMatch && st.place && BEDS[st.place]) m[st.place] = 1;
    if (inMatch && st.mood === 'night') m.night = NIGHT_BED;
    amb.setMix(m, fade);
  }

  function setFightState(on) {
    if (st.fight === on) return;
    st.fight = on;
    if (music) music.setLayer('fight', on);
  }

  // Hero-on-hero damage with the player's team involved starts (or keeps) a fight.
  function watchFight(e) {
    if (!look || !look.isHero(e.source) || !look.isHero(e.target)) return;
    const ta = look.team(e.source), tb = look.team(e.target);
    if (ta === tb) return;
    const me = player();
    if (me >= 0) { const mt = look.team(me); if (ta !== mt && tb !== mt) return; }
    st.fightUntil = now() + FIGHT_HOLD;
    setFightState(true);
  }

  function rule(e, type) {
    const me = player();
    switch (type) {
      case 'nightFall': api.setMood('night'); if (music) music.sting('nightfall'); return true;
      case 'dayBreak': api.setMood('day'); if (music) music.sting('daybreak'); return true;
      case 'levelUp': if (e.unit === me) play('level-up', 1); return true;
      case 'itemBought': if (e.unit === me) play('coin-buy', 1); return true;
      case 'itemSold': if (e.unit === me) play('ui-sell', 1); return true;
      case 'respawned': if (e.unit === me) play('respawn', 1); return true;
      case 'heroKilled': {
        play('hero-down', gainOf(e.unit), e.unit);
        const hero = e.hero || (look && look.kind(e.unit));
        if (hero && PATCHES['bark-' + hero]) play('bark-' + hero, gainOf(e.unit) * 0.8, e.unit);
        // The app can report a more specific moment immediately after this event.
        if (music && me >= 0 && look) pendingKill = e.team === look.team(me) ? 'fallen' : 'kill';
        return true;
      }
      case 'structureDestroyed': {
        const id = soundFor(e, type);
        // The end shot pans in from anywhere on the map. Keep the final crash in the foreground.
        if (id === 'crown-fall') play(id, 1);
        else { play(id, 1, e.unit); if (music) music.sting('tower'); }
        return true;
      }
      case 'finishing': play(soundFor(e, type), 1); return true;
      case 'guardianKilled': case 'bossKilled': if (music) music.sting('boss-down'); return true;
      case 'telegraph': play('telegraph', 0.8, e.unit, e.x, e.z); return true;
      // Recall (R4 P4E carry-over): a rising chime while the channel runs, a bell note on arrival, a
      // short back note when it breaks. Other heroes' recalls are heard at the crowd level.
      case 'recallStart': play('chime-long', e.unit === me ? 1 : GAIN.crowd, e.unit, e.x, e.z); if (e.unit === me) play('focus', 0.6); return true;
      case 'recalled': play('chime', e.unit === me ? 1 : GAIN.crowd, e.unit, e.x, e.z); return true;
      case 'recallCancel': if (e.unit === me) play('ui-back', 0.8); return true;
      case 'heatBurst': case 'resonance': play(soundFor(e, type), gainOf(e.unit), e.unit); return true;
      default: return false;
    }
  }

  const api = {
    // Bakes the patches and makes the music and ambience players. Safe before any gesture.
    load() {
      if (loaded) return loaded;
      loaded = (async () => {
        if (can('load')) await audio.load(PATCHES);
        if (!music && can('on') && can('bus')) music = createMusic(audio, SONGS);
        if (!amb && can('on') && can('bus')) amb = createAmbience(audio, BEDS);
        // Bus meters for info(), made at unlock so they have heard something when read.
        if (can('on') && can('bus')) { if (audio.ctx) makeMeters(); else audio.on((ev) => { if (ev === 'unlock') makeMeters(); }); }
        if (st.screen) { applySong(); applyBeds(0.1); }
        if (st.fight && music) music.setLayer('fight', true);
      })();
      return loaded;
    },

    // engine/sim events (e, type) and rule events (e.type).
    onSimEvent(e, type) {
      if (!e) return;
      type = type || e.type;
      if (type === 'attack') {
        // Only a hostile tower winding up on us. One centered warning per volley,
        // renewed after a gap longer than the towers' one-second firing interval.
        const me = player();
        if (me >= 0 && e.target === me && look?.isStructure(e.unit) && look.team(e.unit) !== look.team(me)) {
          const t = now();
          if (t - lastThreat > 1.5) play('tower-lock', 1);
          lastThreat = t;
        }
        return;
      }
      if (type === 'damaged') {
        watchFight(e);
        const id = soundFor(e, type, look);
        if (!id) return;
        const gain = gainOf(e.source, e.target);
        const mine = id === 'hit-steel' && e.source >= 0 && e.source === player();
        const g = gain * Math.min(1, 0.55 + e.amount / 120);
        play(mine ? 'hit-strike' : id, gain === GAIN.crowd ? g * 0.68 : g, e.target);
        return;
      }
      if (type === 'killed') {
        if (e.deny && e.source >= 0 && e.source === player()) play('deny', 1);
        return;
      }
      if (type === 'creepBounty') {
        if (!(e.gold > 0) || e.unit < 0 || e.unit !== player()) return;
        // A single area spell can collect a whole wave at once.
        const t = now();
        if (t - lastCoin >= 0.15) { play('coin', 1); lastCoin = t; }
        return;
      }
      if (type === 'castStart') {
        // An ultimate (slot 3) gets the hero's bark.
        if (e.slot === 3 && look) { const k = look.kind(e.unit); if (PATCHES['bark-' + k]) play('bark-' + k, gainOf(e.unit) * 0.8, e.unit); }
        return;
      }
      if (rule(e, type)) return;
      const id = soundFor(e, type, look);
      if (!id) return;
      if (type === 'projectile') { play(id, GAIN.hero, e.owner, e.x, e.z); return; }
      if (type === 'cast') { play(id, gainOf(e.unit), e.unit); return; }
      const unit = e.unit !== undefined ? e.unit : e.target;
      play(id, gainOf(unit), unit, e.x, e.z);
    },

    // Anim events { id, name, data, x, z }: sfx cues and named cues. Footsteps for heroes only.
    onAnimEvent(e) {
      if (!e) return;
      const id = soundFor(e, 'anim');
      if (!id) return;
      if (FOOTSTEPS.has(e.name)) {
        if (!look || !look.isHero(e.id)) return;
        play(id, gainOf(e.id) * GAIN.step, e.id, e.x, e.z);
        return;
      }
      play(id, gainOf(e.id), e.id, e.x, e.z);
    },

    // UI sounds (bus ui, no position): ui-click, ui-hover, ui-back, ui-confirm, ui-error, ...
    ui(id) { play(PATCHES[id] ? id : 'ui-' + id, 1); },

    // Return the requested patch ids. Resolve competing calls together in update().
    moment(kind, mine = true) {
      const priority = PRIORITY.indexOf(kind);
      if (priority < 0 || st.screen === 'pause') return [];
      const gap = kind === 'rival' || kind === 'well-contest' ? 4 : 1;
      if (now() - (lastMoment.get(kind) ?? -Infinity) < gap) return [];
      if (!pendingMoment || priority > pendingMoment.priority) pendingMoment = { kind, mine, priority };
      return MOMENT_PATCHES[kind];
    },

    // dawn, day, dusk or night.
    setMood(name) {
      if (st.mood === name) return;
      st.mood = name;
      if (st.screen) { applySong(); applyBeds(); }
    },

    setPlace(placeId) {
      if (st.place === placeId) return;
      st.place = placeId;
      if (st.screen) { applySong(); applyBeds(); }
    },

    // Forces the fight layer on (until setFight(false)); hero fights also turn it on by themselves.
    setFight(on) {
      st.forced = !!on;
      if (on) setFightState(true);
      else if (now() >= st.fightUntil) setFightState(false);
    },

    // Screen ids of game/ui (title, side, pick, loading, pause, settings, howto, result) plus 'match'.
    // params: { side } for any screen (the player's side, 0 or 1); { won, side } for result.
    setScreen(id, params = {}) {
      const was = st.screen;
      st.screen = id;
      if (params.side === 0 || params.side === 1) st.side = params.side;
      st.result = id === 'result' ? { won: !!params.won, side: params.side ?? st.side } : null;
      if (can('setBus') && (id === 'pause' || was === 'pause')) {
        const paused = id === 'pause', fade = paused ? 0.2 : 0.3;
        audio.setBus('music', GAIN.music * volume('music') * (paused ? GAIN.pauseMusic : 1), fade);
        audio.setBus('sfx', volume('effects') * (paused ? 0.3 : 1), fade);
      }
      if (id !== 'match') pendingMoment = pendingKill = null;
      if (id !== 'match' && id !== 'pause') {
        lastMoment.clear();
        lastCall = lastThreat = lastCoin = st.fightUntil = -Infinity;
        st.forced = false;
        setFightState(false);
      }
      applySong();
      applyBeds();
    },

    // Once per frame. A special call replaces the kill music, even on a team wipe.
    update() {
      const t = now();
      if (pendingMoment && can('play')) {
        const { kind, mine } = pendingMoment;
        const ids = MOMENT_PATCHES[kind];
        const gain = (mine ? 1 : 0.7) / Math.sqrt(ids.length);
        const pitch = !mine && kind.startsWith('streak') ? 0.75 : 1;
        for (const id of ids) audio.play(id, { gain, pitch, vary: false });
        lastMoment.set(kind, t);
        lastCall = t;
      } else if (pendingKill && t - lastCall >= 1.5) {
        music.sting(pendingKill);
        lastCall = t;
      }
      pendingMoment = pendingKill = null;
      if (st.fight && !st.forced && t >= st.fightUntil) setFightState(false);
    },

    stop() {
      st.screen = null;
      pendingMoment = pendingKill = null;
      setFightState(false);
      if (music) music.stop();
      if (amb) { const m = {}; for (const id of Object.keys(BEDS)) m[id] = 0; amb.setMix(m, 0.5); }
    },

    // For checks and __hc.audio(): state, the song the engine plays, and bus levels (RMS over 0.74 s).
    info() {
      let playing = null;
      if (music && music.players) for (const pl of music.players) if (!pl.fading) for (const [n, s] of Object.entries(SONGS.songs)) if (s === pl.song) playing = n;
      let musicRms = 0, bedRms = 0;
      if (audio.ctx && can('bus')) {
        makeMeters();
        const rms = (m) => { m.an.getFloatTimeDomainData(m.buf); let s = 0; for (let i = 0; i < m.buf.length; i++) s += m.buf[i] * m.buf[i]; return Math.sqrt(s / m.buf.length); };
        musicRms = rms(meters.music); bedRms = rms(meters.ambience);
      }
      return {
        screen: st.screen, mood: st.mood, place: st.place, side: st.side, song: st.song, playing,
        fight: st.fight, layers: music ? { ...music.layers } : {}, musicRms, bedRms, beds: amb && amb.mix ? { ...amb.mix } : {},
      };
    },
  };
  return api;
}
