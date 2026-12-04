// Play-test mode, only when the address has ?playtest. It records what happens in the run (rooms, hits,
// deaths, moves used, weapons carried), plus notes, marks and words the player chooses to add, and sends
// them to the arcade's analytics as `neon_playtest` events. No pictures and no audio are sent.
// Without ?playtest this file does nothing. It reads the game only through window.__pv.
(() => {
  if (!new URLSearchParams(location.search).has('playtest')) return;
  const TOKEN = 'phc_v36Y6bWGWmKqp2iTsmN5APUMgnGvZwLJdesVWvipauaC';
  const RELAY = '/neon-revenant/run-log', DIRECT = 'https://us.i.posthog.com/i/v0/e/';
  const FLUSH_MS = 15000, WATCH_MS = 100, SAMPLE_MS = 1000;
  const session = crypto.randomUUID();
  const code = 'pt-' + session.slice(0, 6);
  const t0 = performance.now();
  const now = () => Math.round((performance.now() - t0) / 100) / 10;
  const safe = (fn, fallback) => { try { return fn(); } catch { return fallback; } };

  let buf, seq = 0, last = null, frames = 0, sent = 0, failed = 0;
  const fresh = () => ({ events: [], notes: [], speech: [], keys: {}, holds: [], samples: [] });
  // The lowest health and shield in each room this run (key biome:room), and when the player first acted.
  const lows = {};
  let firstInput = null;
  const acted = () => { if (firstInput === null) firstInput = Math.round(performance.now()); };
  buf = fresh();
  const event = (kind, data) => { if (buf.events.length < 120) buf.events.push({ t: now(), kind, ...(data || {}) }); };

  function look() {
    const pv = window.__pv;
    const run = pv.run(), p = pv.player();
    return { run, p, room: safe(() => pv.room(), null), enemies: safe(() => pv.enemies(), []), boss: safe(() => pv.boss(), null) };
  }
  const where = (g) => ({
    biome: g.run.biome, room: g.run.roomIndex, template: g.room ? g.room.template : null,
    x: Math.round(g.p.x), y: Math.round(g.p.y), hp: Math.round(g.p.hp), shield: Math.round(g.p.shield || 0),
  });
  const nearby = (g) => g.enemies.filter((e) => !e.dead && Math.hypot(e.x - g.p.x, e.y - g.p.y) < 160).slice(0, 4)
    .map((e) => `${e.type}:${e.stateName} ${Math.round(e.x - g.p.x)},${Math.round(e.y - g.p.y)}`);
  function moves() {
    const pv = window.__pv, p = pv.player();
    const a = safe(() => pv.arsenal(), {});
    return {
      jumps: p.jumps, rolls: p.rolls, attacks: p.attacks, shots: p.shots, slams: safe(() => pv.sys.player.slams, 0),
      chargedMelee: a.chargedMelee, chargedShots: a.chargedShots, blocks: a.blocks,
    };
  }
  const carried = () => safe(() => ({ ...window.__pv.sys.loadout.slots }), null);

  function watch() {
    if (!window.__pv) return;
    const g = safe(look, null);
    if (!g) return;
    const was = last;
    last = g;
    const lk = g.run.biome + ':' + g.run.roomIndex, lo = lows[lk] || (lows[lk] = { hp: g.p.hp, shield: g.p.shield || 0 });
    if (g.p.hp < lo.hp) lo.hp = g.p.hp;
    if ((g.p.shield || 0) < lo.shield) lo.shield = g.p.shield || 0;
    if (!was) { event('begin', where(g)); return; }
    if (g.run.biome !== was.run.biome || g.run.roomIndex !== was.run.roomIndex || g.run.seed !== was.run.seed) { event('room', { ...where(g), carried: carried(), moves: safe(moves, null) }); return; }
    if (g.run.screen !== was.run.screen) event('screen', { screen: g.run.screen || 'play' });
    const lost = (was.p.hp + (was.p.shield || 0)) - (g.p.hp + (g.p.shield || 0));
    if (lost >= 1) event('hurt', { amount: Math.round(lost), near: nearby(was), boss: g.boss && g.boss.alive ? g.boss.attack : undefined, ...where(g) });
    if (g.p.dead && !was.p.dead) { event('death', { near: nearby(was), carried: carried(), moves: safe(moves, null), ...where(g) }); flush(); }
    if (g.run.kills > was.run.kills) event('kill', { total: g.run.kills });
    if (g.boss && was.boss) {
      if (g.boss.phase !== was.boss.phase) event('boss-phase', { boss: g.boss.boss, phase: g.boss.phase });
      if (g.boss.defeated && !was.boss.defeated) event('boss-defeated', { boss: g.boss.boss });
    }
  }

  function sample() {
    if (!last || document.hidden) { frames = 0; return; }
    buf.samples.push([now(), last.run.roomIndex, Math.round(last.p.x), Math.round(last.p.y), Math.round(last.p.hp), last.p.stateName, frames]);
    frames = 0;
  }
  (function count() { frames++; requestAnimationFrame(count); })();

  // Keys and mouse buttons: how often each is pressed, and which are held long enough to charge.
  const open = {};
  function press(name, down) {
    if (down) { acted(); if (open[name] !== undefined) return; open[name] = now(); buf.keys[name] = (buf.keys[name] || 0) + 1; return; }
    if (open[name] === undefined) return;
    const held = now() - open[name];
    if (held >= 0.6 && !/^(Key[ADWS]|Arrow)/.test(name) && buf.holds.length < 40) buf.holds.push([name, open[name], Math.round(held * 10) / 10]);
    delete open[name];
  }
  const typing = (e) => e.target && e.target.id === 'npt-note';
  addEventListener('keydown', (e) => { if (!typing(e)) press(e.code, true); }, true);
  addEventListener('keyup', (e) => { if (!typing(e)) press(e.code, false); }, true);
  addEventListener('mousedown', (e) => { if (e.target.id === 'game') press('Mouse' + e.button, true); }, true);
  addEventListener('mouseup', (e) => press('Mouse' + e.button, false), true);
  addEventListener('pointerdown', (e) => { if (!e.target.closest?.('#npt')) acted(); if (e.pointerType === 'touch' && !e.target.closest?.('#npt')) buf.keys.Touch = (buf.keys.Touch || 0) + 1; }, true);

  function flush() {
    if (!last) return;
    if (!buf.events.length && !buf.notes.length && !buf.speech.length && !Object.keys(buf.keys).length) { buf = fresh(); return; }
    const out = buf;
    buf = fresh();
    const body = JSON.stringify({
      api_key: TOKEN, event: 'neon_playtest', distinct_id: session, timestamp: new Date().toISOString(),
      properties: {
        app: 'cottage_arcade', environment: location.hostname === 'arcade.uptick.systems' ? 'production' : 'preview',
        game_id: 'neon-revenant', session_id: session, code, seq: seq++, t: now(), view: `${innerWidth}x${innerHeight}`,
        touch: matchMedia('(pointer: coarse)').matches, where: where(last), carried: carried(), moves: safe(moves, null),
        first_input_ms: firstInput, lows: Object.fromEntries(Object.entries(lows).map(([k, v]) => [k, [Math.round(v.hp), Math.round(v.shield)]]).slice(-24)),
        data: JSON.stringify(out).slice(0, 48000), $process_person_profile: false,
      },
    });
    // Send through the arcade's own address first, which browser blockers leave alone, and go straight to
    // analytics only if that fails (a local server has no such route).
    const post = (url) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body, keepalive: body.length < 60000 })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); });
    try {
      post(RELAY).catch(() => post(DIRECT))
        .then(() => { sent++; show(); }, () => { failed++; show(); });
    } catch { failed++; show(); }
  }

  // ---------------------------------------------------------------- the small recorder pill
  const css = document.createElement('style');
  css.textContent = `#npt{position:fixed;z-index:30;left:calc(env(safe-area-inset-left,0px) + 8px);top:calc(env(safe-area-inset-top,0px) + 40px);display:flex;flex-direction:column;align-items:flex-start;gap:4px;font:600 11px ui-monospace,Menlo,monospace;color:#e8ecf6}
@media (orientation:portrait){#npt{top:calc(env(safe-area-inset-top,0px) + 56.25vw + 12px)}}
@media (pointer:coarse){#npt{left:calc(env(safe-area-inset-left,0px) + 84px)}}
#npt .row{display:flex;gap:4px;align-items:center}
#npt button{font:inherit;color:inherit;background:rgba(8,12,22,.72);border:1px solid rgba(53,214,232,.45);border-radius:999px;padding:6px 10px;min-height:30px;cursor:pointer;touch-action:manipulation}
#npt button[aria-pressed=true]{background:#ff4d5a;border-color:#ff4d5a;color:#fff}
#npt-rec::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#ff4d5a;margin-right:6px}
#npt input{font:16px system-ui,sans-serif;width:min(260px,70vw);color:#e8ecf6;background:#05070d;border:1px solid rgba(53,214,232,.45);border-radius:8px;padding:5px 8px}
#npt p{margin:0;max-width:min(300px,80vw);background:rgba(8,12,22,.8);border-radius:8px;padding:5px 8px;font-weight:400}
#npt [hidden]{display:none}`;
  const box = document.createElement('div');
  box.id = 'npt';
  box.setAttribute('data-pt', '');
  box.setAttribute('data-switch', '');
  box.innerHTML = `<div class="row"><button type="button" id="npt-rec" aria-expanded="false">PLAYTEST</button><button type="button" id="npt-mark">MARK</button><button type="button" id="npt-talk" aria-pressed="false" hidden>TALK</button></div>
<div id="npt-sheet" hidden><p id="npt-info"></p><input id="npt-note" type="text" maxlength="280" placeholder="Type a note, press Enter" aria-label="Play-test note" autocomplete="off"></div><p id="npt-cap" hidden></p>`;
  // The game switcher treats data-switch elements as its own buttons; this box only borrows the exemption from game input.
  box.removeAttribute('data-switch');
  const $ = (id) => box.querySelector('#' + id);
  let capTimer = 0;
  function caption(text) { const c = $('npt-cap'); c.textContent = text; c.hidden = !text; clearTimeout(capTimer); capTimer = setTimeout(() => { c.hidden = true; }, 2500); }
  function show() {
    // The pill itself shows how many batches got through, so nobody has to open the sheet to check.
    $('npt-rec').textContent = `PLAYTEST ${sent}${failed ? ' · ' + failed + ' failed' : ''}`;
    $('npt-info').textContent = `Sends your run, notes and spoken words to the arcade's analytics. No pictures or audio. Code ${code}. Saved ${sent}${failed ? ', failed ' + failed : ''}.`; }
  box.addEventListener('mousedown', (e) => { if (e.target.id !== 'npt-note') e.preventDefault(); });
  for (const type of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'click']) box.addEventListener(type, (e) => e.stopPropagation());
  for (const type of ['keydown', 'keyup']) box.addEventListener(type, (e) => e.stopPropagation());

  function wireTalk() {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) return;
    const button = $('npt-talk');
    button.hidden = false;
    let want = false, rec = null;
    const set = (v) => { want = v; button.setAttribute('aria-pressed', String(v)); };
    function start() {
      rec = new Rec();
      rec.continuous = true; rec.interimResults = false; rec.lang = 'en-US';
      rec.onresult = (e) => {
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const text = e.results[i][0].transcript.trim();
          if (!text || !e.results[i].isFinal) continue;
          buf.speech.push([now(), text.slice(0, 400), last ? where(last) : null]);
          caption(text);
        }
      };
      rec.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') { set(false); caption('Voice stopped: ' + e.error); } };
      rec.onend = () => { if (want && !document.hidden) setTimeout(() => { if (want) safe(start, null); }, 300); };
      rec.start();
    }
    button.addEventListener('click', () => {
      if (want) { set(false); safe(() => rec.stop(), null); flush(); return; }
      set(true);
      try { start(); } catch { set(false); caption('Voice is not available here.'); }
    });
  }

  function mount() {
    document.head.appendChild(css);
    document.body.appendChild(box);
    show();
    $('npt-rec').addEventListener('click', () => { const s = $('npt-sheet'); s.hidden = !s.hidden; $('npt-rec').setAttribute('aria-expanded', String(!s.hidden)); });
    $('npt-mark').addEventListener('click', () => { if (!last) return; event('mark', where(last)); caption('Moment marked.'); flush(); });
    $('npt-note').addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.target.blur(); $('npt-sheet').hidden = true; return; }
      if (e.key !== 'Enter' || !e.target.value.trim()) return;
      buf.notes.push([now(), e.target.value.trim(), last ? where(last) : null]);
      e.target.value = ''; e.target.blur(); $('npt-sheet').hidden = true;
      caption('Note saved.'); flush();
    });
    wireTalk();
    setInterval(watch, WATCH_MS);
    setInterval(sample, SAMPLE_MS);
    setInterval(flush, FLUSH_MS);
    addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  }
  if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);
})();
