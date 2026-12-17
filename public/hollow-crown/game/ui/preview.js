// G5 preview page (package G5): the menu screens and the match HUD on their own, before GI wires them
// into main.js. It runs the same code GI will run: createFlow for the screens, drawHud with a made-up
// match (fake-match.js), the shop, the scoreboard, banners, the kill feed, touch and pad controls.
// URL (game/ui/preview.html):
//   ?test        no loop; checks drive frames with window.__hc.step(n, dt)
//   ?screen=id   start on a screen (title by default); 'match' starts on the HUD
//   ?hero=id     the match hero (brannoc by default)
//   ?touch=1|0   force the touch HUD on or off (default: phones touch, desktop mouse)
//   ?safe=t,r,b,l  safe-area insets in css px (default: the browser's)
//   ?bg=world    draw over the engine's lane-dusk scene (main.js test mode), for screenshots
// Keys in the match: Escape pauses, B opens the shop, Tab holds the scoreboard, F2 ends the match
// (won), F3 ends it (lost).
import { createUI, computeLayout, readSafeArea, UI_COLORS } from '../../engine/ui/index.js';
import { createInput, createTouchControls, createPadControls } from '../../engine/input/index.js';
import { HEROES } from '../content/heroes.js';
import { setupUi } from './widgets.js';
import { createFlow } from './screens/flow.js';
import { createSettings } from './settings.js';
import { drawHud, factionOf } from './hud.js';
import { hudLayout } from './hud-layout.js';
import { drawShop } from './shop.js';
import { drawScoreboard } from './scoreboard.js';
import { createBanners } from './banners.js';
import { createFeed } from './feed.js';
import { fakeMatch } from './fake-match.js';
import { ALLOWED } from './art.js';

const hex = (n) => '#' + n.toString(16).padStart(6, '0');

