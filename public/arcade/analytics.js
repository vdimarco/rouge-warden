// Capture-only PostHog integration. No replay, autocapture, text or identify calls.
(() => {
  const token = 'phc_v36Y6bWGWmKqp2iTsmN5APUMgnGvZwLJdesVWvipauaC';
  const game = document.currentScript?.dataset.game;
  const enabled = !navigator.webdriver && (location.hostname === 'arcade.uptick.systems' ||
    game === 'tidebreak' && location.hostname === 'warden-alpha-wheat.vercel.app');
  const uuid = () => crypto.randomUUID();
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const save = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  let visitor = read('arcade-anonymous-id');
  if (!/^[\da-f-]{36}$/i.test(visitor || '')) { visitor = uuid(); save('arcade-anonymous-id', visitor); }
  const session = uuid();
  let likes;
  try { likes = JSON.parse(read('arcade-likes') || '[]'); } catch { likes = []; }
  likes = new Set(Array.isArray(likes) ? likes.filter(id => typeof id === 'string') : []);
  // when each like was sent, so the list can add it to a shared count that does not include it yet
  let likeTimes;
  try { likeTimes = JSON.parse(read('arcade-like-times') || '{}'); } catch { likeTimes = {}; }
  if (!likeTimes || typeof likeTimes !== 'object' || Array.isArray(likeTimes)) likeTimes = {};
  function capture(event, id, extra = {}) {
    if (!enabled) return;
    const body = JSON.stringify({ api_key: token, event, distinct_id: visitor,
      timestamp: new Date().toISOString(), properties: {
        ...extra, app: 'cottage_arcade', environment: 'production', game_id: id,
        session_id: session, $insert_id: uuid(), $process_person_profile: false,
      } });
    // text/plain avoids a preflight and keepalive finishes small events on navigation.
    try { fetch('https://us.i.posthog.com/i/v0/e/', { method: 'POST',
      headers: { 'Content-Type': 'text/plain' }, body, keepalive: true,
    }).catch(() => {}); } catch {}
  }
  window.ArcadeAnalytics = {
    // The game sends structured anonymous events through the same visitor and visit IDs.
    // Other cabinets cannot enable capture on the Shore deployment.
    captureShore(event, extra = {}) {
      if (game !== 'tidebreak' || !/^shore_[a-z_]+$/.test(event)) return;
      capture(event, 'tidebreak', extra);
    },
    liked: id => likes.has(id),
    likedAt: id => Number.isFinite(likeTimes[id]) ? likeTimes[id] : null,
    like(id) {
      if (!enabled || likes.has(id) || !window.GameSwitch?.GAMES.some(g => g.id === id)) return false;
      likes.add(id); save('arcade-likes', JSON.stringify([...likes]));
      likeTimes[id] = Date.now(); save('arcade-like-times', JSON.stringify(likeTimes));
      capture('arcade_game_like', id); return true;
    }, enabled,
  };
  if (!game) return;
  // Which kind of device, so phone and desktop plays can be told apart (no other device detail is sent).
  const pointer = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine';
  capture('arcade_game_view', game, { pointer, screen: `${globalThis.innerWidth || 0}x${globalThis.innerHeight || 0}` });
  let played = false, lastInput = -Infinity, lastTick = performance.now(), pending = 0;
  const eligible = () => document.visibilityState === 'visible' && document.hasFocus() && !window.GameSwitch?.isOpen;
  function tick() {
    const now = performance.now();
    if (played && eligible()) pending += Math.max(0, Math.min(now, lastInput + 30000) - lastTick) / 1000;
    lastTick = now;
  }
  function flush() {
    if (pending < 0.1) return;
    capture('arcade_active_time', game, { active_seconds: Math.round(pending * 1000) / 1000 });
    pending = 0;
  }
  function interact(e) {
    if (!e.isTrusted || !eligible() || e.target?.closest?.('[data-switch],.gsw,button[data-arcade-like],input,textarea,select,a')) return;
    if (e.type === 'keydown' && (e.repeat || e.ctrlKey || e.metaKey || e.altKey || ['Tab','Escape','Shift','Control','Alt','Meta'].includes(e.key))) return;
    tick(); lastInput = performance.now();
    if (!played) { played = true; capture('arcade_game_play', game, { pointer, first_input_ms: Math.round(performance.now()) }); }
  }
  for (const name of ['pointerdown', 'pointermove', 'keydown']) document.addEventListener(name, e => {
    // Hovering alone cannot start or extend a play.
    if (name !== 'pointermove' || e.buttons) interact(e);
  }, { capture: true, passive: true });
  setInterval(() => {
    // Gamepad controls are trusted browser state, including VR controllers.
    if (eligible()) {
      const active = [...(navigator.getGamepads?.() || [])].some(p => p && (p.buttons.some(b => b.pressed) || p.axes.some(a => Math.abs(a) > 0.2)));
      if (active) interact({ isTrusted: true, type: 'gamepad' });
    }
    tick(); if (pending >= 15) flush();
  }, 1000);
  // Discard the boundary interval to avoid counting background/blurred time.
  function suspend() { lastTick = performance.now(); flush(); }
  document.addEventListener('visibilitychange', suspend);
  window.addEventListener('blur', suspend);
  window.addEventListener('focus', () => { lastTick = performance.now(); });
  window.addEventListener('pagehide', suspend);
})();
