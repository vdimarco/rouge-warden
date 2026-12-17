// Raw input: Pointer Events, keyboard by `code`, wheel and the Gamepad API.
// State is read each frame; `events` keeps this frame's edges in order (so "A, then click" inside
// one frame works). Call poll() at the start of a frame and consume() at the end.
// Pointer coordinates are css px relative to the element's top-left.

// Keys kept from the page (browser focus moves, page scroll, the Alt menu).
const PREVENT = new Set(['Tab', 'Space', 'AltLeft', 'AltRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const TYPES = { mouse: 'mouse', touch: 'touch', pen: 'touch' };
// MouseEvent.button -> its bit in MouseEvent.buttons (left, middle, right, back, forward).
const BUTTON_BIT = [1, 4, 2, 8, 16];

// opts: { win (key and focus events, default window), getPads (default navigator.getGamepads), prevent(code) }
export function createInput(target, opts = {}) {
  const win = opts.win || (typeof window !== 'undefined' ? window : target);
  const doc = target.ownerDocument || win.document;
  const getPads = opts.getPads || (() => (typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []));
  const prevent = opts.prevent || ((code) => PREVENT.has(code));

  const keys = new Map(); // code -> { down, pressed, released }
  const pointers = new Map(); // pointerId -> { id, type, x, y, startX, startY, down, buttons }
  const mouse = { x: 0, y: 0, buttons: 0, inside: false, seen: false }; // seen: a mouse event came (edge pan keeps the last spot)
  const wheel = { dy: 0 };
  const events = [];
  const pads = [];
  const ls = [];

  const input = {
    target, keys, pointers, mouse, wheel, events, pads,
    // The kind of the last pointer that pressed ('touch' or 'mouse'; a mouse move counts too), null before any.
    lastPointer: null,
    focused: typeof document !== 'undefined' && document.hasFocus ? document.hasFocus() : true,
    isDown: (code) => !!(keys.get(code) && keys.get(code).down),
    wasPressed: (code) => !!(keys.get(code) && keys.get(code).pressed),
    wasReleased: (code) => !!(keys.get(code) && keys.get(code).released),
    // Read the gamepads (a copy, so later frames can compare).
    poll() {
      pads.length = 0;
      let list = [];
      try { list = getPads() || []; } catch { list = []; }
      for (const p of list) {
        if (!p || p.connected === false) continue;
        pads.push({
          id: p.id, index: p.index, mapping: p.mapping,
          axes: Array.from(p.axes || []),
          buttons: Array.from(p.buttons || [], (b) => ({ pressed: !!(b && (b.pressed || b.value > 0.5)), value: b ? +b.value || (b.pressed ? 1 : 0) : 0 })),
        });
      }
      return pads;
    },
    // End of frame: clear edges and the event queue.
    consume() {
      for (const k of keys.values()) { k.pressed = false; k.released = false; }
      for (const [id, p] of pointers) if (!p.down) pointers.delete(id);
      wheel.dy = 0;
      events.length = 0;
    },
    // Feed one DOM-like event (the listeners call this; tests may too).
    handle(type, ev) { HANDLERS[type] && HANDLERS[type](ev); },
    destroy() { for (const [t, type, f] of ls) t.removeEventListener(type, f); ls.length = 0; },
  };

  function rel(ev) {
    const r = target.getBoundingClientRect ? target.getBoundingClientRect() : { left: 0, top: 0 };
    return [(ev.clientX ?? 0) - r.left, (ev.clientY ?? 0) - r.top];
  }
  function keyEvent(ev, down) {
    const code = ev.code || ev.key;
    if (!code) return;
    if (prevent(code) && ev.preventDefault) ev.preventDefault();
    let k = keys.get(code);
    if (!k) keys.set(code, (k = { down: false, pressed: false, released: false }));
    if (down) {
      if (ev.repeat || k.down) return;
      k.down = true; k.pressed = true;
    } else {
      if (!k.down) return;
      k.down = false; k.released = true;
    }
    // Keep the key's aim point even if another pointer move arrives before the next frame.
    events.push({ type: down ? 'keydown' : 'keyup', code, px: mouse.x, py: mouse.y, ctrl: !!(ev.ctrlKey || ev.metaKey), alt: !!ev.altKey, shift: !!ev.shiftKey });
  }
  function pointerEvent(ev, kind) {
    const [x, y] = rel(ev);
    const type = TYPES[ev.pointerType] || 'mouse';
    const id = ev.pointerId ?? 1;
    let p = pointers.get(id);
    if (!p) pointers.set(id, (p = { id, type, x, y, startX: x, startY: y, down: false, buttons: 0 }));
    p.x = x; p.y = y; p.buttons = ev.buttons ?? p.buttons;
    // A second mouse button pressed or let go while another is held comes as a move with a button.
    if (kind === 'move' && type === 'mouse' && ev.button >= 0) kind = p.buttons & (BUTTON_BIT[ev.button] || 0) ? 'down' : 'up';
    if (type === 'mouse') { mouse.x = x; mouse.y = y; mouse.buttons = p.buttons; mouse.inside = true; mouse.seen = true; }
    if (kind === 'down' || (kind === 'move' && type === 'mouse')) input.lastPointer = type;
    if (kind === 'down') {
      p.down = true; p.startX = x; p.startY = y;
      if (target.setPointerCapture && ev.pointerId !== undefined) try { target.setPointerCapture(ev.pointerId); } catch { /* synthetic events have no capture */ }
      if (type === 'touch' && ev.preventDefault) ev.preventDefault();
    }
    if (kind === 'up' || kind === 'cancel') p.down = kind === 'up' && type === 'mouse' && p.buttons !== 0;
    // Shift with a click queues the order (P3A M-QUEUE).
    events.push({ type: 'pointer' + kind, id, ptype: type, x, y, button: ev.button ?? 0, buttons: p.buttons, shift: !!ev.shiftKey, ctrl: !!(ev.ctrlKey || ev.metaKey) });
  }
  function cancelPointer(p) {
    if (!p?.down) return; // lostpointercapture normally follows a successful pointerup
    p.down = false;
    p.buttons = 0;
    events.push({ type: 'pointercancel', id: p.id, ptype: p.type, x: p.x, y: p.y, buttons: 0 });
  }
  // Losing focus releases held keys (with keyup events, so holds end) and stops edge pan.
  function blur() {
    input.focused = false;
    for (const p of pointers.values()) cancelPointer(p);
    mouse.seen = false;
    mouse.buttons = 0;
    for (const [code, k] of keys) if (k.down) { k.down = false; k.released = true; events.push({ type: 'keyup', code, cancelled: true, ctrl: false, alt: false, shift: false }); }
    mouse.inside = false;
  }

  const HANDLERS = {
    keydown: (ev) => keyEvent(ev, true),
    keyup: (ev) => keyEvent(ev, false),
    pointerdown: (ev) => pointerEvent(ev, 'down'),
    pointermove: (ev) => pointerEvent(ev, 'move'),
    pointerup: (ev) => pointerEvent(ev, 'up'),
    pointercancel: (ev) => pointerEvent(ev, 'cancel'),
    lostpointercapture: (ev) => cancelPointer(pointers.get(ev.pointerId)),
    // Touch identifiers and Pointer Events ids are unrelated. Partial cancels go
    // through pointercancel; when the last finger is gone no touch may stay held.
    touchcancel: (ev) => {
      if (!ev.touches?.length) for (const p of pointers.values()) if (p.type === 'touch') cancelPointer(p);
    },
    visibilitychange: () => {
      if (doc.hidden) blur();
      else input.focused = !doc.hasFocus || doc.hasFocus();
    },
    pointerleave: (ev) => { if ((TYPES[ev.pointerType] || 'mouse') === 'mouse') mouse.inside = false; },
    wheel: (ev) => {
      if (ev.preventDefault) ev.preventDefault();
      const dy = (ev.deltaY || 0) * (ev.deltaMode === 1 ? 40 : ev.deltaMode === 2 ? 800 : 1);
      wheel.dy += dy;
      events.push({ type: 'wheel', dy });
    },
    contextmenu: (ev) => ev.preventDefault && ev.preventDefault(),
    blur,
    focus: () => { input.focused = true; },
  };
  const on = (t, type, f = HANDLERS[type]) => { t.addEventListener(type, f, { passive: false }); ls.push([t, type, f]); };
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture', 'touchcancel', 'wheel', 'contextmenu']) on(target, type);
  if (doc) on(doc, 'visibilitychange');
  // If capture failed, a release outside the canvas must stop the gesture
  // without casting a spell. Normal bubbled releases have already cleared down.
  if (win !== target) for (const type of ['pointerup', 'pointercancel']) on(win, type, (ev) => {
    const p = pointers.get(ev.pointerId);
    if (p?.type === 'touch') cancelPointer(p);
  });
  for (const type of ['keydown', 'keyup', 'blur', 'focus']) on(win, type);
  return input;
}
