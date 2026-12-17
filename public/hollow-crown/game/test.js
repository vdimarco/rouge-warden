// ?test hooks and window.__hc (ARCHITECTURE 6, packages EI and GI). With ?test the loop does not run on
// its own: checks drive it with __hc.step (software WebGL is slow). Music never starts on its own.
// __hc.start(o) skips the menus and starts a match: o { side, hero, difficulty, size, seed, bot }
// (bot: the player's hero is played by a bot too). state() then reads the match.
import { SCENE_NAMES, LATER_SCENES } from './view/index.js';
import { CONFIG } from '../engine/core/index.js';
import { spawnUnit, kill as simKill } from '../engine/sim/index.js';
import { lastLabels, lastNumbers } from '../engine/render/worldui.js';

const PASSES = ['albedo', 'normal', 'id', 'material', 'depth', 'lit', 'glow', 'edges', 'water', 'final'];

export function installTestHooks(app) {
  const { renderer, world, camera, debug, audio, events } = app;
  const read = (data) => ({ w: renderer.size.low[0], h: renderer.size.low[1], data: Array.from(data) });
  // A rect of the low-res target (texels, GL y up) -> css px on the canvas.
  const lowCss = (r) => {
    const sz = renderer.size, k = sz.device[0] / Math.max(1, sz.css[0]);
    const top = sz.low[1] - (r.y + r.h);
    return { x: (r.x - 1) * sz.scale / k, y: ((top - 1 - sz.view[1]) * sz.scale + sz.device[1]) / k, w: r.w * sz.scale / k, h: r.h * sz.scale / k };
  };

  const hc = {
    ready: app.ready || Promise.resolve(true),
    state() {
      const m = app.match;
      const vw = app.view.world || world, f = vw.f, units = [];
      if (vw.each) vw.each((i) => units.push({ id: m && app.mirror ? app.mirror.f.simId[i] : i, kind: f.kind[i], lastHit: !!f.lastHit?.[i], model: f.model ? f.model[i] : null, team: f.team[i], x: f.x[i], z: f.z[i], hp: f.hp[i], yaw: f.yaw[i], target: f.tgt ? f.tgt[i] : -1, attack: f.atkEvery ? f.atkEvery[i] : 0 }));
      const md = app.st.mood || {};
      const base = { screen: app.screen, scene: app.st.scene, tick: app.st.tick, mood: md.name || null, place: app.st.place, units };
      if (!m) {
        return {
          ...base, time: app.st.simTime, cycle: app.st.moodFrozen ? app.st.moodBase : app.st.moodBase + app.st.simTime,
          teams: [0, 1], heroes: units.filter((u) => u.kind === 'hero').map((u) => ({ ...u, mana: 0, level: 1, gold: 0, items: [], alive: true })),
          structures: [], score: [0, 0], winner: null, match: null,
        };
      }
      const rs = m.rules.state(), ww = m.ctx.world, wf = ww.f, wi = (id) => ww.idx(id);
      return {
        ...base, time: m.time(), cycle: rs.cycle.pos, cycleInfo: rs.cycle, teams: [0, 1],
        player: { ...m.player }, picks: m.picks, difficulty: m.difficulty, size: m.size,
        heroes: rs.heroes.filter(Boolean).map((h) => ({ id: h.id, hero: h.hero, team: h.team, level: h.level, gold: Math.floor(h.gold), alive: h.alive, x: wf.x[wi(h.id)], z: wf.z[wi(h.id)], hp: wf.hp[wi(h.id)], mana: wf.mana[wi(h.id)], items: h.items.filter(Boolean).map((x) => x.id), kills: h.kills, deaths: h.deaths, assists: h.assists, self: h.id === m.player.id })),
        structures: rs.structures.map((s) => ({ type: s.type, team: s.team, alive: s.alive, x: s.x, z: s.z })),
        score: rs.score.slice(), winner: m.winner() >= 0 ? m.winner() : null, result: app.st.result ? { ...app.st.result, rows: app.st.result.rows.length } : null,
        match: { ticks: m.ticks, thinkMs: m.thinkMs, simMs: m.simMs },
      };
    },
    // Advance the sim n ticks, then draw one frame (alpha 1, frame time n ticks).
    step(n = 1) {
      app.frameInput(n * CONFIG.dt);
      app.step(n);
      return app.render(1, n * CONFIG.dt);
    },
    render() { return app.render(1, 0); },
    setSeed: (n) => app.setSeed(n),
    setTime: (s) => app.setTime(s),
    setMood: (name) => app.setMood(name),
    setQuality(name) { app.setQuality(name); return renderer.quality; },
    setZoom(i) { camera.setZoom(i); return camera.zoom; },
    // The player's hero mark (ring and self bar) on or off, for before/after reads. -> on
    mark(on = true) { app.st.markOff = !on; return !app.st.markOff; },
    // Hero readability marks (playtest): name labels and the team cue rings on or off, for before/after reads.
    heroMarks(o = {}) { if ('labels' in o) app.st.labelsOff = !o.labels; if ('cue' in o) app.st.cueOff = !o.cue; return { labels: !app.st.labelsOff, cue: !app.st.cueOff }; },
    // Hero name labels of the last frame: [{ text (full name), shown (letters drawn), self, alpha, color,
    // leader (a line down to its bar), css: { x, y, w, h }, anchor: [x, y] css (the top of its bar) }].
    labels() {
      return lastLabels().map((r) => {
        const a = lowCss({ x: r.ax, y: r.ay, w: 0, h: 0 });
        return { text: r.text, shown: r.text.slice(0, r.n), self: r.self, alpha: r.alpha, color: r.color, leader: r.leader, css: lowCss(r), anchor: [a.x, a.y] };
      });
    },
    // Hit numbers of the last frame (worldui.js): [{ x, y, w, h }] css px, with their ink shadow.
    numbers: () => lastNumbers().map((r) => lowCss(r)),
    // Start a match straight away (no menus). -> { side, hero, picks, player }
    async start(o = {}) {
      await hc.ready;
      const m = app.startMatch(o);
      app.render(1, 0);
      return { side: o.side || null, hero: m.player.heroId, team: m.player.team, picks: m.picks, player: { ...m.player } };
    },
    // Back to the title (ends a match).
    async quit() { app.setScreen('title'); app.render(1, 0); return app.screen; },
    flow: () => ({ screen: app.flow.screen, stack: app.flow.stack, params: app.flow.params }),
    scene(name) { app.setScreen('scene', name); app.render(1, 0); return { name, units: world.count, stats: app.stats() }; },
    scenes: () => ({ built: SCENE_NAMES.slice(), later: LATER_SCENES.slice() }),
    title() { app.setScreen('title'); return app.render(1, 0); },
    command: (order) => app.command(order),
    commands: () => app.commands.since(0),
    // In a match, spawn and kill go through the sim, so rules, bounties and the mirror see them.
    spawn(kind, team, x, z, o) {
      const m = app.match;
      if (m) return spawnUnit(m.ctx, kind, team, x, z);
      return world.spawn(kind, team, x, z, o || {});
    },
    kill(id) {
      const m = app.match;
      if (m) {
        const w = m.ctx.world;
        if (!w.alive(id)) return false;
        simKill(m.ctx, w.idx(id), -1);
      } else world.kill(id);
      events.push({ tick: app.st.tick, type: 'kill', id });
      return true;
    },
    // Gold and levels for the player's hero (checks of shop and level-up input).
    give(gold) {
      const m = app.match;
      if (!m) return { ok: false, reason: 'no match' };
      const rec = m.rules.heroes.find((r) => r.id === m.player.id);
      rec.gold += gold;
      return { ok: true, gold: Math.floor(m.rules.heroInfo(m.player.id).gold) };
    },
    level(n) {
      const m = app.match;
      if (!m) return { ok: false, reason: 'no match' };
      // G3 exports no xp hook (request in HISTORY); the hero is played on by bots to gain levels.
      if (!m.rules.giveXp) return { ok: false, reason: 'rules export no xp hook (G3 request)', level: m.rules.heroInfo(m.player.id).level };
      m.rules.giveXp(m.player.id, n);
      return { ok: true, level: m.rules.heroInfo(m.player.id).level };
    },
    camera(x, z) { camera.setFollowing(false); camera.set(x, z); return camera.info(); },
    cameraInfo() {
      const c = renderer.camera;
      return { snapped: c.snapped.slice(), frac: c.frac.slice(), texelWorld: c.texelWorld, lowRes: renderer.size.low.slice(), scale: renderer.size.scale, detail: renderer.size.detail, base: renderer.size.base, target: [camera.x, camera.z], zoom: camera.zoom };
    },
    // World point -> low-res buffer pixel [x, y], y from the top (readLowRes rows are bottom-up).
    project(x, y, z) {
      const s = camera.pixel.worldToScreen(x, y, z), m = (renderer.size.low[0] - renderer.size.view[0]) / 2;
      return [s[0] + m, s[1] + m];
    },
    readLowRes: () => read(renderer.readLowRes()),
    readPass(name) {
      if (!PASSES.includes(name)) throw new Error(`readPass: unknown pass ${name} (${PASSES.join(', ')})`);
      return read(renderer.readPass(name));
    },
    passes: () => PASSES.slice(),
    // Lights in the last frame: [{ x, y, z, radius, steps, torch, at: [px, py] }] (at: low-res pixel of
    // its ground point, y from the top).
    lights() {
      return app.view.lights.map((l) => ({ x: l.x, y: l.y, z: l.z, radius: l.radius, steps: l.steps, torch: !!l.torch, at: hc.project(l.x, app.map && !String(app.st.worldShown).startsWith('scene:') ? app.map.heightAt(l.x, l.z) : 0, l.z) }));
    },
    stats: () => app.stats(),
    // Mobile package checks. goto: open a menu screen with params (pause and result over a match).
    goto(name, params) { app.flow.open(name, params || {}); app.render(1, 0); app.render(1, 0); return app.flow.screen; },
    // A world point (ground height added) -> css px on the canvas.
    toCss(x, z, up = 0) {
      const y = (app.map ? app.map.heightAt(x, z) : 0) + up;
      const p = hc.project(x, y, z), sz = renderer.size, k = sz.device[0] / Math.max(1, sz.css[0]);
      const dx = (p[0] - 1) * sz.scale, dy = (p[1] - 1 - sz.view[1]) * sz.scale + sz.device[1];
      return [dx / k, dy / k];
    },
    // The player's hero on screen: feet and head (2 tiles up) in css px, or null.
    heroScreen() {
      const m = app.match;
      if (!m) return null;
      const f = m.ctx.world.f, i = m.player.id & 4095;
      return { feet: hc.toCss(f.x[i], f.z[i]), head: hc.toCss(f.x[i], f.z[i], 2), x: f.x[i], z: f.z[i] };
    },
    // HUD blocks that stay on screen in a match (no feed, banner, hint or cancel) and the touch controls,
    // in css px; clear: the world part the touch HUD leaves free.
    hudRects() {
      const out = app.st.hudOut, L = app.st.layout;
      if (!out || !out.rects || !L) return null;
      const list = [];
      for (const k of Object.keys(out.rects)) {
        if (k === 'feed' || k === 'banner' || k === 'cancel') continue;
        const r = out.rects[k];
        if (r && r.w && r.h) list.push({ k, ...L.cssRect(r) });
      }
      const tl = out.tl;
      if (tl) for (const c of [tl.attack, ...tl.abilities, ...(!tl.itemsFolded || tl.itemsOpen ? tl.items : []), ...tl.buttons, ...(tl.bag ? [tl.bag] : [])]) list.push({ k: 'touch:' + c.id, x: c.x, y: c.y, w: c.w, h: c.h });
      return { rects: list, touch: !!out.touch };
    },
    pulse: () => (app.st.pulse ? { ...app.st.pulse } : null),
    hint: () => (app.st.hint ? { ...app.st.hint } : null),
    debug: (flags) => debug.set(flags || {}),
    // App events and the world log (attack starts and hits), by tick.
    events(since = 0) {
      const out = events.since(since);
      const vw = app.mirror || world;
      if (vw.log) for (const e of vw.log(since)) out.push(e);
      return out.sort((a, b) => a.tick - b.tick);
    },
    // Animation of world unit id: { unit, clip, time, rate, mode, scale, springs, chains, events } or null.
    anim: (id) => app.view.animOf(id),
    // Animation events since a tick: [{ tick, id, name, clip, t }].
    animEvents: (since = 0) => app.view.animEvents(since),
    audio: () => audio.info(),
    limits: () => debug.limits(),
    ui: () => app.ui.widgets.map((w) => ({ ...w, css: app.st.layout.cssRect(w) })),
    layout: () => { const L = app.st.layout; return { name: L.name, k: L.k, w: L.w, h: L.h, dpr: L.dpr, uiW: L.uiW, uiH: L.uiH, safe: { ...L.safe }, cssPerUi: L.cssPerUi }; },
    // Scene report for checks: what the frame holds.
    report() {
      const s = app.stats(), v = app.view;
      return { scene: app.st.scene, units: v.stats.units, rigs: v.stats.rigs, lights: v.lights.length, particles: v.particles.count, numbers: v.numbers, statics: v.stats.statics, draws: s.draws, tris: s.tris, quality: renderer.quality, fog: !!app.fog, shadows: renderer.debug.shadows, groups: s.groups || null };
    },
  };
  window.__hc = hc;
  return hc;
}