export async function startPreview(canvas, opts = {}) {
  const p = new URLSearchParams(opts.search ?? location.search);
  const test = p.has('test');
  const forceTouch = p.has('touch') ? p.get('touch') === '1' : undefined;
  let safeOverride = p.has('safe') ? p.get('safe').split(',').map(Number) : null;
  const hero0 = HEROES[p.get('hero')] ? p.get('hero') : 'brannoc';

  // Drawing host: plain WebGL2 (fast, for checks) or the engine world under the UI (screenshots).
  let gl, ui, input, app = null;
  if (p.get('bg') === 'world') {
    const { boot } = await import('../main.js');
    app = boot(canvas, { test: true });
    delete window.__hc; // main.js test hooks: the preview puts its own in place below
    await app.ready;
    gl = app.renderer.gl; ui = app.ui; input = app.input;
  } else {
    gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, alpha: false });
    ui = createUI(gl);
    input = createInput(canvas);
  }
  const artwork = setupUi(ui, gl);
  await artwork.ready;

  const settings = createSettings().load();
  const pad = createPadControls({ menu: true });
  const banners = createBanners(), feed = createFeed();
  const log = []; // touch and HUD commands, for checks
  const st = { tick: 0, t: 0, unlocked: false, m: null, overlay: null, held: false, hud: null, L: null, last: null, fillText: 0 };

  const dpr = () => (app && app.renderer.size.dpr) || Math.min(3, devicePixelRatio || 1); // the renderer's buffer DPR (size.js canvasDpr), else MAX_DPR
  const safe = () => (safeOverride ? { top: safeOverride[0], right: safeOverride[1], bottom: safeOverride[2], left: safeOverride[3] } : readSafeArea());
  function relayout() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!app) { canvas.width = Math.round(w * dpr()); canvas.height = Math.round(h * dpr()); }
    st.L = app ? computeLayout({ w, h, dpr: dpr(), safe: safe(), scale: app.renderer.size.base }) : computeLayout({ w, h, dpr: dpr(), safe: safe() });
    const touch = forceTouch ?? st.L.name !== 'desktop';
    st.tl = hudLayout(st.L, { touch: true }).tl;
    if (st.tc) st.tc.setLayout(st.tl); else st.tc = createTouchControls(st.tl, { hero: () => [40, 88], mouse: false });
    st.touch = touch;
  }

  function startMatch(params = {}) {
    const hero = params.hero || hero0;
    const team = params.side === 'veilwood' ? 1 : params.side === 'emberhold' ? 0 : HEROES[hero].faction === 'veilwood' ? 1 : 0;
    st.m = fakeMatch({ hero, team, t: 610 });
    st.match = { side: params.side || (team ? 'veilwood' : 'emberhold'), hero, difficulty: params.difficulty || 'normal', size: params.size || 5 };
    st.overlay = null;
    banners.clear(); feed.clear();
    banners.push('first-blood', null, team);
    feed.push({ killer: hero, victim: st.m.enemies[0].hero, killerTeam: team, victimTeam: 1 - team });
    feed.push({ killer: st.m.enemies[1].hero, victim: st.m.allies[0].hero, killerTeam: 1 - team, victimTeam: team });
    feed.push({ killer: 'tower', victim: st.m.enemies[3].hero, killerTeam: team, victimTeam: 1 - team });
  }
  function endMatch(won) {
    const m = st.m, rows = [m.player, ...m.allies, ...m.enemies].map((h, i) => ({
      hero: h.hero, team: h.team, kills: h.kills ?? 5, deaths: h.deaths ?? 2, assists: h.assists ?? 7, lastHits: h.lastHits ?? 64,
      gold: 4000 + i * 300, heroDamage: 9000 - i * 500, buildingDamage: 2000 + i * 120, healing: i * 300, self: i === 0,
    }));
    flow.open('result', { won, ...st.match, time: m.time, mvp: m.player.hero, rows });
  }

  const flow = createFlow({
    settings,
    start: p.get('screen') && p.get('screen') !== 'match' ? p.get('screen') : 'title',
    onAction(a, f) {
      if (a.go === 'match') { startMatch(a.params || f.params); f.go('match'); return true; }
      if (a.surrender) { endMatch(false); return true; }
      if (a.quit) { st.m = null; return false; }
      return false;
    },
  });
  if (p.get('screen') === 'match') { startMatch({}); flow.go('match'); }

  function frame(dt) {
    const L = st.L;
    input.poll();
    for (const ev of input.events) if (ev.type === 'keydown' || ev.type === 'pointerdown') st.unlocked = true;
    const nav = [];
    for (const c of pad.update(input.pads[0] || null, { tick: st.tick })) {
      if (c.type === 'nav') nav.push(c.dir);
      else if (c.type === 'confirm') nav.push('confirm');
      else if (c.type === 'back') nav.push('back');
      else if (c.type === 'pause' && flow.screen === 'match') nav.push('back');
      st.unlocked = true;
    }
    const draw = () => {
      ui.begin({ layout: L, input, nav });
      st.hud = null;
      if (flow.screen === 'match') drawMatch(L, dt);
      else {
        flow.draw(ui, L, dt, { unlocked: st.unlocked, time: st.m ? st.m.time : 0, reducedMotion: settings.get('reducedMotion') });
      }
      return ui.end();
    };
    if (app) {
      const orig = app.renderer.drawUI;
      app.renderer.drawUI = () => orig.call(app.renderer, () => { st.last = draw(); });
      app.render(1, dt);
      app.renderer.drawUI = orig;
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const bg = flow.screen === 'match' || st.m ? [0x21, 0x37, 0x2c] : [0x0b, 0x0e, 0x24];
      gl.clearColor(bg[0] / 255, bg[1] / 255, bg[2] / 255, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      st.last = draw();
    }
    input.consume();
    st.tick++; st.t += dt;
  }

  function drawMatch(L, dt) {
    const m = st.m;
    m.touch = st.touch;
    let keyShop = false, keyPause = false, endWon = null;
    for (const ev of input.events) {
      if (ev.type === 'keydown' && ev.code === 'KeyB') keyShop = true;
      if (ev.type === 'keydown' && ev.code === 'Tab') st.held = true;
      if (ev.type === 'keyup' && ev.code === 'Tab') st.held = false;
      if (ev.type === 'keydown' && ev.code === 'F2') endWon = true;
      if (ev.type === 'keydown' && ev.code === 'F3') endWon = false;
    }
    // touch controls (only when the touch HUD shows)
    if (st.touch) {
      for (const c of st.tc.update(input, { tick: st.tick })) {
        log.push(c);
        if (c.type === 'shop') keyShop = true;
        if (c.type === 'pause') keyPause = true;
      }
    }
    const overlayOpen = st.overlay === 'shop';
    const io = { input: overlayOpen ? null : input, touch: st.tc };
    st.hud = drawHud(ui, L, m, io);
    for (const k of ['look', 'level', 'item', 'ability']) if (st.hud[k] != null) log.push({ type: 'hud:' + k, value: st.hud[k], tick: st.tick });
    if (st.hud.autoLevel) log.push({ type: 'hud:autoLevel', tick: st.tick });
    if (!overlayOpen) { feed.draw(ui, L, dt, st.touch); banners.draw(ui, L, dt, st.touch); }
    if (st.held || st.overlay === 'scoreboard') drawScoreboard(ui, L, m);
    if (st.overlay === 'shop') {
      const a = drawShop(ui, L, { ...m, shop: { ...m.shop, open: true } });
      if (a) log.push({ type: 'shop', ...a, tick: st.tick });
      if (a && a.close) st.overlay = null;
      if (a && a.buy) m.player.gold -= 0;
    } else if (ui.back) keyPause = true;
    if (keyShop) st.overlay = st.overlay === 'shop' ? null : 'shop';
    if (endWon !== null) { endMatch(endWon); return; }
    if (keyPause) flow.open('pause', { time: m.time });
  }

  relayout();
  addEventListener('resize', relayout);
  // Count any 2D canvas text (the game draws text only with its pixel fonts).
  const ft = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (...a) { st.fillText++; return ft.apply(this, a); };
  frame(0);

  const css = (r) => (r ? st.L.cssRect(r) : null);
  const hc = {
    ready: Promise.resolve(true),
    state: () => ({ screen: flow.screen, params: flow.params, stack: flow.stack, focus: ui.focus, hot: ui.hot, overlay: st.overlay, touch: st.touch, unlocked: st.unlocked, layout: st.L.name, settings: settings.all(), match: st.match || null }),
    step(n = 1, dt = 1 / 30) { for (let i = 0; i < n; i++) frame(dt); return hc.state(); },
    ui: () => ui.widgets.map((w) => ({ ...w, css: css(w) })),
    layout: () => { const L = st.L; return { name: L.name, k: L.k, w: L.w, h: L.h, dpr: L.dpr, uiW: L.uiW, uiH: L.uiH, safe: { ...L.safe }, cssSafe: { ...L.cssSafe }, cssPerUi: L.cssPerUi }; },
    hud: () => (st.hud ? { touch: st.hud.touch, ui: st.hud.rects, css: Object.fromEntries(Object.entries(st.hud.rects).map(([k, r]) => [k, css(r)])), tl: st.hud.tl } : null),
    touch: () => ({ layout: st.tl, aiming: st.tc.aiming, stick: st.tc.stick }),
    commands: (since = 0) => log.filter((c) => c.tick >= since),
    clearCommands() { log.length = 0; },
    go(id, params) { if (id === 'match') { startMatch(params || {}); flow.go('match'); } else if (id === 'result') { if (!st.m) startMatch({}); endMatch(!!(params && params.won)); } else flow.go(id, params); return hc.state(); },
    match(patch) { if (!st.m) startMatch({}); if (patch) Object.assign(st.m, patch); return st.m; },
    overlay(name) { st.overlay = name || null; return st.overlay; },
    banner(kind, words, team) { banners.push(kind, words, team); },
    feed(e) { feed.push(e); },
    setSafe(t, r, b, l) { safeOverride = t == null ? null : [t, r, b, l]; relayout(); return hc.layout(); },
    setTouch(on) { st.touch = on; },
    faction: () => (st.m ? factionOf(st.m) : null),
    flowLog: () => flow.log.slice(),
    fillText: () => st.fillText,
    // Colors on the canvas that are not palette or UI colors (needs the plain host).
    colors() {
      if (app) return { ok: false, reason: 'world background' };
      const w = canvas.width, h = canvas.height, px = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const allowed = new Set([...ALLOWED, ...Object.values(UI_COLORS).map((c) => String(c).toLowerCase())]);
      // Only pixels inside an actual icon may use an illustrated atlas colour.
      // Text, borders and background pixels still require the original UI palette.
      const atlasColors = new Set(), regions = new Uint8Array(w * h);
      for (let i = 0; i < artwork.w * 512 * 4; i += 4) {
        const d = artwork.data;
        if (d[i + 3]) atlasColors.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
      }
      const k = ui.layout.k;
      for (const box of ui.widgets) if (box.kind === 'icon') {
        for (let y = box.y * k; y < (box.y + box.h) * k; y++) {
          const start = (h - 1 - y) * w + box.x * k;
          regions.fill(1, start, start + box.w * k);
        }
      }
      const seen = new Map();
      for (let i = 0; i < px.length; i += 4) {
        const rgb = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2];
        if (regions[i / 4] && atlasColors.has(rgb)) continue;
        const c = hex(rgb);
        seen.set(c, (seen.get(c) || 0) + 1);
      }
      const off = [...seen].filter(([c]) => !allowed.has(c)).sort((a, b) => b[1] - a[1]);
      return { distinct: seen.size, off: off.slice(0, 12), offPixels: off.reduce((a, b) => a + b[1], 0), pixels: w * h };
    },
    settings: () => settings.all(),
  };
  window.__hc = hc;
  if (!test) {
    let last = performance.now();
    const loop = (now) => { frame(Math.min(0.1, (now - last) / 1000)); last = now; requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  return hc;
}
